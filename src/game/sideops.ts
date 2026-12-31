import type { AttachmentTier, EnemyTypeId } from '../config/balance';
import type { ConditionId } from './conditions';
import type { EventId, EventLine, EventState } from './events';
import type { SearchState } from './search';
import { GUN_MISSIONS, isGunOp } from './gunMissions';

/**
 * Side ops (loot farming between waves). A small hand-picked team leaves the FOB line during the PREP
 * break; the rest stay behind. On side ops the infected that reach the line maul the TEAM, not the
 * wire: an operator at 0 HP is KIA for good (and the gun in their hands is lost with them).
 *   success  → the whole haul + the op's completion reward
 *   withdraw → half the haul, no reward
 *   wiped / failed → nothing
 * Only one side op per break.
 */
export type SideOpId = 'salvage' | 'convoy' | 'hunt' | 'blacksite' | 'scavenge' | 'home' | 'vet' | 'riot' | 'dock' | 'roof' | 'ward' | 'drums';
/** the ones played down a back alley, with finds to search on the way (search.ts) */
export const isAlley = (id: SideOpId) => id === 'salvage' || id === 'scavenge' || id === 'home' || id === 'vet' || id === 'riot';
/** the ones for a gun with a story: once, after the compulsory missions, always under both conditions, no reward card */
export const isGunRun = (id: SideOpId) => id === 'home' || isGunOp(id);
/** the campaign's optional ones: what they bring is what lies there */
export const isOptionalOp = (id: SideOpId) => id === 'scavenge' || isGunRun(id);

export interface SideOpDef {
  id: SideOpId;
  code: string;
  name: string;
  th: string;
  brief: string;
  objective: string;
  reward: string;
  risk: 1 | 2 | 3 | 4;
  /** earliest main wave number (the wave about to be deployed) the op is offered */
  unlockWave: number;
  maxTeam: number;
  /** enemies are spawned as if the wave were this many waves later (full bonus from day 16, see sideOpHpBonus) */
  hpWaveBonus: number;
}

