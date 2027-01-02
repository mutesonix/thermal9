import * as THREE from 'three';
import { FOB_UPGRADES } from '../../config/fob';
import type { StructId } from '../../game/fobState';
import { UPGRADES } from '../../game/meta';
import { markSway, swayFlag } from '../fx/sway';
import { Draft, type FobAssets, type FobPart } from './fobParts';

/**
 * What every upgrade puts up on the FOB, level by level, and where.
 *
 * World metres, same axes as maps.ts: x across the corridor, the wall at z = 0, the yard behind it (z > 0),
 * the infected come from -z. The squad's firing line is z 1.6 between x ±11.6: keep it clear.
 * Levels only ever add parts, so a level's own parts are also its "next level" preview in the hologram.
 */
export interface FobStructure {
  id: StructId;
  label: string;
  /** centre and rough size, for the hologram pins and the fly-over */
  x: number;
  z: number;
  r: number;
  h: number;
  /** last level that adds something to see */
  max: number;
  /** lowest level it can have: 1 for what the FOB starts with, 0 for what has to be bought first */
  base: number;
  build: (d: Draft) => void;
}

const { PI } = Math;
const H = PI / 2;

// ------------------------------------------------------------------------------------------ shared details
const wireGeo = (() => {
  let g: THREE.BufferGeometry | null = null;
  return () => {
    if (g) return g;
    const turns = 9;
    const pts = Array.from({ length: turns * 12 + 1 }, (_, i) => {
      const a = (i / 12) * PI * 2;
      return new THREE.Vector3((i / (turns * 12) - 0.5) * 3, 0.44 + Math.cos(a) * 0.42, Math.sin(a) * 0.42);
    });
    return (g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 18, 0.022, 4));
  };
})();

function lamp(d: Draft, x: number, y: number, z: number, yaw = 0) {
  d.at(x, y, z, yaw, () => {
    d.box('dark', 0.34, 0.24, 0.12, 0, 0, 0);
    d.box('lamp', 0.28, 0.18, 0.03, 0, 0.03, -0.07);
  });
}
/** ammunition can with lid and handle */
function can(d: Draft, x: number, y: number, z: number, yaw = 0) {
  d.at(x, y, z, yaw, () => {
    d.box('olive', 0.16, 0.18, 0.3, 0, 0, 0);
    d.box('olive', 0.18, 0.03, 0.32, 0, 0.18, 0);
    d.bar('steel', 0.01, [0, 0.235, -0.07], [0, 0.235, 0.07]);
  });
}
/** long wooden shell crate with battens and rope ends */
function longCrate(d: Draft, x: number, y: number, z: number, yaw = 0) {
  d.at(x, y, z, yaw, () => {
    d.box('wood', 0.42, 0.28, 1.1, 0, 0, 0);
    for (const k of [-0.38, 0, 0.38]) {
      d.box('wood', 0.46, 0.03, 0.09, 0, 0.28, k);
      for (const s of [-1, 1]) d.box('wood', 0.025, 0.28, 0.09, s * 0.22, 0, k);
    }
    for (const s of [-1, 1]) d.bar('cloth', 0.014, [-0.1, 0.16, s * 0.57], [0.1, 0.16, s * 0.57]);
  });
}
/** EUR pallet, 1.2 x 0.8 */
function pallet(d: Draft, x: number, z: number, yaw = 0, y = 0) {
  d.at(x, y, z, yaw, () => {
    for (const k of [-0.34, 0, 0.34]) d.box('wood', 1.2, 0.1, 0.1, 0, 0, k);
    for (let i = 0; i < 6; i++) d.box('wood', 0.14, 0.025, 0.8, -0.52 + i * 0.208, 0.1, 0);
  });
}
/** curved corrugated sheet roof between x ±w/2, ridge along z */
function corrugated(w: number, len: number, rise: number) {
  const nx = 24;
  const nz = Math.round(len / 0.09);
  const g = new THREE.PlaneGeometry(w, len, nx, nz).rotateX(-H);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (w / 2);
    p.setY(i, rise * (1 - u * u) + (Math.round((p.getZ(i) + len / 2) / (len / nz)) % 2 ? 0.02 : -0.02));
  }
  g.computeVertexNormals();
  return g;
}
/** sagging cloth between poles: camouflage net or tarpaulin */
function cloth(w: number, len: number, sag: number, bumps = 0) {
  const [w2, l2] = [w / 2, len / 2];
  const g = new THREE.PlaneGeometry(w, len, 22, 22).rotateX(-H);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (w / 2);
    const v = p.getZ(i) / (len / 2);
    p.setY(i, -sag * (1 - u * u) * (1 - v * v) - sag * 0.35 * ((1 - u * u) * v * v + (1 - v * v) * u * u) + Math.sin(u * 9 + v * 4) * Math.cos(v * 11 - u * 3) * bumps);
  }
  g.computeVertexNormals();
  // tied at its corners and edges, the middle bellies in the wind
  return markSway(g, (x, _y, z) => {
    const w = Math.max(0, (1 - (x / (w2 + 0.01)) ** 2) * (1 - (z / (l2 + 0.01)) ** 2)) * Math.min(1, w2);
    return [0.015 * w, -0.05 * w];
  });
}
const cache = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => cache.get(key) ?? (cache.set(key, make()), cache.get(key)!);

/** what keeps a sheet roof down in the wind: tyres, sandbags, a plank, one odd replacement sheet */
function roofLoad(d: Draft, w: number, len: number, y: (x: number) => number) {
  const tilt = (x: number) => Math.atan2(y(x + 0.05) - y(x - 0.05), 0.1);
  for (const [x, z] of [[-0.3, -0.32], [0.22, 0.3], [-0.12, 0.05]]) d.fort('tyre', x * w, y(x * w) + 0.02, z * len, x * 9, 0, tilt(x * w));
  for (const [x, z] of [[0.33, -0.36], [0.3, -0.1], [-0.36, 0.34]]) d.fort('sandbag', x * w, y(x * w) + 0.02, z * len, 1.4 + x, 0, tilt(x * w));
  const px = 0.12 * w;
  d.box('wood', 0.16, 0.05, len * 0.9, px, y(px) + 0.02, 0, 0, 0.03, tilt(px));
  const qx = -0.24 * w;
  d.box('olive', w * 0.24, 0.02, len * 0.3, qx, y(qx) + 0.015, len * 0.2, 0, 0.04, tilt(qx));
}

function lattice(d: Draft, y0: number, y1: number, w0: number, w1: number) {
  const n = Math.max(2, Math.round((y1 - y0) / 1.1));
  const c = (k: number, i: number): [number, number, number] => {
    const w = (w0 + ((w1 - w0) * i) / n) / 2;
    const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k % 4];
    return [s[0] * w, y0 + ((y1 - y0) * i) / n, s[1] * w];
  };
  for (let k = 0; k < 4; k++) {
    d.bar('steel', 0.035, c(k, 0), c(k, n));
    for (let i = 0; i < n; i++) {
      d.bar('steel', 0.018, c(k, i), c(k + 1, i + 1), 4);
      d.bar('steel', 0.018, c(k, i + 1), c(k + 1, i + 1), 4);
    }
  }
}
function dish(d: Draft, x: number, y: number, z: number, r: number, yaw: number, pitch: number) {
  d.at(x, y, z, yaw, () => {
    const g = geo(`dish${r}`, () => {
      const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector2(0.02 + (i / 8) * r, (i / 8) ** 2 * r * 0.32));
      const back = pts.map((p) => new THREE.Vector2(p.x, p.y - 0.03)).reverse();
      return new THREE.LatheGeometry([...pts, ...back], 28);
    });
    d.put(g, 'steel', 0, 0, 0, -pitch);
    const f: [number, number, number] = [0, Math.cos(pitch) * r * 0.75, -Math.sin(pitch) * r * 0.75];
    for (const a of [0, 2.1, 4.2]) {
      const e = new THREE.Vector3(Math.cos(a) * r * 0.9, r * 0.27, Math.sin(a) * r * 0.9).applyEuler(new THREE.Euler(-pitch, 0, 0));
      d.bar('dark', 0.012, [e.x, e.y, e.z], f, 4);
    }
    d.put(geo('horn', () => new THREE.CylinderGeometry(0.05, 0.08, 0.18, 10)), 'warm', ...f, -pitch);
  });
}

