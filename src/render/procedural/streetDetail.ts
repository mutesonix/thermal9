import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceTexture } from './cityKit';
import type { DualMaterialPair } from '../thermalShaders';
import { swayHanging } from '../fx/sway';
import type { DressingBuilder, Roof } from './streetDressing';

// Second layer of street detail: everything that fills the bare roofs, plain walls, box containers and empty
// ground between the big props of streetDressing.ts. All instanced. None of it is in the walking grid, so on the
// ground it is flat or lower than a kerb, against a wall it stays inside `WALL_REACH`, and the rest is overhead.

type Rect = { x0: number; x1: number; z0: number; z1: number };
/** [x, z, nx, nz, span, height] of a wall that looks onto a street */
export type Face = [number, number, number, number, number, number];
/** the walking grid keeps bodies 0.62 m off a wall */
const WALL_REACH = 0.32;

/** boxes [w, h, d, x, y, z] and other shapes as one geometry */
function shape(boxes: number[][], extra: THREE.BufferGeometry[] = []): THREE.BufferGeometry {
  const list = [...boxes.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z) as THREE.BufferGeometry), ...extra];
  const g = mergeGeometries(list)!;
  for (const o of list) o.dispose();
  return g;
}
const tube = (r: number, h: number, seg: number, x: number, y: number, z: number, lying = false) => {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  if (lying) g.rotateZ(Math.PI / 2);
  return g.translate(x, y, z);
};
const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** give a pair one of the generated surfaces, projected in world space and with its repeat broken up */
export function skin(pair: DualMaterialPair, tex: string, metres: number, amp: number, mid: number, breakUp = 1) {
  const u = pair.thermal.uniforms;
  u.uDetailMap.value = surfaceTexture(tex);
  u.uDetailAmp.value = amp;
  u.uDetailMid.value = mid;
  u.uDetailWorld.value = metres;
  u.uDetailBreak.value = breakUp;
  return pair;
}

/** soft-edged marks lying on a surface, cut out of one of Mission 0's decals */
function marks(B: DressingBuilder, key: string, tex: string, temp: number, opacity: number, list: number[][], order = 1) {
  const pair = B.pair(key, { temp, nvgColor: temp < 0.12 ? 0x080908 : 0x3a3d38, noiseAmp: 0.03, solar: 0, transparent: true, opacity, alphaMap: surfaceTexture(tex), polygonOffset: true });
  const m = B.instances(flat(), pair, list);
  if (m) m.renderOrder = order;
}

