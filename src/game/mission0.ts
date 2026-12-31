import type { EnemyTypeId } from '../config/balance';
import { ARENA_X, type ArenaLayout, type Block, type Junction, type Pt, type Rect, type Spawn, type Street } from './arena';
import { getMission0Layout, mission0LayoutVersion, mission0LayoutWarnings, type M0LayoutAsset, type M0LayoutBox } from './mission0Layout';

export type Mission0Stage =
  | 'hospital_start'
  | 'riverside_wave1'
  | 'intersection_prep'
  | 'wave2_defense'
  | 'wave3_miniboss'
  | 'heli_extract'
  | 'done';

export interface Mission0View {
  stage: Mission0Stage;
  objectiveTh: string;
  thermalToggled: boolean;
  sandbagsPlaced: boolean;
  copKia: boolean;
  extractLeft: number | null;
  extractTotal: number;
  /** pending mission0 beat to show in StorySceneOverlay, or null */
  pendingBeat: string | null;
  /** wave number 0..3 */
  waveNum: number;
  /** seconds into the heli crash cutscene, null before it */
  crashT: number | null;
  /** the lesson the fight is waiting for */
  drill: Mission0Drill | null;
}

/** what Mission 0 makes the player do once: point Thana at a target, throw a grenade */
export type Mission0Drill = 'aim' | 'grenade';
/** how far out Thana takes a target the player points at (m); unaided everyone waits until 11 m */
export const MISSION0_AIM_RANGE = 22;

/** where Sgt. Sak and the cop stand behind the police cars (they are there from the start) */
export const MISSION0_POSTS = {
  // tucked in behind the two police cars (Tawan, round 5: stand at the cars, not out in the open), each well
  // clear of the car bodies and the sandbag line so collision never nudges them (that was the twitching cop)
  sak: { x: 2000 + 3.0, z: -18.9 },
  cop: { x: 2000 - 2.9, z: -18.6 },
  /** the rest of the traffic police at the roadblock */
  extra: [
    { x: 2000 - 5.9, z: -17.7, model: 'Character_17_Female_Police' },
    { x: 2000 + 6.1, z: -18.0, model: 'Character_17_Police' },
    { x: 2000 - 0.9, z: -19.4, model: 'Character_17_Female_Police' },
    { x: 2000 + 1.1, z: -19.6, model: 'Character_17_Police' },
  ],
};
/** the roadblock posts: from the Blender layout (SQUAD_*) where it has them, else MISSION0_POSTS */
export function mission0Posts(): { sak: Pt; cop: Pt; extra: { x: number; z: number; model: string }[] } {
  const L = getMission0Layout();
  const pt = (p: { x: number; z: number } | null | undefined, d: Pt) => (p ? { x: p.x, z: p.z } : d);
  return {
    sak: pt(L?.squad.sak, MISSION0_POSTS.sak),
    cop: pt(L?.squad.cop, MISSION0_POSTS.cop),
    extra: L?.squad.extra.length ? L.squad.extra.map((e) => ({ x: e.x, z: e.z, model: e.model })) : MISSION0_POSTS.extra,
  };
}
/** Characters_PSX models for the Mission 0 squad (no army kit: Thana is out of the army, Sak is traffic police) */
export const MISSION0_MODELS = { thana: 'Character_03', sak: 'Character_17_Police' };

export const MISSION0_EXTRACT_SECONDS = 6;
/** Distance along route where the Police-Car Intersection fight happens; final leg leads to the heli pad. */
export const MISSION0_INTERSECTION_ALONG = 50;

export const MISSION0_STAGE_OBJECTIVE: Record<Mission0Stage, string> = {
  hospital_start: 'สลับกล้อง Thermal (1/2) แล้วพาดาวออกจากลานจอดรถโรงพยาบาล',
  riverside_wave1: 'คุ้มกันดาวเดินตามถนนเลียบแม่น้ำกางมุ่งหน้าสู่สี่แยก',
  intersection_prep: 'พบจ่าศักดิ์ที่สี่แยกรถตำรวจ — วางแนวกระสอบทราย FOB ก่อนรับมือฝูง',
  wave2_defense: 'ตั้งรับที่สี่แยกรถตำรวจ',
  wave3_miniboss: 'ต้านฝูงผู้ติดเชื้อมหาศาลไว้ — ฮ. กู้ภัยกำลังลงจอดที่สี่แยก!',
  heli_extract: 'ขึ้น ฮ. Bell Huey ที่จุดรับตัวหน้าสี่แยกเพื่อถอนตัว',
  done: 'Mission 0 เสร็จสิ้น',
};

