// THE FOB AVENUE, DISTRICT BY DISTRICT (Tawan, 2026-12-24). The FOB wall and its yard stay; everything in front of it
// (road, verges, vehicles, fences, buildings, skyline) is built anew for the kind of district the FOB stands in.
// Built when the district starts, gone when it ends, exactly like the narrow alley (districtScene.ts).
//
// Rules every layout keeps: the lane |x| < LANE stays passable, alley mouths stay open, between two alleys nobody
// gets through, and what stands close to the lane on the +x side is low, because the drone looks over it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, type MapTheme } from '../../game/arena';
import type { Alley } from '../../game/nav';
import type { MaterialRegistry } from '../thermalShaders';
import { swayWire } from '../fx/sway';
import { buildWater, type Shore } from './harborWater';
import { buildNarrowStreet, clearAvenue, STRIP, type NarrowStreet } from './districtScene';
import { DETAIL, getDistrictKit, putBuilding, putVehicle, Stage, THEMES, type Look, type Style } from './districtKit';
import { addGroundDetail } from './streetDetail';
import { DressingBuilder, addLitter, addRoadDecals } from './streetDressing';

/** the lane's edge: kerb, fence or wall line */
const EDGE = 14.6;
/** how far out the alleys reach, and with them the district */
const FAR = 56;
/** the paving starts under the razor wire */
const FRONT = -4.4;
const HALF_PI = Math.PI / 2;

interface Seg {
  z0: number;
  z1: number;
}

class Avenue {
  readonly quads: number[][] = [];
  /** run every frame with the running time, and when the district goes */
  readonly ticks: ((t: number) => void)[] = [];
  readonly onDispose: (() => void)[] = [];
  readonly S: Stage;
  readonly R: ReturnType<typeof rng>;
  constructor(
    readonly B: DressingBuilder,
    readonly reg: MaterialRegistry,
    seed: number,
    readonly alleys: readonly Alley[],
    /** buildings of the old avenue beside the FOB that stay */
    private readonly kept: THREE.Box3[]
  ) {
    this.S = new Stage(B);
    this.R = rng(seed ^ 0x7a1a);
  }

