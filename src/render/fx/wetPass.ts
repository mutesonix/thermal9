// THE WET LOOK (Tawan, 2027-01-02: the ground reflects when it rains, everything else looks wet too). One full-screen
// pass at sensor resolution, right after the scene: the depth buffer tells where each pixel is and which way it faces,
// so nothing in the scene needs a wet version of its material.
//  - puddles fill on level ground (and flat roofs) and mirror what the picture shows above them (screen-space
//    reflection); what is not in the picture is the sky. Rain rings break the mirror up
//  - between the puddles the ground has a dull sheen, walls get water running down them
//  - everything turns darker, and glints where it faces a fire, a blast or the moon
// Switches itself off when the world is dry.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { SUN_OFFSET } from '../thermalShaders';
import { AIR_LIGHTS, AIR_LIGHT_COLOR, AIR_LIGHT_POS } from './airLight';
import type { SceneDepthPass } from './filmicDof';
import { NOISE_GLSL } from './noiseGlsl';

/** seconds until everything is wet / the puddles are full, and until they are gone again */
const SOAK = 5;
const FILL = 14;
const DRY = 30;

const frag = (steps: number) => /* glsl */ `
  #include <packing>
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform float uNear, uFar;
  uniform mat4 uToWorld;
  uniform mat4 uToClip;
  uniform vec3 uEye;
  uniform vec2 uTexel;
  uniform vec3 uMoon;
  uniform vec3 uSky;    // what a puddle mirrors where the picture ends
  uniform vec3 uGlint;  // colour of the moon's glint
  uniform float uWet;   // film of water on everything, 0..1
  uniform float uPool;  // how full the puddles are, 0..1
  uniform float uRain;  // drops falling now, 0..1
  uniform float uTime;
  uniform float uThermal;
  uniform vec3 uSeen;   // x, z, radius the rain lets us see; further out it hides the shine too
  uniform vec4 uAirPos[${AIR_LIGHTS}];
  uniform vec3 uAirColor[${AIR_LIGHTS}];
  varying vec2 vUv;
  ${NOISE_GLSL}
  float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  vec3 place(vec2 uv) {
    vec4 p = uToWorld * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  float n2(vec2 p) { return wfNoise(vec3(p, 3.7)); }

  /** slope of the water where drops have just landed: one ring per cell, somewhere else every time */
  vec2 rings(vec2 p) {
    vec2 sum = vec2(0.0);
    for (int i = 0; i < 2; i++) {
      vec2 q = p * (i == 0 ? 1.7 : 2.9) + float(i) * 11.3;
      vec2 cell = floor(q);
      float h = wfHash(vec3(cell, 1.0 + float(i)));
      float t = uTime * 1.6 + h * 9.0;
      float n = floor(t);
      float age = fract(t);
      if (wfHash(vec3(cell, n + 5.0)) > uRain) continue;
      vec2 c = vec2(wfHash(vec3(cell, n + 31.0)), wfHash(vec3(cell, n + 67.0))) * 0.5 + 0.25;
      vec2 d = fract(q) - c;
      float l = length(d) + 1e-3;
      float e = (l - age * 0.25) / 0.05;
      sum += d / l * sin(e * 2.2) * exp(-e * e) * (1.0 - age);
    }
    return sum;
  }

  /** what the mirror ray from P sees in the picture. w: how sure, 0..1 */
  vec4 mirror(vec3 P, vec3 R, float jitter) {
    float stride = 0.35;
    float t = 0.1 + stride * jitter;
    for (int i = 0; i < ${steps}; i++) {
      vec3 q = P + R * t;
      vec4 c = uToClip * vec4(q, 1.0);
      vec3 s = c.xyz / c.w * 0.5 + 0.5;
      if (c.w <= 0.0 || s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) break;
      float z = -perspectiveDepthToViewZ(texture2D(tDepth, s.xy).x, uNear, uFar);
      float behind = c.w - z;
      // gone behind something, but not far behind it: that is what is mirrored here
      if (behind > 0.0 && behind < 0.25 + stride * 1.6) {
        vec2 e = smoothstep(vec2(0.0), vec2(0.08), s.xy) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - s.xy);
        return vec4(texture2D(tDiffuse, s.xy).rgb, e.x * e.y * (1.0 - smoothstep(12.0, 26.0, t)));
      }
      t += stride;
      stride *= 1.16;
    }
    return vec4(0.0);
  }

  void main() {
    vec3 col = texture2D(tDiffuse, vUv).rgb;
    vec3 dry = col;
    gl_FragColor = vec4(col, 1.0);
    float d = texture2D(tDepth, vUv).x;
    if (d >= 0.99999) return;
    vec3 P = place(vUv);
    // the way it faces, from its neighbours; the nearer one of each pair, so that edges stay clean
    vec2 ex = vec2(uTexel.x, 0.0), ey = vec2(0.0, uTexel.y);
    vec3 r = place(vUv + ex) - P, l = P - place(vUv - ex), u = place(vUv + ey) - P, b = P - place(vUv - ey);
    vec3 N = cross(dot(r, r) < dot(l, l) ? r : l, dot(u, u) < dot(b, b) ? u : b);
    float nl = length(N);
    N = nl > 0.0 ? N / nl : vec3(0.0, 1.0, 0.0);
    vec3 V = normalize(uEye - P);
    float heat = lum(col);
    float cool = 1.0 - smoothstep(0.55, 0.85, heat); // bodies and fire shine through the water on them

    float level = smoothstep(0.9, 0.985, N.y);
    float ground = level * (1.0 - smoothstep(0.25, 0.5, P.y)) * smoothstep(-0.4, -0.2, P.y);
    float roof = level * smoothstep(2.4, 3.0, P.y);

    // puddles: hollows of the road, big ones and small ones along their rims
    float hollow = n2(P.xz * 0.17 + 7.0) * 0.55 + n2(P.xz * 0.52) * 0.3 + n2(P.xz * 1.9) * 0.15;
    float rim = mix(0.8, 0.56, uPool);
    float pool = smoothstep(rim, rim + 0.045, hollow) * max(ground, roof * 0.8) * step(0.01, uPool);

    // soaked: darker, most of all right round the puddles
    float damp = smoothstep(rim - 0.16, rim, hollow) * max(ground, roof);
    col *= 1.0 - uWet * cool * (0.06 + 0.14 * damp * (1.0 - pool) + 0.03 * ground);

    // water running down the walls
    float wall = 1.0 - smoothstep(0.15, 0.4, abs(N.y));
    if (wall > 0.0 && P.y > 0.1) {
      float along = dot(P.xz, vec2(-N.z, N.x));
      float run = n2(vec2(along * 5.0 + n2(vec2(along * 2.0, P.y * 0.7)) * 1.2, P.y * 0.35 + uTime * 0.9));
      float lane = smoothstep(0.5, 0.75, n2(vec2(along * 1.3, 2.0)));
      col += uWet * wall * cool * (smoothstep(0.58, 0.8, run) * 0.13 - smoothstep(0.5, 0.2, run) * 0.05) * (0.35 + 0.65 * lane) * (uThermal > 0.5 ? vec3(1.0) : uGlint * 1.5);
    }

    // glints: fires, blasts, flares and the moon
    vec3 W = normalize(mix(N, vec3(0.0, 1.0, 0.0), max(ground, roof)));
    vec2 slope = vec2(0.0);
    if (pool > 0.01) slope = rings(P.xz) * 0.16 + (vec2(n2(P.xz * 3.0 + uTime * 0.9), n2(P.xz * 3.0 - uTime * 0.8 + 40.0)) - 0.5) * 0.035;
    vec2 grain = vec2(n2(P.xz * 7.0 + P.y * 5.0), n2(P.xz * 7.0 + P.y * 5.0 + 50.0)) - 0.5;
    vec3 M = normalize(W + vec3(slope.x, 0.0, slope.y) + vec3(grain.x, 0.0, grain.y) * mix(0.35, 0.42, ground) * (1.0 - pool));
    float tight = mix(26.0, 160.0, pool);
    // the night glow over the city stands beyond whatever the drone looks at, so wet things always catch some of it
    vec3 glow = normalize(vec3(-V.x, 0.0, -V.z) * 0.55 + vec3(0.0, 1.0, 0.0) + uMoon * 0.25);
    vec3 shine = uGlint * mix(1.0, 0.25 + 0.7 * smoothstep(0.35, 0.7, n2(P.xz * 0.9 + 20.0)), ground) * pow(max(dot(M, normalize(glow + V)), 0.0), mix(30.0, 200.0, pool));
    for (int i = 0; i < ${AIR_LIGHTS}; i++) {
      vec4 a = uAirPos[i];
      vec3 to = a.xyz - P;
      float far = length(to);
      float near = max(0.0, 1.0 - far / (a.w * 1.6));
      if (near <= 0.0) continue;
      shine += uAirColor[i] * near * near * pow(max(dot(M, normalize(to / far + V)), 0.0), tight) * mix(0.35, 0.9, pool);
    }
    col += shine * uWet * cool;

    // the mirror
    float gloss = max(pool, uWet * 0.22 * max(ground, roof * 0.7));
    if (gloss > 0.01) {
      vec3 R = reflect(-V, M);
      R.y = max(R.y, 0.05);
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec4 seen = mirror(P + vec3(0.0, 0.03, 0.0), R, jitter);
      vec3 sky = uSky * (0.35 + 1.3 * n2(R.xz / (R.y + 0.3) * 2.2 + uTime * 0.03)) * clamp(1.0 + (slope.x + slope.y) * 7.0, 0.5, 2.2);
      vec3 back = mix(sky, seen.rgb, seen.w);
      // stronger than real water seen from above, or the drone would hardly see it
      float f = 0.68 + 0.32 * pow(1.0 - max(dot(M, V), 0.0), 3.0);
      col = mix(col, back, gloss * f * cool * 0.92);
    }
    col = mix(col, dry, 0.85 * smoothstep(0.5, 1.1, length(P.xz - uSeen.xy) / uSeen.z));
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

/** how wet the world is, eased: shared by the passes of both sensors */
export const wetness = {
  film: 0,
  pool: 0,
  rain: 0,
  /** x, z, radius: as far as the team sees through the storm */
  seen: new THREE.Vector3(0, 0, 1e4),
  /** `rain` 0..1: drops falling now */
  update(dt: number, rain: number) {
    this.rain = rain;
    const to = rain > 0.05 ? 1 : 0;
    const ease = (v: number, up: number) => (to > v ? Math.min(to, v + dt / up) : Math.max(to, v - dt / DRY));
    this.film = ease(this.film, SOAK);
    this.pool = ease(this.pool, FILL);
  },
};

export class WetPass extends Pass {
  private readonly quad: FullScreenQuad;
  private readonly mat: THREE.ShaderMaterial;

  constructor(private readonly source: SceneDepthPass, private readonly camera: THREE.PerspectiveCamera, thermal: boolean, lite: boolean) {
    super();
    this.enabled = false;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0 }, uFar: { value: 1 },
        uToWorld: { value: new THREE.Matrix4() }, uToClip: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
        uTexel: { value: new THREE.Vector2() }, uMoon: { value: SUN_OFFSET.clone().normalize() },
        // the sky is the coldest thing a thermal camera sees; at night it is a faint grey for the others
        uSky: { value: thermal ? new THREE.Vector3(0.2, 0.2, 0.2) : new THREE.Vector3(0.16, 0.19, 0.2) },
        uGlint: { value: thermal ? new THREE.Vector3(0.13, 0.13, 0.13) : new THREE.Vector3(0.1, 0.115, 0.125) },
        uWet: { value: 0 }, uPool: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uThermal: { value: thermal ? 1 : 0 }, uSeen: { value: wetness.seen },
        uAirPos: AIR_LIGHT_POS, uAirColor: AIR_LIGHT_COLOR,
      },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag(lite ? 14 : 28),
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  /** once a frame, after the camera moved */
  update(time: number) {
    const u = this.mat.uniforms;
    u.uWet.value = wetness.film;
    u.uPool.value = wetness.pool;
    u.uRain.value = wetness.rain;
    u.uTime.value = time % 600;
    this.enabled = wetness.film > 0.005 || wetness.pool > 0.005;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    const cam = this.camera;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = this.source.sceneDepth;
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    u.uToWorld.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.uToClip.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    u.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.mat.dispose();
    this.quad.dispose();
  }
}
