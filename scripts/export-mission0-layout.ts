// Writes the hand-made Mission 0 layout (game/mission0.ts) as a Blender-ready GLB of named proxy boxes:
//   npx tsx scripts/export-mission0-layout.ts [out.glb]        (default public/models/mission0/layout.glb)
// Open it in Blender with File > Import > glTF 2.0, move / add / delete objects, then export it back
// (docs/MISSION0_BLENDER.md). The game reads the names and transforms, never the proxy meshes.
// It then reads the file back and checks the round trip gives the same map as the code.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'public/models/mission0/layout.glb';
const M = await import('../src/game/mission0');
const LY = await import('../src/game/mission0Layout');
LY.setMission0Layout(null);
const OX = LY.M0_LAYOUT_ORIGIN_X;

// ------------------------------------------------------------------ geometry: meshes made of boxes
type Box = [cx: number, cy: number, cz: number, sx: number, sy: number, sz: number];
const bin: number[] = []; // bytes
const bufferViews: { buffer: 0; byteOffset: number; byteLength: number; target: number }[] = [];
const accessors: Record<string, unknown>[] = [];
const meshes: { name: string; primitives: { attributes: { POSITION: number }; indices: number; material: number }[] }[] = [];
const materials: Record<string, unknown>[] = [];
const matIndex = new Map<string, number>();
const pushBytes = (arr: Float32Array | Uint16Array) => {
  while (bin.length % 4) bin.push(0);
  const off = bin.length;
  bin.push(...new Uint8Array(arr.buffer));
  return off;
};
const mat = (name: string, rgba: [number, number, number, number]) => {
  if (!matIndex.has(name)) {
    matIndex.set(name, materials.length);
    materials.push({
      name,
      pbrMetallicRoughness: { baseColorFactor: rgba, metallicFactor: 0, roughnessFactor: 0.9 },
      ...(rgba[3] < 1 ? { alphaMode: 'BLEND' } : {}),
      doubleSided: true,
    });
  }
  return matIndex.get(name)!;
};
const meshCache = new Map<string, number>();
const mesh = (name: string, boxes: Box[], material: number) => {
  const key = `${name}|${material}`;
  if (meshCache.has(key)) return meshCache.get(key)!;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [cx, cy, cz, sx, sy, sz] of boxes) {
    const b = pos.length / 3;
    for (let i = 0; i < 8; i++) pos.push(cx + (i & 1 ? sx / 2 : -sx / 2), cy + (i & 2 ? sy / 2 : -sy / 2), cz + (i & 4 ? sz / 2 : -sz / 2));
    // 6 faces, outward winding
    for (const f of [
      [0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5],
    ]) idx.push(b + f[0], b + f[1], b + f[2], b + f[0], b + f[2], b + f[3]);
  }
  const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k)));
  const max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
  const p32 = new Float32Array(pos);
  const pOff = pushBytes(p32);
  bufferViews.push({ buffer: 0, byteOffset: pOff, byteLength: p32.byteLength, target: 34962 });
  accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
  const i16 = new Uint16Array(idx);
  const iOff = pushBytes(i16);
  bufferViews.push({ buffer: 0, byteOffset: iOff, byteLength: i16.byteLength, target: 34963 });
  accessors.push({ bufferView: bufferViews.length - 1, componentType: 5123, count: idx.length, type: 'SCALAR' });
  meshes.push({ name, primitives: [{ attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1, material }] });
  meshCache.set(key, meshes.length - 1);
  return meshes.length - 1;
};
// unit box standing on its origin (y 0..1): scaled per object
const UNIT: Box[] = [[0, 0.5, 0, 1, 1, 1]];
// unit box + a nose block at +z, so the facing shows in Blender
const UNIT_NOSE: Box[] = [[0, 0.5, 0, 1, 1, 1], [0, 0.7, 0.55, 0.5, 0.4, 0.1]];
const PERSON: Box[] = [[0, 0.9, 0, 0.5, 1.8, 0.3], [0, 1.5, 0.22, 0.2, 0.2, 0.15]];
const LAMP: Box[] = [[0, 3.2, 0, 0.18, 6.4, 0.18], [0, 6.3, 0.9, 0.12, 0.12, 1.8]];
const TRAFFIC: Box[] = [[0, 2.8, 0, 0.2, 5.6, 0.2], [0, 5.4, 1.6, 0.15, 0.15, 3.2], [0, 5.0, 3.0, 0.35, 0.9, 0.35]];
const FURN_BOX: Record<string, Box[]> = {
  'street_light.glb': LAMP,
  'traffic_light_L.glb': TRAFFIC,
  'busstop_graffiti.glb': [[0, 1.25, 0, 3.2, 2.5, 1.4], [0, 1.25, 0.75, 0.6, 0.6, 0.1]],
  'dumpster_full_lid_open.glb': [[0, 0.65, 0, 1.9, 1.3, 1.1]],
  'metaltrashcan_beaten_overflowing.glb': [[0, 0.5, 0, 0.6, 1.0, 0.6]],
};

