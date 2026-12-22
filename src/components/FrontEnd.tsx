import { FobTacpad } from './FobTacpad';
import { DisplaySettings } from './DisplaySettings';
import { VolumeSliders } from './VolumeSliders';
import { useEffect, useState, type ReactNode } from 'react';
import { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { getMeta } from '../game/meta';
import { campaignCompleted, getCampaign } from '../game/campaign';
import { markSeen, type StoryScene } from '../game/story';
import { activeSlot, slotSummary } from '../game/slots';
import { CommsInbox } from './CommsInbox';
import { StorySceneOverlay } from './StoryScene';
import { Icon, type IconName } from '../art/uiIcons';
import { SaveSlots } from './SaveSlots';
import { CommandUpgrades } from './CommandUpgrades';
import { TutorialModal } from './Tutorial';
import { ZombieIndex } from './ZombieIndex';
import { AccountBar } from './AccountScreens';
import { VERSION_LABEL } from '../version';

/**
 * Front end — its own full screens, never drawn over the battlefield (Tawan, 2026-12-17):
 *   SLOTS : pick one of the 3 save slots
 *   HUB   : Campaign / Endless (locked until the campaign is won) / Intel / How to play / Intro / Settings
 *   BASE  : the FOB TACPAD (FobTacpad.tsx), the hero's tactical tablet; you always pass through here before a fight.
 *           Map tab = live city preview → full tacmap (campaign) or the holdout sector → deploy (endless);
 *           mail is an icon with an unread badge, missions are listed in TASKING, other rooms open their screens.
 * The structure follows the classic "base between missions" loop; all art, names and layout are THERMAL's own.
 */
export type FrontView = 'slots' | 'hub' | 'base-campaign' | 'base-endless';

const pad = (n: number | string) => String(n).padStart(2, '0');

export function FrontEnd({
  view,
  setView,
  snap,
  engine,
  worldReady,
  onCampaignMap,
  onStartMission0,
  onContinueEndless,
  onNewEndless,
  onIntro,
}: {
  view: FrontView;
  setView: (v: FrontView) => void;
  snap: UISnapshot;
  engine: GameEngine;
  worldReady: boolean;
  onCampaignMap: (zoneId?: number) => void;
  onStartMission0: () => void;
  onContinueEndless: (slot: 'auto' | 'manual') => void;
  onNewEndless: () => void;
  onIntro: () => void;
}) {
  const [overlay, setOverlay] = useState<null | 'upgrades' | 'tutorial' | 'intel' | 'comms' | 'settings'>(null);
  const [activeStory, setActiveStory] = useState<StoryScene | null>(null);
  const [storyTick, setStoryTick] = useState(0);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (activeStory) return;
      if (e.key !== 'Escape') return;
      if (overlay) setOverlay(null);
      else if (view === 'base-campaign' || view === 'base-endless') setView('hub');
      else if (view === 'hub') setView('slots');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [activeStory, overlay, view, setView]);

  const finishStory = (scene: StoryScene) => {
    markSeen(scene.id);
    setActiveStory(null);
    setStoryTick((t) => t + 1);
  };

  if (overlay === 'upgrades') return <CommandUpgrades optic={snap.optic} onBack={() => setOverlay(null)} />;
  if (overlay === 'tutorial') return <TutorialModal onClose={() => setOverlay(null)} />;
  if (overlay === 'intel') return <ZombieIndex optic={snap.optic} onClose={() => setOverlay(null)} />;
  if (overlay === 'comms') {
    return (
      <>
        <CommsInbox
          onClose={() => {
            setOverlay(null);
            setStoryTick((t) => t + 1);
          }}
          onPlayScene={(s) => setActiveStory(s)}
        />
        {activeStory && <StorySceneOverlay scene={activeStory} onDone={() => finishStory(activeStory)} />}
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-[80] select-none tp-fade overflow-hidden" style={{ fontFamily: 'var(--font-ui)', background: '#040404' }}>
      {/* backdrop: the held title frame, pushed far back */}
      <div
        className="absolute inset-0"
        style={{ backgroundImage: 'url(/intro/shot5-last.jpg)', backgroundSize: 'cover', backgroundPosition: 'center', opacity: view === 'slots' || view === 'hub' ? 0.32 : 0.14, filter: 'grayscale(1)' }}
      />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(4,4,4,0.96) 0%, rgba(4,4,4,0.78) 55%, rgba(4,4,4,0.55) 100%)' }} />
      <div className="sensor-overlay absolute inset-0 pointer-events-none" />

      <div className="relative h-full flex flex-col" style={{ paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}>
        {view === 'base-campaign' || view === 'base-endless' ? (
          // the FOB is the hero's own tactical tablet (FobTacpad.tsx)
          <FobTacpad
            key={storyTick}
            mode={view === 'base-campaign' ? 'campaign' : 'endless'}
            worldReady={worldReady}
            optic={snap.optic}
            openOverlay={setOverlay}
            onPlayStory={(s) => setActiveStory(s)}
            onCampaignMap={onCampaignMap}
            onStartMission0={onStartMission0}
            onContinueEndless={onContinueEndless}
            onNewEndless={onNewEndless}
            onBack={() => setView('hub')}
          />
        ) : (
          <>
            <TopBar view={view} setView={setView} />
            <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-5 sm:px-10 pb-6">
              {view === 'slots' && <SlotsView onPicked={() => setView('hub')} />}
              {view === 'hub' && <HubView setView={setView} openOverlay={setOverlay} onIntro={onIntro} onStartMission0={worldReady ? onStartMission0 : null} />}
            </div>
          </>
        )}
        <div className="px-5 sm:px-10 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.16em]" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
          <AccountBar />
          <span>{VERSION_LABEL.toUpperCase()}</span>
        </div>
      </div>

      {overlay === 'settings' && <SettingsPanel snap={snap} engine={engine} onClose={() => setOverlay(null)} />}
      {activeStory && <StorySceneOverlay scene={activeStory} onDone={() => finishStory(activeStory)} />}
    </div>
  );
}

// ---------------------------------------------------------------- top bar
function TopBar({ view, setView }: { view: FrontView; setView: (v: FrontView) => void }) {
  const s = slotSummary(activeSlot());
  const crumbs: { v: FrontView; label: string }[] = [{ v: 'slots', label: 'SAVE SLOT' }];
  if (view !== 'slots') crumbs.push({ v: 'hub', label: s.name });
  if (view === 'base-campaign') crumbs.push({ v: view, label: 'FOB · CAMPAIGN' });
  if (view === 'base-endless') crumbs.push({ v: view, label: 'FOB · ENDLESS' });
  return (
    <div className="px-5 sm:px-10 pt-5 pb-4 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-end gap-4">
        <img src="/brand/thermal9-logo-white.svg" alt="" className="h-9 w-auto opacity-95" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
        <div className="pb-0.5">
          <div className="flex items-center gap-2 text-[11px] tracking-[0.14em]">
            {crumbs.map((c, i) => (
              <span key={c.v} className="flex items-center gap-2">
                {i > 0 && <span style={{ color: 'var(--text-dim)' }}>/</span>}
                <button onClick={() => setView(c.v)} style={{ color: i === crumbs.length - 1 ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
                  {c.label}
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
      {view !== 'slots' && (
        <div className="flex items-end gap-6 text-right">
          <Big label="Districts" v={s.campaign ? `${s.campaign.held}/${s.campaign.total}` : '—'} />
          <Big label="Rank" v={s.campaign?.rank || '—'} />
          <Big label="Medals" v={pad(s.medals)} accent="var(--signal-amber)" />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- slots
function SlotsView({ onPicked }: { onPicked: () => void }) {
  return (
    <div className="max-w-[880px] tp-reveal">
      <h1 className="tp-display text-[44px] sm:text-[56px] leading-none mb-1">เลือกเซฟ</h1>
      <p className="text-[13px] mb-5" style={{ color: 'var(--text-muted)' }}>
        3 slot ต่อบัญชี · แต่ละ slot คือการเล่นคนละเส้นทาง
      </p>
      <SaveSlots onPicked={onPicked} />
    </div>
  );
}

// ---------------------------------------------------------------- hub
function HubView({
  setView,
  openOverlay,
  onIntro,
  onStartMission0,
}: {
  setView: (v: FrontView) => void;
  openOverlay: (o: 'upgrades' | 'tutorial' | 'intel' | 'settings') => void;
  onIntro: () => void;
  /** a campaign that has not played Mission 0 yet starts straight into it (null while the world loads) */
  onStartMission0: (() => void) | null;
}) {
  const camp = getCampaign();
  const endlessOpen = campaignCompleted() || import.meta.env.DEV;
  const held = camp ? camp.zones.filter((z) => z.status !== 'enemy').length : 0;
  const items: { id: string; icon: IconName; title: string; th: string; meta?: string; locked?: string; big?: boolean; act: () => void }[] = [
    {
      id: 'campaign',
      icon: 'fob',
      title: 'Campaign',
      th: camp ? (camp.won ? 'ยึดเมืองคืนแล้ว · กลับเข้าฐาน' : camp.active ? `กำลังรบที่ ${camp.active.op.name}` : 'กลับเข้าฐาน FOB') : 'เริ่มยึดเมืองคืน',
      meta: camp ? `${held}/${camp.zones.length}` : 'NEW',
      big: true,
      act: () => (onStartMission0 && (!camp || !camp.mission0Done) ? onStartMission0() : setView('base-campaign')),
    },
    {
      id: 'endless',
      icon: 'wave',
      title: 'Endless',
      th: endlessOpen ? (campaignCompleted() ? 'ตั้งรับไม่สิ้นสุด' : 'ตั้งรับไม่สิ้นสุด · DEV UNLOCK') : 'ปลดล็อกเมื่อจบแคมเปญ',
      meta: endlessOpen ? `BEST ${pad(getMeta().bestWave)}` : undefined,
      locked: endlessOpen ? undefined : 'ปลดล็อกเมื่อจบแคมเปญ',
      big: true,
      act: () => setView('base-endless'),
    },
    { id: 'intel', icon: 'codex', title: 'Infected index', th: 'ข้อมูลซอมบี้ · จุดอ่อน', act: () => openOverlay('intel') },
    { id: 'tutorial', icon: 'doctrine', title: 'How to play', th: 'วิธีเล่น · 10 บท', act: () => openOverlay('tutorial') },
    { id: 'intro', icon: 'wave', title: 'Intro', th: 'ดูอินโทรอีกครั้ง', act: onIntro },
    { id: 'settings', icon: 'mod', title: 'Settings', th: 'เซ็นเซอร์ · ภาพ · เสียง', act: () => openOverlay('settings') },
  ];
  return (
    <div className="max-w-[1100px]">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
        {items
          .filter((i) => i.big)
          .map((i, n) => (
            <button
              key={i.id}
              disabled={!!i.locked}
              onClick={i.act}
              className="tp-item tp-reveal text-left p-6 min-h-[200px] flex flex-col justify-between disabled:opacity-40 group"
              style={{ ['--i' as string]: n }}
            >
              <div className="flex items-start justify-between">
                <Icon name={i.locked ? 'lock' : i.icon} size={40} color={i.locked ? 'var(--text-dim)' : 'var(--signal-amber)'} strokeWidth={1.3} />
                {i.meta && <span className="tp-num text-[28px]">{i.meta}</span>}
              </div>
              <div>
                <div className="tp-display text-[44px] leading-none">{i.title}</div>
                <div className="text-[13px] mt-2" style={{ color: 'var(--text-muted)' }}>
                  {i.th}
                </div>
              </div>
            </button>
          ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {items
          .filter((i) => !i.big)
          .map((i, n) => (
            <button key={i.id} onClick={i.act} className="tp-item tp-reveal text-left p-4 flex items-center gap-3" style={{ ['--i' as string]: n + 2 }}>
              <Icon name={i.icon} size={22} color="var(--text-muted)" />
              <span>
                <span className="block text-[14px]" style={{ fontWeight: 500 }}>
                  {i.title}
                </span>
                <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {i.th}
                </span>
              </span>
            </button>
          ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- settings
function SettingsPanel({ snap, engine, onClose }: { snap: UISnapshot; engine: GameEngine; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="aaa-dock-strong border w-full max-w-md p-5" style={{ borderColor: 'var(--border-strong)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div className="tp-head">Settings</div>
          <button className="tp-chip" onClick={onClose}>
            ESC · CLOSE
          </button>
        </div>
        <SetRow label="Sensor · เซ็นเซอร์">
          {(['whot', 'bhot'] as const).map((m) => (
            <Chip key={m} on={snap.playerOptic === m} onClick={() => engine.setOptic(m)}>
              {m.toUpperCase()}
                          </Chip>
          ))}
        </SetRow>
        <SetRow label="Render · คุณภาพภาพ">
          {(['HIGH', 'LOW'] as const).map((q) => (
            <Chip key={q} on={snap.quality === q} onClick={() => snap.quality !== q && engine.toggleQuality()}>
              {q}
            </Chip>
          ))}
        </SetRow>
        <DisplaySettings variant="row" />
        <SetRow label="Audio · เสียง">
          <Chip on={!snap.muted} onClick={() => snap.muted && engine.toggleMute()}>
            ON
          </Chip>
          <Chip on={snap.muted} onClick={() => !snap.muted && engine.toggleMute()}>
            OFF
          </Chip>
        </SetRow>
        <VolumeSliders variant="row" />
      </div>
    </div>
  );
}

function SetRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-2.5 border-t flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-hair)' }}>
      <span className="tp-label">{label}</span>
      <span className="flex gap-1">{children}</span>
    </div>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button data-on={on} onClick={onClick} className="tp-chip">
      {children}
    </button>
  );
}
function Big({ label, v, accent }: { label: string; v: string; accent?: string }) {
  return (
    <div>
      <div className="tp-num text-[28px] leading-none" style={accent ? { color: accent } : undefined}>
        {v}
      </div>
      <div className="tp-label mt-1">{label}</div>
    </div>
  );
}
