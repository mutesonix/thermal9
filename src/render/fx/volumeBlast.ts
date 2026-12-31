// VOLUMETRIC BLASTS (Tawan, 2026-12-30: explosions as real volumes with physics).
// Each kind of blast was simulated as hot, expanding gas (tools/blast-sim/sim.py) and is stored as up to 30 small volumes
// with the speed of the gas between them. Here it is played back and drawn by walking through it along every ray of the picture,
// so it has a real inside: fire glows through the smoke, smoke shades itself, people and cars stand in it.
//  - between two stored moments the gas is carried along its own speed, so 30 of them are enough for ten seconds
//  - the wind of the scene (windField.ts) and every later blast bend it: a coarse grid of points drifts with the air
//    and the cloud is drawn where those points went
//  - `VolumePass` runs after the ambient occlusion and before the depth of field, and stops at the depth of the scene
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { AIR_LIGHTS, AIR_LIGHT_COLOR, AIR_LIGHT_POS } from './airLight';
import type { SceneDepthPass } from './filmicDof';
import { FX } from './fxPresets';
import { windField } from './windField';

/** clouds on the field at once; an old thin one makes room */
const MAX_LIVE = 16;
/** the drift grid: points across and up */
const GX = 6;
const GY = 7;

export type BlastKind = 'grenade' | 'he' | 'cluster' | 'thermo';
/** simulated seconds until the last wisp is gone, and when it starts to go */
const LIVES: Record<BlastKind, [number, number]> = { grenade: [7.5, 3.4], he: [11.5, 6], cluster: [10, 5.5], thermo: [12, 6.5] };

interface Moment {
  t: number;
  box: [number, number, number, number, number, number];
  /** fastest gas in it (m/s): scale of the motion volume */
  top: number;
  cloud: THREE.Data3DTexture;
  move: THREE.Data3DTexture;
}

/** what the cloud is made of, for the sensor that looks at it */
export interface BlastLook {
  smoke: THREE.Color;
  dust: THREE.Color;
}

/** one simulated blast, on the graphics card */
interface Recording {
  moments: Moment[];
  /** blast radius it was simulated for, and the space the simulation covers (m) */
  radius: number;
  span: number;
  tall: number;
  life: number;
  fadeFrom: number;
  look: BlastLook;
}

export interface VolumeBlast {
  rec: Recording;
  x: number;
  /** the ground it stands on, or how high up it went off */
  y: number;
  z: number;
  /** blast radius / simulated radius */
  scale: number;
  yaw: number;
  /** simulated seconds: small blasts are over sooner */
  age: number;
  rate: number;
  linger: number;
  /** time the wind still owes it */
  owed: number;
  smoke: number;
  dust: number;
  heat: number;
  /** its own push on the air is already in the simulation */
  own: object | null;
  drift: Float32Array;
  bend: THREE.Data3DTexture;
  /** how far the drift reaches, for the bounds */
  lo: THREE.Vector3;
  hi: THREE.Vector3;
}

function volume(data: Uint8Array | Float32Array, w: number, h: number, d: number, type: THREE.TextureDataType, mips: boolean) {
  const t = new THREE.Data3DTexture(data as Uint8Array<ArrayBuffer>, w, h, d);
  t.format = THREE.RGBAFormat;
  t.type = type;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/** tiling fbm, two independent ones: the fine torn edge the stored volumes are too small for */
function noiseVolume(n: number) {
  const out = new Uint8Array(n * n * n * 4);
  const layer = (cells: number, seed: number) => {
    const g = new Float32Array(cells ** 3);
    let s = seed;
    for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
    const at = (x: number, y: number, z: number) => g[(x % cells) + (y % cells) * cells + (z % cells) * cells * cells];
    return (x: number, y: number, z: number) => {
      const px = (x / n) * cells, py = (y / n) * cells, pz = (z / n) * cells;
      const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
      const s1 = (f: number) => f * f * (3 - 2 * f);
      const fx = s1(px - ix), fy = s1(py - iy), fz = s1(pz - iz);
      const m = THREE.MathUtils.lerp;
      return m(m(m(at(ix, iy, iz), at(ix + 1, iy, iz), fx), m(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), fx), fy), m(m(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), fx), m(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), fx), fy), fz);
    };
  };
  const a = [layer(4, 11), layer(8, 23), layer(16, 37)];
  const b = [layer(8, 51), layer(16, 67), layer(24, 83)];
  for (let z = 0, i = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, i += 4) {
        const f = (l: typeof a) => (l[0](x, y, z) * 0.55 + l[1](x, y, z) * 0.3 + l[2](x, y, z) * 0.15) * 255;
        out[i] = f(a);
        out[i + 1] = f(b);
        out[i + 3] = 255;
      }
  const t = volume(out, n, n, n, THREE.UnsignedByteType, true);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  return t;
}

