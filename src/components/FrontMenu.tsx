import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { OpticMode } from '../config/balance';
import { getMeta } from '../game/meta';
import { COMMANDER_RANKS, campaignCompleted, generateCity, getCampaign, rankIndex, type CampaignState, type City } from '../game/campaign';
import { activeSlot, allSlots, deleteSlot, renameActiveSlot, slotCampaign, switchSlot, type SlotSummary } from '../game/slots';
import { Icon, type IconName } from '../art/uiIcons';
import { CityMap3D } from './CityMap3D';
import { GlideMark } from './motion';
import { useBkkClock } from './useBkkClock';

/**
 * Main menu + save slots, drawn as the same tactical device as the FOB tacpad (Tawan, 2026-12-22):
 *
 *   ┌ status bar: logo · SAVE SLOT / OPERATION · in-world clock ┐
 *   ├ list (slots or menu) ┬ live CityMap3D of that slot's city ┤
 *   └ readouts: districts · turn · medals · best day · rank bar ┘
 *
 * Both screens share one map: picking a slot flies the stage to that play-through's own city.
 * A slot with no campaign shows a dimmed, uncharted city (the real one is rolled when the campaign starts).
 */
export type MenuOverlay = 'tutorial' | 'intel' | 'settings' | 'feedback';

const AMBER = 'var(--signal-amber)';
const RED = 'var(--accent-crimson)';
const HAIR = { borderColor: 'var(--border-hair)' };
const pad = (n: number | string) => String(n).padStart(2, '0');

