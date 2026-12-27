import { metaRepairDiscountPct } from '../game/meta';
// ============================================================================
// OVERWATCH // THERMAL-9 — SPEC v2 PART B BALANCE CONFIGURATION
// Single source of truth for all combat, squad, enemy, wave, and economy math.
// ============================================================================

export type WeaponCategory = 'HANDGUN' | 'SMG' | 'AR' | 'SHOTGUN' | 'SNIPER' | 'LMG' | 'LAUNCHER';
export type SoldierClassId = 'RECRUIT' | 'RIFLEMAN' | 'MARKSMAN' | 'GUNNER' | 'BREACHER' | 'ENGINEER' | 'DEMO' | 'MEDIC';
export type EnemyTypeId = 'SHAM' | 'RUN' | 'RIOT' | 'SPIT' | 'BOMB' | 'ARMR' | 'BROOD' | 'SPAWN' | 'RRUN' | 'COLD' | 'JUG' | 'TYR';
export type WeaponRarity = 'standard' | 'milspec' | 'custom' | 'tier1' | 'proto';
export type OpticMode = 'whot' | 'bhot' | 'nvg' | 'cctv';
export type QualityMode = 'HIGH' | 'LOW';
export type FovMode = 'WFOV' | 'NFOV';
export type TargetPriority = 'CLOSEST' | 'STRONGEST' | 'FASTEST';

export const CAPS = {
  HIT_MIN: 5,
  HIT_MAX: 95,
  RPM_BONUS_MAX_PCT: 60,
  PEN_MAX: 100,
  CRIT_MAX_PCT: 50,
  RANGE_BONUS_MAX_PCT: 40,
  ARMOR_FACTOR_MIN: 0.15,
  BASE_CRIT_PCT: 5,
  CRIT_MULT: 2.5,
  OVER_RANGE_PENALTY_PP_PER_M: 1.5,
  /** guns stop at their own effective range: optics and long guns are what reaches further */
  MAX_OVER_RANGE_MULT: 1,
  MAX_SQUAD_SIZE: 8, // hard ceiling; the Barracks level sets the real cap (round 16)
  MAX_PERKS: 3,
  MAX_DOCTRINES: 5,
  MAX_MK: 3,
} as const;

export interface RankDef {
  level: number;
  code: string;
  title: string;
  xpCumulative: number;
  rpmBonusPct: number;
  accPp: number;
  rangeBonusPct: number;
  promoCost: number;
  /** green hands are slow on the magazine; at LT the gun reloads at its own speed */
  reloadModPct: number;
}

export const RANKS: readonly RankDef[] = [
  { level: 1, code: 'PVT', title: 'พลทหาร (Recruit)', xpCumulative: 0, rpmBonusPct: 0, accPp: 0, rangeBonusPct: 0, promoCost: 0, reloadModPct: 20 },
  { level: 2, code: 'PFC', title: 'พลทหารชั้นหนึ่ง', xpCumulative: 90, rpmBonusPct: 3, accPp: 5, rangeBonusPct: 3, promoCost: 80, reloadModPct: 16 },
  { level: 3, code: 'CPL', title: 'สิบโท', xpCumulative: 240, rpmBonusPct: 6, accPp: 9, rangeBonusPct: 6, promoCost: 140, reloadModPct: 12 },
  { level: 4, code: 'SGT', title: 'สิบเอก', xpCumulative: 480, rpmBonusPct: 9, accPp: 13, rangeBonusPct: 9, promoCost: 220, reloadModPct: 8 },
  { level: 5, code: 'SSG', title: 'จ่าสิบเอก', xpCumulative: 840, rpmBonusPct: 12, accPp: 16, rangeBonusPct: 12, promoCost: 320, reloadModPct: 4 },
  { level: 6, code: 'LT', title: 'ร้อยโท', xpCumulative: 1350, rpmBonusPct: 15, accPp: 19, rangeBonusPct: 15, promoCost: 450, reloadModPct: 0 },
  { level: 7, code: 'CPT', title: 'ร้อยเอก', xpCumulative: 2050, rpmBonusPct: 18, accPp: 22, rangeBonusPct: 18, promoCost: 600, reloadModPct: 0 },
];

export const RANK_RULES = {
  SHARED_WAVE_XP_RATIO: 0.30,
  PROMO_XP_GATE_RATIO: 0.50,
  PERK_UNLOCK_LEVELS: [3, 5, 7] as readonly number[], // CPL, SSG, CPT
} as const;

export interface SoldierClassDef {
  id: SoldierClassId;
  shortTag: string;
  name: string;
  thaiName: string;
  proficient: readonly WeaponCategory[];
  rpmBonusPct: number;
  accPp: number;
  rangeBonusPct: number;
  critPct: number;
  penBonus: number;
  reloadModPct: number;
  runnerSlowPct: number;
  desc: string;
}

export const CLASSES: Record<SoldierClassId, SoldierClassDef> = {
  RECRUIT: {
    id: 'RECRUIT',
    shortTag: 'RCT',
    name: 'Recruit',
    thaiName: 'ทหารใหม่ (ยังไม่แยกสาย)',
    proficient: [],
    rpmBonusPct: 0,
    accPp: 0,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 0,
    reloadModPct: 0,
    runnerSlowPct: 0,
    desc: 'กำลังพลพื้นฐาน ไม่ติดโทษปืนนอกสาย รอเลื่อนยศ PFC เพื่อแยกสายอาชีพ',
  },
  RIFLEMAN: {
    id: 'RIFLEMAN',
    shortTag: 'RFL',
    name: 'Rifleman',
    thaiName: 'พลปืนเล็กจู่โจม',
    proficient: ['AR', 'SMG'],
    rpmBonusPct: 10,
    accPp: 6,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 0,
    reloadModPct: -15,
    runnerSlowPct: 0,
    desc: 'ถนัด AR & SMG (+10% RPM, +6 HIT, Reload -15%)',
  },
  MARKSMAN: {
    id: 'MARKSMAN',
    shortTag: 'MRK',
    name: 'Marksman',
    thaiName: 'พลซุ่มยิง / ชี้เป้า',
    proficient: ['SNIPER', 'AR'],
    rpmBonusPct: 0,
    accPp: 10,
    rangeBonusPct: 15,
    critPct: 15,
    penBonus: 0,
    reloadModPct: 0,
    runnerSlowPct: 0,
    desc: 'ถนัด DMR/Sniper & AR (+10 HIT, Range +15%, Crit +15%)',
  },
  GUNNER: {
    id: 'GUNNER',
    shortTag: 'MG',
    name: 'Machine Gunner',
    thaiName: 'พลปืนกลหนัก/เบา',
    proficient: ['LMG', 'LAUNCHER'],
    rpmBonusPct: 15,
    accPp: 8,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 0,
    reloadModPct: -20,
    runnerSlowPct: 15,
    desc: 'ถนัด LMG/HMG (+15% RPM, +8 HIT, Reload -20%, กด Runner ช้าลง 15%)',
  },
  BREACHER: {
    id: 'BREACHER',
    shortTag: 'CQB',
    name: 'Breacher',
    thaiName: 'หน่วยจู่โจมระยะประชิด',
    proficient: ['SHOTGUN', 'SMG', 'HANDGUN'],
    rpmBonusPct: 12,
    accPp: 6,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 20,
    reloadModPct: -10,
    runnerSlowPct: 0,
    desc: 'ถนัด Shotgun, SMG & Handgun (+12% RPM, +6 HIT, PEN +20, Reload -10%)',
  },
  // ---- Round 16 specialists: retrained from a veteran (SSG+) after wave 10
  ENGINEER: {
    id: 'ENGINEER',
    shortTag: 'ENG',
    name: 'Combat Engineer',
    thaiName: 'ช่างสร้างป้อม (จาก Machine Gunner)',
    proficient: ['LMG', 'AR'],
    rpmBonusPct: 8,
    accPp: 6,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 10,
    reloadModPct: -15,
    runnerSlowPct: 10,
    desc: 'สร้างป้อมปืนอัตโนมัติได้ (2-5 วันต่อป้อม) · ถนัด LMG & AR',
  },
  DEMO: {
    id: 'DEMO',
    shortTag: 'DEMO',
    name: 'Bomb Planter',
    thaiName: 'ผู้วางระเบิด (จาก Breacher)',
    proficient: ['HANDGUN', 'SMG'],
    rpmBonusPct: 6,
    accPp: 4,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 10,
    reloadModPct: -10,
    runnerSlowPct: 0,
    desc: 'วางกับระเบิดบนสนาม 3 ระดับ · ใช้ได้แค่ Pistol & SMG',
  },
  MEDIC: {
    id: 'MEDIC',
    shortTag: 'MED',
    name: 'Combat Medic',
    thaiName: 'หน่วยแพทย์สนาม (จาก Rifleman)',
    proficient: ['AR', 'SMG', 'HANDGUN'],
    rpmBonusPct: 4,
    accPp: 4,
    rangeBonusPct: 0,
    critPct: 0,
    penBonus: 0,
    reloadModPct: -10,
    runnerSlowPct: 0,
    desc: 'วิ่งไปทำแผลให้เพื่อนเองในภารกิจ ไม่เปลือง medkit · ถนัด AR, SMG & Pistol แต่ยิงเบากว่า Rifleman',
  },
};

