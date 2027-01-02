// WHAT HANGS LOOSE MOVES IN THE WIND (Tawan, 2027-01-02: flags, signs, paper, power lines, the FOB's tents). Not a
// simulation: every vertex carries `aSway` = how far it gives in the wind, and the vertex shader leans and ripples it
// with the same gusts that drive the smoke (windField.ts). Works for any mesh bound through MaterialRegistry: put one of
// the marks below on its geometry, nothing else. No cost on the CPU and no extra draw calls.
//
// aSway.x  metres it leans downwind in a light breeze
// aSway.y  metres it ripples: > 0 along its own normal (one sheet of cloth), < 0 mostly upward, the same for everything at
//          one spot, so that models with hard edges do not tear open (tents, trees, wires). With x = 0 it only lifts
//          (paper on the ground).
import * as THREE from 'three';

/** x, z: where the wind blows to · z component: how hard (1 = the breeze of every night) · w: runs faster in a storm */
export const WIND = { value: new THREE.Vector4(0.92, -0.39, 1, 0) };
/** seconds, for the gusts crossing the map */
export const WIND_TIME = { value: 0 };
const NONE = [0, 0];

export const SWAY_GLSL = /* glsl */ `
  attribute vec2 aSway;
  uniform vec4 uWind;
  uniform float uWindTime;
  // moves a world point (and turns its normal) with the wind
  void sway(inout vec3 p, inout vec3 n) {
    if (aSway.x == 0.0 && aSway.y == 0.0) return;
    float along = dot(p.xz, uWind.xy);
    float s = uWindTime - along * 0.11; // the same gusts as windField.gust()
    float k = uWind.z * (1.0 + 0.42 * sin(s * 0.45) + 0.3 * sin(s * 1.13 + 1.3) + 0.16 * sin(s * 2.7 + 0.4));
    k = k / (1.0 + 0.2 * k); // a gale does not stretch the cloth
    float side = dot(p.xz, vec2(-uWind.y, uWind.x));
    float a = uWind.w * 7.0 - along * 4.0 + p.y * 2.2 + side * 0.9;
    float b = uWind.w * 11.3 - along * 6.7 - p.y * 1.3 - side * 2.1;
    float wave = 0.7 * sin(a) + 0.3 * sin(b);
    if (aSway.x == 0.0) wave = max(0.0, wave);
    float lean = 0.6 + 0.4 * sin(uWind.w * 1.7 - along * 0.5 + side * 0.8);
    vec3 dir = aSway.y > 0.0 ? n * (dot(n, vec3(0.31, 0.87, 0.39)) < 0.0 ? -1.0 : 1.0) : vec3(uWind.x * 0.4, 0.83, uWind.y * 0.4);
    float h = abs(aSway.y) * k;
    vec3 flat3 = vec3(uWind.x, 0.0, uWind.y);
    p += flat3 * (aSway.x * k * lean) + dir * (h * wave);
    n = normalize(n + flat3 * (h * (2.8 * cos(a) + 2.0 * cos(b)) * dot(n, dir)));
  }
`;

