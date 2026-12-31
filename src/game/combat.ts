import {
  ATTACHMENT_BY_ID,
  B10_TTK_BENCHMARKS,
  CAPS,
  CLASSES,
  DOCTRINE_BY_ID,
  ENEMIES,
  MK_TIERS,
  OFF_CLASS_PENALTY,
  hasClassSkill,
  RANKS,
  SOLDIER_PERKS,
  SUPPORTS,
  WAVE_CONFIG,
  WEAPON_BY_ID,
  type DoctrineId,
  type EnemyTypeId,
  type SoldierClassId,
  type SoldierPerkId,
} from '../config/balance';
import type { OperatorEntity, SelfTestResultRow, WeaponInstance } from './types';
import { metaDmgPct, metaHitPp, WEAPON_TIERS } from './meta';

export interface ComputedWeaponStats {
  weaponId: string;
  name: string;
  category: string;
  caliber: string;
  mk: 1 | 2 | 3;
  dmgPerPellet: number;
  pellets: number;
  rpm: number;
  burst: number;
  pause: number;
  mag: number;
  reload: number;
  baseHitPct: number; // at effective range without enemy-specific/designator/debuff modifiers
  pen: number;
  range: number;
  critPct: number;
  suppressed: boolean;
  hasPeq15: boolean;
  spreadRad: number;
  proficiency: 'OPTIMAL' | 'RECRUIT' | 'PENALTY';
  proficiencyLabel: string;
  attachmentSlots: number;
  controlledRps: number;
  rapidRps: number;
  sustainedShotsPerSec: number;
}

export function getRankDef(level: number) {
  return RANKS[Math.min(RANKS.length - 1, Math.max(0, level - 1))];
}

export function getNextRankDef(level: number) {
  if (level >= RANKS.length) return null;
  return RANKS[level];
}

export function getXpProgress(level: number, xp: number) {
  const curr = getRankDef(level);
  const next = getNextRankDef(level);
  if (!next) {
    return { currentInTier: 0, tierSpan: 1, pct: 100, canFieldPromote: false, promoCost: 0 };
  }
  const tierSpan = Math.max(1, next.xpCumulative - curr.xpCumulative);
  const currentInTier = Math.max(0, xp - curr.xpCumulative);
  const pct = Math.min(100, (currentInTier / tierSpan) * 100);
  const canFieldPromote = currentInTier >= tierSpan * 0.5;
  return { currentInTier, tierSpan, pct, canFieldPromote, promoCost: next.promoCost };
}

export function isWeaponProficient(unitClass: SoldierClassId, weaponId: string): 'OPTIMAL' | 'RECRUIT' | 'PENALTY' {
  if (unitClass === 'RECRUIT') return 'RECRUIT';
  const w = WEAPON_BY_ID[weaponId];
  if (!w) return 'RECRUIT';
  const cls = CLASSES[unitClass];
  return cls.proficient.includes(w.category) ? 'OPTIMAL' : 'PENALTY';
}