/** containerised diesel generator: louvred hood, control panel, muffler, skid with fork pockets */
function genset(d: Draft, x: number, z: number, yaw: number) {
  d.at(x, 0, z, yaw, () => {
    d.box('dark', 1.12, 0.18, 2.3, 0, 0, 0);
    for (const k of [-0.5, 0.5]) d.box('steel', 1.14, 0.09, 0.24, 0, 0.05, k);
    d.box('warm', 1.02, 1.02, 1.6, 0, 0.18, 0.3);
    d.box('olive', 1.06, 0.06, 2.24, 0, 1.2, 0);
    d.box('olive', 1.02, 1.02, 0.55, 0, 0.18, -0.82);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) d.box('dark', 0.03, 0.035, 0.62, s * 0.525, 0.34 + i * 0.085, 0.62, 0, 0, s * 0.5);
      for (const k of [-0.42, 0.12, 1.08]) d.box('olive', 0.03, 0.98, 0.05, s * 0.52, 0.2, k);
      d.box('steel', 0.03, 0.05, 0.16, s * 0.53, 0.7, -0.15);
      d.box('olive', 0.02, 0.72, 0.44, s * 0.515, 0.32, -0.82);
    }
    for (let i = 0; i < 9; i++) d.box('hot', 0.8, 0.03, 0.03, 0, 0.36 + i * 0.08, 1.115);
    d.box('dark', 0.52, 0.42, 0.03, 0, 0.66, -1.105);
    d.box('screen', 0.2, 0.12, 0.02, -0.1, 0.86, -1.125);
    for (let i = 0; i < 3; i++) d.cyl('lamp', 0.025, 0.02, 0.1 + i * 0.06, 0.88, -1.13, H, 0);
    d.cyl('hot', 0.13, 0.66, 0.2, 1.4, 0.25, 0, H);
    d.cyl('hot', 0.05, 0.5, 0.2, 1.24, 0.25);
    d.cyl('hot', 0.045, 0.62, 0.55, 1.72, 0.25);
    d.cyl('olive', 0.09, 0.05, -0.3, 1.26, -0.5);
    for (const [a, b] of [[-0.4, -0.95], [0.4, -0.95], [-0.4, 0.95], [0.4, 0.95]]) d.put(geo('eye', () => new THREE.TorusGeometry(0.05, 0.015, 6, 12)), 'steel', a, 1.3, b);
  });
}
/** power cable lying on the ground */
function cable(d: Draft, pts: [number, number][]) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.035, z))), pts.length * 10, 0.03, 5);
  d.put(g, 'rubber');
}

type GunKind = 'ar' | 'smg' | 'lmg' | 'dmr' | 'sg';
/** gun standing in a rack: muzzle up, butt on the shelf */
function rackGun(d: Draft, kind: GunKind, x: number) {
  const L = { ar: 0.86, smg: 0.58, lmg: 1.08, dmr: 1.16, sg: 0.98 }[kind];
  const w = kind === 'lmg' ? 0.075 : 0.05;
  d.at(x, 0.2, 0, 0, () => {
    d.box('gun', w, L * 0.24, 0.13, 0, 0, 0.02);
    d.box('gun', w * 0.7, L * 0.08, 0.05, 0, L * 0.22, 0.03);
    d.box('gun', w, L * 0.27, 0.1, 0, L * 0.29, 0.02);
    d.box(kind === 'sg' ? 'wood' : 'gun', w * 1.1, L * 0.22, 0.075, 0, L * 0.56, 0.02);
    d.cyl('gun', kind === 'lmg' ? 0.017 : 0.012, L * 0.46, 0, L * 0.54, 0.0);
    d.box('gun', w * 0.7, 0.05, 0.13, 0, L * 0.3, 0.12);
    if (kind !== 'sg') d.box('gun', w * 0.7, 0.07, kind === 'smg' ? 0.22 : 0.17, 0, L * 0.42, 0.13, 0.25);
    if (kind === 'dmr') d.cyl('gun', 0.024, 0.3, 0, L * 0.32, -0.07);
    if (kind === 'lmg') {
      d.box('olive', 0.12, 0.17, 0.12, 0.05, L * 0.34, 0.12);
      for (const s of [-1, 1]) d.bar('gun', 0.008, [0, L * 0.86, 0], [s * 0.07, L * 0.62, -0.05]);
    }
    if (kind === 'ar' || kind === 'smg') d.box('gun', 0.03, 0.07, 0.05, 0, L * 0.42, -0.055);
  });
}
function gunRack(kind: GunKind) {
  return (d: Draft) => {
    for (const s of [-1, 1]) {
      d.bar('steel', 0.025, [s * 0.72, 0, -0.26], [s * 0.72, 1.15, -0.07]);
      d.bar('steel', 0.025, [s * 0.72, 0, 0.3], [s * 0.72, 1.15, -0.07]);
      d.bar('steel', 0.02, [s * 0.72, 0.16, -0.24], [s * 0.72, 0.16, 0.24]);
    }
    d.box('wood', 1.5, 0.035, 0.34, 0, 0.16, 0.03);
    d.box('wood', 1.5, 0.07, 0.05, 0, kind === 'smg' ? 0.52 : 0.74, -0.1);
    for (let l = 1; l <= 5; l++) d.level(l, () => rackGun(d, kind, -0.54 + (l - 1) * 0.27));
    d.level(3, () => can(d, 1.0, 0, 0.1, 0.2));
    d.level(5, () => {
      can(d, 1.0, 0.22, 0.1, 0.05);
      can(d, 1.2, 0, 0.12, -0.1);
    });
  };
}

// ------------------------------------------------------------------------------------------ the structures
const list: FobStructure[] = [];
const add = (id: StructId, label: string, x: number, z: number, r: number, h: number, max: number, base: number, build: (d: Draft) => void) =>
  list.push({ id, label, x, z, r, h, max, base, build: (d) => d.at(x, 0, z, 0, () => build(d)) });

// ---- the wall: sandbag firing positions → T-walls → second wire → watchtowers → raised sides → tank traps
add('wall', 'กำแพง FOB', 0, 0, 15, 4.5, 7, 1, (d) => {
  d.level(2, () => {
    // firing positions on the parapet: low merlons with a steel plate, gaps left for the rifles
    for (let i = 0; i < 9; i++) {
      const x = -12.9 + i * 3.225;
      d.bags(x - 0.84, -0.2, x + 0.84, -0.2, 3, 1.5);
      d.box('steel', 1.15, 0.5, 0.03, x, 1.48, -0.44, 0.06);
      for (const s of [-1, 1]) d.box('dark', 0.05, 0.56, 0.05, x + s * 0.5, 1.45, -0.42);
    }
  });
  const T = d.assets.twall;
  d.level(3, () => {
    for (const s of [-1, 1]) {
      // the line carried on past the wings, one panel leaning
      for (let i = 0; i < 3; i++) d.piece(T, s * (19.25 + i * 1.12), 0.2 + i * 0.05, i === 2 ? s * 0.09 : 0);
    }
  });
  d.level(4, () => {
    for (let i = 0; i < 9; i++) d.put(wireGeo(), 'steel', -12 + i * 3, 0, -1.15, 0, 0, 0);
    for (let i = 0; i <= 9; i++) {
      d.cyl('dark', 0.022, 1.25, -13.5 + i * 3, 0, -1.15);
      d.bar('steel', 0.006, [-13.5 + i * 3, 1.2, -1.15], [-13.5 + i * 3, 0.03, -0.62], 4);
    }
  });
  d.level(5, () => {
    for (const s of [-1, 1]) d.at(s * 15.95, 0, 3.3, 0, () => tower(d, s));
  });
  d.level(6, () => {
    for (const s of [-1, 1]) {
      d.bags(s * 18.35, 1.0, s * 18.35, 9.2, 3, 2.68);
      d.bags(s * 17.9, 1.0, s * 17.9, 9.2, 2, 2.68);
      for (let i = 0; i < 5; i++) d.bar('steel', 0.03, [s * 17.95, 2.6, 1.6 + i * 1.8], [s * 17.75, 3.7, 1.6 + i * 1.8]);
      for (let k = 0; k < 3; k++) d.bar('steel', 0.007, [s * (17.82 - k * 0.04), 3.1 + k * 0.25, 1.6], [s * (17.82 - k * 0.04), 3.1 + k * 0.25, 8.8], 4);
    }
  });
  d.level(7, () => {
    const [a, b] = d.assets.hedgehogs;
    for (const s of [-1, 1]) {
      d.piece(a, s * 16.2, -2.2, 0.4);
      d.piece(b, s * 18.6, -3.0, 1.3);
      d.piece(a, s * 16.4, -4.9, 2.1);
      d.piece(d.assets.tetrapod, s * 18.8, -5.6, 0.7);
      d.piece(d.assets.tetrapod, s * 21, -3.4, 1.9);
    }
  });
});

