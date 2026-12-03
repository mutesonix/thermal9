import * as THREE from 'three';
import { WAVE_CONFIG } from '../../config/balance';
import { FortificationKit, instancePieces, makeRng, type FortKind, type FortPiece, type Rng } from './fortifications';
import type { MaterialRegistry } from '../thermalShaders';

// ============================================================================
// MAP LAYOUT LANGUAGE
// A map = seed + a list of features. The generator turns features into placed
// pieces (seeded jitter, damage, gaps), so the same description always produces
// the same map and a new level only needs a new MapLayout object.
// Coordinates: x across the corridor, z along it (enemies come from -z, FOB at z≈0).
// ============================================================================

type V2 = [number, number];

export type Feature =
  /** Line of gabions (HESCO), 1-3 high; `gapChance` knocks out units for a battle-damaged wall */
  | { kind: 'hescoWall'; from: V2; to: V2; layers?: number; gapChance?: number; topSandbags?: boolean }
  /** Jersey barriers end-to-end along a line; `disorder` 0..1 pushes some askew / missing */
  | { kind: 'barrierLine'; from: V2; to: V2; disorder?: number }
  /** Stack(s) of tyres; count = number of stacks around `at` */
  | { kind: 'tyreStacks'; at: V2; count?: number; maxHeight?: number; radius?: number }
  /** Sandbag wall in running-bond courses */
  | { kind: 'sandbagWall'; from: V2; to: V2; courses?: number }
  /** Loose pyramid pile of bags (as dumped from a truck) */
  | { kind: 'sandbagPile'; at: V2; size?: number; yaw?: number }
  /** Reference "fighting position": 3x2 HESCO block + jersey + tyre stack + sandbag pile */
  | { kind: 'outpost'; at: V2; yaw?: number }
  /** Random debris of the given kinds inside a rectangle */
  | { kind: 'scatter'; area: { x0: number; x1: number; z0: number; z1: number }; count: number; kinds: FortKind[] };

export interface MapLayout {
  id: string;
  name: string;
  seed: number;
  features: Feature[];
}

const DIMS = FortificationKit.dims;
const VARIANTS = 3;

class Builder {
  pieces: FortPiece[] = [];
  constructor(public rng: Rng) {}

  put(kind: FortKind, x: number, y: number, z: number, yaw: number, tiltX = 0, tiltZ = 0, scale = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')),
      new THREE.Vector3(scale, scale, scale)
    );
    this.pieces.push({ kind, variant: Math.floor(this.rng.next() * VARIANTS), matrix: m });
  }

  /** Walk a segment in steps of `step`, giving position + heading for each slot */
  along(from: V2, to: V2, step: number, fn: (x: number, z: number, yaw: number, i: number) => void) {
    const dx = to[0] - from[0], dz = to[1] - from[1];
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz); // local +Z along the line
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      fn(from[0] + dx * t, from[1] + dz * t, yaw, i);
    }
  }
}

function hescoWall(b: Builder, f: Extract<Feature, { kind: 'hescoWall' }>) {
  const layers = f.layers ?? 1;
  b.along(f.from, f.to, DIMS.hesco.w, (x, z, yaw, i) => {
    for (let l = 0; l < layers; l++) {
      if (l > 0 && b.rng.chance(f.gapChance ?? 0)) continue;
      if (l === 0 && b.rng.chance((f.gapChance ?? 0) * 0.3)) continue;
      // Gabions settle unevenly: tiny lean + offset per unit
      b.put('hesco', x + b.rng.jitter(0.03), l * (DIMS.hesco.h - 0.04), z + b.rng.jitter(0.03), yaw + b.rng.jitter(0.025), b.rng.jitter(0.012), b.rng.jitter(0.012));
    }
    if (f.topSandbags) {
      // Continuous sandbag parapet along the whole wall: bags laid lengthwise in two rows
      // (front/back) with a staggered second course on top, no gaps.
      void i;
      const top = layers * (DIMS.hesco.h - 0.04) - 0.02;
      const ax = Math.sin(yaw), az = Math.cos(yaw); // along the wall
      const cx = Math.cos(yaw), cz = -Math.sin(yaw); // across the wall
      const L = DIMS.hesco.w / 2; // two bags per gabion
      for (const along of [-L / 2, L / 2]) {
        for (const across of [-0.2, 0.2]) {
          b.put('sandbag', x + ax * along + cx * across + b.rng.jitter(0.015), top, z + az * along + cz * across, yaw - Math.PI / 2 + b.rng.jitter(0.05));
        }
      }
      // second course, offset half a bag (running bond) and centred on the wall
      for (const along of [0, L]) {
        b.put('sandbag', x + ax * along, top + DIMS.sandbag.height * 0.8, z + az * along, yaw - Math.PI / 2 + b.rng.jitter(0.05));
      }
    }
  });
}

