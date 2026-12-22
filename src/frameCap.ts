import { isTauriDesktop } from './updater';

/**
 * Browser build: every draw loop is held to 60 fps, so a 120 / 144 / 240 Hz monitor does not make the GPU
 * draw more than it can keep up with. The PC app follows the monitor's own refresh rate.
 */
const FRAME_MS = 1000 / 60;
/** a frame may come this much early and still count (vsync jitter, timestamps rounded to 1 ms) */
const EARLY_MS = 3;
/** this close to the schedule: follow the monitor, so a 60.1 Hz screen never drifts into a skipped frame */
const SNAP_MS = 1;

/** Returns a test that says, for each animation frame timestamp, whether to draw on that frame. */
export function createFrameCap() {
  let next = -Infinity;
  let lastTs = -1;
  let lastDue = true;
  return (ts: number): boolean => {
    // loops running in the same browser frame get the same timestamp: same answer, so HUD marks move with the picture
    if (ts === lastTs) return lastDue;
    lastTs = ts;
    const late = ts - next;
    lastDue = late >= -EARLY_MS;
    if (lastDue) next = Math.abs(late) < SNAP_MS || late >= FRAME_MS ? ts + FRAME_MS : next + FRAME_MS;
    return lastDue;
  };
}

/** Call with the requestAnimationFrame timestamp; skip drawing when false. */
export const frameDue: (ts: number) => boolean = isTauriDesktop() ? () => true : createFrameCap();
