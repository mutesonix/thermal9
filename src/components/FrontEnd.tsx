import { FobTacpad } from './FobTacpad';
import { FrontMenu } from './FrontMenu';
import { DisplaySettings } from './DisplaySettings';
import { VolumeSliders } from './VolumeSliders';
import { useEffect, useState, type ReactNode } from 'react';
import { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { markSeen, type StoryScene } from '../game/story';
import { CommsInbox } from './CommsInbox';
import { StorySceneOverlay } from './StoryScene';
import { CommandUpgrades } from './CommandUpgrades';
import { TutorialModal } from './Tutorial';
import { ZombieIndex } from './ZombieIndex';
import { AccountBar } from './AccountScreens';
import { VERSION_LABEL } from '../version';

/**
 * Front end — its own full screens, never drawn over the battlefield (Tawan, 2026-12-17):
 *   SLOTS : pick one of the 3 save slots (FrontMenu.tsx, same tactical device look as the tacpad)
 *   HUB   : main menu, same file: Campaign / Endless (locked until the campaign is won) / Intel / How to play / Intro / Settings
 *   BASE  : the FOB TACPAD (FobTacpad.tsx), the hero's tactical tablet; you always pass through here before a fight.
 *           Map tab = live city preview → full tacmap (campaign) or the holdout sector → deploy (endless);
 *           mail is an icon with an unread badge, missions are listed in TASKING, other rooms open their screens.
 * The structure follows the classic "base between missions" loop; all art, names and layout are THERMAL's own.
 */
export type FrontView = 'slots' | 'hub' | 'base-campaign' | 'base-endless';

export function FrontEnd({
  view,
  setView,
  snap,
  engine,
  covered,
  worldReady,
  onCampaignMap,
  onStartMission0,
  onContinueEndless,
  onNewEndless,
  onIntro,
  onEnding,
}: {
  view: FrontView;
  setView: (v: FrontView) => void;
  snap: UISnapshot;
  engine: GameEngine;
  /** the title card / intro is still drawn over the menu */
  covered: boolean;
  worldReady: boolean;
  onCampaignMap: (zoneId?: number) => void;
  onStartMission0: () => void;
  onContinueEndless: (slot: 'auto' | 'manual') => void;
  onNewEndless: () => void;
  onIntro: () => void;
  /** the podium scene opens the whole ending: choice, epilogue, credits, post-credit */
  onEnding: () => void;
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
        style={{ backgroundImage: 'url(/intro/shot5-last.jpg)', backgroundSize: 'cover', backgroundPosition: 'center', opacity: 0.14, filter: 'grayscale(1)' }}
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
            onPlayStory={(s) => (s.id === 'hive_end_podium' ? onEnding() : setActiveStory(s))}
            onCampaignMap={onCampaignMap}
            onStartMission0={onStartMission0}
            onContinueEndless={onContinueEndless}
            onNewEndless={onNewEndless}
            onBack={() => setView('hub')}
          />
        ) : (
          // save slots + main menu share the tacpad look and one live map (FrontMenu.tsx)
          <FrontMenu view={view} setView={setView} keys={!covered && !overlay && !activeStory} optic={snap.optic} openOverlay={setOverlay} onIntro={onIntro} onStartMission0={worldReady ? onStartMission0 : null} />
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