function tower(d: Draft, s: number) {
  const w = 0.98;
  const deck = 3.05;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    d.box('wood', 0.16, 5.2, 0.16, a * w, 0, b * w);
    d.box('steel', 0.3, 0.04, 0.3, a * w, 0, b * w);
  }
  for (const y of [0.25, 1.65]) {
    for (const k of [-1, 1]) {
      d.bar('wood', 0.045, [-w, y, k * w], [w, y + 1.3, k * w], 4);
      d.bar('wood', 0.045, [k * w, y, w], [k * w, y + 1.3, -w], 4);
    }
  }
  for (let i = 0; i < 11; i++) d.box('wood', 0.2, 0.05, 2.36, -1.08 + i * 0.216, deck, 0);
  for (const k of [-1, 1]) {
    d.box('wood', 2.3, 0.14, 0.09, 0, deck - 0.14, k * w);
    // plywood and sandbags round the platform
    d.box('wood', 2.2, 0.75, 0.04, 0, deck + 0.06, k * (w + 0.1));
    d.box('wood', 0.04, 0.75, 2.2, k * (w + 0.1), deck + 0.06, 0);
  }
  d.bags(-1.1, -0.82, 1.1, -0.82, 7, deck + 0.05);
  d.bags(-0.82 * s, -0.6, -0.82 * s, 0.9, 6, deck + 0.05);
  d.put(geo('tower-roof', () => corrugated(2.9, 2.9, 0.36)), 'sheet', 0, 5.2, 0);
  roofLoad(d, 2.9, 2.9, (x) => 5.2 + 0.36 * (1 - (x / 1.45) ** 2));
  for (const k of [-1.1, 1.1]) d.box('wood', 2.3, 0.1, 0.08, 0, 5.12, k * 0.9);
  // ladder
  for (const k of [-0.2, 0.2]) d.bar('wood', 0.035, [k, 0, 1.75], [k, deck + 0.9, 1.05], 4);
  for (let i = 1; i < 10; i++) d.bar('wood', 0.02, [-0.2, i * 0.33, 1.75 - i * 0.058], [0.2, i * 0.33, 1.75 - i * 0.058], 4);
  // searchlight on the rail
  d.at(-0.3 * s, deck + 0.95, -1.0, s * 0.35, () => {
    d.cyl('dark', 0.04, 0.22, 0, 0, 0);
    d.cyl('dark', 0.24, 0.34, 0, 0.25, 0, H - 0.25, 0, 0.17, 20);
    d.cyl('lamp', 0.21, 0.03, 0, 0.36, -0.19, H - 0.25, 0, 0.21, 20);
  });
  // machine gun behind the bags
  d.at(0.45 * s, deck + 0.9, -0.75, 0, () => {
    d.box('dark', 0.09, 0.13, 0.62, 0, 0.1, 0.1);
    d.cyl('dark', 0.022, 0.75, 0, -0.22, -0.52, H, 0);
    d.box('olive', 0.14, 0.18, 0.2, -0.13, 0.04, 0.08);
  });
}

// ---- ammo bunker: sandbagged stack → roofed bunker → gabion jacket → shell racks → camouflage net
add('bunker', 'คลังกระสุน', -15.2, 7.4, 2.6, 3.6, FOB_UPGRADES.bunker.values.length, 1, (d) => {
  d.bags(-1.5, 1.5, 1.5, 1.5, 6);
  d.bags(-1.5, -1.25, -1.5, 1.25, 6);
  d.bags(1.5, -0.1, 1.5, 1.25, 6);
  pallet(d, -0.5, 0.75);
  pallet(d, 0.75, 0.75);
  for (let i = 0; i < 9; i++) can(d, -0.95 + (i % 5) * 0.2, 0.13 + Math.floor(i / 5) * 0.21, 0.72);
  for (let i = 0; i < 4; i++) longCrate(d, 0.5 + (i % 2) * 0.48, 0.13 + Math.floor(i / 2) * 0.31, 0.72);
  d.level(2, () => {
    d.bags(-1.5, 1.5, 1.5, 1.5, 15);
    d.bags(-1.5, -1.25, -1.5, 1.25, 15);
    d.bags(1.5, -0.1, 1.5, 1.25, 15);
    for (const x of [-1.5, 0.1, 1.5]) d.cyl('wood', 0.1, 1.95, x, 0, -1.2);
    d.cyl('wood', 0.1, 1.95, 1.5, 0, -0.35);
    for (let i = 0; i < 12; i++) d.bar('wood', 0.1, [-1.7 + i * 0.31, 1.98, -1.55], [-1.7 + i * 0.31, 1.98, 1.75], 8);
    d.box('steel', 3.6, 0.04, 3.4, 0, 2.08, 0.1);
    for (let c = 0; c < 2; c++) for (let i = 0; i < 6; i++) d.bags(-1.6, -1.35 + i * 0.58, 1.65, -1.35 + i * 0.58, 1, 2.12 + c * 0.12);
    lamp(d, 0.75, 1.7, -1.3);
  });
  d.level(3, () => {
    for (let i = 0; i < 4; i++) d.fort('hesco', -1.55 + i * 1.07, 0, 2.3, 0);
    for (let i = 0; i < 2; i++) d.fort('hesco', 2.32, 0, 1.7 - i * 1.07, 0);
    for (let i = 0; i < 8; i++) can(d, -1.05 + (i % 4) * 0.2, 0.55 + Math.floor(i / 4) * 0.21, 0.72);
  });
  d.level(4, () => {
    // shell rack beside the door
    d.at(2.2, 0, -1.0, 0, () => {
      for (const [a, b] of [[-0.4, -0.3], [0.4, -0.3], [-0.4, 0.3], [0.4, 0.3]]) d.box('steel', 0.05, 1.5, 0.05, a, 0, b);
      for (let r = 0; r < 3; r++) {
        d.box('steel', 0.86, 0.03, 0.66, 0, 0.2 + r * 0.48, 0);
        for (let i = 0; i < 5; i++) {
          d.cyl('olive', 0.065, 0.42, -0.32 + i * 0.16, 0.31 - 0.21 + r * 0.48, 0.02, H);
          d.cyl('steel', 0.065, 0.16, -0.32 + i * 0.16, 0.31 - 0.08 + r * 0.48, -0.27, -H, 0, 0.012);
        }
      }
    });
    for (let i = 0; i < 4; i++) d.fort('hesco', -1.55 + i * 1.07, 1.33, 2.3, 0);
  });
  d.level(5, () => {
    const c: [number, number][] = [[-2.1, -2.2], [2.75, -2.2], [2.75, 2.9], [-2.1, 2.9]];
    for (const [x, z] of c) {
      d.cyl('wood', 0.05, 3.55, x, 0, z);
      d.bar('cloth', 0.01, [x, 3.5, z], [x * 1.15, 0, z + Math.sign(z) * 0.25], 4);
    }
    d.put(geo('net', () => cloth(4.95, 5.2, 0.55, 0.12)), 'net', 0.32, 3.52, 0.35);
    for (let i = 0; i < 6; i++) longCrate(d, -1.3 + (i % 3) * 0.5, Math.floor(i / 3) * 0.31, -1.75, 0.05 * i);
  });
});

