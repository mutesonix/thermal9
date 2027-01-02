import { AMMO, MEDIC } from '../../config/fob';
import { DOCTRINE_BY_ID, ENEMIES, OFF_CLASS_PENALTY, SUPPORTS, hasClassSkill } from '../../config/balance';
import type { IconName } from '../../art/uiIcons';
import { DISTRICT_RULES, NARROW } from '../../game/districts';
import type { ComputedWeaponStats } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import { SIDE_OP_RULES } from '../../game/sideops';
import { TIRED_TH, isTired } from '../../game/tired';
import type { OperatorEntity, UISnapshot } from '../../game/types';

/**
 * What is acting on a soldier right now, in the words the HUD shows. Every line mirrors a rule the
 * engine really applies (engine.updateOperators / combat.computeEffectiveWeaponStats).
 */
export interface StatusEffect {
  id: string;
  icon: IconName;
  label: string;
  /** what it does, in numbers */
  detail: string;
  tone: 'buff' | 'debuff' | 'info';
  /** seconds left and full length, for timed effects */
  left?: number;
  total?: number;
  /** short figure on the chip when there is no timer (+20%, ×3) */
  value?: string;
}

export const TONE_COLOR = {
  buff: 'var(--signal-ok)',
  debuff: 'var(--signal-danger)',
  info: 'var(--text-muted)',
} as const;

const signed = (n: number) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));

/** a shotgun or an SMG on the wall of a narrow district */
const closeWork = (snap: UISnapshot, st: ComputedWeaponStats | null) => !snap.sideOp && snap.campaign?.rule === 'narrow' && (st?.category === 'SHOTGUN' || st?.category === 'SMG');