export function computeEffectiveWeaponStats(
  weaponInst: WeaponInstance,
  op: (Pick<OperatorEntity, 'level' | 'unitClass' | 'perks' | 'acidDebuffTimer'> & { callsign?: string }) | null,
  doctrines: readonly DoctrineId[] = [],
  fireDisciplineActive = false
): ComputedWeaponStats {
  const base = WEAPON_BY_ID[weaponInst.baseId] ?? WEAPON_BY_ID.G19;
  const mkDef = MK_TIERS[weaponInst.mk];
  const rank = op ? getRankDef(op.level) : RANKS[0];
  const unitClass: SoldierClassId = op ? op.unitClass : 'RECRUIT';
  const cls = CLASSES[unitClass];
  const prof = isWeaponProficient(unitClass, base.id);
  const isOptimal = prof === 'OPTIMAL';
  const isPenalty = prof === 'PENALTY';

  const perks = op ? op.perks : [];
  let perkCritPct = 0;
  let perkPauseModPct = 0;
  let perkReloadModPct = 0;
  for (const pid of perks) {
    const p = SOLDIER_PERKS.find((x) => x.id === pid);
    if (!p) continue;
    perkCritPct += p.critPct ?? 0;
    perkPauseModPct += p.burstPauseModPct ?? 0;
    perkReloadModPct += p.reloadModPct ?? 0;
  }

  let docDmgPct = 0;
  let docRangePct = 0;
  let docMarksmanCritPct = 0;
  let docReloadModPct = 0;
  for (const did of doctrines) {
    const d = DOCTRINE_BY_ID[did];
    if (!d) continue;
    docDmgPct += d.dmgPct ?? 0;
    docRangePct += d.rangePct ?? 0;
    docMarksmanCritPct += d.marksmanCritPct ?? 0;
    docReloadModPct += d.reloadModPct ?? 0;
  }

  let attAccPp = 0;
  let attRangePct = 0;
  let attPauseModPct = 0;
  let attPen = 0;
  let attDmgModPct = 0;
  let attMagMult = 1;
  let attReloadModPct = 0;
  let attRpmPct = 0;
  let suppressed = false;
  let hasPeq15 = false;

  for (const aid of weaponInst.attachments) {
    const att = ATTACHMENT_BY_ID[aid];
    if (!att) continue;
    attAccPp += att.accPp ?? 0;
    attRangePct += att.rangeBonusPct ?? 0;
    attPauseModPct += att.burstPauseModPct ?? 0;
    attPen += att.penBonus ?? 0;
    attDmgModPct += att.dmgModPct ?? 0;
    if (att.magMult) attMagMult *= att.magMult;
    attReloadModPct += att.reloadModPct ?? 0;
    if (att.rpmBonusHandgunDmrPct && (base.category === 'HANDGUN' || base.category === 'SNIPER')) {
      attRpmPct += att.rpmBonusHandgunDmrPct;
    } else {
      attRpmPct += att.rpmBonusPct ?? 0;
    }
    if (att.suppressed) suppressed = true;
    if (att.irDesignatorBonusPp) hasPeq15 = true;
  }

  // B1: Additive within category, then multiply across categories
  const acidRpmMod = op && op.acidDebuffTimer > 0 ? ENEMIES.SPIT.spitDebuffRpmPct ?? -30 : 0;
  const rawRpmBonusPct = rank.rpmBonusPct + (isOptimal ? cls.rpmBonusPct : 0) + attRpmPct + acidRpmMod;
  const cappedRpmBonusPct = Math.min(CAPS.RPM_BONUS_MAX_PCT, Math.max(-50, rawRpmBonusPct));
  const rpm = Math.max(20, Math.round(base.rpm * (1 + cappedRpmBonusPct / 100)));

  const rawRangeBonusPct = rank.rangeBonusPct + (isOptimal ? cls.rangeBonusPct : 0) + attRangePct + docRangePct;
  const cappedRangeBonusPct = Math.min(CAPS.RANGE_BONUS_MAX_PCT, rawRangeBonusPct);
  const range = Math.round(base.range * (1 + cappedRangeBonusPct / 100));

  const reloadModSum =
    (op ? rank.reloadModPct : 0) +
    (base.bond && op?.callsign === base.bond.callsign ? base.bond.reloadModPct : 0) +
    (isOptimal ? cls.reloadModPct : 0) +
    (isPenalty ? OFF_CLASS_PENALTY.reloadModPct : 0) +
    perkReloadModPct +
    attReloadModPct +
    docReloadModPct;
  const reload = Math.max(0.5, +(base.reload * Math.max(0.35, 1 + reloadModSum / 100)).toFixed(2));

  const mag = Math.max(1, Math.round(base.mag * attMagMult));
  const pen = Math.min(
    CAPS.PEN_MAX,
    Math.max(
      0,
      base.pen +
        (isOptimal ? cls.penBonus : 0) +
        attPen +
        (weaponInst.tier ? WEAPON_TIERS[weaponInst.tier].pen : 0) +
        (op && hasClassSkill(op, 'ap_rounds') ? 20 : 0)
    )
  );

  // permanent meta upgrades + recovered weapon tier
  const tierDef = weaponInst.tier ? WEAPON_TIERS[weaponInst.tier] : null;
  const dmgMult = 1 + (mkDef.dmgBonusPct + docDmgPct + attDmgModPct + metaDmgPct(base.category) + (tierDef?.dmgPct ?? 0)) / 100;
  const dmgPerPellet = +(base.dmg * dmgMult).toFixed(2);

  const critPct = Math.min(
    CAPS.CRIT_MAX_PCT,
    CAPS.BASE_CRIT_PCT +
      (isOptimal ? cls.critPct : 0) +
      perkCritPct +
      (unitClass === 'MARKSMAN' ? docMarksmanCritPct : 0)
  );

  const acidAccPp = op && op.acidDebuffTimer > 0 ? ENEMIES.SPIT.spitDebuffAccPp ?? -20 : 0;
  const disciplineAccPp = fireDisciplineActive ? SUPPORTS.FIRE_DISCIPLINE.accPenaltyPp : 0;

  const baseHitRaw =
    base.acc +
    rank.accPp +
    (isOptimal ? cls.accPp : 0) +
    mkDef.accPp +
    attAccPp +
    (isPenalty ? OFF_CLASS_PENALTY.accPp : 0) +
    acidAccPp +
    disciplineAccPp +
    metaHitPp() +
    (tierDef?.accPp ?? 0);
  const baseHitPct = Math.max(CAPS.HIT_MIN, Math.min(CAPS.HIT_MAX, Math.round(baseHitRaw)));

  const pause = Math.max(0, +(base.pause * Math.max(0.25, 1 + (perkPauseModPct + attPauseModPct) / 100)).toFixed(3));
  const burst = base.burst;

  const burstDuration = burst * (60 / rpm) + pause;
  const controlledRps = burst / Math.max(0.05, burstDuration);
  const rapidRps = rpm / 60;
  const activeRps = fireDisciplineActive ? rapidRps : controlledRps;
  const magFireTime = mag / activeRps;
  const sustainedShotsPerSec = mag / (magFireTime + reload);

  const proficiencyLabel =
    prof === 'OPTIMAL'
      ? 'MATCHED // ถนัดอาวุธ'
      : prof === 'PENALTY'
      ? 'OFF-CLASS // นอกสาย (-15 HIT)'
      : 'RECRUIT // พื้นฐาน';

  return {
    weaponId: base.id,
    name: base.name,
    category: base.category,
    caliber: base.caliber,
    mk: weaponInst.mk,
    dmgPerPellet,
    pellets: base.pellets,
    rpm,
    burst,
    pause,
    mag,
    reload,
    baseHitPct,
    pen,
    range,
    critPct,
    suppressed,
    hasPeq15,
    spreadRad: base.spreadRad * (isPenalty ? 1.55 : isOptimal ? 0.85 : 1.0),
    proficiency: prof,
    proficiencyLabel,
    attachmentSlots: mkDef.attachmentSlots,
    controlledRps,
    rapidRps,
    sustainedShotsPerSec,
  };
}

