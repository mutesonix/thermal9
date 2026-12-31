import { soldierName } from './hud/soldierName';
import { useState } from 'react';
import { ATTACHMENT_TIERS, TIER_ORDER } from '../config/balance';
import type { GameEngine } from '../game/engine';
import { SIDE_OPS, SIDE_OP_RULES, type SideOpDef, type SideOpId } from '../game/sideops';
import { HAZARDS, missionInfo, CAMPAIGN_RULES, type ZoneMission } from '../game/campaign';

export const allMissions = (c: NonNullable<UISnapshot['campaign']>): ZoneMission[] => [...c.missions, ...c.missionsDone, ...(c.missionsFailed ?? []), ...(c.optional ?? []), ...(c.optionalDone ?? [])];

/** campaign: a side-op ruleset shown as the district mission it is played for (with its flood / fire clock) */
export function opView(snap: UISnapshot, id: SideOpId): SideOpDef {
  const def = SIDE_OPS[id];
  const c = snap.campaign;
  const m = c ? allMissions(c).find((x) => missionInfo(x, c.gun).base === id) : null;
  if (!c || !m) return def;
  const M = missionInfo(m, c.gun);
  const secs = c.hazard ? CAMPAIGN_RULES.HAZARD_SECONDS[id] : undefined;
  const hz = c.hazard && secs ? ` · ${HAZARDS[c.hazard].th}: ต้องจบและออกให้ทันใน ${secs} วินาที ไม่ทันเสียของทั้งหมด` : '';
  return { ...def, code: M.code, name: M.name, th: M.th, brief: M.brief, objective: `${def.objective}${hz}`, reward: M.risk ? `${M.reward} + XP ยศ` : M.reward };
}
import { useReact } from './motion';
import { SearchLine } from './SearchPanel';
import { EventLineHud } from './EventPanel';
import { eventPauses } from '../game/events';
import { GOAL } from '../game/search';
import { OpIcon } from '../art/opGlyphs';
import { CONDITIONS } from '../game/conditions';
import type { UISnapshot } from '../game/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Live op panel (top centre): clock / convoy, team HP, haul by loot class, withdraw */
export function SideOpHud({ snap, engine, compact }: { snap: UISnapshot; engine: GameEngine; compact: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const s = snap.sideOp;
  // the last seconds beat
  const secs = s?.timeLeft != null ? Math.ceil(s.timeLeft) : -1;
  const clock = useReact<HTMLDivElement, number>(secs, (was, now) => now >= 0 && now < 15 && now < was && 'pop');
  const vip = useReact<HTMLDivElement, number>(s?.convoyHp ?? 0, (was, now) => now < was && 'hit');
  if (!s) return null;
  const def = opView(snap, s.id);
  const bar = s.progress;
  // on a phone the panel must not cover the alley: its finds take one line, and none while the question is up
  const slim = compact && !!s.search;
  const asking = s.search?.stage === 'ask' || eventPauses(s.event);
  const holding = s.search?.stage === 'hold' ? s.search.hold : null;
  const counts = TIER_ORDER.map((t) => [t, s.haul.filter((h) => h.tier === t).length] as const).filter(([, n]) => n > 0);
  const conditions = s.conditions.length > 0 && (
    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[12px]" style={{ color: 'var(--signal-amber)' }}>
      {s.conditions.map((id) => (
        <span key={id} className="flex items-center gap-1.5" title={CONDITIONS[id].effect}>
          <OpIcon name={CONDITIONS[id].icon} size={16} />
          {CONDITIONS[id].th}
          {id === 'ammo' && s.mags !== null && <span style={{ color: s.mags < 3 ? 'var(--accent-crimson)' : undefined }}>เหลือ {s.mags} แม็ก</span>}
        </span>
      ))}
    </div>
  );
  return (
    <div className="hud-panel tac-drop">
      <div className="px-3 py-2 flex items-center gap-3 border-b" style={{ borderColor: 'var(--border-hair)' }}>
        <span className="tp-display text-[26px]">{def.code}</span>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] tracking-[0.08em]">{def.name.toUpperCase()}</div>
          {/* a phone has no room for both lines */}
          {compact && conditions ? conditions : <div className="text-[11.5px] leading-[1.5] truncate" style={{ color: 'var(--text-muted)' }}>{def.objective}</div>}
        </div>
        {holding !== null ? (
          <div className="text-right">
            <div className="tp-num text-[26px] leading-none" style={{ color: 'var(--signal-amber)' }}>
              0:{pad(Math.ceil(holding))}
            </div>
            <div className="hud-label">{GOAL[s.id]?.hold}</div>
          </div>
        ) : s.timeLeft !== null ? (
          <div className="text-right">
            <div ref={clock} className="tp-num text-[26px] leading-none origin-right" style={{ color: s.timeLeft < 15 ? 'var(--accent-crimson)' : undefined }}>
              {Math.floor(s.timeLeft / 60)}:{pad(Math.ceil(s.timeLeft) % 60)}
            </div>
            <div className="hud-label">รอดให้ครบ</div>
          </div>
        ) : (
          <div className="text-right">
            <div className="tp-num text-[26px] leading-none">{pad(s.hostiles)}</div>
            <div className="hud-label">ผู้ติดเชื้อ</div>
          </div>
        )}
      </div>
      {s.hazard && s.hazardLeft != null && (
        <div className={`px-3 pt-2 flex items-center justify-between ${s.hazardLeft < 30 ? 'tac-alarm' : ''}`} style={{ color: s.hazardLeft < 30 ? 'var(--accent-crimson)' : 'var(--accent-amber)' }}>
          <span className="text-[11px] tracking-[0.12em]">{HAZARDS[s.hazard].th}</span>
          <span className="tp-num text-[18px]">
            {Math.floor(s.hazardLeft / 60)}:{pad(Math.ceil(s.hazardLeft) % 60)}
          </span>
        </div>
      )}
      {!compact && s.conditions.length > 0 && <div className="px-3 pt-2">{conditions}</div>}
      {bar !== null && (
        <div className="px-3 pt-2">
          <div className={slim ? 'hidden' : 'flex justify-between hud-label'}>
            <span>{GOAL[s.id]?.way ?? (s.search ? 'ระยะถึงท้ายซอย' : 'ระยะถึงจุดรับ')}</span>
            <span>{Math.round(bar * 100)}%</span>
          </div>
          <div className="h-[5px] mt-1" style={{ background: 'rgba(255,255,255,0.13)' }}>
            <div className="tac-slide h-full" style={{ width: `${bar * 100}%`, background: 'var(--text-dim, #9a9a9a)' }} />
          </div>
        </div>
      )}
      {s.search && !slim && <SearchLine s={s.search} />}
      {s.event && <EventLineHud e={s.event} />}
      {s.convoyHp !== null && (
        <div ref={vip} className="px-3 pt-2">
          <div className="flex justify-between hud-label">
            <span>พลเรือน</span>
            <span>{Math.round((s.convoyHp / s.convoyMaxHp) * 100)}%</span>
          </div>
          <div className="h-[5px] mt-1" style={{ background: 'rgba(255,255,255,0.13)' }}>
            <div className="tac-slide h-full" style={{ width: `${(s.convoyHp / s.convoyMaxHp) * 100}%`, background: s.convoyHp < s.convoyMaxHp * 0.35 ? 'var(--accent-crimson)' : 'var(--text-main)' }} />
          </div>
        </div>
      )}
      {/* on a PC the roster panel already shows the team's health */}
      {((compact && !asking) || s.kia.length > 0) && (
      <div className="px-3 py-2 grid grid-cols-3 gap-2">
        {compact && s.team.map((t) => (
          <div key={t.id} className="min-w-0">
            <div className="text-[11.5px] truncate">{soldierName(t.callsign).short}</div>
            <div className="h-[5px] mt-1" style={{ background: 'rgba(255,255,255,0.13)' }}>
              <div className="tac-slide h-full" style={{ width: `${t.hp}%`, background: t.hp < SIDE_OP_RULES.WOUND_PCT ? 'var(--accent-crimson)' : 'var(--signal-ok)' }} />
            </div>
          </div>
        ))}
        {s.kia.map((k) => (
          <div key={k} className="tac-drop min-w-0 text-[11.5px] truncate" style={{ color: 'var(--accent-crimson)' }}>
            ✕ {soldierName(k).short} KIA
          </div>
        ))}
      </div>
      )}
      <div className={`px-3 border-t flex items-center gap-2 ${slim ? 'py-1' : 'py-2 flex-wrap'} ${compact && asking ? 'hidden' : ''}`} style={{ borderColor: 'var(--border-hair)' }}>
        {slim ? <SearchLine s={s.search!} slim /> : <span className="hud-label">ของที่เก็บได้</span>}
        {!slim && counts.length === 0 && <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>—</span>}
        {counts.map(([t, n]) => (
          <span key={`${t}-${n}`} className="tac-lock inline-block text-[11px] tracking-[0.08em]" style={{ color: ATTACHMENT_TIERS[t].color }}>
            {ATTACHMENT_TIERS[t].label} ×{n}
          </span>
        ))}
        <button
          className="tp-chip ml-auto"
          style={confirm ? { color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' } : undefined}
          onClick={() => (confirm ? engine.withdrawSideOp() : setConfirm(true))}
          onMouseLeave={() => setConfirm(false)}
        >
          {confirm ? (snap.sideOp?.mission ? (s.mission === 'scavenge' ? 'ยืนยัน · เก็บได้ครึ่งเดียว' : 'ยืนยัน · นับว่าภารกิจล้มเหลว') : 'ยืนยัน · เก็บได้ครึ่งเดียว') : 'ถอนตัว'}
        </button>
      </div>
    </div>
  );
}