/** plant, sheds, skylights, ducts, tar patches, laundry, junk and billboards on the roofs */
export function addRoofDetail(B: DressingBuilder, roofs: Roof[], R: () => number) {
  const plant: number[][] = [];
  const vents: number[][] = [];
  const skylights: number[][] = [];
  const ducts: number[][] = [];
  const sheds: number[][][] = [[], []];
  const posts: number[][] = [];
  const seams: number[][] = [];
  const dark: number[][] = [];
  const pale: number[][] = [];
  const cracks: number[][] = [];
  const junk: number[][] = [];
  const planks: number[][] = [];
  const cloth: number[][] = [];
  const lines: number[][] = [];
  const knee: number[][] = [];
  const boards: number[][] = [];

  for (const b of roofs) {
    if (b.w < 2.8 || b.d < 2.8) continue;
    const area = b.w * b.d;
    const taken: [number, number, number][] = [];
    /** a free, level spot for something `r` metres round; null when the roof is full or stepped there */
    const spot = (r: number, keep = true) => {
      if (b.w < r * 2 + 0.6 || b.d < r * 2 + 0.6) return null;
      for (let t = 0; t < 5; t++) {
        const x = b.x + (R() - 0.5) * (b.w - r * 2 - 0.4);
        const z = b.z + (R() - 0.5) * (b.d - r * 2 - 0.4);
        if (taken.some(([tx, tz, tr]) => Math.hypot(tx - x, tz - z) < tr + r)) continue;
        const y = b.y(x, z);
        if (y === null) continue;
        if (r > 0.8 && [[-1, -1], [1, 1]].some(([sx, sz]) => Math.abs((b.y(x + sx * r * 0.7, z + sz * r * 0.7) ?? 99) - y) > 0.25)) continue;
        if (keep) taken.push([x, z, r]);
        return { x, y, z };
      }
      return null;
    };
    const quarter = () => Math.floor(R() * 4) * (Math.PI / 2);
    const times = (per: number, max: number) => Math.min(max, Math.round(area / per + R() * 0.8));

    // tin sheds and lean-tos, patched from sheets: the biggest thing on a Bangkok roof
    for (let i = 0, n = times(130, 3); i < n; i++) {
      const w = Math.min(b.w, b.d) < 5.5 ? 2 + R() * 0.8 : 2.6 + R() * 2.6;
      const l = Math.min(b.w, b.d) < 5.5 ? 2 + R() * 0.8 : 2.6 + R() * 3.4;
      const p = spot(Math.max(w, l) / 2 + 0.2);
      if (!p) continue;
      const yaw = quarter();
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const tilt = 0.08 + R() * 0.12;
      const h = 1.7 + R() * 0.7;
      const sheets = Math.max(2, Math.round(w / 0.95));
      for (let k = 0; k < sheets; k++) {
        if (R() < 0.08) continue; // blown off
        const u = ((k + 0.5) / sheets - 0.5) * w;
        const slip = (R() - 0.5) * 0.3;
        sheds[R() < 0.6 ? 0 : 1].push([p.x + u * c + slip * s, p.y + h + (k % 2) * 0.03, p.z - u * s + slip * c, yaw + (R() - 0.5) * 0.03, w / sheets + 0.06, 1, l, tilt]);
      }
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const ux = lx * (w / 2 - 0.12);
        const uz = lz * (l / 2 - 0.2);
        const top = h - uz * Math.sin(tilt);
        posts.push([p.x + ux * c + uz * s, p.y + top / 2, p.z - ux * s + uz * c, 0, 0.09, top, 0.09]);
      }
    }
    // air handling plant with a duct running off it
    for (let i = 0, n = times(170, 3); i < n; i++) {
      const p = spot(1.5);
      if (!p) continue;
      const yaw = quarter();
      const k = 0.8 + R() * 0.45;
      plant.push([p.x, p.y, p.z, yaw, k, k, k]);
      const len = 2 + R() * 4;
      const dx = Math.cos(yaw);
      const dz = -Math.sin(yaw);
      const ex = p.x + dx * (k + len / 2);
      const ez = p.z + dz * (k + len / 2);
      const y = b.y(p.x + dx * (k + len), p.z + dz * (k + len));
      if (y !== null && Math.abs(y - p.y) < 0.25 && Math.abs(ex + dx * len / 2 - b.x) < b.w / 2 && Math.abs(ez + dz * len / 2 - b.z) < b.d / 2) ducts.push([ex, p.y + 0.42, ez, yaw, len, 0.42, 0.5]);
    }
    for (let i = 0, n = times(200, 2); i < n; i++) {
      const p = spot(1.2);
      if (p) skylights.push([p.x, p.y, p.z, quarter(), 0.8 + R() * 0.5, 1, 0.8 + R() * 0.7]);
    }
    for (let i = 0, n = times(45, 9); i < n; i++) {
      const p = spot(0.4);
      if (p) vents.push([p.x, p.y, p.z, R() * 6, 0.7 + R() * 0.5, 0.6 + R() * 0.8, 0.7 + R() * 0.5]);
    }
    // low walls that split the roof between neighbours
    if (area > 90 && R() < 0.7) {
      const alongX = b.w < b.d;
      const t = (R() - 0.5) * 0.5;
      const x = alongX ? b.x : b.x + t * b.w;
      const z = alongX ? b.z + t * b.d : b.z;
      const y = b.y(x, z);
      const ends = alongX ? [b.y(b.x - b.w * 0.4, z), b.y(b.x + b.w * 0.4, z)] : [b.y(x, b.z - b.d * 0.4), b.y(x, b.z + b.d * 0.4)];
      if (y !== null && ends.every((e) => e !== null && Math.abs(e - y) < 0.25)) knee.push([x, y + 0.35, z, 0, alongX ? b.w - 0.4 : 0.2, 0.7, alongX ? 0.2 : b.d - 0.4]);
    }
    // felt seams, never quite straight nor evenly spaced, some stopping short
    const alongX = b.w > b.d;
    const across = alongX ? b.d : b.w;
    const run = alongX ? b.w : b.d;
    for (let u = -across / 2 + 1 + R() * 1.5; u < across / 2 - 0.6; u += 1.7 + R() * 1.7) {
      const l = run * (0.45 + R() * 0.5);
      const o = (R() - 0.5) * (run - l);
      const x = alongX ? b.x + o : b.x + u;
      const z = alongX ? b.z + u : b.z + o;
      const y = b.y(x, z);
      if (y !== null) seams.push([x, y + 0.03, z, (R() - 0.5) * 0.02, alongX ? l : 0.07 + R() * 0.08, 1, alongX ? 0.07 + R() * 0.08 : l]);
    }
    // ponding, soot and tar repairs of every size
    for (let i = 0, n = times(14, 30); i < n; i++) {
      const p = spot(0.8, false);
      if (!p) continue;
      const s = 1.2 + R() ** 2 * 6.5;
      (i % 4 === 3 ? pale : dark).push([p.x, p.y + 0.02 + (i % 5) * 0.002, p.z, R() * 6.3, Math.min(s, b.w * 0.9), 1, Math.min(s * (0.5 + R() * 0.7), b.d * 0.9)]);
    }
    for (let i = 0, n = times(70, 5); i < n; i++) {
      const p = spot(1.2, false);
      const s = 2 + R() * 3;
      if (p) cracks.push([p.x, p.y + 0.034, p.z, R() * 6.3, s, 1, s]);
    }
    // junk people carried up and left
    for (let i = 0, n = times(9, 45); i < n; i++) {
      const p = spot(0.35, false);
      if (!p) continue;
      if (R() < 0.55) {
        const s = 0.14 + R() * 0.4;
        junk.push([p.x, p.y + s * 0.3, p.z, R() * 6.3, s * (0.8 + R()), s * 0.7, s]);
      } else planks.push([p.x, p.y + 0.05, p.z, R() * 6.3, 0.8 + R() * 1.6, 0.05, 0.07 + R() * 0.14]);
    }
    // washing left out on the line
    if (area > 60 && R() < 0.45) {
      const p = spot(2);
      if (p) {
        const yaw = quarter();
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        for (const row of [-0.7, 0.7]) {
          for (const e of [-1.9, 1.9]) posts.push([p.x + e * c + row * s, p.y + 0.9, p.z - e * s + row * c, 0, 0.06, 1.8, 0.06]);
          lines.push([p.x + row * s, p.y + 1.75, p.z + row * c, yaw, 3.8, 0.03, 0.03]);
          for (let u = -1.5; u < 1.6; u += 0.55 + R() * 0.5) cloth.push([p.x + u * c + row * s, p.y + 1.32, p.z - u * s + row * c, yaw, 0.4 + R() * 0.35, 0.6 + R() * 0.35, 1, (R() - 0.5) * 0.3]);
        }
      }
    }
    // a hoarding along one edge
    if (area > 110 && R() < 0.22) {
      const side = R() < 0.5 ? -1 : 1;
      const onX = R() < 0.5;
      const x = b.x + (onX ? side * (b.w / 2 - 0.5) : 0);
      const z = b.z + (onX ? 0 : side * (b.d / 2 - 0.5));
      const y = b.y(x, z);
      if (y !== null) boards.push([x, y, z, onX ? side * (Math.PI / 2) : side > 0 ? 0 : Math.PI, Math.min(1.3, (onX ? b.d : b.w) / 7), 1, 1]);
    }
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  const metal = B.pair('pole', { temp: 0.24, nvgColor: 0x47463f, noiseScale: 1.2, noiseAmp: 0.05 });
  const duct = skin(B.pair('duct', { temp: 0.19, nvgColor: 0x55584f, noiseScale: 1.4, noiseAmp: 0.05, solar: 0.06 }), 'metal_rust', 3.4, 0.14, 0.52);
  const rust = [0, 1].map((i) => skin(B.pair(`rust${i}`, { temp: [0.13, 0.19][i], nvgColor: [0x2e2a24, 0x4a463c][i], noiseScale: 0.9, noiseAmp: 0.07, solar: 0.05 }), 'metal_rust', 2.3, 0.3, 0.52));
  // sheets with real corrugation: ridges catch the sun, valleys do not
  const sheet = shape([[1, 0.03, 1, 0, 0, 0], ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => [0.07, 0.07, 1, x, 0.04, 0])]);
  rust.forEach((pair, i) => B.instances(sheet, pair, sheds[i], true));
  // casing, feet, two fan rings, louvres, control box
  B.instances(
    shape(
      [[2, 0.95, 1.3, 0, 0.7, 0], [2.08, 0.07, 1.38, 0, 1.2, 0], [0.12, 0.22, 1.3, -0.8, 0.11, 0], [0.12, 0.22, 1.3, 0.8, 0.11, 0], [0.5, 0.6, 0.18, 0.5, 0.65, 0.73], ...[0.4, 0.58, 0.76, 0.94].map((y) => [1.1, 0.05, 0.06, -0.35, y, 0.68])],
      [tube(0.42, 0.16, 12, -0.5, 1.3, 0), tube(0.42, 0.16, 12, 0.5, 1.3, 0)],
    ),
    duct,
    plant,
    true,
  );
  B.instances(shape([], [tube(0.34, 0.03, 12, -0.5, 1.39, 0), tube(0.34, 0.03, 12, 0.5, 1.39, 0)]), B.pair('fan', { temp: 0.27, nvgColor: 0x20221e }), plant);
  B.instances(shape([[1, 1, 1, 0, 0, 0], ...[-0.48, -0.16, 0.16, 0.48].map((x) => [0.03, 1.12, 1.12, x, 0, 0])]), duct, ducts, true);
  B.instances(shape([], [tube(0.09, 0.8, 7, 0, 0.4, 0), new THREE.CylinderGeometry(0.06, 0.24, 0.16, 8).translate(0, 0.86, 0)]), metal, vents, true);
  B.instances(shape([[1.6, 0.4, 0.1, 0, 0.2, 0.75], [1.6, 0.4, 0.1, 0, 0.2, -0.75], [0.1, 0.4, 1.6, 0.75, 0.2, 0], [0.1, 0.4, 1.6, -0.75, 0.2, 0], [0.06, 0.06, 1.5, 0, 0.4, 0], [1.5, 0.06, 0.06, 0, 0.4, 0]]), metal, skylights, true);
  B.instances(new THREE.BoxGeometry(1.45, 0.04, 1.45).translate(0, 0.34, 0), B.pair('skyglass', { temp: 0.07, nvgColor: 0x10130f, roughness: 0.25, noiseAmp: 0.03 }), skylights);
  B.instances(box, metal, posts);
  B.instances(box, skin(B.pair('knee', { temp: 0.17, nvgColor: 0x3d403a, noiseAmp: 0.05, solar: 0.05 }), 'wall_plaster_grime', 4, 0.24, 0.75), knee, true);
  const seam = B.instances(flat(), B.pair('seam', { temp: 0.05, nvgColor: 0x0c0d0b, noiseScale: 1.6, noiseAmp: 0.05, solar: 0, transparent: true, opacity: 0.75, polygonOffset: true }), seams);
  if (seam) seam.renderOrder = 1;
  marks(B, 'roofdark', 'decal_stain', 0.045, 0.7, dark);
  marks(B, 'roofpale', 'decal_stain', 0.18, 0.5, pale);
  marks(B, 'roofcrack', 'decal_branch', 0.02, 0.8, cracks, 2);
  B.instances(box, B.pair('junk', { temp: 0.17, nvgColor: 0x3a3b35, noiseScale: 2.2, noiseAmp: 0.14, solar: 0.06 }), junk, true);
  B.instances(box, B.pair('plank', { temp: 0.2, nvgColor: 0x4a4434, noiseScale: 1.6, noiseAmp: 0.12 }), planks);
  B.instances(box, B.pair('wire', { temp: 0.05, nvgColor: 0x050505 }), lines);
  B.instances(swayHanging(new THREE.PlaneGeometry(1, 1, 3, 4), 0.5, -0.5, 0.12, 0.07), B.pair('cloth', { temp: 0.27, nvgColor: 0x7c7e78, noiseScale: 3, noiseAmp: 0.14, side: THREE.DoubleSide }), cloth, true);
  // frame, back struts and face of the hoarding
  B.instances(
    shape([...[-2.8, -0.95, 0.95, 2.8].map((x) => [0.12, 3.9, 0.12, x, 1.95, 0]), ...[1, 3.8].map((y) => [6, 0.1, 0.1, 0, y, 0]), ...[-2.8, 0, 2.8].map((x) => [0.08, 0.08, 1.5, x, 1, -0.75])]),
    metal,
    boards,
    true,
  );
  B.instances(new THREE.BoxGeometry(6, 2.7, 0.08).translate(0, 2.45, 0.1), skin(B.pair('hoarding', { temp: 0.2, nvgColor: 0x55564e, noiseAmp: 0.08, solar: 0.04 }), 'wall_plaster_grime', 3.2, 0.34, 0.75), boards, true);
}

