import { soldierName } from './hud/soldierName';
import { useEffect, useState } from 'react';
import { ATTACHMENT_BY_ID, ATTACHMENT_TIERS, TIER_ORDER, WEAPON_BY_ID } from '../config/balance';
import type { GameEngine } from '../game/engine';
import { SIDE_OPS, SIDE_OP_ORDER, SIDE_OP_RULES, type SideOpDef, type SideOpId } from '../game/sideops';
import { HAZARDS, MISSIONS, MISSION_FAIL, CAMPAIGN_RULES, type ZoneMission } from '../game/campaign';

const allMissions = (c: NonNullable<UISnapshot['campaign']>): ZoneMission[] => [...c.missions, ...c.missionsDone, ...(c.missionsFailed ?? [])];

/** campaign: a side-op ruleset shown as the district mission it is played for (with its flood / fire clock) */
function opView(snap: UISnapshot, id: SideOpId): SideOpDef {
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
/** round 19: only the M79 may go on a side op; other launchers must be swapped out first */
const heavyLauncher = (id: string) => WEAPON_BY_ID[id]?.category === 'LAUNCHER' && id !== 'M79';

/** PREP-break board: pick an op, pick the team (1–3), go. Same poster frame as the armory. */
export function SideOpsModal({ snap, engine, onClose }: { snap: UISnapshot; engine: GameEngine; onClose: () => void }) {
  const c = snap.campaign;
  // campaign: only the district's own missions are on the board
  const order = c ? SIDE_OP_ORDER.filter((id) => allMissions(c).some((m) => MISSIONS[m].base === id)) : SIDE_OP_ORDER;
  const firstOpen = order.find((id) => !engine.sideOpBlock(id)) ?? order[0] ?? 'salvage';
  const [sel, setSel] = useState<SideOpId>(firstOpen);
  const def = opView(snap, sel);
  const selMission = c ? c.missions.find((m) => MISSIONS[m].base === sel) ?? null : null;
  const ready = snap.operators.filter((o) => o.weapon && !o.wounded && !heavyLauncher(o.weapon.baseId));
  const [team, setTeam] = useState<number[]>(() => ready.slice(0, def.maxTeam).map((o) => o.id));
  const block = engine.sideOpBlock(sel);
  const toggle = (id: number) =>
    setTeam((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= def.maxTeam ? t : [...t, id]));
  const stay = snap.operators.length - team.length;

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-5 tp-fade" style={{ background: 'rgba(4,4,4,0.86)', fontFamily: 'var(--font-ui)' }}>
      <div className="w-full max-w-[1000px] h-[94dvh] lg:h-[min(700px,90vh)] flex flex-col border overflow-hidden" style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.94)' }}>
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-end gap-4">
            <div className="tp-display text-[48px]">S0</div>
            <div className="pb-1">
              <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
                {c ? 'DISTRICT MISSIONS · COMPULSORY' : 'SIDE OPERATIONS · LOOT RECOVERY · OPTIONAL'}
              </div>
              <div className="tp-head mt-1">{c ? 'District missions' : 'Side ops board'}</div>
              <div className="tp-label mt-0.5">
                {c
                  ? 'ภารกิจบังคับของเขต: หลังวันที่ 1 และก่อนวันบอส ต้องออกก่อนจึงเริ่มวันถัดไปได้ · ทหารที่ตายจะตายถาวร'
                  : 'ภารกิจเสริมหาของ ไม่บังคับ 1 ครั้งต่อช่วงพัก · ทหารที่ตายในภารกิจจะตายถาวร'}
              </div>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <div className="text-right">
              <div className="tp-num text-[28px] leading-none">{c ? pad(c.missions.length) : pad(snap.salvageRunsLeft)}</div>
              <div className="tp-label mt-1">{c ? 'Missions left' : 'Salvage runs'}</div>
            </div>
            <div className="text-right">
              <div className="tp-num text-[28px] leading-none">{pad(ready.length)}</div>
              <div className="tp-label mt-1">Fit for duty</div>
            </div>
            <button className="tp-chip mb-1" onClick={onClose}>
              ESC · Close
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)]">
          <nav className="border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:py-3 h-[74px] min-h-[74px] lg:h-auto" style={{ borderColor: 'var(--border-hair)' }}>
            {c && order.length === 0 && (
              <div className="px-4 py-6 text-[12px]" style={{ color: 'var(--text-dim)' }}>
                {c.kind === 'defend' ? 'ช่วงป้องกันเขตไม่มีภารกิจย่อย' : 'ทำภารกิจของเขตนี้ครบแล้ว'}
              </div>
            )}
            {order.map((id, i) => {
              const d = opView(snap, id);
              const b = engine.sideOpBlock(id);
              return (
                <button
                  key={id}
                  data-on={sel === id}
                  onClick={() => {
                    setSel(id);
                    setTeam((t) => t.slice(0, d.maxTeam));
                  }}
                  className="tp-tab tp-reveal shrink-0 !w-auto min-w-[170px] lg:!w-full lg:min-w-0"
                  style={{ ['--i' as string]: i, opacity: b ? 0.45 : 1 }}
                >
                  <span className="flex flex-col">
                    <span className="text-[10px] tracking-[0.2em]" style={{ color: 'var(--text-dim)' }}>
                      {pad(i + 1)} · {d.code}
                    </span>
                    <span className="text-[14px] tracking-[0.04em]" style={{ fontWeight: 450 }}>
                      {d.name}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                      {d.th}
                    </span>
                  </span>
                  <span className="tp-num text-[13px] tracking-[0.1em]">{'▮'.repeat(d.risk) + '▯'.repeat(4 - d.risk)}</span>
                </button>
              );
            })}
            <div className="hidden lg:block mt-auto px-4 pt-4 tp-label leading-relaxed">
              {c ? 'ภารกิจบังคับ · ถอนตัวได้ แต่นับว่าล้มเหลว (เสียรางวัล + บทลงโทษ)' : '1 ภารกิจต่อช่วงพัก (ไม่บังคับ) · ถอนตัวได้ เก็บของได้ครึ่งเดียว'}
              <br />
              HP ต่ำกว่า {SIDE_OP_RULES.WOUND_PCT}% = บาดเจ็บ พัก 1 วัน
            </div>
          </nav>

          <main className="lg:overflow-y-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
            <div className="flex items-end gap-3">
              <span className="tp-display text-[40px]">{pad(order.indexOf(sel) + 1)}</span>
              <div className="pb-1">
                <div className="tp-head">{def.name}</div>
                <div className="tp-label">{def.th}</div>
              </div>
            </div>
            <div className="tp-rule" />
            <p className="text-[12.5px] leading-relaxed max-w-[640px]" style={{ color: 'var(--text-muted)' }}>
              {def.brief}
            </p>
            <div className={`tp-grid grid-cols-1 ${selMission ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} max-w-[860px]`}>
              <div className="tp-cell">
                <div className="tp-label">Objective</div>
                <div className="text-[12px] mt-1 leading-snug">{def.objective}</div>
              </div>
              <div className="tp-cell">
                <div className="tp-label">Reward</div>
                <div className="text-[12px] mt-1 leading-snug">{def.reward}</div>
              </div>
              {selMission && (
                <div className="tp-cell">
                  <div className="tp-label" style={{ color: 'var(--accent-crimson)' }}>
                    If lost / withdrawn
                  </div>
                  <div className="text-[12px] mt-1 leading-snug">ไม่ได้รางวัล · {MISSION_FAIL[selMission]}</div>
                </div>
              )}
              <div className="tp-cell">
                <div className="tp-label">Threat</div>
                <div className="tp-num text-[22px] mt-1" style={{ color: def.risk >= 3 ? 'var(--accent-crimson)' : undefined }}>
                  {'▮'.repeat(def.risk) + '▯'.repeat(4 - def.risk)}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-end justify-between max-w-[760px] mb-2">
                <div className="tp-label">
                  TEAM · เลือก 1–{def.maxTeam} คน · คนที่เหลือ ({stay}) อยู่เฝ้า FOB
                </div>
                <div className="tp-num text-[18px]">
                  {pad(team.length)}/{pad(def.maxTeam)}
                </div>
              </div>
              <div className="tp-grid grid-cols-1 sm:grid-cols-2 max-w-[760px]">
                {snap.operators.map((op) => {
                  const on = team.includes(op.id);
                  const heavy = !!op.weapon && heavyLauncher(op.weapon.baseId);
                  const can = !!op.weapon && !op.wounded && !heavy;
                  const w = op.weapon ? WEAPON_BY_ID[op.weapon.baseId] : null;
                  return (
                    <button
                      key={op.id}
                      disabled={!can}
                      onClick={() => toggle(op.id)}
                      className="tp-cell text-left flex items-center gap-3 transition-colors disabled:opacity-35"
                      style={{ background: on ? 'rgba(255,255,255,0.07)' : undefined, borderLeft: on ? '2px solid var(--text-main)' : '2px solid transparent' }}
                    >
                      <span className="tp-num text-[18px] w-6">{on ? '✓' : '·'}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[12.5px] truncate">{op.callsign}</span>
                        <span className="block tp-label truncate">
                          LV{op.level} · {w?.name ?? 'UNARMED'}
                          {op.weapon?.tier ? ` · ${WEAPON_TIERS[op.weapon.tier].code}` : ''}
                          {op.wounded ? ' · WIA (พัก 1 วัน)' : ''}
                          {heavy ? ' · เปลี่ยนปืนก่อน (launcher เข้าได้แค่ M79)' : ''}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="text-[11px] mt-2 max-w-[760px]" style={{ color: 'var(--text-secondary)' }}>
                ▣ สนามรบนอกฐาน: ทีมออกไปตั้งจุดกลางถนน 24 ม. หน้ากำแพง ไม่มีลวดหนามช่วย ศัตรูมาทั้งด้านหน้า
                แตกออกจากซอยด้านข้าง และอ้อมมาด้านหลังทีม เลือกปืนให้ยิงได้รอบตัว
              </div>
              <div className="text-[11px] mt-1 max-w-[760px]" style={{ color: 'var(--accent-crimson)' }}>
                ⚠ ทหารที่ตายจะหายถาวร พร้อมปืนและของแต่งที่ติดอยู่บนปืน
              </div>
            </div>

            <div className="flex items-center gap-4 mt-auto pt-2">
              <button
                disabled={!!block || team.length === 0}
                onClick={() => engine.startSideOp(sel, team) && onClose()}
                className="px-6 py-3 text-[12px] tracking-[0.22em] border transition-colors hover:bg-white hover:text-black disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-inherit"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                LAUNCH {def.code} ▶
              </button>
              {block && (
                <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  {block}
                </span>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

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
          {r.wounded.length > 0 && (
            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              บาดเจ็บ พัก 1 วัน: {r.wounded.join(', ')}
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
