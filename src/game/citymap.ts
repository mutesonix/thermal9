import type { Archetype, City } from './campaign';

/**
 * Procedural city plan for the campaign tacmap, built from the campaign seed.
 *
 * Districts are organic regions (a domain-warped Voronoi of the 3x3 campaign grid, so the gameplay graph is
 * unchanged), each with its own street lattice: angle, block size and building height come from the
 * district's archetype and mapSeed. A river crosses the city (through the harbour when there is one),
 * arterial roads join neighbouring districts, parks are scattered in the softer districts.
 * Pure data: no DOM, no three.js. Rendering lives in src/components/CityMap3D.tsx.
 */
export const MAP_W = 1800;
export const MAP_H = 1200;
const CELL = 6; // mask resolution in map units
export const GW = MAP_W / CELL;
export const GH = MAP_H / CELL;

export interface Building {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  zone: number;
}
export interface Block {
  x: number;
  y: number;
  w: number;
  d: number;
  rot: number;
  zone: number;
}
export interface BorderSeg {
  a: [number, number];
  b: [number, number];
  /** the two districts this border separates (z0 < z1); z1 = -1 for the city edge */
  z0: number;
  z1: number;
}
export interface CityPlan {
  seeds: [number, number][];
  /** district id per mask cell (GW x GH) */
  owner: Int8Array;
  water: Uint8Array;
  park: Uint8Array;
  river: [number, number][];
  riverWidth: number;
  /** arterial road polyline per neighbouring district pair, key `${a}-${b}` with a < b */
  arterials: Map<string, [number, number][]>;
  blocks: Block[];
  buildings: Building[];
  borders: BorderSeg[];
  /** open area (helipad / FOB yard) per district, if any */
  yards: { x: number; y: number; r: number; zone: number }[];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise(seed: number) {
  const hash = (x: number, y: number) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = sm(x - xi);
    const fy = sm(y - yi);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; // 0..1
  };
}

const BLOCK: Record<Archetype, { s: number; street: number; hMin: number; hMax: number; lots: number; vacant: number }> = {
  downtown: { s: 34, street: 6, hMin: 12, hMax: 80, lots: 2, vacant: 0.04 },
  residential: { s: 19, street: 4, hMin: 2.5, hMax: 8, lots: 3, vacant: 0.1 },
  market: { s: 16, street: 3.5, hMin: 2.5, hMax: 7, lots: 3, vacant: 0.05 },
  industrial: { s: 40, street: 6, hMin: 5, hMax: 13, lots: 2, vacant: 0.15 },
  harbor: { s: 36, street: 6, hMin: 4, hMax: 11, lots: 2, vacant: 0.18 },
  hospital: { s: 30, street: 6, hMin: 6, hMax: 30, lots: 2, vacant: 0.12 },
  hive: { s: 22, street: 5, hMin: 1.5, hMax: 9, lots: 2, vacant: 0.3 },
  lz: { s: 34, street: 7, hMin: 3, hMax: 7, lots: 1, vacant: 0.25 },
};