/** HUD header for each stage: where the escape is (Mission 0 is one continuous run, no wave / day counter) */
export const MISSION0_STAGE_PLACE: Record<Mission0Stage, string> = {
  hospital_start: 'ลานจอดรถโรงพยาบาล',
  riverside_wave1: 'ถนนเลียบแม่น้ำกาง',
  intersection_prep: 'สี่แยกรถตำรวจ',
  wave2_defense: 'สี่แยกรถตำรวจ',
  wave3_miniboss: 'สี่แยกรถตำรวจ',
  heli_extract: 'จุดรับ ฮ.',
  done: '',
};

/** Fixed deterministic waves; Wave 3 spawns a massive terrifying horde (no miniboss) as the Heli descends. */
// more of them than before (Tawan, round 5: "more zombies, it's exciting"): built as evenly paced streams
function stream(n: number, t0: number, t1: number, pick: (i: number) => EnemyTypeId) {
  return Array.from({ length: n }, (_, i) => ({ type: pick(i), delay: +(t0 + ((t1 - t0) * i) / Math.max(1, n - 1)).toFixed(2) }));
}
export const MISSION0_WAVES: Record<'wave1' | 'wave2' | 'wave3', { type: EnemyTypeId; delay: number }[]> = {
  // only the plain infected in the tutorial: nothing that shoots (Tawan, round 7)
  wave1: stream(12, 0.8, 9.2, () => 'SHAM'),
  wave2: stream(18, 0.5, 9.4, () => 'SHAM'),
  wave3: stream(38, 0.3, 11.4, () => 'SHAM'),
};

// ============================================================================
// MAP (hand-made, not seeded). Team route runs +z → -z:
//   1) Hospital car park   x X-24..X+9,  z +15..+36   parking rows, ambulance, hospital doors (north)
//   2) Riverside avenue    x X-9..X+9,   z -15..+15   4-lane road, jammed outer lanes, river on the east
//   3) Police intersection junction (X, -24) with a cross street x X-45..X+45
//   4) Heli LZ             avenue south of the junction, pad at (X, -42)
// The road surface is the procedural city kit (Street_4Lane / junction / sidewalk tiles, same as the
// side-op downtown maps); the car park is tiled with the kit's asphalt (`roads.lots`).
// Everything hostile comes from the +z side (hospital → avenue), the same way the civilians flee.
// ============================================================================
// = ARENA_X. arena.ts imports this module, so ARENA_X can't be read while this file loads
const X = 2000;
export const M0 = {
  avA: 6, // avenue asphalt half width (4 lanes)
  junctionZ: -24,
  crA: 6,
  padZ: -42,
  lot: { x0: X - 24, x1: X + 9, z0: 15, z1: 36 },
  riverX: X + 9.6,
};

/** Steam vents along the avenue (manholes of the kit sit at these spots) */
export function mission0Manholes(): readonly { x: number; z: number }[] {
  return [
    { x: X - 2.2, z: 10.5 },
    { x: X + 1.8, z: -2.5 },
    { x: X - 1.6, z: -11.5 },
    { x: X + 14.5, z: -22.5 },
    { x: X - 18.5, z: -25.5 },
    { x: X + 1.4, z: -36.5 },
  ];
}

export interface Mission0VehicleSpec {
  /** a file in /models/mission0/cars, or `pack:car` / `pack:van` / `pack:truck` = a vehicle from traffic_pack.glb */
  file: string;
  /** which vehicle of the pack category */
  variant?: number;
  x: number;
  z: number;
  /** heading: the way the vehicle's nose points (0 = +z, like every unit yaw in the game) */
  rot: number;
  length: number;
  width: number;
  /** roof height, for flames standing on a burning wreck */
  height: number;
  burning?: boolean;
  /** wrecked: tilted / nose down */
  crashed?: boolean;
}

