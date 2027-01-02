import { type AttachmentTier, type EnemyTypeId } from '../config/balance';
import { isOldCallsign, nameForOldSoldier } from './names';
import { advanceBase, baseEffects, newBase, type BaseState } from './fobBase';
import type { SideOpId } from './sideops';
import { GUN_MISSIONS } from './gunMissions';
import { DISTRICTS, type DistrictRule } from './districts';
import { SAK_GUN, districtGun, newGunState, ownsGun, rollTruck, withoutFallen, type GunHolders, type GunState } from './guns';
import { noteSeen, type EventId } from './events';
import { rollConditions, type ConditionId, type MissionConditions } from './conditions';

// ============================================================================
// OPERATION RECLAIM — campaign layer (persists in localStorage 'thermal9.campaign.v1', synced with the account)
//
//  • A seeded city of 3×3 districts: the landing zone (LZ) on one edge, the HIVE in the far opposite district,
//    seven infected districts in between. Districts connect 4-ways; a few roads are cut (blown bridges).
//  • One turn = one operation: CAPTURE an infected district next to one of ours (3–5 waves, nest boss on the
//    last wave), or DEFEND a district under counterattack (2 waves).
//  • After every turn, our districts that border infected ones build up THREAT; at 4 a counterattack starts and
//    must be beaten back within 2 turns or the district falls.
//  • Each district has 2 side missions (rescue / intel / demolition). They are COMPULSORY: one in the break after
//    wave 1, one in the break before the boss wave (the Hive: recon after wave 2); deploy is locked until played.
//    Losing one costs its reward plus a boss-side penalty (MISSION_FAIL). Endless keeps optional side ops.
//    flood and fire districts put a hazard clock on them (exfil before it runs out or lose the haul).
//  • Commander RANK (campaign XP) brings attachment crates, recruits and extra squad slots, and gates the Hive.
//  • Good guns are one of a kind (guns.ts): a district's boss or mission holds its named gun, and the supply truck
//    comes to FOB Anchor after every captured district.
//  • The squad, its guns, loot, salvage and FOB upgrades carry from district to district (roster snapshot).
//
// Pure data + rules: the engine runs the fights, campaign.ts decides what they mean.
// Design doc: https://claude.ai/artifact/XGnEFixJRm6DRsc1SeXQC5
// ============================================================================

export type Archetype = 'residential' | 'market' | 'industrial' | 'harbor' | 'hospital' | 'downtown' | 'hive' | 'lz';
export type Hazard = 'flood' | 'fire' | null;
export type ZoneMission = 'rescue' | 'intel' | 'demo' | 'recon' | 'scavenge' | 'home' | 'cache';
export type ZoneStatus = 'player' | 'enemy' | 'contested';
export type OpKind = 'capture' | 'defend';

export const ARCHETYPES: Record<Archetype, { name: string; th: string; hazard: Hazard; missions: ZoneMission[] }> = {
  lz: { name: 'Landing Zone', th: 'ฐานส่งกำลัง', hazard: null, missions: [] },
  residential: { name: 'Residential', th: 'ย่านที่พักอาศัย', hazard: 'flood', missions: ['rescue', 'intel'] },
  market: { name: 'Market', th: 'ย่านตลาด', hazard: 'fire', missions: ['intel', 'demo'] },
  industrial: { name: 'Industrial', th: 'นิคมอุตสาหกรรม', hazard: 'fire', missions: ['demo', 'rescue'] },
  harbor: { name: 'Harbor', th: 'ท่าเรือ', hazard: 'flood', missions: ['rescue', 'demo'] },
  hospital: { name: 'Hospital', th: 'โรงพยาบาล', hazard: null, missions: ['rescue', 'intel'] },
  downtown: { name: 'Downtown', th: 'ใจกลางเมือง', hazard: null, missions: ['intel', 'demo'] },
  hive: { name: 'The Hive', th: 'รังใหญ่', hazard: null, missions: ['recon'] },
};

export const HAZARDS: Record<'flood' | 'fire', { name: string; th: string }> = {
  flood: { name: 'FLOOD', th: 'น้ำกำลังท่วม' },
  fire: { name: 'FIRE', th: 'ไฟกำลังลาม' },
};

/** each campaign mission is played on an existing side-op ruleset (sideops.ts), framed for the campaign */
export const MISSIONS: Record<ZoneMission, { code: string; name: string; th: string; base: SideOpId; brief: string; reward: string; risk: number }> = {
  rescue: {
    code: 'RS',
    name: 'Rescue',
    th: 'ช่วยตัวประกัน',
    base: 'convoy',
    brief: 'ผู้รอดชีวิตติดอยู่ในเขตนี้ ล้อมเขาไว้แล้วพาไปจุดรับตัว (exfil) ท้ายถนน',
    reward: 'ทหารใหม่ 1 นายเข้าหน่วยฟรี (ทีมเต็ม: +200 Salvage)',
    risk: 2,
  },
  intel: {
    code: 'IN',
    name: 'Intel',
    th: 'เก็บข่าวกรอง',
    base: 'salvage',
    brief: 'กวาดซอยหลังเมืองหาเอกสารและฮาร์ดไดรฟ์ที่บอกทางเข้ารัง ไปให้ถึงท้ายซอย ระหว่างทางเจอของก็เลือกค้นได้',
    reward: 'รู้ทางเข้ารัง: เขตนี้ใช้วันน้อยลง 1 (ถ้าถึงวันบอสแล้ว: ศัตรูวันบอส -20%) + เห็นจุดอ่อนบอส (ดาเมจใส่บอส +25%)',
    risk: 2,
  },
  demo: {
    code: 'DM',
    name: 'Demolition',
    th: 'ระเบิดคลังกระสุน',
    base: 'hunt',
    brief: 'คลังกระสุนที่ฝูงยึดไว้มี Juggernaut เฝ้าอยู่ ฆ่ามันแล้วเคลียร์พื้นที่เพื่อวางระเบิด',
    reward: 'วันที่เหลือในเขตนี้ศัตรูลดลง 20%',
    risk: 3,
  },
  recon: {
    code: 'HR',
    name: 'Hive Recon',
    th: 'เจาะรัง',
    base: 'blacksite',
    brief: 'บุกฐานวิจัยที่อยู่ใต้รังใหญ่ หมอกหนา ศัตรูเกราะหนา',
    reward: 'เลือกรางวัล 1 ใน 3 (ของแต่ง ELITE) + ปืน Carl Gustaf และกล้องต้นแบบ XM157',
    risk: 4,
  },
  scavenge: {
    code: 'SC',
    name: 'Scavenge',
    th: 'ค้นของในซอย',
    base: 'scavenge',
    brief: 'ซอยหนึ่งในเขตนี้ยังไม่มีใครค้น เจอของแล้วหยุด เลือกเองว่าจะค้นหรือเดินต่อ',
    reward: 'ของที่ค้นเจอทั้งหมด',
    risk: 0,
  },
  home: {
    code: 'HM',
    name: 'Going Home',
    th: 'กลับบ้านจ่า',
    base: 'home',
    brief: 'บ้านของจ่าศักดิ์อยู่ในซอยนี้ ปืนที่เขาทิ้งไว้ให้ครอบครัวอาจยังอยู่ ทีมต้องคุมหน้าบ้านไว้ระหว่างที่มีคนเข้าไปหา',
    reward: 'ลูกโม่ของจ่าศักดิ์',
    risk: 2,
  },
  // the district's own named gun: another place and another way to play for each (gunMissions.ts), see missionInfo
  cache: {
    code: 'NG',
    name: 'Named Gun',
    th: 'ปืนของเขตนี้',
    base: 'vet',
    brief: 'มีปืนอยู่ในเขตนี้หนึ่งกระบอก',
    reward: 'ปืนที่มีกระบอกเดียว',
    risk: 2,
  },
};

