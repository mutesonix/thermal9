import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FortKind, FortificationKit } from '../procedural/fortifications';
import type { StreetPiece } from '../procedural/streetKit';

/**
 * Drafting table for FOB structures: a structure is a list of parts (geometry + material name + place),
 * each tagged with the level that puts it up. Nothing here knows about sensors or screens, so the
 * battlefield and the hologram can both draw the same parts.
 */
export type FobMat = 'steel' | 'olive' | 'dark' | 'canvas' | 'wood' | 'warm' | 'hot' | 'lamp' | 'screen' | 'rubber' | 'cloth' | 'scrap' | 'gun' | 'sheet' | 'net';
export interface FobPart {
  geo: THREE.BufferGeometry;
  mat: FobMat | THREE.Material | FortKind | 'sandfill';
  m: THREE.Matrix4;
  /** the level this part appears at (0 = always there) */
  lv: number;
}

/** models shared with the rest of the map; anything that failed to load is left out */
export interface FobAssets {
  fort: FortificationKit;
  /** squad tents, one look after another */
  tents: StreetPiece[];
  twall: StreetPiece | null;
  hedgehogs: StreetPiece[];
  tetrapod: StreetPiece | null;
  truck: StreetPiece | null;
}

const geos = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => geos.get(key) ?? (geos.set(key, make()), geos.get(key)!);
const n3 = (v: number) => v.toFixed(3);

export class Draft {
  readonly parts: FobPart[] = [];
  private frame = new THREE.Matrix4();
  private lv = 0;
  constructor(readonly assets: FobAssets) {}

  /** everything drawn inside `fn` appears at this level */
  level(lv: number, fn: () => void) {
    const keep = this.lv;
    this.lv = lv;
    fn();
    this.lv = keep;
  }
  /** draw inside a local frame */
  at(x: number, y: number, z: number, yaw: number, fn: () => void) {
    const keep = this.frame.clone();
    this.frame.multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    fn();
    this.frame = keep;
  }
  put(geo: THREE.BufferGeometry, mat: FobPart['mat'], x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
    this.parts.push({ geo, mat, m: m.premultiply(this.frame), lv: this.lv });
  }
  /** box standing on y (its bottom), edges softened when it is big enough to notice */
  box(mat: FobPart['mat'], w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const r = Math.min(w, h, d) > 0.3 ? 0.035 : 0;
    const geo = once(`b${n3(w)},${n3(h)},${n3(d)}`, () => (r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d)));
    this.put(geo, mat, x, y + h / 2, z, rx, ry, rz);
  }
  /** upright cylinder standing on y; r1 = top radius */
  cyl(mat: FobPart['mat'], r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0, r1 = r, seg = 12) {
    const geo = once(`c${n3(r1)},${n3(r)},${n3(h)},${seg}`, () => new THREE.CylinderGeometry(r1, r, h, seg));
    this.put(geo, mat, x, y + h / 2, z, rx, 0, rz);
  }
  /** pipe from a to b */
  bar(mat: FobPart['mat'], r: number, a: [number, number, number], b: [number, number, number], seg = 6) {
    const va = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(va);
    const len = d.length();
    const geo = once(`p${n3(r)},${seg}`, () => new THREE.CylinderGeometry(r, r, 1, seg));
    const m = new THREE.Matrix4().compose(va.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, len, 1));
    this.parts.push({ geo, mat, m: m.premultiply(this.frame), lv: this.lv });
  }
  /** loaded model, all its materials */
  piece(p: StreetPiece | null | undefined, x: number, z: number, yaw = 0, y = 0, s = 1) {
    if (!p) return;
    for (const q of p.parts) this.put(q.geometry, q.material, x, y, z, 0, yaw, 0, s);
  }
  /** a piece of the fortification kit the FOB wall itself is made of */
  fort(kind: FortKind, x: number, y: number, z: number, yaw: number, tiltX = 0, tiltZ = 0) {
    const v = this.assets.fort.variants[kind];
    const pick = v[Math.abs(Math.round(x * 7.3 + z * 13.1 + y * 5)) % v.length];
    pick.parts.forEach((q, i) => this.put(q.geometry, i === 1 ? 'sandfill' : kind, x, y, z, tiltX, yaw, tiltZ));
  }
  /** courses of sandbags along a line, running bond */
  bags(ax: number, az: number, bx: number, bz: number, courses: number, y = 0) {
    const len = Math.hypot(bx - ax, bz - az);
    const yaw = -Math.atan2(bz - az, bx - ax);
    const step = 0.56;
    for (let c = 0; c < courses; c++) {
      const off = c % 2 ? step / 2 : 0;
      for (let t = off + step / 2; t <= len + 0.01 - (c % 2 ? step / 2 : 0); t += step)
        this.fort('sandbag', ax + ((bx - ax) * t) / len, y + c * 0.123, az + ((bz - az) * t) / len, yaw + Math.sin(t * 31 + c * 7) * 0.05);
    }
  }
  /** ring of sandbags with a gap towards `open` (radians) */
  ring(x: number, z: number, r: number, courses: number, open: number, gap = 0.9) {
    const n = Math.max(6, Math.round((2 * Math.PI * r) / 0.56));
    for (let c = 0; c < courses; c++)
      for (let i = 0; i < n; i++) {
        const a = ((i + (c % 2) / 2) / n) * Math.PI * 2;
        const d = Math.atan2(Math.sin(a - open), Math.cos(a - open));
        if (Math.abs(d) < gap / 2) continue;
        this.fort('sandbag', x + Math.cos(a) * r, c * 0.123, z + Math.sin(a) * r, -a + Math.PI / 2);
      }
  }
}

/** One mesh worth of parts: same attributes, one index, world transforms baked in */
export function mergeParts(parts: FobPart[]): THREE.BufferGeometry | null {
  const swings = parts.some((p) => p.geo.hasAttribute('aSway'));
  const list = parts.map((p) => {
    const g = new THREE.BufferGeometry();
    const n = p.geo.getAttribute('position').count;
    for (const k of swings ? ['position', 'normal', 'uv', 'aSway'] : ['position', 'normal', 'uv']) {
      const src = p.geo.getAttribute(k);
      const size = k === 'uv' || k === 'aSway' ? 2 : 3;
      const arr = new Float32Array(n * size);
      if (src) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) arr[i * size + c] = src.getComponent(i, c);
      g.setAttribute(k, new THREE.BufferAttribute(arr, size));
    }
    g.setIndex(p.geo.index ? Array.from(p.geo.index.array) : Array.from({ length: n }, (_, i) => i));
    return g.applyMatrix4(p.m);
  });
  const out = list.length ? mergeGeometries(list) : null;
  for (const g of list) g.dispose();
  return out;
}