export const SIDE_OPS: Record<SideOpId, SideOpDef> = {
  salvage: {
    id: 'salvage',
    code: 'SR',
    name: 'Salvage Run',
    th: 'ฉวยของระหว่างพัก',
    brief: 'ทีมเล็กเดินกวาดซอยแคบหลังเมือง เจอของแล้วหยุด เลือกเองว่าจะค้นหรือเดินต่อ ผู้ติดเชื้อจะโผล่ออกมาจากซอยข้างทั้งหน้าและหลัง ยิ่งเดินลึก ยิ่งหนาแน่นและของยิ่งดี',
    objective: 'เดินไปให้ถึงท้ายซอย ค้นของระหว่างทางถ้าคุ้มเสี่ยง',
    reward: 'ของที่ค้นเจอทั้งหมด + ของแต่งจากการฆ่า + Salvage โบนัส',
    risk: 2,
    unlockWave: 2,
    maxTeam: 3,
    hpWaveBonus: 0,
  },
  convoy: {
    id: 'convoy',
    code: 'CR',
    name: 'Escort',
    th: 'คุ้มกันพลเรือน',
    brief: 'ผู้รอดชีวิตคนสำคัญติดอยู่กลางเมือง ทีมต้องล้อมเขาไว้ตรงกลางแล้วพาเดินไปจุดรับตัวท้ายถนน ทหารจะสลับกันวิ่งทีละครึ่งทีม อีกครึ่งยืนยิงคุ้มกัน ถ้าพลเรือนตาย ภารกิจล้มเหลว',
    objective: 'พาพลเรือน (VIP) ไปถึงจุดรับตัวท้ายถนนอย่างปลอดภัย',
    reward: 'เลือกรางวัล 1 ใน 3 + Salvage',
    risk: 2,
    unlockWave: 3,
    maxTeam: 3,
    hpWaveBonus: 1,
  },
  hunt: {
    id: 'hunt',
    code: 'HC',
    name: 'Hunt Contract',
    th: 'ล่าค่าหัว miniboss',
    brief: 'ตามล่า Juggernaut ที่ทำลายจุดส่งเสบียง มีฝูงคุ้มกัน และอาจมีตัวใหญ่กว่าโผล่มาแทรก',
    objective: 'สังหาร Juggernaut และเคลียร์พื้นที่',
    reward: 'miniboss การันตี SPEC-OPS ขึ้นไป + เลือกรางวัล 1 ใน 3',
    risk: 3,
    unlockWave: 4,
    maxTeam: 3,
    hpWaveBonus: 1,
  },
  blacksite: {
    id: 'blacksite',
    code: 'BS',
    name: 'Black Site',
    th: 'ฐานลับ · วันละครั้ง (วันจริง)',
    brief: 'บุกฐานวิจัยที่ถูกยึด ศัตรูเกราะหนาและระเบิดได้ หมอกหนา ยากที่สุด เปิดได้วันละครั้งตามวันจริง',
    objective: 'เคลียร์ฐานให้หมด',
    reward: 'เลือกรางวัล 1 ใน 3 (ของแต่ง ELITE) + 35% ได้ปืนหายากเข้า Vault ถาวร',
    risk: 4,
    unlockWave: 6,
    maxTeam: 3,
    hpWaveBonus: 2,
  },
  // the two below belong to the campaign: optional, on top of a district's compulsory missions
  scavenge: {
    id: 'scavenge',
    code: 'SC',
    name: 'Scavenge',
    th: 'ค้นของในซอย',
    brief: 'ซอยหนึ่งในเขตนี้ยังไม่มีใครค้น เจอของแล้วหยุด เลือกเองว่าจะค้นหรือเดินต่อ',
    objective: 'เดินไปให้ถึงท้ายซอย ค้นของระหว่างทางถ้าคุ้มเสี่ยง',
    reward: 'ของที่ค้นเจอทั้งหมด',
    risk: 2,
    unlockWave: 2,
    maxTeam: 3,
    hpWaveBonus: 0,
  },
  home: {
    id: 'home',
    code: 'HM',
    name: 'Going Home',
    th: 'กลับบ้านจ่า',
    brief: 'บ้านของจ่าศักดิ์อยู่ในซอยนี้ ปืนที่เขาทิ้งไว้ให้ครอบครัวอาจยังอยู่ ทีมต้องคุมหน้าบ้านไว้ระหว่างที่มีคนเข้าไปหา',
    objective: 'ไปให้ถึงบ้านท้ายซอย แล้วคุมหน้าบ้านไว้ 40 วินาที',
    reward: 'ลูกโม่ของจ่าศักดิ์',
    risk: 3,
    unlockWave: 2,
    maxTeam: 3,
    hpWaveBonus: 0,
  },
  // the other named guns (gunMissions.ts)
  ...(Object.fromEntries(
    Object.values(GUN_MISSIONS).map((m) => [m.op, { id: m.op, code: m.code, name: m.name, th: m.th, brief: m.brief, objective: m.objective, reward: m.reward, risk: 3, unlockWave: 2, maxTeam: 3, hpWaveBonus: m.op === 'ward' ? 0 : m.op === 'drums' ? 2 : 4 }])
  ) as Record<import('./gunMissions').GunOpId, SideOpDef>),
};
/** the ones Endless offers */
export const SIDE_OP_ORDER: SideOpId[] = ['salvage', 'convoy', 'hunt', 'blacksite'];
export const ALL_SIDE_OPS: SideOpId[] = [...SIDE_OP_ORDER, 'home', 'vet', 'riot', 'dock', 'roof', 'ward', 'drums', 'scavenge'];
/** which procedural map each op is fought on (arena.ts) */
export const SIDE_OP_ARENA = { salvage: 'alley', convoy: 'street', hunt: 'plaza', blacksite: 'compound', scavenge: 'alley', home: 'alley', vet: 'alley', riot: 'alley', dock: 'street', roof: 'street', ward: 'compound', drums: 'plaza' } as const satisfies Record<SideOpId, string>;