/** a mission as it is played in a district whose named gun is `gun` */
export function missionInfo(m: ZoneMission, gun?: string | null): (typeof MISSIONS)[ZoneMission] {
  const g = m === 'cache' && gun ? GUN_MISSIONS[gun] : null;
  return g ? { ...MISSIONS.cache, code: g.code, name: g.name, th: g.th, base: g.op, brief: g.brief, reward: g.reward } : MISSIONS[m];
}

export interface Zone {
  id: number;
  gx: number;
  gy: number;
  name: string;
  archetype: Archetype;
  /** 0 = LZ, 1..4 = distance from the LZ (capped), 5 = Hive */
  tier: number;
  neighbors: number[];
  mapSeed: number;
  hazard: Hazard;
  missions: ZoneMission[];
}

export interface City {
  seed: number;
  zones: Zone[];
  lzId: number;
  hiveId: number;
}

export interface ZoneState {
  status: ZoneStatus;
  threat: number;
  /** turns left to answer a counterattack */
  deadline: number;
  everCaptured: boolean;
  missionsDone: ZoneMission[];
}

/** Context the engine runs a campaign op with (also readable by the map generator) */
export interface CampaignOp {
  zoneId: number;
  kind: OpKind;
  name: string;
  archetype: Archetype;
  hazard: Hazard;
  tier: number;
  mapSeed: number;
  /** engine wave number the op starts at (difficulty) and the last wave of the op */
  firstWave: number;
  finalWave: number;
  boss: 'mini' | 'major';
  /** mission ids still available in this op */
  missions: ZoneMission[];
  missionsDone: ZoneMission[];
  /** missions the player may take on top (scavenge, home), and the ones already played, won or lost; missing = older save */
  optional?: ZoneMission[];
  optionalDone?: ZoneMission[];
  /** the named gun that lies in this district (guns.ts); null = none, missing = older save */
  gun?: string | null;
  /** enemy count multiplier for main waves (demolition success) */
  countMult: number;
  /** the first district of the campaign: a lighter boss */
  first?: boolean;
  /** forced missions that were attempted and lost (withdrawn / wiped / failed): no reward, see MISSION_FAIL */
  missionsFailed?: ZoneMission[];
  /** nest-boss wave contact multiplier (a failed demolition leaves the dump to the boss: 1.2) */
  bossCountMult?: number;
  /** intel located the nest boss's weak point: it takes WEAK_POINT_MULT damage */
  weakPoint?: boolean;
  /** what the district forces on the FOB's defence (districts.ts); null = nothing, missing = an op from an older save */
  rule?: DistrictRule | null;
  /** the infected this district is known for */
  signature?: EnemyTypeId | null;
  /** what makes each mission different (conditions.ts); missing = none (first district, Hive, older save) */
  conditions?: Partial<Record<ZoneMission, MissionConditions>>;
  /** operator ids killed during this op: they stay dead even if the op is lost (permadeath) */
  kia?: number[];
}

export interface CampaignState {
  v: 1;
  seed: number;
  startedAt: number;
  turn: number;
  xp: number;
  /** highest rank whose rewards have been granted */
  rankPaid: number;
  zones: ZoneState[];
  /** engine SaveData of the squad between ops (null = fresh squad) */
  roster: unknown | null;
  /** an op in progress: its context + the last wave-clear checkpoint (engine SaveData) */
  active: { op: CampaignOp; checkpoint: unknown | null } | null;
  /** rewards waiting to be issued at the start of the next op */
  pending: RankReward[];
  log: string[];
  won: boolean;
  /** turns before the next counterattack may start (keeps the front from locking the player in defence) */
  calm?: number;
  /** FOB Anchor rooms (fobBase.ts); created on first look */
  base?: BaseState;
  /** the supply truck, named guns left behind, guns to show on the map (guns.ts); created on first look */
  guns?: GunState;
  /** forced condition of the last mission played: the next one gets another */
  lastCondition?: ConditionId | null;
  /** mid-mission events met in this round of them all, and how many of Dr. Pim's calls were heard (events.ts) */
  eventsSeen?: EventId[];
  pimCalls?: number;
  /** Story scene ids already seen in this campaign (migrated to [] for old saves) */
  storySeen: string[];
  /** Number of intel missions succeeded (drives intel story triggers & ending check) */
  intelFound: number;
  /** จ่าศักดิ์ has been home (the scene plays, and later lines may refer to it) */
  homeVisited?: boolean;
  /** named guns brought home by the districts' `cache` missions (their scenes play) */
  gunMissionsDone?: string[];
  /** campaign day of the last conversation in a prep break: small talk waits for the next one */
  talkDay?: number;
  /** Campaign days fought so far, across all districts (drives the 'day' story conversations) */
  daysStarted?: number;
  /** Whether Mission 0 tutorial has been completed or skipped on this campaign */
  mission0Done?: boolean;
  /** Whether Sgt. Sak survived Mission 0 and joined the roster */
  sakRecruited?: boolean;
  /** S7: Final campaign ending outcome recorded after podium choice */
  endingOutcome?: import('./ending').EndingOutcome;
}

// ---------------------------------------------------------------- ranks
export interface RankReward {
  kind: 'attachment' | 'recruit' | 'salvage';
  tier?: AttachmentTier;
  amount?: number;
}
export interface CommanderRank {
  code: string;
  name: string;
  th: string;
  xp: number;
  /** extra squad slots on top of the barracks */
  squadBonus: number;
  rewards: RankReward[];
  unlockText: string;
}