/** Specialist → the class it is retrained from */
export const SPECIALIST_FROM: Partial<Record<SoldierClassId, SoldierClassId>> = { ENGINEER: 'GUNNER', DEMO: 'BREACHER', MEDIC: 'RIFLEMAN' };
/** Bomb planters are nerfed: these are the only guns they can carry */
export const DEMO_ALLOWED: readonly WeaponCategory[] = ['HANDGUN', 'SMG'];

/** Per-class accent colour + insignia glyph (used on cards, portraits, roster, field tags) */
export const CLASS_STYLE: Record<SoldierClassId, { accent: string; glyph: string }> = {
  RECRUIT: { accent: '#9a9d98', glyph: 'chevron' },
  RIFLEMAN: { accent: '#7fb0e0', glyph: 'rifle' },
  MARKSMAN: { accent: '#d8c56a', glyph: 'reticle' },
  GUNNER: { accent: '#e8894a', glyph: 'belt' },
  BREACHER: { accent: '#e0605a', glyph: 'breach' },
  ENGINEER: { accent: '#5fd0b4', glyph: 'turret' },
  DEMO: { accent: '#c58cf0', glyph: 'mine' },
  MEDIC: { accent: '#8fe08a', glyph: 'cross' },
};

/** Which class a weapon family belongs to (guns are colour-coded by this in the armory) */
export const CATEGORY_CLASS: Record<WeaponCategory, SoldierClassId> = {
  AR: 'RIFLEMAN',
  SMG: 'RIFLEMAN',
  SNIPER: 'MARKSMAN',
  LMG: 'GUNNER',
  LAUNCHER: 'GUNNER',
  SHOTGUN: 'BREACHER',
  HANDGUN: 'BREACHER',
};
export const categoryColor = (c: WeaponCategory) => CLASS_STYLE[CATEGORY_CLASS[c]].accent;

export type ClassSkillId =
  | 'adaptable'
  | 'runner_hunter'
  | 'combat_reload'
  | 'volley_lead'
  | 'priority_target'
  | 'ap_rounds'
  | 'one_shot'
  | 'beaten_zone'
  | 'suppression'
  | 'belt_feed'
  | 'wire_defender'
  | 'stopping_power'
  | 'last_stand'
  // round 16 additions
  | 'mag_discipline'
  | 'close_support'
  | 'adrenaline'
  | 'spotter'
  | 'headhunter'
  | 'overwatch'
  | 'hot_barrel'
  | 'ammo_bearer'
  | 'tracer_storm'
  | 'scavenger'
  | 'breach_bang'
  | 'second_wind'
  | 'field_repair'
  | 'overclock'
  | 'rapid_build'
  | 'shaped_charge'
  | 'chain_reaction'
  | 'extra_charges'
  | 'field_medic'
  | 'aid_station'
  | 'decon'
  | 'stabilize';

export interface ClassSkillDef {
  id: ClassSkillId;
  cls: SoldierClassId;
  name: string;
  th: string;
  /** Operator level needed (2 = on promotion, 4 = SGT, 6 = LT) */
  level: number;
}

/** Innate, automatic class specialisations — unlocked by rank, no slots, no cost */
export const CLASS_SKILLS: readonly ClassSkillDef[] = [
  { id: 'adaptable', cls: 'RECRUIT', name: 'ADAPTABLE', th: 'ใช้ปืนทุกชนิดได้โดยไม่ติดโทษนอกสาย', level: 1 },
  { id: 'runner_hunter', cls: 'RIFLEMAN', name: 'RUNNER HUNTER', th: 'ดาเมจ +25% ใส่ Runner และ Bloater', level: 2 },
  { id: 'combat_reload', cls: 'RIFLEMAN', name: 'COMBAT RELOAD', th: 'เปลี่ยนแม็กเองเมื่อว่างเป้าและกระสุนเหลือ < 50%', level: 4 },
  { id: 'volley_lead', cls: 'RIFLEMAN', name: 'FIRE TEAM LEAD', th: 'ทั้งหมู่ HIT +3 ต่อ Rifleman ยศ LT+ หนึ่งนาย', level: 6 },
  { id: 'priority_target', cls: 'MARKSMAN', name: 'PRIORITY TARGET', th: 'เลือกยิง Bloater / Spitter / Plated ก่อนเสมอ', level: 2 },
  { id: 'ap_rounds', cls: 'MARKSMAN', name: 'AP HANDLOADS', th: 'PEN +20 (เจาะเกราะ Plated ได้ด้วย DMR)', level: 4 },
  { id: 'one_shot', cls: 'MARKSMAN', name: 'ONE SHOT', th: 'คริติคอลสังหารทันทีกับศัตรูที่ไม่ใช่บอส', level: 6 },
  { id: 'suppression', cls: 'GUNNER', name: 'SUPPRESSION', th: 'กระสุนกด Runner ให้ช้าลง', level: 2 },
  { id: 'beaten_zone', cls: 'GUNNER', name: 'BEATEN ZONE', th: '35% กระสุนทะลุไปโดนตัวที่อยู่ข้างหลัง', level: 4 },
  { id: 'belt_feed', cls: 'GUNNER', name: 'BELT FEED', th: 'ยิงต่อเนื่อง 3 วิ → RPM +20%', level: 6 },
  { id: 'wire_defender', cls: 'BREACHER', name: 'WIRE DEFENDER', th: 'ดาเมจ +40% กับเป้าในระยะ 14 ม.', level: 2 },
  { id: 'stopping_power', cls: 'BREACHER', name: 'STOPPING POWER', th: 'กระสุนทำให้เป้าเซ (ช้าลง 1 วิ) ในระยะ 16 ม.', level: 4 },
  { id: 'last_stand', cls: 'BREACHER', name: 'LAST STAND', th: 'FOB < 35% → RPM +25% และรีโหลดเร็วขึ้น 30%', level: 6 },
  // ---- round 16: three more per class (CPL / SSG / CPT), each class plays differently
  { id: 'mag_discipline', cls: 'RIFLEMAN', name: 'MAG DISCIPLINE', th: '25% ของนัดที่ยิงไม่เสียกระสุน', level: 3 },
  { id: 'close_support', cls: 'RIFLEMAN', name: 'CLOSE SUPPORT', th: 'ดาเมจ +20% ใส่ศัตรูที่เข้ามาใกล้แนวทหารไม่เกิน 25 ม.', level: 5 },
  { id: 'adrenaline', cls: 'RIFLEMAN', name: 'ADRENALINE', th: 'ทุกการฆ่า RPM +2% สะสมถึง +20% (รีเซ็ตทุกวัน)', level: 7 },
  { id: 'spotter', cls: 'MARKSMAN', name: 'SPOTTER', th: 'เป้าที่ยิงโดนถูกมาร์ก ทั้งหมู่ทำดาเมจเพิ่ม 3 วิ', level: 3 },
  { id: 'headhunter', cls: 'MARKSMAN', name: 'HEADHUNTER', th: 'ดาเมจ +35% ใส่มินิบอสและบอส', level: 5 },
  { id: 'overwatch', cls: 'MARKSMAN', name: 'OVERWATCH', th: 'โอกาสคริติคอล +20%', level: 7 },
  { id: 'hot_barrel', cls: 'GUNNER', name: 'HOT BARREL', th: 'ยิงต่อเนื่อง ดาเมจเพิ่ม 1%/วิ สูงสุด +15%', level: 3 },
  { id: 'ammo_bearer', cls: 'GUNNER', name: 'AMMO BEARER', th: 'แบกสายกระสุนเอง รีโหลดไม่กินแม็กจากคลัง', level: 5 },
  { id: 'tracer_storm', cls: 'GUNNER', name: 'TRACER STORM', th: 'กระสุนทำให้ Shambler / Runner เซช้าลง', level: 7 },
  { id: 'scavenger', cls: 'BREACHER', name: 'SCAVENGER', th: 'ฆ่าในระยะ 14 ม. เก็บกระสุนคืนคลัง', level: 3 },
  { id: 'breach_bang', cls: 'BREACHER', name: 'BREACH & BANG', th: 'ยิงโดนในระยะ 10 ม. มีโอกาส 20% ทำให้เป้ามึนหยุดนิ่ง', level: 5 },
  { id: 'second_wind', cls: 'BREACHER', name: 'SECOND WIND', th: 'Side op: เลือดต่ำกว่า 30% ฟื้น 40 HP ทันที (ครั้งเดียว)', level: 7 },
  { id: 'field_repair', cls: 'ENGINEER', name: 'FIELD REPAIR', th: 'จบวันซ่อม FOB ให้ฟรี +60 HP', level: 5 },
  { id: 'overclock', cls: 'ENGINEER', name: 'OVERCLOCK', th: 'ป้อมปืนทั้งหมดยิงเร็วขึ้น 25%', level: 6 },
  { id: 'rapid_build', cls: 'ENGINEER', name: 'RAPID BUILD', th: 'สร้างป้อมเสร็จเร็วขึ้น 1 วัน', level: 7 },
  { id: 'shaped_charge', cls: 'DEMO', name: 'SHAPED CHARGE', th: 'กับระเบิดแรงขึ้น 30%', level: 5 },
  { id: 'chain_reaction', cls: 'DEMO', name: 'CHAIN REACTION', th: 'ตัวที่รอดจากแรงระเบิดมึนหยุดนิ่ง 1.5 วิ', level: 6 },
  { id: 'extra_charges', cls: 'DEMO', name: 'EXTRA CHARGES', th: 'วางกับระเบิดได้เพิ่มอีก 2 ลูก', level: 7 },
  { id: 'field_medic', cls: 'MEDIC', name: 'FIELD MEDIC', th: 'ในภารกิจ วิ่งไปทำแผลให้เพื่อนที่เลือดต่ำเอง +45 HP ได้ 4 ครั้งต่อภารกิจ', level: 4 },
  { id: 'aid_station', cls: 'MEDIC', name: 'AID STATION', th: 'จบภารกิจ รักษาคนบาดเจ็บฟรี 1 นาย ไม่ต้องพัก (medic เฝ้าฐานก็ได้)', level: 5 },
  { id: 'decon', cls: 'MEDIC', name: 'DECON', th: 'พิษกรดบนตัวทหารทั้งหมู่หายเร็วขึ้น 2 เท่า', level: 6 },
  { id: 'stabilize', cls: 'MEDIC', name: 'STABILIZE', th: 'เพื่อนคนแรกที่กำลังจะตายในภารกิจรอดที่ 20 HP (ครั้งเดียวต่อภารกิจ)', level: 7 },
];

