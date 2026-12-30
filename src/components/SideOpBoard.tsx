import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ClassIcon } from '../art/classIcon';
import { MountedGunPhoto } from '../art/mountedGun';
import { OpGlyph, OpIcon, type OpIconName } from '../art/opGlyphs';
import { OperatorPortraitSvg, tintClass } from '../art/tacticalSvg';
import { Icon } from '../art/uiIcons';
import { opHold } from '../game/search';
import { ATTACHMENT_TIERS, ENEMIES, WEAPON_BY_ID, type EnemyTypeId } from '../config/balance';
import { CAMPAIGN_RULES, HAZARDS, missionInfo, type ZoneMission } from '../game/campaign';
import { MEDKIT } from '../config/fob';
import { CONDITIONS, CONDITION_RULES, cardTier, type ConditionId } from '../game/conditions';
import type { GameEngine } from '../game/engine';
import { ALL_SIDE_OPS, SIDE_OP_ORDER, SIDE_OP_RULES, buildSideOpQueue, isGunRun, isOptionalOp, sideOpSalvage, type SideOpId } from '../game/sideops';
import { TIRED_TH, isTired, restedFirst } from '../game/tired';
import type { UISnapshot } from '../game/types';
import { Count, GlideMark, Roll } from './motion';
import { OpMap, type OpPin } from './OpMap';
import { allMissions, opView } from './SideOps';
import { PORTRAIT } from './ZombieIndex';

/**
 * SPEC OPS board, drawn as the tacpad (Tawan, 2026-12-22: the way into a mission was all text). Read by eye:
 *
 *   ┌ status: back · compulsory / optional · missions left                        ┐
 *   ├ missions (pictograms) ┬ live plan of the real map + the 3 steps ┬ clock     ┤
 *   │                       │                                         │ infected  │
 *   │                       │                                         │ win / lose│
 *   └ team photo cards (tap to pick, 1–3) ·························· DEPLOY       ┘
 */
const AMBER = 'var(--signal-amber)';
const RED = 'var(--signal-danger)';
const pad = (n: number) => String(n).padStart(2, '0');
/** round 19: only the M79 may go on a side op; other launchers must be swapped out first */
const heavyLauncher = (id: string) => WEAPON_BY_ID[id]?.category === 'LAUNCHER' && id !== 'M79';

type Tile = { icon: OpIconName; big: string; label: string };
type Step = { icon: OpIconName; label: string };
interface Visual {
  steps: Step[];
  pins: OpPin[];
  win: Tile[];
  /** penalty on top of the reward that is missed (campaign) */
  lose?: Tile;
}

const JUG_PIN: OpPin = { key: 'jug', at: 'jug', icon: 'jug', label: 'Juggernaut', tone: 'red' };
const START_PIN: OpPin = { key: 'start', at: 'start', icon: 'insert', label: 'จุดเริ่ม', tone: 'white' };

/** what a named gun's mission brings, and what missing it costs */
const gunTiles = (name: string, more?: Tile): Pick<Visual, 'win' | 'lose'> => ({
  win: [{ icon: 'star', big: name, label: 'มีกระบอกเดียว' }, ...(more ? [more] : [])],
  lose: { icon: 'gunLost', big: '2,500', label: 'ต้องซื้อจากรถเสบียงแทน' },
});

