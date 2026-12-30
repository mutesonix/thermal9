import { CLASSES, CLASS_STYLE, DOCTRINE_BY_ID, ECONOMY } from '../../config/balance';
import { MEDKIT } from '../../config/fob';
import { computeEffectiveWeaponStats, getRankDef, getXpProgress } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import { TIRED } from '../../game/tired';
import type { OperatorEntity, UISnapshot } from '../../game/types';
import { ClassIcon } from '../../art/classIcon';
import { Icon } from '../../art/uiIcons';
import { OperatorPortraitSvg } from '../../art/tacticalSvg';
import { useReact } from '../motion';
import { EffectChip, HudBar, HudHead } from './bits';
import { soldierName } from './soldierName';
import { soldierEffects, soldierHealth, squadEffects } from './soldierStatus';

interface SquadDockProps {
  snap: UISnapshot;
  engine: GameEngine;
  compact: boolean;
  drawerOpen: boolean;
  onSelectOperator: (id: number) => void;
  onOpenArmory: () => void;
}

/**
 * Roster panel, hanging off the top strip:
 *  - one card per soldier: name, rank, health, ammo and whatever is acting on them right now
 *  - effects on the whole squad are listed once, above the cards
 *  - keeps `data-op-card={op.id}` for SelectionTracker's leader line
 */
