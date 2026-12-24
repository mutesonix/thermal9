import {
  ATTACHMENT_BY_ID,
  CAPS,
  CLASSES,
  CLASS_STYLE,
  MK_TIERS,
  SOLDIER_PERKS,
  classSkillsFor,
  type TargetPriority,
} from '../../config/balance';
import { ClassIcon } from '../../art/classIcon';
import { Icon } from '../../art/uiIcons';
import { computeEffectiveWeaponStats, getRankDef, getXpProgress } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import type { OperatorEntity, UISnapshot } from '../../game/types';
import { OperatorPortraitSvg, WeaponCardSvg } from '../../art/tacticalSvg';
import { EffectRow, HudBar, HudHead } from './bits';
import { soldierName } from './soldierName';
import { pickLabel } from './SquadDock';
import { soldierActivity, soldierEffects, soldierHealth, squadEffects } from './soldierStatus';

interface UnitInspectorDrawerProps {
  snap: UISnapshot;
  engine: GameEngine;
  operator: OperatorEntity | undefined;
  open: boolean;
  compact: boolean;
  onOpen: () => void;
  onClose: () => void;
  onOpenArmory: () => void;
}

const PRIORITIES: { id: TargetPriority; label: string }[] = [
  { id: 'CLOSEST', label: 'ใกล้สุด' },
  { id: 'STRONGEST', label: 'อึดสุด' },
  { id: 'FASTEST', label: 'เร็วสุด' },
];

/**
 * Soldier dossier on the right: who it is, health, everything acting on them with numbers and time left,
 * then weapon, orders and skills. Collapses when a day starts so the kill-zone stays open; [I], a roster
 * card or the tab on the right edge opens it again.
 */
