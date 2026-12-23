import { useEffect, useState, type ReactNode } from 'react';
import { SettingsList } from './Settings';
import { GameEngine, type SaveSummary } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { getMeta } from '../game/meta';
import { COMMANDER_RANKS, campaignCompleted, getCampaign, rankIndex } from '../game/campaign';
import { CommandUpgrades } from './CommandUpgrades';
import { AccountBar } from './AccountScreens';
import { VERSION_LABEL } from '../version';
import { TutorialModal } from './Tutorial';
import { ZombieIndex } from './ZombieIndex';
import { SaveSlots } from './SaveSlots';
import { activeSlot, slotSummary } from '../game/slots';
import type { IconName } from '../art/uiIcons';
import { AMBER, HAIR, RED, TacAlt, TacBar, TacEmpty, TacFrame, TacGo, TacHead, TacRail, TacRes, TacTile, type RailItem } from './Tac';

/**
 * Pause menu (and the old title menu) on the tacpad: pictogram rail, one page, one amber button.
 * Entries that are a plain action (resume, how to play, main menu…) act on the first press.
 */
type Mode = 'title' | 'pause';
type Sec = 'slots' | 'continue' | 'resume' | 'save' | 'campaign' | 'intro' | 'new' | 'load' | 'tutorial' | 'intel' | 'settings' | 'mainmenu';