/** Effects on this soldier alone */
export function soldierEffects(op: OperatorEntity, snap: UISnapshot, st: ComputedWeaponStats | null): StatusEffect[] {
  const out: StatusEffect[] = [];
  const combat = snap.phase === 'COMBAT';
  if (op.acidDebuffTimer > 0) {
    out.push({
      id: 'acid',
      icon: 'acid',
      label: 'โดนพิษกรด',
      detail: `HIT ${signed(ENEMIES.SPIT.spitDebuffAccPp ?? -20)} · RPM ${signed(ENEMIES.SPIT.spitDebuffRpmPct ?? -30)}%`,
      tone: 'debuff',
      left: op.acidDebuffTimer,
      total: ENEMIES.SPIT.spitDebuffDuration ?? 5,
    });
  }
  if (op.wounded) out.push({ id: 'wounded', icon: 'hp', label: 'บาดเจ็บ', detail: 'พักรักษาตัว ไม่ออกรบวันถัดไป · ใช้ medkit ให้หายทันที', tone: 'debuff' });
  // in the break: a plan for the next op. On the op: what they are carrying. The wall never feels it.
  if (snap.sideOp ? snap.sideOp.tired.includes(op.id) : snap.phase === 'PREP' && isTired(op, snap.operators.length))
    out.push({ id: 'tired', icon: 'tired', label: TIRED_TH.label, detail: snap.sideOp ? TIRED_TH.effect : `ถ้าไปภารกิจต่อ: ${TIRED_TH.effect} · พักหนึ่งภารกิจแล้วหาย เฝ้าฐานได้ตามปกติ`, tone: snap.sideOp ? 'debuff' : 'info' });
  if (op.resting && !snap.sideOp) out.push({ id: 'resting', icon: 'soldier', label: 'พักในฐาน', detail: 'ซอยแคบเฝ้าป้อมได้ไม่ครบทีม · สลับตัวได้ในการ์ดพยากรณ์ช่วงพัก', tone: 'info' });
  else if (closeWork(snap, st)) {
    const pct = Math.round((NARROW.CLOSE_MULT - 1) * 100);
    out.push({ id: 'close', icon: 'dmg', label: 'ระยะประชิด', detail: `ซอยแคบ: ดาเมจ +${pct}% กับเป้าใน ${NARROW.CLOSE_M} ม.`, tone: 'buff', value: `+${pct}%` });
  }
  if (snap.sideOp) {
    const carer = snap.operators.find((o) => o.treating?.patientId === op.id);
    const t = carer?.treating;
    if (t && t.left < t.total) {
      out.push({ id: 'treated', icon: 'medkit', label: 'กำลังทำแผล', detail: `ฟื้น +${t.heal} HP ใน ${t.total} วิ`, tone: 'buff', left: t.left, total: t.total });
    }
    if (hasClassSkill(op, 'field_medic')) {
      const n = op.aidLeft ?? 0;
      out.push({ id: 'aidbag', icon: 'medkit', label: 'กระเป๋ายา', detail: `ทำแผลให้เพื่อนที่เลือดต่ำกว่า ${MEDIC.BELOW_HP} ได้อีก ${n} ครั้ง (ครั้งละ +${MEDIC.HEAL} HP)`, tone: 'info', value: `×${n}` });
    }
  }
  if (st?.proficiency === 'PENALTY') {
    out.push({
      id: 'offclass',
      icon: 'gun',
      label: 'ปืนผิดสาย',
      detail: `HIT ${signed(OFF_CLASS_PENALTY.accPp)} · รีโหลดช้าลง ${OFF_CLASS_PENALTY.reloadModPct}%`,
      tone: 'debuff',
    });
  }
  if (combat && hasClassSkill(op, 'last_stand') && snap.baseHp < snap.baseMaxHp * 0.35) {
    out.push({ id: 'laststand', icon: 'fob', label: 'สู้หลังชนฝา', detail: 'FOB ต่ำกว่า 35%: RPM +25% · รีโหลดเร็วขึ้น 30%', tone: 'buff', value: '+25%' });
  }
  if (hasClassSkill(op, 'adrenaline') && (op.adrenaline ?? 0) > 0) {
    const pct = Math.min(20, (op.adrenaline ?? 0) * 2);
    out.push({ id: 'adrenaline', icon: 'xp', label: 'อะดรีนาลีน', detail: `RPM +${pct}% จากการฆ่าวันนี้ (สูงสุด +20%)`, tone: 'buff', value: `+${pct}%` });
  }
  const sustain = combat ? (op.sustainFire ?? 0) : 0;
  if (hasClassSkill(op, 'belt_feed') && sustain >= 3) {
    out.push({ id: 'belt', icon: 'slot-ammo', label: 'ยิงต่อเนื่อง', detail: 'RPM +20% จนกว่าจะหยุดยิง', tone: 'buff', value: '+20%' });
  }
  if (hasClassSkill(op, 'hot_barrel') && sustain >= 1) {
    const pct = Math.min(15, Math.floor(sustain));
    out.push({ id: 'hot', icon: 'flame', label: 'ลำกล้องร้อน', detail: `ดาเมจ +${pct}% (สูงสุด +15%)`, tone: 'buff', value: `+${pct}%` });
  }
  if (snap.sideOp && op.secondWindUsed) {
    out.push({ id: 'secondwind', icon: 'hp', label: 'ฮึดแล้ว', detail: 'SECOND WIND ใช้ไปแล้วในภารกิจนี้', tone: 'info' });
  }
  if (op.build) {
    out.push({ id: 'build', icon: 'parts', label: 'กำลังสร้างป้อม', detail: `เสร็จในอีก ${op.build.wavesLeft} วัน`, tone: 'info', value: `${op.build.wavesLeft} วัน` });
  }
  return out;
}