  mouth(side: number, z0: number, z1: number, pad = 0.6) {
    return this.alleys.some((a) => a.side === side && z1 > a.z - a.halfW - pad && z0 < a.z + a.halfW + pad);
  }
  /** the stretches between two alley mouths, nearest first */
  segs(side: number, pad = 0.6): Seg[] {
    const out: Seg[] = [];
    let top = STRIP.z1;
    for (const a of this.alleys.filter((q) => q.side === side).sort((p, q) => q.z - p.z)) {
      const z0 = a.z + a.halfW + pad;
      if (top - z0 > 0.5) out.push({ z0, z1: top });
      top = a.z - a.halfW - pad;
    }
    if (top - STRIP.z0 > 0.5) out.push({ z0: STRIP.z0, z1: top });
    return out;
  }
  taken(x0: number, x1: number, z0: number, z1: number) {
    return this.kept.some((b) => x1 > b.min.x - 0.5 && x0 < b.max.x + 0.5 && z1 > b.min.z - 0.5 && z0 < b.max.z + 0.5);
  }
  block(x: number, z: number, w: number, d: number, yaw = 0) {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    this.quads.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [x + (a * w * c) / 2 + (b * d * s) / 2, z - (a * w * s) / 2 + (b * d * c) / 2]));
  }
  /** nothing solid stands there yet */
  clear(x: number, z: number, w: number, d: number) {
    return !this.quads.some((q) => {
      const [xs, zs] = [q.filter((_, i) => i % 2 === 0), q.filter((_, i) => i % 2 === 1)];
      return x + w / 2 > Math.min(...xs) && x - w / 2 < Math.max(...xs) && z + d / 2 > Math.min(...zs) && z - d / 2 < Math.max(...zs);
    });
  }
  /** nobody walks behind the frontage: that would take him out of sight */
  shut(side: number, x0 = EDGE) {
    for (const g of this.segs(side)) this.block((side * (x0 + FAR)) / 2, (g.z0 + g.z1) / 2, FAR - x0, g.z1 - g.z0);
  }

  /** paving laid over the old road; y just above its paint */
  ground(look: Look, x0: number, x1: number, z0: number, z1: number, y = 0.025) {
    if (z1 === STRIP.z1) z1 = FRONT;
    this.S.box(look, (x0 + x1) / 2, y - 0.015, (z0 + z1) / 2, 0, x1 - x0, 0.03, z1 - z0);
  }
  /** concrete cast bay by bay, no two the same age */
  slabs(x0: number, x1: number, size: number, looks: Look[], gap = 0.09) {
    const n = Math.max(1, Math.round((x1 - x0) / size));
    const w = (x1 - x0) / n;
    for (let z = FRONT; z > STRIP.z0; z -= size)
      for (let i = 0; i < n; i++) this.S.box(looks[Math.floor(this.R.range(0, looks.length))], x0 + (i + 0.5) * w, 0.01 + this.R.range(0, 0.004), z - size / 2, this.R.range(-0.002, 0.002), w - gap, 0.03, size - gap);
  }
  dashes(x: number, look: Look = 'paint', len = 2.6, gap = 3.4, w = 0.16) {
    for (let z = STRIP.z1; z > STRIP.z0; z -= len + gap) this.S.box(look, x, 0.024, z - len / 2, 0, w, 0.012, len);
  }
  line(x: number, look: Look = 'paint', w = 0.14) {
    this.S.box(look, x, 0.024, (STRIP.z0 + FRONT) / 2, 0, w, 0.012, FRONT - STRIP.z0);
  }
  zebra(z: number, half: number, depth = 3) {
    for (let x = -half + 0.5; x < half; x += 1.1) this.S.box('paint', x, 0.025, z, 0, 0.55, 0.014, depth);
  }
  /** kerbs and a raised-looking footpath; walkable */
  footpath(x0: number, look: Look = 'tiles', out = EDGE) {
    for (const side of [-1, 1]) {
      this.ground(look, side > 0 ? x0 : -out, side > 0 ? out : -x0, STRIP.z0, STRIP.z1, 0.03);
      this.S.box('concrete', side * x0, 0.04, (STRIP.z0 + STRIP.z1) / 2, 0, 0.2, 0.09, STRIP.z1 - STRIP.z0);
    }
  }
  lanes(look: Look) {
    // the alleys' own surface, out to where the infected come from
    for (const a of this.alleys) this.S.box(look, a.side * ((EDGE + FAR) / 2), 0.012, a.z, 0, FAR - EDGE, 0.034, a.halfW * 2 + 1.2);
  }

  /** a run of fence pieces along z at x, alley mouths left open */
  fence(name: string, side: number, len: number, x = EDGE, o: { yaw?: number; temp?: number; skip?: (z: number) => boolean; depth?: number } = {}) {
    const p = this.S.piece(name);
    if (!p) return;
    for (const g of this.segs(side, 0.7)) {
      const n = Math.floor((g.z1 - g.z0) / len);
      const step = n ? (g.z1 - g.z0) / n : 0;
      for (let i = 0; i < n; i++) {
        const z = g.z1 - (i + 0.5) * step;
        if (o.skip?.(z)) continue;
        this.S.put(name, side * x, z, (o.yaw ?? (side > 0 ? -HALF_PI : HALF_PI)) + this.R.range(-0.015, 0.015), { stretch: [o.yaw === undefined ? step / len : 1, 1, 1], temp: o.temp ?? 0.24 });
      }
    }
  }

  /** a row of buildings from `x` outwards, broken at the alleys. `h` in metres, 3 m a floor */
  row(side: number, x: number, depth: number, style: Style | Style[], h: [number, number], len: [number, number], o: { gap?: number; roof?: 'flat' | 'gable'; temp?: number; behind?: boolean } = {}) {
    const R = this.R;
    const built: { x: number; z: number; w: number; d: number; h: number }[] = [];
    for (const g of this.segs(side)) {
      let z = g.z1 - 0.2;
      while (z - g.z0 > len[0] * 0.6) {
        let l = Math.min(R.range(len[0], len[1]), z - g.z0 - 0.2);
        if (z - l - g.z0 < len[0] * 0.6) l = z - g.z0 - 0.2;
        const cx = side * (x + depth / 2);
        const cz = z - l / 2;
        if (!this.taken(cx - depth / 2, cx + depth / 2, z - l, z)) {
          const b = { x: cx, z: cz, w: depth, d: l, h: Math.round(R.range(h[0], h[1]) / 3) * 3 + R.range(-0.2, 0.3) };
          // the drone sees the +x and +z sides, and the fronts on the lane
          const faces = o.behind ? 1 | 4 : (side > 0 ? 2 : 1) | 4 | 1;
          putBuilding(this.S, { ...b, faces, roof: o.roof }, Array.isArray(style) ? style[Math.floor(R.range(0, style.length))] : style, R.next, o.temp);
          built.push(b);
        }
        z -= l + (o.gap ?? 0.3);
      }
    }
    return built;
  }

  /** a roadside hoarding on its column, off the lane */
  hoarding(name: string, x: number, z: number, yaw: number, high = 6, lean = 0) {
    if (this.mouth(Math.sign(x), z - 1.2, z + 1.2, 0.2) || this.taken(x - 1, x + 1, z - 1, z + 1)) return;
    this.S.put('sg_mast', x, z, yaw, { temp: 0.23, tiltZ: lean, stretch: [1, high / 6, 1] });
    this.S.put(name, x - Math.sin(lean) * high * Math.cos(yaw), z + Math.sin(lean) * high * Math.sin(yaw), yaw, { y: high * Math.cos(lean), temp: 0.3, tiltZ: lean });
  }

  /** vehicles left along the kerb at x; they are obstacles */
  park(names: string[], side: number, x: number, every: [number, number], o: { from?: number; to?: number; along?: boolean } = {}) {
    const R = this.R;
    let k = Math.floor(R.range(0, names.length));
    for (let z = (o.from ?? STRIP.z1) - R.range(3, 7); z > (o.to ?? STRIP.z0) + 5; ) {
      const name = names[k++ % names.length];
      const p = this.S.piece(name);
      const l = p ? p.size.z : 4;
      if (p && !this.mouth(side, z - l, z, 1.2) && this.clear(side * x, z - l / 2, p.size.x, l)) this.vehicle(name, side * x, z - l / 2, (R.chance(0.5) ? Math.PI : 0) + R.range(-0.09, 0.09));
      z -= l + R.range(every[0], every[1]);
    }
  }
  vehicle(name: string, x: number, z: number, yaw: number, temp = this.R.chance(0.2) ? 0.38 : 0.27) {
    const size = putVehicle(this.S, name, x, z, yaw, { temp });
    if (size) this.block(x, z, size.w, size.d, yaw);
  }
  prop(name: string, x: number, z: number, yaw = 0, o: Parameters<Stage['put']>[4] = {}, solid: [number, number] | null = null) {
    if (this.S.put(name, x, z, yaw, o) && solid) this.block(x, z, solid[0], solid[1], yaw);
  }

  /** beside the FOB: a tall block on the far side, low things on the side the drone looks over */
  flanks(look: Look, style: Style, h: number, low: Low) {
    for (const s of [-1, 1]) this.ground(look, s > 0 ? 18.6 : -FAR, s > 0 ? FAR : -18.6, FRONT, 15, 0.012);
    putBuilding(this.S, { x: -29, z: 3.2, w: 13, d: 20, h, faces: 1 | 4, roof: style === 'warehouse' ? 'gable' : 'flat' }, style, this.R.next, style === 'hospital' ? 0.27 : undefined);
    for (const [name, x, z, yaw, temp] of low) this.S.put(name, x, z, yaw, { temp: temp ?? 0.24 });
  }

  /** a moored ship: it heaves and rolls a little on the swell */
  ship(x: number, z: number, yaw: number, scale: number, temp: number): Shore {
    const piece = this.S.piece('ship');
    if (piece) {
      const phase = this.R.range(0, 6);
      const [to, back, turn] = [new THREE.Matrix4().makeTranslation(x, 0, z), new THREE.Matrix4().makeTranslation(-x, 0, -z), new THREE.Matrix4()];
      const e = new THREE.Euler();
      for (const m of this.B.pieces([{ piece, x, z, yaw, scale, temp, ...DETAIL }])) {
        m.matrixAutoUpdate = false;
        this.ticks.push((t) => {
          turn.makeRotationFromEuler(e.set(Math.sin(t * 0.5 + phase) * 0.004, 0, Math.sin(t * 0.72 + phase) * 0.011));
          m.matrix.copy(to).multiply(turn).multiply(back);
          m.matrix.elements[13] += Math.sin(t * 0.95 + phase) * 0.09;
          m.matrixWorldNeedsUpdate = true;
        });
      }
    }
    return { x, z, hx: 4.5 * scale, hz: 14.3 * scale, yaw, bow: true };
  }

  /** poles down one side with sagging bundles of cable, from `from` on */
  wires(side: number, x: number, every = 15, across = 0.35, from = STRIP.z1 - 4) {
    const R = this.R;
    const geos: THREE.BufferGeometry[] = [];
    const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number) => {
      const n = Math.max(6, Math.ceil(a.distanceTo(b) / 1.5));
      const pts = Array.from({ length: n + 1 }, (_, k) => new THREE.Vector3().lerpVectors(a, b, k / n).setY(a.y + ((b.y - a.y) * k) / n - (sag * 4 * k * (n - k)) / (n * n)));
      geos.push(swayWire(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 4, false), sag));
    };
    let last: number | null = null;
    for (let z = from; z > STRIP.z0; z -= every + R.range(-1.5, 1.5)) {
      if (this.mouth(side, z, z, 0.8)) z -= 4;
      this.prop('pole', side * x, z, side > 0 ? -HALF_PI : HALF_PI, { temp: 0.24, tiltZ: R.range(-0.02, 0.02) }, [0.4, 0.4]);
      if (last !== null) {
        for (const o of [-0.27, -0.15, 0.15, 0.27]) wire(new THREE.Vector3(side * x + o, 8.25, last), new THREE.Vector3(side * x + o, 8.25, z), R.range(0.3, 0.6), 0.03);
        for (let i = 0; i < 7; i++) wire(new THREE.Vector3(side * x + R.range(-0.1, 0.1), R.range(4.8, 5.9), last), new THREE.Vector3(side * x, R.range(4.8, 5.9), z), R.range(0.35, 0.9), i < 3 ? 0.05 : 0.03);
      }
      if (R.chance(across)) for (let i = 0; i < 3; i++) wire(new THREE.Vector3(side * x, R.range(5, 7), z), new THREE.Vector3(-side * (EDGE + 0.5), R.range(4.5, 6.5), z + R.range(-5, 5)), R.range(0.5, 1.2), 0.03);
      last = z;
    }
    if (!geos.length) return;
    this.B.mesh(mergeGeometries(geos)!, this.B.pair('wire', { temp: 0.05, nvgColor: 0x050505 }));
    for (const g of geos) g.dispose();
  }
}

