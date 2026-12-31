// What the air does to the picture, in one full-screen pass at sensor resolution:
//  - light shafts: from every bright fire or blast, light is smeared outward through the air, and whatever stands in
//    front of it cuts a dark streak into it (volumetric light scattering by radial blur)
//  - the pressure front of a blast bends the picture as it runs over the ground
//  - hot air above a fire shimmers
// The pass switches itself off when nothing burns.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { AIR_LIGHTS, airLight } from './airLight';
import { FX } from './fxPresets';
import { NOISE_GLSL } from './noiseGlsl';
import { windField } from './windField';

const FRONTS = 3;
/** seconds a pressure front can be seen */
const FRONT_LIFE = 0.55;

const frag = (steps: number) => /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec4 uLight[${AIR_LIGHTS}]; // uv, radius of the bright core (screen heights), strength
  uniform vec3 uTint[${AIR_LIGHTS}];
  uniform vec4 uFront[${FRONTS}]; // x, z, radius, strength
  uniform vec2 uFrontUv[${FRONTS}];
  uniform mat4 uToWorld;
  uniform vec3 uEye;
  uniform float uAspect;
  uniform float uTime;
  varying vec2 vUv;
  ${NOISE_GLSL}
  float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  void main() {
    vec2 uv = vUv;
    vec2 wide = vec2(uAspect, 1.0);
    float edge = 0.0;

    // where on the ground does this pixel look?
    vec4 far = uToWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 ray = normalize(far.xyz / far.w - uEye);
    if (ray.y < -0.02) {
      vec2 g = uEye.xz + ray.xz * ((0.5 - uEye.y) / ray.y);
      for (int i = 0; i < ${FRONTS}; i++) {
        vec4 f = uFront[i];
        if (f.w <= 0.0) continue;
        float e = (length(g - f.xy) - f.z) / 0.9;
        float k = exp(-e * e) * f.w;
        vec2 away = (vUv - uFrontUv[i]) * wide;
        uv -= normalize(away + 1e-4) / wide * k * 0.02;
        edge += k;
      }
    }

    // hot air: the picture swims above the light
    for (int i = 0; i < ${AIR_LIGHTS}; i++) {
      vec4 l = uLight[i];
      if (l.w <= 0.0) continue;
      vec2 q = (vUv - l.xy) * wide / l.z;
      q.y = (q.y - 1.1) * 0.55;
      float k = exp(-dot(q, q) * 1.1) * min(1.0, l.w);
      if (k < 0.02) continue;
      vec3 n = vec3(vUv * wide * 26.0 / clamp(l.z * 9.0, 0.6, 3.0), uTime * 1.3);
      n.y -= uTime * 4.0;
      uv += (vec2(wfNoise(n), wfNoise(n + 19.0)) - 0.5) * 0.0065 * k;
    }
    uv = clamp(uv, 0.001, 0.999);
    vec3 col = texture2D(tDiffuse, uv).rgb;

    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
    for (int i = 0; i < ${AIR_LIGHTS}; i++) {
      vec4 l = uLight[i];
      if (l.w <= 0.0) continue;
      vec2 to = l.xy - vUv;
      float dist = length(to * wide);
      float fall = exp(-dist / (l.z * 2.6));
      if (fall < 0.02) continue;
      float light = 0.0;
      for (int s = 0; s < ${steps}; s++) {
        vec2 p = vUv + to * (float(s) + jitter) / ${steps.toFixed(1)};
        float core = 1.0 - smoothstep(0.25, 1.0, length((p - l.xy) * wide) / l.z);
        if (core <= 0.0) continue;
        light += core * smoothstep(0.3, 0.95, lum(texture2D(tDiffuse, clamp(p, 0.0, 1.0)).rgb));
      }
      // the air is not even: thicker in some directions, and it drifts
      vec2 dir = to * wide / (dist + 1e-4);
      float dust = wfNoise(vec3(dir * 3.4, uTime * 0.35 + float(i) * 7.0)) * 0.65 + wfNoise(vec3(dir * 8.5, uTime * 0.6 - dist * 3.0)) * 0.35;
      // what is already bright takes little more, so a flash keeps its shape
      col += uTint[i] * light / ${steps.toFixed(1)} * fall * (0.2 + 2.2 * dust * dust) * (1.0 - 0.85 * min(1.0, lum(col)));
    }
    col += edge * 0.035;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class AirPass extends Pass {
  private readonly quad: FullScreenQuad;
  private readonly mat: THREE.ShaderMaterial;
  private readonly v = new THREE.Vector3();

  constructor(private readonly camera: THREE.PerspectiveCamera, lite: boolean) {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uLight: { value: Array.from({ length: AIR_LIGHTS }, () => new THREE.Vector4()) },
        uTint: { value: Array.from({ length: AIR_LIGHTS }, () => new THREE.Vector3()) },
        uFront: { value: Array.from({ length: FRONTS }, () => new THREE.Vector4()) },
        uFrontUv: { value: Array.from({ length: FRONTS }, () => new THREE.Vector2()) },
        uToWorld: { value: new THREE.Matrix4() },
        uEye: { value: new THREE.Vector3() },
        uAspect: { value: 1 },
        uTime: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag(lite ? 12 : 24),
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  /** once a frame, after the camera moved and `airLight.end` ran */
  update(time: number, fronts: readonly BlastFront[], thermal: boolean) {
    const u = this.mat.uniforms;
    const cam = this.camera;
    cam.updateMatrixWorld();
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom;
    let on = false;
    for (let i = 0; i < AIR_LIGHTS; i++) {
      const l = airLight.active[i];
      const at = u.uLight.value[i] as THREE.Vector4;
      at.w = 0;
      if (!l || FX.air.shafts <= 0) continue;
      this.v.set(l.x, l.y, l.z).applyMatrix4(cam.matrixWorldInverse);
      const depth = -this.v.z;
      if (depth < 1) continue;
      this.v.applyMatrix4(cam.projectionMatrix);
      if (Math.abs(this.v.x) > 1.3 || Math.abs(this.v.y) > 1.3) continue;
      const core = THREE.MathUtils.clamp((l.reach * 0.22) / (depth * tall), 0.02, 0.28);
      at.set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5, core, Math.min(1.5, l.power));
      const k = Math.min(1, l.power) * FX.air.shafts * (thermal ? 0.4 : 1.2);
      (u.uTint.value[i] as THREE.Vector3).set(thermal ? k : l.r * k, thermal ? k : l.g * k, thermal ? k : l.b * k);
      on = true;
    }
    for (let i = 0; i < FRONTS; i++) {
      const f = fronts[fronts.length - 1 - i];
      const at = u.uFront.value[i] as THREE.Vector4;
      at.w = 0;
      if (!f || f.age > FRONT_LIFE) continue;
      const fade = 1 - f.age / FRONT_LIFE;
      at.set(f.x, f.z, windField.front(f.r, f.age), fade * fade * f.strength);
      this.v.set(f.x, 0.5, f.z).project(cam);
      (u.uFrontUv.value[i] as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5);
      on = true;
    }
    u.uToWorld.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    u.uAspect.value = cam.aspect;
    u.uTime.value = time % 600;
    this.enabled = on;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.mat.dispose();
    this.quad.dispose();
  }
}

/** the pressure front of one blast, while it can be seen */
export interface BlastFront {
  x: number;
  z: number;
  r: number;
  age: number;
  strength: number;
}

const SHELL_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vTo;
  varying vec3 vP;
  void main() {
    vP = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vTo = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const SHELL_FRAG = /* glsl */ `
  uniform float uPower;
  uniform float uAge;
  uniform vec3 uTint;
  varying vec3 vN;
  varying vec3 vTo;
  varying vec3 vP;
  ${NOISE_GLSL}
  void main() {
    // fresnel: the thin shell of squeezed, damp air only shows where the eye looks along it
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vTo))), 3.2);
    float torn = wfFbm(vP * 4.0 + vec3(0.0, uAge * 6.0, 0.0));
    float low = 1.0 - smoothstep(0.0, 0.75, vP.y);
    float a = rim * smoothstep(0.22, 0.62, torn) * (0.35 + 0.65 * low) * uPower;
    gl_FragColor = vec4(uTint, a);
    #include <colorspace_fragment>
  }
`;

/** The visible domes of blasts. A few meshes that always exist, so no blast compiles a shader. */
export class BlastFronts {
  readonly live: BlastFront[] = [];
  private readonly shells: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = [];
  private readonly geo = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2);

  constructor(private readonly scene: THREE.Scene) {
    for (let i = 0; i < FRONTS; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uPower: { value: 0 }, uAge: { value: 0 }, uTint: { value: new THREE.Color(0xffffff) } },
        vertexShader: SHELL_VERT,
        fragmentShader: SHELL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.renderOrder = 6;
      mesh.visible = false;
      scene.add(mesh);
      this.shells.push({ mesh, mat });
    }
  }

  add(x: number, z: number, r: number, strength: number) {
    if (this.live.length >= FRONTS) this.live.shift();
    this.live.push({ x, z, r, age: 0, strength });
  }

  update(dt: number, tint: number) {
    for (const f of this.live) f.age += dt;
    while (this.live.length && this.live[0].age > FRONT_LIFE) this.live.shift();
    this.shells.forEach(({ mesh, mat }, i) => {
      const f = this.live[i];
      mesh.visible = !!f;
      if (!f) return;
      const r = windField.front(f.r, f.age);
      mesh.position.set(f.x, 0.05, f.z);
      mesh.scale.set(r, r * 0.8, r);
      const fade = 1 - f.age / FRONT_LIFE;
      mat.uniforms.uPower.value = 0.6 * fade * fade * Math.min(1.4, f.strength);
      mat.uniforms.uAge.value = f.age;
      mat.uniforms.uTint.value.set(tint);
    });
  }

  clear() {
    this.live.length = 0;
    for (const s of this.shells) s.mesh.visible = false;
  }

  dispose() {
    for (const s of this.shells) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    this.geo.dispose();
  }
}
