import type {
  DoctrineId,
  EnemyTypeId,
  FovMode,
  OpticMode,
  QualityMode,
  SoldierClassId,
  SoldierPerkId,
  TargetPriority,
} from '../config/balance';

export interface WeaponInstance {
  uid: string;
  baseId: string;
  mk: 1 | 2 | 3;
  attachments: string[]; // AttachmentDef ids
  /** Recovered-weapon tier (1 FIELD / 2 SPECIAL / 3 BLACK); undefined = standard issue */
  tier?: 1 | 2 | 3;
  /** Vault uid if this is a permanently owned recovered weapon */
  vaultUid?: string;
  /** one-of-a-kind guns: who carried it, what they killed with it, and who did not come back */
  record?: { name: string; kills: number; fell?: boolean }[];
}

export interface OperatorEntity {
  id: number;
  /** Mission 0: drawn as this Characters_PSX model (the cop at the roadblock) instead of the soldier kit */
  psxModel?: string;
  /** Mission 0: the spot this man holds at the intersection (he does not join the walking formation there) */
  m0Post?: { x: number; z: number };
  /** round 26: target the sights are settling on, and how long until they're steady */
  lastTargetId?: number;
  aimSettle?: number;
  callsign: string;
  portraitSeed: number;
  unitClass: SoldierClassId;
  level: number;
  xp: number;
  perks: SoldierPerkId[];
  x: number;
  z: number;
  yaw: number;
  weapon: WeaponInstance | null;
  ammo: number;
  reloading: number;
  reloadDuration: number;
  fireCooldown: number;
  burstRemaining: number;
  barrelHeat: number; // 0..1 dynamic thermal signature
  /** Seconds of uninterrupted firing (GUNNER belt feed) */
  sustainFire?: number;
  muzzleFlash: number;
  recoilOffset: number;
  acidDebuffTimer: number;
  targetMode: TargetPriority;
  currentTargetId: number | null;
  currentHitPct: number;
  currentTargetDist: number;
  kills: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  /** a class or perk is still to be picked (kept until it is) */
  pendingPromotion: boolean;
  /** the perks on offer for that pick, kept so putting it off does not reroll them */
  perkOffer?: SoldierPerkId[];
  /** Side-op health (only drops on side ops; 0 = KIA, permanent) */
  hp?: number;
  /** Came back from a side op badly hurt: sits out the next main wave */
  wounded?: boolean;
  /** was on the last side op (tired.ts); undefined in old saves = rested */
  tired?: boolean;
  /** narrow district: waits in the yard today, someone else mans the wall */
  resting?: boolean;
  /** on the way to a post traded with another soldier: from, to, metres done, how far behind the wall to pass */
  postWalk?: { fromX: number; fromZ: number; x: number; z: number; yaw: number; done: number; lane: number };
  /** ENGINEER: turret under construction (finishes after this many more cleared main waves) */
  build?: { turret: import('../config/fob').TurretId; wavesLeft: number } | null;
  /** RIFLEMAN 'adrenaline' stacks this wave */
  adrenaline?: number;
  /** BREACHER 'second wind' already used on this side op */
  secondWindUsed?: boolean;
  /** side ops: treating someone (patientId may be this soldier); `left` counts down once they are in reach */
  treating?: { patientId: number; left: number; total: number; heal: number; wait: number; kit: boolean } | null;
  /** MEDIC: treatments left in the aid bag this side op, and the pause before the next one (s) */
  aidLeft?: number;
  aidRest?: number;
  /** side ops: ground speed this tick (drives the walk cycle) and "bounding, not shooting" */
  moveSpeed?: number;
  noFire?: boolean;
  /** a wounded soldier of another unit who fights along until the op is over (events.ts): not on the squad's books */
  guest?: boolean;
  /** seconds left of a grenade-throw animation (round 19); the soldier holds fire meanwhile */
  throwing?: number;
}

export interface TurretEntity {
  id: number;
  type: import('../config/fob').TurretId;
  slot: number;
  x: number;
  z: number;
  yaw: number;
  cd: number;
  targetId: number | null;
  /** seconds since the last shot (drives the muzzle flash on the model) */
  flash: number;
  /** which side fired last (rocket pods take turns) */
  barrel?: 1 | -1;
}