const BASE: Record<SideOpId, Visual> = {
  salvage: {
    steps: [
      { icon: 'insert', label: 'เข้าซอย' },
      { icon: 'crate', label: 'เจอของ เลือกค้นหรือข้าม' },
      { icon: 'exfil', label: 'ถึงท้ายซอย' },
    ],
    pins: [
      START_PIN,
      { key: 'l1', at: 0.55, icon: 'crate', label: 'ยิ่งลึก ของยิ่งดี', tone: 'amber' },
      { key: 'end', at: 'end', icon: 'exfil', label: 'ท้ายซอย', tone: 'amber' },
    ],
    win: [
      { icon: 'crate', big: 'ทุกชิ้น', label: 'ของที่ค้นเจอ' },
    ],
  },
  scavenge: {
    steps: [
      { icon: 'insert', label: 'เข้าซอย' },
      { icon: 'crate', label: 'เจอของ เลือกค้นหรือข้าม' },
      { icon: 'exfil', label: 'ถึงท้ายซอย' },
    ],
    pins: [
      START_PIN,
      { key: 'l1', at: 0.55, icon: 'crate', label: 'ยิ่งลึก ของยิ่งดี', tone: 'amber' },
      { key: 'end', at: 'end', icon: 'exfil', label: 'ท้ายซอย', tone: 'amber' },
    ],
    win: [
      { icon: 'crate', big: 'ทุกชิ้น', label: 'ของที่ค้นเจอ' },
    ],
  },
  home: {
    steps: [
      { icon: 'insert', label: 'เข้าซอย' },
      { icon: 'walk', label: 'พาจ่าไปถึงบ้าน' },
      { icon: 'guard', label: 'คุมหน้าบ้าน 40 วิ' },
    ],
    pins: [
      START_PIN,
      { key: 'l1', at: 0.55, icon: 'crate', label: 'เจอของ เลือกค้นได้', tone: 'amber' },
      { key: 'end', at: 'end', icon: 'home', label: 'บ้านของจ่าศักดิ์', tone: 'amber' },
    ],
    win: [
      { icon: 'star', big: 'ลูกโม่', label: 'ของจ่าศักดิ์ มีกระบอกเดียว' },
    ],
    lose: { icon: 'gunLost', big: '2,500', label: 'ต้องซื้อจากรถเสบียงแทน' },
  },
  vet: {
    steps: [
      { icon: 'insert', label: 'เข้าซอย' },
      { icon: 'crate', label: 'เจอของ 4 จุด เลือกค้นได้' },
      { icon: 'guard', label: `คุมหน้าบ้าน ${opHold('vet')} วิ` },
    ],
    pins: [START_PIN, { key: 'l1', at: 0.55, icon: 'crate', label: 'มีของให้ค้นตลอดทาง', tone: 'amber' }, { key: 'end', at: 'end', icon: 'home', label: 'บ้านทหารผ่านศึก', tone: 'amber' }],
    ...gunTiles('M79'),
  },
  riot: {
    steps: [
      { icon: 'insert', label: 'เข้าซอย' },
      { icon: 'walk', label: 'ไปให้ถึงรถ' },
      { icon: 'guard', label: `คุมไว้ ${opHold('riot')} วิ ขนลง 3 ลัง` },
    ],
    pins: [START_PIN, { key: 'end', at: 'end', icon: 'crate', label: 'รถปราบจลาจล', tone: 'amber' }],
    ...gunTiles('M32', { icon: 'crate', big: '2 ลัง', label: 'แม็กกับ Salvage' }),
  },
  dock: {
    steps: [
      { icon: 'doc', label: 'ดูใบกำกับหน้าตู้' },
      { icon: 'crate', label: 'เปิดตู้เครื่องมือแพทย์' },
      { icon: 'exfil', label: 'ได้ปืนแล้วรีบออก' },
    ],
    pins: [START_PIN, { key: 'l1', at: 0.5, icon: 'crate', label: 'ปืนอยู่ 1 ใน 3 ตู้', tone: 'amber' }, { key: 'end', at: 'end', icon: 'exfil', label: 'ท้ายถนน', tone: 'amber' }],
    ...gunTiles('Benelli'),
  },
  roof: {
    steps: [
      { icon: 'walk', label: 'ไปตึกสำนักข่าว' },
      { icon: 'recruit', label: 'เลือกคนขึ้นดาดฟ้า' },
      { icon: 'guard', label: `ที่เหลือคุมทางเข้า ${opHold('roof')} วิ` },
    ],
    pins: [START_PIN, { key: 'end', at: 'end', icon: 'star', label: 'ตึกสำนักข่าว', tone: 'amber' }],
    ...gunTiles('M82'),
  },
  ward: {
    steps: [
      { icon: 'insert', label: 'เข้าทางถนน' },
      { icon: 'skull', label: 'ฝ่าหน่วยพิเศษที่ติดเชื้อ' },
      { icon: 'guard', label: `คุมประตู ${opHold('ward')} วิ` },
    ],
    pins: [START_PIN, { key: 'end', at: 'end', icon: 'guard', label: 'ประตูชั้นใต้ดิน', tone: 'amber' }],
    ...gunTiles('HK416'),
  },
  drums: {
    steps: [
      { icon: 'insert', label: 'ยึดกลางลาน' },
      { icon: 'blast', label: 'กดค้างที่ถังให้ทีมยิง' },
      { icon: 'skull', label: 'เคลียร์ยามให้หมด' },
    ],
    pins: [{ key: 'hub', at: 'hub', icon: 'guard', label: 'ทีมตั้งรับ', tone: 'amber' }],
    ...gunTiles('PKM'),
  },
  convoy: {
    steps: [
      { icon: 'guard', label: 'ล้อม VIP ไว้' },
      { icon: 'walk', label: 'พาเดินตามเส้น' },
      { icon: 'exfil', label: 'ถึงจุดรับตัว' },
    ],
    pins: [START_PIN, { key: 'end', at: 'end', icon: 'exfil', label: 'จุดรับตัว', tone: 'amber' }],
    win: [],
  },
  hunt: {
    steps: [
      { icon: 'insert', label: 'ยึดสี่แยก' },
      { icon: 'jug', label: 'ฆ่า Juggernaut' },
      { icon: 'skull', label: 'เคลียร์ให้หมด' },
    ],
    pins: [{ key: 'hub', at: 'hub', icon: 'guard', label: 'ทีมตั้งรับ', tone: 'amber' }, JUG_PIN],
    win: [
      { icon: 'star', big: 'SPEC-OPS+', label: 'ของแต่งจาก Juggernaut' },
    ],
  },
  blacksite: {
    steps: [
      { icon: 'fog', label: 'ฝ่าหมอกหนา' },
      { icon: 'jug', label: 'ฆ่า Juggernaut' },
      { icon: 'skull', label: 'เคลียร์ฐานให้หมด' },
    ],
    pins: [{ key: 'hub', at: 'hub', icon: 'guard', label: 'ทีมตั้งรับ', tone: 'amber' }, JUG_PIN],
    win: [
      { icon: 'vault', big: '35%', label: 'ปืนหายากเข้า Vault' },
    ],
  },
};

