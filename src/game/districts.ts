import { ENEMIES, WEAKNESS, WEAK_LABEL, type EnemyTypeId, type WeakKey } from '../config/balance';
import type { Archetype, CampaignOp } from './campaign';

// ============================================================================
// District character (Tawan, 2026-12-23: missions felt repetitive)
//  • RULE: a condition the district forces on the defence of its FOB. The first district of a campaign has none.
//  • SIGNATURE: the infected that district is known for, about 1 in 4 of the horde, weaker in early districts.
//  • FORECAST: what the next day brings (weather, horde, side, boss). Rolled in the break and saved with the
//    run, so the player can prepare for it and a reload does not change it. Endless has the forecast too.
// Pure data and rules: the engine applies them, the HUD and the campaign map show them.
// ============================================================================

export type DistrictRule = 'narrow' | 'civilians' | 'drums' | 'flanks' | 'blackout' | 'jammed';

export interface DistrictRuleDef {
  /** short name */
  th: string;
  /** what it does, one line */
  effect: string;
  /** what works against it */
  tip: string;
}

export const DISTRICT_RULES: Record<DistrictRule, DistrictRuleDef> = {
  narrow: { th: 'ซอยแคบ', effect: 'เฝ้าป้อมได้แค่ 2-3 นาย มองเห็นไกล 22 ม. ฝูงน้อยลงตามคน', tip: 'ลูกซองและ SMG แรงขึ้นในระยะใกล้' },
  civilians: { th: 'มีคนติดในบ้าน', effect: 'ห้ามใช้ครก นาปาล์ม และ A-10', tip: 'พึ่งไรเฟิล ปืนกล และระเบิดมือ' },
  drums: { th: 'ถังเชื้อเพลิงกลางถนน', effect: 'ยิงถังให้ระเบิดใส่ฝูงได้ แต่ถังใกล้กำแพงทำฐานเสียหาย', tip: 'กดค้างที่ถังเพื่อสั่งยิงตอนฝูงเดินผ่าน' },
  flanks: { th: 'ฝูงมาจากซอยข้าง', effect: 'ส่วนใหญ่ไม่มาทางถนนหน้า แต่ทะลักจากซอยสองข้าง', tip: 'DMR และไรเฟิลเก็บตัวพ่นกรดก่อนถึงระยะ' },
  blackout: { th: 'ไฟดับทั้งเขต', effect: 'แบตกล้องความร้อนหมดเร็ว แล้วเหลือแค่ NVG', tip: 'เตรียมพลุและปืนระยะใกล้' },
  jammed: { th: 'สัญญาณถูกกวน', effect: 'ใช้ได้แค่กล้อง CCTV มองเห็นใกล้', tip: 'เตรียมกระสุน AP ระเบิด และพลุ' },
};

/** the forced rule and the signature infected of each kind of district (the LZ and the Hive have none) */
export const DISTRICTS: Partial<Record<Archetype, { rule: DistrictRule; signature: EnemyTypeId; share: number; /** horde size: hard rules are paid back with fewer infected */ horde: number; guns: string }>> = {
  market: { rule: 'narrow', signature: 'RUN', share: 0.25, horde: 1, guns: 'ลูกซอง SMG' },
  // every brood mother bursts into three more
  residential: { rule: 'civilians', signature: 'BROOD', share: 0.2, horde: 0.75, guns: 'ไรเฟิล ปืนกล' },
  industrial: { rule: 'drums', signature: 'BOMB', share: 0.25, horde: 1, guns: 'ปืนยิงไกล ระเบิด' },
  harbor: { rule: 'flanks', signature: 'SPIT', share: 0.18, horde: 0.7, guns: 'DMR ไรเฟิล' },
  hospital: { rule: 'blackout', signature: 'COLD', share: 0.25, horde: 1, guns: 'ลูกซอง พลุ' },
  downtown: { rule: 'jammed', signature: 'RIOT', share: 0.22, horde: 0.85, guns: 'กระสุน AP ระเบิด' },
};

/** signature infected are weaker until the engine wave that would bring them at full strength anyway */
export function signatureStrength(wave: number) {
  return Math.min(1, 0.4 + (0.6 * Math.max(0, wave - 1)) / 8);
}