export interface MineEntity {
  id: number;
  tier: import('../config/fob').MineTier;
  x: number;
  z: number;
}

export interface EnemyEntity {
  /** Mission 0: seconds this body has been wedged against a wreck */
  stuckT?: number;
  id: number;
  type: EnemyTypeId;
  /** flashbang: frozen in place, can't attack */
  stunTimer?: number;
  /** concussion grenade: movement slowed */
  slowTimer?: number;
  /** round 26: on fire (seconds of afterburn left) and the burn damage being accumulated */
  burnTimer?: number;
  /** cold infected: seen by the thermal camera from now on */
  revealed?: boolean;
  burnAcc?: number;
  burnTick?: number;
  x: number;
  z: number;
  laneX: number;
  wobblePhase: number;
  /** Seconds until this contact re-picks the lane it is steering toward (smooth pursuit, no zig-zag) */
  steerTimer?: number;
  /** side ops: came in behind the team (walks toward -Z) */
  rear?: boolean;
  /** runner gait: seconds left in a burst lunge, and until the next one */
  lungeTimer?: number;
  lungeCd?: number;
  /** ground speed this tick (drives the walk/run clip rate) */
  speedNow?: number;
  /** standing and clawing at something (wire, soldier, civilian) */
  attacking?: boolean;
  /** side ops: facing (contacts can come from any direction), forward velocity, way in, fixed on the VIP */
  faceYaw?: number;
  vz?: number;
  route?: { x: number; z: number }[];
  /** side ops on grid maps: countdown to the next street-graph re-route check */
  navT?: number;
  focusCiv?: boolean;
  /** ถูกล่า: the Juggernaut that follows the team (conditions.ts) */
  hunter?: boolean;
  /** side ops: points on the way round scenery, and seconds until the next look for one */
  detour?: { x: number; z: number }[];
  detourCd?: number;
  /** side ops: how often it has been pinned; out of the player's sight right now (checked every `seenCd` s) */
  stuckN?: number;
  unseen?: boolean;
  seenCd?: number;
  /** Lateral velocity (m/s), eased toward the lane target so heading changes stay smooth */
  vx?: number;
  /** round 28: still coming down a side alley toward the avenue (main map) */
  alley?: { side: -1 | 1; z: number; halfW: number };
  /** round 28 crowd: average x of the pack around this contact (ant-swarm cohesion) */
  flockX?: number;
  /** round 28 nav: seconds pinned against scenery, then ghosts through for `ghost` s so nothing deadlocks */
  stuck?: number;
  ghost?: number;
  /** heading while walking round scenery (eased, so turns are arcs) */
  navX?: number;
  navZ?: number;
  /** progress watchdog: best progress toward the wire so far, and seconds since it last improved */
  progBest?: number;
  progT?: number;
  stridePhase: number;
  hp: number;
  maxHp: number;
  armor: number;
  baseSpeed: number;
  radius: number;
  attackCd: number;
  spitCd: number;
  summonCd: number;
  chargeTriggered: boolean;
  chargeTimer: number;
  armorBroken: boolean;
  suppressionTimer: number;
  vulnerabilityTimer: number;
  hitFlinch: number;
  footprintTimer: number;
  salvageReward: number;
  xpReward: number;
  isBoss: boolean;
  isMiniBoss: boolean;
  /** S6: Hive Tendril spawned during weeping phase */
  hiveTendril?: boolean;
}

export interface ProjectileEntity {
  id: number;
  /** weapon class / ammo type for weak points, blast radius for launcher rounds */
  cat?: import('../config/balance').WeaponCategory;
  ammo?: import('../config/balance').AmmoType | null;
  splash?: number;
  /** aimed at this fuel drum */
  drumId?: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  dirX: number;
  dirZ: number;
  speed: number;
  traveled: number;
  maxRange: number;
  missDist: number;
  isIntentionalMiss: boolean;
  dmg: number;
  pen: number;
  critChance: number;
  ownerId: number;
  isHeavyCaliber: boolean;
  isSuppressed: boolean;
  isMachineGunner: boolean;
  hasVulnerabilityScan: boolean;
  /** GUNNER 'beaten zone': remaining over-penetrations and the last contact hit (never hit twice) */
  pierce?: number;
  lastHitId?: number;
  tracerLen: number;
  tracerWidth: number;
}