/** condensers, balconies, pipes, cages, cable runs, banners and dirt on the walls that look onto a street */
export function addFacadeDetail(B: DressingBuilder, faces: Face[], R: () => number) {
  const condensers: number[][] = [];
  const balconies: number[][] = [];
  const pipes: number[][] = [];
  const cages: number[][] = [];
  const cables: number[][] = [];
  const banners: number[][] = [];
  const streaks: number[][] = [];
  const shutters: number[][] = [];
  const bags: number[][] = [];
  for (const [fx, fz, nx, nz, span, h] of faces) {
    const yaw = Math.atan2(nx, nz);
    /** point on the wall: s along it, `out` metres off it */
    const at = (s: number, y: number, out: number) => [fx + (nx ? 0 : s) + nx * out, y, fz + (nx ? s : 0) + nz * out, yaw];
    const edge = span / 2 - 0.8;
    for (let y = 4.3; y < h - 1.2; y += 3) {
      for (let s = -edge; s < edge; s += 1.9 + R() * 1.5) {
        const roll = R();
        if (roll < 0.3) condensers.push([...at(s, y - 0.7 + R() * 0.3, 0.3), 1, 1, 1]);
        else if (roll < 0.42 && Math.abs(s) < edge - 1.2) balconies.push([...at(s, y - 1, 0), 0.8 + R() * 0.5, 1, 1]);
        else if (roll < 0.58) cages.push([...at(s, y + 0.3, 0.2), 1, 1, 1]);
        if (R() < 0.28) {
          const l = 1.2 + R() * 2.4;
          streaks.push([...at(s + R(), Math.max(l / 2 + 0.2, y - l * 0.4), 0.16), 0.5 + R() * 0.9, l, 1]);
        }
      }
      if (R() < 0.7) cables.push([...at((R() - 0.5) * span * 0.2, y - 1.35, 0.2), span * (0.5 + R() * 0.4), 0.05, 0.05, 0, (R() - 0.5) * 0.02]);
    }
    for (let s = -edge; s < edge; s += 5 + R() * 6) {
      pipes.push([...at(s, h / 2, 0.2), 1, h, 1]);
      if (h > 8 && R() < 0.35) banners.push([...at(s + 1.2, h * 0.55, 0.32), 0.8 + R() * 0.5, 2.4 + R() * 1.8, 1, 0.04]);
    }
    for (let s = -edge + 1; s < edge - 1; s += 3.4 + R() * 2.4) if (R() < 0.5) shutters.push([...at(s, 1.25, 0.14), 2.3 + R() * 0.6, 1, 1]);
    // rubbish heaped at the foot of the wall
    for (let s = -edge; s < edge; s += 2.2 + R() * 3.5) {
      if (R() < 0.35) continue;
      for (let i = 0; i < 2 + R() * 4; i++) {
        const k = 0.28 + R() * 0.2;
        const p = at(s + (R() - 0.5) * 1.3, k * 0.35 + (i > 3 ? 0.25 : 0), WALL_REACH - k / 2 + 0.05);
        bags.push([p[0], p[1], p[2], R() * 6, k, k * 0.8, k * (0.9 + R() * 0.4)]);
      }
    }
  }
  const metal = B.pair('pole', { temp: 0.24, nvgColor: 0x47463f, noiseScale: 1.2, noiseAmp: 0.05 });
  const dim = B.pair('dim', { temp: 0.13, nvgColor: 0x2a2c27, noiseScale: 1.2, noiseAmp: 0.07 });
  B.instances(shape([[0.85, 0.6, 0.34, 0, 0, 0], [0.9, 0.04, 0.4, 0, -0.33, 0]], [new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10).rotateX(Math.PI / 2).translate(-0.12, 0, 0.19)]), B.pair('condenser', { temp: 0.34, nvgColor: 0x54574f, noiseScale: 2, noiseAmp: 0.1 }), condensers, true);
  // slab, rail and bars
  B.instances(
    shape([[2.4, 0.14, 0.95, 0, 0, 0.47], [2.4, 0.06, 0.06, 0, 0.95, 0.92], [0.06, 0.06, 0.95, -1.17, 0.95, 0.47], [0.06, 0.06, 0.95, 1.17, 0.95, 0.47], ...Array.from({ length: 9 }, (_, i) => [0.04, 0.9, 0.04, -1.17 + i * 0.2925, 0.5, 0.92])]),
    dim,
    balconies,
    true,
  );
  B.instances(shape([...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => [0.04, 1.5, 0.04, x, 0, 0.1]), ...[-0.7, 0, 0.7].map((y) => [1.3, 0.04, 0.04, 0, y, 0.1]), [1.4, 0.05, 0.3, 0, 0.8, 0]]), metal, cages);
  B.instances(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), dim, pipes, true);
  B.instances(new THREE.BoxGeometry(1, 1, 1), B.pair('wire', { temp: 0.05, nvgColor: 0x050505 }), cables);
  B.instances(swayHanging(new THREE.PlaneGeometry(1, 1, 3, 10), 0.5, -0.5, 0.06, 0.08), B.pair('cloth', { temp: 0.27, nvgColor: 0x7c7e78, noiseScale: 3, noiseAmp: 0.14, side: THREE.DoubleSide }), banners, true);
  B.instances(shape([[1, 2.4, 0.06, 0, 0, 0], ...Array.from({ length: 8 }, (_, i) => [1, 0.05, 0.1, 0, -1.05 + i * 0.3, 0]), [1.04, 0.24, 0.24, 0, 1.3, 0.04]]), skin(B.pair('shutter', { temp: 0.15, nvgColor: 0x34362f, noiseAmp: 0.06 }), 'metal_rust', 2.1, 0.22, 0.52), shutters);
  B.instances(new THREE.IcosahedronGeometry(0.6, 1), B.pair('bag', { temp: 0.16, nvgColor: 0x161815, roughness: 0.4, noiseScale: 3, noiseAmp: 0.14, solar: 0.07 }), bags, true);
  const m = B.instances(new THREE.PlaneGeometry(1, 1), B.pair('streak', { temp: 0.05, nvgColor: 0x0c0d0b, transparent: true, opacity: 0.5, solar: 0, alphaMap: surfaceTexture('decal_stain'), polygonOffset: true }), streaks);
  if (m) m.renderOrder = 1;
}

