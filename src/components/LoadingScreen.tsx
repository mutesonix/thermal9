import { useEffect, useRef, useState } from 'react';
import type { AssetState } from '../preload';
import { TEST_STAGE } from '../game/credits';
import { IS_TOUCH } from '../game/device';
import { isTauriDesktop } from '../updater';
import { APP_BUILD, VERSION_LABEL } from '../version';
import '../styles/loading.css';

/**
 * Loading screen: stays up until every file is downloaded, the battlefield and Mission 0 are built and all
 * shaders are linked (see src/preload.ts and DroneRenderer.warmUp). Deliberately bare (Tawan, 2026-12-25): the logo
 * heats up from cold to white-hot as the game loads, one number, and at the bottom one line on the game, its version
 * and the PC installer. No file lists or tips. `data-build` is read by scripts/pc-smoke-test.ts.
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

/** Newest published Windows installer; null in the PC app, on touch devices and while no release is out */
function usePcBuild() {
  const [build, setBuild] = useState<{ version: string; url: string } | null>(null);
  useEffect(() => {
    if (IS_TOUCH || isTauriDesktop()) return;
    let alive = true;
    fetch('/api/pc-build')
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => alive && b?.url && setBuild(b))
      .catch(() => undefined); // offline or the dev server: no button
    return () => {
      alive = false;
    };
  }, []);
  return build;
}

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

  const pc = usePcBuild();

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
      <div className="ld-foot">
        {stalled && !ready && (
          <div className="ld-stall">
            <p>โหลดนานกว่าปกติ อินเทอร์เน็ตอาจช้าหรือหลุด</p>
            <button type="button" onClick={onSkip}>
              เข้าเกมเลย (อาจกระตุก)
            </button>
          </div>
        )}
        {pc && (
          <a className="ld-pc" href={pc.url}>
            ดาวน์โหลดเกมสำหรับ Windows
          </a>
        )}
        <p className="ld-about">
          เกมวางแผนป้องกันกรุงเทพฯ จากผู้ติดเชื้อ ผ่านกล้องความร้อนของโดรน
          <span>
            {TEST_STAGE} · v{APP_BUILD.version}
          </span>
        </p>
      </div>
    </div>
  );
}
