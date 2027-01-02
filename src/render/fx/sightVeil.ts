import * as THREE from 'three';

/**
 * How far the team can see on a dark or foggy mission (the ไฟดับ and หมอกหนา conditions, game/conditions.ts):
 * everything outside that range of the soldiers sinks into the dark or the fog, and a burning flare opens its own
 * patch of light. One sheet at ground height drawn over the scene; each pixel is judged by the ground it looks at.
 */
const MAX_LIGHTS = 8;

export class SightVeil {
  readonly mesh: THREE.Mesh;
  private lights = Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3());
  private uniforms = {
    uLight: { value: this.lights },
    uCount: { value: 0 },
    uTeam: { value: 0 },
    uBase: { value: 0.4 },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0) },
    uMax: { value: 0.86 },
    uDrift: { value: 0 },
  };

  /** `fog`: pale mist instead of darkness; `rain`: a grey wall of water, darker than mist */
  constructor(private fog: boolean, private rain = false) {
    const geo = new THREE.PlaneGeometry(600, 600);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec2 vP;
        uniform vec3 uLight[${MAX_LIGHTS}]; // x, z, radius
        uniform int uCount;
        uniform int uTeam;
        uniform float uBase;
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uMax;
        uniform float uDrift;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          float hidden = 1.0;
          float flare = 0.0;
          float n = noise(vP * 0.13 + vec2(uTime * 0.09, uTime * 0.05)) * 0.65 + noise(vP * 0.37 - uTime * 0.07) * 0.35 - 0.5;
          for (int i = 0; i < ${MAX_LIGHTS}; i++) {
            if (i >= uCount) break;
            float d = length(vP - uLight[i].xy) + n * 9.0 * uDrift;
            if (i < uTeam) hidden = min(hidden, smoothstep(uLight[i].z * 0.22, uLight[i].z, d));
            else flare = max(flare, 1.0 - smoothstep(uLight[i].z * 0.7, uLight[i].z * 1.05, d));
          }
          // never quite clear, even next to the team: the whole street is dim (or misty) until a flare lights it
          hidden = mix(uBase * (1.0 + n * uDrift), 1.0, hidden) * (1.0 - 0.85 * flare);
          gl_FragColor = vec4(uColor + n * 0.05 * uDrift, hidden * uMax);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = 0.05;
    this.mesh.renderOrder = 20;
    this.mesh.frustumCulled = false;
  }

  update(dt: number, nvg: boolean, center: { x: number; z: number }, team: { x: number; z: number }[], sight: number, flares: { x: number; z: number; r: number }[], level = 1) {
    this.mesh.visible = level > 0.01;
    this.mesh.position.x = center.x;
    this.mesh.position.z = center.z;
    this.uniforms.uTime.value += dt;
    this.uniforms.uDrift.value = this.fog ? 1 : 0;
    this.uniforms.uBase.value = this.fog ? 0.3 : 0.42;
    this.uniforms.uMax.value = (this.fog ? 0.8 : 0.88) * level;
    // heat as the sensor reads it: under about 0.1 the screen is black, and rain is a grey wall
    if (this.rain) nvg ? this.uniforms.uColor.value.setRGB(0.05, 0.068, 0.055, THREE.LinearSRGBColorSpace) : this.uniforms.uColor.value.setScalar(0.25);
    else if (this.fog) this.uniforms.uColor.value.setHex(nvg ? 0x2a3a2e : 0x565656);
    else this.uniforms.uColor.value.setHex(nvg ? 0x040805 : 0x050505);
    let n = 0;
    for (const o of team) if (n < MAX_LIGHTS) this.lights[n++].set(o.x, o.z, sight);
    this.uniforms.uTeam.value = n;
    for (const f of flares) if (n < MAX_LIGHTS) this.lights[n++].set(f.x, f.z, f.r);
    this.uniforms.uCount.value = n;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