// ---------------------------------------------------------------------------- the districts
/** four-storey shophouse blocks round a grid of sois, tin-roofed houses along the near side */
function residential(A: Avenue) {
  const { S, R } = A;
  A.slabs(-9.2, 9.2, 4.6, ['slab', 'slabB', 'slabB']);
  A.footpath(9.2);
  A.lanes('slabB');
  for (const side of [-1, 1]) A.ground('slabB', side > 0 ? EDGE : -FAR, side > 0 ? FAR : -EDGE, STRIP.z0, STRIP.z1, 0.012);
  for (const z of [-38, -74]) A.zebra(z, 9);
  A.row(-1, EDGE + 1, 11, 'shop', [9, 12], [12, 20], { gap: 0.2, roof: 'flat' });
  A.row(-1, EDGE + 15.5, 11, 'shop', [6, 15], [10, 17], { gap: 2.4, behind: true });
  A.row(-1, EDGE + 30, 10, 'shop', [9, 15], [12, 20], { gap: 3, behind: true });
  // near side: one-storey houses with their yards, the tall blocks a soi further back
  const low = ['tin1a', 'yard1', 'tin1b', 'yard1', 'tin1c'];
  const width: Record<string, number> = { tin1a: 9.7, tin1b: 8.7, yard1: 8.7, tin1c: 4.8 };
  let k = Math.floor(R.range(0, 5));
  for (const g of A.segs(1))
    for (let z = g.z1; z - g.z0 > 4.9; ) {
      const id = [low[k++ % low.length], 'tin1c'].find((q) => width[q] <= z - g.z0)!;
      A.prop(id, EDGE + 1.2, z - width[id] / 2, -HALF_PI, { temp: 0.21 });
      z -= width[id] + 0.3;
    }
  A.row(1, EDGE + 14, 11, 'shop', [6, 9], [12, 18], { gap: 0.4 });
  A.row(1, EDGE + 28.5, 11, 'shop', [9, 12], [12, 20], { gap: 3 });
  // the soi behind the houses
  for (let z = STRIP.z1 - 3; z > STRIP.z0; z -= R.range(4, 9)) if (!A.mouth(1, z, z, 1.5)) S.put(R.chance(0.6) ? 'bike' : 'jars', EDGE + 12.4, z, R.range(-0.4, 0.4), { temp: 0.3 });
  // motorbikes in rows along the shopfronts, pickups and a songthaew at the kerb
  for (const side of [-1, 1])
    for (let z = STRIP.z1 - R.range(2, 5); z > STRIP.z0 + 6; z -= R.range(9, 16)) {
      const n = 3 + Math.floor(R.range(0, 4));
      if (A.mouth(side, z - n * 0.72, z, 1.2)) continue;
      for (let i = 0; i < n; i++) S.put('bike', side * 13.8, z - i * 0.72, side * HALF_PI + R.range(-0.15, 0.15), { temp: R.chance(0.2) ? 0.4 : 0.3 });
      A.block(side * 13.8, z - (n - 1) * 0.36, 1.8, n * 0.72);
    }
  A.park(['pickup', '2005_nissan_march.glb', 'songthaew', 'pickup_rack', '2015_mazda2.glb', 'tuktuk'], -1, 11.7, [7, 15]);
  A.park(['pickup_rack', '2015_mazda2.glb', 'pickup', '2005_toyota_hiace.glb'], 1, 11.7, [10, 19]);
  for (const z of [-22, -52, -88]) A.prop('cart', 12.6, z, 0, { temp: 0.28 }, [1, 2.4]);
  for (const [x, z] of [[-13.6, -31], [13.6, -57], [-13.6, -92]]) if (!A.mouth(Math.sign(x), z, z, 3)) S.put('tree', x, z, z, { temp: 0.19 });
  // a tea seller's banner across the soi, a noodle shop's flags at the kerb
  S.put('sg_teabanner', 0, -21, 0.12, { y: 6.4, temp: 0.3, scale: 1.4 });
  for (const z of [-12, -34, -63]) if (!A.mouth(-1, z, z, 1)) S.put('sg_noodleflag', -13.9, z, HALF_PI, { y: 3.6, temp: 0.26 });
  A.wires(-1, 13.9);
  A.wires(1, 13.9, 17, 0);
}

