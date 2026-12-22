import { useEffect, useState, type ReactNode } from 'react';
import { DisplaySettings } from './DisplaySettings';
import { VolumeSliders } from './VolumeSliders';
import { GameEngine, type SaveSummary } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { getMeta } from '../game/meta';
import { COMMANDER_RANKS, campaignCompleted, getCampaign, rankIndex } from '../game/campaign';
import { IS_TOUCH } from '../game/device';
import { CommandUpgrades } from './CommandUpgrades';
import { AccountBar } from './AccountScreens';
import { VERSION_LABEL } from '../version';
import { TutorialModal } from './Tutorial';
import { ZombieIndex } from './ZombieIndex';
import { SaveSlots } from './SaveSlots';
import { activeSlot, slotSummary } from '../game/slots';
import { Icon } from '../art/uiIcons';

/**
 * Main menu / pause menu — same technical-poster frame as the armory:
 *   header   : T9 title block + big numerals (wave / intel / vault / best)
 *   left rail: numbered sections with a live count (hover = preview, click = act)
 *   stage    : the selected section's detail sheet and its primary action
 * The live FLIR feed keeps running behind the translucent frame.
 */
type Mode = 'title' | 'pause';
type Sec = 'slots' | 'continue' | 'resume' | 'save' | 'campaign' | 'intro' | 'new' | 'load' | 'tutorial' | 'intel' | 'settings' | 'mainmenu';

function fmtAgo(ts: number) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'JUST NOW';
  if (s < 3600) return `${Math.floor(s / 60)} MIN AGO`;
  if (s < 86400) return `${Math.floor(s / 3600)} H AGO`;
  return new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
}
const pad = (n: number | string) => String(n).padStart(2, '0');