// ---- ordnance locker: cage → container → berm → second container
add('locker', 'คลังระเบิด', -4.7, 11.4, 2.2, 2.6, FOB_UPGRADES.locker.values.length, 1, (d) => {
  d.at(-0.2, 0, -1.7, 0, () => {
    // steel mesh cage with grenade crates
    for (const [a, b] of [[-0.65, -0.32], [0.65, -0.32], [-0.65, 0.32], [0.65, 0.32]]) d.box('steel', 0.05, 1.35, 0.05, a, 0, b);
    for (const y of [0.08, 0.7, 1.33]) d.box('steel', 1.34, 0.03, 0.68, 0, y, 0);
    for (let i = 0; i < 13; i++) d.box('dark', 0.012, 1.25, 0.012, -0.6 + i * 0.1, 0.08, 0.33);
    for (let i = 0; i < 6; i++) d.box('wood', 0.34, 0.24, 0.42, -0.42 + (i % 3) * 0.42, i < 3 ? 0.11 : 0.73, 0);
    for (let i = 0; i < 5; i++) d.cyl('olive', 0.035, 0.09, -0.45 + i * 0.09, 1.36, -0.1);
  });
  d.level(2, () => container(d, 0, 0.3, 0, true));
  d.level(3, () => {
    d.bags(-1.95, -0.9, -1.95, 1.6, 9);
    d.bags(1.95, -0.9, 1.95, 1.6, 9);
    for (const s of [-1, 1]) d.bags(s * 1.75, 1.72, s * 0.2, 1.72, 9);
    for (let i = 0; i < 4; i++) longCrate(d, -0.9 + i * 0.55, 0, -2.6, 0.04 * i);
  });
  d.level(4, () => {
    container(d, 0, 0.3, 2.14, false);
    d.cyl('dark', 0.03, 0.5, 1.2, 4.28, -0.5);
    d.cyl('lamp', 0.08, 0.14, 1.2, 4.78, -0.5);
    for (const k of [-0.18, 0.18]) d.bar('steel', 0.025, [1.05 + k, 0, -1.55], [1.05 + k, 2.6, -0.95]);
    for (let i = 1; i < 8; i++) d.bar('steel', 0.016, [0.87, i * 0.31, -1.55 + i * 0.071], [1.23, i * 0.31, -1.55 + i * 0.071], 4);
  });
});
/** 10-foot ISO container, doors on the -z side */
function container(d: Draft, x: number, z: number, y: number, open: boolean) {
  const W = 2.99;
  const HH = 2.1;
  const D = 2.4;
  d.at(x, y, z, 0, () => {
    const wall = (len: number) =>
      geo(`corr${len}`, () => {
        const pts: THREE.Vector2[] = [];
        const n = Math.round(len / 0.28);
        for (let i = 0; i < n; i++) {
          const a = -len / 2 + (i * len) / n;
          const p = len / n;
          pts.push(new THREE.Vector2(a, 0), new THREE.Vector2(a + p * 0.3, 0), new THREE.Vector2(a + p * 0.45, 0.045), new THREE.Vector2(a + p * 0.85, 0.045));
        }
        pts.push(new THREE.Vector2(len / 2, 0), new THREE.Vector2(len / 2, 0.07), new THREE.Vector2(-len / 2, 0.07));
        return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: HH - 0.24, bevelEnabled: false }).rotateX(-H);
      });
    d.put(wall(W - 0.2), 'olive', 0, 0.13, D / 2 - 0.02, 0, 0);
    for (const s of [-1, 1]) d.put(wall(D - 0.2), 'olive', s * (W / 2 - 0.02), 0.13, 0, 0, s * H);
    d.box('dark', W - 0.1, 0.1, D - 0.1, 0, 0.05, 0);
    for (let i = 0; i < 11; i++) d.box('olive', 0.13, 0.05, D - 0.14, -1.32 + i * 0.264, HH - 0.06, 0);
    d.box('olive', W - 0.1, 0.03, D - 0.1, 0, HH - 0.07, 0);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      d.box('olive', 0.13, HH, 0.13, a * (W / 2 - 0.065), 0, b * (D / 2 - 0.065));
      for (const k of [0, HH - 0.12]) d.box('steel', 0.18, 0.13, 0.18, a * (W / 2 - 0.07), k, b * (D / 2 - 0.07));
    }
    for (const b of [-1, 1]) for (const k of [0.02, HH - 0.12]) d.box('olive', W - 0.2, 0.11, 0.11, 0, k, b * (D / 2 - 0.06));
    for (const s of [-1, 1]) {
      const door = () => {
        d.box('olive', 1.32, HH - 0.26, 0.05, 0, 0.13, 0);
        for (const k of [-0.4, 0.4]) {
          d.cyl('steel', 0.02, HH - 0.3, k, 0.15, -0.05);
          d.box('steel', 0.28, 0.03, 0.03, k + 0.1, 0.95, -0.07);
        }
        d.box('steel', 0.34, 0.24, 0.012, 0, 1.4, -0.032);
      };
      if (open && s > 0) d.at(W / 2 + 0.02, 0, -D / 2 - 0.6, H * 0.88, door);
      else d.at(s * 0.68, 0, -D / 2 + 0.04, 0, door);
    }
    if (open) {
      // what the open door shows: racked shells and a work light
      d.box('lamp', 0.5, 0.05, 0.08, 0.6, 1.86, -0.4);
      for (let r = 0; r < 3; r++) {
        d.box('steel', 1.2, 0.03, 0.5, 0.68, 0.28 + r * 0.5, -0.4);
        for (let i = 0; i < 6; i++) d.cyl('warm', 0.06, 0.34, 0.2 + i * 0.19, 0.31 + r * 0.5, -0.45, 0, 0, 0.045);
      }
    }
  });
}

// ---- barracks: one more squad tent per level, each with duckboards, stove and lamp
const BARRACKS: [number, number, number][] = [[-9.4, 17.6, 0.08], [4.6, 19.2, -0.1], [9.6, 18.6, 0.12], [-9.6, 22.4, -0.06], [9.8, 23.4, 0.05]];
add('barracks', 'ค่ายทหาร', 0, 20, 11, 3, FOB_UPGRADES.barracks.values.length, 1, (d) => {
  BARRACKS.forEach(([x, z, yaw], i) => d.level(i + 2, () => d.at(x, 0, z - 20, yaw, () => {
    d.piece(d.assets.tents[(i + 1) % d.assets.tents.length], 0, 0);
    for (let k = 0; k < 6; k++) d.box('wood', 1.3, 0.04, 0.2, 0, 0.02, -2.2 - k * 0.24);
    d.cyl('warm', 0.07, 1.5, 1.25, 1.6, 0.9);
    d.cyl('hot', 0.12, 0.06, 1.25, 3.1, 0.9, 0, 0, 0.03);
    d.bags(-1.95, -1.5, -1.95, 1.5, 3);
    d.bags(1.95, -1.5, 1.95, 1.5, 3);
    lamp(d, -0.95, 1.55, -2.0);
    d.cyl('wood', 0.035, 1.6, -0.95, 0, -1.95);
    d.cyl('steel', 0.29, 0.86, -1.65, 0, -2.25, 0, 0, 0.29, 18);
  })));
});