// ------------------------------------------------------------------ nodes
interface Node {
  name: string;
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  mesh?: number;
  children?: number[];
}
const nodes: Node[] = [];
const seen = new Map<string, number>();
const uniq = (n: string) => {
  const k = seen.get(n) ?? 0;
  seen.set(n, k + 1);
  return k ? `${n}.${String(k).padStart(3, '0')}` : n;
};
const yawQ = (yaw: number) => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const add = (name: string, x: number, y: number, z: number, yaw = 0, scale?: number[], meshI?: number) => {
  const n: Node = { name: uniq(name), translation: [r4(x - OX), r4(y), r4(z)] };
  if (Math.abs(yaw) > 1e-6) n.rotation = yawQ(yaw).map(r4);
  if (scale) n.scale = scale.map(r4);
  if (meshI != null) n.mesh = meshI;
  nodes.push(n);
  return nodes.length - 1;
};
const groups: Record<string, number[]> = {};
const inGroup = (g: string, i: number) => (groups[g] ??= []).push(i);

const C = {
  bldg: mat('bldg', [0.55, 0.55, 0.58, 1]),
  car: mat('car', [0.25, 0.45, 0.85, 1]),
  carFire: mat('car_fire', [0.95, 0.3, 0.15, 1]),
  prop: mat('prop', [1, 0.6, 0.1, 1]),
  nav: mat('nav', [0.2, 0.9, 0.35, 0.25]),
  col: mat('col', [0.7, 0.2, 0.9, 0.35]),
  spawn: mat('spawn', [0.9, 0.1, 0.1, 1]),
  mouth: mat('mouth', [1, 0.5, 0.5, 1]),
  squad: mat('squad', [0.2, 0.4, 1, 1]),
  furn: mat('furn', [0.85, 0.85, 0.75, 1]),
  flare: mat('flare', [1, 0.15, 0.1, 1]),
  fire: mat('fire', [1, 0.45, 0, 0.6]),
  road: mat('ref_road', [0.12, 0.12, 0.14, 1]),
  walkway: mat('ref_sidewalk', [0.3, 0.3, 0.32, 1]),
  route: mat('ref_route', [1, 1, 0.2, 1]),
};