const done = new WeakSet<THREE.Material>();
/** the same for three's own materials (night vision, CCTV). MaterialRegistry.bind calls it for a mesh that has `aSway` */
export function windy(mat: THREE.Material) {
  if (done.has(mat)) return;
  done.add(mat);
  // meshes without the mark may share the material
  (mat as unknown as { defaultAttributeValues: Record<string, number[]> }).defaultAttributeValues = { aSway: NONE };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND;
    sh.uniforms.uWindTime = WIND_TIME;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SWAY_GLSL}`).replace(
      '#include <project_vertex>',
      /* glsl */ `
      vec4 swayP = vec4(transformed, 1.0);
      vec3 swayN = objectNormal;
      #ifdef USE_INSTANCING
        swayP = instanceMatrix * swayP;
        swayN = mat3(instanceMatrix) * swayN;
      #endif
      swayP = modelMatrix * swayP;
      swayN = normalize(mat3(modelMatrix) * swayN);
      sway(swayP.xyz, swayN);
      #ifndef FLAT_SHADED
        vNormal = normalize((viewMatrix * vec4(swayN, 0.0)).xyz);
        #ifdef FLIP_SIDED
          vNormal = -vNormal;
        #endif
      #endif
      vec4 mvPosition = viewMatrix * swayP;
      gl_Position = projectionMatrix * mvPosition;`
    );
  };
  mat.customProgramCacheKey = () => 'sway';
  mat.needsUpdate = true;
}

export const SWAY_DEFAULTS = { aSway: NONE };

/** marks a geometry, vertex by vertex: `give(x, y, z, u, v)` returns [lean, ripple] in metres */
export function markSway<G extends THREE.BufferGeometry>(geo: G, give: (x: number, y: number, z: number, u: number, v: number) => readonly [number, number]): G {
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const out = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) out.set(give(p.getX(i), p.getY(i), p.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0), i * 2);
  geo.setAttribute('aSway', new THREE.BufferAttribute(out, 2));
  return geo;
}

const STILL = [0, 0] as const;
const ramp = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b);

/** a cable between two fixed ends (TubeGeometry: u runs along it) */
export const swayWire = <G extends THREE.BufferGeometry>(geo: G, sag: number) =>
  markSway(geo, (_x, _y, _z, u) => {
    const w = 4 * u * (1 - u) * (0.05 + sag * 0.13);
    return [w, -w * 0.3];
  });
/** cloth hanging from its top edge at `top`, `h` metres long once placed */
export const swayHanging = <G extends THREE.BufferGeometry>(geo: G, top: number, bottom: number, lean: number, ripple: number) =>
  markSway(geo, (_x, y) => {
    const w = THREE.MathUtils.clamp((top - y) / (top - bottom), 0, 1);
    return [lean * w, ripple * (0.15 + 0.85 * w)];
  });
/** anything rooted in the ground: still up to `from`, all of it from `to` upward */
export const swayAbove = <G extends THREE.BufferGeometry>(geo: G, from: number, to: number, lean: number, ripple: number) =>
  markSway(geo, (_x, y) => {
    const w = ramp(y, from, to);
    return w > 0 ? [lean * w, -ripple * w] : STILL;
  });
/** a flag on a pole: fixed at x = `pole`, free at x = `tip` */
export const swayFlag = <G extends THREE.BufferGeometry>(geo: G, pole: number, tip: number, ripple: number) =>
  markSway(geo, (x) => {
    const w = THREE.MathUtils.clamp((x - pole) / (tip - pole), 0, 1);
    return [0.01 * w, ripple * w];
  });
/** squad tent: the roof and walls billow, ridge poles and the hem on the ground hold */
export const swayTent = <G extends THREE.BufferGeometry>(geo: G, ridge = 2.55) =>
  markSway(geo, (_x, y) => {
    const w = ramp(y, 0.1, 0.9) * (1 - 0.75 * ramp(y, ridge - 0.25, ridge));
    return [0.03 * w, -0.062 * w];
  });
/** sheets of paper lying on the ground: one edge lifts */
export const swayPaper = <G extends THREE.BufferGeometry>(geo: G) => markSway(geo, (_x, _y, z) => (z < 0 ? [0, -0.05] : STILL));

/** loose parts of the district and village kits, by piece name; local metres, standing on y = 0 (signs hang from y = 0) */
const PIECES: Record<string, (g: THREE.BufferGeometry) => void> = {
  tree: (g) => swayAbove(g, 1.5, 4.6, 0.08, 0.035),
  palm: (g) => swayAbove(g, 1.5, 7, 0.16, 0.06),
  hedge: (g) => swayAbove(g, 0.2, 0.9, 0.015, 0.012),
  // the canvas, not the tables under it
  tent: (g) => swayAbove(g, 1.85, 2.3, 0.02, 0.035),
  tarp: (g) => swayAbove(g, 1.8, 2.5, 0.025, 0.045),
  flagcircle: (g) => markSway(g, (x, y) => (y > 7 && x > 0.1 ? [0.01, 0.11 * Math.min(1, x / 2.1)] : STILL)),
  sg_noodleflag: (g) => swayHanging(g, 0, -2.45, 0.13, 0.07),
  ...Object.fromEntries(
    // strung between two poles by the corners
    ['sg_sale', 'sg_festival', 'sg_teabanner'].map((n) => [n, (g: THREE.BufferGeometry) => {
      g.computeBoundingBox();
      const half = g.boundingBox!.max.x;
      markSway(g, (x, y) => {
        const mid = Math.max(0, 1 - (x / half) ** 2);
        const w = mid * (0.3 + 0.7 * Math.min(1, -Math.min(0, y) / 1.6));
        return w > 0 ? [0.1 * w, 0.07 * w] : STILL;
      });
    }])
  ),
};
export function swayPiece(name: string, geos: readonly THREE.BufferGeometry[]) {
  const mark = PIECES[name];
  if (mark) geos.forEach(mark);
}