/** One spit. The renderer draws it as a stream (fx/venomStream.ts) whose front lands at progress = 1 */
export interface AcidGlobEntity {
  id: number;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  targetOpId: number | null;
  progress: number;
  duration: number;
  damage: number;
}

export interface DelayedStrikeEntity {
  id: number;
  type: 'mortar' | 'a10' | 'napalm';
  x: number;
  z: number;
  timer: number;
  totalDelay: number;
  roundsRemaining: number;
  nextRoundTimer: number;
}

export interface ThermalEvent {
  type: 'muzzle' | 'casing' | 'mag_drop' | 'blood' | 'footprint' | 'crater' | 'corpse' | 'explosion' | 'a10_pass' | 'acid_splash' | 'miss_spark';
  x: number;
  y: number;
  z: number;
  yaw?: number;
  dirX?: number;
  dirZ?: number;
  radius?: number;
  heavy?: boolean;
  enemyType?: EnemyTypeId;
  /** corpse: which contact died */
  enemyId?: number;
  /** corpse: one of ours */
  operatorId?: number;
  /** corpse: torn apart (a blast, or something huge) instead of falling over */
  gib?: boolean;
  /** blood: 0..1, how much of the body the hit took */
  power?: number;
  suppressed?: boolean;
  isCrit?: boolean;
  /** explosion look (renderer picks one from radius/heavy when unset) */
  variant?: 'grenade' | 'he' | 'cluster' | 'thermo';
}

export interface AirdropChoice {
  id: string;
  category: 'PROTOTYPE_GEAR' | 'DOCTRINE' | 'ATTACHMENT' | 'SUPPLY' | 'PERSONNEL';
  tag: string;
  title: string;
  subtitle: string;
  desc: string;
  svgKey: string;
  weaponId?: string;
  weaponMk?: 1 | 2 | 3;
  doctrineId?: DoctrineId;
  attachmentId?: string;
  bonusSalvage?: number;
  /** mission reward cards: supplies and people */
  mags?: number;
  medkits?: number;
  squadXp?: number;
  heal?: boolean;
}

/** pick 1 of 3: a dead boss's airdrop, or the reward of a mission (`mission` set) */
export interface RewardPick {
  isMajorBoss: boolean;
  choices: AirdropChoice[];
  mission?: { op: import('./sideops').SideOpId; upgraded: boolean };
}

/** Post-wave debrief: what each soldier did this wave; promotions wait until it is closed */
export interface WaveDebriefRow {
  operatorId: number;
  callsign: string;
  unitClass: import('../config/balance').SoldierClassId;
  portraitSeed: number;
  kills: number;
  xp: number;
  levelBefore: number;
  levelAfter: number;
  wounded: boolean;
}
export interface WaveDebrief {
  wave: number;
  /** day number as shown to the player (engine.dayLabel) */
  day: string;
  salvage: number;
  parts: number;
  sharedXp: number;
  grenades: string[];
  tierDrop: { baseId: string; tier: 1 | 2 | 3 } | null;
  fobHpPct: number;
  rows: WaveDebriefRow[];
  /** a district was just won by this wave */
  districtSecured: boolean;
  /** what the district's rule and its own infected did today */
  district?: { title: string | null; lines: string[] } | null;
}

export interface PromotionModalState {
  operatorId: number;
  mode: 'CLASS' | 'PERK';
  perkChoices?: SoldierPerkId[];
}

export interface DebugRow {
  operatorId: number;
  callsign: string;
  weaponName: string;
  hitPct: number;
  dpsByEnemy: Record<EnemyTypeId, number>;
}

export interface SelfTestResultRow {
  label: string;
  pvtMk1Actual: number;
  pvtMk1Target: number;
  pvtDiffPct: number;
  sgtMk2Actual: number;
  sgtMk2Target: number;
  sgtDiffPct: number;
  cptMk3Actual: number;
  cptMk3Target: number;
  cptDiffPct: number;
  flagged: boolean;
}

