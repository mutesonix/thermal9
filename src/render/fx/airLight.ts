// LIGHT IN SMOKE: the few strongest lights of the moment (blasts, fires, flares, muzzle flashes), for shaders that
// scatter light. Smoke uses `airScatter` below; the light shafts are in airPass.ts. These are not three.js lights:
// they cost no shader recompile and exist on the thermal sensor too, where "light" is heat.
import * as THREE from 'three';
import { FX } from './fxPresets';

export const AIR_LIGHTS = 4;

/** xyz: place, w: how far it reaches (m) */
export const AIR_LIGHT_POS = { value: Array.from({ length: AIR_LIGHTS }, () => new THREE.Vector4(0, -100, 0, 1)) };
/** rgb times strength */
export const AIR_LIGHT_COLOR = { value: Array.from({ length: AIR_LIGHTS }, () => new THREE.Vector3()) };

export const AIR_SCATTER_GLSL = /* glsl */ `
  uniform vec4 uAirPos[${AIR_LIGHTS}];
  uniform vec3 uAirColor[${AIR_LIGHTS}];
  /** light scattered toward the eye by smoke at P. toP takes world places into P's space, N faces out of the smoke, V to the eye */
  vec3 airScatter(vec3 P, vec3 N, vec3 V, mat4 toP, float dense) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${AIR_LIGHTS}; i++) {
      vec4 l = uAirPos[i];
      vec3 to = (toP * vec4(l.xyz, 1.0)).xyz - P;
      float d2 = dot(to, to);
      float near = max(0.0, 1.0 - d2 / (l.w * l.w));
      if (near <= 0.0) continue;
      to /= sqrt(d2) + 1e-3;
      // Henyey-Greenstein, g = 0.35: smoke between the eye and the light glows most
      float phase = 0.88 / pow(1.12 + 0.7 * dot(to, V), 1.5);
      // the side facing the light is lit, light that has to cross the cloud fades (Beer-Lambert)
      float depth = dense * (1.0 - dot(N, to));
      sum += uAirColor[i] * near * near * phase * exp(-1.3 * depth);
    }
    return sum;
  }
`;

interface Glow {
  x: number;
  y: number;
  z: number;
  reach: number;
  power: number;
  r: number;
  g: number;
  b: number;
  life: number;
  max: number;
  /** comes up slowly instead of at full power at once */
  swell?: boolean;
}

const flashes: Glow[] = [];
const now: Glow[] = [];

export const airLight = {
  /** the lights in use this frame, strongest first */
  active: now as readonly Glow[],

  /** a short light: blast or muzzle flash */
  flash(x: number, y: number, z: number, reach: number, power: number, life: number, color: readonly [number, number, number], swell = false) {
    if (flashes.length > 24) flashes.shift();
    flashes.push({ x, y, z, reach, power, r: color[0], g: color[1], b: color[2], life, max: life, swell });
  },

  begin(dt: number) {
    now.length = 0;
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        flashes.splice(i, 1);
        continue;
      }
      const k = f.life / f.max;
      now.push({ ...f, power: f.power * k * k * (f.swell ? Math.min(1, 0.15 + (1 - k) * 8) : 1) * (0.9 + Math.random() * 0.2) });
    }
  },

  /** a light that burns on: call between begin and end, every frame */
  steady(x: number, y: number, z: number, reach: number, power: number, color: readonly [number, number, number]) {
    if (power > 0.01) now.push({ x, y, z, reach, power, r: color[0], g: color[1], b: color[2], life: 1, max: 1 });
  },

  /** `thermal`: no colours, and air scatters far less heat than light */
  end(thermal: boolean) {
    now.sort((a, b) => b.power * b.reach - a.power * a.reach);
    now.length = Math.min(now.length, AIR_LIGHTS);
    for (let i = 0; i < AIR_LIGHTS; i++) {
      const l = now[i];
      if (!l) {
        AIR_LIGHT_COLOR.value[i].setScalar(0);
        AIR_LIGHT_POS.value[i].set(0, -100, 0, 0.001);
        continue;
      }
      AIR_LIGHT_POS.value[i].set(l.x, l.y, l.z, l.reach);
      const k = l.power * FX.air.scatter;
      if (thermal) AIR_LIGHT_COLOR.value[i].setScalar(k * 0.17);
      else AIR_LIGHT_COLOR.value[i].set(l.r * k, l.g * k, l.b * k);
    }
  },

  clear() {
    flashes.length = 0;
    now.length = 0;
  },
};