// ---- rooms of FOB Anchor
add('room:generator', 'เครื่องปั่นไฟ', 13.4, 8.2, 4, 2.3, 4, 0, (d) => {
  const at: [number, number][] = [[-2.2, -1.3], [1.4, -1.6], [1.4, 1.2], [1.4, 4]];
  at.forEach(([x, z], i) => d.level(i, () => {
    genset(d, x, z, i ? H : 0);
    cable(d, [[x, z], [x - 1.2, z + 0.9], [x - 2.4, z + 0.5], [-5.6, 0.3]]);
  }));
  d.level(1, () => {
    d.box('olive', 0.7, 1.1, 0.3, -0.8, 0.1, -1.7);
    for (let i = 0; i < 3; i++) d.box('screen', 0.12, 0.08, 0.02, -1.0 + i * 0.18, 0.85, -1.86);
    d.cyl('steel', 0.29, 0.88, -0.7, 0, 0.2, 0, 0, 0.29, 18);
  });
  d.level(4, () => genset(d, 1.4, 6.2, H));
});
add('room:workshop', 'โรงช่าง', -14.6, 16.2, 3.4, 3, 2, 0, (d) => {
  [-0.8, 3.7].forEach((z, i) => d.level(i + 1, () => d.at(0, 0, z, 0, () => {
    for (const [a, b] of [[-1.9, -1.7], [1.9, -1.7], [1.9, 1.7], [-1.9, 1.7]]) d.cyl('steel', 0.05, 2.5, a, 0, b);
    for (const b of [-1.7, 0, 1.7]) {
      d.bar('steel', 0.03, [-1.95, 2.5, b], [1.95, 2.5, b]);
      d.bar('steel', 0.025, [-1.95, 2.5, b], [0, 3.1, b]);
      d.bar('steel', 0.025, [0, 3.1, b], [1.95, 2.5, b]);
    }
    d.put(geo('shop-roof', () => corrugated(4.2, 3.9, 0.62)), 'sheet', 0, 2.52, 0);
    roofLoad(d, 4.2, 3.9, (x) => 2.52 + 0.62 * (1 - (x / 2.1) ** 2));
    // bench, vice, tool board
    d.box('wood', 2.6, 0.06, 0.65, -0.4, 0.86, 1.3);
    for (const [a, b] of [[-1.6, 1.05], [0.8, 1.05], [-1.6, 1.55], [0.8, 1.55]]) d.box('wood', 0.08, 0.86, 0.08, a, 0, b);
    d.box('wood', 2.6, 0.9, 0.03, -0.4, 1.15, 1.64);
    for (let k = 0; k < 9; k++) d.box('steel', 0.04, 0.22 + (k % 3) * 0.09, 0.03, -1.5 + k * 0.27, 1.45, 1.6);
    d.box('steel', 0.14, 0.16, 0.24, 0.55, 0.92, 1.05);
    d.box('olive', 0.62, 0.85, 0.42, 1.35, 0, 1.3);
    for (let k = 0; k < 4; k++) d.box('steel', 0.5, 0.02, 0.03, 1.35, 0.16 + k * 0.2, 1.08);
    // engine on a hoist, still hot
    d.at(-0.3, 0, -0.5, 0.4, () => {
      for (const s of [-1, 1]) {
        d.bar('steel', 0.035, [s * 0.55, 0, -0.6], [0, 2.1, 0]);
        d.bar('steel', 0.035, [s * 0.55, 0, 0.6], [0, 2.1, 0]);
      }
      d.bar('dark', 0.012, [0, 2.1, 0], [0, 1.2, 0], 4);
      d.box('warm', 0.42, 0.42, 0.7, 0, 0.66, 0);
      d.box('warm', 0.5, 0.14, 0.62, 0, 1.06, 0);
      for (let k = 0; k < 4; k++) d.cyl('hot', 0.03, 0.2, 0.27, 0.82, -0.24 + k * 0.16, 0, H);
      d.cyl('dark', 0.16, 0.05, 0, 0.68, -0.38, H);
    });
    d.box('lamp', 1.1, 0.05, 0.1, -0.2, 2.36, 0.6);
    d.cyl('steel', 0.11, 1.25, 1.55, 0, -0.4);
    d.cyl('olive', 0.11, 1.1, 1.55, 0, -0.1);
  })));
});
add('room:motorpool', 'โรงรถ', 14.4, 19, 5, 3, 2, 0, (d) => {
  [d.assets.truck, d.assets.truck].forEach((t, i) => d.level(i + 1, () => {
    d.piece(t, 0, i * 6.6, i ? 0.05 : -0.04);
    d.at(-2.1, 0, i * 6.6 + 0.6, 0, () => {
      for (let k = 0; k < 3; k++) d.fort('tyre', 0, k * 0.192, 0, k);
      d.cyl('steel', 0.29, 0.88, 0.1, 0, 1.1, 0, 0, 0.29, 18);
      d.cyl('steel', 0.29, 0.88, -0.45, 0, 1.4, 0, 0, 0.29, 18);
      d.box('olive', 0.18, 0.46, 0.34, 0.1, 0, -0.75);
      d.box('olive', 0.18, 0.46, 0.34, -0.12, 0, -0.78);
    });
  }));
});
add('room:comms', 'ห้องสื่อสาร', -15.8, 12.0, 1.8, 12, 3, 0, (d) => {
  d.level(1, () => {
    d.box('steel', 1.3, 0.12, 1.3, 0, 0, 0);
    lattice(d, 0.1, 8, 0.85, 0.6);
    dish(d, 0, 6.2, -0.5, 0.55, 0.25, 1.2);
    d.box('olive', 0.7, 1.2, 0.5, 1.15, 0, 0.1);
    d.box('screen', 0.3, 0.2, 0.02, 1.15, 0.8, -0.16);
    for (const [a, b] of [[-1.7, -1.6], [2.2, -1.5], [1.9, 1.3]]) d.bar('steel', 0.009, [0, 7.6, 0], [a, 0, b], 4);
    d.cyl('lamp', 0.06, 0.12, 0.3, 8, 0.3);
  });
  d.level(2, () => {
    lattice(d, 8, 11.5, 0.6, 0.42);
    dish(d, 0.15, 8.9, -0.42, 0.7, -0.5, 1.15);
    for (let i = 0; i < 4; i++) d.box('steel', 0.14, 1.0, 0.07, Math.cos(i * H) * 0.4, 10.2, Math.sin(i * H) * 0.4, 0, -i * H + H);
  });
  d.level(3, () => {
    lattice(d, 11.5, 14.5, 0.42, 0.26);
    d.cyl('steel', 0.03, 2.4, 0, 14.5, 0);
    for (let i = 0; i < 5; i++) d.bar('steel', 0.01, [-0.6 + i * 0.05, 14.9 + i * 0.35, 0], [0.6 - i * 0.05, 14.9 + i * 0.35, 0], 4);
    d.cyl('lamp', 0.07, 0.14, 0, 16.9, 0);
    // satellite terminal on the ground
    d.at(1.6, 0, 1.75, 0, () => {
      for (const a of [0.5, 2.6, 4.7]) d.bar('dark', 0.03, [0, 0.75, 0], [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55]);
      dish(d, 0, 0.85, 0, 0.8, 0.9, 0.75);
    });
  });
});
add('room:quarters', 'ห้องพักกำลังพล', 0, 27.5, 9, 2.8, 3, 0, (d) => {
  [-0.2, -6.6, 6.4].forEach((x, i) => d.level(i + 1, () => d.at(x, 0, 0, 0, () => {
    d.put(geo('quonset', () => {
      const n = 60;
      const g = new THREE.CylinderGeometry(2.45, 2.45, 5.6, 36, n, true, -H, PI).rotateX(-H);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const s = Math.round(((p.getZ(k) + 2.8) / 5.6) * n) % 2 ? 1.012 : 0.99;
        p.setXY(k, p.getX(k) * s, Math.abs(p.getY(k)) * s);
      }
      g.computeVertexNormals();
      return g;
    }), 'sheet', 0, 0, 0);
    for (const s of [-1, 1]) {
      d.put(geo('quonset-end', () => new THREE.CircleGeometry(2.4, 30, 0, PI)), 'wood', 0, 0, s * 2.72, 0, s < 0 ? PI : 0);
      d.box('dark', 0.9, 1.95, 0.05, 0, 0, s * 2.75);
      for (const k of [-1.25, 1.25]) {
        d.box('warm', 0.62, 0.6, 0.03, k, 0.95, s * 2.75);
        for (const e of [-0.33, 0, 0.33]) d.box('wood', 0.05, 0.66, 0.05, k + e, 0.92, s * 2.77);
      }
    }
    lamp(d, 0, 2.05, -2.82);
    d.cyl('warm', 0.08, 1.0, 0.9, 2.1, 1.2);
    d.cyl('hot', 0.13, 0.06, 0.9, 3.1, 1.2, 0, 0, 0.03);
    d.bags(-1.5, -3.5, -0.7, -3.5, 4);
    d.bags(0.7, -3.5, 1.5, -3.5, 4);
  })));
});
add('room:engineering', 'ห้องวิศวกรรม', -13.9, 26, 3.6, 5, 2, 0, (d) => {
  d.level(1, () => {
    for (let i = 0; i < 3; i++) d.piece(d.assets.twall, -2.4 + i * 1.25, 1.4, 0);
    d.at(1.9, 0, 0.6, 0.5, () => {
      // cement mixer
      for (const s of [-1, 1]) {
        d.bar('steel', 0.03, [s * 0.4, 0, -0.5], [s * 0.4, 0.95, 0]);
        d.bar('steel', 0.03, [s * 0.4, 0, 0.5], [s * 0.4, 0.95, 0]);
        d.put(geo('wheel', () => new THREE.TorusGeometry(0.2, 0.06, 8, 20).rotateY(H)), 'rubber', s * 0.48, 0.24, 0.5);
      }
      d.put(geo('drum', () => new THREE.LatheGeometry([[0, -0.45], [0.26, -0.42], [0.42, -0.05], [0.42, 0.12], [0.22, 0.5], [0.24, 0.52]].map(([x, y]) => new THREE.Vector2(x, y)), 24)), 'steel', 0, 1.05, 0, -0.6);
      d.box('warm', 0.3, 0.35, 0.3, 0.62, 0.6, 0);
    });
    for (let i = 0; i < 7; i++) d.bar('steel', 0.05, [-2.2 + (i % 4) * 0.13, 0.08 + Math.floor(i / 4) * 0.1, -2.3], [-2.2 + (i % 4) * 0.13, 0.08 + Math.floor(i / 4) * 0.1, -0.2], 4);
    d.bags(0.9, -1.6, 2.6, -1.6, 4);
  });
  d.level(2, () => {
    // gantry crane carrying a T-wall
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) d.bar('steel', 0.07, [s * 3.1, 0.1, 1.4 + k * 0.9], [s * 3.1, 4.7, 1.4]);
      d.box('steel', 0.18, 0.16, 2.2, s * 3.1, 0.12, 1.4);
    }
    d.box('steel', 6.6, 0.3, 0.2, 0, 4.7, 1.4);
    d.box('warm', 0.5, 0.36, 0.42, 1.5, 4.34, 1.4);
    d.bar('dark', 0.02, [1.5, 4.4, 1.4], [1.5, 3.9, 1.4], 4);
    d.piece(d.assets.twall, 1.5, 1.4, 0, 0.35);
    lamp(d, -2, 4.4, 1.3);
  });
});

