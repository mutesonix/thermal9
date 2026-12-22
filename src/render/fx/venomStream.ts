import * as THREE from 'three';
import type { AcidGlobEntity } from '../../game/types';

// ============================================================================
// VENOM STREAM: what the Bio-Spitter spits.
// A pressurised jet of liquid, not a ball: it pours out of the mouth for SPRAY seconds, every bit of it flies
// the same arc, and the front of the jet lands exactly when the engine applies the hit (progress = 1). The
// rest keeps pouring in behind it. Near the mouth it is one smooth cord; further out it wavers, necks and
// tears into strands, and drops fall off it. All motion is a function of time in the vertex shader.
// ============================================================================

/** seconds the spitter keeps spraying */
const SPRAY = 0.42;
const SEGMENTS = 56;
const MAX_STREAMS = 40;
const MOUTH_Y = 1.5;

/** strands of one jet: half-width (m), how far they wander from the middle line (m) */
const STRANDS: readonly [number, number][] = [
  [0.15, 0.16],
  [0.07, 0.5],
  [0.055, 0.68],
];
const DROPS = 18;

/** flight shared by strands and drops */
const FLIGHT = /* glsl */ `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec3 aTime; // x: seconds since the spit, y: flight time, z: seed
  uniform float uSpray;

  float wave(float s, float seed) {
    return sin(s * 23.0 + seed * 6.3) * 0.55 + sin(s * 51.0 + seed * 17.1) * 0.3 + sin(s * 97.0 + seed * 31.7) * 0.15;
  }
  /** u: 0 at the mouth .. 1 at the target */
  vec3 flight(float u) {
    float lift = 0.5 + 0.075 * distance(aFrom.xz, aTo.xz);
    return mix(aFrom, aTo, u) + vec3(0.0, lift * 4.0 * u * (1.0 - u), 0.0);
  }
  vec3 heading(float u) {
    return normalize(flight(u + 0.01) - flight(u - 0.01));
  }
`;

const STRAND_VERT = /* glsl */ `
  ${FLIGHT}
  attribute vec2 aStrand; // x: half-width, y: wander
  varying float vAcross;
  varying float vU;
  varying float vS;
  varying float vSeed;
  varying float vThin;

  // s = when this bit of liquid left the mouth, so bends and lumps travel with the liquid
  vec3 place(float u, vec3 side, vec3 up) {
    float s = aTime.x - u * aTime.y;
    float loose = aStrand.y * smoothstep(0.0, 0.7, u);
    return flight(u) + side * wave(s, aTime.z) * loose + up * wave(s + 3.1, aTime.z * 1.7) * loose * 0.6;
  }

  void main() {
    float head = min(1.0, aTime.x / aTime.y);
    float tail = clamp((aTime.x - uSpray) / aTime.y, 0.0, 1.0);
    float k = position.y;
    float u = mix(tail, head, k);
    float s = aTime.x - u * aTime.y;

    vec3 dir = heading(u);
    vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(side, dir);
    vec3 p = place(u, side, up);
    vec3 along = normalize(place(u + 0.012, side, up) - place(u - 0.012, side, up));
    vec3 across = normalize(cross(along, cameraPosition - p));

    // lumps, a swollen front while it flies, and a drawn-out end once the mouth has closed
    float w = aStrand.x * (0.75 + 0.4 * wave(s * 1.6, aTime.z + 2.0)) * mix(0.55, 1.15, smoothstep(0.0, 0.35, u));
    float flying = 1.0 - step(1.0, head);
    float len = (head - tail) * aTime.y;
    float toHead = (head - u) * aTime.y;
    w *= 1.0 + 0.7 * flying * exp(-toHead * 40.0);
    w *= mix(1.0, smoothstep(0.0, 0.025, toHead), flying);
    if (tail > 0.0) w *= smoothstep(0.0, 0.14, k * len);

    vAcross = position.x;
    vU = u;
    vS = s;
    vSeed = aTime.z;
    vThin = 1.0 - smoothstep(0.06, 0.15, aStrand.x);
    gl_Position = projectionMatrix * viewMatrix * vec4(p + across * position.x * w, 1.0);
  }
`;

