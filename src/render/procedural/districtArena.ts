// SIDE-OP MAPS IN THE LOOK OF THEIR DISTRICT (Tawan, 2026-12-24). The layout of a map (game/arena.ts, cityGen.ts) is
// the same whatever it is built of; this draws its blocks and streets out of the district kit instead of the American
// downtown kit: Thai shophouses, factories, wards or bunkers, the district's own road, fences and vehicles.
// Nothing here moves or grows past the block the walking grid knows, so play is not affected.
import { rng, type ArenaLayout, type Block, type MapTheme, type Rect } from '../../game/arena';
import { getDistrictKit, putBuilding, putVehicle, Stage, styleFor, THEMES, type Look } from './districtKit';
import type { DressingBuilder } from './streetDressing';

const HALF_PI = Math.PI / 2;
const KINDS = new Set<Block['kind']>(['bldg', 'shed', 'wall', 'container', 'fence', 'car']);

/** the look a map is drawn in; null: the downtown kit, as before (Mission 0, or the models are missing) */
export const themeOf = (L: ArenaLayout): MapTheme | null => (L.kind !== 'mission0' && L.theme && getDistrictKit() ? L.theme : null);
export const themeHandles = (k: Block) => KINDS.has(k.kind);

interface Road {
  /** carriageway and footpath, bay size of cast concrete (0 = poured in one go) */
  way: Look[];
  path: Look[];
  bay: number;
  kerb: boolean;
  /** lane marks down the middle, edge lines, crossings at the junctions */
  mid: Look | null;
  edge: Look | null;
  zebra: boolean;
}
const ROADS: Record<MapTheme, Road> = {
  market: { way: ['slabB', 'slab', 'slabB'], path: ['slabB', 'slab'], bay: 4.4, kerb: false, mid: null, edge: null, zebra: false },
  residential: { way: ['slab', 'slabB', 'slabB'], path: ['tiles'], bay: 4.8, kerb: true, mid: null, edge: null, zebra: true },
  industrial: { way: ['slab', 'slab', 'slabB'], path: ['slab', 'slabB'], bay: 6, kerb: false, mid: 'paintY', edge: 'paintY', zebra: false },
  harbor: { way: ['slab', 'slabB'], path: ['slab', 'slabB'], bay: 7.5, kerb: false, mid: null, edge: 'paintY', zebra: false },
  hospital: { way: ['asphalt'], path: ['tiles'], bay: 0, kerb: true, mid: 'paint', edge: null, zebra: true },
  downtown: { way: ['asphalt'], path: ['tiles'], bay: 0, kerb: true, mid: 'paint', edge: 'paintY', zebra: true },
  hive: { way: ['broken', 'slabB', 'broken', 'slab'], path: ['broken', 'soil'], bay: 5.6, kerb: false, mid: null, edge: null, zebra: false },
};

