import * as THREE from 'three';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';

// ============================================================================
// PROCEDURAL FORTIFICATION KIT
// Original procedural props (no external assets) + a seeded layout language so
// every future map is just a `MapLayout` object (see maps.ts).
//
//   hesco      wire-mesh gabion filled with sand (1.06 x 1.37 x 1.06 m, MIL1)
//   jersey     F-shape concrete barrier with forklift slots (3.0 x 0.81 m)
//   tyre       truck tyre with tread blocks (stackable)
//   sandbag    filled poly bag, pinched ends, settled shape (0.62 x 0.15 x 0.36 m)
//
// Units: metres, Y up. Each kind has N seeded variants so instancing never looks cloned.
// ============================================================================

export type FortKind = 'hesco' | 'jersey' | 'tyre' | 'sandbag';

/** Deterministic PRNG (mulberry32) */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next: rnd,
    range: (lo: number, hi: number) => lo + (hi - lo) * rnd(),
    jitter: (amp: number) => (rnd() * 2 - 1) * amp,
    pick: <T,>(arr: readonly T[]) => arr[Math.floor(rnd() * arr.length)],
    chance: (p: number) => rnd() < p,
  };
}
export type Rng = ReturnType<typeof makeRng>;

/** Cheap smooth 3D value noise for organic displacement */
function noise3(x: number, y: number, z: number, seed: number) {
  const h = (i: number, j: number, k: number) => {
    let n = i * 374761393 + j * 668265263 + k * 2147483647 + seed * 144269;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) & 0xffff) / 0xffff;
  };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(xf), v = s(yf), w = s(zf);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => h(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w
  );
}

