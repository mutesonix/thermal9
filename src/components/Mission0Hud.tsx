import type { GameEngine } from '../game/engine';
import { markSeen, scenesFor } from '../game/story';
import type { UISnapshot } from '../game/types';
import { StorySceneOverlay } from './StoryScene';

export function Mission0Hud({
  snap,
  engine,
  onMission0Complete,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  onMission0Complete: () => void;
}) {
  const m0 = snap.mission0;
  if (!m0) return null;

  const beatScene = m0.pendingBeat ? scenesFor({ kind: 'mission0', beat: m0.pendingBeat })[0] ?? null : null;

  return (
    <>
      <div
        className="fixed top-[68px] left-1/2 -translate-x-1/2 z-[65] w-[min(94vw,640px)] px-3 py-2.5 border shadow-xl pointer-events-auto"
        style={{
          fontFamily: 'var(--font-ui)',
          background: 'rgba(6, 8, 10, 0.92)',
          borderColor: 'var(--signal-amber)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tracking-[0.16em]">
          <span style={{ color: 'var(--signal-amber)' }}>
            MISSION 0 // TUTORIAL {m0.waveNum > 0 ? `· WAVE ${m0.waveNum}/3` : '· CAR PARK'}
          </span>
          <span style={{ color: m0.thermalToggled ? 'var(--text-muted)' : 'var(--signal-amber)' }}>
            THERMAL: {snap.optic.toUpperCase()} {m0.thermalToggled ? '✓' : '· กดสลับกล้อง'}
          </span>
        </div>

        <div className="text-[13px] sm:text-[14px] font-medium mt-1" style={{ color: 'var(--text-main)' }}>
          {m0.objectiveTh}
        </div>

        {m0.stage === 'hospital_start' && !m0.pendingBeat && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button
              type="button"
              className="tp-chip px-3 py-1.5"
              onClick={() => engine.setOptic(snap.optic === 'whot' ? 'bhot' : 'whot')}
            >
              {m0.thermalToggled ? 'สลับกล้อง THERMAL ✓' : 'สลับกล้อง THERMAL (1/2)'}
            </button>
            <button
              type="button"
              className="aaa-btn-amber px-3.5 py-1.5 text-[11px] tracking-[0.12em]"
              onClick={() => engine.advanceMission0FromHospital()}
            >
              เริ่มเดินคุ้มกันดาว ▶
            </button>
          </div>
        )}

        {m0.stage === 'intersection_prep' && !m0.pendingBeat && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button
              type="button"
              className="aaa-btn-amber px-3.5 py-1.5 text-[11px] tracking-[0.12em]"
              onClick={() => engine.placeMission0Sandbags()}
            >
              วางกระสอบทราย FOB (SANDBAG) ▶
            </button>
          </div>
        )}

        {m0.stage === 'heli_extract' && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px] font-mono" style={{ color: 'var(--signal-amber)' }}>
              <span>HELI EXTRACTION</span>
              <span>{(m0.extractLeft ?? m0.extractTotal).toFixed(1)}s</span>
            </div>
            <div className="h-1.5 bg-white/10 mt-1 overflow-hidden">
              <div
                className="h-full transition-all"
                style={{
                  width: `${Math.round(((m0.extractTotal - (m0.extractLeft ?? m0.extractTotal)) / m0.extractTotal) * 100)}%`,
                  background: 'var(--signal-amber)',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {beatScene && (
        <StorySceneOverlay
          scene={beatScene}
          onDone={() => {
            markSeen(beatScene.id);
            const wasDone = m0.stage === 'done';
            engine.ackMission0Beat();
            if (wasDone) onMission0Complete();
          }}
        />
      )}
    </>
  );
}
