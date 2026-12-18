import type { EnemyTypeId } from '../config/balance';
import { ARENA_X, type ArenaLayout, type Block, type Junction, type Pt, type Rect, type Spawn, type Street } from './arena';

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
}

/** where Sgt. Sak and the cop stand behind the police cars (they are there from the start) */
export const MISSION0_POSTS = {
  sak: { x: 2000 + 3.4, z: -19.2 },
  cop: { x: 2000 - 3.6, z: -19.0 },
  /** the rest of the traffic police at the roadblock */
  extra: [
    { x: 2000 - 6.9, z: -18.4, model: 'Character_17_Female_Police' },
    { x: 2000 + 6.7, z: -18.8, model: 'Character_17_Police' },
    { x: 2000 + 0.4, z: -20.7, model: 'Character_17_Female_Police' },
    { x: 2000 - 1.8, z: -18.1, model: 'Character_17_Police' },
  ],
};
/** Characters_PSX models for the Mission 0 squad (no army kit: Thana is out of the army, Sak is traffic police) */
export const MISSION0_MODELS = { thana: 'Character_03', sak: 'Character_17_Police' };

export const MISSION0_EXTRACT_SECONDS = 6;
/** Distance along route where the Police-Car Intersection fight happens; final leg leads to the heli pad. */
export const MISSION0_INTERSECTION_ALONG = 50;

export const MISSION0_STAGE_OBJECTIVE: Record<Mission0Stage, string> = {
  hospital_start: 'สลับกล้อง Thermal (1/2) แล้วพาดาวออกจากลานจอดรถโรงพยาบาล',
  riverside_wave1: 'คุ้มกันดาวเดินตามถนนเลียบแม่น้ำกางมุ่งหน้าสู่สี่แยก (Wave 1)',
  intersection_prep: 'พบจ่าศักดิ์ที่สี่แยกรถตำรวจ — วางแนวกระสอบทราย FOB ก่อนรับมือฝูง',
  wave2_defense: 'ตั้งรับที่สี่แยกรถตำรวจ (Wave 2)',
  wave3_miniboss: 'ต้านฝูงผู้ติดเชื้อมหาศาลไว้ — ฮ. กู้ภัยกำลังลงจอดที่สี่แยก! (Wave 3)',
  heli_extract: 'ขึ้น ฮ. Bell Huey ที่จุดรับตัวหน้าสี่แยกเพื่อถอนตัว',
  done: 'Mission 0 เสร็จสิ้น',
};