export function buildThemedArena(B: DressingBuilder, L: ArenaLayout, theme: MapTheme) {
  const S = new Stage(B);
  const R = rng(L.seed ^ 0x7e3a);
  const T = THEMES[theme];
  const road = ROADS[theme];

  // ---------------------------------------------------------------- ground
  const pave = (r: Rect, looks: Look[], bay: number, y: number) => {
    const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
    if (w <= 0 || d <= 0) return;
    const [nx, nz] = bay ? [Math.max(1, Math.round(w / bay)), Math.max(1, Math.round(d / bay))] : [1, 1];
    const gap = bay ? 0.1 : 0;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) S.box(looks[Math.floor(R.range(0, looks.length))], r.x0 + ((i + 0.5) * w) / nx, y - 0.015, r.z0 + ((j + 0.5) * d) / nz, 0, w / nx - gap, 0.03, d / nz - gap);
  };
  const mark = (look: Look, x: number, z: number, w: number, d: number) => S.box(look, x, 0.034, z, 0, w, 0.01, d);
  if (L.roads) {
    for (const s of L.roads.streets) {
      const along = s.axis === 'x';
      const rect = (a: number, b: number): Rect => (along ? { x0: s.s0, x1: s.s1, z0: s.c + a, z1: s.c + b } : { x0: s.c + a, x1: s.c + b, z0: s.s0, z1: s.s1 });
      pave(rect(-s.a, s.a), road.way, road.bay, 0.02);
      const mid = (s.s0 + s.s1) / 2;
      const len = s.s1 - s.s0;
      const line = (look: Look, off: number, at: number, l: number, w: number) => (along ? mark(look, at, s.c + off, l, w) : mark(look, s.c + off, at, w, l));
      for (const side of [-1, 1]) {
        pave(side > 0 ? rect(s.a, s.a + 3) : rect(-s.a - 3, -s.a), road.path, road.bay && 3, 0.03);
        if (road.kerb) (along ? S.box('concrete', mid, 0.04, s.c + side * s.a, 0, len, 0.1, 0.2) : S.box('concrete', s.c + side * s.a, 0.04, mid, 0, 0.2, 0.1, len));
        if (road.edge) line(road.edge, side * (s.a - 0.35), mid, len, 0.14);
        // a wide avenue has two lanes each way
        if (road.mid && s.a >= 6) for (let t = s.s0 + 2; t < s.s1 - 2; t += 6) line(road.mid, side * s.a * 0.5, t + 1, 2.4, 0.13);
      }
      if (road.mid) for (let t = s.s0 + 2; t < s.s1 - 2; t += 6) line(road.mid, 0, t + 1, 3, 0.15);
    }
    for (const j of L.roads.junctions) {
      pave({ x0: j.x - j.ax - 3, x1: j.x + j.ax + 3, z0: j.z - j.az - 3, z1: j.z + j.az + 3 }, road.way, road.bay, 0.021);
      if (!road.zebra) continue;
      for (const s of [-1, 1]) {
        for (let x = -j.ax + 0.6; x < j.ax; x += 1.1) mark('paint', j.x + x, j.z + s * (j.az + 1.5), 0.55, 2.6);
        for (let z = -j.az + 0.6; z < j.az; z += 1.1) mark('paint', j.x + s * (j.ax + 1.5), j.z + z, 2.6, 0.55);
      }
    }
    for (const r of L.roads.lots ?? []) {
      pave(r, road.way, road.bay, 0.018);
      // parking bays along the long side
      const wide = r.x1 - r.x0 > r.z1 - r.z0;
      const len = wide ? r.x1 - r.x0 : r.z1 - r.z0;
      for (let t = 1.5; t < len - 1; t += 2.7) wide ? mark('paint', r.x0 + t, r.z0 + 2.8, 0.12, 4.6) : mark('paint', r.x0 + 2.8, r.z0 + t, 4.6, 0.12);
    }
  } else {
    // an alley or a yard: the district's own ground from wall to wall
    for (const w of L.walk) pave(w, road.way, road.bay || 5.2, 0.02);
    if (L.kind === 'compound') pave({ x0: L.bounds.x0, x1: L.bounds.x1, z0: L.bounds.z0, z1: L.bounds.z1 }, [T.ground], 0, 0.006);
  }

  // ---------------------------------------------------------------- blocks
  const c = { x: (L.bounds.x0 + L.bounds.x1) / 2, z: (L.bounds.z0 + L.bounds.z1) / 2 };
  let named = false; // one roof sign a map
  const cars = R.next();
  let ci = Math.floor(cars * T.cars.length);
  /** a lot of tanks or plant instead of a building; false when nothing fits */
  const lot = (k: Block) => {
    const fits = T.lots.filter(([, size]) => size <= Math.min(k.w, k.d) + 0.3);
    if (!fits.length || k.rot) return false;
    const [name, size] = fits[Math.floor(R.range(0, fits.length))];
    const [nx, nz] = [Math.floor((k.w + 0.3) / size), Math.floor((k.d + 0.3) / size)];
    S.box(T.ground, k.x, 0.03, k.z, 0, k.w, 0.06, k.d);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) S.put(name, k.x + ((i - (nx - 1) / 2) * k.w) / nx, k.z + ((j - (nz - 1) / 2) * k.d) / nz, size > 11 ? 0 : HALF_PI * Math.floor(R.range(0, 4)), { temp: R.range(0, 1) < 0.3 ? 0.33 : 0.25 });
    return true;
  };
  const house = (k: Block, h = k.h) => {
    const flat = Math.min(k.w, k.d) < 5;
    const style = styleFor(theme, R.next);
    putBuilding(S, { x: k.x, z: k.z, w: k.w, d: k.d, h, yaw: k.rot ?? 0, faces: (k.faces ?? 15) || 15, roof: flat ? 'flat' : undefined }, style, R.next);
    if (flat || k.rot) return;
    // signs and masts stand towards the drone (+x, +z)
    if (theme === 'hospital' && !named && h > 6 && k.w > 17.5) {
      named = true;
      S.put('hosproof', k.x, k.z + k.d / 2 - 0.5, 0, { y: h + 0.6, temp: 0.34 });
    } else if (T.roofMarks.includes('billboard') && k.w > 9 && R.chance(0.35)) S.put('billboard', k.x + R.range(-0.5, 0.5), k.z + R.range(-1, 1), R.range(0.1, 0.6), { y: h + 0.1, temp: 0.36, scale: Math.min(1.15, k.w / 9.5) });
    else if (theme === 'hive' && R.chance(0.4)) S.put(R.chance(0.35) && Math.min(k.w, k.d) > 15 ? 'radiomast' : 'growth', k.x + R.range(-1, 1), k.z + R.range(-1, 1), R.range(0, 6), { y: h, temp: 0.4, scale: Math.min(1, Math.min(k.w, k.d) / 7) });
  };
  /** `full`: a solid wall of containers in a building's place, as high as the building */
  const stacks = (k: Block, full = false) => {
    for (let x = k.x - k.w / 2 + 1.5; x < k.x + k.w / 2 - 1; x += 2.62)
      for (let z = k.z - k.d / 2 + 3.2; z < k.z + k.d / 2 - 2.8; z += 6.5) {
        const near = x > c.x || z > c.z;
        const n = full ? Math.max(1, Math.round(k.h / 2.6) - (R.chance(0.3) ? 1 : 0)) : Math.floor(R.range(0, near ? 2.7 : 4.5));
        for (let i = 0; i < n; i++) S.put('container', x + R.range(-0.06, 0.06), z + R.range(-0.1, 0.1), R.chance(0.5) ? 0 : Math.PI, { y: i * 2.6, temp: [0.13, 0.17, 0.2, 0.25][Math.floor(R.range(0, 4))] });
      }
    if (theme === 'harbor' && !full && k.w > 19 && k.d > 10) S.put('rtg', k.x, k.z, 0, { temp: 0.27 });
  };

  for (const k of L.blocks) {
    if (!themeHandles(k)) continue;
    const long = Math.max(k.w, k.d);
    switch (k.kind) {
      case 'bldg':
        if (theme === 'harbor' && !k.rot && k.w > 5 && k.d > 7 && R.chance(0.6)) stacks(k, true);
        else if (!(T.lots.length && R.chance(0.3) && k.h < (theme === 'market' ? 6 : 11) && lot(k))) house(k);
        break;
      case 'shed':
        house(k);
        break;
      case 'wall':
        if (Math.min(k.w, k.d) > 4) {
          if (!(theme === 'market' && R.chance(0.6) && lot(k))) house(k);
        }
        else S.box(theme === 'hospital' ? 'white' : theme === 'industrial' ? 'tin' : 'plaster', k.x, k.h / 2, k.z, k.rot ?? 0, k.w, k.h, k.d);
        break;
      case 'container': {
        if (long >= 9) {
          // the yards outside a compound's fence; what is nearer the drone stays low
          const near = k.x > c.x || k.z > c.z;
          if (T.containers && R.chance(theme === 'harbor' ? 1 : 0.5)) stacks(k);
          else if (!(T.lots.length && R.chance(0.5) && lot(k))) house(k, near ? 3.2 : Math.round(R.range(2, 4.4)) * 3);
          break;
        }
        const yaw = (k.rot ?? 0) + (k.w > k.d ? HALF_PI : 0);
        const [w, d] = [Math.min(k.w, k.d), long];
        if (T.containers && !(theme === 'hive' && R.chance(0.5))) S.put('container', k.x, k.z, yaw, { stretch: [w / 2.42, k.h / 2.58, d / 6.04], temp: 0.17 });
        else putVehicle(S, T.trucks[Math.floor(R.range(0, T.trucks.length))], k.x, k.z, yaw, { fit: { w: w + 0.2, d: d + 0.4 } });
        break;
      }
      case 'fence': {
        const p = S.piece(T.fence);
        if (!p) break;
        const n = Math.max(1, Math.round(long / p.size.x));
        const yaw = k.w > k.d ? 0 : HALF_PI;
        for (let i = 0; i < n; i++) {
          const s = ((i + 0.5) / n - 0.5) * long;
          S.put(T.fence, k.w > k.d ? k.x + s : k.x, k.w > k.d ? k.z : k.z + s, yaw, { stretch: [long / n / p.size.x, Math.min(1.25, k.h / p.size.y), 1], temp: T.fence === 'meshfence' ? 0.42 : 0.24 });
        }
        break;
      }
      case 'car': {
        const crashed = R.chance(0.25);
        const name = T.cars[ci++ % T.cars.length];
        // a nest is as wide as it is long: it sits in the block, it does not fill it
        putVehicle(S, name, k.x, k.z, (k.rot ?? 0) + (R.chance(0.5) ? Math.PI : 0), {
          fit: { w: k.w + (name === 'growth' ? 1 : 0), d: k.d },
          temp: name === 'growth' ? 0.46 : R.chance(0.25) ? 0.4 : 0.27,
          y: crashed ? -0.05 : 0,
          tiltZ: crashed ? 0.06 : 0,
        });
      }
    }
  }
  S.flush();
}
