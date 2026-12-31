// Tawan's generated FOB set (2026-12-31): yard ground, barrier wall, tent canvas and four ground marks.
// One file per surface in public/assets/textures/fob, so remodelled props can use the same pictures.
import * as THREE from 'three';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { makeRng } from './fortifications';

export type FobTexture = 'yard_ground' | 'barrier_wall' | 'tent_canvas';
export type GroundMark = 'decal_drag' | 'decal_blood' | 'decal_tyres' | 'decal_blast';

const cache = new Map<string, THREE.Texture>();
export function fobTexture(name: FobTexture | GroundMark): THREE.Texture {
  let t = cache.get(name);
  if (!t) {
    t = new THREE.TextureLoader().load(`/assets/textures/fob/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (!name.startsWith('decal_')) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(name, t);
  }
  return t;
}

/** mean brightness of each picture as the shader reads it (linear): detail swings round this value */
const MID: Record<FobTexture, number> = { yard_ground: 0.169, barrier_wall: 0.196, tent_canvas: 0.166 };

/** Lay a picture over a material as heat detail, on the model's own UVs (`metres` 0) or projected in world space */
export function fobDetail(pair: DualMaterialPair, name: FobTexture, amp: number, metres = 0, breakUp = 0): DualMaterialPair {
  const u = pair.thermal.uniforms;
  u.uDetailMap.value = fobTexture(name);
  u.uDetailAmp.value = amp;
  u.uDetailMid.value = MID[name];
  u.uDetailWorld.value = metres;
  u.uDetailBreak.value = breakUp;
  return pair;
}
/** tent cloth and tarpaulins: a seam every 1.5 m or so */
export const canvasDetail = (pair: DualMaterialPair) => {
  fobDetail(pair, 'tent_canvas', 0.85, 3.2);
  pair.thermal.uniforms.uDetailMid.value += 0.12; // keeps the roof below the brightness of people
  return pair;
};

// ---------------------------------------------------------------------------------------------- ground marks
/** temperature, opacity, size range (m). All darker than any road, or they read as chalk. */
const MARKS: Record<GroundMark, [number, number, number, number]> = {
  decal_drag: [0.05, 0.8, 2.2, 3.2],
  decal_blood: [0.05, 0.85, 1.5, 2.6],
  decal_tyres: [0.06, 0.7, 4.4, 5.6],
  decal_blast: [0.05, 0.8, 3, 5],
};
export const MARK_KINDS = Object.keys(MARKS) as GroundMark[];
export const markSize = (kind: GroundMark, k: number) => MARKS[kind][2] + (MARKS[kind][3] - MARKS[kind][2]) * k;
export function markLook(kind: GroundMark): Parameters<MaterialRegistry['createDualMaterial']>[0] {
  const [temp, opacity] = MARKS[kind];
  return { temp, nvgColor: 0x060606, noiseAmp: 0.02, solar: 0, transparent: true, opacity, alphaMap: fobTexture(kind), polygonOffset: true };
}

// ---------------------------------------------------------------------------------------------- the FOB yard
/** the yard lies between the paving in front of the wall and the open ground behind the tents */
const YARD = { x: 25, z0: -4.4, z1: 28 };
const TILE = 7;
/** night vision has no break-up layer: fewer, larger repeats show less of a grid */
const NVG_TILE = 11;

/** [kind, x, z, yaw, size] — where vehicles turn, where the wounded are carried back, where a shell came in */
const YARD_MARKS: [GroundMark, number, number, number, number][] = [
  ['decal_tyres', -7.2, 14.6, 0.4, 5.4],
  ['decal_tyres', 0.6, 13.2, 2.2, 5.6],
  ['decal_tyres', 9.8, 20.6, 3.6, 5.6],
  ['decal_tyres', -12.5, 19.5, 5.2, 5.2],
  ['decal_blood', -3.4, 3.4, 0.7, 1.9],
  ['decal_drag', -1.6, 5.4, 2.6, 2.8],
  ['decal_blood', 9.6, 3, 4.1, 1.5],
  ['decal_blast', 4.4, 3.8, 1.1, 3.4],
  ['decal_blast', -12.2, 9.2, 2.9, 4.2],
  ['decal_blast', 13.2, 17.4, 0.3, 4.6],
];

/** Ground of the FOB yard, over the bare terrain; its outer edge crumbles into the soil round it */
export function buildFobYard(scene: THREE.Scene, reg: MaterialRegistry): THREE.Group {
  const group = new THREE.Group();
  group.name = 'FobYard';
  const [w, d] = [YARD.x * 2, YARD.z1 - YARD.z0];
  const cz = (YARD.z0 + YARD.z1) / 2;

  const edge = new THREE.CanvasTexture(edgeMask(w, d));
  const pair = fobDetail(
    reg.createDualMaterial({ temp: 0.2, nvgColor: 0x474747, roughness: 0.97, noiseAmp: 0.03, solar: 0.04, alphaMap: edge, alphaCutoff: 0.5 }),
    'yard_ground', 0.4, TILE, 0.5 // faint on purpose: at 0.68 / 0.8 the whole yard read as dark (Tawan)
  );
  pair.thermal.uniforms.uShadowCool.value = 0.055; // cut-outs normally take no shadow
  // night vision tiles the colour picture itself; the edge mask spans the whole yard
  const map = fobTexture('yard_ground').clone();
  map.repeat.set(w / NVG_TILE, d / NVG_TILE);
  pair.nvg.map = map;

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), pair.thermal);
  ground.position.set(0, 0, cz);
  ground.receiveShadow = true;
  reg.bind(ground, pair);
  group.add(ground);

  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const at = new THREE.Object3D();
  MARK_KINDS.forEach((kind, k) => {
    const list = YARD_MARKS.filter((m) => m[0] === kind);
    const mark = markLook(kind);
    const look = reg.createDualMaterial({ ...mark, opacity: mark.opacity! * 0.7 }); // softer than on the roads: the yard's ground is fainter
    const marks = new THREE.InstancedMesh(plane, look.thermal, list.length);
    list.forEach(([, x, z, yaw, size], i) => {
      at.position.set(x, 0.006 + k * 0.001, z);
      at.rotation.y = yaw;
      at.scale.set(size, 1, size);
      at.updateMatrix();
      marks.setMatrixAt(i, at.matrix);
    });
    marks.renderOrder = 1;
    reg.bind(marks, look);
    group.add(marks);
  });
  scene.add(group);
  return group;
}

/** opaque inside, ragged over the last few metres; the side against the paving stays straight */
function edgeMask(w: number, d: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, Math.round((512 * d) / w)];
  const g = c.getContext('2d')!;
  const px = 512 / w;
  const rnd = makeRng(4107);
  g.fillStyle = '#fff';
  g.fillRect(3 * px, 0, c.width - 6 * px, c.height - 3 * px);
  const blob = (x: number, y: number) => {
    g.beginPath();
    g.arc(x, y, rnd.range(0.3, 1.7) * px, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 150; i++) {
    blob(3 * px + rnd.jitter(1.1) * px, rnd.next() * (c.height - 3 * px));
    blob(c.width - 3 * px + rnd.jitter(1.1) * px, rnd.next() * (c.height - 3 * px));
    blob(3 * px + rnd.next() * (c.width - 6 * px), c.height - 3 * px + rnd.jitter(1.1) * px);
  }
  return c;
}
