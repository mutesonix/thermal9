import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../game/arena';
import { NARROW, type FuelDrum } from '../../game/districts';
import type { Alley } from '../../game/nav';
import type { MaterialRegistry } from '../thermalShaders';
import { swayWire } from '../fx/sway';
import { arenaTextures, boxProjectUVs, detailedPair } from './arenaTextures';
import { Stage, getDistrictKit } from './districtKit';
import { skin } from './streetDetail';
import { DressingBuilder } from './streetDressing';
import type { StreetPlacement } from './streetKit';
import { getVillageKit, HOUSE_PLOT, PORCH, type HouseId } from './villageKit';

// What a district's rule puts on the FOB avenue (game/districts.ts): the narrow alley's old neighbourhood, and the
// industrial estate's fuel drums. Built when the district starts, gone when it ends.

export interface NarrowStreet {
  group: THREE.Group;
  /** footprints for the nav grid */
  quads: number[][];
  /** what moves (the harbour's water and ships); seconds of running time */
  tick?: (t: number) => void;
  dispose: () => void;
}

/** how much of the avenue a district builds over, from its far end to just in front of the FOB wall */
export const STRIP = { z0: -127, z1: -7.6 };
const DRESSING = /^(Fortifications.*|GlbVehicles|GlbStreetProps|SceneDressing|FobStreetDressing)$/;

/**
 * Hide what the avenue has standing where `inside` says (wrecks, barriers, lamps, bins, power lines); returns the undo.
 * `flat`: the marks, paper and patches lying on the old road go as well, for a district that lays its own.
 */
export function clearAvenue(scene: THREE.Scene, inside: (x: number, z: number) => boolean, groups = DRESSING, flat = false): () => void {
  const undo: (() => void)[] = [];
  const m = new THREE.Matrix4();
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const inStrip = () => {
    box.getCenter(c);
    if (flat) return box.max.x - box.min.x < 200 && inside(c.x, c.z);
    // sheets of ground, paper and paint stay; so does what hangs overhead
    if (box.max.y - box.min.y < 0.35 || box.max.x - box.min.x > 40 || box.max.z - box.min.z > 40) return false;
    return inside(c.x, c.z);
  };
  for (const top of scene.children) {
    if (!groups.test(top.name)) continue;
    top.updateMatrixWorld(true);
    top.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const hide = () => {
        mesh.visible = false;
        undo.push(() => (mesh.visible = true));
      };
      if (mesh.name === 'PowerLines') return hide();
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const gb = mesh.geometry.boundingBox!;
      const inst = mesh as THREE.InstancedMesh;
      if (!inst.isInstancedMesh) {
        box.copy(gb).applyMatrix4(mesh.matrixWorld);
        if (inStrip()) hide();
        return;
      }
      let before: Float32Array | null = null;
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m);
        box.copy(gb).applyMatrix4(m.premultiply(inst.matrixWorld));
        if (!inStrip()) continue;
        before ??= Float32Array.from(inst.instanceMatrix.array);
        inst.setMatrixAt(i, gone);
      }
      if (!before) return;
      const saved = before;
      inst.instanceMatrix.needsUpdate = true;
      undo.push(() => {
        (inst.instanceMatrix.array as Float32Array).set(saved);
        inst.instanceMatrix.needsUpdate = true;
      });
    });
  }
  return () => undo.forEach((f) => f());
}

const NARROW_PLOTS: HouseId[] = ['shop1', 'tin1c'];

/** how strongly the painted textures show in the thermal picture, and their middle grey */
const DETAIL = { detail: 0.95, detailMid: 0.12 };

/**
 * An old Thai soi down both sides of the avenue: board houses, shophouses and tin-roofed shacks with carts, motorbikes
 * and stools along their fronts, under a web of cables, leaving NARROW.ROAD_HALF_W either way. Alley mouths stay open.
 * The drone's usual seat looks over the right-hand (+x) roofs, so that side is kept to one storey: taller houses
 * there would hide the lane.
 */
