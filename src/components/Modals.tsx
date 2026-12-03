import React, { useState } from 'react';
import {
  CLASSES,
  CLASS_STYLE,
  classSkillsFor,
  SOLDIER_PERKS,
  type EnemyTypeId,
  type SoldierClassId,
} from '../config/balance';
import { ClassIcon } from '../art/classIcon';
import { getRankDef, runBalanceSelfTest } from '../game/combat';
import type { GameEngine } from '../game/engine';
import type { SelfTestResultRow, UISnapshot } from '../game/types';
import { DoctrineBadgeSvg, OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';

// ============================================================================
// 1. XCOM PROMOTION MODAL (CLASS SPECIALIZATION AT PFC / 3-CHOICE PERK AT CPL+)
// ============================================================================
export const PromotionModal: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const modal = snap.pendingPromotionModal;
  if (!modal) return null;
  const op = snap.operators.find((o) => o.id === modal.operatorId);
  if (!op) return null;
  const rank = getRankDef(op.level);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
      <div className="c2-surface border w-full max-w-5xl p-4 sm:p-5 tp-fade" style={{ borderColor: 'var(--border-strong)' }}>
        <div className="flex items-center justify-between border-b pb-3 mb-3 gap-3" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-center gap-3">
            <OperatorPortraitSvg
              seed={op.portraitSeed}
              level={op.level}
              unitClass={op.unitClass}
              optic={snap.optic}
              className="w-[96px] h-14"
            />
            <div>
              <div className="text-[10px] font-mono-tech tracking-widest" style={{ color: 'var(--accent-amber)' }}>
                FIELD PROMOTION // เลื่อนยศทหาร
              </div>
              <h2 className="text-base sm:text-lg font-bold">
                {op.callsign} — {rank.code} ({rank.title})
              </h2>
            </div>
          </div>
          <button onClick={() => engine.dismissPromotionModal()} className="c2-btn px-2.5 py-1 text-xs font-mono-tech">
            SKIP
          </button>
        </div>

        {modal.mode === 'CLASS' ? (
          <>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
              เลือกสายอาชีพทหาร (XCOM Class Specialization) อย่างถาวร — การถือปืนนอกสายหลังแยกสายจะติดโทษ -15 HIT และ Reload +25%:
            </p>
            <ClassAccordion onPick={(c) => engine.selectOperatorClass(op.id, c)} />
          </>
        ) : (
          <>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
              เลือกความสามารถพิเศษประจำตัว (Soldier Tactical Perk) 1 จาก 3 รายการ (ปลดล็อกที่ยศ CPL / SSG / CPT):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(modal.perkChoices ?? []).map((pid) => {
                const perk = SOLDIER_PERKS.find((p) => p.id === pid);
                if (!perk) return null;
                return (
                  <button
                    key={pid}
                    onClick={() => engine.selectOperatorPerk(op.id, pid)}
                    className="c2-btn p-3 text-left flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-[10px] font-mono-tech" style={{ color: 'var(--accent-amber)' }}>
                        RANK {rank.code} PERK
                      </div>
                      <div className="text-sm font-bold mt-0.5">{perk.name}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-main)' }}>
                        {perk.thaiName}
                      </div>
                      <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                        {perk.desc}
                      </p>
                    </div>
                    <div className="mt-3 text-[10px] font-mono-tech font-bold" style={{ color: 'var(--accent-amber)' }}>
                      UNLOCK PERK ▶
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/** Class pick as an expanding-panel accordion: hover/focus grows a class, the rest collapse to spines */
const ClassAccordion: React.FC<{ onPick: (c: SoldierClassId) => void }> = ({ onPick }) => {
  const keys: SoldierClassId[] = ['RIFLEMAN', 'MARKSMAN', 'GUNNER', 'BREACHER'];
  const [open, setOpen] = useState(0);
  return (
    <div className="tp-acc" style={{ minHeight: 330 }}>
      {keys.map((k, i) => {
        const cls = CLASSES[k];
        const accent = CLASS_STYLE[k].accent;
        const isOpen = open === i;
        return (
          <button
            key={k}
            data-open={isOpen}
            className="tp-acc-panel tp-reveal"
            style={{ ['--i' as string]: i, boxShadow: `inset 0 2px 0 ${accent}` }}
            onMouseEnter={() => setOpen(i)}
            onFocus={() => setOpen(i)}
            onClick={() => (isOpen ? onPick(k) : setOpen(i))}
          >
            <span className="tp-acc-spine" style={{ color: accent }}>
              {cls.name}
            </span>
            <span className="absolute left-3 bottom-3 tp-acc-corner">
              <ClassIcon cls={k} size={24} />
            </span>
            <span className="tp-acc-body flex flex-col">
              <span className="flex items-start justify-between gap-3">
                <span>
                  <span className="tp-label" style={{ color: accent }}>
                    Specialization · {cls.shortTag}
                  </span>
                  <span className="block text-[22px] mt-1" style={{ fontWeight: 300, letterSpacing: '-0.01em' }}>
                    {cls.name}
                  </span>
                  <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {cls.thaiName}
                  </span>
                </span>
                <span className="tp-display text-[54px]" style={{ color: accent }}>
                  0{i + 1}
                </span>
              </span>
              <span className="tp-rule my-3 block" />
              <span className="tp-label">Weapons</span>
              <span className="text-[12px] mt-0.5">{cls.proficient.join(' · ')}</span>
              <span className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                {cls.desc}
              </span>
              <span className="tp-label mt-3 mb-1">Innate skills</span>
              <span className="flex flex-col gap-1.5">
                {classSkillsFor(k).map((sk) => (
                  <span key={sk.id} className="flex gap-3 text-[11px] leading-snug">
                    <span className="tp-label w-8 shrink-0">{sk.level <= 2 ? 'NOW' : sk.level === 4 ? 'SGT' : 'LT'}</span>
                    <span>
                      <span style={{ color: accent, fontWeight: 500 }}>{sk.name}</span>{' '}
                      <span style={{ color: 'var(--text-muted)' }}>{sk.th}</span>
                    </span>
                  </span>
                ))}
              </span>
              <span className="mt-auto pt-3 flex items-center justify-between">
                <ClassIcon cls={k} size={34} />
                <span className="text-[11px] tracking-[0.16em] px-3 py-1.5" style={{ background: accent, color: '#050505' }}>
                  SELECT CLASS →
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
};

// ============================================================================
// 2. BOSS WEIGHTED AIRDROP MODAL (§B9)
// ============================================================================
export const AirdropModal: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const drop = snap.pendingAirdrop;
  if (!drop) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
      <div className="c2-surface border w-full max-w-4xl p-4 sm:p-6" style={{ borderColor: 'var(--accent-amber)' }}>
        <div className="text-center mb-4">
          <div className="inline-block px-3 py-0.5 c2-btn-amber font-mono-tech text-xs tracking-widest mb-1">
            HVT ELIMINATED // JSOC SUPPLY AIRDROP
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-wide">
            {drop.isMajorBoss ? 'APEX BOSS CACHE // TIER-1 AIRDROP' : 'MINI-BOSS CACHE // TACTICAL AIRDROP'}
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            เลือกยุทโธปกรณ์ระดับสูงหรือหลักนิยมทางทหาร 1 รายการ
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {drop.choices.map((c) => (
            <button
              key={c.id}
              onClick={() => engine.claimAirdrop(c.id)}
              className="p-4 c2-btn text-left flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="text-[10px] font-mono-tech uppercase" style={{ color: 'var(--text-muted)' }}>
                  {c.tag}
                </div>
                {c.weaponId ? (
                  <WeaponCardSvg weaponId={c.weaponId} optic={snap.optic} className="w-full h-16" />
                ) : (
                  <DoctrineBadgeSvg kind={c.doctrineId ?? c.attachmentId ?? 'default'} optic={snap.optic} className="w-full h-16" />
                )}
                <h3 className="text-sm font-bold">{c.title}</h3>
                <div className="text-xs font-mono-tech" style={{ color: 'var(--accent-amber)' }}>
                  {c.subtitle}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {c.desc}
                </p>
              </div>
              <div className="w-full py-2 text-center c2-btn-amber font-mono-tech font-bold text-xs tracking-wider">
                CLAIM REWARD ▶
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. BRIEFING MODAL
// ============================================================================
export const BriefingModal: React.FC<{ onClose: (autoStart: boolean) => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
    <div className="c2-surface border w-full max-w-2xl p-5" style={{ borderColor: 'var(--border-strong)' }}>
      <div className="flex items-center justify-between border-b pb-2.5 mb-3" style={{ borderColor: 'var(--border-hair)' }}>
        <div>
          <div className="text-[11px] font-mono-tech" style={{ color: 'var(--accent-amber)' }}>
            JSOC // 3D THERMAL DRONE OVERWATCH
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-wider">OVERWATCH // THERMAL-9 (SPEC v2)</h1>
        </div>
        <span className="px-2 py-0.5 c2-card font-mono-tech text-xs">CORRIDOR 130M</span>
      </div>

      <div className="space-y-2.5 text-xs sm:text-sm leading-relaxed max-h-[62vh] overflow-y-auto pr-1">
        <p>
          <strong>ภารกิจ:</strong> บัญชาการผ่านกล้องโดรน MQ-9 เลนส์ซูมระยะไกล ป้องกันบังเกอร์ FOB บนทางหลวงยาว 130 เมตรจากฝูงซอมบี้และบอสยักษ์ด้วยระบบสมดุล SPEC v2
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-2.5 c2-card">
            <div className="font-bold mb-1" style={{ color: 'var(--accent-amber)' }}>
              ระบบยศ สายรบ และอาวุธ v2
            </div>
            <ul className="space-y-1" style={{ color: 'var(--text-muted)' }}>
              <li>• พลทหารยิงเป็นชุดคุมจังหวะ (Controlled Burst) และแชร์ XP 30% หลังจบระลอก</li>
              <li>• เลื่อนเป็น <strong>PFC</strong> เพื่อเลือก 4 สายอาชีพ (MG เน้นปืนกลหนัก, Breacher เน้นลูกซอง/SMG)</li>
              <li>• ซื้อปืนซ้ำในคลังเพื่อ Merge <strong>Mk.I → Mk.III</strong> เพิ่มช่องแต่งปืนและพลังทำลาย</li>
              <li>• ติด <strong>SOCOM Suppressor</strong> เพื่อให้ Spitter มองไม่เห็น หรือ <strong>AN/PEQ-15</strong> เพื่อโบนัสเลเซอร์ในโหมด NVG</li>
            </ul>
          </div>
          <div className="p-2.5 c2-card">
            <div className="font-bold mb-1" style={{ color: 'var(--accent-amber)' }}>
              คีย์ลัดและกล้องโดรน FLIR/NVG
            </div>
            <ul className="space-y-1" style={{ color: 'var(--text-muted)' }}>
              <li>• <strong>คลิกซ้ายค้างบนพื้น:</strong> ชี้เป้า IR Designator (+5 HIT / +12 เมื่อติด PEQ-15)</li>
              <li>• <strong>[1] WHOT / [2] BHOT / [3] NVG:</strong> สลับเซ็นเซอร์ความร้อนและกล้องมองกลางคืน</li>
              <li>• <strong>[Z]:</strong> สลับซูม WFOV / NFOV · <strong>[Q]/[E]/[R]:</strong> ครก 60mm / A-10 / Rapid Fire</li>
              <li>• <strong>[TAB]:</strong> คลังแสง · <strong>[SPACE]:</strong> ความเร็ว 1x/2x · <strong>[F3]:</strong> หน้าต่างเช็ค Balance & TTK</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-end gap-2.5">
        <button onClick={() => onClose(false)} className="c2-btn px-4 py-2 font-bold tracking-wider text-xs">
          ENTER C2 MAP (PREP)
        </button>
        <button onClick={() => onClose(true)} className="c2-btn-amber px-5 py-2 font-bold tracking-wider text-xs">
          DEPLOY // START WAVE 01 ▶
        </button>
      </div>
    </div>
  </div>
);

// ============================================================================
// 4. GAME OVER MODAL
// ============================================================================
export const GameOverModal: React.FC<{ snap: UISnapshot; engine: GameEngine; onUpgrades?: () => void }> = ({ snap, engine, onUpgrades }) => {
  if (snap.phase !== 'GAMEOVER') return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
      <div className="c2-surface border w-full max-w-md p-5 text-center" style={{ borderColor: 'var(--accent-crimson)' }}>
        <div className="text-xs font-mono-tech tracking-widest mb-1" style={{ color: 'var(--accent-crimson)' }}>
          SIGNAL LOST // FOB OVERRUN
        </div>
        <h2 className="text-xl font-bold mb-2">PERIMETER BREACHED</h2>
        <div className="c2-card p-3 mb-4 font-mono-tech text-xs space-y-1.5">
          <div className="flex justify-between">
            <span>WAVES REACHED:</span>
            <strong style={{ color: 'var(--accent-amber)' }}>{snap.wave}</strong>
          </div>
          <div className="flex justify-between">
            <span>CONFIRMED KILLS:</span>
            <strong>{snap.kills}</strong>
          </div>
          <div className="flex justify-between">
            <span>BOSSES ELIMINATED:</span>
            <strong>{snap.bossesKilled}</strong>
          </div>
          <div className="flex justify-between pt-1.5 mt-1.5 border-t" style={{ borderColor: 'var(--border-hair)' }}>
            <span>INTEL EARNED (PERMANENT):</span>
            <strong style={{ color: 'var(--accent-amber)' }}>+{snap.lastRunIntel}</strong>
          </div>
        </div>
        {onUpgrades && (
          <button onClick={onUpgrades} className="w-full py-2.5 mb-2 c2-btn-amber font-bold tracking-wider text-xs">
            SPEND INTEL · COMMAND UPGRADES
          </button>
        )}
        <button onClick={() => engine.resetGame()} className="w-full py-2.5 c2-btn font-bold tracking-wider text-xs">
          REDEPLOY NEW SQUAD
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 5. F3 BALANCE & TTK SELF-TEST DEBUG OVERLAY (Prompt 1 §C)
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
            WAVE {snap.wave} · SQUAD DPS: <strong>{snap.squadDpsVsSham}</strong> / REQ DPS:{' '}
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