/** gabled factories, tanks and pipework behind chain link, lorries on a cast concrete road */
function industrial(A: Avenue) {
  const { S, R } = A;
  A.slabs(-EDGE, EDGE, 5.8, ['slab', 'slab', 'slabB'], 0.14);
  A.lanes('slab');
  for (const side of [-1, 1]) {
    A.ground('slabB', side > 0 ? EDGE : -FAR, side > 0 ? FAR : -EDGE, STRIP.z0, STRIP.z1, 0.012);
    A.line(side * 12.9, 'paintY', 0.2);
    A.fence('meshfence', side, 3, EDGE, { temp: 0.42 });
  }
  A.dashes(0, 'paintY', 3.5, 4.5, 0.2);
  const west = A.row(-1, EDGE + 4, 24, 'warehouse', [6, 9], [18, 27], { gap: 3.5 });
  A.row(-1, EDGE + 31, 10, 'warehouse', [6, 9], [14, 22], { gap: 6, behind: true });
  for (const b of west) {
    // loading yard behind the wire: pallets, a fork-lift, a lorry backed up to the door
    if (R.chance(0.7)) S.put('forklift', -EDGE - 2.2, b.z + R.range(-5, 5), R.range(-1, 1), { temp: 0.34 });
    S.put('junk', -EDGE - 1.4, b.z + R.range(-8, 8), HALF_PI, { temp: 0.22 });
  }
  // near side: tank farm and pipe bridges, low; the plant towers over them from further back
  for (const g of A.segs(1)) {
    for (let z = g.z1 - 5.2; z > g.z0 + 4.5; z -= 9.6) S.put('oiltank', EDGE + 9.6, z, R.range(2.4, 3.6), { temp: 0.24 + 0.03 * Math.floor(R.range(0, 3)) });
    for (let z = g.z1 - 4.2; z > g.z0 + 3.9; z -= 8) S.put('piperack', EDGE + 2.3, z, HALF_PI, { temp: 0.33, stretch: [1, 0.72, 0.9] });
  }
  A.row(1, EDGE + 17, 20, 'warehouse', [6, 7], [18, 26], { gap: 4 });
  for (const [name, x, z, t] of [['process', -48, -46, 0.3], ['chimney', -42, -14, 0.24], ['chimney', -46, -72, 0.26], ['silo', -47, -104, 0.22], ['process', 43, -92, 0.32], ['chimney', 44, -58, 0.24]] as const)
    if (!A.mouth(Math.sign(x), z - 4, z + 4) && !A.taken(x - 4, x + 4, z - 4, z + 4)) S.put(name, x, z, R.range(0, 6), { temp: t });
  // the booth and the containers first: a lorry is not parked through them
  for (const [x, z, yaw] of [[-11.8, -34, 0.06], [11.7, -29, 1.5], [-11.6, -83, 0.1], [11.8, -96, -0.08]] as const) {
    if (A.mouth(Math.sign(x), z - 4, z + 4)) continue;
    A.prop('container', x, z, yaw, { temp: 0.17 }, [2.5, 6.1]);
  }
  A.prop('booth', -EDGE + 1.2, -12, HALF_PI, { temp: 0.25 }, [2.6, 2.6]);
  A.park(['truck6', '2006_isuzu_elf.glb', 'pickup_rack', 'daf_trailer.glb'], -1, 11.2, [9, 18]);
  A.park(['daf_trailer.glb', 'forklift', 'truck6', 'pickup'], 1, 11.2, [13, 24], { from: -14 });
  A.hoarding('sg_bb_noodles', -EDGE - 1.7, -21, HALF_PI - 0.42, 4.2);
  A.hoarding('sg_bb_net5g', -EDGE - 1.6, -92, HALF_PI - 0.5);
}

