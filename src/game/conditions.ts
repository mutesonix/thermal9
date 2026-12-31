import type { AttachmentTier, EnemyTypeId } from '../config/balance';
import type { OpIconName } from '../art/opGlyphs';
import type { SideOpId } from './sideops';

// ============================================================================
// MISSION CONDITIONS: what makes tonight's mission different from the last one
//
//  • From the second district of a campaign on, every district mission has one FORCED condition, shown on the
//    mission board before the team is picked. Endless side ops have one too, from the second op of a run on.
//  • The board also offers one EXTRA condition the player may add for better rewards.
//  • Both are worked out from a seed (district + turn, or run + day), so leaving and coming back never rerolls them,
//    and the forced one is never the one of the mission before.
//  • The Hive recon keeps its own thick fog and gets none.
//
// Pure data + rules; the engine applies the effects. `bun run check:conditions` checks the rolls and the win rates.
// ============================================================================

export type ConditionId = 'dark' | 'fog' | 'flood' | 'frenzy' | 'ammo' | 'hunted';

export interface ConditionDef {
  id: ConditionId;
  th: string;
  /** what it does, for the board */
  effect: string;
  /** what helps against it */
  tip: string;
  icon: OpIconName;
}

export const CONDITION_RULES = {
  /** how far the team sees and shoots in the dark (m); a flare lights targets out to the gun's own range */
  DARK_SIGHT: 24,
  /** flares the team is issued when the lights are out */
  DARK_FLARES: 2,
  FOG_SIGHT: 30,
  /** hit chance lost in the fog, on top of a foggy night's own */
  FOG_HIT: 4,
  /** speed in knee-deep water: our people, the infected, and the ones that run */
  FLOOD_TEAM: 0.8,
  FLOOD_WALKER: 0.9,
  FLOOD_RUNNER: 0.7,
  /** share of the walkers that come running instead, and the HP a runner has left */
  FRENZY_SHARE: 0.7,
  FRENZY_HP: 0.8,
  /** magazines each soldier brings along, shared by the team */
  AMMO_MAGS: 2,
  /** seconds until the hunter shows up behind the team */
  HUNTER_AFTER: 8,
  /** and its pace (m/s): faster than an escort, a little slower than a sweep */
  HUNTER_SPEED: 1.15,
  /** Salvage and XP on success: with the forced condition, and with the extra one on top */
  BONUS: [0, 0.4, 0.8],
} as const;

const R = CONDITION_RULES;
export const CONDITIONS: Record<ConditionId, ConditionDef> = {
  dark: { id: 'dark', th: 'ไฟดับ', effect: `มองเห็นแค่ ${R.DARK_SIGHT} ม.`, tip: 'ยิงพลุส่องให้เห็นไกลขึ้น', icon: 'dark' },
  fog: { id: 'fog', th: 'หมอกหนา', effect: `เห็นแค่ ${R.FOG_SIGHT} ม. ยิงแม่นน้อยลง`, tip: 'พาปืนยิงใกล้ไป', icon: 'fog' },
  flood: { id: 'flood', th: 'น้ำท่วม', effect: 'ทุกคนเดินช้าลง ตัววิ่งช้าลงมากสุด', tip: 'มีเวลายิงมากขึ้น แต่ไปถึงช้าลง', icon: 'flood' },
  frenzy: { id: 'frenzy', th: 'ฝูงคลั่ง', effect: 'ตัววิ่งเยอะขึ้นมาก แต่เลือดน้อยลง', tip: 'พาปืนยิงรัวไป', icon: 'frenzy' },
  ammo: { id: 'ammo', th: 'กระสุนจำกัด', effect: `มีแค่คนละ ${R.AMMO_MAGS} แม็ก หมดแล้วรีโหลดช้า`, tip: 'พาปืนแม็กใหญ่ไป', icon: 'ammo' },
  hunted: { id: 'hunted', th: 'ถูกล่า', effect: 'Juggernaut ตามหลังมาตลอดทาง', tip: 'ฆ่ามัน หรือไปให้ถึงก่อน', icon: 'jug' },
};
export const CONDITION_ORDER: ConditionId[] = ['dark', 'fog', 'flood', 'frenzy', 'ammo', 'hunted'];

/** the two a mission may have: the one it comes with and the one on offer */
export interface MissionConditions {
  forced: ConditionId;
  extra: ConditionId;
}

/** never together: the dark and the fog hide each other, and a Juggernaut on the trail that nobody can see is not a fight */
const NEVER: ConditionId[] = ['dark', 'fog', 'hunted'];
export const clash = (a: ConditionId, b: ConditionId) => a === b || (NEVER.includes(a) && NEVER.includes(b));

/**
 * Conditions that make sense on this op: its map may already be foggy or its hunt already on, and water only
 * slows a team that has somewhere to go (holding a junction, it would just be a gift).
 */
export function conditionsFor(op: SideOpId): ConditionId[] {
  const holds = op === 'hunt' || op === 'blacksite' || op === 'drums';
  return CONDITION_ORDER.filter((c) => !(op === 'blacksite' && c === 'fog') && !(holds && (c === 'hunted' || c === 'flood')));
}

function hash(seed: number, salt: number) {
  let t = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Same seed, same conditions. `avoid` = forced ones that may not come back (the mission before, the other mission
 * here); `ban` = ones this place can't have at all (its streets are already flooded).
 */
export function rollConditions(op: SideOpId, seed: number, avoid: (ConditionId | null | undefined)[] = [], ban?: ConditionId): MissionConditions {
  const all = conditionsFor(op).filter((c) => c !== ban);
  const free = all.filter((c) => !avoid.includes(c));
  const forced = free[Math.floor(hash(seed, 1) * free.length)];
  const rest = all.filter((c) => !clash(c, forced));
  return { forced, extra: rest[Math.floor(hash(seed, 2) * rest.length)] };
}

export const conditionBonus = (count: number) => R.BONUS[Math.min(count, R.BONUS.length - 1)];

/** loot class of the attachment card, one class up when the extra condition was taken */
const TIERS: AttachmentTier[] = ['basic', 'tactical', 'spec', 'elite', 'proto'];
const CARD_TIER: Record<SideOpId, AttachmentTier> = { salvage: 'tactical', scavenge: 'tactical', home: 'tactical', convoy: 'spec', hunt: 'spec', blacksite: 'elite', vet: 'tactical', riot: 'tactical', dock: 'tactical', roof: 'tactical', ward: 'tactical', drums: 'tactical' };
export const cardTier = (op: SideOpId, extra: boolean): AttachmentTier => TIERS[TIERS.indexOf(CARD_TIER[op]) + (extra ? 1 : 0)];

/** the supply card and the personnel card at this day */
export const supplyCard = (wave: number, extra: boolean) => ({ salvage: Math.round((80 + 15 * wave) * (extra ? 1.5 : 1)), mags: extra ? 15 : 10, medkits: extra ? 2 : 1 });
export const squadXpCard = (wave: number, extra: boolean) => Math.round((25 + 5 * wave) * (extra ? 1.5 : 1));

/** ฝูงคลั่ง: part of the walkers come running */
export const frenzied = (type: EnemyTypeId): EnemyTypeId => (type === 'SHAM' && Math.random() < R.FRENZY_SHARE ? 'RUN' : type);
