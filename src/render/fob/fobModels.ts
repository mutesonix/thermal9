// The FOB's own props, modelled in Blender (tools/fob/build_fob.py): gabions, sandbags, squad tents, burn barrel.
// The gabions and bags replace the code-made shapes inside FortificationKit, so every wall, bunker and pile that is
// laid out from that kit gets them. A file that is missing leaves the old shape standing.
import * as THREE from 'three';
import { loadOptionalGlb } from '../glbWorld';
import { swayTent } from '../fx/sway';
import type { FortificationKit } from '../procedural/fortifications';
import { bakePiece, type StreetPiece } from '../procedural/streetKit';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';

type Look = Parameters<MaterialRegistry['createDualMaterial']>[0];
/** heat of each set, how strongly its paint shows in the thermal picture, the paint's mean brightness, night-vision tint */
const LOOK = {
  gabions: { temp: 0.3, amp: 0.8, mid: 0.14, nvg: 0x8a8a8a },
  bags: { temp: 0.26, amp: 0.8, mid: 0.21, nvg: 0x7a7a7a },
  tents: { temp: 0.27, amp: 1.7, mid: 0.125, nvg: 0x9a9a9a },
  // brightness is heat here: rust stays dark, embers and air holes white
  barrel: { temp: 0.34, amp: 1.1, mid: 0.03, nvg: 0xffffff },
} as const;
type SetName = keyof typeof LOOK;

export interface FobModels {
  gabions: StreetPiece[];
  bags: StreetPiece[];
  tents: StreetPiece[];
  barrel: StreetPiece[];
}

let loading: Promise<FobModels> | null = null;
export function loadFobModels(): Promise<FobModels> {
  loading ??= (async () => {
    const names = Object.keys(LOOK) as SetName[];
    const sets = await Promise.all(
      names.map(async (n) => {
        const gltf = await loadOptionalGlb(`fob/${n}.glb`);
        const nodes = gltf ? [...gltf.scene.children].sort((a, b) => a.name.localeCompare(b.name)) : [];
        return nodes.map((o) => bakePiece(o, new THREE.Matrix4()));
      })
    );
    for (const t of sets[names.indexOf('tents')]) for (const p of t.parts) swayTent(p.geometry);
    return Object.fromEntries(names.map((n, i) => [n, sets[i]])) as unknown as FobModels;
  })();
  return loading;
}

const pairs = new WeakMap<MaterialRegistry, Map<SetName, DualMaterialPair>>();
/** thermal + night-vision look of a set, one per registry */
export function fobModelPair(reg: MaterialRegistry, set: SetName, piece: StreetPiece): DualMaterialPair {
  const known = pairs.get(reg) ?? pairs.set(reg, new Map()).get(reg)!;
  let pair = known.get(set);
  if (!pair) {
    const l = LOOK[set];
    const map = (piece.parts[0].material as THREE.MeshStandardMaterial).map;
    const look: Look = { temp: l.temp, nvgColor: l.nvg, roughness: 0.95, noiseAmp: 0.03, side: THREE.DoubleSide };
    pair = reg.createDualMaterial(look);
    if (map) {
      map.anisotropy = 8;
      const u = pair.thermal.uniforms;
      u.uDetailMap.value = map;
      u.uDetailAmp.value = l.amp;
      u.uDetailMid.value = l.mid;
      pair.nvg.map = map;
      if (set === 'barrel') {
        pair.nvg.emissive.set(0xff9a3c);
        pair.nvg.emissiveMap = map;
        pair.nvg.emissiveIntensity = 1.6;
      }
      pair.nvg.needsUpdate = true;
    }
    known.set(set, pair);
  }
  return pair;
}

/** put the modelled gabions and bags into the kit that all fortifications are drawn from; true when anything changed */
export function dressFortKit(kit: FortificationKit, models: FobModels, reg: MaterialRegistry): boolean {
  const swap = (kind: 'hesco' | 'sandbag', set: SetName) => {
    const list = models[set];
    if (!list.length) return false;
    const pair = fobModelPair(reg, set, list[0]);
    kit.variants[kind] = list.map((p) => ({ parts: p.parts.map((q) => ({ geometry: q.geometry, pair })) }));
    return true;
  };
  const walls = swap('hesco', 'gabions');
  return swap('sandbag', 'bags') || walls;
}