export function UnitInspectorDrawer({ snap, engine, operator, open, compact, onOpen, onClose, onOpenArmory }: UnitInspectorDrawerProps) {
  if (!operator) return null;

  const { name, tag } = soldierName(operator.callsign);
  const rank = getRankDef(operator.level);
  const cls = CLASSES[operator.unitClass];
  const accent = CLASS_STYLE[operator.unitClass].accent;
  const xp = getXpProgress(operator.level, operator.xp);
  const isMaxRank = operator.level >= 7;
  const st = operator.weapon ? computeEffectiveWeaponStats(operator.weapon, operator, snap.doctrines, snap.fireDisciplineTimer > 0) : null;
  const canPayPromo = !isMaxRank && xp.canFieldPromote && snap.scrap >= xp.promoCost;
  const hp = soldierHealth(operator, !!snap.sideOp);
  const doing = soldierActivity(operator, snap);
  const effects = [...soldierEffects(operator, snap, st), ...squadEffects(snap, engine)];
  const skills = classSkillsFor(operator.unitClass).filter((s) => operator.level >= s.level);
  const perks = SOLDIER_PERKS.filter((p) => operator.perks.includes(p.id));

  return (
    <>
      {!compact && !open && (
        <button data-guide="open-unit" onClick={onOpen} className="hud-panel hud-key absolute right-[8px] top-[59px] h-[34px] z-[26]" style={{ color: 'var(--text-main)' }} title="เปิดข้อมูลทหาร (I)">
          {canPayPromo && <span className="w-2 h-2 aaa-pulse-amber" style={{ background: 'var(--signal-amber)' }} />}
          <Icon name="soldier" size={14} color="var(--signal-amber)" />
          <span>{name}</span>
          <span className="aaa-keycap">I</span>
        </button>
      )}

      <aside
        data-drawer="right"
        data-open={open}
        className={compact ? 'c2-surface border-l flex flex-col overflow-hidden z-46' : 'hud-panel hud-side aaa-inspector-drawer right-[8px] w-[296px] z-[26]'}
      >
        <HudHead icon="soldier" title="SOLDIER · ข้อมูลทหาร">
          <button onClick={onClose} className="flex items-center gap-1.5 text-[13px] hover:text-white" style={{ color: 'var(--text-muted)' }} title="ปิดข้อมูลทหาร (I)" aria-label="ปิดข้อมูลทหาร">
            {!compact && <span className="aaa-keycap">I</span>}
            <Icon name="close" size={12} />
          </button>
        </HudHead>

        {/* keyed: another soldier slides in */}
        <div key={operator.id} className="tac-right flex-1 min-h-0 overflow-y-auto aaa-scroll">
          {/* who */}
          <div className="hud-section">
            <div className="flex gap-3">
              <OperatorPortraitSvg seed={operator.portraitSeed} level={operator.level} unitClass={operator.unitClass} optic={snap.optic} className="w-[76px] h-[92px] shrink-0" />
              <div className="flex-1 min-w-0">
                {tag && <div className="hud-mono">{tag}</div>}
                <div className="text-[18px] leading-[1.4] truncate" title={name}>
                  {name}
                </div>
                <div className="text-[11.5px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>
                  <span style={{ color: 'var(--signal-amber)' }}>{rank.code}</span> · {rank.title}
                </div>
                <div className="text-[11.5px] leading-[1.5] flex items-center gap-1.5" style={{ color: accent }}>
                  <ClassIcon cls={operator.unitClass} size={13} />
                  <span className="truncate">{cls.thaiName}</span>
                </div>
              </div>
            </div>

            <div className="flex items-baseline justify-between mt-2.5 text-[11.5px]">
              <span style={{ color: 'var(--text-muted)' }}>พลังชีวิต</span>
              <span className="tabular-nums" style={{ color: hp.color }}>
                {operator.wounded && !snap.sideOp ? 'บาดเจ็บ' : `${hp.text} / 100`}
              </span>
            </div>
            <HudBar pct={hp.pct} color={hp.color} height={8} style={{ marginTop: 3 }} ghost />

            <div className="flex items-baseline justify-between mt-2 text-[11.5px]">
              <span style={{ color: doing.color }}>{doing.text}</span>
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                ฆ่าแล้ว <span style={{ color: 'var(--text-main)' }}>{operator.kills}</span>
              </span>
            </div>
          </div>

          {/* effects */}
          <div className="hud-section">
            <SectionTitle right={effects.length ? String(effects.length) : undefined}>สถานะและบัฟ</SectionTitle>
            {effects.length ? (
              <div className="flex flex-col gap-1">
                {effects.map((fx) => (
                  <EffectRow key={fx.id} fx={fx} />
                ))}
              </div>
            ) : (
              <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                ปกติ ไม่มีบัฟหรือดีบัฟ
              </div>
            )}
          </div>

          {/* weapon */}
          <div className="hud-section">
            {operator.weapon && st ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] truncate" style={{ fontWeight: 500 }}>
                      {st.name}
                    </div>
                    <div className="hud-mono">
                      {st.caliber} · Mk.{MK_TIERS[st.mk].roman}
                    </div>
                  </div>
                  <button onClick={onOpenArmory} className="aaa-btn px-2 py-1 text-[11px] shrink-0 flex items-center gap-1.5" title="เปิด Armory และ Gunsmith (TAB)">
                    แต่งปืน <span className="aaa-keycap">TAB</span>
                  </button>
                </div>
                <WeaponCardSvg weaponId={operator.weapon.baseId} optic={snap.optic} attachments={operator.weapon.attachments} className="w-full h-12 my-1.5" />
                <div className="grid grid-cols-3 gap-px" style={{ background: 'var(--border-hair)' }}>
                  <Stat label="แม่นยำ" value={`${operator.currentHitPct}%`} color={operator.currentHitPct < 45 ? 'var(--signal-danger)' : 'var(--signal-amber)'} />
                  <Stat label="ดาเมจ" value={`${st.dmgPerPellet}${st.pellets > 1 ? `×${st.pellets}` : ''}`} />
                  <Stat label="เจาะเกราะ" value={st.pen} />
                  <Stat label="ระยะ" value={`${st.range} ม.`} />
                  <Stat label="นัด/นาที" value={st.rpm} />
                  <Stat label="คริติคอล" value={`${st.critPct}%`} />
                </div>
                {st.proficiency === 'OPTIMAL' && (
                  <div className="text-[11px] mt-1.5" style={{ color: 'var(--signal-ok)' }}>
                    ปืนตรงสาย ได้โบนัสคลาสเต็ม
                  </div>
                )}
                {operator.weapon.attachments.length > 0 && (
                  <div className="text-[11px] mt-1 leading-[1.5]" style={{ color: 'var(--text-muted)' }}>
                    {operator.weapon.attachments.map((aid) => ATTACHMENT_BY_ID[aid]?.name ?? aid).join(' · ')}
                  </div>
                )}
              </>
            ) : (
              <button onClick={onOpenArmory} className="w-full p-2.5 aaa-btn-danger text-left text-[12px]">
                ไม่มีอาวุธ · กดเพื่อเปิดคลังแสง <span className="aaa-keycap">TAB</span>
              </button>
            )}
          </div>

          {/* orders */}
          <div className="hud-section">
            <SectionTitle>เลือกยิงเป้า</SectionTitle>
            <div data-guide="prio" className="grid grid-cols-3 border" style={{ borderColor: 'var(--border-hair)' }}>
              {PRIORITIES.map((m) => (
                <button key={m.id} onClick={() => engine.setOperatorPriority(operator.id, m.id)} className="hud-key h-[30px]" data-on={operator.targetMode === m.id}>
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* rank + skills */}
          <div className="p-2.5">
            <SectionTitle right={isMaxRank ? 'MAX' : `XP ${Math.round(xp.pct)}%`}>ยศและสกิล</SectionTitle>
            <HudBar pct={xp.pct} color="var(--signal-amber)" height={3} />
            {operator.pendingPromotion && snap.phase === 'PREP' && !snap.sideOp && (
              <button onClick={() => engine.openPromotion(operator.id)} className="w-full mt-2 px-2.5 py-1.5 flex items-center gap-2 text-[12px] aaa-btn-amber aaa-pulse-amber">
                <Icon name="perk" size={14} /> {pickLabel(operator)}
              </button>
            )}
            {!isMaxRank && (
              <button
                onClick={() => engine.fieldPromoteOperator(operator.id)}
                disabled={!canPayPromo}
                className={`w-full mt-2 px-2.5 py-1.5 flex items-center justify-between text-[12px] ${canPayPromo ? 'aaa-btn-amber aaa-pulse-amber' : 'aaa-btn !opacity-60'}`}
              >
                <span>{xp.canFieldPromote ? '▲ เลื่อนยศทันที' : 'เลื่อนยศได้เมื่อ XP ถึง 50%'}</span>
                <span className="tabular-nums">{xp.promoCost} SALVAGE</span>
              </button>
            )}
            <ul className="mt-2 flex flex-col gap-1.5">
              {skills.map((s) => (
                <Skill key={s.id} name={s.name} th={s.th} color={accent} />
              ))}
              {perks.map((p) => (
                <Skill key={p.id} name={p.name} th={p.desc} color="var(--signal-amber)" />
              ))}
            </ul>
            {perks.length < CAPS.MAX_PERKS && (
              <div className="text-[11px] mt-2" style={{ color: 'var(--text-dim)' }}>
                PERK {perks.length}/{CAPS.MAX_PERKS} · เลือกเพิ่มที่ยศ CPL, SSG, CPT
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

function SectionTitle({ children, right }: { children: string; right?: string }) {
  return (
    <div className="flex items-baseline justify-between mb-1.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
      <span>{children}</span>
      {right && <span className="hud-mono">{right}</span>}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="px-2 py-1.5" style={{ background: 'var(--bg-panel)' }}>
      <div className="text-[14px] leading-tight tabular-nums" style={{ color: color ?? 'var(--text-main)' }}>
        {value}
      </div>
      <div className="text-[10.5px] leading-[1.4]" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
    </div>
  );
}

function Skill({ name, th, color }: { name: string; th: string; color: string }) {
  return (
    <li className="pl-2.5 leading-[1.5]" style={{ boxShadow: `inset 2px 0 0 ${color}` }}>
      <div className="text-[11.5px]">{name}</div>
      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
        {th}
      </div>
    </li>
  );
}
