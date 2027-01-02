// THE AIR (Tawan, 2026-12-25: smoke, fire and blasts must follow the wind and the impact). One wind for the whole
// scene. Smoke puffs, fireballs, flames, smoke ribbons, fog and paper all ask it how fast the air moves where they
// are, and drift toward that speed. It adds up:
//  - a steady breeze with gusts that travel across the map, faster higher up
//  - curl noise eddies, carried along by the breeze
//  - the downwash of a helicopter (rotorWash.ts)
//  - every explosion: a pressure front that shoves the air outward, then the air rushing back in along the ground
//    and up through the hot middle
// Explosions and hits also leave rings here for the water shaders to draw. Picture only: the game rules never read it.
import * as THREE from 'three';
import { FX } from './fxPresets';
import { rotorWash } from './rotorWash';
import { WIND, WIND_TIME } from './sway';

interface Blast {
  x: number;
  y: number;
  z: number;
  /** blast radius, m */
  r: number;
  /** peak speed of the air behind the front, m/s */
  speed: number;
  age: number;
}

const MAX_BLASTS = 10;
const BLAST_LIFE = 5;
/** how far the front runs, in blast radii */
const REACH = 2.6;
const RINGS = 12;
const RING_LIFE = 6;

/** direction the breeze blows (the fog and the paper have always gone this way) */
const DIR_X = 0.92;
const DIR_Z = -0.39;
const BREEZE = 0.75;
/** a full storm blows this many times harder */
const GALE = 7;

// ---- the noise of noiseGlsl.ts on the CPU, with a table for the hash
const TABLE = new Float32Array(4096);
{
  let s = 90210;
  for (let i = 0; i < TABLE.length; i++) TABLE[i] = (s = (s * 16807) % 2147483647) / 2147483647;
}
const cell = (x: number, y: number, z: number) => TABLE[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 4095];
const slopeA = new Float64Array(3);
const slopeB = new Float64Array(3);

function slope(px: number, py: number, pz: number, out: Float64Array) {
  const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
  const fx = px - ix, fy = py - iy, fz = pz - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const a = cell(ix, iy, iz), b = cell(ix + 1, iy, iz), c = cell(ix, iy + 1, iz), d = cell(ix + 1, iy + 1, iz);
  const e = cell(ix, iy, iz + 1), g = cell(ix + 1, iy, iz + 1), h = cell(ix, iy + 1, iz + 1), k = cell(ix + 1, iy + 1, iz + 1);
  const xy = a - b - c + d, yz = a - c - e + h, zx = a - b - e + g, xyz = b + c + e + k - a - d - g - h;
  out[0] = 6 * fx * (1 - fx) * (b - a + xy * uy + zx * uz + xyz * uy * uz);
  out[1] = 6 * fy * (1 - fy) * (c - a + yz * uz + xy * ux + xyz * uz * ux);
  out[2] = 6 * fz * (1 - fz) * (e - a + zx * ux + yz * uy + xyz * ux * uy);
}

/** adds a curl noise swirl to `out` */
function addCurl(x: number, y: number, z: number, amp: number, out: THREE.Vector3) {
  slope(x, y, z, slopeA);
  slope(x + 31.4, y - 17.2, z + 9.7, slopeB);
  out.x += (slopeA[1] * slopeB[2] - slopeA[2] * slopeB[1]) * amp;
  out.y += (slopeA[2] * slopeB[0] - slopeA[0] * slopeB[2]) * amp;
  out.z += (slopeA[0] * slopeB[1] - slopeA[1] * slopeB[0]) * amp;
}

const blasts: Blast[] = [];
const wash = new THREE.Vector3();
let time = 0;
let storm = 0;
/** the steady wind near the ground, m/s, and how far it has carried the eddies */
let breeze = BREEZE;
let carried = 0;

/** rings on water: x, z, age (s), strength (0 = none, 1 = a big bomb). Shared by every water shader */
export const WATER_RINGS = { value: Array.from({ length: RINGS }, () => new THREE.Vector4()) };

function addBlasts(x: number, y: number, z: number, out: THREE.Vector3, except?: object | null) {
  for (const b of blasts) {
    if (b === except) continue;
    const dx = x - b.x;
    const dy = y - b.y;
    const dz = z - b.z;
    const flat = Math.hypot(dx, dz);
    const d = Math.hypot(flat, dy) + 1e-3;
    const reach = b.r * REACH;
    if (d > reach * 1.2) continue;
    // 1) behind the pressure front the air is thrown outward; it dies in a fraction of a second
    if (d < windField.front(b.r, b.age) && d < reach) {
      const u = (b.speed * Math.exp(-b.age * 5) * (1 - d / reach)) / d;
      out.x += dx * u;
      out.y += Math.max(0, dy) * u;
      out.z += dz * u;
    }
    // 2) then the hot middle rises and pulls the air back in along the ground
    const s = THREE.MathUtils.smoothstep(b.age, 0.15, 0.6) * Math.exp(-b.age * 0.85) * b.speed;
    if (s > 0.01) {
      const q = flat / b.r;
      const inward = (0.3 * s * q * Math.exp(-q * q * 0.8) * Math.exp(-Math.max(0, y) / 2.2)) / (flat + 0.2);
      out.x -= dx * inward;
      out.z -= dz * inward;
      out.y += 0.3 * s * Math.exp(-q * q * 3) * Math.exp(-Math.max(0, y) / (b.r * 2));
      // the cap of the mushroom rolls outward
      const cap = (0.16 * s * q * Math.exp(-q * q) * THREE.MathUtils.smoothstep(y, b.r * 0.7, b.r * 1.5)) / (flat + 0.2);
      out.x += dx * cap;
      out.z += dz * cap;
    }
  }
}