export const COMMANDER_RANKS: CommanderRank[] = [
  { code: '2LT', name: 'Second Lieutenant', th: 'ร้อยตรี', xp: 0, squadBonus: 0, rewards: [], unlockText: 'เริ่มต้น' },
  { code: '1LT', name: 'First Lieutenant', th: 'ร้อยโท', xp: 150, squadBonus: 0, rewards: [{ kind: 'attachment', tier: 'tactical' }], unlockText: 'ของแต่ง TACTICAL' },
  { code: 'CPT', name: 'Captain', th: 'ร้อยเอก', xp: 400, squadBonus: 1, rewards: [{ kind: 'recruit' }], unlockText: 'ทีม +1 ที่ · ทหารใหม่ 1 นาย' },
  { code: 'MAJ', name: 'Major', th: 'พันตรี', xp: 750, squadBonus: 1, rewards: [{ kind: 'attachment', tier: 'spec' }], unlockText: 'ของแต่ง SPEC-OPS' },
  { code: 'LTC', name: 'Lieutenant Colonel', th: 'พันโท', xp: 1150, squadBonus: 2, rewards: [{ kind: 'recruit' }], unlockText: 'ทีม +1 ที่ · ทหารใหม่ 1 นาย · บุก HIVE ได้' },
  { code: 'COL', name: 'Colonel', th: 'พันเอก', xp: 1700, squadBonus: 2, rewards: [{ kind: 'attachment', tier: 'elite' }], unlockText: 'ของแต่ง ELITE' },
  { code: 'MG', name: 'Major General', th: 'พลตรี', xp: 2600, squadBonus: 2, rewards: [{ kind: 'attachment', tier: 'elite' }], unlockText: 'ของแต่ง ELITE' },
];

/** rank index (0-based) needed to assault the Hive */
export const HIVE_RANK = 4;

export const CAMPAIGN_RULES = {
  XP_CAPTURE_PER_TIER: 120,
  XP_DEFEND: 80,
  XP_MISSION_PER_RISK: 40,
  XP_HIVE: 500,
  THREAT_COUNTER: 4,
  COUNTER_DEADLINE: 2,
  /** after a counterattack starts, this many turns pass before another can */
  CALM_TURNS: 2,
  SUPPLY_PER_ZONE: 40,
  DEFEAT_SALVAGE_LOSS: 0.3,
  DEFEND_WAVES: 2,
  /** waves and starting wave per tier (tier 5 = Hive). Most cities have no tier 4, so the Hive is usually fought
   *  right after tier 3 (waves 6-9): it opens 3 waves above that, the same step as between the other tiers */
  TIER_WAVES: { 1: 3, 2: 4, 3: 4, 4: 5, 5: 5 } as Record<number, number>,
  TIER_FIRST_WAVE: { 1: 1, 2: 3, 3: 6, 4: 9, 5: 12 } as Record<number, number>,
  /** hazard clock for side missions without their own timer (s) */
  HAZARD_SECONDS: { convoy: 210, hunt: 110, blacksite: 150 } as Partial<Record<SideOpId, number>>,
  /** forced missions: a 2-mission district plays one after wave 1 and one in the break before the boss wave;
   *  the Hive's single recon comes after wave 2 */
  HIVE_MISSION_AFTER: 2,
  /** size of the Hive's horde by day: day 3 comes right after the recon, with soldiers hurt or lost, and day 4 is a
   *  wave 15, which is a small one everywhere; this keeps every day a little heavier than the one before */
  HIVE_HORDE: [1, 1, 0.88, 1.25, 1],
  /** the first district's Juggernaut meets pistols and SMGs, as early as day 2 when the intel was found */
  FIRST_BOSS_HP: 0.7,
  WEAK_POINT_MULT: 1.25,
  FAILED_DEMO_BOSS_MULT: 1.2,
  /** intel found right before the boss day (no day left to skip): fewer contacts on it instead */
  LATE_INTEL_BOSS_MULT: 0.8,
};

/** horde multiplier of a Hive day (1 in every other district) */
export const hiveHorde = (op: CampaignOp, wave: number) => (op.archetype === 'hive' ? CAMPAIGN_RULES.HIVE_HORDE[wave - op.firstWave] ?? 1 : 1);

/** what losing a forced mission costs, on top of its reward (shown in the side-op panel) */
export const MISSION_FAIL: Record<ZoneMission, string> = {
  rescue: 'ไม่ได้ทหารใหม่',
  intel: 'ไม่รู้ทางลัด และไม่เห็นจุดอ่อนบอส',
  demo: 'วันบอสศัตรูเพิ่ม +20%',
  recon: 'ไม่ได้รางวัล ELITE',
  scavenge: 'ไม่ได้ของที่ค้นไว้',
  home: 'ลูกโม่จะไปโผล่บนรถเสบียงในราคาแพง',
  cache: 'ปืนจะไปโผล่บนรถเสบียงในราคาแพง',
};

/**
 * Campaign side missions are compulsory: the next wave (engine wave number about to be deployed) at which
 * mission slot i must have been played. null = no mission is due before `nextWave`.
 */
export function missionDueWave(op: CampaignOp, slot: number): number | null {
  const resolved = op.missionsDone.length + (op.missionsFailed?.length ?? 0);
  const total = resolved + op.missions.length;
  if (op.kind !== 'capture' || slot >= total) return null;
  if (total >= 2) return slot === 0 ? Math.min(op.firstWave + 1, op.finalWave) : op.finalWave;
  return op.archetype === 'hive' ? Math.min(op.firstWave + CAMPAIGN_RULES.HIVE_MISSION_AFTER, op.finalWave) : op.finalWave;
}

/** true when a district mission must be played before `nextWave` can be deployed */
export function missionDue(op: CampaignOp | null | undefined, nextWave: number) {
  if (!op || !op.missions.length) return false;
  const resolved = op.missionsDone.length + (op.missionsFailed?.length ?? 0);
  const at = missionDueWave(op, resolved);
  return at !== null && nextWave >= at;
}

/** the wave before which the next forced mission comes (for the HUD), or null when none is left */
export function nextMissionWave(op: CampaignOp | null | undefined) {
  if (!op || !op.missions.length) return null;
  return missionDueWave(op, op.missionsDone.length + (op.missionsFailed?.length ?? 0));
}

export function rankIndex(xp: number) {
  let r = 0;
  for (let i = 0; i < COMMANDER_RANKS.length; i++) if (xp >= COMMANDER_RANKS[i].xp) r = i;
  return r;
}

