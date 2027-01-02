// STREET DRESSING — gives the side-op maps and the FOB avenue Mission 0's level of detail (Tawan, 2026-12-22):
// its cars, lamps, bins and crates, cracked and stained asphalt, paper and rubble, power lines, signs and awnings,
// busy rooftops, plus the drifting fog, paper and smoke (streetAtmosphere.ts).
//
// Nothing here has collision, so nothing here may stand where a body walks: tall props keep within WALL_GAP of a
// wall (paths stay CAR_NAV_R = 0.62 m off walls), everything else lies flat, hangs overhead or sits on a roof.
// Cars replace the generator's own 'car' blocks and are scaled into them, so the nav grid stays true.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaLayout, Block, Rect } from '../../game/arena';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { swayPaper, swayWire } from '../fx/sway';
import { surfaceTexture } from './cityKit';
import { MARK_KINDS, markLook, markSize, type GroundMark } from './fobTextures';
import { addContainerTops, addFacadeDetail, addGableDetail, addGroundDetail, addRoofDetail, skin, type Face } from './streetDetail';
import { createAtmosphere, type AtmosphereFrame } from './streetAtmosphere';
import { buildThemedArena, themeHandles, themeOf } from './districtArena';
import { DETAIL, districtPiece, THEMES } from './districtKit';
import { instanceStreetPieces, type StreetKit, type StreetPiece, type StreetPlacement } from './streetKit';

export interface StreetDressing {
  group: THREE.Group;
  update: (f: AtmosphereFrame) => void;
  dispose: () => void;
}

const WALL_GAP = 0.32;
const POLE_H = 9;
/** wire radius: thin enough to read as cable, thick enough to survive the 640x512 sensor */
const WIRE_R = 0.026;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** block kinds this module draws with Mission 0's models (arenaMesh skips them when the kit is in) */
export const dressingHandles = (k: Block, kit: StreetKit) =>
  k.kind === 'container' || k.kind === 'fence' || (k.kind === 'car' && kit.vehicles.car.length > 0) || (k.kind === 'crate' && kit.crates.length > 0) || (k.kind === 'dumpster' && kit.furniture.has('dumpster_full_lid_open.glb'));

/** shared instancing / bookkeeping for one dressed map */
export class DressingBuilder {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.Mesh[] = [];
  private readonly geos = new Set<THREE.BufferGeometry>();
  private readonly pairs = new Map<string, DualMaterialPair>();
  private readonly d = new THREE.Object3D();
  constructor(readonly reg: MaterialRegistry, name: string) {
    this.group.name = name;
  }

  pair(key: string, opts: Parameters<MaterialRegistry['createDualMaterial']>[0]) {
    let p = this.pairs.get(key);
    if (!p) this.pairs.set(key, (p = this.reg.createDualMaterial(opts)));
    return p;
  }
  /** [x, y, z, yaw, sx, sy, sz, rx?, rz?] per instance */
  instances(geo: THREE.BufferGeometry, pair: DualMaterialPair, list: number[][], shadows = false) {
    this.geos.add(geo);
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, pair.thermal, list.length);
    const d = this.d;
    list.forEach(([x, y, z, ry, sx, sy, sz, rx = 0, rz = 0], i) => {
      d.position.set(x, y, z);
      d.rotation.set(rx, ry, rz, 'YXZ');
      d.scale.set(sx, sy, sz);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    });
    m.castShadow = shadows;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    this.add(m, pair);
    return m;
  }
  mesh(geo: THREE.BufferGeometry, pair: DualMaterialPair) {
    this.geos.add(geo);
    const m = new THREE.Mesh(geo, pair.thermal);
    this.add(m, pair);
    return m;
  }
  pieces(list: StreetPlacement[]) {
    const out = instanceStreetPieces(this.reg, list, (temp, nvg) => this.pair(`piece|${temp}|${nvg}`, { temp, nvgColor: nvg, noiseScale: 0.4, noiseAmp: 0.04, solar: 0.04 }));
    for (const m of out) {
      this.meshes.push(m);
      this.group.add(m);
    }
    return out;
  }
  private add(m: THREE.Mesh, pair: DualMaterialPair) {
    this.reg.bind(m, pair);
    this.meshes.push(m);
    this.group.add(m);
  }
  dispose() {
    for (const m of this.meshes) {
      this.reg.unbind(m);
      (m as THREE.InstancedMesh).dispose?.();
    }
    for (const g of this.geos) g.dispose(); // the kit's own geometry is shared and stays
    for (const p of this.pairs.values()) {
      p.thermal.dispose();
      p.nvg.dispose();
    }
    this.group.removeFromParent();
  }
}

/** Mission 0's decal sheet: web crack, branching crack, pothole, oil stain */
export function addRoadDecals(B: DressingBuilder, spots: { x: number; z: number }[], R: () => number) {
  const kinds = ['decal_web', 'decal_branch', 'decal_pothole', 'decal_stain', 'decal_branch'];
  kinds.forEach((name, k) => {
    const pair = B.pair(`decal${k}`, { temp: k === 3 ? 0.06 : 0.02, nvgColor: 0x050505, noiseAmp: 0.02, solar: 0, transparent: true, opacity: k === 3 ? 0.6 : 0.95, alphaMap: surfaceTexture(name), polygonOffset: true });
    const list = spots.filter((_, i) => i % kinds.length === k);
    const m = B.instances(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      pair,
      list.map((p) => {
        const sz = k === 2 ? 0.9 + R() * 1.1 : k === 3 ? 1.4 + R() * 1.8 : 2.2 + R() * 3.2;
        return [p.x, 0.035 + k * 0.002, p.z, R() * Math.PI * 2, sz, 1, sz * (0.7 + R() * 0.6)];
      }),
    );
    if (m) m.renderOrder = 1;
  });
  addGroundMarks(B, spots.filter((_, i) => i % 4 === 1));
}