/** real-world size of each vehicle model (length, width, height in m) */
export const M0_CAR_SIZES: Record<string, [number, number, number]> = {
  '2005_nissan_march.glb': [3.8, 1.67, 1.52],
  '2005_toyota_hiace.glb': [4.8, 1.75, 1.98],
  '2006_isuzu_elf.glb': [7.2, 2.05, 2.8],
  '2010_toyota_prius.glb': [4.5, 1.75, 1.5],
  '2015_mazda2.glb': [4.1, 1.7, 1.5],
  '2016_toyota_crown_police.glb': [4.9, 1.8, 1.6],
  '2017_toyota_rav4.glb': [4.6, 1.85, 1.7],
  '2022_toyota_esquire.glb': [4.7, 1.7, 1.83],
  '2027_mercedes-benz_gls_facelift_low_poly.glb': [5.2, 2.0, 1.8],
  'toyota_hiace_ambulance.glb': [5.4, 1.9, 2.45],
  'daf_trailer.glb': [13.6, 2.55, 4.0],
  'toyota_aeroace.glb': [11.9, 2.5, 3.5],
  'pack:car': [4.5, 1.8, 1.5],
  'pack:van': [5.0, 1.9, 2.0],
  'pack:truck': [8.5, 2.4, 3.2],
};