export function buildNarrowStreet(seed: number, alleys: readonly Alley[], reg: MaterialRegistry, scene: THREE.Scene, free: (x: number, z: number) => boolean, ROAD = NARROW.ROAD_HALF_W): NarrowStreet {
  // the same old neighbourhood on a street of the usual width, when the district does not force the narrow one
  const FRONT_X = ROAD + PORCH;
  const R = rng(seed ^ 0x5a1e);
  const B = new DressingBuilder(reg, 'DistrictStreet');
  const quads: number[][] = [];
  const kit = getVillageKit();
  if (!kit) return { group: B.group, quads, dispose: () => B.dispose() };
  const restore = clearAvenue(scene, (x, z) => Math.abs(x) > Math.min(ROAD - 0.35, 6.4) && Math.abs(x) < ROAD + 16.8 && z > STRIP.z0 && z < STRIP.z1);
  const S = new Stage(B);
  const rect = (x0: number, x1: number, z0: number, z1: number) => quads.push([x0, z0, x1, z0, x1, z1, x0, z1]);
  const placed: StreetPlacement[] = [];
  const mouth = (side: number, z0: number, z1: number, pad: number) => alleys.some((a) => a.side === side && z1 > a.z - a.halfW - pad && z0 < a.z + a.halfW + pad);
  const yawOf = (side: number) => (side > 0 ? -Math.PI / 2 : Math.PI / 2);

  // ---- houses
  const built: Record<string, [number, number][]> = { '-1': [], '1': [] };
  const eaves: { side: number; z: number; y: number; x: number }[] = [];
  const row = (side: number, x: number, pool: HouseId[], first: HouseId[], front: boolean) => {
    let z = STRIP.z1 - 0.3 - (front ? 0 : R.range(0, 2));
    let last: HouseId | null = null;
    while (z > STRIP.z0 + 8) {
      const fits = (id: HouseId) => {
        const { w, d } = HOUSE_PLOT[id];
        if (mouth(side, z - w, z, 0.7)) return false;
        for (let u = 0.4; u < w; u += 1.5) for (let v = 0.5; v < d; v += 1.5) if (!free(side * (x + v), z - u)) return false;
        return true;
      };
      const want = first.shift() ?? null;
      const rest = pool.filter((id) => id !== last && kit.houses.has(id));
      // the narrow plots are for what is left in front of an alley
      const order = [...(want ? [want] : []), ...rest.map((id) => ({ id, k: R.next() })).sort((a, b) => a.k - b.k).map((q) => q.id), ...(side < 0 ? NARROW_PLOTS : NARROW_PLOTS.slice(1))];
      const id = order.find((q) => kit.houses.has(q) && fits(q));
      if (!id) {
        z -= 0.5;
        continue;
      }
      const { w } = HOUSE_PLOT[id];
      const gap = R.range(0.05, 0.45);
      placed.push({ piece: kit.houses.get(id)!, x: side * x, z: z - w / 2, yaw: yawOf(side) + R.range(-0.012, 0.012), temp: 0.21 + 0.015 * Math.floor(R.range(0, 3)), ...DETAIL });
      if (front) {
        eaves.push({ side, z: z - w / 2, y: id === 'yard1' ? 2.3 : id.startsWith('tin') ? 2.6 : 3.4, x });
        built[side].push([z - w, z]);
      }
      last = id;
      z -= w + gap;
    }
  };
  row(-1, FRONT_X, ['wood2a', 'wood2b', 'shop2', 'yard1', 'tin1b'], ['wood2a', 'tin1a', 'wood2b'], true);
  row(1, FRONT_X, ['tin1a', 'tin1b', 'yard1'], ['tin1a', 'yard1'], true);
  row(-1, FRONT_X + 9.9, ['shop3', 'shop2', 'wood2b', 'tin1a'], ['shop2', 'shop3'], false);
  // behind the right-hand shops the market itself: rows of tents and patched tarpaulins, low enough to see over
  if (getDistrictKit())
    for (let z = STRIP.z1 - 2; z > STRIP.z0 + 3; z -= 3.5)
      for (let x = FRONT_X + 10.6; x < FRONT_X + 27; x += 3.5) {
        if (mouth(1, z - 1.7, z + 1.7, 0.6) || !free(x - 1.6, z) || !free(x + 1.6, z) || R.chance(0.12)) continue;
        S.put('tent', x, z, Math.floor(R.range(0, 4)) * (Math.PI / 2) + R.range(-0.05, 0.05), { temp: 0.2 + 0.02 * Math.floor(R.range(0, 3)) });
      }
  else row(1, FRONT_X + 8.7, ['tin1a', 'tin1b', 'wood2a'], [], false);

  // ---- the houses stand wall to wall as far as the infected are concerned: between two alley mouths nobody gets
  // through, so nobody wanders along the back yards out of sight. What no house fills is fenced off.
  const fence = kit.props.get('fence');
  for (const side of [-1, 1]) {
    const shut = (z0: number, z1: number) => {
      if (z1 - z0 < 0.3) return;
      const xs = [side * ROAD, side * 56]; // as far out as the alleys reach
      rect(Math.min(...xs), Math.max(...xs), z0, z1);
      let top = z1;
      for (const [a, b] of [...built[side].filter(([, b]) => b > z0 && b <= z1 + 0.01), [z0, z0] as [number, number]]) {
        const len = top - b;
        const n = Math.ceil(len / 2);
        if (len > 0.7 && fence) for (let i = 0; i < n; i++) placed.push({ piece: fence, x: side * (ROAD + 0.35), z: top - ((i + 0.5) * len) / n, yaw: yawOf(side) + R.range(-0.03, 0.03), temp: 0.23, ...DETAIL });
        top = a;
      }
    };
    let z = STRIP.z1 - 0.2;
    for (const a of alleys.filter((q) => q.side === side).sort((p, q) => q.z - p.z)) {
      shut(a.z + a.halfW + 0.6, z);
      z = a.z - a.halfW - 0.6;
    }
    shut(STRIP.z0, z);
  }

  // ---- poles with their web of cables; props keep off them and off the alley mouths
  const poleX = ROAD - 0.3;
  const poles: Record<string, THREE.Vector3[]> = { '-1': [], '1': [] };
  const pole = kit.props.get('pole');
  for (const side of [-1, 1] as const)
    for (let z = side < 0 ? -12.5 : -18; z > STRIP.z0 + 2; ) {
      if (mouth(side, z, z, 1.1)) {
        z -= 1;
        continue;
      }
      poles[side].push(new THREE.Vector3(side * poleX, 0, z));
      if (pole) placed.push({ piece: pole, x: side * poleX, z, yaw: yawOf(side) + (R.chance(0.5) ? Math.PI : 0), tiltZ: R.range(-0.025, 0.025), temp: 0.24, ...DETAIL });
      rect(side * poleX - 0.16, side * poleX + 0.16, z - 0.16, z + 0.16);
      z -= R.range(13, 17);
    }
  const wires: THREE.BufferGeometry[] = [];
  const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number) => {
    const n = Math.max(6, Math.ceil(a.distanceTo(b) / 1.4));
    const pts = Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= sag * 4 * t * (1 - t);
      return p;
    });
    wires.push(swayWire(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 4, false), sag));
  };
  const at = (p: THREE.Vector3, y: number, off = 0) => new THREE.Vector3(p.x + off, y, p.z);
  for (const side of [-1, 1]) {
    const list = poles[side];
    for (let i = 1; i < list.length; i++) {
      const [p, q] = [list[i - 1], list[i]];
      // power on the cross arms, then the fat sagging bundle of telephone and TV cable below it
      for (const o of [-0.9, -0.5, 0.5, 0.9]) wire(at(p, 8.25, o * 0.3), at(q, 8.25, o * 0.3), R.range(0.3, 0.6), 0.03);
      for (let s = 0; s < 11; s++) wire(at(p, R.range(4.6, 5.9), R.range(-0.12, 0.12)), at(q, R.range(4.6, 5.9), R.range(-0.12, 0.12)), R.range(0.35, 1.0), s < 4 ? 0.05 : 0.03);
    }
    // a drop to every house
    for (const h of eaves.filter((e) => e.side === side)) {
      const p = list.reduce<THREE.Vector3 | null>((best, q) => (!best || Math.abs(q.z - h.z) < Math.abs(best.z - h.z) ? q : best), null);
      if (p) for (let s = 0; s < 2; s++) wire(at(p, R.range(5, 5.8)), new THREE.Vector3(side * (h.x - 0.1), h.y, h.z + R.range(-2.5, 2.5)), R.range(0.1, 0.4), 0.026);
    }
  }
  // spans over the lane, in skewed bunches
  for (const p of poles['-1'])
    for (const q of poles['1']) if (Math.abs(p.z - q.z) < 9.5) for (let s = 0; s < 6; s++) wire(at(p, R.range(4.7, 6.8)), at(q, R.range(4.7, 6.8)), R.range(0.3, 1.0), R.range(0.026, 0.04));
  if (wires.length) {
    B.mesh(mergeGeometries(wires)!, B.pair('wire', { temp: 0.05, nvgColor: 0x050505 }));
    for (const g of wires) g.dispose();
  }

  // ---- shop signs over the porches, flags on the poles, the food festival's banner over the lane
  const board = ['sg_gold', 'sg_kitchen', 'sg_maethong', 'sg_yaowarat', 'sg_cafe', 'sg_goldshop', 'sg_massage', 'sg_pharmacy'];
  let bi = seed % board.length;
  for (const h of eaves) if (h.side < 0 && h.y > 3) S.put(board[bi++ % board.length], -(ROAD + 0.1), h.z, Math.PI / 2, { y: 2.95, temp: 0.27 });
  poles['-1'].forEach((p, i) => S.put(i % 2 ? 'sg_teabanner' : 'sg_noodleflag', p.x + (i % 2 ? 0 : 1), p.z + 0.25, i % 2 ? Math.PI / 2 : 0, { y: i % 2 ? 4.4 : 4.2, temp: 0.26 }));
  S.put('sg_festival', 0, -17, 0.08, { y: 6.6, temp: 0.26, scale: ROAD > 9 ? 1.5 : 1 });

  // ---- what stands along the house fronts
  const PROPS: [string, number, number, number][] = [
    ['tuktuk', 2, 1.45, 0.66],
    ...(ROAD > 9 ? ([['pickup_rack', 1.2, 2.7, 1], ['songthaew', 1, 2.8, 1], ['tent', 2, 1.6, 1.55], ['tarp', 1.6, 3.1, 1.6]] as [string, number, number, number][]) : []),
    // piece, weight, half length along the street, half width
    ['bike', 5, 1.0, 0.36],
    ['cart', 2, 1.25, 0.5],
    ['stall', 2, 1.3, 0.5],
    ['junk', 2, 1.2, 0.4],
    ['jars', 1.5, 1.5, 0.4],
    ['tables', 2, 0.9, 0.7],
    ['shrine', 0.6, 0.6, 0.5],
  ];
  const total = PROPS.reduce((n, p) => n + p[1], 0);
  for (const side of [-1, 1] as const) {
    let z = STRIP.z1 - 1.5;
    let last = '';
    while (z > STRIP.z0 + 4) {
      let pick = R.next() * total;
      const [id, , len, half] = PROPS.find((p) => (pick -= p[1]) <= 0) ?? PROPS[0];
      const piece = S.piece(id);
      const zc = z - len;
      if (!piece || (id === last && id !== 'bike') || mouth(side, zc - len, zc + len, 1.6) || poles[side].some((p) => Math.abs(p.z - zc) < len + 0.35)) {
        z -= 0.8;
        continue;
      }
      last = id;
      const x = side * (ROAD - 0.1 - half);
      // bikes stand slantwise to the wall, now and then one has fallen over
      const fallen = id === 'bike' && R.chance(0.15);
      const yaw = id === 'bike' ? (R.chance(0.5) ? 0 : Math.PI) + R.range(-0.35, 0.35) : id === 'shrine' || id === 'tarp' ? yawOf(side) : (side > 0 ? Math.PI : 0) + R.range(-0.1, 0.1);
      placed.push({ piece, x, z: zc, yaw, y: fallen ? 0.2 : 0, tiltZ: fallen ? 1.35 : 0, temp: id === 'bike' ? 0.32 : id === 'cart' ? 0.28 : 0.25, ...DETAIL, ...(id === 'stall' ? { detail: 0.6 } : {}) });
      rect(x - half, x + half, zc - len, zc + len);
      z -= len * 2 + (R.chance(0.6) ? R.range(0.1, 0.5) : R.range(0.8, 2.5));
    }
  }
  S.flush();
  for (const m of B.pieces(placed)) m.frustumCulled = true;

  // ---- the soi is paved in concrete panels cast at different times, worn joints between them
  const panels: number[][][] = [[], [], []];
  const half = ROAD - 0.72;
  for (let z = STRIP.z1 + 1.2; z > STRIP.z0; ) {
    const len = R.range(3.6, 5.2);
    for (const side of [-1, 1]) panels[Math.floor(R.range(0, 3))].push([(side * half) / 2, 0.012, z - len / 2, R.range(-0.004, 0.004), half - 0.09, 0.03, len - 0.1]);
    z -= len;
  }
  panels.forEach((list, i) => B.instances(new THREE.BoxGeometry(1, 1, 1), skin(B.pair(`paving${i}`, { temp: 0.135 + i * 0.014, nvgColor: [0x33352f, 0x3a3c36, 0x40423b][i], noiseScale: 0.5, noiseAmp: 0.05 }), 'asphalt_cracked', 7, 0.2, 0.38), list));

  // ---- the covered drain along both kerbs: slabs, some askew, some missing
  const slabs: number[][] = [];
  for (const side of [-1, 1])
    for (let z = STRIP.z1; z > STRIP.z0; z -= 1.02) if (R.chance(0.94)) slabs.push([side * (ROAD - 0.36), 0.03, z, R.range(-0.03, 0.03), 0.62, 0.07, 0.97, R.range(-0.02, 0.02), 0]);
  B.instances(new THREE.BoxGeometry(1, 1, 1), skin(B.pair('drain', { temp: 0.19, nvgColor: 0x44463f, noiseScale: 1.4, noiseAmp: 0.06 }), 'sidewalk_tiles', 3, 0.2, 0.51), slabs);

  return {
    group: B.group,
    quads,
    dispose: () => {
      B.dispose();
      restore();
    },
  };
}

