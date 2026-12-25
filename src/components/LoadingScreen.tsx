import { useEffect, useRef, useState } from 'react';
import type { AssetState } from '../preload';
import { VERSION_LABEL } from '../version';
import '../styles/loading.css';

/**
 * Loading screen: stays up until every file is downloaded, the battlefield and Mission 0 are built and all
 * shaders are linked (see src/preload.ts and DroneRenderer.warmUp). Deliberately bare (Tawan, 2026-12-25): the logo
 * heats up from cold to white-hot as the game loads, and one number. No file lists, tips or version here
 * (the version is only an attribute, read by scripts/pc-smoke-test.ts).
 * What moves is animated by CSS transforms only, so it keeps moving while the main thread builds the scene.
 */
export interface LoadState {
  assets: AssetState;
  /** GLB packs parsed and placed on the field */
  world: { done: number; total: number; label: string };
  /** DroneRenderer.warmUp steps */
  warm: { done: number; total: number };
  /** campaign city maps built and drawn once */
  maps: { done: number; total: number };
  ready: boolean;
}
const NONE = { done: 0, total: 0 };
export const INITIAL_LOAD: LoadState = {
  assets: { models: NONE, images: NONE, sound: NONE },
  world: { ...NONE, label: '' },
  warm: NONE,
  maps: NONE,
  ready: false,
};

const frac = (p: { done: number; total: number }) => (p.total ? Math.min(1, p.done / p.total) : 0);

export function LoadingScreen({ state, onSkip }: { state: LoadState; onSkip: () => void }) {
  const { assets, world, warm, maps, ready } = state;
  const bytes = {
    done: assets.models.done + assets.images.done + assets.sound.done,
    total: assets.models.total + assets.images.total + assets.sound.total,
  };
  // the number of field packs grows while they start, so the bar is never allowed to step back
  const best = useRef(0);
  const raw = ready ? 1 : Math.min(0.99, frac(bytes) * 0.55 + frac(world) * 0.15 + frac(warm) * 0.25 + frac(maps) * 0.05);
  best.current = Math.max(best.current, raw);
  const pct = Math.floor(best.current * 100);

  // a dead connection must not lock the player out: after 45 s without progress offer to go in anyway
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    const t = window.setTimeout(() => setStalled(true), 45_000);
    return () => window.clearTimeout(t);
  }, [bytes.done, world.done, warm.done, maps.done]);

  return (
    <div className={`ld-root ${ready ? 'is-ready' : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="กำลังโหลดเกม" data-build={VERSION_LABEL}>
      <div className="ld-logo" aria-hidden>
        <i className="ld-sweep" />
        <i className="ld-heat" style={{ transform: `translateX(${(best.current - 1) * 100}%)` }} />
      </div>
      <span className="ld-pct">{pct}</span>
      {stalled && !ready && (
        <div className="ld-stall">
          <p>โหลดนานกว่าปกติ อินเทอร์เน็ตอาจช้าหรือหลุด</p>
          <button type="button" onClick={onSkip}>
            เข้าเกมเลย (อาจกระตุก)
          </button>
        </div>
      )}
    </div>
  );
}