// ---- Command Upgrades: firepower
const RACKS: [string, GunKind, number][] = [['fp_ar', 'ar', -3.1], ['fp_smg', 'smg', 2.9], ['fp_lmg', 'lmg', 8.2], ['fp_dmr', 'dmr', -8.2], ['fp_sg', 'sg', -12.4]];
for (const [id, kind, x] of RACKS) add(`cmd:${id}`, '', x, 4.6, 1, 1.4, 5, 0, gunRack(kind));
add('cmd:fp_marks', '', 0, 0, 11, 2.4, 3, 0, (d) => {
  // spotting scopes on the parapet
  [6.45, -9.7, 9.7].forEach((x, i) => d.level(i + 1, () => d.at(x, 1.52, 0.2, 0, () => {
    for (const a of [0.5, 2.6, 4.7]) d.bar('dark', 0.018, [0, 0.42, 0], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 5);
    d.cyl('dark', 0.075, 0.42, 0, 0.3, -0.02, H, 0, 0.055, 14);
    d.cyl('screen', 0.06, 0.02, 0, 0.5, -0.24, H, 0, 0.06, 14);
    d.cyl('warm', 0.03, 0.12, 0, 0.46, 0.24, H - 0.6);
    d.box('dark', 0.1, 0.07, 0.12, 0, 0.58, 0.05);
  })));
});
// ---- logistics
add('cmd:lg_salvage', '', 10.9, 14.2, 1.8, 1.7, 5, 0, (d) => {
  const spot: [number, number, number][] = [[0, -0.8, 0], [0, 0.5, 0], [1.4, -0.8, 0], [0, -0.8, 0.98], [0, 0.5, 0.98]];
  spot.forEach(([x, z, y], i) => d.level(i + 1, () => d.at(x, y, z, 0.05 * (i - 2), () => {
    pallet(d, 0, 0);
    if (i % 2) {
      for (let k = 0; k < 6; k++) d.box('wood', 0.36, 0.38, 0.36, -0.38 + (k % 3) * 0.38, 0.13 + Math.floor(k / 3) * 0.4, 0);
      for (const k of [-0.2, 0.2]) d.box('cloth', 1.16, 0.02, 0.05, 0, 0.92, k);
    } else {
      d.box('canvas', 1.1, 0.72, 0.74, 0, 0.13, 0);
      for (const k of [-0.32, 0.32]) d.box('dark', 0.05, 0.74, 0.76, k, 0.13, 0);
      d.box('dark', 1.12, 0.05, 0.76, 0, 0.45, 0);
    }
  })));
});
add('cmd:lg_parts', '', -12.2, 13.0, 1.1, 2, 4, 0, (d) => {
  for (const [a, b] of [[-0.75, -0.22], [0.75, -0.22], [-0.75, 0.22], [0.75, 0.22]]) d.box('steel', 0.045, 1.85, 0.045, a, 0, b);
  for (let l = 1; l <= 4; l++)
    d.level(l, () => {
      const y = 0.12 + (l - 1) * 0.46;
      d.box('steel', 1.54, 0.03, 0.48, 0, y, 0);
      if (l % 2) {
        for (let i = 0; i < 4; i++) d.box('olive', 0.28, 0.2 + (i % 2) * 0.08, 0.36, -0.55 + i * 0.36, y + 0.03, 0);
      } else {
        for (let i = 0; i < 4; i++) d.cyl('steel', 0.1, 0.09, -0.55 + i * 0.24, y + 0.03 + (i % 2) * 0.02, 0, 0, 0, 0.1, 16);
        d.cyl('dark', 0.13, 0.34, 0.52, y + 0.06, 0, 0, H);
      }
    });
});
add('cmd:lg_bounty', '', 6.6, 14.6, 2.6, 1.3, 3, 0, (d) => {
  [-1.7, 0, 1.7].forEach((x, i) => d.level(i + 1, () => d.at(x, 0, 0, 0.06 * (i - 1), () => {
    // skip with sloped ends, heaped with scrap
    const skip = geo('skip', () => {
      const s = new THREE.Shape([[-0.55, 0], [0.55, 0], [0.72, 0.8], [0.64, 0.8], [0.49, 0.08], [-0.49, 0.08], [-0.64, 0.8], [-0.72, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)));
      return new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false }).translate(0, 0.06, -0.6);
    });
    d.put(skip, 'olive');
    for (const k of [-0.58, 0.58]) d.box('olive', 1.25, 0.74, 0.04, 0, 0.08, k);
    for (const k of [-0.35, 0, 0.35]) for (const s of [-1, 1]) d.box('olive', 0.05, 0.8, 0.07, s * 0.67, 0.06, k, 0, 0, -s * 0.21);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4;
      const r = 0.42 * Math.sqrt(k / 16);
      if (k % 4 === 0) d.put(geo('rim', () => new THREE.TorusGeometry(0.17, 0.05, 8, 18)), 'dark', Math.cos(a) * r, 0.86, Math.sin(a) * r, a, 1, 0);
      else d.box('scrap', 0.1 + (k % 3) * 0.14, 0.05 + (k % 2) * 0.09, 0.45, Math.cos(a) * r, 0.68 + (1 - r) * 0.16, Math.sin(a) * r * 0.8, a * 0.7, a, a * 0.3);
    }
  })));
});
add('cmd:lg_nades', '', 0.6, 3.5, 6.5, 0.6, 3, 0, (d) => {
  [2.3, -7.7, 9.0].forEach((x, i) => d.level(i + 1, () => d.at(x, 0, 0, 0.12 * (i - 1), () => {
    // open grenade crate, lid thrown back
    d.box('wood', 0.8, 0.05, 0.5, 0, 0, 0);
    for (const s of [-1, 1]) {
      d.box('wood', 0.8, 0.3, 0.03, 0, 0.02, s * 0.25);
      d.box('wood', 0.03, 0.3, 0.5, s * 0.39, 0.02, 0);
    }
    d.box('wood', 0.82, 0.5, 0.03, 0, 0.26, 0.38, 0.35);
    for (let k = 0; k < 15; k++) {
      const a = -0.3 + (k % 5) * 0.15;
      const b = -0.14 + Math.floor(k / 5) * 0.14;
      d.put(geo('frag', () => new THREE.SphereGeometry(0.045, 12, 8).scale(1, 1.2, 1)), 'olive', a, 0.27, b);
      d.cyl('steel', 0.014, 0.05, a, 0.31, b);
    }
  })));
});
// ---- fortification
add('cmd:ft_wall', '', 0, 16.6, 18, 3.6, 5, 0, (d) => {
  for (let l = 1; l <= 5; l++) d.level(l, () => {
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) d.piece(d.assets.twall, s * 18.6, -6.1 + (l - 1) * 3.36 + k * 1.12, H + Math.sin(l * 3 + k * 5) * 0.03);
  });
});
add('cmd:ft_repair', '', 8.6, 7.2, 1.2, 1.2, 3, 0, (d) => {
  d.level(1, () => {
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) d.box('wood', 0.2, 0.07, 1.9, -0.75 + i * 0.22, r * 0.09, 0);
  });
  d.level(2, () => {
    for (let i = 0; i < 3; i++) d.put(geo('roll', () => new THREE.TorusGeometry(0.3, 0.09, 8, 24).rotateX(H)), 'steel', 0.65, 0.1 + i * 0.18, -0.55);
    for (let i = 0; i < 8; i++) d.bar('steel', 0.02, [-0.72 + i * 0.09, 0.37, -0.85], [-0.72 + i * 0.09, 0.37, 0.85], 4);
  });
  d.level(3, () => {
    for (let i = 0; i < 10; i++) d.fort('sandbag', 0.7, Math.floor(i / 2) * 0.12, 0.2 + (i % 2) * 0.4, (Math.floor(i / 2) % 2) * 0.15);
    d.at(-0.2, 0.42, 0.1, 0.3, () => {
      d.box('olive', 0.6, 0.26, 0.28, 0, 0, 0);
      d.box('steel', 0.4, 0.03, 0.03, 0, 0.3, 0);
    });
  });
});
// ---- squad
add('cmd:sq_cadre', '', 1.0, 21.6, 1.8, 5, 3, 0, (d) => {
  const dummy = (x: number) => d.at(x, 0, 0, 0, () => {
    d.cyl('wood', 0.05, 1.75, 0, 0, 0);
    d.box('wood', 0.8, 0.04, 0.12, 0, 0, 0);
    d.box('wood', 0.12, 0.04, 0.8, 0, 0, 0);
    d.put(geo('torso', () => new THREE.CapsuleGeometry(0.2, 0.42, 6, 16).scale(1, 1, 0.72)), 'cloth', 0, 1.15, 0);
    d.put(geo('head', () => new THREE.SphereGeometry(0.13, 16, 12).scale(0.9, 1.12, 1)), 'cloth', 0, 1.72, 0);
    d.bar('wood', 0.035, [-0.48, 1.36, 0], [0.48, 1.36, 0]);
    for (const y of [1.0, 1.3]) d.put(geo('strap', () => new THREE.TorusGeometry(0.2, 0.015, 5, 20).rotateX(H).scale(1, 1, 0.74)), 'dark', 0, y, 0);
  });
  d.level(1, () => dummy(-0.8));
  d.level(2, () => {
    dummy(0.4);
    for (const s of [-1, 1]) d.box('wood', 0.07, 1.5, 0.07, 1.6 + s * 0.35, 0, 0);
    d.box('wood', 0.78, 0.8, 0.03, 1.6, 0.75, -0.04);
    for (const r of [0.12, 0.22, 0.32]) d.put(geo(`ring${r}`, () => new THREE.TorusGeometry(r, 0.014, 5, 28)), 'dark', 1.6, 1.15, -0.065);
  });
  d.level(3, () => {
    d.cyl('steel', 0.04, 6, -1.9, 0, 0.3, 0, 0, 0.025);
    d.put(geo('ball', () => new THREE.SphereGeometry(0.07, 12, 8)), 'steel', -1.9, 6.05, 0.3);
    d.put(geo('flag', () => {
      const g = new THREE.PlaneGeometry(1.5, 0.95, 20, 8);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.75) * 5) * 0.05 * (p.getX(i) + 0.75));
      g.computeVertexNormals();
      return swayFlag(g, -0.75, 0.75, 0.13);
    }), 'cloth', -1.12, 5.45, 0.3);
  });
});
add('cmd:sq_fourth', '', 4.1, 6.7, 1.2, 1.6, 1, 0, (d) => {
  d.level(1, () => {
    // cot under a mosquito-net shelter, with the new operator's pack and helmet
    d.box('canvas', 1.85, 0.05, 0.72, 0, 0.4, 0);
    for (const s of [-1, 1]) {
      d.bar('steel', 0.018, [-0.92, 0.43, s * 0.36], [0.92, 0.43, s * 0.36]);
      for (const x of [-0.75, 0, 0.75]) d.bar('steel', 0.015, [x, 0, s * 0.36], [x, 0.43, -s * 0.36], 5);
      for (const x of [-0.92, 0.92]) d.cyl('dark', 0.015, 1.6, x, 0, s * 0.42);
    }
    d.put(geo('fly', () => cloth(2.1, 1.1, 0.14, 0.012)), 'canvas', 0, 1.62, 0);
    d.put(geo('bedroll', () => new THREE.CapsuleGeometry(0.11, 0.5, 6, 14).rotateX(H)), 'cloth', -0.72, 0.53, 0);
    d.box('olive', 0.36, 0.5, 0.26, 1.25, 0, 0.1, -0.12);
    d.box('olive', 0.26, 0.2, 0.1, 1.25, 0.08, -0.08, -0.12);
    d.put(geo('helmet', () => new THREE.SphereGeometry(0.14, 18, 10, 0, PI * 2, 0, PI * 0.55)), 'olive', 0.5, 0.46, 0);
  });
});
// ---- support
add('cmd:sk_mortar', '', -1.7, 7.0, 4, 1.4, 3, 0, (d) => {
  [0, -2.9, 2.9].forEach((x, i) => d.level(i + 1, () => {
    d.ring(x, 0, 1.0, 4, -H, 0.01);
    d.at(x, 0, 0, 0.12 * (i - 1), () => {
      d.cyl('steel', 0.24, 0.05, 0, 0.0, 0.28, -0.3, 0, 0.24, 20);
      d.bar('warm', 0.055, [0, 0.08, 0.3], [0, 1.22, -0.25], 16);
      for (const s of [-1, 1]) d.bar('steel', 0.02, [0, 0.95, -0.12], [s * 0.36, 0.02, -0.55]);
      d.box('dark', 0.16, 0.08, 0.06, 0, 0.9, -0.16);
      for (let k = 0; k < 4; k++) {
        d.cyl('olive', 0.04, 0.24, 0.5 + (k % 2) * 0.11, 0.06, 0.3 + Math.floor(k / 2) * 0.12, 0, 0, 0.04);
        d.cyl('olive', 0.04, 0.09, 0.5 + (k % 2) * 0.11, 0.3, 0.3 + Math.floor(k / 2) * 0.12, 0, 0, 0.008);
      }
    });
  }));
});
add('cmd:sk_a10', '', -11.0, 6.7, 1, 2.4, 3, 0, (d) => {
  d.level(1, () => {
    // forward air controller: radio on its pack frame, whip aerial
    d.box('olive', 0.42, 0.5, 0.26, -0.5, 0, 0.2);
    d.box('screen', 0.2, 0.08, 0.02, -0.5, 0.36, 0.06);
    d.cyl('dark', 0.012, 2.1, -0.66, 0.5, 0.25, 0, 0.05, 0.004);
    d.box('dark', 0.07, 0.05, 0.2, -0.4, 0.5, 0.18);
  });
  d.level(2, () => {
    // laser designator on a tripod, looking over the wall
    d.at(0.35, 0, -0.1, 0, () => {
      for (const a of [0.5, 2.6, 4.7]) d.bar('dark', 0.025, [0, 1.35, 0], [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45]);
      d.box('olive', 0.26, 0.22, 0.44, 0, 1.38, 0);
      d.cyl('screen', 0.06, 0.03, -0.05, 1.47, -0.23, H);
      d.cyl('hot', 0.03, 0.03, 0.07, 1.46, -0.23, H);
      d.box('dark', 0.1, 0.06, 0.1, 0, 1.6, 0.12);
    });
  });
  d.level(3, () => {
    d.put(geo('panel', () => cloth(0.7, 1.5, 0.0, 0.012)), 'hot', -0.1, 0.05, 1.0, 0, H);
    d.cyl('dark', 0.05, 0.12, 0.85, 0, 0.9);
    d.cyl('lamp', 0.05, 0.1, 0.85, 0.12, 0.9);
  });
});
add('cmd:sk_fire', '', 9.0, 9.7, 1, 3.2, 3, 0, (d) => {
  d.level(1, () => {
    // fire direction table: map board and laptop
    d.box('wood', 1.0, 0.04, 0.6, 0, 0.75, -0.1);
    for (const [a, b] of [[-0.45, -0.35], [0.45, -0.35], [-0.45, 0.15], [0.45, 0.15]]) d.bar('steel', 0.018, [a, 0, b], [a, 0.75, b]);
    d.box('dark', 0.36, 0.02, 0.26, -0.2, 0.79, -0.1);
    d.box('screen', 0.36, 0.24, 0.015, -0.2, 0.81, -0.24, -0.25);
    d.box('cloth', 0.4, 0.006, 0.44, 0.26, 0.79, -0.1, 0, 0.1);
  });
  d.level(2, () => d.at(0.1, 0, 0.75, 0, () => {
    // counter-battery radar: flat array on a mast
    for (const a of [0.8, 2.36, 3.93, 5.5]) d.bar('steel', 0.03, [0, 0.45, 0], [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6]);
    d.cyl('steel', 0.06, 2.0, 0, 0.3, 0);
    d.box('olive', 1.1, 0.8, 0.12, 0, 2.2, -0.08, -0.15);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) d.box('warm', 0.13, 0.13, 0.02, -0.42 + i * 0.168, 2.27 + k * 0.17, -0.16 + k * 0.026, -0.15);
    d.box('dark', 0.34, 0.3, 0.2, 0, 2.4, 0.08);
  }));
  d.level(3, () => {
    d.cyl('steel', 0.03, 3.6, -0.7, 0, 0.7);
    for (let i = 0; i < 4; i++) d.bar('steel', 0.01, [-1.0 + i * 0.03, 3.0 + i * 0.16, 0.7], [-0.4 - i * 0.03, 3.0 + i * 0.16, 0.7], 4);
    d.box('olive', 0.5, 0.7, 0.4, 0.72, 0, -0.1);
    d.box('screen', 0.32, 0.2, 0.02, 0.72, 0.42, -0.31);
  });
});
add('cmd:sk_uav', '', 0.8, 17.6, 2.2, 1, 3, 0, (d) => {
  [-1.4, 0, 1.4].forEach((x, i) => d.level(i + 1, () => d.at(x, 0, 0, 0, () => {
    d.cyl('dark', 0.58, 0.05, 0, 0, 0, 0, 0, 0.58, 28);
    d.put(geo('padring', () => new THREE.TorusGeometry(0.48, 0.02, 5, 32).rotateX(H)), 'lamp', 0, 0.055, 0);
    if (i) d.at(0, 0.06, 0, 0.3 * i, () => quadcopter(d));
    else d.box('olive', 0.5, 0.3, 0.36, 0, 0, 0.85);
  })));
});
add('cmd:sk_nade', '', 0, 1.7, 13.6, 1.4, 3, 0, (d) => {
  ([[-13.4, 0], [13.4, 0], [-13.4, 1.5]] as const).forEach(([x, z], i) => d.level(i + 1, () => d.at(x, 0, z, 0, () => {
    // automatic grenade launcher on its tripod
    for (const [a, b] of [[-0.45, -0.35], [0.45, -0.35], [0, 0.75]]) d.bar('dark', 0.03, [0, 0.85, 0], [a, 0, b]);
    d.box('dark', 0.24, 0.24, 0.62, 0, 0.9, 0.05);
    d.cyl('warm', 0.045, 0.5, 0, 0.78, -0.5, H, 0, 0.045, 14);
    d.box('olive', 0.26, 0.3, 0.34, -0.3, 0.82, 0.05);
    for (const s of [-1, 1]) d.bar('dark', 0.015, [s * 0.07, 0.96, 0.36], [s * 0.07, 1.08, 0.5]);
    d.bags(-0.8, -0.75, 0.8, -0.75, 3);
  })));
});