export function computeHitChancePct(
  stats: ComputedWeaponStats,
  distanceM: number,
  options?: {
    isDesignated?: boolean;
    enemyHitPenaltyPp?: number;
  }
): number {
  const overRange = Math.max(0, distanceM - stats.range);
  const rangePenalty = overRange * CAPS.OVER_RANGE_PENALTY_PP_PER_M;
  let designatorBonus = 0;
  if (options?.isDesignated) {
    designatorBonus = stats.hasPeq15 ? 12 : SUPPORTS.IR_DESIGNATOR.baseBonusPp;
  }
  const enemyPenalty = options?.enemyHitPenaltyPp ?? 0;
  const raw = stats.baseHitPct + designatorBonus - rangePenalty - enemyPenalty;
  return Math.max(CAPS.HIT_MIN, Math.min(CAPS.HIT_MAX, Math.round(raw)));
}

export function computeArmorFactor(enemyArmor: number, weaponPen: number): number {
  return Math.max(CAPS.ARMOR_FACTOR_MIN, 1 - Math.max(0, enemyArmor - weaponPen) / 100);
}

export function computeSustainedDpsAgainstEnemy(
  stats: ComputedWeaponStats,
  enemyType: EnemyTypeId,
  distanceM = 15,
  isDesignated = false
): number {
  const enemy = ENEMIES[enemyType];
  const hitPct = computeHitChancePct(stats, distanceM, {
    isDesignated,
    enemyHitPenaltyPp: enemy.hitPenaltyPp ?? 0,
  });
  const armorFactor =
    enemy.minPen !== undefined && stats.pen < enemy.minPen ? 0.12 : computeArmorFactor(enemy.armor, stats.pen);
  const expectedCritFactor = 1 + (stats.critPct / 100) * (CAPS.CRIT_MULT - 1);
  const dmgPerShot = stats.dmgPerPellet * stats.pellets * (hitPct / 100) * armorFactor * expectedCritFactor;
  return dmgPerShot * stats.sustainedShotsPerSec;
}

export function computeSingleTargetTtk(
  weaponId: string,
  enemyType: EnemyTypeId,
  level: number,
  unitClass: SoldierClassId,
  mk: 1 | 2 | 3
): number {
  const weaponInst: WeaponInstance = { uid: 'sim', baseId: weaponId, mk, attachments: [] };
  const fakeOp = { level, unitClass, perks: [] as SoldierPerkId[], acidDebuffTimer: 0 };
  const stats = computeEffectiveWeaponStats(weaponInst, fakeOp, [], false);
  const dps = computeSustainedDpsAgainstEnemy(stats, enemyType, 10, false);
  const hp = ENEMIES[enemyType].hp;
  return +(hp / Math.max(0.01, dps)).toFixed(1);
}