/** blank party walls above the neighbours: grime, pipes, small vents, cable runs and a condenser here and there */
export function addGableDetail(B: DressingBuilder, walls: Face[], R: () => number) {
  const streaks: number[][] = [];
  const pipes: number[][] = [];
  const holes: number[][] = [];
  const condensers: number[][] = [];
  for (const [fx, fz, nx, nz, span, h] of walls) {
    const yaw = Math.atan2(nx, nz);
    const at = (s: number, y: number, out: number) => [fx + (nx ? 0 : s) + nx * out, y, fz + (nx ? s : 0) + nz * out, yaw];
    const edge = span / 2 - 0.6;
    for (let i = 0; i < span / 1.1; i++) {
      const l = 1.6 + R() * Math.min(5, h * 0.5);
      streaks.push([...at((R() - 0.5) * 2 * edge, h - l * (0.35 + R() * 0.5), 0.1), 0.7 + R() * 1.8, l, 1]);
    }
    for (let s = -edge; s < edge; s += 3 + R() * 5) pipes.push([...at(s, h / 2, 0.14), 1, h, 1]);
    for (let y = h - 2; y > 1; y -= 3)
      for (let s = -edge + R() * 2; s < edge; s += 2.6 + R() * 3) {
        if (R() < 0.45) holes.push([...at(s, y, 0.08), 0.5 + R() * 0.6, 0.5 + R() * 0.8, 0.14]);
        else if (R() < 0.3) condensers.push([...at(s, y, 0.28), 1, 1, 1]);
      }
  }
  const m = B.instances(new THREE.PlaneGeometry(1, 1), B.pair('streak', { temp: 0.05, nvgColor: 0x0c0d0b, transparent: true, opacity: 0.5, solar: 0, alphaMap: surfaceTexture('decal_stain'), polygonOffset: true }), streaks);
  if (m) m.renderOrder = 1;
  B.instances(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), B.pair('dim', { temp: 0.13, nvgColor: 0x2a2c27, noiseScale: 1.2, noiseAmp: 0.07 }), pipes, true);
  B.instances(new THREE.BoxGeometry(1, 1, 1), B.pair('skyglass', { temp: 0.07, nvgColor: 0x10130f, roughness: 0.25, noiseAmp: 0.03 }), holes);
  B.instances(new THREE.BoxGeometry(0.85, 0.6, 0.34), B.pair('condenser', { temp: 0.34, nvgColor: 0x54574f, noiseScale: 2, noiseAmp: 0.1 }), condensers, true);
}

