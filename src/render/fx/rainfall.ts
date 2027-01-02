import * as THREE from 'three';
import { windField } from './windField';

/**
 * Rain round the drone's look point, on rainy nights and in the storm event. Streaks and splashes are placed by the
 * vertex shader, so a downpour costs no work on the CPU. The wind (windField.steady) slants it.
 */
const BOX = new THREE.Vector3(84, 30, 104);
const FALL = 27;

export class Rainfall {
  readonly group = new THREE.Group();
  private uniforms = {
    uBox: { value: BOX },
    uCenter: { value: new THREE.Vector3() },
    /** how far the drops have come, and which way one streak points (m) */
    uMoved: { value: new THREE.Vector3() },
    uStreak: { value: new THREE.Vector3(0, -1.5, 0) },
    uLevel: { value: 0 },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0x9a9a9a) },
    uOpacity: { value: 0.19 },
  };

  constructor(lite: boolean) {
    this.group.name = 'Rainfall';
    const streaks = lite ? 1600 : 4200;
    const splashes = lite ? 300 : 1100;
    const line = new THREE.BufferGeometry();
    const P = new Float32Array(streaks * 6);
    const S = new Float32Array(streaks * 4);
    for (let i = 0; i < streaks; i++) {
      const p = [Math.random() * BOX.x, Math.random() * BOX.y, Math.random() * BOX.z];
      P.set([...p, ...p], i * 6);
      const rank = Math.random();
      S.set([0, rank, 1, rank], i * 4);
    }
    line.setAttribute('position', new THREE.BufferAttribute(P, 3));
    line.setAttribute('aSeed', new THREE.BufferAttribute(S, 2));
    const dots = new THREE.BufferGeometry();
    const Q = new Float32Array(splashes * 3);
    const T = new Float32Array(splashes * 2);
    for (let i = 0; i < splashes; i++) {
      Q.set([Math.random() * BOX.x, 0.06, Math.random() * BOX.z], i * 3);
      T.set([Math.random(), Math.random()], i * 2);
    }
    dots.setAttribute('position', new THREE.BufferAttribute(Q, 3));
    dots.setAttribute('aSeed', new THREE.BufferAttribute(T, 2));
    const look = { uniforms: this.uniforms, transparent: true, depthWrite: false };
    const head = /* glsl */ `
      attribute vec2 aSeed;
      uniform vec3 uBox, uCenter, uMoved, uStreak;
      uniform float uLevel, uTime;
      varying float vA;
      vec3 wrap(vec3 p) { vec3 o = vec3(uCenter.x - uBox.x * 0.5, 0.0, uCenter.z - uBox.z * 0.5); return mod(p - o, uBox) + o; }
      const vec4 OUT = vec4(2.0, 2.0, 2.0, 1.0);`;
    const frag = 'uniform vec3 uColor; uniform float uOpacity; varying float vA; void main() { gl_FragColor = vec4(uColor, vA * uOpacity); }';
    this.add(
      new THREE.LineSegments(line, new THREE.ShaderMaterial({
        ...look,
        vertexShader: `${head}
          void main() {
            vA = 1.0 - 0.6 * aSeed.x;
            vec3 p = wrap(position + uMoved) - uStreak * aSeed.x * (0.7 + 0.6 * aSeed.y);
            gl_Position = aSeed.y > uLevel ? OUT : projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: frag,
      }))
    );
    this.add(
      new THREE.Points(dots, new THREE.ShaderMaterial({
        ...look,
        vertexShader: `${head}
          void main() {
            // each spot splashes a few times a second, somewhere else every time
            float t = uTime * 3.2 + aSeed.x * 7.0;
            float n = floor(t);
            float age = fract(t);
            vec3 p = wrap(position + vec3(fract(sin(n * 12.9 + aSeed.y * 78.2) * 437.5) * uBox.x, 0.0, fract(sin(n * 39.3 + aSeed.x * 11.1) * 437.5) * uBox.z));
            p.y = 0.06;
            vA = (1.0 - age) * 1.6;
            gl_PointSize = 1.0 + age * 1.2;
            gl_Position = aSeed.y > uLevel || age > 0.45 ? OUT : projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: frag,
      }))
    );
  }

  private add(o: THREE.LineSegments | THREE.Points) {
    o.frustumCulled = false; // always round the look point
    o.renderOrder = 21; // over the veil that hides the distance
    this.group.add(o);
  }

  /** `level` 0..1: share of the drops that fall */
  update(dt: number, level: number, nvg: boolean, center: { x: number; z: number }) {
    this.group.visible = level > 0.01;
    if (!this.group.visible) return;
    const u = this.uniforms;
    const w = windField.steady;
    const gust = windField.gust(center.x, center.z);
    // the air is faster up there than along the ground
    const v = u.uStreak.value.set(w.x * 1.7 * gust, -FALL, w.z * 1.7 * gust);
    u.uMoved.value.addScaledVector(v, dt);
    for (const k of ['x', 'y', 'z'] as const) u.uMoved.value[k] %= BOX[k];
    v.multiplyScalar(0.085);
    u.uCenter.value.set(center.x, 0, center.z);
    u.uTime.value = (u.uTime.value + dt) % 500;
    u.uLevel.value = level;
    u.uColor.value.setHex(nvg ? 0x8fb096 : 0xd8d8d8);
    u.uOpacity.value = (nvg ? 0.34 : 0.5) + 0.16 * windField.storm;
  }

  /** everything drawn once, for the shader warm-up */
  show(level: number) {
    this.uniforms.uLevel.value = level;
    this.group.visible = level > 0;
  }
}