const STRAND_FRAG = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uEdge;
  varying float vAcross;
  varying float vU;
  varying float vS;
  varying float vSeed;
  varying float vThin;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
  void main() {
    // the cord necks and then tears as it travels; thin strands tear first
    float n = noise(vS * 62.0 + vSeed * 91.0) * 0.7 + noise(vS * 140.0 + vSeed * 13.0) * 0.3;
    float tear = smoothstep(0.35, 1.0, vU) * 0.42 + vThin * 0.2 * smoothstep(0.08, 0.4, vU);
    float neck = smoothstep(tear - 0.12, tear + 0.16, n + 0.02);
    float x = abs(vAcross) / max(neck, 0.001);
    float a = (1.0 - smoothstep(0.72, 1.0, x)) * step(0.02, neck);
    if (a < 0.01) discard;
    // round body: hot in the middle, cooler skin, a wet streak off centre
    float body = sqrt(max(0.0, 1.0 - x * x));
    float wet = exp(-pow((vAcross / max(neck, 0.001) - 0.3) * 5.0, 2.0)) * 0.25;
    vec3 col = mix(uEdge, uCore, clamp(body * (0.8 + 0.35 * n) + wet - 0.12 * vU, 0.0, 1.0));
    gl_FragColor = vec4(col, a * mix(0.96, 0.8, vThin));
    #include <colorspace_fragment>
  }
`;

const DROP_VERT = /* glsl */ `
  ${FLIGHT}
  attribute vec4 aDrop; // x: 0..1 when it left the mouth, y: where it lets go of the jet, z, w: random
  varying vec2 vP;
  void main() {
    float t = aTime.x - aDrop.x * uSpray;
    float u = t / aTime.y;
    float free = max(0.0, u - aDrop.y) * aTime.y; // seconds since it let go
    vec3 dir = heading(clamp(u, 0.0, 1.0));
    vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
    float drift = (aDrop.z - 0.5) * 2.0;
    vec3 p = flight(min(u, 1.0));
    p += side * drift * (0.12 + free * 2.2);
    p.y += (aDrop.w - 0.5) * 0.25 - 7.0 * free * free;
    float shown = step(0.02, u) * step(u, 1.0) * step(0.04, p.y);
    vec3 vel = normalize(dir + vec3(0.0, -free * 1.4, 0.0) + side * drift * 0.12);
    vec3 across = normalize(cross(vel, cameraPosition - p));
    float size = mix(0.035, 0.085, aDrop.w) * shown;
    vP = position.xy;
    p += across * position.x * size + vel * position.y * size * 2.6;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const DROP_FRAG = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uEdge;
  varying vec2 vP;
  void main() {
    // teardrop: round front, drawn-out back
    float r = length(vec2(vP.x * mix(2.2, 1.0, smoothstep(-1.0, 0.5, vP.y)), vP.y));
    float a = 1.0 - smoothstep(0.75, 1.0, r);
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(uCore, uEdge, r * r), a * 0.92);
    #include <colorspace_fragment>
  }