/** Effects on the whole squad: shown once at the top of the roster, and in every dossier */
export function squadEffects(snap: UISnapshot, engine: GameEngine): StatusEffect[] {
  const out: StatusEffect[] = [];
  const sk = engine.skillStats();
  if (snap.fireDisciplineTimer > 0) {
    out.push({
      id: 'rapid',
      icon: 'rapid',
      label: 'ยิงเร็ว',
      detail: `ยิงไม่พักชุด · HIT ${signed(SUPPORTS.FIRE_DISCIPLINE.accPenaltyPp)}`,
      tone: 'buff',
      left: snap.fireDisciplineTimer,
      total: sk.fireDuration,
    });
  }
  if (snap.uavTimer > 0) {
    out.push({ id: 'uav', icon: 'drone', label: 'UAV ชี้เป้า', detail: `ศัตรูทุกตัวรับดาเมจ +${sk.uavVulnPct}%`, tone: 'buff', left: snap.uavTimer, total: sk.uavDuration });
  }
  const leads = snap.operators.filter((o) => hasClassSkill(o, 'volley_lead')).length;
  if (leads > 0) out.push({ id: 'lead', icon: 'squad', label: 'หัวหน้าชุดยิง', detail: `ทั้งหมู่ HIT +${leads * 3}`, tone: 'buff', value: `HIT +${leads * 3}` });
  const rule = engine.districtRule();
  if (rule) out.push({ id: 'district', icon: 'map', label: DISTRICT_RULES[rule].th, detail: `${DISTRICT_RULES[rule].effect} · ${DISTRICT_RULES[rule].tip}`, tone: 'info' });
  const wx = engine.weatherMods();
  if (wx.hitPenalty > 0) {
    const label = engine.stormLevel() > 0 ? 'พายุฝน' : snap.optic === 'cctv' ? 'กล้องถูกกวน' : snap.night === 'FOG' ? 'หมอก' : snap.night === 'RAIN' ? 'ฝน' : 'กล้อง NVG';
    out.push({
      id: 'weather',
      icon: 'cloud',
      label,
      detail: `HIT ${signed(-wx.hitPenalty)}${wx.sensorRange < 200 ? ` · เห็นไกล ${wx.sensorRange} ม.` : ''}`,
      tone: 'debuff',
      value: `HIT ${signed(-wx.hitPenalty)}`,
    });
  }
  if (snap.operators.some((o) => hasClassSkill(o, 'decon') && !(o.wounded && !snap.sideOp))) {
    out.push({ id: 'decon', icon: 'medkit', label: 'ล้างพิษ', detail: 'มี medic: พิษกรดหายเร็วขึ้น 2 เท่า', tone: 'buff', value: '×2' });
  }
  if (snap.ammoStock < 1) {
    out.push({ id: 'dry', icon: 'slot-magazine', label: 'แม็กหมดคลัง', detail: `รีโหลดช้าลง ${AMMO.DRY_RELOAD_MULT} เท่า · ซื้อลังกระสุนใน ARMORY`, tone: 'debuff', value: `×${AMMO.DRY_RELOAD_MULT}` });
  }
  for (const id of snap.doctrines) {
    const d = DOCTRINE_BY_ID[id];
    if (d) out.push({ id: `doc-${id}`, icon: 'doctrine', label: d.thaiName, detail: d.desc, tone: 'buff' });
  }
  return out;
}

export interface SoldierHealth {
  pct: number;
  text: string;
  color: string;
  /** hurt badly enough to sit out the next day if the op ended now */
  critical: boolean;
}

/** Health only drops on side ops; on the wall a soldier is either fit or sitting the day out wounded */
export function soldierHealth(op: OperatorEntity, inSideOp: boolean): SoldierHealth {
  if (!inSideOp && op.wounded) return { pct: 0, text: 'พัก', color: 'var(--signal-danger)', critical: true };
  const max = SIDE_OP_RULES.OP_HP;
  const hp = inSideOp ? Math.max(0, op.hp ?? max) : max;
  const pct = Math.min(100, (hp / max) * 100);
  const critical = pct < SIDE_OP_RULES.WOUND_PCT;
  return {
    pct,
    text: String(Math.ceil(hp)),
    color: pct < 30 ? 'var(--signal-danger)' : critical ? 'var(--signal-amber)' : 'var(--signal-ok)',
    critical,
  };
}

/** One short line: what the soldier is doing */
export function soldierActivity(op: OperatorEntity, snap: UISnapshot): { text: string; color: string } {
  if (op.wounded && !snap.sideOp) return { text: 'พักรักษาตัว', color: 'var(--signal-danger)' };
  if (op.resting && !snap.sideOp) return { text: 'พักในฐาน', color: 'var(--text-muted)' };
  if (!op.weapon) return { text: 'ไม่มีอาวุธ', color: 'var(--signal-danger)' };
  if (op.treating) {
    const self = op.treating.patientId === op.id;
    return { text: self ? 'ทำแผลตัวเอง' : op.treating.left < op.treating.total ? 'ทำแผลให้เพื่อน' : 'วิ่งไปหาคนเจ็บ', color: 'var(--signal-ok)' };
  }
  if (op.reloading > 0) return { text: `เปลี่ยนแม็ก ${op.reloading.toFixed(1)} วิ`, color: 'var(--signal-amber)' };
  if ((op.throwing ?? 0) > 0) return { text: 'ขว้างระเบิด', color: 'var(--signal-amber)' };
  if (snap.sideOp && op.noFire) return { text: 'กำลังเคลื่อนที่', color: 'var(--text-main)' };
  if (op.currentTargetId !== null) return { text: `ยิงเป้า ${op.currentTargetDist} ม.`, color: 'var(--text-main)' };
  return { text: snap.phase === 'COMBAT' ? 'เฝ้าแนว' : 'พร้อมรบ', color: 'var(--text-muted)' };
}
