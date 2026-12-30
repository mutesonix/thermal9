// Side-op arenas (round 17): every side op is fought on its own procedurally generated map, far
// off to the side of the FOB map (world X ≈ ARENA_X) so the main battlefield never shows.
// Pure data: the engine uses it for routes, spawns and walkable space, the renderer builds meshes from it.
import { buildDowntown } from './cityGen';
import { buildMission0Arena } from './mission0';

export type ArenaKind = 'alley' | 'street' | 'plaza' | 'compound' | 'mission0';
export const ARENA_X = 2000;
/** what a map is built out of (render/procedural/districtKit.ts); the layout does not depend on it */
export type MapTheme = 'residential' | 'market' | 'industrial' | 'harbor' | 'hospital' | 'downtown' | 'hive';
export const MAP_THEMES: readonly MapTheme[] = ['residential', 'market', 'industrial', 'harbor', 'hospital', 'downtown', 'hive'];

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export interface Pt {
  x: number;
  z: number;
}
export type BlockKind =
  | 'bldg' | 'wall' | 'car' | 'dumpster' | 'crate' | 'barrel' | 'container' | 'rubble' | 'fence' | 'shed' | 'pad' | 'fountain' | 'ac' | 'stairs'
  // roadblock kit (Cones & Barriers pack); `variant` picks the model
  | 'cone' | 'jersey' | 'barrier' | 'bollard' | 'planter';
export interface Block {
  kind: BlockKind;
  x: number;
  z: number;
  w: number; // size along X (before rot)
  d: number; // size along Z
  h: number;
  y?: number; // base height (wall-mounted units)
  rot?: number;
  /** building faces: which sides get windows (bitmask 1:+x 2:-x 4:+z 8:-z) */
  faces?: number;
  seed?: number;
  /** building facade style for the modular city kit: 0 brick, 1 metal/glass, 2 painted trim */
  style?: number;
  /** model variant for roadblock kinds */
  variant?: number;
  /** the thing a mid-mission event is about (events.ts): solid, but drawn by its own code */
  event?: boolean;
  /** knocked over (cones) */
  tipped?: boolean;
}

/** A street run between junctions (or a junction and the map edge). Kit pieces include the 3 m sidewalks. */
export interface Street {
  axis: 'x' | 'z';
  /** centreline coordinate across the street (x for a street running along z) */
  c: number;
  /** asphalt half width (3 = two lanes, 6 = four lanes) */
  a: number;
  /** extent along the street; s1 - s0 is a multiple of 6 m */
  s0: number;
  s1: number;
}
/** Where an avenue (running along z, asphalt half width ax) crosses a street (running along x, half width az) */
export interface Junction {
  x: number;
  z: number;
  ax: number;
  az: number;
}
/** Graph of street junctions / street ends: contacts route through it so they never get stuck on a block corner */
export interface NavGraph {
  nodes: Pt[];
  links: [number, number][];
}
export interface Spawn extends Pt {
  /** where the contact enters the team's space (mouth of a side alley / street); route goes through it */
  mouth: Pt;
  /** distance along the team route nearest to the mouth */
  along: number;
  /** Mission 0: which wave uses this spawn (1, 2, 3) */
  wave?: number;
}
export interface ArenaLayout {
  kind: ArenaKind;
  seed: number;
  /** the district this map lies in; absent on Mission 0 */
  theme?: MapTheme;
  walk: Rect[];
  route: Pt[];
  routeLen: number;
  spawns: Spawn[];
  blocks: Block[];
  bounds: Rect;
  /** ground strips with their own look (sidewalks, gravel) */
  strips: (Rect & { kind: 'sidewalk' | 'gravel' | 'stripe' })[];
  extraction: Pt | null;
  /** procedural city maps: road network for the street kit (sidewalks are also in `strips` for the fallback) */
  roads?: { streets: Street[]; junctions: Junction[]; /** open asphalt areas (car parks), tiled with the kit's asphalt */ lots?: Rect[] };
  nav?: NavGraph;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (lo: number, hi: number) => lo + (hi - lo) * next(), chance: (p: number) => next() < p };
}