function fmtAgo(ts: number) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'เมื่อสักครู่';
  if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.ที่แล้ว`;
  return new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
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

  type Item = RailItem<Sec> & { act?: () => void };
  const item = (id: Sec, icon: IconName, th: string, en: string, more: Partial<Item> = {}): Item => ({ id, icon, th, en, ...more });
  const sections: Item[] = [
    ...(paused ? [] : [item('slots', 'storage', 'ช่องเซฟ', slotNow.name, { badge: slotNow.n })]),
    paused
      ? item('resume', 'play', 'เล่นต่อ', 'Resume', { act: onResume })
      : item('continue', 'play', 'เล่นต่อ', 'Continue', { badge: latest ? pad(latest.wave) : undefined, disabled: !latest }),
    ...(paused ? [item('save', 'save', 'บันทึกเกม', 'Save')] : []),
    // campaign ops are left from the pause menu only through the city map
    ...(paused && snap.campaign ? [] : [item('campaign', 'map', 'แคมเปญยึดเมือง', 'Campaign', { badge: camp ? `${campHeld}/9` : undefined, act: paused ? undefined : onCampaign })]),
    // Endless unlocks after the story campaign is won (dev builds keep it open for testing)
    item('new', endlessOpen ? 'wave' : 'lock', 'โหมดไม่สิ้นสุด', endlessOpen ? 'New endless run' : 'จบแคมเปญก่อน', { disabled: !endlessOpen }),
    item('load', 'load', 'โหลดเซฟ', 'Load', { badge: slots.length || undefined, disabled: !slots.length }),
    item('tutorial', 'book', 'วิธีเล่น', 'How to play', { act: () => setShowTutorial(true) }),
    ...(paused ? [] : [item('intro', 'film', 'ดูอินโทร', 'Intro', { act: onIntro })]),
    item('intel', 'acid', 'ข้อมูลผู้ติดเชื้อ', 'Infected index', { act: () => setShowIntel(true) }),
    item('settings', 'settings', 'ตั้งค่า', 'Settings'),
    ...(paused ? [item('mainmenu', 'exit', 'ออกหน้าหลัก', 'Main menu')] : []),
  ];
  const firstOk = sections.find((s) => !s.disabled && s.id !== 'slots')?.id ?? 'new';
  const [sel, setSel] = useState<Sec>(firstOk);
  const cur = sections.find((s) => s.id === sel) ?? sections[0];
  const pick = (id: Sec) => {
    const act = sections.find((s) => s.id === id)?.act;
    if (act) return act(); // opens or leaves at once, no page in between
    setConfirmNew(false);
    setSel(id);
  };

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
    <TacFrame size="lg" z={80} label={paused ? 'หยุดเกม' : 'เมนูหลัก'}>
      <TacBar back={paused ? 'เล่นต่อ' : undefined} onBack={paused ? onResume : undefined} title={paused ? 'Paused' : 'Main menu'} sub={paused ? 'หยุดเกมอยู่' : slotNow.name}>
        <div className="flex items-center gap-4">
          <TacRes icon="doctrine" value={meta.medals} label="เหรียญ" amber />
          <TacRes icon="wave" value={paused ? engine.dayLabel(snap.wave) : pad(latest?.wave ?? 0)} label="วันที่" />
        </div>
      </TacBar>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row short:flex-row lg:h-[min(620px,78dvh)] lg:flex-none">
        <TacRail items={sections} value={sel} onPick={pick} label="เมนู" wide />
        <main key={cur.id} className="flex-1 min-w-0 min-h-0 overflow-y-auto aaa-scroll px-4 sm:px-6 py-5 short:py-3 tp-fade">
          {cur.id === 'resume' && (
            <>
              <TacHead title={`วันที่ ${engine.dayLabel(snap.wave)}`} note="เกมหยุดอยู่ กลับไปเล่นต่อได้เลย" />
              <Facts squad={snap.operators.length} fob={snap.baseHp / Math.max(1, snap.baseMaxHp)} kills={snap.kills} />
              <TacGo icon="play" onClick={onResume} className="mt-6 w-full sm:w-[280px]">
                เล่นต่อ
              </TacGo>
            </>
          )}

          {cur.id === 'continue' &&
            (latest ? (
              <>
                <TacHead title={`วันที่ ${pad(latest.wave)}`} note={`${latest.slot === 'auto' ? 'เซฟอัตโนมัติ' : 'เซฟเอง'} · ${fmtAgo(latest.savedAt)}`} />
                <Facts squad={latest.squad} fob={latest.baseHp / Math.max(1, latest.baseMaxHp)} kills={latest.kills} />
                <TacGo icon="play" onClick={() => engine.loadGame(latest.slot) && onLoaded()} className="mt-6 w-full sm:w-[280px]">
                  เล่นต่อ
                </TacGo>
              </>
            ) : (
              <TacEmpty icon="load">ยังไม่มีเซฟ</TacEmpty>
            ))}

          {cur.id === 'campaign' && (
            <>
              <TacHead title="แคมเปญยึดเมือง" note="ยึดเมืองคืนทีละเขต แล้วบุกรังใหญ่กลางเมือง" />
              {camp && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4">
                  <TacTile icon="xp" big={COMMANDER_RANKS[rankIndex(camp.xp)].code} label="ยศ" />
                  <TacTile icon="map" big={`${campHeld}/9`} label="เขตที่ยึดได้" />
                  <TacTile icon="wave" big={camp.turn} label="ตาที่" />
                </div>
              )}
              {camp?.active && (
                <p className="text-[13px] mt-4" style={{ color: AMBER }}>
                  มีภารกิจค้างที่ {camp.active.op.name}
                </p>
              )}
              <TacGo icon="map" onClick={onCampaign} className="mt-6 w-full sm:w-[280px]">
                {camp ? 'เปิดแผนที่เมือง' : 'เริ่มแคมเปญ'}
              </TacGo>
            </>
          )}

          {cur.id === 'save' && (
            <>
              <TacHead title="บันทึกเกม" note={canSave ? 'บันทึกทับเซฟเดิม แล้วส่งเข้าบัญชีให้เอง' : 'บันทึกได้ตอนช่วงพักระหว่างวัน'} />
              {manual ? <SaveRow s={manual} /> : <TacEmpty icon="save">ยังไม่เคยบันทึกเอง</TacEmpty>}
              <TacGo
                icon="save"
                disabled={!canSave}
                onClick={() => {
                  engine.saveGame('manual');
                  refresh();
                }}
                className="mt-6 w-full sm:w-[280px]"
              >
                บันทึกตอนนี้
              </TacGo>
            </>
          )}

          {cur.id === 'new' && (
            <>
              <TacHead title="โหมดไม่สิ้นสุด" note="ป้องกันฐานให้ได้นานที่สุด เริ่มด้วยปืนพก" />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4">
                <TacTile icon="squad" big={3 + (meta.levels?.extra_operator ? 1 : 0)} label="ทหารเริ่มต้น" />
                <TacTile icon="salvage" big={220} label="Salvage" color={AMBER} />
                <TacTile icon="wave" big={pad(meta.bestWave)} label="วันสูงสุดที่เคยถึง" />
              </div>
              {confirmNew && (
                <p className="tac-drop text-[13.5px] mt-5" style={{ color: RED }}>
                  ความคืบหน้าหลังเซฟล่าสุดจะหายไป กดอีกครั้งเพื่อยืนยัน
                </p>
              )}
              <TacGo icon="wave" onClick={startNew} className="mt-6 w-full sm:w-[280px]">
                {confirmNew ? 'ยืนยัน เริ่มใหม่' : 'เริ่มเกมใหม่'}
              </TacGo>
            </>
          )}

          {cur.id === 'load' && (
            <>
              <TacHead title="โหลดเซฟ" />
              {slots.length === 0 && <TacEmpty icon="load">ไม่มีเซฟ</TacEmpty>}
              <div className="flex flex-col gap-2">
                {slots.map((s) => (
                  <SaveRow key={s.slot} s={s}>
                    <TacAlt
                      icon="dismantle"
                      color={RED}
                      onClick={() => {
                        GameEngine.deleteSave(s.slot);
                        refresh();
                      }}
                    >
                      ลบ
                    </TacAlt>
                    <TacAlt icon="load" color={AMBER} onClick={() => engine.loadGame(s.slot) && onLoaded()}>
                      โหลด
                    </TacAlt>
                  </SaveRow>
                ))}
              </div>
            </>
          )}

          {cur.id === 'slots' && (
            <>
              <TacHead title="ช่องเซฟ" note="1 ช่องคือ 1 เส้นทางการเล่น" />
              <SaveSlots />
            </>
          )}

          {cur.id === 'settings' && (
            <>
              <TacHead title="ตั้งค่า" />
              <SettingsList snap={snap} engine={engine} />
            </>
          )}

          {cur.id === 'mainmenu' && (
            <>
              <TacHead title="ออกหน้าหลัก" note="กลับมาเล่นต่อได้จากเซฟล่าสุด" />
              {latest && <SaveRow s={latest} />}
              <TacGo icon="exit" onClick={onMainMenu} className="mt-6 w-full sm:w-[280px]">
                ออกหน้าหลัก
              </TacGo>
            </>
          )}
        </main>
      </div>
      <footer className="short:hidden shrink-0 px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11.5px]" style={{ ...HAIR, color: 'var(--text-dim)' }}>
        <AccountBar />
        <span>เซฟให้เองทุกครั้งที่จบวัน · {VERSION_LABEL}</span>
      </footer>
    </TacFrame>
  );
}

function Facts({ squad, fob, kills }: { squad: number; fob: number; kills: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4">
      <TacTile icon="squad" big={squad} label="ทหารในทีม" />
      <TacTile icon="fob" big={`${Math.round(fob * 100)}%`} label="สภาพฐาน" color={fob < 0.4 ? RED : undefined} />
      <TacTile icon="kills" big={kills} label="กำจัดได้" />
    </div>
  );
}

function SaveRow({ s, children }: { s: SaveSummary; children?: ReactNode }) {
  return (
    <div className="tac-left border px-3 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2" style={HAIR}>
      <span className="tp-num text-[32px] leading-none w-12">{pad(s.wave)}</span>
      <span className="flex-1 min-w-[160px] leading-tight">
        <span className="block text-[14px]">
          {s.slot === 'auto' ? 'เซฟอัตโนมัติ' : 'เซฟเอง'} · {fmtAgo(s.savedAt)}
        </span>
        <span className="block text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
          ทหาร {s.squad} นาย · กำจัด {s.kills} · ฐาน {Math.round((s.baseHp / Math.max(1, s.baseMaxHp)) * 100)}%
        </span>
      </span>
      <span className="flex gap-1.5">{children}</span>
    </div>
  );
}