/** road repairs, skid marks, manholes, puddles, broken slabs, dropped cables and rubble drifts: nothing over a kerb's height */
export function addGroundDetail(B: DressingBuilder, areas: Rect[], R: () => number, open: (x: number, z: number) => boolean = () => true) {
  const repairs: number[][] = [];
  const skids: number[][] = [];
  const covers: number[][] = [];
  const pools: number[][] = [];
  const slabs: number[][] = [];
  const grit: number[][] = [];
  const cards: number[][] = [];
  const cables: THREE.BufferGeometry[] = [];
  for (const w of areas) {
    const W = w.x1 - w.x0;
    const D = w.z1 - w.z0;
    const area = W * D;
    const each = (per: number, max: number, fn: (x: number, z: number, i: number) => void) => {
      for (let i = 0, n = Math.min(max, Math.round(area / per)); i < n; i++) {
        const x = w.x0 + R() * W;
        const z = w.z0 + R() * D;
        if (open(x, z)) fn(x, z, i);
      }
    };
    const along = D > W ? 0 : Math.PI / 2;
    // trenches cut for pipes, filled with fresher (darker) asphalt
    each(150, 60, (x, z) => repairs.push([x, 0.026, z, along + (R() < 0.3 ? Math.PI / 2 : 0) + (R() - 0.5) * 0.06, 0.8 + R() * 1.6, 1, 2 + R() * 5]));
    each(170, 60, (x, z) => {
      const yaw = along + (R() - 0.5) * 0.7;
      const l = 4 + R() * 8;
      for (const o of [-0.75, 0.75]) skids.push([x + Math.cos(yaw) * o, 0.029, z - Math.sin(yaw) * o, yaw, 0.2, 1, l]);
    });
    each(260, 40, (x, z) => covers.push([x, 0.03, z, R() * 6, 1, 1, 1]));
    each(75, 120, (x, z) => pools.push([x, 0.031, z, R() * 6, 1.5 + R() * 4, 1, 1 + R() * 2.4]));
    each(110, 80, (x, z) => {
      for (let i = 0; i < 4 + R() * 5; i++) {
        const s = 0.35 + R() * 0.7;
        slabs.push([x + (R() - 0.5) * 2.4, 0.03, z + (R() - 0.5) * 2.4, R() * 6, s, 0.09, s * (0.5 + R() * 0.5), (R() - 0.5) * 0.14, (R() - 0.5) * 0.14]);
      }
    });
    each(38, 260, (x, z) => {
      const r = 0.5 + R() * 1.5;
      for (let i = 0; i < 9; i++) {
        const a = R() * 6.3;
        const s = 0.05 + R() * 0.13;
        grit.push([x + Math.cos(a) * r * R(), s * 0.3, z + Math.sin(a) * r * R(), R() * 6, s * (1 + R()), s * 0.7, s]);
      }
    });
    each(70, 120, (x, z) => cards.push([x, 0.05, z, R() * 6, 0.5 + R() * 0.8, 0.03, 0.4 + R() * 0.5, (R() - 0.5) * 0.08]));
    each(420, 16, (x, z) => {
      const pts = [new THREE.Vector3(x, 0.05, z)];
      let a = R() * 6.3;
      for (let i = 0; i < 6; i++) {
        a += (R() - 0.5) * 1.6;
        const q = pts[i];
        pts.push(new THREE.Vector3(q.x + Math.cos(a) * 1.3, 0.05, q.z + Math.sin(a) * 1.3));
      }
      cables.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.03, 3, false));
    });
  }
  const paint = (key: string, temp: number, opacity: number, geo: THREE.BufferGeometry, list: number[][]) => {
    const m = B.instances(geo, B.pair(key, { temp, nvgColor: 0x0c0d0b, transparent: true, opacity, noiseScale: 1.4, noiseAmp: 0.07, solar: 0, polygonOffset: true }), list);
    if (m) m.renderOrder = 1;
  };
  paint('repair', 0.06, 0.42, flat(), repairs);
  paint('skid', 0.03, 0.38, flat(), skids);
  marks(B, 'pool', 'decal_stain', 0.04, 0.65, pools);
  const steel = B.pair('cover', { temp: 0.2, nvgColor: 0x3a3e3a, noiseScale: 3, noiseAmp: 0.1, polygonOffset: true });
  B.instances(new THREE.RingGeometry(0.31, 0.4, 16).rotateX(-Math.PI / 2), steel, covers);
  B.instances(shape([[0.5, 0.01, 0.05, 0, 0, 0], [0.5, 0.01, 0.05, 0, 0, 0.13], [0.5, 0.01, 0.05, 0, 0, -0.13]]), steel, covers);
  const box = new THREE.BoxGeometry(1, 1, 1);
  // broken plates of asphalt: uneven five-sided slabs
  B.instances(new THREE.CylinderGeometry(0.62, 0.7, 1, 5), B.pair('slab', { temp: 0.12, nvgColor: 0x30332e, noiseScale: 1.8, noiseAmp: 0.1, solar: 0.07 }), slabs, true);
  B.instances(box, B.pair('grit', { temp: 0.16, nvgColor: 0x3f413b, noiseScale: 2, noiseAmp: 0.12, solar: 0.05 }), grit);
  B.instances(box, B.pair('card', { temp: 0.16, nvgColor: 0x5a5546, noiseScale: 2, noiseAmp: 0.08 }), cards);
  const m = cables.length ? mergeGeometries(cables) : null;
  for (const g of cables) g.dispose();
  if (m) B.mesh(m, B.pair('wire', { temp: 0.05, nvgColor: 0x050505 }));
}