/** Salvage paid on success, on top of the haul */
export const sideOpSalvage = (id: SideOpId, wave: number) => (id === 'salvage' ? 30 + wave * 9 : id === 'convoy' ? 120 + wave * 10 : 0);

export const SIDE_OP_RULES = {
  SALVAGE_RUNS_PER_RUN: 2,
  OP_HP: 100,
  /** operator damage per enemy strike = fobDps × this, capped */
  MAUL_MULT: 1.5,
  MAUL_CAP: 35,
  /** below this HP% after the op the operator is WOUNDED and sits out the next main wave */
  WOUND_PCT: 50,
  /** escorted civilian's HP (the old convoy field) */
  CONVOY_HP: 260,
  /** team walking pace along the route (m/s): alley sweep, escort */
  SWEEP_SPEED: 1.35,
  ESCORT_SPEED: 1.05,
  /** escort: each half of the team bounds forward for this long while the other half covers */
  BOUND_TIME: 2.4,
  /** contacts that fix on the civilian instead of the nearest soldier */
  CIV_FOCUS_PCT: 0.4,
  /** the team fights out in the open street, well forward of the FOB wall */
  FORWARD_Z: -24,
  /** share of contacts that break out of the side alleys / come in behind the team */
  FLANK_PCT: { salvage: 0.25, convoy: 0.3, hunt: 0.25, blacksite: 0.35, scavenge: 0.25, home: 0.25, vet: 0.25, riot: 0.25, dock: 0.3, roof: 0.3, ward: 0.25, drums: 0.25 } as Record<SideOpId, number>,
  REAR_PCT: { salvage: 0.2, convoy: 0.25, hunt: 0.15, blacksite: 0.3, scavenge: 0.2, home: 0.2, vet: 0.2, riot: 0.3, dock: 0.2, roof: 0.2, ward: 0.15, drums: 0.15 } as Record<SideOpId, number>,
};

/**
 * How hard a side op is on a given day: 0 on day 2 (the squad still carries pistols, and in the campaign the
 * op is compulsory), 1 on day 16, 1.5 at most. Everything below climbs with it and nothing rolls a day ahead:
 * the same day always gives about the same op. `bun run check:sideops balance` prints the resulting curve.
 */
export const sideOpThreat = (wave: number) => Math.max(0, Math.min(1.5, (wave - 2) / 14));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Added to the wave when infected get their HP and speed. The op's own bonus grows in with the threat; the wave
 * itself counts for 65% beyond day 2, because three people do not gain firepower as fast as the whole FOB does.
 */
export const sideOpHpBonus = (id: SideOpId, wave: number) => Math.round(SIDE_OPS[id].hpWaveBonus * Math.min(1, sideOpThreat(wave)) - 0.35 * Math.max(0, wave - 2));

/** the op's Juggernaut: a young one the pistols can bring down at first, the full-grown one from day 24 */
export function sideOpJuggernaut(wave: number) {
  const t = Math.max(0, Math.min(1, (wave - 2) / 22));
  return { hp: lerp(0.08, 1, Math.pow(t, 2)), armor: lerp(0.15, 1, t), damage: lerp(0.3, 1, t) };
}

/** the guards that died in their armour (H416, PKM): what they wear counts for less against the first guns */
export function sideOpGuard(wave: number) {
  const t = Math.max(0, Math.min(1, (wave - 2) / 16));
  return { hp: lerp(0.1, 0.8, t * t), armor: lerp(0.2, 0.9, t) };
}

/** seconds between two contacts of a search, against the usual alley's */
const TRICKLE: Partial<Record<SideOpId, number>> = { vet: 1.1, riot: 0.88 };

