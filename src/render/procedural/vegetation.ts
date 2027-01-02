import * as THREE from 'three';
import type { MaterialRegistry } from '../thermalShaders';
import { swayAbove } from '../fx/sway';
import { Cell, type SiteMask } from '../siteMask';
import { makeRng } from './fortifications';

// ============================================================================
// PROCEDURAL GROUND COVER
//   • ground texture: patchy grass / bare dirt / gravel for the open ground plane
//   • grass tufts: instanced crossed-card clumps with cut-out blades, scattered by the
//     site mask (verges, empty lots, between buildings) + weeds breaking through the asphalt
// Sizes are real-world: tufts 0.25–0.7 m tall, so they read correctly next to a 1.8 m soldier.
// ============================================================================

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d')! };
}

/** Tileable patchy ground: dry grass mats, bare earth, gravel specks */
export function groundTexture(repeat: number) {
  const { c, g } = canvas(512);
  const r = makeRng(404);
  g.fillStyle = '#5b5a43';
  g.fillRect(0, 0, 512, 512);
  // bare-earth patches & grass mats (wrapped so the tile repeats seamlessly)
  for (let i = 0; i < 70; i++) {
    const x = r.next() * 512, y = r.next() * 512, rad = r.range(20, 90);
    const dirt = r.chance(0.45);
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        grad.addColorStop(0, dirt ? 'rgba(112,98,72,0.55)' : 'rgba(72,84,48,0.5)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
  }
  // grass strokes
  for (let i = 0; i < 9000; i++) {
    const x = r.next() * 512, y = r.next() * 512;
    const l = r.range(2, 7);
    g.strokeStyle = `rgba(${r.pick(['96,110,62', '130,128,80', '70,80,44', '150,140,96'])},${r.range(0.2, 0.6)})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + r.jitter(2), y - l);
    g.stroke();
  }
  // gravel
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(${r.pick(['160,156,146', '40,38,34'])},${r.range(0.2, 0.6)})`;
    g.fillRect(r.next() * 512, r.next() * 512, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Alpha cut-out sheet of blades for one grass card */
function bladeTexture() {
  const { c, g } = canvas(256);
  const r = makeRng(505);
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const x = r.range(20, 236);
    const h = r.range(90, 245);
    const lean = r.jitter(45);
    const w = r.range(2.5, 6);
    // White mask only: colour comes from the material. (Coloured blades on a transparent-black canvas
    // bleed black into every filtered edge -> the dark blotches seen on the tufts.)
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath();
    g.moveTo(x - w, 256);
    g.quadraticCurveTo(x + lean * 0.4, 256 - h * 0.55, x + lean, 256 - h);
    g.quadraticCurveTo(x + lean * 0.4 + w * 0.3, 256 - h * 0.5, x + w, 256);
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

/** Three crossed vertical cards, 1 x 1 m, base at y = 0 */
function tuftGeometry() {
  const cards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(1, 1, 1, 2);
    p.translate(0, 0.5, 0);
    // slight outward bend at the top
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) if (pos.getY(k) > 0.9) pos.setZ(k, 0.08);
    p.rotateY((i * Math.PI) / 3);
    cards.push(p);
  }
  // manual merge (all same layout)
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const parts = cards.map((g) => g.attributes[name] as THREE.BufferAttribute);
    const size = parts[0].itemSize;
    const arr = new Float32Array(parts.reduce((s, a) => s + a.count * size, 0));
    let o = 0;
    for (const a of parts) {
      arr.set(a.array as Float32Array, o);
      o += a.count * size;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  const idx: number[] = [];
  let base = 0;
  for (const g of cards) {
    const ix = g.index!;
    for (let k = 0; k < ix.count; k++) idx.push(ix.getX(k) + base);
    base += g.attributes.position.count;
  }
  merged.setIndex(idx);
  // Up-facing normals: grass shades like the ground below it instead of flickering per card
  const n = merged.attributes.normal as THREE.BufferAttribute;
  for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
  return swayAbove(merged, 0, 1, 0.05, 0.015);
}

export function buildGrass(scene: THREE.Scene, reg: MaterialRegistry, site: SiteMask, opts: { count?: number; seed?: number } = {}) {
  const rng = makeRng(opts.seed ?? 77);
  const tex = bladeTexture();
  const pair = reg.createDualMaterial({
    // Just above the bare ground it grows from: grass reads as soft texture, not cold black holes
    temp: 0.27,
    nvgColor: 0x8a9a70,
    alphaMap: tex,
    alphaCutoff: 0.45,
    side: THREE.DoubleSide,
    noiseScale: 0.9,
    noiseAmp: 0.07,
    solar: 0.03,
  });
  pair.nvg.map = null;
  pair.nvg.alphaMap = tex; // white mask (green channel) -> clean cut-out, no dark fringe
  pair.nvg.alphaTest = 0.45;
  pair.nvg.transparent = false;
  pair.nvg.depthWrite = true;
  pair.nvg.color.set(0x7d8a66);
  pair.nvg.needsUpdate = true;

  const geo = tuftGeometry();
  const N = opts.count ?? 26000;
  const mats: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let tries = 0;
  while (mats.length < N && tries < N * 6) {
    tries++;
    const x = rng.range(site.x0 + 2, site.x0 + site.w - 2);
    const z = rng.range(-200, 40);
    const cell = site.get(x, z);
    let sc: number;
    if (cell === Cell.Free) sc = rng.range(0.35, 0.75);
    else if (cell === Cell.Verge) sc = rng.range(0.3, 0.6);
    else if (cell === Cell.Path && rng.chance(0.035)) sc = rng.range(0.18, 0.32); // weeds in cracked asphalt
    else continue;
    // clumping: favour cells whose neighbours are also plantable
    if (cell !== Cell.Path && !site.isPlantable(x + 1.5, z) && rng.chance(0.6)) continue;
    q.setFromAxisAngle(up, rng.next() * Math.PI * 2);
    const w = sc * rng.range(0.8, 1.4);
    mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -0.02, z), q, new THREE.Vector3(w, sc, w)));
  }

  const im = new THREE.InstancedMesh(geo, pair.thermal, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = false; // too fine to read in the 4k shadow map; receives instead
  im.receiveShadow = true;
  im.frustumCulled = false;
  im.name = 'ProceduralGrass';
  reg.bind(im, pair);
  scene.add(im);
  console.info(`[MAP] grass tufts: ${mats.length}`);
  return im;
}