export const routeLength = (r: Pt[]) => r.reduce((s, p, i) => (i ? s + Math.hypot(p.x - r[i - 1].x, p.z - r[i - 1].z) : 0), 0);

/** point at distance `s` along a polyline */
export function pointAlong(route: Pt[], s: number): Pt {
  if (route.length === 1) return { ...route[0] };
  let left = Math.max(0, s);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= seg || i === route.length - 1) {
      const t = seg > 0 ? Math.min(1, left / seg) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    }
    left -= seg;
  }
  return { ...route[route.length - 1] };
}

/** keep a body of radius r inside the walkable union (nearest point of the nearest rect when outside) */
export function clampToWalk(walk: Rect[], x: number, z: number, r = 0.4): Pt {
  let best: Pt | null = null;
  let bestD = Infinity;
  for (const w of walk) {
    const cx = Math.max(w.x0 + r, Math.min(w.x1 - r, x));
    const cz = Math.max(w.z0 + r, Math.min(w.z1 - r, z));
    const d = (cx - x) ** 2 + (cz - z) ** 2;
    if (d === 0) return { x, z };
    if (d < bestD) {
      bestD = d;
      best = { x: cx, z: cz };
    }
  }
  return best ?? { x, z };
}

// ------------------------------------------------------------------------------------------------
// ALLEY (Salvage Run): a long, narrow back alley with side passages; the team sweeps down it
// ------------------------------------------------------------------------------------------------
function buildAlley(seed: number): ArenaLayout {
  const R = rng(seed);
  const X = ARENA_X;
  const LEN = 150;
  const walk: Rect[] = [];
  const blocks: Block[] = [];
  const spawns: Spawn[] = [];
  const route: Pt[] = [{ x: X, z: 0 }, { x: X, z: -LEN + 12 }];
  // segments with their own width; behind the start the alley carries on (contacts come from there too)
  let z = 18;
  const segs: { z0: number; z1: number; hw: number }[] = [];
  while (z > -LEN) {
    const len = R.range(14, 24);
    segs.push({ z0: z - len, z1: z, hw: R.range(2.6, 3.9) });
    z -= len;
  }
  for (const s of segs) walk.push({ x0: X - s.hw, x1: X + s.hw, z0: s.z0 - 0.4, z1: s.z1 + 0.4 });
  // far end and the stretch behind the start are open alley mouths
  const endZ = segs[segs.length - 1].z0;
  spawns.push({ x: X, z: endZ + 1, mouth: { x: X, z: endZ + 3 }, along: LEN });
  spawns.push({ x: X, z: 17, mouth: { x: X, z: 15 }, along: 0 });

  // side passages at some segment joints
  const gaps: { z: number; side: number; w: number }[] = [];
  for (let i = 1; i < segs.length; i++) {
    if (!R.chance(0.72)) continue;
    const jz = segs[i].z1;
    const sides = R.chance(0.3) ? [-1, 1] : [R.chance(0.5) ? -1 : 1];
    for (const side of sides) gaps.push({ z: jz, side, w: R.range(2.8, 3.8) });
  }
  for (const g of gaps) {
    const seg = segs.find((s) => g.z <= s.z1 + 0.01 && g.z >= s.z0 - 0.01) ?? segs[0];
    const edge = X + g.side * seg.hw;
    const far = edge + g.side * 17;
    walk.push({ x0: Math.min(edge - g.side * 0.6, far), x1: Math.max(edge - g.side * 0.6, far), z0: g.z - g.w / 2, z1: g.z + g.w / 2 });
    spawns.push({ x: far - g.side * 0.8, z: g.z, mouth: { x: edge - g.side * 1.2, z: g.z }, along: Math.max(0, -g.z) });
  }

  // buildings: both walls, split at segment joints and at side passages
  for (const side of [-1, 1]) {
    for (const s of segs) {
      const cuts = [s.z1, ...gaps.filter((g) => g.side === side && g.z < s.z1 && g.z > s.z0).map((g) => g.z), s.z0];
      // gaps at the joint itself
      const gTop = gaps.find((g) => g.side === side && Math.abs(g.z - s.z1) < 0.01);
      const gBot = gaps.find((g) => g.side === side && Math.abs(g.z - s.z0) < 0.01);
      let top = s.z1 - (gTop ? gTop.w / 2 : 0);
      const bottom = s.z0 + (gBot ? gBot.w / 2 : 0);
      void cuts;
      // split the run into 1-3 buildings of different heights
      const n = 1 + Math.floor(R.next() * 3);
      const total = top - bottom;
      for (let k = 0; k < n; k++) {
        const len = k === n - 1 ? top - bottom : total / n + R.range(-1.5, 1.5);
        const zc = top - len / 2;
        const depth = 20;
        const inner = X + side * s.hw;
        // kept low-ish so the drone can still see down into a 6 m alley
        const h = R.chance(0.2) ? R.range(3, 4.5) : R.range(6, 12.5);
        blocks.push({ kind: h < 5 ? 'wall' : 'bldg', x: inner + side * depth / 2, z: zc, w: depth, d: len, h, faces: side > 0 ? 2 : 1, seed: Math.floor(R.next() * 1e6) });
        top -= len;
      }
    }
  }
  // gap walls: the back of each side passage is a closed yard wall beyond the spawn point
  for (const g of gaps) {
    const seg = segs.find((s) => g.z <= s.z1 + 0.01 && g.z >= s.z0 - 0.01) ?? segs[0];
    blocks.push({ kind: 'bldg', x: X + g.side * (seg.hw + 22), z: g.z, w: 8, d: g.w + 2, h: R.range(6, 11), faces: g.side > 0 ? 2 : 1, seed: Math.floor(R.next() * 1e6) });
  }

  // clutter hugging the walls (never across the middle of the alley)
  for (const s of segs) {
    let pz = s.z1 - R.range(1, 4);
    while (pz > s.z0 + 1) {
      const side = R.chance(0.5) ? -1 : 1;
      const wallX = X + side * s.hw;
      const nearGap = gaps.some((g) => g.side === side && Math.abs(g.z - pz) < g.w / 2 + 1.2);
      if (!nearGap) {
        const r = R.next();
        if (r < 0.28) blocks.push({ kind: 'dumpster', x: wallX - side * 0.85, z: pz, w: 1.5, d: 2.0, h: 1.3, rot: R.range(-0.1, 0.1) });
        else if (r < 0.5) blocks.push({ kind: 'crate', x: wallX - side * R.range(0.5, 0.8), z: pz, w: R.range(0.8, 1.2), d: R.range(0.8, 1.2), h: R.range(0.6, 1.1), rot: R.range(-0.5, 0.5) });
        else if (r < 0.66) blocks.push({ kind: 'barrel', x: wallX - side * 0.5, z: pz, w: 0.6, d: 0.6, h: 0.9 });
        else if (r < 0.8) blocks.push({ kind: 'rubble', x: wallX - side * 0.9, z: pz, w: 1.8, d: 2.4, h: 0.7, rot: R.range(0, 3) });
        else if (r < 0.88 && s.hw > 3.3) blocks.push({ kind: 'car', x: wallX - side * 1.1, z: pz, w: 1.8, d: 4.3, h: 1.4, rot: R.range(-0.08, 0.08) });
        // wall-mounted AC units / fire-escape landings above the clutter
        if (R.chance(0.5)) blocks.push({ kind: 'ac', x: wallX - side * 0.35, z: pz + R.range(-1, 1), w: 0.7, d: 0.9, h: 0.6, y: R.range(2.6, 6) });
        if (R.chance(0.18)) blocks.push({ kind: 'stairs', x: wallX - side * 0.6, z: pz, w: 1.2, d: 3.2, h: 0.15, y: R.range(3, 4.5) });
      }
      pz -= R.range(2.2, 5.5);
    }
  }

  const bounds = { x0: X - 30, x1: X + 30, z0: -LEN - 30, z1: 40 };
  return { kind: 'alley', seed, walk, route, routeLen: routeLength(route), spawns, blocks, bounds, strips: [], extraction: { x: X, z: -LEN + 12 } };
}