const tmp = new THREE.Vector3();

export class VolumeBlasts {
  readonly live: VolumeBlast[] = [];
  readonly recordings = new Map<BlastKind, Recording>();
  readonly noise = noiseVolume(48);
  private spare: VolumeBlast[] = [];
  private tick = 0;

  /** true once the first of them is on the graphics card */
  ready = false;

  async load(kind: BlastKind, url: string, renderer: THREE.WebGLRenderer) {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
    const packed = new Uint8Array(await res.arrayBuffer());
    // some servers unpack gzip on the way
    const raw = packed[0] === 0x1f && packed[1] === 0x8b ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : packed.buffer;
    const len = new DataView(raw).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))) as { size: number[]; move: number[]; radius: number; span?: number; tall?: number; frames: Pick<Moment, 't' | 'box' | 'top'>[] };
    const [w, h, d] = head.size;
    const [mw, mh, md] = head.move;
    const [life, fadeFrom] = LIVES[kind];
    const rec: Recording = { moments: [], radius: head.radius, span: head.span ?? 19.2, tall: head.tall ?? 24, life, fadeFrom, look: { smoke: new THREE.Color(), dust: new THREE.Color() } };
    let at = 4 + len;
    const take = (n: number) => new Uint8Array(raw, (at += n) - n, n);
    for (const f of head.frames) {
      const m: Moment = { ...f, cloud: volume(take(w * h * d * 4), w, h, d, THREE.UnsignedByteType, true), move: volume(take(mw * mh * md * 4), mw, mh, md, THREE.UnsignedByteType, false) };
      renderer.initTexture(m.cloud);
      renderer.initTexture(m.move);
      rec.moments.push(m);
      await new Promise((r) => setTimeout(r)); // one a time: the loading screen keeps moving
    }
    this.recordings.set(kind, rec);
    if (this.ready) return;
    renderer.initTexture(this.noise);
    for (let i = 0; i < MAX_LIVE; i++) {
      const drift = new Float32Array(GX * GY * GX * 4);
      const bend = volume(drift, GX, GY, GX, THREE.FloatType, false);
      this.spare.push({ rec, x: 0, y: 0, z: 0, scale: 1, yaw: 0, age: 0, rate: 1, linger: 1, owed: 0, smoke: 1, dust: 1, heat: 1, own: null, drift, bend, lo: new THREE.Vector3(), hi: new THREE.Vector3() });
    }
    this.ready = true;
  }

  /** false when it cannot be drawn: that kind is not loaded, or the field is full of fresh clouds */
  add(kind: BlastKind, x: number, y: number, z: number, radius: number, o: { own: object | null; smoke: number; dust: number; heat: number; linger: number }): boolean {
    const rec = this.recordings.get(kind);
    if (!this.ready || !rec) return false;
    if (!this.spare.length) {
      // the one there is least left to see of: small and old. A small newcomer does not push a fresh cloud out, a big one does
      const left = (b: VolumeBlast) => b.scale * (1 - b.age / b.rec.life);
      let k = 0;
      for (let i = 1; i < this.live.length; i++) if (left(this.live[i]) < left(this.live[k])) k = i;
      if (radius < rec.radius * 0.8 && this.live[k].age < this.live[k].rec.life * 0.4) return false;
      this.spare.push(...this.live.splice(k, 1));
    }
    const b = this.spare.pop()!;
    const scale = radius / rec.radius;
    Object.assign(b, { ...o, rec, x, y, z, scale, yaw: Math.random() * Math.PI * 2, age: 0, owed: 0, rate: THREE.MathUtils.clamp(1 / Math.sqrt(scale), 0.8, 1.7), linger: Math.max(0.2, o.linger) });
    b.drift.fill(0);
    b.lo.setScalar(0);
    b.hi.setScalar(0);
    b.bend.needsUpdate = true;
    this.live.push(b);
    return true;
  }

  update(dt: number) {
    this.tick++;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i];
      b.age += (dt * b.rate) / (b.age > 1.5 ? b.linger : 1);
      b.owed += dt;
      if (b.age >= b.rec.life) this.spare.push(...this.live.splice(i, 1));
      else if (this.live.length <= 3 || (this.tick + i) % 3 === 0) {
        // the air moves slowly: with many clouds each takes its turn
        this.carry(b, b.owed);
        b.owed = 0;
      }
    }
  }

  clear() {
    this.spare.push(...this.live.splice(0));
  }

  dispose() {
    for (const { moments } of this.recordings.values())
      for (const m of moments) {
        m.cloud.dispose();
        m.move.dispose();
      }
    for (const b of [...this.live, ...this.spare]) b.bend.dispose();
    this.noise.dispose();
  }

  /** every point of the grid drifts with the air where it is now (metres, in the cloud's own turned frame) */
  private carry(b: VolumeBlast, dt: number) {
    const D = b.drift;
    const { span, tall } = b.rec;
    // the first moments belong to the blast itself: nothing blows it aside while it still pushes the air away
    const take = 0.75 * THREE.MathUtils.smoothstep(b.age, 0.25, 1.4) * dt;
    const c = Math.cos(b.yaw);
    const s = Math.sin(b.yaw);
    b.lo.setScalar(0);
    b.hi.setScalar(0);
    const cell = (span * b.scale) / (GX - 1);
    for (let k = 0, i = 0; k < GX; k++)
      for (let j = 0; j < GY; j++)
        for (let q = 0; q < GX; q++, i += 4) {
          const lx = (q / (GX - 1) - 0.5) * span * b.scale + D[i];
          const ly = (j / (GY - 1)) * tall * b.scale + D[i + 1];
          const lz = (k / (GX - 1) - 0.5) * span * b.scale + D[i + 2];
          const v = windField.sample(b.x + lx * c + lz * s, Math.max(0.3, b.y + ly), b.z - lx * s + lz * c, tmp, b.own);
          D[i] += (v.x * c - v.z * s) * take;
          D[i + 1] += j ? v.y * 0.5 * take : 0;
          D[i + 2] += (v.x * s + v.z * c) * take;
        }
    // neighbours keep together: the cloud stretches and folds, it does not tear along the grid
    const mix = Math.min(0.2, dt * 1.2);
    const stride = [4, GX * 4, GX * GY * 4];
    const size = [GX, GY, GX];
    for (let a = 0; a < 3; a++)
      for (let i = 0; i < D.length; i += 4) {
        const at = Math.floor(i / stride[a]) % size[a];
        if (at + 1 >= size[a]) continue;
        const n = i + stride[a];
        for (let e = 0; e < 3; e++) {
          // never so far apart that the cloud would fold over itself
          const gap = D[n + e] - D[i + e];
          const over = Math.abs(gap) - cell * 0.7;
          const pull = gap * mix * 0.5 + (over > 0 ? Math.sign(gap) * over * 0.5 : 0);
          D[i + e] += pull;
          D[n + e] -= pull;
        }
      }
    for (let i = 0; i < D.length; i += 4) {
      tmp.set(D[i], D[i + 1], D[i + 2]);
      b.lo.min(tmp);
      b.hi.max(tmp);
    }
    b.bend.needsUpdate = true;
  }
}

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const frag = (steps: number) => /* glsl */ `
  #include <packing>
  uniform sampler2D tDepth;
  uniform float uNear, uFar;
  uniform mat4 uToWorld;
  uniform vec3 uEye, uAhead;
  uniform sampler3D tA, tB, mA, mB, tBend, tNoise;
  uniform vec3 loA, szA, loB, szB;   // boxes of the two stored moments
  uniform vec4 uWhen;                // mix, seconds since A, seconds until B, age
  uniform vec2 uTop;
  uniform vec2 uSeed;
  uniform vec4 uPlace;               // x, z, scale, y
  uniform vec2 uSpan;                // width and height the drift grid covers
  uniform vec2 uTurn;                // cos, sin
  uniform vec3 uLo, uHi;             // bounds in the cloud's frame (m)
  uniform vec4 uMatter;              // smoke, dust, heat, how far it has thinned out
  uniform vec3 uSmoke, uDust, uSky;
  uniform float uThermal;
  uniform float uFrame;
  uniform int uSteps;
  uniform vec4 uAirPos[${AIR_LIGHTS}];
  uniform vec3 uAirColor[${AIR_LIGHTS}];
  varying vec2 vUv;

  vec3 toLocal(vec3 w) {
    vec2 d = w.xz - uPlace.xy;
    return vec3(d.x * uTurn.x - d.y * uTurn.y, w.y - uPlace.w, d.x * uTurn.y + d.y * uTurn.x) / uPlace.z;
  }
  float inside(vec3 c) {
    vec3 e = min(c, 1.0 - c);
    // the floor is open: dust lies on it
    return step(0.0, min(e.x, min(c.y + 0.02, min(1.0 - c.y, e.z))));
  }
  vec3 blackbody(float t) {
    vec3 c = mix(vec3(0.32, 0.03, 0.0), vec3(0.95, 0.27, 0.03), smoothstep(0.0, 0.35, t));
    c = mix(c, vec3(1.0, 0.56, 0.12), smoothstep(0.3, 0.65, t));
    c = mix(c, vec3(1.0, 0.8, 0.42), smoothstep(0.6, 0.86, t));
    return mix(c, vec3(1.0, 0.95, 0.82), smoothstep(0.86, 1.0, t));
  }
  /** where the air took this place from */
  vec3 unbend(vec3 p) {
    vec3 g = vec3(p.x / uSpan.x + 0.5, p.y / uSpan.y, p.z / uSpan.x + 0.5);
    vec3 n = vec3(${GX}.0, ${GY}.0, ${GX}.0);
    vec3 d = textureLod(tBend, (clamp(g, 0.0, 1.0) * (n - 1.0) + 0.5) / n, 0.0).xyz / uPlace.z;
    return p - d;
  }
  /** coarse look: how thick is it round here (for shadows) */
  float thick(vec3 p) {
    vec3 c = (unbend(p) - loB) / szB;
    vec4 s = textureLod(tB, c, 2.0) * inside(c);
    return s.r * 1.25 * uMatter.x * 1.5 + s.a * 1.43 * uMatter.y * 0.8;
  }

  void main() {
    vec4 far = uToWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 ray = normalize(far.xyz / far.w - uEye);
    float z = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, uNear, uFar);
    float wall = z / dot(ray, uAhead);

    vec3 ro = toLocal(uEye);
    vec3 rd = toLocal(uEye + ray) - ro; // t stays in metres of the world
    vec3 t0 = (uLo - ro) / rd;
    vec3 t1 = (uHi - ro) / rd;
    vec3 a = min(t0, t1);
    vec3 b = max(t0, t1);
    float enter = max(0.0, max(a.x, max(a.y, a.z)));
    float leave = min(wall, min(b.x, min(b.y, b.z)));

    vec3 sum = vec3(0.0);
    float through = 1.0;
    if (leave > enter) {
      float ds = (leave - enter) / float(uSteps);
      // a different start for every pixel and frame: grain instead of slices
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588238, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < ${steps}; i++) {
        if (i >= uSteps) break;
        float t = enter + (float(i) + jitter) * ds;
        vec3 p = ro + rd * t;
        vec3 q = unbend(p);
        // rolls smaller than the stored volume can hold: they grow with the cloud and climb with it
        float roll = smoothstep(0.05, 0.9, uWhen.w);
        vec3 r1 = q * 0.13 - vec3(0.0, uWhen.w * 0.05, 0.0);
        vec3 warp = vec3(textureLod(tNoise, r1, 0.0).g, textureLod(tNoise, r1 + 0.37, 0.0).g, textureLod(tNoise, r1 + 0.71, 0.0).g) - 0.5;
        q += warp * vec3(2.6, 1.8, 2.6) * roll * smoothstep(0.0, 1.5, q.y + 0.3);
        vec3 v = mix((textureLod(mA, (q - loA) / szA, 0.0).xyz - 0.50196) * 2.0079 * uTop.x, (textureLod(mB, (q - loB) / szB, 0.0).xyz - 0.50196) * 2.0079 * uTop.y, uWhen.x);
        vec3 qa = q - v * uWhen.y;
        vec3 qb = q + v * uWhen.z;
        vec3 ca = (qa - loA) / szA;
        vec3 cb = (qb - loB) / szB;
        vec4 s = mix(textureLod(tA, ca, 0.0) * inside(ca), textureLod(tB, cb, 0.0) * inside(cb), uWhen.x);
        float soot = s.r * 1.25;
        float dust = s.a * 1.43;
        if (soot + dust < 0.015) continue;

        // fine folds, carried along with the gas; they eat into the thin edge and open holes in old smoke
        float n1 = mix(textureLod(tNoise, qa * 0.19 + uSeed.x, 0.0).r, textureLod(tNoise, qb * 0.19 + uSeed.y, 0.0).r, uWhen.x);
        float n2 = mix(textureLod(tNoise, qa * 0.52 + uSeed.y, 0.0).g, textureLod(tNoise, qb * 0.52 + uSeed.x, 0.0).g, uWhen.x);
        float n = n1 * 0.6 + n2 * 0.4;
        float eat = (n - 0.32) * (0.75 + 0.5 * uMatter.w) + uMatter.w * 0.55;
        // in proportion to what is there: thin old smoke gets ragged, it is not wiped out
        soot = max(0.0, soot - eat * 0.7 * min(1.0, soot * 1.8)) * (0.55 + 0.9 * n) * 1.5;
        dust = max(0.0, dust - eat * 0.62 * min(1.0, dust * 1.8)) * (0.55 + 0.9 * n) * 1.5;
        float sigma = (soot * 2.3 * uMatter.x + dust * 1.5 * uMatter.y) * smoothstep(0.0, 0.25, wall - t + 0.1);
        float alpha = 1.0 - exp(-sigma * ds);
        if (alpha < 0.002) continue;

        // smoke: open sky from above, dark in the folds
        vec3 body = mix(uSmoke, uDust, dust / (soot + dust + 1e-4));
        float sky = s.b;
        vec3 light = uSky * mix(0.22 + 0.95 * sky, (0.42 + 0.68 * sky) * mix(1.0, 0.66, smoothstep(0.8, 7.0, uWhen.w)), uThermal) * (0.72 + 0.6 * n);
        // the fire inside lights it from within: the blurred heat of the volume is the light that got this far
        float inner = mix(textureLod(tA, ca, 2.6).g, textureLod(tB, cb, 2.6).g, uWhen.x) * 1.25 * uMatter.z;
        inner = max(0.0, inner - 0.12);
        light += mix(vec3(1.0, 0.36, 0.08) * 5.0, vec3(0.55), uThermal) * inner * (0.35 + n);
        vec3 col = body * light;
        // fires, flashes and flares near by, through the smoke between
        for (int l = 0; l < ${AIR_LIGHTS}; l++) {
          vec4 L = uAirPos[l];
          vec3 to = toLocal(L.xyz) - p;
          float d = length(to);
          float near = max(0.0, 1.0 - d * d * uPlace.z * uPlace.z / (L.w * L.w));
          if (near <= 0.0) continue;
          to /= d + 1e-3;
          float tau = thick(p + to * min(d, 0.8)) + thick(p + to * min(d, 2.2)) * 1.6;
          col += uAirColor[l] * (0.35 + body) * near * near * exp(-tau * 0.9) * 0.55 / pow(1.12 + 0.7 * dot(to, normalize(rd)) * -1.0, 1.5);
        }

        // what still burns
        float heat = s.g * 1.25 * uMatter.z + (n - 0.5) * 0.3;
        float hot = smoothstep(0.2, 0.88, heat);
        vec3 fire = mix(blackbody(hot) * (1.0 + 3.0 * hot), vec3(0.72 + 0.5 * hot), uThermal);
        col = mix(col, fire, smoothstep(0.0, mix(0.22, 0.4, uThermal), hot));

        sum += col * alpha * through;
        through *= 1.0 - alpha;
        if (through < 0.02) { through = 0.0; break; }
      }
    }
    // the cloud keeps the sky off the ground below it
    float shade = 0.0;
    if (uThermal < 0.5 && through > 0.05) {
      vec3 g = toLocal(uEye + ray * wall);
      if (all(greaterThan(g, uLo - 1.0)) && all(lessThan(g, uHi + 1.0))) {
        float tau = thick(g + vec3(0.3, 1.5, 0.2)) + 2.0 * thick(g + vec3(0.6, 3.6, 0.4)) + 3.0 * thick(g + vec3(1.0, 6.8, 0.6));
        shade = 0.5 * (1.0 - exp(-tau * 0.8));
      }
    }
    gl_FragColor = vec4(sum, 1.0 - through * (1.0 - shade));
  }
`;