/** blood, tyre and blast marks (Tawan's sheet). Own dice, so the rest of the map stays where it was. */
export function addGroundMarks(B: DressingBuilder, spots: { x: number; z: number }[]) {
  const R = rng(0x3a7c + spots.length);
  // more tyre and blast marks than blood
  const kinds: GroundMark[] = ['decal_tyres', 'decal_blast', 'decal_blood', 'decal_tyres', 'decal_drag', 'decal_blast'];
  MARK_KINDS.forEach((kind, k) => {
    const m = B.instances(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      B.pair(kind, markLook(kind)),
      spots.filter((_, i) => kinds[i % kinds.length] === kind).map((p) => {
        const size = markSize(kind, R());
        return [p.x, 0.044 + k * 0.001, p.z, R() * Math.PI * 2, size, 1, size];
      }),
    );
    if (m) m.renderOrder = 1;
  });
}

/** paper (whole sheets and scraps, flat on the road) and chunks of plaster / glass, as thick as in Mission 0 */
export function addLitter(B: DressingBuilder, areas: Rect[], R: () => number, max = 1400) {
  const papers: number[][] = [];
  const chunks: number[][] = [];
  for (const w of areas) {
    const n = Math.round((w.x1 - w.x0) * (w.z1 - w.z0) * 0.115);
    for (let i = 0; i < n; i++) {
      const x = w.x0 + R() * (w.x1 - w.x0);
      const z = w.z0 + R() * (w.z1 - w.z0);
      if (R() < 0.62) {
        const s = R() < 0.25 ? 0.55 + R() * 0.3 : 0.85 + R() * 0.3;
        papers.push([x, 0.045 + R() * 0.01, z, R() * Math.PI * 2, s, 1, s, (R() - 0.5) * 0.25, (R() - 0.5) * 0.25]);
      } else {
        const s = 0.05 + R() * 0.14;
        chunks.push([x, s * 0.3, z, R() * Math.PI * 2, s * (1 + R()), s * 0.55, s, R() * 0.6, R() * 0.6]);
      }
    }
  }
  B.instances(swayPaper(new THREE.PlaneGeometry(0.21, 0.297).rotateX(-Math.PI / 2)), B.pair('paper', { temp: 0.23, nvgColor: 0xb8b8b2, side: THREE.DoubleSide, noiseAmp: 0.01 }), papers.slice(0, max));
  B.instances(new THREE.BoxGeometry(1, 1, 1), B.pair('chunk', { temp: 0.21, nvgColor: 0x4a4b45, noiseScale: 0.4, noiseAmp: 0.04, solar: 0.04 }), chunks.slice(0, max));
}

export interface Roof {
  x: number;
  z: number;
  w: number;
  d: number;
  /** height at a point of the roof (null = nothing solid there) */
  y: (x: number, z: number) => number | null;
}
/** water tanks on legs, antennas, dishes, stair heads, pipe runs and rusty tin covers */
export function addRooftops(B: DressingBuilder, roofs: Roof[], R: () => number) {
  const metal = B.pair('pole', { temp: 0.24, nvgColor: 0x47463f, noiseScale: 1.2, noiseAmp: 0.05 });
  const tank = B.pair('tank', { temp: 0.2, nvgColor: 0x4a4c46, noiseScale: 1.5, noiseAmp: 0.09 });
  const hut = B.pair('hut', { temp: 0.17, nvgColor: 0x575b53, noiseScale: 0.4, noiseAmp: 0.07, solar: 0.05 });
  const tin = B.pair('tin', { temp: 0.14, nvgColor: 0x4a443a, noiseScale: 1.8, noiseAmp: 0.1, solar: 0.07 });
  skin(hut, 'wall_plaster_grime', 3.5, 0.3, 0.75).thermal.uniforms.uTopCool.value = 0.05;
  skin(tin, 'metal_rust', 2.3, 0.3, 0.52);
  const tanks: number[][] = [];
  const legs: number[][] = [];
  const masts: number[][] = [];
  const dishes: number[][] = [];
  const huts: number[][] = [];
  const pipes: number[][] = [];
  const ribs: number[][] = [];
  const covers: number[][] = [];
  for (const b of roofs) {
    if (b.w < 5 || b.d < 5) continue;
    const area = b.w * b.d;
    const at = (inset: number) => {
      const x = b.x + (R() - 0.5) * Math.max(0, b.w - inset * 2);
      const z = b.z + (R() - 0.5) * Math.max(0, b.d - inset * 2);
      return { x, z, y: b.y(x, z) };
    };
    for (let i = 0; i < Math.min(4, Math.ceil(area / 200)); i++) {
      const p = at(2);
      if (p.y === null) continue;
      tanks.push([p.x, p.y + 1.35, p.z, 0, 1, 1, 1]);
      for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) legs.push([p.x + lx, p.y + 0.4, p.z + lz, 0, 1, 1, 1]);
    }
    for (let i = 0; i < Math.min(6, Math.ceil(area / 110)); i++) {
      const p = at(1);
      if (p.y !== null) masts.push([p.x, p.y, p.z, 0, 1, 2 + R() * 4, 1]);
    }
    for (let i = 0; i < Math.min(4, Math.ceil(area / 180)); i++) {
      const p = at(1.5);
      if (p.y !== null) dishes.push([p.x, p.y + 0.7, p.z, R() * Math.PI * 2, 1, 1, 1, 1.1]);
    }
    // the stair head, against one side
    if (area > 70 && R() < 0.8) {
      const p = at(2.4);
      if (p.y !== null) huts.push([p.x, p.y + 1.2, p.z, R() < 0.5 ? 0 : Math.PI / 2, 2.6, 2.4, 3.4]);
    }
    // pipe / cable-tray runs across the roof
    for (let i = 0; i < Math.min(3, Math.ceil(area / 150)); i++) {
      const p = at(1);
      if (p.y === null) continue;
      const alongX = R() < 0.5;
      // stepped roofs: a run that would hang in the air is left out
      const ends = [-0.38, 0, 0.38].map((t) => (alongX ? b.y(b.x + t * b.w, p.z) : b.y(p.x, b.z + t * b.d)));
      if (ends.some((e) => e === null || Math.abs(e - p.y!) > 0.25)) continue;
      pipes.push([alongX ? b.x : p.x, p.y + 0.18, alongX ? p.z : b.z, 0, alongX ? b.w * 0.8 : 0.16, 0.16, alongX ? 0.16 : b.d * 0.8]);
    }
    // a corrugated lean-to someone built up there
    if (area > 90 && R() < 0.65) {
      const p = at(3.2);
      if (p.y === null) continue;
      const yaw = R() < 0.5 ? 0 : Math.PI / 2;
      const w = 3.6 + R() * 2;
      const l = 3.4 + R() * 1.6;
      const tilt = 0.1 + R() * 0.08;
      covers.push([p.x, p.y + 1.9, p.z, yaw, w, 0.06, l, tilt]);
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (let u = -w / 2 + 0.2; u < w / 2; u += 0.42) ribs.push([p.x + u * c, p.y + 1.95, p.z - u * s, yaw, 0.12, 0.07, l, tilt]);
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const ux = lx * (w / 2 - 0.2);
        const uz = lz * (l / 2 - 0.3);
        legs.push([p.x + ux * c + uz * s, p.y + 0.95, p.z - ux * s + uz * c, 0, 1, 2.3, 1]);
      }
    }
  }
  B.instances(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10), tank, tanks, true);
  const box = new THREE.BoxGeometry(1, 1, 1);
  B.instances(new THREE.BoxGeometry(0.08, 0.8, 0.08), metal, legs);
  B.instances(new THREE.CylinderGeometry(0.03, 0.05, 1, 4).translate(0, 0.5, 0), metal, masts);
  B.instances(new THREE.SphereGeometry(0.45, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.35), tank, dishes);
  B.instances(box, hut, huts, true);
  B.instances(box, B.pair('pipe', { temp: 0.17, nvgColor: 0x3a3b35, noiseScale: 1.2, noiseAmp: 0.08 }), pipes);
  B.instances(box, tin, covers, true);
  B.instances(box, tin, ribs);
}