/** container quay: stacks under gantries on the left, cranes over the road, ships and black water on the right */
function harbor(A: Avenue) {
  const { S, R } = A;
  A.slabs(-EDGE - 0.4, EDGE + 0.6, 7.6, ['slab', 'slab', 'slabB'], 0.1);
  A.ground('slabB', -FAR, -EDGE, STRIP.z0, STRIP.z1, 0.012);
  // the harbour basin; the piers in it are the alleys the infected come down
  const shores: Shore[] = [
    { x: -34, z: -104.4, hx: 50, hz: 100 },
    { x: -29.6, z: 45.6, hx: 50, hz: 50 },
  ];
  for (let z = -2.6; z < 14; z += 4) S.put('quay', 20, z, 0, { temp: 0.22 });
  for (const a of A.alleys) {
    if (a.side < 0) {
      S.box('slab', -(EDGE + FAR) / 2, 0.02, a.z, 0, FAR - EDGE, 0.03, a.halfW * 2 + 1.2);
      continue;
    }
    const w = a.halfW * 2 + 1.2;
    shores.push({ x: (EDGE + FAR) / 2, z: a.z, hx: (FAR - EDGE) / 2, hz: w / 2 + 0.32 });
    S.box('slab', (EDGE + FAR) / 2, 0.03, a.z, 0, FAR - EDGE, 0.1, w);
    for (const s of [-1, 1]) {
      S.box('concrete', (EDGE + 1.2 + FAR) / 2, 0.16, a.z + s * (w / 2 + 0.15), 0, FAR - EDGE - 1.2, 0.36, 0.34);
      for (let x = EDGE + 3; x < FAR; x += 5) S.box('rail', x, 0.45, a.z + s * (w / 2 + 0.15), 0, 0.3, 0.5, 0.3);
    }
  }
  for (const g of A.segs(1)) {
    const n = Math.max(1, Math.round((g.z1 - g.z0) / 4));
    for (let i = 0; i < n; i++) S.put('quay', EDGE + 0.8, g.z1 - ((i + 0.5) * (g.z1 - g.z0)) / n, 0, { temp: 0.22, stretch: [1, 1, (g.z1 - g.z0) / n / 4] });
  }
  // crane rails let into the apron
  for (const x of [4.6, 13.6]) for (const o of [-0.14, 0.14]) A.line(x + o, 'rail', 0.09);
  A.line(-12.4, 'paintY', 0.18);
  A.line(3.2, 'paintY', 0.18);
  for (let z = -14; z > STRIP.z0; z -= 9) S.box('paintY', -5, 0.024, z, 0.6, 0.2, 0.012, 3.4);
  for (const z of [-34, -61, -96]) {
    S.put('sts', 4.6, z, 0, { temp: 0.25 });
    for (const x of [4.6, 13.6]) for (const s of [-5, 5]) A.block(x, z + s, 1.0, 3.7);
  }
  // ships alongside, wherever there is a berth
  for (const g of A.segs(1)) {
    const len = g.z1 - g.z0;
    if (len < 24) continue;
    const scale = Math.min(1.08, (len - 1.5) / 29);
    shores.push(A.ship(EDGE + 2.4 + 4.8 * scale, (g.z0 + g.z1) / 2, 0, scale, 0.36)); // bow to the FOB, the tall bridge away from it
  }
  shores.push(A.ship(49, -58, 0.12, 1.25, 0.33), A.ship(74, -104, 0.5, 1.3, 0.32));
  const water = buildWater(A.reg, [[EDGE + 0.6, 136, STRIP.z0 - 60, FRONT], [20, 140, FRONT, 38]], shores, 0.035);
  A.B.group.add(...water.meshes);
  A.ticks.push(water.tick);
  A.onDispose.push(water.dispose);
  // the stacks: bays of five with a gantry riding over them
  for (const g of A.segs(-1)) {
    let bay = 0;
    for (let z = g.z1 - 3.3; z > g.z0 + 3; z -= 6.5) {
      if (A.taken(-FAR, -EDGE, z - 3, z + 3)) continue;
      for (const x0 of [EDGE + 2.0, EDGE + 22.5])
        for (let i = 0; i < 5; i++) {
          const top = Math.floor(R.range(0, x0 > 30 ? 5.2 : i === 0 ? 2.9 : 4.4));
          for (let t = 0; t < top; t++) S.put('container', -(x0 + i * 2.62), z + R.range(-0.08, 0.08), R.chance(0.5) ? 0 : Math.PI, { y: t * 2.6, temp: [0.13, 0.17, 0.2, 0.25][Math.floor(R.range(0, 4))] });
        }
      if (bay++ % 4 === 1) S.put('rtg', -(EDGE + 7.2), z, 0, { temp: 0.27 });
      if (bay % 5 === 2) S.put('rtg', -(EDGE + 27.7), z, 0, { temp: 0.24 });
    }
  }
  for (const [x, z] of [[-13.6, -16], [-13.6, -48], [-13.6, -86], [-13.6, -117]]) if (!A.mouth(-1, z, z, 1.5)) A.prop('lightmast', x, z, 0, { temp: 0.3 }, [1.6, 1.6]);
  A.hoarding('sg_bb_cola', -EDGE - 0.4, -13, HALF_PI - 0.6, 3.8);
  A.hoarding('sg_bb_siamnet', -EDGE - 0.6, -98, HALF_PI - 0.6);
  A.park(['container', 'truck6', 'container', 'forklift'], -1, 10.7, [8, 16]);
  for (const [x, z] of [[9.2, -20], [8.6, -76], [-2, -58]]) A.vehicle('forklift', x, z, R.range(0, 6), 0.36);
}