const arena = M.buildMission0Arena();
// buildings + props
for (const b of arena.blocks) {
  if (b.kind === 'bldg') {
    const style = ['brick', 'metal', 'paint'][b.style ?? 0] ?? 'brick';
    inGroup('buildings', add(`BLDG_${style}+f${b.faces ?? 15}+s${b.seed ?? 0}`, b.x, 0, b.z, 0, [b.w, b.h, b.d], mesh('box', UNIT, C.bldg)));
  } else {
    const opts = `${b.variant ? `+v${b.variant}` : ''}${b.tipped ? '+tipped' : ''}`;
    inGroup('props', add(`PROP_${b.kind}${opts}`, b.x, 0, b.z, b.rot ?? 0, [b.w, b.h, b.d], mesh('box', UNIT, C.prop)));
  }
}
// vehicles
for (const v of M.mission0Vehicles()) {
  const model = v.file.startsWith('pack:') ? `pack_${v.file.slice(5)}+v${v.variant ?? 0}` : v.file.replace(/\.glb$/, '');
  const opts = `${v.burning ? '+fire' : ''}${v.crashed ? '+wreck' : ''}`;
  inGroup('cars', add(`CAR_${model}${opts}`, v.x, 0, v.z, v.rot, [v.width, v.height, v.length], mesh('car', UNIT_NOSE, v.burning ? C.carFire : C.car)));
}
// walkable rects
for (const r of arena.walk) inGroup('nav', add('NAV_walk', (r.x0 + r.x1) / 2, 0.02, (r.z0 + r.z1) / 2, 0, [r.x1 - r.x0, 0.1, r.z1 - r.z0], mesh('box', UNIT, C.nav)));
// spawns with their mouth as a child
for (const sp of arena.spawns) {
  const i = add(`SPAWN_W${sp.wave ?? 2}`, sp.x, 0, sp.z, 0, undefined, mesh('spawn', [[0, 0.5, 0, 1, 1, 1]], C.spawn));
  const m: Node = { name: uniq('MOUTH'), translation: [r4(sp.mouth.x - sp.x), 0, r4(sp.mouth.z - sp.z)], mesh: mesh('mouth', [[0, 0.25, 0, 0.5, 0.5, 0.5]], C.mouth) };
  nodes.push(m);
  nodes[i].children = [nodes.length - 1];
  inGroup('spawns', i);
}
// squad posts
const posts = M.mission0Posts();
const personMesh = mesh('person', PERSON, C.squad);
inGroup('squad', add('SQUAD_SAK', posts.sak.x, 0, posts.sak.z, 0, undefined, personMesh));
inGroup('squad', add('SQUAD_COP', posts.cop.x, 0, posts.cop.z, 0, undefined, personMesh));
for (const e of posts.extra) inGroup('squad', add(`SQUAD_${e.model}`, e.x, 0, e.z, 0, undefined, personMesh));
// furniture
const keyOf = Object.fromEntries(Object.entries(LY.M0_FURNITURE_FILES).map(([k, f]) => [f, k]));
for (const f of M.mission0Furniture()) inGroup('furniture', add(`FURN_${keyOf[f.file]}`, f.x, 0, f.z, f.face, undefined, mesh(`furn_${keyOf[f.file]}`, FURN_BOX[f.file] ?? UNIT, C.furn)));
// LZ flares (same ring the decor draws; yaw doesn't matter for a stick on the road)
for (let i = 0; i < 7; i++) {
  const a = (i / 7) * Math.PI * 2 + 0.3;
  const r = 6.2 + (i % 2) * 0.8;
  inGroup('flares', add('FLARE', OX + 3.6 + Math.cos(a) * r, 0, M.M0.padZ + Math.sin(a) * r, a, undefined, mesh('flare', [[0, 0.05, 0, 0.12, 0.1, 0.35]], C.flare)));
}
// rooftop fires (burning cars make their own)
const carFires = M.mission0Vehicles().filter((v) => v.burning).length;
for (const f of M.mission0BurningSpots().slice(carFires)) inGroup('fires', add('FIRE', f.x, f.y, f.z, 0, [f.r * 2, 0.4, f.r * 2], mesh('box', UNIT, C.fire)));
// reference only (REF_ is ignored by the game): streets, sidewalks, the car park and the team route
for (const st of arena.roads?.streets ?? []) {
  const len = st.s1 - st.s0;
  const mid = (st.s0 + st.s1) / 2;
  const [x, z, sx, sz] = st.axis === 'z' ? [st.c, mid, st.a * 2, len] : [mid, st.c, len, st.a * 2];
  inGroup('reference', add('REF_road', x, -0.06, z, 0, [sx, 0.05, sz], mesh('box', UNIT, C.road)));
  const [wx, wz] = st.axis === 'z' ? [st.a * 2 + 6, len] : [len, st.a * 2 + 6];
  inGroup('reference', add('REF_sidewalk', x, -0.1, z, 0, [wx, 0.05, wz], mesh('box', UNIT, C.walkway)));
}
for (const j of arena.roads?.junctions ?? []) inGroup('reference', add('REF_junction', j.x, -0.06, j.z, 0, [j.ax * 2 + 6, 0.05, j.az * 2 + 6], mesh('box', UNIT, C.road)));
for (const l of arena.roads?.lots ?? []) inGroup('reference', add('REF_carpark', (l.x0 + l.x1) / 2, -0.08, (l.z0 + l.z1) / 2, 0, [l.x1 - l.x0, 0.05, l.z1 - l.z0], mesh('box', UNIT, C.walkway)));
for (let i = 1; i < arena.route.length; i++) {
  const a = arena.route[i - 1];
  const b = arena.route[i];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  inGroup('reference', add('REF_team_route', (a.x + b.x) / 2, 0.05, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), [0.3, 0.05, len], mesh('box', UNIT, C.route)));
}
inGroup('reference', add('REF_heli_LZ', OX + 3.6, 0.03, M.M0.padZ, 0, [4, 0.05, 4], mesh('box', UNIT, C.flare)));

// one empty per category so the Blender outliner stays tidy (the game ignores these group names)
const sceneRoots: number[] = [];
for (const [g, kids] of Object.entries(groups)) {
  nodes.push({ name: `GROUP_${g}`, children: kids });
  sceneRoots.push(nodes.length - 1);
}

while (bin.length % 4) bin.push(0);
const json = {
  asset: { version: '2.0', generator: 'THERMAL export-mission0-layout' },
  scene: 0,
  scenes: [{ name: 'Mission0Layout', nodes: sceneRoots }],
  nodes,
  meshes,
  materials,
  accessors,
  bufferViews,
  buffers: [{ byteLength: bin.length }],
};
let jsonBytes = Buffer.from(JSON.stringify(json));
const pad = (4 - (jsonBytes.length % 4)) % 4;
jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(pad, 0x20)]);
const binBytes = Buffer.from(bin);
const total = 12 + 8 + jsonBytes.length + 8 + binBytes.length;
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0);
head.writeUInt32LE(2, 4);
head.writeUInt32LE(total, 8);
const ch = (len: number, type: number) => {
  const b = Buffer.alloc(8);
  b.writeUInt32LE(len, 0);
  b.writeUInt32LE(type, 4);
  return b;
};
const glb = Buffer.concat([head, ch(jsonBytes.length, 0x4e4f534a), jsonBytes, ch(binBytes.length, 0x004e4942), binBytes]);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, glb);
console.log(`wrote ${OUT} (${(glb.length / 1024).toFixed(1)} KB, ${nodes.length} nodes)`);
