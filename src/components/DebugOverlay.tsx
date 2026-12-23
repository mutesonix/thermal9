import React, { useState } from 'react';
import type { EnemyTypeId } from '../config/balance';
import { runBalanceSelfTest } from '../game/combat';
import type { GameEngine } from '../game/engine';
import type { SelfTestResultRow, UISnapshot } from '../game/types';

// ============================================================================
// F3 BALANCE & TTK SELF-TEST DEBUG OVERLAY (Prompt 1 §C)
// ============================================================================
export const DebugOverlay: React.FC<{ snap: UISnapshot; engine: GameEngine; onClose: () => void }> = ({
  snap,
  engine,
  onClose,
}) => {
  const [selfTestResults, setSelfTestResults] = useState<SelfTestResultRow[] | null>(null);
  const rows = engine.getDebugRows();
  const enemyCols: EnemyTypeId[] = ['SHAM', 'RUN', 'RIOT', 'SPIT', 'BOMB', 'ARMR', 'JUG', 'TYR'];

  return (
    <div className="fixed inset-4 z-50 bg-black/92 border flex flex-col overflow-hidden" style={{ borderColor: 'var(--accent-amber)' }}>
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2 font-mono-tech text-xs"
        style={{ borderColor: 'var(--border-hair)', backgroundColor: 'var(--bg-void)' }}
      >
        <div className="flex items-center gap-3">
          <span className="font-bold" style={{ color: 'var(--accent-amber)' }}>
            [F3] SPEC v2 BALANCE & TTK TELEMETRY
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            DAY {snap.wave} · SQUAD DPS: <strong>{snap.squadDpsVsSham}</strong> / REQ DPS:{' '}
            <strong>{snap.waveRequiredDps}</strong> · PRESSURE RATIO:{' '}
            <strong
              style={{
                color:
                  snap.wavePressureRatio > 1.0
                    ? 'var(--accent-crimson)'
                    : snap.wavePressureRatio > 0.65
                    ? 'var(--accent-amber)'
                    : 'var(--text-main)',
              }}
            >
              {snap.wavePressureRatio.toFixed(2)}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelfTestResults(runBalanceSelfTest())}
            className="c2-btn-amber px-2.5 py-1 font-bold"
          >
            RUN BALANCE SELF-TEST (§B10)
          </button>
          <button onClick={onClose} className="c2-btn px-2.5 py-1">
            [F3] CLOSE
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 font-mono-tech text-[11px]">
        <div>
          <div className="font-bold mb-1.5" style={{ color: 'var(--text-muted)' }}>
            LIVE SQUAD EFFECTIVE SUSTAINED DPS BY ENEMY ARCHETYPE
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                  <th className="py-1 pr-2">OPERATOR</th>
                  <th className="py-1 pr-2">WEAPON</th>
                  <th className="py-1 pr-2 text-right">HIT%</th>
                  {enemyCols.map((ec) => (
                    <th key={ec} className="py-1 px-2 text-right">
                      {ec} DPS
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.operatorId} className="border-b" style={{ borderColor: 'var(--border-hair)' }}>
                    <td className="py-1 pr-2 font-bold">{r.callsign}</td>
                    <td className="py-1 pr-2" style={{ color: 'var(--text-muted)' }}>
                      {r.weaponName}
                    </td>
                    <td className="py-1 pr-2 text-right" style={{ color: 'var(--accent-amber)' }}>
                      {r.hitPct}%
                    </td>
                    {enemyCols.map((ec) => (
                      <td key={ec} className="py-1 px-2 text-right">
                        {r.dpsByEnemy[ec]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {selfTestResults && (
          <div>
            <div className="font-bold mb-1.5" style={{ color: 'var(--accent-amber)' }}>
              SPEC v2 §B10 SINGLE-TARGET TTK SELF-TEST (SECONDS · FLAGGED IF DRIFT &gt; 15%)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                    <th className="py-1 pr-2">MATCHUP</th>
                    <th className="py-1 px-2 text-right">PVT Mk.I (TARGET)</th>
                    <th className="py-1 px-2 text-right">SGT Mk.II (TARGET)</th>
                    <th className="py-1 px-2 text-right">CPT Mk.III (TARGET)</th>
                    <th className="py-1 pl-2 text-right">STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {selfTestResults.map((row) => (
                    <tr key={row.label} className="border-b" style={{ borderColor: 'var(--border-hair)' }}>
                      <td className="py-1 pr-2 font-bold">{row.label}</td>
                      <td className="py-1 px-2 text-right">
                        {row.pvtMk1Actual}s <span style={{ color: 'var(--text-muted)' }}>({row.pvtMk1Target}s / {row.pvtDiffPct > 0 ? '+' : ''}{row.pvtDiffPct}%)</span>
                      </td>
                      <td className="py-1 px-2 text-right">
                        {row.sgtMk2Actual}s <span style={{ color: 'var(--text-muted)' }}>({row.sgtMk2Target}s / {row.sgtDiffPct > 0 ? '+' : ''}{row.sgtDiffPct}%)</span>
                      </td>
                      <td className="py-1 px-2 text-right">
                        {row.cptMk3Actual}s <span style={{ color: 'var(--text-muted)' }}>({row.cptMk3Target}s / {row.cptDiffPct > 0 ? '+' : ''}{row.cptDiffPct}%)</span>
                      </td>
                      <td
                        className="py-1 pl-2 text-right font-bold"
                        style={{ color: row.flagged ? 'var(--accent-crimson)' : 'var(--accent-phosphor)' }}
                      >
                        {row.flagged ? 'DRIFT >15%' : 'PASS'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
