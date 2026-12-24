import * as THREE from 'three';
import { THERMAL_HAZE } from '../thermalShaders';

/**
 * Knee-deep flood water over a side-op map (the น้ำท่วม condition, game/conditions.ts). One transparent sheet:
 * cooler than the road on thermal, with slow drifting ripples, and rings and a short wake round everybody wading
 * through it (the closest 28 to the camera at most).
 */
const MAX_BODIES = 28;
const LEVEL = 0.4;

export interface WadingBody {
  x: number;
  z: number;
  /** m/s, 0 = standing */
  speed: number;
  yaw: number;
}

export class FloodWater {
  readonly mesh: THREE.Mesh;
  private bodies = Array.from({ length: MAX_BODIES }, () => new THREE.Vector4());
  private headings = Array.from({ length: MAX_BODIES }, () => new THREE.Vector2());
  private uniforms = {
    uTime: { value: 0 },
    uCount: { value: 0 },
    uBody: { value: this.bodies },
    uHeading: { value: this.headings },
    uNvg: { value: 0 },
    uHaze: THERMAL_HAZE,
  };

  constructor(area: { x0: number; x1: number; z0: number; z1: number }) {
    const pad = 40;
    const geo = new THREE.PlaneGeometry(area.x1 - area.x0 + pad * 2, area.z1 - area.z0 + pad * 2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        uniform float uTime;
        uniform int uCount;
        uniform vec4 uBody[${MAX_BODIES}];
        uniform vec2 uHeading[${MAX_BODIES}];
        uniform float uNvg;
        uniform vec3 uHaze;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        // ridged noise drifting two ways: thin crossing ripple lines
        float ripple(vec2 p) {
          float a = 1.0 - abs(noise(p * 1.5 + vec2(uTime * 0.32, uTime * 0.12)) * 2.0 - 1.0);
          float b = 1.0 - abs(noise(p * 2.3 - vec2(uTime * 0.18, uTime * 0.3) + 7.0) * 2.0 - 1.0);
          return pow(a * b, 5.0);
        }
        void main() {
          vec2 p = vW.xz;
          float big = noise(p * 0.11 + uTime * 0.02);
          float r = ripple(p) * (0.35 + 0.65 * big);
          float ring = 0.0;
          for (int i = 0; i < ${MAX_BODIES}; i++) {
            if (i >= uCount) break;
            vec2 d = p - uBody[i].xy;
            float l = length(d);
            if (l > 3.2) continue;
            float go = clamp(uBody[i].z, 0.0, 1.0);
            // rings running outward, denser and stronger the faster the body wades
            float w = sin(l * 9.0 - uTime * (3.0 + 5.0 * go) + uBody[i].w);
            ring += smoothstep(0.55, 1.0, w) * exp(-l * 1.25) * (0.3 + 0.9 * go);
            // the wake: a V behind it
            float along = -dot(d, uHeading[i]);
            float side = abs(dot(d, vec2(-uHeading[i].y, uHeading[i].x)));
            if (along > 0.0) ring += go * smoothstep(0.16, 0.0, abs(side - 0.22 - along * 0.34)) * exp(-along * 0.8) * 0.8;
          }
          float foam = min(1.0, r * 0.55 + ring);
          float heat = 0.13 + 0.05 * big + foam * 0.42;
          float hz = 1.0 - exp(-pow(uHaze.x * max(0.0, -vW.z - 8.0), 2.0));
          heat = mix(heat, uHaze.y, clamp(hz, 0.0, 1.0));
          gl_FragColor = vec4(vec3(heat) * mix(vec3(1.0), vec3(0.62, 0.8, 0.66), uNvg), 0.66 + 0.3 * foam);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set((area.x0 + area.x1) / 2, LEVEL, (area.z0 + area.z1) / 2);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
  }

  update(dt: number, nvg: boolean, center: { x: number; z: number }, bodies: Iterable<WadingBody>) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uNvg.value = nvg ? 1 : 0;
    let n = 0;
    for (const b of bodies) {
      if (n >= MAX_BODIES) break;
      if (Math.hypot(b.x - center.x, b.z - center.z) > 32) continue;
      this.bodies[n].set(b.x, b.z, b.speed / 1.6, (b.x * 3.1 + b.z * 1.7) * 0.15);
      this.headings[n].set(Math.sin(b.yaw), Math.cos(b.yaw));
      n++;
    }
    this.uniforms.uCount.value = n;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
