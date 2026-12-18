// Mission 0 layout from Blender.
//
// Tawan lays out Mission 0 in Blender, exports `public/models/mission0/layout.glb`, and the game reads
// the named objects in it (see docs/MISSION0_BLENDER.md for the naming rules). Only names, positions,
// rotations and box sizes are read: the GLB's JSON chunk is parsed by hand (no three.js), so the same code
// runs in the browser and in the headless checks.
//
// Every category is optional: a category that has no object in the file keeps the hand-made layout from
// mission0.ts. A bad name never breaks the game: it becomes a warning and the object is skipped.
//
// Blender -> glTF turns Blender's Z-up into Y-up: Blender (x, y, z) = game (x - ORIGIN_X, -z, y).
// The file is centred on the avenue (game x = 2000), so in Blender the team runs towards +Y.
import type { BlockKind, Rect } from './arena';

/** game x of the Blender origin (= ARENA_X, the avenue centreline) */
export const M0_LAYOUT_ORIGIN_X = 2000;
export const M0_LAYOUT_URL = '/models/mission0/layout.glb';

export interface M0LayoutCar {
  /** file in /models/mission0/cars (no .glb) or pack_car / pack_van / pack_truck */
  model: string;
  variant?: number;
  x: number;
  z: number;
  rot: number;
  burning: boolean;
  crashed: boolean;
  name: string;
}
export interface M0LayoutBox {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  name: string;
}
export interface M0LayoutBlock extends M0LayoutBox {
  kind: BlockKind;
  style?: number;
  faces?: number;
  seed?: number;
  variant?: number;
  tipped?: boolean;
}
export interface M0LayoutPoint {
  x: number;
  z: number;
  y: number;
  yaw: number;
  name: string;
}
export interface M0LayoutSpawn extends M0LayoutPoint {
  wave: 1 | 2 | 3;
  mouth: { x: number; z: number } | null;
}
export interface M0LayoutFurniture extends M0LayoutPoint {
  /** file in /models/mission0 */
  file: string;
}
export interface M0LayoutAsset extends M0LayoutPoint {
  /** path under /models/mission0, with .glb */
  file: string;
  scale: number;
  /** blocks movement like a car (oriented box from the Blender object's mesh, if it has one) */
  solid: M0LayoutBox | null;
  hot: boolean;
}
export interface Mission0Layout {
  assets: M0LayoutAsset[];
  cars: M0LayoutCar[];
  buildings: M0LayoutBlock[];
  props: M0LayoutBlock[];
  nav: Rect[];
  colliders: M0LayoutBox[];
  spawns: M0LayoutSpawn[];
  squad: { sak: M0LayoutPoint | null; cop: M0LayoutPoint | null; extra: (M0LayoutPoint & { model: string })[] };
  furniture: M0LayoutFurniture[];
  flares: M0LayoutPoint[];
  fires: (M0LayoutPoint & { r: number })[];
}

/** FURN_<key> -> model file in /models/mission0 */
export const M0_FURNITURE_FILES: Record<string, string> = {
  lamp: 'street_light.glb',
  trafficlight: 'traffic_light_L.glb',
  busstop: 'busstop_graffiti.glb',
  dumpster: 'dumpster_full_lid_open.glb',
  trashcan: 'metaltrashcan_beaten_overflowing.glb',
};
export const M0_BUILDING_STYLES: Record<string, number> = { brick: 0, metal: 1, paint: 2 };
export const M0_PROP_KINDS: BlockKind[] = ['cone', 'jersey', 'barrier', 'bollard', 'planter', 'wall', 'crate', 'barrel', 'rubble', 'fence'];