export function classSkillsFor(cls: SoldierClassId): ClassSkillDef[] {
  return CLASS_SKILLS.filter((s) => s.cls === cls);
}

export function hasClassSkill(op: { unitClass: SoldierClassId; level: number }, id: ClassSkillId): boolean {
  const s = CLASS_SKILLS.find((k) => k.id === id);
  return !!s && s.cls === op.unitClass && op.level >= s.level;
}

export const OFF_CLASS_PENALTY = {
  accPp: -15,
  reloadModPct: 25,
} as const;

export type SoldierPerkId = 'deadeye' | 'trigger_discipline' | 'vulnerability_scan' | 'sleight_of_hand';

export interface SoldierPerkDef {
  id: SoldierPerkId;
  name: string;
  thaiName: string;
  desc: string;
  critPct?: number;
  burstPauseModPct?: number;
  vulnerabilityDmgPct?: number;
  vulnerabilityDuration?: number;
  reloadModPct?: number;
}

export const SOLDIER_PERKS: readonly SoldierPerkDef[] = [
  {
    id: 'deadeye',
    name: 'DEADEYE',
    thaiName: 'ตาเหยี่ยว',
    desc: 'โอกาสยิงเข้าจุดตาย (Headshot Crit) +8%',
    critPct: 8,
  },
  {
    id: 'trigger_discipline',
    name: 'TRIGGER DISCIPLINE',
    thaiName: 'คุมจังหวะไกปืน',
    desc: 'ลดช่วงพักระหว่างชุดกระสุน (Burst Pause) -25%',
    burstPauseModPct: -25,
  },
  {
    id: 'vulnerability_scan',
    name: 'VULNERABILITY SCAN',
    thaiName: 'ชี้จุดอ่อนเป้าหมาย',
    desc: 'ศัตรูที่ยิงโดนจะรับความเสียหายจากทุกนาย +8% นาน 3 วิ',
    vulnerabilityDmgPct: 8,
    vulnerabilityDuration: 3.0,
  },
  {
    id: 'sleight_of_hand',
    name: 'SLEIGHT OF HAND',
    thaiName: 'เปลี่ยนซองสายฟ้า',
    desc: 'ลดเวลาบรรจุกระสุน (Reload Time) -20%',
    reloadModPct: -20,
  },
];

export interface WeaponDef {
  id: string;
  name: string;
  category: WeaponCategory;
  caliber: string;
  rarity: WeaponRarity;
  dmg: number;
  pellets: number;
  rpm: number;
  burst: number;
  pause: number;
  mag: number;
  reload: number;
  acc: number;
  pen: number;
  range: number;
  cost: number;
  unlockWave: number;
  isStarter?: boolean;
  isEmplacement?: boolean;
  /** Explosive round: blast radius in metres (launchers) */
  splash?: number;
  /** the last round in the cylinder / magazine hits this many times harder */
  lastRoundMult?: number;
  /** one soldier knows this gun better than anyone */
  bond?: { callsign: string; reloadModPct: number };
  /** Never sold: only recovered from mini-bosses, bosses and side ops */
  lootOnly?: boolean;
  spreadRad: number;
  desc: string;
}