const LAY = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tCloud;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    // a small blur takes the grain of the ray steps out; the cloud has no edges that sharp
    vec4 c = texture2D(tCloud, vUv) * 0.36;
    c += (texture2D(tCloud, vUv + uTexel * vec2(0.9, 0.35)) + texture2D(tCloud, vUv + uTexel * vec2(-0.35, 0.9)) + texture2D(tCloud, vUv + uTexel * vec2(-0.9, -0.35)) + texture2D(tCloud, vUv + uTexel * vec2(0.35, -0.9))) * 0.16;
    vec4 base = texture2D(tDiffuse, vUv);
    gl_FragColor = vec4(base.rgb * (1.0 - c.a) + c.rgb, base.a);
  }
`;

export class VolumePass extends Pass {
  private readonly rt: THREE.WebGLRenderTarget;
  private readonly march: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private readonly v = new THREE.Vector3();
  private readonly order: VolumeBlast[] = [];
  private frame = 0;
  /** draw once with nothing on the field, so the programs link while the game loads */
  public warm = false;

  constructor(
    private readonly blasts: VolumeBlasts,
    private readonly source: SceneDepthPass,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly thermal: boolean,
    private readonly width: number,
    private readonly height: number
  ) {
    super();
    this.rt = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const vec = () => ({ value: new THREE.Vector3() });
    this.march = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: frag(64),
      uniforms: {
        tDepth: { value: null }, uNear: { value: 0 }, uFar: { value: 1 }, uToWorld: { value: new THREE.Matrix4() }, uEye: vec(), uAhead: vec(),
        tA: { value: null }, tB: { value: null }, mA: { value: null }, mB: { value: null }, tBend: { value: null }, tNoise: { value: blasts.noise },
        loA: vec(), szA: vec(), loB: vec(), szB: vec(), uWhen: { value: new THREE.Vector4() }, uTop: { value: new THREE.Vector2() }, uSeed: { value: new THREE.Vector2() },
        uPlace: { value: new THREE.Vector4() }, uSpan: { value: new THREE.Vector2() }, uTurn: { value: new THREE.Vector2() }, uLo: vec(), uHi: vec(), uMatter: { value: new THREE.Vector4() },
        uSmoke: { value: new THREE.Color() }, uDust: { value: new THREE.Color() }, uSky: vec(), uThermal: { value: thermal ? 1 : 0 }, uFrame: { value: 0 }, uSteps: { value: 64 },
        uAirPos: AIR_LIGHT_POS, uAirColor: AIR_LIGHT_COLOR,
      },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.lay = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: LAY,
      uniforms: { tDiffuse: { value: null }, tCloud: { value: this.rt.texture }, uTexel: { value: new THREE.Vector2(1 / width, 1 / height) } },
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  }

  /** once a frame, before the composer runs */
  update() {
    this.enabled = this.blasts.ready && (this.warm || this.blasts.live.length > 0);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const cam = this.camera;
    const u = this.march.uniforms;
    u.tDepth.value = this.source.sceneDepth;
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    u.uToWorld.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    cam.getWorldDirection(u.uAhead.value);
    u.uFrame.value = this.frame = (this.frame + 1) % 64;
    u.uSky.value.setScalar(this.thermal ? 1 : 3.6);

    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    this.quad.material = this.march;
    // far ones first
    const eye = u.uEye.value as THREE.Vector3;
    this.order.length = 0;
    this.order.push(...this.blasts.live);
    this.order.sort((a, b) => (b.x - eye.x) ** 2 + (b.z - eye.z) ** 2 - (a.x - eye.x) ** 2 - (a.z - eye.z) ** 2);
    // many clouds hide each other: each gets by with fewer steps
    const steps = [64, 64, 48, 38, 38, 34, 30, 28][Math.min(7, this.order.length)];
    for (const b of this.order) {
      u.uSteps.value = Math.round(steps * THREE.MathUtils.clamp(0.45 + 0.6 * b.scale, 0.65, 1));
      this.set(b);
      if (!this.clip(b)) continue;
      renderer.setRenderTarget(this.rt); // takes the new scissor
      this.quad.render(renderer);
    }
    this.rt.scissorTest = false;
    const any = this.warm && !this.order.length ? [...this.blasts.recordings.values()][0] : undefined;
    if (any) {
      const m = any.moments[0];
      u.tA.value = u.tB.value = m.cloud;
      u.mA.value = u.mB.value = m.move;
      this.quad.render(renderer);
    }

    this.lay.uniforms.tDiffuse.value = readBuffer.texture;
    this.quad.material = this.lay;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }

  private set(b: VolumeBlast) {
    const u = this.march.uniforms;
    const M = b.rec.moments;
    u.uSmoke.value = b.rec.look.smoke;
    u.uDust.value = b.rec.look.dust;
    u.uSpan.value.set(b.rec.span, b.rec.tall);
    let i = 0;
    while (i < M.length - 2 && M[i + 1].t <= b.age) i++;
    const A = M[i];
    const B = M[i + 1];
    const mix = THREE.MathUtils.clamp((b.age - A.t) / (B.t - A.t), 0, 1);
    u.tA.value = A.cloud;
    u.tB.value = B.cloud;
    u.mA.value = A.move;
    u.mB.value = B.move;
    u.tBend.value = b.bend;
    for (const [lo, sz, m] of [[u.loA.value, u.szA.value, A], [u.loB.value, u.szB.value, B]] as [THREE.Vector3, THREE.Vector3, Moment][]) {
      lo.set(m.box[0], m.box[1], m.box[2]);
      sz.set(m.box[3], m.box[4], m.box[5]).sub(lo);
    }
    // past the last moment it simply drifts on
    u.uWhen.value.set(mix, Math.max(0, b.age - A.t), B.t - b.age, b.age);
    u.uTop.value.set(A.top, B.top);
    // the folds belong to the gas: each stored moment has its own, and the picture passes from one to the next
    u.uSeed.value.set((i * 0.618) % 1, ((i + 1) * 0.618) % 1);
    u.uPlace.value.set(b.x, b.z, b.scale, b.y);
    u.uTurn.value.set(Math.cos(b.yaw), Math.sin(b.yaw));
    const k = 1 / b.scale;
    u.uLo.value.set(Math.min(A.box[0], B.box[0]) + b.lo.x * k, 0.02, Math.min(A.box[2], B.box[2]) + b.lo.z * k);
    u.uHi.value.set(Math.max(A.box[3], B.box[3]) + b.hi.x * k, Math.max(A.box[4], B.box[4]) + b.hi.y * k, Math.max(A.box[5], B.box[5]) + b.hi.z * k);
    const old = THREE.MathUtils.smoothstep(b.age, b.rec.fadeFrom, b.rec.life);
    const thin = FX.air.volume * (1 - old * old);
    u.uMatter.value.set(b.smoke * thin, b.dust * thin, b.heat, old);
  }

  /** draw only the part of the picture it covers. False when it is out of sight */
  private clip(b: VolumeBlast) {
    const u = this.march.uniforms;
    const lo = u.uLo.value as THREE.Vector3;
    const hi = u.uHi.value as THREE.Vector3;
    const c = Math.cos(b.yaw);
    const s = Math.sin(b.yaw);
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
    let behind = false;
    for (let i = 0; i < 8; i++) {
      const lx = (i & 1 ? hi.x : lo.x) * b.scale;
      const ly = (i & 2 ? hi.y : lo.y) * b.scale;
      const lz = (i & 4 ? hi.z : lo.z) * b.scale;
      this.v.set(b.x + lx * c + lz * s, b.y + ly, b.z - lx * s + lz * c).applyMatrix4(this.camera.matrixWorldInverse);
      if (this.v.z > -this.camera.near) behind = true;
      this.v.applyMatrix4(this.camera.projectionMatrix);
      x0 = Math.min(x0, this.v.x);
      x1 = Math.max(x1, this.v.x);
      y0 = Math.min(y0, this.v.y);
      y1 = Math.max(y1, this.v.y);
    }
    if (behind) (x0 = y0 = -1), (x1 = y1 = 1);
    // the shadow under it reaches a little further
    x0 = Math.max(-1, x0 - 0.08);
    y0 = Math.max(-1, y0 - 0.08);
    x1 = Math.min(1, x1 + 0.08);
    y1 = Math.min(1, y1 + 0.08);
    if (x1 <= x0 || y1 <= y0) return false;
    const px = Math.floor((x0 * 0.5 + 0.5) * this.width);
    const py = Math.floor((y0 * 0.5 + 0.5) * this.height);
    this.rt.scissor.set(px, py, Math.ceil((x1 * 0.5 + 0.5) * this.width) - px, Math.ceil((y1 * 0.5 + 0.5) * this.height) - py);
    this.rt.scissorTest = true;
    return true;
  }

  dispose() {
    this.rt.dispose();
    this.march.dispose();
    this.lay.dispose();
    this.quad.dispose();
  }
}