/** what lies on top of the containers, [x, top y, z, yaw, width, length] */
export function addContainerTops(B: DressingBuilder, tops: number[][], R: () => number) {
  const rust: number[][] = [];
  const grooves: number[][] = [];
  const junk: number[][] = [];
  const tarps: number[][] = [];
  const text: number[][] = [];
  for (const [x, y, z, yaw, w, l] of tops) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const put = (list: number[][], u: number, v: number, dy: number, turn: number, sx: number, sy: number, sz: number) => list.push([x + u * c + v * s, y + dy, z - u * s + v * c, yaw + turn, sx, sy, sz]);
    for (let v = -l / 2 + 0.3; v < l / 2 - 0.2; v += 0.42) put(grooves, 0, v, 0.012, 0, w * 0.9, 1, 0.13);
    for (let i = 0; i < 3 + R() * 3; i++) put(rust, (R() - 0.5) * w * 0.5, (R() - 0.5) * l * 0.8, 0.02 + i * 0.002, R() * 6, 0.8 + R() * 1.1, 1, 0.8 + R() * 1.1);
    for (let i = 0; i < R() * 5; i++) put(junk, (R() - 0.5) * w * 0.7, (R() - 0.5) * l * 0.8, 0.1, R() * 6, 0.25 + R() * 0.5, 0.2, 0.25 + R() * 0.4);
    if (R() < 0.35) put(tarps, 0, (R() - 0.5) * l * 0.4, 0.04, (R() - 0.5) * 0.1, w * 1.02, 0.05, l * (0.25 + R() * 0.25));
    if (R() < 0.7) for (let i = 0; i < 6; i++) put(text, -w * 0.25 + i * 0.22, l / 2 - 0.9, 0.022, 0, 0.12, 1, 0.42);
  }
  const groove = B.instances(flat(), B.pair('groove', { temp: 0.06, nvgColor: 0x141613, transparent: true, opacity: 0.6, solar: 0, polygonOffset: true }), grooves);
  if (groove) groove.renderOrder = 1;
  marks(B, 'conrust', 'decal_stain', 0.05, 0.7, rust, 2);
  B.instances(new THREE.BoxGeometry(1, 1, 1), B.pair('junk', { temp: 0.17, nvgColor: 0x3a3b35, noiseScale: 2.2, noiseAmp: 0.14, solar: 0.06 }), junk, true);
  B.instances(new THREE.BoxGeometry(1, 1, 1), B.pair('tarp', { temp: 0.12, nvgColor: 0x23261f, noiseScale: 2.4, noiseAmp: 0.12, solar: 0.06 }), tarps, true);
  B.instances(flat(), B.pair('stencil', { temp: 0.3, nvgColor: 0x7c7e78, noiseScale: 3, noiseAmp: 0.1, polygonOffset: true }), text);
}
