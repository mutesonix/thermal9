import * as THREE from 'three';
import { AIR_LIGHT_COLOR, AIR_LIGHT_POS, AIR_SCATTER_GLSL } from './fx/airLight';
import { NOISE_GLSL } from './fx/noiseGlsl';
import { windField } from './fx/windField';

// Volumetric-looking blast clouds (round 17).
// Each "ball" is a noise-displaced icosphere with a temperature shader: it starts white-hot with
// cauliflower lumps, cools through warm grey into dark smoke while it rises and spreads. A few of
// them stacked and offset make a real fireball + smoke column instead of flat billboard puffs.

const VERT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uDisp;
uniform float uBoil;
uniform vec3 uShear; // m the top of the cloud is dragged downwind
uniform float uBank; // 1 = born as a bank on the ground: its noise belongs to the place, not to the cloud
uniform float uTurn; // how fast the cloud turns over
varying vec3 vP2;
varying float vMix;
varying vec3 vP;
varying vec3 vW;
varying vec3 vRoll;
varying vec3 vN;
varying vec3 vView;
varying float vNoise;
varying float vH;
${NOISE_GLSL}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * wfNoise(p); p *= 2.07; a *= 0.5; } return s; }
void main() {
  vec3 p = position;
  // round 23 (Tawan: the shapes were good but rigid): the surface boils. Curl noise rolls the lumps
  // over each other and a slow low-frequency wobble breathes the whole cloud
  vec3 sp = vec3(uSeed, uSeed * 0.71, uSeed * 1.3);
  float tb = uBoil; // accumulated churn phase (fast while hot, lazy as smoke)
  vec3 warp = wfCurl(p * 1.1 + sp + vec3(0.0, -tb * 0.6, 0.0)) * 0.55 + wfCurl(p * 2.6 + sp + vec3(tb, 0.0, 0.0)) * 0.25;
  // a rising cloud turns inside out like a smoke ring: up through the middle, out over the top, down the sides.
  // The noise is carried along that path; two copies take turns, so neither is ever stretched far
  vec3 over = vec3(p.x * p.y, -(p.x * p.x + p.z * p.z), p.z * p.y) * uTurn;
  float ph = tb * 0.8 + uSeed;
  float f1 = fract(ph);
  float f2 = fract(ph + 0.5);
  vMix = abs(f1 * 2.0 - 1.0);
  vec3 q1 = (p - over * (f1 - 0.5)) * 1.9 + sp + floor(ph) * 3.7;
  vec3 q2 = (p - over * (f2 - 0.5)) * 1.9 + sp + floor(ph + 0.5) * 3.7 + 11.0;
  // smoke on the ground takes its noise from the place it is at, so neighbours run together into one bank
  // instead of each carrying its own pattern along like a ball
  vec3 here = (modelMatrix * vec4(p, 1.0)).xyz * vec3(0.5, 0.7, 0.5) + vec3(-0.35, -0.3, 0.15) * uTime;
  q1 = mix(q1, here, uBank);
  q2 = mix(q2, here, uBank);
  float n = mix(fbm(q1 + warp * 1.6), fbm(q2 + warp * 1.6), vMix);
  vNoise = n;
  float wob = sin(dot(p, vec3(1.7, 2.3, 1.1)) * 1.6 + tb * 2.2 + uSeed) * 0.5 + sin(dot(p, vec3(-2.1, 0.7, 1.9)) * 1.3 - tb * 1.7) * 0.5;
  vec3 d = p + normal * ((n - 0.42) * uDisp + wob * 0.09 * uDisp);
  vec4 wp = modelMatrix * vec4(d, 1.0);
  float up = clamp((wp.y - modelMatrix[3].y) / length(modelMatrix[1].xyz) * 0.5 + 0.5, 0.0, 1.2);
  wp.xyz += uShear * up * up;
  vP = q1 + warp;
  vP2 = q2 + warp;
  vW = wp.xyz;
  vRoll = warp;
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vH = position.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
uniform float uHeat;
uniform float uOpacity;
uniform vec3 uHot;
uniform vec3 uWarm;
uniform vec3 uSmoke;
uniform float uBody;
uniform float uAge; // 0..1 of its life
uniform float uTime;
uniform float uLow; // 0..1 how much it lies on the ground (cold, low and not rising)
uniform float uBank;
varying vec3 vP;
varying vec3 vP2;
varying float vMix;
varying vec3 vW;
varying vec3 vRoll;
varying vec3 vN;
varying vec3 vView;
varying float vNoise;
varying float vH;
${NOISE_GLSL}
${AIR_SCATTER_GLSL}
// round 26 (Tawan): real flame colour by temperature (~900 K dull red -> ~2400 K yellow-white)
vec3 blackbody(float t) {
  vec3 c = mix(vec3(0.32, 0.03, 0.0), vec3(0.95, 0.27, 0.03), smoothstep(0.0, 0.35, t));
  c = mix(c, vec3(1.0, 0.56, 0.12), smoothstep(0.3, 0.65, t));
  c = mix(c, vec3(1.0, 0.8, 0.42), smoothstep(0.6, 0.86, t));
  c = mix(c, vec3(1.0, 0.95, 0.82), smoothstep(0.86, 1.0, t));
  return c;
}
void main() {
  vec3 n = normalize(vN);
  // fine fbm on top of the lumps, carried round with them: folds, wisps and burning threads
  float fine = uBank > 0.5 ? wfFbm(vP * 1.5) : mix(wfFbm(vP * 2.3), wfFbm(vP2 * 2.3), vMix);
  // the ground bank stays soft: only a hint of the threads
  fine = mix(fine, 0.46 + (fine - 0.46) * 0.45, uLow);
  n = normalize(n + vRoll * mix(0.8, 0.3, uLow) + (fine - 0.45) * 0.5);
  float facing = clamp(dot(normalize(vN), vView), 0.0, 1.0);
  // sun from above + lumps: the crevices stay dark, the domes catch light
  float lit = clamp(0.62 + 0.4 * dot(n, normalize(vec3(0.35, 1.0, 0.25))) + (vNoise - 0.45) * 1.0 + (fine - 0.45) * 0.7, 0.3, 1.2);
  // the ground bank keeps the soft round shading of the old smoke: light tops, dark hollows between the billows
  lit = mix(lit, clamp(0.5 + 0.42 * dot(n, normalize(vec3(0.35, 1.0, 0.25))) + (vNoise - 0.45) * 2.4, 0.22, 1.25), uLow);
  // temperature: the core (facing the viewer) and the deep folds burn longest; the top cools first
  float t = uHeat * 1.05 + (vNoise - 0.45) * 1.5 + (fine - 0.45) * 0.9 + (facing - 0.55) * 0.8 * uHeat - vH * 0.25 * (1.0 - uHeat) - 0.2;
  // cold smoke and dust never glow, however bright the noise says they are
  t = clamp(t, 0.0, 1.0) * smoothstep(0.0, 0.1, uHeat);
  vec3 fire = mix(uWarm, uHot, smoothstep(0.55, 0.98, t)) * (0.62 + 0.42 * lit);
  // emissive: the hotter it burns the more light it gives off, shading barely matters
  if (uBody > 0.5) fire = blackbody(t) * (0.85 + 1.1 * t) * (0.82 + 0.22 * lit);
  // smoke right next to the flame picks up its glow (dark soot lit orange from inside)
  vec3 smokeCol = uSmoke * lit + (uBody > 0.5 ? vec3(0.32, 0.1, 0.02) * smoothstep(0.0, 0.3, t) * uHeat : vec3(0.0));
  // fires and flashes near by shine into the smoke
  // (only the crests of the folds catch it, the creases stay dark)
  float crest = clamp((fine - 0.3) * 3.2, 0.0, 1.0);
  smokeCol += airScatter(vW, n, vView, mat4(1.0), 0.2 + fine * 0.7) * (0.75 + uSmoke) * mix(0.12 + 1.25 * crest * crest, 0.75 * smoothstep(0.35, 1.2, lit) * (0.35 + 0.65 * crest), uLow);
  // at night the city still puts a little grey on soot; without it smoke is only a black hole in the picture
  if (uBody > 0.5) smokeCol += vec3(0.02, 0.021, 0.02) * lit * (0.5 + fine);
  vec3 col = mix(smokeCol, fire, smoothstep(0.12, 0.5, t));
  // the outline is torn by the same noise, so neighbouring clouds run into each other instead of reading as eggs
  float torn = facing + (fine - 0.46) * 1.7;
  float a = uOpacity * smoothstep(0.1, 0.8, torn) * smoothstep(0.0, 0.3, facing) * (0.7 + 0.3 * lit);
  // on the ground: thin toward the rim and where it meets the road, with thicker and thinner places
  float low = uOpacity * smoothstep(0.08, 1.0, facing + (vNoise - 0.45) * 0.9 + (fine - 0.46) * 0.8) * smoothstep(0.0, 0.45, facing) * smoothstep(0.0, 0.8, vW.y) * smoothstep(0.28, 0.56, vNoise);
  a = mix(a, low, uLow);
  // it does not fade away as one solid lump: the thin edge goes first, then holes open and it falls apart
  float gone = uAge * 1.15;
  a *= smoothstep(gone - 0.35, gone + 0.12, fine + facing * 0.45);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

export interface BallOpts {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** radius at spawn and the size it billows to */
  r0: number;
  r1: number;
  /** seconds to reach most of r1 */
  grow: number;
  /** keeps growing slowly after that (m/s) */
  spread: number;
  /** seconds it stays hot (0 = pure smoke / dust) */
  heat: number;
  life: number;
  opacity: number;
  /** vertical stretch (column puffs are tall, ground skirts are flat) */
  sy?: number;
  /** upward acceleration while hot (hot gas rises) */
  buoy?: number;
  delay?: number;
  /** a bank of dust or smoke on the ground, not a cloud in the air */
  low?: boolean;
}

interface Ball extends BallOpts {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  shear: THREE.Vector3;
  age: number;
  phase?: number;
}

export class FireballSystem {
  private geo = new THREE.IcosahedronGeometry(1, 4);
  private base: THREE.ShaderMaterial;
  private balls: Ball[] = [];
  private warm: THREE.Mesh;
  private air = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {
    this.base = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: 0 },
        uDisp: { value: 0.55 },
        uBoil: { value: 0 },
        uShear: { value: new THREE.Vector3() },
        uAge: { value: 0 },
        uLow: { value: 0 },
        uBank: { value: 0 },
        uTurn: { value: 0 },
        uAirPos: AIR_LIGHT_POS,
        uAirColor: AIR_LIGHT_COLOR,
        uHeat: { value: 1 },
        uOpacity: { value: 0 },
        uHot: { value: new THREE.Color(0xffffff) },
        uWarm: { value: new THREE.Color(0xcfcfcf) },
        uSmoke: { value: new THREE.Color(0x777777) },
        uBody: { value: 0 },
      },
    });
    // one invisible ball lives in the scene for good so the program compiles at load, not on the first blast
    this.warm = new THREE.Mesh(this.geo, this.base);
    this.warm.frustumCulled = false;
    this.warm.position.set(0, -40, 0);
    this.warm.scale.setScalar(0.01);
    this.warm.renderOrder = 5;
    scene.add(this.warm);
  }

  get count() {
    return this.balls.length;
  }

  spawn(o: BallOpts, palette: { hot: number; warm: number; smoke: number; body?: boolean }, cap: number) {
    if (this.balls.length >= cap) {
      const old = this.balls.shift()!;
      this.scene.remove(old.mesh);
      old.mat.dispose();
    }
    const mat = this.base.clone();
    // clone() copies these, but every cloud has to see the same lights
    mat.uniforms.uAirPos = AIR_LIGHT_POS;
    mat.uniforms.uAirColor = AIR_LIGHT_COLOR;
    mat.uniforms.uSeed.value = Math.random() * 50;
    mat.uniforms.uHot.value = new THREE.Color(palette.hot);
    mat.uniforms.uWarm.value = new THREE.Color(palette.warm);
    mat.uniforms.uSmoke.value = new THREE.Color(palette.smoke);
    mat.uniforms.uBody.value = palette.body ? 1 : 0;
    mat.uniforms.uHeat.value = o.heat > 0 ? 1 : 0;
    mat.uniforms.uOpacity.value = 0;
    mat.uniforms.uDisp.value = o.heat > 0 ? 0.5 : 0.62;
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.position.set(o.x, o.y, o.z);
    mesh.scale.setScalar(o.r0);
    // only turned about the vertical: a tilted flat cloud reads as an egg, and up has to stay up
    // (rising ones may lean a little, so a stack of them is not a pile of equal balls)
    mesh.rotation.set(o.low ? 0 : (Math.random() - 0.5) * 0.9, Math.random() * 6, o.low ? 0 : (Math.random() - 0.5) * 0.9);
    mat.uniforms.uLow.value = mat.uniforms.uBank.value = o.low ? 1 : 0;
    mesh.renderOrder = 5;
    mesh.visible = !(o.delay && o.delay > 0);
    this.scene.add(mesh);
    this.balls.push({ ...o, mesh, mat, shear: mat.uniforms.uShear.value as THREE.Vector3, age: -(o.delay ?? 0) });
  }

  update(dt: number) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.age += dt;
      if (b.age < 0) continue;
      b.mesh.visible = true;
      const a = b.age;
      const u = b.mat.uniforms;
      const hot = b.heat > 0 ? Math.max(0, 1 - a / b.heat) : 0;
      // hot gas keeps lifting; everything slows in the air
      b.vy += (b.buoy ?? 0) * (0.3 + hot) * dt;
      // air drag pulls it toward the speed of the air around it, not to a standstill
      const w = windField.sample(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, this.air);
      const drag = 1 - Math.pow(0.18, dt);
      const take = b.low ? 0.6 : 1; // air is slower down on the road
      b.vx += (w.x * take - b.vx) * drag;
      b.vz += (w.z * take - b.vz) * drag;
      b.vy += (w.y * 0.7 - b.vy) * (1 - Math.pow(0.45, dt));
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      const r = b.r1 - (b.r1 - b.r0) * Math.exp(-a / Math.max(0.05, b.grow)) + b.spread * 1.35 * Math.pow(a, 0.8); // it draws in air: fast at first, then slower
      // a cloud pushed along stretches that way and is squeezed across, then settles round again
      const speed = Math.min(8, Math.hypot(b.vx, b.vy, b.vz));
      const tall = 1 + 0.02 * Math.max(-3, Math.min(5, b.vy)) - 0.008 * speed;
      b.mesh.scale.set(r / Math.sqrt(tall), r * (b.sy ?? 1) * tall, r / Math.sqrt(tall));
      // the wind is faster above than below, so the top is dragged ahead of the foot
      const lean = Math.min(0.55 * r, r * 0.16 * Math.hypot(w.x, w.z)) / Math.max(0.01, Math.hypot(w.x, w.z));
      const ease = Math.min(1, dt * 3);
      b.shear.x += (w.x * lean - b.shear.x) * ease;
      b.shear.z += (w.z * lean - b.shear.z) * ease;
      u.uAge.value = Math.min(1, a / b.life);
      u.uTime.value = a;
      // churns fast while burning, then rolls lazily as smoke
      b.phase = (b.phase ?? 0) + dt * (0.3 + hot * 1.4 + Math.min(0.5, Math.abs(b.vy) * 0.12));
      u.uTurn.value = b.low ? 0 : 0.55 + 0.45 * Math.min(1, Math.max(0, b.vy) / 3);
      u.uBoil.value = b.phase;
      u.uHeat.value = hot * hot * (3 - 2 * hot);
      // small blasts never climb: once such a cloud is cold and hangs low it goes soft like the ground bank
      if (!b.low) {
        const rest = (1 - hot) * (1 - THREE.MathUtils.smoothstep(b.mesh.position.y, 1.8, 4)) * (1 - THREE.MathUtils.smoothstep(b.vy, 1.5, 3.5));
        u.uLow.value += (rest - u.uLow.value) * Math.min(1, dt * 4);
      }
      const fadeIn = Math.min(1, a / 0.04);
      const fadeOut = 1 - THREE.MathUtils.smoothstep(a, b.life * 0.45, b.life);
      u.uOpacity.value = b.opacity * fadeIn * fadeOut;
      if (a >= b.life) {
        this.scene.remove(b.mesh);
        b.mat.dispose();
        this.balls.splice(i, 1);
      }
    }
  }
}
