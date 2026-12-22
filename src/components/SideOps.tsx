import { soldierName } from './hud/soldierName';
import { useState } from 'react';
import { ATTACHMENT_BY_ID, ATTACHMENT_TIERS, TIER_ORDER, WEAPON_BY_ID } from '../config/balance';
import type { GameEngine } from '../game/engine';
import { SIDE_OPS, SIDE_OP_RULES, type SideOpDef, type SideOpId } from '../game/sideops';
import { HAZARDS, MISSIONS, CAMPAIGN_RULES, type ZoneMission } from '../game/campaign';

export const allMissions = (c: NonNullable<UISnapshot['campaign']>): ZoneMission[] => [...c.missions, ...c.missionsDone, ...(c.missionsFailed ?? [])];

/** campaign: a side-op ruleset shown as the district mission it is played for (with its flood / fire clock) */
export function opView(snap: UISnapshot, id: SideOpId): SideOpDef {
  const def = SIDE_OPS[id];
  const c = snap.campaign;
  const m = c ? allMissions(c).find((x) => MISSIONS[x].base === id) : null;
  if (!c || !m) return def;
  const M = MISSIONS[m];
  const secs = c.hazard ? CAMPAIGN_RULES.HAZARD_SECONDS[id] : undefined;
  const hz = c.hazard && secs ? ` · ${HAZARDS[c.hazard].th}: ต้องจบและออกให้ทันใน ${secs} วินาที ไม่ทันเสียของทั้งหมด` : '';
  return { ...def, code: M.code, name: M.name, th: M.th, brief: M.brief, objective: `${def.objective}${hz}`, reward: `${M.reward} + XP ยศ` };
}
import { WEAPON_TIERS } from '../game/meta';
import type { UISnapshot } from '../game/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Live op panel (top centre): clock / convoy, team HP, haul by loot class, withdraw */
export function SideOpHud({ snap, engine, compact }: { snap: UISnapshot; engine: GameEngine; compact: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const s = snap.sideOp;
  if (!s) return null;
  const def = opView(snap, s.id);
  const counts = TIER_ORDER.map((t) => [t, s.haul.filter((h) => h.tier === t).length] as const).filter(([, n]) => n > 0);
  return (
    <div className="hud-panel tp-fade">
      <div className="px-3 py-2 flex items-center gap-3 border-b" style={{ borderColor: 'var(--border-hair)' }}>
        <span className="tp-display text-[26px]">{def.code}</span>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] tracking-[0.08em]">{def.name.toUpperCase()}</div>
          <div className="text-[11.5px] leading-[1.5] truncate" style={{ color: 'var(--text-muted)' }}>{def.objective}</div>
        </div>
        {s.timeLeft !== null ? (
          <div className="text-right">
            <div className="tp-num text-[26px] leading-none" style={{ color: s.timeLeft < 15 ? 'var(--accent-crimson)' : undefined }}>
              {Math.floor(s.timeLeft / 60)}:{pad(Math.ceil(s.timeLeft) % 60)}
            </div>
            <div className="hud-label">เวลาถอนตัว</div>
          </div>
        ) : (
          <div className="text-right">
            <div className="tp-num text-[26px] leading-none">{pad(s.hostiles)}</div>
            <div className="hud-label">ผู้ติดเชื้อ</div>
          </div>
        )}
      </div>
      {s.hazard && s.hazardLeft != null && (
        <div className="px-3 pt-2 flex items-center justify-between" style={{ color: s.hazardLeft < 30 ? 'var(--accent-crimson)' : 'var(--accent-amber)' }}>
          <span className="text-[11px] tracking-[0.12em]">{HAZARDS[s.hazard].th}</span>
          <span className="tp-num text-[18px]">
            {Math.floor(s.hazardLeft / 60)}:{pad(Math.ceil(s.hazardLeft) % 60)}
          </span>
        </div>
      )}
      {s.progress !== null && (
        <div className="px-3 pt-2">
          <div className="flex justify-between hud-label">
            <span>{s.id === 'convoy' ? 'ระยะถึงจุดรับ' : 'เคลียร์ซอยแล้ว'}</span>
            <span>{Math.round(s.progress * 100)}%</span>
          </div>
          <div className="h-[5px] mt-1" style={{ background: 'rgba(255,255,255,0.13)' }}>
            <div className="h-full" style={{ width: `${s.progress * 100}%`, background: 'var(--text-dim, #9a9a9a)' }} />
          </div>
        </div>
      )}
      {s.convoyHp !== null && (
        <div className="px-3 pt-2">
          <div className="flex justify-between hud-label">
            <span>พลเรือน</span>
            <span>{Math.round((s.convoyHp / s.convoyMaxHp) * 100)}%</span>
          </div>
          <div className="h-[5px] mt-1" style={{ background: 'rgba(255,255,255,0.13)' }}>
            <div className="h-full" style={{ width: `${(s.convoyHp / s.convoyMaxHp) * 100}%`, background: s.convoyHp < s.convoyMaxHp * 0.35 ? 'var(--accent-crimson)' : 'var(--text-main)' }} />
          </div>
        </div>
      )}
      {/* on a PC the roster panel already shows the team's health */}
      {(compact || s.kia.length > 0) && (
      <div className="px-3 py-2 grid grid-cols-3 gap-2">
        {compact && s.team.map((t) => (
          <div key={t.id} className="min-w-0">
            <div className="text-[11.5px] truncate">{soldierName(t.callsign).short}</div>
            <div className="h-[5px] mt-1" style={{ background: 'rgba(255,255,255,0.13)' }}>
              <div className="h-full" style={{ width: `${t.hp}%`, background: t.hp < SIDE_OP_RULES.WOUND_PCT ? 'var(--accent-crimson)' : 'var(--signal-ok)' }} />
            </div>
          </div>
        ))}
        {s.kia.map((k) => (
          <div key={k} className="min-w-0 text-[11.5px] truncate" style={{ color: 'var(--accent-crimson)' }}>
            ✕ {soldierName(k).short} KIA
          </div>
        ))}
      </div>
      )}
      <div className="px-3 py-2 border-t flex items-center gap-2 flex-wrap" style={{ borderColor: 'var(--border-hair)' }}>
        <span className="hud-label">ของที่เก็บได้</span>
        {counts.length === 0 && <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>—</span>}
        {counts.map(([t, n]) => (
          <span key={t} className="text-[11px] tracking-[0.08em]" style={{ color: ATTACHMENT_TIERS[t].color }}>
            {ATTACHMENT_TIERS[t].label} ×{n}
          </span>
        ))}
        <button
          className="tp-chip ml-auto"
          style={confirm ? { color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' } : undefined}
          onClick={() => (confirm ? engine.withdrawSideOp() : setConfirm(true))}
          onMouseLeave={() => setConfirm(false)}
        >
          {confirm ? (snap.sideOp?.mission ? 'ยืนยัน · นับว่าภารกิจล้มเหลว' : 'ยืนยัน · เก็บได้ครึ่งเดียว') : 'ถอนตัว'}
        </button>
      </div>
    </div>
  );
}

/** After-action report */
export function SideOpResultModal({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const r = snap.lastSideOpResult;
  if (!r) return null;
  const def = SIDE_OPS[r.id];
  const label =
    r.outcome === 'success' ? 'Mission complete' : r.outcome === 'withdraw' ? 'Team withdrawn' : r.outcome === 'failed' ? 'Mission failed' : 'Team lost';
  const th =
    r.outcome === 'success'
      ? 'สำเร็จ ได้ของทั้งหมด + รางวัล'
      : r.outcome === 'withdraw'
      ? 'ถอนตัว เก็บของได้ครึ่งเดียว'
      : r.outcome === 'failed'
      ? 'พลเรือนเสียชีวิต ไม่ได้ของ'
      : 'ทีมเสียชีวิตทั้งหมด ไม่ได้ของ';
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 tp-fade" style={{ background: 'rgba(4,4,4,0.8)', fontFamily: 'var(--font-ui)' }}>
      <div className="w-full max-w-[560px] border" style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.95)' }}>
        <div className="px-5 pt-4 pb-3 flex items-end gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <span className="tp-display text-[44px]">{def.code}</span>
          <div className="pb-1">
            <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
              AFTER-ACTION · {def.name.toUpperCase()}
            </div>
            <div className="tp-head mt-1" style={{ color: r.outcome === 'success' ? undefined : 'var(--accent-crimson)' }}>
              {label}
            </div>
            <div className="tp-label mt-0.5">{th}</div>
          </div>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3 max-h-[60vh] overflow-y-auto">
          <div className="tp-grid grid-cols-3">
            <div className="tp-cell">
              <div className="tp-num text-[26px] leading-none">{pad(r.gained.length)}</div>
              <div className="tp-label mt-1">Items</div>
            </div>
            <div className="tp-cell">
              <div className="tp-num text-[26px] leading-none">{r.salvage}</div>
              <div className="tp-label mt-1">Salvage</div>
            </div>
            <div className="tp-cell">
              <div className="tp-num text-[26px] leading-none" style={{ color: r.kia.length ? 'var(--accent-crimson)' : undefined }}>
                {pad(r.kia.length)}
              </div>
              <div className="tp-label mt-1">KIA</div>
            </div>
          </div>
          {r.vaultWeapon && (
            <div className="tp-cell text-[12px]" style={{ borderLeft: `2px solid ${ATTACHMENT_TIERS.proto.color}` }}>
              VAULT · {WEAPON_TIERS[r.vaultWeapon.tier].code} {WEAPON_TIERS[r.vaultWeapon.tier].name} {WEAPON_BY_ID[r.vaultWeapon.baseId]?.name} (ถาวร)
            </div>
          )}
          {r.gained.length > 0 && (
            <div className="flex flex-col gap-1">
              {[...r.gained]
                .sort((a, b) => TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier))
                .map((g, i) => (
                  <div key={i} className="px-2.5 py-1.5 text-[11.5px] flex gap-2" style={{ borderLeft: `2px solid ${ATTACHMENT_TIERS[g.tier].color}`, background: 'rgba(255,255,255,0.03)' }}>
                    <span style={{ color: ATTACHMENT_TIERS[g.tier].color }} className="w-20 shrink-0">
                      {ATTACHMENT_TIERS[g.tier].label}
                    </span>
                    <span>{ATTACHMENT_BY_ID[g.attachmentId]?.name ?? g.attachmentId}</span>
                  </div>
                ))}
            </div>
          )}
          {r.kia.length > 0 && (
            <div className="text-[11.5px]" style={{ color: 'var(--accent-crimson)' }}>
              KIA (ถาวร): {r.kia.join(', ')}
            </div>
          )}
          {r.treated.length > 0 && (
            <div className="text-[11.5px]" style={{ color: 'var(--signal-ok)' }}>
              medic รักษาให้แล้ว ไม่ต้องพัก: {r.treated.join(', ')}
            </div>
          )}
          {r.wounded.length > 0 && (
            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              บาดเจ็บ พัก 1 วัน: {r.wounded.join(', ')} · ใช้ medkit ให้หายทันทีได้
            </div>
          )}
        </div>
        <div className="px-5 py-3 border-t flex justify-end" style={{ borderColor: 'var(--border-hair)' }}>
          <button className="tp-chip !px-5 !py-2.5" onClick={() => engine.dismissSideOpResult()}>
            BACK TO FOB
          </button>
        </div>
      </div>
    </div>
  );
}
