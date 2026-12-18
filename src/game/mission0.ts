import type { EnemyTypeId } from '../config/balance';
import { ARENA_X, type ArenaLayout, type Block, type Pt, type Rect, type Spawn } from './arena';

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
}

export const MISSION0_EXTRACT_SECONDS = 6;
/** Distance along route where the Police-Car Intersection fight happens; final leg leads to the heli pad. */
export const MISSION0_INTERSECTION_ALONG = 44;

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

/** Steam manhole vents placed along the avenue and car park */
export function mission0Manholes(): readonly { x: number; z: number }[] {
  return [
    { x: ARENA_X - 2.2, z: 22.5 },
    { x: ARENA_X + 2.4, z: 14.0 },
    { x: ARENA_X - 1.5, z: 4.5 },
    { x: ARENA_X + 1.8, z: -5.5 },
    { x: ARENA_X - 2.0, z: -17.5 },
    { x: ARENA_X + 2.5, z: -27.0 },
  ];
}

export interface Mission0VehicleSpec {
  file: string;
  x: number;
  z: number;
  rot: number;
  length: number;
  width: number;
  burning?: boolean;
}

/**
 * Shared real GLB vehicles & footprints for Mission 0 so rendering and 2D anti-clipping
 * obstacle push-out agree on every car's exact center, yaw, and bounding box.
 */
export function mission0Vehicles(): readonly Mission0VehicleSpec[] {
  const X = ARENA_X;
  return [
    // ---- Zone 1: Hospital Car Park (z +11 .. +28) — center lane X-3.5..X+3.5 open
    { file: 'toyota_hiace_ambulance.glb', x: X - 8.2, z: 23.5, rot: 0.18, length: 4.5, width: 1.95 },
    { file: '2017_toyota_rav4.glb', x: X - 10.8, z: 17.5, rot: 0.08, length: 4.3, width: 1.9 },
    { file: '2010_toyota_prius.glb', x: X - 6.2, z: 17.2, rot: -0.15, length: 4.1, width: 1.75 },
    { file: '2022_toyota_esquire.glb', x: X - 5.5, z: 11.8, rot: -0.32, length: 4.3, width: 1.8 },
    { file: '2027_mercedes-benz_gls_facelift_low_poly.glb', x: X + 6.5, z: 24.5, rot: 0.06, length: 4.7, width: 2.0 },
    { file: '2005_toyota_hiace.glb', x: X + 10.6, z: 23.8, rot: -0.12, length: 4.2, width: 1.85 },
    { file: '2005_nissan_march.glb', x: X + 9.2, z: 16.5, rot: 1.25, length: 3.6, width: 1.7, burning: true },
    { file: '2015_mazda2.glb', x: X + 5.2, z: 12.2, rot: 0.28, length: 3.9, width: 1.75 },

    // ---- Zone 2: Riverside Road (z -13 .. +9) — wide central running corridor X-3.0..X+3.0 clear
    { file: '2010_toyota_prius.glb', x: X - 5.2, z: 7.5, rot: 0.1, length: 4.1, width: 1.75 },
    { file: '2005_toyota_hiace.glb', x: X - 5.3, z: 1.5, rot: 0.18, length: 4.2, width: 1.85 },
    { file: '2017_toyota_rav4.glb', x: X - 5.2, z: -4.8, rot: -0.12, length: 4.3, width: 1.9 },
    { file: '2027_mercedes-benz_gls_facelift_low_poly.glb', x: X - 5.4, z: -11.0, rot: 0.08, length: 4.7, width: 2.0 },

    { file: '2005_nissan_march.glb', x: X + 5.0, z: 6.5, rot: -0.09, length: 3.6, width: 1.7 },
    { file: '2015_mazda2.glb', x: X + 5.1, z: 1.2, rot: -0.18, length: 3.9, width: 1.75, burning: true },
    { file: '2022_toyota_esquire.glb', x: X + 5.0, z: -4.8, rot: 0.16, length: 4.3, width: 1.8 },
    { file: '2010_toyota_prius.glb', x: X + 5.0, z: -11.2, rot: -0.2, length: 4.1, width: 1.75 },

    // ---- Zone 3: Police-Car Intersection & Cross-Streets (z -15 .. -35) — visible together with sandbags (z=-26) & Heli Pad (z=-34)
    { file: '2016_toyota_crown_police.glb', x: X - 5.4, z: -24.2, rot: 0.52, length: 4.0, width: 1.75 },
    { file: '2016_toyota_crown_police.glb', x: X + 5.4, z: -24.5, rot: -0.45, length: 4.0, width: 1.75 },
    { file: '2006_isuzu_elf.glb', x: X - 10.8, z: -27.2, rot: 1.38, length: 6.0, width: 2.25, burning: true },
    { file: '2022_toyota_esquire.glb', x: X + 10.5, z: -26.5, rot: -1.35, length: 4.3, width: 1.8, burning: true },
    { file: '2017_toyota_rav4.glb', x: X - 10.5, z: -18.5, rot: 1.35, length: 4.3, width: 1.9 },
    { file: 'toyota_hiace_ambulance.glb', x: X + 10.8, z: -18.2, rot: -1.55, length: 4.5, width: 1.95 },
    { file: '2010_toyota_prius.glb', x: X - 8.2, z: -32.8, rot: 0.32, length: 4.1, width: 1.75 },
    { file: '2005_toyota_hiace.glb', x: X + 8.4, z: -33.2, rot: -0.28, length: 4.2, width: 1.85 },
  ];
}