function quadcopter(d: Draft) {
  d.box('dark', 0.2, 0.08, 0.3, 0, 0.12, 0);
  d.box('warm', 0.12, 0.05, 0.16, 0, 0.2, 0);
  d.put(geo('gimbal', () => new THREE.SphereGeometry(0.05, 12, 8)), 'screen', 0, 0.09, -0.15);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    d.bar('dark', 0.014, [a * 0.08, 0.16, b * 0.1], [a * 0.3, 0.19, b * 0.3], 5);
    d.cyl('hot', 0.03, 0.05, a * 0.3, 0.18, b * 0.3);
    d.box('dark', 0.34, 0.006, 0.025, a * 0.3, 0.235, b * 0.3, 0, a * b + 0.4);
  }
  for (const s of [-1, 1]) {
    d.bar('dark', 0.01, [s * 0.13, 0.0, -0.16], [s * 0.13, 0.0, 0.16], 5);
    for (const b of [-0.1, 0.1]) d.bar('dark', 0.008, [s * 0.13, 0, b], [s * 0.08, 0.13, b], 5);
  }
}
/** the UAV that patrols over the yard once UAV Marking is bought */
export const patrolDrone = (d: Draft) => quadcopter(d);

/** scaffolding round a room that is still being built */
export function scaffold(d: Draft, x: number, z: number, r: number) {
  const w = Math.min(1.7, r * 0.7);
  d.at(x, 0, z, 0, () => {
    for (const [a, b] of [[-w, -w], [w, -w], [w, w], [-w, w]]) d.cyl('steel', 0.035, 3.1, a, 0, b);
    for (const y of [1.3, 2.7]) {
      for (const s of [-1, 1]) {
        d.bar('steel', 0.028, [-w, y, s * w], [w, y, s * w]);
        d.bar('steel', 0.028, [s * w, y, -w], [s * w, y, w]);
      }
      for (let i = 0; i < 3; i++) d.box('wood', w * 2 + 0.3, 0.045, 0.24, 0, y + 0.03, w - 0.05 - i * 0.26);
    }
    d.bar('steel', 0.022, [-w, 0.1, -w], [w, 1.3, -w]);
    d.bar('steel', 0.022, [w, 1.3, w], [-w, 2.7, w]);
    pallet(d, 0, -0.2);
    for (let i = 0; i < 6; i++) d.fort('sandbag', -0.28 + (i % 2) * 0.56, 0.13 + Math.floor(i / 2) * 0.12, -0.2, 0);
    lamp(d, w, 2.4, -w);
  });
}