export const windField = {
  /** m from the middle to the pressure front, `age` seconds after a blast of radius `r` */
  front: (r: number, age: number) => r * REACH * (1 - Math.exp(-age * 7)),

  update(dt: number) {
    time += dt;
    breeze = BREEZE * (1 + (GALE - 1) * storm);
    carried += breeze * dt;
    // the same wind for everything that hangs loose (sway.ts)
    WIND_TIME.value = time;
    WIND.value.set(DIR_X, DIR_Z, (1 + 5 * storm) * FX.air.wind, WIND.value.w + dt * (0.8 + 1.2 * storm));
    for (let i = blasts.length - 1; i >= 0; i--) {
      blasts[i].age += dt;
      if (blasts[i].age > BLAST_LIFE) blasts.splice(i, 1);
    }
    for (const r of WATER_RINGS.value) {
      if (r.w <= 0) continue;
      r.z += dt;
      if (r.z > RING_LIFE) r.w = 0;
    }
  },

  /** an explosion: radius in metres, power 1 = a mortar round. Returns it, for `sample` to leave out */
  blast(x: number, y: number, z: number, radius: number, power: number): object {
    if (blasts.length >= MAX_BLASTS) blasts.shift();
    const b: Blast = { x, y, z, r: radius, speed: 17 * power * Math.sqrt(radius / 5) * FX.air.blast, age: 0 };
    blasts.push(b);
    windField.ring(x, z, Math.min(1, 0.35 + radius * 0.09 * power));
    return b;
  },

  /** something hits the water (or the ground, where nobody sees it) */
  ring(x: number, z: number, strength: number) {
    // a free slot, or the one that has faded most
    let best = WATER_RINGS.value[0];
    let least = Infinity;
    for (const r of WATER_RINGS.value) {
      const left = r.w * (1 - r.z / RING_LIFE);
      if (left < least) {
        least = left;
        best = r;
      }
    }
    if (least < strength) best.set(x, z, 0, strength);
  },

  /** how much of a storm blows, 0 (the breeze of every night) to 1. Whoever sets it eases it in and out */
  get storm() {
    return storm;
  },
  set storm(v: number) {
    storm = v;
  },
  /** the steady wind, m/s: what falls through it drifts that way */
  get steady() {
    return { x: DIR_X * breeze * FX.air.wind, z: DIR_Z * breeze * FX.air.wind };
  },

  clear() {
    blasts.length = 0;
    for (const r of WATER_RINGS.value) r.w = 0;
  },

  /** does anything but the breeze move the air right now? */
  get pushed() {
    return blasts.length > 0 || rotorWash.active;
  },

  /** rotor downwash and explosions only (m/s): for things that already have their own drift */
  push(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    rotorWash.sample(x, y, z, out);
    addBlasts(x, y, z, out);
    return out;
  },

  /** how hard the breeze blows here, about 0.4 (lull) to 2 (gust) */
  gust(x: number, z: number) {
    const s = time - (x * DIR_X + z * DIR_Z) * 0.11; // a gust crosses the map, it does not hit everywhere at once
    return 1 + 0.42 * Math.sin(s * 0.45) + 0.3 * Math.sin(s * 1.13 + 1.3) + 0.16 * Math.sin(s * 2.7 + 0.4);
  },

  /** velocity of the air (m/s) at a world point, written into `out`; `except`: a blast that does not count */
  sample(x: number, y: number, z: number, out: THREE.Vector3, except?: object | null): THREE.Vector3 {
    const h = Math.max(0, y);
    const g = windField.gust(x, z);
    const v = breeze * g * (0.45 + 0.4 * Math.log1p(h)) * FX.air.wind;
    out.set(DIR_X * v, 0, DIR_Z * v);
    // eddies: big slow ones and small quick ones, carried by the breeze and slowly changing
    const cx = x - DIR_X * carried;
    const cz = z - DIR_Z * carried;
    const swirl = (0.9 + 0.5 * g) * (1 + 1.2 * storm) * FX.air.turbulence;
    addCurl(cx * 0.16, h * 0.16 - time * 0.1, cz * 0.16, swirl * 1.7, out);
    addCurl(cx * 0.47 + 5.2, h * 0.47 - time * 0.24, cz * 0.47, swirl * 1.0, out);
    if (h < 0.6) out.y *= h / 0.6; // no wind through the ground
    if (rotorWash.active) {
      rotorWash.sample(x, y, z, wash);
      out.addScaledVector(wash, 0.6);
    }
    addBlasts(x, y, z, out, except);
    return out;
  },
};