// ----------------------------------------------------------------------------
// Procedural surface textures (canvas) — colour for NVG, luminance drives thermal detail
// ----------------------------------------------------------------------------
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function speckle(g: CanvasRenderingContext2D, s: number, n: number, rgb: string, aMax: number, rMax: number, seed: number) {
  const r = makeRng(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${rgb},${r.range(0.02, aMax)})`;
    g.beginPath();
    g.arc(r.next() * s, r.next() * s, r.range(0.5, rMax), 0, Math.PI * 2);
    g.fill();
  }
}

/** Geotextile liner behind a welded wire grid (HESCO face). One texture tile = one face. */
function hescoFaceTexture() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = '#b9b2a2';
    g.fillRect(0, 0, s, s);
    speckle(g, s, 2600, '90,84,70', 0.16, 5, 11); // dust / grime on the fabric
    // Liner seams & sag shading
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.85, 'rgba(0,0,0,0.0)');
    grad.addColorStop(1, 'rgba(40,30,20,0.35)'); // splash-up dirt at the base
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    // Welded wire mesh: 8 x 10 cells, wire shadow + highlight
    const cols = 8, rows = 10;
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * s;
      g.fillStyle = 'rgba(20,20,18,0.55)';
      g.fillRect(x - 3, 0, 6, s);
      g.fillStyle = 'rgba(205,200,190,0.9)';
      g.fillRect(x - 1.5, 0, 3, s);
    }
    for (let j = 0; j <= rows; j++) {
      const y = (j / rows) * s;
      g.fillStyle = 'rgba(20,20,18,0.55)';
      g.fillRect(0, y - 3, s, 6);
      g.fillStyle = 'rgba(205,200,190,0.9)';
      g.fillRect(0, y - 1.5, s, 3);
    }
    // Corner coil (vertical joint) on both edges
    g.fillStyle = 'rgba(60,58,52,0.9)';
    g.fillRect(0, 0, 10, s);
    g.fillRect(s - 10, 0, 10, s);
    // Stencilled unit marking, faded
    g.fillStyle = 'rgba(70,64,56,0.25)';
    g.font = 'bold 34px sans-serif';
    g.fillText('MIL 1', s * 0.33, s * 0.42);
  });
}

function sandFillTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#b59a6e';
    g.fillRect(0, 0, s, s);
    speckle(g, s, 1800, '80,64,40', 0.35, 2.2, 21);
    speckle(g, s, 600, '220,205,175', 0.4, 1.6, 22);
    speckle(g, s, 40, '90,90,88', 0.9, 6, 23); // gravel stones
  });
}

function concreteTexture() {
  return canvasTex(512, (g, s) => {
    g.fillStyle = '#c9c5bd';
    g.fillRect(0, 0, s, s);
    speckle(g, s, 3500, '110,106,98', 0.12, 3, 31);
    speckle(g, s, 30, '90,84,74', 0.18, 40, 32); // water stains
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0.75, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(60,52,40,0.45)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    // Chips along the edges
    const r = makeRng(33);
    g.fillStyle = 'rgba(150,146,138,0.9)';
    for (let i = 0; i < 26; i++) g.fillRect(r.next() * s, r.pick([0, s - 6]), r.range(4, 18), 6);
  });
}

function burlapTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#b8ab84';
    g.fillRect(0, 0, s, s);
    // Woven poly weave
    for (let i = 0; i < s; i += 4) {
      g.fillStyle = 'rgba(70,62,40,0.18)';
      g.fillRect(i, 0, 1.5, s);
      g.fillRect(0, i, s, 1.5);
    }
    speckle(g, s, 900, '70,60,40', 0.2, 3, 41);
    const grad = g.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.7);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(40,32,20,0.3)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  }, 1);
}

function rubberTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#262626';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 16) {
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(i, 0, 6, s);
    }
    speckle(g, s, 700, '120,112,96', 0.25, 2, 51); // dust
  });
}

// ----------------------------------------------------------------------------
// Geometry generators (each returns a merged BufferGeometry, origin at ground centre)
// ----------------------------------------------------------------------------
const HESCO = { w: 1.06, h: 1.37, d: 1.06 };

function hescoGeometry(seed: number): { body: THREE.BufferGeometry; fill: THREE.BufferGeometry } {
  const { w, h, d } = HESCO;
  const body = new THREE.BoxGeometry(w, h, d, 8, 10, 8);
  const pos = body.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const v = (y + h / 2) / h; // 0 bottom .. 1 top
    // Sand pressure bulges the faces outward, most at 1/3 height; rim stays straight
    const bulge = 0.045 * Math.sin(Math.PI * Math.min(1, v * 1.15)) * (1 - 0.35 * v);
    const ex = Math.abs(x) > w / 2 - 1e-3 ? Math.sign(x) * bulge * Math.cos((z / d) * Math.PI) : 0;
    const ez = Math.abs(z) > d / 2 - 1e-3 ? Math.sign(z) * bulge * Math.cos((x / w) * Math.PI) : 0;
    const n = (noise3(x * 3, y * 3, z * 3, seed) - 0.5) * 0.02;
    pos.setXYZ(i, x + ex + n * Math.sign(x), y, z + ez + n * Math.sign(z));
  }
  body.translate(0, h / 2, 0);
  body.computeVertexNormals();

  // Sand fill: mounded, sitting just under the rim
  const fill = new THREE.PlaneGeometry(w * 0.97, d * 0.97, 10, 10);
  fill.rotateX(-Math.PI / 2);
  const fp = fill.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    const edge = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2));
    const mound = 0.05 * (1 - edge * edge) + (noise3(x * 6, 0, z * 6, seed + 7) - 0.5) * 0.04;
    fp.setY(i, h - 0.07 + mound);
  }
  fill.computeVertexNormals();
  return { body, fill };
}

function jerseyGeometry(seed: number): THREE.BufferGeometry {
  // True F-shape profile (MODELING_GUIDE 3.5): base 0.61 W, top 0.15 W, 0.81 H
  const half = [
    [0.305, 0],
    [0.305, 0.075],
    [0.2, 0.33],
    [0.085, 0.79],
    [0.07, 0.81],
  ];
  const shape = new THREE.Shape();
  shape.moveTo(-0.305, 0);
  half.forEach(([x, y]) => shape.lineTo(x, y));
  [...half].reverse().forEach(([x, y]) => shape.lineTo(-x, y));
  const L = 3.0;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: L,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    steps: 12,
  });
  geo.translate(0, 0, -L / 2);
  // Forklift / drainage slots: pinch two bottom notches upward
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), z = pos.getZ(i);
    const inSlot = (Math.abs(z - 0.75) < 0.22 || Math.abs(z + 0.75) < 0.22) && y < 0.02;
    if (inSlot) pos.setY(i, 0.1);
    // Weathering: slight irregularity on the faces
    const n = (noise3(pos.getX(i) * 4, y * 4, z * 4, seed) - 0.5) * 0.008;
    pos.setX(i, pos.getX(i) + n);
  }
  geo.computeVertexNormals();
  // Planar UVs along the length so the concrete texture isn't smeared
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getZ(i) + L / 2) / 1.2, pos.getY(i) / 1.2 + pos.getX(i) * 0.4);
  return geo;
}

function tyreGeometry(seed: number): THREE.BufferGeometry {
  const R = 0.36, r = 0.13;
  const geo = new THREE.TorusGeometry(R, r, 12, 40);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    // Squared-off tyre section
    const ny = THREE.MathUtils.clamp(y / r, -1, 1);
    const squash = 1 - 0.25 * ny * ny;
    let nr = R + (rad - R) * 1.05;
    // Tread blocks on the outer band
    if (rad > R + r * 0.55) nr += Math.sin(ang * 44) > 0 ? 0.014 : -0.004;
    nr += (noise3(x * 5, y * 5, z * 5, seed) - 0.5) * 0.01;
    pos.setXYZ(i, (x / rad) * nr, y * 0.78 * squash, (z / rad) * nr);
  }
  geo.translate(0, r * 0.78, 0);
  geo.computeVertexNormals();
  return geo;
}

function sandbagGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const L = 0.31, H = 0.085, W = 0.18;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Box-ish pillow
    const ax = Math.abs(x);
    const pinch = ax > 0.72 ? 1 - (ax - 0.72) * 1.6 : 1; // tied / folded ends
    y = y < 0 ? y * 0.45 : y; // settled flat bottom
    const sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.7);
    x = sq(x) * L;
    y = y * H * pinch;
    z = sq(z) * W * (0.8 + 0.2 * pinch);
    const n = noise3(x * 9, y * 9, z * 9, seed) - 0.5;
    pos.setXYZ(i, x + n * 0.012, y + n * 0.02 + H * 0.45, z + n * 0.012);
  }
  geo.computeVertexNormals();
  return geo;
}

// ----------------------------------------------------------------------------
// Kit: variants + dual thermal/NVG materials
// ----------------------------------------------------------------------------
interface KitPart {
  geometry: THREE.BufferGeometry;
  pair: DualMaterialPair;
}
interface KitVariant {
  parts: KitPart[];
}

function detailPair(reg: MaterialRegistry, opts: Parameters<MaterialRegistry['createDualMaterial']>[0], map: THREE.Texture, amp: number): DualMaterialPair {
  const pair = reg.createDualMaterial(opts);
  pair.thermal.uniforms.uDetailMap.value = map;
  pair.thermal.uniforms.uDetailAmp.value = amp;
  pair.nvg.map = map;
  // Albedo tamed so the drone's IR illuminator doesn't bloom light props to pure white in NVG
  pair.nvg.color.set(0x7a7a7a);
  pair.nvg.needsUpdate = true;
  return pair;
}

export class FortificationKit {
  public readonly variants: Record<FortKind, KitVariant[]>;

  constructor(reg: MaterialRegistry, variantsPerKind = 3) {
    const tex = {
      hesco: hescoFaceTexture(),
      sand: sandFillTexture(),
      concrete: concreteTexture(),
      burlap: burlapTexture(),
      rubber: rubberTexture(),
    };
    // Thermal: sand-filled walls hold the day's heat, concrete slightly cooler, rubber absorbs most
    const mats = {
      hesco: detailPair(reg, { temp: 0.3, nvgColor: 0xb9b2a2, roughness: 0.95, noiseAmp: 0.03 }, tex.hesco, 0.3),
      sand: detailPair(reg, { temp: 0.34, nvgColor: 0xb59a6e, roughness: 1, noiseAmp: 0.04 }, tex.sand, 0.22),
      concrete: detailPair(reg, { temp: 0.27, nvgColor: 0xc9c5bd, roughness: 0.9, noiseAmp: 0.03 }, tex.concrete, 0.3),
      burlap: detailPair(reg, { temp: 0.31, nvgColor: 0xb8ab84, roughness: 1, noiseAmp: 0.04 }, tex.burlap, 0.25),
      rubber: detailPair(reg, { temp: 0.36, nvgColor: 0x262626, roughness: 0.95, noiseAmp: 0.02 }, tex.rubber, 0.2),
    };
    const build = <T,>(fn: (seed: number) => T) => Array.from({ length: variantsPerKind }, (_, i) => fn(1000 + i * 77));
    this.variants = {
      hesco: build((s) => {
        const { body, fill } = hescoGeometry(s);
        return { parts: [{ geometry: body, pair: mats.hesco }, { geometry: fill, pair: mats.sand }] };
      }),
      jersey: build((s) => ({ parts: [{ geometry: jerseyGeometry(s), pair: mats.concrete }] })),
      tyre: build((s) => ({ parts: [{ geometry: tyreGeometry(s), pair: mats.rubber }] })),
      sandbag: build((s) => ({ parts: [{ geometry: sandbagGeometry(s), pair: mats.burlap }] })),
    };
  }

  static readonly dims = {
    hesco: { ...HESCO },
    jersey: { length: 3.0, height: 0.81, width: 0.61 },
    tyre: { radius: 0.49, height: 0.2 },
    sandbag: { length: 0.62, height: 0.15, width: 0.36 },
  };
}

/** A single placed piece: kind + world transform (variant picked by seed) */
export interface FortPiece {
  kind: FortKind;
  variant: number;
  matrix: THREE.Matrix4;
}

/** Instances every piece: one InstancedMesh per (kind, variant, part). */
export function instancePieces(kit: FortificationKit, pieces: FortPiece[], reg: MaterialRegistry, name = 'ProceduralFortifications') {
  const group = new THREE.Group();
  group.name = name;
  const buckets = new Map<string, FortPiece[]>();
  for (const p of pieces) {
    const key = `${p.kind}:${p.variant}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(p);
  }
  for (const [key, list] of buckets) {
    const [kind, v] = key.split(':') as [FortKind, string];
    const variant = kit.variants[kind][Number(v)];
    for (const part of variant.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.pair.thermal, list.length);
      list.forEach((p, i) => im.setMatrixAt(i, p.matrix));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      reg.bind(im, part.pair);
      group.add(im);
    }
  }
  return group;
}
