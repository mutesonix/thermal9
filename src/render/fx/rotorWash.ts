// Rotor wash: one shared wind field that every loose thing in a scene can read (smoke puffs, paper, fog,
// dust). A helicopter registers itself as a source each frame; particle systems call `sample()` at their own
// positions and add the result to their velocity. Mission 0's Bell Huey is the first user, and the main
// game's helicopters can use it the same way (Tawan, round 5: smoke and paper should react to the rotor).
//
// The model is a cheap fit of a real hover downwash:
//  - straight down under the disc, weakening the further the rotor is above the point
//  - when the rotor is low enough for the column to reach the ground (about 1.5 rotor diameters), it fans out
//    along the ground as a thin, fast outflow that dies off a couple of radii out
//  - at the edge of the outflow the air curls up again, which is what lifts paper and dust into the air
import * as THREE from 'three';

export interface RotorWashSource {
  x: number;
  y: number;
  z: number;
  /** 0..1, how hard the rotor is pulling (spin-up / spin-down) */
  power: number;
  /** rotor radius in metres */
  rotorR: number;
  /** downwash speed at full power, m/s */
  speed: number;
}

const sources = new Map<string, RotorWashSource>();

export const rotorWash = {
  /** register or move a rotor; call every frame while it turns */
  set(id: string, x: number, y: number, z: number, power: number, rotorR = 7.3, speed = 14) {
    if (power <= 0.001) {
      sources.delete(id);
      return;
    }
    const s = sources.get(id);
    if (s) Object.assign(s, { x, y, z, power, rotorR, speed });
    else sources.set(id, { x, y, z, power, rotorR, speed });
  },
  clear(id: string) {
    sources.delete(id);
  },
  get active() {
    return sources.size > 0;
  },
  /** wind velocity (m/s) at a world point, written into `out` */
  sample(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, 0);
    for (const s of sources.values()) {
      const dx = x - s.x;
      const dz = z - s.z;
      const d = Math.hypot(dx, dz);
      const below = s.y - y; // how far under the rotor the point is
      if (below < -2) continue; // above the disc: nothing
      const V = s.speed * s.power;
      const R = s.rotorR;
      // 1) the column under the disc
      if (d < R * 1.1 && below > 0) {
        const core = 1 - THREE.MathUtils.smoothstep(d, R * 0.7, R * 1.1);
        out.y -= V * core * Math.exp(-below / (R * 4));
      }
      // 2) ground outflow: only once the column reaches the ground (ground effect)
      const reach = THREE.MathUtils.clamp(1 - s.y / (R * 3), 0, 1);
      if (reach > 0 && d > 0.05) {
        const outR = R * 3.2;
        let radial: number;
        if (d < R) radial = d / R; // speeds up from the centre out to the tips
        else radial = Math.max(0, 1 - (d - R) / (outR - R));
        const layer = Math.exp(-Math.max(0, y) / 1.6); // a thin sheet along the ground
        const u = V * 1.1 * reach * radial * layer;
        out.x += (dx / d) * u;
        out.z += (dz / d) * u;
        // 3) the curl at the edge of the outflow lifts things
        const curl = THREE.MathUtils.smoothstep(d, R * 0.9, R * 1.6) * (1 - THREE.MathUtils.smoothstep(d, R * 2.2, outR));
        out.y += V * 0.45 * reach * curl * Math.exp(-Math.max(0, y) / 3);
      }
    }
    return out;
  },
};