// ---------------------------------------------------------------- city generation
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAME_PARTS = {
  residential: ['Sai Mai', 'Bang Khen', 'Lat Phrao', 'Nong Chok', 'Min Buri'],
  market: ['Chatuchak', 'Pratunam', 'Yaowarat', 'Bang Rak', 'Talat Noi'],
  industrial: ['Lat Krabang', 'Bang Phli', 'Samut Works', 'Rail Yard', 'Bang Na'],
  harbor: ['Khlong Toei', 'Port Sector', 'River Docks', 'Pak Nam', 'Tha Tien'],
  hospital: ['Siriraj', 'Ramathibodi', 'Medical Ring', 'Chula Block', 'Rajavithi'],
  downtown: ['Silom', 'Sathorn', 'Asok', 'Ploenchit', 'Ratchada'],
} as Record<string, string[]>;

const GRID = 3;
const idOf = (gx: number, gy: number) => gy * GRID + gx;

/** BFS distances over the zone graph */
export function distances(zones: Zone[], from: number): number[] {
  const d = zones.map(() => Infinity);
  d[from] = 0;
  const q = [from];
  while (q.length) {
    const z = q.shift()!;
    for (const n of zones[z].neighbors) if (d[n] === Infinity) {
      d[n] = d[z] + 1;
      q.push(n);
    }
  }
  return d;
}

export function generateCity(seed: number): City {
  const R = rng(seed);
  // LZ on the middle of a random edge, Hive in the farthest district (ties broken randomly)
  const edges: [number, number][] = [[1, 2], [1, 0], [0, 1], [2, 1]];
  const [lx, ly] = edges[Math.floor(R() * edges.length)];
  const zones: Zone[] = [];
  for (let gy = 0; gy < GRID; gy++)
    for (let gx = 0; gx < GRID; gx++)
      zones.push({ id: idOf(gx, gy), gx, gy, name: '', archetype: 'residential', tier: 0, neighbors: [], mapSeed: (R() * 2 ** 31) >>> 0, hazard: null, missions: [] });
  // full 4-way grid, then cut up to 2 roads while everything stays connected
  const roads: [number, number][] = [];
  for (let gy = 0; gy < GRID; gy++)
    for (let gx = 0; gx < GRID; gx++) {
      if (gx + 1 < GRID) roads.push([idOf(gx, gy), idOf(gx + 1, gy)]);
      if (gy + 1 < GRID) roads.push([idOf(gx, gy), idOf(gx, gy + 1)]);
    }
  const link = () => {
    for (const z of zones) z.neighbors = [];
    for (const [a, b] of roads) {
      zones[a].neighbors.push(b);
      zones[b].neighbors.push(a);
    }
  };
  link();
  const lzId = idOf(lx, ly);
  for (let cut = 0, tries = 0; cut < 2 && tries < 20; tries++) {
    const i = Math.floor(R() * roads.length);
    const [removed] = roads.splice(i, 1);
    link();
    if (distances(zones, lzId).some((v) => v === Infinity)) {
      roads.splice(i, 0, removed);
      link();
    } else cut++;
  }
  const dist = distances(zones, lzId);
  const far = Math.max(...dist);
  const farthest = zones.filter((z) => dist[z.id] === far);
  const hiveId = farthest[Math.floor(R() * farthest.length)].id;
  // archetypes: shuffle a pool so every city has a mix
  const pool: Archetype[] = ['residential', 'market', 'industrial', 'harbor', 'hospital', 'downtown', 'residential'];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // downtown sits as close to the Hive as possible (the city centre falls first)
  const used = new Set<string>();
  let k = 0;
  for (const z of zones) {
    if (z.id === lzId) {
      z.archetype = 'lz';
      z.tier = 0;
      z.name = 'FOB Anchor';
    } else if (z.id === hiveId) {
      z.archetype = 'hive';
      z.tier = 5;
      z.name = 'The Hive';
    } else {
      z.archetype = pool[k++];
      z.tier = Math.max(1, Math.min(4, dist[z.id]));
      const names = NAME_PARTS[z.archetype].filter((n) => !used.has(n));
      z.name = names[Math.floor(R() * names.length)];
      used.add(z.name);
    }
    const a = ARCHETYPES[z.archetype];
    z.hazard = a.hazard;
    z.missions = [...a.missions];
  }
  return { seed, zones, lzId, hiveId };
}

// ---------------------------------------------------------------- level-design checks (see scripts/check-campaign.ts)
/** soft-lock / reachability / pacing problems for a city; empty = it passes */
export function cityProblems(city: City): string[] {
  const out: string[] = [];
  const dist = distances(city.zones, city.lzId);
  if (dist.some((d) => d === Infinity)) out.push('a district is unreachable from the LZ');
  if (city.zones[city.lzId].neighbors.includes(city.hiveId)) out.push('the Hive borders the LZ');
  // rank gate: capture XP alone (no side missions, no defences) must reach the Hive rank
  const captureXp = city.zones.filter((z) => z.tier >= 1 && z.tier <= 4).reduce((s, z) => s + z.tier * CAMPAIGN_RULES.XP_CAPTURE_PER_TIER, 0);
  if (captureXp < COMMANDER_RANKS[HIVE_RANK].xp) out.push(`capture XP ${captureXp} < Hive rank ${COMMANDER_RANKS[HIVE_RANK].xp}`);
  // difficulty never drops along a shortest route LZ → Hive
  const path: number[] = [city.hiveId];
  while (path[0] !== city.lzId) {
    const cur = path[0];
    const prev = city.zones[cur].neighbors.find((n) => dist[n] === dist[cur] - 1);
    if (prev === undefined) break;
    path.unshift(prev);
  }
  for (let i = 1; i < path.length; i++)
    if (city.zones[path[i]].tier < city.zones[path[i - 1]].tier) out.push(`difficulty drops on the route at ${city.zones[path[i]].name}`);
  for (const z of city.zones) if (z.tier >= 1) for (const p of zonePacingProblems(z.tier)) out.push(`${z.name}: ${p}`);
  return out;
}

/** beats of one capture op: each wave is a beat, PREP breaks are rests, the last wave is the climax */
export function zoneBeats(tier: number) {
  const n = CAMPAIGN_RULES.TIER_WAVES[tier];
  const beats: { type: 'teach' | 'combat' | 'rest' | 'climax'; intensity: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) beats.push({ type: 'rest', intensity: 0.15 });
    const last = i === n - 1;
    beats.push({ type: i === 0 ? 'teach' : last ? 'climax' : 'combat', intensity: last ? 1 : 0.3 + (0.5 * i) / Math.max(1, n - 1) });
  }
  return beats;
}

