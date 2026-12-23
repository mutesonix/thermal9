/**
 * Round 16 — FOB logistics and the two late-game specialist classes.
 *
 *  - Barracks / Ammo Bunker / Ordnance Locker are FOB upgrades that gate squad size, the team's magazine
 *    stock and how many of each grenade can be stored. A fresh run starts at 3 soldiers.
 *  - Ammunition is a team-wide stock of magazines. Every reload draws from it; running dry makes the squad
 *    scrounge (reloads take far longer) until the next resupply or a bought ammo crate.
 *  - ENGINEER (retrained Machine Gunner) builds a turret over 2-5 cleared waves.
 *  - DEMO / Bomb Planter (retrained Breacher) plants mines on the field; nerfed to pistol and SMG only.
 *  - Medkits are bought from day 1; MEDIC (retrained Rifleman) comes late and treats the team without them.
 */
import type { SoldierClassId, WeaponCategory } from './balance';

export type FobUpgradeId = 'barracks' | 'bunker' | 'locker';

export interface FobUpgradeDef {
  id: FobUpgradeId;
  name: string;
  th: string;
  /** value at each level (index 0 = LV1) */
  values: readonly number[];
  /** cost to reach each level (index 0 = LV1, free) */
  costs: readonly number[];
  unit: string;
}

export const FOB_UPGRADES: Record<FobUpgradeId, FobUpgradeDef> = {
  barracks: {
    id: 'barracks',
    name: 'Barracks',
    th: 'ค่ายทหาร · จำนวนทหารสูงสุด',
    values: [3, 4, 5, 6, 7, 8],
    costs: [0, 260, 420, 620, 880, 1200],
    unit: 'นาย',
  },
  bunker: {
    id: 'bunker',
    name: 'Ammo Bunker',
    th: 'คลังกระสุน · แม็กสำรองสูงสุด',
    values: [40, 70, 110, 160, 230],
    costs: [0, 180, 320, 520, 760],
    unit: 'แม็ก',
  },
  locker: {
    id: 'locker',
    name: 'Ordnance Locker',
    th: 'คลังระเบิด · เก็บระเบิดแต่ละชนิดได้',
    values: [2, 4, 6, 9],
    costs: [0, 150, 280, 450],
    unit: 'ลูก',
  },
};
export const FOB_UPGRADE_ORDER: FobUpgradeId[] = ['barracks', 'bunker', 'locker'];

export const fobValue = (id: FobUpgradeId, level: number) => {
  const v = FOB_UPGRADES[id].values;
  return v[Math.min(v.length - 1, Math.max(0, level - 1))];
};
export const fobNextCost = (id: FobUpgradeId, level: number) => FOB_UPGRADES[id].costs[level] ?? null;

export const AMMO = {
  START: 12,
  /** free magazines trucked in after every main wave */
  WAVE_RESUPPLY: 5,
  CRATE_MAGS: 10,
  CRATE_COST: 55,
  /** reload time multiplier while the stock is empty (scrounging loose rounds) */
  DRY_RELOAD_MULT: 3,
};

/** magazines one reload draws from the stock, by weapon family (belts are heavy, pistol mags are light) */
export const MAG_COST: Record<WeaponCategory, number> = {
  HANDGUN: 0.75,
  SMG: 1,
  AR: 1,
  SHOTGUN: 1,
  SNIPER: 1,
  LMG: 2,
  LAUNCHER: 0.5,
};

// ------------------------------------------------------------------------------------------------- first aid
/** Bought medkits: patch a soldier up during a side op, or put a wounded one back on the line at the FOB */
export const MEDKIT = {
  COST: 60,
  CAP: 6,
  /** how many a team carries into one side op */
  PER_OP: 3,
  HEAL: 50,
  /** seconds of treatment; whoever is doing it can't shoot meanwhile
   *  (2.5 s made squads die more often than no medkit at all: `bun run check:medic odds`) */
  TIME: 1.2,
};

/** MEDIC's own aid bag: refilled for every side op, costs no medkits */
export const MEDIC = {
  CHARGES: 4,
  HEAL: 45,
  TIME: 1.2,
  /** goes to a teammate under this HP, no further away than this many metres */
  BELOW_HP: 80,
  RANGE: 14,
  /** treatment starts within this many metres; gives up if the patient can't be reached in time (s) */
  REACH: 1.7,
  GIVE_UP: 5,
  /** pause between two patients (s) */
  REST: 1,
  STABILIZE_HP: 20,
};