// ---------------------------------------------------------------- narrow alley
export const NARROW = {
  /** half width of the street between the house fronts, and of the lane the infected keep to */
  ROAD_HALF_W: 6.75,
  LANE_HALF_W: 5.4,
  SIGHT: 22,
  /** SHOTGUN / SMG damage up close */
  CLOSE_M: 15,
  CLOSE_MULT: 1.5,
  defenders: (tier: number) => (tier <= 1 ? 2 : 3),
  /** how much of the usual horde comes, by soldiers on the wall */
  hordeMult(defenders: number, wave: number) {
    const late = Math.min(1, Math.max(0, (wave - 1) / 8)); // 0 on engine wave 1, 1 from wave 9
    const full = 0.7 - 0.3 * late; // three soldiers
    return Math.max(0.15, full * (defenders >= 3 ? 1 : defenders === 2 ? 0.72 : 0.42));
  },
  /** a boss walks into sight at 22 m in front of a few guns, so it carries less health too */
  bossHp: (defenders: number, wave: number) => (defenders >= 3 ? 1 : 0.7) * (wave >= 10 ? 0.28 : 0.5),
};

// ---------------------------------------------------------------- fuel drums
export const DRUMS = {
  COUNT: 6,
  RADIUS: 6.5,
  DAMAGE: 260,
  PEN: 45,
  /** closer to the wall than this (m) the blast reaches the FOB, up to FOB_DMG at the wire */
  FOB_REACH: 15,
  FOB_DMG: 90,
  /** a side op's yard: what a soldier standing next to it takes */
  TEAM_DMG: 70,
  /** how close the player has to point for the squad to shoot a drum */
  AIM_M: 2.2,
  /** a round that hits someone standing this close may go on into the drum */
  STRAY_M: 1.6,
  STRAY_PCT: 0.08,
};
export interface FuelDrum {
  id: number;
  x: number;
  z: number;
  yaw: number;
  /** seconds until it goes up (set off by a neighbour), null = quiet */
  fuse: number | null;
}

/** the same drums for the same day, whatever is reloaded */
export function placeDrums(seed: number, blocked: (x: number, z: number) => boolean): FuelDrum[] {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out: FuelDrum[] = [];
  for (let i = 0; i < DRUMS.COUNT; i++)
    for (let tries = 0; tries < 12; tries++) {
      // one by the wall, the rest spread up the road
      const z = i === 0 ? -9 - rnd() * 3 : -(16 + ((i - 1) / (DRUMS.COUNT - 1)) * 34 + rnd() * 5);
      const x = (rnd() - 0.5) * 15;
      if (blocked(x, z) || out.some((d) => Math.hypot(d.x - x, d.z - z) < 7)) continue;
      out.push({ id: i + 1, x, z, yaw: rnd() * Math.PI * 2, fuse: null });
      break;
    }
  return out;
}

// ---------------------------------------------------------------- cold infected (hospital)
export const COLD = {
  /** a soldier picks one out on thermal only this close, on NVG / CCTV further out */
  SEE_THERMAL: 15,
  SEE_LIGHT: 30,
  /** at this distance from the wall the drone sees it too */
  REVEAL_Z: -15,
};

// ---------------------------------------------------------------- forecast
export type Weather = 'CLEAR' | 'FOG' | 'RAIN' | 'BLACKOUT' | 'JAMMED';
export type HordeTheme = '' | 'RUNNERS' | 'ARMOR' | 'TIDE' | 'BROOD' | 'SWARM';
export type HordeFront = 'road' | 'left' | 'right' | 'both';

export interface DayForecast {
  /** the day this was rolled for; a forecast for any other day is thrown away */
  key: string;
  night: Weather;
  theme: HordeTheme;
  front: HordeFront;
  boss: 'mini' | 'major' | null;
}

export function dayBoss(wave: number, op: CampaignOp | null): DayForecast['boss'] {
  const nest = op && op.kind === 'capture' && wave === op.finalWave ? op.boss : null;
  if (wave % 10 === 0 || nest === 'major') return 'major';
  return wave % 10 === 5 || nest === 'mini' ? 'mini' : null;
}

