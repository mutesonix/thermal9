import { useState } from 'react';
import { WEAPON_BY_ID, type OpticMode } from '../config/balance';
import {
  buyUpgrade,
  canBuyUpgrade,
  getMeta,
  lvl,
  refundAll,
  removeFromVault,
  UPGRADES,
  WEAPON_TIERS,
  type Branch,
} from '../game/meta';
import { WeaponCardSvg } from '../art/tacticalSvg';

const BRANCHES: { id: Branch; th: string }[] = [
  { id: 'FIREPOWER', th: 'อำนาจการยิง' },
  { id: 'SENSORS', th: 'กล้อง / เซ็นเซอร์' },
  { id: 'SUPPORT', th: 'สกิลสนับสนุน' },
  { id: 'LOGISTICS', th: 'ส่งกำลังบำรุง' },
  { id: 'FORTIFICATION', th: 'ป้อมปราการ' },
  { id: 'SQUAD', th: 'กำลังพล' },
];

/**
 * COMMAND UPGRADES (permanent, across runs) + VAULT of recovered tiered weapons.
 * COMMAND MEDALS are earned when a run ends; upgrades apply from the next operation.
 */
export function CommandUpgrades({ optic, onBack }: { optic: OpticMode; onBack: () => void }) {
  const [, force] = useState(0);
  const [tab, setTab] = useState<'tree' | 'vault'>('tree');
  const meta = getMeta();
  const refresh = () => force((n) => n + 1);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 lg:p-6" style={{ background: 'rgba(3,3,3,0.92)' }}>
      <div className="w-full max-w-[1180px] h-[96dvh] lg:h-[86vh] flex flex-col border" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-panel)' }}>
        {/* header */}
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 lg:px-6 py-3 lg:py-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div>
            <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
              PERMANENT · ACROSS OPERATIONS
            </div>
            <div className="text-[22px] tracking-[0.08em]" style={{ fontWeight: 500 }}>
              COMMAND UPGRADES
            </div>
          </div>
          <div className="flex items-center gap-6 text-[11px] tracking-[0.12em]">
            <div className="text-right">
              <div style={{ color: 'var(--text-muted)' }}>★ MEDALS</div>
              <div className="text-[20px]" style={{ fontWeight: 600 }}>
                {meta.medals}
              </div>
            </div>
            <div className="text-right" style={{ color: 'var(--text-muted)' }}>
              RUNS {meta.runs} · BEST WAVE {meta.bestWave}
              <br />
              LIFETIME MEDALS {meta.lifetimeMedals}
            </div>
            <div className="flex gap-1">
              <button className={`px-3 py-1 ${tab === 'tree' ? 'c2-btn-amber' : 'c2-btn'}`} onClick={() => setTab('tree')}>
                UPGRADES
              </button>
              <button className={`px-3 py-1 ${tab === 'vault' ? 'c2-btn-amber' : 'c2-btn'}`} onClick={() => setTab('vault')}>
                VAULT ({meta.vault.length})
              </button>
              <button className="c2-btn px-3 py-1" onClick={onBack}>
                BACK
              </button>
            </div>
          </div>
        </div>

        {tab === 'tree' ? (
          <div className="flex-1 overflow-auto grid grid-cols-[repeat(6,minmax(200px,1fr))] gap-0">
            {BRANCHES.map((b) => (
              <div key={b.id} className="border-r px-4 py-4 flex flex-col gap-2" style={{ borderColor: 'var(--border-hair)' }}>
                <div className="text-[11px] tracking-[0.2em]" style={{ color: 'var(--text-muted)' }}>
                  {b.id}
                </div>
                <div className="text-[11px] -mt-1 mb-1" style={{ color: 'var(--text-dim)' }}>
                  {b.th}
                </div>
                {UPGRADES.filter((u) => u.branch === b.id).map((u) => {
                  const cur = lvl(u.id);
                  const c = canBuyUpgrade(u.id);
                  const locked = !!u.requires && lvl(u.requires.id) < u.requires.level;
                  return (
                    <div
                      key={u.id}
                      className="border p-2.5 flex flex-col gap-1.5"
                      style={{
                        borderColor: cur > 0 ? 'var(--accent-amber)' : 'var(--border-hair)',
                        opacity: locked ? 0.45 : 1,
                        marginLeft: u.requires ? 10 : 0,
                      }}
                    >
                      <div className="flex justify-between items-baseline gap-2">
                        <div className="text-[12px] tracking-[0.08em]" style={{ fontWeight: 500 }}>
                          {u.name}
                        </div>
                        <div className="text-[10px] tracking-[0.1em]" style={{ color: 'var(--text-muted)' }}>
                          {cur}/{u.maxLevel}
                        </div>
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                        {u.th}
                      </div>
                      {/* pips */}
                      <div className="flex gap-1">
                        {Array.from({ length: u.maxLevel }, (_, i) => (
                          <div key={i} className="h-1 flex-1" style={{ background: i < cur ? 'var(--accent-amber)' : 'var(--border-strong)' }} />
                        ))}
                      </div>
                      <div className="text-[10px] tracking-[0.06em]" style={{ color: 'var(--text-muted)' }}>
                        {cur > 0 ? `NOW: ${u.effect(cur)}` : 'NOT ACQUIRED'}
                        {cur < u.maxLevel && (
                          <>
                            <br />
                            NEXT: {u.effect(cur + 1)}
                          </>
                        )}
                      </div>
                      {cur < u.maxLevel ? (
                        <button
                          disabled={!c.ok}
                          onClick={() => buyUpgrade(u.id) && refresh()}
                          className={`py-1 text-[10px] tracking-[0.12em] ${c.ok ? 'c2-btn-amber' : 'c2-btn'}`}
                        >
                          {locked ? c.reason : `${c.cost} ★ MEDAL${c.cost > 1 ? 'S' : ''}`}
                        </button>
                      ) : (
                        <div className="text-[10px] tracking-[0.15em] text-center py-1" style={{ color: 'var(--text-muted)' }}>
                          MAXED
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 overflow-auto p-5">
            <div className="text-[11px] tracking-[0.1em] mb-3" style={{ color: 'var(--text-muted)' }}>
              RECOVERED WEAPONS DROP ONLY ON CLEARING WAVE 05 AND WAVE 10. THEY ARE KEPT FOREVER AND ISSUED TO STORAGE AT THE START OF EVERY OPERATION.
            </div>
            {meta.vault.length === 0 && (
              <div className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
                VAULT EMPTY — CLEAR WAVE 05 TO RECOVER YOUR FIRST TIERED WEAPON
              </div>
            )}
            <div className="grid grid-cols-4 gap-3">
              {meta.vault.map((v) => {
                const def = WEAPON_BY_ID[v.baseId];
                const t = WEAPON_TIERS[v.tier];
                return (
                  <div key={v.uid} className="border p-3 flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hair)' }}>
                    <div className="flex justify-between items-center">
                      <span className="tier-chip" data-tier={v.tier}>
                        {t.code} {t.name}
                      </span>
                      <span className="text-[9px]" style={{ color: 'var(--text-dim)' }}>
                        WAVE {String(v.foundWave).padStart(2, '0')}
                      </span>
                    </div>
                    <WeaponCardSvg weaponId={v.baseId} optic={optic} className="w-full h-16" />
                    <div className="text-[12px]" style={{ fontWeight: 500 }}>
                      {def?.name}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      DMG +{t.dmgPct}% · HIT +{t.accPp} · PEN +{t.pen}
                    </div>
                    <button
                      className="c2-btn text-[9px] py-0.5 mt-1"
                      onClick={() => {
                        removeFromVault(v.uid);
                        refresh();
                      }}
                    >
                      DISCARD
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-between items-center px-6 py-3 border-t text-[10px] tracking-[0.12em]" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
          <span>★ COMMAND MEDALS = 1 PER 5 WAVES HELD + 1 PER BOSS + 1 PER 150 KILLS · EARNED WHEN AN OPERATION ENDS · APPLIES FROM THE NEXT OPERATION</span>
          <button
            className="c2-btn px-3 py-1"
            onClick={() => {
              refundAll();
              refresh();
            }}
          >
            RESPEC (FULL REFUND)
          </button>
        </div>
      </div>
    </div>
  );
}