function rngM0(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let vehicleCache: Mission0VehicleSpec[] | null = null;
let vehicleCacheVer = -1;
let layoutCarWarnings: string[] = [];

/** CAR_ objects from the Blender layout -> vehicle specs (unknown models are skipped with a warning) */
function layoutVehicles(): Mission0VehicleSpec[] | null {
  const L = getMission0Layout();
  if (!L?.cars.length) return null;
  const out: Mission0VehicleSpec[] = [];
  layoutCarWarnings = [];
  for (const c of L.cars) {
    const pack = /^pack_(car|van|truck)$/i.exec(c.model);
    const file = pack ? `pack:${pack[1].toLowerCase()}` : `${c.model}.glb`;
    const size = M0_CAR_SIZES[file];
    if (!size) {
      layoutCarWarnings.push(`${c.name}: ไม่มีรถรุ่น "${c.model}" (ดูรายชื่อใน docs/MISSION0_BLENDER.md) — ข้ามไป`);
      continue;
    }
    const [length, width, height] = size;
    out.push({ file, variant: pack ? c.variant ?? 0 : undefined, x: c.x, z: c.z, rot: c.rot, length, width, height, burning: c.burning || undefined, crashed: c.crashed || undefined });
  }
  return out;
}

/**
 * Every vehicle on the Mission 0 map. Shared by the renderer (models) and the engine (collision boxes),
 * so nobody walks through a car. Deterministic.
 */
export function mission0Vehicles(): readonly Mission0VehicleSpec[] {
  if (vehicleCache && vehicleCacheVer === mission0LayoutVersion()) return vehicleCache;
  vehicleCacheVer = mission0LayoutVersion();
  const fromLayout = layoutVehicles();
  if (fromLayout) {
    vehicleCache = fromLayout;
    return fromLayout;
  }
  const R = rngM0(0x30a0);
  const out: Mission0VehicleSpec[] = [];
  const add = (file: string, x: number, z: number, rot: number, extra: Partial<Mission0VehicleSpec> = {}) => {
    const [length, width, height] = M0_CAR_SIZES[file];
    out.push({ file, x, z, rot, length, width, height, ...extra });
  };
  const cars = [
    '2005_nissan_march.glb',
    '2010_toyota_prius.glb',
    '2015_mazda2.glb',
    '2017_toyota_rav4.glb',
    '2022_toyota_esquire.glb',
    '2027_mercedes-benz_gls_facelift_low_poly.glb',
    '2005_toyota_hiace.glb',
  ];
  let packCar = 0;
  let packVan = 0;
  let packTruck = 0;
  // a mix: two named models, then a pack car, so neighbouring cars never repeat
  let mixI = 0;
  const mixed = (x: number, z: number, rot: number, extra: Partial<Mission0VehicleSpec> = {}) => {
    const k = mixI++ % 3;
    if (k === 2) add('pack:car', x, z, rot, { variant: packCar++, ...extra });
    else add(cars[(mixI * 5 + k) % cars.length], x, z, rot, extra);
  };

  // ---- 1) car park: two parking rows, nose-in, a few empty bays and a few cars left askew
  const lot = M0.lot;
  for (let i = 0; i < 12; i++) {
    const x = lot.x0 + 1.8 + i * 2.75;
    if (x > lot.x1 - 1.2) break;
    if (i === 3 || i === 8) continue; // empty bays
    mixed(x + (R() - 0.5) * 0.25, 32.6 + (R() - 0.5) * 0.3, (R() - 0.5) * 0.08);
  }
  for (let i = 0; i < 12; i++) {
    const x = lot.x0 + 1.8 + i * 2.75;
    if (x > lot.x1 - 1.2) break;
    if (Math.abs(x - X) < 3.6 || i === 1 || i === 5) continue; // the exit lane to the avenue + empty bays
    mixed(x + (R() - 0.5) * 0.25, 18.4 + (R() - 0.5) * 0.3, Math.PI + (R() - 0.5) * 0.08);
  }
  // abandoned in the aisle: the ambulance at the hospital doors, a crashed burning hatchback
  add('toyota_hiace_ambulance.glb', X - 13.5, 26.8, Math.PI / 2 - 0.35);
  add('2005_nissan_march.glb', X + 5.4, 26.2, 2.4, { burning: true, crashed: true });
  add('pack:van', X - 20.5, 25.5, 0.25, { variant: packVan++ });

  // ---- 2) avenue: bumper to bumper in both outer lanes (everyone fled -z), centre lanes left open
  for (const [lx, start, bigAt, bigFile] of [
    [X - 4.3, 14.0, 3, '2006_isuzu_elf.glb'],
    [X + 4.3, 13.0, 2, 'toyota_aeroace.glb'],
  ] as const) {
    let z = start;
    let n = 0;
    while (z > -12) {
      if (R() < 0.08) {
        z -= 3.5; // a hole in the jam
        continue;
      }
      const ang = Math.PI + (R() - 0.5) * 0.36;
      let file: string;
      let extra: Partial<Mission0VehicleSpec> = {};
      if (n === bigAt) file = bigFile;
      else if (n % 4 === 1) {
        file = 'pack:van';
        extra = { variant: packVan++ };
      } else if (n % 3 === 2) {
        file = 'pack:car';
        extra = { variant: packCar++ };
      } else file = cars[(n * 3 + (lx > X ? 1 : 0)) % cars.length];
      const len = M0_CAR_SIZES[file][0];
      if (z - len < -13) break;
      if (n === 5 || (lx < X && n === bigAt)) extra.burning = true;
      add(file, lx + (R() - 0.5) * 0.3, z - len / 2, n === bigAt ? Math.PI + (R() - 0.5) * 0.06 : ang, extra);
      z -= len + 0.7 + R() * 1.1;
      n++;
    }
  }
  // ---- 3) police roadblock across the avenue mouth, wrecks in the cross street arms
  add('2016_toyota_crown_police.glb', X - 3.9, -16.6, Math.PI / 2 + 0.32);
  add('2016_toyota_crown_police.glb', X + 4.1, -16.9, -Math.PI / 2 - 0.28);
  add('2006_isuzu_elf.glb', X - 21, -27.2, Math.PI / 2 + 0.18, { burning: true, crashed: true });
  add('pack:car', X - 31, -20.6, -Math.PI / 2 + 0.6, { variant: packCar++ });
  add('pack:truck', X - 39, -28.2, Math.PI / 2, { variant: packTruck++ });
  add('daf_trailer.glb', X + 27, -24.4, -Math.PI / 2 + 0.12);
  add('2022_toyota_esquire.glb', X + 14.5, -19.4, -Math.PI / 2 - 0.5, { burning: true });
  add('pack:car', X + 39.5, -29, Math.PI / 2 + 0.3, { variant: packCar++ });
  add('2017_toyota_rav4.glb', X - 13.5, -28.6, -Math.PI / 2 + 0.25);
  add('pack:van', X - 27.5, -27.8, Math.PI / 2 - 0.1, { variant: packVan++ });
  add('2015_mazda2.glb', X + 19.5, -29.2, Math.PI / 2 + 0.9, { crashed: true });
  add('pack:car', X + 33, -19.8, -Math.PI / 2, { variant: packCar++ });
  add('toyota_hiace_ambulance.glb', X - 36, -19.5, -Math.PI / 2 - 0.2);
  // clear of the corner street light and traffic light it used to stand in
  add('pack:truck', X + 31, -28.6, Math.PI / 2 + 0.05, { variant: packTruck++ });

  // ---- 4) LZ: cars shoved to the kerbs around the pad
  add('2005_toyota_hiace.glb', X - 4.6, -35.5, Math.PI - 0.18);
  add('pack:car', X + 4.5, -36.2, Math.PI + 0.12, { variant: packCar++ });
  add('2027_mercedes-benz_gls_facelift_low_poly.glb', X - 4.4, -48.2, 0.15);
  add('pack:van', X + 4.6, -48.6, -0.2, { variant: packVan++ });

  vehicleCache = out;
  return out;
}

/** burning wrecks + burning rooftops (flames stand at `y`) */
export function mission0BurningSpots(): readonly { x: number; z: number; r: number; y: number }[] {
  const spots = mission0Vehicles()
    .filter((v) => v.burning)
    .map((v) => ({ x: v.x, z: v.z, r: Math.max(1.4, v.width * 0.8), y: v.height * (v.crashed ? 0.6 : 0.85) }));
  // the city burns behind: rooftop fires across the block and over the river (FIRE_ objects in the Blender layout)
  const L = getMission0Layout();
  if (L?.fires.length) {
    for (const f of L.fires) spots.push({ x: f.x, z: f.z, r: f.r, y: Math.max(0, f.y) });
    return spots;
  }
  spots.push({ x: X - 19, z: 9, r: 2.4, y: 12.2 }, { x: X + 22, z: -42, r: 2.6, y: 11.2 }, { x: X - 30, z: 28, r: 2.2, y: 9.2 });
  return spots;
}

/**
 * Push a 2D disc out of every Mission 0 vehicle (oriented boxes), so humans and infected never clip
 * through a car. Walls / buildings are handled by the walkable rects.
 */
let solidCache: { x: number; z: number; rot: number; length: number; width: number; reach?: number }[] | null = null;
let solidCacheVer = -1;
/** every oriented box that blocks movement: vehicles + COL_ boxes + solid ASSET_ models (buildings are kept out by the NAV rects) */
function mission0Solids() {
  if (solidCache && solidCacheVer === mission0LayoutVersion()) return solidCache;
  solidCacheVer = mission0LayoutVersion();
  const L = getMission0Layout();
  const box = (b: M0LayoutBox) => ({ x: b.x, z: b.z, rot: b.rot, length: b.d, width: b.w, reach: Math.hypot(b.d, b.w) * 0.5 });
  solidCache = [
    ...mission0Vehicles(),
    ...(L?.colliders ?? []).map(box),
    ...(L?.assets ?? []).flatMap((a) => (a.solid ? [box(a.solid)] : [])),
  ];
  return solidCache;
}

export function pushOutOfMission0Obstacles(x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  const vehicles = mission0Solids();
  for (let pass = 0; pass < 2; pass++) {
    for (const v of vehicles) {
      const dx = px - v.x;
      const dz = pz - v.z;
      // (vehicles keep the half-length test they were tuned with; boxes from Blender use their full corner reach)
      const reach = ('reach' in v && v.reach ? v.reach : v.length * 0.5) + radius;
      if (dx * dx + dz * dz > reach * reach) continue;
      // local frame: +lz along the nose (heading v.rot), +lx to the side
      const c = Math.cos(v.rot);
      const s = Math.sin(v.rot);
      const lz = dx * s + dz * c;
      const lx = dx * c - dz * s;
      const hw = v.width * 0.5 + radius;
      const hd = v.length * 0.5 + radius;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
        let nlx = lx;
        let nlz = lz;
        if (hw - Math.abs(lx) < hd - Math.abs(lz)) nlx = lx >= 0 ? hw : -hw;
        else nlz = lz >= 0 ? hd : -hd;
        px = v.x + nlx * c + nlz * s;
        pz = v.z - nlx * s + nlz * c;
      }
    }
  }
  return { x: px, z: pz };
}