/** Fixed deterministic waves; Wave 3 spawns a massive terrifying horde (no miniboss) as the Heli descends. */
export const MISSION0_WAVES: Record<'wave1' | 'wave2' | 'wave3', { type: EnemyTypeId; delay: number }[]> = {
  wave1: [
    { type: 'SHAM', delay: 0.9 },
    { type: 'SHAM', delay: 2.0 },
    { type: 'SHAM', delay: 3.1 },
    { type: 'RUN', delay: 4.3 },
    { type: 'SHAM', delay: 5.5 },
    { type: 'RUN', delay: 6.8 },
    { type: 'SHAM', delay: 8.0 },
  ],
  wave2: [
    { type: 'SHAM', delay: 0.6 },
    { type: 'RUN', delay: 1.3 },
    { type: 'SHAM', delay: 2.1 },
    { type: 'RUN', delay: 2.9 },
    { type: 'SPIT', delay: 4.0 },
    { type: 'SHAM', delay: 4.7 },
    { type: 'RUN', delay: 5.4 },
    { type: 'SHAM', delay: 6.2 },
    { type: 'SHAM', delay: 7.1 },
    { type: 'RUN', delay: 8.0 },
    { type: 'SHAM', delay: 8.8 },
  ],
  wave3: [
    { type: 'SHAM', delay: 0.4 },
    { type: 'RUN', delay: 0.8 },
    { type: 'SHAM', delay: 1.2 },
    { type: 'RUN', delay: 1.6 },
    { type: 'SHAM', delay: 2.0 },
    { type: 'SHAM', delay: 2.4 },
    { type: 'RUN', delay: 2.9 },
    { type: 'SHAM', delay: 3.4 },
    { type: 'SHAM', delay: 3.9 },
    { type: 'RUN', delay: 4.4 },
    { type: 'SHAM', delay: 4.9 },
    { type: 'RUN', delay: 5.4 },
    { type: 'SHAM', delay: 5.9 },
    { type: 'SHAM', delay: 6.4 },
    { type: 'RUN', delay: 6.9 },
    { type: 'SHAM', delay: 7.4 },
    { type: 'SHAM', delay: 7.9 },
    { type: 'RUN', delay: 8.4 },
    { type: 'SHAM', delay: 8.9 },
    { type: 'RUN', delay: 9.4 },
    { type: 'SHAM', delay: 9.9 },
    { type: 'SHAM', delay: 10.4 },
    { type: 'RUN', delay: 10.9 },
    { type: 'SHAM', delay: 11.4 },
  ],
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

/**
 * Every vehicle on the Mission 0 map. Shared by the renderer (models) and the engine (collision boxes),
 * so nobody walks through a car. Deterministic.
 */
export function mission0Vehicles(): readonly Mission0VehicleSpec[] {
  if (vehicleCache) return vehicleCache;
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
  add('pack:truck', X + 13, -31.5, Math.PI / 2 + 0.05, { variant: packTruck++ });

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
  // the city burns behind: rooftop fires across the block and over the river
  spots.push({ x: X - 19, z: 9, r: 2.4, y: 12.2 }, { x: X + 22, z: -42, r: 2.6, y: 11.2 }, { x: X - 30, z: 28, r: 2.2, y: 9.2 });
  return spots;
}

/**
 * Push a 2D disc out of every Mission 0 vehicle (oriented boxes), so humans and infected never clip
 * through a car. Walls / buildings are handled by the walkable rects.
 */
export function pushOutOfMission0Obstacles(x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  const vehicles = mission0Vehicles();
  for (let pass = 0; pass < 2; pass++) {
    for (const v of vehicles) {
      const dx = px - v.x;
      const dz = pz - v.z;
      const reach = v.length * 0.5 + radius;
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
  return [
    { kind: 'barrier', x: X - 4.4, z: -19.6, w: 3.2, d: 0.9, h: 1.1, variant: 0 },
    { kind: 'barrier', x: X + 4.4, z: -19.6, w: 3.2, d: 0.9, h: 1.1, variant: 1 },
    { kind: 'jersey', x: X, z: -21.4, w: 3.8, d: 0.8, h: 1.0, variant: 0 },
  ];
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
  const spawns: Spawn[] = [
    // 0-1 wave 1: out of the hospital doors behind the team
    { x: X - 14, z: 35.4, mouth: { x: X - 7, z: 26 }, along: 0 },
    { x: X + 3, z: 35.4, mouth: { x: X, z: 24 }, along: 0 },
    // 2-4 wave 2+: down the avenue from the car park end and out of the alley
    { x: X - 2.5, z: 14.2, mouth: { x: X - 1, z: -6 }, along: 11 },
    { x: X + 2.2, z: 13.6, mouth: { x: X + 1, z: -8 }, along: 11 },
    { x: X - 23.5, z: 0.5, mouth: { x: X - 5, z: -2 }, along: 25 },
    // 5 wave 3: the horde spills out of the car park
    { x: X - 9, z: 30, mouth: { x: X, z: 6 }, along: 4 },
  ];

  return {
    kind: 'mission0',
    seed: 0,
    walk,
    route,
    routeLen,
    spawns,
    blocks,
    bounds: { x0: X - 70, x1: X + 70, z0: -100, z1: 62 },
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
  grab: 2.6,
  /** the Huey is pulled over, spins and hits the street */
  impact: 5.2,
  /** tentacles have sunk back; the screen goes dark (Thana blacks out), then narration + intro */
  beat: 8.6,
  /** where the wreck ends up, relative to the pad */
  wreck: { dx: 4.5, dz: -7 },
} as const;