function barrierLine(b: Builder, f: Extract<Feature, { kind: 'barrierLine' }>) {
  const dis = f.disorder ?? 0;
  b.along(f.from, f.to, DIMS.jersey.length + 0.08, (x, z, yaw) => {
    if (b.rng.chance(dis * 0.25)) return; // missing segment
    const shoved = b.rng.chance(dis * 0.3);
    const off = shoved ? b.rng.jitter(0.9) : 0;
    const ox = Math.cos(yaw) * off, oz = -Math.sin(yaw) * off;
    const knocked = b.rng.chance(dis * 0.08);
    b.put('jersey', x + ox, knocked ? 0.3 : 0, z + oz, yaw + (shoved ? b.rng.jitter(0.6) : b.rng.jitter(0.03)), 0, knocked ? Math.PI / 2 - 0.12 : 0);
  });
}

function tyreStacks(b: Builder, f: Extract<Feature, { kind: 'tyreStacks' }>) {
  const n = f.count ?? 1;
  const rad = f.radius ?? 0.6;
  for (let s = 0; s < n; s++) {
    const a = (s / n) * Math.PI * 2 + b.rng.jitter(0.4);
    const cx = f.at[0] + (n > 1 ? Math.cos(a) * rad : 0);
    const cz = f.at[1] + (n > 1 ? Math.sin(a) * rad : 0);
    const h = 1 + Math.floor(b.rng.next() * (f.maxHeight ?? 4));
    for (let k = 0; k < h; k++) {
      b.put('tyre', cx + b.rng.jitter(0.05), k * DIMS.tyre.height * 0.96, cz + b.rng.jitter(0.05), b.rng.next() * Math.PI, b.rng.jitter(0.04), b.rng.jitter(0.04));
    }
    // a fallen tyre leaning against the stack
    if (b.rng.chance(0.35)) b.put('tyre', cx + 0.55, 0.3, cz, b.rng.next() * Math.PI, 0, 1.2);
  }
}