// ------------------------------------------------------------------------------------------------
// STREET (Escort): a wider avenue with cross streets; the squad walks a civilian to the pickup
// ------------------------------------------------------------------------------------------------
function buildStreet(seed: number): ArenaLayout {
  const R = rng(seed);
  const X = ARENA_X;
  const LEN = 135;
  const HW = 6.5;
  const SW = 2.2; // sidewalk
  const walk: Rect[] = [{ x0: X - HW - SW, x1: X + HW + SW, z0: -LEN - 14, z1: 22 }];
  const blocks: Block[] = [];
  const spawns: Spawn[] = [];
  const strips: ArenaLayout['strips'] = [
    { x0: X - HW - SW, x1: X - HW, z0: -LEN - 14, z1: 22, kind: 'sidewalk' },
    { x0: X + HW, x1: X + HW + SW, z0: -LEN - 14, z1: 22, kind: 'sidewalk' },
  ];
  const route: Pt[] = [{ x: X, z: 0 }, { x: X, z: -LEN + 8 }];
  spawns.push({ x: X, z: -LEN - 12, mouth: { x: X, z: -LEN - 8 }, along: LEN });
  spawns.push({ x: X, z: 20, mouth: { x: X, z: 16 }, along: 0 });
  // dashed centre line
  for (let z = 18; z > -LEN - 10; z -= 6) strips.push({ x0: X - 0.08, x1: X + 0.08, z0: z - 3, z1: z, kind: 'stripe' });

  // cross streets
  const cross: number[] = [];
  let z = -R.range(14, 22);
  while (z > -LEN + 6) {
    cross.push(z);
    z -= R.range(24, 34);
  }
  const CW = 7;
  for (const cz of cross) {
    for (const side of [-1, 1]) {
      const edge = X + side * (HW + SW);
      const far = edge + side * 24;
      walk.push({ x0: Math.min(edge - side, far), x1: Math.max(edge - side, far), z0: cz - CW / 2, z1: cz + CW / 2 });
      spawns.push({ x: far - side, z: cz, mouth: { x: edge - side * 1.5, z: cz }, along: -cz });
    }
  }
  // building rows between cross streets
  for (const side of [-1, 1]) {
    const cuts = [22, ...cross.flatMap((c) => [c + CW / 2, c - CW / 2]), -LEN - 14];
    for (let i = 0; i < cuts.length; i += 2) {
      let top = cuts[i];
      const bottom = cuts[i + 1];
      while (top - bottom > 1) {
        const len = Math.min(top - bottom, R.range(8, 16));
        const h = R.range(7, 17);
        blocks.push({ kind: 'bldg', x: X + side * (HW + SW + 11), z: top - len / 2, w: 22, d: len, h, faces: side > 0 ? 2 | 4 | 8 : 1 | 4 | 8, seed: Math.floor(R.next() * 1e6) });
        top -= len;
      }
    }
    // the far side of each cross street is closed by more buildings
    for (const cz of cross) blocks.push({ kind: 'bldg', x: X + side * (HW + SW + 30), z: cz, w: 8, d: CW + 4, h: R.range(7, 13), faces: 15, seed: Math.floor(R.next() * 1e6) });
  }
  // wrecks along the curbs, never in the middle of the road
  for (let pz = 14; pz > -LEN; pz -= R.range(9, 18)) {
    if (cross.some((c) => Math.abs(c - pz) < CW / 2 + 2.5)) continue;
    const side = R.chance(0.5) ? -1 : 1;
    blocks.push({ kind: 'car', x: X + side * (HW - 1.2), z: pz, w: 1.85, d: 4.4, h: 1.45, rot: R.range(-0.2, 0.2) });
    if (R.chance(0.35)) blocks.push({ kind: 'barrel', x: X + side * (HW + 0.8), z: pz - 3, w: 0.6, d: 0.6, h: 0.9 });
    if (R.chance(0.3)) blocks.push({ kind: 'rubble', x: X + side * (HW + SW - 0.8), z: pz + 3, w: 1.6, d: 2.2, h: 0.6, rot: R.range(0, 3) });
  }
  // pickup point: a sandbagged pad at the end of the route
  const ex = { x: X, z: -LEN + 8 };
  blocks.push({ kind: 'pad', x: ex.x, z: ex.z - 1, w: 7, d: 7, h: 0.05 });
  const bounds = { x0: X - 45, x1: X + 45, z0: -LEN - 30, z1: 40 };
  return { kind: 'street', seed, walk, route, routeLen: routeLength(route), spawns, blocks, bounds, strips, extraction: ex };
}