/** a government hospital: white wards and a covered entrance on the left, its car park on the right */
function hospital(A: Avenue) {
  const { S, R } = A;
  A.ground('asphalt', -10.4, 10.4, STRIP.z0, STRIP.z1);
  A.footpath(10.4, 'slab');
  A.lanes('asphalt');
  for (const side of [-1, 1]) A.ground(side > 0 ? 'asphalt' : 'tiles', side > 0 ? EDGE : -FAR, side > 0 ? FAR : -EDGE, STRIP.z0, STRIP.z1, 0.012);
  A.dashes(-5.2);
  A.dashes(5.2);
  // hedges instead of a fence, open where people drove in
  const gate = (z: number) => Math.abs(z + 24) < 6 || Math.abs(z + 66) < 5;
  A.fence('hedge', -1, 3, EDGE - 0.4, { temp: 0.17, skip: gate });
  A.fence('hedge', 1, 3, EDGE - 0.4, { temp: 0.17, skip: (z) => Math.abs(z + 33) < 5 || Math.abs(z + 60) < 5 });
  // flag bed in the middle of the road, crossings on both sides of it
  A.prop('flagcircle', 0, -44, -0.5, { temp: 0.22 }, [6.4, 6.4]);
  for (const z of [-33, -55]) A.zebra(z, 10);
  A.zebra(-88, 10);
  for (let z = -62; z > STRIP.z0; z -= 9) A.prop('hedge', 0, z, HALF_PI, { temp: 0.17 }, [3, 0.9]);
  // the wards
  let sign = true;
  for (const [x, dep, h, len] of [[EDGE + 9.4, 13, [12, 15], [30, 46]], [EDGE + 27, 13, [15, 18], [24, 40]]] as const)
    for (const b of A.row(-1, x, dep, 'hospital', [...h], [...len], { gap: 3, roof: 'flat', temp: 0.27, behind: x > 30 }))
      if (sign && x < 30 && b.d > 18) {
        sign = false;
        S.put('hosproof', b.x + dep / 2 - 0.4, b.z, HALF_PI, { y: b.h + 0.6, temp: 0.34 });
        S.put('portico', b.x + dep / 2, b.z - 2, HALF_PI, { temp: 0.29 });
        for (const o of [-9, 6.5]) S.put('toyota_hiace_ambulance.glb', b.x + dep / 2 + 4.4, b.z + o, R.range(-0.15, 0.15), { temp: 0.36 });
      }
  S.put('hospsign', -EDGE - 2, -13, HALF_PI - 0.25, { temp: 0.3 });
  for (let z = STRIP.z1 - 5; z > STRIP.z0; z -= R.range(8, 13)) if (!A.mouth(-1, z, z, 2.5) && !gate(z)) S.put(R.chance(0.5) ? 'palm' : 'tree', -EDGE - 2.6, z + 2, R.range(0, 6), { temp: 0.19, scale: R.range(0.8, 1.05) });
  // car park in marked bays, a covered way along it
  const cars = ['2005_nissan_march.glb', '2015_mazda2.glb', 'pickup', '2017_toyota_rav4.glb', '2022_toyota_esquire.glb', 'toyota_hiace_ambulance.glb', '2010_toyota_prius.glb'];
  for (const g of A.segs(1))
    for (let z = g.z1 - 1.6; z > g.z0 + 1.4; z -= 2.75)
      for (const x of [EDGE + 4, EDGE + 13.5]) {
        S.box('paint', x, 0.034, z + 1.37, 0, 5, 0.012, 0.12);
        if (R.chance(0.62) && !A.taken(x - 2.5, x + 2.5, z - 1, z + 1)) putVehicle(S, cars[Math.floor(R.range(0, cars.length))], x, z, HALF_PI + (R.chance(0.5) ? Math.PI : 0) + R.range(-0.05, 0.05), { temp: R.chance(0.15) ? 0.4 : 0.27 });
      }
  for (const g of A.segs(1)) for (let z = g.z1 - 2; z > g.z0 + 2; z -= 4) if (!A.taken(EDGE + 17, EDGE + 20, z - 2, z + 2)) S.put('walkway', EDGE + 18.4, z, HALF_PI, { temp: 0.23 });
  A.row(1, EDGE + 21, 13, 'hospital', [6, 9], [22, 34], { gap: 4, temp: 0.26, roof: 'flat' });
  A.prop('booth', EDGE - 2.6, -27.6, -HALF_PI, { temp: 0.27 }, [2.6, 2.6]);
  S.put('sg_parking', EDGE - 0.6, -8, 0.4, { temp: 0.26 });
  S.put('sg_taxi', -EDGE + 1.4, -20, 0.6, { temp: 0.26 });
  A.hoarding('sg_bb_thanakit', EDGE + 9, -17, 0.5, 4.5);
  A.park(['toyota_hiace_ambulance.glb', 'tuktuk', 'toyota_hiace_ambulance.glb', '2015_mazda2.glb'], -1, 9, [8, 15]);
  A.park(['2010_toyota_prius.glb', 'toyota_hiace_ambulance.glb', 'pickup'], 1, 9, [12, 22]);
}

/** six lanes with a planted median under the elevated railway, shop blocks and hoardings either side */
function downtown(A: Avenue) {
  const { S, R } = A;
  A.ground('asphalt', -11.6, 11.6, STRIP.z0, STRIP.z1);
  A.footpath(11.6);
  A.lanes('asphalt');
  for (const side of [-1, 1]) {
    A.ground('tiles', side > 0 ? EDGE : -FAR, side > 0 ? FAR : -EDGE, STRIP.z0, STRIP.z1, 0.012);
    for (const x of [4.2, 7.9]) A.dashes(side * x, 'paint', 3, 5);
    A.line(side * 11.2, 'paintY', 0.16);
  }
  for (const z of [-24, -58]) A.zebra(z, 11, 3.4);
  // the median, broken by gaps where people cross
  for (let z = -17; z > STRIP.z0 + 3; z -= 4) if (Math.abs(z + 24) > 4 && Math.abs(z + 58) > 5 && Math.floor(-z / 4) % 5 !== 0) A.prop('median', 0, z, 0, { temp: 0.22 }, [1.2, 4]);
  for (const b of [...A.row(-1, EDGE + 4, 13, ['office', 'shop', 'shop'], [9, 18], [12, 20], { gap: 0.2, roof: 'flat' }), ...A.row(-1, EDGE + 20.5, 14, ['office', 'office', 'shop'], [15, 27], [16, 24], { gap: 2.5, roof: 'flat', behind: true })])
    if (R.chance(0.5)) S.put('billboard', b.x + b.w / 2 - 2.2, b.z, HALF_PI - R.range(0, 0.5), { y: b.h + 0.1, temp: 0.36, scale: R.range(0.9, 1.25) });
  A.row(1, EDGE + 7.5, 12, ['shop', 'shop', 'office'], [6, 6.2], [12, 20], { gap: 0.2 });
  A.row(1, EDGE + 23, 14, ['office', 'shop'], [9, 15], [14, 22], { gap: 2 });
  // forecourt on the near side: stalls, trees, a hoarding on the pavement
  for (let z = STRIP.z1 - 4; z > STRIP.z0; z -= R.range(5, 9)) if (!A.mouth(1, z - 3, z + 3, 0.4)) S.put(['tree', 'stall', 'cart', 'bike', 'tuktuk', 'palm'][Math.floor(R.range(0, 6))], EDGE + 3.4, z, HALF_PI * Math.floor(R.range(0, 4)) + R.range(-0.2, 0.2), { temp: 0.24, scale: 0.95 });
  // elevated line from left front to right back; its piers miss the lane's middle
  const [ax, az, yaw] = [0, -66, 0.35];
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const on = (u: number, v = 0) => [ax + u * c + v * s, az - u * s + v * c] as const;
  for (let i = -5; i <= 6; i++) {
    const u = i * 12 + 6;
    const [x, z] = on(u);
    if (i === -3 || i === -2) continue; // the station
    S.put('viaduct', x, z, yaw, { temp: 0.23 });
    if (Math.abs(x) < EDGE + 4) A.block(x, z, 3.4, 2.8, yaw);
  }
  const st = on(-24);
  S.put('station', st[0], st[1], yaw, { temp: 0.25 });
  const tr = on(-7, 1.9);
  S.put('train', tr[0], tr[1], yaw, { y: 10.8, temp: 0.33 });
  // covered footbridge
  S.put('footbridge', 0, -29, 0, { temp: 0.24 });
  for (const side of [-1, 1]) A.block(side * 15.4, -29, 1.9, 18.4);
  A.park(['2010_toyota_prius.glb', 'toyota_aeroace.glb', '2010_toyota_prius.glb', 'tuktuk', '2016_toyota_crown_police.glb'], -1, 9.7, [5, 12]);
  A.park(['2027_mercedes-benz_gls_facelift_low_poly.glb', '2010_toyota_prius.glb', 'songthaew', '2022_toyota_esquire.glb'], 1, 9.7, [7, 15]);
  for (const [x, z] of [[-5.8, -38], [5.9, -49], [-6, -81], [6, -78]]) A.vehicle('2010_toyota_prius.glb', x, z, R.range(-0.5, 0.5));
  for (const [side, z] of [[-1, -44], [1, -56], [1, -90]]) if (!A.mouth(side, z - 3, z + 3)) A.prop('busstop_graffiti.glb', side * 13.2, z, side > 0 ? -HALF_PI : HALF_PI, { temp: 0.25, detail: 0.32 } as object, [1.6, 4]);
  // the towers' own signs on the pavement, advertising screens gone dead mid-picture
  for (const [name, x, z, yaw] of [['sg_t_metropolis', -13.3, -13.5, 0.75], ['sg_t_square', -13.3, -48, 0.7], ['sg_t_silom', 13.4, -44, 0.3], ['sg_screen1', 13.2, -9.5, 0.35], ['sg_screen2', 13.2, -52, 0.35]] as const)
    if (!A.mouth(Math.sign(x), z - 1.5, z + 1.5, 0.3)) A.prop(name, x, z, yaw, { temp: 0.26 }, [2, 1.6]);
  S.put('sg_taxi', -12.4, -36, 0.6, { temp: 0.26 });
  S.put('sg_bb_siamtea', EDGE + 12, -7.5, 0.5, { y: 6.2, temp: 0.3 });
  A.hoarding('sg_bb_smart5g', EDGE + 4.5, -62, 0.25);
  A.wires(-1, 13.6, 17, 0, -41);
}