export const forecastKey = (wave: number, op: CampaignOp | null) => `${op ? `${op.zoneId}:${op.kind}:${op.rule ?? ''}` : 'endless'}:${wave}:${dayBoss(wave, op) ?? ''}`;

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** Special weather and themed hordes stay off boss days, the last day of a district and the Hive's first day */
export function rollForecast(wave: number, op: CampaignOp | null): DayForecast {
  const boss = dayBoss(wave, op);
  const plain = wave % 5 === 0 || (!!op && (wave === op.finalWave || (op.archetype === 'hive' && wave === op.firstWave)));
  let night: Weather = 'CLEAR';
  if (!plain && op?.rule === 'blackout') night = 'BLACKOUT';
  else if (!plain && op?.rule === 'jammed') night = 'JAMMED';
  else if (!plain && wave >= 3 && Math.random() < 0.45) night = pick<Weather>(['FOG', 'RAIN', 'BLACKOUT', ...(wave >= 4 ? (['JAMMED'] as const) : [])]);
  let theme: HordeTheme = '';
  if (!plain && wave >= 4 && Math.random() < 0.38)
    theme = pick<HordeTheme>(['RUNNERS', 'ARMOR', 'TIDE', ...(wave >= 7 ? (['BROOD'] as const) : []), ...(wave >= 8 ? (['SWARM'] as const) : [])]);
  const front: HordeFront = theme === 'SWARM' ? 'both' : op?.rule === 'flanks' ? pick(['left', 'right', 'both']) : pick(['road', 'road', 'left', 'right', 'both']);
  return { key: forecastKey(wave, op), night, theme, front, boss };
}

/** share of the horde that comes out of the side alleys, and the side it favours (null = either) */
export function frontShare(front: HordeFront, vanguard: boolean, rule: DistrictRule | null | undefined): { alleys: number; side: -1 | 1 | null } {
  if (front === 'road') return { alleys: vanguard ? 0.35 : 0.15, side: null };
  return { alleys: rule === 'flanks' ? 0.75 : 0.65, side: front === 'left' ? -1 : front === 'right' ? 1 : null };
}
/** of the ones from the alleys, how many come from the side the forecast names */
export const FRONT_SIDE_PCT = 0.85;

export const WEATHER_TH: Record<Weather, string> = { CLEAR: 'ฟ้าเปิด', FOG: 'หมอกลง', RAIN: 'ฝนหนัก', BLACKOUT: 'แบตกล้องใกล้หมด', JAMMED: 'กล้องถูกกวน' };
export const THEME_TH: Record<HordeTheme, string> = { '': 'ฝูงผสม', RUNNERS: 'ฝูงนักวิ่ง', ARMOR: 'ฝูงเกราะหนา', TIDE: 'ฝูงใหญ่เดินช้า', BROOD: 'ฝูงแม่พันธุ์', SWARM: 'ฝูงมดทะลักทุกซอย' };
export const FRONT_TH: Record<HordeFront, string> = { road: 'ถนนหน้า', left: 'ซอยซ้าย', right: 'ซอยขวา', both: 'ซอยสองข้าง' };
const THEME_TYPE: Partial<Record<HordeTheme, EnemyTypeId>> = { RUNNERS: 'RUN', ARMOR: 'RIOT', TIDE: 'SHAM', BROOD: 'BROOD', SWARM: 'SHAM' };

const SHORT_WEAK: Partial<Record<WeakKey, string>> = { SMG: 'SMG', SNIPER: 'DMR', AP: 'กระสุน AP', EXPLOSIVE: 'ระเบิด', OTM: 'กระสุนหัวเปิด' };
/** the two things an infected fears most, for a one-line hint; guns first, so there is always something to equip */
export function weakAgainst(type: EnemyTypeId): string {
  return (Object.entries(WEAKNESS[type]) as [WeakKey, number][])
    .filter(([, m]) => m > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => SHORT_WEAK[k] ?? WEAK_LABEL[k])
    .join(' และ ');
}

/** what to bring: the horde's theme first, then the district's own infected */
export function forecastHint(f: DayForecast, signature: EnemyTypeId | null | undefined): string | null {
  const t = f.boss === 'major' ? 'TYR' : f.boss === 'mini' ? 'JUG' : (THEME_TYPE[f.theme] ?? signature ?? null);
  return t ? `${SHORT_TH[t] ?? ENEMIES[t].thaiName}แพ้${weakAgainst(t).startsWith('SMG') ? ' ' : ''}${weakAgainst(t)}` : null;
}
export const SHORT_TH: Record<EnemyTypeId, string> = {
  SHAM: 'ตัวเดินช้า',
  RUN: 'นักวิ่ง',
  RIOT: 'ตัวถือโล่',
  SPIT: 'ตัวพ่นกรด',
  BOMB: 'ตัวระเบิด',
  ARMR: 'ตัวเกล็ดหนา',
  BROOD: 'แม่พันธุ์',
  SPAWN: 'ตัวเด็ก',
  RRUN: 'ตัวโล่วิ่ง',
  COLD: 'ตัวเย็น',
  JUG: 'Juggernaut ',
  TYR: 'Tyrant ',
};
