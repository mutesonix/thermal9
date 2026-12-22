import * as THREE from 'three';
import { MAP_H, MAP_W, type CityPlan } from '../game/citymap';
import { GLASS_MIN_H, createGlassMaterial } from '../render/holoMap';

/**
 * Outskirts around the campaign city (Tawan, 2026-12-18): the 9 districts no longer end at a hard edge.
 * The street grid, blocks, buildings and the river carry on past the map for EXT map units, get lower and
 * sparser with distance, and fade into the night fog. Purely visual: nothing out here can be selected.
 * Same city seed → same outskirts.
 */
export const EXT = 1500;
const FOG = new THREE.Color('#030303');
const TEX = 2048;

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

/** distance from a point (map units) to the city rectangle; 0 inside */
const rectDist = (x: number, y: number) => Math.hypot(Math.max(0 - x, 0, x - MAP_W), Math.max(0 - y, 0, y - MAP_H));

/** the river polyline stretched straight out of both map edges */
function extendRiver(river: [number, number][]): [number, number][] {
  if (river.length < 2) return river;
  const out = (a: [number, number], b: [number, number]): [number, number] => {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    const l = Math.hypot(dx, dy) || 1;
    return [a[0] + (dx / l) * EXT * 1.6, a[1] + (dy / l) * EXT * 1.6];
  };
  const n = river.length;
  return [out(river[0], river[1]), ...river, out(river[n - 1], river[n - 2])];
}

function segDist(px: number, py: number, pts: [number, number][]) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const vx = bx - ax;
    const vy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
    best = Math.min(best, Math.hypot(px - ax - vx * t, py - ay - vy * t));
  }
  return best;
}

/** street lines (block edges) from `from` outward in direction `dir` until `limit`; widths vary, every few a wide road */
function streetCuts(R: () => number, from: number, dir: 1 | -1, limit: number) {
  const cuts: { at: number; w: number }[] = [];
  let p = from;
  let k = 0;
  while ((dir > 0 && p < limit) || (dir < 0 && p > limit)) {
    const block = 30 + R() * 34;
    const major = ++k % 5 === 0;
    const w = major ? 20 : 8 + R() * 4;
    p += dir * block;
    cuts.push({ at: p, w });
    p += dir * w;
  }
  return cuts;
}

interface OBuilding {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  f: number;
}