/** poles with cross arms and transformers, strung together with sagging bundles; `across` = extra spans over the street */
export function addPowerLines(B: DressingBuilder, rows: { x: number; z: number; yaw: number }[][], across: [THREE.Vector3, THREE.Vector3][], R: () => number, poleH = POLE_H) {
  const pole = B.pair('pole', { temp: 0.24, nvgColor: 0x47463f, noiseScale: 1.2, noiseAmp: 0.05 });
  const wirePair = B.pair('wire', { temp: 0.05, nvgColor: 0x050505 });
  const trafo = B.pair('trafo', { temp: 0.48, nvgColor: 0x3d403a, roughness: 0.6, metalness: 0.4 });
  const all = rows.flat();
  B.instances(new THREE.CylinderGeometry(0.1, 0.15, poleH, 7).translate(0, poleH / 2, 0), pole, all.map((p) => [p.x, 0, p.z, 0, 1, 1, 1]), true);
  B.instances(new THREE.BoxGeometry(1.5, 0.1, 0.1), pole, all.map((p) => [p.x, poleH - 0.6, p.z, p.yaw, 1, 1, 1]));
  B.instances(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8), trafo, all.filter((_, i) => i % 3 === 1).map((p) => [p.x, poleH - 2.1, p.z, 0, 1, 1, 1]), true);
  const geos: THREE.BufferGeometry[] = [];
  const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const n = Math.max(6, Math.ceil(a.distanceTo(b) / 1.6));
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      pts.push(new THREE.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)));
    }
    geos.push(swayWire(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, WIRE_R, 3, false), sag));
  };
  for (const row of rows)
    for (let i = 1; i < row.length; i++) {
      const p = row[i - 1];
      const q = row[i];
      if (Math.hypot(p.x - q.x, p.z - q.z) > 34) continue;
      const strands = 3 + Math.floor(R() * 3);
      for (let s = 0; s < strands; s++) {
        const off = (s - (strands - 1) / 2) * 0.3;
        const h = poleH - 0.55 - (s % 2) * 0.35;
        const ox = Math.cos(p.yaw) * off;
        const oz = -Math.sin(p.yaw) * off;
        wire(new THREE.Vector3(p.x + ox, h, p.z + oz), new THREE.Vector3(q.x + ox, h, q.z + oz), 0.35 + R() * 1.1);
      }
    }
  for (const [a, b] of across) for (let s = 0; s < 1 + Math.floor(R() * 3); s++) wire(a.clone().setY(a.y - s * 0.3), b.clone().setY(b.y - s * 0.25), 0.4 + R() * 0.9);
  if (!geos.length) return;
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  if (merged) B.mesh(merged, wirePair).name = 'PowerLines';
}