/** the last base in town, taken over: blast walls, towers, bunkers, and what grows out of them */
function hive(A: Avenue) {
  const { S, R } = A;
  A.slabs(-EDGE, EDGE, 6.2, ['broken', 'slabB', 'broken', 'slab'], 0.2);
  A.lanes('broken');
  for (const side of [-1, 1]) {
    A.ground('soil', side > 0 ? EDGE : -FAR, side > 0 ? FAR : -EDGE, STRIP.z0, STRIP.z1, 0.012);
    A.fence('twall', side, 6, EDGE, { temp: 0.24, skip: (z) => side > 0 && Math.abs(z + 23) < 3.2 });
  }
  const spot = (name: string, x: number, z: number, yaw: number, temp: number, half: number, o = {}) => {
    if (!A.mouth(Math.sign(x), z - half, z + half, 0.2) && !A.taken(x - half, x + half, z - half, z + half)) S.put(name, x, z, yaw, { temp, ...o });
  };
  // left: the command dome, hangars, block houses behind the wall
  spot('bunker', -23.5, -29, HALF_PI, 0.25, 6);
  spot('hangar', -18, -66.5, HALF_PI, 0.2, 7.6);
  spot('bunker', -24, -109, HALF_PI, 0.24, 6);
  spot('hangar', -18, -87.5, HALF_PI, 0.19, 7.6);
  A.row(-1, EDGE + 23, 14, ['bunker', 'bunker', 'warehouse'], [6, 9], [14, 24], { gap: 5 });
  spot('radiomast', -33, -47, 0.3, 0.3, 3);
  spot('radiomast', -20, -46, 1.3, 0.3, 3);
  // right: low block houses, a second line of wall, the airfield behind
  for (const g of A.segs(1))
    for (let z = g.z1 - 6; z > g.z0 + 5; z -= 15) if (!A.taken(17, 27, z - 5, z + 5)) putBuilding(S, { x: EDGE + 7.4, z, w: 7, d: 9, h: 3.2, faces: 2 | 4 | 1, roof: 'flat' }, 'bunker', R.next, 0.23);
  A.fence('twall', 1, 6, EDGE + 15, { temp: 0.22 });
  A.row(1, EDGE + 19, 18, ['warehouse', 'bunker'], [6, 6.2], [18, 28], { gap: 6 });
  spot('radiomast', 25.5, -96, 0.8, 0.3, 3);
  for (const [x, z] of [[-17.4, -13], [-17.4, -51], [17.6, -35], [-17.4, -120], [17.6, -70], [17.6, -108]]) spot('watchtower', x, z, x > 0 ? -HALF_PI : HALF_PI, 0.27, 2);
  // wrecks and what the nest has put up on them
  for (const [x, z, yaw] of [[-7.5, -36, 0.7], [8.6, -58, -0.5], [-8.8, -84, 2.6], [6.4, -104, 1.1]]) A.vehicle('apc', x, z, yaw, 0.25);
  A.park(['pickup', 'truck6', 'pickup_rack'], 1, 11.8, [16, 30]);
  for (const [x, z, k] of [[-12.2, -22, 0.85], [12.3, -47, 1], [-12, -62, 1.1], [11.9, -88, 1.2], [-11.6, -101, 1.3], [-20, -40, 1.5], [21, -52, 1.2], [-26, -76, 1.7], [22, -86, 1.6]]) {
    if (A.mouth(Math.sign(x), z - 3, z + 3, 0.2)) continue;
    A.prop('growth', x, z, z, { temp: 0.46, scale: k }, Math.abs(x) < EDGE ? [3 * k, 3 * k] : null);
  }
  // what is left of the town's advertising
  S.put('sg_bb_sky', -EDGE - 3.4, -17.5, 1.05, { y: -0.7, tiltX: -0.5, tiltZ: 0.12, temp: 0.26 });
  A.hoarding('sg_bb_siamnet', EDGE + 5, -78, 0.3, 6, 0.1);
  // hedgehogs of rail across the approach
  for (let i = 0; i < 15; i++) {
    const [x, z] = [R.range(-11, 11), R.range(-118, -20)];
    if (A.quads.some((q) => Math.hypot((q[0] + q[4]) / 2 - x, (q[1] + q[5]) / 2 - z) < 5)) continue;
    for (const [a, b] of [[0.78, 0], [-0.78, 0], [0.78, HALF_PI]]) {
      const g = new THREE.BoxGeometry(0.16, 1.9, 0.16).rotateZ(a).rotateY(b + x).translate(x, 0.62, z);
      A.B.mesh(g, A.B.pair('hedgehog', { temp: 0.17, nvgColor: 0x2b2c28, roughness: 0.6, metalness: 0.5 })).castShadow = true;
    }
    A.block(x, z, 1.1, 1.1);
  }
}