export function createOutskirts(scene: THREE.Scene, overlay: THREE.Scene, plan: CityPlan, seed: number, track: <T extends { dispose: () => void }>(o: T) => T) {
  const R = rng(seed ^ 0x9e3779b9);
  const disposeLater: THREE.InstancedMesh[] = [];
  const river = extendRiver(plan.river);
  const riverClear = plan.riverWidth / 2 + 10;

  // ---- street grid: one street runs along each city edge, the rest grows outward from there
  const colsL = streetCuts(R, 0, -1, -EXT);
  const colsR = streetCuts(R, MAP_W, 1, MAP_W + EXT);
  const rowsT = streetCuts(R, 0, -1, -EXT);
  const rowsB = streetCuts(R, MAP_H, 1, MAP_H + EXT);
  // [start, end] spans of blocks along one axis, inside spans as one big "city" span that is skipped
  const spans = (neg: { at: number; w: number }[], pos: { at: number; w: number }[], size: number) => {
    const s: [number, number][] = [];
    let edge = -6; // the street along the city edge
    for (const c of neg) {
      s.unshift([c.at, edge]);
      edge = c.at - c.w;
    }
    s.push([-1e9, -1e9]); // marker for the city interior
    edge = size + 6;
    for (const c of pos) {
      s.push([edge, c.at]);
      edge = c.at + c.w;
    }
    return s.filter((v) => v[0] !== -1e9);
  };
  const xs = [...spans(colsL, [], MAP_W), ...spans([], colsR, MAP_W)];
  const ys = [...spans(rowsT, [], MAP_H), ...spans([], rowsB, MAP_H)];
  // city-width spans so blocks continue straight above/below and left/right of the city too
  const xIn = splitSpan(R, -6 + 0, MAP_W + 6);
  const yIn = splitSpan(R, -6 + 0, MAP_H + 6);
  const allX = [...xs, ...xIn].sort((a, b) => a[0] - b[0]);
  const allY = [...ys, ...yIn].sort((a, b) => a[0] - b[0]);

  const blocks: { x0: number; y0: number; x1: number; y1: number; f: number }[] = [];
  const buildings: OBuilding[] = [];
  for (const [x0, x1] of allX)
    for (const [y0, y1] of allY) {
      // never inside the city (its own blocks live there)
      if (x1 > -4 && x0 < MAP_W + 4 && y1 > -4 && y0 < MAP_H + 4) continue;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const d = rectDist(cx, cy);
      if (d > EXT) continue;
      const f = d / EXT;
      // thins out with distance: farms and empty land beyond the suburbs
      if (R() < f * f * 0.85) continue;
      if (segDist(cx, cy, river) < riverClear + Math.max(x1 - x0, y1 - y0) * 0.5) continue;
      blocks.push({ x0, y0, x1, y1, f });
      if (R() < 0.12) continue; // empty lot / car park
      const w = x1 - x0;
      const h = y1 - y0;
      const along = w >= h;
      const n = 1 + Math.floor(R() * 3.6);
      const len = (along ? w : h) / n;
      const tall = 1 - 0.65 * f;
      for (let k = 0; k < n; k++) {
        if (R() < 0.12) continue;
        const inset = 1.5 + R() * 2.5;
        const bw = along ? len - 3 - inset : w - inset * 2;
        const bd = along ? h - inset * 2 : len - 3 - inset;
        if (bw < 5 || bd < 5) continue;
        const bx = along ? x0 + len * (k + 0.5) : cx;
        const by = along ? cy : y0 + len * (k + 0.5);
        const hh = (4 + R() * R() * 34 + (R() < 0.03 ? 30 : 0)) * tall;
        buildings.push({ x: bx, y: by, w: bw, d: bd, h: hh, f });
      }
    }

  // ---- ground texture over the whole outskirts square (city ground sits on top of its middle)
  const SW = MAP_W + EXT * 2;
  const SH = MAP_H + EXT * 2;
  const k = TEX / SW;
  const cv = document.createElement('canvas');
  cv.width = TEX;
  cv.height = Math.round(SH * k);
  const g = cv.getContext('2d')!;
  // same ground colours as the city; the no-intel wash below darkens it like an unexplored district
  g.fillStyle = '#0c0d0e';
  g.fillRect(0, 0, cv.width, cv.height);
  const X = (x: number) => (x + EXT) * k;
  const Y = (y: number) => (y + EXT) * k;
  const blockCol = new THREE.Color();
  const base = new THREE.Color('#1a1d1f');
  for (const b of blocks) {
    blockCol.copy(base).lerp(FOG, Math.min(1, b.f * 1.1));
    g.fillStyle = `#${blockCol.getHexString()}`;
    g.fillRect(X(b.x0), Y(b.y0), (b.x1 - b.x0) * k, (b.y1 - b.y0) * k);
  }
  // river continues out of the city, same look as inside
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(X(river[0][0]), Y(river[0][1]));
  for (let i = 1; i < river.length; i++) g.lineTo(X(river[i][0]), Y(river[i][1]));
  g.strokeStyle = 'rgba(111,214,198,0.6)';
  g.lineWidth = (plan.riverWidth + 4) * k;
  g.stroke();
  g.strokeStyle = '#040607';
  g.lineWidth = plan.riverWidth * k;
  g.stroke();
  // fade the ground into the fog with distance from the city
  const fade = g.getImageData(0, 0, cv.width, cv.height);
  const px = fade.data;
  for (let j = 0; j < cv.height; j++) {
    const y = j / k - EXT;
    for (let i = 0; i < cv.width; i++) {
      const t = Math.min(1, rectDist(i / k - EXT, y) / (EXT * 0.75));
      const a = t * t * (3 - 2 * t);
      const o = (j * cv.width + i) * 4;
      px[o] += (3 - px[o]) * a;
      px[o + 1] += (3 - px[o + 1]) * a;
      px[o + 2] += (3 - px[o + 2]) * a;
    }
  }
  g.putImageData(fade, 0, 0);
  const tex = track(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(SW, SH)), track(new THREE.MeshBasicMaterial({ map: tex })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.3, 0);
  scene.add(ground);

  // ---- buildings: one instanced box, dark foot, colour sinking into the fog with distance
  const box = track(new THREE.BoxGeometry(1, 1, 1));
  box.translate(0, 0.5, 0);
  const pos = box.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = pos.getY(i) > 0.5 ? 1 : 0.16;
  box.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  // towers are glass like in the city (holoMap.ts), the rest solid
  const tall = buildings.filter((b) => b.h >= GLASS_MIN_H);
  const low = buildings.filter((b) => b.h < GLASS_MIN_H);
  const mesh = new THREE.InstancedMesh(box, track(new THREE.MeshLambertMaterial({ vertexColors: true })), Math.max(1, low.length));
  const glassMat = track(createGlassMaterial());
  const glass = new THREE.InstancedMesh(box, glassMat, Math.max(1, tall.length));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const near = new THREE.Color('#3c3c3c'); // the city's tint for districts with no intel
  const glassNear = new THREE.Color(0.22, 0.22, 0.22);
  const c = new THREE.Color();
  const fadeOf = (f: number) => {
    const t = Math.min(1, f * 1.5);
    return t * t * (3 - 2 * t);
  };
  low.forEach((b, i) => {
    m4.compose(new THREE.Vector3(b.x - MAP_W / 2, 0, b.y - MAP_H / 2), q, new THREE.Vector3(b.w, b.h, b.d));
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, c.copy(near).lerp(FOG, fadeOf(b.f)));
  });
  tall.forEach((b, i) => {
    m4.compose(new THREE.Vector3(b.x - MAP_W / 2, 0, b.y - MAP_H / 2), q, new THREE.Vector3(b.w, b.h, b.d));
    glass.setMatrixAt(i, m4);
    glass.setColorAt(i, c.copy(glassNear).multiplyScalar(1 - fadeOf(b.f)));
  });
  mesh.count = low.length;
  glass.count = tall.length;
  glass.renderOrder = 3;
  scene.add(mesh);
  scene.add(glass);
  disposeLater.push(mesh, glass);

  // ---- low haze over the outskirts: clear over the city, thickening outward (reads as fog banks at the edge)
  const hz = document.createElement('canvas');
  hz.width = 256;
  hz.height = Math.round((256 * SH) / SW);
  const hg = hz.getContext('2d')!;
  const hd = hg.createImageData(hz.width, hz.height);
  for (let j = 0; j < hz.height; j++)
    for (let i = 0; i < hz.width; i++) {
      const t = Math.max(0, Math.min(1, (rectDist((i / hz.width) * SW - EXT, (j / hz.height) * SH - EXT) - 220) / (EXT * 0.6)));
      const o = (j * hz.width + i) * 4;
      hd.data[o] = 3;
      hd.data[o + 1] = 3;
      hd.data[o + 2] = 3;
      hd.data[o + 3] = Math.round(255 * t * t * (3 - 2 * t) * 0.9);
    }
  hg.putImageData(hd, 0, 0);
  const hTex = track(new THREE.CanvasTexture(hz));
  hTex.colorSpace = THREE.SRGBColorSpace;
  for (const [y, op] of [
    [14, 0.55],
    [38, 0.4],
  ] as const) {
    const haze = new THREE.Mesh(
      track(new THREE.PlaneGeometry(SW, SH)),
      track(new THREE.MeshBasicMaterial({ map: hTex, transparent: true, opacity: op, depthWrite: false })),
    );
    haze.rotation.x = -Math.PI / 2;
    haze.position.y = y;
    haze.renderOrder = 2;
    scene.add(haze);
  }

  // ---- same dark wash the city puts on districts with no intel (CityMap3D RGBA.fog), so the outskirts
  // meet the unexplored districts without a seam; feathered at the city edge
  const ws = document.createElement('canvas');
  ws.width = 512;
  ws.height = Math.round((512 * SH) / SW);
  const wg = ws.getContext('2d')!;
  const wd = wg.createImageData(ws.width, ws.height);
  for (let j = 0; j < ws.height; j++)
    for (let i = 0; i < ws.width; i++) {
      const d = rectDist((i / ws.width) * SW - EXT, (j / ws.height) * SH - EXT);
      wd.data[(j * ws.width + i) * 4 + 3] = Math.round(120 * Math.min(1, d / 10));
    }
  wg.putImageData(wd, 0, 0);
  const wTex = track(new THREE.CanvasTexture(ws));
  const wash = new THREE.Mesh(track(new THREE.PlaneGeometry(SW, SH)), track(new THREE.MeshBasicMaterial({ map: wTex, transparent: true, depthWrite: false, depthTest: false })));
  wash.rotation.x = -Math.PI / 2;
  wash.position.y = 0.4;
  wash.renderOrder = -1;
  overlay.add(wash);

  return { count: buildings.length, glass: [glassMat], dispose: () => disposeLater.forEach((m) => m.dispose()) };
}

/** block spans that run alongside the city (above/below or left/right of it) */
function splitSpan(R: () => number, from: number, to: number): [number, number][] {
  const s: [number, number][] = [];
  let p = from;
  while (p < to - 30) {
    const e = Math.min(to, p + 30 + R() * 34);
    s.push([p, e]);
    p = e + 8 + R() * 4;
  }
  return s;
}