// ------------------------------------------------------------------------------------------------
// PLAZA (Hunt) and COMPOUND (Black Site): hold the middle, contacts pour in from every entry
// ------------------------------------------------------------------------------------------------
function buildPlaza(seed: number, compound: boolean): ArenaLayout {
  const R = rng(seed);
  const X = ARENA_X;
  const Z = -20;
  const H = compound ? 24 : 21;
  const EW = compound ? 6 : 7.5;
  const walk: Rect[] = [{ x0: X - H, x1: X + H, z0: Z - H, z1: Z + H }];
  const blocks: Block[] = [];
  const spawns: Spawn[] = [];
  const strips: ArenaLayout['strips'] = [];
  const dirs: [number, number][] = [
    [0, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
  ];
  for (const [dx, dz] of dirs) {
    // entry street
    const len = 26;
    if (dx === 0) walk.push({ x0: X - EW / 2, x1: X + EW / 2, z0: dz < 0 ? Z - H - len : Z + H - 1, z1: dz < 0 ? Z - H + 1 : Z + H + len });
    else walk.push({ x0: dx < 0 ? X - H - len : X + H - 1, x1: dx < 0 ? X - H + 1 : X + H + len, z0: Z - EW / 2, z1: Z + EW / 2 });
    spawns.push({ x: X + dx * (H + len - 1.5), z: Z + dz * (H + len - 1.5), mouth: { x: X + dx * (H - 1.5), z: Z + dz * (H - 1.5) }, along: 0 });
  }
  // surrounding buildings: four corner blocks + row buildings along each entry
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const cx = X + sx * (H + 14);
      const cz = Z + sz * (H + 14);
      blocks.push({ kind: compound ? 'container' : 'bldg', x: cx, z: cz, w: 28 - EW, d: 28 - EW, h: compound ? 2.6 : R.range(8, 15), faces: 15, seed: Math.floor(R.next() * 1e6) });
    }
  // perimeter walls of the square between the entries (buildings / fence)
  for (const [dx, dz] of dirs) {
    for (const s of [-1, 1]) {
      const along = (H + EW / 2) / 2 + EW / 4;
      const len = H - EW / 2;
      const px = dx === 0 ? X + s * (EW / 2 + len / 2) : X + dx * (H + 3);
      const pz = dx === 0 ? Z + dz * (H + 3) : Z + s * (EW / 2 + len / 2);
      void along;
      if (compound) blocks.push({ kind: 'fence', x: dx === 0 ? px : X + dx * (H + 0.3), z: dx === 0 ? Z + dz * (H + 0.3) : pz, w: dx === 0 ? len : 0.15, d: dx === 0 ? 0.15 : len, h: 3.2 });
      else blocks.push({ kind: 'bldg', x: px, z: pz, w: dx === 0 ? len : 6, d: dx === 0 ? 6 : len, h: R.range(7, 13), faces: 15, seed: Math.floor(R.next() * 1e6) });
      // walls of the entry streets
      const ex = dx === 0 ? X + s * (EW / 2 + 4) : X + dx * (H + 14);
      const ez = dx === 0 ? Z + dz * (H + 14) : Z + s * (EW / 2 + 4);
      blocks.push({ kind: 'bldg', x: ex, z: ez, w: dx === 0 ? 8 : 26, d: dx === 0 ? 26 : 8, h: R.range(6, 12), faces: 15, seed: Math.floor(R.next() * 1e6) });
    }
  }
  if (compound) {
    blocks.push({ kind: 'container', x: X - 9, z: Z - 8, w: 2.4, d: 6, h: 2.6, rot: 0.1 });
    blocks.push({ kind: 'container', x: X + 10, z: Z + 6, w: 6, d: 2.4, h: 2.6, rot: -0.15 });
    blocks.push({ kind: 'container', x: X + 7, z: Z - 12, w: 2.4, d: 6, h: 2.6, rot: 0.4 });
    blocks.push({ kind: 'shed', x: X - 12, z: Z + 10, w: 7, d: 5, h: 3.4, faces: 15, seed: 7 });
    for (let i = 0; i < 10; i++) blocks.push({ kind: R.chance(0.5) ? 'barrel' : 'crate', x: X + R.range(-H + 3, H - 3), z: Z + R.range(-H + 3, H - 3), w: 0.9, d: 0.9, h: 0.9, rot: R.range(0, 3) });
    strips.push({ x0: X - H, x1: X + H, z0: Z - H, z1: Z + H, kind: 'gravel' });
  } else {
    blocks.push({ kind: 'fountain', x: X, z: Z - 6, w: 6, d: 6, h: 0.8 });
    for (let i = 0; i < 4; i++) {
      const a = R.range(0, Math.PI * 2);
      const d = R.range(9, 16);
      blocks.push({ kind: 'car', x: X + Math.cos(a) * d, z: Z + Math.sin(a) * d, w: 1.85, d: 4.4, h: 1.45, rot: R.range(0, 3) });
    }
    strips.push({ x0: X - H, x1: X + H, z0: Z - H, z1: Z + H, kind: 'sidewalk' });
  }
  const route: Pt[] = [{ x: X, z: Z + 6 }];
  const bounds = { x0: X - 60, x1: X + 60, z0: Z - 60, z1: Z + 60 };
  return { kind: compound ? 'compound' : 'plaza', seed, walk, route, routeLen: 0, spawns, blocks, bounds, strips, extraction: null };
}