// ------------------------------------------------------------------------------------------ lookups
for (const u of UPGRADES) {
  const s = list.find((x) => x.id === `cmd:${u.id}`);
  if (s) s.label = u.th;
}
export const FOB_STRUCTURES: readonly FobStructure[] = list;
export const FOB_STRUCTURE: ReadonlyMap<StructId, FobStructure> = new Map(list.map((s) => [s.id, s]));

const spots = new Map<string, { x: number; z: number; h: number }>();
/** where a level's new parts stand (the middle of what it adds), for the fly-over and the hologram pin */
export function focusOf(parts: readonly FobPart[], s: FobStructure, level: number): { x: number; z: number; h: number } {
  const lv = Math.min(level, s.max);
  const known = spots.get(`${s.id}:${lv}`);
  if (known) return known;
  const own = parts.filter((p) => p.lv === lv);
  if (!own.length) return { x: s.x, z: s.z, h: s.h };
  const box = new THREE.Box3();
  const b = new THREE.Box3();
  for (const p of own) {
    if (!p.geo.boundingBox) p.geo.computeBoundingBox();
    box.union(b.copy(p.geo.boundingBox!).applyMatrix4(p.m));
  }
  const spot = { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, h: box.max.y };
  spots.set(`${s.id}:${lv}`, spot);
  return spot;
}

const drafts = new Map<StructId, FobPart[]>();
let draftsFor: FobAssets | null = null;
/** every part of a structure, all levels; drawn once per set of loaded models */
export function partsOf(s: FobStructure, assets: FobAssets): FobPart[] {
  if (draftsFor !== assets) {
    drafts.clear();
    spots.clear();
    draftsFor = assets;
  }
  let p = drafts.get(s.id);
  if (!p) {
    const d = new Draft(assets);
    s.build(d);
    p = d.parts;
    // an unbought upgrade shows nothing; only the FOB's own generator stands there from the start
    if (s.base === 0 && s.id !== 'room:generator') for (const q of p) q.lv = Math.max(1, q.lv);
    drafts.set(s.id, p);
  }
  return p;
}