/** the level-design skill's pacing check, applied to a zone op */
export function zonePacingProblems(tier: number, high = 0.7, maxHighRun = 2) {
  const beats = zoneBeats(tier);
  const out: string[] = [];
  let run = 0;
  beats.forEach((b, i) => {
    run = b.intensity >= high ? run + 1 : 0;
    if (run > maxHighRun) out.push(`${run} high-intensity beats in a row`);
    if (b.type === 'climax' && (i === 0 || beats[i - 1].type !== 'rest')) out.push('no rest before the climax');
  });
  if (beats[0]?.type !== 'teach') out.push('op does not open with a teach beat');
  return out;
}

// ---------------------------------------------------------------- state
const KEY = 'thermal9.campaign.v1';
let cache: CampaignState | null = null;
let cityCache: City | null = null;

/** Sgt. Sak's name in the squad */
export const SAK_CALLSIGN = 'จ่าศักดิ์';

/**
 * Old saves: soldiers with an English callsign get a Thai name and keep their level, class, gun and kills.
 * That includes "THANA": he is the commander and never a squad member, so that soldier becomes an ordinary one.
 */
export function fixSquadNames(squad: unknown) {
  const ops = (squad as { operators?: { id: number; callsign?: string; portraitSeed?: number }[] } | null | undefined)?.operators;
  if (!Array.isArray(ops)) return;
  for (const o of ops) {
    if (isOldCallsign(o.callsign)) o.callsign = nameForOldSoldier(o.id, o.portraitSeed);
    else if (o.callsign === 'SGT SAK' || o.callsign === 'SAK // จ่าศักดิ์') o.callsign = SAK_CALLSIGN;
  }
}

function readKey(k: string): CampaignState | null {
  try {
    const raw = localStorage.getItem(k);
    const c = raw ? (JSON.parse(raw) as CampaignState) : null;
    if (!c || c.v !== 1 || !Array.isArray(c.zones)) return null;
    if (!Array.isArray(c.storySeen)) c.storySeen = [];
    if (typeof c.intelFound !== 'number' || !Number.isFinite(c.intelFound)) c.intelFound = 0;
    if (typeof c.mission0Done !== 'boolean') c.mission0Done = c.turn > 1 || c.xp > 0;
    if (typeof c.sakRecruited !== 'boolean') c.sakRecruited = c.mission0Done;
    fixSquadNames(c.roster);
    fixSquadNames(c.active?.checkpoint);
    return c;
  } catch {
    return null;
  }
}

const COMPLETED_KEY = 'thermal9.campaignCompleted';
const MISSION0_KEY = 'thermal9.mission0Completed';

/** Whether any campaign slot has already finished Mission 0 (allows skipping on subsequent runs) */
export function mission0CompletedEver(): boolean {
  try {
    if (localStorage.getItem(MISSION0_KEY) === '1') return true;
  } catch {
    /* storage unavailable */
  }
  return !!getCampaign()?.mission0Done;
}