export function buildCityPlan(city: City): CityPlan {
  const R = rng(city.seed ^ 0x5bd1e995);
  const warp = valueNoise(city.seed);
  const warp2 = valueNoise(city.seed ^ 0x27d4eb2f);
  const cw = MAP_W / 3;
  const ch = MAP_H / 3;
  const seeds: [number, number][] = city.zones.map((z) => [(z.gx + 0.5) * cw + (R() - 0.5) * cw * 0.34, (z.gy + 0.5) * ch + (R() - 0.5) * ch * 0.34]);

  // warped distance field: the same function gives owners and smooth borders
  const WARP = 150;
  const F = 1 / 300;
  const oct = (n: (x: number, y: number) => number, x: number, y: number) => (n(x * F, y * F) - 0.5) * 2 + (n(x * F * 2.7 + 5, y * F * 2.7 + 3) - 0.5) * 0.7;
  const warped = (x: number, y: number): [number, number] => [x + oct(warp, x, y) * WARP, y + oct(warp2, x + 1700, y + 900) * WARP];
  const dists = (x: number, y: number) => {
    const [qx, qy] = warped(x, y);
    return seeds.map(([sx, sy]) => Math.hypot(qx - sx, qy - sy * 1.0));
  };
  const owner = new Int8Array(GW * GH);
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const d = dists((i + 0.5) * CELL, (j + 0.5) * CELL);
      let best = 0;
      for (let k = 1; k < d.length; k++) if (d[k] < d[best]) best = k;
      owner[j * GW + i] = best;
    }
  const ownerAt = (x: number, y: number) => {
    const i = Math.floor(x / CELL);
    const j = Math.floor(y / CELL);
    if (i < 0 || j < 0 || i >= GW || j >= GH) return -1;
    return owner[j * GW + i];
  };

  // ---- river: edge to edge, through the harbour if the city has one
  const harbor = city.zones.find((z) => z.archetype === 'harbor');
  const horizontal = harbor ? harbor.gy === 1 || (harbor.gx !== 1 && R() < 0.5) : R() < 0.5;
  const ctrl: [number, number][] = [];
  if (horizontal) {
    const yMid = harbor ? seeds[harbor.id][1] + (R() - 0.5) * 60 : ch * (1 + Math.floor(R() * 2)) + (R() - 0.5) * 80;
    for (let k = 0; k <= 6; k++) ctrl.push([-40 + (k / 6) * (MAP_W + 80), yMid + (k === 0 || k === 6 ? 0 : (R() - 0.5) * 240)]);
    if (harbor) ctrl[Math.round((seeds[harbor.id][0] / MAP_W) * 6)][1] = seeds[harbor.id][1];
  } else {
    const xMid = harbor ? seeds[harbor.id][0] + (R() - 0.5) * 60 : cw * (1 + Math.floor(R() * 2)) + (R() - 0.5) * 80;
    for (let k = 0; k <= 6; k++) ctrl.push([xMid + (k === 0 || k === 6 ? 0 : (R() - 0.5) * 240), -40 + (k / 6) * (MAP_H + 80)]);
    if (harbor) ctrl[Math.round((seeds[harbor.id][1] / MAP_H) * 6)][0] = seeds[harbor.id][0];
  }
  const river = catmull(ctrl, 16);
  // small meander on top of the spline
  for (let k = 0; k < river.length; k++) {
    const n = (warp(k * 0.11, 3.3) - 0.5) * 34;
    if (horizontal) river[k][1] += n;
    else river[k][0] += n;
  }
  const riverWidth = 26 + R() * 14;
  const water = new Uint8Array(GW * GH);
  stampPolyline(water, river, riverWidth / 2 + 3);

  // ---- arterials between neighbouring districts (curved through the shared border)
  const arterials = new Map<string, [number, number][]>();
  const roadMask = new Uint8Array(GW * GH);
  for (const z of city.zones)
    for (const n of z.neighbors) {
      if (n < z.id) continue;
      const [ax, ay] = seeds[z.id];
      const [bx, by] = seeds[n];
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const nx = -(by - ay);
      const ny = bx - ax;
      const len = Math.hypot(nx, ny) || 1;
      const off = (R() - 0.5) * 0.35 * len;
      const pts = catmull(
        [
          [ax, ay],
          [mx + (nx / len) * off, my + (ny / len) * off],
          [bx, by],
        ],
        24
      );
      arterials.set(`${z.id}-${n}`, pts);
      stampPolyline(roadMask, pts, 8);
    }
  // ring road around the LZ, so the FOB reads as a base
  const yards: CityPlan['yards'] = [];
  const lz = seeds[city.lzId];
  yards.push({ x: lz[0], y: lz[1], r: 70, zone: city.lzId });
  const hv = seeds[city.hiveId];
  yards.push({ x: hv[0], y: hv[1], r: 46, zone: city.hiveId });

  // ---- parks: in softer districts, never in the river
  const park = new Uint8Array(GW * GH);
  const soft = city.zones.filter((z) => z.archetype === 'residential' || z.archetype === 'hospital' || z.archetype === 'downtown' || z.archetype === 'market');
  const nParks = 5 + Math.floor(R() * 4);
  for (let p = 0; p < nParks && soft.length; p++) {
    const z = soft[Math.floor(R() * soft.length)];
    const cx = seeds[z.id][0] + (R() - 0.5) * cw * 0.7;
    const cy = seeds[z.id][1] + (R() - 0.5) * ch * 0.7;
    const rx = 22 + R() * 46;
    const ry = 16 + R() * 34;
    const rot = R() * Math.PI;
    stampEllipse(park, cx, cy, rx, ry, rot);
  }

  // ---- blocks and buildings: one rotated lattice per district
  const blocks: Block[] = [];
  const buildings: Building[] = [];
  const free = (x: number, y: number, zone: number) => {
    const i = Math.floor(x / CELL);
    const j = Math.floor(y / CELL);
    if (i < 0 || j < 0 || i >= GW || j >= GH) return false;
    const c = j * GW + i;
    return owner[c] === zone && !water[c] && !park[c] && !roadMask[c];
  };
  for (const z of city.zones) {
    const Z = rng(z.mapSeed ^ 0x9e3779b1);
    const spec = BLOCK[z.archetype];
    const rot = (Z() - 0.5) * 1.1;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const [sx, sy] = seeds[z.id];
    const s = spec.s;
    const reach = Math.ceil(Math.max(cw, ch) / s) + 4;
    for (let a = -reach; a <= reach; a++)
      for (let b = -reach; b <= reach; b++) {
        // every 4th street is an avenue (wider)
        const bw = s - spec.street - (a % 4 === 0 ? 4 : 0);
        const bd = s - spec.street - (b % 4 === 0 ? 4 : 0);
        const lx = (a + 0.5) * s;
        const ly = (b + 0.5) * s;
        const cx = sx + lx * cos - ly * sin;
        const cy = sy + lx * sin + ly * cos;
        if (!free(cx, cy, z.id)) continue;
        // corners must be inside too, so blocks stop cleanly at borders, banks and roads
        let ok = true;
        for (const [ux, uy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          const px = (ux * bw) / 2;
          const py = (uy * bd) / 2;
          if (!free(cx + px * cos - py * sin, cy + px * sin + py * cos, z.id)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        if (yards.some((y) => y.zone === z.id && Math.hypot(cx - y.x, cy - y.y) < y.r)) continue;
        blocks.push({ x: cx, y: cy, w: bw, d: bd, rot, zone: z.id });
        // lots
        const n = 1 + Math.floor(Z() * spec.lots);
        const m = 1 + Math.floor(Z() * spec.lots);
        const distC = Math.hypot(cx - sx, cy - sy) / (Math.max(cw, ch) * 0.6);
        for (let p = 0; p < n; p++)
          for (let q = 0; q < m; q++) {
            if (Z() < spec.vacant) continue;
            const lw = bw / n;
            const ld = bd / m;
            const inset = 1.2 + Z() * 1.6;
            const ox = -bw / 2 + lw * (p + 0.5);
            const oy = -bd / 2 + ld * (q + 0.5);
            let h = spec.hMin + (spec.hMax - spec.hMin) * Math.pow(Z(), 2.2);
            if (z.archetype === 'downtown') h *= Math.max(0.25, 1.15 - distC); // towers cluster at the centre
            if (z.archetype === 'hospital' && p === 0 && q === 0 && Z() < 0.3) h *= 1.6;
            buildings.push({
              x: cx + ox * cos - oy * sin,
              y: cy + ox * sin + oy * cos,
              w: Math.max(2, lw - inset * 2),
              d: Math.max(2, ld - inset * 2),
              h,
              rot,
              zone: z.id,
            });
          }
      }
  }

  // ---- smooth district borders: marching squares on d_z - min(d_other), one pass per district
  const borders: BorderSeg[] = [];
  const S = 10; // border sampling step (finer than CELL is not needed: interpolation smooths it)
  const nx = Math.floor(MAP_W / S) + 1;
  const ny = Math.floor(MAP_H / S) + 1;
  const field: number[][] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) field.push(dists(i * S, j * S));
  const nearestOther = (x: number, y: number, z: number) => {
    const d = dists(x, y);
    let best = -1;
    for (let k = 0; k < d.length; k++) if (k !== z && (best < 0 || d[k] < d[best])) best = k;
    return best;
  };
  for (let z = 0; z < seeds.length; z++) {
    const g = (idx: number) => {
      const d = field[idx];
      let m = Infinity;
      for (let k = 0; k < d.length; k++) if (k !== z && d[k] < m) m = d[k];
      return d[z] - m;
    };
    const val = new Float32Array(nx * ny);
    for (let k = 0; k < nx * ny; k++) val[k] = g(k);
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v0 = val[j * nx + i];
        const v1 = val[j * nx + i + 1];
        const v2 = val[(j + 1) * nx + i + 1];
        const v3 = val[(j + 1) * nx + i];
        const code = (v0 < 0 ? 1 : 0) | (v1 < 0 ? 2 : 0) | (v2 < 0 ? 4 : 0) | (v3 < 0 ? 8 : 0);
        if (code === 0 || code === 15) continue;
        const x0 = i * S;
        const y0 = j * S;
        const lerp = (a: number, b: number) => a / (a - b);
        const top: [number, number] = [x0 + S * lerp(v0, v1), y0];
        const right: [number, number] = [x0 + S, y0 + S * lerp(v1, v2)];
        const bottom: [number, number] = [x0 + S * lerp(v3, v2), y0 + S];
        const left: [number, number] = [x0, y0 + S * lerp(v0, v3)];
        const segs: [[number, number], [number, number]][] = [];
        switch (code) {
          case 1: case 14: segs.push([left, top]); break;
          case 2: case 13: segs.push([top, right]); break;
          case 3: case 12: segs.push([left, right]); break;
          case 4: case 11: segs.push([right, bottom]); break;
          case 6: case 9: segs.push([top, bottom]); break;
          case 7: case 8: segs.push([left, bottom]); break;
          case 5: segs.push([left, top], [right, bottom]); break;
          case 10: segs.push([top, right], [left, bottom]); break;
        }
        for (const [a, b] of segs) {
          const o = nearestOther((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
          if (o < z) continue; // each shared border once
          borders.push({ a, b, z0: z, z1: o });
        }
      }
  }

  return { seeds, owner, water, park, river, riverWidth, arterials, blocks, buildings, borders, yards };

  function stampPolyline(mask: Uint8Array, pts: [number, number][], r: number) {
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, ay] = pts[k];
      const [bx, by] = pts[k + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL * 0.8)));
      for (let t = 0; t <= steps; t++) stampDisc(mask, ax + ((bx - ax) * t) / steps, ay + ((by - ay) * t) / steps, r);
    }
  }
  function stampDisc(mask: Uint8Array, x: number, y: number, r: number) {
    const i0 = Math.max(0, Math.floor((x - r) / CELL));
    const i1 = Math.min(GW - 1, Math.floor((x + r) / CELL));
    const j0 = Math.max(0, Math.floor((y - r) / CELL));
    const j1 = Math.min(GH - 1, Math.floor((y + r) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) <= r) mask[j * GW + i] = 1;
  }
  function stampEllipse(mask: Uint8Array, x: number, y: number, rx: number, ry: number, rot: number) {
    const r = Math.max(rx, ry);
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const i0 = Math.max(0, Math.floor((x - r) / CELL));
    const i1 = Math.min(GW - 1, Math.floor((x + r) / CELL));
    const j0 = Math.max(0, Math.floor((y - r) / CELL));
    const j1 = Math.min(GH - 1, Math.floor((y + r) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * CELL - x;
        const dy = (j + 0.5) * CELL - y;
        const u = (dx * c + dy * s) / rx;
        const v = (-dx * s + dy * c) / ry;
        if (u * u + v * v <= 1 && !water[j * GW + i]) mask[j * GW + i] = 1;
      }
  }
  void ownerAt;
}

/** Catmull-Rom through the points, `per` samples per span */
function catmull(p: [number, number][], per: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([...p[p.length - 1]] as [number, number]);
  return out;
}