export function SquadDock({ snap, engine, compact, drawerOpen, onSelectOperator, onOpenArmory }: SquadDockProps) {
  const recruitCost = ECONOMY.recruitCost(snap.operators.length);
  const full = snap.operators.length >= snap.squadCap;
  const canRecruit = !full && snap.scrap >= recruitCost;
  // doctrines never run out: one chip here, spelled out in the dossier
  const squadFx = squadEffects(snap, engine).filter((fx) => !fx.id.startsWith('doc-'));
  if (snap.doctrines.length) {
    squadFx.push({
      id: 'doctrines',
      icon: 'doctrine',
      label: 'หลักนิยม',
      detail: snap.doctrines.map((d) => DOCTRINE_BY_ID[d]?.thaiName ?? d).join(', '),
      tone: 'buff',
      value: `×${snap.doctrines.length}`,
    });
  }

  return (
    <aside
      data-drawer="left"
      data-open={drawerOpen}
      className={compact ? 'c2-surface border-r flex flex-col overflow-hidden z-46' : 'hud-panel hud-side left-[8px] w-[264px] z-20'}
    >
      <HudHead icon="squad" title="SQUAD · กำลังพล" right={`${snap.operators.length}/${snap.squadCap}`} />

      {squadFx.length > 0 && (
        <div className="px-2.5 py-2 border-b shrink-0 flex flex-wrap gap-1 items-center" style={{ borderColor: 'var(--border-hair)' }}>
          <span className="hud-label mr-0.5">ทั้งหมู่</span>
          {squadFx.map((fx) => (
            <EffectChip key={fx.id} fx={fx} />
          ))}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll flex flex-col">
        {snap.operators.map((op) => (
          <SoldierCard key={op.id} op={op} snap={snap} engine={engine} selected={op.id === snap.selectedOperatorId} onSelect={() => onSelectOperator(op.id)} onOpenArmory={onOpenArmory} />
        ))}
      </div>

      {!snap.sideOp && !full && (
        <button
          onClick={() => engine.recruitOperator()}
          disabled={!canRecruit}
          className="hud-key shrink-0 h-[36px] w-full disabled:opacity-60"
          data-on={canRecruit && snap.phase === 'PREP'}
          style={{ boxShadow: 'none', borderRight: 0, borderTop: '1px solid var(--border-hair)' }}
        >
          <Icon name="recruit" size={14} />
          {`รับทหารใหม่ · ${recruitCost} SALVAGE`}
        </button>
      )}
    </aside>
  );
}

/** what a soldier who ranked up still has to pick */
export const pickLabel = (op: OperatorEntity) => (op.unitClass === 'RECRUIT' ? 'เลือกสายทหาร' : 'เลือกความสามารถ');

function SoldierCard({
  op,
  snap,
  engine,
  selected,
  onSelect,
  onOpenArmory,
}: {
  op: OperatorEntity;
  snap: UISnapshot;
  engine: GameEngine;
  selected: boolean;
  onSelect: () => void;
  onOpenArmory: () => void;
}) {
  const { name, tag } = soldierName(op.callsign);
  const rank = getRankDef(op.level);
  const xp = getXpProgress(op.level, op.xp);
  const canPromo = op.level < 7 && xp.canFieldPromote && snap.scrap >= xp.promoCost;
  const st = op.weapon ? computeEffectiveWeaponStats(op.weapon, op, snap.doctrines, snap.fireDisciplineTimer > 0) : null;
  const hp = soldierHealth(op, !!snap.sideOp);
  const fx = soldierEffects(op, snap, st);
  // hurt on a side op, or sitting the day out at the FOB (no kits there: the button leads to the shop)
  const canPatch = snap.sideOp ? !engine.medkitBlock(op.id) && hp.pct < (snap.sideOp.tired.includes(op.id) ? TIRED.START_HP : 80) : !!op.wounded && snap.phase === 'PREP';
  const reloading = op.reloading > 0;
  const ammoPct = !st ? 0 : reloading ? (1 - op.reloading / Math.max(0.1, op.reloadDuration)) * 100 : (op.ammo / Math.max(1, st.mag)) * 100;
  const ammoColor = reloading ? 'var(--signal-amber)' : ammoPct <= 25 ? 'var(--signal-danger)' : 'var(--text-main)';

  const card = useReact<HTMLDivElement, number>(hp.pct, (was, now) => (now < was - 0.5 ? 'hit' : now > was + 4 && 'good'));
  useReact(op.level, (was, now) => now > was && 'good', card);

  return (
    <div
      ref={card}
      data-op-card={op.id}
      data-on={selected}
      className="hud-card tac-left"
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onSelect()}
      title={tag ? `${tag} · ${name}` : name}
    >
      <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-[46px] h-[58px] shrink-0" />

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 leading-[1.45]">
          <span className="text-[13.5px] truncate" style={{ fontWeight: 500 }}>
            {name}
          </span>
          <span className="shrink-0 flex items-center gap-1.5 text-[11px]" title={`${rank.title} · ${CLASSES[op.unitClass].thaiName}`}>
            {(op.pendingPromotion || canPromo) && (
              <span className={op.pendingPromotion ? 'tp-pulse' : undefined} style={{ color: 'var(--signal-amber)' }} title={op.pendingPromotion ? 'เลื่อนขั้นแล้ว ยังไม่ได้เลือกสายหรือความสามารถ' : 'พร้อมเลื่อนยศ'}>
                ▲
              </span>
            )}
            <span style={{ color: 'var(--text-muted)' }}>{rank.code}</span>
            <ClassIcon cls={op.unitClass} size={15} color={CLASS_STYLE[op.unitClass].accent} />
          </span>
        </div>

        <div className="flex items-center gap-1.5 mt-0.5" aria-label={`พลังชีวิต ${hp.text}`}>
          <Icon name="hp" size={11} color={hp.color} strokeWidth={2.2} />
          <HudBar pct={hp.pct} color={hp.color} height={6} ghost />
          <span className="w-[24px] text-right text-[11.5px] leading-none tabular-nums" style={{ color: hp.critical ? hp.color : 'var(--text-main)' }}>
            {hp.text}
          </span>
        </div>

        {st ? (
          <>
            <div className="flex items-baseline justify-between gap-2 mt-1 text-[11px] leading-[1.35]">
              <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                {st.name}
              </span>
              <span className="shrink-0 tabular-nums" style={{ color: ammoColor }}>
                {reloading ? `รีโหลด ${op.reloading.toFixed(1)}s` : `${op.ammo}/${st.mag}`}
              </span>
            </div>
            <HudBar pct={ammoPct} color={ammoColor} height={2} style={{ marginTop: 2 }} />
          </>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenArmory();
            }}
            className="mt-1 w-full px-1.5 py-0.5 text-[11px] text-left aaa-btn-danger"
          >
            ไม่มีอาวุธ · จ่ายปืน ▶
          </button>
        )}

        {op.pendingPromotion && snap.phase === 'PREP' && !snap.sideOp && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              engine.openPromotion(op.id);
            }}
            className="mt-1.5 w-full px-1.5 py-0.5 text-[11.5px] flex items-center gap-1.5 aaa-btn-amber"
          >
            <Icon name="perk" size={12} />
            {pickLabel(op)}
          </button>
        )}

        {canPatch && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (snap.medkits > 0) engine.useMedkit(op.id);
              else onOpenArmory();
            }}
            className="mt-1.5 w-full px-1.5 py-0.5 text-[11px] flex items-center gap-1.5 aaa-btn"
            style={{ color: 'var(--signal-ok)' }}
            title={snap.sideOp ? `ฟื้น +${MEDKIT.HEAL} HP ใน ${MEDKIT.TIME} วิ ระหว่างนั้นยิงไม่ได้` : 'หายบาดเจ็บทันที ออกรบวันถัดไปได้'}
          >
            <Icon name="medkit" size={12} />
            {snap.medkits > 0 ? `ใช้ medkit (เหลือ ${snap.medkits})` : 'ซื้อ medkit ที่ ARMORY'}
          </button>
        )}

        {fx.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {fx.map((f) => (
              <EffectChip key={f.id} fx={f} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