/** what flanks the FOB itself: ground, the block on the far side and its height, low things on the near side */
type Low = [string, number, number, number, number?][];
type Avenues = Exclude<MapTheme, 'market'>;
const BESIDE: Record<Avenues, [Look, Style, number, Low]> = {
  residential: ['slabB', 'shop', 12, [['tin1a', 20, 2.5, -HALF_PI], ['tin1b', 20, 12, -HALF_PI], ['pickup', 33, 0, 0.1], ['bike', 32, 6, 1]]],
  industrial: ['slabB', 'warehouse', 7.5, [['oiltank', 24.5, 1.4, 3], ['truck6', 33, 2, 0.05], ['container', 21.5, 9.5, 0.05, 0.17], ['container', 24.3, 9.4, 0, 0.2]]],
  harbor: ['slab', 'warehouse', 9, []],
  hospital: ['asphalt', 'hospital', 15, [['toyota_hiace_ambulance.glb', 21.6, 0, HALF_PI], ['2015_mazda2.glb', 21.6, 2.9, -HALF_PI], ['pickup', 21.8, 5.8, HALF_PI], ['2005_nissan_march.glb', 31, -2.6, HALF_PI], ['tree', 26.5, 9, 0, 0.19]]],
  downtown: ['tiles', 'office', 18, [['tree', 21.5, -1, 0, 0.19], ['stall', 22, 4, 0.4], ['tuktuk', 27, 1, 1.2], ['stall', 26, 7, 1.7], ['palm', 31, 4, 0, 0.19]]],
  hive: ['soil', 'bunker', 9, [['twall', 19.6, -3.6, 0], ['apc', 25, 1, 0.7], ['growth', 30, 7, 1, 0.46], ['container', 21, 9, 0.6, 0.18]]],
};
/** cracks in the road, sheets of paper blown over it */
const WEAR: Record<Avenues, [number, number]> = { residential: [26, 420], industrial: [14, 160], harbor: [9, 0], hospital: [7, 140], downtown: [16, 380], hive: [60, 520] };

const LAYOUT: Record<Exclude<MapTheme, 'market'>, (A: Avenue) => void> = { residential, industrial, harbor, hospital, downtown, hive };

/**
 * The avenue of a campaign district. `narrow`: the district forces the narrow alley (game/districts.ts), which only
 * the market does; every other layout keeps the full lane. Null while the models are missing: the old avenue stays.
 */
export function buildDistrictAvenue(theme: MapTheme, narrow: boolean, seed: number, alleys: readonly Alley[], reg: MaterialRegistry, scene: THREE.Scene, free: (x: number, z: number) => boolean): NarrowStreet | null {
  if (narrow) return buildNarrowStreet(seed, alleys, reg, scene, free);
  if (!getDistrictKit()) return null;
  const old = scene.getObjectByName('GlbBuildings');
  const kept: THREE.Box3[] = [];
  const undo: (() => void)[] = [];
  // the old avenue's buildings go, except the ones behind the FOB
  for (const b of old?.children ?? []) {
    const box = new THREE.Box3().setFromObject(b);
    const [cx, cz] = [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
    const gone = Math.abs(cx) < FAR + 8 && cz > STRIP.z0 - 4 && box.min.z < STRIP.z1;
    if (!gone) kept.push(box);
    else if (b.visible) {
      b.visible = false;
      undo.push(() => (b.visible = true));
    }
  }
  const inside = (x: number, z: number) => Math.abs(x) < FAR + 6 && z > STRIP.z0 - 6 && (z < -6.4 || (Math.abs(x) > 18.6 && z < 16));
  undo.push(clearAvenue(scene, inside, /^(Fortifications.*|GlbVehicles|GlbStreetProps|SceneDressing|FobStreetDressing|GlbForest|ProceduralGrass|Environment)$/, true));
  const restore = () => undo.forEach((f) => f());

  if (theme === 'market') {
    const street = buildNarrowStreet(seed, alleys, reg, scene, (x, z) => !kept.some((b) => x > b.min.x - 0.5 && x < b.max.x + 0.5 && z > b.min.z - 0.5 && z < b.max.z + 0.5), 13.3);
    return {
      ...street,
      dispose: () => {
        street.dispose();
        restore();
      },
    };
  }
  const B = new DressingBuilder(reg, 'DistrictAvenue');
  const A = new Avenue(B, reg, seed, alleys, kept);
  const [look, style, h, low] = BESIDE[theme];
  A.flanks(look, style, h, low);
  LAYOUT[theme](A);
  // each road wears in its own way: patches, puddles, cracks and rubbish are dealt afresh for every district
  const { R } = A;
  const [cracks, paper] = WEAR[theme];
  const clean = theme === 'hospital' || theme === 'harbor';
  addGroundDetail(B, [{ x0: clean ? -9 : 1 - EDGE, x1: clean ? 3 : EDGE - 1, z0: STRIP.z0, z1: FRONT }], R.next);
  addRoadDecals(B, Array.from({ length: cracks }, () => ({ x: R.range(-12, 12), z: R.range(STRIP.z0 + 3, -8) })), R.next);
  if (paper) addLitter(B, [{ x0: -EDGE, x1: EDGE, z0: STRIP.z0, z1: FRONT }], R.next, paper);
  A.shut(-1);
  A.shut(1);
  A.S.flush();
  return {
    group: B.group,
    quads: A.quads,
    tick: (t) => A.ticks.forEach((f) => f(t)),
    dispose: () => {
      A.onDispose.forEach((f) => f());
      B.dispose();
      restore();
    },
  };
}
