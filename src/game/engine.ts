import {
  AIRDROP_WEIGHTS,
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
  DOCTRINES,
  DOCTRINE_BY_ID,
  ECONOMY,
  ENEMIES,
  hasClassSkill,
  MK_TIERS,
  OPERATOR_CALLSIGNS,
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
} from '../config/balance';
import { LITE_RENDER } from './device';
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
  TIER_DROP_ODDS,
  WEAPON_TIERS,
} from './meta';
import {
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
  markBlackSiteUsed,
  type SideOpId,
  type SideOpResult,
  type SideOpView,
} from './sideops';
import type {
  AcidGlobEntity,
  AirdropChoice,
  DebugRow,
  DelayedStrikeEntity,
  EnemyEntity,
  OperatorEntity,
  ProjectileEntity,
  PromotionModalState,
  ThermalEvent,
  UISnapshot,
  WeaponInstance,
} from './types';

export const FIXED_DT = 1 / 30;

export type GrenadeType = 'frag' | 'flash' | 'stun';

/** Hand-thrown ordnance (from the nearest operator to the designated point) */
export const GRENADES: Record<GrenadeType, { name: string; th: string; cost: number; radius: number; fuse: number; maxRange: number }> = {
  frag: { name: 'M67 FRAG', th: 'ระเบิดสังหาร', cost: 45, radius: 6, fuse: 1.4, maxRange: 38 },
  flash: { name: 'M84 FLASHBANG', th: 'ระเบิดแสง', cost: 35, radius: 8, fuse: 1.2, maxRange: 38 },
  stun: { name: 'CONCUSSION', th: 'ระเบิดสั่นสะเทือน', cost: 35, radius: 9, fuse: 1.3, maxRange: 38 },
};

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

export type NightCondition = 'CLEAR' | 'FOG' | 'RAIN' | 'BLACKOUT';

export const NIGHTS: Record<NightCondition, { code: string; name: string; th: string }> = {
  CLEAR: { code: 'CLR', name: 'CLEAR NIGHT', th: 'ฟ้าเปิด ทัศนวิสัยปกติ' },
  FOG: { code: 'FOG', name: 'GROUND FOG', th: 'หมอกลง ระยะตรวจจับความร้อนเหลือ ~40 ม. · HIT -6' },
  RAIN: { code: 'RAIN', name: 'HEAVY RAIN', th: 'ฝนตกหนัก คอนทราสต์ความร้อนต่ำ · HIT -8 · ระยะ ~70 ม.' },
  BLACKOUT: { code: 'BATT', name: 'THERMAL CORE FAILING', th: 'แบตกล้องความร้อนใกล้หมด หมดแล้วถูกบังคับใช้ NVG' },
};

export class GameEngine {
  public optic: OpticMode = 'whot';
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

  public cooldowns = { mortar: 0, a10: 0, flare: 0, uav: 0 };
  public a10SortiesThisWave = 0;
  public grenades: Record<GrenadeType, number> = { frag: 1, flash: 0, stun: 0 };
  public uavTimer = 0;
  /** Special night for the current wave (rolled at wave start, cleared on wave clear) */
  public night: NightCondition = 'CLEAR';
  /** Thermal core battery % (only drains on BLACKOUT nights while a FLIR mode is active) */
  public thermalBattery = 100;
  public lastRunIntel = 0;
  public lastTierDrop: { baseId: string; tier: 1 | 2 | 3 } | null = null;
  public fireDisciplineTimer = 0;
  public armedSupport: 'mortar' | 'a10' | GrenadeType | null = null;

  public laserActive = false;
  public laserWorldX = 0;
  public laserWorldZ = -35;
  public mgrs = '47Q 7280 1980';

  public nucActive = false;
  public radioMessage = 'Sector Corridor-B clear. Ready for deployment.';
  public radioSeq = 0;

  public doctrines: DoctrineId[] = [];
  public operators: OperatorEntity[] = [];
  public selectedOperatorId = 0;

  public inventoryWeapons: WeaponInstance[] = [];
  public inventoryAttachments: { uid: string; baseId: string }[] = [];

  public enemies: EnemyEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public acidGlobs: AcidGlobEntity[] = [];
  public delayedStrikes: DelayedStrikeEntity[] = [];
  public spawnQueue: { type: EnemyTypeId; delay: number; vanguard?: boolean }[] = [];
  public spawnElapsed = 0;

  public pendingAirdrop: { isMajorBoss: boolean; choices: AirdropChoice[] } | null = null;
  public pendingPromotionModal: PromotionModalState | null = null;
  private promotionQueue: PromotionModalState[] = [];

  public thermalEvents: ThermalEvent[] = [];
  public agcWhiteoutPulse = 0;

  // ---- side ops (see sideops.ts)
  public sideOp: {
    id: SideOpId;
    timeLeft: number | null;
    convoyHp: number | null;
    haul: { attachmentId: string; tier: AttachmentTier }[];
    kia: string[];
    elapsed: number;
  } | null = null;
  public salvageRunsLeft: number = SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
  public sideOpUsedThisBreak = false;
  public lastSideOpResult: SideOpResult | null = null;
  private reserveOps: OperatorEntity[] = [];
  private hpWaveBonus = 0;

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

