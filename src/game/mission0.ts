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
  wave3_miniboss: 'กำจัดมินิบอสและฝูงที่เหลือที่สี่แยก (Wave 3)',
  heli_extract: 'เข้าเขตจุดจอด ฮ. หน้าสี่แยกเพื่อถอนตัว',
  done: 'Mission 0 เสร็จสิ้น',
};

export const MISSION0_WAVES: Record<'wave1' | 'wave2' | 'wave3', { type: EnemyTypeId; delay: number }[]> = {
  wave1: [
    { type: 'SHAM', delay: 1.0 },
    { type: 'SHAM', delay: 2.2 },
    { type: 'SHAM', delay: 3.6 },
    { type: 'RUN', delay: 5.0 },
    { type: 'SHAM', delay: 6.5 },
    { type: 'RUN', delay: 8.0 },
    { type: 'SHAM', delay: 9.2 },
  ],
  wave2: [
    { type: 'SHAM', delay: 0.8 },
    { type: 'RUN', delay: 1.6 },
    { type: 'SHAM', delay: 2.5 },
    { type: 'RUN', delay: 3.5 },
    { type: 'SPIT', delay: 4.8 },
    { type: 'SHAM', delay: 5.6 },
    { type: 'SHAM', delay: 6.6 },
    { type: 'RUN', delay: 7.4 },
    { type: 'SHAM', delay: 8.5 },
    { type: 'SHAM', delay: 9.4 },
  ],
  wave3: [
    { type: 'SHAM', delay: 0.8 },
    { type: 'RUN', delay: 1.8 },
    { type: 'JUG', delay: 3.2 },
    { type: 'SHAM', delay: 4.6 },
    { type: 'RUN', delay: 6.0 },
    { type: 'SHAM', delay: 7.5 },
    { type: 'SHAM', delay: 9.0 },
  ],
};

/** Sandbag / barrier fortifications dropped into the intersection during intersection_prep */
export function mission0SandbagBlocks(): Block[] {
  return [
    { kind: 'barrier', x: ARENA_X - 4.2, z: -26, w: 3.2, d: 0.9, h: 1.1, variant: 0 },
    { kind: 'barrier', x: ARENA_X + 4.2, z: -26, w: 3.2, d: 0.9, h: 1.1, variant: 1 },
    { kind: 'jersey', x: ARENA_X, z: -28.5, w: 3.8, d: 0.8, h: 1.0, variant: 0 },
  ];
}

/**
 * Hand-made fixed tutorial map (NOT seeded):
 *   1) Hospital Car Park (z +24 → +10)
 *   2) Riverside Road along แม่น้ำกาง (z +10 → -16)
 *   3) Police-Car Intersection + Heli Extraction Pad (z -16 → -38)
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
    { x0: X - 14, x1: X + 14, z0: 8, z1: 30 },
    // Riverside Road (แม่น้ำกาง on east edge, buildings on west)
    { x0: X - 6, x1: X + 6, z0: -14, z1: 10 },
    // Police-Car Intersection + north extraction approach
    { x0: X - 22, x1: X + 22, z0: -40, z1: -12 },
  ];

  const blocks: Block[] = [
    // Hospital building & car park cover
    { kind: 'bldg', x: X - 15, z: 22, w: 10, d: 18, h: 9, faces: 1, style: 2, seed: 101 },
    { kind: 'car', x: X - 6.5, z: 21, w: 2.2, d: 4.5, h: 1.5, rot: 0.1 },
    { kind: 'car', x: X + 6.5, z: 18, w: 2.2, d: 4.5, h: 1.5, rot: -0.08 },
    { kind: 'bollard', x: X - 3.5, z: 11, w: 0.4, d: 0.4, h: 0.9, variant: 0 },
    { kind: 'bollard', x: X + 3.5, z: 11, w: 0.4, d: 0.4, h: 0.9, variant: 0 },
    { kind: 'dumpster', x: X - 9, z: 14, w: 2.0, d: 1.4, h: 1.3 },

    // Riverside Road: west row houses & cars, east low river parapet wall (แม่น้ำกาง)
    { kind: 'bldg', x: X - 12, z: -2, w: 10, d: 22, h: 7.5, faces: 1, style: 0, seed: 202 },
    { kind: 'wall', x: X + 7.2, z: -2, w: 1.4, d: 24, h: 1.2 },
    { kind: 'car', x: X - 3.2, z: 0, w: 2.1, d: 4.3, h: 1.5, rot: 0.15 },
    { kind: 'crate', x: X + 3.2, z: -8, w: 1.6, d: 1.6, h: 1.2 },

    // Police-Car Intersection roadblock & surrounding blocks
    { kind: 'bldg', x: X - 20, z: -12, w: 12, d: 10, h: 8, faces: 9, style: 0, seed: 303 },
    { kind: 'bldg', x: X + 20, z: -12, w: 12, d: 10, h: 7, faces: 10, style: 1, seed: 304 },
    { kind: 'car', x: X - 4.8, z: -21, w: 2.2, d: 4.6, h: 1.5, rot: 0.55 },
    { kind: 'car', x: X + 4.8, z: -21.5, w: 2.2, d: 4.6, h: 1.5, rot: -0.45 },
    { kind: 'cone', x: X - 2.2, z: -19, w: 0.5, d: 0.5, h: 0.7, variant: 0 },
    { kind: 'cone', x: X + 2.2, z: -19, w: 0.5, d: 0.5, h: 0.7, variant: 1, tipped: true },
    { kind: 'pad', x: X, z: -34, w: 8, d: 8, h: 0.15 },
  ];

  const spawns: Spawn[] = [
    // Riverside front mouth (for Wave 1 + north wave push)
    { x: X, z: -10, mouth: { x: X, z: -6 }, along: 28 },
    // East / West intersection cross-street mouths (Waves 2 & 3)
    { x: X - 19, z: -22, mouth: { x: X - 10, z: -22 }, along: MISSION0_INTERSECTION_ALONG },
    { x: X + 19, z: -22, mouth: { x: X + 10, z: -22 }, along: MISSION0_INTERSECTION_ALONG },
    // North intersection avenue (mini-boss approach)
    { x: X, z: -39, mouth: { x: X, z: -32 }, along: MISSION0_INTERSECTION_ALONG + 6 },
  ];

  const strips: ArenaLayout['strips'] = [
    { kind: 'gravel', x0: X + 7, x1: X + 16, z0: -14, z1: 10 }, // river bank strip
    { kind: 'sidewalk', x0: X - 8, x1: X - 5.5, z0: -14, z1: 10 },
    { kind: 'stripe', x0: X - 0.18, x1: X + 0.18, z0: -38, z1: 10 },
  ];

  return {
    kind: 'mission0',
    seed: 0,
    walk,
    route,
    routeLen,
    spawns,
    blocks,
    bounds: { x0: X - 36, x1: X + 36, z0: -48, z1: 38 },
    strips,
    extraction: { x: X, z: -34 },
  };
}