function sandbagWall(b: Builder, f: Extract<Feature, { kind: 'sandbagWall' }>) {
  const courses = f.courses ?? 3;
  const L = DIMS.sandbag.length * 0.92;
  for (let c = 0; c < courses; c++) {
    const shift = c % 2 ? L / 2 : 0; // running bond
    const dx = f.to[0] - f.from[0], dz = f.to[1] - f.from[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const from: V2 = [f.from[0] + ux * shift, f.from[1] + uz * shift];
    b.along(from, f.to, L, (x, z, yaw) => {
      b.put('sandbag', x + b.rng.jitter(0.02), c * DIMS.sandbag.height * 0.82, z + b.rng.jitter(0.02), yaw + Math.PI / 2 + b.rng.jitter(0.08), b.rng.jitter(0.05), b.rng.jitter(0.05));
    });
  }
}

function sandbagPile(b: Builder, f: Extract<Feature, { kind: 'sandbagPile' }>) {
  const size = f.size ?? 4;
  const yaw = f.yaw ?? b.rng.next() * Math.PI;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  for (let layer = 0; layer < size; layer++) {
    const rowLen = size - layer;
    for (let r = 0; r < rowLen; r++) {
      for (let c = 0; c < 2; c++) {
        const lx = (r - (rowLen - 1) / 2) * DIMS.sandbag.width * 1.05 + b.rng.jitter(0.04);
        const lz = (c - 0.5) * DIMS.sandbag.length * 0.95 + b.rng.jitter(0.05);
        const x = f.at[0] + lx * cy + lz * sy;
        const z = f.at[1] - lx * sy + lz * cy;
        b.put('sandbag', x, layer * DIMS.sandbag.height * 0.8, z, yaw + b.rng.jitter(0.15), b.rng.jitter(0.1), b.rng.jitter(0.1));
      }
    }
  }
}

function outpost(b: Builder, f: Extract<Feature, { kind: 'outpost' }>) {
  const yaw = f.yaw ?? 0;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const local = (lx: number, lz: number): V2 => [f.at[0] + lx * c + lz * s, f.at[1] - lx * s + lz * c];
  const w = DIMS.hesco.w;
  // 3 wide x 2 high gabion block
  hescoWall(b, { kind: 'hescoWall', from: local(-1.5 * w, 0), to: local(1.5 * w, 0), layers: 2, gapChance: 0.05 });
  // jersey barrier angled at the left end
  const jp = local(-2.6, 0.9);
  b.put('jersey', jp[0], 0, jp[1], yaw + 0.35);
  // tyre stacks right of the block + one tyre left on top of the wall
  const t = local(2.3, 0.8);
  tyreStacks(b, { kind: 'tyreStacks', at: t, count: 2, maxHeight: 4, radius: 0.45 });
  const top = local(1.1, 0);
  b.put('tyre', top[0], 2 * (DIMS.hesco.h - 0.04) - 0.03, top[1], b.rng.next() * Math.PI);
  // sandbag pile in front
  sandbagPile(b, { kind: 'sandbagPile', at: local(1.4, 1.5), size: 3, yaw: yaw + 0.1 });
}

function scatter(b: Builder, f: Extract<Feature, { kind: 'scatter' }>) {
  for (let i = 0; i < f.count; i++) {
    const k = b.rng.pick(f.kinds);
    const x = b.rng.range(f.area.x0, f.area.x1);
    const z = b.rng.range(f.area.z0, f.area.z1);
    if (k === 'tyre') {
      const flat = b.rng.chance(0.6);
      b.put('tyre', x, flat ? 0 : 0.36, z, b.rng.next() * Math.PI * 2, 0, flat ? 0 : Math.PI / 2);
    } else if (k === 'sandbag') {
      b.put('sandbag', x, 0, z, b.rng.next() * Math.PI * 2, b.rng.jitter(0.15), b.rng.jitter(0.15));
    } else if (k === 'jersey') {
      const knocked = b.rng.chance(0.3);
      b.put('jersey', x, knocked ? 0.3 : 0, z, b.rng.next() * Math.PI, 0, knocked ? Math.PI / 2 - 0.12 : 0);
    } else {
      b.put('hesco', x, 0, z, b.rng.next() * Math.PI, b.rng.jitter(0.04), b.rng.jitter(0.04));
    }
  }
}

export function generateLayout(layout: MapLayout): FortPiece[] {
  const b = new Builder(makeRng(layout.seed));
  for (const f of layout.features) {
    switch (f.kind) {
      case 'hescoWall': hescoWall(b, f); break;
      case 'barrierLine': barrierLine(b, f); break;
      case 'tyreStacks': tyreStacks(b, f); break;
      case 'sandbagWall': sandbagWall(b, f); break;
      case 'sandbagPile': sandbagPile(b, f); break;
      case 'outpost': outpost(b, f); break;
      case 'scatter': scatter(b, f); break;
    }
  }
  return b.pieces;
}

export function buildMapFortifications(scene: THREE.Scene, reg: MaterialRegistry, layout: MapLayout, kit = new FortificationKit(reg)) {
  const pieces = generateLayout(layout);
  const group = instancePieces(kit, pieces, reg, `Fortifications:${layout.id}`);
  scene.add(group);
  console.info(`[MAP] ${layout.name}: ${pieces.length} procedural fortification pieces (seed ${layout.seed})`);
  return group;
}

// ============================================================================
// MAP PRESETS — add a new level by adding a layout here (or generating one)
// ============================================================================
const HW = WAVE_CONFIG.CORRIDOR_HALF_W;
const BZ = WAVE_CONFIG.BARRICADE_Z;

/** Level 1: city avenue kill-zone, FOB at the south crossroads (current map) */
export const MAP_HIGHWAY_FOB: MapLayout = {
  id: 'highway-fob',
  name: 'OBJ HIGHWAY // FOB THERMAL',
  seed: 9091,
  features: [
    // FOB perimeter: gabion wall across the road with sandbag firing step, taller wings at both ends
    { kind: 'hescoWall', from: [-HW - 1.2, BZ], to: [HW + 1.2, BZ], layers: 1, topSandbags: true },
    { kind: 'hescoWall', from: [-HW - 4.6, BZ], to: [-HW - 1.2, BZ], layers: 2, gapChance: 0.1 },
    { kind: 'hescoWall', from: [HW + 1.2, BZ], to: [HW + 4.6, BZ], layers: 2, gapChance: 0.1 },
    { kind: 'hescoWall', from: [-HW - 4.6, BZ + 1.1], to: [-HW - 4.6, BZ + 9], layers: 2 },
    { kind: 'hescoWall', from: [HW + 4.6, BZ + 1.1], to: [HW + 4.6, BZ + 9], layers: 2 },
    // Kill-zone flanks: jersey barriers, battle-worn further out
    { kind: 'barrierLine', from: [-HW - 0.55, -2], to: [-HW - 0.55, -70], disorder: 0.25 },
    { kind: 'barrierLine', from: [HW + 0.55, -2], to: [HW + 0.55, -70], disorder: 0.25 },
    { kind: 'barrierLine', from: [-HW - 0.55, -70], to: [-HW - 0.55, -144], disorder: 0.6 },
    { kind: 'barrierLine', from: [HW + 0.55, -70], to: [HW + 0.55, -144], disorder: 0.6 },
    // Overrun forward checkpoint at 100 m: chicane of barriers + abandoned outposts
    { kind: 'barrierLine', from: [-HW + 1, -100], to: [-2, -100], disorder: 0.7 },
    { kind: 'barrierLine', from: [3, -106], to: [HW - 1, -106], disorder: 0.7 },
    { kind: 'outpost', at: [-HW - 6, -96], yaw: Math.PI / 2 },
    { kind: 'outpost', at: [HW + 6, -112], yaw: -Math.PI / 2 },
    // FOB-side fighting positions + supply dumps
    { kind: 'outpost', at: [-HW - 7.5, 6], yaw: 0.15 },
    { kind: 'outpost', at: [HW + 7.5, 7], yaw: -0.1 },
    // Rear fighting line: sandbag wall across the full width of the FOB yard
    { kind: 'sandbagWall', from: [-HW + 0.5, BZ + 5.5], to: [-1.2, BZ + 5.5], courses: 3 },
    { kind: 'sandbagWall', from: [1.2, BZ + 5.5], to: [HW - 0.5, BZ + 5.5], courses: 3 },
    { kind: 'sandbagPile', at: [8.5, BZ + 12], size: 4 },
    { kind: 'tyreStacks', at: [-8, BZ + 13], count: 3, maxHeight: 5 },
    // Debris from earlier fighting inside the kill-zone (low pieces only)
    { kind: 'scatter', area: { x0: -HW + 1, x1: HW - 1, z0: -140, z1: -8 }, count: 26, kinds: ['tyre', 'sandbag', 'sandbag'] },
    { kind: 'scatter', area: { x0: HW + 1.5, x1: HW + 9, z0: -140, z1: -4 }, count: 18, kinds: ['tyre', 'jersey', 'sandbag', 'hesco'] },
    { kind: 'scatter', area: { x0: -HW - 9, x1: -HW - 1.5, z0: -140, z1: -4 }, count: 18, kinds: ['tyre', 'jersey', 'sandbag', 'hesco'] },
  ],
};

export const MAP_PRESETS: Record<string, MapLayout> = {
  [MAP_HIGHWAY_FOB.id]: MAP_HIGHWAY_FOB,
};
