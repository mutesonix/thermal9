import {
  ATTACHMENT_BY_ID,
  CAPS,
  CLASSES,
  CLASS_STYLE,
  MK_TIERS,
  SOLDIER_PERKS,
  type TargetPriority,
} from '../../config/balance';
import { computeEffectiveWeaponStats, getRankDef, getXpProgress } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import type { OperatorEntity, UISnapshot } from '../../game/types';
import { OperatorPortraitSvg, WeaponCardSvg } from '../../art/tacticalSvg';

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

/**
 * Collapsible Floating Right Unit Dossier Drawer:
 *  - Auto-collapses when wave combat starts so the 3D kill-zone is wide open.
 *  - Re-open via `[I]`, clicking any operator in SquadDock, or clicking the slim right-edge pill.
 */
export function UnitInspectorDrawer({
  snap,
  engine,
  operator,
  open,
  compact,
  onOpen,
  onClose,
  onOpenArmory,
}: UnitInspectorDrawerProps) {
  if (!operator) return null;

  const rank = getRankDef(operator.level);
  const cls = CLASSES[operator.unitClass];
  const classAccent = CLASS_STYLE[operator.unitClass].accent;
  const xpProg = getXpProgress(operator.level, operator.xp);
  const isMaxRank = operator.level >= 7;
  const st = operator.weapon
    ? computeEffectiveWeaponStats(operator.weapon, operator, snap.doctrines, snap.fireDisciplineTimer > 0)
    : null;
  const canPayPromo = !isMaxRank && xpProg.canFieldPromote && snap.scrap >= xpProg.promoCost;

  return (
    <>
      {/* Slim right-edge reopen pill when drawer is collapsed on desktop */}
      {!compact && !open && (
        <button
          onClick={onOpen}
          className="aaa-dock absolute right-2 top-[54px] z-[26] px-2.5 py-1.5 flex items-center gap-2 text-[10.5px] font-mono-tech aaa-btn"
          title="Open Unit Dossier (I)"
        >
          {canPayPromo && (
            <span
              className="w-2 h-2 aaa-pulse-amber"
              style={{ background: 'var(--signal-amber)' }}
            />
          )}
          <span className="font-semibold">{operator.callsign.split(' ')[0]}</span>
          <span className="aaa-keycap">I</span>
        </button>
      )}

      <aside
        data-drawer="right"
        data-open={open}
        className={
          compact
            ? 'c2-surface border-l flex flex-col overflow-hidden z-46'
            : 'aaa-dock-strong aaa-inspector-drawer absolute right-2 top-[54px] bottom-[68px] w-[274px] z-[26] flex flex-col overflow-hidden'
        }
      >
        <div
          className="px-2.5 py-1.5 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border-hair)', background: 'rgba(4,5,5,0.65)' }}
        >
          <span className="text-[10.5px] font-mono-tech font-semibold tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
            UNIT DOSSIER · หน่วยรบ
          </span>
          <button
            onClick={onClose}
            className="aaa-btn px-1.5 py-0.5 text-[10px] font-mono-tech flex items-center gap-1"
            title="Collapse Unit Dossier (I)"
          >
            {!compact && <span className="aaa-keycap">I</span>}
            <span>×</span>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll p-2.5 text-xs flex flex-col gap-2">
          {/* Soldier Dossier Card */}
          <div
            className="p-2 border flex gap-2.5"
            style={{
              borderColor: 'var(--border-hair)',
              background: 'rgba(13, 14, 14, 0.85)',
              boxShadow: `inset 3px 0 0 ${classAccent}`,
            }}
          >
            <OperatorPortraitSvg
              seed={operator.portraitSeed}
              level={operator.level}
              unitClass={operator.unitClass}
              optic={snap.optic}
              className="w-[82px] h-[64px] shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-center font-mono-tech">
                <span className="text-[10px] font-semibold" style={{ color: 'var(--signal-amber)' }}>
                  {rank.code} · LV.{operator.level}/7
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {operator.kills} KILLS
                </span>
              </div>
              <div className="font-semibold text-[13px] mt-0.5 truncate">{operator.callsign}</div>
              <div className="text-[10.5px] truncate" style={{ color: classAccent }}>
                {cls.thaiName}
              </div>

              {/* XP Bar with 50% Field Promotion notch */}
              <div className="relative mt-1.5 w-full h-1.5 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
                <div
                  className="h-full transition-[width] duration-200"
                  style={{ width: `${xpProg.pct}%`, backgroundColor: 'var(--signal-amber)' }}
                />
                {!isMaxRank && (
                  <div
                    className="absolute top-0 bottom-0 left-1/2 w-px"
                    style={{ background: 'rgba(255,255,255,0.35)' }}
                    title="เกณฑ์ 50% สำหรับ Field Promotion"
                  />
                )}
              </div>
              <div className="flex justify-between text-[9px] font-mono-tech mt-0.5" style={{ color: 'var(--text-dim)' }}>
                <span>XP {operator.xp}</span>
                <span>{isMaxRank ? 'MAX' : `${Math.round(xpProg.pct)}%`}</span>
              </div>
            </div>
          </div>

          {/* Field Promotion CTA */}
          <button
            onClick={() => engine.fieldPromoteOperator(operator.id)}
            disabled={!canPayPromo}
            className={`w-full py-1.5 px-2.5 text-left ${canPayPromo ? 'aaa-btn-amber aaa-pulse-amber' : 'aaa-btn'}`}
          >
            <div className="flex justify-between items-center text-[10.5px] font-mono-tech font-semibold">
              <span>{isMaxRank ? 'MAX RANK (CPT)' : '▲ FIELD PROMOTION'}</span>
              <span>{isMaxRank ? '' : `${xpProg.promoCost} SALV`}</span>
            </div>
            <div className="text-[9.5px] mt-0.5" style={{ color: canPayPromo ? 'rgba(8,8,7,0.78)' : 'var(--text-muted)' }}>
              {isMaxRank
                ? 'ยศสูงสุดแล้ว'
                : xpProg.canFieldPromote
                ? operator.level === 1
                  ? 'พร้อมเลื่อนเป็น PFC เพื่อเลือกสายอาชีพ'
                  : 'พร้อมเลื่อนยศทันที'
                : 'สะสม XP ≥ 50% เพื่อเร่งเลื่อนยศ'}
            </div>
          </button>

          {/* Equipped Weapon Card */}
          {operator.weapon && st ? (
            <div
              className="p-2 border space-y-1.5"
              style={{ borderColor: 'var(--border-hair)', background: 'rgba(13, 14, 14, 0.85)' }}
            >
              <div className="flex justify-between items-center text-[9.5px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                <span>
                  {st.category} · {st.caliber}
                </span>
                <span style={{ color: 'var(--signal-amber)' }}>Mk.{MK_TIERS[st.mk].roman}</span>
              </div>

              <WeaponCardSvg
                weaponId={operator.weapon.baseId}
                optic={snap.optic}
                attachments={operator.weapon.attachments}
                className="w-full h-11"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[12px] truncate">{st.name}</div>
                <button
                  onClick={onOpenArmory}
                  className="aaa-btn px-1.5 py-0.5 text-[9.5px] font-mono-tech shrink-0"
                  title="เปิด Armory & Gunsmith (TAB)"
                >
                  GEAR <span className="aaa-keycap">TAB</span>
                </button>
              </div>

              <div
                className="px-1.5 py-0.5 border text-[9.5px] font-mono-tech font-semibold"
                style={{
                  color:
                    st.proficiency === 'PENALTY'
                      ? 'var(--signal-danger)'
                      : st.proficiency === 'OPTIMAL'
                      ? 'var(--signal-ok)'
                      : 'var(--text-muted)',
                  borderColor:
                    st.proficiency === 'PENALTY'
                      ? 'var(--signal-danger)'
                      : st.proficiency === 'OPTIMAL'
                      ? 'rgba(121, 184, 133, 0.45)'
                      : 'var(--border-hair)',
                  background:
                    st.proficiency === 'PENALTY'
                      ? 'var(--signal-danger-bg)'
                      : st.proficiency === 'OPTIMAL'
                      ? 'var(--signal-ok-bg)'
                      : 'transparent',
                }}
              >
                {st.proficiencyLabel}
              </div>

              <div
                className="grid grid-cols-3 gap-x-2 gap-y-1 text-[10px] font-mono-tech pt-1.5 border-t"
                style={{ borderColor: 'var(--border-hair)' }}
              >
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>HIT </span>
                  <strong
                    style={{
                      color: operator.currentHitPct < 45 ? 'var(--signal-danger)' : 'var(--signal-amber)',
                    }}
                  >
                    {operator.currentHitPct}%
                  </strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>DMG </span>
                  <strong>
                    {st.dmgPerPellet}
                    {st.pellets > 1 ? `×${st.pellets}` : ''}
                  </strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>PEN </span>
                  <strong>{st.pen}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>RNG </span>
                  <strong>{st.range}m</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>RPM </span>
                  <strong>{st.rpm}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>CRIT </span>
                  <strong>{st.critPct}%</strong>
                </div>
              </div>

              {operator.weapon.attachments.length > 0 && (
                <div
                  className="pt-1 border-t text-[9.5px] font-mono-tech flex flex-wrap gap-1"
                  style={{ borderColor: 'var(--border-hair)' }}
                >
                  {operator.weapon.attachments.map((aid) => (
                    <span
                      key={aid}
                      className="px-1.5 py-0.5 border truncate max-w-full"
                      style={{ borderColor: 'var(--border-hair)', color: 'var(--text-muted)' }}
                    >
                      + {ATTACHMENT_BY_ID[aid]?.name ?? aid}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button onClick={onOpenArmory} className="p-2.5 aaa-btn-danger text-left text-[11px] font-mono-tech">
              <div className="font-semibold">UNARMED · ไม่ได้ติดตั้งอาวุธ</div>
              <div className="text-[10px] mt-0.5 opacity-85">กดเพื่อเปิดคลังแสง [TAB] จ่ายอาวุธ</div>
            </button>
          )}

          {/* Target Priority */}
          <div
            className="p-2 border space-y-1"
            style={{ borderColor: 'var(--border-hair)', background: 'rgba(13, 14, 14, 0.85)' }}
          >
            <div className="text-[9.5px] font-mono-tech tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
              TARGET PRIORITY · เป้าหมาย
            </div>
            <div className="grid grid-cols-3 gap-1 text-[10px] font-mono-tech">
              {(
                [
                  { id: 'CLOSEST', label: 'NEAR', th: 'ใกล้สุด' },
                  { id: 'STRONGEST', label: 'HEAVY', th: 'อึดสุด' },
                  { id: 'FASTEST', label: 'FAST', th: 'เร็วสุด' },
                ] as { id: TargetPriority; label: string; th: string }[]
              ).map((m) => {
                const active = operator.targetMode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => engine.setOperatorPriority(operator.id, m.id)}
                    className={`py-1 flex flex-col items-center leading-tight ${active ? 'aaa-btn-amber' : 'aaa-btn'}`}
                  >
                    <span className="font-semibold">{m.label}</span>
                    <span className="text-[8.5px] opacity-75">{m.th}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Soldier Perks */}
          <div className="space-y-1 mt-auto">
            <div className="text-[9.5px] font-mono-tech tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
              PERKS ({operator.perks.length}/{CAPS.MAX_PERKS})
            </div>
            {operator.perks.length > 0 ? (
              <div className="flex flex-col gap-1">
                {operator.perks.map((pid) => {
                  const p = SOLDIER_PERKS.find((x) => x.id === pid);
                  return p ? (
                    <div
                      key={pid}
                      className="text-[10px] font-mono-tech px-1.5 py-1 border"
                      style={{
                        borderColor: 'var(--signal-amber-border)',
                        background: 'var(--signal-amber-bg)',
                        color: 'var(--signal-amber)',
                      }}
                    >
                      {p.name} · <span style={{ color: 'var(--text-muted)' }}>{p.thaiName}</span>
                    </div>
                  ) : null;
                })}
              </div>
            ) : (
              <div className="text-[10px] font-mono-tech" style={{ color: 'var(--text-dim)' }}>
                ปลดล็อกที่ยศ CPL / SSG / CPT
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