function ago(ts: number | null) {
  if (!ts) return '—';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'เมื่อสักครู่';
  if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.ที่แล้ว`;
  return new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}

/** what a slot with no campaign shows: a fixed city nobody has entered yet */
export const UNCHARTED_SEED = 2038;
function uncharted(city: City): CampaignState {
  return { v: 1, seed: city.seed, zones: city.zones.map(() => ({ status: 'enemy', threat: 0, deadline: 0, everCaptured: false, missionsDone: [] })) } as unknown as CampaignState;
}

/** the district the map leans toward: the op in progress, a counterattack, else the next one in reach */
function focusZone(city: City, camp: CampaignState): number {
  if (camp.active) return camp.active.op.zoneId;
  const reach = city.zones.filter((z) => camp.zones[z.id].status === 'enemy' && z.neighbors.some((n) => camp.zones[n].status !== 'enemy'));
  return (city.zones.find((z) => camp.zones[z.id].status === 'contested') ?? reach[0])?.id ?? city.lzId;
}

export function FrontMenu({
  view,
  setView,
  keys,
  optic,
  openOverlay,
  onIntro,
  onStartMission0,
}: {
  view: 'slots' | 'hub';
  setView: (v: 'slots' | 'hub' | 'base-campaign' | 'base-endless') => void;
  /** false while something covers the menu (title card, settings): keyboard shortcuts stay off */
  keys: boolean;
  optic: OpticMode;
  openOverlay: (o: MenuOverlay) => void;
  onIntro: () => void;
  /** a campaign that has not played Mission 0 yet starts straight into it (null while the world loads) */
  onStartMission0: (() => void) | null;
}) {
  const [slots, setSlots] = useState<SlotSummary[]>(() => allSlots());
  const [picked, setPicked] = useState(() => activeSlot());
  const [pane, setPane] = useState<HTMLDivElement | null>(null);
  const shownN = view === 'hub' ? activeSlot() : picked;
  const slot = slots[shownN - 1];
  const camp = useMemo(() => (shownN === activeSlot() ? getCampaign() : slotCampaign(shownN)), [shownN, slots]);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden aaa-scroll px-3 sm:px-6 pt-3 sm:pt-4 pb-3">
      <div className="tp-frame tac-boot relative shrink-0 lg:shrink lg:flex-1 lg:min-h-0 flex flex-col border" style={{ borderColor: 'var(--border-strong)', background: 'rgba(6,7,7,0.86)' }}>
        <MenuBar view={view} name={slot.name} onSlots={() => setView('slots')} onSettings={() => openOverlay('settings')} onFeedback={() => openOverlay('feedback')} />
        <div className="lg:flex-1 lg:min-h-0 flex flex-col lg:flex-row">
          {view === 'slots' ? (
            <SlotsScreen keys={keys} slots={slots} picked={picked} setPicked={setPicked} refresh={() => setSlots(allSlots())} onPlay={() => setView('hub')} pane={pane} />
          ) : (
            <HubScreen slot={slot} camp={camp} setView={setView} openOverlay={openOverlay} onIntro={onIntro} onStartMission0={onStartMission0} pane={pane} />
          )}
          {/* the map stays mounted across both screens; each screen draws its headline and actions over it */}
          <section className="relative flex-1 min-w-0 min-h-[400px] lg:min-h-0 overflow-hidden">
            <Stage camp={camp} optic={optic} />
            <div ref={setPane} />
          </section>
        </div>
        <MenuReadouts slot={slot} camp={camp} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ status bar
function MenuBar({ view, name, onSlots, onSettings, onFeedback }: { view: 'slots' | 'hub'; name: string; onSlots: () => void; onSettings: () => void; onFeedback: () => void }) {
  const clock = useBkkClock();
  return (
    <header className="shrink-0 flex items-center gap-3 px-3 sm:px-4 h-[52px] border-b" style={HAIR}>
      {view === 'hub' && (
        <button type="button" data-feel="back" onClick={onSlots} className="flex items-center gap-1.5 tp-chip !px-2" title="เลือกเซฟ (ESC)">
          <Icon name="back" size={12} /> SLOTS
        </button>
      )}
      <img src="/brand/thermal9-logo-white.svg" alt="THERMAL 9" className="h-6 w-auto" />
      <div className="min-w-0 truncate text-[11px] tracking-[0.14em] uppercase hidden sm:block" style={{ color: 'var(--text-muted)' }}>
        // {view === 'slots' ? 'Save slots' : name}
      </div>
      <div className="flex-1" />
      <div className="hidden lg:flex items-center gap-4 whitespace-nowrap font-mono text-[10px] tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
        <span>BANGKOK · 13°44′N 100°31′E</span>
        <span style={{ color: 'var(--text-main)' }}>{clock}</span>
      </div>
      <button type="button" onClick={onFeedback} className="shrink-0 flex items-center gap-1.5 tp-chip !px-2.5 min-h-[36px]" style={{ color: AMBER, borderColor: AMBER }} aria-label="Feedback" title="แจ้งบั๊กหรือส่งไอเดียถึงผู้พัฒนา">
        <Icon name="mail" size={14} /> <span className="max-sm:hidden">FEEDBACK</span>
      </button>
      <button type="button" onClick={onSettings} title="ตั้งค่า" aria-label="ตั้งค่า" className="w-9 h-9 flex items-center justify-center hover:bg-white/[0.06]" style={{ color: 'var(--text-muted)' }}>
        <Icon name="mod" size={18} strokeWidth={1.4} />
      </button>
    </header>
  );
}

// ------------------------------------------------------------------------------------------------ map stage
function Stage({ camp, optic }: { camp: CampaignState | null; optic: OpticMode }) {
  const [failed, setFailed] = useState(false);
  const seed = camp?.seed ?? UNCHARTED_SEED;
  const city = useMemo(() => generateCity(seed), [seed]);
  const shown = useMemo(() => camp ?? uncharted(city), [camp, city]);
  if (failed) return <div className="absolute inset-0" style={{ background: 'url(/intro/shot5-last.jpg) center / cover', filter: 'grayscale(1) brightness(0.4)' }} />;
  return (
    <div className="absolute inset-0 transition-opacity duration-300" style={{ opacity: camp ? 1 : 0.45 }}>
      <CityMap3D preview city={city} camp={shown} sel={camp ? focusZone(city, camp) : null} optic={optic} onSelect={() => undefined} onFail={() => setFailed(true)} />
    </div>
  );
}

/** map pane: corner tag on top, headline + actions at the bottom (same layout as the tacpad's map tab) */
function Pane({ into, tag, note, children }: { into: HTMLElement | null; tag: string; note: string; children: ReactNode }) {
  if (!into) return null;
  return createPortal(
    <>
      <div className="absolute left-3 sm:left-4 top-3 pointer-events-none">
        <div className="tp-label flex items-center gap-1.5" style={{ color: 'var(--text-main)' }}>
          <span className="inline-block w-1.5 h-1.5 rounded-full tacpad-pulse" style={{ background: RED }} /> {tag}
        </div>
        <div className="font-mono text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>
          {note}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 pt-16" style={{ background: 'linear-gradient(0deg, rgba(5,6,6,0.94) 30%, rgba(5,6,6,0) 100%)' }}>
        {children}
      </div>
    </>,
    into,
  );
}

const mapNote = (camp: CampaignState | null) => (camp ? `OPERATION RECLAIM · HELD ${camp.zones.filter((z) => z.status !== 'enemy').length}/${camp.zones.length}` : 'NO CAMPAIGN DATA');

// ------------------------------------------------------------------------------------------------ slots
function SlotsScreen({
  keys,
  slots,
  picked,
  setPicked,
  refresh,
  onPlay,
  pane,
}: {
  keys: boolean;
  slots: SlotSummary[];
  picked: number;
  setPicked: (n: number) => void;
  refresh: () => void;
  onPlay: () => void;
  pane: HTMLElement | null;
}) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<null | 'rename' | 'delete'>(null);
  const [text, setText] = useState('');
  const s = slots[picked - 1];
  const camp = s.campaign;

  const pick = (n: number) => {
    setPicked(n);
    setEditing(null);
  };
  const play = async () => {
    if (busy) return;
    if (s.active) return onPlay();
    setBusy(true);
    await switchSlot(s.n); // reloads straight into that slot's menu
    setBusy(false); // still here: the switch could not be written
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!keys) return;
      if (editing && e.key === 'Escape') return setEditing(null);
      if (e.target instanceof HTMLInputElement) return;
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (step) {
        e.preventDefault();
        pick(((picked - 1 + step + slots.length) % slots.length) + 1);
      } else if (['1', '2', '3'].includes(e.key)) pick(Number(e.key));
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) void play();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <>
      <nav className="shrink-0 lg:w-[380px] border-b lg:border-b-0 lg:border-r flex flex-col lg:overflow-y-auto aaa-scroll" style={HAIR} aria-label="Save slots">
        <ListHead icon="storage" title="Save slots · เลือกเซฟ" right={`${slots.filter((x) => !x.empty).length}/${slots.length}`} />
        {slots.map((x, i) => (
          <button
            key={x.n}
            type="button"
            onClick={() => pick(x.n)}
            onDoubleClick={() => void play()}
            aria-pressed={x.n === picked}
            className="relative isolate tp-reveal text-left px-4 py-4 border-b flex gap-4 hover:bg-white/[0.04]"
            style={{ ...HAIR, ['--i' as string]: i }}
          >
            {x.n === picked && <GlideMark />}
            <span className="tp-num text-[46px] w-9 shrink-0" style={{ color: x.n === picked ? AMBER : 'var(--text-dim)' }}>
              {x.n}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="text-[15px] truncate" style={{ fontWeight: 500 }}>
                  {x.name}
                </span>
                {x.active && (
                  <span className="shrink-0 font-mono text-[9px] tracking-[0.12em] px-1.5 py-0.5 border" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                    ล่าสุด
                  </span>
                )}
              </span>
              <span className="block text-[12px] mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
                {x.campaign
                  ? `${x.campaign.rank} · ยึดแล้ว ${x.campaign.held}/${x.campaign.total} เขต · เทิร์น ${pad(x.campaign.turn)}`
                  : x.empty
                    ? 'ช่องว่าง'
                    : 'ยังไม่เริ่มแคมเปญ'}
              </span>
              {!x.empty && (
                <span className="block font-mono text-[10px] mt-1" style={{ color: 'var(--text-dim)' }}>
                  {ago(x.lastPlayed)}
                </span>
              )}
              <span className="flex gap-[3px] mt-2.5" aria-hidden>
                {Array.from({ length: x.campaign?.total ?? 9 }, (_, k) => (
                  <i key={k} className="h-[3px] flex-1" style={{ background: k < (x.campaign?.held ?? 0) ? 'var(--text-main)' : 'var(--border-hair)' }} />
                ))}
              </span>
            </span>
          </button>
        ))}
        <p className="px-4 py-3 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          แต่ละ slot คือการเล่นคนละเส้นทาง มีเมือง ทีม และอัปเกรดของตัวเอง
        </p>
      </nav>

      <Pane into={pane} tag={camp ? 'Tacmap · slot ' + s.n : 'No signal'} note={mapNote(slotShown(s))}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-[560px]">
            <div className="font-mono text-[10px] tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
              SLOT {pad(s.n)}
            </div>
            <div className="tp-display text-[34px] sm:text-[42px] !leading-[1.5] !tracking-normal truncate">{s.name}</div>
            <div className="text-[12.5px] flex flex-wrap gap-x-4 gap-y-1" style={{ color: 'var(--text-muted)' }}>
              {camp ? (
                <>
                  <span style={{ color: 'var(--text-main)' }}>{camp.won ? 'ยึดเมืองคืนแล้ว' : camp.inOp ? `กำลังรบที่ ${camp.inOp}` : `ผู้บัญชาการ ${camp.rankTh}`}</span>
                  {camp.squad.length > 0 && <span>ทีม: {camp.squad.map((c) => c.split(' ')[0]).join(' · ')}</span>}
                </>
              ) : (
                <span>{s.empty ? 'ช่องว่าง · เริ่มแคมเปญใหม่ได้เลย' : 'ยังไม่เริ่มแคมเปญใน slot นี้'}</span>
              )}
              {s.bestWave > 0 && <span>Endless สูงสุดวันที่ {s.bestWave}</span>}
            </div>
          </div>

          {editing ? (
            <form
              className="flex flex-wrap items-center gap-2 max-w-[460px]"
              onSubmit={async (e) => {
                e.preventDefault();
                if (editing === 'rename') renameActiveSlot(text);
                else if (text.trim().toUpperCase() === 'DELETE') await deleteSlot(s.n);
                else return;
                setEditing(null);
                refresh();
              }}
            >
              {editing === 'delete' && (
                <span className="w-full text-[12px] leading-relaxed" style={{ color: RED }}>
                  ลบทุกอย่างใน slot {s.n} (แคมเปญ ทีม อัปเกรด Vault) กู้คืนไม่ได้ · พิมพ์ DELETE เพื่อยืนยัน
                </span>
              )}
              <input
                autoFocus
                aria-label={editing === 'delete' ? 'พิมพ์ DELETE เพื่อยืนยัน' : 'ชื่อ slot'}
                value={text}
                maxLength={24}
                onChange={(e) => setText(e.target.value)}
                className="w-48 border px-3 py-2 text-[13px]"
                style={{ background: 'rgba(5,6,6,0.8)', borderColor: editing === 'delete' ? RED : 'var(--border-strong)' }}
              />
              <button className="tp-chip !py-2.5 !px-4 disabled:opacity-40" disabled={editing === 'delete' && text.trim().toUpperCase() !== 'DELETE'} style={editing === 'delete' ? { color: RED, borderColor: RED } : undefined}>
                {editing === 'delete' ? 'ลบถาวร' : 'บันทึกชื่อ'}
              </button>
              <button type="button" className="tp-chip !py-2.5 !px-4" onClick={() => setEditing(null)}>
                ยกเลิก
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {!s.empty && (
                <button type="button" className="tp-chip !py-2.5 !px-4" style={{ color: RED }} onClick={() => (setText(''), setEditing('delete'))}>
                  ลบ
                </button>
              )}
              {s.active && (
                <button type="button" className="tp-chip !py-2.5 !px-4" onClick={() => (setText(s.name), setEditing('rename'))}>
                  ตั้งชื่อ
                </button>
              )}
              <button type="button" disabled={busy} className="aaa-btn-amber px-6 py-2.5 text-[13px] tracking-[0.06em] disabled:opacity-50" onClick={() => void play()}>
                {busy ? 'กำลังโหลด…' : s.empty ? 'เริ่มที่ slot นี้ ▶' : 'เล่น slot นี้ ▶'}
              </button>
            </div>
          )}
        </div>
      </Pane>
    </>
  );
}
const slotShown = (s: SlotSummary) => (s.active ? getCampaign() : slotCampaign(s.n));

// ------------------------------------------------------------------------------------------------ main menu
function HubScreen({
  slot,
  camp,
  setView,
  openOverlay,
  onIntro,
  onStartMission0,
  pane,
}: {
  slot: SlotSummary;
  camp: CampaignState | null;
  setView: (v: 'base-campaign' | 'base-endless') => void;
  openOverlay: (o: MenuOverlay) => void;
  onIntro: () => void;
  onStartMission0: (() => void) | null;
  pane: HTMLElement | null;
}) {
  const endlessOpen = campaignCompleted() || import.meta.env.DEV;
  const held = camp ? camp.zones.filter((z) => z.status !== 'enemy').length : 0;
  const campaignLine = !camp ? 'เริ่มยึดเมืองคืน' : camp.won ? 'ยึดเมืองคืนแล้ว · กลับเข้าฐาน' : camp.active ? `กำลังรบที่ ${camp.active.op.name}` : 'กลับเข้าฐาน FOB';
  const campaign = () => (onStartMission0 && (!camp || !camp.mission0Done) ? onStartMission0() : setView('base-campaign'));

  const main: { id: string; icon: IconName; title: string; th: string; meta?: string; locked?: boolean; act: () => void }[] = [
    { id: 'campaign', icon: 'fob', title: 'Campaign', th: campaignLine, meta: camp ? `${held}/${camp.zones.length}` : 'NEW', act: campaign },
    {
      id: 'endless',
      icon: endlessOpen ? 'wave' : 'lock',
      title: 'Endless',
      th: !endlessOpen ? 'ปลดล็อกเมื่อจบแคมเปญ' : campaignCompleted() ? 'ตั้งรับไม่สิ้นสุด' : 'ตั้งรับไม่สิ้นสุด · DEV UNLOCK',
      meta: endlessOpen ? `DAY ${pad(getMeta().bestWave)}` : undefined,
      locked: !endlessOpen,
      act: () => setView('base-endless'),
    },
  ];
  const rest: { id: string; icon: IconName; title: string; th: string; act: () => void }[] = [
    { id: 'intel', icon: 'codex', title: 'Infected index', th: 'ข้อมูลซอมบี้ · จุดอ่อน', act: () => openOverlay('intel') },
    { id: 'tutorial', icon: 'doctrine', title: 'How to play', th: 'วิธีเล่น · 10 บท', act: () => openOverlay('tutorial') },
    { id: 'intro', icon: 'signal', title: 'Intro', th: 'ดูอินโทรอีกครั้ง', act: onIntro },
    { id: 'settings', icon: 'mod', title: 'Settings', th: 'เซ็นเซอร์ · ภาพ · เสียง', act: () => openOverlay('settings') },
  ];

  return (
    <>
      <nav className="shrink-0 lg:w-[380px] border-b lg:border-b-0 lg:border-r flex flex-col lg:overflow-y-auto aaa-scroll" style={HAIR} aria-label="Main menu">
        {main.map((m, i) => (
          <button
            key={m.id}
            type="button"
            disabled={m.locked}
            onClick={m.act}
            className="tp-reveal text-left px-4 py-5 border-b flex items-center gap-4 enabled:hover:bg-white/[0.04] disabled:cursor-not-allowed"
            style={{ ...HAIR, ...rowOn(m.id === 'campaign'), ['--i' as string]: i }}
          >
            <Icon name={m.icon} size={26} strokeWidth={1.3} color={m.id === 'campaign' ? AMBER : 'var(--text-muted)'} />
            <span className="min-w-0 flex-1" style={m.locked ? { color: 'var(--text-muted)' } : undefined}>
              <span className="tp-display block text-[32px] !leading-[1.1]">{m.title}</span>
              <span className="block text-[12px] mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
                {m.th}
              </span>
            </span>
            {m.meta && <span className="tp-num text-[20px]">{m.meta}</span>}
          </button>
        ))}
        {rest.map((m, i) => (
          <button key={m.id} type="button" onClick={m.act} className="tp-reveal text-left px-4 py-3 border-b flex items-center gap-4 hover:bg-white/[0.04]" style={{ ...HAIR, ['--i' as string]: i + 2 }}>
            <span className="w-[26px] flex justify-center">
              <Icon name={m.icon} size={18} strokeWidth={1.4} color="var(--text-muted)" />
            </span>
            <span className="text-[14px] flex-1" style={{ fontWeight: 500 }}>
              {m.title}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {m.th}
            </span>
          </button>
        ))}
      </nav>

      <Pane into={pane} tag={camp ? 'Tacmap · live' : 'No signal'} note={mapNote(camp)}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-[560px]">
            <div className="tp-display text-[34px] sm:text-[42px] !leading-[1.5] !tracking-normal truncate">{slot.name}</div>
            <div className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {campaignLine}
            </div>
          </div>
          <button type="button" className="aaa-btn-amber px-6 py-2.5 text-[13px] tracking-[0.06em]" onClick={campaign}>
            {camp ? 'เล่นแคมเปญต่อ ▶' : 'เริ่มแคมเปญ ▶'}
          </button>
        </div>
      </Pane>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ bits
const rowOn = (on: boolean) => (on ? { background: 'var(--signal-amber-bg)', boxShadow: `inset 2px 0 0 ${AMBER}` } : {});

function ListHead({ icon, title, right }: { icon: IconName; title: string; right: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b" style={HAIR}>
      <span className="tp-label flex items-center gap-1.5" style={{ color: 'var(--text-main)' }}>
        <Icon name={icon} size={12} color={AMBER} /> {title}
      </span>
      <span className="font-mono text-[10px] tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
        {right}
      </span>
    </div>
  );
}

function MenuReadouts({ slot, camp }: { slot: SlotSummary; camp: CampaignState | null }) {
  const r = camp ? rankIndex(camp.xp) : 0;
  const rank = COMMANDER_RANKS[r];
  const next = COMMANDER_RANKS[r + 1];
  const pct = camp && next ? Math.max(0, Math.min(1, (camp.xp - rank.xp) / (next.xp - rank.xp))) : camp ? 1 : 0;
  const cells: { label: string; v: string; accent?: string }[] = [
    { label: 'Districts', v: slot.campaign ? `${slot.campaign.held}/${slot.campaign.total}` : '—' },
    { label: 'Turn', v: camp ? pad(camp.turn) : '—' },
    { label: 'Best day', v: slot.bestWave ? pad(slot.bestWave) : '—' },
    { label: 'Medals', v: pad(slot.medals), accent: AMBER },
  ];
  return (
    <footer className="shrink-0 border-t flex flex-wrap items-stretch" style={HAIR}>
      {cells.map((c) => (
        <div key={c.label} className="px-3 sm:px-4 py-2 border-r min-w-[84px]" style={HAIR}>
          <div className="tp-num text-[20px] leading-none" style={c.accent ? { color: c.accent } : undefined}>
            {c.v}
          </div>
          <div className="tp-label mt-1">{c.label}</div>
        </div>
      ))}
      {camp && (
        <div className="flex-1 min-w-[220px] px-3 sm:px-4 py-2 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.1em]">
            <span style={{ color: 'var(--text-main)' }}>
              {rank.code} · {rank.th}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>{next ? `${camp.xp}/${next.xp} XP → ${next.code}` : 'MAX RANK'}</span>
          </div>
          <div className="tp-bar mt-1.5">
            <i style={{ width: `${pct * 100}%`, background: AMBER }} />
          </div>
        </div>
      )}
    </footer>
  );
}