// ---------------------------------------------------------------- tiny matrix helpers (column-major 4x4)
type M4 = number[];
const IDENT: M4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a: M4, b: M4): M4 {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function trs(t: number[] = [0, 0, 0], q: number[] = [0, 0, 0, 1], s: number[] = [1, 1, 1]): M4 {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * s[0], 2 * (xy + wz) * s[0], 2 * (xz - wy) * s[0], 0,
    2 * (xy - wz) * s[1], (1 - 2 * (xx + zz)) * s[1], 2 * (yz + wx) * s[1], 0,
    2 * (xz + wy) * s[2], 2 * (yz - wx) * s[2], (1 - 2 * (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
function apply(m: M4, p: number[]): number[] {
  return [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
}
const colLen = (m: M4, c: number) => Math.hypot(m[c * 4], m[c * 4 + 1], m[c * 4 + 2]);

interface GltfNode {
  name?: string;
  children?: number[];
  mesh?: number;
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}
interface GltfJson {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: GltfNode[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  accessors?: { min?: number[]; max?: number[] }[];
}

/** read the JSON chunk of a .glb (or accept a .gltf JSON text) */
export function readGltfJson(buf: ArrayBuffer): GltfJson {
  const dv = new DataView(buf);
  if (buf.byteLength >= 20 && dv.getUint32(0, true) === 0x46546c67) {
    const len = dv.getUint32(12, true);
    const type = dv.getUint32(16, true);
    if (type !== 0x4e4f534a) throw new Error('first GLB chunk is not JSON');
    return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
  }
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
}

/** Blender adds .001 / .002 to copies: drop it */
export const cleanName = (n: string) => n.trim().replace(/\.\d{3,}$/, '');

interface Placed {
  index: number;
  parentIndex: number;
  name: string;
  world: M4;
  /** local box of the node's mesh (from accessor min/max), null for an empty */
  box: { min: number[]; max: number[] } | null;
  parentName: string | null;
  childNames: { name: string; world: M4 }[];
}

/**
 * Parse the layout file. Returns the layout (categories with no object are empty) and a list of
 * human-readable warnings (Thai first, so they can go straight on screen).
 */
export function parseMission0Layout(buf: ArrayBuffer): { layout: Mission0Layout; warnings: string[] } {
  const warnings: string[] = [];
  const json = readGltfJson(buf);
  const nodes = json.nodes ?? [];
  const placed: Placed[] = [];
  const meshBox = (mi: number | undefined) => {
    if (mi == null) return null;
    const mesh = json.meshes?.[mi];
    if (!mesh) return null;
    let min = [Infinity, Infinity, Infinity];
    let max = [-Infinity, -Infinity, -Infinity];
    for (const p of mesh.primitives) {
      const acc = json.accessors?.[p.attributes.POSITION];
      if (!acc?.min || !acc.max) continue;
      min = min.map((v, i) => Math.min(v, acc.min![i]));
      max = max.map((v, i) => Math.max(v, acc.max![i]));
    }
    return Number.isFinite(min[0]) ? { min, max } : null;
  };
  const walk = (ni: number, parent: M4, parentName: string | null, depth: number, parentIndex = -1) => {
    const n = nodes[ni];
    if (!n || depth > 32) return;
    const local = n.matrix ?? trs(n.translation, n.rotation, n.scale);
    const world = mul(parent, local);
    const name = cleanName(n.name ?? '');
    const kids = (n.children ?? []).map((c) => ({ name: cleanName(nodes[c]?.name ?? ''), world: mul(world, nodes[c]?.matrix ?? trs(nodes[c]?.translation, nodes[c]?.rotation, nodes[c]?.scale)) }));
    const index = placed.length;
    placed.push({ index, parentIndex, name, world, box: meshBox(n.mesh), parentName, childNames: kids });
    for (const c of n.children ?? []) walk(c, world, name, depth + 1, index);
  };
  const sceneIdx = json.scene ?? 0;
  const roots = json.scenes?.[sceneIdx]?.nodes ?? nodes.map((_, i) => i);
  for (const r of roots) walk(r, IDENT, null, 0);

  const layout: Mission0Layout = {
    assets: [],
    cars: [],
    buildings: [],
    props: [],
    nav: [],
    colliders: [],
    spawns: [],
    squad: { sak: null, cop: null, extra: [] },
    furniture: [],
    flares: [],
    fires: [],
  };
  const OX = M0_LAYOUT_ORIGIN_X;
  const isUnder = (q: Placed, p: Placed) => {
    for (let i = q.parentIndex; i >= 0; i = placed[i].parentIndex) if (i === p.index) return true;
    return false;
  };
  /** objects under an ASSET_ / CAR_ etc. are that object's parts: never read on their own */
  const partOfNamed = (q: Placed) => {
    for (let i = q.parentIndex; i >= 0; i = placed[i].parentIndex) if (/^(ASSET|CAR|BLDG|PROP|FURN|SQUAD|REF|NAV|COL|FIRE|FLARE)(_|$)/i.test(placed[i].name)) return true;
    return false;
  };
  const point = (p: Placed): M0LayoutPoint => {
    const o = apply(p.world, [0, 0, 0]);
    const f = apply(p.world, [0, 0, 1]);
    return { x: o[0] + OX, y: o[1], z: o[2], yaw: Math.atan2(f[0] - o[0], f[2] - o[2]), name: p.name };
  };
  /** world AABB of the node's mesh (or of a 1 m cube for an empty) */
  const aabb = (p: Placed) => {
    const b = p.box ?? { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] };
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const c = apply(p.world, [i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]]);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], c[k]);
        hi[k] = Math.max(hi[k], c[k]);
      }
    }
    return { x0: lo[0] + OX, x1: hi[0] + OX, y0: lo[1], y1: hi[1], z0: lo[2], z1: hi[2] };
  };
  /** oriented box: centre, size along the node's own axes, yaw */
  const obox = (p: Placed): M0LayoutBox => {
    const b = p.box ?? { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] };
    const c = apply(p.world, [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2]);
    const pt = point(p);
    return {
      x: c[0] + OX,
      z: c[2],
      w: (b.max[0] - b.min[0]) * colLen(p.world, 0),
      h: (b.max[1] - b.min[1]) * colLen(p.world, 1),
      d: (b.max[2] - b.min[2]) * colLen(p.world, 2),
      rot: pt.yaw,
      name: p.name,
    };
  };
  /** oriented box of an imported model: its own mesh or, for an empty with the model under it, a 1x1 m box scaled */
  const meshObox = (p: Placed): M0LayoutBox => {
    const kids = placed.filter((q) => q.box && isUnder(q, p));
    if (p.box || !kids.length) return obox(p);
    // union of the children's boxes in this node's frame (yaw only)
    const pt = point(p);
    const c = Math.cos(pt.yaw), s = Math.sin(pt.yaw);
    let lx0 = Infinity, lx1 = -Infinity, lz0 = Infinity, lz1 = -Infinity, y1 = 0;
    for (const q of kids) {
      const bb = aabb(q);
      for (const [wx, wz] of [[bb.x0, bb.z0], [bb.x1, bb.z0], [bb.x0, bb.z1], [bb.x1, bb.z1]]) {
        const dx = wx - pt.x, dz = wz - pt.z;
        const lz = dx * s + dz * c, lx = dx * c - dz * s;
        lx0 = Math.min(lx0, lx); lx1 = Math.max(lx1, lx); lz0 = Math.min(lz0, lz); lz1 = Math.max(lz1, lz);
      }
      y1 = Math.max(y1, bb.y1);
    }
    const mx = (lx0 + lx1) / 2, mz = (lz0 + lz1) / 2;
    return { x: pt.x + mx * c + mz * s, z: pt.z - mx * s + mz * c, w: lx1 - lx0, d: lz1 - lz0, h: y1, rot: pt.yaw, name: p.name };
  };
  const axisAligned = (yaw: number) => Math.abs(Math.sin(2 * yaw)) < 0.05;
  const flags = (rest: string) => rest.split('+').map((s) => s.trim()).filter(Boolean);

  for (const p of placed) {
    const name = p.name;
    if (!name || partOfNamed(p)) continue;
    const m = /^([A-Za-z]+)(?:_(.*))?$/.exec(name);
    const prefix = m ? m[1].toUpperCase() : '';
    const arg = m?.[2] ?? '';
    switch (prefix) {
      case 'REF':
      case 'MOUTH': // read with its SPAWN parent
      case 'SCENE':
      case 'ROOT':
      case 'GROUP': // tidy folders: only their children matter
        break;
      case 'CAR': {
        const [model, ...opts] = flags(arg);
        if (!model) {
          warnings.push(`${name}: ไม่มีชื่อรุ่นรถ (เช่น CAR_2016_toyota_crown_police) — ข้ามไป`);
          break;
        }
        const pt = point(p);
        const v = opts.find((o) => /^v\d+$/i.test(o));
        layout.cars.push({
          model: model.toLowerCase().endsWith('.glb') ? model.slice(0, -4) : model,
          variant: v ? Number(v.slice(1)) : undefined,
          x: pt.x,
          z: pt.z,
          rot: pt.yaw,
          burning: opts.some((o) => /^(fire|burning)$/i.test(o)),
          crashed: opts.some((o) => /^(wreck|crashed)$/i.test(o)),
          name,
        });
        break;
      }
      case 'BLDG': {
        const [styleName, ...opts] = flags(arg);
        const style = M0_BUILDING_STYLES[(styleName ?? '').toLowerCase()] ?? (/^\d$/.test(styleName ?? '') ? Number(styleName) : undefined);
        if (style == null) warnings.push(`${name}: ไม่รู้จักแบบตึก "${styleName ?? ''}" (ใช้ brick / metal / paint) — ใช้ brick`);
        if (!axisAligned(point(p).yaw)) warnings.push(`${name}: ตึกหมุนได้แค่ทีละ 90° — วางตรงตามแกนแทน`);
        const bb = aabb(p);
        const f = opts.find((o) => /^f\d+$/i.test(o));
        const s = opts.find((o) => /^s\d+$/i.test(o));
        layout.buildings.push({
          kind: 'bldg',
          x: (bb.x0 + bb.x1) / 2,
          z: (bb.z0 + bb.z1) / 2,
          w: bb.x1 - bb.x0,
          d: bb.z1 - bb.z0,
          h: Math.max(3, bb.y1 - Math.max(0, bb.y0)),
          rot: 0,
          style: style ?? 0,
          faces: f ? Number(f.slice(1)) & 15 : 15,
          seed: s ? Number(s.slice(1)) : 1600 + layout.buildings.length,
          name,
        });
        break;
      }
      case 'PROP': {
        const [kindName, ...opts] = flags(arg);
        const kind = (kindName ?? '').toLowerCase() as BlockKind;
        if (!M0_PROP_KINDS.includes(kind)) {
          warnings.push(`${name}: ไม่รู้จักของ "${kindName ?? ''}" (ใช้ ${M0_PROP_KINDS.join(' / ')}) — ข้ามไป`);
          break;
        }
        const b = obox(p);
        const v = opts.find((o) => /^v\d+$/i.test(o));
        layout.props.push({ ...b, kind, variant: v ? Number(v.slice(1)) : 0, tipped: opts.some((o) => /^tipped$/i.test(o)) || undefined });
        break;
      }
      case 'NAV': {
        if (!axisAligned(point(p).yaw)) warnings.push(`${name}: พื้นที่เดิน NAV หมุนไม่ได้ — ใช้กรอบตรงตามแกนที่ครอบมันแทน`);
        const bb = aabb(p);
        if (bb.x1 - bb.x0 < 1 || bb.z1 - bb.z0 < 1) {
          warnings.push(`${name}: NAV เล็กกว่า 1 ม. — ข้ามไป`);
          break;
        }
        layout.nav.push({ x0: bb.x0, x1: bb.x1, z0: bb.z0, z1: bb.z1 });
        break;
      }
      case 'COL':
        layout.colliders.push(obox(p));
        break;
      case 'SPAWN': {
        const w = /^W([123])$/i.exec(arg.trim());
        if (!w) {
          warnings.push(`${name}: จุดเกิดต้องเป็น SPAWN_W1 / SPAWN_W2 / SPAWN_W3 — ข้ามไป`);
          break;
        }
        const mouthKid = p.childNames.find((c) => /^MOUTH/i.test(c.name));
        const mo = mouthKid ? apply(mouthKid.world, [0, 0, 0]) : null;
        if (!mouthKid) warnings.push(`${name}: ไม่มีลูก MOUTH (จุดที่ซอมบี้วิ่งไปหา) — ให้วิ่งเข้าหาถนนใหญ่ตรงๆ`);
        layout.spawns.push({ ...point(p), wave: Number(w[1]) as 1 | 2 | 3, mouth: mo ? { x: mo[0] + OX, z: mo[2] } : null });
        break;
      }
      case 'SQUAD': {
        const who = arg.trim();
        const pt = point(p);
        if (/^sak$/i.test(who)) {
          if (layout.squad.sak) warnings.push(`${name}: มี SQUAD_SAK มากกว่า 1 อัน — ใช้อันแรก`);
          else layout.squad.sak = pt;
        } else if (/^cop$/i.test(who)) {
          if (layout.squad.cop) warnings.push(`${name}: มี SQUAD_COP มากกว่า 1 อัน — ใช้อันแรก`);
          else layout.squad.cop = pt;
        } else if (/^Character_/i.test(who)) layout.squad.extra.push({ ...pt, model: who });
        else warnings.push(`${name}: ใช้ SQUAD_SAK, SQUAD_COP หรือ SQUAD_<โมเดล Characters_PSX เช่น Character_17_Police> — ข้ามไป`);
        break;
      }
      case 'FURN': {
        const key = arg.trim().toLowerCase();
        const file = M0_FURNITURE_FILES[key];
        if (!file) {
          warnings.push(`${name}: ไม่รู้จักของตกแต่ง "${arg}" (ใช้ ${Object.keys(M0_FURNITURE_FILES).join(' / ')}) — ข้ามไป`);
          break;
        }
        layout.furniture.push({ ...point(p), file });
        break;
      }
      case 'ASSET': {
        const [file, ...opts] = flags(arg);
        if (!file || !/^[\w\-/ ]+(\.glb)?$/i.test(file) || file.includes('..')) {
          warnings.push(`${name}: ใช้ ASSET_<ชื่อไฟล์ .glb ใน public/models/mission0> เช่น ASSET_dumpster_full_lid_open — ข้ามไป`);
          break;
        }
        const pt = point(p);
        layout.assets.push({
          ...pt,
          file: file.toLowerCase().endsWith('.glb') ? file : `${file}.glb`,
          scale: colLen(p.world, 0),
          solid: opts.some((o) => /^solid$/i.test(o)) ? meshObox(p) : null,
          hot: opts.some((o) => /^hot$/i.test(o)),
        });
        break;
      }
      case 'FLARE':
        layout.flares.push(point(p));
        break;
      case 'FIRE': {
        const bb = aabb(p);
        layout.fires.push({ ...point(p), r: Math.max(0.6, (bb.x1 - bb.x0) / 2) });
        break;
      }
      default:
        warnings.push(`${name}: ชื่อนี้เกมไม่รู้จัก (ขึ้นต้นด้วย ASSET_ CAR_ BLDG_ PROP_ NAV_ COL_ SPAWN_ SQUAD_ FURN_ FLARE_ FIRE_ หรือ REF_) — ข้ามไป`);
    }
  }
  if (layout.squad.extra.length && !layout.squad.sak) warnings.push('ไม่มี SQUAD_SAK — จ่าศักดิ์ยืนที่เดิม');
  return { layout, warnings };
}