/** shop signs, blade signs and awnings on faces that look onto a street; [x, z, nx, nz, span, height] */
export function addShopfronts(B: DressingBuilder, faces: [number, number, number, number, number, number][], R: () => number) {
  const signs: number[][] = [];
  const awnings: number[][] = [];
  for (const [fx, fz, nx, nz, span, h] of faces) {
    const ax = nx !== 0 ? 0 : 1;
    const az = nx !== 0 ? 1 : 0;
    const yaw = Math.atan2(nx, nz);
    for (let s = -span / 2 + 2; s < span / 2 - 1.5; s += 4 + R() * 3) {
      const cx = fx + ax * s + nx * 0.22;
      const cz = fz + az * s + nz * 0.22;
      if (h > 5.5 && R() < 0.75) signs.push([cx, 3.6 + R() * 0.9, cz, yaw, 2.2 + R() * 1.8, 0.7 + R() * 0.6, 1]);
      if (R() < 0.55) awnings.push([cx + nx * 0.55, 2.75, cz + nz * 0.55, yaw, 2.6 + R() * 1.4, 1, 1, 0.28]);
      if (h > 8.5 && R() < 0.25) signs.push([cx + nx * 0.6, 5 + R() * 2, cz + nz * 0.6, yaw + Math.PI / 2, 1.1, 1.8 + R(), 1]);
    }
  }
  B.instances(new THREE.BoxGeometry(1, 1, 0.12), B.pair('sign', { temp: 0.33, nvgColor: 0x2e322d, noiseScale: 2, noiseAmp: 0.08, solar: 0.06 }), signs, true);
  B.instances(new THREE.BoxGeometry(1, 0.06, 1.2), skin(B.pair('awning', { temp: 0.17, nvgColor: 0x3a3b35, noiseScale: 2.4, noiseAmp: 0.08 }), 'metal_rust', 1.9, 0.32, 0.52), awnings, true);
}

/** street lamps (pole at the spot, arm along yaw) with hot heads */
export function addLamps(B: DressingBuilder, kit: StreetKit, spots: { x: number; z: number; yaw: number }[]) {
  const lamp = kit.furniture.get('street_light.glb');
  if (!lamp) return;
  B.pieces(spots.map((p) => ({ piece: lamp, x: p.x, z: p.z, yaw: p.yaw, temp: 0.3, detail: 0.32 })));
  B.instances(
    new THREE.BoxGeometry(0.45, 0.16, 0.3),
    B.pair('lampHead', { temp: 0.9, nvgColor: 0xffd08a, nvgEmissive: 0xffa040, nvgEmissiveIntensity: 2.2 }),
    spots.map((p) => [p.x + Math.sin(p.yaw) * 1.75, 6.25, p.z + Math.cos(p.yaw) * 1.75, p.yaw, 1, 1, 1]),
  );
}

// ----------------------------------------------------------------------------
// the walled compound: corrugated containers, chain-link fence, storage yards outside it
// ----------------------------------------------------------------------------
/** a 6 x 2.6 x 2.4 m box container, long side along z: corrugated walls, corner posts, door bars */
function containerGeometry(): THREE.BufferGeometry {
  const out: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => out.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  box(2.28, 2.46, 5.88, 0, 1.3, 0);
  for (let z = -2.75; z <= 2.76; z += 0.42) for (const sx of [-1, 1]) box(0.08, 2.3, 0.2, sx * 1.16, 1.3, z);
  for (let x = -0.9; x <= 0.91; x += 0.36) box(0.18, 2.3, 0.07, x, 1.3, -2.96);
  for (let z = -2.6; z <= 2.61; z += 0.65) box(2.2, 0.05, 0.3, 0, 2.55, z);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) box(0.16, 2.6, 0.16, sx * 1.12, 1.3, sz * 2.92);
    for (const y of [0.09, 2.52]) box(0.14, 0.16, 5.9, sx * 1.14, y, 0);
    for (const dx of [0.3, 0.75]) box(0.05, 2.3, 0.05, sx * dx, 1.3, 2.99);
  }
  const g = mergeGeometries(out)!;
  for (const o of out) o.dispose();
  return g;
}

/** box containers in three paints, [x, y, z, yaw, sx, sy, sz] each, with rust and clutter on the open tops */
export function addContainers(B: DressingBuilder, boxes: number[][][], R: () => number) {
  const geo = containerGeometry();
  boxes.forEach((list, i) => {
    const pair = B.pair(`container${i}`, { temp: [0.12, 0.16, 0.2][i], nvgColor: [0x2d3a2f, 0x4a3a30, 0x4c5054][i], roughness: 0.7, metalness: 0.4, noiseScale: 0.6, noiseAmp: 0.05, solar: 0.06 });
    skin(pair, 'metal_rust', 2.5, 0.26, 0.52);
    B.instances(geo, pair, list, true);
  });
  const stacks = boxes.flat();
  const tops = stacks.filter((a) => !stacks.some((b) => b[1] > a[1] + 1 && Math.hypot(a[0] - b[0], a[2] - b[2]) < 1));
  addContainerTops(B, tops.map(([x, y, z, yaw, sx, sy, sz]) => [x, y + 2.58 * sy, z, yaw, 2.28 * sx, 5.88 * sz]), R);
}

