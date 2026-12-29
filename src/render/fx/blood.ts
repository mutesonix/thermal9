// BLOOD (Tawan, 2026-12-29: do the blood again, and make it beautiful). Everything follows the shot and the wind:
//  - in the air: torn sheets and strands that stretch along their own flight and break up, and drops that fall
//    with drag against the moving air (windField.ts), so a blast or a rotor blows them away
//  - on the ground: every big drop leaves the mark its flight would leave (round when it falls, a long tail when
//    it skims in), the spray lands outward from the wound, and pools creep out from under a body
//  - on the sensor: fresh blood is as hot as the body, thin rims cool first and the thick middle glows longest,
//    then it is a little colder than the road. In night vision and on CCTV it is dark, wet and slowly dries
// One draw call for the air and one for the ground, whatever the number of wounds. Picture only.
import * as THREE from 'three';
import { THERMAL_HAZE } from '../thermalShaders';
import { windField } from './windField';

const GRAVITY = 11;
const CELL = 256;
const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
/** bell curve, about -1..1 */
const bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;

// ---------------------------------------------------------------------------- shapes
// The atlases hold thickness, not colour: soft stamps add up like drops running together, and the shaders cut
// the outline out of it. Raising the cut tears a sheet into strands and the strands into drops.

type Pen = { dot: (u: number, v: number, r: number, a: number) => void; rand: () => number; bell: () => number };