// ---------------------------------------------------------------------------------------- specialist classes
export const SPECIALIST_RULES = {
  /** main wave the retraining opens (after the wave-10 boss) */
  UNLOCK_WAVE: 11,
  /** operator rank needed (SSG) */
  MIN_LEVEL: 5,
  RETRAIN_COST: 300,
  MAX_TURRETS: 4,
  MINES_PER_DEMO: 3,
  /** the medic opens a little earlier: day 9, SGT (campaign: from the boss day of tier-3 districts) */
  MEDIC_UNLOCK_WAVE: 9,
  MEDIC_MIN_LEVEL: 4,
};
export const SPECIALIST_ORDER: SoldierClassId[] = ['MEDIC', 'ENGINEER', 'DEMO'];
export const specialistUnlock = (cls: SoldierClassId) => (cls === 'MEDIC' ? SPECIALIST_RULES.MEDIC_UNLOCK_WAVE : SPECIALIST_RULES.UNLOCK_WAVE);
export const specialistMinLevel = (cls: SoldierClassId) => (cls === 'MEDIC' ? SPECIALIST_RULES.MEDIC_MIN_LEVEL : SPECIALIST_RULES.MIN_LEVEL);

export type TurretId = 'SENTRY' | 'CANNON' | 'ROCKET';

export interface TurretDef {
  id: TurretId;
  name: string;
  th: string;
  /** cleared main waves the engineer needs to finish it */
  waves: number;
  cost: number;
  dmg: number;
  pen: number;
  rpm: number;
  range: number;
  splash: number;
  /** where rounds leave the model (tools/turrets): height, metres ahead of the pivot, metres to the side (pods take turns) */
  muzzle: { y: number; fwd: number; side: number };
  desc: string;
}

export const TURRETS: Record<TurretId, TurretDef> = {
  SENTRY: {
    id: 'SENTRY',
    name: 'M240 Sentry',
    th: 'ป้อมปืนกลอัตโนมัติ',
    waves: 2,
    cost: 220,
    dmg: 26,
    pen: 20,
    rpm: 520,
    range: 65,
    splash: 0,
    muzzle: { y: 2.05, fwd: 1.25, side: 0 },
    desc: 'ยิงเร็ว กวาดฝูง Shambler/Runner ใกล้กำแพง',
  },
  CANNON: {
    id: 'CANNON',
    name: 'Mk44 30mm Autocannon',
    th: 'ป้อมปืนใหญ่ 30 มม.',
    waves: 3,
    cost: 420,
    dmg: 120,
    pen: 60,
    rpm: 110,
    range: 90,
    splash: 2.2,
    muzzle: { y: 2.05, fwd: 2.9, side: 0 },
    desc: 'กระสุนระเบิด เจาะเกราะ Plated/Riot ได้ ระยะไกล',
  },
  ROCKET: {
    id: 'ROCKET',
    name: 'Hydra Rocket Pod',
    th: 'ป้อมจรวดหลายลำกล้อง',
    waves: 5,
    cost: 700,
    dmg: 340,
    pen: 80,
    rpm: 26,
    range: 115,
    splash: 5,
    muzzle: { y: 2.1, fwd: 0.75, side: 0.47 },
    desc: 'ชุดจรวดลงกลุ่มใหญ่ ทำดาเมจหนักใส่ Juggernaut/บอส',
  },
};
export const TURRET_ORDER: TurretId[] = ['SENTRY', 'CANNON', 'ROCKET'];
/** turret pads behind the wall, outboard of the squad; the guns fire over the sandbags (about 1.65 m) */
export const TURRET_SLOTS_X = [-11.5, 11.5, -7.5, 7.5];
export const TURRET_Z = 1.45;
/** room a turret needs on the firing line: soldiers stand at least this far from its centre */
export const TURRET_CLEAR = 1.35;

export type MineTier = 1 | 2 | 3;
export interface MineDef {
  tier: MineTier;
  name: string;
  th: string;
  cost: number;
  dmg: number;
  pen: number;
  radius: number;
  /** contact within this many metres sets it off */
  trigger: number;
}
export const MINES: Record<MineTier, MineDef> = {
  1: { tier: 1, name: 'M18 Claymore', th: 'เคลย์มอร์', cost: 60, dmg: 220, pen: 20, radius: 4, trigger: 2.2 },
  2: { tier: 2, name: 'M15 Heavy AT Mine', th: 'กับระเบิดหนัก', cost: 150, dmg: 700, pen: 70, radius: 5, trigger: 1.6 },
  3: { tier: 3, name: 'Thermobaric Charge', th: 'ระเบิดเทอร์โมบาริก', cost: 320, dmg: 1500, pen: 90, radius: 8, trigger: 2.0 },
};