export function buildArena(kind: ArenaKind, seed: number): ArenaLayout {
  if (kind === 'mission0') return buildMission0Arena();
  if (kind === 'alley') return buildAlley(seed);
  // round 30: the escort and the hunt are fought in a procedurally generated downtown street grid
  if (kind === 'street') return buildDowntown(seed, 'escort');
  if (kind === 'plaza') return buildDowntown(seed, 'hold');
  return buildPlaza(seed, true);
}

/** the old single-avenue escort map (kept for reference / fallback) */
export const buildStreetClassic = (seed: number) => buildStreet(seed);
/** the old open square hunt map */
export const buildPlazaClassic = (seed: number) => buildPlaza(seed, false);

// ------------------------------------------------------------------------------------------------
// Navigation on grid maps
// ------------------------------------------------------------------------------------------------
const inWalk = (walk: Rect[], x: number, z: number, r: number) => walk.some((w) => x >= w.x0 + r && x <= w.x1 - r && z >= w.z0 + r && z <= w.z1 - r);

/** true when a body of radius r can walk the straight line a→b without leaving the walkable union */
export function segmentClear(walk: Rect[], a: Pt, b: Pt, r = 0.5): boolean {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!inWalk(walk, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, r)) return false;
  }
  return true;
}

/**
 * Waypoints (junctions) from `from` to `to` over the street graph. Empty when the straight line is clear.
 * Multi-source Dijkstra: start nodes are the ones `from` can see, the end node the one that sees `to`.
 */