/** campaign missions: same rules underneath, their own story, reward and penalty */
const MISSION: Record<ZoneMission, Partial<Visual>> = {
  scavenge: {},
  home: {},
  cache: {},
  rescue: {
    win: [
      { icon: 'recruit', big: '+1 นาย', label: 'ทหารใหม่ฟรี' },
    ],
    lose: { icon: 'recruit', big: '0', label: 'ไม่ได้ทหารใหม่' },
  },
  intel: {
    steps: [
      { icon: 'insert', label: 'เข้าซอย' },
      { icon: 'doc', label: 'กวาดหาเอกสาร' },
      { icon: 'exfil', label: 'ถึงท้ายซอย' },
    ],
    pins: [
      START_PIN,
      { key: 'l1', at: 0.55, icon: 'doc', label: 'ข่าวกรอง', tone: 'amber' },
      { key: 'end', at: 'end', icon: 'exfil', label: 'ท้ายซอย', tone: 'amber' },
    ],
    win: [
      { icon: 'dayMinus', big: '−1 วัน', label: 'ยึดเขตเร็วขึ้น' },
      { icon: 'weak', big: '+25%', label: 'ดาเมจใส่บอส' },
    ],
    lose: { icon: 'weak', big: '?', label: 'ไม่เห็นจุดอ่อนบอส' },
  },
  demo: {
    steps: [
      { icon: 'insert', label: 'ยึดสี่แยก' },
      { icon: 'jug', label: 'ฆ่า Juggernaut' },
      { icon: 'blast', label: 'เคลียร์ + ระเบิดคลัง' },
    ],
    win: [
      { icon: 'less', big: '−20%', label: 'ศัตรูทุกวันที่เหลือ' },
      { icon: 'crate', big: 'SPEC-OPS+', label: 'ของแต่งจาก Juggernaut' },
    ],
    lose: { icon: 'more', big: '+20%', label: 'ศัตรูวันบอส' },
  },
  recon: {
    win: [
      { icon: 'vault', big: 'Carl Gustaf', label: 'ปืนของทีมที่ลงไปก่อนเรา' },
      { icon: 'star', big: 'XM157', label: 'กล้องต้นแบบ' },
    ],
    lose: { icon: 'none', big: '0', label: 'ไม่ได้ปืนและกล้องต้นแบบ' },
  },
};

/** infected this op can send on this day, heaviest last, and roughly how many (it is rolled at launch) */
function contacts(id: SideOpId, wave: number) {
  const seen = new Set<EnemyTypeId>();
  let total = 0;
  const N = 12;
  for (let i = 0; i < N; i++)
    for (const s of buildSideOpQueue(id, wave)) {
      seen.add(s.type);
      total++;
    }
  const order: EnemyTypeId[] = ['SHAM', 'RUN', 'SPIT', 'BOMB', 'ARMR', 'JUG'];
  return { types: order.filter((t) => seen.has(t)), count: Math.round(total / N) };
}

