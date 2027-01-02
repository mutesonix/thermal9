// The air of Mission 0 for every other map: low fog banks, loose paper in the wind, steam from the drains and
// smoke columns over the rooftops. The fog and the paper live in a patch that travels with the drone's look point
// and wraps round it, so a 200 m map has the same density as a small one at the same cost.
import * as THREE from 'three';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { windField } from '../fx/windField';
import { fogBankTexture } from './mission0Decor';

/** the smoke puffs a dressed map may ask the renderer for (looks in DroneRenderer.spawnDecorPuff) */
export type DecorPuff = 'steam' | 'flare' | 'plume' | 'dust' | 'tower';
export type SpawnPuff = (x: number, y: number, z: number, kind: DecorPuff) => void;

export interface AtmosphereFrame {
  dt: number;
  elapsed: number;
  /** where the drone looks */
  x: number;
  z: number;
  spawnPuff: SpawnPuff;
}
export interface AtmosphereOptions {
  /** where the city burns: tall smoke columns (mostly rooftops) */
  columns: THREE.Vector3[];
  /** burning wrecks: a thinner plume each */
  wrecks: THREE.Vector3[];
  steam: THREE.Vector3[];
  /** may a loose sheet lie here? (keeps paper out of buildings) */
  open: (x: number, z: number) => boolean;
  fogOpacity?: number;
}

const FOG_N = 40;
const FOG_W = 92;
const FOG_D = 112;
/** loose sheets; most of them only in a storm */
const FLY = 110;
const FLY_CALM = 26;
const FLY_W = 44;
/** columns further than this from the look point are off screen: no puffs spent on them */
const COLUMN_RANGE = 75;

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const wrap = (v: number, centre: number, size: number) => v - Math.floor((v - centre) / size + 0.5) * size;

export interface Atmosphere {
  group: THREE.Group;
  update: (f: AtmosphereFrame) => void;
  dispose: () => void;
}