function addYard(B: DressingBuilder, L: ArenaLayout, kit: StreetKit, placed: StreetPlacement[], R: () => number) {
  const boxes: number[][][] = [[], [], []];
  const put = (x: number, y: number, z: number, yaw: number, sx = 1, sy = 1, sz = 1) => boxes[Math.floor(R() * 3)].push([x, y, z, yaw, sx, sy, sz]);
  const panels: number[][] = [];
  const posts: number[][] = [];
  const rails: number[][] = [];
  let yard = 0;
  for (const k of L.blocks) {
    if (k.kind === 'container') {
      if (Math.max(k.w, k.d) < 9) {
        const turned = k.w > k.d;
        put(k.x, 0, k.z, (k.rot ?? 0) + (turned ? Math.PI / 2 : 0), Math.min(k.w, k.d) / 2.4, k.h / 2.6, Math.max(k.w, k.d) / 6);
        continue;
      }
      // the big corner blocks are storage yards outside the fence: stacks of containers, one with a truck park
      const trucks = yard++ % 4 === 1 ? kit.vehicles.truck.filter((p) => p.size.z < k.d - 2) : [];
      if (trucks.length) {
        for (let i = 0, x = k.x - k.w / 2 + 2.5; x < k.x + k.w / 2 - 1; i++, x += 4.4) {
          const piece = trucks[i % trucks.length];
          placed.push({ piece, x, z: k.z + (R() - 0.5) * (k.d - piece.size.z), yaw: (R() - 0.5) * 0.1 + (R() < 0.5 ? Math.PI : 0), temp: R() < 0.3 ? 0.4 : 0.27 });
        }
        continue;
      }
      for (let x = k.x - k.w / 2 + 1.6; x < k.x + k.w / 2 - 1; x += 3 + (R() < 0.3 ? 1.4 : 0))
        for (let z = k.z - k.d / 2 + 3.2; z < k.z + k.d / 2 - 2.8; z += 6.6) {
          if (R() < 0.14) continue;
          const n = 1 + Math.floor(R() * 2.6);
          for (let i = 0; i < n; i++) put(x + (R() - 0.5) * 0.15, i * 2.6, z + (R() - 0.5) * 0.5, (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.03);
        }
    } else if (k.kind === 'fence') {
      const alongX = k.w > k.d;
      const len = Math.max(k.w, k.d);
      const yaw = alongX ? 0 : Math.PI / 2;
      const at = (s: number) => (alongX ? [k.x + s, k.z] : [k.x, k.z + s]);
      panels.push([k.x, k.h / 2, k.z, yaw, len, k.h, 1]);
      for (const y of [0.15, k.h * 0.5, k.h]) rails.push([k.x, y, k.z, yaw, len, 0.06, 0.06]);
      for (const y of [k.h + 0.18, k.h + 0.36]) rails.push([k.x, y, k.z, yaw, len, 0.035, 0.035]);
      const n = Math.max(1, Math.round(len / 2.8));
      for (let i = 0; i <= n; i++) {
        const [x, z] = at(-len / 2 + (len * i) / n);
        posts.push([x, (k.h + 0.4) / 2, z, 0, 0.1, k.h + 0.4, 0.1]);
      }
    }
  }
  addContainers(B, boxes, R);
  if (!panels.length) return;
  const steel = B.pair('fence', { temp: 0.24, nvgColor: 0x50554e, roughness: 0.6, metalness: 0.5 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  B.instances(box, steel, posts, true);
  B.instances(box, steel, rails);
  // the mesh itself is far below the sensor's resolution: a thin veil
  B.instances(new THREE.PlaneGeometry(1, 1), B.pair('fenceMesh', { temp: 0.22, nvgColor: 0x50554e, transparent: true, opacity: 0.32, side: THREE.DoubleSide }), panels);
}

const inRect = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

// ----------------------------------------------------------------------------
// side-op maps
// ----------------------------------------------------------------------------
export function buildArenaDressing(L: ArenaLayout, reg: MaterialRegistry, kit: StreetKit): StreetDressing {
  const B = new DressingBuilder(reg, 'ArenaDressing');
  const R = rng(L.seed ^ 0x3d0e55);
  const Rcar = rng(L.seed ^ 0xca45);
  const blds = L.blocks.filter((b) => b.kind === 'bldg' && !b.rot);
  const inWalk = (x: number, z: number, pad = 0) => L.walk.some((w) => inRect(w, x, z, pad));
  const inBuilding = (x: number, z: number, pad = 0) => blds.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);

  /** under a container, a shed or a car: nothing to lay there */
  const solid = (x: number, z: number) => L.blocks.some((b) => (b.kind === 'container' || b.kind === 'shed' || b.kind === 'bldg' || b.kind === 'wall') && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);

  // the district's own buildings, road, fences and vehicles (districtArena.ts); the rest below is laid over them
  const theme = themeOf(L);
  if (theme) buildThemedArena(B, L, theme);
  /** little that hangs in the street of a factory, a port, a hospital or a base: no web of cables there */
  const wired = !theme || theme === 'market' || theme === 'residential' || theme === 'downtown';

  // ---------------------------------------------------------------- vehicles, dumpsters, crates
  const placed: StreetPlacement[] = [];
  const wrecks: THREE.Vector3[] = [];
  let burning = 0;
  const shuffled = (list: StreetPiece[]) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Rcar() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // deal from shuffled decks, so the same model does not turn up twice in a row
  const cars = shuffled(kit.vehicles.car);
  const vans = shuffled(kit.vehicles.van);
  let ci = 0;
  let vi = 0;
  const dumpster = kit.furniture.get('dumpster_full_lid_open.glb');
  for (const k of L.blocks) {
    if (!dressingHandles(k, kit) || (theme && themeHandles(k))) continue;
    if (k.kind === 'car') {
      const piece = vans.length && (k.variant === 1 || Rcar() < 0.28) ? vans[vi++ % vans.length] : cars[ci++ % cars.length];
      // never longer or wider than the block the nav grid knows about (a bumper's width of grace)
      const scale = Math.min(1, (k.d + 0.2) / piece.size.z, (k.w + 0.12) / piece.size.x);
      const crashed = Rcar() < 0.3;
      const hot = burning < 2 && Rcar() < 0.16;
      if (hot) {
        burning++;
        wrecks.push(new THREE.Vector3(k.x, 1.3, k.z));
      }
      placed.push({
        piece,
        x: k.x,
        z: k.z,
        y: crashed ? -0.06 : 0,
        yaw: (k.rot ?? 0) + (Rcar() < 0.5 ? Math.PI : 0),
        scale,
        tiltX: crashed ? 0.05 : 0,
        tiltZ: crashed ? 0.07 : 0,
        temp: hot ? 0.58 : Rcar() < 0.25 ? 0.4 : 0.27,
        nvg: hot ? 0x1c1a18 : 0x454a4d,
      });
    } else if (k.kind === 'container' || k.kind === 'fence') {
      continue; // addYard
    } else if (k.kind === 'dumpster' && dumpster) {
      placed.push({ piece: dumpster, x: k.x, z: k.z, yaw: k.rot ?? 0, scale: Math.min(k.d / dumpster.size.z, (k.w + 0.2) / dumpster.size.x, 1.15), temp: 0.27, detail: 0.32 });
    } else {
      const n = Rcar() < 0.35 ? 2 : 1;
      let y = 0;
      for (let i = 0; i < n; i++) {
        const piece = kit.crates[Math.floor(Rcar() * kit.crates.length)];
        const scale = Math.min(1.25, Math.max(k.w, 0.7) / Math.max(piece.size.x, piece.size.z));
        placed.push({ piece, x: k.x, y, z: k.z, yaw: (k.rot ?? 0) + (Rcar() - 0.5) * 0.8, scale, temp: 0.24, detail: 0.3 });
        y += piece.size.y * scale;
      }
    }
  }

  // ---------------------------------------------------------------- faces on the street, poles and lamps along the walls
  const faces: [number, number, number, number, number, number][] = [];
  for (const b of blds) {
    const f = b.faces ?? 0;
    const on = (x: number, z: number) => inWalk(x, z);
    if (f & 1 && on(b.x + b.w / 2 + 0.5, b.z)) faces.push([b.x + b.w / 2, b.z, 1, 0, b.d, b.h]);
    if (f & 2 && on(b.x - b.w / 2 - 0.5, b.z)) faces.push([b.x - b.w / 2, b.z, -1, 0, b.d, b.h]);
    if (f & 4 && on(b.x, b.z + b.d / 2 + 0.5)) faces.push([b.x, b.z + b.d / 2, 0, 1, b.w, b.h]);
    if (f & 8 && on(b.x, b.z - b.d / 2 - 0.5)) faces.push([b.x, b.z - b.d / 2, 0, -1, b.w, b.h]);
  }
  if (!theme) {
    addShopfronts(B, faces, R);
    addFacadeDetail(B, faces, R);
  }
  // sides without a street that the drone still looks at: over a lower neighbour or an empty lot
  const gables: Face[] = [];
  for (const b of L.blocks) {
    if ((b.kind !== 'bldg' && b.kind !== 'wall') || b.rot || Math.min(b.w, b.d) < 2.8) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1]]) {
      const x = b.x + (nx * b.w) / 2;
      const z = b.z + (nz * b.d) / 2;
      if (faces.some((f) => f[0] === x && f[1] === z)) continue;
      if (L.blocks.some((o) => o !== b && o.kind === 'bldg' && o.h >= b.h - 0.5 && Math.abs(x + nx - o.x) < o.w / 2 && Math.abs(z + nz - o.z) < o.d / 2)) continue;
      gables.push([x, z, nx, nz, nx ? b.d : b.w, b.h]);
    }
  }
  if (!theme) addGableDetail(B, gables, R);

  const rows: { x: number; z: number; yaw: number }[][] = [];
  const lamps: { x: number; z: number; yaw: number }[] = [];
  const across: [THREE.Vector3, THREE.Vector3][] = [];
  const lights: StreetPlacement[] = [];
  const steam: THREE.Vector3[] = [];
  if (L.roads) {
    for (const st of L.roads.streets) {
      const len = st.s1 - st.s0;
      if (len < 10) continue;
      const wall = st.a + 3 - WALL_GAP;
      const at = (s: number, side: number) => (st.axis === 'z' ? { x: st.c + side * wall, z: s } : { x: s, z: st.c + side * wall });
      const inward = (side: number) => (st.axis === 'z' ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0);
      // power lines down one side of the street, lamps down the other (and between the poles)
      const pside = R() < 0.5 ? -1 : 1;
      const n = Math.max(2, Math.round(len / 13) + 1);
      const row: { x: number; z: number; yaw: number }[] = [];
      for (let i = 0; i < n; i++) row.push({ ...at(st.s0 + 1.2 + ((len - 2.4) * i) / (n - 1), pside), yaw: st.axis === 'z' ? 0 : Math.PI / 2 });
      rows.push(row);
      for (const p of row) {
        if (R() > 0.4) continue;
        // a drop over to the building opposite
        const b = st.axis === 'z' ? new THREE.Vector3(st.c - pside * (st.a + 3), 6 + R() * 2, p.z + (R() - 0.5) * 6) : new THREE.Vector3(p.x + (R() - 0.5) * 6, 6 + R() * 2, st.c - pside * (st.a + 3));
        if (inBuilding(b.x, b.z, 0.2)) across.push([new THREE.Vector3(p.x, POLE_H - 0.8, p.z), b]);
      }
      for (let s = st.s0 + 5; s < st.s1 - 2; s += 16) lamps.push({ ...at(s, -pside), yaw: inward(-pside) });
      for (let s = st.s0 + 11; s < st.s1 - 4; s += 32) lamps.push({ ...at(s, pside), yaw: inward(pside) });
      for (let s = st.s0 + 6 + R() * 10; s < st.s1; s += 30) steam.push(st.axis === 'z' ? new THREE.Vector3(st.c + st.a - 0.35, 0.12, s) : new THREE.Vector3(s, 0.12, st.c + st.a - 0.35));
    }
    const tl = kit.furniture.get('traffic_light_L.glb');
    if (tl)
      for (const j of L.roads.junctions)
        for (const [sx, sz, yaw] of [[1, 1, Math.PI], [-1, -1, 0], [1, -1, -Math.PI / 2], [-1, 1, Math.PI / 2]] as const)
          lights.push({ piece: tl, x: j.x + sx * (j.ax + 3 - WALL_GAP), z: j.z + sz * (j.az + 3 - WALL_GAP), yaw, temp: 0.32, detail: 0.32 });
  } else if (L.kind === 'alley') {
    // a back alley: poles hug one wall, bundles of cable hang from wall to wall
    for (const w of L.walk) {
      const wide = w.x1 - w.x0;
      const long = w.z1 - w.z0;
      if (long < wide) continue;
      const side = R() < 0.5 ? -1 : 1;
      const x = side > 0 ? w.x1 - WALL_GAP : w.x0 + WALL_GAP;
      const row: { x: number; z: number; yaw: number }[] = [];
      for (let z = w.z1 - 2.5; z > w.z0 + 1.5; z -= 8.5) if (inBuilding(x + side * 0.8, z, 0)) row.push({ x, z, yaw: 0 });
      rows.push(row);
      for (let z = w.z1 - 1; z > w.z0; z -= 4 + R() * 4) {
        const y = 4.5 + R() * 2;
        const a = new THREE.Vector3(w.x0 - 0.1, y, z);
        const b = new THREE.Vector3(w.x1 + 0.1, y + R() - 0.5, z + (R() - 0.5) * 5);
        if (inBuilding(a.x - 0.3, a.z) && inBuilding(b.x + 0.3, b.z)) across.push([a, b]);
      }
      steam.push(new THREE.Vector3((w.x0 + w.x1) / 2, 0.12, w.z0 + R() * long));
    }
  } else {
    // the compound: lamps round the inside of the fence, facing in
    const y = L.walk[0];
    for (const t of [0.12, 0.3, 0.7, 0.88]) {
      const x = y.x0 + (y.x1 - y.x0) * t;
      const z = y.z0 + (y.z1 - y.z0) * t;
      lamps.push({ x, z: y.z0 + WALL_GAP, yaw: 0 }, { x, z: y.z1 - WALL_GAP, yaw: Math.PI }, { x: y.x0 + WALL_GAP, z, yaw: Math.PI / 2 }, { x: y.x1 - WALL_GAP, z, yaw: -Math.PI / 2 });
    }
  }
  if (wired) addPowerLines(B, rows, across, R);
  addLamps(B, kit, lamps);

  // bins and stacked crates tucked against the walls, between the shopfronts
  const bin = kit.furniture.get('metaltrashcan_beaten_overflowing.glb');
  for (const [fx, fz, nx, nz, span] of faces) {
    for (let s = -span / 2 + 1.5; s < span / 2 - 1; s += 5 + R() * 6) {
      const roll = R();
      const own = theme && roll > 0.45 ? THEMES[theme].props : null;
      if (roll > (own ? 0.85 : 0.6)) continue;
      const x = fx + (nx ? nx * WALL_GAP : s);
      const z = fz + (nz ? nz * WALL_GAP : s);
      if (!inWalk(x, z)) continue;
      if (own) {
        const piece = districtPiece(own[Math.floor(R() * own.length)]);
        // lengthwise along the wall, no further out than the bins stand
        if (piece) placed.push({ piece, x, z, yaw: Math.atan2(nx, nz) + (piece.size.z > piece.size.x ? Math.PI / 2 : 0), scale: Math.min(1, 0.72 / Math.min(piece.size.x, piece.size.z)), temp: 0.3, ...DETAIL });
        continue;
      }
      if (roll < 0.3 && bin) placed.push({ piece: bin, x, z, yaw: R() * 6, scale: Math.min(1, 0.62 / Math.max(bin.size.x, bin.size.z)), temp: 0.29, detail: 0.32 });
      else if (kit.crates.length) {
        const piece = kit.crates[Math.floor(R() ** 2 * kit.crates.length)]; // mostly boxes and pallets
        placed.push({ piece, x, z, yaw: R() * 0.4, scale: 0.6 / Math.max(piece.size.x, piece.size.z), temp: 0.24, detail: 0.3 });
      }
    }
  }
  if (!theme) addYard(B, L, kit, placed, R);
  B.pieces([...placed, ...lights]);

  // ---------------------------------------------------------------- ground: decals, paper, rubble
  const spots: { x: number; z: number }[] = [];
  for (const w of L.walk) {
    const n = Math.round(((w.x1 - w.x0) * (w.z1 - w.z0)) / 62);
    for (let i = 0; i < n; i++) spots.push({ x: w.x0 + R() * (w.x1 - w.x0), z: w.z0 + R() * (w.z1 - w.z0) });
  }
  addRoadDecals(B, spots, R);
  addLitter(B, L.walk, R);
  addGroundDetail(B, L.walk, R, (x, z) => !solid(x, z));

  // ---------------------------------------------------------------- roofs, air
  // (the alley's low blocks are 'wall' kind but as deep as a building: they get roofs too)
  const roofed = L.blocks.filter((b) => (b.kind === 'bldg' || b.kind === 'wall') && !b.rot && Math.min(b.w, b.d) > 5);
  const roofs = roofed.map((b) => ({ x: b.x, z: b.z, w: b.w - 1, d: b.d - 1, y: () => b.h + 0.24 }));
  if (!theme) {
    addRooftops(B, roofs, R);
    addRoofDetail(B, roofs, R);
  }
  const columns = blds.filter(() => R() < 0.1).map((b) => new THREE.Vector3(b.x, b.h + 0.5, b.z));
  const air = createAtmosphere(reg, { columns, wrecks, steam, open: (x, z) => inWalk(x, z), fogOpacity: 0.32 }, R);
  B.group.add(air.group);

  return {
    group: B.group,
    update: air.update,
    dispose() {
      air.dispose();
      B.dispose();
    },
  };
}

