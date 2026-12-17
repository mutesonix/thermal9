import { CLASSES, CLASS_STYLE, ECONOMY } from '../../config/balance';
import { computeEffectiveWeaponStats, getRankDef, getXpProgress } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';
import { ClassTag } from '../../art/classIcon';
import { OperatorPortraitSvg } from '../../art/tacticalSvg';

interface SquadDockProps {
  snap: UISnapshot;
  engine: GameEngine;
  compact: boolean;
  drawerOpen: boolean;
  onSelectOperator: (id: number) => void;
  onOpenArmory: () => void;
}

/**
 * Floating Left Squad Dock:
 *  - Preserves `data-op-card={op.id}` for SelectionTracker leader lines.
 *  - Surfaces actionable micro-badges: ▲ PROMO (amber pulse), ! ผิดสาย (crimson), UNARMED, WIA/ACID.
 *  - Slides cleanly as a drawer on touch/compact screens.
 */
export function SquadDock({
  snap,
  engine,
  compact,
  drawerOpen,
  onSelectOperator,
  onOpenArmory,
}: SquadDockProps) {
  const recruitCost = ECONOMY.recruitCost(snap.operators.length);
  const canRecruit = snap.operators.length < snap.squadCap && snap.scrap >= recruitCost;

  return (
    <aside
      data-drawer="left"
      data-open={drawerOpen}
      className={
        compact
          ? 'c2-surface border-r flex flex-col overflow-hidden z-46'
          : 'aaa-dock absolute left-2 top-[54px] bottom-[68px] w-[228px] z-20 flex flex-col overflow-hidden'
      }
    >
      <div
        className="px-2.5 py-1.5 border-b flex items-center justify-between shrink-0"
        style={{ borderColor: 'var(--border-hair)', background: 'rgba(4,5,5,0.65)' }}
      >
        <span className="text-[10.5px] font-mono-tech font-semibold tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
          SQUAD · กำลังพล
        </span>
        <span className="text-[10.5px] font-mono-tech font-semibold" style={{ color: 'var(--text-main)' }}>
          {snap.operators.length}/{snap.squadCap}
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll p-1.5 flex flex-col gap-1.5">
        {snap.operators.map((op) => {
          const isSelected = op.id === snap.selectedOperatorId;
          const rank = getRankDef(op.level);
          const cls = CLASSES[op.unitClass];
          const xpProg = getXpProgress(op.level, op.xp);
          const canPromo = op.level < 7 && xpProg.canFieldPromote && snap.scrap >= xpProg.promoCost;
          const st = op.weapon
            ? computeEffectiveWeaponStats(op.weapon, op, snap.doctrines, snap.fireDisciplineTimer > 0)
            : null;
          const ammoPct = st
            ? op.reloading > 0
              ? (1 - op.reloading / Math.max(0.1, op.reloadDuration)) * 100
              : (op.ammo / Math.max(1, st.mag)) * 100
            : 0;
          const lowMag = !!st && op.reloading <= 0 && ammoPct <= 25;
          const isPenalty = st?.proficiency === 'PENALTY';

          return (
            <div
              key={op.id}
              data-op-card={op.id}
              onClick={() => onSelectOperator(op.id)}
              className="p-1.5 border cursor-pointer transition-colors flex gap-2 text-xs relative"
              style={{
                backgroundColor: isSelected ? 'rgba(28, 30, 30, 0.92)' : 'rgba(12, 13, 13, 0.78)',
                borderColor: isSelected
                  ? 'var(--signal-amber)'
                  : canPromo
                  ? 'var(--signal-amber-border)'
                  : 'var(--border-hair)',
                boxShadow: `inset 3px 0 0 ${CLASS_STYLE[op.unitClass].accent}`,
              }}
            >
              <OperatorPortraitSvg
                seed={op.portraitSeed}
                level={op.level}
                unitClass={op.unitClass}
                optic={snap.optic}
                className="w-[46px] h-[46px] shrink-0"
              />

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-0.5">
                <div className="flex justify-between items-center font-mono-tech gap-1">
                  <span className="text-[11px] font-semibold truncate">
                    <span style={{ color: 'var(--signal-amber)' }}>{rank.code}</span> {op.callsign.split(' ')[0]}
                    {op.pendingPromotion && (
                      <span className="ml-1 tp-pulse" title="เลื่อนขั้นแล้ว · เลือกคลาส/perk หลังจบ wave" style={{ color: 'var(--signal-amber)' }}>
                        ▲
                      </span>
                    )}
                  </span>
                  <span className="text-[9.5px] shrink-0">
                    <ClassTag cls={op.unitClass} label={`${cls.shortTag} ${op.level}`} size={10} />
                  </span>
                </div>

                {st ? (
                  <>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {st.name}
                      </span>
                      {canPromo && (
                        <span
                          className="aaa-pulse-amber px-1 text-[8.5px] font-mono-tech font-semibold shrink-0"
                          style={{ background: 'var(--signal-amber)', color: 'var(--signal-amber-ink)' }}
                          title="พร้อมเลื่อนยศ — คลิกเพื่อดู Unit Inspector"
                        >
                          ▲ PROMO
                        </span>
                      )}
                    </div>

                    <div className="w-full h-1 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
                      <div
                        className="h-full transition-[width] duration-75"
                        style={{
                          width: `${Math.max(0, Math.min(100, ammoPct))}%`,
                          backgroundColor:
                            op.reloading > 0
                              ? 'var(--signal-amber)'
                              : lowMag
                              ? 'var(--signal-danger)'
                              : 'var(--text-main)',
                        }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[9.5px] font-mono-tech gap-1">
                      <span style={{ color: op.reloading > 0 ? 'var(--signal-amber)' : 'var(--text-dim)' }}>
                        {op.reloading > 0 ? 'RELOAD' : `${op.ammo}/${st.mag}`}
                      </span>
                      <div className="flex items-center gap-1">
                        {isPenalty && (
                          <span
                            className="px-1 text-[8.5px] font-semibold"
                            style={{ background: 'var(--signal-danger-bg)', color: 'var(--signal-danger)' }}
                            title="ถือปืนนอกสาย (-15 HIT)"
                          >
                            ! ผิดสาย
                          </span>
                        )}
                        {op.wounded && (
                          <span
                            className="px-1 text-[8.5px] font-semibold"
                            style={{ background: 'var(--signal-danger-bg)', color: 'var(--signal-danger)' }}
                          >
                            WIA
                          </span>
                        )}
                        {op.acidDebuffTimer > 0 && (
                          <span
                            className="px-1 text-[8.5px] font-semibold"
                            style={{ background: 'var(--signal-danger-bg)', color: 'var(--signal-danger)' }}
                          >
                            ACID
                          </span>
                        )}
                        <span
                          className="font-semibold"
                          style={{
                            color: op.currentHitPct < 45 ? 'var(--signal-danger)' : 'var(--text-main)',
                          }}
                        >
                          {op.currentHitPct}%
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenArmory();
                    }}
                    className="mt-1 px-1.5 py-0.5 text-[9.5px] font-mono-tech font-semibold text-left aaa-btn-danger"
                  >
                    UNARMED · EQUIP ▶
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="p-1.5 border-t shrink-0"
        style={{ borderColor: 'var(--border-hair)', background: 'rgba(4,5,5,0.75)' }}
      >
        <button
          onClick={() => engine.recruitOperator()}
          disabled={!canRecruit}
          className={`w-full py-1.5 px-2 text-[10.5px] font-mono-tech font-semibold ${
            canRecruit && snap.phase === 'PREP' ? 'aaa-btn-amber' : 'aaa-btn'
          }`}
        >
          {snap.operators.length >= snap.squadCap
            ? `BARRACKS FULL (${snap.squadCap})`
            : `+ RECRUIT PVT (${recruitCost})`}
        </button>
      </div>
    </aside>
  );
}