export function createAtmosphere(reg: MaterialRegistry, opts: AtmosphereOptions, R: () => number): Atmosphere {
  const group = new THREE.Group();
  group.name = 'StreetAtmosphere';
  const tex = fogBankTexture();
  const mk = (geo: THREE.BufferGeometry, pair: DualMaterialPair, n: number) => {
    const m = new THREE.InstancedMesh(geo, pair.thermal, n);
    m.frustumCulled = false; // it is always round the look point, and its matrices move every frame
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    reg.bind(m, pair);
    group.add(m);
    return m;
  };
  const fogPair = reg.createDualMaterial({ temp: 0.33, nvgColor: 0x5c625c, transparent: true, opacity: opts.fogOpacity ?? 0.32, alphaMap: tex, side: THREE.DoubleSide });
  const fogMesh = mk(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fogPair, FOG_N);
  fogMesh.renderOrder = 2;
  const banks = Array.from({ length: FOG_N }, () => ({
    x: R() * FOG_W,
    z: R() * FOG_D,
    y: 0.5 + R() * 2.6,
    s: 12 + R() * 16,
    sz: 0.6 + R() * 0.5,
    rot: R() * Math.PI * 2,
    spin: (R() - 0.5) * 0.05,
    v: 0.5 + R() * 0.7,
  }));
  const flyPair = reg.createDualMaterial({ temp: 0.25, nvgColor: 0xc8c8c2, side: THREE.DoubleSide });
  const flyMesh = mk(new THREE.PlaneGeometry(0.21, 0.297), flyPair, FLY);
  const sheets = Array.from({ length: FLY }, (_, i) => ({ x: R() * FLY_W, y: 0.05, z: R() * FLY_W, vx: 0, vy: 0, vz: 0, rx: R() * 3, ry: R() * 3, phase: i * 1.7 }));
  const d = new THREE.Object3D();
  const air = new THREE.Vector3();
  let columnT = 0;
  let wreckT = 0;
  let steamT = 0;
  const near: THREE.Vector3[] = [];
  const pick = (list: THREE.Vector3[], f: AtmosphereFrame, range: number) => {
    near.length = 0;
    for (const p of list) if (Math.abs(p.x - f.x) < range && Math.abs(p.z - f.z) < range) near.push(p);
    return near.length ? near[Math.floor(Math.random() * near.length)] : null;
  };

  return {
    group,
    update(f) {
      const { dt, elapsed } = f;
      const gale = windField.storm;
      const steady = windField.steady;
      const carry = Math.hypot(steady.x, steady.z);
      for (let i = 0; i < FOG_N; i++) {
        const b = banks[i];
        b.x = wrap(b.x + b.v * (1 + 5 * gale) * dt, f.x, FOG_W);
        b.z = wrap(b.z - b.v * 0.35 * (1 + 5 * gale) * dt, f.z - 12, FOG_D);
        if (windField.pushed) {
          // a blast or a rotor shoves the mist aside
          windField.push(b.x, 0.6, b.z, air);
          b.x += air.x * 0.4 * dt;
          b.z += air.z * 0.4 * dt;
        }
        b.rot += b.spin * dt;
        // shrink to nothing at the edge of the patch, so a bank never pops in or out on screen
        const ex = 1 - Math.abs(b.x - f.x) / (FOG_W / 2);
        const ez = 1 - Math.abs(b.z - f.z + 12) / (FOG_D / 2);
        const k = THREE.MathUtils.smoothstep(Math.min(ex, ez), 0, 0.16);
        d.position.set(b.x, b.y + Math.sin(elapsed * 0.3 + i) * 0.15, b.z);
        d.rotation.set(0, b.rot, 0);
        d.scale.set(b.s * k, 1, b.s * b.sz * k);
        d.updateMatrix();
        fogMesh.setMatrixAt(i, d.matrix);
      }
      fogMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < FLY; i++) {
        const p = sheets[i];
        const loose = i < FLY_CALM ? 1 : THREE.MathUtils.clamp(gale * 1.3 - (i - FLY_CALM) / (FLY - FLY_CALM), 0, 0.2) * 5;
        if (loose <= 0) {
          flyMesh.setMatrixAt(i, GONE);
          continue;
        }
        // paper lies still in a lull, slides in a gust and flies when a blast or a rotor gets under it
        windField.sample(p.x, p.y + 0.3, p.z, air);
        const v = Math.hypot(air.x, air.z);
        const grip = p.y > 0.05 ? 1 : THREE.MathUtils.smoothstep(v, 0.35, 0.8);
        p.vx += (air.x * grip - p.vx) * Math.min(1, dt * 2.2);
        p.vz += (air.z * grip - p.vz) * Math.min(1, dt * 2.2);
        // the storm's own wind tumbles it along the street; only what comes on top throws it up
        const lift = v - 0.75 - Math.max(0, carry - 0.75) * 0.95;
        p.vy += (Math.min(9, lift * 1.6) + air.y - p.vy * 0.6) * dt + Math.sin(elapsed * 3 + p.phase) * (0.4 + 5 * gale) * dt;
        p.x = wrap(p.x + p.vx * dt, f.x, FLY_W);
        p.z = wrap(p.z + p.vz * dt, f.z, FLY_W);
        p.y = Math.max(0.03, Math.min(4, p.y + p.vy * dt));
        if (p.y <= 0.031) p.vy = Math.max(0, p.vy);
        const flying = p.y > 0.05;
        if (flying) {
          p.rx += dt * (3 + (i % 3));
          p.ry += dt * 2.1;
        }
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(flying ? p.rx : -Math.PI / 2, p.ry, flying ? p.rx * 0.5 : 0);
        d.scale.setScalar(opts.open(p.x, p.z) ? loose : 0);
        d.updateMatrix();
        flyMesh.setMatrixAt(i, d.matrix);
      }
      flyMesh.instanceMatrix.needsUpdate = true;

      const j = (k: number) => (Math.random() - 0.5) * k;
      if ((columnT -= dt) <= 0) {
        columnT = 0.16;
        const p = pick(opts.columns, f, COLUMN_RANGE);
        if (p) f.spawnPuff(p.x + j(2), p.y, p.z + j(2), 'tower');
      }
      if ((wreckT -= dt) <= 0) {
        wreckT = 0.22;
        const p = pick(opts.wrecks, f, COLUMN_RANGE);
        if (p) f.spawnPuff(p.x + j(0.7), p.y, p.z + j(0.7), 'plume');
      }
      if ((steamT -= dt) <= 0) {
        steamT = 0.24;
        const p = pick(opts.steam, f, 45);
        if (p) f.spawnPuff(p.x + j(0.25), p.y, p.z + j(0.25), 'steam');
      }
    },
    dispose() {
      for (const [m, pair] of [[fogMesh, fogPair], [flyMesh, flyPair]] as const) {
        reg.unbind(m);
        m.geometry.dispose();
        m.dispose();
        pair.thermal.dispose();
        pair.nvg.dispose();
      }
      tex.dispose();
      group.removeFromParent();
    },
  };
}