export function navPath(nav: NavGraph, walk: Rect[], from: Pt, to: Pt): Pt[] {
  if (segmentClear(walk, from, to)) return [];
  const N = nav.nodes.length;
  const dist = new Array<number>(N).fill(Infinity);
  const prev = new Array<number>(N).fill(-1);
  const done = new Array<boolean>(N).fill(false);
  const D = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.z - q.z);
  for (let i = 0; i < N; i++) if (segmentClear(walk, from, nav.nodes[i], 0.3)) dist[i] = D(from, nav.nodes[i]);
  const adj: number[][] = Array.from({ length: N }, () => []);
  for (const [a, b] of nav.links) {
    adj[a].push(b);
    adj[b].push(a);
  }
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const v of adj[u]) {
      const nd = dist[u] + D(nav.nodes[u], nav.nodes[v]);
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }
  let best = -1;
  let bestCost = Infinity;
  for (let i = 0; i < N; i++) {
    if (dist[i] === Infinity) continue;
    const c = dist[i] + D(nav.nodes[i], to);
    if (c < bestCost && segmentClear(walk, nav.nodes[i], to, 0.3)) {
      bestCost = c;
      best = i;
    }
  }
  const out: Pt[] = [];
  for (let i = best; i >= 0; i = prev[i]) out.unshift({ ...nav.nodes[i] });
  return out;
}
