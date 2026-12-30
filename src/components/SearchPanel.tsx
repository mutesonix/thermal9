import { useEffect } from 'react';
import { FINDS, PAPERS, SEARCH_RULES, foundText, riskLabel, type FindKind, type SearchState } from '../game/search';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { ClassIcon } from '../art/classIcon';
import { Icon, type IconName } from '../art/uiIcons';
import { soldierName } from './hud/soldierName';
import { TacAlt } from './Tac';

const FIND_ICON: Record<FindKind, IconName> = { car: 'salvage', cupboard: 'medkit', shop: 'shop', crate: 'mods', box: 'storage', stairs: 'range' };
const RISK_COLOR = { 1: 'var(--signal-ok)', 2: 'var(--signal-amber)', 3: 'var(--signal-danger)' } as const;

/**
 * The team stands at a find: the fight waits while the player decides who opens it, or to walk on.
 * Keys 1-3 pick a soldier, 0 or Space walks on.
 */
export function SearchPanel({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const q = snap.sideOp?.search;
  const asking = q?.stage === 'ask';
  useEffect(() => {
    if (!asking) return;
    const k = (e: KeyboardEvent) => {
      const n = e.key === '0' || e.key === ' ' ? null : Number(e.key) - 1;
      const op = n === null ? null : engine.operators[n];
      if (n !== null && !op) return;
      e.preventDefault();
      e.stopPropagation();
      engine.chooseSearch(op ? op.id : null);
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [asking, engine]);
  if (!q || !snap.sideOp) return null;
  const spot = q.spots[q.at];

  if (q.stage === 'open' && spot) {
    const op = snap.operators.find((o) => o.id === q.opener);
    return (
      <div className="fixed left-1/2 -translate-x-1/2 bottom-[205px] short:bottom-[92px] z-30 w-[min(320px,88vw)] hud-panel px-3 py-2.5 pointer-events-none">
        <div className="flex justify-between text-[13px]">
          <span>
            {op ? soldierName(op.callsign).short : ''} กำลังค้น{FINDS[spot.kind].th}
          </span>
        </div>
        <div className="h-[5px] mt-2" style={{ background: 'rgba(255,255,255,0.13)' }}>
          <div className="h-full" style={{ width: `${Math.min(100, (q.work / FINDS[spot.kind].secs) * 100)}%`, background: 'var(--signal-amber)' }} />
        </div>
      </div>
    );
  }
  if (!asking || !spot) return null;
  const def = FINDS[spot.kind];
  const risk = riskLabel(spot.kind, q.noise);
  const bite = spot.kind === 'cupboard';
  return (
    <div className="fixed inset-x-0 bottom-[120px] short:bottom-2 z-[45] flex justify-center px-3 pointer-events-none">
      <div role="dialog" aria-label={`เจอ${def.th}`} className="tp-frame tac-up pointer-events-auto w-full max-w-[620px] border" style={{ borderColor: 'var(--signal-amber)', background: 'rgba(6,7,7,0.95)', fontFamily: 'var(--font-ui)' }}>
        <div className="px-4 pt-3 pb-3 short:py-2 flex items-start gap-4">
          <span className="shrink-0 w-[46px] h-[46px] flex items-center justify-center border" style={{ borderColor: 'var(--border-strong)', color: 'var(--signal-amber)' }}>
            <Icon name={FIND_ICON[spot.kind]} size={27} strokeWidth={1.3} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[19px] leading-tight">{def.th}</div>
            <div className="text-[13.5px] mt-1">
              {spot.note ? `ใบกำกับแจ้งว่าเป็น${PAPERS[spot.note]}` : def.may}
              {spot.note === 'cargo' && ' มักมี Salvage กับ Parts'}
            </div>
            <div className="text-[13px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {def.danger}
            </div>
          </div>
          {!def.must && <div className="shrink-0 text-right">
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              เสี่ยง
            </div>
            <div className="text-[20px] leading-tight" style={{ color: RISK_COLOR[risk.level] }}>
              {risk.th}
            </div>
            <div className="flex justify-end gap-[3px] mt-1" aria-hidden>
              {[1, 2, 3].map((i) => (
                <i key={i} className="w-3.5 h-[3px]" style={{ background: i <= risk.level ? RISK_COLOR[risk.level] : 'rgba(255,255,255,0.14)' }} />
              ))}
            </div>
          </div>}
        </div>
        <div className="border-t px-4 py-3 short:py-2" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="text-[13px] mb-2" style={{ color: 'var(--text-muted)' }}>
            {def.must ? `ส่งใครขึ้นไป ใช้เวลา ${Math.ceil(q.hold ?? 0)} วิ ระหว่างนั้นเขาช่วยยิงไม่ได้` : `ให้ใครเปิด ใช้เวลา ${def.secs} วิ ระหว่างนั้นคนเปิดยิงไม่ได้`}
          </div>
          <div className="flex flex-wrap gap-2">
            {snap.operators.map((op, i) => {
              const hp = Math.round(op.hp ?? 100);
              const deadly = bite && hp <= SEARCH_RULES.BITE;
              return (
                <button key={op.id} type="button" onClick={() => engine.chooseSearch(op.id)} className="tp-item flex-1 min-w-[118px] px-3 py-2 flex items-center gap-2.5 text-left">
                  <span className="tp-num text-[17px] hidden sm:block short:hidden" style={{ color: 'var(--text-dim)' }}>
                    {i + 1}
                  </span>
                  <ClassIcon cls={op.unitClass} size={18} />
                  <span className="min-w-0 leading-tight">
                    <span className="block text-[13.5px] truncate">{soldierName(op.callsign).short}</span>
                    <span className="block text-[12px] tabular-nums" style={{ color: deadly ? 'var(--signal-danger)' : 'var(--text-muted)' }}>
                      {deadly ? `${hp} HP ถ้าโดนกัดจะตาย` : `${hp} HP`}
                    </span>
                  </span>
                </button>
              );
            })}
            {!def.must && (
              <TacAlt icon="wave" onClick={() => engine.chooseSearch(null)} className="!min-h-[48px]">
                ไม่ค้น เดินต่อ
              </TacAlt>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** the op panel's line about the finds: what is in the bags, how loud it has been, what the last one brought */
export function SearchLine({ s, slim = false }: { s: SearchState; slim?: boolean }) {
  const left = s.spots.filter((p) => p.state === 'waiting' && p.kind !== 'stairs').length;
  const loud = s.noise >= 3 ? 3 : s.noise >= 1.5 ? 2 : s.noise > 0 ? 1 : 0;
  if (slim)
    return (
      <span key={s.last?.seq ?? 0} className="min-w-0 flex-1 truncate text-[12px]" style={{ color: !s.last ? 'var(--text-muted)' : s.last.bad ? 'var(--signal-danger)' : loud >= 2 ? 'var(--signal-amber)' : 'var(--signal-ok)' }}>
        {s.last?.text ?? (left ? `มีของให้ค้น ${left} จุด` : '')}
      </span>
    );
  // nothing on the way here
  if (!s.last && !s.spots.some((p) => p.kind !== 'stairs')) return null;
  return (
    <div className="px-3 pt-2 text-[12px] leading-[1.6]">
      <div className="flex justify-between gap-3">
        <span>{foundText(s.found) || 'ยังไม่ได้ค้นอะไร'}</span>
        <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
          เหลือ {left} จุด
        </span>
      </div>
      {loud > 0 && (
        <div style={{ color: loud === 3 ? 'var(--signal-danger)' : loud === 2 ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
          {loud === 3 ? 'เสียงดังมาก จุดต่อไปเสี่ยงขึ้นและของดีขึ้น' : loud === 2 ? 'เริ่มมีเสียง จุดต่อไปเสี่ยงขึ้น' : 'ยังเงียบอยู่'}
        </div>
      )}
      {s.last && (
        <div key={s.last.seq} className="tac-drop" style={{ color: s.last.bad ? 'var(--signal-danger)' : 'var(--signal-ok)' }}>
          {s.last.text}
        </div>
      )}
    </div>
  );
}