/** Sandbag / barrier line dropped across the avenue mouth during intersection_prep (faces the +z threat) */
export function mission0SandbagBlocks(): Block[] {
  // low sandbag walls (Tawan: small ones): one across the gap between the police cars, one at each outer end
  return [
    { kind: 'barrier', x: X, z: -17.7, w: 2.8, d: 0.7, h: 0.7, variant: 0 },
    { kind: 'barrier', x: X - 8.4, z: -17.3, w: 2.2, d: 0.7, h: 0.7, variant: 0 },
    { kind: 'barrier', x: X + 8.5, z: -17.7, w: 2.2, d: 0.7, h: 0.7, variant: 0 },
  ];
}

function nearestOnRoute(route: Pt[], p: Pt): Pt {
  let best = route[0];
  let bd = Infinity;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / Math.max(1e-6, vx * vx + vz * vz)));
    const q = { x: a.x + vx * t, z: a.z + vz * t };
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}
function alongRoute(route: Pt[], p: Pt): number {
  let acc = 0;
  let best = 0;
  let bd = Infinity;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / Math.max(1e-6, len * len)));
    const d = Math.hypot(a.x + (b.x - a.x) * t - p.x, a.z + (b.z - a.z) * t - p.z);
    if (d < bd) {
      bd = d;
      best = acc + len * t;
    }
    acc += len;
  }
  return best;
}

