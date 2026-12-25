/**
 * The grenade throw, shared by the simulation (when the grenade leaves the hand) and the renderer (which frame
 * of the motion-captured "toss grenade" clip to show). Times in seconds.
 *
 * The clip: rifle to the left hand, grenade off the vest, pin out at the face, step and wind up, throw over
 * the shoulder, back to the rifle. The preparation runs faster than recorded, the throw itself close to real speed.
 */

/** [seconds since the order, seconds into the clip] */
const KEYS: [number, number][] = [
  [0, 0.12],
  [0.5, 1.12], // pin out
  [1.12, 1.85], // arm fully extended, hand at top speed
  [1.25, 1.98],
  [1.8, 2.72], // both hands back on the gun
];

/** the grenade leaves the hand */
export const THROW_RELEASE = 1.12;
/** the soldier can shoot again */
export const THROW_TOTAL = 1.8;
/** hand is on the grenade on the vest */
export const THROW_GRAB = 0.17;

/** which moment of the clip to show `t` seconds into the throw */
export function throwClipTime(t: number): number {
  if (t <= 0) return KEYS[0][1];
  for (let i = 1; i < KEYS.length; i++) {
    const [t0, c0] = KEYS[i - 1];
    const [t1, c1] = KEYS[i];
    if (t <= t1) return c0 + ((c1 - c0) * (t - t0)) / (t1 - t0);
  }
  return KEYS[KEYS.length - 1][1];
}

/** 0..1: how far the gun has gone over to the left hand */
export function throwGunShift(t: number): number {
  const ease = (v: number) => {
    const u = Math.max(0, Math.min(1, v));
    return u * u * (3 - 2 * u);
  };
  return ease((t - 0.02) / 0.15) * (1 - ease((t - 1.45) / 0.33));
}

/** seconds in the air for a throw of `d` metres */
export const throwFlight = (d: number) => Math.min(1.5, 0.6 + d * 0.028);
/** a fused grenade hits the road, bounces and rolls this long before it goes off */
export const THROW_ROLL = 0.4;