export function MainMenu({
  mode,
  snap,
  engine,
  onResume,
  onNewGame,
  onLoaded,
  onMainMenu,
  onCampaign,
  onIntro,
  openUpgrades,
}: {
  onCampaign: () => void;
  onIntro: () => void;
  openUpgrades?: boolean;
  mode: Mode;
  snap: UISnapshot;
  engine: GameEngine;
  onResume: () => void;
  onNewGame: () => void;
  onLoaded: () => void;
  onMainMenu: () => void;
}) {
  const [auto, setAuto] = useState<SaveSummary | null>(() => GameEngine.readSave('auto'));
  const [manual, setManual] = useState<SaveSummary | null>(() => GameEngine.readSave('manual'));
  const [confirmNew, setConfirmNew] = useState(false);
  const [showUpgrades, setShowUpgrades] = useState(openUpgrades ?? false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showIntel, setShowIntel] = useState(false);
  const refresh = () => {
    setAuto(GameEngine.readSave('auto'));
    setManual(GameEngine.readSave('manual'));
  };
  useEffect(refresh, [mode]);
  const latest = auto && manual ? (auto.savedAt >= manual.savedAt ? auto : manual) : auto ?? manual;
  const meta = getMeta();
  const paused = mode === 'pause';
  const canSave = engine.canSave();
  const slots = [auto, manual].filter(Boolean) as SaveSummary[];
  const camp = getCampaign();
  const campHeld = camp ? camp.zones.filter((z) => z.status !== 'enemy').length : 0;
  const endlessOpen = campaignCompleted() || import.meta.env.DEV;
  const slotNow = slotSummary(activeSlot());

  const sections: { id: Sec; label: string; th: string; count: ReactNode; disabled?: boolean; act?: () => void }[] = [
    ...(paused ? [] : [{ id: 'slots' as Sec, label: 'Save slots', th: slotNow.name, count: `S${slotNow.n}` }]),
    paused
      ? { id: 'resume', label: 'Resume', th: 'กลับสู่ภารกิจ', count: engine.dayLabel(snap.wave), act: onResume }
      : {
          id: 'continue',
          label: 'Continue operation',
          th: 'เล่นต่อจากเซฟล่าสุด',
          count: latest ? pad(latest.wave) : '—',
          disabled: !latest,
          act: () => latest && engine.loadGame(latest.slot) && onLoaded(),
        },
    ...(paused ? [{ id: 'save' as Sec, label: 'Save operation', th: 'บันทึกช่อง Manual', count: canSave ? 'OK' : '—', disabled: !canSave }] : []),
    // campaign ops are left from the pause menu only through the city map
    ...(paused && snap.campaign
      ? []
      : [{ id: 'campaign' as Sec, label: 'Campaign · Reclaim', th: 'แคมเปญยึดเมืองคืน', count: camp ? `${campHeld}/9` : '+', act: onCampaign }]),
    // Endless unlocks after the story campaign is won (dev builds keep it open for testing)
    endlessOpen
      ? { id: 'new', label: 'Endless operation', th: import.meta.env.DEV && !campaignCompleted() ? 'โหมดตั้งรับไม่สิ้นสุด · DEV UNLOCK' : 'โหมดตั้งรับไม่สิ้นสุด', count: '+' }
      : { id: 'new', label: 'Endless operation', th: 'ปลดล็อกเมื่อจบแคมเปญ', count: <Icon name="lock" size={18} color="var(--text-dim)" />, disabled: true },
    { id: 'load', label: 'Load', th: 'โหลดเซฟ', count: pad(slots.length), disabled: !slots.length },
    { id: 'tutorial', label: 'How to play', th: 'วิธีเล่น · 10 บท', count: '?', act: () => setShowTutorial(true) },
    ...(paused ? [] : [{ id: 'intro' as Sec, label: 'Intro', th: 'ดูอินโทรเกมอีกครั้ง', count: '▶', act: onIntro }]),
    { id: 'intel', label: 'Infected index', th: 'ข้อมูลซอมบี้ · จุดอ่อน', count: '08', act: () => setShowIntel(true) },
    { id: 'settings', label: 'Settings', th: 'เซ็นเซอร์ · ภาพ · เสียง', count: snap.playerOptic.toUpperCase() },
    ...(paused ? [{ id: 'mainmenu' as Sec, label: 'Main menu', th: 'ออกสู่หน้าหลัก', count: '←', act: onMainMenu }] : []),
  ];
  const firstOk = sections.find((s) => !s.disabled && s.id !== 'slots')?.id ?? 'new';
  const [sel, setSel] = useState<Sec>(firstOk);
  const cur = sections.find((s) => s.id === sel) ?? sections[0];

  if (showUpgrades) return <CommandUpgrades optic={snap.optic} onBack={() => setShowUpgrades(false)} />;
  if (showTutorial) return <TutorialModal onClose={() => setShowTutorial(false)} />;
  if (showIntel) return <ZombieIndex optic={snap.optic} onClose={() => setShowIntel(false)} />;

  const startNew = () => {
    if ((latest || paused) && !confirmNew) {
      setConfirmNew(true);
      return;
    }
    setConfirmNew(false);
    onNewGame();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center lg:justify-start p-2 sm:p-4 lg:pl-10 select-none tp-fade" style={{ fontFamily: 'var(--font-ui)' }}>
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(90deg, rgba(4,4,4,0.92) 0%, rgba(4,4,4,0.82) 45%, rgba(4,4,4,0.45) 100%)' }}
      />
      <div
        className="relative w-full max-w-[1080px] h-[96dvh] lg:h-[min(760px,90vh)] flex flex-col overflow-hidden border"
        style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.86)', paddingLeft: 'env(safe-area-inset-left)' }}
      >
        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-end gap-4">
            <div className="tp-display text-[56px] menu-big">T9</div>
            <div className="pb-1.5">
              <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
                JSOC // ISR TASK FORCE · MQ-9 ISR-04
              </div>
              <div className="tp-head mt-1">Overwatch · thermal module</div>
              <div className="tp-label mt-0.5">ป้องกันฐาน FOB จากฝูงผู้ติดเชื้อผ่านกล้องโดรน</div>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <Stat label={paused ? 'Day' : 'Last day'} value={paused ? engine.dayLabel(snap.wave) : pad(latest?.wave ?? 0)} />
            <Stat label="Medals" value={pad(meta.medals)} />
            <Stat label="Vault" value={pad(meta.vault.length)} />
            <Stat label="Best" value={pad(meta.bestWave)} />
            {paused && (
              <button onClick={onResume} className="tp-chip mb-1">
                ESC · Resume
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
          {/* ── Left rail ─────────────────────────────────────────────────── */}
          <nav
            className="border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto lg:py-3 h-[74px] min-h-[74px] lg:h-auto lg:min-h-0"
            style={{ borderColor: 'var(--border-hair)' }}
          >
            {sections.map((s, i) => (
              <button
                key={s.id}
                data-on={sel === s.id}
                disabled={s.disabled}
                // iOS: a hover handler that changes the page makes Safari swallow the tap as a hover, so on
                // touch screens only the tap itself selects (Tawan: nothing could be tapped on iPad/iPhone)
                onMouseEnter={IS_TOUCH ? undefined : () => !s.disabled && setSel(s.id)}
                onFocus={IS_TOUCH ? undefined : () => !s.disabled && setSel(s.id)}
                onClick={() => {
                  setSel(s.id);
                  if (s.id !== 'new') setConfirmNew(false);
                  if (s.id === 'new') startNew();
                  else s.act?.();
                }}
                className="tp-tab tp-reveal shrink-0 !w-auto min-w-[170px] lg:!w-full lg:min-w-0 disabled:opacity-30"
                style={{ ['--i' as string]: i }}
              >
                <span className="flex flex-col">
                  <span className="text-[10px] tracking-[0.2em]" style={{ color: 'var(--text-dim)' }}>
                    {pad(i + 1)}
                  </span>
                  <span className="text-[14px] tracking-[0.04em]" style={{ fontWeight: 450 }}>
                    {s.label}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                    {s.th}
                  </span>
                </span>
                <span className="tp-num text-[20px]">{s.count}</span>
              </button>
            ))}
            <div className="hidden lg:block mt-auto px-4 pt-4 tp-label leading-relaxed">
              ESC = MENU · TAB = ARMORY
              <br />
              1/2/3 SENSOR · Q MORTAR · E A-10
            </div>
          </nav>

          {/* ── Stage ────────────────────────────────────────────────────── */}
          <main className="lg:overflow-y-auto px-4 sm:px-6 py-4 flex flex-col">
            <div className="flex items-end gap-3 mb-4">
              <span className="tp-display text-[40px]">{pad(sections.indexOf(cur) + 1)}</span>
              <div className="pb-1">
                <div className="tp-head">{cur.label}</div>
                <div className="tp-label">{cur.th}</div>
              </div>
            </div>
            <div className="tp-rule mb-4" />

            {(cur.id === 'continue' || cur.id === 'resume') && (
              <Sheet>
                {cur.id === 'resume' ? (
                  <SpecGrid
                    rows={[
                      ['Day', engine.dayLabel(snap.wave)],
                      ['Squad', pad(snap.operators.length)],
                      ['FOB', `${Math.round((snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100)}%`],
                      ['Kills', String(snap.kills)],
                    ]}
                  />
                ) : latest ? (
                  <SlotSheet s={latest} />
                ) : (
                  <Empty>ยังไม่มีเซฟ · เริ่ม NEW OPERATION</Empty>
                )}
                <Primary onClick={cur.act} disabled={cur.disabled}>
                  {cur.id === 'resume' ? 'RESUME OPERATION ▶' : 'CONTINUE ▶'}
                </Primary>
              </Sheet>
            )}

            {cur.id === 'campaign' && (
              <Sheet>
                {camp ? (
                  <SpecGrid
                    rows={[
                      ['Rank', COMMANDER_RANKS[rankIndex(camp.xp)].code],
                      ['Districts', `${campHeld}/9`],
                      ['Turn', pad(camp.turn)],
                      ['XP', String(camp.xp)],
                    ]}
                  />
                ) : null}
                <p className="text-[12px] leading-relaxed mt-3" style={{ color: 'var(--text-muted)' }}>
                  ยึดเมืองที่สุ่มขึ้นใหม่ทุกแคมเปญคืนทีละเขต ตั้ง FOB ป้องกันการตีกลับ ทำภารกิจย่อยในแต่ละเขต เลื่อนยศเพื่อปลดล็อกปืน ของแต่ง และทหาร แล้วบุกรังใหญ่กลางเมือง
                  {camp?.active ? ` · มีภารกิจค้างที่ ${camp.active.op.name}` : ''}
                </p>
                <Primary onClick={onCampaign}>{camp ? 'OPEN CITY MAP ▶' : 'START CAMPAIGN ▶'}</Primary>
              </Sheet>
            )}

            {cur.id === 'save' && (
              <Sheet>
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {canSave ? 'บันทึกลงช่อง MANUAL (ทับของเดิม) · เซฟจะซิงก์เข้าบัญชีอัตโนมัติ' : 'บันทึกได้เฉพาะช่วงพักระหว่างวัน (PREP)'}
                </p>
                {manual && <SlotSheet s={manual} />}
                <Primary
                  disabled={!canSave}
                  onClick={() => {
                    engine.saveGame('manual');
                    refresh();
                  }}
                >
                  SAVE TO MANUAL SLOT
                </Primary>
              </Sheet>
            )}

            {cur.id === 'new' && (
              <Sheet>
                <SpecGrid
                  rows={[
                    ['Loadout', 'SIDEARMS'],
                    ['Squad', pad(3 + (meta.levels?.extra_operator ? 1 : 0))],
                    ['Salvage', String(220)],
                    ['Corridor', '130 M'],
                  ]}
                />
                <p className="text-[12px] leading-relaxed mt-3" style={{ color: 'var(--text-muted)' }}>
                  ทีมออกปฏิบัติการด้วยปืนพกเท่านั้น · ซื้อไรเฟิลในคลังแสง หรือเก็บของแต่งจากซากผู้ติดเชื้อ
                  <br />
                  ของแต่งระดับสูงได้จากการ loot เท่านั้น (TACTICAL / SPEC-OPS / ELITE / PROTOTYPE)
                </p>
                {confirmNew && (
                  <div className="text-[11px] tracking-[0.08em] mt-3" style={{ color: 'var(--accent-crimson)' }}>
                    ความคืบหน้าหลังเซฟล่าสุดจะหายไป · กดอีกครั้งเพื่อยืนยัน
                  </div>
                )}
                <Primary onClick={startNew}>{confirmNew ? 'CONFIRM · NEW OPERATION ▶' : 'START NEW OPERATION ▶'}</Primary>
              </Sheet>
            )}

            {cur.id === 'load' && (
              <Sheet>
                {slots.length === 0 && <Empty>ไม่มีเซฟ</Empty>}
                <div className="tp-grid grid-cols-1">
                  {slots.map((s) => (
                    <div key={s.slot} className="tp-cell flex items-center gap-4">
                      <div className="tp-display text-[34px] w-14">{pad(s.wave)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] tracking-[0.06em]">{s.slot === 'auto' ? 'AUTOSAVE' : 'MANUAL SAVE'}</div>
                        <div className="tp-label mt-0.5">
                          {s.squad} OPS · {s.kills} KIA · FOB {Math.round((s.baseHp / Math.max(1, s.baseMaxHp)) * 100)}% · {fmtAgo(s.savedAt)}
                        </div>
                      </div>
                      <button className="tp-chip" onClick={() => engine.loadGame(s.slot) && onLoaded()}>
                        LOAD ▶
                      </button>
                      <button
                        className="tp-chip"
                        style={{ color: 'var(--text-muted)' }}
                        onClick={() => {
                          GameEngine.deleteSave(s.slot);
                          refresh();
                        }}
                      >
                        DELETE
                      </button>
                    </div>
                  ))}
                </div>
              </Sheet>
            )}

            {cur.id === 'slots' && (
              <Sheet>
                <SaveSlots />
              </Sheet>
            )}

            {cur.id === 'tutorial' && (
              <Sheet>
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  คู่มือภาคสนาม 10 บท: เป้าหมาย · กล้อง · ทีม · คลังแสง · ของแต่ง · การสนับสนุน · ยศ · ศัตรู · ภารกิจเสริม · เซฟ
                </p>
                <Primary onClick={() => setShowTutorial(true)}>OPEN FIELD MANUAL ▶</Primary>
              </Sheet>
            )}

            {cur.id === 'intel' && (
              <Sheet>
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  ซอมบี้ 8 ชนิด: ค่าพลัง พฤติกรรม และจุดอ่อนต่อปืนแต่ละประเภท กระสุน AP / หัวเปิด และระเบิด
                </p>
                <Primary onClick={() => setShowIntel(true)}>OPEN INFECTED INDEX ▶</Primary>
              </Sheet>
            )}

            {cur.id === 'settings' && (
              <Sheet>
                <div className="tp-grid grid-cols-1">
                  <Row label="Sensor" th="เซ็นเซอร์">
                    {(['whot', 'bhot'] as const).map((m) => (
                      <Chip key={m} on={snap.playerOptic === m} onClick={() => engine.setOptic(m)}>
                        {m.toUpperCase()}
                                              </Chip>
                    ))}
                  </Row>
                  <Row label="Render" th="คุณภาพภาพ">
                    {(['HIGH', 'LOW'] as const).map((q) => (
                      <Chip key={q} on={snap.quality === q} onClick={() => snap.quality !== q && engine.toggleQuality()}>
                        {q}
                      </Chip>
                    ))}
                  </Row>
                  <DisplaySettings variant="cell" />
                  <Row label="Audio" th="เสียง">
                    <Chip on={!snap.muted} onClick={() => snap.muted && engine.toggleMute()}>
                      ON
                    </Chip>
                    <Chip on={snap.muted} onClick={() => !snap.muted && engine.toggleMute()}>
                      OFF
                    </Chip>
                  </Row>
                  <VolumeSliders variant="cell" />
                </div>
              </Sheet>
            )}

            {cur.id === 'mainmenu' && (
              <Sheet>
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  ออกสู่หน้าหลัก · ความคืบหน้าหลังเซฟล่าสุดยังอยู่ในเกมนี้จนกว่าจะเริ่มใหม่
                </p>
                <Primary onClick={onMainMenu}>EXIT TO MAIN MENU</Primary>
              </Sheet>
            )}
          </main>
        </div>

        {/* ── Footer ───────────────────────────────────────────────────────── */}
        <div className="px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.16em]" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
          <AccountBar />
          <span>AUTOSAVE AFTER EVERY CLEARED DAY · {VERSION_LABEL.toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-right">
      <div className="tp-num text-[30px] leading-none">{value}</div>
      <div className="tp-label mt-1">{label}</div>
    </div>
  );
}
function Sheet({ children }: { children: ReactNode }) {
  return <div className="tp-reveal flex flex-col gap-2 max-w-[620px]">{children}</div>;
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="py-8 text-[12px] tracking-[0.1em]" style={{ color: 'var(--text-dim)' }}>
      {children}
    </div>
  );
}
function Primary({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="mt-4 self-start px-6 py-3 text-[12px] tracking-[0.22em] border transition-colors hover:bg-white hover:text-black disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-inherit"
      style={{ borderColor: 'var(--border-strong)' }}
    >
      {children}
    </button>
  );
}
function SpecGrid({ rows }: { rows: [string, string][] }) {
  return (
    <div className="tp-grid grid-cols-2 sm:grid-cols-4">
      {rows.map(([k, v]) => (
        <div key={k} className="tp-cell">
          <div className="tp-num leading-none truncate" style={{ fontSize: v.length > 5 ? 20 : 28 }}>
            {v}
          </div>
          <div className="tp-label mt-1.5">{k}</div>
        </div>
      ))}
    </div>
  );
}
function SlotSheet({ s }: { s: SaveSummary }) {
  return (
    <>
      <SpecGrid
        rows={[
          ['Day', pad(s.wave)],
          ['Squad', pad(s.squad)],
          ['FOB', `${Math.round((s.baseHp / Math.max(1, s.baseMaxHp)) * 100)}%`],
          ['KIA', String(s.kills)],
        ]}
      />
      <div className="tp-label mt-1">
        {s.slot === 'auto' ? 'AUTOSAVE' : 'MANUAL SAVE'} · {fmtAgo(s.savedAt)}
      </div>
    </>
  );
}
function Row({ label, th, children }: { label: string; th: string; children: ReactNode }) {
  return (
    <div className="tp-cell flex items-center gap-3 text-[12px] tracking-[0.12em]">
      <div className="w-28">
        <div>{label.toUpperCase()}</div>
        <div className="tp-label">{th}</div>
      </div>
      <div className="flex gap-1">{children}</div>
    </div>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} data-on={on} className="tp-chip">
      {children}
    </button>
  );
}