/** Spawn schedule for an op at the given main-wave number */
export function buildSideOpQueue(id: SideOpId, wave: number): { type: EnemyTypeId; delay: number }[] {
  const q: { type: EnemyTypeId; delay: number }[] = [];
  const T = sideOpThreat(wave);
  /** the first missions are fought by privates with pistols (slow on the magazine, 25 m of reach): packs come further apart */
  const green = 1 + 0.35 * Math.max(0, 1 - T / 0.2);
  /** weight of a type that first shows up on day `from` (a few) and is at full strength 12 days later */
  const by = (from: number, w: number) => (wave < from ? 0 : w * Math.min(1, (wave - from + 2) / 14));
  const pick = (w: [EnemyTypeId, number][]) => {
    let r = Math.random() * w.reduce((s, [, v]) => s + v, 0);
    for (const [k, v] of w) if ((r -= v) <= 0) return k;
    return w[0][0];
  };
  /** the two built round their guards get hard late rather than early: nothing on them can be walked away from */
  const late = Math.min(0.7, T * T);
  /** the ones that died in armour: a few every day, spread through what comes first */
  const armour = (among: number) => {
    const n = wave < 4 ? 1 : Math.max(2, Math.round(1.5 + 6 * late));
    const at = Array.from({ length: n }, (_, i) => Math.floor(((i + 0.5 + Math.random() * 0.4) / n) * among));
    return (i: number) => at.includes(i);
  };
  if (id === 'ward') {
    // the dead of the special unit stand between the team and the door, then whoever hears it comes to the door
    const guard = Math.round(lerp(8, 15, T));
    const unit = armour(guard);
    for (let i = 0; i < guard; i++) q.push({ type: unit(i) ? 'ARMR' : pick([['SHAM', 5], ['RUN', by(3, 2)]]), delay: 0.5 + i * green * 1.6 });
    let t = 38; // about when they get there
    for (let i = 0; t < 200; i++) {
      q.push({ type: pick([['SHAM', 6], ['RUN', by(2, 4)], ['SPIT', by(6, 0.8)], ['ARMR', by(9, 0.6)]]), delay: t });
      t += i % 4 === 3 ? green * lerp(12, 4, late) : 0.7 + Math.random() * 0.6;
    }
  } else if (id === 'drums') {
    // the guards come in tight packs with a breath between them: a drum is worth waiting for
    const packs = Math.round(lerp(4, 6, T));
    const n = Math.round(5 + 9 * late);
    const guard = armour(packs * n);
    for (let i = 0; i < packs * n; i++)
      q.push({ type: guard(i) ? 'ARMR' : pick([['SHAM', 6], ['RUN', by(3, 2)], ['BOMB', by(5, 1)]]), delay: 1 + Math.floor(i / n) * green * lerp(16, 15, T) + (i % n) * 0.45 });
  } else if (isAlley(id) || id === 'dock' || id === 'roof') {
    // continuous trickle that thickens the longer the team is in there; it stops when they are out (the queue is longer
    // than anybody takes)
    let t = 1.5;
    while (t < 260) {
      const frac = Math.min(1, t / 120);
      q.push({ type: pick([['SHAM', 6], ['RUN', by(2, 4 + frac * 6)], ['SPIT', by(5, 1)], ['BOMB', by(6, frac * 1.5)]]), delay: t });
      t += (TRICKLE[id] ?? 1) * green * lerp(2.3, 1.75, T) * (1.25 - frac * 0.5) * (0.8 + Math.random() * 0.4);
    }
  } else if (id === 'convoy') {
    // a steady stream for the whole walk, in small packs out of the cross streets
    let t = 2;
    const pack = Math.round(lerp(4, 5, T));
    for (let i = 0; t < 200; i++) {
      q.push({ type: pick([['SHAM', 6], ['RUN', by(2, 3)], ['SPIT', by(5, 0.7)], ['BOMB', by(6, 0.4)], ['ARMR', by(9, 0.3)]]), delay: t });
      t += i % pack === pack - 1 ? green * (lerp(9, 8.5, T) + Math.random() * 2) : 0.4 + Math.random() * 0.6;
    }
  } else if (id === 'hunt') {
    const guard = Math.round(lerp(16, 24, T));
    for (let i = 0; i < guard; i++) q.push({ type: pick([['SHAM', 6], ['RUN', by(2, 3)], ['SPIT', by(5, 1)]]), delay: 0.8 + i * green * lerp(1.2, 1.0, T) });
    q.push({ type: 'JUG', delay: 12 * green });
    const second = Math.round(lerp(10, 14, T));
    for (let i = 0; i < second; i++) q.push({ type: pick([['SHAM', 5], ['RUN', by(2, 3)]]), delay: (26 + i * 1.2) * green });
    // a second one only turns up once the squad is far enough along to expect it
    if (wave >= 16 && Math.random() < 0.3) q.push({ type: 'JUG', delay: 40 });
  } else {
    const n = Math.round(lerp(20, 27, T));
    for (let i = 0; i < n; i++)
      q.push({ type: pick([['SHAM', 4], ['RUN', by(2, 3)], ['SPIT', by(5, 0.8)], ['BOMB', by(6, 0.5)], ['ARMR', by(8, 0.6)]]), delay: 0.8 + i * lerp(1.5, 1.9, T) + Math.floor(i / 10) * 5 });
    q.push({ type: 'JUG', delay: 16 });
    if (wave >= 20) q.push({ type: 'JUG', delay: 50 });
  }
  return q.sort((a, b) => a.delay - b.delay);
}