export function runBalanceSelfTest(): SelfTestResultRow[] {
  return B10_TTK_BENCHMARKS.map((row) => {
    const pvtMk1Actual = computeSingleTargetTtk(row.weaponId, row.enemyId, 1, 'RECRUIT', 1);
    const sgtMk2Actual = computeSingleTargetTtk(row.weaponId, row.enemyId, 4, row.proficientClass, 2);
    const cptMk3Actual = computeSingleTargetTtk(row.weaponId, row.enemyId, 7, row.proficientClass, 3);

    const pvtDiffPct = +(((pvtMk1Actual - row.pvtMk1) / row.pvtMk1) * 100).toFixed(1);
    const sgtDiffPct = +(((sgtMk2Actual - row.sgtMk2) / row.sgtMk2) * 100).toFixed(1);
    const cptDiffPct = +(((cptMk3Actual - row.cptMk3) / row.cptMk3) * 100).toFixed(1);
    const flagged = Math.abs(pvtDiffPct) > 15 || Math.abs(sgtDiffPct) > 15 || Math.abs(cptDiffPct) > 15;

    return {
      label: row.label,
      pvtMk1Actual,
      pvtMk1Target: row.pvtMk1,
      pvtDiffPct,
      sgtMk2Actual,
      sgtMk2Target: row.sgtMk2,
      sgtDiffPct,
      cptMk3Actual,
      cptMk3Target: row.cptMk3,
      cptDiffPct,
      flagged,
    };
  });
}

export function computeWavePressure(
  operators: readonly OperatorEntity[],
  doctrines: readonly DoctrineId[],
  wave: number
): { squadDps: number; requiredDps: number; pressureRatio: number } {
  const mw = WAVE_CONFIG.waveMixWeights(wave);
  const weights = { SHAM: mw.SHAM ?? 0, RUN: mw.RUN ?? 0, RIOT: mw.RIOT ?? 0, SPIT: mw.SPIT ?? 0 };
  const totalWeight = weights.SHAM + weights.RUN + weights.RIOT + weights.SPIT;
  const count = WAVE_CONFIG.baseEnemyCount(wave);
  const hpMult = WAVE_CONFIG.hpMult(wave);

  let totalWaveHp = 0;
  let weightedSquadDps = 0;

  (['SHAM', 'RUN', 'RIOT', 'SPIT'] as const).forEach((eid) => {
    const share = weights[eid] / totalWeight;
    totalWaveHp += count * share * ENEMIES[eid].hp * hpMult;

    let squadDpsVsType = 0;
    for (const op of operators) {
      if (!op.weapon) continue;
      const st = computeEffectiveWeaponStats(op.weapon, op, doctrines, false);
      squadDpsVsType += computeSustainedDpsAgainstEnemy(st, eid, Math.min(25, st.range), false);
    }
    weightedSquadDps += squadDpsVsType * share;
  });

  if (wave % 10 === 5) {
    totalWaveHp += ENEMIES.JUG.hp * WAVE_CONFIG.juggernautHpMult(wave) * WAVE_CONFIG.juggernautCount(wave);
  } else if (wave % 10 === 0) {
    totalWaveHp += ENEMIES.TYR.hp * WAVE_CONFIG.tyrantHpMult(wave);
  }

  // Approximate engagement window: spawnWindow + average travel time in effective range (~35s)
  const effectiveWindow = WAVE_CONFIG.spawnWindow(wave) + 32;
  const requiredDps = totalWaveHp / effectiveWindow;
  const pressureRatio = weightedSquadDps > 0 ? requiredDps / weightedSquadDps : 9.99;

  return {
    squadDps: Math.round(weightedSquadDps),
    requiredDps: Math.round(requiredDps),
    pressureRatio: +pressureRatio.toFixed(2),
  };
}

/** the stored gun that can be merged into this one (same gun, same Mk.); a plain one before a recovered T1-T3 */
export function findTwin(w: WeaponInstance, stored: WeaponInstance[]): WeaponInstance | null {
  if (w.mk >= CAPS.MAX_MK) return null;
  return stored.filter((o) => o.uid !== w.uid && o.baseId === w.baseId && o.mk === w.mk).sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0))[0] ?? null;
}