/** Persistent burning car & debris sites emitting visible flames, embers, firelight & smoke plumes */
export function mission0BurningSpots(): readonly { x: number; z: number; r: number }[] {
  const X = ARENA_X;
  const spots = mission0Vehicles()
    .filter((v) => v.burning)
    .map((v) => ({ x: v.x, z: v.z, r: Math.max(1.65, v.width * 0.95) }));
  spots.push({ x: X - 6.8, z: 11.2, r: 1.55 });
  return spots;
}

/**
 * Push an entity's 2D disc cleanly out of all Mission 0 parked vehicles (oriented bounding boxes)
 * and Riverside Road sidewalk/river walls so humans & infected never clip through cars or walls.
 */
export function pushOutOfMission0Obstacles(x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  const X = ARENA_X;
  const vehicles = mission0Vehicles();
  for (let pass = 0; pass < 2; pass++) {
    for (const v of vehicles) {
      const c = Math.cos(v.rot);
      const s = Math.sin(v.rot);
      const dx = px - v.x;
      const dz = pz - v.z;
      // Rotate delta into vehicle local frame (local Z along length, local X along width)
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const hw = v.width * 0.5 + radius;
      const hd = v.length * 0.5 + radius;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
        const ox = hw - Math.abs(lx);
        const oz = hd - Math.abs(lz);
        let nlx = lx;
        let nlz = lz;
        if (ox < oz) nlx = lx >= 0 ? hw : -hw;
        else nlz = lz >= 0 ? hd : -hd;
        // Rotate resolved local point back into world space
        px = v.x + nlx * c + nlz * s;
        pz = v.z - nlx * s + nlz * c;
      }
    }
    // Riverside Road bounds: keep between west building row and east river parapet
    if (pz > -13.5 && pz < 9.8) {
      const minX = X - 6.6 + radius;
      const maxX = X + 6.4 - radius;
      if (px < minX) px = minX;
      if (px > maxX) px = maxX;
    }
  }
  return { x: px, z: pz };
}

/** Sandbag / barrier fortifications dropped into the intersection during intersection_prep */
export function mission0SandbagBlocks(): Block[] {
  return [
    { kind: 'barrier', x: ARENA_X - 4.2, z: -26, w: 3.2, d: 0.9, h: 1.1, variant: 0 },
    { kind: 'barrier', x: ARENA_X + 4.2, z: -26, w: 3.2, d: 0.9, h: 1.1, variant: 1 },
    { kind: 'jersey', x: ARENA_X, z: -28.5, w: 3.8, d: 0.8, h: 1.0, variant: 0 },
  ];
}

/**
 * Hand-made cinematic opening map (NOT seeded):
 *   1) Hospital Car Park (z +28 → +10): ambulance, abandoned cars, burning wreck, hospital portico
 *   2) Riverside Road along แม่น้ำกาง (z +10 → -14): real vehicles along shoulders, open central run lane
 *   3) Police-Car Intersection + Heli Extraction Pad (z -14 → -44): police Crown roadblock & evac LZ
 */
