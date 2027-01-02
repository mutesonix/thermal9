import * as THREE from 'three';
import type { DualMaterialPair } from '../thermalShaders';

// Round 19: surface detail for the side-op maps (Tawan: "everything is plain"). Canvas-painted tiling
// textures (stained concrete, broken asphalt, rusty metal) shared by every arena; the merged meshes get
// world-space box-projected UVs so the textures tile at real size on any wall, road or crate.

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d')! };
}

/** soft blotches of a colour, wrapping at the tile edge */
function blotches(g: CanvasRenderingContext2D, size: number, r: () => number, n: number, rad: [number, number], rgba: () => string) {
  for (let i = 0; i < n; i++) {
    const x = r() * size;
    const y = r() * size;
    const rr = rad[0] + r() * (rad[1] - rad[0]);
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      gr.addColorStop(0, rgba());
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
    }
  }
}

function cracks(g: CanvasRenderingContext2D, size: number, r: () => number, n: number, color: string, width: number) {
  g.strokeStyle = color;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = r() * size;
    let y = r() * size;
    let a = r() * Math.PI * 2;
    g.lineWidth = width * (0.5 + r());
    g.beginPath();
    g.moveTo(x, y);
    const steps = 6 + Math.floor(r() * 14);
    for (let s = 0; s < steps; s++) {
      a += (r() - 0.5) * 1.1;
      x += Math.cos(a) * (4 + r() * 10);
      y += Math.sin(a) * (4 + r() * 10);
      g.lineTo(x, y);
      if (r() < 0.12) {
        // a branch
        g.moveTo(x, y);
      }
    }
    g.stroke();
  }
}