function atlas(cols: number, rows: number, seed: number, draw: ((p: Pen) => void)[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = cols * CELL;
  c.height = rows * CELL;
  const ctx = c.getContext('2d')!;
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 64;
  const sx = stamp.getContext('2d')!;
  const g = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${Math.pow(1 - (i / 8) ** 2, 2)})`);
  sx.fillStyle = g;
  sx.fillRect(0, 0, 64, 64);
  ctx.globalCompositeOperation = 'lighter';
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  draw.forEach((fn, i) => {
    const x0 = (i % cols) * CELL;
    const y0 = Math.floor(i / cols) * CELL;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4);
    ctx.clip();
    fn({
      dot: (u, v, r, a) => {
        ctx.globalAlpha = Math.min(1, a);
        const R = r * CELL;
        ctx.drawImage(stamp, x0 + u * CELL - R, y0 + (1 - v) * CELL - R, R * 2, R * 2);
      },
      rand,
      bell: () => (rand() + rand() + rand()) / 1.5 - 1,
    });
    ctx.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** a thread of liquid from (u, v) along `ang` (0 = +v): it necks, breaks and ends in a bead */
function strand(p: Pen, u: number, v: number, ang: number, len: number, r: number, bend = 0) {
  const n = Math.ceil(len / (r * 0.35)) + 2;
  const wave = p.rand() * 6.3;
  let a = ang;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const neck = 0.62 + 0.38 * Math.sin(wave + k * 11) - k * 0.35;
    if (neck > 0.1) p.dot(u, v, r * (0.45 + 0.7 * neck), 0.5 * neck);
    a += (bend * len) / n;
    u += Math.sin(a) * (len / n);
    v += Math.cos(a) * (len / n);
  }
  p.dot(u, v, r * 1.15, 0.95);
}

/** spray that came in low along +v; the wound is at (0.5, 0.14) */
const spray = (strands: number, fan: number, mass: number) => (p: Pen) => {
  // no round puddle at the root: a ragged streak that widens into the threads
  for (let i = 0; i < 26; i++) {
    const d = p.rand() ** 1.3 * 0.26 * mass;
    const a = p.bell() * fan * 0.9;
    p.dot(0.5 + Math.sin(a) * d, 0.13 + Math.cos(a) * d, 0.018 + p.rand() * 0.045, 0.34);
  }
  for (let i = 0; i < strands; i++) {
    const a = p.bell() * fan;
    strand(p, 0.5 + a * 0.05, 0.14 + p.rand() * 0.05, a, 0.14 + p.rand() ** 1.5 * 0.52, 0.007 + p.rand() ** 1.6 * 0.02, p.bell() * 0.8);
  }
  for (let i = 0; i < 70; i++) {
    // drops thrown past the threads: longer tails the farther they flew
    const a = p.bell() * fan * 1.25;
    const d = 0.2 + p.rand() ** 0.8 * 0.6;
    const r = 0.004 + p.rand() ** 3 * 0.018;
    const u = 0.5 + Math.sin(a) * d;
    const v = 0.14 + Math.cos(a) * d;
    for (let k = 0; k < 5; k++) p.dot(u + Math.sin(a) * r * k * d * 1.6, v + Math.cos(a) * r * k * d * 1.6, r * (1.3 - k * 0.2), 0.8);
  }
};
/** something burst right above */
const burst = (p: Pen) => {
  for (let i = 0; i < 26; i++) p.dot(0.5 + p.bell() * 0.13, 0.5 + p.bell() * 0.13, 0.04 + p.rand() * 0.08, 0.36);
  for (let i = 0; i < 30; i++) {
    const a = p.rand() * 6.283;
    strand(p, 0.5 + Math.sin(a) * 0.08, 0.5 + Math.cos(a) * 0.08, a, 0.07 + p.rand() ** 1.6 * 0.26, 0.01 + p.rand() * 0.022, p.bell());
  }
  for (let i = 0; i < 80; i++) {
    const a = p.rand() * 6.283;
    const d = 0.18 + p.rand() * 0.27;
    p.dot(0.5 + Math.sin(a) * d, 0.5 + Math.cos(a) * d, 0.005 + p.rand() ** 3 * 0.02, 0.9);
  }
};
/** a single drop; `tail` 0 = fell straight down */
const drop = (tail: number, satellites: number) => (p: Pen) => {
  const v0 = 0.5 - tail * 0.22;
  for (let i = 0; i < 7; i++) p.dot(0.5 + p.bell() * 0.035, v0 + p.bell() * 0.035, 0.13 + p.rand() * 0.05, 0.4);
  if (tail) for (let i = 0; i < 26; i++) p.dot(0.5 + p.bell() * 0.02, v0 + (i / 26) * 0.55 * tail, 0.12 * (1 - i / 27) + 0.012, 0.5);
  else for (let i = 0; i < 11; i++) strand(p, 0.5, 0.5, (i / 11) * 6.283 + p.bell() * 0.2, 0.15 + p.rand() * 0.09, 0.018);
  for (let i = 0; i < satellites; i++) {
    const a = tail ? p.bell() * 0.6 : p.rand() * 6.283;
    const d = 0.22 + p.rand() * 0.2;
    p.dot(0.5 + Math.sin(a) * d, v0 + Math.cos(a) * d, 0.012 + p.rand() * 0.022, 0.9);
  }
};
/** thickness of a puddle: the outline creeps down its slope as it fills, so it spreads in lobes */
const pool = (p: Pen) => {
  for (let i = 0; i < 34; i++) {
    const a = p.rand() * 6.283;
    const d = p.rand() * 0.2;
    p.dot(0.5 + Math.sin(a) * d, 0.5 + Math.cos(a) * d, 0.11 + p.rand() * 0.13, 0.1);
  }
  for (let i = 0; i < 9; i++) {
    const a = p.rand() * 6.283;
    strand(p, 0.5, 0.5, a, 0.2 + p.rand() * 0.14, 0.05, p.bell() * 2);
  }
};
/** in the air: a sheet thrown along +v from (0.5, 0.06), already full of holes */
const sheet = (fan: number) => (p: Pen) => {
  for (let i = 0; i < 40; i++) {
    const a = p.bell() * fan;
    const d = p.rand() * 0.36;
    p.dot(0.5 + Math.sin(a) * d, 0.1 + Math.cos(a) * d, 0.03 + d * 0.13, 0.24);
  }
  for (let i = 0; i < 26; i++) {
    const a = p.bell() * fan;
    strand(p, 0.5, 0.08, a, 0.3 + p.rand() * 0.5, 0.012 + p.rand() * 0.016, p.bell() * 0.9);
  }
  for (let i = 0; i < 46; i++) {
    const a = p.bell() * fan * 1.15;
    const d = 0.35 + p.rand() * 0.48;
    p.dot(0.5 + Math.sin(a) * d, 0.08 + Math.cos(a) * d, 0.006 + p.rand() ** 2 * 0.02, 0.9);
  }
};
/** in the air: one drop, blunt nose at the top */
const tear = (p: Pen) => {
  for (let i = 0; i < 22; i++) p.dot(0.5, 0.12 + (i / 22) * 0.6, 0.05 + (i / 22) * 0.17, 0.3);
  p.dot(0.5, 0.72, 0.24, 0.9);
};
/** in the air: a wet string with beads */
const string = (p: Pen) => {
  strand(p, 0.42 + p.rand() * 0.16, 0.1, p.bell() * 0.3, 0.7, 0.05, p.bell() * 1.6);
  strand(p, 0.5, 0.2, p.bell() * 0.4, 0.45, 0.035, p.bell() * 2);
};

const GROUND_CELLS = { spray: [0, 1, 2, 3], heavy: [4, 5], burst: [6, 7], round: [8, 9], tail: [10, 11], pool: [12, 13, 14, 15] };
const AIR_CELLS = { sheet: [0, 1, 2, 3], tear: 4, string: [5, 6, 7] };
const pick = (l: readonly number[]) => l[Math.floor(Math.random() * l.length)];

const groundAtlas = () =>
  atlas(4, 4, 7919, [spray(24, 0.6, 0.8), spray(30, 0.75, 0.9), spray(20, 0.45, 0.8), spray(28, 0.9, 1), spray(46, 0.75, 1.4), spray(52, 0.95, 1.5), burst, burst, drop(0, 5), drop(0, 12), drop(1, 0), drop(0.8, 6), pool, pool, pool, pool]);
const airAtlas = () => atlas(4, 2, 104729, [sheet(0.5), sheet(0.75), sheet(0.35), sheet(0.6), tear, string, string, string]);

// ---------------------------------------------------------------------------- shaders
const SHADE = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uNvg;
  uniform vec3 uHaze;
  uniform vec2 uCells;
  /** wet look for the cameras that see light: thickness as a surface, lit from above and a little to the side */
  vec3 wet(vec2 uv, float h, float gloss) {
    vec2 px = 1.6 / (uCells * ${CELL.toFixed(1)});
    vec2 g = vec2(texture2D(uMap, uv + vec2(px.x, 0.0)).a, texture2D(uMap, uv + vec2(0.0, px.y)).a) - h;
    vec3 n = normalize(vec3(-g * 3.0, 0.6));
    float spec = pow(max(dot(n, normalize(vec3(0.35, 0.5, 0.8))), 0.0), 22.0);
    vec3 thin = vec3(0.34, 0.02, 0.014);
    vec3 deep = vec3(0.13, 0.006, 0.005);
    return mix(thin, deep, smoothstep(0.2, 0.95, h)) * (0.75 + 0.5 * n.y) + vec3(0.5, 0.42, 0.4) * spec * gloss * 0.3;
  }
  float haze(float heat, vec3 w) {
    float hz = 1.0 - exp(-pow(uHaze.x * max(0.0, -w.z - 8.0), 2.0));
    return mix(mix(heat, uHaze.y, clamp(hz, 0.0, 1.0)), 0.3, uHaze.z);
  }
`;

const GROUND_VERT = /* glsl */ `
  attribute vec4 aPlace; // x, z, heading, birth
  attribute vec4 aShape; // width, length, cell, life
  attribute vec4 aLook;  // heat, seconds to spread, seed, 1 = pool
  uniform float uTime;
  uniform vec2 uCells;
  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec3 vW;
  varying vec4 vLook;
  varying vec2 vAge;
  void main() {
    float age = uTime - aPlace.w;
    vAge = vec2(age, aShape.w);
    vLook = aLook;
    vLocal = uv;
    vUv = (vec2(mod(aShape.z, uCells.x), uCells.y - 1.0 - floor(aShape.z / uCells.x)) + uv) / uCells;
    vec2 p = position.xy * aShape.xy * step(age, aShape.w);
    float s = sin(aPlace.z), c = cos(aPlace.z);
    vW = vec3(aPlace.x + p.x * c + p.y * s, 0.046, aPlace.y - p.x * s + p.y * c);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const GROUND_FRAG = /* glsl */ `
  ${SHADE}
  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec3 vW;
  varying vec4 vLook;
  varying vec2 vAge;
  void main() {
    float h = texture2D(uMap, vUv).a;
    float grow = clamp(vAge.x / max(vLook.y, 0.01), 0.0, 1.0);
    float cut = 0.16;
    float land = 1.0;
    if (vLook.w > 0.5) cut = mix(0.98, 0.17, 1.0 - pow(1.0 - grow, 2.2)); // the puddle fills
    else land = smoothstep(0.0, 0.16, grow * 1.25 - distance(vLocal, vec2(0.5, 0.14))); // the far drops land last
    float a = smoothstep(cut, cut + 0.2, h) * land;
    a *= 1.0 - smoothstep(vAge.y * 0.86, vAge.y, vAge.x);
    if (a < 0.01) discard;
    float thick = smoothstep(cut, 1.0, h);
    if (uNvg > 0.5) {
      float dry = smoothstep(5.0, 24.0, vAge.x);
      gl_FragColor = vec4(wet(vUv, h, 1.0 - dry) * mix(1.0, 0.72, dry), a * 0.94);
      return;
    }
    // a film cools in seconds, a puddle takes its time; wet asphalt ends up colder than dry
    float warm = exp(-vAge.x / mix(3.5, 15.0, thick));
    float heat = mix(0.215, vLook.x * mix(0.6, 0.9, thick * (2.0 - thick)), warm);
    gl_FragColor = vec4(vec3(haze(heat, vW)), a * mix(0.72, 0.95, warm));
  }
`;

const AIR_VERT = /* glsl */ `
  attribute vec4 aPos; // xyz, length
  attribute vec4 aDir; // flight direction, width
  attribute vec4 aAir; // cell, heat, alpha, cut
  uniform vec2 uCells;
  varying vec2 vUv;
  varying vec3 vW;
  varying vec4 vAir;
  void main() {
    vAir = aAir;
    vUv = (vec2(mod(aAir.x, uCells.x), uCells.y - 1.0 - floor(aAir.x / uCells.x)) + uv) / uCells;
    vec3 side = cross(aDir.xyz, cameraPosition - aPos.xyz);
    side /= max(length(side), 1e-4);
    vW = aPos.xyz + aDir.xyz * position.y * aPos.w + side * position.x * aDir.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;
const AIR_FRAG = /* glsl */ `
  ${SHADE}
  varying vec2 vUv;
  varying vec3 vW;
  varying vec4 vAir;
  void main() {
    float h = texture2D(uMap, vUv).a;
    float a = smoothstep(vAir.w, vAir.w + 0.16, h) * vAir.z * mix(0.55, 1.0, smoothstep(0.2, 0.75, h)); // thin sheets let light through
    if (a < 0.01) discard;
    if (uNvg > 0.5) gl_FragColor = vec4(wet(vUv, h, 1.0) * 1.25, a);
    else gl_FragColor = vec4(vec3(haze(vAir.y * mix(0.46, 0.9, h * h), vW)), a);
  }
`;

// ---------------------------------------------------------------------------- the field
interface Fluid {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** width, m */
  size: number;
  cell: number;
  age: number;
  life: number;
  heat: number;
  /** 0 = a drop, else how long a sheet or string gets (m) */
  reach: number;
  /** how strongly the air holds it back, per m */
  drag: number;
}
interface Vein {
  at: (out: THREE.Vector3) => boolean;
  dir: THREE.Vector3;
  left: number;
  total: number;
  rate: number;
  owed: number;
  beat: number;
}

export interface BloodLimits {
  air: number;
  /** marks of single drops / sprays and pools: apart, so a long burst cannot wash the pools away */
  drops: number;
  marks: number;
}

export class BloodField {
  public readonly group = new THREE.Group();
  private fluids: Fluid[] = [];
  private veins: Vein[] = [];
  private time = 0;
  private nextDrop = 0;
  private nextMark = 0;
  private recent: { x: number; z: number; t: number }[] = [];
  private groundTex = groundAtlas();
  private airTex = airAtlas();
  private uTime = { value: 0 };
  private uNvg = { value: 0 };
  private ground: { geo: THREE.InstancedBufferGeometry; mat: THREE.ShaderMaterial; place: THREE.InstancedBufferAttribute; shape: THREE.InstancedBufferAttribute; look: THREE.InstancedBufferAttribute };
  private air: { geo: THREE.InstancedBufferGeometry; mat: THREE.ShaderMaterial; pos: THREE.InstancedBufferAttribute; dir: THREE.InstancedBufferAttribute; look: THREE.InstancedBufferAttribute };
  private wind = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(
    private limits: BloodLimits,
    /** a warm cloud of fine droplets: the renderer's own smoke, so it curls with the wind too */
    private mist: (x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, alpha: number) => void
  ) {
    this.group.name = 'Blood';
    const quad = new THREE.PlaneGeometry(1, 1);
    const make = (n: number) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = quad.index;
      geo.setAttribute('position', quad.getAttribute('position'));
      geo.setAttribute('uv', quad.getAttribute('uv'));
      const add = (name: string) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute(name, a);
        return a;
      };
      return { geo, add };
    };
    const material = (vertexShader: string, fragmentShader: string, map: THREE.Texture, cells: [number, number], ground: boolean) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { uMap: { value: map }, uCells: { value: new THREE.Vector2(...cells) }, uNvg: this.uNvg, uTime: this.uTime, uHaze: THERMAL_HAZE },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: ground,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    const n = limits.drops + limits.marks;
    const g = make(n);
    this.ground = { geo: g.geo, mat: material(GROUND_VERT, GROUND_FRAG, this.groundTex, [4, 4], true), place: g.add('aPlace'), shape: g.add('aShape'), look: g.add('aLook') };
    for (let i = 0; i < n; i++) this.ground.shape.setW(i, -1); // unused: folded away by the vertex shader
    g.geo.instanceCount = n;
    const a = make(limits.air);
    this.air = { geo: a.geo, mat: material(AIR_VERT, AIR_FRAG, this.airTex, [4, 2], false), pos: a.add('aPos'), dir: a.add('aDir'), look: a.add('aAir') };
    a.geo.instanceCount = 0;
    const lying = new THREE.Mesh(g.geo, this.ground.mat);
    lying.renderOrder = 1.5; // over the stains, seams and water marks of the road, under smoke and flashes
    const flying = new THREE.Mesh(a.geo, this.air.mat);
    flying.renderOrder = 2.5;
    for (const m of [lying, flying]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  // ---------------------------------------------------------------- what happens to bodies
  /** a round goes through: `power` 0..1 */
  public hit(x: number, y: number, z: number, dx: number, dz: number, power: number) {
    const l = Math.hypot(dx, dz);
    if (l < 0.01) {
      const a = rnd(6.283);
      dx = Math.sin(a);
      dz = Math.cos(a);
    } else {
      dx /= l;
      dz /= l;
    }
    const ex = x + dx * 0.16;
    const ez = z + dz * 0.16;
    const sheets = 1 + Math.round(power * 2);
    for (let i = 0; i < sheets; i++) {
      const side = bell() * 0.35;
      const v = 2.4 + power * 2.6 + rnd(1.4);
      this.fly(ex, y + bell() * 0.12, ez, (dx - dz * side) * v, 0.5 + rnd(1.5) * (0.6 + power), (dz + dx * side) * v, 0.42 + power * 0.5 + rnd(0.2), pick(AIR_CELLS.sheet), 0.24 + rnd(0.14) + power * 0.08, 0.7 + power * 0.8 + rnd(0.3));
    }
    // a little comes back at the shooter
    this.fly(x - dx * 0.16, y, z - dz * 0.16, -dx * 1.4, 0.6, -dz * 1.4, 0.26, pick(AIR_CELLS.sheet), 0.16, 0.35);
    const drops = Math.round(6 + power * 12);
    for (let i = 0; i < drops; i++) {
      const v = 1.5 + Math.random() ** 1.7 * (7 + power * 5);
      const side = bell() * 0.5;
      this.drop(ex, y + bell() * 0.12, ez, (dx - dz * side) * v, rnd(-0.4, 2.6 + power * 1.2), (dz + dx * side) * v, 0.045 + Math.random() ** 3 * 0.09);
    }
    this.mist(ex + dx * 0.2, y, ez + dz * 0.2, dx * (1.8 + power * 1.4), 0.3, dz * (1.8 + power * 1.4), 0.75 + power * 0.8, 0.26 + power * 0.2);
    // the spray on the road; several rounds into one body run together instead of piling up
    const near = this.recent.some((q) => this.time - q.t < 1.6 && Math.hypot(q.x - x, q.z - z) < 0.5);
    if (near && Math.random() < 0.7) return;
    this.recent.push({ x, z, t: this.time });
    if (this.recent.length > 24) this.recent.shift();
    const len = (1.25 + power * 1.3) * rnd(0.85, 1.2);
    this.mark(x + dx * (0.3 + len * 0.36), z + dz * (0.3 + len * 0.36), len * rnd(0.62, 0.85), len, Math.atan2(dx, dz) + bell() * 0.12, pick(power > 0.6 ? GROUND_CELLS.heavy : GROUND_CELLS.spray), 34, 0.95, 0.22, false);
  }

  /** a body comes apart */
  public burst(x: number, y: number, z: number, dx: number, dz: number, size: number) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283 + rnd(0.5);
      const v = rnd(2.2, 4.6) * Math.sqrt(size);
      this.fly(x, y + bell() * 0.3, z, Math.sin(a) * v + dx * 2.2, rnd(1, 4.4), Math.cos(a) * v + dz * 2.2, rnd(0.7, 1.15) * size, pick(AIR_CELLS.sheet), rnd(0.34, 0.6), rnd(1, 1.8) * size);
    }
    for (let i = 0; i < 12; i++) {
      const a = rnd(6.283);
      const v = rnd(2, 5);
      this.fly(x, y, z, Math.sin(a) * v + dx * 2, rnd(2, 5.5), Math.cos(a) * v + dz * 2, rnd(0.14, 0.26), pick(AIR_CELLS.string), rnd(0.6, 1), rnd(0.5, 0.9));
    }
    for (let i = 0; i < 60; i++) {
      const a = rnd(6.283);
      const v = rnd(1.5, 8) * Math.sqrt(size);
      this.drop(x, y + bell() * 0.4, z, Math.sin(a) * v + dx * 2, rnd(0.5, 6.5), Math.cos(a) * v + dz * 2, 0.06 + Math.random() ** 2 * 0.12);
    }
    for (let i = 0; i < 3; i++) this.mist(x, y + 0.2, z, dx * 1.4 + bell(), 0.8, dz * 1.4 + bell(), 1.9 * size, 0.42);
    const s = rnd(2.5, 3) * size;
    this.mark(x + dx * 0.25, z + dz * 0.25, s, s, rnd(6.283), pick(GROUND_CELLS.burst), 44, 0.97, 0.3, false);
  }

  /** blood creeping out from under a body */
  public pool(x: number, z: number, size: number, delay = 0) {
    this.mark(x, z, size * rnd(0.85, 1.15), size * rnd(0.85, 1.15), rnd(6.283), pick(GROUND_CELLS.pool), 46, 0.92, rnd(7, 11), true, delay);
  }

  /** an open wound that pumps for a while; `at` gives its place and says false when it is gone */
  public bleed(at: (out: THREE.Vector3) => boolean, dir: THREE.Vector3, seconds: number, rate: number) {
    if (this.veins.length > 40) this.veins.shift();
    this.veins.push({ at, dir: dir.clone(), left: seconds, total: seconds, rate, owed: 0, beat: rnd(6.283) });
  }

  /** a wet thing hits the ground at x, z */
  public smear(x: number, z: number, vx: number, vz: number, size: number) {
    const v = Math.hypot(vx, vz);
    this.dropMark(x, z, vx, vz, size, v > 1.2);
  }

  /** one drop on its way */
  public drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) {
    this.add({ x, y, z, vx, vy, vz, size, cell: AIR_CELLS.tear, age: 0, life: 4, heat: 0.97, reach: 0, drag: 0.012 / size });
  }

  private fly(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, cell: number, life: number, reach: number) {
    this.add({ x, y, z, vx, vy, vz, size, cell, age: 0, life, heat: 0.98, reach, drag: 0.35 });
  }

  private add(f: Fluid) {
    if (this.fluids.length >= this.limits.air) {
      if (!f.reach) return;
      this.fluids.shift();
    }
    this.fluids.push(f);
  }

  // ---------------------------------------------------------------- the ground
  private write(i: number, x: number, z: number, w: number, l: number, yaw: number, cell: number, life: number, heat: number, spread: number, pool: boolean, delay: number) {
    const g = this.ground;
    g.place.setXYZW(i, x, z, yaw, this.time + delay);
    g.shape.setXYZW(i, w, l, cell, life);
    g.look.setXYZW(i, heat, spread, Math.random(), pool ? 1 : 0);
    for (const a of [g.place, g.shape, g.look]) {
      a.addUpdateRange(i * 4, 4);
      a.needsUpdate = true;
    }
  }

  private mark(x: number, z: number, w: number, l: number, yaw: number, cell: number, life: number, heat: number, spread: number, pool: boolean, delay = 0) {
    this.write(this.limits.drops + this.nextMark, x, z, w, l, yaw, cell, life, heat, spread, pool, delay);
    this.nextMark = (this.nextMark + 1) % this.limits.marks;
  }

  private dropMark(x: number, z: number, vx: number, vz: number, size: number, skims: boolean) {
    const s = size * rnd(2.4, 3.6);
    this.write(this.nextDrop, x, z, s, skims ? s * rnd(1.4, 2.1) : s, skims ? Math.atan2(vx, vz) : rnd(6.283), pick(skims ? GROUND_CELLS.tail : GROUND_CELLS.round), 24, 0.9, 0.05, false, -0.05);
    this.nextDrop = (this.nextDrop + 1) % this.limits.drops;
  }

  // ---------------------------------------------------------------- every frame
  public update(dt: number, nvg: boolean) {
    this.time += dt;
    this.uTime.value = this.time;
    this.uNvg.value = nvg ? 1 : 0;

    for (let i = this.veins.length - 1; i >= 0; i--) {
      const v = this.veins[i];
      v.left -= dt;
      if (v.left <= 0 || !v.at(this.tmp)) {
        this.veins.splice(i, 1);
        continue;
      }
      // the heart gives up: slower beats, weaker spurts
      const k = v.left / v.total;
      v.beat += dt * (5 + 6 * k);
      const push = Math.max(0, Math.sin(v.beat)) * k;
      v.owed += dt * v.rate * (0.25 + push);
      const p = this.tmp;
      for (; v.owed >= 1; v.owed--) {
        const s = 0.6 + push * 2.2;
        this.drop(p.x, p.y, p.z, v.dir.x * s + bell() * 0.5, v.dir.y * s + rnd(0.7), v.dir.z * s + bell() * 0.5, 0.05 + Math.random() ** 2 * 0.06);
        if (Math.random() < 0.2 * push) this.fly(p.x, p.y, p.z, v.dir.x * s, v.dir.y * s + 0.5, v.dir.z * s, 0.12, pick(AIR_CELLS.string), 0.4, 0.45);
      }
    }

    const { pos, dir, look, geo } = this.air;
    let n = 0;
    for (let i = this.fluids.length - 1; i >= 0; i--) {
      const f = this.fluids[i];
      f.age += dt;
      const w = windField.sample(f.x, f.y, f.z, this.wind);
      const rx = f.vx - w.x;
      const ry = f.vy - w.y;
      const rz = f.vz - w.z;
      const hold = 1 / (1 + f.drag * Math.sqrt(rx * rx + ry * ry + rz * rz) * dt);
      f.vx = w.x + rx * hold;
      f.vy = w.y + ry * hold - GRAVITY * dt;
      f.vz = w.z + rz * hold;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      if (f.y < 0.04 || f.age > f.life) {
        if (f.y < 0.04 && !f.reach && f.size > 0.055) {
          const flat = Math.hypot(f.vx, f.vz);
          this.dropMark(f.x, f.z, f.vx, f.vz, f.size, flat > Math.abs(f.vy) * 0.55);
        }
        this.fluids[i] = this.fluids[this.fluids.length - 1];
        this.fluids.pop();
        continue;
      }
      const speed = Math.hypot(f.vx, f.vy, f.vz) + 1e-4;
      const t = f.age / f.life;
      let len: number;
      let wide = f.size;
      let cut = 0.18;
      let alpha = 1;
      if (f.reach) {
        // shoots out, opens, then tears
        const open = 1 - (1 - t) ** 3;
        len = f.reach * (0.3 + 0.7 * open);
        wide = f.size * (0.45 + 0.75 * open);
        cut = 0.1 + 0.62 * t * t;
        alpha = 1 - THREE.MathUtils.smoothstep(t, 0.72, 1);
      } else len = f.size * (1.5 + Math.min(3.2, speed * 0.32));
      pos.setXYZW(n, f.x, f.y, f.z, len);
      dir.setXYZW(n, f.vx / speed, f.vy / speed, f.vz / speed, wide);
      look.setXYZW(n, f.cell, f.heat - t * 0.1, alpha, cut);
      n++;
    }
    geo.instanceCount = n;
    if (n) for (const a of [pos, dir, look]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }

  /** new map, new game */
  public clear() {
    this.fluids.length = this.veins.length = this.recent.length = 0;
    const s = this.ground.shape;
    for (let i = 0; i < s.count; i++) s.setW(i, -1);
    s.clearUpdateRanges();
    s.needsUpdate = true;
  }

  public dispose() {
    for (const g of [this.ground, this.air]) {
      g.geo.dispose();
      g.mat.dispose();
    }
    this.groundTex.dispose();
    this.airTex.dispose();
  }
}