export function buildMission0Arena(): ArenaLayout {
  const X = ARENA_X;
  const route: Pt[] = [
    { x: X, z: 24 },
    { x: X, z: 8 },
    { x: X, z: -20 },
    { x: X, z: -34 },
  ];
  let routeLen = 0;
  for (let i = 1; i < route.length; i++) {
    routeLen += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
  }

  const walk: Rect[] = [
    // Hospital Car Park
    { x0: X - 16, x1: X + 16, z0: 8, z1: 32 },
    // Riverside Road (แม่น้ำกาง on east edge, urban row on west)
    { x0: X - 8, x1: X + 7, z0: -14, z1: 10 },
    // Police-Car Intersection + north extraction approach
    { x0: X - 24, x1: X + 24, z0: -44, z1: -12 },
  ];

  // Note: vehicles & street props (dumpsters/bus stop/lights) are rendered via real GLBs in mission0Decor.ts
  const blocks: Block[] = [
    // ---- Zone 1: Hospital Car Park perimeter buildings & bollards
    { kind: 'bldg', x: X - 19, z: 22, w: 12, d: 24, h: 10, faces: 1, style: 2, seed: 101 },
    { kind: 'bldg', x: X + 19, z: 24, w: 10, d: 18, h: 8.5, faces: 2, style: 1, seed: 102 },
    { kind: 'bollard', x: X - 3.6, z: 10.5, w: 0.4, d: 0.4, h: 0.9, variant: 0 },
    { kind: 'bollard', x: X + 3.6, z: 10.5, w: 0.4, d: 0.4, h: 0.9, variant: 0 },

    // ---- Zone 2: Riverside Road framing building & river parapet
    { kind: 'bldg', x: X - 15, z: -2, w: 12, d: 24, h: 8.5, faces: 1, style: 0, seed: 202 },
    { kind: 'wall', x: X + 7.6, z: -2, w: 1.2, d: 26, h: 1.1 }, // river parapet along แม่น้ำกาง

    // ---- Zone 3: Police-Car Intersection buildings, cones & Heli Extraction Pad
    { kind: 'bldg', x: X - 22, z: -12, w: 14, d: 12, h: 9, faces: 9, style: 0, seed: 303 },
    { kind: 'bldg', x: X + 22, z: -12, w: 14, d: 12, h: 8, faces: 10, style: 1, seed: 304 },
    { kind: 'bldg', x: X - 22, z: -36, w: 14, d: 14, h: 9.5, faces: 9, style: 2, seed: 305 },
    { kind: 'bldg', x: X + 22, z: -36, w: 14, d: 14, h: 8.5, faces: 10, style: 0, seed: 306 },
    { kind: 'cone', x: X - 2.3, z: -18.5, w: 0.5, d: 0.5, h: 0.7, variant: 0 },
    { kind: 'cone', x: X + 2.3, z: -18.5, w: 0.5, d: 0.5, h: 0.7, variant: 1, tipped: true },
    { kind: 'cone', x: X - 7.4, z: -23.0, w: 0.5, d: 0.5, h: 0.7, variant: 0 },
    { kind: 'pad', x: X, z: -34, w: 9, d: 9, h: 0.15 },
  ];

  // Unified directional threat (red arrows): zombies surge & chase from South / SW / SE / West -> North-NE
  const spawns: Spawn[] = [
    // 0: Wave 1 rear chase from Hospital South entrance up Riverside Road
    { x: X - 1.2, z: 28.5, mouth: { x: X, z: 18.0 }, along: 0 },
    // 1: Wave 1 & 2 South-West alley flank pushing North-East
    { x: X - 11.5, z: 13.0, mouth: { x: X - 1.5, z: 6.0 }, along: 16 },
    // 2: Wave 2 & 3 South Riverside avenue surge pushing North toward Intersection
    { x: X, z: 4.5, mouth: { x: X, z: -12.0 }, along: 34 },
    // 3: Wave 2 & 3 West cross-street flank pushing East-NE
    { x: X - 21.0, z: -20.5, mouth: { x: X - 9.0, z: -20.5 }, along: MISSION0_INTERSECTION_ALONG },
    // 4: Wave 2 & 3 South-East flank pushing NW into Intersection
    { x: X + 18.0, z: -15.5, mouth: { x: X + 7.5, z: -19.5 }, along: MISSION0_INTERSECTION_ALONG },
    // 5: Wave 3 West-NW upper alley flank surging SE into Intersection
    { x: X - 20.0, z: -28.0, mouth: { x: X - 9.5, z: -25.0 }, along: MISSION0_INTERSECTION_ALONG + 4 },
  ];

  const strips: ArenaLayout['strips'] = [
    { kind: 'gravel', x0: X + 7, x1: X + 26, z0: -14, z1: 12 }, // river bank strip (แม่น้ำกาง)
    { kind: 'sidewalk', x0: X - 9.5, x1: X - 6.2, z0: -14, z1: 10 },
    { kind: 'sidewalk', x0: X - 16, x1: X - 13, z0: 8, z1: 32 },
    { kind: 'stripe', x0: X - 0.18, x1: X + 0.18, z0: -44, z1: 10 },
  ];

  return {
    kind: 'mission0',
    seed: 0,
    walk,
    route,
    routeLen,
    spawns,
    blocks,
    bounds: { x0: X - 52, x1: X + 52, z0: -60, z1: 48 },
    strips,
    extraction: { x: X, z: -34 },
  };
}