/** Black Site: once per calendar day (local time), remembered in thermal9.* storage so it follows the account */
const BLACKSITE_KEY = 'thermal9.blacksite.day';
const today = () => new Date().toLocaleDateString('en-CA');
export function blackSiteReady() {
  try {
    return localStorage.getItem(BLACKSITE_KEY) !== today();
  } catch {
    return true;
  }
}
export function markBlackSiteUsed() {
  try {
    localStorage.setItem(BLACKSITE_KEY, today());
  } catch {
    /* storage unavailable */
  }
}

export interface SideOpView {
  id: SideOpId;
  timeLeft: number | null;
  convoyHp: number | null;
  convoyMaxHp: number;
  haul: { attachmentId: string; tier: AttachmentTier }[];
  team: { id: number; callsign: string; hp: number }[];
  /** ids of those who set out tired */
  tired: number[];
  kia: string[];
  hostiles: number;
  /** route ops: 0..1 of the way to the end of the alley / the pickup point */
  progress: number | null;
  /** campaign: flood / fire clock (s) and the district mission being played */
  hazard?: 'flood' | 'fire' | null;
  hazardLeft?: number | null;
  mission?: import('./campaign').ZoneMission | null;
  /** what is different tonight (conditions.ts), and the magazines left when they are limited */
  conditions: ConditionId[];
  mags: number | null;
  /** alleys: the finds on the way and what the team is doing about them */
  search: SearchState | null;
  /** what the team met on the way (events.ts) */
  event: EventState | null;
}

export interface SideOpResult {
  id: SideOpId;
  outcome: 'success' | 'withdraw' | 'wiped' | 'failed';
  gained: { attachmentId: string; tier: AttachmentTier }[];
  salvage: number;
  vaultWeapon: { baseId: string; tier: 1 | 2 | 3 } | null;
  kia: string[];
  wounded: string[];
  /** badly hurt, but a medic at the FOB had them back on their feet (AID STATION) */
  treated: string[];
  /** who is tired after it (tired.ts); empty while the unit is small */
  tired: string[];
  /** campaign: what the district mission brought (or cost), in the player's words */
  rewards: string[];
  /** what the team met on the way and how it went; `quote` = somebody has not let go of it */
  event: { id: EventId; text: string; bad: boolean; quote: EventLine | null } | null;
  /** the conditions it was played under and what they added on success */
  conditions: { ids: ConditionId[]; pct: number; salvage: number; xp: number };
}