// ----------------------------------------------------------------------------
// the FOB avenue (campaign districts and Endless)
// ----------------------------------------------------------------------------
export interface FobSite {
  halfW: number;
  /** the GLB buildings along the avenue */
  buildings: THREE.Object3D | null;
  /** lanes the infected pour out of: kept clear */
  alleys: { side: number; z: number; halfW: number }[];
  /** may something stand here? (off the buildings) */
  free: (x: number, z: number, r: number) => boolean;
}

export function buildFobDressing(reg: MaterialRegistry, kit: StreetKit, site: FobSite, seed = 20381222): StreetDressing {
  const B = new DressingBuilder(reg, 'FobStreetDressing');
  const R = rng(seed);
  const hw = site.halfW;
  const inAlley = (x: number, z: number, pad: number) => site.alleys.some((a) => Math.sign(x) === a.side && Math.abs(z - a.z) < a.halfW + pad);

  // ---- roofs and shopfronts of the buildings that are really there
  const roofs: Roof[] = [];
  const faces: [number, number, number, number, number, number][] = [];
  const columns: THREE.Vector3[] = [];
  if (site.buildings) {
    site.buildings.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const box = new THREE.Box3();
    for (const b of site.buildings.children) {
      box.setFromObject(b);
      if (box.min.z > 24 || box.max.z < -120) continue;
      const c = box.getCenter(new THREE.Vector3());
      const s = box.getSize(new THREE.Vector3());
      const top = box.max.y;
      roofs.push({
        x: c.x,
        z: c.z,
        w: s.x - 2,
        d: s.z - 2,
        // the models have parapets, steps and light wells: ask the mesh where the roof is
        y: (x, z) => {
          ray.set(new THREE.Vector3(x, top + 2, z), down);
          const hit = ray.intersectObject(b, true)[0];
          return hit && hit.point.y > top - 4 && Math.abs(hit.face?.normal.y ?? 0) > 0.7 ? hit.point.y : null;
        },
      });
      const side = Math.sign(c.x);
      const inner = side > 0 ? box.min.x : box.max.x;
      if (Math.abs(inner) < hw + 22) faces.push([inner, c.z, -side, 0, s.z, s.y]);
      if (R() < 0.22) columns.push(new THREE.Vector3(c.x, top + 0.5, c.z));
    }
  }
  addRooftops(B, roofs, R);
  addRoofDetail(B, roofs, R);
  addShopfronts(B, faces, R);
  addFacadeDetail(B, faces, R);

  // ---- power lines behind the footpaths on both sides, dropping over to the buildings
  const across: [THREE.Vector3, THREE.Vector3][] = [];
  const rows = [-1, 1].map((side) => {
    const row: { x: number; z: number; yaw: number }[] = [];
    for (let z = 16; z > -118; z -= 14) {
      const x = side * (hw + 9.6);
      if (inAlley(x, z, 1) || !site.free(x, z, 0.8)) continue;
      row.push({ x, z, yaw: 0 });
      const near = faces.find((f) => Math.sign(f[0]) === side && Math.abs(f[1] - z) < f[4] / 2 - 1);
      if (near && R() < 0.6) across.push([new THREE.Vector3(x, POLE_H - 0.8, z), new THREE.Vector3(near[0], 6.5 + R() * 2, z + (R() - 0.5) * 5)]);
    }
    return row;
  });
  addPowerLines(B, rows, across, R);

  // ---- lamps, bins, a bus stop and stacked junk on the footpaths (baked into the nav grid like every other prop)
  const lamps: { x: number; z: number; yaw: number }[] = [];
  const placed: StreetPlacement[] = [];
  for (const side of [-1, 1]) {
    for (let z = side > 0 ? -14 : -5; z > -118; z -= 20) {
      const x = side * (hw + 3.1);
      if (!inAlley(x, z, 1) && site.free(x, z, 0.6)) lamps.push({ x, z, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
    const bin = kit.furniture.get('metaltrashcan_beaten_overflowing.glb');
    const dump = kit.furniture.get('dumpster_full_lid_open.glb');
    for (let z = -8 - R() * 6; z > -112; z -= 7 + R() * 9) {
      const x = side * (hw + 7 + R() * 2);
      if (inAlley(x, z, 2) || !site.free(x, z, 1.2)) continue;
      const roll = R();
      if (roll < 0.4 && bin) placed.push({ piece: bin, x, z, yaw: R() * 6, temp: 0.29, detail: 0.32 });
      else if (roll < 0.65 && dump) placed.push({ piece: dump, x, z, yaw: R() * 0.3, temp: 0.27, detail: 0.32 });
      else if (kit.crates.length)
        for (let i = 0; i < 3; i++) placed.push({ piece: kit.crates[Math.floor(R() ** 2 * kit.crates.length)], x: x + (R() - 0.5) * 1.8, z: z + (R() - 0.5) * 1.8, yaw: R() * 6, temp: 0.24, detail: 0.3 });
    }
  }
  const stop = kit.furniture.get('busstop_graffiti.glb');
  for (const [x, z] of [[-(hw + 6), -46], [hw + 6, -70]])
    if (stop && !inAlley(x, z, 3) && site.free(x, z, 2)) placed.push({ piece: stop, x, z, yaw: x > 0 ? -Math.PI / 2 : Math.PI / 2, temp: 0.25, detail: 0.32 });
  addLamps(B, kit, lamps);
  B.pieces(placed);

  // ---- ground
  const road: Rect = { x0: -hw, x1: hw, z0: -125, z1: -4 };
  const spots: { x: number; z: number }[] = [];
  for (let i = 0; i < 80; i++) spots.push({ x: (R() - 0.5) * 2 * (hw + 2), z: -4 - R() * 105 });
  addRoadDecals(B, spots, R);
  addLitter(B, [road, { x0: -hw - 10, x1: -hw, z0: -110, z1: 14 }, { x0: hw, x1: hw + 10, z0: -110, z1: 14 }, { x0: -hw, x1: hw, z0: 0, z1: 20 }], R);
  addGroundDetail(B, [road, { x0: -hw - 9, x1: -hw, z0: -110, z1: 10 }, { x0: hw, x1: hw + 9, z0: -110, z1: 10 }], R, (x, z) => site.free(x, z, 0.5));

  const steam = [-14, -33, -55, -78].map((z) => new THREE.Vector3((R() - 0.5) * hw * 1.6, 0.12, z));
  const air = createAtmosphere(reg, { columns, wrecks: [], steam, open: (x, z) => Math.abs(x) < hw + 10 && z < 20 && z > -130, fogOpacity: 0.28 }, R);
  B.group.add(air.group);
  return {
    group: B.group,
    update: air.update,
    dispose() {
      air.dispose();
      B.dispose();
    },
  };
}