/** Mark Mission 0 finished (or skipped) and recruit Sgt. Sak into the campaign starter roster */
export function completeMission0(skipped = false) {
  const c = getCampaign();
  if (c) {
    c.mission0Done = true;
    c.sakRecruited = true;
    c.log.unshift(
      skipped
        ? 'T1 · ข้าม Mission 0 — จ่าศักดิ์พร้อมร่วมหน่วยที่ FOB Anchor'
        : 'T1 · Mission 0 เสร็จสิ้น — จ่าศักดิ์เข้าร่วมหน่วยที่ FOB Anchor',
    );
    saveCampaign();
  }
  try {
    localStorage.setItem(MISSION0_KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

/** Endless mode unlocks once any campaign has been won (kept apart from the campaign so a new one doesn't relock it) */
export function campaignCompleted(): boolean {
  try {
    if (localStorage.getItem(COMPLETED_KEY) === '1') return true;
  } catch {
    /* storage unavailable */
  }
  return !!getCampaign()?.won;
}

function markCampaignCompleted() {
  try {
    localStorage.setItem(COMPLETED_KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

/** the campaign, or its last good copy if the main one is unreadable (save-systems: keep a .bak) */
export function getCampaign(): CampaignState | null {
  if (cache) return cache;
  cache = readKey(KEY);
  if (!cache) {
    let hasMain = false;
    try {
      hasMain = localStorage.getItem(KEY) !== null;
    } catch {
      /* storage unavailable */
    }
    if (hasMain) cache = readKey(KEY + '.bak');
  }
  return cache;
}

export function getCity(): City | null {
  const c = getCampaign();
  if (!c) return null;
  if (!cityCache || cityCache.seed !== c.seed) cityCache = generateCity(c.seed);
  return cityCache;
}

/** A campaign day (wave) has started: count it for the between-day conversations */
export function noteCampaignDay() {
  const c = getCampaign();
  if (!c) return;
  c.daysStarted = (c.daysStarted ?? 0) + 1;
  saveCampaign();
}

export function saveCampaign() {
  if (!cache) return;
  try {
    const prev = localStorage.getItem(KEY);
    if (prev && readKey(KEY)) localStorage.setItem(KEY + '.bak', prev);
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable */
  }
}

const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;
let queuedSeed = randomSeed();
/** The city the next new campaign will get: chosen early so the loading screen can prepare its map */
export const nextCampaignSeed = () => queuedSeed;
function takeSeed() {
  const s = queuedSeed;
  queuedSeed = randomSeed();
  return s;
}

export function newCampaign(seed = takeSeed()): CampaignState {
  const city = generateCity(seed);
  cityCache = city;
  cache = {
    v: 1,
    seed,
    startedAt: Date.now(),
    turn: 1,
    xp: 0,
    rankPaid: 0,
    zones: city.zones.map((z) => ({ status: z.id === city.lzId ? 'player' : 'enemy', threat: 0, deadline: 0, everCaptured: z.id === city.lzId, missionsDone: [] })),
    roster: null,
    active: null,
    pending: [],
    log: ['OPERATION RECLAIM — กองกำลังลงจอดที่ FOB Anchor'],
    won: false,
    storySeen: [],
    intelFound: 0,
    mission0Done: false,
    sakRecruited: false,
  };
  saveCampaign();
  return cache;
}

/** Record the player's S7 campaign ending branch */
export function recordEnding(outcome: import('./ending').EndingOutcome) {
  const c = getCampaign();
  if (!c) return;
  c.endingOutcome = outcome;
  saveCampaign();
}

export function abandonCampaign() {
  cache = null;
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(KEY + '.bak');
  } catch {
    /* storage unavailable */
  }
}

export const currentRank = () => rankIndex(getCampaign()?.xp ?? 0);
export const campaignSquadBonus = () => COMMANDER_RANKS[currentRank()].squadBonus + baseEffects(getCampaign()?.base).squad;

// ---------------------------------------------------------------- FOB base (rooms in fobBase.ts)
/** the campaign's base, created on first look */
export function campaignBase(): BaseState | null {
  const c = getCampaign();
  if (!c) return null;
  if (!c.base) {
    c.base = newBase();
    saveCampaign();
  }
  return c.base;
}
/** the squad's salvage between ops (null before the first op: no roster yet) */
export function campaignSalvage(): number | null {
  const r = getCampaign()?.roster as { scrap?: number } | null | undefined;
  return r && typeof r.scrap === 'number' ? r.scrap : null;
}
/** pay for a base job from the squad's salvage (or take a refund with a negative cost) */
export function spendCampaignSalvage(cost: number) {
  const r = getCampaign()?.roster as { scrap?: number } | null | undefined;
  if (!r || typeof r.scrap !== 'number') return false;
  if (cost > r.scrap) return false;
  r.scrap -= cost;
  saveCampaign();
  return true;
}
/** effects of the base for the engine at op start */
export const campaignBaseEffects = () => baseEffects(getCampaign()?.base);

// ---------------------------------------------------------------- guns: supply truck and one-of-a-kind guns (guns.ts)
export function campaignGuns(): GunState {
  const c = getCampaign();
  return c ? (c.guns ??= newGunState()) : newGunState();
}
/** the squad and its storage between ops */
const rosterGuns = () => getCampaign()?.roster as (GunHolders & { scrap: number; uidCounter: number }) | null | undefined;
/** does the squad own this gun between ops */
export function campaignOwns(id: string) {
  const r = rosterGuns();
  return !!r && ownsGun(r, id);
}
/** the named gun still lying in a district they hold (null = none, or ours already) */
export function gunLeft(city: City, camp: CampaignState, id: number): string | null {
  const gun = camp.zones[id].status === 'enemy' ? districtGun(city, id) : null;
  return gun && !campaignOwns(gun) ? gun : null;
}

/** put a gun into the squad's storage between ops and show it on the map */
function deliverGun(id: string, from: string) {
  const r = rosterGuns();
  if (!r) return false;
  r.inventoryWeapons.push({ uid: `W_${r.uidCounter++}`, baseId: id, mk: 1, attachments: [] });
  campaignGuns().reveals.push({ id, from });
  return true;
}
/** why this offer on the truck can't be bought (null = it can) */
export function truckBlock(id: string): string | null {
  const offer = campaignGuns().truck?.offers.find((o) => o.id === id);
  if (!offer) return 'รถออกไปแล้ว';
  if (getCampaign()?.active) return 'จบภารกิจที่ค้างอยู่ก่อน';
  const have = campaignSalvage() ?? 0;
  return have < offer.price ? `Salvage ขาด ${offer.price - have}` : null;
}
/** one gun a truck: buying it sends the rest away */
export function buyFromTruck(id: string) {
  const g = campaignGuns();
  const offer = g.truck?.offers.find((o) => o.id === id);
  if (!offer || truckBlock(id) || !spendCampaignSalvage(offer.price)) return false;
  if (!offer.missed) g.bought.push(id);
  g.truck = null;
  deliverGun(id, offer.missed ? 'ตามกลับมาได้จากรถเสบียง' : 'ซื้อจากรถเสบียง');
  saveCampaign();
  return true;
}
/**
 * ศบฟ. sends its best rifle once the Hive assault is approved: it wants Thana to get to the core. Paid between ops
 * only, because a running op brings its own roster home.
 */
export function issueSpear() {
  const c = getCampaign();
  if (!c || c.won || c.active || currentRank() < HIVE_RANK) return false;
  const g = campaignGuns();
  if (g.spear || campaignOwns('SPEAR') || !deliverGun('SPEAR', 'ศบฟ. ส่งให้ก่อนบุกรัง')) return false;
  g.spear = true;
  saveCampaign();
  return true;
}
export function dismissGunReveal() {
  campaignGuns().reveals.shift();
  saveCampaign();
}
/** the district is ours: what was left in it turns up on the truck once, and the truck comes in */
function settleGuns(c: CampaignState, op: CampaignOp, lines: string[]) {
  const g = campaignGuns();
  if (op.kind === 'defend') {
    if (!g.m2 && !campaignOwns('M2') && deliverGun('M2', 'ป้องกันเขตที่ถูกตีกลับสำเร็จ')) {
      g.m2 = true;
      lines.push('ได้ปืนกล M2 ติดตั้งฐาน');
    }
    return;
  }
  if (op.archetype === 'hive') return;
  // the last truck has gone, and what it carried of the ones left behind is gone for good
  for (const o of g.truck?.offers ?? []) if (o.missed) g.missed = g.missed.filter((id) => id !== o.id);
  const gun = districtGun(getCity()!, op.zoneId);
  if (gun && !campaignOwns(gun) && !g.missed.includes(gun)) g.missed.push(gun);
  g.truck = rollTruck(g, campaignOwns);
  if (g.truck) lines.push('รถเสบียงเข้าฐานแล้ว ดูปืนได้ที่แผนที่เมือง');
}

/** why a zone can't be launched right now (null = it can) */
export function zoneBlock(zoneId: number): string | null {
  const c = getCampaign();
  const city = getCity();
  if (!c || !city) return 'ไม่มีแคมเปญ';
  if (c.won) return 'แคมเปญจบแล้ว';
  if (c.active) return 'มีภารกิจค้างอยู่ · กลับไปเล่นต่อก่อน';
  const z = city.zones[zoneId];
  const s = c.zones[zoneId];
  if (z.archetype === 'lz') return 'ฐานหลัก';
  if (s.status === 'player') return 'ยึดไว้แล้ว';
  if (s.status === 'contested') return null;
  if (!z.neighbors.some((n) => c.zones[n].status !== 'enemy')) return 'ต้องยึดเขตที่ติดกันก่อน';
  if (z.archetype === 'hive') {
    if (currentRank() < HIVE_RANK) return `ต้องได้ยศ ${COMMANDER_RANKS[HIVE_RANK].th} (${COMMANDER_RANKS[HIVE_RANK].code}) ก่อน`;
    const left = city.zones.filter((o) => o.tier >= 1 && o.tier <= 4 && !c.zones[o.id].everCaptured).length;
    if (left) return `ต้องยึดทุกเขตอย่างน้อยหนึ่งครั้งก่อน (เหลือ ${left})`;
  }
  return null;
}

const isFirstDistrict = () => !getCity()!.zones.some((z) => z.archetype !== 'lz' && getCampaign()!.zones[z.id].everCaptured);

/** the first district of a campaign is fought without a forced rule: the player is still learning the FOB */
export function zoneRule(zoneId: number): DistrictRule | null {
  const city = getCity();
  if (!city) return null;
  return isFirstDistrict() ? null : DISTRICTS[city.zones[zoneId].archetype]?.rule ?? null;
}

/** tonight's conditions for the district's missions: fixed for this turn, none in the first district and in the Hive */
function opConditions(z: Zone, missions: ZoneMission[], gun: string | null): CampaignOp['conditions'] {
  const c = getCampaign()!;
  if (z.archetype === 'hive' || isFirstDistrict()) return undefined;
  const out: CampaignOp['conditions'] = {};
  const taken: (ConditionId | null | undefined)[] = [c.lastCondition];
  missions.forEach((m, i) => {
    const seed = (z.mapSeed ^ Math.imul(c.turn * 8 + i, 0x85ebca6b)) >>> 0;
    out[m] = rollConditions(missionInfo(m, gun).base, seed, taken, z.hazard === 'flood' ? 'flood' : undefined);
    taken.push(out[m]!.forced);
  });
  return out;
}

/** a mission with this forced condition was played: the next district avoids it */
export function noteCondition(id: ConditionId) {
  const c = getCampaign();
  if (!c) return;
  c.lastCondition = id;
  saveCampaign();
}

/** a mid-mission event was met: it does not come back until the others have been */
export function noteEvent(id: EventId, heardPim = false) {
  const c = getCampaign();
  if (!c) return;
  c.eventsSeen = noteSeen(c.eventsSeen ?? [], id);
  if (heardPim) c.pimCalls = (c.pimCalls ?? 0) + 1;
  saveCampaign();
}

export function buildOp(zoneId: number): CampaignOp {
  const c = getCampaign()!;
  const z = getCity()!.zones[zoneId];
  const s = c.zones[zoneId];
  const kind: OpKind = s.status === 'contested' ? 'defend' : 'capture';
  const first = CAMPAIGN_RULES.TIER_FIRST_WAVE[z.tier];
  const waves = kind === 'defend' ? CAMPAIGN_RULES.DEFEND_WAVES : CAMPAIGN_RULES.TIER_WAVES[z.tier];
  // defending: the counterattack comes in at the strength of the district's last waves
  const firstWave = kind === 'defend' ? first + CAMPAIGN_RULES.TIER_WAVES[z.tier] - 1 : first;
  const missions = kind === 'capture' ? z.missions.filter((m) => !s.missionsDone.includes(m)) : [];
  // on top of those, if the player wants to: the way to the district's named gun until it is ours, and one alley to search
  const gun = kind === 'capture' ? districtGun(getCity()!, zoneId) : null;
  const optional: ZoneMission[] = kind === 'capture' && z.archetype !== 'hive' ? [...(gun && !campaignOwns(gun) ? [gun === SAK_GUN ? ('home' as const) : ('cache' as const)] : []), 'scavenge'] : [];
  return {
    zoneId,
    kind,
    name: z.name,
    archetype: z.archetype,
    hazard: z.hazard,
    tier: z.tier,
    mapSeed: z.mapSeed,
    firstWave,
    finalWave: firstWave + waves - 1,
    boss: z.tier >= 4 ? 'major' : 'mini',
    missions,
    missionsDone: [],
    optional,
    optionalDone: [],
    countMult: 1,
    first: kind === 'capture' && isFirstDistrict(),
    rule: zoneRule(zoneId),
    signature: DISTRICTS[z.archetype]?.signature ?? null,
    gun,
    conditions: opConditions(z, [...missions, ...optional], gun),
  };
}

export function beginOp(op: CampaignOp) {
  const c = getCampaign()!;
  c.active = { op, checkpoint: null };
  saveCampaign();
}

export function checkpointOp(op: CampaignOp, data: unknown) {
  const c = getCampaign();
  if (!c?.active) return;
  c.active = {
    op: { ...op, missions: [...op.missions], missionsDone: [...op.missionsDone], missionsFailed: [...(op.missionsFailed ?? [])], optional: [...(op.optional ?? [])], optionalDone: [...(op.optionalDone ?? [])] },
    checkpoint: data,
  };
  saveCampaign();
}

/**
 * Permadeath without save-scumming: a death is written to the campaign the moment it happens, so quitting
 * and resuming from the last wave checkpoint does not bring the soldier back.
 */
export function markFallen(opId: number) {
  const c = getCampaign();
  if (!c?.active) return;
  const kia = (c.active.op.kia ??= []);
  if (!kia.includes(opId)) kia.push(opId);
  saveCampaign();
}

/** pay out rank rewards that became due; returns the rank-up lines for the UI */
function settleRanks(c: CampaignState): string[] {
  const lines: string[] = [];
  const r = rankIndex(c.xp);
  while (c.rankPaid < r) {
    c.rankPaid++;
    const rk = COMMANDER_RANKS[c.rankPaid];
    c.pending.push(...rk.rewards);
    lines.push(`PROMOTED — ${rk.code} ${rk.th}: ${rk.unlockText}`);
  }
  return lines;
}

export function grantXp(amount: number) {
  const c = getCampaign();
  if (!c) return [];
  c.xp += amount;
  const lines = settleRanks(c);
  c.log.unshift(...lines);
  saveCampaign();
  return lines;
}

/** commander XP of a district mission; `bonus` = what its conditions add (0.4 = +40%) */
export const missionXp = (mission: ZoneMission, bonus = 0) => Math.round(MISSIONS[mission].risk * CAMPAIGN_RULES.XP_MISSION_PER_RISK * (1 + bonus));

/** a district mission succeeded: XP now; it is struck off the district only if the op is won (see finishOp) */
export function recordMission(zoneId: number, mission: ZoneMission, bonus = 0) {
  const c = getCampaign();
  if (!c) return [];
  if (mission === 'intel') c.intelFound = (c.intelFound ?? 0) + 1;
  c.log.unshift(`T${c.turn} · ${getCity()!.zones[zoneId].name}: ${missionInfo(mission, districtGun(getCity()!, zoneId)).th} สำเร็จ`);
  return grantXp(missionXp(mission, bonus));
}

/** the team held the street while Sgt. Sak went into his house */
export function noteHome() {
  const c = getCampaign();
  if (!c) return;
  c.homeVisited = true;
  saveCampaign();
}

/** a district's named gun came home through its own mission */
export function noteGunMission(gun: string) {
  const c = getCampaign();
  if (!c) return;
  const done = (c.gunMissionsDone ??= []);
  if (!done.includes(gun)) done.push(gun);
  saveCampaign();
}

/** a forced district mission was lost: no XP, logged; it stays open on the district for a later op */
export function recordMissionFailed(zoneId: number, mission: ZoneMission) {
  const c = getCampaign();
  if (!c) return;
  c.log.unshift(`T${c.turn} · ${getCity()!.zones[zoneId].name}: ${missionInfo(mission, districtGun(getCity()!, zoneId)).th} ล้มเหลว (${MISSION_FAIL[mission]})`);
  saveCampaign();
}

export interface OpReport {
  won: boolean;
  zone: string;
  kind: OpKind;
  xp: number;
  supply: number;
  lines: string[];
  campaignWon: boolean;
}

/**
 * Settle an op. `roster` = the squad SaveData to carry on (won), or null to fall back to the pre-op roster (lost).
 * Advances the turn: supply, counterattack threat, deadlines.
 */
export function finishOp(won: boolean, roster: unknown | null, live?: CampaignOp): OpReport {
  const c = getCampaign()!;
  const city = getCity()!;
  const op = live ?? c.active!.op;
  const z = city.zones[op.zoneId];
  const s = c.zones[op.zoneId];
  const lines: string[] = [];
  let xp = 0;
  if (won) {
    s.status = 'player';
    s.threat = 0;
    s.deadline = 0;
    s.everCaptured = true;
    for (const m of op.missionsDone) if (!s.missionsDone.includes(m)) s.missionsDone.push(m);
    xp = z.archetype === 'hive' ? CAMPAIGN_RULES.XP_HIVE : op.kind === 'defend' ? CAMPAIGN_RULES.XP_DEFEND : z.tier * CAMPAIGN_RULES.XP_CAPTURE_PER_TIER;
    lines.push(op.kind === 'defend' ? `${z.name} — ตีโต้กลับสำเร็จ เขตยังเป็นของเรา` : `${z.name} — ยึดได้แล้ว ตั้ง FOB ใหม่`);
    if (roster) c.roster = roster;
    settleGuns(c, op, lines);
    if (z.archetype === 'hive') {
      c.won = true;
      markCampaignCompleted();
    }
  } else {
    lines.push(`${z.name} — ถอยกลับ ทีมกลับสู่สภาพก่อนออกรบ เสีย Salvage ${Math.round(CAMPAIGN_RULES.DEFEAT_SALVAGE_LOSS * 100)}%`);
    const r = c.roster as (GunHolders & { scrap?: number }) | null;
    if (r && typeof r.scrap === 'number') r.scrap = Math.round(r.scrap * (1 - CAMPAIGN_RULES.DEFEAT_SALVAGE_LOSS));
    // permadeath: the fallen (and the guns they carried, unless it is a named one) do not come back with the retreat
    if (r?.operators && op.kia?.length) {
      const dead = r.operators.filter((o) => op.kia!.includes(o.id));
      Object.assign(r, withoutFallen(r, op.kia));
      if (dead.length) lines.push(`KIA: ${dead.map((o) => o.callsign ?? `#${o.id}`).join(', ')}`);
    }
  }
  xp = Math.round(xp * baseEffects(c.base).xpMult);
  c.xp += xp;
  lines.push(...settleRanks(c));

  // ---- end of turn
  let supply = 0;
  if (!c.won) {
    const held = city.zones.filter((o) => c.zones[o.id].status === 'player' && o.archetype !== 'lz').length;
    supply = held * CAMPAIGN_RULES.SUPPLY_PER_ZONE + baseEffects(c.base).supply;
    const r = c.roster as { scrap?: number } | null;
    if (r && typeof r.scrap === 'number') r.scrap += supply;
    else if (supply) c.pending.push({ kind: 'salvage', amount: supply });
    // deadlines run down on districts already under attack
    for (const o of city.zones) {
      const st = c.zones[o.id];
      if (st.status !== 'contested' || o.id === op.zoneId) continue;
      st.deadline--;
      if (st.deadline <= 0) {
        st.status = 'enemy';
        st.threat = 0;
        lines.push(`${o.name} — เสียเขตให้ฝูงผู้ติดเชื้อ`);
      }
    }
    // threat builds (+1 a turn) on our districts that border infected ones; one counterattack at a time,
    // then a calm spell, so the player always gets turns to push forward
    c.calm = Math.max(0, (c.calm ?? 0) - 1);
    const anyContested = city.zones.some((o) => c.zones[o.id].status === 'contested');
    let worst: number | null = null;
    for (const o of city.zones) {
      const st = c.zones[o.id];
      if (st.status !== 'player' || o.archetype === 'lz' || o.id === op.zoneId) continue;
      const hostile = o.neighbors.filter((n) => c.zones[n].status === 'enemy').length;
      st.threat = Math.max(0, Math.min(CAMPAIGN_RULES.THREAT_COUNTER, st.threat + (hostile ? 1 : -1)));
      if (st.threat >= CAMPAIGN_RULES.THREAT_COUNTER && (worst === null || hostile > 1)) worst = o.id;
    }
    if (worst !== null && !anyContested && !c.calm) {
      c.calm = CAMPAIGN_RULES.CALM_TURNS + 1;
      const st = c.zones[worst];
      st.status = 'contested';
      st.deadline = CAMPAIGN_RULES.COUNTER_DEADLINE;
      lines.push(`${city.zones[worst].name} — ถูกตีกลับ! ต้องป้องกันภายใน ${CAMPAIGN_RULES.COUNTER_DEADLINE} ตา`);
    }
    if (c.base) lines.push(...advanceBase(c.base));
    c.turn++;
  } else {
    lines.push('THE HIVE IS DOWN — เมืองถูกยึดคืนแล้ว');
  }
  c.active = null;
  if (issueSpear()) lines.push('ศบฟ. ส่งปืนมาให้ก่อนบุกรัง');
  c.log.unshift(...lines.map((l) => `T${c.turn - (c.won ? 0 : 1)} · ${l}`));
  c.log = c.log.slice(0, 40);
  saveCampaign();
  return { won, zone: z.name, kind: op.kind, xp, supply, lines, campaignWon: c.won };
}

export function takePendingRewards(): RankReward[] {
  const c = getCampaign();
  if (!c) return [];
  const p = c.pending;
  c.pending = [];
  saveCampaign();
  return p;
}