/** street furniture (FURN_ objects in the Blender layout); street lights first */
export function mission0Furniture(): { file: string; x: number; z: number; face: number }[] {
  const L = getMission0Layout();
  if (L?.furniture.length) return L.furniture.map((f) => ({ file: f.file, x: f.x, z: f.z, face: f.yaw }));
  const out: { file: string; x: number; z: number; face: number }[] = [];
  const lamp = (x: number, z: number, face: number) => out.push({ file: 'street_light.glb', x, z, face });
  // avenue: both sidewalks every 12 m, arms over the road; cross street: both sides
  for (let z = 12; z > -50; z -= 12) {
    if (z < -14 && z > -34) continue;
    lamp(X - 8.3, z, Math.PI / 2);
    if (z < -14 || z > 14) lamp(X + 8.3, z - 6, -Math.PI / 2);
    else lamp(X + 8.6, z - 6, -Math.PI / 2); // on the river side
  }
  for (const xx of [-40, -28, -16, 16, 28, 40]) {
    lamp(X + xx, M0.junctionZ - 8.3, 0);
    lamp(X + xx + 6, M0.junctionZ + 8.3, Math.PI);
  }
  // car park: lamps along the bay ends
  // (the east one sits at the lot edge: in the aisle it stood inside the burning hatchback)
  for (const xx of [-18, -6, 8.6]) lamp(X + xx, 25.5, 0);
  const J = M0.junctionZ;
  const add = (file: string, list: [number, number, number][]) => {
    for (const [x, z, face] of list) out.push({ file, x, z, face });
  };
  add('traffic_light_L.glb', [
    [X - 8.6, J + 8.6, Math.PI / 2],
    [X + 8.6, J - 8.6, -Math.PI / 2],
    [X + 8.6, J + 8.6, Math.PI],
    [X - 8.6, J - 8.6, 0],
  ]);
  add('busstop_graffiti.glb', [[X - 8.1, -1.5, Math.PI / 2]]);
  add('dumpster_full_lid_open.glb', [
    [X - 22.5, 0.5, 0.1],
    [X - 0.2, 34.6, Math.PI], // in the empty bay by the hospital wall, not in a parked car
    [X + 18.5, -16.8, 0.2],
    [X - 33, -30.5, -0.3],
  ]);
  add('metaltrashcan_beaten_overflowing.glb', [
    [X - 7.6, 9.8, 0.4],
    [X - 7.4, -9.2, -0.3],
    [X + 7.9, -36.5, 1.2],
    [X - 7.6, -44, 2.1],
    [X - 21.8, -15.9, 0.6],
    [X + 23, -31.8, -1.1],
    [X + 6.3, 15.3, 0.9],
  ]);
  return out;
}

/** LZ road flares from the Blender layout (FLARE_), or null for the hand-made ring */
export function mission0Flares(): { x: number; z: number; yaw: number }[] | null {
  const L = getMission0Layout();
  return L?.flares.length ? L.flares.map((f) => ({ x: f.x, z: f.z, yaw: f.yaw })) : null;
}

/** free-placed models (ASSET_ objects in the Blender layout) */
export function mission0Assets(): readonly M0LayoutAsset[] {
  return getMission0Layout()?.assets ?? [];
}

/** all warnings about the Blender layout: names the parser didn't know + things the game had to skip */
export function mission0LayoutProblems(): string[] {
  mission0Vehicles();
  return [...mission0LayoutWarnings(), ...(getMission0Layout() ? layoutCarWarnings : [])];
}

