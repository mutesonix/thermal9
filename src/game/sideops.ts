import type { AttachmentTier, EnemyTypeId } from '../config/balance';

/**
 * Side ops (loot farming between waves). A small hand-picked team leaves the FOB line during the PREP
 * break; the rest stay behind. On side ops the infected that reach the line maul the TEAM, not the
 * wire: an operator at 0 HP is KIA for good (and the gun in their hands is lost with them).
 *   success  → the whole haul + the op's completion reward
 *   withdraw → half the haul, no reward
 *   wiped / failed → nothing
 * Only one side op per break.
 */
export type SideOpId = 'salvage' | 'convoy' | 'hunt' | 'blacksite';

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
  /** seconds on the clock (salvage run only) */
  duration?: number;
  /** enemies are spawned as if the wave were this many waves later */
  hpWaveBonus: number;
}

export const SIDE_OPS: Record<SideOpId, SideOpDef> = {
  salvage: {
    id: 'salvage',
    code: 'SR',
    name: 'Salvage Run',
    th: 'ฉวยของระหว่างพัก',
    brief: 'ทีมเล็กเดินกวาดซอยแคบหลังเมือง ค้นกองขยะและซากรถไปเรื่อยๆ ผู้ติดเชื้อจะโผล่ออกมาจากซอยข้างทั้งหน้าและหลัง ยิ่งเดินลึก ยิ่งหนาแน่นและของยิ่งดี',
    objective: 'เดินกวาดซอยและอยู่รอดจนหมดเวลา 75 วินาที',
    reward: 'ของแต่งจากการฆ่า (โอกาสดรอปสูงขึ้นตามเวลา) + Salvage โบนัส',
    risk: 2,
    unlockWave: 2,
    maxTeam: 3,
    duration: 75,
    hpWaveBonus: 0,
  },
  convoy: {
    id: 'convoy',
    code: 'CR',
    name: 'Escort',
    th: 'คุ้มกันพลเรือน',
    brief: 'ผู้รอดชีวิตคนสำคัญติดอยู่กลางเมือง ทีมต้องล้อมเขาไว้ตรงกลางแล้วพาเดินไปจุดรับตัวท้ายถนน ทหารจะสลับกันวิ่งทีละครึ่งทีม อีกครึ่งยืนยิงคุ้มกัน ถ้าพลเรือนตาย ภารกิจล้มเหลว',
    objective: 'พาพลเรือน (VIP) ไปถึงจุดรับตัวท้ายถนนอย่างปลอดภัย',
    reward: 'การันตีของแต่ง ELITE ขึ้นไป 1 ชิ้น + Salvage',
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
    reward: 'miniboss การันตี SPEC-OPS ขึ้นไป + ม้วนรางวัลเพิ่มอีก 1',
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
    reward: 'ม้วนแบบบอส 2 ครั้ง (มีโอกาส PROTOTYPE) + 35% ได้ปืนหายากเข้า Vault ถาวร',
    risk: 4,
    unlockWave: 6,
    maxTeam: 3,
    hpWaveBonus: 4,
  },
};
export const SIDE_OP_ORDER: SideOpId[] = ['salvage', 'convoy', 'hunt', 'blacksite'];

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
  FLANK_PCT: { salvage: 0.25, convoy: 0.3, hunt: 0.25, blacksite: 0.35 } as Record<SideOpId, number>,
  REAR_PCT: { salvage: 0.2, convoy: 0.25, hunt: 0.15, blacksite: 0.3 } as Record<SideOpId, number>,
};

/** Spawn schedule for an op at the given main-wave number */
export function buildSideOpQueue(id: SideOpId, wave: number): { type: EnemyTypeId; delay: number }[] {
  const q: { type: EnemyTypeId; delay: number }[] = [];
  const pick = (w: [EnemyTypeId, number][]) => {
    let r = Math.random() * w.reduce((s, [, v]) => s + v, 0);
    for (const [k, v] of w) if ((r -= v) <= 0) return k;
    return w[0][0];
  };
  if (id === 'salvage') {
    // continuous trickle that thickens toward the end of the clock
    const dur = SIDE_OPS.salvage.duration!;
    let t = 1.5;
    while (t < dur - 4) {
      const frac = t / dur;
      q.push({ type: pick([['SHAM', 6], ['RUN', 2 + frac * 4], ['SPIT', wave >= 3 ? 1 : 0], ['BOMB', wave >= 4 ? frac * 1.5 : 0]]), delay: t });
      // ~30 contacts on an early break, ~45 later; the last third is the dangerous (and rich) part
      t += Math.max(0.75, 2.8 - frac * 1.9) * (wave <= 3 ? 1.3 : 1) * (0.7 + Math.random() * 0.6);
    }
  } else if (id === 'convoy') {
    // a steady stream for the whole walk, in small packs out of the cross streets
    let t = 2;
    let i = 0;
    while (t < 170) {
      q.push({ type: pick([['SHAM', 5], ['RUN', 3], ['SPIT', 1.2], ['BOMB', 1], ['ARMR', wave >= 5 ? 0.8 : 0]]), delay: t });
      t += i % 5 === 4 ? 4 + Math.random() * 3 : 0.4 + Math.random() * 0.6;
      i++;
    }
  } else if (id === 'hunt') {
    for (let i = 0; i < 12 + wave; i++) q.push({ type: pick([['SHAM', 5], ['RUN', 3], ['SPIT', 1]]), delay: 0.8 + i * 0.6 });
    q.push({ type: 'JUG', delay: 9 });
    for (let i = 0; i < 10; i++) q.push({ type: pick([['SHAM', 4], ['RUN', 3]]), delay: 14 + i * 0.5 });
    if (Math.random() < 0.3) q.push({ type: 'JUG', delay: 24 });
  } else {
    for (let i = 0; i < 40 + wave * 2; i++)
      q.push({ type: pick([['SHAM', 3], ['RUN', 3], ['SPIT', 1.5], ['BOMB', 1.5], ['ARMR', 2]]), delay: 0.8 + i * 0.42 + Math.floor(i / 10) * 3 });
    q.push({ type: 'JUG', delay: 12 });
    q.push({ type: 'JUG', delay: 26 });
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
  kia: string[];
  hostiles: number;
  /** route ops: 0..1 of the way to the end of the alley / the pickup point */
  progress: number | null;
  /** campaign: flood / fire clock (s) and the district mission being played */
  hazard?: 'flood' | 'fire' | null;
  hazardLeft?: number | null;
  mission?: import('./campaign').ZoneMission | null;
}

export interface SideOpResult {
  id: SideOpId;
  outcome: 'success' | 'withdraw' | 'wiped' | 'failed';
  gained: { attachmentId: string; tier: AttachmentTier }[];
  salvage: number;
  vaultWeapon: { baseId: string; tier: 1 | 2 | 3 } | null;
  kia: string[];
  wounded: string[];
}