/** Clusters of fuel drums on a pallet; they stand a little warmer than the road, so they read on thermal */
export class DrumField {
  readonly group = new THREE.Group();
  private steel: THREE.InstancedMesh;
  private wood: THREE.InstancedMesh;
  private readonly d = new THREE.Object3D();

  constructor(reg: MaterialRegistry) {
    const drum = (x: number, z: number, lie = false) => {
      const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.29, 0.29, 0.86, 18)];
      // rolling hoops, rims and the filler cap
      for (const y of [-0.15, 0.15]) parts.push(new THREE.TorusGeometry(0.292, 0.016, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0));
      for (const y of [-0.43, 0.43]) parts.push(new THREE.TorusGeometry(0.285, 0.02, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0));
      parts.push(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8).translate(0.17, 0.445, 0));
      const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
      if (lie) g.rotateZ(Math.PI / 2).translate(x, 0.3, z);
      else g.translate(x, 0.6, z);
      return g;
    };
    const steel = mergeGeometries([drum(-0.33, -0.33), drum(0.33, -0.33), drum(-0.33, 0.33), drum(0.33, 0.33), drum(0.2, 1.15, true)])!;
    const planks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) planks.push(new THREE.BoxGeometry(1.4, 0.03, 0.17).translate(0, 0.145, -0.58 + i * 0.232));
    for (const x of [-0.6, 0, 0.6]) planks.push(new THREE.BoxGeometry(0.1, 0.12, 1.36).translate(x, 0.065, 0));
    const wood = mergeGeometries(planks.map((p) => p.toNonIndexed()))!;
    boxProjectUVs(steel, 1.2);
    boxProjectUVs(wood, 1.2);
    const tx = arenaTextures();
    const steelPair = detailedPair(reg.createDualMaterial({ temp: 0.5, nvgColor: 0x7a3a2c, roughness: 0.55, metalness: 0.4, noiseScale: 1.5, noiseAmp: 0.05, solar: 0.06 }), tx.metal, 0.3, 0.15);
    const woodPair = reg.createDualMaterial({ temp: 0.24, nvgColor: 0x4a4434, roughness: 0.9 });
    this.steel = new THREE.InstancedMesh(steel, steelPair.thermal, 8);
    this.wood = new THREE.InstancedMesh(wood, woodPair.thermal, 8);
    for (const [m, p] of [[this.steel, steelPair], [this.wood, woodPair]] as const) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      reg.bind(m, p);
      this.group.add(m);
    }
    this.group.name = 'FuelDrums';
  }

  sync(drums: readonly FuelDrum[]) {
    const n = Math.min(8, drums.length);
    this.group.visible = n > 0;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      this.d.position.set(drums[i].x, 0, drums[i].z);
      this.d.rotation.set(0, drums[i].yaw, 0);
      this.d.updateMatrix();
      this.steel.setMatrixAt(i, this.d.matrix);
      this.wood.setMatrixAt(i, this.d.matrix);
    }
    for (const m of [this.steel, this.wood]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
