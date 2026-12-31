import * as THREE from 'three';
import { NOISE_GLSL } from './noiseGlsl';
import { windField } from './windField';

/**
 * Round 27 (Tawan): real filmed fire. Each atlas is 32 frames (8x4) cut from Tawan's fire clips and
 * baked into a seamless loop (the last frames cross-fade into the first). Every flame is a camera-
 * facing billboard that stands on the ground and plays the loop at its own phase / speed / mirror,
 * so a pool of a few of them never looks repeated. All billboards of one atlas are a single
 * instanced draw; nothing is added to or removed from the scene at runtime.
 */
const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec2 iSize;
attribute vec3 iAnim; // phase, rate (frames/s), alpha
attribute vec3 iLean; // m the tip is blown over (x, z), wind strength 0..1
varying vec3 vWind; // phase, wind strength, height of the flame
varying vec2 vUv;
varying float vFrame;
varying float vAlpha;
uniform float uTime;
uniform float uFrames;
void main() {
  vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // upright flames, leaned part-way toward the camera so they still read from a high drone angle
  vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), camUp, 0.45));
  vec3 world = iPos + right * position.x * iSize.x + up * position.y * iSize.y;
  world.xz += iLean.xy * position.y * position.y; // the foot stays, the tip goes with the wind
  world.y -= length(iLean.xy) * 0.35 * position.y * position.y;
  vWind = vec3(iAnim.x, iLean.z, iSize.y);
  vUv = vec2(iSize.x < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vFrame = mod(uTime * iAnim.y + iAnim.x * uFrames, uFrames);
  vAlpha = iAnim.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrames;
uniform vec2 uGrid;
uniform float uMode; // 0 colour (CCTV), 1 intensifier, 2 thermal
uniform float uGain;
varying vec2 vUv;
varying float vFrame;
varying float vAlpha;
varying vec3 vWind;
uniform float uTime;
${NOISE_GLSL}
vec2 lick;
vec3 cell(float f) {
  float c = mod(f, uGrid.x);
  float r = floor(f / uGrid.x);
  vec2 uv = (vec2(c, uGrid.y - 1.0 - r) + clamp(lick, 0.004, 0.996)) / uGrid;
  return texture2D(uMap, uv).rgb;
}
void main() {
  // curl noise climbs through the filmed flame, so no loop plays the same way twice; wind makes it tear more
  vec3 q = vec3(vUv.x * 2.2, vUv.y * 2.4 - uTime * (1.5 + vWind.y * 2.0), vWind.x * 23.0 + uTime * 0.5);
  lick = vUv + (wfCurl(q).xy * 0.07 + wfCurl(q * 2.3).xy * 0.025) * (0.6 + 1.6 * vWind.y) * smoothstep(0.02, 0.6, vUv.y);
  float f0 = floor(vFrame);
  float f1 = mod(f0 + 1.0, uFrames);
  vec3 col = mix(cell(f0), cell(f1), fract(vFrame));
  // soft frame edge so a cell border never shows
  float edge = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x) * smoothstep(1.0, 0.9, vUv.y);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  if (uMode > 1.5) col = vec3(min(1.0, lum * 1.6)); // FLIR: white-hot
  else col = max(vec3(0.0), mix(vec3(lum), col, 1.2)); // keep the flame saturated after the cross-fade
  gl_FragColor = vec4(col * vAlpha * edge * uGain, 1.0);
}
`;

export class FireFlipbook {
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private pos: Float32Array;
  private size: Float32Array;
  private anim: Float32Array;
  private lean: Float32Array;
  private air = new THREE.Vector3();
  private n = 0;

  constructor(scene: THREE.Scene, url: string, private max = 64) {
    const base = new THREE.PlaneGeometry(1, 1);
    base.translate(0, 0.5, 0); // pivot at the bottom edge: flames stand on the ground
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('uv', base.getAttribute('uv'));
    this.pos = new Float32Array(max * 3);
    this.size = new Float32Array(max * 2);
    this.anim = new Float32Array(max * 3);
    this.lean = new Float32Array(max * 3);
    this.geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(this.size, 2).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iAnim', new THREE.InstancedBufferAttribute(this.anim, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iLean', new THREE.InstancedBufferAttribute(this.lean, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.instanceCount = 0;
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uMap: { value: tex },
        uTime: { value: 0 },
        uFrames: { value: 32 },
        uGrid: { value: new THREE.Vector2(8, 4) },
        uMode: { value: 0 },
        uGain: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    scene.add(this.mesh);
  }

  begin() {
    this.n = 0;
  }

  /** w < 0 mirrors the flame; phase 0..1; rate in frames per second (clip is 10 fps) */
  add(x: number, y: number, z: number, w: number, h: number, phase: number, rate: number, alpha: number) {
    if (this.n >= this.max || alpha <= 0.002) return;
    const i = this.n++;
    this.pos.set([x, y, z], i * 3);
    this.size.set([w, h], i * 2);
    // hot gas climbs at a few m/s, the wind pushes it sideways meanwhile: that ratio is how far it leans.
    // The pressure of a blast lays it flat and all but blows it out for a moment
    const wind = windField.sample(x, y + h * 0.6, z, this.air);
    const v = Math.hypot(wind.x, wind.z);
    const tip = Math.min(h * 1.1, (h * v) / (2.2 + v * 0.35)) / Math.max(v, 0.01);
    this.lean.set([wind.x * tip, wind.z * tip, Math.min(1, v / 6)], i * 3);
    this.anim.set([phase, rate, alpha * (1 - 0.6 * THREE.MathUtils.smoothstep(v, 5, 14))], i * 3);
  }

  end(time: number, mode: 0 | 1 | 2, gain: number) {
    this.geo.instanceCount = this.n;
    for (const k of ['iPos', 'iSize', 'iAnim', 'iLean']) (this.geo.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uMode.value = mode;
    this.mat.uniforms.uGain.value = gain;
    this.mesh.visible = this.n > 0;
  }
}