export function SideOpBoard({ snap, engine, onClose }: { snap: UISnapshot; engine: GameEngine; onClose: () => void }) {
  const c = snap.campaign;
  // campaign: only the district's own missions are on the board
  const order = c ? ALL_SIDE_OPS.filter((id) => allMissions(c).some((m) => missionInfo(m, c.gun).base === id)) : SIDE_OP_ORDER;
  const [sel, setSel] = useState<SideOpId>(() => order.find((id) => !engine.sideOpBlock(id)) ?? order[0] ?? 'salvage');
  const def = opView(snap, sel);
  const missionOf = (id: SideOpId) => (c ? allMissions(c).find((m) => missionInfo(m, c.gun).base === id) ?? null : null);
  const mission = missionOf(sel);
  const vis: Visual = { ...BASE[sel], ...(mission ? MISSION[mission] : null) };
  const fit = (o: UISnapshot['operators'][number]) => !!o.weapon && !o.wounded && !heavyLauncher(o.weapon.baseId);
  const ready = snap.operators.filter(fit);
  const unit = snap.operators.length;
  const [team, setTeam] = useState<number[]>(() => restedFirst(ready, unit).slice(0, def.maxTeam).map((o) => o.id));
  const [mapFailed, setMapFailed] = useState(false);
  const cond = engine.sideOpConditions(sel);
  // the extra condition is an offer per mission; walking away from the board drops it
  const [extraFor, setExtraFor] = useState<SideOpId | null>(null);
  // the way to a named gun always has both
  const both = isGunRun(sel);
  const extra = !!cond && (both || extraFor === sel);
  const pct = cond ? Math.round(CONDITION_RULES.BONUS[extra ? 2 : 1] * 100) : 0;
  const tier = ATTACHMENT_TIERS[cardTier(sel, extra)];
  const salvage = sideOpSalvage(sel, snap.wave);
  const win: Tile[] = [
    ...(isOptionalOp(sel) ? [] : [{ icon: 'crate', big: '1 ใน 3', label: `เลือกรางวัล · ${tier.th}` } as Tile]),
    // intel right before the boss day: no day is left to skip, the boss day gets lighter instead
    ...vis.win.map((t): Tile => (t.icon === 'dayMinus' && c && c.finalWave <= snap.wave ? { icon: 'less', big: `−${Math.round((1 - CAMPAIGN_RULES.LATE_INTEL_BOSS_MULT) * 100)}%`, label: 'ศัตรูวันบอส' } : t)),
    ...(salvage ? [{ icon: 'coin', big: `+${salvage}`, label: 'Salvage' } as Tile] : []),
    ...(c && sel !== 'scavenge' ? [{ icon: 'star', big: '+XP', label: 'ยศผู้บัญชาการ' } as Tile] : []),
  ];
  const block = engine.sideOpBlock(sel);
  const optional = !!c && isOptionalOp(sel);
  const threat = useMemo(() => contacts(sel, snap.wave), [sel, snap.wave]);
  const clearAll = sel === 'hunt' || sel === 'blacksite' || sel === 'drums';
  const hazardSecs = c?.hazard ? CAMPAIGN_RULES.HAZARD_SECONDS[sel] : undefined;
  const pick = (id: SideOpId) => {
    setSel(id);
    setTeam((t) => t.slice(0, opView(snap, id).maxTeam));
  };
  const toggle = (id: number) => setTeam((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= def.maxTeam ? t : [...t, id]));

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!step || !order.length) return;
      e.preventDefault();
      pick(order[(order.indexOf(sel) + step + order.length) % order.length]);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const empty = order.length === 0;
  return (
    <div className="fixed inset-0 z-[60] p-2 sm:p-4 flex" style={{ background: 'rgba(3,3,3,0.93)', fontFamily: 'var(--font-ui)' }}>
      <div className="tp-frame tac-boot relative flex-1 min-w-0 flex flex-col border overflow-y-auto lg:overflow-hidden aaa-scroll" style={{ borderColor: 'var(--border-strong)', background: 'rgba(6,7,7,0.96)' }}>
        {/* status bar */}
        <header className="shrink-0 flex items-center gap-3 px-3 sm:px-4 h-[46px] border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <button type="button" data-feel="back" onClick={onClose} className="flex items-center gap-1.5 tp-chip !px-2" title="กลับฐาน (ESC)">
            <Icon name="back" size={12} /> FOB
          </button>
          <div className="min-w-0 leading-tight">
            <div className="text-[12px] tracking-[0.14em] uppercase truncate">
              Spec ops <span style={{ color: 'var(--text-dim)' }}>// TACPAD</span>
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {c ? c.name : 'ภารกิจหาของระหว่างวัน'}
            </div>
          </div>
          <div className="flex-1" />
          <span className="flex items-center gap-1.5 text-[12px] whitespace-nowrap" style={{ color: c?.missionDue ? AMBER : 'var(--text-muted)' }}>
            <Icon name={c && !optional ? 'lock' : 'task'} size={15} />
            {c ? (c.missionDue ? 'ต้องออกภารกิจก่อนเริ่มวันถัดไป' : optional ? 'ไม่บังคับ จะไปหรือไม่ไปก็ได้' : 'ภารกิจบังคับของเขต') : sel === 'salvage' ? `ไม่บังคับ · ออกได้อีก ${snap.salvageRunsLeft} ครั้งในเกมนี้` : 'ไม่บังคับ · 1 ครั้งต่อช่วงพัก'}
          </span>
        </header>

        {empty ? (
          <div className="flex-1 flex items-center justify-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
            {c?.kind === 'defend' ? 'ช่วงป้องกันเขตไม่มีภารกิจย่อย' : 'เขตนี้ไม่มีภารกิจ'}
          </div>
        ) : (
          <>
            <div className="lg:flex-1 lg:min-h-0 flex flex-col lg:flex-row">
              {/* missions */}
              <nav className="shrink-0 lg:w-[188px] flex lg:flex-col overflow-x-auto lg:overflow-y-auto aaa-scroll border-b lg:border-b-0 lg:border-r" style={{ borderColor: 'var(--border-hair)' }} aria-label="ภารกิจ">
                {order.map((id, i) => {
                  const d = opView(snap, id);
                  const m = missionOf(id);
                  const state = m && c ? (c.missionsDone.includes(m) || c.optionalDone?.includes(m) ? 'done' : c.missionsFailed?.includes(m) ? 'lost' : null) : null;
                  const locked = !!engine.sideOpBlock(id);
                  const on = sel === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => pick(id)}
                      aria-current={on || undefined}
                      className="relative isolate shrink-0 w-[132px] lg:w-full px-3 py-3 lg:py-4 flex flex-col items-center gap-1.5 text-center tp-reveal hover:bg-white/[0.04] border-r lg:border-r-0 lg:border-b"
                      style={{
                        ['--i' as string]: i,
                        borderColor: 'var(--border-hair)',
                        color: on ? AMBER : 'var(--text-main)',
                      }}
                    >
                      {on && <GlideMark />}
                      <span style={{ opacity: locked ? 0.35 : 1 }}>
                        <OpGlyph id={m === 'cache' ? id : m ?? id} size={58} />
                      </span>
                      <span className="text-[14px] leading-tight" style={{ opacity: locked ? 0.55 : 1 }}>
                        {m ? d.th : SHORT[id]}
                      </span>
                      <Threat n={d.risk} />
                      {(state || locked) && (
                        <span className="absolute right-2 top-2" style={{ color: state === 'done' ? 'var(--signal-ok)' : state === 'lost' ? RED : 'var(--text-muted)' }} title={engine.sideOpBlock(id) ?? undefined}>
                          {state === 'done' ? <Check /> : state === 'lost' ? <Icon name="close" size={16} /> : <Icon name="lock" size={16} />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* the plan */}
              <section className="relative shrink-0 lg:shrink lg:flex-1 min-w-0 flex flex-col h-[max(300px,62dvh)] lg:h-auto">
                <div className="relative flex-1 min-h-0">
                  {mapFailed ? (
                    <div className="absolute inset-0 flex items-center justify-center" style={{ color: 'var(--text-dim)' }}>
                      <OpGlyph id={mission === 'cache' ? sel : mission ?? sel} size={180} strokeWidth={1} />
                    </div>
                  ) : (
                    <OpMap id={sel} seed={engine.sideOpSeed(sel)} pins={vis.pins} team={team.length} onFail={() => setMapFailed(true)} />
                  )}
                  <div className="absolute left-4 top-3 pointer-events-none max-w-[60%]">
                    <div key={sel} className="tp-display tac-wipe text-[30px] sm:text-[40px] !leading-[1.1]">{def.name}</div>
                    <div key={`${sel}-th`} className="tac-left text-[14px] mt-0.5" style={{ color: 'var(--text-muted)', ['--i' as string]: 2 }}>
                      {def.th}
                    </div>
                  </div>
                  <div className="absolute right-4 top-4 pointer-events-none hidden sm:flex flex-col gap-1.5 text-[12px]" style={{ color: 'var(--text-main)', textShadow: '0 1px 3px #000' }}>
                    <span className="flex items-center gap-2">
                      <i className="w-2.5 h-2.5 !rounded-full" style={{ background: AMBER }} /> ทีมเรา
                    </span>
                    {sel === 'convoy' && (
                      <span className="flex items-center gap-2">
                        <i className="w-2 h-2 rotate-45 mx-px" style={{ background: '#fff' }} /> VIP
                      </span>
                    )}
                    <span className="flex items-center gap-2">
                      <svg width="10" height="10" viewBox="0 0 10 10">
                        <path d="M0 0 L10 5 L0 10 L3 5 Z" fill="#e0564f" />
                      </svg>
                      ทางเข้าของฝูง
                    </span>
                  </div>
                </div>
                {/* what you do, in order */}
                <ol className="shrink-0 grid grid-cols-3 border-t" style={{ borderColor: 'var(--border-hair)' }}>
                  {vis.steps.map((s, i) => (
                    <li key={`${sel}-${i}`} className="tac-up relative flex items-center gap-2.5 px-3 sm:px-5 h-[62px] border-r last:border-r-0" style={{ ['--i' as string]: i * 2, borderColor: 'var(--border-hair)' }}>
                      <span className="tp-num text-[26px]" style={{ color: 'var(--text-dim)' }}>
                        {i + 1}
                      </span>
                      <OpIcon name={s.icon} size={30} />
                      <span className="text-[12px] sm:text-[14px] leading-tight">{s.label}</span>
                      {i < 2 && (
                        <svg className="absolute -right-[7px] top-1/2 -translate-y-1/2 z-10" width="13" height="18" viewBox="0 0 13 18" aria-hidden>
                          <path d="M1 1 L12 9 L1 17 Z" fill="#060707" stroke={AMBER} strokeWidth="1.4" />
                        </svg>
                      )}
                    </li>
                  ))}
                </ol>
              </section>

              {/* stakes */}
              <aside className="shrink-0 lg:w-[300px] border-t lg:border-t-0 lg:border-l lg:overflow-y-auto aaa-scroll flex flex-col" style={{ borderColor: 'var(--border-hair)' }}>
                {cond && (
                  <Block title="เงื่อนไขคืนนี้" right={`รางวัล +${pct}%`} color={AMBER}>
                    <Condition key={`${sel}-f`} id={cond.forced} />
                    {both ? (
                      <div className="mt-3">
                        <Condition id={cond.extra} />
                      </div>
                    ) : <button
                      type="button"
                      data-feel="tick"
                      aria-pressed={extra}
                      disabled={!!block}
                      onClick={() => setExtraFor(extra ? null : sel)}
                      className="relative w-full mt-2 p-2.5 border text-left hover:bg-white/[0.04] disabled:opacity-45 disabled:hover:bg-transparent"
                      style={{ borderColor: extra ? AMBER : 'var(--border-strong)', borderStyle: extra ? 'solid' : 'dashed', background: extra ? 'var(--signal-amber-bg)' : undefined }}
                    >
                      <span className="flex items-center justify-between text-[12px] mb-1.5" style={{ color: extra ? AMBER : 'var(--text-muted)' }}>
                        {extra ? 'เพิ่มแล้ว' : 'เพิ่มความยาก ได้ของดีขึ้น'}
                        <span className="flex items-center justify-center w-[18px] h-[18px] border" style={{ borderColor: extra ? AMBER : 'var(--border-strong)' }}>
                          {extra && <Check />}
                        </span>
                      </span>
                      <Condition id={cond.extra} dim={!extra} />
                      <span className="block mt-1.5 text-[12px]" style={{ color: 'var(--signal-ok)' }}>
                        Salvage{c ? ' และ XP' : ''} +{Math.round((CONDITION_RULES.BONUS[2] - CONDITION_RULES.BONUS[1]) * 100)}%{sel === 'scavenge' ? '' : ' · การ์ดรางวัลดีขึ้น 1 ขั้น'}
                      </span>
                    </button>}
                  </Block>
                )}
                {hazardSecs && c?.hazard && (
                  <Block>
                    <div className="tac-alarm flex items-center gap-3" style={{ color: '#e0906c' }}>
                      <OpIcon name={c.hazard} size={40} />
                      <div className="flex-1">
                        <div className="text-[14px]">{HAZARDS[c.hazard].th}</div>
                        <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          จบไม่ทัน = เสียของทั้งหมด
                        </div>
                      </div>
                      <span className="tp-num text-[34px]">
                        {Math.floor(hazardSecs / 60)}:{pad(hazardSecs % 60)}
                      </span>
                    </div>
                  </Block>
                )}
                <Block title="ศัตรูที่จะเจอ" right={clearAll ? `~${threat.count} ตัว` : 'มาเรื่อยๆ'}>
                  <div className="grid grid-cols-6 lg:grid-cols-4 gap-1.5">
                    {threat.types.map((t, i) => {
                      const boss = !!ENEMIES[t].isMiniBoss;
                      return (
                        <figure key={`${sel}-${t}`} className="tp-reveal m-0 min-w-0" style={{ ['--i' as string]: i }} title={ENEMIES[t].name}>
                          <img
                            src={`/assets/infected/${PORTRAIT[t]}.webp`}
                            alt={ENEMIES[t].name}
                            draggable={false}
                            className={`block w-full aspect-square object-cover border ${snap.optic === 'whot' ? '' : tintClass(snap.optic)}`}
                            style={{ borderColor: boss ? RED : 'var(--border-hair)' }}
                          />
                          <figcaption className="text-[11px] mt-1 truncate text-center" style={{ color: boss ? RED : 'var(--text-muted)' }}>
                            {ENEMY_TH[t] ?? ENEMIES[t].name}
                          </figcaption>
                        </figure>
                      );
                    })}
                  </div>
                </Block>
                <Block title="ถ้าสำเร็จ" color="var(--signal-ok)">
                  <Tiles key={sel} tiles={win} color="var(--signal-ok)" />
                </Block>
                <Block title={c ? 'ถ้าแพ้หรือถอนตัว' : 'ความเสี่ยง'} color={RED}>
                  <Tiles
                    key={sel}
                    tiles={[
                      ...(c && vis.lose ? [vis.lose] : []),
                      { icon: 'skull', big: 'ถาวร', label: 'ทหารตาย + ปืนหาย' },
                      ...(c ? [] : [{ icon: 'half', big: '½', label: 'ถอนตัว ได้ของครึ่งเดียว' } as Tile]),
                    ]}
                    color={RED}
                  />
                </Block>
              </aside>
            </div>

            {/* team + go */}
            <footer className="shrink-0 border-t flex flex-col lg:flex-row lg:items-stretch" style={{ borderColor: 'var(--border-hair)' }}>
              <div className="shrink-0 px-4 py-3 flex lg:flex-col justify-between lg:justify-center gap-1 lg:w-[128px]">
                <span className="text-[13px]">เลือกทีม</span>
                <span className="flex gap-1.5" aria-label={`${team.length}/${def.maxTeam}`}>
                  {Array.from({ length: def.maxTeam }, (_, i) => (
                    <span key={`${i}-${i < team.length}`} className={i < team.length ? 'tac-lock' : undefined} style={{ color: i < team.length ? AMBER : 'var(--text-dim)' }}>
                      <Icon name="soldier" size={26} strokeWidth={1.4} />
                    </span>
                  ))}
                </span>
              </div>
              <div className="flex-1 min-w-0 flex gap-2 overflow-x-auto aaa-scroll px-3 lg:px-0 py-2.5">
                {/* rested first, so the team that is picked for you is in view */}
                {restedFirst(snap.operators, unit).map((op) => {
                  const slot = team.indexOf(op.id);
                  const on = slot >= 0;
                  const heavy = !!op.weapon && heavyLauncher(op.weapon.baseId);
                  const can = fit(op);
                  const patch = !engine.medkitBlock(op.id);
                  const full = !on && team.length >= def.maxTeam;
                  const tired = can && isTired(op, unit);
                  const why = op.wounded ? (patch ? `แตะ: ใช้ medkit (${snap.medkits})` : 'บาดเจ็บ พัก 1 วัน') : !op.weapon ? 'ไม่มีปืน' : heavy ? 'เปลี่ยนปืนก่อน' : null;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      disabled={!can && !patch}
                      onClick={() => (patch ? engine.useMedkit(op.id) : toggle(op.id))}
                      aria-pressed={on}
                      className="relative shrink-0 w-[196px] h-[92px] flex border text-left overflow-hidden transition-colors hover:bg-white/[0.05] disabled:hover:bg-transparent"
                      style={{ borderColor: on ? AMBER : 'var(--border-hair)', background: on ? 'var(--signal-amber-bg)' : 'rgba(10,10,10,0.9)', opacity: full ? 0.55 : 1 }}
                    >
                      <span className={`relative shrink-0 ${can ? '' : 'opacity-40'}`}>
                        <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-[72px] h-[90px]" />
                        {on && (
                          <span key={slot} className="tac-lock absolute left-0 top-0 w-[20px] h-[20px] text-center leading-[20px] text-[12px]" style={{ background: AMBER, color: '#090909' }}>
                            {slot + 1}
                          </span>
                        )}
                      </span>
                      <span className="flex-1 min-w-0 px-2 py-1.5 flex flex-col">
                        <span className="text-[12.5px] truncate">{op.callsign}</span>
                        <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <ClassIcon cls={op.unitClass} size={14} /> LV {op.level}
                          {tired && (
                            <span className="ml-auto flex items-center gap-1" style={{ color: AMBER }} title={`${TIRED_TH.label} · ${TIRED_TH.effect}`}>
                              <Icon name="tired" size={13} /> {TIRED_TH.label}
                            </span>
                          )}
                        </span>
                        {why ? (
                          <span className="mt-auto text-[11px] flex items-center gap-1" style={{ color: patch ? 'var(--signal-ok)' : RED }}>
                            <Icon name={patch ? 'medkit' : op.wounded ? 'hp' : 'gun'} size={14} /> {why}
                          </span>
                        ) : (
                          <span className="mt-auto block">
                            <MountedGunPhoto weaponId={op.weapon!.baseId} attachments={op.weapon!.attachments} className="w-full h-[34px]" />
                          </span>
                        )}
                      </span>
                      {!on && can && (
                        <span className="absolute right-1.5 top-1.5" style={{ color: 'var(--text-dim)' }} title="อยู่เฝ้าฐาน">
                          <OpIcon name="home" size={14} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="shrink-0 p-2.5 lg:w-[300px] flex flex-col justify-center">
                <button
                  type="button"
                  data-guide="ops-go"
                  data-feel="go"
                  disabled={!!block || team.length === 0}
                  onClick={() => engine.startSideOp(sel, team, extra) && onClose()}
                  className="aaa-btn-amber tac-go w-full h-[64px] px-4 flex items-center justify-center gap-3 disabled:opacity-35"
                >
                  <OpGlyph id={mission === 'cache' ? sel : mission ?? sel} size={38} strokeWidth={2} />
                  <span className="text-[17px] tracking-[0.06em]">ออกปฏิบัติการ</span>
                </button>
                <div className="flex items-center gap-2 mt-2 text-[12px]">
                  <Icon name="medkit" size={16} color="var(--signal-ok)" />
                  <span className="flex-1" title={`ในภารกิจกด X เพื่อทำแผล +${MEDKIT.HEAL} HP`}>
                    พก medkit <Roll value={Math.min(MEDKIT.PER_OP, snap.medkits)} />/{MEDKIT.PER_OP}
                  </span>
                  <button
                    type="button"
                    data-feel="buy"
                    onClick={() => engine.buyMedkit()}
                    disabled={snap.scrap < MEDKIT.COST || snap.medkits >= MEDKIT.CAP}
                    className="tp-chip !px-2 disabled:opacity-35"
                  >
                    {snap.medkits >= MEDKIT.CAP ? 'เต็มคลัง' : `+1 · ${MEDKIT.COST} SALVAGE`}
                  </button>
                </div>
                {(block || team.length === 0) && (
                  <div className="flex items-center gap-1.5 mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    <Icon name="lock" size={13} /> {block ?? 'เลือกทหารอย่างน้อย 1 คน'}
                  </div>
                )}
                {!block && snap.operators.some((o) => team.includes(o.id) && isTired(o, unit)) && (
                  <div className="flex items-center gap-1.5 mt-1.5 text-[11.5px]" style={{ color: AMBER }}>
                    <Icon name="tired" size={13} /> {TIRED_TH.label} · {TIRED_TH.effect}
                  </div>
                )}
                {!block && team.length > 0 && (
                  <div className="mt-1.5 text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                    จบแล้วเลือดต่ำกว่า {SIDE_OP_RULES.WOUND_PCT}% ต้องพัก 1 วัน
                  </div>
                )}
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

function Condition({ id, dim }: { id: ConditionId; dim?: boolean }) {
  const d = CONDITIONS[id];
  return (
    <span className="flex items-start gap-3" style={{ color: dim ? 'var(--text-main)' : AMBER }}>
      <OpIcon name={d.icon} size={34} />
      <span className="min-w-0 leading-snug">
        <span className="block text-[15px]">{d.th}</span>
        <span className="block text-[12.5px]" style={{ color: 'var(--text-main)' }}>{d.effect}</span>
        <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>{d.tip}</span>
      </span>
    </span>
  );
}

const SHORT: Record<SideOpId, string> = { salvage: 'เก็บของในซอย', convoy: 'คุ้มกันพลเรือน', hunt: 'ล่า Juggernaut', blacksite: 'บุกฐานลับ', scavenge: 'ค้นของในซอย', home: 'กลับบ้านจ่า', vet: 'บ้านทหารผ่านศึก', riot: 'รถปราบจลาจล', dock: 'หาปืนในตู้สินค้า', roof: 'ปืนบนดาดฟ้า', ward: 'ประตูชั้นใต้ดิน', drums: 'ลานถังสารเคมี' };
const ENEMY_TH: Partial<Record<EnemyTypeId, string>> = { SHAM: 'เดินช้า', RUN: 'วิ่งเร็ว', SPIT: 'พ่นพิษ', BOMB: 'ระเบิดตัว', ARMR: 'เกราะหนา', JUG: 'มินิบอส' };

function Threat({ n }: { n: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`อันตราย ${n} จาก 4`} title={`อันตราย ${n}/4`}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} style={{ color: i <= n ? (n >= 3 ? RED : 'var(--text-main)') : 'var(--border-strong)' }}>
          <OpIcon name="skull" size={15} />
        </span>
      ))}
    </span>
  );
}

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="M4 13 L10 19 L20 6" />
  </svg>
);

function Block({ title, right, color, children }: { title?: string; right?: string; color?: string; children: ReactNode }) {
  return (
    <section className="px-4 py-3 border-b last:border-b-0" style={{ borderColor: 'var(--border-hair)' }}>
      {title && (
        <div className="flex items-baseline justify-between text-[13px] mb-2" style={{ color: color ?? 'var(--text-main)' }}>
          {title}
          {right && (
            <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {right}
            </span>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

function Tiles({ tiles, color }: { tiles: Tile[]; color: string }) {
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-2">
      {tiles.map((t, i) => (
        <div key={t.label} className="tac-left flex items-center gap-2 min-w-0" style={{ ['--i' as string]: i + 1 }}>
          <span className="shrink-0 w-[34px] h-[34px] flex items-center justify-center border" style={{ color, borderColor: 'var(--border-strong)' }}>
            <OpIcon name={t.icon} size={24} />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-[18px]"><Count value={t.big} /></span>
            <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {t.label}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
