import * as THREE from 'three';
import { FX } from './fxPresets';
import { windField } from './windField';

// Smoke-trailed fragments (round 17 feedback): a tiny glowing hot point that arcs out of the blast and
// leaves a long, soft grey smoke ribbon that widens and fades where it was laid — like burning
// fragments / bomblets on footage — instead of white spike needles.

const MAX_PTS = 44;

interface Trail {
  head: THREE.Sprite;
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  col: Float32Array;
  pts: { x: number; y: number; z: number; t: number }[];
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  burn: number; // seconds the head still glows
  emit: number;
  age: number;
  smokeLife: number;
  width: number;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,240,200,0.8)');
  grad.addColorStop(1, 'rgba(255,180,90,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** soft across the ribbon (v) and broken up by fbm along it, so the smoke has no hard edges and no even width */
function ribbonTexture() {
  const W = 512;
  const H = 64;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const cells = Array.from({ length: 4096 }, Math.random);
  const at = (i: number, j: number) => cells[(i * 67 + j * 131) & 4095];
  const noise = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y);
    const fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
  };
  const fbm = (x: number, y: number) => noise(x, y) * 0.53 + noise(x * 2.1 + 9, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 5) * 0.2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = fbm(x / 22, y / 16);
      const v = Math.abs((y / (H - 1)) * 2 - 1 + (fbm(x / 34, 40) - 0.5) * 0.7); // the middle line wanders
      const a = Math.max(0, 1 - v) * (0.25 + 1.5 * Math.max(0, n - 0.22));
      const k = (y * W + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = y === 0 || y === H - 1 ? 0 : Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _side = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _air0 = new THREE.Vector3();
const _air1 = new THREE.Vector3();
/** the wind is read at every 4th point of a ribbon, the points between take a share of both */
const AIR_STEP = 4;

export class SmokeTrailSystem {
  private trails: Trail[] = [];
  private headMat: THREE.SpriteMaterial;
  private ribbonMat: THREE.MeshBasicMaterial;
  private smoke = new THREE.Color();

  constructor(private scene: THREE.Scene) {
    this.headMat = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
    this.ribbonMat = new THREE.MeshBasicMaterial({ map: ribbonTexture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  }

  get count() {
    return this.trails.length;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, burn: number, opts: { width?: number; smokeLife?: number; nvg: boolean; cap: number }) {
    if (this.trails.length >= opts.cap) this.kill(0);
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_PTS * 2 * 3);
    const col = new Float32Array(MAX_PTS * 2 * 4);
    const uv = new Float32Array(MAX_PTS * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < MAX_PTS; i++) {
      uv.set([i / (MAX_PTS - 1), 0, i / (MAX_PTS - 1), 1], i * 4);
      if (i < MAX_PTS - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(geo, this.ribbonMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    const head = new THREE.Sprite(this.headMat);
    head.scale.setScalar(0.45);
    head.renderOrder = 6;
    this.scene.add(mesh, head);
    this.smoke.set(opts.nvg ? FX.smoke.trailColor : FX.smoke.trailColorThermal);
    this.trails.push({ head, mesh, geo, pos, col, pts: [], x, y, z, vx, vy, vz, burn, emit: 0, age: 0, smokeLife: opts.smokeLife ?? 2.6, width: (opts.width ?? 0.4) * FX.smoke.trailWidth });
  }

  private kill(i: number) {
    const t = this.trails[i];
    this.scene.remove(t.mesh, t.head);
    t.geo.dispose();
    this.trails.splice(i, 1);
  }

  update(dt: number, camera: THREE.Camera, nvg: boolean) {
    // FX presets (FX Editor): ribbon colour / opacity / head size
    this.smoke.set(nvg ? FX.smoke.trailColor : FX.smoke.trailColorThermal);
    const trailOpacity = FX.smoke.trailOpacity;
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.age += dt;
      if (t.burn > 0) {
        // the fragment: ballistic arc with air drag, laying smoke as it goes
        t.burn -= dt;
        t.vy -= 9.5 * dt;
        const drag = Math.pow(0.55, dt);
        t.vx *= drag;
        t.vz *= drag;
        t.x += t.vx * dt;
        t.y = Math.max(0.05, t.y + t.vy * dt);
        t.z += t.vz * dt;
        t.emit -= dt;
        if (t.emit <= 0 && t.pts.length < MAX_PTS) {
          t.emit = 0.028;
          t.pts.push({ x: t.x, y: t.y, z: t.z, t: t.age });
        }
        t.head.visible = true;
        t.head.position.set(t.x, t.y, t.z);
        const flick = 0.8 + Math.random() * 0.4;
        t.head.scale.setScalar(0.42 * FX.smoke.trailHead * flick * Math.min(1, t.burn * 3 + 0.3));
        if (t.y <= 0.06) t.burn = 0;
      } else t.head.visible = false;

      // ribbon: oldest points have spread out and faded; the newest are thin and dense
      const n = t.pts.length;
      // the smoke hangs in the air, so it goes where the air goes: it bends, curls and is blown apart by a blast
      for (let k = 0; k < n; k++) {
        const p = t.pts[k];
        const s = k % AIR_STEP;
        if (s === 0) {
          if (k === 0) windField.sample(p.x, p.y, p.z, _air1);
          _air0.copy(_air1);
          const q = t.pts[Math.min(n - 1, k + AIR_STEP)];
          windField.sample(q.x, q.y, q.z, _air1);
        }
        const f = (s / AIR_STEP);
        const go = dt * Math.min(1, (t.age - p.t) * 3);
        p.x += (_air0.x + (_air1.x - _air0.x) * f) * go;
        p.y = Math.max(0.05, p.y + (_air0.y + (_air1.y - _air0.y) * f) * go);
        p.z += (_air0.z + (_air1.z - _air0.z) * f) * go;
      }
      let alive = false;
      for (let k = 0; k < n; k++) {
        const p = t.pts[k];
        const life = (t.age - p.t) / t.smokeLife;
        const q = k === n - 1 && t.burn > 0 ? { x: t.x, y: t.y, z: t.z } : p;
        const prev = t.pts[Math.max(0, k - 1)];
        const next = t.pts[Math.min(n - 1, k + 1)];
        _a.set(next.x - prev.x, next.y - prev.y, next.z - prev.z);
        if (_a.lengthSq() < 1e-6) _a.set(0, 1, 0);
        _a.normalize();
        _toCam.set(camera.position.x - q.x, camera.position.y - q.y, camera.position.z - q.z).normalize();
        _side.crossVectors(_a, _toCam).normalize();
        // smoke billows: widens with age and drifts up a touch
        const w = t.width * (0.35 + Math.min(1.6, life) * 2.4);
        const rise = Math.min(1, life) * 0.6;
        _b.set(q.x, q.y + rise, q.z);
        t.pos.set([_b.x + _side.x * w, _b.y + _side.y * w, _b.z + _side.z * w, _b.x - _side.x * w, _b.y - _side.y * w, _b.z - _side.z * w], k * 6);
        const fadeIn = Math.min(1, (n - 1 - k + 1) / 3);
        const a = Math.min(1, Math.max(0, 1 - life) ** 1.4 * 0.55 * fadeIn * trailOpacity);
        if (a > 0.01) alive = true;
        t.col.set([this.smoke.r, this.smoke.g, this.smoke.b, a, this.smoke.r, this.smoke.g, this.smoke.b, a], k * 8);
      }
      t.geo.setDrawRange(0, Math.max(0, n - 1) * 6);
      (t.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (t.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      if (!alive && t.burn <= 0 && t.age > 0.3) this.kill(i);
    }
  }
}