export const WEAPONS: readonly WeaponDef[] = [
  { id: 'G19', name: 'Glock 19 Gen5 MOS', category: 'HANDGUN', caliber: '9x19mm', rarity: 'standard', dmg: 24, pellets: 1, rpm: 420, burst: 2, pause: 0.35, mag: 15, reload: 1.6, acc: 62, pen: 10, range: 25, cost: 70, unlockWave: 1, isStarter: true, spreadRad: 0.042, desc: 'ปืนพกมาตรฐานประจำหน่วย คล่องตัว รีโหลดเร็ว' },
  { id: 'M9A4', name: 'Beretta M9A4 Tactical', category: 'HANDGUN', caliber: '9x19mm +P', rarity: 'milspec', dmg: 27, pellets: 1, rpm: 380, burst: 2, pause: 0.35, mag: 18, reload: 1.7, acc: 64, pen: 12, range: 27, cost: 90, unlockWave: 1, isStarter: true, spreadRad: 0.036, desc: 'ปืนพกยุทธวิธีรางติดศูนย์เล็ง แม่นยำและจุลูกมากขึ้น' },
  { id: 'MP5', name: 'HK MP5A5', category: 'SMG', caliber: '9x19mm NATO', rarity: 'milspec', dmg: 38, pellets: 1, rpm: 800, burst: 3, pause: 0.30, mag: 30, reload: 2.2, acc: 60, pen: 30, range: 36, cost: 220, unlockWave: 1, spreadRad: 0.038, desc: 'ปืนกลมือ Roller-Delayed คุมแรงดีดเป็นชุดได้ดีเยี่ยม' },
  { id: 'VEC', name: 'KRISS Vector .45 ACP', category: 'SMG', caliber: '.45 ACP', rarity: 'custom', dmg: 44, pellets: 1, rpm: 1100, burst: 4, pause: 0.35, mag: 25, reload: 2.0, acc: 54, pen: 30, range: 33, cost: 700, unlockWave: 4, spreadRad: 0.052, desc: 'อัตราการยิง 1,100 นัด/นาที สกัด Runner ระยะประชิด' },
  { id: 'M4', name: 'Colt M4A1 Block II', category: 'AR', caliber: '5.56x45mm', rarity: 'milspec', dmg: 44, pellets: 1, rpm: 720, burst: 3, pause: 0.45, mag: 30, reload: 2.4, acc: 58, pen: 40, range: 45, cost: 450, unlockWave: 1, spreadRad: 0.028, desc: 'ไรเฟิลจู่โจมหลักหน่วยปฏิบัติการพิเศษ สมดุลทุกสถานการณ์' },
  { id: 'AK74', name: 'AK-74M Zenitco', category: 'AR', caliber: '5.45x39mm', rarity: 'custom', dmg: 46, pellets: 1, rpm: 650, burst: 3, pause: 0.45, mag: 30, reload: 2.6, acc: 55, pen: 45, range: 45, cost: 600, unlockWave: 2, spreadRad: 0.034, desc: 'ไรเฟิล AK แต่งราง Zenitco เจาะเกราะสูงกว่า M4' },
  { id: 'H416', name: 'HK416D DEVGRU', category: 'AR', caliber: '5.56mm M855A1', rarity: 'tier1', dmg: 46, pellets: 1, rpm: 780, burst: 3, pause: 0.42, mag: 30, reload: 2.3, acc: 62, pen: 42, range: 48, cost: 650, unlockWave: 6, spreadRad: 0.022, desc: 'ลูกสูบแก๊สช่วงสั้น ยิงแม่นและเร็วกว่าไรเฟิลทั่วไป' },
  { id: 'SPEAR', name: 'SIG MCX Spear XM7', category: 'AR', caliber: '6.8x51mm Fury', rarity: 'proto', dmg: 68, pellets: 1, rpm: 600, burst: 2, pause: 0.45, mag: 20, reload: 2.7, acc: 60, pen: 65, range: 60, cost: 1100, unlockWave: 11, spreadRad: 0.020, desc: 'ไรเฟิลแรงดันสูง 6.8mm เจาะเกราะ SWAT และบอสได้ดีเยี่ยม' },
  { id: 'M870', name: 'Remington M870 MCS', category: 'SHOTGUN', caliber: '12G 00 Buck', rarity: 'milspec', dmg: 34, pellets: 8, rpm: 70, burst: 1, pause: 0.0, mag: 7, reload: 3.5, acc: 58, pen: 22, range: 24, cost: 260, unlockWave: 2, spreadRad: 0.135, desc: 'ลูกซองปั๊ม 8 เม็ด กวาดฝูงหน้าลวดหนามในระยะประชิด' },
  { id: 'BEN', name: 'Benelli M4 Super 90', category: 'SHOTGUN', caliber: '12G Magnum', rarity: 'tier1', dmg: 27, pellets: 8, rpm: 220, burst: 1, pause: 0.10, mag: 7, reload: 3.2, acc: 56, pen: 26, range: 26, cost: 600, unlockWave: 6, spreadRad: 0.125, desc: 'ลูกซองกึ่งอัตโนมัติระบบแก๊ส ยิงซ้ำเร็วแรงระดับ Tier-1' },
  { id: 'SR25', name: 'KAC SR-25 ECC', category: 'SNIPER', caliber: '7.62x51mm', rarity: 'custom', dmg: 110, pellets: 1, rpm: 180, burst: 1, pause: 0.35, mag: 20, reload: 2.8, acc: 68, pen: 60, range: 75, cost: 1000, unlockWave: 3, spreadRad: 0.012, desc: 'ไรเฟิล DMR ระยะกลาง-ไกล เจาะเกราะ SWAT ได้ดีมาก' },
  { id: 'M82', name: 'Barrett M82A1 .50', category: 'SNIPER', caliber: '.50 BMG APIT', rarity: 'proto', dmg: 420, pellets: 1, rpm: 60, burst: 1, pause: 0.60, mag: 10, reload: 3.8, acc: 64, pen: 95, range: 110, cost: 1400, unlockWave: 9, spreadRad: 0.008, desc: 'ไรเฟิลต่อต้านยุทโธปกรณ์ .50 BMG พิชิตบอสตั้งแต่ปากทาง' },
  { id: 'M249', name: 'FN M249 SAW Para', category: 'LMG', caliber: '5.56mm Belt', rarity: 'custom', dmg: 40, pellets: 1, rpm: 800, burst: 6, pause: 0.55, mag: 100, reload: 6.0, acc: 48, pen: 38, range: 50, cost: 1200, unlockWave: 4, spreadRad: 0.058, desc: 'ปืนกลเบาบรรจุ 100 นัด ยิงชุดยาวกดดันฝูงซอมบี้' },
  { id: 'RPK', name: 'RPK-74M Squad LMG', category: 'LMG', caliber: '5.45x39mm', rarity: 'milspec', dmg: 38, pellets: 1, rpm: 600, burst: 5, pause: 0.5, mag: 45, reload: 3.6, acc: 50, pen: 40, range: 48, cost: 400, unlockWave: 2, spreadRad: 0.05, desc: 'ปืนกลเบาราคาประหยัด แม็กยาว 45 นัด รีโหลดเร็วกว่าปืนกลสายพาน ใช้ได้ตั้งแต่วันแรก' },
  { id: 'PKM', name: 'PKM Pecheneg 7.62', category: 'LMG', caliber: '7.62x54mmR', rarity: 'tier1', dmg: 54, pellets: 1, rpm: 650, burst: 5, pause: 0.55, mag: 100, reload: 6.5, acc: 46, pen: 55, range: 55, cost: 1000, unlockWave: 7, spreadRad: 0.055, desc: 'ปืนกลขนาดหนัก 7.62mm แรงปะทะและเจาะเกราะสูง' },
  { id: 'M2', name: 'Browning M2HB .50', category: 'LMG', caliber: '.50 BMG M33', rarity: 'proto', dmg: 130, pellets: 1, rpm: 500, burst: 5, pause: 0.70, mag: 100, reload: 9.0, acc: 42, pen: 90, range: 80, cost: 2200, unlockWave: 12, isEmplacement: true, spreadRad: 0.048, desc: 'ปืนกลหนักติดฐานกลางบังเกอร์ (1 กระบอก, ต้องใช้ MG ยศ SGT+)' },
  // ---- Sgt. Sak's own (guns.ts): only from the market district's mission
  { id: 'SAK357', name: 'ลูกโม่ของจ่าศักดิ์', category: 'HANDGUN', caliber: '.357 Magnum', rarity: 'tier1', dmg: 110, pellets: 1, rpm: 150, burst: 1, pause: 0.12, mag: 6, reload: 3.4, acc: 66, pen: 38, range: 40, cost: 900, unlockWave: 4, lootOnly: true, lastRoundMult: 3, bond: { callsign: 'จ่าศักดิ์', reloadModPct: -25 }, spreadRad: 0.02, desc: 'ลูกโม่ 6 นัด นัดสุดท้ายแรง 3 เท่า จ่าศักดิ์ถือเองรีโหลดเร็วขึ้น 25%' },
  // ---- Launchers (round 14): loot-only, rare. Explosive rounds burst on impact (splash radius).
  { id: 'M79', name: 'M79 Thumper', category: 'LAUNCHER', caliber: '40x46mm HE', rarity: 'custom', dmg: 150, pellets: 1, rpm: 26, burst: 1, pause: 0.6, mag: 1, reload: 4.6, acc: 60, pen: 30, range: 55, cost: 600, unlockWave: 3, splash: 3.2, lootOnly: true, spreadRad: 0.03, desc: 'เครื่องยิงลูกระเบิด 40mm นัดเดียว ระเบิดกระจายใส่กลุ่มซอมบี้' },
  { id: 'M32', name: 'M32A1 MGL', category: 'LAUNCHER', caliber: '40x46mm HEDP', rarity: 'tier1', dmg: 140, pellets: 1, rpm: 40, burst: 1, pause: 0.9, mag: 6, reload: 12.0, acc: 58, pen: 40, range: 60, cost: 1200, unlockWave: 5, splash: 3.5, lootOnly: true, spreadRad: 0.034, desc: 'เครื่องยิงลูกโม่ 6 นัด ถล่มฝูงหนาแน่นได้ต่อเนื่อง' },
  { id: 'CG84', name: 'Carl Gustaf M4 84mm', category: 'LAUNCHER', caliber: '84mm HEAT', rarity: 'proto', dmg: 560, pellets: 1, rpm: 10, burst: 1, pause: 1.2, mag: 1, reload: 9.5, acc: 62, pen: 95, range: 90, cost: 1800, unlockWave: 8, splash: 6.0, lootOnly: true, spreadRad: 0.02, desc: 'ปืนไร้แรงสะท้อน 84mm หัวรบเจาะเกราะ ล้มบอสและตัวเกราะหนัก' },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export interface MkTierDef {
  mk: 1 | 2 | 3;
  roman: 'I' | 'II' | 'III';
  dmgBonusPct: number;
  accPp: number;
  attachmentSlots: number;
}

export const MK_TIERS: Record<1 | 2 | 3, MkTierDef> = {
  1: { mk: 1, roman: 'I', dmgBonusPct: 0, accPp: 0, attachmentSlots: 1 },
  2: { mk: 2, roman: 'II', dmgBonusPct: 12, accPp: 3, attachmentSlots: 2 },
  3: { mk: 3, roman: 'III', dmgBonusPct: 25, accPp: 6, attachmentSlots: 3 },
};

/** Physical mount points on a gun. One attachment per slot; total mounted still capped by Mk tier. */
export type AttachmentSlot = 'muzzle' | 'optic' | 'rail' | 'underbarrel' | 'magazine' | 'trigger' | 'ammo';

export const SLOT_LABELS: Record<AttachmentSlot, { en: string; th: string }> = {
  muzzle: { en: 'MUZZLE', th: 'ปากกระบอก' },
  optic: { en: 'OPTIC', th: 'กล้องเล็ง' },
  rail: { en: 'TOP RAIL / LASER', th: 'รางข้าง/เลเซอร์' },
  underbarrel: { en: 'UNDERBARREL', th: 'ใต้ลำกล้อง' },
  magazine: { en: 'MAGAZINE', th: 'แม็กกาซีน' },
  trigger: { en: 'TRIGGER GROUP', th: 'ชุดไก' },
  ammo: { en: 'AMMUNITION', th: 'กระสุน' },
};

/** Which mount points each weapon family physically has */
export const WEAPON_SLOTS: Record<WeaponCategory, readonly AttachmentSlot[]> = {
  HANDGUN: ['muzzle', 'optic', 'rail', 'trigger', 'ammo'],
  SMG: ['muzzle', 'optic', 'rail', 'underbarrel', 'trigger', 'ammo'],
  AR: ['muzzle', 'optic', 'rail', 'underbarrel', 'magazine', 'trigger', 'ammo'],
  SHOTGUN: ['optic', 'rail', 'trigger'],
  SNIPER: ['muzzle', 'optic', 'rail', 'trigger', 'ammo'],
  LMG: ['muzzle', 'optic', 'rail', 'ammo'],
  LAUNCHER: ['optic', 'rail'],
};

export interface AttachmentDef {
  id: string;
  /** Loot class: only BASIC is sold in the shop, the rest drop from infected / mini-bosses / bosses */
  tier: AttachmentTier;
  name: string;
  slot: AttachmentSlot;
  partsCost: number;
  prototypeOnly?: boolean;
  allowedCategories?: readonly WeaponCategory[];
  disallowedCategories?: readonly WeaponCategory[];
  accPp?: number;
  rangeBonusPct?: number;
  burstPauseModPct?: number;
  penBonus?: number;
  dmgModPct?: number;
  magMult?: number;
  reloadModPct?: number;
  rpmBonusPct?: number;
  rpmBonusHandgunDmrPct?: number;
  suppressed?: boolean;
  irDesignatorBonusPp?: number;
  statText: string;
  tradeoffText: string;
}

export const ATTACHMENTS: readonly AttachmentDef[] = [
  {
    id: 'lpvo', tier: 'spec',
    name: 'Vortex Razor LPVO',
    slot: 'optic',
    partsCost: 3,
    allowedCategories: ['AR', 'SNIPER'],
    accPp: 8,
    rangeBonusPct: 15,
    burstPauseModPct: 10,
    statText: 'HIT +8, Range +15%',
    tradeoffText: 'AR/DMR เท่านั้น · Burst Pause +10%',
  },
  {
    id: 'tungsten_ap', tier: 'spec',
    name: 'Tungsten AP Rounds',
    slot: 'ammo',
    partsCost: 4,
    disallowedCategories: ['SHOTGUN'],
    penBonus: 25,
    dmgModPct: -8,
    statText: 'PEN +25',
    tradeoffText: 'DMG -8% · ห้ามใช้กับ Shotgun',
  },
  {
    id: 'surefire_60', tier: 'spec',
    name: 'SureFire 60-Rd Mag',
    slot: 'magazine',
    partsCost: 3,
    allowedCategories: ['AR'],
    magMult: 2,
    reloadModPct: 35,
    accPp: -3,
    statText: 'Mag ×2',
    tradeoffText: 'AR เท่านั้น · Reload +35%, HIT -3',
  },
  {
    id: 'socom_rc2', tier: 'spec',
    name: 'SOCOM RC2 Suppressor',
    slot: 'muzzle',
    partsCost: 3,
    accPp: 3,
    dmgModPct: -5,
    suppressed: true,
    statText: 'HIT +3 · ซ่อนแสงปากกระบอก · Spitter ไม่เล็ง',
    tradeoffText: 'DMG -5%',
  },
  {
    id: 'geissele', tier: 'tactical',
    name: 'Geissele Match Trigger',
    slot: 'trigger',
    partsCost: 2,
    rpmBonusPct: 10,
    rpmBonusHandgunDmrPct: 20,
    statText: 'RPM +10% (Handgun/DMR +20%)',
    tradeoffText: 'ไม่มีข้อเสีย',
  },
  {
    id: 'peq15', tier: 'tactical',
    name: 'AN/PEQ-15 IR Laser',
    slot: 'rail',
    partsCost: 2,
    irDesignatorBonusPp: 12,
    statText: 'HIT +12 ต่อเป้าที่ IR Designator ชี้',
    tradeoffText: 'เห็นลำแสงเฉพาะโหมด NVG',
  },
  {
    id: 't2_reddot', tier: 'basic',
    name: 'Aimpoint T-2 Red Dot',
    slot: 'optic',
    partsCost: 2,
    disallowedCategories: ['SNIPER'],
    accPp: 5,
    burstPauseModPct: -5,
    statText: 'HIT +5, Burst Pause -5%',
    tradeoffText: 'ไม่ใช้กับ Sniper · ระยะไม่เพิ่ม',
  },
  {
    id: 'vfg', tier: 'basic',
    name: 'BCM Vertical Foregrip',
    slot: 'underbarrel',
    partsCost: 2,
    allowedCategories: ['AR', 'SMG'],
    accPp: 4,
    reloadModPct: 5,
    statText: 'HIT +4 (คุมแรงถีบ)',
    tradeoffText: 'AR/SMG เท่านั้น · Reload +5%',
  },
  // ---- BASIC (FOB shop) ---------------------------------------------------------------------
  {
    id: 'a2_comp', tier: 'basic',
    name: 'A2 Birdcage Flash Hider',
    slot: 'muzzle',
    partsCost: 1,
    accPp: 2,
    statText: 'HIT +2',
    tradeoffText: 'ไม่มีข้อเสีย · ไม่เก็บเสียง',
  },
  {
    id: 'm600', tier: 'basic',
    name: 'SureFire M600 Weapon Light',
    slot: 'rail',
    partsCost: 1,
    accPp: 3,
    statText: 'HIT +3 (ส่องเป้าระยะใกล้)',
    tradeoffText: 'ไม่มีข้อเสีย',
  },
  {
    id: 'pmag40', tier: 'basic',
    name: 'Magpul PMAG 40',
    slot: 'magazine',
    partsCost: 2,
    allowedCategories: ['AR'],
    magMult: 1.33,
    reloadModPct: 10,
    statText: 'Mag ×1.33',
    tradeoffText: 'AR เท่านั้น · Reload +10%',
  },
  {
    id: 'm855', tier: 'basic',
    name: 'M855 Green Tip Ball',
    slot: 'ammo',
    partsCost: 2,
    disallowedCategories: ['SHOTGUN'],
    penBonus: 8,
    statText: 'PEN +8',
    tradeoffText: 'ห้ามใช้กับ Shotgun',
  },
  {
    id: 'polish_trig', tier: 'basic',
    name: 'Polished Stock Trigger',
    slot: 'trigger',
    partsCost: 1,
    rpmBonusPct: 5,
    statText: 'RPM +5%',
    tradeoffText: 'ไม่มีข้อเสีย',
  },
  // ---- TACTICAL (infected drop) --------------------------------------------------------------
  {
    id: 'eotech_exps3', tier: 'tactical',
    name: 'EOTech EXPS3 Holographic',
    slot: 'optic',
    partsCost: 0,
    disallowedCategories: ['SNIPER'],
    accPp: 7,
    burstPauseModPct: -6,
    statText: 'HIT +7, Burst Pause -6%',
    tradeoffText: 'ไม่ใช้กับ Sniper',
  },
  {
    id: 'warcomp', tier: 'tactical',
    name: 'SureFire WarComp',
    slot: 'muzzle',
    partsCost: 0,
    accPp: 4,
    penBonus: 4,
    statText: 'HIT +4, PEN +4',
    tradeoffText: 'ไม่เก็บเสียง',
  },
  // ---- ELITE (mini-boss / boss) ---------------------------------------------------------------
  {
    id: 'g33_combo', tier: 'elite',
    name: 'EOTech EXPS3 + G33 Magnifier',
    slot: 'optic',
    partsCost: 0,
    accPp: 10,
    rangeBonusPct: 12,
    statText: 'HIT +10, Range +12%',
    tradeoffText: 'ไม่มีข้อเสีย',
  },
  {
    id: 'hyperion', tier: 'elite',
    name: 'CGS Hyperion Suppressor',
    slot: 'muzzle',
    partsCost: 0,
    accPp: 5,
    suppressed: true,
    statText: 'HIT +5 · เก็บเสียง · Spitter ไม่เล็ง',
    tradeoffText: 'ไม่ลดดาเมจ',
  },
  {
    id: 'mk318', tier: 'elite',
    name: 'Mk318 Mod 1 SOST',
    slot: 'ammo',
    partsCost: 0,
    disallowedCategories: ['SHOTGUN'],
    penBonus: 20,
    dmgModPct: 6,
    statText: 'PEN +20, DMG +6%',
    tradeoffText: 'ห้ามใช้กับ Shotgun',
  },
  // ---- PROTOTYPE (boss) -------------------------------------------------------------------------
  {
    id: 'xm157', tier: 'proto',
    name: 'XM157 Fire Control Optic',
    slot: 'optic',
    partsCost: 0,
    prototypeOnly: true,
    accPp: 15,
    rangeBonusPct: 10,
    statText: 'PROTOTYPE · HIT +15, Range +10%',
    tradeoffText: 'ไม่มีข้อเสีย (Airdrop เท่านั้น)',
  },
];

export const ATTACHMENT_BY_ID: Record<string, AttachmentDef> = Object.fromEntries(ATTACHMENTS.map((a) => [a.id, a]));

// ---------------------------------------------------------------------------------------------
// ATTACHMENT LOOT CLASSES (round 12)
// BASIC is the only class the FOB fabricator sells. Everything above it has to be looted:
// common infected rarely drop BASIC / TACTICAL kit, specials (SWAT / spitter / bloater / plated) may
// carry SPEC-OPS gear, ELITE comes from bosses and mission rewards only. The campaign has one PROTOTYPE: the Hive
// recon's (a boss's proto roll counts as ELITE there). Aim: ~40 parts per campaign, ~5 of them ELITE.
// ---------------------------------------------------------------------------------------------
export type AttachmentTier = 'basic' | 'tactical' | 'spec' | 'elite' | 'proto';
export const ATTACHMENT_TIERS: Record<AttachmentTier, { label: string; th: string; color: string; source: string }> = {
  basic: { label: 'BASIC', th: 'พื้นฐาน', color: '#b4b4b4', source: 'FOB SHOP' },
  tactical: { label: 'TACTICAL', th: 'ยุทธวิธี', color: '#5fd07a', source: 'INFECTED DROP' },
  spec: { label: 'SPEC-OPS', th: 'หน่วยพิเศษ', color: '#4aa8ff', source: 'SPECIAL INFECTED / MINI-BOSS' },
  elite: { label: 'ELITE', th: 'ระดับสูง', color: '#b47cff', source: 'MINI-BOSS / BOSS' },
  proto: { label: 'PROTOTYPE', th: 'ต้นแบบ', color: '#f2b33d', source: 'BOSS' },
};
export const TIER_ORDER: readonly AttachmentTier[] = ['basic', 'tactical', 'spec', 'elite', 'proto'];

/** Drop chance per kill and which class it rolls (weights) */
export const LOOT_TABLES: Record<'common' | 'special' | 'miniboss' | 'boss', { chance: number; rolls: number; weights: Partial<Record<AttachmentTier, number>> }> = {
  // round 16: hordes are 2-3x bigger, so per-kill odds are much lower (Tawan: drops were too easy)
  common: { chance: 0.0012, rolls: 1, weights: { basic: 60, tactical: 40 } },
  special: { chance: 0.01, rolls: 1, weights: { tactical: 60, spec: 40 } },
  miniboss: { chance: 1, rolls: 1, weights: { spec: 75, elite: 25 } },
  boss: { chance: 1, rolls: 1, weights: { spec: 35, elite: 55, proto: 10 } },
};
export function rollLootTier(table: keyof typeof LOOT_TABLES, rnd = Math.random): AttachmentTier {
  const w = LOOT_TABLES[table].weights;
  const total = TIER_ORDER.reduce((s, t) => s + (w[t] ?? 0), 0);
  let r = rnd() * total;
  for (const t of TIER_ORDER) {
    r -= w[t] ?? 0;
    if (r < 0) return t;
  }
  return 'basic';
}
export const attachmentTier = (id: string): AttachmentTier => ATTACHMENT_BY_ID[id]?.tier ?? 'basic';
export const tierColor = (id: string) => ATTACHMENT_TIERS[attachmentTier(id)].color;
/** Salvage paid for selling a loose attachment from storage */
export const ATTACHMENT_SELL: Record<AttachmentTier, number> = { basic: 20, tactical: 45, spec: 85, elite: 150, proto: 260 };
/** or Parts for breaking it up: a duplicate always feeds the one-of-a-kind guns' upgrades */
export const ATTACHMENT_PARTS: Record<AttachmentTier, number> = { basic: 1, tactical: 1, spec: 2, elite: 4, proto: 8 };
export const attachmentPartsValue = (id: string) => ATTACHMENT_PARTS[attachmentTier(id)];
export const attachmentSellValue = (id: string) => ATTACHMENT_SELL[attachmentTier(id)];

export interface EnemyDef {
  id: EnemyTypeId;
  name: string;
  thaiName: string;
  hp: number;
  armor: number;
  rearArmor?: number;
  topExplosiveArmor?: number;
  speed: number;
  fobDps: number;
  salvage: number;
  xp: number;
  unlockWave: number;
  radius: number;
  hitPenaltyPp?: number;
  partsDropChance?: number;
  partsGuaranteed?: number;
  spitRange?: number;
  spitInterval?: number;
  spitDamage?: number;
  spitDebuffAccPp?: number;
  spitDebuffRpmPct?: number;
  spitDebuffDuration?: number;
  chargeHpPct?: number;
  chargeSpeedMult?: number;
  chargeDuration?: number;
  summonInterval?: number;
  summonCount?: number;
  armorBreakHpPct?: number;
  brokenArmor?: number;
  isMiniBoss?: boolean;
  isBoss?: boolean;
  /** Hardened plate: rounds with PEN below this ricochet (×0.12 damage). Needs AP ammo / .50 / 6.8 */
  minPen?: number;
  /** Suicide bomber: detonates at the wire (FOB damage) or when killed (splash to the horde around it) */
  blastRadius?: number;
  blastDamage?: number;
  blastFobDmg?: number;
  /** round 19: drawn with another type's rig (new types reuse the existing bodies), and scaled */
  look?: EnemyTypeId;
  lookScale?: number;
  /** round 19: on death bursts into this many of urstInto */
  burstCount?: number;
  burstInto?: EnemyTypeId;
  /** round 19: moves with the runner gait / speed escalation */
  runner?: boolean;
  /** round 19: frontal riot shield (front armor, explosives from above at topExplosiveArmor) */
  shielded?: boolean;
  desc: string;
}

export const ENEMIES: Record<EnemyTypeId, EnemyDef> = {
  SHAM: {
    id: 'SHAM',
    name: 'Shambler',
    thaiName: 'ผู้ติดเชื้อทั่วไป',
    // WWZ swarm tuning: many more bodies, each one weaker
    hp: 120,
    armor: 0,
    speed: 1.3,
    fobDps: 4,
    salvage: 4,
    xp: 3,
    unlockWave: 1,
    radius: 0.72,
    desc: 'ผู้ติดเชื้อมาตรฐาน เคลื่อนที่ช้าแต่บุกมาเป็นฝูงใหญ่',
  },
  RUN: {
    id: 'RUN',
    name: 'Feral Runner',
    thaiName: 'นักวิ่งคลั่ง',
    hp: 80,
    armor: 0,
    speed: 4.2,
    fobDps: 4,
    salvage: 5,
    xp: 4,
    unlockWave: 2,
    radius: 0.65,
    hitPenaltyPp: 10,
    desc: 'พุ่งตรงเข้าหาแนวลวดหนามด้วยความเร็วสูง ยิงโดนยาก (HIT -10)',
  },
  RIOT: {
    id: 'RIOT',
    name: 'SWAT Riot Infected',
    thaiName: 'หน่วยปราบจลาจลติดเชื้อ',
    hp: 520,
    armor: 55,
    rearArmor: 0,
    topExplosiveArmor: 25,
    speed: 1.1,
    fobDps: 10,
    salvage: 22,
    xp: 14,
    unlockWave: 4,
    radius: 0.88,
    partsDropChance: 0.25,
    desc: 'โล่กันกระสุนด้านหน้า Armor 55 · ระเบิด/A-10 จากบน Armor 25',
  },
  SPIT: {
    id: 'SPIT',
    name: 'Acidic Bio-Spitter',
    thaiName: 'ผู้พ่นกรดชีวภาพ',
    hp: 300,
    armor: 10,
    speed: 1.5,
    fobDps: 6,
    salvage: 18,
    xp: 12,
    unlockWave: 6,
    radius: 0.78,
    partsDropChance: 0.30,
    spitRange: 28,
    spitInterval: 3.0,
    spitDamage: 18,
    spitDebuffAccPp: -20,
    spitDebuffRpmPct: -30,
    spitDebuffDuration: 5.0,
    desc: 'ถุงกรดร้อนจัดบน FLIR พ่นกรดใส่พลยิงที่ไม่มี Suppressor (-20 HIT, -30% RPM)',
  },
  BOMB: {
    id: 'BOMB',
    name: 'Bloater Bomber',
    thaiName: 'ผู้ติดเชื้อระเบิดพลีชีพ',
    hp: 200,
    armor: 0,
    speed: 2.3,
    fobDps: 0,
    salvage: 14,
    xp: 9,
    unlockWave: 4,
    radius: 0.85,
    blastRadius: 4.5,
    blastDamage: 260,
    blastFobDmg: 70,
    desc: 'ร่างบวมความร้อนสูง วิ่งเข้ามาระเบิดตัวเองที่แนวลวด (-70 FOB) · ยิงตกกลางฝูง = ระเบิดเผาซอมบี้รอบตัว',
  },
  ARMR: {
    id: 'ARMR',
    name: 'Plated Infected',
    thaiName: 'ผู้ติดเชื้อเกล็ดหนา',
    hp: 650,
    armor: 60,
    speed: 1.0,
    fobDps: 12,
    salvage: 30,
    xp: 18,
    unlockWave: 7,
    radius: 0.9,
    partsDropChance: 0.35,
    minPen: 55,
    desc: 'ผิวหนังกลายเป็นเกล็ดแข็ง กระสุน PEN < 55 สะท้อน (ดาเมจ ×0.12) · ต้องใช้กระสุน AP, 7.62, 6.8 หรือ .50',
  },
  BROOD: {
    id: 'BROOD',
    name: 'Brood Mother',
    thaiName: 'แม่พันธุ์ตั้งครรภ์',
    hp: 380,
    armor: 5,
    speed: 1.05,
    fobDps: 8,
    salvage: 10,
    xp: 12,
    unlockWave: 6,
    radius: 0.86,
    look: 'BOMB',
    lookScale: 1.05,
    burstCount: 3,
    burstInto: 'SPAWN',
    desc: 'ท้องโตอืดอาด พอตายจะแตกเป็นเด็กติดเชื้อ 3 ตัวที่วิ่งเร็วมาก · ฆ่าให้ไกลแนวลวด',
  },
  SPAWN: {
    id: 'SPAWN',
    name: 'Brood Spawn',
    thaiName: 'เด็กติดเชื้อ',
    hp: 45,
    armor: 0,
    speed: 6.4,
    fobDps: 3,
    salvage: 1,
    xp: 2,
    unlockWave: 6,
    radius: 0.5,
    hitPenaltyPp: 18,
    look: 'RUN',
    lookScale: 0.62,
    runner: true,
    desc: 'ตัวเล็ก วิ่งเร็วมาก ยิงโดนยาก (HIT -18) · มาจากแม่พันธุ์ที่ตายเท่านั้น',
  },
  RRUN: {
    id: 'RRUN',
    name: 'Riot Runner',
    thaiName: 'ปราบจลาจลคลั่ง',
    hp: 360,
    armor: 45,
    rearArmor: 0,
    topExplosiveArmor: 20,
    speed: 3.5,
    fobDps: 9,
    salvage: 18,
    xp: 14,
    unlockWave: 9,
    radius: 0.82,
    hitPenaltyPp: 8,
    partsDropChance: 0.2,
    look: 'RIOT',
    lookScale: 0.98,
    runner: true,
    shielded: true,
    desc: 'ลูกผสม: โล่ปราบจลาจลด้านหน้า (Armor 45) แต่วิ่งเร็วแบบนักวิ่ง · ยิงด้านข้าง/หลัง หรือใช้ระเบิด',
  },
  // the hospital's signature: an ordinary body the thermal camera barely sees (rules in game/districts.ts)
  COLD: {
    id: 'COLD',
    name: 'Cold Infected',
    thaiName: 'ผู้ติดเชื้อตัวเย็น',
    hp: 130,
    armor: 0,
    speed: 1.7,
    fobDps: 5,
    salvage: 7,
    xp: 6,
    unlockWave: 1,
    radius: 0.7,
    look: 'SHAM',
    desc: 'ตัวเย็นเท่าพื้นถนน กล้องความร้อนแทบมองไม่เห็นจนกว่าจะเข้าใกล้หรือโดนแสงพลุ · พบในเขตโรงพยาบาล',
  },
  JUG: {
    id: 'JUG',
    name: 'Juggernaut Breacher',
    thaiName: 'จั๊กเกอร์นอตทลายแนว',
    hp: 10000,
    armor: 60,
    speed: 0.8,
    fobDps: 60,
    salvage: 300,
    xp: 150,
    unlockWave: 5,
    radius: 1.5,
    partsGuaranteed: 4,
    chargeHpPct: 0.50,
    chargeSpeedMult: 2.0,
    chargeDuration: 4.0,
    isMiniBoss: true,
    desc: 'มินิบอสหนังหนาและเกล็ดแข็ง เกราะ 60 · เลือดต่ำกว่า 50% พุ่งชาร์จความเร็ว ×2 นาน 4 วิ',
  },
  TYR: {
    id: 'TYR',
    name: 'Omega Siege Tyrant',
    thaiName: 'ไทแรนต์ทลายฐานโอเมก้า',
    hp: 56000,
    armor: 75,
    speed: 0.6,
    fobDps: 120,
    salvage: 800,
    xp: 400,
    unlockWave: 10,
    radius: 2.2,
    partsGuaranteed: 10,
    summonInterval: 20.0,
    summonCount: 6,
    armorBreakHpPct: 0.40,
    brokenArmor: 55,
    isBoss: true,
    desc: 'บอสใหญ่เรียก Shambler 6 ตัวทุก 20 วิ · เลือด <40% เกราะแตกเหลือ 55',
  },
};

// ---------------------------------------------------------------------------------------------
// Weak points (round 14). Damage multiplier by weapon class, ammo type and explosives.
// > 1 = weak to it, < 1 = resists it. Category and ammo stack (multiply). Shown in the Intel index.
// ---------------------------------------------------------------------------------------------
export type AmmoType = 'AP' | 'OTM';
export const AMMO_TYPE_OF: Record<string, AmmoType> = { tungsten_ap: 'AP', m855: 'AP', mk318: 'OTM' };
export const AMMO_LABEL: Record<AmmoType, { en: string; th: string }> = {
  AP: { en: 'AP ROUNDS', th: 'กระสุนเจาะเกราะ (Tungsten AP, M855)' },
  OTM: { en: 'OPEN-TIP', th: 'หัวเปิด/หัวแตก (Mk318)' },
};
export type WeakKey = WeaponCategory | AmmoType | 'EXPLOSIVE';
export const WEAK_LABEL: Record<WeakKey, string> = {
  HANDGUN: 'ปืนพก',
  SMG: 'ปืนกลมือ',
  AR: 'ไรเฟิล',
  SHOTGUN: 'ลูกซอง',
  SNIPER: 'ซุ่มยิง/DMR',
  LMG: 'ปืนกล',
  LAUNCHER: 'เครื่องยิงระเบิด',
  AP: 'กระสุน AP',
  OTM: 'กระสุนหัวเปิด',
  EXPLOSIVE: 'ระเบิด (ครก A-10 ระเบิดมือ ลูกระเบิด)',
};
export const WEAKNESS: Record<EnemyTypeId, Partial<Record<WeakKey, number>>> = {
  SHAM: { SHOTGUN: 1.25, OTM: 1.25, EXPLOSIVE: 1.3 },
  RUN: { SMG: 1.3, SHOTGUN: 1.2, SNIPER: 0.85, EXPLOSIVE: 1.15 },
  RIOT: { AP: 1.4, SNIPER: 1.25, SHOTGUN: 0.7, HANDGUN: 0.7, OTM: 0.8 },
  SPIT: { SNIPER: 1.35, AR: 1.15, EXPLOSIVE: 1.25, SHOTGUN: 0.85 },
  BOMB: { EXPLOSIVE: 2.0, HANDGUN: 1.2, SMG: 1.2 },
  ARMR: { AP: 1.45, LMG: 1.2, EXPLOSIVE: 1.5, SMG: 0.6, HANDGUN: 0.5, OTM: 0.7 },
  BROOD: { EXPLOSIVE: 1.6, SHOTGUN: 1.2, LMG: 1.15 },
  SPAWN: { SMG: 1.35, SHOTGUN: 1.4, LMG: 1.2, SNIPER: 0.7, EXPLOSIVE: 1.3 },
  RRUN: { AP: 1.35, EXPLOSIVE: 1.4, SHOTGUN: 0.75, HANDGUN: 0.65 },
  COLD: { SHOTGUN: 1.4, SMG: 1.2, OTM: 1.2, EXPLOSIVE: 1.2 },
  JUG: { EXPLOSIVE: 1.5, SNIPER: 1.2, AP: 1.15, SHOTGUN: 0.7, HANDGUN: 0.6 },
  TYR: { EXPLOSIVE: 1.35, AP: 1.25, SNIPER: 1.15, SMG: 0.7, HANDGUN: 0.5 },
};
export function weaknessMult(type: EnemyTypeId, cat?: WeaponCategory | null, ammo?: AmmoType | null) {
  const w = WEAKNESS[type];
  return (cat ? w[cat] ?? 1 : 1) * (ammo ? w[ammo] ?? 1 : 1);
}
export const explosiveMult = (type: EnemyTypeId) => WEAKNESS[type].EXPLOSIVE ?? 1;

export const WAVE_CONFIG = {
  CORRIDOR_LENGTH: 130,
  SPAWN_DISTANCE: 125,
  CORRIDOR_HALF_W: 13.5,
  BARRICADE_Z: 0,
  OPERATOR_Z: 1.6,
  WIRE_Z: -2.2,
  hpMult(wave: number): number {
    // round 19: steeper (wave 10 ≈ ×2.5, wave 20 ≈ ×5) so the late game keeps pushing back
    const w = Math.max(1, wave) - 1;
    return 1 + 0.1 * w + 0.0065 * w * w;
  },
  juggernautHpMult(wave: number): number {
    return 1 + 0.4 * Math.max(0, Math.floor((wave - 5) / 10));
  },
  juggernautCount(wave: number): number {
    return 1 + Math.max(0, Math.floor((wave - 5) / 20));
  },
  tyrantHpMult(wave: number): number {
    return 1 + 0.4 * Math.max(0, wave / 10 - 1);
  },
  baseEnemyCount(wave: number): number {
    const isBoss = wave % 5 === 0;
    // WWZ-style swarms: roughly 2x the old body count, capped so the sim/renderer stays smooth
    // Round 14: ~1.5x bigger hordes (Tawan wanted more pressure); income scales with kills
    const raw = Math.min(260, Math.round(30 + 11 * wave + 0.4 * wave * wave));
    // Pistol start (round 12): the first three waves are a little thinner while the squad buys its rifles
    const early = wave === 1 ? 0.8 : wave === 2 ? 0.88 : wave === 3 ? 0.95 : 1;
    return isBoss ? Math.round(raw * 0.75) : Math.round(raw * early);
  },
  spawnWindow(wave: number): number {
    return 26 + 1.8 * wave;
  },
  clearBonusSalvage(wave: number): number {
    return 60 + 20 * wave;
  },
  waveMixWeights(wave: number): Partial<Record<EnemyTypeId, number>> {
    return {
      SHAM: 1.0,
      RUN: wave >= 2 ? Math.min(0.45, 0.18 + 0.025 * wave) : 0,
      RIOT: wave >= 4 ? Math.min(0.18, 0.04 + 0.01 * wave) : 0,
      SPIT: wave >= 6 ? Math.min(0.12, 0.03 + 0.008 * wave) : 0,
      BOMB: wave >= 4 ? Math.min(0.08, 0.025 + 0.005 * wave) : 0,
      ARMR: wave >= 7 ? Math.min(0.08, 0.02 + 0.004 * wave) : 0,
      BROOD: wave >= 6 ? Math.min(0.09, 0.02 + 0.005 * wave) : 0,
      RRUN: wave >= 9 ? Math.min(0.1, 0.02 + 0.005 * wave) : 0,
    };
  },
} as const;

export const SUPPORTS = {
  MORTAR: {
    rounds: 3,
    radius: 6,
    outerRadius: 9,
    outerDamageMult: 0.5,
    damage: 180,
    pen: 30,
    // Harder to use (v2.1): longer time of flight (lead the horde), wider dispersion, costs salvage,
    // and rounds landing on/near the wall hurt the FOB (danger close).
    flightTime: 4.0,
    salvoSpacing: 0.45,
    scatter: 7.0,
    cooldown: 55,
    cost: 40,
    dangerCloseZ: -9, // impacts north of this line (closer to the wall at z=0) splash the FOB
    dangerCloseFobDmg: 35,
  },
  A10: {
    length: 40,
    width: 6,
    rounds: 30,
    damagePerRound: 60,
    pen: 90,
    // One sortie per wave, unlocked from wave 3, 6 s ETA, expensive, and a gun run that
    // overlaps the wall shreds your own perimeter.
    delay: 6.0,
    cooldown: 150,
    cost: 150,
    unlockWave: 3,
    perWave: 1,
    dangerCloseZ: -6,
    dangerCloseFobDmg: 120,
  },
  FIRE_DISCIPLINE: {
    duration: 6.0,
    accPenaltyPp: -14,
    cooldown: 75,
  },
  // [F] UAV MARK: Reaper lases the kill-zone; marked infected take extra damage from everyone
  UAV: {
    duration: 6,
    vulnPct: 8,
    cooldown: 60,
    cost: 30,
  },
  // round 26 (Tawan): a fast mover drops napalm canisters across the corridor; burning strip
  NAPALM: {
    delay: 4.5,
    length: 32, // strip runs across the corridor (along X)
    patches: 7,
    patchRadius: 3.6,
    burn: 11,
    dps: 46,
    cooldown: 90,
    cost: 120,
    unlockWave: 4,
    dangerCloseZ: -7,
    dangerCloseFobDmg: 60,
  },
  IR_DESIGNATOR: {
    radius: 6,
    baseBonusPp: 5,
  },
} as const;

export const ECONOMY = {
  STARTING_SCRAP: 280, // one SMG or shotgun on the first day; a rifle has to be saved for
  STARTING_PARTS: 3,
  BASE_MAX_HP: 1000,
  REPAIR_HP: 250,
  MAX_REPAIRS_PER_WAVE: 2,
  SUPPLY_CRATE_COST: 140,
  WALL_UPGRADE_HP: 250,
  recruitCost(currentSquadSize: number): number {
    // round 16: soldiers are a real investment (4th = 320, then +140 each)
    return 320 + 140 * Math.max(0, currentSquadSize - 3);
  },
  repairCost(wave: number): number {
    // COMBAT ENGINEERS command upgrade discounts repairs
    return Math.round((80 + 10 * wave) * (1 - metaRepairDiscountPct() / 100));
  },
  wallUpgradeCost(wallLevel: number): number {
    return 140 * wallLevel;
  },
  dismantleWeaponSalvage(weaponCost: number, mk: 1 | 2 | 3): number {
    return Math.max(40, Math.round(weaponCost * 0.4 * mk));
  },
} as const;

export type DoctrineId =
  | 'controlled_pairs'
  | 'overwatch_protocol'
  | 'combat_reload_drill'
  | 'danger_close'
  | 'hog_driver'
  | 'hesco_reinforcement';

export interface DoctrineDef {
  id: DoctrineId;
  name: string;
  thaiName: string;
  desc: string;
  dmgPct?: number;
  rangePct?: number;
  marksmanCritPct?: number;
  reloadModPct?: number;
  mortarCdModPct?: number;
  mortarRadiusBonus?: number;
  a10CdReductionSec?: number;
  fobMaxHpBonus?: number;
}

export const DOCTRINES: readonly DoctrineDef[] = [
  {
    id: 'controlled_pairs',
    name: 'Controlled Pairs',
    thaiName: 'หลักนิยมยิงคู่คุมจังหวะ',
    desc: 'ความเสียหายของทหารทั้งหมวด +6% ถาวร',
    dmgPct: 6,
  },
  {
    id: 'overwatch_protocol',
    name: 'Overwatch Protocol',
    thaiName: 'มาตรการคุ้มกันระยะไกล',
    desc: 'ระยะยิงทั้งหมวด +10% และ Marksman Crit +5%',
    rangePct: 10,
    marksmanCritPct: 5,
  },
  {
    id: 'combat_reload_drill',
    name: 'Combat Reload Drill',
    thaiName: 'ฝึกเปลี่ยนซองใต้แรงกดดัน',
    desc: 'ลดเวลาบรรจุกระสุนทั้งหมวด -15%',
    reloadModPct: -15,
  },
  {
    id: 'danger_close',
    name: 'Danger Close',
    thaiName: 'ยิงสนับสนุนใกล้แนว',
    desc: 'คูลดาวน์ปืนครก 60mm -25% และเพิ่มรัศมีระเบิด +2 ม.',
    mortarCdModPct: -25,
    mortarRadiusBonus: 2,
  },
  {
    id: 'hog_driver',
    name: 'Hog Driver',
    thaiName: 'นักบิน A-10 สแตนด์บาย',
    desc: 'ลดคูลดาวน์ A-10 Strafe ลง 30 วินาที',
    a10CdReductionSec: 30,
  },
  {
    id: 'hesco_reinforcement',
    name: 'HESCO Reinforcement',
    thaiName: 'เสริมบังเกอร์ HESCO ชั้นหนา',
    desc: 'เพิ่ม Max HP ฐาน +300 และซ่อมเต็ม 100% ทันที',
    fobMaxHpBonus: 300,
  },
];

export const DOCTRINE_BY_ID: Record<DoctrineId, DoctrineDef> = Object.fromEntries(
  DOCTRINES.map((d) => [d.id, d])
) as Record<DoctrineId, DoctrineDef>;

export const AIRDROP_WEIGHTS = {
  PROTOTYPE_GEAR: 40,
  DOCTRINE: 35,
  ATTACHMENT: 25,
} as const;

export const B10_TTK_BENCHMARKS: readonly {
  label: string;
  weaponId: string;
  enemyId: EnemyTypeId;
  proficientClass: SoldierClassId;
  pvtMk1: number;
  sgtMk2: number;
  cptMk3: number;
}[] = [
  { label: 'M4 → Shambler', weaponId: 'M4', enemyId: 'SHAM', proficientClass: 'RIFLEMAN', pvtMk1: 2.5, sgtMk2: 1.5, cptMk3: 1.1 },
  { label: 'M4 → Riot', weaponId: 'M4', enemyId: 'RIOT', proficientClass: 'RIFLEMAN', pvtMk1: 7.0, sgtMk2: 4.2, cptMk3: 3.2 },
  { label: 'MP5 → Riot', weaponId: 'MP5', enemyId: 'RIOT', proficientClass: 'RIFLEMAN', pvtMk1: 7.0, sgtMk2: 4.2, cptMk3: 3.2 },
  { label: 'SR-25 → Riot', weaponId: 'SR25', enemyId: 'RIOT', proficientClass: 'MARKSMAN', pvtMk1: 5.3, sgtMk2: 2.7, cptMk3: 2.4 },
  { label: 'Glock → Shambler', weaponId: 'G19', enemyId: 'SHAM', proficientClass: 'BREACHER', pvtMk1: 5.8, sgtMk2: 3.5, cptMk3: 2.7 },
  { label: 'M82 → Juggernaut (W5)', weaponId: 'M82', enemyId: 'JUG', proficientClass: 'MARKSMAN', pvtMk1: 123.3, sgtMk2: 62.1, cptMk3: 50.7 },
];
