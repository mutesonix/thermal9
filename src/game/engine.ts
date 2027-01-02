import { touchActiveSlot } from './slots';
import { THROW_RELEASE, THROW_ROLL, THROW_TOTAL, throwFlight } from './throwTiming';
import {
  AIRDROP_WEIGHTS,
  type WeaponDef,
  attachmentPartsValue,
  attachmentSellValue,
  ATTACHMENTS,
  ATTACHMENT_BY_ID,
  ATTACHMENT_TIERS,
  LOOT_TABLES,
  rollLootTier,
  type AttachmentTier,
  CAPS,
  AMMO_TYPE_OF,
  explosiveMult,
  weaknessMult,
  CLASSES,
  DEMO_ALLOWED,
  SPECIALIST_FROM,
  DOCTRINES,
  DOCTRINE_BY_ID,
  ECONOMY,
  ENEMIES,
  hasClassSkill,
  MK_TIERS,
  RANKS,
  RANK_RULES,
  SLOT_LABELS,
  SOLDIER_PERKS,
  SUPPORTS,
  WEAPON_SLOTS,
  WAVE_CONFIG,
  WEAPONS,
  WEAPON_BY_ID,
  type DoctrineId,
  type EnemyTypeId,
  type FovMode,
  type OpticMode,
  type QualityMode,
  type SoldierClassId,
  type SoldierPerkId,
  type TargetPriority,
  type WeaponCategory,
} from '../config/balance';
import {
  AMMO,
  FOB_UPGRADES,
  MAG_COST,
  MEDIC,
  MEDKIT,
  MINES,
  SPECIALIST_RULES,
  TURRETS,
  TURRET_SLOTS_X,
  TURRET_Z,
  TURRET_CLEAR,
  fobNextCost,
  fobValue,
  specialistMinLevel,
  specialistUnlock,
  type FobUpgradeId,
  type MineTier,
  type TurretId,
} from '../config/fob';
import { LITE_RENDER } from './device';
import { CoverGrid } from './cover';
import { BIG_NAV_R, CAR_NAV_R, NavField, NavGrid, bodyFits, buildCarNav, pushOutOfBoxes, type Alley } from './nav';
import { SoundEngine } from './audio';
import {
  addToVault,
  awardRun,
  getMeta,
  lvl,
  metaExtraOperator,
  metaFobHpPct,
  metaRepairDiscountPct,
  metaStartGrenades,
  metaStartParts,
  metaStartSalvage,
  metaWaveBountyPct,
  metaXpPct,
  saveMeta,
  UPGRADES,
  TIER_DROP_ODDS,
  WEAPON_TIERS,
} from './meta';
import {
  findTwin,
  computeArmorFactor,
  computeEffectiveWeaponStats,
  computeHitChancePct,
  computeSustainedDpsAgainstEnemy,
  computeWavePressure,
  getNextRankDef,
  getRankDef,
  getXpProgress,
} from './combat';
import {
  SIDE_OPS,
  SIDE_OP_RULES,
  blackSiteReady,
  buildSideOpQueue,
  sideOpHpBonus,
  sideOpGuard,
  sideOpJuggernaut,
  sideOpSalvage,
  markBlackSiteUsed,
  ALL_SIDE_OPS,
  isAlley,
  isGunRun,
  isOptionalOp,
  type SideOpId,
  type SideOpResult,
  type SideOpView,
} from './sideops';
import { TIRED, isTired, settleTired } from './tired';
import { mission0LayoutVersion } from './mission0Layout';
import { MAP_THEMES, buildArena, clampToWalk, navPath, pointAlong, segmentClear, type ArenaLayout } from './arena';
import {
  CAMPAIGN_RULES,
  MISSION_FAIL,
  HAZARDS,
  beginOp,
  campaignSquadBonus,
  campaignBaseEffects,
  checkpointOp,
  SAK_CALLSIGN,
  fixSquadNames,
  completeMission0,
  finishOp,
  getCampaign,
  getCity,
  markFallen,
  missionXp,
  noteCondition,
  noteEvent,
  recordMission,
  noteHome,
  noteGunMission,
  missionInfo,
  recordMissionFailed,
  hiveHorde,
  missionDue,
  nextMissionWave,
  noteCampaignDay,
  takePendingRewards,
  type CampaignOp,
  type OpReport,
  type ZoneMission,
} from './campaign';
import { randomSoldierName, shortName } from './names';
import { CONDITION_RULES, cardTier, conditionBonus, frenzied, rollConditions, squadXpCard, supplyCard, type ConditionId, type MissionConditions } from './conditions';
import {
  COLD,
  DISTRICTS,
  DISTRICT_RULES,
  DRUMS,
  FRONT_SIDE_PCT,
  NARROW,
  SHORT_TH,
  dayBoss,
  forecastKey,
  frontShare,
  placeDrums,
  rollForecast,
  signatureStrength,
  type DayForecast,
  type DistrictRule,
  type FuelDrum,
  type HordeTheme,
} from './districts';
import {
  HIVE_PHASE_LABEL_TH,
  nestBossTag,
  type HiveBossPhase,
  type HiveBossView,
} from './bossStory';
import { markSeen } from './story';
import {
  EVENT_RULES,
  PASSED_SAK,
  alarmPack,
  armouryMags,
  armouryRiots,
  eventHalts,
  eventPauses,
  holdPack,
  knockSalvage,
  noteSeen,
  packType,
  pimCall,
  placeEvent,
  rollEvent,
  stormLevel,
  tipSalvage,
  type EventId,
  type EventLine,
  type EventState,
} from './events';
import { FINDS, SEARCH_RULES, TRUCK_CRATES, foundText, nothingFound, opArena, opHold, openFind, placeFinds, yardDrums, type SearchSpot, type SearchState } from './search';
import { GUN_MISSIONS } from './gunMissions';
import { GUN_RULES, SAK_GUN, gunGroup, noteHolder, noteKill, oneOfAKind, ownsGun, recoverGun, withoutFallen, type GunReveal } from './guns';
import {
  MISSION0_EXTRACT_SECONDS,
  MISSION0_INTERSECTION_ALONG,
  MISSION0_STAGE_OBJECTIVE,
  MISSION0_WAVES,
  MISSION0_CRASH,
  MISSION0_AIM_RANGE,
  type Mission0Drill,
  mission0BurningSpots,
  mission0SandbagBlocks,
  pushOutOfMission0Obstacles,
  MISSION0_MODELS,
  mission0Posts,
  type Mission0Stage,
  type Mission0View,
} from './mission0';
import type {
  AcidGlobEntity,
  AirdropChoice,
  DebugRow,
  DelayedStrikeEntity,
  EnemyEntity,
  MineEntity,
  OperatorEntity,
  TurretEntity,
  ProjectileEntity,
  PromotionModalState,
  RewardPick,
  WaveDebrief,
  ThermalEvent,
  UISnapshot,
  WeaponInstance,
} from './types';

export const FIXED_DT = 1 / 30;

/** how fast a soldier can swing his body/rifle (rad/s): ~150°/s, a brisk but human turn */
const OP_TURN_RATE = 2.6;
/** soldiers trading posts on the wall: metres per second */
const POST_WALK_SPEED = 3.4;
/** selectedOperatorId when no soldier is picked */
export const NOBODY = -1;

/** RUN-style movers (round 19: brood spawn and riot runners too) */
function isRunnerType(t: EnemyTypeId) {
  return t === 'RUN' || !!ENEMIES[t].runner;
}

/** round 19: only the M79 may be carried on a side op */
function heavyLauncherOnly(id: string) {
  return WEAPON_BY_ID[id]?.category === 'LAUNCHER' && id !== 'M79';
}

/** step an angle toward a target by at most maxStep, the short way round */
function turnToward(from: number, to: number, maxStep: number) {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return Math.abs(diff) <= maxStep ? to : from + Math.sign(diff) * maxStep;
}

export type GrenadeType = 'frag' | 'flash' | 'stun' | 'flare' | 'molotov';

/** Hand-thrown ordnance (from the nearest operator to the designated point) */
export const GRENADES: Record<GrenadeType, { name: string; th: string; cost: number; radius: number; maxRange: number }> = {
  frag: { name: 'M67 FRAG', th: 'ระเบิดสังหาร', cost: 45, radius: 6, maxRange: 38 },
  flash: { name: 'M84 FLASHBANG', th: 'ระเบิดแสง', cost: 35, radius: 8, maxRange: 38 },
  stun: { name: 'CONCUSSION', th: 'ระเบิดสั่นสะเทือน', cost: 35, radius: 9, maxRange: 38 },
  // round 23 (Tawan): a red hand flare lights the ground around it; troops see and hit everything inside
  // round 25 (Tawan): fired from a flare pistol, climbs, then hangs under a parachute and drifts down
  flare: { name: 'RED PARA FLARE', th: 'พลุร่มแดง', cost: 20, radius: 15, maxRange: 70 },
  // round 26 (Tawan): bottle of fuel, splashes a burning pool that sets anything walking through alight
  molotov: { name: 'MOLOTOV', th: 'ระเบิดขวด', cost: 30, radius: 4.2, maxRange: 30 },
};

/** a grenade on its way: `hold` seconds left in the thrower's hand, then `flight` through the air, goes off at timer 0 */
export interface ThrownNade {
  id: number;
  type: GrenadeType;
  /** where it goes off */
  x: number;
  z: number;
  throwerId: number | null;
  hold: number;
  /** counts down from `fuse` once it has left the hand */
  timer: number;
  fuse: number;
  flight: number;
  /** where the thrower stood */
  sx: number;
  sz: number;
}

/** Sgt. Sak covers the whole street in Mission 0 (m) */
const MISSION0_THROW_RANGE = 60;

/** a patch of burning ground (molotov pool, napalm strip, a burning body) */
export interface FireZone {
  id: number;
  x: number;
  z: number;
  r: number;
  life: number;
  max: number;
  /** damage per second to anything standing in it */
  dps: number;
  kind: 'molotov' | 'napalm' | 'spread';
  /** flames stand this high (burning wreck roofs, rooftops); ground fires leave it out */
  y?: number;
}
/** seconds an infected keeps burning after leaving the flames */
export const AFTERBURN = 2.6;
export const AFTERBURN_DPS = 11;
export const MOLOTOV_BURN = 10;
export const MOLOTOV_DPS = 30;
/** seconds a para flare lives, from the shot until it burns out */
export const FLARE_BURN = 30;
/** seconds the flare star takes to climb to its apex */
export const FLARE_RISE = 1.7;
/** apex height (m) the flare pops its parachute at */
export const FLARE_APEX = 24;
/** lit radius on the ground for a flare at height y: higher = wider */
export function flareRadius(y: number) {
  return GRENADES.flare.radius + Math.max(0, y) * 0.6;
}

export interface SaveData {
  v: 1;
  savedAt: number;
  wave: number;
  scrap: number;
  parts: number;
  baseHp: number;
  baseMaxHp: number;
  wallLevel: number;
  kills: number;
  bossesKilled: number;
  doctrines: DoctrineId[];
  operators: OperatorEntity[];
  selectedOperatorId: number;
  inventoryWeapons: WeaponInstance[];
  inventoryAttachments: { uid: string; baseId: string }[];
  uidCounter: number;
  optic: OpticMode;
  quality: QualityMode;
  salvageRunsLeft?: number;
  sideOpUsedThisBreak?: boolean;
  fobLevels?: Record<FobUpgradeId, number>;
  ammoStock?: number;
  medkits?: number;
  grenades?: Record<GrenadeType, number>;
  turrets?: TurretEntity[];
  mines?: MineEntity[];
  /** the next day as shown in the break (districts.ts) */
  forecast?: DayForecast;
  /** narrow district: who stands on the wall, longest-serving first */
  wall?: number[];
  /** a mission's reward cards still waiting for a choice */
  missionReward?: RewardPick;
  /** endless: what the mission conditions are rolled from (conditions.ts) */
  runSeed?: number;
  sideOpsRun?: number;
  lastCondition?: ConditionId | null;
  /** mid-mission events met this run (events.ts), and Dr. Pim's calls heard */
  eventsSeen?: EventId[];
  pimCalls?: number;
}

export interface SaveSummary {
  slot: 'auto' | 'manual';
  savedAt: number;
  wave: number;
  kills: number;
  squad: number;
  scrap: number;
  baseHp: number;
  baseMaxHp: number;
}

export type NightCondition = 'CLEAR' | 'FOG' | 'RAIN' | 'BLACKOUT' | 'JAMMED';

export const NIGHTS: Record<NightCondition, { code: string; name: string; th: string }> = {
  CLEAR: { code: 'CLR', name: 'CLEAR NIGHT', th: 'ฟ้าเปิด ทัศนวิสัยปกติ' },
  FOG: { code: 'FOG', name: 'GROUND FOG', th: 'หมอกลง ระยะตรวจจับความร้อนเหลือ ~40 ม. · HIT -6' },
  RAIN: { code: 'RAIN', name: 'HEAVY RAIN', th: 'ฝนตกหนัก คอนทราสต์ความร้อนต่ำ · HIT -8 · ระยะ ~70 ม.' },
  BLACKOUT: { code: 'BATT', name: 'THERMAL CORE FAILING', th: 'แบตกล้องความร้อนใกล้หมด หมดแล้วถูกบังคับใช้ NVG' },
  JAMMED: { code: 'JAM', name: 'SENSOR JAMMED', th: 'กล้องความร้อนถูกรบกวน เหลือแค่ CCTV ทั้งวัน · ยิงพลุส่องเป้า' },
};

/** Modes the player can pick (Tawan 2026-12-18). NVG and CCTV are only ever forced by a special night. */
export const PLAYER_OPTICS: readonly OpticMode[] = ['whot', 'bhot'];

/** how far from the centre line infected walk on the main avenue (bodies and the way-to-the-wire field agree on it) */
const LANE_HALF_W = WAVE_CONFIG.CORRIDOR_HALF_W - 1.5;
/** thermal core life on a BLACKOUT night (s); a blacked-out district eats it faster */
const BLACKOUT_SECONDS = 38;
const BLACKOUT_DISTRICT_SECONDS = 24;

/** a building's footprint as a line-of-sight blocker (half sizes, turned by cos/sin) */
type SightWall = { x: number; z: number; hw: number; hd: number; cos: number; sin: number };

export class GameEngine {
  public optic: OpticMode = 'whot';
  /** the thermal palette the player chose; restored when a forced sensor night ends */
  public playerOptic: OpticMode = 'whot';
  public fovMode: FovMode = 'WFOV';
  public quality: QualityMode = LITE_RENDER ? 'LOW' : 'HIGH';
  public gameSpeed: 1 | 2 = 1;
  public wave = 1;
  public phase: 'PREP' | 'COMBAT' | 'GAMEOVER' = 'PREP';
  public pausedByModal = false;

  public scrap: number = ECONOMY.STARTING_SCRAP;
  public parts: number = ECONOMY.STARTING_PARTS;
  public baseHp: number = ECONOMY.BASE_MAX_HP;
  public baseMaxHp: number = ECONOMY.BASE_MAX_HP;
  public wallLevel = 1;
  public repairsThisWave = 0;

  public kills = 0;
  public bossesKilled = 0;
  public waveTotalXp = 0;

  public cooldowns = { mortar: 0, a10: 0, flare: 0, uav: 0, napalm: 0 };
  public a10SortiesThisWave = 0;
  public grenades: Record<GrenadeType, number> = { frag: 1, flash: 0, stun: 0, flare: 2, molotov: 1 };
  /** burning ground (molotov / napalm / burning bodies) */
  public fires: FireZone[] = [];
  private fireId = 1;
  /** burning hand flares on the ground (renderer lights them) */
  public flares: {
    id: number; x: number; y: number; z: number; life: number;
    /** muzzle and aim point of the shot */
    sx: number; sz: number; tx: number; tz: number;
  }[] = [];
  private flareId = 1;
  public uavTimer = 0;
  /** Special night for the current wave (rolled at wave start, cleared on wave clear) */
  public night: NightCondition = 'CLEAR';
  /** Thermal core battery % (only drains on BLACKOUT nights while a FLIR mode is active) */
  public thermalBattery = 100;
  public lastRunIntel = 0;
  public lastTierDrop: { baseId: string; tier: 1 | 2 | 3 } | null = null;
  public fireDisciplineTimer = 0;
  public armedSupport: 'mortar' | 'a10' | 'napalm' | GrenadeType | 'mine1' | 'mine2' | 'mine3' | null = null;

  // ---- round 16: FOB logistics, turrets and mines (see config/fob.ts)
  public fobLevels: Record<FobUpgradeId, number> = { barracks: 1, bunker: 1, locker: 1 };
  public ammoStock: number = AMMO.START;
  /** medkits in the FOB store (bought, none to start with) */
  public medkits = 0;
  public turrets: TurretEntity[] = [];
  public mines: MineEntity[] = [];
  private fieldIdCounter = 1;
  private dryWarned = false;

  public laserActive = false;
  public laserWorldX = 0;
  public laserWorldZ = -35;
  public mgrs = '47Q 7280 1980';

  public nucActive = false;
  public radioMessage = 'Sector Corridor-B clear. Ready for deployment.';
  public radioSeq = 0;

  public doctrines: DoctrineId[] = [];
  public operators: OperatorEntity[] = [];
  /** the soldier the player picked; NOBODY until they pick one, and again when they let go */
  public selectedOperatorId = NOBODY;
  /** wall order while part of the squad is on a side op (the team may trade places out there) */
  private squadOrder: number[] = [];

  public inventoryWeapons: WeaponInstance[] = [];
  public inventoryAttachments: { uid: string; baseId: string }[] = [];

  public enemies: EnemyEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public acidGlobs: AcidGlobEntity[] = [];
  public delayedStrikes: DelayedStrikeEntity[] = [];
  public spawnQueue: { type: EnemyTypeId; delay: number; vanguard?: boolean }[] = [];
  public spawnElapsed = 0;

  public pendingAirdrop: RewardPick | null = null;
  public pendingPromotionModal: PromotionModalState | null = null;
  /** soldiers (ids) whose class / perk pick opens by itself next; what they pick is worked out from the soldier (nextPick) */
  private promotionQueue: number[] = [];
  /** shown when a wave is cleared; level-ups found during combat wait behind it */
  public pendingDebrief: WaveDebrief | null = null;
  private waveClearing = false;
  private waveStartStats = new Map<number, { kills: number; xp: number; level: number }>();

  public thermalEvents: ThermalEvent[] = [];
  public agcWhiteoutPulse = 0;

  // ---- side ops (see sideops.ts)
  /** answers a mid-mission event by itself (headless checks): get involved, or go on */
  public autoEvent: ((e: EventState) => boolean) | null = null;
  /** answers the finds by itself (headless checks): the soldier who opens it, or null to walk on */
  public autoSearch: ((spot: SearchSpot) => number | null) | null = null;
  public sideOp: {
    id: SideOpId;
    timeLeft: number | null;
    convoyHp: number | null;
    haul: { attachmentId: string; tier: AttachmentTier }[];
    kia: string[];
    elapsed: number;
    /** round 17: the op's own procedural map, the team's distance along its route, the escorted civilian */
    arena: ArenaLayout;
    progress: number;
    civ: { x: number; z: number; yaw: number; speed: number; stride: number } | null;
    /** escort bounding overwatch: which half of the team is moving, and for how long */
    boundGroup: number;
    boundTimer: number;
    /** campaign: the district mission this op is played for, and its flood / fire clock (s) */
    mission: ZoneMission | null;
    hazardLeft: number | null;
    /** ids of those who set out tired: slower reloads until it is over (tired.ts) */
    tired: number[];
    /** medkits the team may still use, and whether a medic's STABILIZE is spent */
    kitsLeft: number;
    stabilized: boolean;
    /** what is different tonight (conditions.ts): the forced one first, then the one the player added */
    conditions: ConditionId[];
    /** ammo: magazines the team has left (null = draws from the FOB's stock) */
    mags: number | null;
    /** hunted: the Juggernaut behind the team is still to come */
    hunterDue: boolean;
    /** Salvage from kills so far (the conditions' bonus is paid on it) */
    earned: number;
    /** alleys: finds to search, and how far the team goes (search.ts) */
    search: SearchState | null;
    /** the one thing the team meets on the way (events.ts) */
    event: EventState | null;
  } | null = null;
  /** endless: what the conditions are rolled from, side ops started this run, the last forced condition */
  private runSeed = (Math.random() * 2 ** 31) >>> 0;
  private sideOpsRun = 0;
  private lastCondition: ConditionId | null = null;
  private eventsSeen: EventId[] = [];
  private pimCalls = 0;
  public salvageRunsLeft: number = SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
  public sideOpUsedThisBreak = false;
  /** OPERATION RECLAIM: the campaign op being fought (null = endless mode). Map generators read mapSeed/archetype. */
  public campaign: CampaignOp | null = null;
  /** set when a campaign op ends (won or lost); the result screen reads it */
  public campaignReport: OpReport | null = null;
  private campaignWonPending = false;
  public lastSideOpResult: SideOpResult | null = null;
  private reserveOps: OperatorEntity[] = [];

  // ---- district rules, signature infected and the next-day forecast (districts.ts)
  private forecast: DayForecast | null = null;
  /** narrow district: the soldiers picked for the wall, longest-serving first */
  private wallIds: number[] = [];
  /** fuel drums standing on the avenue today */
  public drums: FuelDrum[] = [];
  /** a yard with drums of its own is being fought over: the avenue's wait here */
  private avenueDrums: FuelDrum[] | null = null;
  /** what the district did today, for the day report */
  private dayLog = { signature: 0, drums: 0, drumKills: 0, drumFob: 0, horde: 1, wall: 0 };

  /** the rule the district forces on this fight (none on side ops) */
  public districtRule(): DistrictRule | null {
    return this.sideOp || this.mission0 ? null : (this.campaign?.rule ?? null);
  }

  /** how far to the side this body may stand on the avenue */
  private bodyHalfW(e: EnemyEntity) {
    const lane = this.laneHalfW();
    return Math.min(lane - 0.05, lane + 1 - e.radius);
  }

  /** half width of the lane the infected keep to on the avenue */
  private laneHalfW() {
    return this.districtRule() === 'narrow' ? NARROW.LANE_HALF_W : LANE_HALF_W;
  }

  /** what the next day (or the one being fought) brings; rolled once and saved */
  public dayForecast(): DayForecast {
    if (this.forecast?.key !== forecastKey(this.wave, this.campaign)) this.forecast = rollForecast(this.wave, this.campaign);
    return this.forecast!;
  }

  /** how many soldiers may man the wall today (null = everyone) */
  public wallCap(): number | null {
    return this.districtRule() === 'narrow' ? NARROW.defenders(this.campaign!.tier) : null;
  }

  /** settle who is on the wall: the player's picks who can fight, topped up with the best suited of the rest */
  private syncWall() {
    const cap = this.wallCap();
    if (cap === null) {
      for (const o of this.operators) o.resting = false;
      return;
    }
    const fit = (o: OperatorEntity) => !!o.weapon && !o.wounded;
    const suited = (o: OperatorEntity) => {
      const cat = o.weapon ? WEAPON_BY_ID[o.weapon.baseId]?.category : null;
      return (cat === 'SHOTGUN' || cat === 'SMG' ? 4 : cat === 'HANDGUN' ? -4 : 0) + o.level;
    };
    this.wallIds = this.wallIds.filter((id) => this.operators.some((o) => o.id === id && fit(o))).slice(-cap);
    const rest = this.operators.filter((o) => fit(o) && !this.wallIds.includes(o.id)).sort((a, b) => suited(b) - suited(a));
    while (this.wallIds.length < cap && rest.length) this.wallIds.push(rest.shift()!.id);
    for (const o of this.operators) o.resting = !this.wallIds.includes(o.id);
  }

  /** narrow district, in the break: send this soldier to the wall; the one longest there goes to rest */
  public postToWall(opId: number) {
    const op = this.operators.find((o) => o.id === opId);
    if (this.phase !== 'PREP' || this.wallCap() === null || !op?.resting) return;
    if (op.wounded || !op.weapon) {
      this.showRadio(`${shortName(op.callsign)} ${op.wounded ? 'บาดเจ็บ ขึ้นป้อมไม่ได้' : 'ไม่มีปืน ขึ้นป้อมไม่ได้'}`);
      return;
    }
    this.wallIds.push(opId);
    this.repositionOperators();
    SoundEngine.playClick(720);
    this.saveGame('auto');
    this.notifyUI(true);
  }

  /** how much of the usual horde the narrow street lets through, for the soldiers on the wall now */
  public narrowHorde() {
    return NARROW.hordeMult(this.operators.filter((o) => !o.resting && !o.wounded && o.weapon).length, this.wave);
  }

  /** the day's drums stand from the break before it */
  private resetDrums() {
    this.drums = this.districtRule() === 'drums' ? placeDrums(this.campaign!.mapSeed + this.wave * 977, (x, z) => this.nav.blocked(x, z)) : [];
  }

  /** set one off: it wrecks the horde around it, its neighbours, and the wall if that is close */
  private blowDrum(d: FuelDrum) {
    const i = this.drums.indexOf(d);
    if (i < 0) return;
    this.drums.splice(i, 1);
    this.dayLog.drums++;
    SoundEngine.playExplosion(true);
    this.agcWhiteoutPulse = Math.min(1, this.agcWhiteoutPulse + 0.5);
    this.thermalEvents.push({ type: 'explosion', x: d.x, y: 0.4, z: d.z, radius: DRUMS.RADIUS, heavy: true, variant: 'he' });
    this.thermalEvents.push({ type: 'crater', x: d.x, y: 0.03, z: d.z, radius: 1.9 });
    const before = this.kills;
    this.applyExplosiveDamage(d.x, d.z, DRUMS.RADIUS * 0.7, DRUMS.RADIUS, DRUMS.DAMAGE * WAVE_CONFIG.hpMult(this.wave), DRUMS.PEN);
    this.dayLog.drumKills += this.kills - before;
    this.addFire(d.x, d.z, 3.4, 9, MOLOTOV_DPS, 'molotov');
    for (const o of this.drums) if (o.fuse === null && Math.hypot(o.x - d.x, o.z - d.z) < DRUMS.RADIUS) o.fuse = 0.25;
    if (this.sideOp) {
      // too close to the team
      for (const op of [...this.operators]) {
        const near = 1 - Math.hypot(op.x - d.x, op.z - d.z) / (DRUMS.RADIUS + 1);
        if (near > 0) this.hurtOperator(op, DRUMS.TEAM_DMG * near, d);
      }
      return;
    }
    const reach = 1 - -d.z / DRUMS.FOB_REACH;
    if (reach > 0) {
      const dmg = Math.round(DRUMS.FOB_DMG * reach);
      this.dayLog.drumFob += dmg;
      this.baseHp = Math.max(0, this.baseHp - dmg);
      this.showRadio(`ถังเชื้อเพลิงระเบิดใกล้กำแพง ฐานเสียหาย ${dmg}`);
      if (this.baseHp <= 0) this.triggerGameOver();
    }
  }

  private updateDrums(dt: number) {
    for (const d of [...this.drums]) {
      if (this.phase === 'GAMEOVER') return;
      if (d.fuse !== null) {
        d.fuse -= dt;
        if (d.fuse <= 0) this.blowDrum(d);
      } else if (this.fires.some((f) => Math.hypot(f.x - d.x, f.z - d.z) < f.r + 0.6)) d.fuse = 0.6;
    }
  }

  /** an explosion at (x, z) sets off the drums in reach */
  private cookDrums(x: number, z: number, r: number) {
    for (const d of this.drums) if (d.fuse === null && Math.hypot(d.x - x, d.z - z) < r + 0.5) d.fuse = 0.2;
  }

  /** the drum the player points at */
  private markedDrum(): FuelDrum | null {
    if (!this.laserActive || this.phase !== 'COMBAT') return null;
    return this.drums.find((d) => Math.hypot(d.x - this.laserWorldX, d.z - this.laserWorldZ) <= DRUMS.AIM_M) ?? null;
  }

  /** a cold infected nobody has spotted yet: on thermal it is the colour of the road */
  private unseenCold(e: EnemyEntity, dist: number) {
    return e.type === 'COLD' && !e.revealed && dist > (this.optic === 'nvg' || this.optic === 'cctv' ? COLD.SEE_LIGHT : COLD.SEE_THERMAL);
  }
  private hpWaveBonus = 0;

  // ---- Mission 0 tutorial (see mission0.ts)
  private mission0: {
    stage: Mission0Stage;
    thermalToggled: boolean;
    sandbagsPlaced: boolean;
    copKia: boolean;
    copTimer: number;
    hordeTimer: number;
    hordeBlasts: number;
    extractLeft: number | null;
    pendingBeat: string | null;
    waveNum: number;
    copOpId: number | null;
    /** the lesson on screen (the fight waits for the player), and the ones already done */
    drill: Mission0Drill | null;
    drilled: Mission0Drill[];
    /** seconds into the extraction cutscene (Hive tentacles take Dao, the Huey goes down); null before it */
    crashT: number | null;
  } | null = null;
  /** Mission 0: Sgt. Sak and the cop are at the roadblock from the start; they join the squad when Thana gets there */
  private m0Standby: OperatorEntity[] = [];
  /** set by the renderer: Mission 0's Huey has its skids on the road (the police board only then) */
  private m0HeliDown = false;
  public setMission0HeliDown(down: boolean) {
    this.m0HeliDown = down;
  }
  /** everyone to draw: the squad plus the men waiting (or lying) at the Mission 0 roadblock */
  public renderOperators(): OperatorEntity[] {
    const guest = this.sideOp?.event?.guest;
    if (guest) return [...this.operators, guest];
    return this.m0Standby.length ? [...this.operators, ...this.m0Standby] : this.operators;
  }

  public getMission0Stage(): Mission0Stage | null {
    return this.mission0?.stage ?? null;
  }

  /** seconds into the Mission 0 heli cutscene, or null (the renderer plays the tentacles / crash from it) */
  public getMission0CrashT(): number | null {
    return this.mission0?.crashT ?? null;
  }

  // ---- S6: Hive final boss 3-phase fight
  private hiveBoss: {
    bossId: number;
    phase: HiveBossPhase;
    daoHp: number;
    daoMaxHp: number;
    tendrilsTotal: number;
    weakPointOpen: boolean;
    activeSceneId: string | null;
    sceneTimer: number;
  } | null = null;

  private uidCounter = 1;
  private enemyIdCounter = 1;
  private projIdCounter = 1;
  private strikeIdCounter = 1;
  private accumulator = 0;
  private lastUiPush = 0;

  private listeners = new Set<(snap: UISnapshot) => void>();

  constructor() {
    this.resetGame();
  }

  public subscribe(fn: (snap: UISnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => this.listeners.delete(fn);
  }

  public notifyUI(force = true) {
    const now = performance.now();
    if (!force && now - this.lastUiPush < 90) return;
    this.lastUiPush = now;
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private nextUid(prefix: string) {
    return `${prefix}_${this.uidCounter++}`;
  }

  public createWeapon(baseId: string, mk: 1 | 2 | 3 = 1, attachments: string[] = []): WeaponInstance {
    return {
      uid: this.nextUid('W'),
      baseId,
      mk,
      attachments: [...attachments],
    };
  }

  /** one-of-a-kind guns that just came in, shown full screen one after the other (guns.ts) */
  private gunReveals: GunReveal[] = [];
  /** does the squad (at the FOB or out on an op) have this gun */
  public ownsGun(id: string) {
    return ownsGun({ operators: [...this.operators, ...this.reserveOps], inventoryWeapons: this.inventoryWeapons }, id);
  }
  /** may this gun still turn up: ordinary ones always, the others only while the squad has none */
  private gunFree = (id: string) => !oneOfAKind(id) || !this.ownsGun(id);
  private gainGun(w: WeaponInstance, from: string) {
    this.inventoryWeapons.push(w);
    if (oneOfAKind(w.baseId)) this.gunReveals.push({ id: w.baseId, from });
  }
  public dismissGunReveal() {
    this.gunReveals.shift();
    this.notifyUI(true);
  }

  public createAttachment(baseId: string) {
    return {
      uid: this.nextUid('A'),
      baseId,
    };
  }

  public showRadio(msg: string) {
    this.radioMessage = msg;
    this.radioSeq++;
    this.notifyUI(true);
  }

  /** goes up whenever another run is put on the field (new game, load, campaign op) */
  public runSerial = 0;

  public resetGame() {
    this.runSerial++;
    this.campaign = null;
    this.campaignReport = null;
    this.campaignWonPending = false;
    this.wave = 1;
    this.phase = 'PREP';
    this.pausedByModal = false;
    this.gameSpeed = 1;
    this.scrap = ECONOMY.STARTING_SCRAP;
    this.parts = ECONOMY.STARTING_PARTS;
    this.baseHp = ECONOMY.BASE_MAX_HP;
    this.baseMaxHp = ECONOMY.BASE_MAX_HP;
    this.wallLevel = 1;
    this.fobLevels = { barracks: 1, bunker: 1, locker: 1 };
    this.ammoStock = AMMO.START;
    this.medkits = 0;
    this.turrets = [];
    this.mines = [];
    this.dryWarned = false;
    this.repairsThisWave = 0;
    this.kills = 0;
    this.bossesKilled = 0;
    this.waveTotalXp = 0;

    this.cooldowns = { mortar: 0, a10: 0, flare: 0, uav: 0, napalm: 0 };
    this.a10SortiesThisWave = 0;
    this.uavTimer = 0;
    this.lastTierDrop = null;
    this.fireDisciplineTimer = 0;
    this.armedSupport = null;
    this.laserActive = false;
    this.doctrines = [];
    this.enemies = [];
    this.projectiles = [];
    this.acidGlobs = [];
    this.delayedStrikes = [];
    this.spawnQueue = [];
    this.spawnElapsed = 0;
    this.pendingAirdrop = null;
    this.runSeed = (Math.random() * 2 ** 31) >>> 0;
    this.sideOpsRun = 0;
    this.lastCondition = null;
    this.eventsSeen = [];
    this.pimCalls = 0;
    this.pendingPromotionModal = null;
    this.promotionQueue = [];
    this.pendingDebrief = null;
    this.waveStartStats.clear();
    this.thermalEvents = [];
    this.agcWhiteoutPulse = 0;

    // Round 12: everyone deploys with a sidearm only; rifles are bought or looted
    this.operators = [];
    this.reserveOps = [];
    this.forecast = null;
    this.wallIds = [];
    this.drums = [];
    this.addSoldier(0, 'G19', 101);
    this.addSoldier(1, 'M9A4', 202);
    this.addSoldier(2, 'G19', 303);
    // ---- permanent COMMAND UPGRADES applied at the start of every run
    if (metaExtraOperator()) this.addSoldier(3, 'M9A4', 404);
    this.lootFeed = [];
    this.sideOp = null;
    this.salvageRunsLeft = SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
    this.sideOpUsedThisBreak = false;
    this.lastSideOpResult = null;
    this.hpWaveBonus = 0;
    this.mission0 = null;
    this.m0Standby = [];
    this.hiveBoss = null;
    this.scrap += metaStartSalvage();
    this.parts += metaStartParts();
    this.baseMaxHp = Math.round(ECONOMY.BASE_MAX_HP * (1 + metaFobHpPct() / 100));
    this.baseHp = this.baseMaxHp;
    const n = metaStartGrenades();
    const gc = this.grenadeCap();
    this.grenades = { frag: Math.min(gc, 1 + n), flash: Math.min(gc, n), stun: Math.min(gc, n), flare: Math.min(gc, 2 + n), molotov: Math.min(gc, 1 + n) };
    this.flares = [];
    this.fires = [];
    this.cooldowns.uav = 0;
    this.lastRunIntel = 0;
    this.selectedOperatorId = NOBODY;
    this.squadOrder = [];
    this.repositionOperators();

    // Small starter kit in storage + every permanently recovered (vault) weapon is re-issued
    this.gunReveals = [];
    this.inventoryWeapons = getMeta()
      .vault.filter((v, i, all) => !oneOfAKind(v.baseId) || all.every((o, j) => o.baseId !== v.baseId || o.tier < v.tier || (o.tier === v.tier && j >= i))) // the best of each
      .map((v) => ({ ...this.createWeapon(v.baseId, 1), tier: v.tier, vaultUid: v.uid }));
    this.inventoryAttachments = [this.createAttachment('peq15')];

    this.showRadio('Corridor-B fortified (130m). Squad standing by.');
    this.notifyUI(true);
  }

  /** a new ordinary soldier with a generated Thai name joins the squad */
  private addSoldier(id: number, weaponId: string, seed: number): OperatorEntity {
    const name = randomSoldierName(seed, [...this.operators, ...this.reserveOps].map((o) => o.callsign));
    const op = this.createOperator(id, name, weaponId, seed);
    this.operators.push(op);
    return op;
  }

  private createOperator(id: number, callsign: string, weaponId: string, seed: number): OperatorEntity {
    const gun = this.createWeapon(weaponId, 1);
    const op: OperatorEntity = {
      id,
      callsign,
      portraitSeed: seed,
      unitClass: 'RECRUIT',
      level: 1,
      xp: 0,
      perks: [],
      x: 0,
      z: WAVE_CONFIG.OPERATOR_Z,
      yaw: Math.PI,
      weapon: gun,
      ammo: WEAPON_BY_ID[weaponId]?.mag ?? 15,
      reloading: 0,
      reloadDuration: 2,
      fireCooldown: 0,
      burstRemaining: WEAPON_BY_ID[weaponId]?.burst ?? 3,
      barrelHeat: 0,
      muzzleFlash: 0,
      recoilOffset: 0,
      acidDebuffTimer: 0,
      targetMode: 'CLOSEST',
      currentTargetId: null,
      currentHitPct: WEAPON_BY_ID[weaponId]?.acc ?? 58,
      currentTargetDist: 20,
      kills: 0,
      damageDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      pendingPromotion: false,
    };
    const st = computeEffectiveWeaponStats(gun, op, this.doctrines, false);
    op.ammo = st.mag;
    op.burstRemaining = st.burst;
    op.currentHitPct = st.baseHitPct;
    return op;
  }

  public repositionOperators() {
    for (const op of this.operators) {
      if (!op.postWalk) continue;
      op.yaw = op.postWalk.yaw;
      op.postWalk = undefined;
      op.moveSpeed = 0;
    }
    if (this.sideOp) {
      const team = this.operators.length;
      // dropped straight into formation on the op's own map
      this.operators.forEach((op, idx) => {
        const p = this.sideOpSlot(idx, team);
        op.x = p.x;
        op.z = p.z;
        op.yaw = Math.PI;
        op.moveSpeed = 0;
        op.noFire = false;
        op.resting = false;
      });
      return;
    }
    this.syncWall();
    const wall = this.operators.filter((o) => !o.resting);
    const count = wall.length;
    // the rest of a narrow district's squad waits in the yard behind the wall
    this.operators
      .filter((o) => o.resting)
      .forEach((op, i) => {
        op.x = (i % 2 ? 1 : -1) * (2.2 + Math.floor(i / 2) * 1.9);
        op.z = 8.2 + (i % 3) * 0.7;
        op.yaw = Math.PI + (i % 2 ? 0.7 : -0.7);
      });
    const m2Op = wall.find((o) => o.weapon?.baseId === 'M2');
    const others = wall.filter((o) => o !== m2Op);

    if (m2Op) {
      m2Op.x = 0;
      m2Op.z = WAVE_CONFIG.OPERATOR_Z - 0.15;
    }

    const span = Math.min(WAVE_CONFIG.CORRIDOR_HALF_W * 1.72, 8 + count * 3.1);
    const slots: number[] = [];
    if (m2Op) {
      const halfCount = others.length;
      for (let i = 0; i < halfCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const rank = Math.floor(i / 2) + 1;
        slots.push(side * (3.2 + (rank - 1) * 3.5));
      }
      slots.sort((a, b) => a - b);
      others.forEach((op, idx) => {
        op.x = slots[idx] ?? 0;
        op.z = WAVE_CONFIG.OPERATOR_Z;
      });
    } else {
      const startX = -span / 2;
      const step = span / (count + 1);
      wall.forEach((op, idx) => {
        op.x = startX + step * (idx + 1);
        op.z = WAVE_CONFIG.OPERATOR_Z;
      });
    }
    // nobody stands inside a turret: step aside to the nearer edge, towards the middle when it is a tie
    for (const op of wall) {
      const t = this.turrets.find((x) => Math.abs(op.x - x.x) < TURRET_CLEAR);
      if (!t) continue;
      const dx = op.x - t.x;
      op.x = t.x + (Math.abs(dx) < 0.05 ? -Math.sign(t.x) : Math.sign(dx)) * TURRET_CLEAR;
    }
  }

  // ---------------------------------------------------------------- DEV / ADMIN test tools (round 24)
  // Only reachable from the DEV panel, which shows for admin accounts and the local dev server.
  /** FOB and squad can't be hurt */
  public devGod = false;

  public devGive(kind: 'salvage' | 'parts' | 'medals' | 'ammo' | 'grenades' | 'medkits') {
    if (kind === 'salvage') this.scrap += 1000;
    else if (kind === 'parts') this.parts += 10;
    else if (kind === 'ammo') this.ammoStock = this.ammoCap();
    else if (kind === 'medkits') this.medkits = MEDKIT.CAP;
    else if (kind === 'grenades') for (const t of Object.keys(this.grenades) as GrenadeType[]) this.grenades[t] += 5;
    else {
      getMeta().medals += 10;
      saveMeta();
    }
    this.showRadio(`DEV: +${kind.toUpperCase()}`);
    this.notifyUI(true);
  }

  /** every Command Upgrade to its max level */
  public devMaxUpgrades() {
    const m = getMeta();
    for (const u of UPGRADES) m.levels[u.id] = u.maxLevel;
    saveMeta();
    this.showRadio('DEV: ALL COMMAND UPGRADES UNLOCKED (most apply from the next operation)');
    this.notifyUI(true);
  }

  public devGiveWeapon(id: string, mk: 1 | 2 | 3 = 1) {
    if (!WEAPON_BY_ID[id]) return;
    this.inventoryWeapons.push(this.createWeapon(id, mk));
    this.showRadio(`DEV: ${WEAPON_BY_ID[id].name} MK.${mk} → ARMORY`);
    this.notifyUI(true);
  }

  public devGiveAllAttachments() {
    for (const a of ATTACHMENTS) this.inventoryAttachments.push(this.createAttachment(a.id));
    this.showRadio(`DEV: ${ATTACHMENTS.length} ATTACHMENTS → ARMORY`);
    this.notifyUI(true);
  }

  /**
   * round 28 (promo recording): every support / grenade / skill is instantly ready again and free:
   * cooldowns held at zero, A-10 sorties and unlock waves ignored, grenades, ammo and salvage topped up.
   */
  public devNoCooldown = false;
  private devQueue: { type: EnemyTypeId; at: number }[] = [];
  private devClock = 0;

  public setDevNoCooldown(on: boolean) {
    this.devNoCooldown = on;
    this.showRadio(on ? 'DEV: NO COOLDOWN — ALL SUPPORT HOT' : 'DEV: COOLDOWNS NORMAL');
    this.notifyUI(true);
  }

  private devTick(dt: number) {
    this.devClock += dt;
    // spawn spam is streamed (~40/s) so a 500 horde pours in instead of popping into one blob
    let budget = 6;
    while (this.devQueue.length && this.devQueue[0].at <= this.devClock && budget-- > 0) {
      const d = this.devQueue.shift()!;
      if (this.sideOp) this.spawnSideOpContact(d.type);
      else this.spawnEnemy(d.type);
    }
    if (!this.devNoCooldown) return;
    for (const k of Object.keys(this.cooldowns) as (keyof typeof this.cooldowns)[]) this.cooldowns[k] = 0;
    this.a10SortiesThisWave = 0;
    if (this.scrap < 5000) this.scrap = 5000;
    for (const t of Object.keys(this.grenades) as GrenadeType[]) if (this.grenades[t] < 5) this.grenades[t] = 5;
    this.ammoStock = Math.max(this.ammoStock, this.ammoCap());
    this.thermalBattery = 100;
  }

  /** n contacts of a type ('MIX' = a realistic horde blend), streamed in from the alleys and the far road */
  public devSpawn(type: EnemyTypeId | 'MIX', n: number) {
    const mix: [EnemyTypeId, number][] = [
      ['SHAM', 1],
      ['RUN', 0.3],
      ['SPIT', 0.04],
      ['RIOT', 0.05],
    ];
    const pick = (): EnemyTypeId => {
      if (type !== 'MIX') return type;
      let r = Math.random() * mix.reduce((s, [, w]) => s + w, 0);
      for (const [t, w] of mix) if ((r -= w) <= 0) return t;
      return 'SHAM';
    };
    const start = Math.max(this.devClock, this.devQueue.length ? this.devQueue[this.devQueue.length - 1].at : 0);
    for (let i = 0; i < n; i++) this.devQueue.push({ type: pick(), at: start + i * 0.025 });
    this.showRadio(`DEV: ${n} × ${type === 'MIX' ? 'HORDE' : ENEMIES[type].name} INBOUND`);
    this.notifyUI(true);
  }

  /** forced theme for the next startNextWave (DEV wave preview) */
  private devTheme: string | null = null;

  /** DEV: drop the current fight and launch wave n right now with a chosen theme ('AUTO' = normal roll) */
  public devPreviewWave(n: number, theme: string) {
    if (this.sideOp) {
      this.showRadio('DEV: DAY PREVIEW NOT AVAILABLE IN A SIDE OP');
      return;
    }
    if (this.phase !== 'PREP' && this.phase !== 'COMBAT') return;
    this.enemies = [];
    this.spawnQueue = [];
    this.devQueue = [];
    this.phase = 'PREP';
    this.wave = Math.max(1, Math.min(60, Math.round(n)));
    this.devTheme = theme;
    this.startNextWave();
    this.devTheme = null;
  }

  // ---------------------------------------------------------------- round 28: horde navigation
  /** scenery footprints baked by the renderer once the GLB world is in (empty = nothing to avoid) */
  public readonly nav = new NavGrid();
  /** the FOB map's scenery that stops rounds (filled by the renderer, empty headless) */
  public readonly cover = new CoverGrid();
  /** side alleys the horde pours out of (main map) */
  public alleys: Alley[] = [];

  public setWorldNav(quads: number[][], alleys: Alley[]) {
    this.nav.clear();
    for (const q of quads) this.nav.stampQuad(q, 0.45);
    this.alleys = alleys;
    this.wireField = this.nav.active ? this.buildWireField() : null;
  }

  /** nobody on the wall (soldier with a gun, turret) has a line of fire to this body */
  private outOfFire(e: { x: number; z: number }) {
    let guns = 0;
    for (const o of this.operators) {
      if (!o.weapon || o.resting || (o.wounded && !this.sideOp)) continue;
      if (!this.sightBlocked(o.x, o.z, e.x, e.z)) return false;
      guns++;
    }
    if (!this.sideOp)
      for (const t of this.turrets) {
        if (!this.sightBlocked(t.x, t.z, e.x, e.z)) return false;
        guns++;
      }
    return guns > 0;
  }

  /** main map: walking distance to the wire round all the scenery (null until the GLB world is in) */
  private wireField: NavField | null = null;

  private buildWireField() {
    const nav = this.nav;
    const f = new NavField(nav.x0, nav.z0, nav.w, nav.h, nav.cell);
    f.setOpen((x, z) => z < -3.5 && !nav.blocked(x, z));
    // the avenue first, as if the alleys were walled off (contacts on it are held inside the corridor),
    // then on into the alleys, so everyone in there is led out to the avenue
    const hw = this.laneHalfW();
    const goals: number[] = [];
    const avenue: number[] = [];
    for (let i = 0; i < f.open.length; i++) {
      if (!f.open[i] || Math.abs(f.cellX(i)) > hw) continue;
      avenue.push(i);
      if (f.cellZ(i) > -4.5) goals.push(i);
    }
    f.solve(goals, (c) => Math.abs(f.cellX(c)) <= hw);
    f.solve(avenue.filter((c) => f.dist[c] < Infinity), (c) => Math.abs(f.cellX(c)) > hw, true);
    return f;
  }

  /** Mission 0: walking distance to the team / to the VIP round the cars, refreshed as they move */
  private chaseFields: { layout: number; arena: ArenaLayout; team: NavField; civ: NavField; teamKey: string; civKey: string } | null = null;

  /** side ops: the scenery that blocks infected and the open ground round it (null on the FOB map and in Mission 0) */
  private carNav: ReturnType<typeof buildCarNav> | null = null;

  // ---- what the drone sees on a side op. The renderer posts its real camera every frame; before the first
  // post (and headless) the default framing over the team is assumed.
  private droneView: { m: ArrayLike<number>; x: number; y: number; z: number } | null = null;
  /** side ops: what a soldier can neither see nor shoot through (turned footprints; see `sightBlocked`) */
  private sightWalls: SightWall[] = [];
  private tallBlocks: { x0: number; x1: number; z0: number; z1: number; h: number }[] = [];

  /** view-projection matrix (column-major) and position of the camera */
  public setDroneView(m: ArrayLike<number>, x: number, y: number, z: number) {
    this.droneView = { m, x, y, z };
  }

  /** a standing body at (x, z) could be seen by the player right now: inside the frame and not behind a building */
  public onCamera(x: number, z: number): boolean {
    const n = this.operators.length;
    if (!n) return true;
    let tx = 0;
    let tz = 0;
    for (const o of this.operators) {
      tx += o.x / n;
      tz += o.z / n;
    }
    const v = this.droneView;
    let cam: { x: number; y: number; z: number };
    // (a view still hanging over the FOB map says nothing about this one)
    if (v && Math.hypot(v.x - tx, v.z - tz) < 90) {
      cam = v;
      const { m } = v;
      const inFrame = (y: number) => {
        const w = m[3] * x + m[7] * y + m[11] * z + m[15];
        if (w <= 0) return false;
        const px = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
        const py = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
        return Math.abs(px) < 1.06 && Math.abs(py) < 1.06;
      };
      if (!inFrame(0) && !inFrame(1.9)) return false;
    } else {
      const lookZ = tz - (this.sideOp && this.sideOp.arena.routeLen > 0 ? 5 : 2);
      cam = { x: tx, y: 74, z: lookZ + 30 };
      if (Math.abs(x - tx) > 40 || Math.abs(z - lookZ) > 25) return false;
    }
    // sight line to the head against the buildings
    const dx = cam.x - x;
    const dz = cam.z - z;
    const dy = cam.y - 1.9;
    for (const b of this.tallBlocks) {
      const top = Math.min(1, (b.h - 1.9) / dy); // the line is above the roof beyond this
      if (top <= 0) continue;
      let t0 = 0;
      let t1 = top;
      for (const [p, d, lo, hi] of [[x, dx, b.x0, b.x1], [z, dz, b.z0, b.z1]]) {
        if (Math.abs(d) < 1e-6) {
          if (p < lo || p > hi) t1 = -1;
          continue;
        }
        const a = (lo - p) / d;
        const c = (hi - p) / d;
        t0 = Math.max(t0, Math.min(a, c));
        t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 < t1) return false;
    }
    return true;
  }

  /** where along (x0,z0)-(x1,z1) a side op's buildings, walls, containers or sheds first cut the line (0..1), or null */
  private wallHit(x0: number, z0: number, x1: number, z1: number): number | null {
    let first: number | null = null;
    for (const b of this.sightWalls) {
      const ax = x0 - b.x;
      const az = z0 - b.z;
      const px = ax * b.cos - az * b.sin;
      const pz = ax * b.sin + az * b.cos;
      if (Math.abs(px) < b.hw && Math.abs(pz) < b.hd) continue; // standing in it (soldiers do not collide with props)
      const ex = x1 - x0;
      const ez = z1 - z0;
      const dx = ex * b.cos - ez * b.sin;
      const dz = ex * b.sin + ez * b.cos;
      let t0 = 0;
      let t1 = 1;
      if (Math.abs(dx) < 1e-9) {
        if (Math.abs(px) >= b.hw) continue;
      } else {
        const u = (-b.hw - px) / dx;
        const v = (b.hw - px) / dx;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (Math.abs(dz) < 1e-9) {
        if (Math.abs(pz) >= b.hd) continue;
      } else {
        const u = (-b.hd - pz) / dz;
        const v = (b.hd - pz) / dz;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 < t1 && (first === null || t0 < first)) first = t0;
    }
    return first;
  }

  /** where scenery first stops a round on this line (0..1), or null: side-op footprints, or the FOB map's cover */
  private roundStop(x0: number, z0: number, x1: number, z1: number) {
    if (this.mission0) return null;
    return this.sideOp ? this.wallHit(x0, z0, x1, z1) : this.cover.hit(x0, z0, x1, z1);
  }

  /** something big stands between these two (whoever is at arm's length can always be shot) */
  private sightBlocked(x0: number, z0: number, x1: number, z1: number) {
    return Math.hypot(x1 - x0, z1 - z0) >= 4 && this.roundStop(x0, z0, x1, z1) !== null;
  }

  private navGridFor(e: EnemyEntity) {
    return e.radius > 1 ? this.carNav?.big : this.carNav?.grid;
  }

  /** where to walk right now to get to (gx, gz): the point itself, or the next corner of the way round a car */
  private roundCars(e: EnemyEntity, gx: number, gz: number, dt: number): { x: number; z: number } {
    const grid = this.navGridFor(e);
    if (!grid) return { x: gx, z: gz };
    e.detourCd = Math.max(0, (e.detourCd ?? 0) - dt);
    if (grid.clearLine(e.x, e.z, gx, gz)) {
      e.detour = undefined;
      return { x: gx, z: gz };
    }
    const next = () => {
      const way = e.detour;
      if (!way?.length) return null;
      // cut to the furthest point ahead that can be walked to in a straight line
      let k = -1;
      for (let i = 0; i < way.length && grid.clearLine(e.x, e.z, way[i].x, way[i].z); i++) k = i;
      if (k > 0) way.splice(0, k);
      if (way.length === 1 && Math.hypot(way[0].x - e.x, way[0].z - e.z) < 0.4) return null;
      return k < 0 && e.detourCd === 0 ? null : way[0];
    };
    // the target has moved on since this way was found: look again
    const end = e.detour?.[e.detour.length - 1];
    if (end && e.detourCd === 0 && Math.hypot(end.x - gx, end.z - gz) > 3) e.detour = undefined;
    let p = next();
    if (!p && e.detourCd === 0) {
      e.detourCd = 0.3;
      e.detour = grid.path(e.x, e.z, gx, gz) ?? undefined;
      p = next();
    }
    return p ?? { x: gx, z: gz };
  }

  private chaseField(onCiv: boolean): NavField | null {
    const s = this.sideOp;
    if (!s || !this.mission0) return null;
    let c = this.chaseFields;
    if (!c || c.arena !== s.arena || c.layout !== mission0LayoutVersion()) {
      const walk = s.arena.walk;
      const x0 = Math.min(...walk.map((r) => r.x0));
      const z0 = Math.min(...walk.map((r) => r.z0));
      const w = Math.ceil((Math.max(...walk.map((r) => r.x1)) - x0) / 0.5);
      const h = Math.ceil((Math.max(...walk.map((r) => r.z1)) - z0) / 0.5);
      const team = new NavField(x0, z0, w, h);
      // same body size as the collision below, for the biggest infected Mission 0 sends
      const r = 0.62;
      team.setOpen((x, z) => {
        if (!walk.some((q) => x >= q.x0 + r && x <= q.x1 - r && z >= q.z0 + r && z <= q.z1 - r)) return false;
        const p = pushOutOfMission0Obstacles(x, z, r);
        return p.x === x && p.z === z;
      });
      const civ = new NavField(x0, z0, w, h);
      civ.setOpen((x, z) => team.open[team.at(x, z)] === 1);
      c = this.chaseFields = { layout: mission0LayoutVersion(), arena: s.arena, team, civ, teamKey: '', civKey: '' };
    }
    const f = onCiv ? c.civ : c.team;
    const targets = onCiv ? (s.civ ? [s.civ] : []) : this.operators;
    // people stand right up against the cars, so the goal is every open cell within arm's length of them
    const cells = targets.map((t) => f.at(t.x, t.z));
    const key = cells.join();
    if (key !== (onCiv ? c.civKey : c.teamKey)) {
      const goals: number[] = [];
      targets.forEach((t, k) => {
        if (cells[k] < 0) return;
        for (const [reach, had] of [[2, goals.length], [3, goals.length]]) {
          if (goals.length > had) break;
          for (let j = -reach; j <= reach; j++)
            for (let i = -reach; i <= reach; i++) {
              const n = f.at(t.x + i * 0.5, t.z + j * 0.5);
              if (n >= 0 && f.open[n]) goals.push(n);
            }
        }
      });
      f.solve(goals);
      if (onCiv) c.civKey = key;
      else c.teamKey = key;
    }
    return f;
  }

  public devClearEnemies() {
    this.enemies = [];
    this.spawnQueue = [];
    this.devQueue = [];
    this.showRadio('DEV: FIELD CLEARED');
    this.notifyUI(true);
  }

  /** between waves only: the next DEPLOY starts wave n */
  public devSetWave(n: number) {
    if (this.phase !== 'PREP') {
      this.showRadio('DEV: SET DAY ONLY BETWEEN DAYS');
      return;
    }
    this.wave = Math.max(1, Math.min(60, Math.round(n)));
    this.showRadio(`DEV: NEXT DAY = ${this.wave}`);
    this.notifyUI(true);
  }

  public devResetSideOps() {
    this.salvageRunsLeft = SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
    this.sideOpUsedThisBreak = false;
    this.showRadio('DEV: SIDE OPS RESET');
    this.notifyUI(true);
  }

  /** Sensor a special night forces on the drone right now, or null when the player's choice stands */
  public forcedOptic(): OpticMode | null {
    if (this.phase !== 'COMBAT') return null;
    if (this.night === 'JAMMED') return 'cctv';
    if (this.night === 'BLACKOUT' && this.thermalBattery <= 0) return 'nvg';
    return null;
  }

  /** Tools only (FX editor, labs): show any sensor, bypassing the WHOT/BHOT player rule */
  public previewOptic(mode: OpticMode) {
    this.playerOptic = mode;
    this.optic = mode;
    this.notifyUI(true);
  }

  /** Player can only switch WHOT / BHOT. NVG and CCTV come from forced sensor nights (forcedOptic). */
  public setOptic(mode: OpticMode) {
    if (!PLAYER_OPTICS.includes(mode)) return;
    const forced = this.forcedOptic();
    if (forced) {
      this.showRadio(
        forced === 'cctv'
          ? 'SENSOR JAMMED — CCTV ONLY UNTIL THE DAY IS CLEARED. FIRE FLARES TO LIGHT TARGETS.'
          : 'THERMAL CORE DEPLETED — NVG ONLY UNTIL THE DAY IS CLEARED.'
      );
      SoundEngine.playClick(300);
      return;
    }
    this.playerOptic = mode;
    this.optic = mode;
    if (this.mission0 && !this.mission0.thermalToggled) this.mission0.thermalToggled = true;
    SoundEngine.playClick(900);
    this.showRadio(`OPTIC SENSOR: ${mode.toUpperCase()}`);
    this.notifyUI(true);
  }

  public toggleFov() {
    this.fovMode = this.fovMode === 'WFOV' ? 'NFOV' : 'WFOV';
    SoundEngine.playClick(840);
    this.showRadio(`OPTICAL ZOOM: ${this.fovMode}`);
    this.notifyUI(true);
  }

  public toggleQuality() {
    this.quality = this.quality === 'HIGH' ? 'LOW' : 'HIGH';
    SoundEngine.playClick(780);
    this.showRadio(`RENDER QUALITY: ${this.quality}`);
    this.notifyUI(true);
  }

  public toggleGameSpeed() {
    this.gameSpeed = this.gameSpeed === 1 ? 2 : 1;
    SoundEngine.playClick(820);
    this.notifyUI(true);
  }

  public toggleMute() {
    SoundEngine.init();
    SoundEngine.setMuted(!SoundEngine.muted);
    this.notifyUI(true);
  }

  public setPausedByModal(paused: boolean) {
    this.pausedByModal = paused;
    this.notifyUI(true);
  }

  public selectOperator(id: number) {
    this.selectedOperatorId = id;
    SoundEngine.playClick(760);
    this.notifyUI(true);
  }

  public deselectOperator() {
    if (this.selectedOperatorId === NOBODY) return;
    this.selectedOperatorId = NOBODY;
    this.notifyUI(true);
  }

  /** the picked soldier died or stayed behind: nobody is picked, never somebody else in their place */
  private dropStaleSelection() {
    if (!this.operators.some((o) => o.id === this.selectedOperatorId)) this.selectedOperatorId = NOBODY;
  }

  /** why these two can't trade places right now (Thai, for the player), or null when they can */
  public swapPostsBlock(aId: number, bId: number): string | null {
    const a = this.operators.find((o) => o.id === aId);
    const b = this.operators.find((o) => o.id === bId);
    if (!a || !b || a === b || this.mission0) return 'สลับตำแหน่งไม่ได้';
    if (this.sideOp) return null;
    if (a.weapon?.baseId === 'M2' || b.weapon?.baseId === 'M2') return 'ปืน M2 ตั้งอยู่กลางป้อม ย้ายที่ไม่ได้';
    if (a.resting !== b.resting) {
      if (this.phase !== 'PREP') return 'เปลี่ยนคนเฝ้าป้อมได้เฉพาะช่วงพัก';
      const up = a.resting ? a : b;
      if (up.wounded || !up.weapon) return `${shortName(up.callsign)} ${up.wounded ? 'บาดเจ็บ ขึ้นป้อมไม่ได้' : 'ไม่มีปืน ขึ้นป้อมไม่ได้'}`;
    }
    return null;
  }

  /**
   * Two soldiers trade places: their posts on the FOB wall (or wall and yard in a narrow district), or their spots
   * in the formation on a side op. They walk there, and hold fire on the way. The order of `operators` is the order
   * on the wall from left to right, so it is saved with the squad.
   */
  public swapPosts(aId: number, bId: number): boolean {
    const why = this.swapPostsBlock(aId, bId);
    if (why) {
      this.showRadio(why);
      return false;
    }
    const i = this.operators.findIndex((o) => o.id === aId);
    const j = this.operators.findIndex((o) => o.id === bId);
    const a = this.operators[i];
    const b = this.operators[j];
    [this.operators[i], this.operators[j]] = [b, a];
    if (!this.sideOp) {
      this.wallIds = this.wallIds.map((id) => (id === aId ? bId : id === bId ? aId : id));
      // anyone still on the way from an earlier swap keeps walking
      const was = this.operators.filter((o) => o === a || o === b || o.postWalk).map((o) => ({ o, x: o.x, z: o.z, yaw: o.yaw }));
      this.repositionOperators();
      for (const w of was) {
        const { o } = w;
        // behind the others on the wall, and not through each other
        o.postWalk = { fromX: w.x, fromZ: w.z, x: o.x, z: o.z, yaw: o.resting ? o.yaw : Math.PI, done: 0, lane: o === b ? 1.75 : 0.95 };
        o.x = w.x;
        o.z = w.z;
        o.yaw = w.yaw;
      }
      if (this.phase === 'PREP') this.saveGame('auto');
    }
    this.showRadio(`${shortName(a.callsign)} สลับตำแหน่งกับ ${shortName(b.callsign)}`);
    SoundEngine.playClick(880);
    this.notifyUI(true);
    return true;
  }

  /** soldiers on the way to a new post on the wall */
  private updatePostWalks(dt: number) {
    for (const op of this.operators) {
      const w = op.postWalk;
      if (!w || op.throwing) continue;
      const len = Math.hypot(w.x - w.fromX, w.z - w.fromZ);
      const ramp = Math.min(1.4, len / 2);
      // slower while stepping back from the wall and up to it, which adds to the distance
      const slow = Math.min(w.done, len - w.done) < ramp ? 0.55 : 1;
      w.done = Math.min(len, w.done + POST_WALK_SPEED * slow * dt);
      if (w.done < len) {
        const k = w.done / len;
        // step back from the wall, along behind it, and up to it again
        const edge = Math.min(1, Math.min(w.done, len - w.done) / ramp);
        const x = w.fromX + (w.x - w.fromX) * k;
        const z = w.fromZ + (w.z - w.fromZ) * k + w.lane * edge * edge * (3 - 2 * edge);
        op.yaw = turnToward(op.yaw, Math.atan2(x - op.x, z - op.z), OP_TURN_RATE * 2.5 * dt);
        op.moveSpeed = Math.hypot(x - op.x, z - op.z) / dt;
        op.x = x;
        op.z = z;
        continue;
      }
      op.x = w.x;
      op.z = w.z;
      op.moveSpeed = 0;
      op.yaw = turnToward(op.yaw, w.yaw, OP_TURN_RATE * 2.5 * dt);
      if (Math.abs(Math.sin((op.yaw - w.yaw) / 2)) < 0.02) op.postWalk = undefined;
    }
  }

  public setOperatorPriority(opId: number, mode: TargetPriority) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return;
    op.targetMode = mode;
    SoundEngine.playClick(640);
    this.notifyUI(true);
  }

  public setLaserCoords(worldX: number, worldZ: number) {
    if (this.sideOp) {
      const b = this.sideOp.arena.bounds;
      this.laserWorldX = Math.max(b.x0, Math.min(b.x1, worldX));
      this.laserWorldZ = Math.max(b.z0, Math.min(b.z1, worldZ));
    } else {
      this.laserWorldX = Math.max(-WAVE_CONFIG.CORRIDOR_HALF_W, Math.min(WAVE_CONFIG.CORRIDOR_HALF_W, worldX));
      this.laserWorldZ = Math.max(-WAVE_CONFIG.CORRIDOR_LENGTH, Math.min(WAVE_CONFIG.BARRICADE_Z - 1, worldZ));
    }
    const easting = Math.floor(7280 + this.laserWorldX * 4);
    const northing = Math.floor(1900 - this.laserWorldZ * 4);
    this.mgrs = `47Q ${easting} ${northing}`;
  }

  public onPointerDown(worldX: number, worldZ: number) {
    SoundEngine.init();
    this.setLaserCoords(worldX, worldZ);
    if (this.armedSupport) {
      if (this.armedSupport === 'mortar' || this.armedSupport === 'a10') {
        this.dispatchSupportStrike(this.armedSupport, this.laserWorldX, this.laserWorldZ);
      } else if (this.armedSupport === 'napalm') {
        this.dispatchNapalm(this.laserWorldX, this.laserWorldZ);
      } else if (this.armedSupport === 'mine1' || this.armedSupport === 'mine2' || this.armedSupport === 'mine3') {
        this.plantMine(Number(this.armedSupport.slice(4)) as MineTier, worldX, worldZ);
      } else {
        this.throwGrenade(this.armedSupport, this.laserWorldX, this.laserWorldZ);
      }
      return;
    }
    this.laserActive = true;
  }

  public onPointerUp() {
    this.laserActive = false;
  }

  // ============================================================================
  // SUPPORTS (§B8) — every skill scales with its COMMAND UPGRADE level (meta.ts)
  // ============================================================================
  /** Skill numbers after permanent upgrades */
  public skillStats() {
    const m = lvl('sk_mortar');
    const a = lvl('sk_a10');
    const f = lvl('sk_fire');
    const u = lvl('sk_uav');
    return {
      mortarRounds: SUPPORTS.MORTAR.rounds + m,
      mortarCd: SUPPORTS.MORTAR.cooldown * (1 - m * 0.08),
      a10DmgMult: 1 + a * 0.15,
      a10PerWave: SUPPORTS.A10.perWave + (a >= 3 ? 1 : 0),
      fireDuration: SUPPORTS.FIRE_DISCIPLINE.duration + f * 2,
      fireCd: SUPPORTS.FIRE_DISCIPLINE.cooldown - f * 10,
      uavDuration: SUPPORTS.UAV.duration + u * 2,
      uavVulnPct: SUPPORTS.UAV.vulnPct + u * 4,
      uavCd: SUPPORTS.UAV.cooldown,
      nadeRadiusMult: 1 + lvl('sk_nade') * 0.12,
      fragDmgMult: 1 + lvl('sk_nade') * 0.15,
    };
  }

  public armSupport(type: 'mortar' | 'a10' | 'napalm') {
    SoundEngine.init();
    if (this.cooldowns[type] > 0) return;
    if (this.districtRule() === 'civilians') {
      this.showRadio('มีคนติดอยู่ในบ้าน เขตนี้ห้ามใช้ครก นาปาล์ม และ A-10');
      this.notifyUI(true);
      return;
    }
    if (type === 'napalm') {
      if (this.armedSupport !== 'napalm') {
        if (this.sideOp) {
          this.showRadio('NO FAST MOVERS ON STATION FOR THE SIDE OP');
          this.notifyUI(true);
          return;
        }
        if (this.wave < SUPPORTS.NAPALM.unlockWave && !this.devNoCooldown) {
          this.showRadio(`NAPALM UNAVAILABLE UNTIL DAY ${this.dayLabel(SUPPORTS.NAPALM.unlockWave)}`);
          this.notifyUI(true);
          return;
        }
        if (this.scrap < SUPPORTS.NAPALM.cost) {
          this.showRadio(`INSUFFICIENT SALVAGE FOR NAPALM (${SUPPORTS.NAPALM.cost} REQUIRED)`);
          this.notifyUI(true);
          return;
        }
      }
      this.armedSupport = this.armedSupport === 'napalm' ? null : 'napalm';
      if (this.armedSupport) this.showRadio('DESIGNATE THE NAPALM RUN — STRIP BURNS ACROSS THE CORRIDOR');
      this.notifyUI(true);
      return;
    }
    // Fire support is a scarce asset: salvage cost, A-10 unlock wave and limited sorties per wave
    if (this.armedSupport !== type) {
      const cost = type === 'mortar' ? SUPPORTS.MORTAR.cost : SUPPORTS.A10.cost;
      if (type === 'a10' && this.wave < SUPPORTS.A10.unlockWave && !this.devNoCooldown) {
        this.showRadio(`HAWG FLIGHT UNAVAILABLE UNTIL DAY ${this.dayLabel(SUPPORTS.A10.unlockWave)}`);
        this.notifyUI(true);
        return;
      }
      if (type === 'a10' && this.a10SortiesThisWave >= this.skillStats().a10PerWave) {
        this.showRadio('HAWG-11 WINCHESTER — NO MORE SORTIES TODAY');
        this.notifyUI(true);
        return;
      }
      if (this.scrap < cost) {
        this.showRadio(`INSUFFICIENT SALVAGE FOR ${type === 'mortar' ? 'MORTAR' : 'A-10'} (${cost} REQUIRED)`);
        this.notifyUI(true);
        return;
      }
    }
    this.armedSupport = this.armedSupport === type ? null : type;
    if (this.armedSupport) {
      this.showRadio(`DESIGNATE IMPACT ZONE FOR ${type === 'mortar' ? '60MM MORTAR' : 'A-10 30MM STRAFE'}`);
    }
    this.notifyUI(true);
  }

  public triggerFireDiscipline() {
    SoundEngine.init();
    if (this.cooldowns.flare > 0) return;
    const sk = this.skillStats();
    this.cooldowns.flare = sk.fireCd;
    this.fireDisciplineTimer = sk.fireDuration;
    this.showRadio(`FIRE DISCIPLINE OVERRIDE: RAPID FIRE ${sk.fireDuration}S (${SUPPORTS.FIRE_DISCIPLINE.accPenaltyPp} HIT)`);
    this.notifyUI(true);
  }

  /** [F] UAV MARK: an overhead UAV lases the whole kill-zone, every infected takes extra damage */
  public triggerUavMark() {
    SoundEngine.init();
    if (this.cooldowns.uav > 0 || this.phase !== 'COMBAT') return;
    if (this.scrap < SUPPORTS.UAV.cost) {
      this.showRadio(`INSUFFICIENT SALVAGE FOR UAV MARK (${SUPPORTS.UAV.cost} REQUIRED)`);
      return;
    }
    const sk = this.skillStats();
    this.scrap -= SUPPORTS.UAV.cost;
    this.cooldowns.uav = sk.uavCd;
    this.uavTimer = sk.uavDuration;
    for (const e of this.enemies) e.vulnerabilityTimer = Math.max(e.vulnerabilityTimer, sk.uavDuration);
    this.showRadio(`REAPER-2 LASING KILL-ZONE — ALL TARGETS +${sk.uavVulnPct}% DMG FOR ${sk.uavDuration}S`);
    this.notifyUI(true);
  }

  /** Current extra damage % that marked (vulnerable) targets take */
  public vulnerabilityPct() {
    return this.uavTimer > 0 ? this.skillStats().uavVulnPct : 8;
  }

  // ---------------------------------------------------------------- throwables
  public armGrenade(type: GrenadeType) {
    SoundEngine.init();
    if (this.grenades[type] <= 0) {
      this.showRadio(`NO ${GRENADES[type].name} LEFT — BUY IN ARMORY (${GRENADES[type].cost} SALVAGE)`);
      return;
    }
    this.armedSupport = this.armedSupport === type ? null : type;
    if (this.armedSupport) this.showRadio(`${GRENADES[type].name} READY — DESIGNATE THROW POINT`);
    this.notifyUI(true);
  }

  /** round 21 (Tawan): no resupply runs to the shop while a team is out on a side op */
  private shopLockedBySideOp() {
    if (!this.sideOp) return false;
    this.showRadio('SIDE OP IN PROGRESS — NO RESUPPLY UNTIL THE TEAM IS BACK');
    return true;
  }

  public buyGrenade(type: GrenadeType) {
    if (this.shopLockedBySideOp()) return;
    const g = GRENADES[type];
    if (this.scrap < g.cost) return;
    if (this.grenades[type] >= this.grenadeCap()) {
      this.showRadio(`ORDNANCE LOCKER FULL (${this.grenadeCap()} PER TYPE) — UPGRADE THE LOCKER`);
      return;
    }
    this.scrap -= g.cost;
    this.grenades[type]++;
    SoundEngine.playUpgrade();
    this.notifyUI(true);
  }

  /** grenades in a hand or in the air, oldest first (drawn by render/fx/thrownNades.ts) */
  public pendingNades: ThrownNade[] = [];
  private nadeIdCounter = 1;

  private throwGrenade(type: GrenadeType, x: number, z: number) {
    if (this.grenades[type] <= 0) return;
    // Mission 0: always Sgt. Sak, from his police car, even while he waits for Thana to get there (Tawan)
    const sak = this.mission0 ? this.renderOperators().find((o) => o.callsign === SAK_CALLSIGN) : undefined;
    const g = sak ? { ...GRENADES[type], maxRange: MISSION0_THROW_RANGE } : GRENADES[type];
    // round 19: a random soldier who is free (not reloading) and in throwing range does the throw,
    // falling back to the closest one; he plays the throw animation
    const byDist = this.operators.filter((o) => !o.resting).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    const free = byDist.filter((o) => o.reloading <= 0 && !o.throwing && !o.treating && Math.hypot(o.x - x, o.z - z) <= g.maxRange);
    const thrower = sak ?? (free.length ? free[Math.floor(Math.random() * free.length)] : byDist.find((o) => !o.throwing) ?? byDist[0]);
    if (type === 'frag') this.mission0DrillDone('grenade');
    if (thrower) {
      if (type !== 'flare') thrower.throwing = THROW_TOTAL; // the flare is a pistol shot, not a throw
      thrower.yaw = Math.atan2(x - thrower.x, z - thrower.z);
    }
    if (thrower && Math.hypot(thrower.x - x, thrower.z - z) > g.maxRange) {
      const k = g.maxRange / Math.hypot(thrower.x - x, thrower.z - z);
      x = thrower.x + (x - thrower.x) * k;
      z = thrower.z + (z - thrower.z) * k;
      this.showRadio(`OUT OF THROWING RANGE — ${g.name} LANDS SHORT (${g.maxRange}M)`);
    } else {
      this.showRadio(`${thrower?.callsign.split(' ')[0] ?? 'OPERATOR'}: ${type === 'frag' ? 'FRAG OUT!' : type === 'flash' ? 'FLASHBANG OUT!' : type === 'flare' ? 'FLARE UP — LIGHTING IT UP!' : type === 'molotov' ? 'MOLOTOV OUT — BURN THEM!' : 'CONCUSSION OUT!'}`);
    }
    this.grenades[type]--;
    if (type === 'flare') {
      const sx = thrower?.x ?? 0;
      const sz = thrower?.z ?? 0;
      SoundEngine.playGunshot('LAUNCHER', true, false);
      if (this.flares.length >= 2) this.flares.shift(); // two up at once; a third replaces the oldest
      this.flares.push({ id: this.flareId++, x: sx, y: 1.5, z: sz, life: FLARE_BURN, sx, sz, tx: x, tz: z });
    } else {
      const flight = throwFlight(thrower ? Math.hypot(thrower.x - x, thrower.z - z) : 0);
      const fuse = flight + (type === 'molotov' ? 0 : THROW_ROLL); // a bottle breaks where it lands
      this.pendingNades.push({ id: this.nadeIdCounter++, type, x, z, throwerId: thrower?.id ?? null, hold: thrower ? THROW_RELEASE : 0, timer: fuse, fuse, flight, sx: thrower?.x ?? x, sz: thrower?.z ?? z });
    }
    this.armedSupport = null;
    this.notifyUI(true);
  }

  /** inside a burning flare's pool of light: the dark/optic handicap doesn't apply */
  /** the ground burning flares light up right now */
  public litPatches() {
    return this.flares.filter((f) => FLARE_BURN - f.life >= FLARE_RISE * 0.8).map((f) => ({ x: f.x, z: f.z, r: flareRadius(f.y) }));
  }

  public inFlare(e: { x: number; z: number }) {
    for (const f of this.flares) {
      if (FLARE_BURN - f.life < FLARE_RISE * 0.8) continue; // still climbing: the star isn't lit yet
      if (Math.hypot(e.x - f.x, e.z - f.z) <= flareRadius(f.y)) return true;
    }
    return false;
  }

  private updateGrenades(dt: number) {
    const sk = this.skillStats();
    // the squad's own throws run in updateOperators; Sak can also throw while he still waits at the roadblock
    for (const o of this.m0Standby) if (o.throwing) o.throwing = Math.max(0, o.throwing - dt);
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.flares.splice(i, 1);
        continue;
      }
      const t = FLARE_BURN - f.life;
      if (t < FLARE_RISE) {
        // climbing star: straight-ish line toward the aim point, decelerating up to the apex
        const u = t / FLARE_RISE;
        const ease = 1 - (1 - u) * (1 - u);
        f.x = f.sx + (f.tx - f.sx) * ease;
        f.z = f.sz + (f.tz - f.sz) * ease;
        f.y = 1.5 + (FLARE_APEX - 1.5) * ease;
      } else {
        // under the canopy: sinks slowly and drifts with the wind, burns out just above the ground
        const fall = (FLARE_APEX - 3) / (FLARE_BURN - FLARE_RISE);
        f.y = Math.max(2, f.y - fall * dt);
        f.x += 0.35 * dt + Math.sin(t * 0.7 + f.id) * 0.25 * dt;
        f.z += Math.cos(t * 0.5 + f.id) * 0.2 * dt;
      }
    }
    for (let i = this.pendingNades.length - 1; i >= 0; i--) {
      const n = this.pendingNades[i];
      if (n.hold > 0) {
        // still in the hand: it goes with the soldier, and back in the locker if he falls before he lets go
        const by = this.renderOperators().find((o) => o.id === n.throwerId);
        if (!by) {
          this.grenades[n.type]++;
          this.pendingNades.splice(i, 1);
          continue;
        }
        n.sx = by.x;
        n.sz = by.z;
        n.hold = Math.max(0, n.hold - dt);
        continue;
      }
      n.timer -= dt;
      if (n.timer > 0) continue;
      this.pendingNades.splice(i, 1);
      const r = GRENADES[n.type].radius * sk.nadeRadiusMult;
      if (n.type === 'molotov') {
        // glass breaks, fuel splashes and catches with a soft whump
        SoundEngine.playExplosion(false);
        this.addFire(n.x, n.z, r, MOLOTOV_BURN, MOLOTOV_DPS, 'molotov');
        continue;
      }
      if (n.type === 'frag') {
        SoundEngine.playExplosion(false);
        this.agcWhiteoutPulse = Math.min(1, this.agcWhiteoutPulse + 0.45);
        this.thermalEvents.push({ type: 'explosion', x: n.x, y: 0.2, z: n.z, radius: r * 0.7, heavy: false });
        this.thermalEvents.push({ type: 'crater', x: n.x, y: 0.03, z: n.z, radius: 1.1 });
        this.applyExplosiveDamage(n.x, n.z, r * 0.55, r, 210 * sk.fragDmgMult, 25);
        this.cookDrums(n.x, n.z, r * 0.55);
      } else if (n.type === 'flash') {
        // blinding flash: bright AGC whiteout, everything in radius frozen & unable to attack
        this.agcWhiteoutPulse = Math.min(1, this.agcWhiteoutPulse + 0.8);
        this.thermalEvents.push({ type: 'explosion', x: n.x, y: 0.4, z: n.z, radius: 1.2, heavy: false });
        for (const e of this.enemies) {
          if (Math.hypot(e.x - n.x, e.z - n.z) <= r + e.radius) e.stunTimer = e.isBoss ? 1.2 : e.isMiniBoss ? 2 : 3.5;
        }
      } else {
        // concussion: small damage + heavy slow, staggers armour
        SoundEngine.playExplosion(false);
        this.thermalEvents.push({ type: 'explosion', x: n.x, y: 0.2, z: n.z, radius: r * 0.4, heavy: false });
        this.applyExplosiveDamage(n.x, n.z, r * 0.4, r, 40, 10);
        for (const e of this.enemies) {
          if (Math.hypot(e.x - n.x, e.z - n.z) <= r + e.radius) {
            e.slowTimer = e.isBoss ? 3 : 6;
            e.hitFlinch = 0.25;
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- fire (round 26)
  private addFire(x: number, z: number, r: number, life: number, dps: number, kind: FireZone['kind'], y?: number) {
    if (this.fires.length >= 28) {
      // drop the weakest small fire first
      const i = this.fires.findIndex((f) => f.kind === 'spread');
      this.fires.splice(i >= 0 ? i : 0, 1);
    }
    this.fires.push({ id: this.fireId++, x, z, r, life, max: life, dps, kind, ...(y !== undefined ? { y } : {}) });
  }

  /** inside burning ground? (strength 0..1 by how fresh the fire is) */
  public fireAt(x: number, z: number) {
    for (const f of this.fires) if (Math.hypot(x - f.x, z - f.z) <= f.r) return f;
    return null;
  }

  private updateFires(dt: number) {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      this.fires[i].life -= dt;
      if (this.fires[i].life <= 0) this.fires.splice(i, 1);
    }
    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (!e) continue; // a chained blast already took it
      let dps = 0;
      for (const f of this.fires) {
        if (Math.hypot(e.x - f.x, e.z - f.z) > f.r + e.radius * 0.5) continue;
        // a fire dies down over its last few seconds
        dps = Math.max(dps, f.dps * Math.min(1, f.life / 2.5));
      }
      if (dps > 0) e.burnTimer = AFTERBURN;
      else if ((e.burnTimer ?? 0) > 0) {
        e.burnTimer = Math.max(0, e.burnTimer! - dt);
        dps = AFTERBURN_DPS;
      }
      if (dps <= 0) continue;
      // fire cooks through flesh but big armoured things shrug a lot of it off
      const resist = e.isBoss ? 0.45 : e.isMiniBoss ? 0.7 : 1;
      e.burnAcc = (e.burnAcc ?? 0) + dps * resist * dt;
      e.burnTick = (e.burnTick ?? 0) - dt;
      if (e.burnTick <= 0) {
        e.burnTick = 0.4;
        const dmg = e.burnAcc;
        e.burnAcc = 0;
        const wasAlive = e.hp > 0;
        this.damageEnemy(e, dmg, null, false, 0, 0);
        // a body that burns out where it falls keeps smouldering for a moment
        if (wasAlive && e.hp <= 0 && Math.random() < 0.45) this.addFire(e.x, e.z, 1.4, 3.5, 14, 'spread');
      }
    }
  }

  private dispatchNapalm(x: number, z: number) {
    const N = SUPPORTS.NAPALM;
    this.cooldowns.napalm = N.cooldown;
    this.scrap -= N.cost;
    this.delayedStrikes.push({ id: this.strikeIdCounter++, type: 'napalm', x, z, timer: N.delay, totalDelay: N.delay, roundsRemaining: 1, nextRoundTimer: 0 });
    this.showRadio(`NAPALM INBOUND — FAST MOVER ETA ${N.delay}S — CLEAR THE STRIP`);
    this.armedSupport = null;
    this.notifyUI(true);
  }

  private dropNapalm(x: number, z: number) {
    const N = SUPPORTS.NAPALM;
    SoundEngine.playA10Brrrt();
    SoundEngine.playExplosion(true);
    this.agcWhiteoutPulse = Math.min(1, this.agcWhiteoutPulse + 0.7);
    this.thermalEvents.push({ type: 'a10_pass', x, y: 8, z });
    const half = N.length / 2;
    for (let p = 0; p < N.patches; p++) {
      const t = p / (N.patches - 1);
      const px = Math.max(-WAVE_CONFIG.CORRIDOR_HALF_W, Math.min(WAVE_CONFIG.CORRIDOR_HALF_W, x - half + t * N.length + (Math.random() - 0.5) * 2));
      const pz = z + (Math.random() - 0.5) * 3;
      // canisters tumble in one after another along the run
      this.pendingFireDrops.push({ x: px, z: pz, timer: p * 0.09 });
    }
    if (z > N.dangerCloseZ) {
      this.baseHp = Math.max(0, this.baseHp - N.dangerCloseFobDmg);
      this.showRadio('DANGER CLOSE! NAPALM SPLASHED THE PERIMETER');
    } else {
      this.showRadio('NAPALM ON TARGET — THE STRIP IS BURNING');
    }
  }

  private pendingFireDrops: { x: number; z: number; timer: number }[] = [];

  private updateFireDrops(dt: number) {
    const N = SUPPORTS.NAPALM;
    for (let i = this.pendingFireDrops.length - 1; i >= 0; i--) {
      const d = this.pendingFireDrops[i];
      d.timer -= dt;
      if (d.timer > 0) continue;
      this.pendingFireDrops.splice(i, 1);
      this.thermalEvents.push({ type: 'explosion', x: d.x, y: 0.3, z: d.z, radius: N.patchRadius * 1.1, heavy: true, variant: 'thermo' });
      this.addFire(d.x, d.z, N.patchRadius, N.burn * (0.85 + Math.random() * 0.3), N.dps, 'napalm');
      // the splash itself scorches whatever it lands on
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (!e) continue; // a chained blast already took it
        if (Math.hypot(e.x - d.x, e.z - d.z) <= N.patchRadius + e.radius) this.damageEnemy(e, 60 * (e.isBoss ? 0.5 : 1), null, false, 0, 0);
      }
    }
  }

  private dispatchSupportStrike(type: 'mortar' | 'a10', x: number, z: number) {
    const hasDangerClose = this.doctrines.includes('danger_close');
    const hasHogDriver = this.doctrines.includes('hog_driver');
    const sk = this.skillStats();

    if (type === 'mortar') {
      const cd = sk.mortarCd * (hasDangerClose ? 0.75 : 1);
      this.cooldowns.mortar = cd;
      this.scrap -= SUPPORTS.MORTAR.cost;
      this.delayedStrikes.push({
        id: this.strikeIdCounter++,
        type: 'mortar',
        x,
        z,
        timer: SUPPORTS.MORTAR.flightTime,
        totalDelay: SUPPORTS.MORTAR.flightTime,
        roundsRemaining: sk.mortarRounds,
        nextRoundTimer: 0,
      });
      this.showRadio(`SHOT OUT! 60MM MORTAR SALVO (${sk.mortarRounds} RDS) — TOF ${SUPPORTS.MORTAR.flightTime}S — LEAD YOUR TARGET`);
    } else {
      const cd = Math.max(20, SUPPORTS.A10.cooldown - (hasHogDriver ? 30 : 0));
      this.cooldowns.a10 = cd;
      this.scrap -= SUPPORTS.A10.cost;
      this.a10SortiesThisWave++;
      this.delayedStrikes.push({
        id: this.strikeIdCounter++,
        type: 'a10',
        x,
        z,
        timer: SUPPORTS.A10.delay,
        totalDelay: SUPPORTS.A10.delay,
        roundsRemaining: 1,
        nextRoundTimer: 0,
      });
      this.showRadio(`HAWG-11 INBOUND! A-10 30MM GUN RUN — ETA ${SUPPORTS.A10.delay}S`);
    }
    this.armedSupport = null;
    this.notifyUI(true);
  }

  // ============================================================================
  // WAVES (§B7)
  // ============================================================================
  /** campaign: a compulsory district mission must be played before the next wave can deploy */
  public campaignMissionDue() {
    return !!this.campaign && !this.campaignWonPending && missionDue(this.campaign, this.wave);
  }

  public startNextWave() {
    if (this.phase !== 'PREP') return;
    if (this.campaignMissionDue()) {
      this.showRadio('DEPLOY LOCKED — DISTRICT MISSION REQUIRED (เปิด SIDE OPS เพื่อออกภารกิจ)');
      this.notifyUI(true);
      return;
    }
    SoundEngine.init();
    SoundEngine.playWaveStart();
    if (this.campaign && !this.sideOp && !this.mission0) noteCampaignDay();

    this.phase = 'COMBAT';
    this.waveTotalXp = 0;
    this.waveStartStats.clear();
    for (const op of this.operators) this.waveStartStats.set(op.id, { kills: op.kills, xp: op.xp, level: op.level });
    this.repairsThisWave = 0;
    this.a10SortiesThisWave = 0;

    const w = this.wave;
    const baseCount = WAVE_CONFIG.baseEnemyCount(w);
    // weather, theme and the side they come from were rolled in the break (the forecast card shows them)
    const day = this.dayForecast();
    const rule = this.districtRule();
    this.repositionOperators();
    this.dayLog = { signature: 0, drums: 0, drumKills: 0, drumFob: 0, horde: 1, wall: this.operators.filter((o) => !o.resting && !o.wounded && o.weapon).length };
    if (rule === 'drums' && !this.drums.length) this.resetDrums();
    this.thermalBattery = 100;
    this.night = day.night;
    if (this.night === 'JAMMED') {
      // the camera goes blind: hand the squad flares so they can light their own targets
      this.grenades.flare = Math.max(this.grenades.flare, 3);
      this.cooldowns.flare = 0;
    }
    if (this.campaign?.signature === 'COLD') this.grenades.flare = Math.max(this.grenades.flare, 2); // to find the cold ones with
    const windowSec = WAVE_CONFIG.spawnWindow(w);
    let weights: Partial<Record<EnemyTypeId, number>> = WAVE_CONFIG.waveMixWeights(w);
    // round 19: themed waves for variety (not on boss waves): a runner stampede, an armoured column,
    // a brood night, or a plain massive shambler tide
    let count = baseCount;
    let theme: HordeTheme | string = '';
    let hpScale = 1;
    const forced = this.devTheme && this.devTheme !== 'AUTO' ? this.devTheme : null;
    if (forced || day.theme) {
      theme = forced ?? day.theme;
      if (theme === 'SWARM') {
        // round 28: the World War Z ant swarm, hundreds of weaker infected pouring from every alley at once
        weights = { SHAM: 1, RUN: 0.45 };
        count = forced ? Math.min(500, Math.max(360, Math.round(baseCount * 3))) : Math.min(260, Math.round(baseCount * 2));
        hpScale = 0.6;
      } else if (theme === 'RUNNERS') {
        weights = { RUN: 1, ...(w >= 9 ? { RRUN: 0.25 } : {}), ...(w >= 7 ? { SPAWN: 0.15 } : {}) };
        count = Math.round(baseCount * 0.85);
      } else if (theme === 'ARMOR') {
        weights = { SHAM: 0.6, RIOT: 0.45, ARMR: w >= 7 ? 0.25 : 0, ...(w >= 9 ? { RRUN: 0.2 } : {}) };
        count = Math.round(baseCount * 0.6);
      } else if (theme === 'TIDE') {
        weights = { SHAM: 1, RUN: 0.08 };
        count = Math.min(300, Math.round(baseCount * 1.35));
      } else {
        weights = { SHAM: 0.7, BROOD: 0.3, RUN: 0.15 };
        count = Math.round(baseCount * 0.8);
      }
    }
    if (this.campaign) {
      const bossMult = this.campaign.kind === 'capture' && w === this.campaign.finalWave ? this.campaign.bossCountMult ?? 1 : 1;
      this.dayLog.horde = rule === 'narrow' ? this.narrowHorde() : rule ? DISTRICTS[this.campaign.archetype]?.horde ?? 1 : 1;
      count = Math.max(4, Math.round(count * this.campaign.countMult * bossMult * this.dayLog.horde));
      const hive = hiveHorde(this.campaign, w);
      if (hive !== 1) count = Math.round(hive > 1 ? Math.max(count, Math.min(260, count * hive)) : count * hive); // 260 = the largest plain horde
    }
    // the district's own infected: about 1 in 4 of the horde (the first district opens with a plain day)
    const sig = this.campaign?.signature ?? null;
    const sigShare = sig && w > 1 ? DISTRICTS[this.campaign!.archetype]?.share ?? 0 : 0;
    const mix = (Object.entries(weights) as [EnemyTypeId, number][]).filter(([, v]) => v > 0);
    const weightSum = mix.reduce((s, [, v]) => s + v, 0);

    const queue: { type: EnemyTypeId; delay: number; vanguard?: boolean }[] = [];
    const vanguardCount = Math.min(count, Math.min(8, 4 + Math.floor(w / 2)));
    const activeWindow = Math.max(8, windowSec * 0.72);
    // WWZ surges: contacts arrive in dense pulses (packs of 6-14) instead of a steady trickle
    let surgeT = 0.9;
    let surgeLeft = 0;
    for (let i = 0; i < count; i++) {
      let roll = Math.random() * weightSum;
      let type: EnemyTypeId = 'SHAM';
      for (const [k, v] of mix) {
        if ((roll -= v) <= 0) {
          type = k;
          break;
        }
      }
      if (sig && i >= vanguardCount && Math.random() < sigShare) type = sig;
      if (i < vanguardCount) {
        queue.push({ type: type === 'ARMR' || type === 'BOMB' ? 'SHAM' : type, delay: i * 0.18, vanguard: true });
      } else {
        if (surgeLeft <= 0) {
          surgeLeft = 6 + Math.floor(Math.random() * 9);
          const frac = (i - vanguardCount) / Math.max(1, count - vanguardCount);
          surgeT = Math.max(surgeT, 0.9 + frac * activeWindow);
        }
        surgeLeft--;
        surgeT += (0.08 + Math.random() * 0.18) * (theme === 'SWARM' ? 0.35 : 1);
        queue.push({ type, delay: surgeT });
      }
    }

    // campaign: the last wave of a district is its nest boss
    const boss = dayBoss(w, this.campaign);
    const isMajorBoss = boss === 'major';
    const isMiniBoss = boss === 'mini';
    if (isMiniBoss) {
      const jugCount = WAVE_CONFIG.juggernautCount(w);
      for (let j = 0; j < jugCount; j++) {
        queue.push({ type: 'JUG', delay: activeWindow * 0.35 + j * 3.5 });
      }
      this.showRadio(`ALERT: SEISMIC CONTACT — JUGGERNAUT BREACHER (${jugCount}) INBOUND!`);
    } else if (isMajorBoss) {
      queue.push({ type: 'TYR', delay: activeWindow * 0.4 });
      this.showRadio(`CRITICAL ALERT: APEX HVT — OMEGA SIEGE TYRANT IN CORRIDOR-B!`);
    } else {
      const themeMsg: Record<string, string> = {
        RUNNERS: 'STAMPEDE — RUNNERS ONLY, FAST MOVERS ACROSS THE FRONT!',
        ARMOR: 'ARMOURED COLUMN — SHIELDS AND PLATE, BRING AP / EXPLOSIVES!',
        TIDE: 'HUMAN TIDE — MASSIVE SHAMBLER HORDE INBOUND!',
        BROOD: 'BROOD NIGHT — PREGNANT INFECTED, KILL THEM FAR OUT!',
        SWARM: 'SWARM — THEY ARE POURING OUT OF EVERY ALLEY, HOLD THE LINE!',
      };
      if (theme) this.showRadio(`DAY ${this.dayLabel(w)} · ${themeMsg[theme]}`);
      else this.showRadio(
        this.night === 'CLEAR'
          ? `DAY ${this.dayLabel(w)} CONTACTS ENTERING KILL-ZONE — WEAPONS FREE.`
          : `DAY ${this.dayLabel(w)} · ${NIGHTS[this.night].name} — ${NIGHTS[this.night].th}`
      );
    }

    queue.sort((a, b) => a.delay - b.delay);
    this.spawnQueue = queue;
    this.spawnElapsed = 0;
    this.waveTheme = theme;
    this.waveHpScale = hpScale;
    this.notifyUI(true);
  }

  /** round 28: this wave's theme ('' = plain) and the HP scale its contacts get (SWARM ones are weaker) */
  public waveTheme = '';
  private waveHpScale = 1;

  private spawnEnemy(type: EnemyTypeId, overrideX?: number, overrideZ?: number, vanguard = false) {
    // round 28 (Tawan: "they warp in"): on the main map, wave contacts start OUT of the camera's view,
    // either far up the avenue (beyond ~95 m) or deep in a side alley, and hurry until they're in view
    let alley: EnemyEntity['alley'];
    if (overrideX === undefined && overrideZ === undefined && !this.sideOp) {
      const big = type === 'JUG' || type === 'TYR';
      const from = frontShare(this.dayForecast().front, vanguard, this.districtRule());
      if (!big && this.alleys.length && Math.random() < from.alleys) {
        // mostly from the side the forecast named (either, when it has no alleys)
        const named = from.side !== null && Math.random() < FRONT_SIDE_PCT ? this.alleys.filter((a) => a.side === from.side) : [];
        const pool = named.length ? named : this.alleys;
        const a = pool[Math.floor(Math.random() * pool.length)];
        overrideX = a.side * (a.outerX - Math.random() * 6);
        overrideZ = a.z + (Math.random() - 0.5) * 2 * a.halfW * 0.7;
        alley = { side: a.side, z: a.z, halfW: a.halfW };
      } else {
        overrideZ = -(96 + Math.random() * (vanguard ? 6 : 22));
      }
    }
    const def = ENEMIES[type];
    const w = this.wave + this.hpWaveBonus;
    let hp = def.hp;
    if (type === 'JUG') {
      hp = Math.round(def.hp * WAVE_CONFIG.juggernautHpMult(w) * (this.mission0 ? 0.25 : this.campaign?.first && !this.sideOp ? CAMPAIGN_RULES.FIRST_BOSS_HP : 1));
    } else if (type === 'TYR') {
      hp = Math.round(def.hp * WAVE_CONFIG.tyrantHpMult(w));
    } else {
      hp = Math.max(1, Math.round(def.hp * WAVE_CONFIG.hpMult(w) * (this.sideOp ? 1 : this.waveHpScale)));
    }

    // the district's own infected are weaker in early districts
    const weak = !this.sideOp && type === this.campaign?.signature ? signatureStrength(w) : 1;
    const thin = ENEMIES[type].partsGuaranteed && this.districtRule() === 'narrow' ? NARROW.bossHp(this.dayLog.wall, w) : 1;
    hp = Math.max(1, Math.round(hp * weak * thin));
    // a district rule thins the horde, so each one is worth more: the day pays about the same
    const worth = !this.sideOp && this.districtRule() && !ENEMIES[type].partsGuaranteed ? Math.min(2.5, 1 / this.dayLog.horde) : 1;

    const laneX =
      overrideX !== undefined
        ? overrideX
        : type === 'JUG' || type === 'TYR'
        ? (Math.random() - 0.5) * 4
        : (Math.random() - 0.5) * (this.laneHalfW() * 1.93);
    // Stream contacts right at the visible highway approach (62-74m) instead of invisible 125m off-screen
    const defaultSpawnZ = -(62 + Math.random() * 12);
    const startZ = overrideZ !== undefined ? overrideZ : defaultSpawnZ;

    this.enemies.push({
      id: this.enemyIdCounter++,
      type,
      x: laneX,
      z: startZ,
      laneX,
      wobblePhase: Math.random() * Math.PI * 2,
      stridePhase: Math.random() * Math.PI * 2,
      hp,
      maxHp: hp,
      armor: Math.round(def.armor * weak),
      // round 19: the horde gets nastier, not just tougher: runners keep getting faster, the rest a little
      baseSpeed: def.speed * (isRunnerType(type) ? Math.min(1.45, 1 + 0.018 * (w - 1)) : type === 'JUG' || type === 'TYR' ? 1 : Math.min(1.2, 1 + 0.007 * (w - 1))),
      radius: def.radius,
      attackCd: 0.4,
      spitCd: 1.5 + Math.random() * 1.5,
      summonCd: def.summonInterval ?? 20,
      chargeTriggered: false,
      chargeTimer: 0,
      armorBroken: false,
      suppressionTimer: 0,
      vulnerabilityTimer: 0,
      hitFlinch: 0,
      footprintTimer: Math.random() * 0.8,
      salvageReward: Math.max(1, Math.round(def.salvage * 0.6 * worth)), // round 19: money was too easy
      xpReward: Math.round(def.xp * worth),
      isBoss: !!def.isBoss,
      isMiniBoss: !!def.isMiniBoss,
      alley,
      vx: 0,
    });
    const spawned = this.enemies[this.enemies.length - 1];
    if (
      spawned.isBoss &&
      this.campaign?.archetype === 'hive' &&
      !this.sideOp &&
      this.wave === this.campaign.finalWave &&
      !this.hiveBoss
    ) {
      this.hiveBoss = {
        bossId: spawned.id,
        phase: 'rage',
        daoHp: 100,
        daoMaxHp: 100,
        tendrilsTotal: 3,
        weakPointOpen: false,
        activeSceneId: 'hive_boss_p1',
        sceneTimer: 6.5,
      };
      markSeen('hive_boss_p1');
    }
  }

  /**
   * Side ops are fought out in the open street: contacts come down the avenue as usual, but a share
   * break out of the side alleys at close range and some circle in BEHIND the team (between it and the wire).
   */
  /** false = nowhere out of the player's sight right now, try again shortly */
  private spawnSideOpContact(type: EnemyTypeId): boolean {
    const s = this.sideOp!;
    const L = s.arena;
    const big = type === 'JUG' || type === 'TYR';
    if (this.mission0) {
      const m = this.mission0;
      // spawns carry their wave (SPAWN_W1/W2/W3 in the Blender layout); wave 3 also uses the wave-2 ones
      const waves = m.stage === 'riverside_wave1' ? [1] : m.stage === 'wave3_miniboss' || m.stage === 'heli_extract' ? [2, 3] : [2];
      const tagged = L.spawns.filter((p) => waves.includes(p.wave ?? 2));
      const pool = tagged.length ? tagged : L.spawns;
      const sp = pool[Math.floor(Math.random() * pool.length)];
      this.spawnEnemy(type, sp.x + (Math.random() - 0.5) * 1.0, sp.z + (Math.random() - 0.5) * 1.0);
      const e = this.enemies[this.enemies.length - 1];
      e.route = [{ x: sp.mouth.x, z: sp.mouth.z }];
      e.vx = 0;
      e.vz = 0;
      e.focusCiv = !!s.civ && !big && Math.random() < 0.25;
      return true;
    }
    // route maps: contacts come out of the side passages / cross streets around the team, mostly ahead,
    // some from behind; the big ones always come up the far end
    let pool = L.spawns;
    let from: 'ahead' | 'behind' | 'any' = 'any';
    if (L.routeLen > 0) {
      const ahead = L.spawns.filter((p) => p.along > s.progress + 6 && p.along < s.progress + 55);
      const behind = L.spawns.filter((p) => p.along <= s.progress + 6 && p.along > s.progress - 30);
      const r = Math.random();
      from = !big && r >= 0.12 && r < 0.12 + SIDE_OP_RULES.REAR_PCT[s.id] ? 'behind' : 'ahead';
      pool = big || r < 0.12 ? [L.spawns[0]] : from === 'behind' && behind.length ? behind : ahead.length ? ahead : L.spawns;
    }
    // nobody materialises in front of the camera: a way in that is out of frame or behind a building, else any
    // such spot on open ground, else hold this one back for a moment (the team and the drone keep moving)
    const unseen = (p: { x: number; z: number }) => this.nearestTeamDist(p.x, p.z) > 11 && !this.onCamera(p.x, p.z);
    const nav = this.navGridAt(big);
    const jitter = (p: { x: number; z: number }) => {
      const q = { x: p.x + (Math.random() - 0.5) * 1.6, z: p.z + (Math.random() - 0.5) * 1.6 };
      const c = nav ? nav.nearestOpen(q.x, q.z) : -1;
      return c < 0 ? q : { x: nav!.cellX(c), z: nav!.cellZ(c) };
    };
    const ways = pool.map((p) => ({ p, at: jitter(p) })).filter((w) => unseen(w.at));
    let sp: { x: number; z: number };
    let route: { x: number; z: number }[] = [];
    let rear = false;
    if (ways.length) {
      const w = ways[Math.floor(Math.random() * ways.length)];
      sp = w.at;
      const mouth = { x: w.p.mouth.x + (Math.random() - 0.5) * 1.2, z: w.p.mouth.z + (Math.random() - 0.5) * 1.2 };
      // grid maps: walk the streets round the blocks to the mouth
      route = L.nav ? [...navPath(L.nav, L.walk, sp, mouth), mouth] : [mouth];
      rear = L.routeLen > 0 && w.p.along < s.progress - 2;
    } else {
      const spot = this.unseenGround(from, unseen, big);
      if (!spot) return false;
      sp = spot;
    }
    this.spawnEnemy(type, sp.x, sp.z);
    const e = this.enemies[this.enemies.length - 1];
    if (type === 'JUG') this.scaleOpJuggernaut(e);
    if (type === 'ARMR' && (s.id === 'ward' || s.id === 'drums')) {
      const g = sideOpGuard(this.wave);
      e.hp = e.maxHp = Math.round(e.maxHp * g.hp);
      e.armor = Math.round(e.armor * g.armor);
    }
    if (type === 'RUN' && this.hasCondition('frenzy')) e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * CONDITION_RULES.FRENZY_HP));
    e.route = route;
    e.vx = 0;
    e.vz = 0;
    e.focusCiv = !!s.civ && !big && Math.random() < SIDE_OP_RULES.CIV_FOCUS_PCT;
    if (s.elapsed > 2 && rear && Math.random() < 0.12) this.showRadio('CONTACT REAR — THEY ARE BEHIND US!');
    return true;
  }

  private scaleOpJuggernaut(e: EnemyEntity) {
    const j = sideOpJuggernaut(this.wave);
    e.hp = e.maxHp = Math.round(e.maxHp * j.hp);
    e.armor = Math.round(e.armor * j.armor);
    e.salvageReward = Math.round(e.salvageReward * Math.max(0.35, j.hp));
  }

  /** ถูกล่า: a Juggernaut picks up the team's trail and keeps up with it (false = nowhere out of sight yet) */
  private spawnHunter(): boolean {
    const unseen = (p: { x: number; z: number }) => this.nearestTeamDist(p.x, p.z) > 11 && !this.onCamera(p.x, p.z);
    const spot = this.unseenGround('behind', unseen, true);
    if (!spot) return false;
    this.spawnEnemy('JUG', spot.x, spot.z);
    const e = this.enemies[this.enemies.length - 1];
    this.scaleOpJuggernaut(e);
    e.hunter = true;
    e.baseSpeed = CONDITION_RULES.HUNTER_SPEED;
    e.route = [];
    e.vx = 0;
    e.vz = 0;
    e.focusCiv = false;
    this.showRadio('JUGGERNAUT ON OUR TRAIL — KILL IT OR KEEP MOVING!');
    return true;
  }

  private navGridAt(big: boolean) {
    return big ? this.carNav?.big : this.carNav?.grid;
  }

  /** a random spot on open ground near the team that the player cannot see (null = none found this time) */
  private unseenGround(from: 'ahead' | 'behind' | 'any', unseen: (p: { x: number; z: number }) => boolean, big: boolean) {
    const s = this.sideOp!;
    const nav = this.navGridAt(big);
    if (!nav) return null;
    const team = pointAlong(s.arena.route, s.progress);
    const next = pointAlong(s.arena.route, s.progress + 8);
    let spare: { x: number; z: number } | null = null;
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 13 + Math.random() * 45;
      const c = nav.at(team.x + Math.sin(a) * d, team.z + Math.cos(a) * d);
      if (c < 0 || !nav.open[c]) continue;
      const p = { x: nav.cellX(c), z: nav.cellZ(c) };
      if (!unseen(p)) continue;
      const fwd = (p.x - team.x) * (next.x - team.x) + (p.z - team.z) * (next.z - team.z);
      if (from === 'any' || fwd > 0 === (from === 'ahead')) return p;
      spare ??= p;
    }
    return spare;
  }

  /** formation slot `idx` of `count` around the team's anchor point on the op map */
  private sideOpSlot(idx: number, count: number, lead = 0) {
    const s = this.sideOp!;
    const L = s.arena;
    const a = pointAlong(L.route, s.progress + lead);
    if (s.event && isAlley(s.id) && (s.event.stage === 'hold' || s.event.stage === 'work')) {
      // a half circle in front of it, backs to it
      const e = s.event;
      const ang = Math.PI * ((idx + 0.5) / Math.max(1, count)) - Math.PI / 2 + e.yaw;
      return clampToWalk(L.walk, e.stand.x + Math.sin(ang) * 1.9, e.stand.z + Math.cos(ang) * 1.9, 0.6);
    }
    if (s.search?.stage === 'hold') {
      // round the front of the house, facing out
      const ang = Math.PI * (0.5 + (idx + 0.5) / Math.max(1, count));
      const post = s.search.post;
      if (post) return clampToWalk(L.walk, post.x + post.tx * (idx - (count - 1) / 2) * 2.2, post.z + post.tz * (idx - (count - 1) / 2) * 2.2, 0.6);
      return clampToWalk(L.walk, a.x + Math.cos(ang) * 1.9, a.z + Math.sin(ang) * 2.4 - 0.8, 0.6);
    }
    if (s.search) {
      // staggered file down the alley: point man, then left/right pairs
      const row = Math.floor((idx + 1) / 2);
      const side = idx === 0 ? 0 : idx % 2 ? -1 : 1;
      if (L.kind !== 'alley') {
        // round the corners of a street the file follows the point man
        const back = 1 + row * 2.1;
        const b = pointAlong(L.route, s.progress - back);
        const c = pointAlong(L.route, s.progress - back + 1);
        const d = Math.hypot(c.x - b.x, c.z - b.z);
        const [tx, tz] = d > 0.01 ? [(c.x - b.x) / d, (c.z - b.z) / d] : [0, -1];
        const late = Math.max(0, back - s.progress);
        return clampToWalk(L.walk, b.x - tx * late - tz * side * 1.4, b.z - tz * late + tx * side * 1.4, 0.6);
      }
      return clampToWalk(L.walk, a.x + side * 1.15, a.z + 1.0 + row * 2.1, 0.6);
    }
    if (s.id === 'convoy') {
      // a ring round the VIP, first man on point
      const ang = Math.PI + (idx / Math.max(1, count)) * Math.PI * 2;
      return clampToWalk(L.walk, a.x + Math.sin(ang) * 2.7, a.z + Math.cos(ang) * 2.7, 0.6);
    }
    // hold the middle back-to-back
    const ang = (idx / Math.max(1, count)) * Math.PI * 2 + Math.PI;
    return { x: a.x + Math.sin(ang) * (count > 1 ? 1.5 : 0), z: a.z + Math.cos(ang) * (count > 1 ? 1.5 : 0) };
  }

  /** Moves the team (and the VIP) along the op route: a slow sweep, or bounding overwatch on the escort */
  private moveSideOpTeam(dt: number) {
    const s = this.sideOp!;
    const L = s.arena;
    const ops = this.operators;
    const maxRoute = eventHalts(s.event)
      ? s.progress
      : this.mission0 === null
        ? s.search
          ? s.search.stage === 'walk'
            ? s.search.spots[s.search.at]?.along ?? s.search.end
            : s.progress
          : L.routeLen
        : this.mission0.stage === 'riverside_wave1'
        ? MISSION0_INTERSECTION_ALONG
        : this.mission0.stage === 'heli_extract'
        ? L.routeLen
        : s.progress;
    const stop = s.event?.stage === 'wait' && L.routeLen > 0 ? Math.min(maxRoute, s.event.at) : maxRoute;
    if (L.routeLen > 0 && s.progress < stop) {
      const anchor = pointAlong(L.route, s.progress);
      const guard = s.civ ?? anchor;
      let close = false;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - guard.x, e.z - guard.z) < (s.civ ? 3.8 : 4.6)) {
          close = true;
          break;
        }
      }
      // the team stops to fight when something is on top of them, except final dash to Bell Huey extract
      const isExtract = this.mission0?.stage === 'heli_extract';
      const escort = this.mission0 ? 1.75 : SIDE_OP_RULES.ESCORT_SPEED;
      if (!close || isExtract) s.progress = Math.min(stop, s.progress + (isExtract ? (this.mission0 ? 3.6 : 2.4) : s.civ ? escort : SIDE_OP_RULES.SWEEP_SPEED) * this.wading() * dt);
    }
    if (s.civ) {
      // Mission 0: Dao runs a few metres ahead, Thana walks backwards behind her shooting what follows
      const goal = pointAlong(L.route, Math.min(L.routeLen, s.progress + (this.mission0 ? 3.4 : 0)));
      const dx = goal.x - s.civ.x;
      const dz = goal.z - s.civ.z;
      const d = Math.hypot(dx, dz);
      // smooth follow (round 19): the old 5 cm dead-zone made the VIP stop/start every few frames
      const want = d < 0.03 ? 0 : Math.min(this.mission0 ? (this.mission0.stage === 'heli_extract' ? 4.2 : 2.6) : 2.2, d * 2.5);
      s.civ.speed += (want - s.civ.speed) * (1 - Math.exp(-6 * dt));
      const step = Math.min(d, s.civ.speed * dt);
      if (step > 0) {
        s.civ.x += (dx / d) * step;
        s.civ.z += (dz / d) * step;
        if (this.mission0) {
          const p = pushOutOfMission0Obstacles(s.civ.x, s.civ.z, 0.42);
          s.civ.x = p.x;
          s.civ.z = p.z;
        }
        s.civ.stride += step * 3.4;
      }
      if (s.civ.speed > 0.25) s.civ.yaw = turnToward(s.civ.yaw, Math.atan2(dx, dz), 3.2 * dt);
      // bounding overwatch: half the team runs to the next spot while the other half covers
      s.boundTimer -= dt;
      if (s.boundTimer <= 0) {
        s.boundTimer = SIDE_OP_RULES.BOUND_TIME;
        s.boundGroup = 1 - s.boundGroup;
      }
    }
    ops.forEach((op, idx) => {
      const m0 = this.mission0;
      const bounding = !!s.civ && !m0 && idx % 2 === s.boundGroup && ops.length > 1;
      const covering = !!s.civ && !m0 && !bounding && ops.length > 1;
      // movers aim a little past their slot so the leapfrog reads; coverers hold where they are
      let slot = this.sideOpSlot(idx, ops.length, bounding ? 2.2 : 0);
      // a medic on the way to a patient leaves the formation and kneels down beside them
      const patient = op.treating && op.treating.patientId !== op.id ? ops.find((o) => o.id === op.treating!.patientId) : undefined;
      if (patient) {
        const pd = Math.hypot(op.x - patient.x, op.z - patient.z) || 1;
        slot = { x: patient.x + ((op.x - patient.x) / pd) * 0.9, z: patient.z + ((op.z - patient.z) / pd) * 0.9 };
      }
      // hands in the find: this one is out of the fight until it is done
      const search =
        s.search?.opener === op.id ? s.search.spots[s.search.at] ?? null : s.event?.stage === 'work' && s.event.worker === op.id ? s.event : null;
      if (search && !patient) slot = search.stand;
      if (m0) {
        // the police never leave their cars (Tawan, round 5): they hold the roadblock from the moment Thana arrives
        // until the Huey is down, then everyone runs for its doors and climbs aboard
        const ex = L.extraction;
        if (op.m0Post && m0.stage === 'heli_extract' && ex)
          // wait beside the LZ, clear of the rotor, until the skids are down; then run in to the doors
          slot = this.m0HeliDown
            ? { x: ex.x + (idx % 2 ? -1.3 : 1.3), z: ex.z + ((idx % 3) - 1) * 0.9 }
            : { x: ex.x + (idx % 2 ? -4.6 : 4.6), z: ex.z + 9 + (idx % 3) * 0.9 };
        else if (op.m0Post) slot = op.m0Post;
        else {
          // a short file behind Dao: Thana first, the others a step back and to the sides
          const a = pointAlong(L.route, Math.max(0, s.progress - 0.6 - Math.ceil(idx / 2) * 1.3));
          slot = { x: a.x + (idx === 0 ? 0 : idx % 2 ? -1.7 : 1.7), z: a.z };
        }
      }
      const dx = slot.x - op.x;
      const dz = slot.z - op.z;
      const d = Math.hypot(dx, dz);
      // smooth follow with eased speed: no dead-zone stop/start (that read as stutter-stepping)
      const cap = m0?.stage === 'heli_extract' ? 4.4 : (bounding || patient ? 3.6 : 2.4) * this.wading();
      const want = (covering && !patient && d < 3.2) || d < 0.03 || op.throwing ? 0 : Math.min(cap, d * 2.5);
      const cur = op.moveSpeed ?? 0;
      const sp = cur + (want - cur) * (1 - Math.exp(-6 * dt));
      op.moveSpeed = sp < 0.02 ? 0 : sp;
      const st = Math.min(d, op.moveSpeed * dt);
      if (st > 0 && d > 0) {
        op.x += (dx / d) * st;
        op.z += (dz / d) * st;
        if (this.mission0) {
          const p = pushOutOfMission0Obstacles(op.x, op.z, 0.45);
          op.x = p.x;
          op.z = p.z;
        }
        // Mission 0: back-pedal behind Dao, rifle on what is chasing
        const walkYaw = m0 && m0.stage !== 'heli_extract' ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
        if ((op.currentTargetId === null || bounding) && op.moveSpeed > 0.4 && !op.throwing) op.yaw = turnToward(op.yaw, walkYaw, OP_TURN_RATE * dt);
      }
      op.noFire = (bounding && d > 0.5) || !!op.treating || !!search;
      if (search && op.moveSpeed <= 0.4) op.yaw = turnToward(op.yaw, Math.atan2(search.x - op.x, search.z - op.z), OP_TURN_RATE * dt);
      if (patient && op.moveSpeed <= 0.4) op.yaw = turnToward(op.yaw, Math.atan2(patient.x - op.x, patient.z - op.z), OP_TURN_RATE * dt);
    });
  }

  public hasCondition(id: ConditionId) {
    return !!this.sideOp?.conditions.includes(id);
  }

  /** how hard the storm event blows, 0..1 (events.ts) */
  public stormLevel() {
    return stormLevel(this.sideOp?.event);
  }

  /** knee-deep water slows the team down */
  private wading() {
    return this.hasCondition('flood') ? CONDITION_RULES.FLOOD_TEAM : 1;
  }

  private nearestTeamDist(x: number, z: number) {
    let best = Infinity;
    for (const op of this.operators) best = Math.min(best, Math.hypot(op.x - x, op.z - z));
    return best;
  }

  /** One side-op contact: walks in through its passage, then hunts the nearest soldier (or the VIP) */
  private sideOpEnemyStep(e: EnemyEntity, dt: number) {
    const s = this.sideOp!;
    const def = ENEMIES[e.type];
    let tx = 0;
    let tz = 0;
    let near: OperatorEntity | null = null;
    let nd = Infinity;
    for (const op of this.operators) {
      const d = Math.hypot(op.x - e.x, op.z - e.z);
      if (d < nd) {
        nd = d;
        near = op;
      }
    }
    const civD = s.civ ? Math.hypot(s.civ.x - e.x, s.civ.z - e.z) : Infinity;
    const onCiv = !!s.civ && (e.focusCiv || civD < nd);
    if (onCiv && s.civ) {
      tx = s.civ.x;
      tz = s.civ.z;
    } else if (near) {
      tx = near.x;
      tz = near.z;
    } else return;
    const dist = onCiv ? civD : nd;
    const reach = 0.9 + e.radius;
    const spitStand = e.type === 'SPIT' ? (this.mission0 ? 6 : (def.spitRange ?? 28) * 0.55) : 0;

    // way in first (out of the side passage), then straight at the target with a personal offset so they surround
    let gx = tx;
    let gz = tz;
    if (e.route && e.route.length) {
      const wp = e.route[0];
      const wd = Math.hypot(wp.x - e.x, wp.z - e.z);
      // (a waypoint under a parked car counts as reached from beside it)
      const grid = this.navGridFor(e);
      if (wd < 1.4 || dist < 6 || (grid && wd < 3.6 && !grid.open[grid.at(wp.x, wp.z)])) e.route.shift();
      else {
        gx = wp.x;
        gz = wp.z;
      }
    } else {
      const ang = (e.id * 2.399) % (Math.PI * 2);
      gx += Math.sin(ang) * 0.7;
      gz += Math.cos(ang) * 0.7;
      // grid maps: when a block is in the way, re-route over the street graph (checked a few times a second)
      const L = s.arena;
      if (L.nav && dist > 4) {
        e.navT = (e.navT ?? Math.random() * 0.5) - dt;
        if (e.navT <= 0) {
          e.navT = 0.5;
          const here = { x: e.x, z: e.z };
          const goal = { x: tx, z: tz };
          if (!segmentClear(L.walk, here, goal, e.radius * 0.8)) {
            const path = navPath(L.nav, L.walk, here, goal);
            if (path.length) {
              e.route = path;
              gx = path[0].x;
              gz = path[0].z;
            }
          }
        }
      }
    }

    // a spitter stands off only where it can see its target; behind a building it keeps coming
    const stand = spitStand && !this.sightBlocked(e.x, e.z, tx, tz) ? spitStand : 0;
    if (dist > reach + stand || (e.route && e.route.length)) {
      let spd = e.baseSpeed;
      if (e.chargeTimer > 0) spd *= ENEMIES.JUG.chargeSpeedMult ?? 2.0;
      if (e.suppressionTimer > 0 && isRunnerType(e.type)) spd *= 1 - CLASSES.GUNNER.runnerSlowPct / 100;
      if (e.slowTimer && e.slowTimer > 0) spd *= 0.4;
      if (isRunnerType(e.type)) spd *= this.runnerGait(e, dt);
      if (this.hasCondition('flood')) spd *= isRunnerType(e.type) ? CONDITION_RULES.FLOOD_RUNNER : CONDITION_RULES.FLOOD_WALKER;
      const gale = this.stormLevel();
      if (gale > 0) spd *= 1 - gale * (1 - (isRunnerType(e.type) ? EVENT_RULES.STORM_RUNNER : EVENT_RULES.STORM_WALKER));
      if (this.carNav) {
        // hurry while the player cannot see them, so starting out of sight costs the op no time
        e.seenCd = (e.seenCd ?? 0) - dt;
        if (e.seenCd <= 0) {
          e.seenCd = 0.25;
          e.unseen = dist > 18 && !this.onCamera(e.x, e.z);
        }
        if (e.unseen) spd = Math.max(spd, Math.min(spd * 1.7, 7));
      }
      const to = this.roundCars(e, gx, gz, dt);
      let dx = to.x - e.x;
      let dz = to.z - e.z;
      // a car in the way: take the way round it that leads to the target (and forget a waypoint behind a car)
      const field = this.chaseField(onCiv);
      if (field && !field.clearLine(e.x, e.z, gx, gz)) {
        const way = field.heading(e.x, e.z);
        if (way) {
          [dx, dz] = way;
          e.route = undefined;
        }
      }
      const d = Math.max(0.001, Math.hypot(dx, dz));
      // steer: velocity eases toward the wanted heading, so turns are arcs, not snaps
      const turn = Math.min(1, dt * (isRunnerType(e.type) ? 4.5 : 3));
      e.vx = (e.vx ?? 0) + ((dx / d) * spd - (e.vx ?? 0)) * turn;
      e.vz = (e.vz ?? 0) + ((dz / d) * spd - (e.vz ?? 0)) * turn;
      const v = Math.hypot(e.vx, e.vz);
      if (v > spd) {
        e.vx *= spd / v;
        e.vz *= spd / v;
      }
      let p = { x: e.x + e.vx * dt, z: e.z + e.vz * dt };
      if (this.carNav) {
        // walls: slide along them, never through or across a corner
        const walk = s.arena.walk;
        const r = e.radius > 1 ? BIG_NAV_R : Math.min(CAR_NAV_R, e.radius * 0.85);
        p = pushOutOfBoxes(this.carNav.cars, p.x, p.z, r);
        if (!bodyFits(walk, p.x, p.z, r)) {
          if (bodyFits(walk, p.x, e.z, r)) p.z = e.z;
          else if (bodyFits(walk, e.x, p.z, r)) p.x = e.x;
          else if (bodyFits(walk, e.x, e.z, r)) p = { x: e.x, z: e.z };
          else p = clampToWalk(walk, p.x, p.z, r); // shoved off the open ground: back onto it
        }
      } else {
        p = clampToWalk(s.arena.walk, p.x, p.z, e.radius * 0.8);
        if (this.mission0) p = pushOutOfMission0Obstacles(p.x, p.z, e.radius * 0.85);
      }
      e.speedNow = Math.hypot(p.x - e.x, p.z - e.z) / dt;
      if (this.carNav) {
        // pinned for 2 s: forget the plan and look for a fresh way
        e.stuckT = e.speedNow < spd * 0.2 ? (e.stuckT ?? 0) + dt : 0;
        if (e.stuckT > 2) {
          e.stuckT = 0;
          e.detour = undefined;
          e.route = undefined;
          e.navT = 0;
          e.stuckN = (e.stuckN ?? 0) + 1;
          // last resort, so an op can never hang on one contact: out of the player's sight it drops out
          if (e.stuckN > 3 && !this.onCamera(e.x, e.z)) this.enemies = this.enemies.filter((o) => o !== e);
        }
      }
      if (this.mission0) {
        // still wedged after a few seconds, well away from the team: it quietly drops out (never on camera)
        e.stuckT = e.speedNow < spd * 0.2 ? (e.stuckT ?? 0) + dt : 0;
        if ((e.stuckT ?? 0) > 3 && dist > 22) this.damageEnemy(e, e.hp + 1, null, false, 0, 0);
      }
      e.x = p.x;
      e.z = p.z;
      e.faceYaw = Math.atan2(e.vx, e.vz);
      e.attacking = false;
      e.stridePhase += dt * spd * 3.2;
      e.footprintTimer -= dt;
      if (e.footprintTimer <= 0) {
        e.footprintTimer = isRunnerType(e.type) ? 0.5 : 1.1;
        this.thermalEvents.push({ type: 'footprint', x: e.x, y: 0.02, z: e.z });
      }
      return;
    }
    // in reach
    e.speedNow = 0;
    e.attacking = e.type !== 'SPIT';
    e.faceYaw = Math.atan2(tx - e.x, tz - e.z);
    e.stridePhase += dt * 3.4;
    if (e.type === 'BOMB') {
      const i = this.enemies.indexOf(e);
      if (i >= 0) this.enemies.splice(i, 1);
      this.detonateBomber(e, true);
      return;
    }
    if (e.type === 'SPIT') return;
    e.attackCd -= dt;
    if (e.attackCd > 0) return;
    e.attackCd = 1.0;
    if (onCiv && s.convoyHp !== null) {
      s.convoyHp = Math.max(0, s.convoyHp - def.fobDps * 1.4);
      if (Math.random() < 0.25) this.showRadio('THE VIP IS TAKING HITS — GET THEM OFF HIM!');
    } else if (near) {
      const hit = Math.min(SIDE_OP_RULES.MAUL_CAP, def.fobDps * SIDE_OP_RULES.MAUL_MULT);
      this.hurtOperator(near, e.type === 'JUG' && !this.mission0 ? hit * sideOpJuggernaut(this.wave).damage : hit, e, e.type === 'JUG' || e.type === 'TYR');
    }
  }

  // ============================================================================
  // FIXED-TIMESTEP SIMULATION (30 Hz)
  // ============================================================================
  /** game time (s) passed since the last simulation step: fast motion is drawn between the 30 Hz steps with it */
  public get stepLead() {
    return this.pausedByModal || this.mission0?.pendingBeat || this.sideOp?.search?.stage === 'ask' || eventPauses(this.sideOp?.event) ? 0 : Math.min(FIXED_DT, this.accumulator);
  }

  public advanceFrame(realDt: number) {
    // campaign: the district falls once the last boss airdrop / promotions have been dealt with
    if (this.campaignWonPending && !this.pendingAirdrop && !this.pendingPromotionModal && !this.pendingDebrief && this.phase === 'PREP') this.endCampaignOp(true);
    // promotions held back during combat open once the field is quiet (after the debrief / a side op)
    if (this.phase === 'PREP' && !this.sideOp && !this.pendingDebrief && !this.pendingAirdrop && !this.pendingPromotionModal && this.promotionQueue.length) {
      this.advancePromotionQueue();
    }
    if (this.phase === 'GAMEOVER' || this.pausedByModal || this.pendingAirdrop || this.pendingPromotionModal || this.pendingDebrief) {
      return;
    }

    const clamped = Math.min(0.1, realDt);
    this.accumulator += clamped * this.gameSpeed;

    let steps = 0;
    const maxSteps = this.gameSpeed === 2 ? 6 : 3;
    while (this.accumulator >= FIXED_DT && steps < maxSteps) {
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    this.notifyUI(false);
  }

  private stepSimulation(dt: number) {
    if (this.mission0?.pendingBeat || this.mission0DrillHolds()) return;
    if (this.sideOp?.search?.stage === 'ask') return; // the player is making up their mind about a find
    if (eventPauses(this.sideOp?.event)) return;
    if (this.hiveBoss?.activeSceneId) {
      this.hiveBoss.sceneTimer = Math.max(0, this.hiveBoss.sceneTimer - dt);
      if (this.hiveBoss.sceneTimer <= 0) this.hiveBoss.activeSceneId = null;
    }
    // Decay AGC whiteout
    if (this.agcWhiteoutPulse > 0) {
      this.agcWhiteoutPulse = Math.max(0, this.agcWhiteoutPulse - dt * 1.35);
    }

    // Cooldowns
    if (this.uavTimer > 0) this.uavTimer = Math.max(0, this.uavTimer - dt);
    this.updateGrenades(dt);
    this.updateFireDrops(dt);
    this.updateFires(dt);
    if (this.drums.length) this.updateDrums(dt);
    if (this.phase === 'GAMEOVER') return;
    this.updateWeather(dt);
    for (const k of ['mortar', 'a10', 'flare', 'uav', 'napalm'] as const) {
      if (this.cooldowns[k] > 0) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    }
    if (this.fireDisciplineTimer > 0) {
      this.fireDisciplineTimer = Math.max(0, this.fireDisciplineTimer - dt);
    }

    // Spawner
    this.devTick(dt);
    if (this.phase === 'COMBAT') {
      // nobody new sets out while the team stands at a find waiting for the street to clear
      if (this.sideOp?.search?.stage !== 'clear' && this.sideOp?.event?.stage !== 'clear') this.spawnElapsed += dt;
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].delay <= this.spawnElapsed) {
        const next = this.spawnQueue.shift()!;
        if (this.sideOp) {
          const ev = this.sideOp.event;
          const full = !!ev && ev.stage !== 'wait' && this.enemies.length >= (EVENT_RULES.CROWD[this.sideOp.id] ?? Infinity);
          if (full || !this.spawnSideOpContact(next.type)) {
            // back in line behind whatever is due before then
            const at = this.spawnElapsed + 0.5;
            const i = this.spawnQueue.findIndex((q) => q.delay > at);
            this.spawnQueue.splice(i < 0 ? this.spawnQueue.length : i, 0, { ...next, delay: at });
          }
          continue;
        }
        // round 28: nobody materialises on screen any more; the vanguard just leans on the alleys
        this.spawnEnemy(next.type, undefined, undefined, next.vanguard);
      }
    }

    // Delayed strikes (Mortar / A-10)
    this.updateDelayedStrikes(dt);

    // Operators
    this.updateFirstAid(dt);
    this.updatePostWalks(dt);
    this.updateOperators(dt);
    this.updateTurrets(dt);
    this.updateMines();

    // Projectiles
    this.updateProjectiles(dt);

    // Acid globs
    this.updateAcidGlobs(dt);

    // Enemies
    this.updateEnemies(dt);

    if (this.sideOp) {
      this.updateSideOp(dt);
      return;
    }

    // Wave clear check
    if (this.phase === 'COMBAT' && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.onWaveCompleted();
    }
  }

  private updateDelayedStrikes(dt: number) {
    const hasDangerClose = this.doctrines.includes('danger_close');
    for (let i = this.delayedStrikes.length - 1; i >= 0; i--) {
      const s = this.delayedStrikes[i];
      if (s.timer > 0) {
        s.timer -= dt;
        continue;
      }

      if (s.type === 'napalm') {
        this.dropNapalm(s.x, s.z);
        this.delayedStrikes.splice(i, 1);
      } else if (s.type === 'mortar') {
        s.nextRoundTimer -= dt;
        if (s.nextRoundTimer <= 0 && s.roundsRemaining > 0) {
          const scatterX = s.x + (Math.random() - 0.5) * SUPPORTS.MORTAR.scatter;
          const scatterZ = s.z + (Math.random() - 0.5) * SUPPORTS.MORTAR.scatter;
          // Danger close: a round on or near the wall wounds the FOB too
          if (scatterZ > SUPPORTS.MORTAR.dangerCloseZ) {
            this.baseHp = Math.max(0, this.baseHp - SUPPORTS.MORTAR.dangerCloseFobDmg);
            this.showRadio('DANGER CLOSE! FRIENDLY MORTAR IMPACT ON THE PERIMETER');
          }
          const innerR = SUPPORTS.MORTAR.radius + (hasDangerClose ? 2 : 0);
          const outerR = SUPPORTS.MORTAR.outerRadius + (hasDangerClose ? 2 : 0);

          SoundEngine.playExplosion(false);
          this.agcWhiteoutPulse = Math.min(1.0, this.agcWhiteoutPulse + 0.55);
          this.thermalEvents.push({ type: 'explosion', x: scatterX, y: 0.2, z: scatterZ, radius: innerR, heavy: false });
          this.thermalEvents.push({ type: 'crater', x: scatterX, y: 0.03, z: scatterZ, radius: innerR * 0.42 });

          this.applyExplosiveDamage(scatterX, scatterZ, innerR, outerR, SUPPORTS.MORTAR.damage, SUPPORTS.MORTAR.pen);
          this.cookDrums(scatterX, scatterZ, innerR);
          s.roundsRemaining--;
          s.nextRoundTimer = SUPPORTS.MORTAR.salvoSpacing;
          if (s.roundsRemaining <= 0) {
            this.delayedStrikes.splice(i, 1);
          }
        }
      } else {
        // A-10 30mm strafe along 40m x 6m strip centered on (s.x, s.z)
        SoundEngine.playA10Brrrt();
        SoundEngine.playExplosion(true);
        this.agcWhiteoutPulse = 1.0;
        const halfLen = SUPPORTS.A10.length / 2;
        const halfWid = SUPPORTS.A10.width / 2;
        const totalStripDmg = SUPPORTS.A10.rounds * SUPPORTS.A10.damagePerRound; // 1800 distributed impacts
        const burstPoints = 10;
        for (let b = 0; b < burstPoints; b++) {
          const t = b / (burstPoints - 1);
          const bx = s.x + (Math.random() - 0.5) * halfWid;
          const bz = s.z - halfLen + t * SUPPORTS.A10.length;
          this.thermalEvents.push({ type: 'explosion', x: bx, y: 0.2, z: bz, radius: 4.0, heavy: true });
          this.thermalEvents.push({ type: 'crater', x: bx, y: 0.03, z: bz, radius: 1.8 });
        }
        this.thermalEvents.push({ type: 'a10_pass', x: s.x, y: 8, z: s.z });
        // Gun run overlapping the wall rakes your own perimeter
        if (s.z + halfLen > SUPPORTS.A10.dangerCloseZ) {
          this.baseHp = Math.max(0, this.baseHp - SUPPORTS.A10.dangerCloseFobDmg);
        }

        // Damage all enemies inside 40m (Z) x 6m (X) strip
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (!e) continue; // a chained blast already took it
          if (Math.abs(e.x - s.x) <= halfWid + e.radius + 1.5 && Math.abs(e.z - s.z) <= halfLen + e.radius) {
            // Each target in strip catches ~10–14 rounds of 30mm depending on size
            const roundsHit = e.isBoss ? 22 : e.isMiniBoss ? 18 : 8;
            const rawDmg = Math.min(totalStripDmg, roundsHit * SUPPORTS.A10.damagePerRound) * this.skillStats().a10DmgMult;
            const effArmor = ENEMIES[e.type].topExplosiveArmor ?? e.armor;
            const armorFactor = computeArmorFactor(effArmor, SUPPORTS.A10.pen);
            this.damageEnemy(e, rawDmg * armorFactor, null, false, 0, -1, true);
          }
        }
        for (const d of this.drums) if (Math.abs(d.x - s.x) <= halfWid && Math.abs(d.z - s.z) <= halfLen) d.fuse ??= 0.2;
        this.showRadio('BRRRRRRT! HAWG-11 30MM STRAFE COMPLETE.');
        this.delayedStrikes.splice(i, 1);
      }
    }
  }

  /** Launcher round impact: blast at (x, z), credited to the shooter for XP / kills via damageEnemy */
  private detonateRound(b: ProjectileEntity, x: number, z: number) {
    const r = b.splash ?? 3;
    const owner = this.operators.find((o) => o.id === b.ownerId) ?? null;
    // round 19: the 84 mm rocket gets a big single HE fireball, a size up from the 40 mm rounds
    if (r >= 5.5) this.thermalEvents.push({ type: 'explosion', x, y: 0.3, z, radius: r * 1.25, heavy: true, variant: 'he' });
    else this.thermalEvents.push({ type: 'explosion', x, y: 0.3, z, radius: r, heavy: r >= 4 });
    SoundEngine.playExplosion(r >= 4);
    this.agcWhiteoutPulse = Math.max(this.agcWhiteoutPulse, r >= 4 ? 0.4 : 0.22);
    this.cookDrums(x, z, r * 0.6);
    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (!e) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > r + e.radius) continue;
      const fall = d <= r * 0.45 + e.radius ? 1 : 0.55;
      const effArmor = ENEMIES[e.type].topExplosiveArmor ?? e.armor;
      const dmg = b.dmg * fall * computeArmorFactor(effArmor, b.pen) * explosiveMult(e.type);
      if (owner) {
        owner.shotsHit++;
        owner.damageDealt += dmg;
      }
      this.damageEnemy(e, dmg, owner, false, e.x - x, e.z - z, true);
    }
  }

  private applyExplosiveDamage(x: number, z: number, innerR: number, outerR: number, damage: number, pen: number) {
    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (!e) continue; // a chained blast already took it
      const d = Math.hypot(e.x - x, e.z - z);
      if (d <= outerR + e.radius) {
        const mult = d <= innerR + e.radius ? 1.0 : SUPPORTS.MORTAR.outerDamageMult;
        // Riot shield is frontal only; explosives hit from above with armor 25
        const effArmor = ENEMIES[e.type].topExplosiveArmor ?? e.armor;
        const armorFactor = computeArmorFactor(effArmor, pen);
        this.damageEnemy(e, damage * mult * armorFactor * explosiveMult(e.type), null, false, e.x - x, e.z - z, true);
      }
    }
  }

  /** Sensor/accuracy modifiers from the current special night */
  public weatherMods(): { sensorRange: number; hitPenalty: number } {
    if (this.phase !== 'COMBAT') return { sensorRange: 999, hitPenalty: 0 };
    const clear = this.groundMods();
    const gale = this.stormLevel();
    if (gale <= 0) return clear;
    // the wall of rain closes in from the edge of what the guns reach
    const far = Math.min(clear.sensorRange, 80);
    return {
      sensorRange: Math.min(far, Math.round(far + (EVENT_RULES.STORM_SIGHT - far) * gale)),
      hitPenalty: clear.hitPenalty + Math.round(EVENT_RULES.STORM_HIT * gale),
    };
  }

  private groundMods(): { sensorRange: number; hitPenalty: number } {
    const sky = this.skyMods();
    if (this.hasCondition('dark')) return { ...sky, sensorRange: CONDITION_RULES.DARK_SIGHT };
    if (this.hasCondition('fog')) return { sensorRange: CONDITION_RULES.FOG_SIGHT, hitPenalty: sky.hitPenalty + CONDITION_RULES.FOG_HIT };
    return this.districtRule() === 'narrow' ? { ...sky, sensorRange: Math.min(NARROW.SIGHT, sky.sensorRange) } : sky;
  }

  private skyMods(): { sensorRange: number; hitPenalty: number } {
    // round 19: plain CCTV (no thermal, no NV) is a handicap: the squad only engages what the camera can see
    if (this.optic === 'cctv') return { sensorRange: this.night === 'FOG' ? 20 : this.night === 'CLEAR' ? 38 : 30, hitPenalty: this.night === 'CLEAR' ? 10 : 14 };
    switch (this.night) {
      case 'FOG':
        return { sensorRange: this.optic === 'nvg' ? 30 : 40, hitPenalty: 6 };
      case 'RAIN':
        return { sensorRange: 70, hitPenalty: this.optic === 'nvg' ? 10 : 8 };
      case 'BLACKOUT':
        return { sensorRange: 999, hitPenalty: this.optic === 'nvg' ? 6 : 0 };
      default:
        return { sensorRange: 999, hitPenalty: this.optic === 'nvg' ? 3 : 0 };
    }
  }

  private updateWeather(dt: number) {
    if (this.devGod) {
      this.baseHp = this.baseMaxHp;
      for (const op of this.operators) if (op.hp !== undefined) op.hp = SIDE_OP_RULES.OP_HP;
    }
    this.syncForcedOptic();
    if (this.phase !== 'COMBAT' || this.night !== 'BLACKOUT' || this.thermalBattery <= 0) return;
    const before = this.thermalBattery;
    this.thermalBattery = Math.max(0, this.thermalBattery - dt * (100 / (this.districtRule() === 'blackout' ? BLACKOUT_DISTRICT_SECONDS : BLACKOUT_SECONDS)));
    if (before > 25 && this.thermalBattery <= 25) this.showRadio('THERMAL CORE 25% — NVG TAKES OVER WHEN IT RUNS DRY.');
    if (this.thermalBattery <= 0) this.syncForcedOptic();
  }

  /** Put the drone on the forced sensor, or back on the player's WHOT/BHOT once the night ends */
  private syncForcedOptic() {
    const want = this.forcedOptic() ?? this.playerOptic;
    if (this.optic === want) return;
    this.optic = want;
    SoundEngine.playClick(want === 'nvg' || want === 'cctv' ? 300 : 900);
    if (want === 'nvg') this.showRadio(this.hasCondition('dark') ? 'LIGHTS OUT — NIGHT VISION ONLY. FIRE FLARES TO SEE FURTHER.' : 'THERMAL CORE DEPLETED! SENSOR FORCED TO NVG.');
    else if (want === 'cctv') this.showRadio('THERMAL JAMMED! SENSOR FORCED TO CCTV — FIRE FLARES TO LIGHT TARGETS.');
    else this.showRadio(`OPTIC SENSOR RESTORED: ${want.toUpperCase()}`);
    this.notifyUI(true);
  }

  private updateOperators(dt: number) {
    const rapid = this.fireDisciplineTimer > 0;
    const decon = this.operators.some((o) => hasClassSkill(o, 'decon') && !(o.wounded && !this.sideOp)) ? 2 : 1;

    for (const op of this.operators) {
      if (op.acidDebuffTimer > 0) op.acidDebuffTimer = Math.max(0, op.acidDebuffTimer - dt * decon);
      if (op.muzzleFlash > 0) op.muzzleFlash = Math.max(0, op.muzzleFlash - dt);
      if (op.recoilOffset > 0) op.recoilOffset = Math.max(0, op.recoilOffset - dt * 2.6);
      // Exponential barrel cooling (§C2)
      op.barrelHeat *= Math.exp(-0.22 * dt);
      if (op.throwing && op.throwing > 0) {
        op.throwing = Math.max(0, op.throwing - dt);
        op.currentTargetId = null;
        continue;
      }

      // no weapon, or back from a side op badly hurt (sits this main wave out); in Mission 0 nobody fires once
      // they are aboard the Huey and it goes down (Tawan, round 9: the police kept shooting through the crash)
      if (!op.weapon || op.resting || (op.wounded && !this.sideOp) || this.mission0?.stage === 'done') {
        op.currentHitPct = 0;
        op.currentTargetId = null;
        continue;
      }

      let stats = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, rapid);
      // Innate class skills that change the gun's rhythm
      const beltFeed = hasClassSkill(op, 'belt_feed') && (op.sustainFire ?? 0) >= 3;
      const lastStand = hasClassSkill(op, 'last_stand') && this.baseHp < this.baseMaxHp * 0.35;
      const adren = hasClassSkill(op, 'adrenaline') ? Math.min(0.2, (op.adrenaline ?? 0) * 0.02) : 0;
      if (beltFeed || lastStand || adren > 0) {
        const rpmMult = (beltFeed ? 1.2 : 1) * (lastStand ? 1.25 : 1) * (1 + adren);
        stats = { ...stats, rpm: Math.round(stats.rpm * rpmMult), reload: lastStand ? +(stats.reload * 0.7).toFixed(2) : stats.reload };
      }
      const weather = this.weatherMods();
      const rangeCap = stats.range * CAPS.MAX_OVER_RANGE_MULT;
      // Mission 0 is staged: nobody fires until the infected are close, then one shot drops them
      const maxFireDist = this.mission0 ? 11 : Math.min(rangeCap, weather.sensorRange);

      if (op.reloading > 0) {
        op.reloading -= dt;
        if (op.reloading <= 0) {
          op.reloading = 0;
          op.ammo = stats.mag;
          op.burstRemaining = stats.burst;
        }
        continue;
      }

      if (op.fireCooldown > 0) op.fireCooldown -= dt;
      // escort: the half that is bounding forward runs with the muzzle down
      if ((this.sideOp && op.noFire) || op.postWalk) {
        op.currentTargetId = null;
        op.sustainFire = 0;
        continue;
      }

      // Acquire target
      let target: EnemyEntity | null = null;
      let targetIsDesignated = false;

      if (this.laserActive) {
        let bestLaserDist: number = SUPPORTS.IR_DESIGNATOR.radius;
        for (const e of this.enemies) {
          const dOp = Math.hypot(e.x - op.x, e.z - op.z);
          // Mission 0: what the player points at is Thana's, and he takes it from further out than the rest
          if (this.mission0 ? op.m0Post || dOp > MISSION0_AIM_RANGE : dOp > (this.inFlare(e) ? rangeCap : maxFireDist)) continue;
          if (this.unseenCold(e, dOp) || this.sightBlocked(op.x, op.z, e.x, e.z)) continue;
          const dLaser = Math.hypot(e.x - this.laserWorldX, e.z - this.laserWorldZ);
          if (dLaser <= bestLaserDist) {
            bestLaserDist = dLaser;
            target = e;
            targetIsDesignated = true;
          }
        }
      }

      // a fuel drum the player points at comes before anything around it
      const drum = this.markedDrum();
      if (drum && Math.hypot(drum.x - op.x, drum.z - op.z) <= rangeCap && !this.sightBlocked(op.x, op.z, drum.x, drum.z)) {
        this.shootDrum(op, stats, drum, dt);
        continue;
      }

      const priority = hasClassSkill(op, 'priority_target');
      // Hive boss, phase 2: hitting the core hurts Dao, so nobody shoots it unless the player points at it
      const core = this.shieldedCoreId();
      if (!target) {
        let bestScore = -Infinity;
        for (const e of this.enemies) {
          const dOp = Math.hypot(e.x - op.x, e.z - op.z);
          if (dOp > (this.inFlare(e) ? rangeCap : maxFireDist)) continue;
          if (e.id === core || this.unseenCold(e, dOp)) continue;
          // Mission 0: the police leave the player's mark to Thana
          if (op.m0Post && this.laserActive && dOp > 6 && Math.hypot(e.x - this.laserWorldX, e.z - this.laserWorldZ) <= SUPPORTS.IR_DESIGNATOR.radius) continue;
          let score = 0;
          if (op.targetMode === 'CLOSEST') score = -dOp;
          else if (op.targetMode === 'STRONGEST') score = e.maxHp * 2 - dOp;
          else score = e.baseSpeed * 20 - dOp;
          if (priority && (e.type === 'BOMB' || e.type === 'SPIT' || e.type === 'ARMR')) score += 1000;
          if (core !== null && e.hiveTendril) score += 5000;
          if (score > bestScore && !this.sightBlocked(op.x, op.z, e.x, e.z)) {
            bestScore = score;
            target = e;
          }
        }
      }

      if (target) {
        const dist = Math.hypot(target.x - op.x, target.z - op.z);
        const enemyDef = ENEMIES[target.type];
        const leads = this.operators.filter((o) => !o.resting && hasClassSkill(o, 'volley_lead')).length;
        const hitPct = Math.max(
          CAPS.HIT_MIN,
          Math.min(
            CAPS.HIT_MAX,
            computeHitChancePct(stats, dist, {
              isDesignated: targetIsDesignated,
              enemyHitPenaltyPp: enemyDef.hitPenaltyPp ?? 0,
            }) +
              leads * 3 -
              (this.inFlare(target) ? -4 : weather.hitPenalty)
          )
        );
        op.currentTargetId = target.id;
        op.currentHitPct = hitPct;
        op.currentTargetDist = Math.round(dist);

        const aimYaw = Math.atan2(target.x - op.x, target.z - op.z);
        // round 19: soldiers swing onto a target at a human rate and only shoot once on it
        op.yaw = turnToward(op.yaw, aimYaw, OP_TURN_RATE * dt);
        const onTarget = Math.abs(Math.atan2(Math.sin(aimYaw - op.yaw), Math.cos(aimYaw - op.yaw))) < 0.18;
        // round 26 (Tawan): switching targets takes a beat to settle the sights (no snap-aim)
        if (op.lastTargetId !== target.id) {
          op.lastTargetId = target.id;
          op.aimSettle = 0.22 + Math.min(0.3, dist * 0.006) + Math.random() * 0.12;
        }
        if (onTarget) op.aimSettle = Math.max(0, (op.aimSettle ?? 0) - dt);

        if (op.fireCooldown <= 0 && onTarget && (op.aimSettle ?? 0) <= 0) {
          this.fireOperatorWeapon(op, stats, aimYaw, target, hitPct, dist);
          if (!(hasClassSkill(op, 'mag_discipline') && Math.random() < 0.25)) op.ammo--;
          op.burstRemaining--;

          if (op.ammo <= 0) {
            this.beginReload(op, stats, aimYaw);
          } else if (rapid || stats.pause <= 0) {
            op.fireCooldown = 60 / stats.rpm;
            if (op.burstRemaining <= 0) op.burstRemaining = stats.burst;
          } else if (op.burstRemaining <= 0) {
            op.fireCooldown = 60 / stats.rpm + stats.pause;
            op.burstRemaining = stats.burst;
          } else {
            op.fireCooldown = 60 / stats.rpm;
          }
        }
        op.sustainFire = (op.sustainFire ?? 0) + dt;
      } else {
        op.currentTargetId = null;
        op.currentHitPct = stats.baseHitPct;
        op.currentTargetDist = 0;
        op.sustainFire = 0;
        // RIFLEMAN combat reload: top the mag up during a lull
        // (only while the bunker still has magazines: nobody burns a scarce mag on a top-up)
        if (hasClassSkill(op, 'combat_reload') && op.ammo < stats.mag * 0.5 && (this.sideOp?.mags ?? this.ammoStock) >= 1) {
          this.beginReload(op, stats, op.yaw);
        }
      }
    }
  }

  /** swing onto a marked drum and put a round in it (it does not dodge: every aimed round counts) */
  private shootDrum(op: OperatorEntity, stats: ReturnType<typeof computeEffectiveWeaponStats>, d: FuelDrum, dt: number) {
    const yaw = Math.atan2(d.x - op.x, d.z - op.z);
    op.yaw = turnToward(op.yaw, yaw, OP_TURN_RATE * dt);
    op.currentTargetId = null;
    if (op.fireCooldown > 0 || Math.abs(Math.atan2(Math.sin(yaw - op.yaw), Math.cos(yaw - op.yaw))) > 0.12) return;
    const dist = Math.hypot(d.x - op.x, d.z - op.z);
    this.fireOperatorWeapon(op, stats, yaw, { x: d.x, z: d.z, radius: 0.5 }, 100, dist);
    for (const b of this.projectiles.slice(-stats.pellets)) b.drumId = d.id;
    op.fireCooldown = Math.max(0.35, 60 / stats.rpm);
    op.ammo--;
    if (op.ammo <= 0) this.beginReload(op, stats, yaw);
  }

  /** Every reload draws magazines from the FOB stock; a dry bunker means scrounging loose rounds (slow) */
  private beginReload(op: OperatorEntity, stats: ReturnType<typeof computeEffectiveWeaponStats>, yaw: number) {
    let t = stats.reload;
    const cost = MAG_COST[stats.category as WeaponCategory] ?? 1;
    const so = this.sideOp;
    if (hasClassSkill(op, 'ammo_bearer')) {
      // carries their own
    } else if (so && so.mags !== null) {
      // กระสุนจำกัด: only what the team brought along
      if (so.mags >= cost) {
        so.mags -= cost;
        if (so.mags < 1) this.showRadio('LAST MAG GONE — RELOADS ARE SLOW FROM HERE ON!');
      } else {
        so.mags = 0;
        t *= AMMO.DRY_RELOAD_MULT;
      }
    } else {
      if (this.ammoStock >= cost) {
        this.ammoStock -= cost;
        if (this.ammoStock < 6 && this.ammoStock + cost >= 6) this.showRadio('AMMO LOW — 5 MAGS LEFT IN THE BUNKER. BUY AN AMMO CRATE!');
      } else {
        this.ammoStock = 0;
        t *= AMMO.DRY_RELOAD_MULT;
        if (!this.dryWarned) {
          this.dryWarned = true;
          this.showRadio('WINCHESTER! BUNKER IS DRY — SQUAD SCROUNGING ROUNDS (RELOADS x3 SLOWER)');
        }
      }
    }
    if (so?.tired.includes(op.id)) t *= TIRED.RELOAD_MULT;
    op.reloading = t;
    op.reloadDuration = t;
    op.burstRemaining = stats.burst;
    this.thermalEvents.push({ type: 'mag_drop', x: op.x, y: 1.15, z: op.z, yaw });
    SoundEngine.playReload(stats.category as WeaponCategory, stats.weaponId, t);
  }

  private fireOperatorWeapon(
    op: OperatorEntity,
    stats: ReturnType<typeof computeEffectiveWeaponStats>,
    baseYaw: number,
    target: { x: number; z: number; radius: number },
    hitPct: number,
    distToTarget: number
  ) {
    op.muzzleFlash = stats.suppressed ? 0.015 : 0.05;
    op.recoilOffset = stats.category === 'SNIPER' || stats.category === 'SHOTGUN' ? 0.24 : 0.14;
    const heatPerShot = stats.category === 'LMG' ? 0.065 : stats.category === 'SNIPER' ? 0.14 : 0.05;
    op.barrelHeat = Math.min(1.0, op.barrelHeat + heatPerShot);

    const wDef = WEAPON_BY_ID[stats.weaponId];
    SoundEngine.playGunshot(wDef?.category ?? 'AR', stats.suppressed, false, stats.weaponId);

    const sinY = Math.sin(baseYaw);
    const cosY = Math.cos(baseYaw);
    const muzzleX = op.x + sinY * 1.15;
    const muzzleY = 1.48;
    const muzzleZ = op.z + cosY * 1.15;

    const isHeavyMuzzle = stats.caliber.includes('.50') || stats.category === 'SNIPER' || stats.category === 'SHOTGUN';
    this.thermalEvents.push({
      type: 'muzzle',
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      yaw: baseYaw,
      suppressed: stats.suppressed,
      heavy: isHeavyMuzzle,
    });
    this.thermalEvents.push({
      type: 'casing',
      x: op.x + sinY * 0.55,
      y: 1.52,
      z: op.z + cosY * 0.55,
      yaw: baseYaw,
    });

    // Mission 0: the traffic police are no marksmen, about every other round misses (Tawan, round 6: tenser)
    const hitProb = this.mission0 ? (op.m0Post ? 0.5 : 0.9) : hitPct / 100;
    const splash = wDef?.splash;
    const speed = splash ? 58 : 130; // grenades / rockets are slow enough to see
    const ammoId = op.weapon?.attachments.find((a) => AMMO_TYPE_OF[a]);
    const ammo = ammoId ? AMMO_TYPE_OF[ammoId] : null;
    const isMg = op.unitClass === 'GUNNER';
    const hasVulnScan = op.perks.includes('vulnerability_scan');
    const isHeavy = stats.caliber.includes('.50');

    for (let p = 0; p < stats.pellets; p++) {
      op.shotsFired++;
      const isAccurate = Math.random() < hitProb;
      let yaw = baseYaw;
      let isIntentionalMiss = false;
      let missDist = stats.range * CAPS.MAX_OVER_RANGE_MULT;

      if (isAccurate) {
        yaw += (Math.random() - 0.5) * Math.min(0.015, stats.spreadRad * 0.35);
      } else {
        const side = Math.random() < 0.5 ? -1 : 1;
        const minMissAngle = Math.atan2(target.radius + 0.75, Math.max(4, distToTarget));
        yaw += side * (minMissAngle + stats.spreadRad * (1.2 + Math.random() * 1.6));
        isIntentionalMiss = true;
        missDist = Math.min(missDist, distToTarget + (Math.random() - 0.2) * 8);
      }

      const dirX = Math.sin(yaw);
      const dirZ = Math.cos(yaw);

      // Caliber-authentic thin tracer streaks with organic short/long per-shot variation
      const cat = wDef?.category ?? 'AR';
      const rndVar = 0.62 + Math.random() * 0.78; // mixes noticeably shorter & longer streaks
      let tracerLen = 1.65 * rndVar;
      let tracerWidth = 0.85;
      if (cat === 'SHOTGUN') {
        tracerLen = (0.52 + Math.random() * 0.42);
        tracerWidth = 0.62;
      } else if (cat === 'HANDGUN' || cat === 'SMG') {
        tracerLen = (0.78 + Math.random() * 0.68);
        tracerWidth = 0.72;
      } else if (cat === 'SNIPER' || isHeavy) {
        tracerLen = (2.85 + Math.random() * 1.45);
        tracerWidth = isHeavy ? 1.18 : 1.0;
      } else if (cat === 'LMG') {
        tracerLen = (1.35 + Math.random() * 1.55);
        tracerWidth = 0.92;
      } else if (cat === 'LAUNCHER') {
        tracerLen = 0.6;
        tracerWidth = 1.6;
      }
      if (stats.suppressed) {
        tracerLen *= 0.72;
        tracerWidth *= 0.78;
      }

      this.projectiles.push({
        id: this.projIdCounter++,
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx: dirX * speed,
        vy: isIntentionalMiss ? -1.9 : -0.15,
        vz: dirZ * speed,
        dirX,
        dirZ,
        speed,
        traveled: 0,
        maxRange: stats.range * CAPS.MAX_OVER_RANGE_MULT,
        missDist,
        isIntentionalMiss,
        dmg: stats.dmgPerPellet * (op.ammo === 1 ? wDef?.lastRoundMult ?? 1 : 1),
        pen: stats.pen,
        critChance: stats.critPct / 100 + (hasClassSkill(op, 'overwatch') ? 0.2 : 0),
        ownerId: op.id,
        isHeavyCaliber: isHeavy,
        isSuppressed: stats.suppressed,
        isMachineGunner: isMg,
        hasVulnerabilityScan: hasVulnScan,
        tracerLen,
        tracerWidth,
        cat,
        ammo,
        splash,
        pierce: !isIntentionalMiss && hasClassSkill(op, 'beaten_zone') && Math.random() < 0.35 ? 1 : 0,
      });
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      const prevX = b.x;
      const prevZ = b.z;
      b.x += b.vx * dt;
      b.y = Math.max(0.05, b.y + b.vy * dt);
      b.z += b.vz * dt;
      b.traveled += b.speed * dt;

      // a round stops at the wall, container or lorry it meets
      const wall = this.roundStop(prevX, prevZ, b.x, b.z);
      if (wall !== null) {
        b.x = prevX + (b.x - prevX) * wall;
        b.z = prevZ + (b.z - prevZ) * wall;
      }

      let hit = false;
      if (b.drumId !== undefined) {
        const d = this.drums.find((x) => x.id === b.drumId);
        if (!d) b.drumId = undefined;
        else if (pointToSegmentDist(d.x, d.z, prevX, prevZ, b.x, b.z) < 0.7) {
          d.fuse ??= 0.05;
          this.projectiles.splice(i, 1);
          continue;
        }
      }
      if (!b.isIntentionalMiss) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (!e) continue; // a chained blast already took it
          if (e.id === b.lastHitId) continue;
          // Segment-to-point distance so fast bullets never tunnel at 30 Hz
          const dist = pointToSegmentDist(e.x, e.z, prevX, prevZ, b.x, b.z);
          if (dist <= e.radius + 0.32) {
            if (b.splash) {
              // launcher round: bursts on the first body it meets
              this.detonateRound(b, e.x, e.z);
              hit = true;
              break;
            }
            const minPen = ENEMIES[e.type].minPen;
            const ricochet = minPen !== undefined && b.pen < minPen;
            const armorFactor = ricochet ? 0.12 : computeArmorFactor(e.armor, b.pen);
            if (ricochet && Math.random() < 0.35) {
              this.thermalEvents.push({ type: 'miss_spark', x: e.x, y: 1.2, z: e.z, dirX: -b.dirX, dirZ: -b.dirZ, heavy: false });
            }
            const isCrit = !ricochet && Math.random() < b.critChance;
            const vulnMult = e.vulnerabilityTimer > 0 ? 1 + this.vulnerabilityPct() / 100 : 1.0;
            const owner = this.operators.find((o) => o.id === b.ownerId) ?? null;
            // Innate class skills on impact
            let skillMult = 1;
            if (owner) {
              const dOwner = Math.hypot(e.x - owner.x, e.z - owner.z);
              if ((e.type === 'RUN' || e.type === 'BOMB') && hasClassSkill(owner, 'runner_hunter')) skillMult *= 1.25;
              if (dOwner <= 14 && hasClassSkill(owner, 'wire_defender')) skillMult *= 1.4;
              if (dOwner <= 16 && !e.isBoss && !e.isMiniBoss && hasClassSkill(owner, 'stopping_power')) {
                e.slowTimer = Math.max(e.slowTimer ?? 0, 1.0);
              }
              // narrow district: close work is what a shotgun and an SMG are for
              if (dOwner <= NARROW.CLOSE_M && (b.cat === 'SHOTGUN' || b.cat === 'SMG') && this.districtRule() === 'narrow') skillMult *= NARROW.CLOSE_MULT;
              // round 16 class skills
              if (dOwner <= 25 && hasClassSkill(owner, 'close_support')) skillMult *= 1.2;
              if ((e.isBoss || e.isMiniBoss) && hasClassSkill(owner, 'headhunter')) skillMult *= 1.35;
              if (hasClassSkill(owner, 'hot_barrel')) skillMult *= 1 + Math.min(0.15, (owner.sustainFire ?? 0) * 0.01);
              if (hasClassSkill(owner, 'spotter')) e.vulnerabilityTimer = Math.max(e.vulnerabilityTimer, 3);
              if ((e.type === 'SHAM' || e.type === 'RUN') && hasClassSkill(owner, 'tracer_storm')) e.slowTimer = Math.max(e.slowTimer ?? 0, 0.6);
              if (dOwner <= 10 && !e.isBoss && hasClassSkill(owner, 'breach_bang') && Math.random() < 0.2) {
                e.stunTimer = Math.max(e.stunTimer ?? 0, 0.7);
              }
            }
            // weak points: weapon class × ammo type (see WEAKNESS)
            const weakMult = weaknessMult(e.type, b.cat, b.ammo);
            if (this.drums.length && Math.random() < DRUMS.STRAY_PCT) {
              const d = this.drums.find((x) => x.fuse === null && Math.hypot(x.x - e.x, x.z - e.z) < DRUMS.STRAY_M);
              if (d) d.fuse = 0.1;
            }
            let finalDmg = b.dmg * armorFactor * (isCrit ? CAPS.CRIT_MULT : 1.0) * vulnMult * skillMult * weakMult;
            if (isCrit && owner && !e.isBoss && !e.isMiniBoss && hasClassSkill(owner, 'one_shot')) {
              finalDmg = Math.max(finalDmg, e.hp + 1);
            }

            if (owner) {
              owner.shotsHit++;
              owner.damageDealt += finalDmg;
            }
            if (b.isMachineGunner && e.type === 'RUN') {
              e.suppressionTimer = 2.0;
            }
            if (b.hasVulnerabilityScan) {
              e.vulnerabilityTimer = 3.0;
            }
            this.damageEnemy(e, finalDmg, owner, isCrit, b.dirX, b.dirZ);
            SoundEngine.playHit();
            if ((b.pierce ?? 0) > 0) {
              // Beaten zone: the round carries on into the next body in the column
              b.pierce = (b.pierce ?? 1) - 1;
              b.lastHitId = e.id;
              b.dmg *= 0.7;
              break;
            }
            hit = true;
            break;
          }
        }
      }

      if (wall !== null && !hit && !b.splash) {
        this.thermalEvents.push({ type: 'miss_spark', x: b.x, y: b.y, z: b.z, dirX: -b.dirX, dirZ: -b.dirZ, heavy: b.isHeavyCaliber });
        this.projectiles.splice(i, 1);
        continue;
      }
      if (hit || wall !== null || b.traveled >= b.missDist || b.traveled >= b.maxRange || (!this.sideOp && b.z < -WAVE_CONFIG.CORRIDOR_LENGTH - 5)) {
        if (!hit && b.splash) {
          // a missed grenade still lands and bursts in the crowd
          this.detonateRound(b, b.x, b.z);
        } else if (!hit && b.isIntentionalMiss) {
          this.thermalEvents.push({
            type: 'miss_spark',
            x: b.x,
            y: 0.08,
            z: b.z,
            dirX: b.dirX,
            dirZ: b.dirZ,
            heavy: b.isHeavyCaliber,
          });
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  /** the Hive boss while its tendrils shield it (shots at it drain Dao), else null */
  private shieldedCoreId(): number | null {
    const hb = this.hiveBoss;
    return hb?.phase === 'weeping' && this.enemies.some((e) => e.hiveTendril && e.hp > 0) ? hb.bossId : null;
  }

  public focusHiveTendrils() {
    const tendrils = this.enemies.filter((e) => e.hiveTendril && e.hp > 0);
    if (!tendrils.length) return;
    for (const op of this.operators) {
      let best = tendrils[0];
      let bestD = Infinity;
      for (const t of tendrils) {
        const d = Math.hypot(t.x - op.x, t.z - op.z);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      op.currentTargetId = best.id;
    }
    this.showRadio('TARGETING TENDRILS — DO NOT HIT CORE!');
    this.notifyUI(true);
  }

  private spawnHiveTendrils(boss: EnemyEntity) {
    const offsets = [-6.5, 0, 6.5];
    const hp = Math.max(180, Math.round(boss.maxHp * 0.045));
    for (const ox of offsets) {
      const tx = Math.max(-WAVE_CONFIG.CORRIDOR_HALF_W + 1, Math.min(WAVE_CONFIG.CORRIDOR_HALF_W - 1, boss.x + ox));
      const tz = Math.max(-56, Math.min(-18, boss.z + 4));
      this.spawnEnemy('SPIT', tx, tz);
      const t = this.enemies[this.enemies.length - 1];
      t.hiveTendril = true;
      t.hp = hp;
      t.maxHp = hp;
      t.armor = 0;
      t.baseSpeed *= 0.45;
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    owner: OperatorEntity | null,
    isCrit: boolean,
    dirX: number,
    dirZ: number,
    /** by an explosion or a cannon: a body that takes far more than it had is torn apart */
    blast = false
  ) {
    if (this.mission0 && owner && !e.isBoss && !e.isMiniBoss) dmg = Math.max(dmg, e.hp + 1);
    // campaign intel: the nest boss's weak point is known
    if (this.campaign?.weakPoint && !this.sideOp && (e.isBoss || e.isMiniBoss) && this.wave === this.campaign.finalWave) dmg *= CAMPAIGN_RULES.WEAK_POINT_MULT;

    const hb = this.hiveBoss;
    if (hb && e.id === hb.bossId) {
      const tendrilsAlive = this.enemies.some((x) => x.hiveTendril && x.hp > 0);
      if (hb.phase === 'weeping' && tendrilsAlive) {
        const daoLoss = Math.max(2, Math.min(18, dmg * 0.04));
        hb.daoHp = Math.max(0, hb.daoHp - daoLoss);
        dmg *= 0.1;
        this.showRadio('อย่ายิงแกนกลาง — ทำร้ายดาว! ยิงหนวดรังแทน!');
        if (hb.daoHp <= 0) {
          this.hiveBoss = null;
          this.endCampaignOp(false);
          return;
        }
      } else if (hb.phase === 'silent' && hb.weakPointOpen) {
        e.armor = 0;
        dmg *= 2.0;
      }
    }

    e.hp -= dmg;
    e.hitFlinch = 0.25;
    // fire cooks, it does not make anyone bleed
    if (dirX || dirZ)
      this.thermalEvents.push({
        type: 'blood',
        x: e.x,
        y: e.isBoss ? 2.4 : 1.35,
        z: e.z,
        dirX,
        dirZ,
        isCrit,
        power: Math.min(1, 0.15 + (dmg / Math.max(80, e.maxHp)) * 0.5 + (isCrit ? 0.3 : 0)),
      });

    // Hive phase 1 -> 2 transition (rage -> weeping)
    if (hb && e.id === hb.bossId && hb.phase === 'rage' && e.hp > 0 && e.hp <= e.maxHp * 0.66) {
      hb.phase = 'weeping';
      hb.activeSceneId = 'hive_boss_p2';
      hb.sceneTimer = 6.5;
      markSeen('hive_boss_p2');
      this.spawnHiveTendrils(e);
      this.focusHiveTendrils();
    }

    // Juggernaut charge at <50% HP
    if (e.type === 'JUG' && !e.chargeTriggered && e.hp > 0 && e.hp < e.maxHp * (ENEMIES.JUG.chargeHpPct ?? 0.5)) {
      e.chargeTriggered = true;
      e.chargeTimer = ENEMIES.JUG.chargeDuration ?? 4.0;
      this.showRadio('WARNING: JUGGERNAUT CHARGING AT 2X SPEED!');
    }

    // Tyrant armor break at <40% HP
    if (e.type === 'TYR' && !e.armorBroken && e.hp > 0 && e.hp < e.maxHp * (ENEMIES.TYR.armorBreakHpPct ?? 0.4) && !this.hiveBoss?.weakPointOpen) {
      e.armorBroken = true;
      e.armor = ENEMIES.TYR.brokenArmor ?? 55;
      this.showRadio('TYRANT CARAPACE SHATTERED! ARMOR REDUCED TO 55.');
    }

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx === -1) return;
      this.enemies.splice(idx, 1);
      if (this.mission0?.drill === 'aim' && owner && this.laserActive) this.mission0DrillDone('aim');
      if (hb && e.hiveTendril && hb.phase === 'weeping') {
        const left = this.enemies.filter((x) => x.hiveTendril && x.hp > 0).length;
        if (left === 0) {
          hb.phase = 'silent';
          hb.weakPointOpen = true;
          hb.activeSceneId = 'hive_boss_p3';
          hb.sceneTimer = 6.5;
          markSeen('hive_boss_p3');
          const core = this.enemies.find((x) => x.id === hb.bossId);
          if (core) core.armor = 0;
          this.showRadio('WEAK POINT EXPOSED BY DAO — FOCUS CORE!');
        }
      }
      if (hb && e.id === hb.bossId) {
        this.hiveBoss = null;
        this.enemies = this.enemies.filter((x) => !x.hiveTendril);
      }
      this.kills++;
      if (e.type === this.campaign?.signature && !this.sideOp) this.dayLog.signature++;
      this.scrap += e.salvageReward;
      if (this.sideOp) this.sideOp.earned += e.salvageReward;
      this.waveTotalXp += e.xpReward;

      const def = ENEMIES[e.type];
      if (def.partsGuaranteed) {
        this.parts += def.partsGuaranteed;
      } else if (def.partsDropChance && Math.random() < def.partsDropChance) {
        this.parts += 1;
      }

      if (owner) {
        owner.kills++;
        if (owner.weapon) noteKill(owner.weapon, owner.callsign);
        if (hasClassSkill(owner, 'adrenaline')) owner.adrenaline = Math.min(10, (owner.adrenaline ?? 0) + 1);
        if (hasClassSkill(owner, 'scavenger') && Math.hypot(e.x - owner.x, e.z - owner.z) <= 14) {
          this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + 0.25);
        }
        this.grantOperatorXp(owner, e.xpReward);
      }

      this.thermalEvents.push({
        type: 'corpse',
        x: e.x,
        y: 0.15,
        z: e.z,
        dirX,
        dirZ,
        isCrit,
        enemyType: e.type,
        enemyId: e.id,
        gib: e.type === 'BOMB' || !!ENEMIES[e.type].burstInto || (blast && -e.hp > e.maxHp * 0.3),
      });

      if (e.type === 'BOMB') this.detonateBomber(e, false);
      // round 19: the brood mother bursts and her spawn sprint out of the body
      const bdef = ENEMIES[e.type];
      if (bdef.burstInto && bdef.burstCount) {
        for (let k = 0; k < bdef.burstCount; k++) {
          const a = (k / bdef.burstCount) * Math.PI * 2 + Math.random();
          this.spawnEnemy(bdef.burstInto, e.x + Math.sin(a) * 0.6, e.z + Math.cos(a) * 0.6);
          const c = this.enemies[this.enemies.length - 1];
          if (this.sideOp) {
            c.route = [];
            c.vx = 0;
            c.vz = 0;
          }
        }
        this.thermalEvents.push({ type: 'blood', x: e.x, y: 0.8, z: e.z, dirX, dirZ } as ThermalEvent);
        if (Math.random() < 0.4) this.showRadio('BROOD MOTHER DOWN — SPAWN LOOSE, WATCH THE SMALL ONES!');
      }
      this.rollLoot(e);

      if (e.isBoss || e.isMiniBoss) {
        this.bossesKilled++;
        // no fireball (Tawan, 2026-12-29: whoever dies falls down): the armour bursts off and the body comes down
        SoundEngine.playExplosion(true);
        this.agcWhiteoutPulse = Math.max(this.agcWhiteoutPulse, 0.2);
        if (!this.sideOp) this.openBossAirdrop(e.isBoss);
      }
    }
  }

  /** Round 12 loot: attachment classes above BASIC only come from kills (see LOOT_TABLES) */
  public lootFeed: { id: number; attachmentId: string; tier: AttachmentTier; source: string; at: number }[] = [];
  private lootSeq = 0;
  /** Launchers are never sold: a mini-boss / boss (or a good side op) may leave one behind */
  private rollLauncher(chance: number, source: string) {
    if (this.campaign || Math.random() >= chance) return; // the campaign's launchers are named guns: districtGun()
    const pool = WEAPONS.filter((w) => w.category === 'LAUNCHER' && w.unlockWave <= this.wave + 2 && this.gunFree(w.id));
    if (!pool.length) return;
    // the heavier the launcher, the rarer
    const weights = pool.map((w) => (w.rarity === 'proto' ? 1 : w.rarity === 'tier1' ? 2.5 : 5));
    let r = Math.random() * weights.reduce((s, v) => s + v, 0);
    const def = pool.find((_, i) => (r -= weights[i]) <= 0) ?? pool[0];
    this.gainGun(this.createWeapon(def.id, 1), 'เก็บได้จากสนามรบ');
    SoundEngine.playUpgrade(true);
    this.showRadio(`RARE WEAPON RECOVERED // ${def.name} — FROM ${source}`);
  }

  private rollLoot(e: EnemyEntity) {
    if (e.hunter) return; // the condition's own Juggernaut carries nothing: conditions pay in Salvage and cards
    if (e.isBoss || e.isMiniBoss) this.rollLauncher(e.isBoss ? 0.2 : this.sideOp ? 0.1 : 0.06, ENEMIES[e.type].name.toUpperCase()); // round 19: rarer
    const table: keyof typeof LOOT_TABLES = e.isBoss ? 'boss' : e.isMiniBoss ? 'miniboss' : e.type === 'SHAM' || e.type === 'RUN' ? 'common' : 'special';
    const t = LOOT_TABLES[table];
    // side ops are where loot is farmed: higher odds, and an alley gets richer the deeper the team is in it
    let chance = t.chance;
    let useTable: keyof typeof LOOT_TABLES = table;
    if (this.sideOp) {
      const frac = this.sideOp.search ? Math.min(1, this.sideOp.progress / this.sideOp.search.end) : 0.5;
      chance = Math.min(1, chance * (this.sideOp.id === 'blacksite' ? 5 : 3 + frac * 4));
      if (table === 'common' && frac > 0.6) useTable = 'special';
    }
    if (Math.random() >= chance) return;
    for (let i = 0; i < t.rolls; i++) {
      const rolled = rollLootTier(useTable);
      const tier = rolled === 'proto' && this.campaign ? 'elite' : rolled; // the campaign's one prototype is in the Hive recon
      const pool = ATTACHMENTS.filter((a) => a.tier === tier);
      const att = pool[Math.floor(Math.random() * pool.length)];
      if (!att) continue;
      if (this.sideOp) this.sideOp.haul.push({ attachmentId: att.id, tier });
      else this.inventoryAttachments.push(this.createAttachment(att.id));
      const source = e.isBoss || e.isMiniBoss ? ENEMIES[e.type].name.toUpperCase() : e.type === 'SHAM' || e.type === 'RUN' ? 'INFECTED' : ENEMIES[e.type].name.toUpperCase();
      this.lootFeed = [{ id: ++this.lootSeq, attachmentId: att.id, tier, source, at: performance.now() }, ...this.lootFeed].slice(0, 5);
      if (tier === 'elite' || tier === 'proto') SoundEngine.playUpgrade(true);
      this.showRadio(`LOOT RECOVERED // ${ATTACHMENT_TIERS[tier].label}: ${att.name}`);
    }
  }

  /** Bloater detonation. At the wire it hurts the FOB; shot down in the horde it shreds the infected around it. */
  private detonateBomber(e: EnemyEntity, atWire: boolean) {
    const def = ENEMIES.BOMB;
    const r = def.blastRadius ?? 4.5;
    this.thermalEvents.push({ type: 'explosion', x: e.x, y: 0.5, z: e.z, radius: r, heavy: false });
    SoundEngine.playExplosion(false);
    this.agcWhiteoutPulse = Math.max(this.agcWhiteoutPulse, 0.35);
    if (atWire && this.sideOp) {
      // no wire out there: the blast catches whoever it reached
      for (const op of [...this.operators]) if (Math.hypot(op.x - e.x, op.z - e.z) < r * 1.3) this.hurtOperator(op, 40, e, true);
      const civ = this.sideOp.civ;
      if (civ && this.sideOp.convoyHp !== null && Math.hypot(civ.x - e.x, civ.z - e.z) < r * 1.3) this.sideOp.convoyHp = Math.max(0, this.sideOp.convoyHp - 60);
      this.showRadio('BLOATER DETONATED ON THE TEAM!');
    } else if (atWire) {
      this.baseHp = Math.max(0, this.baseHp - (def.blastFobDmg ?? 70));
      this.showRadio('BLOATER DETONATED ON THE WIRE! PERIMETER DAMAGED — DROP THEM EARLY.');
    }
    const victims = this.enemies.filter((o) => o !== e && Math.hypot(o.x - e.x, o.z - e.z) <= r);
    for (const o of victims) {
      if (!this.enemies.includes(o)) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z);
      const fall = 1 - 0.5 * (d / r);
      this.damageEnemy(o, (def.blastDamage ?? 260) * fall * computeArmorFactor(o.armor, 40) * explosiveMult(o.type), null, false, o.x - e.x, o.z - e.z, true);
    }
    if (this.baseHp <= 0) this.triggerGameOver();
  }

  private updateAcidGlobs(dt: number) {
    for (let i = this.acidGlobs.length - 1; i >= 0; i--) {
      const g = this.acidGlobs[i];
      g.progress += dt / g.duration;

      if (g.progress >= 1) {
        this.thermalEvents.push({ type: 'acid_splash', x: g.targetX, y: 0.2, z: g.targetZ });
        if (g.targetOpId !== null) {
          const op = this.operators.find((o) => o.id === g.targetOpId);
          if (op) {
            op.acidDebuffTimer = ENEMIES.SPIT.spitDebuffDuration ?? 5.0;
            this.showRadio(`ACID HIT ON ${op.callsign.split(' ')[0]}! (-20 HIT, -30% RPM 5S)`);
          }
        }
        if (this.sideOp) {
          const op = this.operators.find((o) => o.id === g.targetOpId);
          if (op) this.hurtOperator(op, g.damage * 0.8);
          else if (this.sideOp.convoyHp !== null) this.sideOp.convoyHp = Math.max(0, this.sideOp.convoyHp - g.damage);
          this.acidGlobs.splice(i, 1);
          continue;
        }
        // Acid also damages FOB perimeter
        this.baseHp = Math.max(0, this.baseHp - g.damage);
        if (this.baseHp <= 0) {
          this.triggerGameOver();
        }
        this.acidGlobs.splice(i, 1);
      }
    }
  }

  /**
   * Runner gait: an uneven sprint instead of a constant glide. Every 1-3.5 s (random, per runner) it
   * gathers for a beat, bursts forward in a short lunge with a sidestep, then stumbles back to its
   * stride. The envelope is smooth (sine-shaped) so it reads as a body, not a speed toggle.
   */
  private runnerGait(e: EnemyEntity, dt: number) {
    if (e.lungeCd === undefined) e.lungeCd = 0.4 + Math.random() * 2.5;
    if (e.lungeTimer && e.lungeTimer > 0) {
      e.lungeTimer = Math.max(0, e.lungeTimer - dt);
      const LUNGE = 0.55;
      const t = 1 - e.lungeTimer / LUNGE; // 0..1 through the burst
      if (e.lungeTimer === 0) e.lungeCd = 1.0 + Math.random() * 2.5;
      return 1 + 1.15 * Math.sin(Math.PI * Math.min(1, t * 1.15));
    }
    e.lungeCd -= dt;
    if (e.lungeCd <= 0) {
      e.lungeTimer = 0.55;
      e.laneX += (Math.random() - 0.5) * 3.2; // break line as it launches
      e.steerTimer = 0.9;
      return 1;
    }
    // gather for a beat just before the next lunge; slight stride wobble otherwise
    if (e.lungeCd < 0.22) return 0.72;
    return 0.95 + 0.08 * Math.sin(e.stridePhase * 0.5);
  }

  private updateEnemies(dt: number) {
    // side ops are fought out in the open street, with no wire to slow anything down
    const lineZ = this.sideOp ? SIDE_OP_RULES.FORWARD_Z : WAVE_CONFIG.BARRICADE_Z;
    const stopZ = lineZ - 1.3;
    const wireSlow = this.sideOp ? 0 : Math.min(0.35, (this.wallLevel - 1) * 0.06);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue; // a bloater blast earlier in this pass may have removed contacts
      const def = ENEMIES[e.type];

      if (e.suppressionTimer > 0) e.suppressionTimer = Math.max(0, e.suppressionTimer - dt);
      if (e.vulnerabilityTimer > 0) e.vulnerabilityTimer = Math.max(0, e.vulnerabilityTimer - dt);
      if (e.hitFlinch > 0) e.hitFlinch = Math.max(0, e.hitFlinch - dt * 2.2);
      if (e.chargeTimer > 0) e.chargeTimer = Math.max(0, e.chargeTimer - dt);
      if (e.slowTimer && e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.type === 'COLD' && !e.revealed) e.revealed = e.hp < e.maxHp || e.z > COLD.REVEAL_Z || (e.burnTimer ?? 0) > 0 || this.uavTimer > 0 || this.inFlare(e);
      // UAV marks newcomers while the lase is up
      if (this.uavTimer > 0) e.vulnerabilityTimer = Math.max(e.vulnerabilityTimer, 0.2);
      // Flashbanged: blind and frozen — no movement, no attacks, no spit
      if (e.stunTimer && e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        e.hitFlinch = Math.max(e.hitFlinch, 0.12);
        continue;
      }

      // Tyrant summons 6 Shamblers every 20s
      if (e.type === 'TYR') {
        e.summonCd -= dt;
        if (e.summonCd <= 0) {
          e.summonCd = def.summonInterval ?? 20;
          const cnt = def.summonCount ?? 6;
          for (let s = 0; s < cnt; s++) {
            const hw = this.laneHalfW();
            const sx = Math.max(-hw, Math.min(hw, e.x + (Math.random() - 0.5) * 7));
            const sz = Math.max(-WAVE_CONFIG.CORRIDOR_LENGTH, e.z - 2 - Math.random() * 4);
            this.spawnEnemy('SHAM', sx, sz);
          }
          this.showRadio('TYRANT SUMMONED 6 SHAMBLERS!');
        }
      }

      // Spitter ranged acid attack at <= 28m
      const spitDist = this.sideOp ? this.nearestTeamDist(e.x, e.z) : Math.abs(e.z - lineZ);
      if (e.type === 'SPIT' && spitDist <= (def.spitRange ?? 28) && !(this.sideOp && ((e.route && e.route.length) || this.operators.every((o) => this.sightBlocked(e.x, e.z, o.x, o.z)))) && (this.sideOp || !this.outOfFire(e))) {
        e.spitCd -= dt;
        if (e.spitCd <= 0) {
          e.spitCd = def.spitInterval ?? 3.0;
          // Target unsuppressed operator with highest damage dealt
          let targetOp: OperatorEntity | null = null;
          let maxDmg = -1;
          for (const op of this.operators) {
            if (!op.weapon || op.resting || this.sightBlocked(e.x, e.z, op.x, op.z)) continue;
            const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
            if (st.suppressed) continue; // SOCOM RC2 Suppressor synergy!
            if (op.damageDealt > maxDmg) {
              maxDmg = op.damageDealt;
              targetOp = op;
            }
          }
          this.acidGlobs.push({
            id: this.projIdCounter++,
            startX: e.x,
            startZ: e.z,
            targetX: targetOp ? targetOp.x : e.x,
            targetZ: targetOp ? targetOp.z : lineZ,
            targetOpId: targetOp ? targetOp.id : null,
            progress: 0,
            duration: 0.75,
            damage: def.spitDamage ?? 18,
          });
        }
      }

      if (this.sideOp) {
        this.sideOpEnemyStep(e, dt);
        if (!this.sideOp) return;
        continue;
      }

      // dir: +1 walks down the avenue toward the line, -1 is a side-op contact closing from behind the team
      const dir = e.rear ? -1 : 1;
      const spitStand = (def.spitRange ?? 28) * 0.75;
      const stopDist = e.rear
        ? lineZ + 1.3 + e.radius + (e.type === 'SPIT' ? spitStand * 0.5 : 0)
        : e.type === 'SPIT'
        ? // behind a container it can neither spit nor be shot: it comes on until it is in the open
          lineZ - (e.z > lineZ - spitStand - 1 && this.outOfFire(e) ? spitStand * 0.4 : spitStand)
        : stopZ - e.radius;
      const stillClosing = e.rear ? e.z > stopDist : e.z < stopDist;

      e.attacking = !stillClosing && e.type !== 'SPIT';
      if (!stillClosing) e.faceYaw = undefined;
      if (stillClosing) {
        const nearWire = !e.rear && stopZ - e.z < 5.0;
        let spd = e.baseSpeed;
        if (e.chargeTimer > 0) spd *= ENEMIES.JUG.chargeSpeedMult ?? 2.0;
        if (e.suppressionTimer > 0 && isRunnerType(e.type)) spd *= 1 - CLASSES.GUNNER.runnerSlowPct / 100;
        if (e.slowTimer && e.slowTimer > 0) spd *= 0.4; // concussed
        if (nearWire) spd *= 1 - wireSlow;
        if (isRunnerType(e.type)) spd *= this.runnerGait(e, dt);
        // round 28: hurry while still out of the camera's view (far up the avenue / deep in an alley)
        spd *= this.offscreenBoost(e);
        e.speedNow = spd;

        const isRunner = isRunnerType(e.type) || e.type === 'BOMB';
        const hw = this.bodyHalfW(e);
        let mvx: number;
        let mvz: number;
        if (e.alley) {
          // round 28: coming down a side alley: hold a line inside its width, cross the breach in the
          // barrier line, then bend toward the wire and join the stream on the avenue
          const a = e.alley;
          const hwc = this.laneHalfW() + 1.5;
          const laneZ = a.z + (e.wobblePhase / Math.PI - 1) * a.halfW * 0.55;
          const hx = a.side * (hwc - 3) - e.x;
          const hz = (laneZ - e.z) * 1.2 + (Math.abs(e.x) < hwc + 0.5 ? 2.2 : 0);
          const hl = Math.hypot(hx, hz) || 1;
          mvx = (hx / hl) * spd;
          mvz = (hz / hl) * spd;
          e.vx = mvx;
          if (Math.abs(e.x) < hwc - 1.5) {
            e.alley = undefined;
            e.laneX = e.x - a.side * Math.random() * 5;
            e.steerTimer = 1 + Math.random() * 2;
          }
        } else {
          // Smooth pursuit: each contact steers toward a lane point and only occasionally re-picks it,
          // so heading changes are gentle arcs that match the run/walk cycle (no sinusoidal zig-zag).
          e.steerTimer = (e.steerTimer ?? Math.random() * 2) - dt;
          if (e.steerTimer <= 0) {
            const drift = isRunner ? 2.6 : 1.2;
            e.laneX += (Math.random() - 0.5) * 2 * drift;
            // round 28 ant swarm: drawn toward the pack around it, so the horde moves as streams and clumps
            if (e.flockX !== undefined) e.laneX += (e.flockX - e.laneX) * 0.28;
            // Close to the wire everybody funnels a little toward the centre of the barricade
            if (Math.abs(e.z - lineZ) < 14) e.laneX *= 0.85;
            e.steerTimer = isRunner ? 1.6 + Math.random() * 2.2 : 3 + Math.random() * 4;
          }
          e.laneX = Math.max(-hw, Math.min(hw, e.laneX));
          const maxLat = spd * (isRunner ? 0.3 : 0.22);
          const wantVx = Math.max(-maxLat, Math.min(maxLat, (e.laneX - e.x) * 0.9));
          e.vx = (e.vx ?? 0) + (wantVx - (e.vx ?? 0)) * Math.min(1, dt * 2.5);
          // Keep total ground speed constant: lateral motion is taken out of forward motion
          mvx = e.vx;
          mvz = Math.sqrt(Math.max(0, spd * spd - e.vx * e.vx)) * dir;
        }
        // progress watchdog (bug: a contact could dither forever at a narrow alley mouth, steering
        // round a post without ever touching it, so the wave never ended). No real progress toward the
        // wire for 4 s -> it walks straight through the scenery for a moment.
        const way = this.wireField?.distAt(e.x, e.z) ?? Infinity;
        const prog = way < Infinity ? -way : e.alley ? -Math.abs(e.x) : e.z * dir;
        if (e.progBest === undefined || prog > e.progBest + 0.6) {
          e.progBest = prog;
          e.progT = 0;
        } else e.progT = (e.progT ?? 0) + dt;
        if (e.progT > 4 && !nearWire) {
          e.ghost = 2.5;
          e.progT = 1.5;
          e.progBest = prog;
        }
        // round 28: walk round wrecks, props, posts and walls instead of through them
        if (e.ghost && e.ghost > 0) e.ghost -= dt;
        else if (this.nav.active && e.z < -4) [mvx, mvz] = this.navSteer(e, mvx, mvz, dt);
        let nx = e.x + mvx * dt;
        if (!e.alley) nx = Math.max(-hw, Math.min(hw, nx));
        this.navMove(e, nx, e.z + mvz * dt, dt);
        const yaw = Math.atan2(mvx, mvz);
        const cur = e.faceYaw ?? 0;
        const dy = Math.atan2(Math.sin(yaw - cur), Math.cos(yaw - cur));
        e.faceYaw = cur + dy * Math.min(1, dt * 5);
        e.stridePhase += dt * spd * 3.2;

        // Thermal footprints (§C2)
        e.footprintTimer -= dt;
        if (e.footprintTimer <= 0) {
          e.footprintTimer = isRunnerType(e.type) ? 0.5 : 1.1;
          this.thermalEvents.push({ type: 'footprint', x: e.x, y: 0.02, z: e.z });
        }
      } else if (e.type === 'BOMB') {
        this.enemies.splice(i, 1);
        this.detonateBomber(e, true);
        if (this.phase === 'GAMEOVER') return;
      } else if (e.type !== 'SPIT') {
        e.attackCd -= dt;
        if (e.attackCd <= 0) {
          e.attackCd = 1.0;
          this.baseHp = Math.max(0, this.baseHp - def.fobDps);
          if (this.baseHp <= 0) {
            this.triggerGameOver();
            return;
          }
        }
      }
    }
    if (!this.sideOp) this.crowdStep(stopZ);
  }

  /** round 28: contacts hurry while they're still outside the camera's view, so off-screen spawns cost no time */
  private offscreenBoost(e: EnemyEntity) {
    if (this.sideOp || e.rear) return 1;
    let b = e.z < -85 ? Math.min(1, (-85 - e.z) / 15) : 0;
    if (e.alley) b = Math.max(b, Math.min(1, (Math.abs(e.x) - (WAVE_CONFIG.CORRIDOR_HALF_W + 9)) / 12));
    return 1 + 1.4 * b;
  }

  /**
   * round 28: look a couple of metres ahead along the intended heading; if scenery is in the way, follow
   * the walking-distance field round it until the lane is clear again.
   */
  private navSteer(e: EnemyEntity, mvx: number, mvz: number, dt: number): [number, number] {
    const s = Math.hypot(mvx, mvz);
    if (s < 1e-3) return [mvx, mvz];
    const f = this.wireField;
    if (!f) return [mvx, mvz];
    const hx = mvx / s;
    const hz = mvz / s;
    const L = 1.4 + Math.min(2, s * 0.8);
    const ax = e.x + hx * L;
    const az = e.z + hz * L;
    // keep the lane while it is clear and really leads closer to the wire (a dead end between cars does not)
    const here = f.distAt(e.x, e.z);
    if (this.nav.clearLine(e.x, e.z, ax, az) && (az > -4 || f.distAt(ax, az) < here - L * 0.3)) {
      e.navX = e.navZ = undefined;
      return [mvx, mvz];
    }
    const way = f.heading(e.x, e.z);
    if (!way) return [mvx, mvz];
    if (!e.alley) {
      // carry on from that side of the obstacle instead of drifting back into it
      if (Math.abs(way[0]) > 0.2) e.laneX = e.x + Math.sign(way[0]) * 3;
      e.steerTimer = Math.max(e.steerTimer ?? 0, 0.9);
    }
    // ease into the turn
    const k = Math.min(1, dt * 10);
    const tx = (e.navX ?? hx) + (way[0] - (e.navX ?? hx)) * k;
    const tz = (e.navZ ?? hz) + (way[1] - (e.navZ ?? hz)) * k;
    const tl = Math.hypot(tx, tz) || 1;
    e.navX = tx / tl;
    e.navZ = tz / tl;
    e.vx = e.navX * s;
    return [e.navX * s, e.navZ * s];
  }

  /** round 28: move with hard collision against scenery: slide along it, and ghost through if pinned */
  private navMove(e: EnemyEntity, nx: number, nz: number, dt: number) {
    const nav = this.nav;
    if (!nav.active || (e.ghost ?? 0) > 0 || nz > -4 || nav.blocked(e.x, e.z) || !nav.blocked(nx, nz)) {
      e.x = nx;
      e.z = nz;
      if (e.stuck) e.stuck = Math.max(0, e.stuck - dt);
      return;
    }
    if (!nav.blocked(nx, e.z)) {
      e.x = nx;
      e.stuck = (e.stuck ?? 0) + dt * 0.3;
    } else if (!nav.blocked(e.x, nz)) {
      e.z = nz;
      e.stuck = (e.stuck ?? 0) + dt * 0.3;
    } else e.stuck = (e.stuck ?? 0) + dt;
    if (e.stuck > 1.5) {
      e.stuck = 0;
      e.ghost = 1.2;
    }
  }

  private crowdHead = new Int32Array(80 * 105);
  private crowdNext = new Int32Array(256);
  private crowdPush = new Float32Array(512);

  /**
   * round 28 ant swarm: bodies shove each other apart (heavy ones barge through), and each contact
   * notes where the pack around it is (cohesion, read when it re-picks its lane). Spatial hash, 2 m cells.
   */
  private crowdStep(stopZ: number) {
    const list = this.enemies;
    const n = list.length;
    if (n < 2) return;
    const C = 2, X0 = -80, Z0 = -190, GW = 80, GH = 105;
    const head = this.crowdHead;
    head.fill(-1);
    if (this.crowdNext.length < n) {
      this.crowdNext = new Int32Array(n * 2);
      this.crowdPush = new Float32Array(n * 4);
    }
    const next = this.crowdNext;
    const push = this.crowdPush;
    const cellOf = (x: number, z: number) => {
      const cx = Math.max(0, Math.min(GW - 1, Math.floor((x - X0) / C)));
      const cz = Math.max(0, Math.min(GH - 1, Math.floor((z - Z0) / C)));
      return cz * GW + cx;
    };
    for (let i = 0; i < n; i++) {
      const c = cellOf(list[i].x, list[i].z);
      next[i] = head[c];
      head[c] = i;
    }
    for (let i = 0; i < n; i++) {
      const e = list[i];
      const mi = e.radius * e.radius * (e.isBoss || e.isMiniBoss ? 8 : 1);
      const cx = Math.max(0, Math.min(GW - 1, Math.floor((e.x - X0) / C)));
      const cz = Math.max(0, Math.min(GH - 1, Math.floor((e.z - Z0) / C)));
      let px = 0, pz = 0, sx = 0, cnt = 0;
      for (let gz = Math.max(0, cz - 1); gz <= Math.min(GH - 1, cz + 1); gz++) {
        for (let gx = Math.max(0, cx - 1); gx <= Math.min(GW - 1, cx + 1); gx++) {
          for (let j = head[gz * GW + gx]; j >= 0; j = next[j]) {
            if (j === i) continue;
            const o = list[j];
            let dx = e.x - o.x;
            let dz = e.z - o.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < 12 && !o.alley) {
              sx += o.x;
              cnt++;
            }
            const min = (e.radius + o.radius) * 0.85;
            if (d2 >= min * min) continue;
            let d = Math.sqrt(d2);
            if (d < 1e-4) {
              // exactly stacked: split them along a stable direction
              dx = ((e.id * 7) % 11) - 5 || 1;
              dz = ((e.id * 3) % 7) - 3;
              d = Math.hypot(dx, dz);
              dx /= d;
              dz /= d;
              d = 0;
            } else {
              dx /= d;
              dz /= d;
            }
            const mj = o.radius * o.radius * (o.isBoss || o.isMiniBoss ? 8 : 1);
            const k = (min - d) * 0.55 * (mj / (mi + mj));
            px += dx * k;
            pz += dz * k;
          }
        }
      }
      e.flockX = cnt ? sx / cnt : undefined;
      const pl = Math.hypot(px, pz);
      if (pl > 0.25) {
        px *= 0.25 / pl;
        pz *= 0.25 / pl;
      }
      push[i * 2] = px;
      push[i * 2 + 1] = pz;
    }
    const nav = this.nav;
    for (let i = 0; i < n; i++) {
      const px = push[i * 2], pz = push[i * 2 + 1];
      if (px === 0 && pz === 0) continue;
      const e = list[i];
      let nx = e.x + px;
      let nz = e.z + pz;
      if (!e.alley) {
        const hw = this.bodyHalfW(e);
        nx = Math.max(-hw, Math.min(hw, nx));
      }
      // never shoved through the wire
      if (!e.rear) nz = Math.min(nz, Math.max(e.z, stopZ - e.radius));
      if (nav.active && !(e.ghost && e.ghost > 0) && nav.blocked(nx, nz) && !nav.blocked(e.x, e.z)) continue;
      e.x = nx;
      e.z = nz;
    }
  }

  // ============================================================================
  // ROUND 16 — FOB LOGISTICS, ENGINEER TURRETS, DEMO MINES
  // ============================================================================
  public squadCap() {
    return Math.min(
      CAPS.MAX_SQUAD_SIZE,
      fobValue('barracks', this.fobLevels.barracks) + (metaExtraOperator() ? 1 : 0) + (this.campaign ? campaignSquadBonus() : 0)
    );
  }
  public ammoCap() {
    return fobValue('bunker', this.fobLevels.bunker);
  }
  public grenadeCap() {
    return fobValue('locker', this.fobLevels.locker);
  }
  public mineCap() {
    return this.operators
      .filter((o) => o.unitClass === 'DEMO')
      .reduce((s, o) => s + SPECIALIST_RULES.MINES_PER_DEMO + (hasClassSkill(o, 'extra_charges') ? 2 : 0), 0);
  }

  public upgradeFob(id: FobUpgradeId) {
    const cost = fobNextCost(id, this.fobLevels[id]);
    if (cost === null || this.scrap < cost) return;
    this.scrap -= cost;
    this.fobLevels[id]++;
    if (id === 'bunker') this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + 10);
    SoundEngine.playUpgrade();
    this.showRadio(`${FOB_UPGRADES[id].name.toUpperCase()} UPGRADED TO LV.${this.fobLevels[id]}`);
    this.notifyUI(true);
  }

  public buyAmmo() {
    if (this.shopLockedBySideOp()) return;
    if (this.scrap < AMMO.CRATE_COST) return;
    if (this.ammoStock >= this.ammoCap() - 0.01) {
      this.showRadio(`AMMO BUNKER FULL (${this.ammoCap()} MAGS) — UPGRADE THE BUNKER`);
      return;
    }
    this.scrap -= AMMO.CRATE_COST;
    this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + AMMO.CRATE_MAGS);
    this.dryWarned = false;
    SoundEngine.playUpgrade();
    this.notifyUI(true);
  }

  /** When something gated by wave opens, in the days the player sees (a campaign district counts its own days) */
  public unlockText(wave: number): string {
    if (!this.campaign) return `ปลดหลังผ่านวันที่ ${wave - 1}`;
    if (wave <= this.campaign.finalWave) return `ปลดวันที่ ${wave - this.campaign.firstWave + 1} ของเขตนี้`;
    const tier = Object.keys(CAMPAIGN_RULES.TIER_FIRST_WAVE)
      .map(Number)
      .find((t) => CAMPAIGN_RULES.TIER_FIRST_WAVE[t] + CAMPAIGN_RULES.TIER_WAVES[t] - 1 >= wave);
    return `ปลดในเขตระดับ ${tier}`;
  }

  // ---- first aid: bought medkits (from day 1) and the MEDIC's own bag
  public buyMedkit() {
    if (this.shopLockedBySideOp()) return;
    if (this.scrap < MEDKIT.COST) return;
    if (this.medkits >= MEDKIT.CAP) {
      this.showRadio(`MEDKIT STORE FULL (${MEDKIT.CAP})`);
      return;
    }
    this.scrap -= MEDKIT.COST;
    this.medkits++;
    SoundEngine.playUpgrade();
    this.notifyUI(true);
  }

  /** Why a medkit can't be used on this soldier right now (null = it can) */
  public medkitBlock(opId: number): string | null {
    const op = this.operators.find((o) => o.id === opId);
    if (!op || this.mission0) return 'ใช้ไม่ได้ตอนนี้';
    if (this.sideOp) {
      if (this.sideOp.kitsLeft <= 0) return 'medkit หมด';
      if (op.treating || this.operators.some((o) => o.treating?.patientId === op.id)) return 'กำลังทำแผล';
      return (op.hp ?? SIDE_OP_RULES.OP_HP) >= SIDE_OP_RULES.OP_HP ? 'เลือดเต็ม' : null;
    }
    if (!op.wounded) return 'ไม่บาดเจ็บ';
    if (this.phase !== 'PREP') return 'ทำได้ช่วงพักเท่านั้น';
    return this.medkits <= 0 ? 'ไม่มี medkit' : null;
  }

  /** The soldier a medkit does the most for: lowest health on a side op, anyone wounded at the FOB */
  public medkitPatient(): OperatorEntity | null {
    return (
      this.operators
        .filter((o) => !this.medkitBlock(o.id))
        .sort((a, b) => (a.hp ?? SIDE_OP_RULES.OP_HP) - (b.hp ?? SIDE_OP_RULES.OP_HP))[0] ?? null
    );
  }

  /** Side op: the soldier patches themselves up (no shooting meanwhile). FOB: a wounded one is fit again at once. */
  public useMedkit(opId = this.medkitPatient()?.id) {
    if (opId === undefined || this.medkitBlock(opId)) return false;
    const op = this.operators.find((o) => o.id === opId)!;
    this.medkits--;
    if (this.sideOp) {
      this.sideOp.kitsLeft--;
      op.treating = { patientId: op.id, left: MEDKIT.TIME, total: MEDKIT.TIME, heal: MEDKIT.HEAL, wait: 0, kit: true };
      SoundEngine.playClick(620);
    } else {
      op.wounded = false;
      SoundEngine.playUpgrade();
      this.showRadio(`${op.callsign.split(' ')[0]} PATCHED UP — BACK ON THE LINE`);
    }
    this.notifyUI(true);
    return true;
  }

  /** Side op, every tick: medics pick patients, treatment under way gives its health back bit by bit */
  private updateFirstAid(dt: number) {
    if (!this.sideOp || this.mission0) return;
    const max = SIDE_OP_RULES.OP_HP;
    for (const op of this.operators) {
      if (op.aidRest) op.aidRest = Math.max(0, op.aidRest - dt);
      if (!op.treating && (op.aidLeft ?? 0) > 0 && !op.aidRest) {
        const patient = this.operators
          .filter(
            (o) =>
              // starting out tired is not a wound: the bag stays shut until something hits them
              (o.hp ?? max) < (this.sideOp!.tired.includes(o.id) ? Math.min(MEDIC.BELOW_HP, TIRED.START_HP) : MEDIC.BELOW_HP) &&
              Math.hypot(o.x - op.x, o.z - op.z) <= MEDIC.RANGE &&
              !o.treating &&
              !this.operators.some((m) => m.treating?.patientId === o.id)
          )
          .sort((a, b) => (a.hp ?? max) - (b.hp ?? max))[0];
        if (patient) op.treating = { patientId: patient.id, left: MEDIC.TIME, total: MEDIC.TIME, heal: MEDIC.HEAL, wait: MEDIC.GIVE_UP, kit: false };
      }
      const t = op.treating;
      if (!t) continue;
      const patient = this.operators.find((o) => o.id === t.patientId);
      if (!patient) {
        op.treating = null;
        continue;
      }
      if (t.left === t.total && !t.kit) {
        if (Math.hypot(patient.x - op.x, patient.z - op.z) > MEDIC.REACH) {
          t.wait -= dt;
          if (t.wait <= 0) {
            op.treating = null;
            op.aidRest = MEDIC.REST;
          }
          continue;
        }
        op.aidLeft = (op.aidLeft ?? 1) - 1; // the bag is only opened once they get there
      }
      const step = Math.min(dt, t.left);
      patient.hp = Math.min(max, (patient.hp ?? max) + (t.heal * step) / t.total);
      t.left -= step;
      if (t.left <= 1e-6) {
        op.treating = null;
        if (!t.kit) op.aidRest = MEDIC.REST;
      }
    }
  }

  /** Why an operator can't retrain into a specialist yet (null = can) */
  public retrainBlock(opId: number, cls: SoldierClassId): string | null {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return 'ไม่พบทหาร';
    if (SPECIALIST_FROM[cls] !== op.unitClass) return `ต้องเป็น ${CLASSES[SPECIALIST_FROM[cls]!].name}`;
    if (this.wave < specialistUnlock(cls)) return this.unlockText(specialistUnlock(cls));
    const min = specialistMinLevel(cls);
    if (op.level < min) return `ต้องยศ ${RANKS[min - 1].code} (LV.${min}) ขึ้นไป`;
    if (this.scrap < SPECIALIST_RULES.RETRAIN_COST) return `ต้องใช้ ${SPECIALIST_RULES.RETRAIN_COST} SALVAGE`;
    if (this.phase !== 'PREP') return 'ทำได้ช่วงพักเท่านั้น';
    return null;
  }

  public retrainSpecialist(opId: number, cls: SoldierClassId) {
    if (this.retrainBlock(opId, cls)) return;
    const op = this.operators.find((o) => o.id === opId)!;
    this.scrap -= SPECIALIST_RULES.RETRAIN_COST;
    op.unitClass = cls;
    // bomb planters are nerfed to pistol / SMG: anything heavier goes back to storage
    if (cls === 'DEMO' && op.weapon && !DEMO_ALLOWED.includes(WEAPON_BY_ID[op.weapon.baseId]?.category)) {
      this.inventoryWeapons.push(op.weapon);
      op.weapon = null;
    }
    SoundEngine.playUpgrade(true);
    this.showRadio(`${op.callsign.split(' ')[0]} RETRAINED AS ${CLASSES[cls].name.toUpperCase()}`);
    this.repositionOperators();
    this.notifyUI(true);
  }

  public startTurretBuild(opId: number, turret: TurretId) {
    const op = this.operators.find((o) => o.id === opId);
    const def = TURRETS[turret];
    if (!op || op.unitClass !== 'ENGINEER' || op.build || this.phase !== 'PREP') return;
    const building = this.operators.filter((o) => o.build).length;
    if (this.turrets.length + building >= SPECIALIST_RULES.MAX_TURRETS) {
      this.showRadio(`TURRET PADS FULL (${SPECIALIST_RULES.MAX_TURRETS})`);
      return;
    }
    if (this.scrap < def.cost) return;
    this.scrap -= def.cost;
    const waves = Math.max(1, def.waves - (hasClassSkill(op, 'rapid_build') ? 1 : 0));
    op.build = { turret, wavesLeft: waves };
    SoundEngine.playUpgrade();
    this.showRadio(`${op.callsign.split(' ')[0]}: BUILDING ${def.name.toUpperCase()} — READY IN ${waves} DAY${waves > 1 ? 'S' : ''}`);
    this.notifyUI(true);
  }

  public dismantleTurret(id: number) {
    const t = this.turrets.find((x) => x.id === id);
    if (!t || this.phase !== 'PREP') return;
    this.turrets = this.turrets.filter((x) => x !== t);
    this.repositionOperators();
    this.scrap += Math.round(TURRETS[t.type].cost * 0.4);
    SoundEngine.playClick(560);
    this.notifyUI(true);
  }

  /** after each main wave: resupply, turret construction, field repairs, per-wave skill stacks */
  private onWaveClearedLogistics() {
    this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + AMMO.WAVE_RESUPPLY);
    this.dryWarned = false;
    for (const op of this.operators) {
      op.adrenaline = 0;
      if (hasClassSkill(op, 'field_repair')) this.baseHp = Math.min(this.baseMaxHp, this.baseHp + 60);
      if (op.unitClass !== 'ENGINEER' || !op.build) continue;
      op.build.wavesLeft--;
      if (op.build.wavesLeft > 0) continue;
      const used = new Set(this.turrets.map((t) => t.slot));
      const slot = TURRET_SLOTS_X.findIndex((_, i) => !used.has(i));
      if (slot >= 0) {
        this.turrets.push({
          id: this.fieldIdCounter++,
          type: op.build.turret,
          slot,
          x: TURRET_SLOTS_X[slot],
          z: TURRET_Z,
          yaw: Math.PI,
          cd: 0,
          targetId: null,
          flash: 1,
        });
        this.repositionOperators();
        this.showRadio(`${TURRETS[op.build.turret].name.toUpperCase()} ONLINE — BUILT BY ${op.callsign.split(' ')[0]}`);
      }
      op.build = null;
    }
  }

  private updateTurrets(dt: number) {
    if (this.sideOp || this.turrets.length === 0) return;
    const overclock = this.operators.some((o) => hasClassSkill(o, 'overclock')) ? 1.25 : 1;
    const core = this.shieldedCoreId();
    for (const t of this.turrets) {
      const def = TURRETS[t.type];
      t.flash += dt;
      t.cd -= dt;
      let target: EnemyEntity | null = null;
      let best = Infinity;
      for (const e of this.enemies) {
        if (e.rear || e.id === core) continue;
        const d = Math.hypot(e.x - t.x, e.z - t.z);
        if (this.unseenCold(e, d)) continue;
        if (d > def.range) continue;
        // heavy turrets prefer the big ones, the sentry takes whatever is closest
        const score = t.type === 'SENTRY' ? d : d - e.maxHp * 0.05;
        if (score < best && !this.sightBlocked(t.x, t.z, e.x, e.z)) {
          best = score;
          target = e;
        }
      }
      t.targetId = target ? target.id : null;
      if (!target) continue;
      const want = Math.atan2(target.x - t.x, target.z - t.z);
      let diff = want - t.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      t.yaw += diff * Math.min(1, dt * 8);
      if (t.cd > 0 || Math.abs(diff) > 0.25) continue;
      t.cd = 60 / (def.rpm * overclock);
      t.flash = 0;
      const dist = Math.hypot(target.x - t.x, target.z - t.z);
      const spread = t.type === 'SENTRY' ? 0.02 : 0.008;
      const yaw = want + (Math.random() - 0.5) * spread;
      const dirX = Math.sin(yaw);
      const dirZ = Math.cos(yaw);
      const speed = def.splash ? (t.type === 'ROCKET' ? 70 : 110) : 140;
      // the round leaves the model's muzzle, but never beyond a target that is already closer than that
      const m = def.muzzle;
      t.barrel = t.barrel === 1 ? -1 : 1;
      const fwd = Math.min(m.fwd, Math.max(0.3, dist - 0.8));
      const side = m.side * t.barrel;
      const mx = t.x + dirX * fwd + Math.cos(t.yaw) * side;
      const mz = t.z + dirZ * fwd - Math.sin(t.yaw) * side;
      this.thermalEvents.push({ type: 'muzzle', x: mx, y: m.y, z: mz, yaw, heavy: t.type !== 'SENTRY' });
      SoundEngine.playGunshot(t.type === 'SENTRY' ? 'LMG' : 'LAUNCHER', false, t.type === 'CANNON');
      this.projectiles.push({
        id: this.projIdCounter++,
        x: mx,
        y: m.y,
        z: mz,
        vx: dirX * speed,
        // down over the wall to chest height at the target
        vy: -((m.y - 1.1) * speed) / Math.max(4, dist),
        vz: dirZ * speed,
        dirX,
        dirZ,
        speed,
        traveled: 0,
        maxRange: def.range * 1.15,
        missDist: def.splash ? dist - fwd + 0.5 : def.range * 1.15,
        isIntentionalMiss: false,
        dmg: def.dmg,
        pen: def.pen,
        critChance: 0.05,
        ownerId: -1,
        isHeavyCaliber: t.type !== 'SENTRY',
        isSuppressed: false,
        isMachineGunner: t.type === 'SENTRY',
        hasVulnerabilityScan: false,
        tracerLen: t.type === 'ROCKET' ? 0.7 : t.type === 'CANNON' ? 2.4 : 1.6,
        tracerWidth: t.type === 'ROCKET' ? 1.7 : t.type === 'CANNON' ? 1.25 : 0.9,
        cat: def.splash ? 'LAUNCHER' : 'LMG',
        ammo: null,
        splash: def.splash || undefined,
      });
    }
  }

  public armMine(tier: MineTier) {
    SoundEngine.init();
    const key = `mine${tier}` as const;
    if (this.armedSupport === key) {
      this.armedSupport = null;
      this.notifyUI(true);
      return;
    }
    if (this.mineCap() === 0) {
      this.showRadio('ต้องมี BOMB PLANTER ในหมู่ก่อนถึงวางระเบิดได้');
      return;
    }
    if (this.mines.length >= this.mineCap()) {
      this.showRadio(`MINEFIELD FULL (${this.mineCap()}) — WAIT FOR ONE TO GO OFF`);
      return;
    }
    if (this.scrap < MINES[tier].cost) {
      this.showRadio(`INSUFFICIENT SALVAGE FOR ${MINES[tier].name} (${MINES[tier].cost})`);
      return;
    }
    this.armedSupport = key;
    this.showRadio(`${MINES[tier].name} READY — TAP THE FIELD TO PLANT`);
    this.notifyUI(true);
  }

  private plantMine(tier: MineTier, x: number, z: number) {
    this.armedSupport = null;
    if (this.sideOp) {
      this.showRadio('MINES STAY AT THE FOB — NO TIME TO DIG IN OUT HERE');
      return;
    }
    if (this.mines.length >= this.mineCap() || this.scrap < MINES[tier].cost) return;
    const hw = WAVE_CONFIG.CORRIDOR_HALF_W - 0.6;
    x = Math.max(-hw, Math.min(hw, x));
    // only out on the approach: not on top of the wire, not past the far end of the avenue
    z = Math.max(-WAVE_CONFIG.CORRIDOR_LENGTH * 0.6, Math.min(-4, z));
    this.scrap -= MINES[tier].cost;
    this.mines.push({ id: this.fieldIdCounter++, tier, x, z });
    SoundEngine.playClick(700);
    const demo = this.operators.find((o) => o.unitClass === 'DEMO');
    this.showRadio(`${demo?.callsign.split(' ')[0] ?? 'DEMO'}: ${MINES[tier].name} PLANTED (${this.mines.length}/${this.mineCap()})`);
    this.notifyUI(true);
  }

  private updateMines() {
    if (this.sideOp || this.mines.length === 0) return;
    const demos = this.operators.filter((o) => o.unitClass === 'DEMO');
    const shaped = demos.some((o) => hasClassSkill(o, 'shaped_charge')) ? 1.3 : 1;
    const chain = demos.some((o) => hasClassSkill(o, 'chain_reaction'));
    for (let m = this.mines.length - 1; m >= 0; m--) {
      const mine = this.mines[m];
      const def = MINES[mine.tier];
      const tripped = this.enemies.some((e) => Math.hypot(e.x - mine.x, e.z - mine.z) <= def.trigger + e.radius);
      if (!tripped) continue;
      this.mines.splice(m, 1);
      this.thermalEvents.push({
        type: 'explosion',
        x: mine.x,
        y: 0.4,
        z: mine.z,
        radius: def.radius,
        heavy: mine.tier >= 2,
        variant: mine.tier === 3 ? 'thermo' : mine.tier === 2 ? 'he' : 'cluster',
      });
      this.thermalEvents.push({ type: 'crater', x: mine.x, y: 0.02, z: mine.z, radius: def.radius * 0.5 });
      SoundEngine.playExplosion(mine.tier >= 2);
      for (const e of [...this.enemies]) {
        const d = Math.hypot(e.x - mine.x, e.z - mine.z);
        if (d > def.radius) continue;
        const falloff = 1 - (d / def.radius) * 0.55;
        const dmg = def.dmg * shaped * falloff * computeArmorFactor(e.armor, def.pen) * explosiveMult(e.type);
        this.damageEnemy(e, dmg, null, false, (e.x - mine.x) / (d || 1), (e.z - mine.z) / (d || 1), true);
        if (chain && e.hp > 0 && !e.isBoss) e.stunTimer = Math.max(e.stunTimer ?? 0, 1.5);
      }
      this.showRadio(`${def.name.toUpperCase()} DETONATED!`);
    }
  }

  /** the day report's line on what the district's rule and its own infected did today */
  private districtReport(): WaveDebrief['district'] {
    const op = this.campaign;
    if (!op || (!op.rule && !op.signature)) return null;
    const log = this.dayLog;
    const lines: string[] = [];
    if (op.rule === 'narrow') lines.push(`เฝ้าป้อม ${log.wall} นาย ฝูงเหลือ ${Math.round(log.horde * 100)}% ของปกติ`);
    else if (op.rule === 'civilians') lines.push('ไม่ได้ใช้ครก นาปาล์ม และ A-10');
    else if (op.rule === 'drums')
      lines.push(log.drums ? `ถังระเบิด ${log.drums} ถัง เก็บได้ ${log.drumKills} ตัว${log.drumFob ? ` · ฐานเสียหาย ${log.drumFob}` : ''}` : 'วันนี้ไม่มีถังระเบิด');
    else if (op.rule === 'flanks') lines.push('ฝูงส่วนใหญ่มาจากซอยข้าง');
    else if (op.rule === 'blackout') lines.push(this.night === 'BLACKOUT' ? 'แบตกล้องความร้อนหมดเร็ว' : 'วันบอส: ไฟไม่ดับ');
    else if (op.rule === 'jammed') lines.push(this.night === 'JAMMED' ? 'ใช้ได้แค่กล้อง CCTV' : 'วันบอส: สัญญาณไม่ถูกกวน');
    if (op.signature && log.signature) lines.push(`เก็บ${SHORT_TH[op.signature]}ได้ ${log.signature} ตัว`);
    return { title: op.rule ? DISTRICT_RULES[op.rule].th : null, lines };
  }

  private onWaveCompleted() {
    const district = this.districtReport(); // read before the night is cleared
    this.waveClearing = true; // shared-XP level-ups below must wait for the debrief
    this.phase = 'PREP';
    this.night = 'CLEAR';
    this.thermalBattery = 100;
    const clearSalvage = Math.round(WAVE_CONFIG.clearBonusSalvage(this.wave) * 0.7 * (1 + metaWaveBountyPct() / 100));
    this.scrap += clearSalvage;
    this.parts += 1; // §B6: +1 part on wave clear
    this.uavTimer = 0;

    // Ordnance resupply: every cleared wave drops 1-2 random grenades
    const types: GrenadeType[] = ['frag', 'flash', 'stun', 'flare', 'molotov'];
    const nDrop = Math.random() < 0.3 ? 2 : 1;
    const dropped: string[] = [];
    for (let i = 0; i < nDrop; i++) {
      const t = types[Math.floor(Math.random() * types.length)];
      if (this.grenades[t] >= this.grenadeCap()) continue; // locker full: the crate stays on the truck
      this.grenades[t]++;
      dropped.push(GRENADES[t].name);
    }
    this.onWaveClearedLogistics();

    // Recovered weapons: ONLY on clearing waves 5 and 10 — tiered, permanent (vault, across runs)
    const odds = TIER_DROP_ODDS[this.wave];
    this.lastTierDrop = null;
    if (odds && !this.campaign) {
      // the vault belongs to endless: a campaign finds its own guns
      const r = Math.random();
      const tier: 1 | 2 | 3 = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
      const pool = WEAPONS.filter((w) => !w.isEmplacement && w.id !== SAK_GUN && w.unlockWave <= this.wave + 6 && this.gunFree(w.id));
      const def = pool[Math.floor(Math.random() * pool.length)];
      const v = addToVault(def.id, tier, this.wave);
      this.inventoryWeapons.push({ ...this.createWeapon(def.id, 1), tier, vaultUid: v.uid });
      this.lastTierDrop = { baseId: def.id, tier };
      SoundEngine.playUpgrade(true);
    }

    const sharedXp = Math.round(this.waveTotalXp * RANK_RULES.SHARED_WAVE_XP_RATIO);
    const woundedThisWave = new Set(this.operators.filter((o) => o.wounded).map((o) => o.id));
    for (const op of this.operators) {
      if (sharedXp > 0) this.grantOperatorXp(op, sharedXp);
      if (op.weapon) {
        op.reloading = 0;
        const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
        op.ammo = st.mag;
        op.burstRemaining = st.burst;
      }
      op.acidDebuffTimer = 0;
      op.wounded = false; // sat out one wave: back on the line
    }
    for (const d of this.drums) d.fuse = null;
    this.sideOpUsedThisBreak = false;

    const drop = this.lastTierDrop;
    this.pendingDebrief = {
      wave: this.wave,
      day: this.dayLabel(),
      salvage: clearSalvage,
      parts: 1,
      sharedXp,
      grenades: dropped,
      tierDrop: drop,
      fobHpPct: Math.round((this.baseHp / Math.max(1, this.baseMaxHp)) * 100),
      districtSecured: !!(this.campaign && this.wave >= this.campaign.finalWave),
      district,
      rows: this.operators.map((op) => {
        const s = this.waveStartStats.get(op.id) ?? { kills: op.kills, xp: op.xp, level: op.level };
        return {
          operatorId: op.id,
          callsign: op.callsign,
          unitClass: op.unitClass,
          portraitSeed: op.portraitSeed,
          kills: Math.max(0, op.kills - s.kills),
          xp: Math.max(0, op.xp - s.xp),
          levelBefore: s.level,
          levelAfter: op.level,
          wounded: woundedThisWave.has(op.id),
        };
      }),
    };
    this.waveClearing = false;
    this.showRadio(
      drop
        ? `DAY ${this.dayLabel()} CLEARED! RECOVERED ${WEAPON_TIERS[drop.tier].code} ${WEAPON_TIERS[drop.tier].name} ${WEAPON_BY_ID[drop.baseId]?.name} — PERMANENT (VAULT)`
        : `DAY ${this.dayLabel()} CLEARED! +${clearSalvage} SALVAGE, +1 PARTS, +${sharedXp} XP, +${dropped.join(' / ')}`
    );
    if (this.campaign && this.wave >= this.campaign.finalWave) {
      // last wave of the district: it is ours (settled in advanceFrame once any airdrop is claimed)
      this.campaignWonPending = true;
      this.showRadio(`${this.campaign.name.toUpperCase()} — ${this.campaign.kind === 'defend' ? 'COUNTERATTACK REPELLED' : 'DISTRICT SECURED'}`);
      this.notifyUI(true);
      return;
    }
    this.wave++;
    this.resetDrums();
    this.saveGame('auto'); // checkpoint at every wave clear (PREP state is always consistent)
    this.notifyUI(true);
  }

  // ============================================================================
  // SIDE OPS — loot farming between waves, permanent KIA (see sideops.ts)
  // ============================================================================
  /** Why an op can't be launched right now (null = it can) */
  public sideOpBlock(id: SideOpId): string | null {
    const def = SIDE_OPS[id];
    if (this.phase !== 'PREP' || this.sideOp) return 'ช่วงพักระหว่างวันเท่านั้น';
    if (this.pendingAirdrop || this.pendingPromotionModal || this.pendingDebrief) return 'ปิดหน้าต่างที่ค้างอยู่ก่อน';
    if (this.campaignWonPending) return 'เขตนี้ยึดได้แล้ว';
    if (this.campaign) {
      // campaign: only this district's own missions, each once, and only when it is due (compulsory)
      const mission = this.campaignMissionFor(id);
      if (!mission) return this.campaign.kind === 'defend' ? 'ช่วงป้องกันเขตไม่มีภารกิจย่อย' : 'ไม่มีภารกิจนี้ในเขตนี้ (หรือทำไปแล้ว)';
      if (this.campaign.optional?.includes(mission)) {
        // the player's own choice, once the district has had what it asked for
        if (missionDue(this.campaign, this.wave)) return 'ทำภารกิจบังคับของเขตก่อน';
        if (mission === 'home' || mission === 'cache') {
          if (this.campaign.missions.length) return 'เปิดหลังทำภารกิจของเขตครบ';
        } else {
          if (this.wave <= this.campaign.firstWave) return 'เปิดหลังผ่านวันแรกของเขต';
          if (this.sideOpUsedThisBreak) return 'ช่วงพักนี้ออกภารกิจไปแล้ว ไปได้ในช่วงพักหน้า';
        }
      } else if (!missionDue(this.campaign, this.wave)) {
        const at = nextMissionWave(this.campaign);
        return at !== null ? `ภารกิจถัดไปเปิดในช่วงพักก่อนวันที่ ${at - this.campaign.firstWave + 1}` : 'ไม่มีภารกิจเหลือในเขตนี้';
      }
    } else {
      if (this.wave < def.unlockWave) return `ปลดล็อกหลังเคลียร์วันที่ ${def.unlockWave - 1}`;
      if (this.sideOpUsedThisBreak) return 'ช่วงพักนี้ออกภารกิจไปแล้ว (1 ครั้งต่อช่วงพัก)';
      if (id === 'salvage' && this.salvageRunsLeft <= 0) return `ใช้ครบ ${SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN} ครั้งในเกมนี้แล้ว`;
      if (id === 'blacksite' && !blackSiteReady()) return 'บุกได้วันละครั้งตามวันจริง (ไม่ใช่วันในเกม) กลับมาใหม่พรุ่งนี้';
    }
    if (!this.operators.some((o) => o.weapon && !o.wounded)) return 'ไม่มีทหารที่พร้อมรบ';
    if (!this.operators.some((o) => o.weapon && !o.wounded && !heavyLauncherOnly(o.weapon.baseId))) return 'launcher เข้า spec ops ได้แค่ M79: เปลี่ยนปืนก่อน';
    return null;
  }

  /** campaign: the district mission played on this side-op ruleset, if it is still open */
  public campaignMissionFor(id: SideOpId): ZoneMission | null {
    return [...(this.campaign?.missions ?? []), ...(this.campaign?.optional ?? [])].find((m) => missionInfo(m, this.campaign!.gun).base === id) ?? null;
  }

  /** endless: the next map of each op, rolled when the board first shows it */
  private opSeeds: Partial<Record<SideOpId, number>> = {};
  /** Map seed of an op: the district's own in the campaign, so a mission map belongs to its district */
  public sideOpSeed(id: SideOpId): number {
    if (this.campaign) return (this.campaign.mapSeed ^ ((ALL_SIDE_OPS.indexOf(id) + 1) * 0x9e3779b1)) >>> 0;
    return (this.opSeeds[id] ??= (Math.random() * 1e9) >>> 0);
  }

  /** what is different on this op tonight, for the board (null = nothing) */
  public sideOpConditions(id: SideOpId): MissionConditions | null {
    if (this.campaign) {
      const m = [...this.campaign.missions, ...this.campaign.missionsDone, ...(this.campaign.missionsFailed ?? []), ...(this.campaign.optional ?? []), ...(this.campaign.optionalDone ?? [])].find((x) => missionInfo(x, this.campaign!.gun).base === id);
      return (m && this.campaign.conditions?.[m]) ?? null;
    }
    if (!this.sideOpsRun) return null; // the first op of a run is played straight
    return rollConditions(id, (this.runSeed ^ Math.imul(this.wave * 8 + ALL_SIDE_OPS.indexOf(id), 0x85ebca6b)) >>> 0, [this.lastCondition]);
  }

  /** what an op started now meets on the way: the same after a reload, nothing on the first op of a run or campaign */
  private sideOpEvent(id: SideOpId, extra = false): EventId | null {
    const c = this.campaign ? getCampaign() : null;
    if (this.campaign) {
      const m = this.campaignMissionFor(id);
      // (the Hive's own mission has no chance in EVENT_RULES; every other compulsory one after the first district may)
      if (!c || !m || !this.campaign.conditions?.[m] || this.campaign.optional?.includes(m)) return null;
    } else if (!this.sideOpsRun) return null;
    const heard = c ? (c.pimCalls ?? 0) : this.pimCalls;
    // Endless tells no story, so nothing there has to be found out first
    const ban: EventId[] = pimCall(heard, c ? c.intelFound : 99) < 0 ? ['radio'] : [];
    // where nobody sees far as it is, a storm would hide everything
    const cond = this.sideOpConditions(id);
    if (cond && [cond.forced, extra ? cond.extra : null].some((q) => q === 'dark' || q === 'fog')) ban.push('storm');
    return rollEvent(id, this.eventSeed(id), c ? (c.eventsSeen ?? []) : this.eventsSeen, ban);
  }

  private eventSeed(id: SideOpId) {
    const at = this.wave * 8 + ALL_SIDE_OPS.indexOf(id);
    return ((this.campaign ? this.campaign.mapSeed : this.runSeed) ^ Math.imul(at, 0x27d4eb2d)) >>> 0;
  }

  private setUpEvent(id: EventId, op: SideOpId, arena: ArenaLayout, search: SearchState | null): EventState {
    const e = placeEvent(id, op, arena, this.eventSeed(op), search);
    if (id === 'radio') e.call = this.campaign ? (getCampaign()?.pimCalls ?? 0) : this.pimCalls;
    if (id === 'stray') {
      // somebody else's rifleman, about as far along as the squad
      const lv = Math.max(1, Math.round(this.operators.reduce((n, o) => n + o.level, 0) / this.operators.length));
      const seed = 9000 + Math.floor(e.luck * 1e5);
      const g = this.createOperator(9000, randomSoldierName(seed, [...this.operators, ...this.reserveOps].map((o) => o.callsign)), this.wave >= 9 ? 'H416' : 'M4', seed);
      g.guest = true;
      g.unitClass = 'RIFLEMAN';
      g.level = lv;
      g.hp = 20;
      g.x = e.x;
      g.z = e.z;
      g.yaw = e.yaw;
      g.noFire = true;
      e.guest = g;
    }
    return e;
  }

  /** `extra` = the player takes the second condition too, for better rewards */
  public startSideOp(id: SideOpId, teamIds: number[], extra = false) {
    if (this.sideOpBlock(id)) return false;
    const def = SIDE_OPS[id];
    const team = this.operators.filter((o) => teamIds.includes(o.id) && o.weapon && !o.wounded && !heavyLauncherOnly(o.weapon.baseId)).slice(0, def.maxTeam);
    if (!team.length) return false;
    SoundEngine.init();
    SoundEngine.playWaveStart();

    this.squadOrder = this.operators.map((o) => o.id);
    const tired = team.filter((o) => isTired(o, this.operators.length)).map((o) => o.id);
    this.reserveOps = this.operators.filter((o) => !team.includes(o));
    this.operators = team;
    for (const op of team) {
      op.hp = tired.includes(op.id) ? TIRED.START_HP : SIDE_OP_RULES.OP_HP;
      op.currentTargetId = null;
      op.secondWindUsed = false;
      op.treating = null;
      op.aidLeft = hasClassSkill(op, 'field_medic') ? MEDIC.CHARGES : 0;
      op.aidRest = 0;
    }
    this.dropStaleSelection();

    const mission = this.campaignMissionFor(id);
    const cond = this.sideOpConditions(id);
    const met = this.sideOpEvent(id, extra || isGunRun(id));
    const conditions: ConditionId[] = cond ? (extra || isGunRun(id) ? [cond.forced, cond.extra] : [cond.forced]) : [];
    if (cond && this.campaign) noteCondition(cond.forced);
    if (!this.campaign) {
      this.lastCondition = cond?.forced ?? null;
      this.sideOpsRun++;
      if (id === 'salvage') this.salvageRunsLeft--;
      if (id === 'blacksite') markBlackSiteUsed();
    }
    this.sideOpUsedThisBreak = true;
    this.lastSideOpResult = null;
    this.hpWaveBonus = sideOpHpBonus(id, this.wave);
    // the same map the mission board showed; endless rolls a new one for the next time
    const arena = opArena(id, this.sideOpSeed(id));
    // it looks like the district it lies in; endless is somewhere else every time
    const zone = this.campaign?.archetype;
    arena.theme = zone && zone !== 'lz' ? zone : MAP_THEMES[arena.seed % (MAP_THEMES.length - 1)];
    const search = placeFinds(arena, id);
    const event = met ? this.setUpEvent(met, id, arena, search) : null;
    this.avenueDrums = id === 'drums' ? this.drums : null;
    if (id === 'drums') this.drums = yardDrums(arena);
    delete this.opSeeds[id];
    this.carNav = buildCarNav(arena);
    this.droneView = null;
    this.tallBlocks = arena.blocks
      .filter((b) => b.h > 2.4 && (b.kind === 'bldg' || b.kind === 'wall' || b.kind === 'container' || b.kind === 'shed'))
      .map((b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, h: b.h }));
    this.sightWalls = arena.blocks
      .filter((b) => b.h > 2.4 && (b.y ?? 0) < 1 && (b.kind === 'bldg' || b.kind === 'wall' || b.kind === 'container' || b.kind === 'shed'))
      .map((b) => ({ x: b.x, z: b.z, hw: b.w / 2 - 0.1, hd: b.d / 2 - 0.1, cos: Math.cos(b.rot ?? 0), sin: Math.sin(b.rot ?? 0) }));
    const start = arena.route[0];
    this.fires = [];
    this.flares = [];
    this.sideOp = {
      id,
      timeLeft: null,
      convoyHp: id === 'convoy' ? SIDE_OP_RULES.CONVOY_HP : null,
      haul: [],
      kia: [],
      elapsed: 0,
      arena,
      progress: 0,
      civ: id === 'convoy' ? { x: start.x, z: start.z, yaw: Math.PI, speed: 0, stride: 0 } : null,
      boundGroup: 0,
      boundTimer: SIDE_OP_RULES.BOUND_TIME,
      mission,
      hazardLeft: this.campaign?.hazard ? CAMPAIGN_RULES.HAZARD_SECONDS[id] ?? null : null,
      tired,
      kitsLeft: Math.min(MEDKIT.PER_OP, this.medkits),
      stabilized: false,
      conditions,
      mags: conditions.includes('ammo') ? CONDITION_RULES.AMMO_MAGS * team.length : null,
      hunterDue: conditions.includes('hunted'),
      earned: 0,
      search,
      event,
    };
    this.repositionOperators();
    this.phase = 'COMBAT';
    this.night = conditions.includes('dark') ? 'BLACKOUT' : id === 'blacksite' || conditions.includes('fog') ? 'FOG' : 'CLEAR';
    if (conditions.includes('dark')) {
      // the lights are out from the first minute: night vision only, and flares to see further with
      this.thermalBattery = 0;
      this.grenades.flare = Math.max(this.grenades.flare, CONDITION_RULES.DARK_FLARES);
      this.cooldowns.flare = 0;
    }
    this.enemies = [];
    this.projectiles = [];
    this.acidGlobs = [];
    this.spawnQueue = buildSideOpQueue(id, this.wave);
    if (conditions.includes('frenzy')) this.spawnQueue = this.spawnQueue.map((q) => ({ ...q, type: frenzied(q.type) }));
    this.spawnElapsed = 0;
    const hz = this.sideOp.hazardLeft !== null && this.campaign?.hazard ? ` · ${HAZARDS[this.campaign.hazard].name}: EXFIL IN ${this.sideOp.hazardLeft}s` : '';
    this.showRadio(
      mission ? `${missionInfo(mission, this.campaign!.gun).name.toUpperCase()} // ${this.campaign!.name.toUpperCase()} — ${missionInfo(mission, this.campaign!.gun).th}${hz}` : `SIDE OP // ${def.name.toUpperCase()} — ${def.objective}`
    );
    this.notifyUI(true);
    return true;
  }

  /** Pull the team out: keep half the haul, no completion reward */
  public withdrawSideOp() {
    if (this.sideOp) this.finishSideOp('withdraw');
  }

  /** `from`: where it came from. `tears`: strong enough to tear a man apart */
  private hurtOperator(op: OperatorEntity, dmg: number, from?: { x: number; z: number }, tears = false) {
    if (!this.sideOp || !this.operators.includes(op)) return;
    if (this.mission0) {
      // No permadeath in Mission 0 tutorial
      op.hp = Math.max(25, (op.hp ?? SIDE_OP_RULES.OP_HP) - dmg);
      return;
    }
    op.hp = Math.max(0, (op.hp ?? SIDE_OP_RULES.OP_HP) - dmg);
    if (op.hp > 0 && op.hp < SIDE_OP_RULES.OP_HP * 0.3 && !op.secondWindUsed && hasClassSkill(op, 'second_wind')) {
      op.secondWindUsed = true;
      op.hp += 40;
      this.showRadio(`${op.callsign.split(' ')[0]}: SECOND WIND — STILL IN THE FIGHT!`);
    }
    if (op.hp > 0) return;
    const saver = this.sideOp.stabilized ? undefined : this.operators.find((o) => o !== op && hasClassSkill(o, 'stabilize'));
    if (saver) {
      this.sideOp.stabilized = true;
      op.hp = MEDIC.STABILIZE_HP;
      this.showRadio(`${saver.callsign.split(' ')[0]}: GOT ${op.callsign.split(' ')[0]} STABILIZED — STILL WITH US!`);
      return;
    }
    if (op.guest) {
      this.operators = this.operators.filter((o) => o !== op);
      this.thermalEvents.push({ type: 'corpse', x: op.x, y: 0.15, z: op.z, dirX: Math.sin(op.yaw), dirZ: Math.cos(op.yaw), operatorId: op.id, gib: tears });
      if (this.sideOp.event) this.sideOp.event.note = { text: `${shortName(op.callsign)} ทหารหน่วยอื่นที่ช่วยเรา ไม่รอด`, bad: true };
      this.showRadio(`MAN DOWN — ${op.callsign}, THE SOLDIER WE PICKED UP.`);
      this.dropStaleSelection();
      return;
    }
    // KIA — permanent. The weapon (and everything mounted on it) is lost with them, unless it is a named one.
    this.operators = this.operators.filter((o) => o !== op);
    const saved = recoverGun(op.weapon, op.callsign);
    if (saved) this.inventoryWeapons.push(saved);
    this.sideOp.kia.push(op.callsign);
    if (this.campaign) {
      (this.campaign.kia ??= []).push(op.id);
      markFallen(op.id);
    }
    // the body falls where it stood, or what is left of it (Tawan, 2026-12-29)
    const dx = from ? op.x - from.x : -Math.sin(op.yaw);
    const dz = from ? op.z - from.z : -Math.cos(op.yaw);
    const d = Math.hypot(dx, dz) || 1;
    this.thermalEvents.push(
      { type: 'blood', x: op.x, y: 1.3, z: op.z, dirX: dx / d, dirZ: dz / d, isCrit: true, power: 0.9 },
      { type: 'corpse', x: op.x, y: 0.15, z: op.z, dirX: dx / d, dirZ: dz / d, operatorId: op.id, gib: tears }
    );
    this.showRadio(`MAN DOWN — ${op.callsign} KIA. ${this.operators.length} REMAINING.`);
    this.dropStaleSelection();
  }

  // ------------------------------------------------------------------ Mission 0 (S5)
  public startMission0(): boolean {
    SoundEngine.init();
    this.resetGame();
    // everyone in Mission 0 carries a handgun and no army kit (Tawan): Thana left the army, the rest are police
    const thana = this.createOperator(0, 'ธนา', 'M9A4', 101);
    thana.unitClass = 'RIFLEMAN';
    thana.hp = SIDE_OP_RULES.OP_HP;
    thana.psxModel = MISSION0_MODELS.thana;
    if (thana.weapon) thana.weapon.mk = 2;
    this.operators = [thana];

    const arena = buildArena('mission0', 0);
    this.carNav = null; // Mission 0 has its own cars (chaseField)
    const start = arena.route[0];
    this.fires = [];
    // burning wrecks / rooftops: flames only (no damage), standing on the roof of the wreck
    for (const spot of mission0BurningSpots()) {
      this.addFire(spot.x, spot.z, spot.r, 1e6, 0, spot.y > 4 ? 'napalm' : 'molotov', spot.y);
    }
    this.flares = [];
    this.sideOp = {
      id: 'convoy',
      timeLeft: null,
      convoyHp: SIDE_OP_RULES.CONVOY_HP,
      haul: [],
      kia: [],
      elapsed: 0,
      arena,
      progress: 0,
      civ: { x: start.x, z: start.z, yaw: Math.PI, speed: 0, stride: 0 },
      boundGroup: 0,
      boundTimer: SIDE_OP_RULES.BOUND_TIME,
      mission: null,
      hazardLeft: null,
      tired: [],
      kitsLeft: 0,
      stabilized: false,
      conditions: [],
      mags: null,
      hunterDue: false,
      earned: 0,
      search: null,
      event: null,
    };
    // Sgt. Sak and the cop already hold the roadblock: visible from the start, they open fire once Thana gets there
    const posts = mission0Posts();
    const sak = this.createOperator(1, SAK_CALLSIGN, 'M9A4', 202);
    sak.unitClass = 'BREACHER';
    sak.hp = SIDE_OP_RULES.OP_HP;
    sak.psxModel = MISSION0_MODELS.sak;
    sak.m0Post = posts.sak;
    sak.x = posts.sak.x;
    sak.z = posts.sak.z;
    sak.yaw = 0;
    const cop = this.createOperator(2, randomSoldierName(303), 'M9A4', 303);
    cop.unitClass = 'RECRUIT';
    cop.hp = SIDE_OP_RULES.OP_HP;
    cop.psxModel = 'Character_17_Police';
    cop.m0Post = posts.cop;
    cop.x = posts.cop.x;
    cop.z = posts.cop.z;
    cop.yaw = 0;
    const policeNames = [cop.callsign];
    const extraCops = posts.extra.map((pt, i) => {
      const c = this.createOperator(3 + i, randomSoldierName(303, policeNames), 'M9A4', 304 + i);
      policeNames.push(c.callsign);
      c.unitClass = 'RECRUIT';
      c.hp = SIDE_OP_RULES.OP_HP;
      c.psxModel = pt.model;
      c.m0Post = { x: pt.x, z: pt.z };
      c.x = pt.x;
      c.z = pt.z;
      c.yaw = 0;
      return c;
    });
    this.m0Standby = [sak, cop, ...extraCops];
    this.chaseField(false); // build the way-round-the-cars grid now, not when the first infected appears
    this.mission0 = {
      stage: 'hospital_start',
      thermalToggled: false,
      sandbagsPlaced: false,
      copKia: false,
      copTimer: 0,
      hordeTimer: 0,
      hordeBlasts: 0,
      extractLeft: null,
      pendingBeat: 'hospital_start',
      waveNum: 0,
      copOpId: cop.id,
      drill: null,
      drilled: [],
      crashT: null,
    };
    this.phase = 'COMBAT';
    this.night = 'CLEAR';
    this.enemies = [];
    this.projectiles = [];
    this.acidGlobs = [];
    this.spawnQueue = [];
    this.spawnElapsed = 0;
    this.repositionOperators();
    this.showRadio('MISSION 0 // คืนแรกที่ลานจอดรถโรงพยาบาล');
    this.notifyUI(true);
    return true;
  }

  public ackMission0Beat() {
    const m = this.mission0;
    if (!m) return;
    m.pendingBeat = null;
    if (m.stage === 'done') {
      completeMission0(false);
      this.mission0 = null;
      this.sideOp = null;
      this.enemies = [];
      this.projectiles = [];
      this.acidGlobs = [];
      this.spawnQueue = [];
      this.phase = 'PREP';
      this.repositionOperators();
    }
    this.notifyUI(true);
  }

  public advanceMission0FromHospital() {
    const m = this.mission0;
    if (!m || m.stage !== 'hospital_start') return;
    m.stage = 'riverside_wave1';
    m.waveNum = 1;
    m.pendingBeat = 'riverside_escort';
    this.spawnElapsed = 0;
    this.spawnQueue = MISSION0_WAVES.wave1.map((q) => ({ ...q }));
    // Opening fuel explosion outside the hospital perimeter for dramatic shock & shake
    const rx = this.sideOp?.arena.route[0].x ?? 2000;
    SoundEngine.playExplosion(true);
    this.agcWhiteoutPulse = 0.55;
    // far off behind the hospital: heard and felt more than seen, nowhere near the people in the car park
    this.thermalEvents.push({ type: 'explosion', x: rx - 30, y: 9, z: 64, radius: 6.5, heavy: true });
    this.notifyUI(true);
  }

  public placeMission0Sandbags() {
    const m = this.mission0;
    const s = this.sideOp;
    if (!m || !s || m.stage !== 'intersection_prep') return;
    if (!m.sandbagsPlaced) {
      s.arena.blocks.push(...mission0SandbagBlocks());
      m.sandbagsPlaced = true;
    }
    m.stage = 'wave2_defense';
    m.waveNum = 2;
    m.copTimer = 3.5;
    this.spawnElapsed = 0;
    this.spawnQueue = MISSION0_WAVES.wave2.map((q) => ({ ...q }));
    this.showRadio('FOB SANDBAGS DEPLOYED — HOLD THE INTERSECTION!');
    this.notifyUI(true);
  }

  private updateMission0(dt: number) {
    const m = this.mission0!;
    const s = this.sideOp!;
    if (m.pendingBeat) return;
    s.elapsed += dt;
    // Tutorial protection: Dao cannot die in Mission 0
    if (s.convoyHp !== null) s.convoyHp = Math.max(SIDE_OP_RULES.CONVOY_HP * 0.25, s.convoyHp);
    for (const op of this.operators) op.hp = Math.max(30, op.hp ?? SIDE_OP_RULES.OP_HP);

    this.moveSideOpTeam(dt);

    if (m.stage === 'riverside_wave1') {
      const thana = this.operators[0];
      if (this.m0Standby.length && thana && Math.hypot(thana.x - (this.m0Standby[0].m0Post?.x ?? thana.x), thana.z - (this.m0Standby[0].m0Post?.z ?? thana.z)) < 13) {
        // Thana and Dao reach the police cars: the police turn to them and start shooting at what is chasing them
        for (const o of this.m0Standby) if (!o.throwing) o.yaw = Math.atan2(thana.x - o.x, thana.z - o.z);
        this.operators.push(...this.m0Standby);
        this.m0Standby = [];
        this.showRadio('SGT SAK: เปิดฉาก! ยิงคุ้มกันสองคนนั้น!');
        this.notifyUI(true);
      }
      if (s.progress >= MISSION0_INTERSECTION_ALONG - 0.8 && this.spawnQueue.length === 0 && this.enemies.length === 0) {
        if (this.m0Standby.length) {
          this.operators.push(...this.m0Standby);
          this.m0Standby = [];
        }
        m.stage = 'intersection_prep';
        m.pendingBeat = 'intersection_sak';
        this.notifyUI(true);
      }
      return;
    }

    if (m.stage === 'wave2_defense') {
      if (!m.copKia) {
        m.copTimer -= dt;
        if (m.copTimer <= 0) {
          m.copKia = true;
          const cop = this.operators.find((o) => o.id === m.copOpId);
          if (cop) {
            // a fuel tanker goes up far down the cross street. Nobody falls any more (Tawan, round 7): the cop
            // stays on his post and boards the Huey with the others
            SoundEngine.playExplosion(true);
            this.agcWhiteoutPulse = 0.5;
            this.thermalEvents.push({ type: 'explosion', x: cop.x + 44, y: 1.5, z: cop.z - 4, radius: 6, heavy: true });
          }
          m.copOpId = null;
          m.pendingBeat = 'wave2_cop_kia';
          this.notifyUI(true);
          return;
        }
      }
      if (m.copKia && this.spawnQueue.length === 0 && this.enemies.length === 0) {
        m.stage = 'wave3_miniboss';
        m.waveNum = 3;
        m.hordeTimer = 0;
        m.hordeBlasts = 0;
        m.pendingBeat = 'wave3_miniboss';
        this.spawnElapsed = 0;
        this.spawnQueue = MISSION0_WAVES.wave3.map((q) => ({ ...q }));
        SoundEngine.playExplosion(true);
        this.agcWhiteoutPulse = 0.85;
        this.thermalEvents.push({ type: 'explosion', x: s.arena.route[2].x - 46, y: 4, z: -30, radius: 7.0, heavy: true });
        this.notifyUI(true);
      }
      return;
    }

    if (m.stage === 'wave3_miniboss') {
      m.hordeTimer += dt;
      if (m.hordeBlasts === 0 && m.hordeTimer >= 3.2) {
        m.hordeBlasts = 1;
        SoundEngine.playExplosion(true);
        this.agcWhiteoutPulse = 0.7;
        this.thermalEvents.push({ type: 'explosion', x: s.arena.route[2].x + 40, y: 8, z: 18, radius: 6.5, heavy: true });
      }
      // Massive horde swarms while Bell Huey swoops in -> extract once held for 9s or cleared
      if (m.hordeTimer >= 9.0 || (this.spawnQueue.length === 0 && this.enemies.length === 0)) {
        m.stage = 'heli_extract';
        m.extractLeft = MISSION0_EXTRACT_SECONDS;
        this.showRadio('BELL HUEY ON STATION — BOARD AT THE LANDING PAD NOW!');
        this.notifyUI(true);
      }
      return;
    }

    if (m.stage === 'heli_extract') {
      const ex = s.arena.extraction;
      const inZone = !!ex && !!s.civ && Math.hypot(s.civ.x - ex.x, s.civ.z - ex.z) < 4.5;
      if (inZone && m.extractLeft !== null) {
        m.extractLeft = Math.max(0, m.extractLeft - dt);
        if (m.extractLeft <= 0) {
          // everyone is aboard: the cutscene runs live (see MISSION0_CRASH), the beat comes after it
          m.stage = 'done';
          m.crashT = 0;
          this.notifyUI(true);
        }
      }
      return;
    }

    if (m.stage === 'done' && m.crashT !== null && !m.pendingBeat) {
      const before = m.crashT;
      m.crashT += dt;
      const ex = s.arena.extraction ?? { x: s.arena.route[s.arena.route.length - 1].x, z: s.arena.route[s.arena.route.length - 1].z };
      const crossed = (t: number) => before < t && m.crashT! >= t;
      if (crossed(MISSION0_CRASH.burst)) {
        // the ground splits round the LZ: the Hive's tentacles come up (rubble and dust in mission0Decor, no blast)
        SoundEngine.playExplosion(false);
        this.agcWhiteoutPulse = 0.2;
      }
      if (crossed(MISSION0_CRASH.impact)) {
        SoundEngine.playExplosion(true);
        this.agcWhiteoutPulse = 0.95;
        this.thermalEvents.push({ type: 'explosion', x: ex.x + MISSION0_CRASH.wreck.dx, y: 1.5, z: ex.z + MISSION0_CRASH.wreck.dz, radius: 8.0, heavy: true });
        this.addFire(ex.x + MISSION0_CRASH.wreck.dx, ex.z + MISSION0_CRASH.wreck.dz, 2.6, 1e6, 0, 'napalm', 1.2);
      }
      if (m.crashT >= MISSION0_CRASH.beat) {
        m.pendingBeat = 'heli_crash';
        this.notifyUI(true);
      }
    }
  }

  /**
   * Mission 0 lessons: the fight stands still until the player has pointed Thana at a target (while he is on his
   * own, so it is plainly his shot) and thrown a grenade into the crowd at the roadblock. True = hold this step.
   */
  private mission0DrillHolds(): boolean {
    const m = this.mission0;
    const thana = this.operators[0];
    if (!m || !thana) return false;
    const near = this.enemies.map((e) => Math.hypot(e.x - thana.x, e.z - thana.z)).sort((a, b) => a - b);
    if (!m.drill) {
      const seen = () => this.enemies.some((e) => this.onCamera(e.x, e.z));
      if (m.stage === 'riverside_wave1' && this.m0Standby.length && !m.drilled.includes('aim') && near[0] < MISSION0_AIM_RANGE - 6 && seen()) m.drill = 'aim';
      else if ((m.stage === 'wave2_defense' || m.stage === 'wave3_miniboss') && m.copKia && !m.drilled.includes('grenade') && near[3] < 19 && seen()) {
        m.drill = 'grenade';
        this.grenades.frag = Math.max(1, this.grenades.frag);
      }
      if (!m.drill) return false;
      this.notifyUI(true);
    }
    if (!near.length) {
      this.mission0DrillDone(m.drill);
      return false;
    }
    if (m.drill === 'grenade') return true; // ends in throwGrenade
    // time runs only while a target is being pointed at; ends when Thana drops one
    return !(this.laserActive && this.enemies.some((e) => Math.hypot(e.x - this.laserWorldX, e.z - this.laserWorldZ) <= SUPPORTS.IR_DESIGNATOR.radius));
  }

  /** the infected the lesson may point at: the nearest few that Thana can reach */
  public mission0DrillTargets(): { x: number; z: number }[] {
    const thana = this.operators[0];
    if (!this.mission0?.drill || !thana) return [];
    const d = (e: EnemyEntity) => Math.hypot(e.x - thana.x, e.z - thana.z);
    return this.enemies.filter((e) => d(e) < MISSION0_AIM_RANGE).sort((x, y) => d(x) - d(y)).slice(0, 8);
  }

  private mission0DrillDone(d: Mission0Drill) {
    const m = this.mission0;
    if (!m) return;
    if (!m.drilled.includes(d)) m.drilled.push(d);
    if (m.drill === d) m.drill = null;
    this.notifyUI(true);
  }

  private mission0Snapshot(): Mission0View | null {
    const m = this.mission0;
    if (!m) return null;
    return {
      stage: m.stage,
      objectiveTh: MISSION0_STAGE_OBJECTIVE[m.stage],
      thermalToggled: m.thermalToggled,
      sandbagsPlaced: m.sandbagsPlaced,
      copKia: m.copKia,
      extractLeft: m.extractLeft,
      extractTotal: MISSION0_EXTRACT_SECONDS,
      pendingBeat: m.pendingBeat,
      waveNum: m.waveNum,
      drill: m.drill,
      crashT: m.crashT,
    };
  }

  /** the team at its finds: walk there, wait for quiet, ask, open, and at Sak's door hold */
  private updateSearch(dt: number): boolean {
    const s = this.sideOp!;
    const q = s.search!;
    const R = SEARCH_RULES;
    const spot = q.spots[q.at];
    q.timer += dt;
    const near = (r: number) => this.enemies.some((e) => this.nearestTeamDist(e.x, e.z) < r);
    if (q.stage === 'walk') {
      if (spot && s.progress >= spot.along - 0.05) this.searchStage('clear');
      else if (!spot && s.progress >= q.end - 0.1) {
        if (q.gun === false) {
          // walked past it: out with what there is
          this.finishSideOp('withdraw');
          return false;
        }
        if (q.hold === null) return true;
        this.searchStage('hold');
        this.showRadio(s.id === 'riot' ? 'AT THE TRUCK — HOLD WHILE IT IS UNLOADED!' : s.id === 'ward' ? 'AT THE DOOR — HOLD IT!' : 'AT THE HOUSE — HOLD THE STREET WHILE IT IS SEARCHED!');
      }
    } else if (q.stage === 'clear') {
      if (q.timer < 0.7 || (near(R.CLEAR) && q.timer < R.CLEAR_WAIT)) return false;
      this.searchStage('ask');
      if (this.autoSearch) this.chooseSearch(this.autoSearch(spot));
    } else if (q.stage === 'open') {
      const op = this.operators.find((o) => o.id === q.opener);
      if (!op) {
        // whoever had their hands in it is down: once it is quiet, somebody else may try
        this.searchStage('clear');
        return false;
      }
      if (Math.hypot(op.x - spot.stand.x, op.z - spot.stand.z) > 1.2 && q.timer < 6) return false;
      q.work += dt;
      if (q.work >= FINDS[spot.kind].secs) this.openSpot(op, spot);
    } else if (q.stage === 'hold') {
      if (spot && !this.operators.some((o) => o.id === q.opener)) {
        // the one on the stairs is down: somebody else has to go
        this.searchStage('clear');
        return false;
      }
      const was = q.hold!;
      q.hold = Math.max(0, was - dt);
      if (s.id === 'riot') {
        const crate = opHold('riot') / TRUCK_CRATES;
        const n = TRUCK_CRATES - Math.ceil(q.hold / crate);
        if (n < TRUCK_CRATES && n > TRUCK_CRATES - Math.ceil(was / crate)) this.unloadCrate(n);
      }
      if (q.hold <= 0) return true;
    }
    return false;
  }

  /** another crate off the riot truck; the last one is the gun's */
  private unloadCrate(n: number) {
    const s = this.sideOp!;
    const q = s.search!;
    const mags = 4;
    if (s.mags !== null) s.mags += mags;
    else q.found.mags += mags;
    q.found.salvage += 25 + this.wave * 3;
    q.last = { seq: (q.last?.seq ?? 0) + 1, text: `ลังที่ ${n} จาก ${TRUCK_CRATES}: ${mags} แม็ก`, bad: false };
    SoundEngine.playUpgrade();
    this.notifyUI(true);
  }

  private searchStage(stage: SearchState['stage']) {
    const q = this.sideOp!.search!;
    q.stage = stage;
    q.timer = 0;
    q.work = 0;
    if (stage !== 'open') q.opener = null;
    this.notifyUI(true);
  }

  /** the player's answer at a find: this soldier opens it, or null = leave it and walk on */
  public chooseSearch(opId: number | null) {
    const q = this.sideOp?.search;
    if (!q || q.stage !== 'ask') return;
    const spot = q.spots[q.at];
    // somebody has to: whoever is in the best shape
    const best = FINDS[spot.kind].must ? [...this.operators].sort((a, b) => (b.hp ?? 0) - (a.hp ?? 0))[0] : null;
    const op = (opId === null ? null : this.operators.find((o) => o.id === opId)) ?? best;
    if (!op) {
      q.spots[q.at].state = 'skipped';
      q.at++;
      this.searchStage('walk');
      return;
    }
    this.searchStage(spot.kind === 'stairs' ? 'hold' : 'open');
    if (spot.kind === 'stairs') this.showRadio('ONE MAN UP TO THE ROOF — HOLD THE ENTRANCE!');
    q.opener = op.id;
    op.treating = null;
    this.notifyUI(true);
  }

  private openSpot(op: OperatorEntity, spot: SearchSpot) {
    const s = this.sideOp!;
    const q = s.search!;
    const r = openFind(spot.kind, this.wave, q.noise);
    if (spot.gun) Object.assign(r, nothingFound());
    else if (spot.note === 'medical') Object.assign(r, nothingFound(), { medkits: 1 });
    spot.state = 'done';
    q.noise += FINDS[spot.kind].noise;
    for (const k of ['salvage', 'parts', 'mags', 'medkits'] as const) q.found[k] += r[k];
    if (s.mags !== null && r.mags) {
      // short of magazines tonight: what is found goes straight into the pouches
      s.mags += r.mags;
      q.found.mags -= r.mags;
    }
    const pool = r.tier ? ATTACHMENTS.filter((a) => a.tier === r.tier && !this.inventoryAttachments.some((i) => i.baseId === a.id)) : [];
    const att = pool[Math.floor(Math.random() * pool.length)];
    if (att) {
      s.haul.push({ attachmentId: att.id, tier: att.tier });
      this.lootFeed = [{ id: ++this.lootSeq, attachmentId: att.id, tier: att.tier, source: FINDS[spot.kind].th, at: performance.now() }, ...this.lootFeed].slice(0, 5);
    }
    const got = [spot.gun && 'เจอปืนแล้ว', att?.name, foundText(r)].filter(Boolean).join(', ') || 'ไม่มีอะไรเหลือแล้ว';
    let bad = '';
    if (r.trouble === 'bite') {
      // it was in there all along
      this.spawnEnemy('SHAM', spot.stand.x, spot.stand.z - 0.9);
      const e = this.enemies[this.enemies.length - 1];
      e.route = [];
      e.vx = e.vz = 0;
      this.agcWhiteoutPulse = 0.25;
      const name = shortName(op.callsign);
      this.hurtOperator(op, SEARCH_RULES.BITE);
      bad = this.operators.includes(op) ? `${name}ถูกกัดจากในตู้` : `${name}ไม่รอด`;
    } else if (r.trouble === 'pack') {
      const from = this.spawnElapsed + 0.8;
      for (let i = 0; i < r.pack; i++) this.spawnQueue.push({ type: Math.random() < 0.3 && this.wave >= 2 ? 'RUN' : 'SHAM', delay: from + i * 0.45 });
      this.spawnQueue.sort((a, b) => a.delay - b.delay);
      bad = 'เสียงดังไปทั้งซอย ฝูงกำลังมา';
      this.showRadio('NOISE CARRIES — PACK INBOUND!');
    }
    q.last = { seq: (q.last?.seq ?? 0) + 1, text: bad ? `${got} · ${bad}` : got, bad: !!bad };
    if (r.trouble === 'none') SoundEngine.playUpgrade();
    q.at++;
    if (spot.gun) {
      // that is what they came for: out by the shortest way
      q.gun = true;
      for (const p of q.spots.slice(q.at)) p.state = 'skipped';
      q.at = q.spots.length;
      q.end = Math.min(q.end, s.progress + 20);
      this.showRadio('GOT IT — MOVE OUT!');
    }
    this.searchStage('walk');
  }

  private eventStage(stage: EventState['stage'], secs = 0) {
    const e = this.sideOp!.event!;
    e.stage = stage;
    e.timer = 0;
    e.left = e.total = secs;
    e.worker = null;
    this.notifyUI(true);
  }

  /** the thing on the way: halt, wait for quiet, ask, and play out the answer. True = the team is busy with it */
  private updateEvent(dt: number): boolean {
    const s = this.sideOp!;
    const e = s.event!;
    const R = EVENT_RULES;
    e.timer += dt;
    if (e.id === 'storm') {
      if (e.stage === 'wait' && (s.arena.routeLen > 0 ? s.progress >= e.at - 0.05 : s.elapsed >= e.at)) {
        this.eventStage('storm', R.STORM_SECS);
        this.lightning();
      } else if (e.stage === 'storm') {
        e.left = Math.max(0, e.left - dt);
        // lightning now and then, never in quick succession
        if (e.left > R.STORM_FALL && (this.boltIn -= dt) <= 0) this.lightning();
        if (e.left <= 0) {
          e.note = { text: 'พายุผ่านไปแล้ว', bad: false };
          this.eventStage('done');
        }
      }
      return false;
    }
    if (e.stage === 'wait') {
      if (s.search && s.search.stage !== 'walk') return false;
      if (s.arena.routeLen > 0 ? s.progress < e.at - 0.05 : s.elapsed < e.at) return false;
      this.eventStage('clear');
    } else if (e.stage === 'clear') {
      const near = this.enemies.some((q) => this.nearestTeamDist(q.x, q.z) < R.CLEAR);
      if (e.timer < 0.7 || (near && e.timer < R.CLEAR_WAIT)) return true;
      this.eventStage('ask');
      if (this.autoEvent) this.chooseEvent(this.autoEvent(e));
    } else if (e.stage === 'work') {
      // the healthiest one does it; if they go down, the next
      let op = this.operators.find((o) => o.id === e.worker);
      if (!op) {
        op = [...this.operators].sort((a, b) => (b.hp ?? 0) - (a.hp ?? 0))[0];
        e.worker = op.id;
        op.treating = null;
        e.timer = 0;
      }
      if (Math.hypot(op.x - e.stand.x, op.z - e.stand.z) > 1.2 && e.timer < 8) return true;
      e.left -= dt;
      if (e.left <= 0) this.eventWorked();
    } else if (e.stage === 'hold') {
      e.left -= dt;
      if (e.left <= 0) this.eventHeld();
    } else if (e.follow && !e.follow.gone) this.updateFollower(dt);
    return eventHalts(e);
  }

  /** seconds to the next lightning */
  private boltIn = 0;
  private lightning() {
    this.boltIn = 11 + Math.random() * 7;
    this.agcWhiteoutPulse = Math.max(this.agcWhiteoutPulse, 0.3);
    SoundEngine.playThunder(0.4 + Math.random() * 1.2);
  }

  /** the player's answer */
  public chooseEvent(go: boolean) {
    const s = this.sideOp;
    const e = s?.event;
    if (!s || !e || e.stage !== 'ask') return;
    const R = EVENT_RULES;
    if (go && e.id === 'stray' && s.kitsLeft <= 0) go = false;
    if (!go) {
      this.eventStage('passed');
      return;
    }
    if (e.id === 'knock' || e.id === 'radio') {
      const secs = e.id === 'knock' ? R.KNOCK_HOLD : R.RADIO_HOLD;
      this.eventStage('hold', secs);
      // somebody always comes to look, even when the op has nobody left to send
      const due = this.spawnQueue.filter((q) => q.delay < this.spawnElapsed + secs).length;
      const more = Math.max(0, holdPack(this.wave) - due);
      this.callPack(more, (secs * 0.6) / Math.max(1, more));
      return;
    }
    if (e.id === 'bitten') {
      e.follow = { x: e.x, z: e.z, yaw: e.yaw, speed: 0, stride: 0, gone: false };
      this.eventStage('done', R.BITTEN_WALK);
      return;
    }
    if (e.id === 'stray') {
      s.kitsLeft--;
      this.medkits--;
    }
    this.eventStage('work', e.id === 'ambulance' ? R.AMBULANCE_WORK : e.id === 'stray' ? R.STRAY_WORK : R.ARMOURY_WORK);
  }

  /** Dr. Pim has said what she had to say */
  public closeEventTalk() {
    if (this.sideOp?.event?.stage === 'tell') this.eventStage('done');
  }

  /** `n` more infected on their way, `gap` seconds apart; `instead` = whoever was coming next hangs back meanwhile */
  private callPack(n: number, gap: number, instead = false) {
    if (instead) for (const q of this.spawnQueue) q.delay += n * gap;
    for (let i = 0; i < n; i++) this.spawnQueue.push({ type: packType(this.wave, Math.random()), delay: this.spawnElapsed + 0.8 + i * gap });
    this.spawnQueue.sort((a, b) => a.delay - b.delay);
  }

  /** the hands-on ones are finished */
  private eventWorked() {
    const s = this.sideOp!;
    const e = s.event!;
    const R = EVENT_RULES;
    if (e.id === 'ambulance') {
      const n = Math.max(0, Math.min(R.AMBULANCE_KITS, MEDKIT.CAP - this.medkits));
      this.medkits += n;
      s.kitsLeft += n;
      this.callPack(alarmPack(this.wave), 0.8, true);
      e.note = { text: n ? `ได้ชุดปฐมพยาบาล ${n} ชุดจากรถพยาบาล` : 'ชุดปฐมพยาบาลเต็มคลังอยู่แล้ว', bad: false };
      this.showRadio('CAR ALARM — PACK INBOUND!');
    } else if (e.id === 'armoury') {
      const mags = armouryMags(this.wave);
      if (s.mags !== null) s.mags += mags;
      else this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + mags);
      this.grenades.frag += R.ARMOURY_FRAGS;
      const n = armouryRiots(this.wave);
      for (let i = 0; i < n; i++) {
        // out of the back door, round both sides of the box
        const side = i % 2 ? -1 : 1;
        const c = this.carNav?.grid.nearestOpen(e.x + Math.cos(e.yaw) * side * (2 + i * 0.5), e.z - Math.sin(e.yaw) * side * (2 + i * 0.5)) ?? -1;
        this.spawnEnemy('RIOT', c < 0 ? e.x : this.carNav!.grid.cellX(c), c < 0 ? e.z : this.carNav!.grid.cellZ(c));
        const q = this.enemies[this.enemies.length - 1];
        q.hp = q.maxHp = Math.round(q.maxHp * R.RIOT_HP);
        q.route = [];
        q.vx = q.vz = 0;
      }
      e.note = { text: `ได้ ${mags} แม็ก และระเบิด ${R.ARMOURY_FRAGS} ลูกจากป้อมตำรวจ`, bad: false };
      this.showRadio('RIOT OFFICERS INSIDE — THEY ARE UP!');
    } else if (e.id === 'stray' && e.guest) {
      const g = e.guest;
      g.hp = R.STRAY_HP;
      g.noFire = false;
      const st = computeEffectiveWeaponStats(g.weapon!, g, this.doctrines, false);
      g.ammo = st.mag;
      g.burstRemaining = st.burst;
      e.guest = null;
      this.operators = [...this.operators, g];
      e.note = { text: `${shortName(g.callsign)} จากหน่วยอื่นช่วยยิงจนจบ แล้วกลับหน่วยของเขา`, bad: false };
      this.showRadio(`${shortName(g.callsign)} IS BACK ON HIS FEET — FIGHTING WITH US.`);
    }
    SoundEngine.playUpgrade();
    this.eventStage('done');
  }

  /** the spot was held long enough */
  private eventHeld() {
    const e = this.sideOp!.event!;
    if (e.id === 'radio') {
      e.note = { text: 'รับสัญญาณของหมอพิมได้', bad: false };
      this.eventStage('tell');
      if (this.autoEvent) this.closeEventTalk();
      return;
    }
    const soldier = e.luck < EVENT_RULES.KNOCK_SOLDIER && this.operators.filter((o) => !o.guest).length + this.reserveOps.length < this.squadCap();
    if (soldier) e.loot.soldier = true;
    else e.loot.salvage += knockSalvage(this.wave);
    e.note = { text: soldier ? 'คนที่ติดอยู่ในตึกเป็นทหาร เขาขอเข้าหน่วยเรา' : `คนในตึกออกมาได้ และยกของที่ซ่อนไว้ให้ +${knockSalvage(this.wave)} Salvage`, bad: false };
    e.follow = { x: e.stand.x, z: e.stand.z, yaw: e.yaw, speed: 0, stride: 0, gone: false };
    SoundEngine.playUpgrade();
    this.eventStage('done');
  }

  /** somebody walks along behind the team; with the bitten man it is a question of time */
  private updateFollower(dt: number) {
    const s = this.sideOp!;
    const e = s.event!;
    const f = e.follow!;
    const team = this.operators.filter((o) => !o.guest);
    const a = s.arena.routeLen > 0 ? pointAlong(s.arena.route, Math.max(0, s.progress - (s.civ ? 1.6 : 0))) : s.arena.route[0];
    const goal = isAlley(s.id) ? clampToWalk(s.arena.walk, a.x + 0.7, a.z + 2.2, 0.5) : { x: a.x + (s.civ ? 0.9 : 0), z: a.z };
    const dx = goal.x - f.x;
    const dz = goal.z - f.z;
    const d = Math.hypot(dx, dz);
    f.speed += ((d < 0.15 ? 0 : Math.min(2.3, d * 2)) - f.speed) * (1 - Math.exp(-6 * dt));
    const step = Math.min(d, f.speed * dt);
    if (step > 0 && d > 0) {
      f.x += (dx / d) * step;
      f.z += (dz / d) * step;
      f.stride += step * 3.4;
      if (f.speed > 0.25) f.yaw = turnToward(f.yaw, Math.atan2(dx, dz), 3.2 * dt);
    }
    if (e.id !== 'bitten' || e.left <= 0) return;
    e.left -= dt;
    if (e.left > 0) return;
    this.settleBitten();
    if (!e.loot.intel && !e.loot.salvage) {
      // he turns where he stands, right among them
      f.gone = true;
      this.spawnEnemy(this.wave >= 4 ? 'RUN' : 'SHAM', f.x, f.z);
      const q = this.enemies[this.enemies.length - 1];
      q.route = [];
      q.vx = q.vz = 0;
      const near = [...team].sort((m, n) => Math.hypot(m.x - f.x, m.z - f.z) - Math.hypot(n.x - f.x, n.z - f.z))[0];
      if (near) {
        this.hurtOperator(near, Math.min(EVENT_RULES.BITTEN_HIT, Math.max(0, (near.hp ?? 100) - 1)), f);
        e.note = { text: `พลเรือนที่ถูกกัดกลายร่างกลางทีม ${shortName(near.callsign)}โดนก่อนใคร`, bad: true };
      }
      this.agcWhiteoutPulse = 0.25;
      this.showRadio('HE TURNED — INSIDE THE TEAM!');
    } else SoundEngine.playUpgrade();
    this.notifyUI(true);
  }

  /** whether the bitten man got to tell what he saw */
  private settleBitten() {
    const e = this.sideOp!.event!;
    if (e.luck >= EVENT_RULES.BITTEN_HOLDS) return;
    if (this.campaign) {
      e.loot.intel = true;
      e.note = { text: 'เขาชี้ทางที่พวกมันใช้ให้เราก่อนหมดแรง', bad: false };
    } else {
      e.loot.salvage += tipSalvage(this.wave);
      e.note = { text: `เขาบอกที่ซ่อนของให้ก่อนหมดแรง +${tipSalvage(this.wave)} Salvage`, bad: false };
    }
  }

  private updateSideOp(dt: number) {
    const s = this.sideOp!;
    if (this.mission0) {
      this.updateMission0(dt);
      return;
    }
    s.elapsed += dt;
    if (!this.operators.some((o) => !o.guest)) return this.finishSideOp('wiped');
    if (s.convoyHp !== null && s.convoyHp <= 0) return this.finishSideOp('failed');
    if (s.hazardLeft !== null && !eventHalts(s.event)) {
      // flood / fire: out by the time it closes in, or the team is forced out and the haul is lost
      s.hazardLeft = Math.max(0, s.hazardLeft - dt);
      if (s.hazardLeft <= 0) return this.finishSideOp('failed');
    }
    if (s.hunterDue && s.elapsed >= CONDITION_RULES.HUNTER_AFTER) s.hunterDue = !this.spawnHunter();
    this.moveSideOpTeam(dt);
    if (s.event && this.updateEvent(dt)) return;
    if (s.civ) {
      // escort ends at the pickup point, whatever is still chasing
      const ex = s.arena.extraction;
      if (ex && Math.hypot(s.civ.x - ex.x, s.civ.z - ex.z) < 2.5) return this.finishSideOp('success');
      return;
    }
    if (s.search) {
      if (this.updateSearch(dt)) this.finishSideOp('success');
      return;
    }
    if (s.timeLeft !== null) {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      if (s.timeLeft <= 0) return this.finishSideOp('success');
    } else if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
      return this.finishSideOp('success');
    }
  }

  private finishSideOp(outcome: SideOpResult['outcome']) {
    const s = this.sideOp!;
    const def = SIDE_OPS[s.id];
    const met = s.event && s.event.stage !== 'wait' && s.event.stage !== 'clear' && s.event.stage !== 'ask' ? s.event : null;
    const guest = this.operators.some((o) => o.guest);
    this.operators = this.operators.filter((o) => !o.guest);
    // (the wounded soldier who joined on the way is not one of ours: never tired)
    const went = new Set(this.operators.map((o) => o.id));
    let gained: { attachmentId: string; tier: AttachmentTier }[] = [];
    let salvage = 0;
    let vaultWeapon: SideOpResult['vaultWeapon'] = null;
    // conditions pay on success: more of the Salvage earned out there, and more commander XP
    const bonus = outcome === 'success' ? conditionBonus(s.conditions.length) : 0;
    let bonusSalvage = 0;

    if (outcome === 'success') {
      gained = [...s.haul];
      salvage = sideOpSalvage(s.id, this.wave);
      bonusSalvage = Math.round((s.earned + salvage) * bonus);
      salvage += bonusSalvage;
      if (s.id === 'convoy') this.rollLauncher(0.1, 'CONVOY');
      if (s.mission === 'recon') {
        // what the team before us carried, and the campaign's one prototype
        if (!this.ownsGun('CG84')) this.gainGun(this.createWeapon('CG84', 1), 'ภารกิจเจาะรัง');
        gained.push({ attachmentId: 'xm157', tier: 'proto' });
      } else if (s.id === 'blacksite' && Math.random() < 0.35) {
        const tier: 1 | 2 | 3 = Math.random() < 0.6 ? 2 : 3;
        const pool = WEAPONS.filter((w) => !w.isEmplacement && w.id !== SAK_GUN && w.unlockWave <= this.wave + 8 && this.gunFree(w.id));
        const wdef = pool[Math.floor(Math.random() * pool.length)];
        const v = addToVault(wdef.id, tier, this.wave);
        this.inventoryWeapons.push({ ...this.createWeapon(wdef.id, 1), tier, vaultUid: v.uid });
        vaultWeapon = { baseId: wdef.id, tier };
      }
    } else if (outcome === 'withdraw') {
      // keep the better half
      const order: AttachmentTier[] = ['basic', 'tactical', 'spec', 'elite', 'proto'];
      gained = [...s.haul].sort((a, b) => order.indexOf(b.tier) - order.indexOf(a.tier)).slice(0, Math.floor(s.haul.length / 2));
    }
    // what was found on the way: all of it, or half when the team pulled out
    const kept = nothingFound();
    if (s.search && (outcome === 'success' || outcome === 'withdraw')) {
      const share = outcome === 'success' ? 1 : SEARCH_RULES.WITHDRAW_KEEP;
      for (const k of ['salvage', 'parts', 'mags', 'medkits'] as const) kept[k] = Math.floor(s.search.found[k] * share);
      salvage += kept.salvage;
      this.parts += kept.parts;
      this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + kept.mags);
      this.medkits = Math.min(MEDKIT.CAP, this.medkits + kept.medkits);
    }
    // what came of the event: whoever it was gets back with the team, or not at all
    const home = outcome === 'success' || outcome === 'withdraw';
    if (met && home) {
      if (met.id === 'bitten' && met.follow && met.left > 0) this.settleBitten(); // back before it was decided
      salvage += met.loot.salvage;
      if (met.loot.intel && this.campaign) this.campaign.countMult *= EVENT_RULES.INTEL_COUNT;
    }
    for (const g of gained) this.inventoryAttachments.push(this.createAttachment(g.attachmentId));
    this.scrap += salvage;

    // campaign district mission: its own reward + commander XP
    let campaignNote = '';
    const rewards: string[] = [];
    const hazardOut = outcome === 'failed' && s.hazardLeft !== null && s.hazardLeft <= 0 && this.campaign?.hazard;
    if (kept.parts || kept.mags || kept.medkits) rewards.push(`ค้นเจอ ${foundText({ ...kept, salvage: 0 })}`);
    if (this.campaign && s.mission && this.campaign.optional?.includes(s.mission)) {
      // the player's own choice: played once, nothing is lost with it but what it would have brought
      const op = this.campaign;
      op.optional = op.optional!.filter((m) => m !== s.mission);
      (op.optionalDone ??= []).push(s.mission);
      if (s.mission === 'home') {
        if (outcome === 'success') {
          this.gainGun(this.createWeapon(SAK_GUN, 1), 'บ้านของจ่าศักดิ์');
          rewards.push('ได้ลูกโม่ของจ่าศักดิ์');
          const promo = recordMission(op.zoneId, 'home', bonus);
          rewards.push(`+${missionXp('home', bonus)} XP ยศผู้บัญชาการ`);
          if (promo.length) campaignNote = promo[0];
          noteHome();
        } else {
          rewards.push(MISSION_FAIL.home);
          recordMissionFailed(op.zoneId, 'home');
        }
      } else if (s.mission === 'cache' && op.gun) {
        if (outcome === 'success') {
          this.gainGun(this.createWeapon(op.gun, 1), GUN_MISSIONS[op.gun].place);
          rewards.push(`ได้ ${WEAPON_BY_ID[op.gun].name}`);
          const promo = recordMission(op.zoneId, 'cache', bonus);
          rewards.push(`+${missionXp('cache', bonus)} XP ยศผู้บัญชาการ`);
          if (promo.length) campaignNote = promo[0];
          noteGunMission(op.gun);
        } else {
          if (s.search?.gun === false && outcome === 'withdraw') rewards.push('ออกมาโดยไม่ได้ปืน');
          rewards.push(MISSION_FAIL.cache);
          recordMissionFailed(op.zoneId, 'cache');
        }
      }
    } else if (this.campaign && s.mission && outcome === 'success') {
      const op = this.campaign;
      op.missions = op.missions.filter((m) => m !== s.mission);
      op.missionsDone.push(s.mission);
      if (s.mission === 'rescue') {
        const before = new Set([...this.operators, ...this.reserveOps].map((o) => o.id));
        campaignNote = this.addCampaignRecruit();
        const recruit = this.operators.find((o) => !before.has(o.id));
        rewards.push(recruit ? `ทหารใหม่เข้าหน่วย: ${shortName(recruit.callsign)}` : 'ทีมเต็มแล้ว ได้ +200 Salvage แทน');
      }
      else if (s.mission === 'intel') {
        // this.wave is the next wave to deploy: always leave at least that one
        const cut = op.finalWave > this.wave;
        if (cut) op.finalWave--;
        // played right before the boss there is no day left to skip: the way in thins out the boss day instead
        else op.bossCountMult = (op.bossCountMult ?? 1) * CAMPAIGN_RULES.LATE_INTEL_BOSS_MULT;
        op.weakPoint = true;
        rewards.push(cut ? 'เขตนี้ใช้วันน้อยลง 1 วัน' : `วันบอสศัตรูน้อยลง ${Math.round((1 - CAMPAIGN_RULES.LATE_INTEL_BOSS_MULT) * 100)}%`, `เห็นจุดอ่อนบอส ดาเมจใส่บอส +${Math.round((CAMPAIGN_RULES.WEAK_POINT_MULT - 1) * 100)}%`);
        campaignNote = `NEST LOCATED: ${op.finalWave - this.wave + 1} DAY(S) LEFT · BOSS WEAK POINT +25% DMG`;
      } else if (s.mission === 'demo') {
        op.countMult *= 0.8;
        rewards.push('ศัตรูทุกวันที่เหลือในเขตนี้ลดลง 20%');
        campaignNote = 'AMMO DUMP DESTROYED: -20% CONTACTS';
      }
      const promo = recordMission(op.zoneId, s.mission, bonus);
      rewards.push(`+${missionXp(s.mission, bonus)} XP ยศผู้บัญชาการ`);
      if (promo.length) campaignNote += ` · ${promo[0]}`;
    } else if (this.campaign && s.mission) {
      // compulsory mission lost (withdrawn, wiped or failed): no reward, a penalty on the boss wave, deploy unlocks
      const op = this.campaign;
      op.missions = op.missions.filter((m) => m !== s.mission);
      (op.missionsFailed ??= []).push(s.mission);
      if (s.mission === 'demo') {
        op.bossCountMult = (op.bossCountMult ?? 1) * CAMPAIGN_RULES.FAILED_DEMO_BOSS_MULT;
        campaignNote = 'MISSION FAILED: BOSS DAY +20% CONTACTS';
      } else if (s.mission === 'intel') campaignNote = 'MISSION FAILED: NEST WEAK POINT UNKNOWN';
      else if (s.mission === 'rescue') campaignNote = 'MISSION FAILED: NO RECRUIT';
      else campaignNote = 'MISSION FAILED';
      rewards.push(MISSION_FAIL[s.mission]);
      recordMissionFailed(op.zoneId, s.mission);
    }

    // survivors: badly hurt ones sit out the next main wave
    // (a fit medic with AID STATION, on the op or left at the FOB, puts the worst one back on their feet for free)
    const wounded: string[] = [];
    const treated: string[] = [];
    const hurt = this.operators.filter((o) => (o.hp ?? 100) < SIDE_OP_RULES.WOUND_PCT).sort((a, b) => (a.hp ?? 0) - (b.hp ?? 0));
    if (hurt.length && [...this.operators, ...this.reserveOps].some((o) => hasClassSkill(o, 'aid_station') && !o.wounded && !hurt.includes(o)))
      treated.push(hurt.shift()!.callsign);
    for (const op of hurt) {
      op.wounded = true;
      wounded.push(op.callsign);
    }
    for (const op of this.operators) {
      op.treating = null;
      op.hp = SIDE_OP_RULES.OP_HP;
      op.acidDebuffTimer = 0;
      op.reloading = 0;
      op.currentTargetId = null;
      if (op.weapon) {
        const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
        op.ammo = st.mag;
        op.burstRemaining = st.burst;
      }
    }
    // (a rescued recruit already stands with the team here, but was not on the op)
    const everyone = [...this.operators, ...this.reserveOps];
    const tired = settleTired(everyone.filter((o) => went.has(o.id)), everyone.filter((o) => !went.has(o.id))).map((o) => o.callsign);
    // back to their own posts; someone rescued on the op was not there before and takes the last one
    const post = (o: OperatorEntity) => (this.squadOrder.includes(o.id) ? this.squadOrder.indexOf(o.id) : this.squadOrder.length);
    this.operators = everyone.sort((a, b) => post(a) - post(b));
    this.reserveOps = [];
    // never leave the FOB empty: a wiped full squad gets one green replacement
    if (this.operators.length === 0) {
      const id = 50 + Math.floor(Math.random() * 1000);
      this.addSoldier(id, 'G19', id * 7);
      this.showRadio('REPLACEMENT RECRUIT ASSIGNED TO THE FOB.');
    }
    this.dropStaleSelection();
    const event = met ? this.eventResult(met, home, guest) : null;

    this.lastSideOpResult = {
      id: s.id,
      outcome,
      gained,
      salvage,
      vaultWeapon,
      kia: [...s.kia],
      wounded,
      treated,
      tired,
      rewards,
      event,
      conditions: { ids: [...s.conditions], pct: Math.round(bonus * 100), salvage: bonusSalvage, xp: s.mission && bonus ? missionXp(s.mission, bonus) - missionXp(s.mission) : 0 },
    };
    this.sideOp = null;
    if (this.avenueDrums) this.drums = this.avenueDrums;
    this.avenueDrums = null;
    this.hpWaveBonus = 0;
    this.enemies = [];
    this.projectiles = [];
    this.acidGlobs = [];
    this.delayedStrikes = [];
    this.fires = [];
    this.spawnQueue = [];
    this.night = 'CLEAR';
    this.thermalBattery = 100;
    this.phase = 'PREP';
    this.repositionOperators();
    // what the optional ones bring is what was in the alley
    if (outcome === 'success' && !isOptionalOp(s.id)) this.openMissionReward(s.id, s.conditions.length > 1);
    if (outcome === 'success' || gained.length) SoundEngine.playUpgrade(true);
    this.showRadio(
      outcome === 'success'
        ? `${def.name.toUpperCase()} COMPLETE — ${gained.length} ITEMS RECOVERED`
        : outcome === 'withdraw'
        ? `TEAM WITHDRAWN — ${gained.length} ITEMS KEPT`
        : hazardOut
        ? `${HAZARDS[this.campaign!.hazard!].name} CLOSED IN — TEAM FORCED OUT, HAUL LOST`
        : outcome === 'failed'
        ? `${def.name.toUpperCase()} FAILED — VIP LOST`
        : `${def.name.toUpperCase()} — TEAM LOST`
    );
    if (campaignNote) this.showRadio(`${this.radioMessage} · ${campaignNote}`);
    this.saveGame('auto'); // KIA and loot are final
    this.notifyUI(true);
  }

  /** the event's line on the result screen; it is ticked off here, so quitting halfway does not bring another one */
  private eventResult(e: EventState, home: boolean, guest: boolean): NonNullable<SideOpResult['event']> {
    const heard = e.id === 'radio' && e.stage !== 'passed' && !!e.note;
    if (this.campaign) noteEvent(e.id, heard);
    else {
      this.eventsSeen = noteSeen(this.eventsSeen, e.id);
      if (heard) this.pimCalls++;
    }
    let text = e.note?.text ?? 'ภารกิจจบก่อนจะได้ช่วยอะไร';
    let bad = !!e.note?.bad;
    let quote: EventLine | null = null;
    if (e.id === 'storm') {
      text = home ? 'ทีมฝ่าพายุกลับมาได้' : 'ทีมไม่ได้กลับมาจากพายุ';
      bad = !home;
    } else if (e.stage === 'passed') {
      text = 'เดินผ่านไป';
      const sak = this.operators.some((o) => o.callsign === SAK_CALLSIGN);
      quote = sak ? (PASSED_SAK[e.id] ?? null) : null;
    } else if (!home && (e.loot.salvage || e.loot.soldier || e.loot.intel || guest)) {
      text = 'ทีมไม่ได้กลับมา เขาก็เช่นกัน';
      bad = true;
    } else if (e.loot.soldier) {
      const before = new Set(this.operators.map((o) => o.id));
      this.addCampaignRecruit();
      const recruit = this.operators.find((o) => !before.has(o.id));
      text = recruit ? `คนที่ติดอยู่ในตึกเข้าหน่วยเรา: ${shortName(recruit.callsign)}` : 'ทีมเต็มแล้ว ได้ +200 Salvage แทน';
    } else if (e.loot.intel) text = `${text} ศัตรูทุกวันที่เหลือในเขตนี้ลดลง ${Math.round((1 - EVENT_RULES.INTEL_COUNT) * 100)}%`;
    else if (e.id === 'bitten' && !e.note) text = 'เขาหมดแรงก่อนจะบอกอะไร';
    return { id: e.id, text, bad, quote };
  }

  /** the mission is won: one attachment for a gun the squad has, supplies, or its people */
  private openMissionReward(op: SideOpId, upgraded: boolean) {
    const order: AttachmentTier[] = ['basic', 'tactical', 'spec', 'elite', 'proto'];
    const choices: AirdropChoice[] = [];

    // an attachment that goes on somebody's gun; one class lower when nothing in this one fits
    for (let t = order.indexOf(cardTier(op, upgraded)); t >= 0 && !choices.length; t--) {
      const fits: { a: (typeof ATTACHMENTS)[number]; op: OperatorEntity }[] = [];
      for (const a of ATTACHMENTS) {
        if (a.tier !== order[t] || this.inventoryAttachments.some((i) => i.baseId === a.id)) continue;
        const who = this.operators.find((o) => o.weapon && this.attachmentFits(o.weapon, a.id));
        if (who) fits.push({ a, op: who });
      }
      const pick = fits[Math.floor(Math.random() * fits.length)];
      if (!pick) continue;
      choices.push({
        id: `mission_att_${pick.a.id}`,
        category: 'ATTACHMENT',
        tag: 'WEAPON',
        title: pick.a.name,
        subtitle: pick.a.statText,
        desc: `ใส่กับ ${WEAPON_BY_ID[pick.op.weapon!.baseId].name} ของ${shortName(pick.op.callsign)}ได้`,
        svgKey: `attachment:${pick.a.id}`,
        attachmentId: pick.a.id,
      });
    }

    const sup = supplyCard(this.wave, upgraded);
    const mags = Math.floor(Math.max(0, Math.min(sup.mags, this.ammoCap() - this.ammoStock)));
    const medkits = Math.max(0, Math.min(sup.medkits, MEDKIT.CAP - this.medkits));
    choices.push({
      id: 'mission_supply',
      category: 'SUPPLY',
      tag: 'SUPPLY',
      title: `+${sup.salvage} Salvage`,
      subtitle: [mags && `+${mags} แม็ก`, medkits && `+${medkits} medkit`].filter(Boolean).join(' · ') || 'คลังกระสุนและ medkit เต็มแล้ว',
      desc: 'ใช้ซื้อปืน ซ่อมฐาน หรือรับทหารใหม่',
      svgKey: 'supply',
      bonusSalvage: sup.salvage,
      mags,
      medkits,
    });

    const hurt = this.operators.filter((o) => o.wounded).length;
    const growing = this.operators.some((o) => o.level < RANKS.length);
    const xp = growing ? Math.round(squadXpCard(this.wave, upgraded) * (hurt ? 0.5 : 1)) : 0;
    const extraKits = hurt || xp ? 0 : Math.max(0, Math.min(2, MEDKIT.CAP - this.medkits));
    choices.push({
      id: 'mission_people',
      category: 'PERSONNEL',
      tag: 'PERSONNEL',
      title: hurt ? `รักษาคนเจ็บ ${hurt} นาย` : xp ? `+${xp} XP ทุกคน` : `+${extraKits} medkit`,
      subtitle: hurt ? `ออกรบวันถัดไปได้เลย${xp ? ` · +${xp} XP ทุกคน` : ''}` : xp ? 'ทั้งหน่วย รวมคนที่เฝ้าฐาน' : 'ทุกคนยศสูงสุดแล้ว',
      desc: hurt ? 'ไม่ต้องพัก ไม่ใช้ medkit' : xp ? 'เลื่อนยศเร็วขึ้น ได้อาชีพและทักษะก่อน' : 'เก็บไว้ใช้ในภารกิจถัดไป',
      svgKey: 'people',
      heal: hurt > 0,
      squadXp: xp,
      medkits: extraKits,
    });
    this.pendingAirdrop = { isMajorBoss: false, choices, mission: { op, upgraded } };
  }

  /** would this part ever go on this gun (a full rail counts: something can come off) */
  private attachmentFits(w: WeaponInstance, attId: string) {
    const def = WEAPON_BY_ID[w.baseId];
    const att = ATTACHMENT_BY_ID[attId];
    return (
      WEAPON_SLOTS[def.category].includes(att.slot) &&
      !w.attachments.includes(attId) &&
      (!att.allowedCategories || att.allowedCategories.includes(def.category)) &&
      !att.disallowedCategories?.includes(def.category)
    );
  }

  public dismissSideOpResult() {
    this.lastSideOpResult = null;
    this.notifyUI(true);
  }

  private sideOpView(): SideOpView | null {
    const s = this.sideOp;
    if (!s) return null;
    return {
      id: s.id,
      timeLeft: s.timeLeft,
      convoyHp: s.convoyHp,
      convoyMaxHp: SIDE_OP_RULES.CONVOY_HP,
      haul: [...s.haul],
      team: this.operators.map((o) => ({ id: o.id, callsign: o.callsign, hp: Math.round(o.hp ?? 100) })),
      tired: [...s.tired],
      kia: [...s.kia],
      // the alley queue is longer than anybody takes: only those on the street count there
      hostiles: s.search ? this.enemies.length : this.enemies.length + this.spawnQueue.length,
      progress: s.arena.routeLen > 0 ? Math.min(1, s.progress / (s.search?.end ?? s.arena.routeLen)) : null,
      hazard: s.hazardLeft !== null ? this.campaign?.hazard ?? null : null,
      hazardLeft: s.hazardLeft,
      mission: s.mission,
      conditions: [...s.conditions],
      mags: s.mags === null ? null : Math.floor(s.mags),
      search: s.search && { ...s.search, spots: s.search.spots.map((p) => ({ ...p })), found: { ...s.search.found } },
      event: s.event && { ...s.event },
    };
  }

  private triggerGameOver() {
    if (this.campaign) {
      SoundEngine.playGameOver();
      // FOB overrun: one soldier covering the withdrawal does not make it out (permadeath)
      const pool = [...this.operators, ...this.reserveOps].filter((o) => !(this.campaign!.kia ?? []).includes(o.id));
      if (pool.length > 1) (this.campaign.kia ??= []).push(pool[Math.floor(Math.random() * pool.length)].id);
      this.endCampaignOp(false);
      return;
    }
    this.phase = 'GAMEOVER';
    SoundEngine.playGameOver();
    // Run is over: convert performance into permanent INTEL for COMMAND UPGRADES
    this.lastRunIntel = awardRun(this.wave, this.kills, this.bossesKilled);
    // Permadeath for the run: the autosave of an overrun FOB is discarded; manual saves are kept
    GameEngine.deleteSave('auto');
    this.notifyUI(true);
  }

  // ============================================================================
  // SAVE SYSTEM (localStorage). Saves are only taken between waves (PREP), so no
  // projectile / enemy state needs to be stored. Slots: 'auto' + 'manual'.
  // ============================================================================
  public static readonly SAVE_PREFIX = 'thermal9.save.v1.';

  public static readSave(slot: 'auto' | 'manual'): SaveSummary | null {
    try {
      const raw = localStorage.getItem(GameEngine.SAVE_PREFIX + slot);
      if (!raw) return null;
      const data = JSON.parse(raw) as SaveData;
      if (data.v !== 1) return null;
      return {
        slot,
        savedAt: data.savedAt,
        wave: data.wave,
        kills: data.kills,
        squad: data.operators.length,
        scrap: data.scrap,
        baseHp: data.baseHp,
        baseMaxHp: data.baseMaxHp,
      };
    } catch {
      return null;
    }
  }

  public static deleteSave(slot: 'auto' | 'manual') {
    try {
      localStorage.removeItem(GameEngine.SAVE_PREFIX + slot);
    } catch {
      /* storage unavailable */
    }
  }

  public static latestSave(): SaveSummary | null {
    const a = GameEngine.readSave('auto');
    const m = GameEngine.readSave('manual');
    if (a && m) return a.savedAt >= m.savedAt ? a : m;
    return a ?? m;
  }

  /** Manual saves are only allowed between waves */
  public canSave() {
    // campaign ops checkpoint themselves after every wave; the manual slot belongs to endless mode
    return this.phase === 'PREP' && !this.pendingAirdrop && !this.pendingPromotionModal && !this.pendingDebrief && !this.sideOp;
  }

  public saveGame(slot: 'auto' | 'manual' = 'manual'): boolean {
    if (this.phase !== 'PREP') return false;
    touchActiveSlot();
    const data = this.buildSaveData();
    if (this.campaign) {
      // campaign: auto and manual both write the op checkpoint ("เล่นต่อ" on the city map resumes from it)
      checkpointOp(this.campaign, data);
      if (slot === 'manual') this.showRadio(`OPERATION SAVED — ${this.campaign.name.toUpperCase()} DAY ${this.dayLabel()}`);
      return true;
    }
    try {
      localStorage.setItem(GameEngine.SAVE_PREFIX + slot, JSON.stringify(data));
      if (slot === 'manual') this.showRadio(`OPERATION SAVED — DAY ${this.dayLabel()}`);
      return true;
    } catch {
      this.showRadio('SAVE FAILED — BROWSER STORAGE UNAVAILABLE');
      return false;
    }
  }

  /** the whole run between waves, as stored in a save slot (also the campaign's roster snapshot) */
  private buildSaveData(): SaveData {
    return {
      v: 1,
      savedAt: Date.now(),
      wave: this.wave,
      scrap: this.scrap,
      parts: this.parts,
      baseHp: this.baseHp,
      baseMaxHp: this.baseMaxHp,
      wallLevel: this.wallLevel,
      kills: this.kills,
      bossesKilled: this.bossesKilled,
      doctrines: [...this.doctrines],
      operators: this.operators.map((o) => ({
        ...o,
        reloading: 0,
        fireCooldown: 0,
        muzzleFlash: 0,
        recoilOffset: 0,
        barrelHeat: 0,
        acidDebuffTimer: 0,
        currentTargetId: null,
        pendingPromotion: false,
      })),
      selectedOperatorId: this.selectedOperatorId,
      inventoryWeapons: this.inventoryWeapons.map((w) => ({ ...w, attachments: [...w.attachments] })),
      inventoryAttachments: this.inventoryAttachments.map((a) => ({ ...a })),
      uidCounter: this.uidCounter,
      optic: this.playerOptic,
      quality: this.quality,
      salvageRunsLeft: this.salvageRunsLeft,
      sideOpUsedThisBreak: this.sideOpUsedThisBreak,
      fobLevels: { ...this.fobLevels },
      ammoStock: this.ammoStock,
      medkits: this.medkits,
      grenades: { ...this.grenades },
      turrets: this.turrets.map((t) => ({ ...t })),
      mines: this.mines.map((m) => ({ ...m })),
      forecast: { ...this.dayForecast() },
      wall: [...this.wallIds],
      missionReward: this.pendingAirdrop?.mission ? this.pendingAirdrop : undefined,
      runSeed: this.runSeed,
      sideOpsRun: this.sideOpsRun,
      lastCondition: this.lastCondition,
      eventsSeen: [...this.eventsSeen],
      pimCalls: this.pimCalls,
    };
  }

  public loadGame(slot: 'auto' | 'manual'): boolean {
    let data: SaveData;
    try {
      const raw = localStorage.getItem(GameEngine.SAVE_PREFIX + slot);
      if (!raw) return false;
      data = JSON.parse(raw) as SaveData;
      if (data.v !== 1) return false;
    } catch {
      return false;
    }
    this.resetGame();
    this.applySaveData(data);
    this.showRadio(`OPERATION RESUMED — DAY ${this.dayLabel()} READY`);
    this.notifyUI(true);
    return true;
  }

  /** restore a run from save data on top of a fresh resetGame() */
  private applySaveData(data: SaveData) {
    this.wave = data.wave;
    this.scrap = data.scrap;
    this.parts = data.parts;
    this.baseMaxHp = data.baseMaxHp;
    this.baseHp = Math.min(data.baseHp, data.baseMaxHp);
    this.wallLevel = data.wallLevel;
    this.kills = data.kills;
    this.bossesKilled = data.bossesKilled;
    this.doctrines = [...data.doctrines];
    this.operators = data.operators.map((o) => ({ ...o }));
    fixSquadNames(this); // endless saves are not converted anywhere else
    for (const op of this.operators) op.pendingPromotion = !!this.nextPick(op);
    this.selectedOperatorId = NOBODY; // a loaded squad starts with nobody picked
    this.inventoryWeapons = data.inventoryWeapons;
    this.inventoryAttachments = data.inventoryAttachments;
    this.uidCounter = Math.max(this.uidCounter, data.uidCounter);
    this.playerOptic = data.optic && PLAYER_OPTICS.includes(data.optic) ? data.optic : 'whot';
    this.optic = this.playerOptic;
    this.quality = data.quality;
    this.salvageRunsLeft = data.salvageRunsLeft ?? SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
    this.sideOpUsedThisBreak = !!data.sideOpUsedThisBreak;
    // saves from before round 16 had no FOB logistics: grandfather their squad size in
    this.fobLevels = data.fobLevels ?? {
      barracks: Math.max(1, Math.min(FOB_UPGRADES.barracks.values.length, data.operators.length - 2)),
      bunker: 1,
      locker: 1,
    };
    this.ammoStock = data.ammoStock ?? AMMO.START;
    this.medkits = data.medkits ?? 0;
    if (data.grenades) this.grenades = { ...data.grenades, flare: data.grenades.flare ?? 0, molotov: data.grenades.molotov ?? 0 };
    this.turrets = (data.turrets ?? []).map((t) => ({ ...t, z: TURRET_Z }));
    this.mines = data.mines ?? [];
    this.forecast = data.forecast ?? null;
    this.wallIds = [...(data.wall ?? [])];
    this.pendingAirdrop = data.missionReward ?? null;
    // saves from before the conditions: a fixed roll all the same
    this.runSeed = data.runSeed ?? data.savedAt >>> 0;
    this.sideOpsRun = data.sideOpsRun ?? (data.wave > 2 ? 1 : 0);
    this.lastCondition = data.lastCondition ?? null;
    this.eventsSeen = [...(data.eventsSeen ?? [])];
    this.pimCalls = data.pimCalls ?? 0;
    this.fieldIdCounter = 1 + Math.max(0, ...this.turrets.map((t) => t.id), ...this.mines.map((m) => m.id));
    // refill magazines with the (possibly upgraded) weapon stats
    for (const op of this.operators) {
      if (!op.weapon) continue;
      const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
      op.ammo = st.mag;
      op.burstRemaining = st.burst;
    }
    this.repositionOperators();
  }

  // ============================================================================
  // OPERATION RECLAIM — campaign ops (rules in campaign.ts)
  // ============================================================================
  /** launch a district op: the campaign squad (or a fresh one) on a new FOB at the district's threat level */
  public startCampaignOp(op: CampaignOp) {
    const c = getCampaign();
    if (!c) return false;
    this.resetGame();
    if (c.roster) {
      const r = c.roster as SaveData;
      this.applySaveData(withoutFallen(r, op.kia ?? []));
    } else this.inventoryWeapons = []; // no vault guns: a campaign starts from nothing
    this.campaign = op;
    if (!c.roster && c.sakRecruited && this.operators.length >= 2) {
      // Thana commands from the FOB; only Sak fights in the squad
      this.operators[1].callsign = SAK_CALLSIGN;
    }
    if (!this.operators.length) this.addCampaignRecruit(); // the whole squad fell: one green replacement
    this.dropStaleSelection();
    this.wave = op.firstWave;
    this.phase = 'PREP';
    this.baseHp = this.baseMaxHp;
    this.repairsThisWave = 0;
    this.turrets = []; // a new FOB: emplacements and mines stay behind
    this.mines = [];
    this.sideOpUsedThisBreak = false;
    this.salvageRunsLeft = SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
    const granted = this.issueCampaignRewards();
    // FOB Anchor rooms (fobBase.ts): workshop parts, engineering bay wall
    const base = campaignBaseEffects();
    if (base.parts) {
      this.parts += base.parts;
      granted.push(`WORKSHOP +${base.parts} PARTS`);
    }
    if (base.wall) this.wallLevel = Math.max(this.wallLevel, 1 + base.wall);
    beginOp(op);
    this.repositionOperators();
    this.resetDrums();
    this.saveGame('auto');
    const what = op.kind === 'defend' ? 'HOLD THE DISTRICT' : `CLEAR ${op.finalWave - op.firstWave + 1} DAYS, KILL THE NEST BOSS`;
    this.showRadio(`OPERATION RECLAIM // ${op.name.toUpperCase()} — ${what}${granted.length ? ` · ${granted.join(' / ')}` : ''}`);
    this.notifyUI(true);
    return true;
  }

  /**
   * The day number shown to the player: one wave = one day. A campaign district counts its own days from 1
   * (matching DAY 1/3 in the HUD); `wave` itself stays the difficulty level behind balance, unlocks and saves.
   */
  public dayLabel(wave = this.wave) {
    return String(this.campaign ? wave - this.campaign.firstWave + 1 : wave).padStart(2, '0');
  }

  /** pick an interrupted op back up from its last wave-clear checkpoint */
  public resumeCampaignOp() {
    const a = getCampaign()?.active;
    if (!a) return false;
    if (!a.checkpoint) return this.startCampaignOp(a.op);
    this.resetGame();
    const kia = a.op.kia ?? [];
    const data = a.checkpoint as SaveData;
    // the fallen stay fallen, even if they died after this checkpoint was taken
    this.applySaveData(withoutFallen(data, kia));
    this.campaign = { ...a.op, missions: [...a.op.missions], missionsDone: [...a.op.missionsDone], kia: [...kia] };
    if (!this.operators.length) this.addCampaignRecruit();
    this.dropStaleSelection();
    this.repositionOperators();
    this.resetDrums();
    this.showRadio(`OPERATION RECLAIM // ${a.op.name.toUpperCase()} RESUMED — DAY ${this.dayLabel()} READY`);
    this.notifyUI(true);
    return true;
  }

  /** rank-up rewards waiting since the last op: attachment crates, recruits, supply */
  private issueCampaignRewards(): string[] {
    const out: string[] = [];
    for (const r of takePendingRewards()) {
      if (r.kind === 'salvage') {
        this.scrap += r.amount ?? 0;
        out.push(`+${r.amount} SALVAGE`);
      } else if (r.kind === 'attachment') {
        const pool = ATTACHMENTS.filter((a) => a.tier === r.tier);
        const att = pool[Math.floor(Math.random() * pool.length)];
        if (att) {
          this.inventoryAttachments.push(this.createAttachment(att.id));
          out.push(att.name.toUpperCase());
        }
      } else out.push(this.addCampaignRecruit());
    }
    return out;
  }

  /** an id nobody in the squad has, nor anyone who fell in this op (those ids are struck off the roster) */
  private freeSoldierId() {
    const used = new Set([...[...this.operators, ...this.reserveOps].map((o) => o.id), ...(this.campaign?.kia ?? [])]);
    let id = 0;
    while (used.has(id)) id++;
    return id;
  }

  private addCampaignRecruit(): string {
    if (this.operators.length + this.reserveOps.length >= this.squadCap()) {
      this.scrap += 200;
      return 'SQUAD FULL: +200 SALVAGE';
    }
    const id = this.freeSoldierId();
    const recruit = this.addSoldier(id, 'G19', 101 + id * 137);
    this.repositionOperators();
    return `${shortName(recruit.callsign)} JOINED THE SQUAD`;
  }

  /** settle the op in the campaign and show the result screen */
  private endCampaignOp(won: boolean) {
    if (!this.campaign) return;
    this.campaignWonPending = false;
    this.awardRunMedals();
    this.campaignReport = finishOp(won, won ? this.buildSaveData() : null, this.campaign);
    this.phase = 'GAMEOVER';
    if (won) SoundEngine.playUpgrade(true);
    this.notifyUI(true);
  }

  /** medals for the op, same rules as an endless run */
  private awardRunMedals() {
    this.lastRunIntel = awardRun(this.wave, this.kills, this.bossesKilled);
  }

  /** leave the result screen: back to an empty endless-mode state (the campaign screen takes over) */
  public closeCampaignOp() {
    this.resetGame();
  }

  // ============================================================================
  // XCOM PROGRESSION (§B2 & §B3)
  // ============================================================================
  private grantOperatorXp(op: OperatorEntity, amount: number) {
    if (op.level >= RANKS.length || op.guest) return;
    op.xp += Math.round(amount * (1 + metaXpPct() / 100));
    let next = getNextRankDef(op.level);
    while (next && op.xp >= next.xpCumulative) {
      op.level++;
      this.onOperatorRankedUp(op);
      next = getNextRankDef(op.level);
    }
  }

  public fieldPromoteOperator(opId: number) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op || op.level >= RANKS.length) return;
    const progress = getXpProgress(op.level, op.xp);
    const next = getNextRankDef(op.level);
    if (!next || !progress.canFieldPromote || this.scrap < progress.promoCost) return;

    this.scrap -= progress.promoCost;
    op.xp = next.xpCumulative;
    op.level++;
    SoundEngine.playClick(980);
    this.onOperatorRankedUp(op);
    this.notifyUI(true);
  }

  private onOperatorRankedUp(op: OperatorEntity) {
    const rank = getRankDef(op.level);
    this.showRadio(`${op.callsign.split(' ')[0]} PROMOTED TO ${rank.code}!`);

    if (op.level === 2 && op.unitClass === 'RECRUIT') {
      this.enqueuePromotion(op.id);
    } else if (RANK_RULES.PERK_UNLOCK_LEVELS.includes(op.level) && op.perks.length < CAPS.MAX_PERKS) {
      this.enqueuePromotion(op.id);
    }
  }

  /**
   * The class or perk this soldier may still pick, or null. It is read off their level, so a pick put off with
   * "ไว้ทีหลัง" (or lost by an older version) is never gone.
   */
  private nextPick(op: OperatorEntity): PromotionModalState | null {
    if (op.level >= 2 && op.unitClass === 'RECRUIT') return { operatorId: op.id, mode: 'CLASS' };
    const earned = Math.min(CAPS.MAX_PERKS, RANK_RULES.PERK_UNLOCK_LEVELS.filter((l) => op.level >= l).length);
    if (op.perks.length >= earned) return null;
    // the same three until one is taken, so closing and reopening does not reroll them
    if (!op.perkOffer?.length)
      op.perkOffer = SOLDIER_PERKS.filter((p) => !op.perks.includes(p.id))
        .map((p) => p.id)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
    return op.perkOffer.length ? { operatorId: op.id, mode: 'PERK', perkChoices: [...op.perkOffer] } : null;
  }

  /** open a pick that was put off (the button on the soldier's card) */
  public openPromotion(opId: number) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op || !this.canOpenPromotion()) return;
    this.pendingPromotionModal = this.nextPick(op);
    op.pendingPromotion = !!this.pendingPromotionModal;
    this.notifyUI(true);
  }

  private canOpenPromotion() {
    return this.phase === 'PREP' && !this.waveClearing && !this.sideOp && !this.pendingDebrief && !this.pendingPromotionModal && !this.pendingAirdrop;
  }

  /**
   * Level-ups never interrupt a fight: during combat (or a side op) they wait in the queue with a ▲ on the
   * soldier, and open after the post-wave debrief. In PREP (field promotion) they open straight away.
   */
  private enqueuePromotion(opId: number) {
    const op = this.operators.find((o) => o.id === opId);
    if (op) op.pendingPromotion = true;
    if (!this.promotionQueue.includes(opId)) this.promotionQueue.push(opId);
    if (this.canOpenPromotion()) this.advancePromotionQueue();
    this.notifyUI(true);
  }

  /** close the post-wave debrief; held promotions open next */
  public closeDebrief() {
    if (!this.pendingDebrief) return;
    this.pendingDebrief = null;
    if (!this.pendingPromotionModal && !this.pendingAirdrop) this.advancePromotionQueue();
    else this.notifyUI(true);
  }

  /** soldiers with a promotion still waiting (for the debrief and the ▲ marker) */
  public promotionsWaiting(): number {
    return this.promotionQueue.length + (this.pendingPromotionModal ? 1 : 0);
  }

  public selectOperatorClass(opId: number, cls: SoldierClassId) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return;
    op.unitClass = cls;
    if (this.nextPick(op) && !this.promotionQueue.includes(opId)) this.promotionQueue.unshift(opId); // perks earned meanwhile
    SoundEngine.playClick(980);
    this.showRadio(`${op.callsign.split(' ')[0]} SPECIALIZED AS ${CLASSES[cls].name.toUpperCase()}`);
    this.advancePromotionQueue();
  }

  public selectOperatorPerk(opId: number, perkId: SoldierPerkId) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return;
    if (!op.perks.includes(perkId) && op.perks.length < CAPS.MAX_PERKS) {
      op.perks.push(perkId);
      op.perkOffer = undefined;
    }
    if (this.nextPick(op) && !this.promotionQueue.includes(opId)) this.promotionQueue.unshift(opId);
    const perk = SOLDIER_PERKS.find((p) => p.id === perkId);
    SoundEngine.playClick(980);
    this.showRadio(`${op.callsign.split(' ')[0]} UNLOCKED PERK: ${perk?.name ?? perkId}`);
    this.advancePromotionQueue();
  }

  /** "ไว้ทีหลัง": the pick stays owed; the soldier's card keeps a button for it */
  public dismissPromotionModal() {
    this.advancePromotionQueue();
  }

  private advancePromotionQueue() {
    const done = this.operators.find((o) => o.id === this.pendingPromotionModal?.operatorId);
    if (done) done.pendingPromotion = !!this.nextPick(done);
    this.pendingPromotionModal = null;
    while (!this.pendingPromotionModal && this.promotionQueue.length) {
      const id = this.promotionQueue.shift()!;
      const op = this.operators.find((o) => o.id === id);
      if (!op) continue; // fell before getting to choose
      this.pendingPromotionModal = this.nextPick(op);
      op.pendingPromotion = !!this.pendingPromotionModal;
    }
    this.notifyUI(true);
  }

  // ============================================================================
  // ARMORY, GUNSMITH, ECONOMY (§B4, §B5, §B8)
  // ============================================================================
  public recruitOperator() {
    if (this.operators.length >= this.squadCap()) {
      this.showRadio(`BARRACKS FULL (${this.squadCap()}) — UPGRADE THE BARRACKS FOR MORE SOLDIERS`);
      return;
    }
    const cost = ECONOMY.recruitCost(this.operators.length);
    if (this.scrap < cost) return;
    this.scrap -= cost;

    const id = this.freeSoldierId();
    const op = this.addSoldier(id, 'G19', 101 + id * 137);
    this.repositionOperators();
    SoundEngine.playClick(950);
    this.showRadio(`${shortName(op.callsign)} DEPLOYED TO BARRICADE.`);
    this.notifyUI(true);
  }

  /** a gun is on sale once its day is reached; the campaign's shop only has the standard issue */
  public gunOnSale(def: WeaponDef) {
    return !def.lootOnly && (this.campaign ? !oneOfAKind(def.id) : this.wave >= def.unlockWave);
  }

  public buyWeapon(weaponId: string) {
    if (this.shopLockedBySideOp()) return;
    const def = WEAPON_BY_ID[weaponId];
    if (!def || !this.gunOnSale(def) || !this.gunFree(def.id)) return;
    if (this.scrap < def.cost) return;

    this.scrap -= def.cost;
    this.gainGun(this.createWeapon(def.id, 1), 'ซื้อจากร้าน');
    SoundEngine.playClick(880);
    this.showRadio(`REQUISITIONED: ${def.name} Mk.I`);
    this.notifyUI(true);
  }

  public buyAttachment(attachmentId: string) {
    if (this.shopLockedBySideOp()) return;
    const def = ATTACHMENT_BY_ID[attachmentId];
    if (!def || def.tier !== 'basic') return; // higher classes are loot-only
    if (this.parts < def.partsCost) return;
    this.parts -= def.partsCost;
    this.inventoryAttachments.push(this.createAttachment(def.id));
    SoundEngine.playClick(860);
    this.showRadio(`FABRICATED ATTACHMENT: ${def.name}`);
    this.notifyUI(true);
  }

  /** Gunsmith: fabricate an attachment and mount it straight onto the weapon's slot */
  public buyAndMountAttachment(attachmentId: string, weaponUid: string) {
    if (this.shopLockedBySideOp()) return;
    const def = ATTACHMENT_BY_ID[attachmentId];
    if (!def || def.tier !== 'basic' || this.parts < def.partsCost) return;
    const weapon =
      this.inventoryWeapons.find((w) => w.uid === weaponUid) ?? this.operators.find((o) => o.weapon?.uid === weaponUid)?.weapon;
    if (!weapon) return;
    const check = this.canMountAttachment(weapon, attachmentId);
    if (!check.ok) {
      this.showRadio(check.reason ?? 'Incompatible attachment');
      return;
    }
    this.parts -= def.partsCost;
    const inst = this.createAttachment(def.id);
    this.inventoryAttachments.push(inst);
    this.mountAttachmentOnWeapon(inst.uid, weaponUid);
    SoundEngine.playUpgrade();
    this.showRadio(`GUNSMITH: ${def.name} MOUNTED`);
  }

  public canEquipWeapon(opId: number, weaponUid: string): { ok: boolean; reason?: string } {
    const op = this.operators.find((o) => o.id === opId);
    const w = this.inventoryWeapons.find((x) => x.uid === weaponUid);
    if (!op || !w) return { ok: false, reason: 'Invalid unit or weapon' };
    const def = WEAPON_BY_ID[w.baseId];
    if (def?.isEmplacement) {
      if (op.unitClass !== 'GUNNER' || op.level < 4) {
        return { ok: false, reason: 'ต้องเป็น Machine Gunner ยศ SGT (LV.4+) เท่านั้น' };
      }
    }
    if (op.unitClass === 'DEMO' && def && !DEMO_ALLOWED.includes(def.category)) {
      return { ok: false, reason: 'BOMB PLANTER ใช้ได้แค่ PISTOL และ SMG' };
    }
    return { ok: true };
  }

  public equipWeapon(opId: number, weaponUid: string) {
    const check = this.canEquipWeapon(opId, weaponUid);
    if (!check.ok) {
      this.showRadio(check.reason ?? 'Cannot equip weapon');
      return;
    }
    const op = this.operators.find((o) => o.id === opId)!;
    const invIdx = this.inventoryWeapons.findIndex((w) => w.uid === weaponUid);
    const [weapon] = this.inventoryWeapons.splice(invIdx, 1);
    if (op.weapon) this.inventoryWeapons.push(op.weapon);
    op.weapon = weapon;
    noteHolder(weapon, op.callsign);
    op.reloading = 0;
    const st = computeEffectiveWeaponStats(weapon, op, this.doctrines, false);
    op.ammo = st.mag;
    op.burstRemaining = st.burst;
    op.currentHitPct = st.baseHitPct;
    this.repositionOperators();
    SoundEngine.playClick(880);
    this.notifyUI(true);
  }

  /** Loadout drag & drop: hand soldier A's gun to soldier B (B's gun, if any, goes back to A) */
  public swapWeapons(fromOpId: number, toOpId: number) {
    const a = this.operators.find((o) => o.id === fromOpId);
    const b = this.operators.find((o) => o.id === toOpId);
    if (!a || !b || a === b || !a.weapon) return;
    const emplaceOk = (op: OperatorEntity, w: WeaponInstance | null) =>
      !w || !WEAPON_BY_ID[w.baseId]?.isEmplacement || (op.unitClass === 'GUNNER' && op.level >= 4);
    if (!emplaceOk(b, a.weapon) || !emplaceOk(a, b.weapon)) {
      this.showRadio('ต้องเป็น Machine Gunner ยศ SGT (LV.4+) เท่านั้น');
      return;
    }
    const demoOk = (op: OperatorEntity, w: WeaponInstance | null) =>
      op.unitClass !== 'DEMO' || !w || DEMO_ALLOWED.includes(WEAPON_BY_ID[w.baseId]?.category);
    if (!demoOk(b, a.weapon) || !demoOk(a, b.weapon)) {
      this.showRadio('BOMB PLANTER ใช้ได้แค่ PISTOL และ SMG');
      return;
    }
    [a.weapon, b.weapon] = [b.weapon, a.weapon];
    for (const op of [a, b]) {
      op.reloading = 0;
      if (!op.weapon) continue;
      noteHolder(op.weapon, op.callsign);
      const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
      op.ammo = st.mag;
      op.burstRemaining = st.burst;
      op.currentHitPct = st.baseHitPct;
    }
    this.repositionOperators();
    SoundEngine.playClick(880);
    this.notifyUI(true);
  }

  /** Dismantle a gun wherever it is (storage or in a soldier's hands) */
  public scrapWeapon(weaponUid: string) {
    const holder = this.operators.find((o) => o.weapon?.uid === weaponUid);
    if (holder) this.unequipWeapon(holder.id);
    this.dismantleWeapon(weaponUid);
  }

  public unequipWeapon(opId: number) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op || !op.weapon) return;
    this.inventoryWeapons.push(op.weapon);
    op.weapon = null;
    this.repositionOperators();
    SoundEngine.playClick(560);
    this.notifyUI(true);
  }

  public mergeWeapon(weaponUid: string) {
    // the gun kept may be in a soldier's hands; the one used up always comes out of storage
    const target = this.inventoryWeapons.find((w) => w.uid === weaponUid) ?? this.operators.find((o) => o.weapon?.uid === weaponUid)?.weapon;
    if (!target || target.mk >= CAPS.MAX_MK) return;
    const dup = findTwin(target, this.inventoryWeapons);
    if (!dup) return;
    this.inventoryWeapons.splice(this.inventoryWeapons.indexOf(dup), 1);
    // Return duplicate's mounted attachments to storage
    for (const aid of dup.attachments) {
      this.inventoryAttachments.push(this.createAttachment(aid));
    }
    target.mk = (target.mk + 1) as 1 | 2 | 3;
    // a recovered (T1-T3) gun is not thrown away for a plain one
    if ((dup.tier ?? 0) > (target.tier ?? 0)) {
      target.tier = dup.tier;
      target.vaultUid = dup.vaultUid;
    }
    SoundEngine.playClick(1060);
    this.showRadio(`MERGED ${WEAPON_BY_ID[target.baseId]?.name} → Mk.${MK_TIERS[target.mk].roman}`);
    this.notifyUI(true);
  }

  /** a one-of-a-kind gun has no twin to merge with: the workshop brings it to the next Mk. for Parts */
  public upgradeGun(weaponUid: string) {
    const w = this.inventoryWeapons.find((x) => x.uid === weaponUid) ?? this.operators.find((o) => o.weapon?.uid === weaponUid)?.weapon;
    if (!w || w.mk >= CAPS.MAX_MK || !oneOfAKind(w.baseId) || this.shopLockedBySideOp()) return;
    const next = (w.mk + 1) as 2 | 3;
    if (this.parts < GUN_RULES.MK_PARTS[next]) return;
    this.parts -= GUN_RULES.MK_PARTS[next];
    w.mk = next;
    SoundEngine.playUpgrade();
    this.showRadio(`UPGRADED ${WEAPON_BY_ID[w.baseId]?.name} → Mk.${MK_TIERS[next].roman}`);
    this.notifyUI(true);
  }

  public canMountAttachment(weapon: WeaponInstance, attachmentBaseId: string): { ok: boolean; reason?: string } {
    const wDef = WEAPON_BY_ID[weapon.baseId];
    const att = ATTACHMENT_BY_ID[attachmentBaseId];
    if (!wDef || !att) return { ok: false, reason: 'Invalid item' };
    if (!WEAPON_SLOTS[wDef.category].includes(att.slot)) {
      return { ok: false, reason: 'ปืนนี้ไม่มีช่องนี้' };
    }
    if (weapon.attachments.includes(attachmentBaseId)) {
      return { ok: false, reason: 'ติดอยู่แล้ว' };
    }
    // Mounting into an occupied slot swaps the old part out, so it doesn't consume a new mount point
    const occupied = weapon.attachments.some((a) => ATTACHMENT_BY_ID[a]?.slot === att.slot);
    const maxSlots = MK_TIERS[weapon.mk].attachmentSlots;
    if (!occupied && weapon.attachments.length >= maxSlots) {
      return { ok: false, reason: `ช่องเต็ม ${maxSlots}/${maxSlots}` };
    }
    if (att.allowedCategories && !att.allowedCategories.includes(wDef.category)) {
      return { ok: false, reason: `ใช้ได้เฉพาะ ${att.allowedCategories.join('/')}` };
    }
    if (att.disallowedCategories && att.disallowedCategories.includes(wDef.category)) {
      return { ok: false, reason: `ห้ามใช้กับ ${att.disallowedCategories.join('/')}` };
    }
    return { ok: true };
  }

  public mountAttachmentOnWeapon(attachmentUid: string, targetWeaponUid: string) {
    const attIdx = this.inventoryAttachments.findIndex((a) => a.uid === attachmentUid);
    if (attIdx === -1) return;
    const attInst = this.inventoryAttachments[attIdx];

    let targetWeapon: WeaponInstance | null = this.inventoryWeapons.find((w) => w.uid === targetWeaponUid) ?? null;
    let ownerOp: OperatorEntity | null = null;
    if (!targetWeapon) {
      ownerOp = this.operators.find((o) => o.weapon?.uid === targetWeaponUid) ?? null;
      targetWeapon = ownerOp?.weapon ?? null;
    }
    if (!targetWeapon) return;

    const check = this.canMountAttachment(targetWeapon, attInst.baseId);
    if (!check.ok) {
      this.showRadio(check.reason ?? 'Incompatible attachment');
      return;
    }

    this.inventoryAttachments.splice(attIdx, 1);
    // swap out whatever occupies the same mount point
    const slot = ATTACHMENT_BY_ID[attInst.baseId]?.slot;
    const prevIdx = targetWeapon.attachments.findIndex((a) => ATTACHMENT_BY_ID[a]?.slot === slot);
    if (prevIdx !== -1) {
      const [prev] = targetWeapon.attachments.splice(prevIdx, 1);
      this.inventoryAttachments.push(this.createAttachment(prev));
    }
    targetWeapon.attachments.push(attInst.baseId);
    if (ownerOp) {
      const st = computeEffectiveWeaponStats(targetWeapon, ownerOp, this.doctrines, false);
      ownerOp.ammo = Math.min(ownerOp.ammo, st.mag);
    }
    SoundEngine.playClick(960);
    this.notifyUI(true);
  }

  public unmountAttachment(targetWeaponUid: string, attachmentBaseId: string) {
    let targetWeapon: WeaponInstance | null = this.inventoryWeapons.find((w) => w.uid === targetWeaponUid) ?? null;
    if (!targetWeapon) {
      targetWeapon = this.operators.find((o) => o.weapon?.uid === targetWeaponUid)?.weapon ?? null;
    }
    if (!targetWeapon) return;
    const idx = targetWeapon.attachments.indexOf(attachmentBaseId);
    if (idx === -1) return;
    targetWeapon.attachments.splice(idx, 1);
    this.inventoryAttachments.push(this.createAttachment(attachmentBaseId));
    SoundEngine.playClick(620);
    this.notifyUI(true);
  }

  public dismantleWeapon(weaponUid: string) {
    const idx = this.inventoryWeapons.findIndex((w) => w.uid === weaponUid);
    if (idx === -1 || (this.campaign && gunGroup(this.inventoryWeapons[idx].baseId) === 'named')) return; // there is no second one
    const [w] = this.inventoryWeapons.splice(idx, 1);
    const def = WEAPON_BY_ID[w.baseId];
    for (const aid of w.attachments) {
      this.inventoryAttachments.push(this.createAttachment(aid));
    }
    const salvage = ECONOMY.dismantleWeaponSalvage(def?.cost ?? 120, w.mk);
    this.scrap += salvage;
    this.parts += 1;
    SoundEngine.playClick(500);
    this.showRadio(`DISMANTLED ${def?.name}: +${salvage} SALVAGE, +1 PART`);
    this.notifyUI(true);
  }

  /** Sell a loose attachment from storage for salvage (value by loot class) */
  public sellAttachment(uid: string) {
    const idx = this.inventoryAttachments.findIndex((a) => a.uid === uid);
    if (idx === -1) return;
    const [a] = this.inventoryAttachments.splice(idx, 1);
    const v = attachmentSellValue(a.baseId);
    this.scrap += v;
    SoundEngine.playClick(720);
    this.showRadio(`SOLD ${ATTACHMENT_BY_ID[a.baseId]?.name ?? 'ATTACHMENT'}: +${v} SALVAGE`);
    this.notifyUI(true);
  }

  /** Break a loose attachment up for Parts (duplicates feed the Mk. upgrades of one-of-a-kind guns) */
  public breakAttachment(uid: string) {
    const idx = this.inventoryAttachments.findIndex((a) => a.uid === uid);
    if (idx === -1) return;
    const [a] = this.inventoryAttachments.splice(idx, 1);
    const v = attachmentPartsValue(a.baseId);
    this.parts += v;
    SoundEngine.playClick(560);
    this.showRadio(`BROKE DOWN ${ATTACHMENT_BY_ID[a.baseId]?.name ?? 'ATTACHMENT'}: +${v} PARTS`);
    this.notifyUI(true);
  }

  public repairFob() {
    if (this.phase !== 'PREP') {
      this.showRadio('FOB REPAIRS ONLY ALLOWED BETWEEN DAYS (PREP).');
      return;
    }
    if (this.repairsThisWave >= ECONOMY.MAX_REPAIRS_PER_WAVE) {
      this.showRadio('MAX 2 FOB REPAIRS PER DAY REACHED.');
      return;
    }
    if (this.baseHp >= this.baseMaxHp) return;
    const cost = ECONOMY.repairCost(this.wave);
    if (this.scrap < cost) return;

    this.scrap -= cost;
    this.repairsThisWave++;
    this.baseHp = Math.min(this.baseMaxHp, this.baseHp + ECONOMY.REPAIR_HP);
    SoundEngine.playClick(780);
    this.showRadio(`FOB REPAIRED +${ECONOMY.REPAIR_HP} HP (${this.repairsThisWave}/${ECONOMY.MAX_REPAIRS_PER_WAVE}).`);
    this.notifyUI(true);
  }

  public upgradeWall() {
    const cost = ECONOMY.wallUpgradeCost(this.wallLevel);
    if (this.scrap < cost) return;
    this.scrap -= cost;
    this.wallLevel++;
    this.baseMaxHp += ECONOMY.WALL_UPGRADE_HP;
    this.baseHp += ECONOMY.WALL_UPGRADE_HP;
    SoundEngine.playClick(910);
    this.showRadio(`HESCO WALL UPGRADED TO LV.${this.wallLevel} (+${ECONOMY.WALL_UPGRADE_HP} MAX HP).`);
    this.notifyUI(true);
  }

  // ============================================================================
  // WEIGHTED BOSS AIRDROP (§B9)
  // ============================================================================
  private openBossAirdrop(isMajorBoss: boolean) {
    const choices: AirdropChoice[] = [];
    const usedIds = new Set<string>();

    const pickCategory = (): 'PROTOTYPE_GEAR' | 'DOCTRINE' | 'ATTACHMENT' => {
      const canDoctrine = this.doctrines.length < CAPS.MAX_DOCTRINES && DOCTRINES.some((d) => !this.doctrines.includes(d.id));
      const wGear = this.campaign ? 0 : AIRDROP_WEIGHTS.PROTOTYPE_GEAR;
      const wDoc = canDoctrine ? AIRDROP_WEIGHTS.DOCTRINE : 0;
      const wAtt = AIRDROP_WEIGHTS.ATTACHMENT;
      const total = wGear + wDoc + wAtt;
      const r = Math.random() * total;
      if (r < wGear) return 'PROTOTYPE_GEAR';
      if (r < wGear + wDoc) return 'DOCTRINE';
      return 'ATTACHMENT';
    };

    for (let i = 0; i < 3; i++) {
      // Ensure variety across the 3 cards while honoring weights
      let cat = pickCategory();
      if (i === 1 && !choices.some((c) => c.category === 'DOCTRINE') && this.doctrines.length < CAPS.MAX_DOCTRINES) {
        cat = 'DOCTRINE';
      }

      if (cat === 'DOCTRINE') {
        const avail = DOCTRINES.filter((d) => !this.doctrines.includes(d.id) && !usedIds.has(d.id));
        if (avail.length > 0) {
          const d = avail[Math.floor(Math.random() * avail.length)];
          usedIds.add(d.id);
          choices.push({
            id: `drop_doc_${d.id}`,
            category: 'DOCTRINE',
            tag: 'COMBAT DOCTRINE',
            title: d.name,
            subtitle: d.thaiName,
            desc: d.desc,
            svgKey: `doctrine:${d.id}`,
            doctrineId: d.id,
          });
          continue;
        }
        cat = this.campaign ? 'ATTACHMENT' : 'PROTOTYPE_GEAR';
      }

      if (cat === 'PROTOTYPE_GEAR') {
        // Prototype XM157 or next-tier Mk.II firearm
        if (Math.random() < 0.35 && !usedIds.has('xm157')) {
          usedIds.add('xm157');
          const xm = ATTACHMENT_BY_ID.xm157;
          choices.push({
            id: 'drop_xm157',
            category: 'PROTOTYPE_GEAR',
            tag: 'PROTOTYPE OPTIC',
            title: xm.name,
            subtitle: xm.statText,
            desc: 'ระบบควบคุมการยิงรุ่นต้นแบบ +15 HIT และ +10% Range โดยไม่มีข้อเสีย',
            svgKey: 'attachment:xm157',
            attachmentId: 'xm157',
          });
        } else {
          const pool = WEAPONS.filter(
            (w) =>
              !w.isEmplacement &&
              w.id !== SAK_GUN &&
              this.gunFree(w.id) &&
              !usedIds.has(w.id) &&
              (isMajorBoss ? w.rarity === 'tier1' || w.rarity === 'proto' : w.rarity === 'custom' || w.rarity === 'tier1')
          );
          const w = pool[Math.floor(Math.random() * pool.length)] ?? WEAPON_BY_ID.M4;
          usedIds.add(w.id);
          const mk: 1 | 2 | 3 = 2;
          choices.push({
            id: `drop_w_${w.id}_${i}`,
            category: 'PROTOTYPE_GEAR',
            tag: `TIER-1 FIREARM // ${w.category}`,
            title: `${w.name} Mk.${MK_TIERS[mk].roman}`,
            subtitle: `${w.caliber} · DMG ${w.dmg} · PEN ${w.pen}`,
            desc: w.desc,
            svgKey: `weapon:${w.id}`,
            weaponId: w.id,
            weaponMk: mk,
          });
        }
      } else {
        // Airdrop kit is SPEC-OPS, ELITE on the major boss
        const pool = ATTACHMENTS.filter((a) => (isMajorBoss ? a.tier === 'elite' : a.tier === 'spec') && !usedIds.has(a.id));
        const att = pool[Math.floor(Math.random() * pool.length)] ?? ATTACHMENTS[0];
        usedIds.add(att.id);
        const bonusSalvage = isMajorBoss ? 220 : 120;
        choices.push({
          id: `drop_att_${att.id}_${i}`,
          category: 'ATTACHMENT',
          tag: 'SPEC-OPS KIT + SALVAGE',
          title: att.name,
          subtitle: `${att.statText} · +${bonusSalvage} SALVAGE`,
          desc: `ข้อสังเกต: ${att.tradeoffText}`,
          svgKey: `attachment:${att.id}`,
          attachmentId: att.id,
          bonusSalvage,
        });
      }
    }

    this.pendingAirdrop = { isMajorBoss, choices };
    this.notifyUI(true);
  }

  public claimAirdrop(choiceId: string) {
    if (!this.pendingAirdrop) return;
    const choice = this.pendingAirdrop.choices.find((c) => c.id === choiceId);
    if (!choice) return;

    if (choice.weaponId) {
      this.gainGun(this.createWeapon(choice.weaponId, choice.weaponMk ?? 2), 'รางวัลล้มบอส');
    }
    if (choice.attachmentId) {
      this.inventoryAttachments.push(this.createAttachment(choice.attachmentId));
    }
    if (choice.bonusSalvage) {
      this.scrap += choice.bonusSalvage;
    }
    if (choice.mags) this.ammoStock = Math.min(this.ammoCap(), this.ammoStock + choice.mags);
    if (choice.medkits) this.medkits = Math.min(MEDKIT.CAP, this.medkits + choice.medkits);
    if (choice.heal) for (const op of this.operators) op.wounded = false;
    if (choice.squadXp) for (const op of [...this.operators]) this.grantOperatorXp(op, choice.squadXp);
    if (choice.doctrineId && !this.doctrines.includes(choice.doctrineId) && this.doctrines.length < CAPS.MAX_DOCTRINES) {
      this.doctrines.push(choice.doctrineId);
      const doc = DOCTRINE_BY_ID[choice.doctrineId];
      if (doc.fobMaxHpBonus) {
        this.baseMaxHp += doc.fobMaxHpBonus;
        this.baseHp = this.baseMaxHp;
      }
    }

    SoundEngine.playClick(1000);
    const fromMission = !!this.pendingAirdrop.mission;
    this.showRadio(`${fromMission ? 'REWARD' : 'AIRDROP'} CLAIMED: ${choice.title}`);
    this.pendingAirdrop = null;
    if (fromMission) this.saveGame('auto'); // the cards are gone for good
    if (!this.pendingPromotionModal && !this.pendingDebrief && !this.sideOp && this.phase === 'PREP' && this.promotionQueue.length > 0) {
      this.advancePromotionQueue();
    }
    this.notifyUI(true);
  }

  // ============================================================================
  // DEBUG TELEMETRY (F3)
  // ============================================================================
  public getDebugRows(): DebugRow[] {
    const enemyIds: EnemyTypeId[] = ['SHAM', 'RUN', 'RIOT', 'SPIT', 'BOMB', 'ARMR', 'BROOD', 'SPAWN', 'RRUN', 'COLD', 'JUG', 'TYR'];
    return this.operators.map((op) => {
      const dpsByEnemy = {} as Record<EnemyTypeId, number>;
      if (!op.weapon) {
        enemyIds.forEach((eid) => (dpsByEnemy[eid] = 0));
        return { operatorId: op.id, callsign: op.callsign, weaponName: 'UNARMED', hitPct: 0, dpsByEnemy };
      }
      const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, this.fireDisciplineTimer > 0);
      enemyIds.forEach((eid) => {
        dpsByEnemy[eid] = Math.round(computeSustainedDpsAgainstEnemy(st, eid, Math.min(20, st.range), false));
      });
      return {
        operatorId: op.id,
        callsign: op.callsign,
        weaponName: `${st.name} Mk.${MK_TIERS[st.mk].roman}`,
        hitPct: op.currentHitPct,
        dpsByEnemy,
      };
    });
  }

  public getSnapshot(): UISnapshot {
    const boss = this.enemies.find((e) => e.isBoss) ?? this.enemies.find((e) => e.isMiniBoss) ?? null;
    const pressure = computeWavePressure(this.operators, this.doctrines, this.wave);

    return {
      optic: this.optic,
      playerOptic: this.playerOptic,
      night: this.night,
      forecast: this.phase === 'PREP' && !this.sideOp && !this.mission0 ? this.dayForecast() : null,
      wallCap: this.wallCap(),
      narrowHorde: this.districtRule() === 'narrow' ? this.narrowHorde() : null,
      thermalBattery: this.thermalBattery,
      fovMode: this.fovMode,
      quality: this.quality,
      gameSpeed: this.gameSpeed,
      muted: SoundEngine.muted,
      wave: this.wave,
      phase: this.phase,
      pausedByModal: this.pausedByModal,
      scrap: this.scrap,
      parts: this.parts,
      baseHp: this.baseHp,
      baseMaxHp: this.baseMaxHp,
      wallLevel: this.wallLevel,
      fobLevels: { ...this.fobLevels },
      squadCap: this.squadCap(),
      ammoStock: this.ammoStock,
      ammoCap: this.ammoCap(),
      grenadeCap: this.grenadeCap(),
      medkits: this.sideOp ? this.sideOp.kitsLeft : this.medkits,
      turrets: this.turrets.map((t) => ({ ...t })),
      mines: this.mines.map((m) => ({ ...m })),
      mineCap: this.mineCap(),
      repairsThisWave: this.repairsThisWave,
      kills: this.kills,
      bossesKilled: this.bossesKilled,
      hostilesRemaining: this.enemies.length + this.spawnQueue.length,
      cooldowns: { ...this.cooldowns },
      fireDisciplineTimer: this.fireDisciplineTimer,
      armedSupport: this.armedSupport,
      grenades: { ...this.grenades },
      uavTimer: this.uavTimer,
      lastRunIntel: this.lastRunIntel,
      lastTierDrop: this.lastTierDrop,
      a10SortiesLeft: Math.max(0, this.skillStats().a10PerWave - this.a10SortiesThisWave),
      mgrs: this.mgrs,
      nucActive: this.nucActive,
      radioMessage: this.radioMessage,
      radioSeq: this.radioSeq,
      lootFeed: this.lootFeed.map((l) => ({ ...l })),
      sideOp: this.sideOpView(),
      mission0: this.mission0Snapshot(),
      campaign: this.campaign
        ? {
            ...this.campaign,
            missions: [...this.campaign.missions],
            missionsDone: [...this.campaign.missionsDone],
            missionsFailed: [...(this.campaign.missionsFailed ?? [])],
            missionDue: this.campaignMissionDue(),
            optionalOpen: (this.campaign.optional ?? []).filter((m) => !this.sideOpBlock(missionInfo(m, this.campaign!.gun).base)),
            nextMissionWave: nextMissionWave(this.campaign),
            waveIndex: Math.min(this.campaign.finalWave, this.wave) - this.campaign.firstWave + 1,
            waveCount: this.campaign.finalWave - this.campaign.firstWave + 1,
          }
        : null,
      campaignReport: this.campaignReport,
      salvageRunsLeft: this.salvageRunsLeft,
      sideOpUsedThisBreak: this.sideOpUsedThisBreak,
      lastSideOpResult: this.lastSideOpResult,
      doctrines: [...this.doctrines],
      operators: this.operators.map((o) => ({
        ...o,
        perks: [...o.perks],
        weapon: o.weapon ? { ...o.weapon, attachments: [...o.weapon.attachments] } : null,
      })),
      selectedOperatorId: this.selectedOperatorId,
      inventoryWeapons: this.inventoryWeapons.map((w) => ({ ...w, attachments: [...w.attachments] })),
      inventoryAttachments: this.inventoryAttachments.map((a) => ({ ...a })),
      activeBoss: boss
        ? {
            name: ENEMIES[boss.type].name,
            thaiName: ENEMIES[boss.type].thaiName,
            hp: boss.hp,
            maxHp: boss.maxHp,
            type: boss.type,
            armor: boss.armor,
            major: !!boss.isBoss,
            storyTag:
              this.campaign && !this.sideOp && this.wave === this.campaign.finalWave && getCity()
                ? nestBossTag(getCity()!, this.campaign.zoneId)
                : null,
          }
        : null,
      hiveBoss: this.hiveBoss
        ? {
            phase: this.hiveBoss.phase,
            phaseLabelTh: HIVE_PHASE_LABEL_TH[this.hiveBoss.phase],
            tag: 'ต้นน้ำ-17',
            daoHp: this.hiveBoss.daoHp,
            daoMaxHp: this.hiveBoss.daoMaxHp,
            tendrilsAlive: this.enemies.filter((x) => x.hiveTendril && x.hp > 0).length,
            tendrilsTotal: this.hiveBoss.tendrilsTotal,
            weakPointOpen: this.hiveBoss.weakPointOpen,
            activeSceneId: this.hiveBoss.activeSceneId,
          }
        : null,
      gunReveal: this.phase !== 'COMBAT' && !this.sideOp && !this.lastSideOpResult && !this.pendingAirdrop ? this.gunReveals[0] ?? null : null,
      pendingAirdrop: this.pendingAirdrop,
      pendingPromotionModal: this.pendingPromotionModal,
      pendingDebrief: this.pendingDebrief,
      activeStrikesCount: this.delayedStrikes.length,
      wavePressureRatio: pressure.pressureRatio,
      squadDpsVsSham: pressure.squadDps,
      waveRequiredDps: pressure.requiredDps,
    };
  }
}

function pointToSegmentDist(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}