  public resetGame() {
    this.wave = 1;
    this.phase = 'PREP';
    this.pausedByModal = false;
    this.gameSpeed = 1;
    this.scrap = ECONOMY.STARTING_SCRAP;
    this.parts = ECONOMY.STARTING_PARTS;
    this.baseHp = ECONOMY.BASE_MAX_HP;
    this.baseMaxHp = ECONOMY.BASE_MAX_HP;
    this.wallLevel = 1;
    this.repairsThisWave = 0;
    this.kills = 0;
    this.bossesKilled = 0;
    this.waveTotalXp = 0;

    this.cooldowns = { mortar: 0, a10: 0, flare: 0, uav: 0 };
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
    this.pendingPromotionModal = null;
    this.promotionQueue = [];
    this.thermalEvents = [];
    this.agcWhiteoutPulse = 0;

    this.operators = [
      // Round 12: everyone deploys with a sidearm only; rifles are bought or looted
      this.createOperator(0, OPERATOR_CALLSIGNS[0], 'G19', 101),
      this.createOperator(1, OPERATOR_CALLSIGNS[1], 'M9A4', 202),
      this.createOperator(2, OPERATOR_CALLSIGNS[2], 'G19', 303),
    ];
    // ---- permanent COMMAND UPGRADES applied at the start of every run
    if (metaExtraOperator()) this.operators.push(this.createOperator(3, OPERATOR_CALLSIGNS[3], 'M9A4', 404));
    this.lootFeed = [];
    this.sideOp = null;
    this.salvageRunsLeft = SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
    this.sideOpUsedThisBreak = false;
    this.lastSideOpResult = null;
    this.reserveOps = [];
    this.hpWaveBonus = 0;
    this.scrap += metaStartSalvage();
    this.parts += metaStartParts();
    this.baseMaxHp = Math.round(ECONOMY.BASE_MAX_HP * (1 + metaFobHpPct() / 100));
    this.baseHp = this.baseMaxHp;
    const n = metaStartGrenades();
    this.grenades = { frag: 1 + n, flash: n, stun: n };
    this.cooldowns.uav = 0;
    this.lastRunIntel = 0;
    this.selectedOperatorId = 0;
    this.repositionOperators();

    // Small starter kit in storage + every permanently recovered (vault) weapon is re-issued
    this.inventoryWeapons = getMeta().vault.map((v) => ({ ...this.createWeapon(v.baseId, 1), tier: v.tier, vaultUid: v.uid }));
    this.inventoryAttachments = [this.createAttachment('peq15')];

    this.showRadio('Corridor-B fortified (130m). Squad standing by.');
    this.notifyUI(true);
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
    const count = this.operators.length;
    const m2Op = this.operators.find((o) => o.weapon?.baseId === 'M2');
    const others = this.operators.filter((o) => o !== m2Op);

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
      this.operators.forEach((op, idx) => {
        op.x = startX + step * (idx + 1);
        op.z = WAVE_CONFIG.OPERATOR_Z;
      });
    }
  }

  public setOptic(mode: OpticMode) {
    if (mode !== 'nvg' && this.night === 'BLACKOUT' && this.thermalBattery <= 0) {
      this.showRadio('THERMAL CORE DEPLETED — FLIR UNAVAILABLE UNTIL THE WAVE IS CLEARED. NVG ONLY.');
      SoundEngine.playClick(300);
      return;
    }
    this.optic = mode;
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

  public setOperatorPriority(opId: number, mode: TargetPriority) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return;
    op.targetMode = mode;
    SoundEngine.playClick(640);
    this.notifyUI(true);
  }

  public setLaserCoords(worldX: number, worldZ: number) {
    this.laserWorldX = Math.max(-WAVE_CONFIG.CORRIDOR_HALF_W, Math.min(WAVE_CONFIG.CORRIDOR_HALF_W, worldX));
    this.laserWorldZ = Math.max(-WAVE_CONFIG.CORRIDOR_LENGTH, Math.min(WAVE_CONFIG.BARRICADE_Z - 1, worldZ));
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

  public armSupport(type: 'mortar' | 'a10') {
    SoundEngine.init();
    if (this.cooldowns[type] > 0) return;
    // Fire support is a scarce asset: salvage cost, A-10 unlock wave and limited sorties per wave
    if (this.armedSupport !== type) {
      const cost = type === 'mortar' ? SUPPORTS.MORTAR.cost : SUPPORTS.A10.cost;
      if (type === 'a10' && this.wave < SUPPORTS.A10.unlockWave) {
        this.showRadio(`HAWG FLIGHT UNAVAILABLE UNTIL WAVE ${SUPPORTS.A10.unlockWave}`);
        this.notifyUI(true);
        return;
      }
      if (type === 'a10' && this.a10SortiesThisWave >= this.skillStats().a10PerWave) {
        this.showRadio('HAWG-11 WINCHESTER — NO MORE SORTIES THIS WAVE');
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

  public buyGrenade(type: GrenadeType) {
    const g = GRENADES[type];
    if (this.scrap < g.cost) return;
    this.scrap -= g.cost;
    this.grenades[type]++;
    SoundEngine.playUpgrade();
    this.notifyUI(true);
  }

  private pendingNades: { type: GrenadeType; x: number; z: number; timer: number }[] = [];

  private throwGrenade(type: GrenadeType, x: number, z: number) {
    if (this.grenades[type] <= 0) return;
    // thrown by the closest operator; hand-throw range is limited
    const thrower = [...this.operators].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    const g = GRENADES[type];
    if (thrower && Math.hypot(thrower.x - x, thrower.z - z) > g.maxRange) {
      const k = g.maxRange / Math.hypot(thrower.x - x, thrower.z - z);
      x = thrower.x + (x - thrower.x) * k;
      z = thrower.z + (z - thrower.z) * k;
      this.showRadio(`OUT OF THROWING RANGE — ${g.name} LANDS SHORT (${g.maxRange}M)`);
    } else {
      this.showRadio(`${thrower?.callsign.split(' ')[0] ?? 'OPERATOR'}: ${type === 'frag' ? 'FRAG OUT!' : type === 'flash' ? 'FLASHBANG OUT!' : 'CONCUSSION OUT!'}`);
    }
    this.grenades[type]--;
    this.pendingNades.push({ type, x, z, timer: g.fuse });
    this.armedSupport = null;
    this.notifyUI(true);
  }

  private updateGrenades(dt: number) {
    const sk = this.skillStats();
    for (let i = this.pendingNades.length - 1; i >= 0; i--) {
      const n = this.pendingNades[i];
      n.timer -= dt;
      if (n.timer > 0) continue;
      this.pendingNades.splice(i, 1);
      const r = GRENADES[n.type].radius * sk.nadeRadiusMult;
      if (n.type === 'frag') {
        SoundEngine.playExplosion(false);
        this.agcWhiteoutPulse = Math.min(1, this.agcWhiteoutPulse + 0.45);
        this.thermalEvents.push({ type: 'explosion', x: n.x, y: 0.2, z: n.z, radius: r * 0.7, heavy: false });
        this.thermalEvents.push({ type: 'crater', x: n.x, y: 0.03, z: n.z, radius: 1.1 });
        this.applyExplosiveDamage(n.x, n.z, r * 0.55, r, 210 * sk.fragDmgMult, 25);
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
  public startNextWave() {
    if (this.phase !== 'PREP') return;
    SoundEngine.init();
    SoundEngine.playWaveStart();

    this.phase = 'COMBAT';
    this.waveTotalXp = 0;
    this.repairsThisWave = 0;
    this.a10SortiesThisWave = 0;

    const w = this.wave;
    const count = WAVE_CONFIG.baseEnemyCount(w);
    // Special nights: from wave 3, not on boss waves
    this.thermalBattery = 100;
    this.night = 'CLEAR';
    if (w >= 3 && w % 5 !== 0 && Math.random() < 0.45) {
      const pool: NightCondition[] = ['FOG', 'RAIN', 'BLACKOUT'];
      this.night = pool[Math.floor(Math.random() * pool.length)];
    }
    const windowSec = WAVE_CONFIG.spawnWindow(w);
    const weights = WAVE_CONFIG.waveMixWeights(w);
    const mix = Object.entries(weights) as [EnemyTypeId, number][];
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
      if (i < vanguardCount) {
        queue.push({ type: type === 'ARMR' || type === 'BOMB' ? 'SHAM' : type, delay: i * 0.18, vanguard: true });
      } else {
        if (surgeLeft <= 0) {
          surgeLeft = 6 + Math.floor(Math.random() * 9);
          const frac = (i - vanguardCount) / Math.max(1, count - vanguardCount);
          surgeT = Math.max(surgeT, 0.9 + frac * activeWindow);
        }
        surgeLeft--;
        surgeT += 0.08 + Math.random() * 0.18;
        queue.push({ type, delay: surgeT });
      }
    }

    const isMajorBoss = w % 10 === 0;
    const isMiniBoss = w % 10 === 5;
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
      this.showRadio(
        this.night === 'CLEAR'
          ? `WAVE ${String(w).padStart(2, '0')} CONTACTS ENTERING KILL-ZONE — WEAPONS FREE.`
          : `WAVE ${String(w).padStart(2, '0')} · ${NIGHTS[this.night].name} — ${NIGHTS[this.night].th}`
      );
    }

    queue.sort((a, b) => a.delay - b.delay);
    this.spawnQueue = queue;
    this.spawnElapsed = 0;
    this.notifyUI(true);
  }

  private spawnEnemy(type: EnemyTypeId, overrideX?: number, overrideZ?: number) {
    const def = ENEMIES[type];
    const w = this.wave + this.hpWaveBonus;
    let hp = def.hp;
    if (type === 'JUG') {
      hp = Math.round(def.hp * WAVE_CONFIG.juggernautHpMult(w));
    } else if (type === 'TYR') {
      hp = Math.round(def.hp * WAVE_CONFIG.tyrantHpMult(w));
    } else {
      hp = Math.round(def.hp * WAVE_CONFIG.hpMult(w));
    }

    const laneX =
      overrideX !== undefined
        ? overrideX
        : type === 'JUG' || type === 'TYR'
        ? (Math.random() - 0.5) * 4
        : (Math.random() - 0.5) * (WAVE_CONFIG.CORRIDOR_HALF_W * 1.72);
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
      armor: def.armor,
      baseSpeed: def.speed,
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
      salvageReward: def.salvage,
      xpReward: def.xp,
      isBoss: !!def.isBoss,
      isMiniBoss: !!def.isMiniBoss,
    });
  }

  // ============================================================================
  // FIXED-TIMESTEP SIMULATION (30 Hz)
  // ============================================================================
  public advanceFrame(realDt: number) {
    if (this.phase === 'GAMEOVER' || this.pausedByModal || this.pendingAirdrop || this.pendingPromotionModal) {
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
    // Decay AGC whiteout
    if (this.agcWhiteoutPulse > 0) {
      this.agcWhiteoutPulse = Math.max(0, this.agcWhiteoutPulse - dt * 1.35);
    }

    // Cooldowns
    if (this.uavTimer > 0) this.uavTimer = Math.max(0, this.uavTimer - dt);
    this.updateGrenades(dt);
    this.updateWeather(dt);
    for (const k of ['mortar', 'a10', 'flare', 'uav'] as const) {
      if (this.cooldowns[k] > 0) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    }
    if (this.fireDisciplineTimer > 0) {
      this.fireDisciplineTimer = Math.max(0, this.fireDisciplineTimer - dt);
    }

    // Spawner
    if (this.phase === 'COMBAT') {
      this.spawnElapsed += dt;
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].delay <= this.spawnElapsed) {
        const next = this.spawnQueue.shift()!;
        const vanguardZ = next.vanguard ? -(46 + Math.random() * 13) : undefined;
        this.spawnEnemy(next.type, undefined, vanguardZ);
      }
    }

    // Delayed strikes (Mortar / A-10)
    this.updateDelayedStrikes(dt);

    // Operators
    this.updateOperators(dt);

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

      if (s.type === 'mortar') {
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
          if (Math.abs(e.x - s.x) <= halfWid + e.radius + 1.5 && Math.abs(e.z - s.z) <= halfLen + e.radius) {
            // Each target in strip catches ~10–14 rounds of 30mm depending on size
            const roundsHit = e.isBoss ? 22 : e.isMiniBoss ? 18 : 8;
            const rawDmg = Math.min(totalStripDmg, roundsHit * SUPPORTS.A10.damagePerRound) * this.skillStats().a10DmgMult;
            const effArmor = e.type === 'RIOT' ? ENEMIES.RIOT.topExplosiveArmor ?? 25 : e.armor;
            const armorFactor = computeArmorFactor(effArmor, SUPPORTS.A10.pen);
            this.damageEnemy(e, rawDmg * armorFactor, null, false, 0, -1);
          }
        }
        this.showRadio('BRRRRRRT! HAWG-11 30MM STRAFE COMPLETE.');
        this.delayedStrikes.splice(i, 1);
      }
    }
  }

  /** Launcher round impact: blast at (x, z), credited to the shooter for XP / kills via damageEnemy */
  private detonateRound(b: ProjectileEntity, x: number, z: number) {
    const r = b.splash ?? 3;
    const owner = this.operators.find((o) => o.id === b.ownerId) ?? null;
    this.thermalEvents.push({ type: 'explosion', x, y: 0.3, z, radius: r, heavy: r >= 4 });
    SoundEngine.playExplosion(r >= 4);
    this.agcWhiteoutPulse = Math.max(this.agcWhiteoutPulse, r >= 4 ? 0.4 : 0.22);
    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (!e) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > r + e.radius) continue;
      const fall = d <= r * 0.45 + e.radius ? 1 : 0.55;
      const effArmor = e.type === 'RIOT' ? ENEMIES.RIOT.topExplosiveArmor ?? 25 : e.armor;
      const dmg = b.dmg * fall * computeArmorFactor(effArmor, b.pen) * explosiveMult(e.type);
      if (owner) {
        owner.shotsHit++;
        owner.damageDealt += dmg;
      }
      this.damageEnemy(e, dmg, owner, false, e.x - x, e.z - z);
    }
  }

  private applyExplosiveDamage(x: number, z: number, innerR: number, outerR: number, damage: number, pen: number) {
    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      const d = Math.hypot(e.x - x, e.z - z);
      if (d <= outerR + e.radius) {
        const mult = d <= innerR + e.radius ? 1.0 : SUPPORTS.MORTAR.outerDamageMult;
        // Riot shield is frontal only; explosives hit from above with armor 25
        const effArmor = e.type === 'RIOT' ? ENEMIES.RIOT.topExplosiveArmor ?? 25 : e.armor;
        const armorFactor = computeArmorFactor(effArmor, pen);
        this.damageEnemy(e, damage * mult * armorFactor * explosiveMult(e.type), null, false, 0, -1);
      }
    }
  }

  /** Sensor/accuracy modifiers from the current special night */
  public weatherMods(): { sensorRange: number; hitPenalty: number } {
    if (this.phase !== 'COMBAT') return { sensorRange: 999, hitPenalty: 0 };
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
    if (this.phase !== 'COMBAT' || this.night !== 'BLACKOUT' || this.optic === 'nvg') return;
    if (this.thermalBattery <= 0) return;
    const before = this.thermalBattery;
    this.thermalBattery = Math.max(0, this.thermalBattery - dt * (100 / 38));
    if (before > 25 && this.thermalBattery <= 25) this.showRadio('THERMAL CORE 25% — SWAP TO NVG [3] TO SAVE WHAT IS LEFT.');
    if (this.thermalBattery <= 0) {
      this.optic = 'nvg';
      SoundEngine.playClick(300);
      this.showRadio('THERMAL CORE DEPLETED! SENSOR FORCED TO NVG.');
      this.notifyUI(true);
    }
  }

  private updateOperators(dt: number) {
    const rapid = this.fireDisciplineTimer > 0;

    for (const op of this.operators) {
      if (op.acidDebuffTimer > 0) op.acidDebuffTimer = Math.max(0, op.acidDebuffTimer - dt);
      if (op.muzzleFlash > 0) op.muzzleFlash = Math.max(0, op.muzzleFlash - dt);
      if (op.recoilOffset > 0) op.recoilOffset = Math.max(0, op.recoilOffset - dt * 2.6);
      // Exponential barrel cooling (§C2)
      op.barrelHeat *= Math.exp(-0.22 * dt);

      // no weapon, or back from a side op badly hurt (sits this main wave out)
      if (!op.weapon || (op.wounded && !this.sideOp)) {
        op.currentHitPct = 0;
        op.currentTargetId = null;
        continue;
      }

      let stats = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, rapid);
      // Innate class skills that change the gun's rhythm
      const beltFeed = hasClassSkill(op, 'belt_feed') && (op.sustainFire ?? 0) >= 3;
      const lastStand = hasClassSkill(op, 'last_stand') && this.baseHp < this.baseMaxHp * 0.35;
      if (beltFeed || lastStand) {
        const rpmMult = (beltFeed ? 1.2 : 1) * (lastStand ? 1.25 : 1);
        stats = { ...stats, rpm: Math.round(stats.rpm * rpmMult), reload: lastStand ? +(stats.reload * 0.7).toFixed(2) : stats.reload };
      }
      const weather = this.weatherMods();
      const maxFireDist = Math.min(stats.range * CAPS.MAX_OVER_RANGE_MULT, weather.sensorRange);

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

      // Acquire target
      let target: EnemyEntity | null = null;
      let targetIsDesignated = false;

      if (this.laserActive) {
        let bestLaserDist: number = SUPPORTS.IR_DESIGNATOR.radius;
        for (const e of this.enemies) {
          const dOp = Math.hypot(e.x - op.x, e.z - op.z);
          if (dOp > maxFireDist) continue;
          const dLaser = Math.hypot(e.x - this.laserWorldX, e.z - this.laserWorldZ);
          if (dLaser <= bestLaserDist) {
            bestLaserDist = dLaser;
            target = e;
            targetIsDesignated = true;
          }
        }
      }

      const priority = hasClassSkill(op, 'priority_target');
      if (!target) {
        let bestScore = -Infinity;
        for (const e of this.enemies) {
          const dOp = Math.hypot(e.x - op.x, e.z - op.z);
          if (dOp > maxFireDist) continue;
          let score = 0;
          if (op.targetMode === 'CLOSEST') score = -dOp;
          else if (op.targetMode === 'STRONGEST') score = e.maxHp * 2 - dOp;
          else score = e.baseSpeed * 20 - dOp;
          if (priority && (e.type === 'BOMB' || e.type === 'SPIT' || e.type === 'ARMR')) score += 1000;
          if (score > bestScore) {
            bestScore = score;
            target = e;
          }
        }
      }

      if (target) {
        const dist = Math.hypot(target.x - op.x, target.z - op.z);
        const enemyDef = ENEMIES[target.type];
        const leads = this.operators.filter((o) => hasClassSkill(o, 'volley_lead')).length;
        const hitPct = Math.max(
          CAPS.HIT_MIN,
          Math.min(
            CAPS.HIT_MAX,
            computeHitChancePct(stats, dist, {
              isDesignated: targetIsDesignated,
              enemyHitPenaltyPp: enemyDef.hitPenaltyPp ?? 0,
            }) +
              leads * 3 -
              weather.hitPenalty
          )
        );
        op.currentTargetId = target.id;
        op.currentHitPct = hitPct;
        op.currentTargetDist = Math.round(dist);

        const aimYaw = Math.atan2(target.x - op.x, target.z - op.z);
        op.yaw = aimYaw;

        if (op.fireCooldown <= 0) {
          this.fireOperatorWeapon(op, stats, aimYaw, target, hitPct, dist);
          op.ammo--;
          op.burstRemaining--;

          if (op.ammo <= 0) {
            op.reloading = stats.reload;
            op.reloadDuration = stats.reload;
            op.burstRemaining = stats.burst;
            this.thermalEvents.push({ type: 'mag_drop', x: op.x, y: 1.15, z: op.z, yaw: aimYaw });
            SoundEngine.playReload();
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
        if (hasClassSkill(op, 'combat_reload') && op.ammo < stats.mag * 0.5) {
          op.reloading = stats.reload;
          op.reloadDuration = stats.reload;
          op.burstRemaining = stats.burst;
          this.thermalEvents.push({ type: 'mag_drop', x: op.x, y: 1.15, z: op.z, yaw: op.yaw });
          SoundEngine.playReload();
        }
      }
    }
  }

  private fireOperatorWeapon(
    op: OperatorEntity,
    stats: ReturnType<typeof computeEffectiveWeaponStats>,
    baseYaw: number,
    target: EnemyEntity,
    hitPct: number,
    distToTarget: number
  ) {
    op.muzzleFlash = stats.suppressed ? 0.015 : 0.05;
    op.recoilOffset = stats.category === 'SNIPER' || stats.category === 'SHOTGUN' ? 0.24 : 0.14;
    const heatPerShot = stats.category === 'LMG' ? 0.065 : stats.category === 'SNIPER' ? 0.14 : 0.05;
    op.barrelHeat = Math.min(1.0, op.barrelHeat + heatPerShot);

    const wDef = WEAPON_BY_ID[stats.weaponId];
    SoundEngine.playGunshot(wDef?.category ?? 'AR', stats.suppressed, stats.weaponId === 'M2' || stats.weaponId === 'M82');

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

    const hitProb = hitPct / 100;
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
        dmg: stats.dmgPerPellet,
        pen: stats.pen,
        critChance: stats.critPct / 100,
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

      let hit = false;
      if (!b.isIntentionalMiss) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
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
            }
            // weak points: weapon class × ammo type (see WEAKNESS)
            const weakMult = weaknessMult(e.type, b.cat, b.ammo);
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

      if (hit || b.traveled >= b.missDist || b.traveled >= b.maxRange || b.z < -WAVE_CONFIG.CORRIDOR_LENGTH - 5) {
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

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    owner: OperatorEntity | null,
    isCrit: boolean,
    dirX: number,
    dirZ: number
  ) {
    e.hp -= dmg;
    e.hitFlinch = 0.25;
    this.thermalEvents.push({
      type: 'blood',
      x: e.x,
      y: e.isBoss ? 2.4 : 1.35,
      z: e.z,
      dirX,
      dirZ,
      isCrit,
    });

    // Juggernaut charge at <50% HP
    if (e.type === 'JUG' && !e.chargeTriggered && e.hp > 0 && e.hp < e.maxHp * (ENEMIES.JUG.chargeHpPct ?? 0.5)) {
      e.chargeTriggered = true;
      e.chargeTimer = ENEMIES.JUG.chargeDuration ?? 4.0;
      this.showRadio('WARNING: JUGGERNAUT CHARGING AT 2X SPEED!');
    }

    // Tyrant armor break at <40% HP
    if (e.type === 'TYR' && !e.armorBroken && e.hp > 0 && e.hp < e.maxHp * (ENEMIES.TYR.armorBreakHpPct ?? 0.4)) {
      e.armorBroken = true;
      e.armor = ENEMIES.TYR.brokenArmor ?? 55;
      this.showRadio('TYRANT CARAPACE SHATTERED! ARMOR REDUCED TO 55.');
    }

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx === -1) return;
      this.enemies.splice(idx, 1);
      this.kills++;
      this.scrap += e.salvageReward;
      this.waveTotalXp += e.xpReward;

      const def = ENEMIES[e.type];
      if (def.partsGuaranteed) {
        this.parts += def.partsGuaranteed;
      } else if (def.partsDropChance && Math.random() < def.partsDropChance) {
        this.parts += 1;
      }

      if (owner) {
        owner.kills++;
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
      });

      if (e.type === 'BOMB') this.detonateBomber(e, false);
      this.rollLoot(e);

      if (e.isBoss || e.isMiniBoss) {
        this.bossesKilled++;
        SoundEngine.playExplosion(true);
        this.agcWhiteoutPulse = 0.85;
        this.thermalEvents.push({ type: 'explosion', x: e.x, y: 0.4, z: e.z, radius: 5.5, heavy: true });
        if (!this.sideOp) this.openBossAirdrop(e.isBoss);
      }
    }
  }

  /** Round 12 loot: attachment classes above BASIC only come from kills (see LOOT_TABLES) */
  public lootFeed: { id: number; attachmentId: string; tier: AttachmentTier; source: string; at: number }[] = [];
  private lootSeq = 0;
  /** Launchers are never sold: a mini-boss / boss (or a good side op) may leave one behind */
  private rollLauncher(chance: number, source: string) {
    if (Math.random() >= chance) return;
    const pool = WEAPONS.filter((w) => w.category === 'LAUNCHER' && w.unlockWave <= this.wave + 2);
    if (!pool.length) return;
    // the heavier the launcher, the rarer
    const weights = pool.map((w) => (w.rarity === 'proto' ? 1 : w.rarity === 'tier1' ? 2.5 : 5));
    let r = Math.random() * weights.reduce((s, v) => s + v, 0);
    const def = pool.find((_, i) => (r -= weights[i]) <= 0) ?? pool[0];
    this.inventoryWeapons.push(this.createWeapon(def.id, 1));
    SoundEngine.playUpgrade(true);
    this.showRadio(`RARE WEAPON RECOVERED // ${def.name} — FROM ${source}`);
  }

  private rollLoot(e: EnemyEntity) {
    if (e.isBoss || e.isMiniBoss) this.rollLauncher(e.isBoss ? 0.45 : this.sideOp ? 0.3 : 0.2, ENEMIES[e.type].name.toUpperCase());
    const table: keyof typeof LOOT_TABLES = e.isBoss ? 'boss' : e.isMiniBoss ? 'miniboss' : e.type === 'SHAM' || e.type === 'RUN' ? 'common' : 'special';
    const t = LOOT_TABLES[table];
    // side ops are where loot is farmed: higher odds, and a Salvage Run gets richer the longer it lasts
    let chance = t.chance;
    let useTable: keyof typeof LOOT_TABLES = table;
    if (this.sideOp) {
      const frac = this.sideOp.id === 'salvage' ? Math.min(1, this.sideOp.elapsed / (SIDE_OPS.salvage.duration ?? 75)) : 0.5;
      chance = Math.min(1, chance * (this.sideOp.id === 'blacksite' ? 6 : 4 + frac * 6));
      if (table === 'common' && frac > 0.6) useTable = 'special';
    }
    if (Math.random() >= chance) return;
    for (let i = 0; i < t.rolls; i++) {
      const tier = rollLootTier(useTable);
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
      // no wire out there: the blast catches the team
      for (const op of [...this.operators]) if (Math.abs(op.x - e.x) < r * 2.2) this.hurtOperator(op, 40);
      if (this.sideOp.convoyHp !== null) this.sideOp.convoyHp = Math.max(0, this.sideOp.convoyHp - 60);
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
      this.damageEnemy(o, (def.blastDamage ?? 260) * fall * computeArmorFactor(o.armor, 40) * explosiveMult(o.type), null, false, o.x - e.x, o.z - e.z);
    }
    if (this.baseHp <= 0) this.triggerGameOver();
  }

  private updateAcidGlobs(dt: number) {
    for (let i = this.acidGlobs.length - 1; i >= 0; i--) {
      const g = this.acidGlobs[i];
      g.progress += dt / g.duration;
      const t = Math.min(1, g.progress);
      g.x = g.startX + (g.targetX - g.startX) * t;
      g.z = g.startZ + (g.targetZ - g.startZ) * t;
      g.y = 1.4 + Math.sin(t * Math.PI) * 5.2;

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

  private updateEnemies(dt: number) {
    const stopZ = WAVE_CONFIG.BARRICADE_Z - 1.3;
    const wireSlow = Math.min(0.35, (this.wallLevel - 1) * 0.06);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue; // a bloater blast earlier in this pass may have removed contacts
      const def = ENEMIES[e.type];

      if (e.suppressionTimer > 0) e.suppressionTimer = Math.max(0, e.suppressionTimer - dt);
      if (e.vulnerabilityTimer > 0) e.vulnerabilityTimer = Math.max(0, e.vulnerabilityTimer - dt);
      if (e.hitFlinch > 0) e.hitFlinch = Math.max(0, e.hitFlinch - dt * 2.2);
      if (e.chargeTimer > 0) e.chargeTimer = Math.max(0, e.chargeTimer - dt);
      if (e.slowTimer && e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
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
            const sx = Math.max(-WAVE_CONFIG.CORRIDOR_HALF_W + 1, Math.min(WAVE_CONFIG.CORRIDOR_HALF_W - 1, e.x + (Math.random() - 0.5) * 7));
            const sz = Math.max(-WAVE_CONFIG.CORRIDOR_LENGTH, e.z - 2 - Math.random() * 4);
            this.spawnEnemy('SHAM', sx, sz);
          }
          this.showRadio('TYRANT SUMMONED 6 SHAMBLERS!');
        }
      }

      // Spitter ranged acid attack at <= 28m
      if (e.type === 'SPIT' && Math.abs(e.z - WAVE_CONFIG.BARRICADE_Z) <= (def.spitRange ?? 28)) {
        e.spitCd -= dt;
        if (e.spitCd <= 0) {
          e.spitCd = def.spitInterval ?? 3.0;
          // Target unsuppressed operator with highest damage dealt
          let targetOp: OperatorEntity | null = null;
          let maxDmg = -1;
          for (const op of this.operators) {
            if (!op.weapon) continue;
            const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
            if (st.suppressed) continue; // SOCOM RC2 Suppressor synergy!
            if (op.damageDealt > maxDmg) {
              maxDmg = op.damageDealt;
              targetOp = op;
            }
          }
          this.acidGlobs.push({
            id: this.projIdCounter++,
            x: e.x,
            y: 1.5,
            z: e.z,
            startX: e.x,
            startZ: e.z,
            targetX: targetOp ? targetOp.x : e.x,
            targetZ: targetOp ? targetOp.z : WAVE_CONFIG.BARRICADE_Z,
            targetOpId: targetOp ? targetOp.id : null,
            progress: 0,
            duration: 0.75,
            damage: def.spitDamage ?? 18,
          });
        }
      }

      const stopDist = e.type === 'SPIT' ? -(def.spitRange ?? 28) * 0.75 : stopZ - e.radius;

      if (e.z < stopDist) {
        const nearWire = stopZ - e.z < 5.0;
        let spd = e.baseSpeed;
        if (e.chargeTimer > 0) spd *= ENEMIES.JUG.chargeSpeedMult ?? 2.0;
        if (e.suppressionTimer > 0 && e.type === 'RUN') spd *= 1 - CLASSES.GUNNER.runnerSlowPct / 100;
        if (e.slowTimer && e.slowTimer > 0) spd *= 0.4; // concussed
        if (nearWire) spd *= 1 - wireSlow;

        // Smooth pursuit: each contact steers toward a lane point and only occasionally re-picks it,
        // so heading changes are gentle arcs that match the run/walk cycle (no sinusoidal zig-zag).
        const isRunner = e.type === 'RUN' || e.type === 'BOMB';
        e.steerTimer = (e.steerTimer ?? Math.random() * 2) - dt;
        if (e.steerTimer <= 0) {
          const drift = isRunner ? 2.6 : 1.2;
          e.laneX += (Math.random() - 0.5) * 2 * drift;
          // Close to the wire everybody funnels a little toward the centre of the barricade
          if (e.z > -14) e.laneX *= 0.85;
          e.steerTimer = isRunner ? 1.6 + Math.random() * 2.2 : 3 + Math.random() * 4;
        }
        const hw = WAVE_CONFIG.CORRIDOR_HALF_W - e.radius - 0.5;
        e.laneX = Math.max(-hw, Math.min(hw, e.laneX));
        const maxLat = spd * (isRunner ? 0.3 : 0.22);
        const wantVx = Math.max(-maxLat, Math.min(maxLat, (e.laneX - e.x) * 0.9));
        e.vx = (e.vx ?? 0) + (wantVx - (e.vx ?? 0)) * Math.min(1, dt * 2.5);
        // Keep total ground speed constant: lateral motion is taken out of forward motion
        const fwd = Math.sqrt(Math.max(0, spd * spd - e.vx * e.vx));
        e.z += fwd * dt;
        e.x = Math.max(-hw, Math.min(hw, e.x + e.vx * dt));
        e.stridePhase += dt * spd * 3.2;

        // Thermal footprints (§C2)
        e.footprintTimer -= dt;
        if (e.footprintTimer <= 0) {
          e.footprintTimer = e.type === 'RUN' ? 0.5 : 1.1;
          this.thermalEvents.push({ type: 'footprint', x: e.x, y: 0.02, z: e.z });
        }
      } else if (e.type === 'BOMB') {
        this.enemies.splice(i, 1);
        this.detonateBomber(e, true);
        if (this.phase === 'GAMEOVER') return;
      } else if (e.type !== 'SPIT') {
        e.attackCd -= dt;
        if (e.attackCd <= 0 && this.sideOp) {
          e.attackCd = 1.0;
          // side op: they maul whoever is closest (and the convoy, if there is one)
          let near: OperatorEntity | null = null;
          for (const op of this.operators) if (!near || Math.abs(op.x - e.x) < Math.abs(near.x - e.x)) near = op;
          if (near) this.hurtOperator(near, Math.min(SIDE_OP_RULES.MAUL_CAP, def.fobDps * SIDE_OP_RULES.MAUL_MULT));
          if (this.sideOp && this.sideOp.convoyHp !== null) this.sideOp.convoyHp = Math.max(0, this.sideOp.convoyHp - def.fobDps * 1.5);
        } else if (e.attackCd <= 0) {
          e.attackCd = 1.0;
          this.baseHp = Math.max(0, this.baseHp - def.fobDps);
          if (this.baseHp <= 0) {
            this.triggerGameOver();
            return;
          }
        }
      }
    }
  }

  private onWaveCompleted() {
    this.phase = 'PREP';
    this.night = 'CLEAR';
    this.thermalBattery = 100;
    const clearSalvage = Math.round(WAVE_CONFIG.clearBonusSalvage(this.wave) * (1 + metaWaveBountyPct() / 100));
    this.scrap += clearSalvage;
    this.parts += 1; // §B6: +1 part on wave clear
    this.uavTimer = 0;

    // Ordnance resupply: every cleared wave drops 1-2 random grenades
    const types: GrenadeType[] = ['frag', 'flash', 'stun'];
    const nDrop = Math.random() < 0.3 ? 2 : 1;
    const dropped: string[] = [];
    for (let i = 0; i < nDrop; i++) {
      const t = types[Math.floor(Math.random() * types.length)];
      this.grenades[t]++;
      dropped.push(GRENADES[t].name);
    }

    // Recovered weapons: ONLY on clearing waves 5 and 10 — tiered, permanent (vault, across runs)
    const odds = TIER_DROP_ODDS[this.wave];
    this.lastTierDrop = null;
    if (odds) {
      const r = Math.random();
      const tier: 1 | 2 | 3 = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3;
      const pool = WEAPONS.filter((w) => !w.isEmplacement && w.unlockWave <= this.wave + 6);
      const def = pool[Math.floor(Math.random() * pool.length)];
      const v = addToVault(def.id, tier, this.wave);
      this.inventoryWeapons.push({ ...this.createWeapon(def.id, 1), tier, vaultUid: v.uid });
      this.lastTierDrop = { baseId: def.id, tier };
      SoundEngine.playUpgrade(true);
    }

    const sharedXp = Math.round(this.waveTotalXp * RANK_RULES.SHARED_WAVE_XP_RATIO);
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
    this.sideOpUsedThisBreak = false;

    const drop = this.lastTierDrop;
    this.showRadio(
      drop
        ? `WAVE ${String(this.wave).padStart(2, '0')} CLEARED! RECOVERED ${WEAPON_TIERS[drop.tier].code} ${WEAPON_TIERS[drop.tier].name} ${WEAPON_BY_ID[drop.baseId]?.name} — PERMANENT (VAULT)`
        : `WAVE ${String(this.wave).padStart(2, '0')} CLEARED! +${clearSalvage} SALVAGE, +1 PARTS, +${sharedXp} XP, +${dropped.join(' / ')}`
    );
    this.wave++;
    this.saveGame('auto'); // checkpoint at every wave clear (PREP state is always consistent)
    this.notifyUI(true);
  }

  // ============================================================================
  // SIDE OPS — loot farming between waves, permanent KIA (see sideops.ts)
  // ============================================================================
  /** Why an op can't be launched right now (null = it can) */
  public sideOpBlock(id: SideOpId): string | null {
    const def = SIDE_OPS[id];
    if (this.phase !== 'PREP' || this.sideOp) return 'ช่วงพักระหว่าง wave เท่านั้น';
    if (this.pendingAirdrop || this.pendingPromotionModal) return 'ปิดหน้าต่างที่ค้างอยู่ก่อน';
    if (this.wave < def.unlockWave) return `ปลดล็อกหลังเคลียร์ wave ${def.unlockWave - 1}`;
    if (this.sideOpUsedThisBreak) return 'ช่วงพักนี้ออกภารกิจไปแล้ว (1 ครั้งต่อช่วงพัก)';
    if (id === 'salvage' && this.salvageRunsLeft <= 0) return `ใช้ครบ ${SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN} ครั้งในเกมนี้แล้ว`;
    if (id === 'blacksite' && !blackSiteReady()) return 'วันนี้บุกไปแล้ว กลับมาใหม่พรุ่งนี้';
    if (!this.operators.some((o) => o.weapon && !o.wounded)) return 'ไม่มีทหารที่พร้อมรบ';
    return null;
  }

  public startSideOp(id: SideOpId, teamIds: number[]) {
    if (this.sideOpBlock(id)) return false;
    const def = SIDE_OPS[id];
    const team = this.operators.filter((o) => teamIds.includes(o.id) && o.weapon && !o.wounded).slice(0, def.maxTeam);
    if (!team.length) return false;
    SoundEngine.init();
    SoundEngine.playWaveStart();

    this.reserveOps = this.operators.filter((o) => !team.includes(o));
    this.operators = team;
    for (const op of team) {
      op.hp = SIDE_OP_RULES.OP_HP;
      op.currentTargetId = null;
    }
    if (!team.some((o) => o.id === this.selectedOperatorId)) this.selectedOperatorId = team[0].id;
    this.repositionOperators();

    if (id === 'salvage') this.salvageRunsLeft--;
    if (id === 'blacksite') markBlackSiteUsed();
    this.sideOpUsedThisBreak = true;
    this.lastSideOpResult = null;
    this.hpWaveBonus = def.hpWaveBonus;
    this.sideOp = {
      id,
      timeLeft: def.duration ?? null,
      convoyHp: id === 'convoy' ? SIDE_OP_RULES.CONVOY_HP : null,
      haul: [],
      kia: [],
      elapsed: 0,
    };
    this.phase = 'COMBAT';
    this.night = id === 'blacksite' ? 'FOG' : 'CLEAR';
    this.enemies = [];
    this.projectiles = [];
    this.acidGlobs = [];
    this.spawnQueue = buildSideOpQueue(id, this.wave);
    this.spawnElapsed = 0;
    this.showRadio(`SIDE OP // ${def.name.toUpperCase()} — ${def.objective}`);
    this.notifyUI(true);
    return true;
  }

  /** Pull the team out: keep half the haul, no completion reward */
  public withdrawSideOp() {
    if (this.sideOp) this.finishSideOp('withdraw');
  }

  private hurtOperator(op: OperatorEntity, dmg: number) {
    if (!this.sideOp || !this.operators.includes(op)) return;
    op.hp = Math.max(0, (op.hp ?? SIDE_OP_RULES.OP_HP) - dmg);
    if (op.hp > 0) return;
    // KIA — permanent. The weapon (and everything mounted on it) is lost with them.
    this.operators = this.operators.filter((o) => o !== op);
    this.sideOp.kia.push(op.callsign);
    this.thermalEvents.push({ type: 'explosion', x: op.x, y: 0.3, z: op.z, radius: 1.2, heavy: false });
    this.showRadio(`MAN DOWN — ${op.callsign} KIA. ${this.operators.length} REMAINING.`);
    if (this.operators.length && !this.operators.some((o) => o.id === this.selectedOperatorId)) this.selectedOperatorId = this.operators[0].id;
  }

  private updateSideOp(dt: number) {
    const s = this.sideOp!;
    s.elapsed += dt;
    if (this.operators.length === 0) return this.finishSideOp('wiped');
    if (s.convoyHp !== null && s.convoyHp <= 0) return this.finishSideOp('failed');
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
    let gained: { attachmentId: string; tier: AttachmentTier }[] = [];
    let salvage = 0;
    let vaultWeapon: SideOpResult['vaultWeapon'] = null;
    const roll = (table: keyof typeof LOOT_TABLES, minTier?: AttachmentTier) => {
      const order: AttachmentTier[] = ['basic', 'tactical', 'spec', 'elite', 'proto'];
      let tier = rollLootTier(table);
      if (minTier && order.indexOf(tier) < order.indexOf(minTier)) tier = minTier;
      const pool = ATTACHMENTS.filter((a) => a.tier === tier);
      const att = pool[Math.floor(Math.random() * pool.length)];
      if (att) gained.push({ attachmentId: att.id, tier });
    };

    if (outcome === 'success') {
      gained = [...s.haul];
      if (s.id === 'salvage') salvage = 60 + this.wave * 12;
      if (s.id === 'convoy') {
        roll('boss', 'elite');
        salvage = 120 + this.wave * 10;
        this.rollLauncher(0.25, 'CONVOY');
      }
      if (s.id === 'hunt') roll('miniboss', 'spec');
      if (s.id === 'blacksite') {
        roll('boss');
        roll('boss');
        if (Math.random() < 0.35) {
          const tier: 1 | 2 | 3 = Math.random() < 0.6 ? 2 : 3;
          const pool = WEAPONS.filter((w) => !w.isEmplacement && w.unlockWave <= this.wave + 8);
          const wdef = pool[Math.floor(Math.random() * pool.length)];
          const v = addToVault(wdef.id, tier, this.wave);
          this.inventoryWeapons.push({ ...this.createWeapon(wdef.id, 1), tier, vaultUid: v.uid });
          vaultWeapon = { baseId: wdef.id, tier };
        }
      }
    } else if (outcome === 'withdraw') {
      // keep the better half
      const order: AttachmentTier[] = ['basic', 'tactical', 'spec', 'elite', 'proto'];
      gained = [...s.haul].sort((a, b) => order.indexOf(b.tier) - order.indexOf(a.tier)).slice(0, Math.floor(s.haul.length / 2));
    }
    for (const g of gained) this.inventoryAttachments.push(this.createAttachment(g.attachmentId));
    this.scrap += salvage;

    // survivors: badly hurt ones sit out the next main wave
    const wounded: string[] = [];
    for (const op of this.operators) {
      if ((op.hp ?? 100) < SIDE_OP_RULES.WOUND_PCT) {
        op.wounded = true;
        wounded.push(op.callsign);
      }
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
    this.operators = [...this.operators, ...this.reserveOps].sort((a, b) => a.id - b.id);
    this.reserveOps = [];
    // never leave the FOB empty: a wiped full squad gets one green replacement
    if (this.operators.length === 0) {
      const id = 50 + Math.floor(Math.random() * 1000);
      this.operators.push(this.createOperator(id, OPERATOR_CALLSIGNS[id % OPERATOR_CALLSIGNS.length], 'G19', id * 7));
      this.showRadio('REPLACEMENT RECRUIT ASSIGNED TO THE FOB.');
    }
    if (!this.operators.some((o) => o.id === this.selectedOperatorId)) this.selectedOperatorId = this.operators[0].id;

    this.lastSideOpResult = { id: s.id, outcome, gained, salvage, vaultWeapon, kia: [...s.kia], wounded };
    this.sideOp = null;
    this.hpWaveBonus = 0;
    this.enemies = [];
    this.projectiles = [];
    this.acidGlobs = [];
    this.delayedStrikes = [];
    this.spawnQueue = [];
    this.night = 'CLEAR';
    this.phase = 'PREP';
    this.repositionOperators();
    if (outcome === 'success' || gained.length) SoundEngine.playUpgrade(true);
    this.showRadio(
      outcome === 'success'
        ? `${def.name.toUpperCase()} COMPLETE — ${gained.length} ITEMS RECOVERED`
        : outcome === 'withdraw'
        ? `TEAM WITHDRAWN — ${gained.length} ITEMS KEPT`
        : outcome === 'failed'
        ? `${def.name.toUpperCase()} FAILED — CONVOY LOST`
        : `${def.name.toUpperCase()} — TEAM LOST`
    );
    this.saveGame('auto'); // KIA and loot are final
    this.notifyUI(true);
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
      kia: [...s.kia],
      hostiles: this.enemies.length + this.spawnQueue.length,
    };
  }

  private triggerGameOver() {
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
    return this.phase === 'PREP' && !this.pendingAirdrop && !this.pendingPromotionModal;
  }

  public saveGame(slot: 'auto' | 'manual' = 'manual'): boolean {
    if (this.phase !== 'PREP') return false;
    const data: SaveData = {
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
      optic: this.optic,
      quality: this.quality,
      salvageRunsLeft: this.salvageRunsLeft,
      sideOpUsedThisBreak: this.sideOpUsedThisBreak,
    };
    try {
      localStorage.setItem(GameEngine.SAVE_PREFIX + slot, JSON.stringify(data));
      if (slot === 'manual') this.showRadio(`OPERATION SAVED — WAVE ${String(this.wave).padStart(2, '0')}`);
      return true;
    } catch {
      this.showRadio('SAVE FAILED — BROWSER STORAGE UNAVAILABLE');
      return false;
    }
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
    this.selectedOperatorId = data.selectedOperatorId;
    this.inventoryWeapons = data.inventoryWeapons;
    this.inventoryAttachments = data.inventoryAttachments;
    this.uidCounter = Math.max(this.uidCounter, data.uidCounter);
    this.optic = data.optic;
    this.quality = data.quality;
    this.salvageRunsLeft = data.salvageRunsLeft ?? SIDE_OP_RULES.SALVAGE_RUNS_PER_RUN;
    this.sideOpUsedThisBreak = !!data.sideOpUsedThisBreak;
    // refill magazines with the (possibly upgraded) weapon stats
    for (const op of this.operators) {
      if (!op.weapon) continue;
      const st = computeEffectiveWeaponStats(op.weapon, op, this.doctrines, false);
      op.ammo = st.mag;
      op.burstRemaining = st.burst;
    }
    this.repositionOperators();
    this.showRadio(`OPERATION RESUMED — WAVE ${String(this.wave).padStart(2, '0')} READY`);
    this.notifyUI(true);
    return true;
  }

  // ============================================================================
  // XCOM PROGRESSION (§B2 & §B3)
  // ============================================================================
  private grantOperatorXp(op: OperatorEntity, amount: number) {
    if (op.level >= RANKS.length) return;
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
      this.enqueuePromotion({ operatorId: op.id, mode: 'CLASS' });
    } else if (RANK_RULES.PERK_UNLOCK_LEVELS.includes(op.level) && op.perks.length < CAPS.MAX_PERKS) {
      const available = SOLDIER_PERKS.filter((p) => !op.perks.includes(p.id)).map((p) => p.id);
      const choices = [...available].sort(() => Math.random() - 0.5).slice(0, 3);
      if (choices.length > 0) {
        this.enqueuePromotion({ operatorId: op.id, mode: 'PERK', perkChoices: choices });
      }
    }
  }

  private enqueuePromotion(promo: PromotionModalState) {
    if (!this.pendingPromotionModal && !this.pendingAirdrop) {
      this.pendingPromotionModal = promo;
    } else {
      this.promotionQueue.push(promo);
    }
    this.notifyUI(true);
  }

  public selectOperatorClass(opId: number, cls: SoldierClassId) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return;
    op.unitClass = cls;
    SoundEngine.playClick(980);
    this.showRadio(`${op.callsign.split(' ')[0]} SPECIALIZED AS ${CLASSES[cls].name.toUpperCase()}`);
    this.advancePromotionQueue();
  }

  public selectOperatorPerk(opId: number, perkId: SoldierPerkId) {
    const op = this.operators.find((o) => o.id === opId);
    if (!op) return;
    if (!op.perks.includes(perkId) && op.perks.length < CAPS.MAX_PERKS) {
      op.perks.push(perkId);
    }
    const perk = SOLDIER_PERKS.find((p) => p.id === perkId);
    SoundEngine.playClick(980);
    this.showRadio(`${op.callsign.split(' ')[0]} UNLOCKED PERK: ${perk?.name ?? perkId}`);
    this.advancePromotionQueue();
  }

  public dismissPromotionModal() {
    this.advancePromotionQueue();
  }

  private advancePromotionQueue() {
    this.pendingPromotionModal = this.promotionQueue.shift() ?? null;
    this.notifyUI(true);
  }

  // ============================================================================
  // ARMORY, GUNSMITH, ECONOMY (§B4, §B5, §B8)
  // ============================================================================
  public recruitOperator() {
    if (this.operators.length >= CAPS.MAX_SQUAD_SIZE) return;
    const cost = ECONOMY.recruitCost(this.operators.length);
    if (this.scrap < cost) return;
    this.scrap -= cost;

    const idx = this.operators.length;
    const callsign = OPERATOR_CALLSIGNS[idx] ?? `UNIT-${idx + 1}`;
    const op = this.createOperator(idx, callsign, 'G19', 101 + idx * 137);
    this.operators.push(op);
    this.selectedOperatorId = op.id;
    this.repositionOperators();
    SoundEngine.playClick(950);
    this.showRadio(`${callsign.split(' ')[0]} DEPLOYED TO BARRICADE.`);
    this.notifyUI(true);
  }

  public buyWeapon(weaponId: string) {
    const def = WEAPON_BY_ID[weaponId];
    if (!def || def.lootOnly) return;
    if (this.wave < def.unlockWave) return;
    if (this.scrap < def.cost) return;

    if (def.isEmplacement) {
      const alreadyOwned =
        this.inventoryWeapons.some((w) => w.baseId === 'M2') ||
        this.operators.some((o) => o.weapon?.baseId === 'M2');
      if (alreadyOwned) {
        this.showRadio('M2HB EMPLACEMENT LIMITED TO 1 PER FOB.');
        return;
      }
    }

    this.scrap -= def.cost;
    this.inventoryWeapons.push(this.createWeapon(def.id, 1));
    SoundEngine.playClick(880);
    this.showRadio(`REQUISITIONED: ${def.name} Mk.I`);
    this.notifyUI(true);
  }

  public buyAttachment(attachmentId: string) {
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
    [a.weapon, b.weapon] = [b.weapon, a.weapon];
    for (const op of [a, b]) {
      op.reloading = 0;
      if (!op.weapon) continue;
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
    const target = this.inventoryWeapons.find((w) => w.uid === weaponUid);
    if (!target || target.mk >= CAPS.MAX_MK) return;
    const dupIdx = this.inventoryWeapons.findIndex(
      (other) => other.uid !== target.uid && other.baseId === target.baseId && other.mk === target.mk
    );
    if (dupIdx === -1) return;
    const [dup] = this.inventoryWeapons.splice(dupIdx, 1);
    // Return duplicate's mounted attachments to storage
    for (const aid of dup.attachments) {
      this.inventoryAttachments.push(this.createAttachment(aid));
    }
    target.mk = (target.mk + 1) as 1 | 2 | 3;
    SoundEngine.playClick(1060);
    this.showRadio(`MERGED ${WEAPON_BY_ID[target.baseId]?.name} → Mk.${MK_TIERS[target.mk].roman}`);
    this.notifyUI(true);
  }

  public canMountAttachment(weapon: WeaponInstance, attachmentBaseId: string): { ok: boolean; reason?: string } {
    const wDef = WEAPON_BY_ID[weapon.baseId];
    const att = ATTACHMENT_BY_ID[attachmentBaseId];
    if (!wDef || !att) return { ok: false, reason: 'Invalid item' };
    if (!WEAPON_SLOTS[wDef.category].includes(att.slot)) {
      return { ok: false, reason: `${wDef.name} ไม่มีจุดติดตั้ง ${SLOT_LABELS[att.slot].en}` };
    }
    if (weapon.attachments.includes(attachmentBaseId)) {
      return { ok: false, reason: 'ติดตั้งชุดแต่งรุ่นนี้ไปแล้ว' };
    }
    // Mounting into an occupied slot swaps the old part out, so it doesn't consume a new mount point
    const occupied = weapon.attachments.some((a) => ATTACHMENT_BY_ID[a]?.slot === att.slot);
    const maxSlots = MK_TIERS[weapon.mk].attachmentSlots;
    if (!occupied && weapon.attachments.length >= maxSlots) {
      return { ok: false, reason: `ใช้จุดติดตั้งครบ (${maxSlots}/${maxSlots}) — Merge เป็น Mk สูงขึ้นเพื่อปลดล็อกเพิ่ม` };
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
    if (idx === -1) return;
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

  public repairFob() {
    if (this.phase !== 'PREP') {
      this.showRadio('FOB REPAIRS ONLY ALLOWED BETWEEN WAVES (PREP).');
      return;
    }
    if (this.repairsThisWave >= ECONOMY.MAX_REPAIRS_PER_WAVE) {
      this.showRadio('MAX 2 FOB REPAIRS PER WAVE REACHED.');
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
      const wGear = AIRDROP_WEIGHTS.PROTOTYPE_GEAR;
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
        cat = 'PROTOTYPE_GEAR';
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
              !usedIds.has(w.id) &&
              (isMajorBoss ? w.rarity === 'tier1' || w.rarity === 'proto' : w.rarity === 'custom' || w.rarity === 'tier1')
          );
          const w = pool[Math.floor(Math.random() * pool.length)] ?? WEAPON_BY_ID.H416;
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
        // Airdrop kit is SPEC-OPS or better (ELITE on the major boss)
        const pool = ATTACHMENTS.filter((a) => (isMajorBoss ? a.tier === 'elite' : a.tier === 'spec' || a.tier === 'elite') && !usedIds.has(a.id));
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
      this.inventoryWeapons.push(this.createWeapon(choice.weaponId, choice.weaponMk ?? 2));
    }
    if (choice.attachmentId) {
      this.inventoryAttachments.push(this.createAttachment(choice.attachmentId));
    }
    if (choice.bonusSalvage) {
      this.scrap += choice.bonusSalvage;
    }
    if (choice.doctrineId && !this.doctrines.includes(choice.doctrineId) && this.doctrines.length < CAPS.MAX_DOCTRINES) {
      this.doctrines.push(choice.doctrineId);
      const doc = DOCTRINE_BY_ID[choice.doctrineId];
      if (doc.fobMaxHpBonus) {
        this.baseMaxHp += doc.fobMaxHpBonus;
        this.baseHp = this.baseMaxHp;
      }
    }

    SoundEngine.playClick(1000);
    this.showRadio(`AIRDROP CLAIMED: ${choice.title}`);
    this.pendingAirdrop = null;
    if (!this.pendingPromotionModal && this.promotionQueue.length > 0) {
      this.pendingPromotionModal = this.promotionQueue.shift() ?? null;
    }
    this.notifyUI(true);
  }

  // ============================================================================
  // DEBUG TELEMETRY (F3)
  // ============================================================================
  public getDebugRows(): DebugRow[] {
    const enemyIds: EnemyTypeId[] = ['SHAM', 'RUN', 'RIOT', 'SPIT', 'BOMB', 'ARMR', 'JUG', 'TYR'];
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
    const boss = this.enemies.find((e) => e.isBoss || e.isMiniBoss) ?? null;
    const pressure = computeWavePressure(this.operators, this.doctrines, this.wave);

    return {
      optic: this.optic,
      night: this.night,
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
          }
        : null,
      pendingAirdrop: this.pendingAirdrop,
      pendingPromotionModal: this.pendingPromotionModal,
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