`;

interface Stream {
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  flight: number;
  seed: number;
}

/** one instanced draw: `per` instances for every stream, each with the stream's flight plus its own constants */
class StreamLayer {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private from: THREE.InstancedBufferAttribute;
  private to: THREE.InstancedBufferAttribute;
  private time: THREE.InstancedBufferAttribute;

  constructor(shape: THREE.BufferGeometry, readonly mat: THREE.ShaderMaterial, private per: number, name: string, itemSize: number, own: (i: number) => readonly number[]) {
    const n = MAX_STREAMS * per;
    this.geo.index = shape.index;
    this.geo.setAttribute('position', shape.attributes.position);
    const attr = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.geo.setAttribute('aFrom', (this.from = attr(3)));
    this.geo.setAttribute('aTo', (this.to = attr(3)));
    this.geo.setAttribute('aTime', (this.time = attr(3)));
    const constants = new Float32Array(n * itemSize);
    for (let i = 0; i < n; i++) constants.set(own(i % per), i * itemSize);
    this.geo.setAttribute(name, new THREE.InstancedBufferAttribute(constants, itemSize));
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; // placed in the shader
    this.mesh.renderOrder = 5;
  }

  write(streams: Iterable<Stream>) {
    let i = 0;
    for (const s of streams) {
      for (let k = 0; k < this.per && i < MAX_STREAMS * this.per; k++, i++) {
        this.from.setXYZ(i, s.from.x, s.from.y, s.from.z);
        this.to.setXYZ(i, s.to.x, s.to.y, s.to.z);
        this.time.setXYZ(i, s.t, s.flight, s.seed + k * 0.37);
      }
    }
    this.geo.instanceCount = i;
    if (i) this.from.needsUpdate = this.to.needsUpdate = this.time.needsUpdate = true;
  }
}

export class VenomStreamSystem {
  private streams = new Map<number, Stream>();
  private uniforms = { uSpray: { value: SPRAY }, uCore: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() } };
  private layers: StreamLayer[];

  constructor(scene: THREE.Scene) {
    const material = (vertexShader: string, fragmentShader: string) =>
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const ribbon = new THREE.PlaneGeometry(2, 1, 2, SEGMENTS).translate(0, 0.5, 0); // x: -1..1 across, y: 0 tail .. 1 head
    this.layers = [
      new StreamLayer(ribbon, material(STRAND_VERT, STRAND_FRAG), STRANDS.length, 'aStrand', 2, (k) => STRANDS[k]),
      new StreamLayer(new THREE.PlaneGeometry(2, 2), material(DROP_VERT, DROP_FRAG), DROPS, 'aDrop', 4, (k) => [
        (k + Math.random()) / DROPS,
        0.1 + Math.random() * 0.7,
        Math.random(),
        Math.random(),
      ]),
    ];
    for (const l of this.layers) scene.add(l.mesh);
  }

  /**
   * @param dt game seconds since the last frame (0 while paused)
   * @param onStart called once per spit, at the mouth
   * @param onPour called every frame while a jet is still pouring onto its target; (dx, dz) = its direction
   */
  update(
    dt: number,
    globs: readonly AcidGlobEntity[],
    nvg: boolean,
    onStart: (x: number, y: number, z: number, dx: number, dz: number) => void,
    onPour: (x: number, y: number, z: number, dx: number, dz: number) => void
  ) {
    this.uniforms.uCore.value.set(nvg ? 0xc4ffb4 : 0xffffff);
    this.uniforms.uEdge.value.set(nvg ? 0x3f8a3c : 0x9a9a9a);

    const inFlight = new Set<number>();
    for (const g of globs) {
      inFlight.add(g.id);
      let s = this.streams.get(g.id);
      if (!s) {
        const dist = Math.hypot(g.targetX - g.startX, g.targetZ - g.startZ) || 1;
        const dx = (g.targetX - g.startX) / dist;
        const dz = (g.targetZ - g.startZ) / dist;
        s = {
          from: new THREE.Vector3(g.startX + dx * 0.3, MOUTH_Y, g.startZ + dz * 0.3),
          to: new THREE.Vector3(g.targetX, g.targetOpId !== null ? 1.0 : 0.4, g.targetZ),
          t: 0,
          flight: g.duration,
          seed: (g.id * 0.618) % 1,
        };
        this.streams.set(g.id, s);
        onStart(s.from.x, s.from.y, s.from.z, dx, dz);
      }
      s.t = g.progress * g.duration;
    }
    for (const [id, s] of this.streams) {
      if (inFlight.has(id)) continue;
      // the hit has landed: the liquid still in the air follows it in
      const before = s.t;
      s.t += dt;
      // gone from the engine long before it could land (mission left, new game), or all of it has landed
      if (before < s.flight * 0.8 || s.t > s.flight + SPRAY) {
        this.streams.delete(id);
        continue;
      }
      if (dt > 0) {
        const len = Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z) || 1;
        onPour(s.to.x, s.to.y, s.to.z, (s.to.x - s.from.x) / len, (s.to.z - s.from.z) / len);
      }
    }
    for (const l of this.layers) l.write(this.streams.values());
  }
}