// ---------------------------------------------------------------- the active layout (null = hand-made one)
let active: Mission0Layout | null = null;
let activeWarnings: string[] = [];
let version = 0;
export function setMission0Layout(layout: Mission0Layout | null, warnings: string[] = []) {
  active = layout;
  activeWarnings = warnings;
  version++;
}
export const getMission0Layout = () => active;
export const mission0LayoutWarnings = () => activeWarnings;
/** bumps on every setMission0Layout, so caches built from the layout know to rebuild */
export const mission0LayoutVersion = () => version;

let loading: Promise<void> | null = null;
/** Fetch + parse layout.glb once (browser). A missing or broken file keeps the hand-made layout. */
export function loadMission0Layout(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const res = await fetch(M0_LAYOUT_URL, { cache: 'no-cache' });
      if (!res.ok) return;
      const buf = await res.arrayBuffer();
      const { layout, warnings } = parseMission0Layout(buf);
      setMission0Layout(layout, warnings);
      for (const w of warnings) console.warn('[mission0 layout]', w);
    } catch (e) {
      const msg = `อ่าน layout.glb ไม่ได้ (${(e as Error).message}) — ใช้แมพเดิมในโค้ด`;
      setMission0Layout(null, [msg]);
      console.warn('[mission0 layout]', msg);
    }
  })();
  return loading;
}
