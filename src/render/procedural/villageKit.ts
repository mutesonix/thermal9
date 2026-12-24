// VILLAGE KIT — the houses, carts and poles of an old Thai neighbourhood (Tawan, 2026-12-23: "containers don't suit
// Thailand"). Modelled in Blender by tools/village; every piece stands at the origin with its street front on
// z = 0 looking at +z.
import * as THREE from 'three';
import { loadOptionalGlb } from '../glbWorld';
import { bakePiece, type StreetPiece } from './streetKit';

export type HouseId = 'wood2a' | 'wood2b' | 'shop2' | 'shop3' | 'tin1a' | 'tin1b' | 'yard1' | 'shop1' | 'tin1c';
export type PropId = 'cart' | 'stall' | 'bike' | 'tables' | 'shrine' | 'pole' | 'junk' | 'jars' | 'fence';

/** plot of each house: frontage, and depth behind the wall line (porches and awnings reach PORCH in front of it) */
export const HOUSE_PLOT: Record<HouseId, { w: number; d: number }> = {
  wood2a: { w: 8.9, d: 8.4 },
  wood2b: { w: 9.9, d: 8.4 },
  shop2: { w: 8.3, d: 9.7 },
  shop3: { w: 12.2, d: 8.7 },
  tin1a: { w: 9.7, d: 8.4 },
  tin1b: { w: 8.7, d: 7.9 },
  yard1: { w: 8.7, d: 8.1 },
  shop1: { w: 4.5, d: 8.5 },
  tin1c: { w: 4.8, d: 7.5 },
};
export const PORCH = 1.15;

export interface VillageKit {
  houses: Map<HouseId, StreetPiece>;
  props: Map<PropId, StreetPiece>;
}

let kit: VillageKit | null = null;
let loading: Promise<VillageKit | null> | null = null;
export const getVillageKit = () => kit;

const NONE = new THREE.Matrix4();
/** clean plaster blooms under the drone's IR light in night vision: dull it to weathered */
export function weather(piece: StreetPiece) {
  for (const { material } of piece.parts) (material as THREE.MeshStandardMaterial).color?.setScalar(0.42);
  return piece;
}

/** Starts loading the kit (once); null when no house loads */
export function loadVillageKit(): Promise<VillageKit | null> {
  loading ??= (async () => {
    const ids = Object.keys(HOUSE_PLOT) as HouseId[];
    const [props, ...houses] = await Promise.all([loadOptionalGlb('village/props.glb'), ...ids.map((id) => loadOptionalGlb(`village/${id}.glb`))]);
    const out: VillageKit = { houses: new Map(), props: new Map() };
    houses.forEach((g, i) => g && out.houses.set(ids[i], weather(bakePiece(g.scene, NONE))));
    if (props) {
      for (const id of ['cart', 'stall', 'bike', 'tables', 'shrine', 'pole', 'junk', 'jars', 'fence'] as PropId[]) {
        const o = props.scene.getObjectByName(id);
        if (o) out.props.set(id, weather(bakePiece(o, NONE)));
      }
    }
    if (out.houses.size) kit = out;
    return kit;
  })();
  return loading;
}