export interface UISnapshot {
  optic: OpticMode;
  /** the WHOT/BHOT palette the player picked (optic can differ while a night forces NVG/CCTV) */
  playerOptic: OpticMode;
  night: 'CLEAR' | 'FOG' | 'RAIN' | 'BLACKOUT' | 'JAMMED';
  /** the break: what the next day brings */
  forecast: import('./districts').DayForecast | null;
  /** narrow district: how many may man the wall (null = everyone), and the share of the horde that comes */
  wallCap: number | null;
  narrowHorde: number | null;
  thermalBattery: number;
  fovMode: FovMode;
  quality: QualityMode;
  gameSpeed: 1 | 2;
  muted: boolean;
  wave: number;
  phase: 'PREP' | 'COMBAT' | 'GAMEOVER';
  pausedByModal: boolean;
  scrap: number;
  parts: number;
  baseHp: number;
  baseMaxHp: number;
  wallLevel: number;
  fobLevels: Record<import('../config/fob').FobUpgradeId, number>;
  squadCap: number;
  ammoStock: number;
  ammoCap: number;
  grenadeCap: number;
  /** medkits in the FOB store; during a side op, how many the team may still use */
  medkits: number;
  turrets: TurretEntity[];
  mines: MineEntity[];
  mineCap: number;
  repairsThisWave: number;
  kills: number;
  bossesKilled: number;
  hostilesRemaining: number;
  cooldowns: { mortar: number; a10: number; flare: number; uav: number; napalm: number };
  fireDisciplineTimer: number;
  armedSupport: 'mortar' | 'a10' | 'napalm' | 'frag' | 'flash' | 'stun' | 'flare' | 'molotov' | 'mine1' | 'mine2' | 'mine3' | null;
  grenades: { frag: number; flash: number; stun: number; flare: number; molotov: number };
  uavTimer: number;
  lastRunIntel: number;
  lastTierDrop: { baseId: string; tier: 1 | 2 | 3 } | null;
  a10SortiesLeft: number;
  mgrs: string;
  nucActive: boolean;
  radioMessage: string;
  radioSeq: number;
  /** Most recent attachment drops (newest first) */
  lootFeed: { id: number; attachmentId: string; tier: 'basic' | 'tactical' | 'spec' | 'elite' | 'proto'; source: string; at: number }[];
  /** Side op in progress (loot farming between waves) */
  sideOp: import('./sideops').SideOpView | null;
  /** Mission 0 tutorial mission (S5) when running, else null */
  mission0: import('./mission0').Mission0View | null;
  /** OPERATION RECLAIM: the district op in progress (null = endless mode) */
  campaign: (import('./campaign').CampaignOp & { waveIndex: number; waveCount: number; missionDue: boolean; /** optional missions that can be played right now */ optionalOpen: import('./campaign').ZoneMission[]; nextMissionWave: number | null }) | null;
  campaignReport: import('./campaign').OpReport | null;
  salvageRunsLeft: number;
  sideOpUsedThisBreak: boolean;
  lastSideOpResult: import('./sideops').SideOpResult | null;
  doctrines: DoctrineId[];
  operators: OperatorEntity[];
  selectedOperatorId: number;
  inventoryWeapons: WeaponInstance[];
  /** a one-of-a-kind gun that just came in (guns.ts) */
  gunReveal: import('./guns').GunReveal | null;
  inventoryAttachments: { uid: string; baseId: string }[];
  activeBoss: {
    name: string;
    thaiName: string;
    hp: number;
    maxHp: number;
    type: EnemyTypeId;
    armor: number;
    /** a full boss, not a mini-boss */
    major: boolean;
    /** S6: Nest boss tag (ต้นน้ำ-NN / ต้นน้ำ-17) */
    storyTag?: string | null;
  } | null;
  /** S6: Hive final boss 3-phase narrative state (null outside Hive boss wave) */
  hiveBoss: import('./bossStory').HiveBossView | null;
  pendingAirdrop: RewardPick | null;
  pendingPromotionModal: PromotionModalState | null;
  pendingDebrief: WaveDebrief | null;
  activeStrikesCount: number;
  wavePressureRatio: number;
  squadDpsVsSham: number;
  waveRequiredDps: number;
}