function grain(g: CanvasRenderingContext2D, size: number, r: () => number, amt: number) {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amt;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function finish(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  return t;
}

/** stained cast concrete / render: water streaks under ledges, grime, patch repairs, hairline cracks */
function concreteTex() {
  const S = 512;
  const { c, g } = canvas(S);
  const r = rng(0xc0c2e7e);
  g.fillStyle = '#8a8a86';
  g.fillRect(0, 0, S, S);
  blotches(g, S, r, 40, [30, 120], () => `rgba(${r() < 0.5 ? 60 : 150},${r() < 0.5 ? 60 : 148},${r() < 0.5 ? 58 : 140},${0.08 + r() * 0.14})`);
  // vertical rain streaks
  for (let i = 0; i < 70; i++) {
    const x = r() * S;
    const y = r() * S * 0.6;
    const h = 60 + r() * 260;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, `rgba(40,40,38,${0.15 + r() * 0.25})`);
    gr.addColorStop(1, 'rgba(40,40,38,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, 2 + r() * 8, h);
  }
  // patch repairs
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(${165 + r() * 30},${163 + r() * 30},${155 + r() * 30},${0.35 + r() * 0.3})`;
    g.fillRect(r() * S, r() * S, 20 + r() * 80, 14 + r() * 60);
  }
  // formwork seams
  g.strokeStyle = 'rgba(30,30,30,0.35)';
  g.lineWidth = 2;
  for (let y = 0; y < S; y += 128) {
    g.beginPath();
    g.moveTo(0, y + 0.5);
    g.lineTo(S, y + 0.5);
    g.stroke();
  }
  cracks(g, S, r, 14, 'rgba(25,25,25,0.6)', 1.4);
  grain(g, S, r, 26);
  return finish(c);
}

/** broken asphalt: aggregate grain, tar-sealed cracks, oil stains, patches, a manhole */
function asphaltTex() {
  const S = 512;
  const { c, g } = canvas(S);
  const r = rng(0xa5fa17);
  g.fillStyle = '#4c4c4a';
  g.fillRect(0, 0, S, S);
  blotches(g, S, r, 30, [40, 140], () => `rgba(${r() < 0.5 ? 30 : 95},${r() < 0.5 ? 30 : 94},${r() < 0.5 ? 30 : 90},${0.1 + r() * 0.18})`);
  // patched rectangles
  for (let i = 0; i < 5; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? 35 : 80},${r() < 0.5 ? 35 : 80},${r() < 0.5 ? 34 : 78},0.55)`;
    const w = 40 + r() * 120;
    const h = 30 + r() * 90;
    g.fillRect(r() * S, r() * S, w, h);
  }
  // oil stains
  blotches(g, S, r, 10, [10, 36], () => `rgba(10,10,10,${0.3 + r() * 0.3})`);
  cracks(g, S, r, 26, 'rgba(15,15,15,0.8)', 2.2);
  // a manhole cover
  const mx = S * 0.7;
  const my = S * 0.3;
  g.fillStyle = 'rgba(40,40,40,0.9)';
  g.beginPath();
  g.arc(mx, my, 22, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(110,110,105,0.7)';
  g.lineWidth = 2;
  for (let k = -16; k <= 16; k += 6) {
    g.beginPath();
    g.moveTo(mx - 16, my + k);
    g.lineTo(mx + 16, my + k);
    g.stroke();
  }
  // gravel / litter specks
  for (let i = 0; i < 1400; i++) {
    const v = r() < 0.5 ? 20 + r() * 30 : 110 + r() * 60;
    g.fillStyle = `rgba(${v},${v},${v * 0.97},${0.3 + r() * 0.5})`;
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
  grain(g, S, r, 34);
  return finish(c);
}

/** painted steel: rust runs, scratches, panel seams */
function metalTex() {
  const S = 256;
  const { c, g } = canvas(S);
  const r = rng(0x3e7a1);
  g.fillStyle = '#6e726c';
  g.fillRect(0, 0, S, S);
  blotches(g, S, r, 24, [10, 50], () => `rgba(${90 + r() * 40},${55 + r() * 20},${30},${0.15 + r() * 0.3})`);
  for (let i = 0; i < 40; i++) {
    const x = r() * S;
    const y = r() * S;
    const gr = g.createLinearGradient(0, y, 0, y + 30 + r() * 80);
    gr.addColorStop(0, `rgba(80,45,25,${0.25 + r() * 0.3})`);
    gr.addColorStop(1, 'rgba(80,45,25,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, 1 + r() * 3, 110);
  }
  g.strokeStyle = 'rgba(200,200,195,0.25)';
  for (let i = 0; i < 30; i++) {
    g.lineWidth = 0.6;
    g.beginPath();
    const x = r() * S;
    const y = r() * S;
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 12);
    g.stroke();
  }
  g.strokeStyle = 'rgba(20,20,20,0.5)';
  g.lineWidth = 2;
  for (let x = 0; x < S; x += 64) {
    g.beginPath();
    g.moveTo(x + 0.5, 0);
    g.lineTo(x + 0.5, S);
    g.stroke();
  }
  grain(g, S, r, 20);
  return finish(c);
}

let CACHE: { concrete: THREE.Texture; asphalt: THREE.Texture; metal: THREE.Texture } | null = null;
export function arenaTextures() {
  CACHE ??= { concrete: concreteTex(), asphalt: asphaltTex(), metal: metalTex() };
  return CACHE;
}

/**
 * A copy of `pair` whose thermal side reads `tex` as emissivity detail and whose NVG side shows it as
 * albedo. Uniform objects are shared with the base so fog / haze / flashes still reach the copy.
 */
export function detailedPair(pair: DualMaterialPair, tex: THREE.Texture, amp: number, mid: number): DualMaterialPair {
  const thermal = pair.thermal.clone();
  thermal.defaultAttributeValues = pair.thermal.defaultAttributeValues;
  for (const key of Object.keys(thermal.uniforms)) {
    if (key.startsWith('uDetail')) continue;
    thermal.uniforms[key] = pair.thermal.uniforms[key];
  }
  thermal.uniforms.uDetailMap.value = tex;
  thermal.uniforms.uDetailAmp.value = amp;
  thermal.uniforms.uDetailMid.value = mid;
  const nvg = (pair.nvg as THREE.MeshStandardMaterial).clone();
  nvg.map = tex;
  nvg.color.multiplyScalar(1.6);
  return { thermal, nvg, setTemperature: pair.setTemperature };
}

/** world-space box projection: each face takes the two axes across it, `tile` metres per texture repeat */
export function boxProjectUVs(geo: THREE.BufferGeometry, tile: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  let nrm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!nrm) {
    geo.computeVertexNormals();
    nrm = geo.attributes.normal as THREE.BufferAttribute;
  }
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = x;
      v = z;
    } else if (ax >= az) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