export function buildMission0Arena(): ArenaLayout {
  if (ARENA_X !== X) throw new Error('mission0: X must equal ARENA_X');
  const J = M0.junctionZ;
  const route: Pt[] = [
    { x: X, z: 26 },
    { x: X, z: 15 },
    { x: X, z: J },
    { x: X, z: M0.padZ },
  ];
  let routeLen = 0;
  for (let i = 1; i < route.length; i++) routeLen += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);

  const SW = 3;
  const avW = M0.avA + SW; // 9: asphalt + sidewalk
  const crW = M0.crA + SW;
  const lot = M0.lot;
  const walk: Rect[] = [
    { ...lot },
    // rects overlap where they meet: clampToWalk keeps a body's radius inside one rect, so rects that only
    // touch leave a seam nobody can cross (wave-1 infected got stuck at the car park exit)
    { x0: X - avW, x1: X + avW, z0: -51, z1: 17 },
    { x0: X - 45, x1: X + 45, z0: J - crW, z1: J + crW },
    // the alley between the two riverside blocks (contacts come out of it)
    { x0: X - 25, x1: X - avW + 2, z0: -0.6, z1: 1.6 },
  ];

  // kit streets: runs are multiples of 6 m and stop at the junction's sidewalk line
  const streets: Street[] = [
    { axis: 'z', c: X, a: M0.avA, s0: J + crW, s1: 15 },
    { axis: 'z', c: X, a: M0.avA, s0: -81, s1: J - crW },
    { axis: 'x', c: J, a: M0.crA, s0: X - 45, s1: X - avW },
    { axis: 'x', c: J, a: M0.crA, s0: X + avW, s1: X + 45 },
  ];
  const junctions: Junction[] = [{ x: X, z: J, ax: M0.avA, az: M0.crA }];

  const blocks: Block[] = [
    // hospital (north of the car park, glass + metal) and its annex on the west
    { kind: 'bldg', x: X - 8, z: 44.5, w: 36, d: 16, h: 15, faces: 8 | 2 | 1, style: 1, seed: 1101 },
    { kind: 'bldg', x: X - 33, z: 25, w: 18, d: 22, h: 9, faces: 1 | 8, style: 2, seed: 1102 },
    // riverside blocks west of the avenue (alley between them)
    { kind: 'bldg', x: X - 17.5, z: 8.3, w: 17, d: 13.4, h: 12, faces: 1 | 8, style: 0, seed: 1201 },
    { kind: 'bldg', x: X - 17.5, z: -7.8, w: 17, d: 14.4, h: 9, faces: 1 | 4 | 8, style: 2, seed: 1202 },
    // junction corners
    { kind: 'bldg', x: X - 27, z: -43, w: 36, d: 20, h: 10, faces: 4 | 1, style: 0, seed: 1301 },
    { kind: 'bldg', x: X + 27, z: -43, w: 36, d: 20, h: 11, faces: 4 | 2, style: 1, seed: 1302 },
    { kind: 'bldg', x: X + 27, z: -9.5, w: 36, d: 11, h: 7, faces: 8 | 2, style: 2, seed: 1303 },
    // river parapet along the avenue's east kerb
    { kind: 'wall', x: M0.riverX, z: 0, w: 0.5, d: 30, h: 1.0 },
    // east of the car park: a multi-storey car park instead of open water (Tawan: the opening shot looked empty)
    { kind: 'bldg', x: X + 23, z: 27.5, w: 26, d: 29, h: 13, faces: 2 | 4 | 8, style: 2, seed: 1401 },
    // past the LZ the avenue carries on between more blocks and ends at a tower (no void beyond the pad)
    { kind: 'bldg', x: X - 27, z: -70, w: 36, d: 30, h: 16, faces: 1 | 4, style: 1, seed: 1501 },
    { kind: 'bldg', x: X + 27, z: -70, w: 36, d: 30, h: 13, faces: 2 | 4, style: 0, seed: 1502 },
    { kind: 'bldg', x: X, z: -92, w: 60, d: 14, h: 22, faces: 1 | 2 | 4, style: 1, seed: 1503 },
    // bollards closing the car park off from the river
    { kind: 'bollard', x: X + 3.8, z: 15.6, w: 0.4, d: 0.4, h: 0.9, variant: 0 },
    { kind: 'bollard', x: X - 3.8, z: 15.6, w: 0.4, d: 0.4, h: 0.9, variant: 0 },
    // police cones in front of the roadblock, some kicked over
    { kind: 'cone', x: X - 1.9, z: -13.8, w: 0.5, d: 0.5, h: 0.7, variant: 0 },
    { kind: 'cone', x: X + 2.1, z: -13.6, w: 0.5, d: 0.5, h: 0.7, variant: 1, tipped: true, rot: 1.1 },
    { kind: 'cone', x: X - 5.6, z: -13.9, w: 0.5, d: 0.5, h: 0.7, variant: 0 },
    { kind: 'cone', x: X + 6.1, z: -14.2, w: 0.5, d: 0.5, h: 0.7, variant: 0, tipped: true, rot: -0.6 },
    { kind: 'jersey', x: X - 8.2, z: -19.5, w: 3.8, d: 0.8, h: 1.0, variant: 1, rot: 0.1 },
    { kind: 'jersey', x: X + 8.0, z: -19.8, w: 3.8, d: 0.8, h: 1.0, variant: 0, rot: -0.15 },
    // no painted H pad (Tawan): the Huey sets down on the open avenue between lit road flares (mission0Decor)
  ];

  // every spawn is on the +z side (behind the team / the way the civilians run from)
  let spawns: Spawn[] = [
    // wave 1: out of the hospital doors behind the team
    { x: X - 14, z: 35.4, mouth: { x: X - 7, z: 26 }, along: 0, wave: 1 },
    { x: X + 3, z: 35.4, mouth: { x: X, z: 24 }, along: 0, wave: 1 },
    // wave 2+: down the avenue from the car park end and out of the alley
    { x: X - 2.5, z: 14.2, mouth: { x: X - 1, z: -6 }, along: 11, wave: 2 },
    { x: X + 2.2, z: 13.6, mouth: { x: X + 1, z: -8 }, along: 11, wave: 2 },
    { x: X - 23.5, z: 0.5, mouth: { x: X - 5, z: -2 }, along: 25, wave: 2 },
    // wave 3: the horde spills out of the car park
    { x: X - 9, z: 30, mouth: { x: X, z: 6 }, along: 4, wave: 3 },
  ];

  // ---- Blender layout (public/models/mission0/layout.glb): each category it has replaces the hand-made one
  const lay = getMission0Layout();
  let walkOut = walk;
  let blocksOut = blocks;
  if (lay) {
    if (lay.nav.length) walkOut = lay.nav.map((r) => ({ ...r }));
    const toBlock = (b: (typeof lay.props)[number]): Block => ({
      kind: b.kind,
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      h: b.h,
      rot: b.rot || undefined,
      faces: b.faces,
      seed: b.seed,
      style: b.style,
      variant: b.variant,
      tipped: b.tipped,
    });
    const keepBldg = lay.buildings.length ? lay.buildings.map(toBlock) : blocks.filter((b) => b.kind === 'bldg');
    const keepProps = lay.props.length ? lay.props.map(toBlock) : blocks.filter((b) => b.kind !== 'bldg');
    blocksOut = [...keepBldg, ...keepProps];
    if (lay.spawns.length) {
      spawns = lay.spawns.map((sp) => {
        const mouth = sp.mouth ?? nearestOnRoute(route, sp);
        return { x: sp.x, z: sp.z, mouth, along: alongRoute(route, mouth), wave: sp.wave };
      });
    }
  }
  let bx0 = X - 70;
  let bx1 = X + 70;
  let bz0 = -100;
  let bz1 = 62;
  for (const b of blocksOut) {
    bx0 = Math.min(bx0, b.x - b.w / 2 - 6);
    bx1 = Math.max(bx1, b.x + b.w / 2 + 6);
    bz0 = Math.min(bz0, b.z - b.d / 2 - 6);
    bz1 = Math.max(bz1, b.z + b.d / 2 + 6);
  }

  return {
    kind: 'mission0',
    seed: 0,
    walk: walkOut,
    route,
    routeLen,
    spawns,
    blocks: blocksOut,
    bounds: { x0: bx0, x1: bx1, z0: bz0, z1: bz1 },
    strips: [],
    extraction: { x: X, z: M0.padZ },
    roads: { streets, junctions, lots: [{ ...lot }] },
  };
}

/**
 * Heli cutscene timeline (seconds after everyone is aboard). Engine fires the blasts / the beat,
 * mission0Decor animates the Huey, the tentacles and Dao from the same numbers.
 */
export const MISSION0_CRASH = {
  /** Huey lifts off */
  lift: 0.4,
  /** ground splits, tentacles burst up round the pad */
  burst: 1.4,
  /** a tentacle has Dao and drags her out of the door */
  grab: 3.4,
  /** the Huey is pulled over, spins and hits the street */
  impact: 6.2,
  /** tentacles have sunk back; the screen goes dark (Thana blacks out), then narration + intro */
  beat: 9.6,
  /** where the wreck ends up, relative to the pad: the middle of the street, or the tail goes through a house front */
  wreck: { dx: 0.6, dz: -7 },
} as const;
