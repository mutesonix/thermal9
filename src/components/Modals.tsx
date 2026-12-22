import { IS_TOUCH } from '../game/device';
import React, { useState } from 'react';
import {
  CLASSES,
  CLASS_STYLE,
  classSkillsFor,
  SOLDIER_PERKS,
  ATTACHMENT_TIERS,
  TIER_ORDER,
  type EnemyTypeId,
  type SoldierClassId,
} from '../config/balance';
import { ClassIcon } from '../art/classIcon';
import { getRankDef, runBalanceSelfTest } from '../game/combat';
import { getCampaign } from '../game/campaign';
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
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6 tp-fade" style={{ fontFamily: 'var(--font-ui)' }}>
      <div className="aaa-dock-strong border w-full max-w-5xl p-4 sm:p-6" style={{ borderColor: 'var(--border-strong)' }}>
        <div className="flex items-center justify-between border-b pb-3 mb-4 gap-3" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-center gap-3">
            <OperatorPortraitSvg
              seed={op.portraitSeed}
              level={op.level}
              unitClass={op.unitClass}
              optic={snap.optic}
              className="w-[96px] h-14"
            />
            <div>
              <div className="tp-label" style={{ color: 'var(--signal-amber)' }}>
                FIELD PROMOTION // เลื่อนยศทหาร
              </div>
              <h2 className="text-[18px] sm:text-[20px] mt-0.5" style={{ fontWeight: 500 }}>
                {op.callsign} — {rank.code} <span style={{ color: 'var(--text-muted)' }}>({rank.title})</span>
              </h2>
            </div>
          </div>
          <button onClick={() => engine.dismissPromotionModal()} className="tp-chip">
            SKIP
          </button>
        </div>

        {modal.mode === 'CLASS' ? (
          <>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
              เลือกสายอาชีพทหาร (XCOM Class Specialization) อย่างถาวร — การถือปืนนอกสายหลังแยกสายจะติดโทษ{' '}
              <span style={{ color: 'var(--signal-danger)' }}>−15 HIT และ Reload +25%</span>:
            </p>
            <ClassAccordion onPick={(c) => engine.selectOperatorClass(op.id, c)} />
          </>
        ) : (
          <>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
              เลือกความสามารถพิเศษประจำตัว (Soldier Tactical Perk) 1 จาก 3 รายการ (ปลดล็อกที่ยศ CPL / SSG / CPT):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(modal.perkChoices ?? []).map((pid, idx) => {
                const perk = SOLDIER_PERKS.find((p) => p.id === pid);
                if (!perk) return null;
                return (
                  <button
                    key={pid}
                    onClick={() => engine.selectOperatorPerk(op.id, pid)}
                    className="tp-item tp-frame tp-reveal p-3.5 text-left flex flex-col justify-between gap-3"
                    style={{ ['--i' as string]: idx, borderTop: '2px solid var(--signal-amber)' }}
                  >
                    <div>
                      <div className="flex justify-between items-baseline">
                        <span className="tp-label" style={{ color: 'var(--signal-amber)' }}>
                          RANK {rank.code} PERK
                        </span>
                        <span className="tp-display text-[22px]" style={{ color: 'var(--text-dim)' }}>
                          0{idx + 1}
                        </span>
                      </div>
                      <div className="text-[15px] mt-1" style={{ fontWeight: 500 }}>{perk.name}</div>
                      <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-main)' }}>
                        {perk.thaiName}
                      </div>
                      <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {perk.desc}
                      </p>
                    </div>
                    <div className="w-full py-1.5 text-center aaa-btn-amber font-mono-tech text-[11px] tracking-[0.12em]">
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
            onMouseEnter={IS_TOUCH ? undefined : () => setOpen(i)}
            onFocus={IS_TOUCH ? undefined : () => setOpen(i)}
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
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6 tp-fade" style={{ fontFamily: 'var(--font-ui)' }}>
      <div className="aaa-dock-strong border w-full max-w-4xl p-5 sm:p-6" style={{ borderColor: 'var(--signal-amber-border)' }}>
        <div className="text-center mb-5">
          <div
            className="inline-block px-3 py-0.5 border font-mono-tech text-[10.5px] tracking-[0.18em] mb-2"
            style={{ borderColor: 'var(--signal-amber-border)', background: 'var(--signal-amber-bg)', color: 'var(--signal-amber)' }}
          >
            HVT ELIMINATED // JSOC SUPPLY AIRDROP
          </div>
          <h2 className="text-[20px] sm:text-[22px] tracking-[0.06em]" style={{ fontWeight: 500 }}>
            {drop.isMajorBoss ? 'APEX BOSS CACHE // TIER-1 AIRDROP' : 'MINI-BOSS CACHE // TACTICAL AIRDROP'}
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            เลือกยุทโธปกรณ์ระดับสูงหรือหลักนิยมทางทหาร 1 รายการ
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {drop.choices.map((c, idx) => {
            const topColor =
              c.category === 'PROTOTYPE_GEAR'
                ? 'var(--signal-amber)'
                : c.category === 'DOCTRINE'
                ? 'var(--signal-ok)'
                : 'var(--text-main)';
            return (
              <button
                key={c.id}
                onClick={() => engine.claimAirdrop(c.id)}
                className="tp-item tp-frame tp-reveal p-4 text-left flex flex-col justify-between gap-3"
                style={{ ['--i' as string]: idx, borderTop: `2px solid ${topColor}` }}
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="tp-label" style={{ color: topColor }}>
                      {c.tag}
                    </span>
                    <span className="tp-display text-[22px]" style={{ color: 'var(--text-dim)' }}>
                      0{idx + 1}
                    </span>
                  </div>
                  {c.weaponId ? (
                    <WeaponCardSvg weaponId={c.weaponId} optic={snap.optic} className="w-full h-16" />
                  ) : (
                    <DoctrineBadgeSvg kind={c.doctrineId ?? c.attachmentId ?? 'default'} optic={snap.optic} className="w-full h-16" />
                  )}
                  <h3 className="text-[14.5px]" style={{ fontWeight: 500 }}>{c.title}</h3>
                  <div className="text-[11px] font-mono-tech" style={{ color: topColor }}>
                    {c.subtitle}
                  </div>
                  <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {c.desc}
                  </p>
                </div>
                <div className="w-full py-2 text-center aaa-btn-amber font-mono-tech text-[11px] tracking-[0.14em]">
                  CLAIM REWARD ▶
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. BRIEFING MODAL
// ============================================================================
const BRIEF_SECTIONS: { title: string; th: string; items: [string, string][] }[] = [
  {
    title: 'Squad & arms',
    th: 'ทีมและอาวุธ',
    items: [
      ['Sidearms only', 'ทีมเริ่มด้วยปืนพก · ซื้อไรเฟิลในคลังแสงด้วย Salvage'],
      ['Rank up', 'แชร์ XP 30% หลังจบวัน · PFC เลือกสายอาชีพได้ 4 สาย'],
      ['Merge', 'ซื้อปืนซ้ำเพื่อ Merge Mk.I → Mk.III เพิ่มช่องแต่งและพลังทำลาย'],
    ],
  },
  {
    title: 'Drone controls',
    th: 'กล้องโดรน FLIR / NVG',
    items: [
      ['Hold LMB', 'ชี้เป้า IR Designator (+5 HIT / +12 กับ PEQ-15)'],
      ['1 · 2 · 3 · 4', 'WHOT / BHOT / NVG / CCTV (มืด ไม่มี NV) · Z สลับซูม WFOV / NFOV'],
      ['Q · E · R', 'ครก 60mm / A-10 / Rapid Fire · TAB คลังแสง · SPACE 1x/2x'],
    ],
  },
];

export const BriefingModal: React.FC<{ onClose: (autoStart: boolean) => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 tp-fade" style={{ background: 'rgba(4,4,4,0.86)', fontFamily: 'var(--font-ui)' }}>
    <div className="w-full max-w-[860px] max-h-[94dvh] flex flex-col border" style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.94)' }}>
      <div className="px-5 pt-4 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
        <div className="flex items-end gap-4">
          <div className="tp-display text-[48px]">T9</div>
          <div className="pb-1">
            <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
              JSOC // MISSION BRIEFING
            </div>
            <div className="tp-head mt-1">Operation overwatch</div>
            <div className="tp-label mt-0.5">ป้องกัน FOB บนทางหลวง 130 ม. จากฝูงผู้ติดเชื้อและบอส</div>
          </div>
        </div>
        <div className="flex items-end gap-6">
          {[
            ['130', 'Metres'],
            ['03', 'Operators'],
            ['01', 'Day'],
          ].map(([v, k]) => (
            <div key={k} className="text-right">
              <div className="tp-num text-[28px] leading-none">{v}</div>
              <div className="tp-label mt-1">{k}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-5">
        {BRIEF_SECTIONS.map((s, si) => (
          <section key={s.title} className="tp-reveal" style={{ ['--i' as string]: si }}>
            <div className="flex items-end gap-3 mb-2">
              <span className="tp-display text-[28px]">{String(si + 1).padStart(2, '0')}</span>
              <div className="pb-0.5">
                <div className="tp-head">{s.title}</div>
                <div className="tp-label">{s.th}</div>
              </div>
            </div>
            <div className="tp-grid grid-cols-1 sm:grid-cols-3">
              {s.items.map(([k, v]) => (
                <div key={k} className="tp-cell">
                  <div className="text-[12px] tracking-[0.12em]">{k.toUpperCase()}</div>
                  <div className="text-[11.5px] leading-relaxed mt-1" style={{ color: 'var(--text-muted)' }}>
                    {v}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

        <section className="tp-reveal" style={{ ['--i' as string]: 2 }}>
          <div className="flex items-end gap-3 mb-2">
            <span className="tp-display text-[28px]">03</span>
            <div className="pb-0.5">
              <div className="tp-head">Attachment loot</div>
              <div className="tp-label">ร้านขายแค่ BASIC · ที่เหลือต้อง loot จากซอมบี้ / miniboss / boss</div>
            </div>
          </div>
          <div className="tp-grid grid-cols-2 sm:grid-cols-5">
            {TIER_ORDER.map((t) => {
              const d = ATTACHMENT_TIERS[t];
              return (
                <div key={t} className="tp-cell" style={{ borderLeft: `2px solid ${d.color}` }}>
                  <div className="text-[12px] tracking-[0.12em]" style={{ color: d.color }}>
                    {d.label}
                  </div>
                  <div className="text-[10.5px] leading-snug mt-1" style={{ color: 'var(--text-muted)' }}>
                    {d.source}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="px-5 py-3 border-t flex flex-wrap justify-end gap-2.5" style={{ borderColor: 'var(--border-hair)' }}>
        <button onClick={() => onClose(false)} className="tp-chip !px-4 !py-2.5">
          ENTER C2 MAP · PREP
        </button>
        <button
          onClick={() => onClose(true)}
          className="px-6 py-2.5 text-[12px] tracking-[0.22em] border transition-colors hover:bg-white hover:text-black"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          DEPLOY · START DAY 01 ▶
        </button>
      </div>
    </div>
  </div>
);

// ============================================================================
// 4. GAME OVER MODAL
// ============================================================================
export const GameOverModal: React.FC<{ snap: UISnapshot; engine: GameEngine; onUpgrades?: () => void; onCampaign?: () => void; onEnding?: () => void }> = ({
  snap,
  engine,
  onUpgrades,
  onCampaign,
  onEnding,
}) => {
  if (snap.phase !== 'GAMEOVER') return null;
  const rep = snap.campaignReport;
  if (rep) {
    const showEnding = rep.campaignWon && !!onEnding && !getCampaign()?.endingOutcome;
    // OPERATION RECLAIM after-action: what the op changed on the city map
    const tone = rep.won ? 'var(--text-main)' : 'var(--accent-crimson)';
    return (
      <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" style={{ fontFamily: 'var(--font-ui)' }}>
        <div className="border w-full max-w-md p-6" style={{ borderColor: tone, background: 'rgba(5,5,5,0.95)' }}>
          <div className="tp-display text-[38px] leading-none" style={{ color: tone }}>
            {rep.campaignWon ? 'เมืองถูกยึดคืน' : rep.won ? (rep.kind === 'defend' ? 'ป้องกันสำเร็จ' : 'ยึดเขตได้') : 'ถอยกลับ'}
          </div>
          <div className="text-[13px] mt-2">{rep.zone}</div>
          <ul className="mt-4 flex flex-col gap-1.5 text-[12px] leading-snug">
            {rep.lines.map((l, i) => (
              <li key={i} style={{ color: l.startsWith('PROMOTED') ? 'var(--text-main)' : 'var(--text-muted)' }}>
                {l}
              </li>
            ))}
          </ul>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div>
              <dd className="tp-num text-[22px]">+{rep.xp}</dd>
              <dt className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                XP ยศ
              </dt>
            </div>
            <div>
              <dd className="tp-num text-[22px]">+{rep.supply}</dd>
              <dt className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                เสบียง
              </dt>
            </div>
            <div>
              <dd className="tp-num text-[22px]">+{snap.lastRunIntel}</dd>
              <dt className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                เหรียญ
              </dt>
            </div>
          </dl>
          {showEnding && (
            <button onClick={onEnding} className="w-full mt-5 py-3 aaa-btn-amber text-[13px] tracking-[0.12em]">
              ดำเนินเรื่องต่อ · พิธีรับเหรียญ (ENDING) ▶
            </button>
          )}
          <button onClick={onCampaign} className={`w-full ${showEnding ? 'mt-2.5' : 'mt-5'} py-3 border text-[13px] hover:bg-white hover:text-black`} style={{ borderColor: 'var(--border-strong)' }}>
            กลับแผนที่เมือง
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
      <div className="c2-surface border w-full max-w-md p-5 text-center" style={{ borderColor: 'var(--accent-crimson)' }}>
        <div className="text-xs font-mono-tech tracking-widest mb-1" style={{ color: 'var(--accent-crimson)' }}>
          SIGNAL LOST // FOB OVERRUN
        </div>
        <h2 className="text-xl font-bold mb-2">PERIMETER BREACHED</h2>
        <div className="c2-card p-3 mb-4 font-mono-tech text-xs space-y-1.5">
          <div className="flex justify-between">
            <span>DAY REACHED:</span>
            <strong style={{ color: 'var(--accent-amber)' }}>{engine.dayLabel(snap.wave)}</strong>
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
            <span>★ COMMAND MEDALS (PERMANENT):</span>
            <strong style={{ color: 'var(--accent-amber)' }}>+{snap.lastRunIntel}</strong>
          </div>
        </div>
        {onUpgrades && (
          <button onClick={onUpgrades} className="w-full py-2.5 mb-2 c2-btn-amber font-bold tracking-wider text-xs">
            SPEND MEDALS · COMMAND UPGRADES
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

// ============================================================================
// POST-WAVE DEBRIEF — what each soldier did this wave; promotions are chosen after it, not mid-fight
// ============================================================================
export const DebriefModal: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const d = snap.pendingDebrief;
  if (!d || snap.pendingAirdrop) return null;
  const promoted = d.rows.filter((r) => r.levelAfter > r.levelBefore);
  const waiting = engine.promotionsWaiting();
  const mvp = [...d.rows].sort((a, b) => b.kills - a.kills || b.xp - a.xp)[0];
  const totalKills = d.rows.reduce((s, r) => s + r.kills, 0);
  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6 tp-fade" style={{ fontFamily: 'var(--font-ui)' }}>
      <div className="aaa-dock-strong border w-full max-w-5xl max-h-[94dvh] flex flex-col" style={{ borderColor: 'var(--border-strong)' }}>
        {/* header */}
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-4 pb-3 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-end gap-4">
            <span className="tp-display text-[48px]" style={{ color: 'var(--signal-amber)' }}>
              {d.day}
            </span>
            <div className="pb-1">
              <div className="tp-label" style={{ color: 'var(--signal-amber)' }}>
                {d.districtSecured ? 'DISTRICT SECURED · ยึดเขตได้แล้ว' : 'DAY CLEARED · สรุปผลหลังการรบ'}
              </div>
              <div className="tp-head mt-0.5">After-action debrief</div>
            </div>
          </div>
          <div className="flex items-end gap-6 text-right">
            <DebriefStat label="Salvage" v={`+${d.salvage}`} accent="var(--signal-amber)" />
            <DebriefStat label="Parts" v={`+${d.parts}`} />
            <DebriefStat label="Squad XP" v={`+${d.sharedXp}`} />
            <DebriefStat label="Kills" v={totalKills} />
            <DebriefStat label="FOB" v={`${d.fobHpPct}%`} accent={d.fobHpPct < 40 ? 'var(--signal-danger)' : undefined} />
          </div>
        </div>

        {/* soldiers */}
        <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-5 py-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {d.rows.map((r, i) => {
              const up = r.levelAfter > r.levelBefore;
              const live = snap.operators.find((o) => o.id === r.operatorId);
              const accent = CLASS_STYLE[live?.unitClass ?? r.unitClass].accent;
              const rankNow = getRankDef(r.levelAfter);
              return (
                <div
                  key={r.operatorId}
                  className="tp-item tp-reveal p-3 flex gap-3"
                  style={{ ['--i' as string]: i, boxShadow: `inset 3px 0 0 ${up ? 'var(--signal-amber)' : accent}` }}
                >
                  <div className="relative shrink-0">
                    <OperatorPortraitSvg seed={r.portraitSeed} level={r.levelAfter} unitClass={live?.unitClass ?? r.unitClass} optic={snap.optic} className="w-[64px] h-[80px]" />
                    {mvp && mvp.operatorId === r.operatorId && totalKills > 0 && (
                      <span className="absolute left-0 top-0 px-1 text-[9px] tracking-[0.12em]" style={{ background: 'var(--signal-amber)', color: '#000' }}>
                        MVP
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="text-[13px] truncate" style={{ fontWeight: 500 }}>
                      <span style={{ color: 'var(--signal-amber)' }}>{rankNow.code}</span> {r.callsign}
                    </div>
                    <div className="flex items-center gap-1.5 tp-label" style={{ color: accent }}>
                      <ClassIcon cls={live?.unitClass ?? r.unitClass} size={12} /> {CLASSES[live?.unitClass ?? r.unitClass].name}
                      {r.wounded && <span style={{ color: 'var(--signal-danger)' }}>· WIA</span>}
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-0.5">
                      <div>
                        <div className="tp-num text-[22px]">{r.kills}</div>
                        <div className="tp-label !text-[8.5px]">Kills</div>
                      </div>
                      <div>
                        <div className="tp-num text-[22px]">+{r.xp}</div>
                        <div className="tp-label !text-[8.5px]">XP</div>
                      </div>
                    </div>
                    {up && (
                      <div className="text-[11px] tracking-[0.08em] px-1.5 py-0.5 self-start" style={{ background: 'var(--signal-amber-bg)', color: 'var(--signal-amber)', border: '1px solid var(--signal-amber)' }}>
                        ▲ PROMOTED · {getRankDef(r.levelBefore).code} → {rankNow.code}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {(d.tierDrop || d.grenades.length > 0) && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {d.tierDrop && (
                <div className="flex items-center gap-3 p-2.5 border" style={{ borderColor: 'var(--signal-amber)' }}>
                  <WeaponCardSvg weaponId={d.tierDrop.baseId} optic={snap.optic} className="w-28 h-10" />
                  <span className="text-[11.5px]" style={{ color: 'var(--signal-amber)' }}>
                    RECOVERED · ปืนพิเศษเข้า Vault ถาวร
                  </span>
                </div>
              )}
              {d.grenades.length > 0 && (
                <span className="tp-label">RESUPPLY · {d.grenades.join(' / ')}</span>
              )}
            </div>
          )}
        </div>

        {/* footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t" style={{ borderColor: 'var(--border-hair)' }}>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {waiting > 0 ? `ทหาร ${promoted.length || waiting} นายเลื่อนขั้น · เลือกคลาส / perk ต่อจากหน้านี้` : 'ไม่มีการเลื่อนขั้นในวันนี้'}
          </span>
          <button onClick={() => engine.closeDebrief()} className="aaa-btn-amber px-4 py-2 text-[12px] tracking-[0.12em]">
            {waiting > 0 ? `PROMOTIONS (${waiting}) ▶` : 'CONTINUE ▶'}
          </button>
        </div>
      </div>
    </div>
  );
};

function DebriefStat({ label, v, accent }: { label: string; v: React.ReactNode; accent?: string }) {
  return (
    <div>
      <div className="tp-num text-[26px]" style={accent ? { color: accent } : undefined}>
        {v}
      </div>
      <div className="tp-label mt-0.5">{label}</div>
    </div>
  );
}
