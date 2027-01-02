// DISTRICT KIT — what makes one Thai district look unlike the next (Tawan, 2026-12-24: "same road, same cars, same
// fence everywhere"): facade modules that any building is assembled from, tin roofs, local vehicles and each
// district's landmarks. Modelled in Blender by tools/village/districts.py. Used by the FOB avenue
// (districtAvenue.ts) and by the side-op maps (arenaMesh.ts, streetDressing.ts).
import * as THREE from 'three';
import { rng, type MapTheme } from '../../game/arena';
import { swayPiece } from '../fx/sway';
import { loadOptionalGlb } from '../glbWorld';
import { addRoofDetail, skin } from './streetDetail';
import { hoarding, signBuilding } from './signs';
import type { DressingBuilder, Roof } from './streetDressing';
import { bakePiece, getStreetKit, type StreetPiece, type StreetPlacement } from './streetKit';
import { getVillageKit, weather, type HouseId, type PropId } from './villageKit';

const SETS = ['modules', 'roofs', 'vehicles', 'market', 'industrial', 'harbor', 'hospital', 'downtown', 'hive', 'river'];

/** rounds go through these */
const SEE_THROUGH = ['meshfence', 'hedge', 'tree', 'palm', 'tent', 'tarp'];

let kit: Map<string, StreetPiece> | null = null;
let loading: Promise<Map<string, StreetPiece> | null> | null = null;
/** null until the facade modules are in: every map then falls back to what it looked like without them */
export const getDistrictKit = () => kit;

export function loadDistrictKit(): Promise<Map<string, StreetPiece> | null> {
  loading ??= (async () => {
    const files = await Promise.all([...SETS, 'signs'].map((s) => loadOptionalGlb(`districts/${s}.glb`)));
    const out = new Map<string, StreetPiece>();
    for (const g of files) for (const o of g ? [...g.scene.children] : []) {
      const piece = weather(bakePiece(o, new THREE.Matrix4()));
      swayPiece(o.name, piece.parts.map((p) => p.geometry));
      out.set(o.name, piece);
    }
    for (const name of SEE_THROUGH) if (out.has(name)) out.get(name)!.seeThrough = true;
    if (out.has('shop_a') && out.has('r_slope')) kit = out;
    return kit;
  })();
  return loading;
}

/** a piece by name out of any of the kits */
export function districtPiece(name: string): StreetPiece | undefined {
  const v = getVillageKit();
  return kit?.get(name) ?? v?.houses.get(name as HouseId) ?? v?.props.get(name as PropId) ?? getStreetKit()?.byFile.get(name) ?? getStreetKit()?.furniture.get(name);
}

/** how strongly the painted textures show in the thermal picture, and their middle grey */
export const DETAIL = { detail: 0.95, detailMid: 0.12 };
/** printed signs: more contrast, or the lettering drowns in the sensor picture */
const PRINT = { detail: 1.15, detailMid: 0.1 };

export interface PutOpts {
  y?: number;
  temp?: number;
  scale?: number;
  stretch?: [number, number, number];
  tiltX?: number;
  tiltZ?: number;
}

/** collects placements of pieces from all the kits by name, then draws them in one go */
export class Stage {
  private readonly placed: StreetPlacement[] = [];
  /** flat roofs, for the same clutter the rest of the city has on its own (streetDetail.ts) */
  readonly roofs: Roof[] = [];
  private readonly boxes = new Map<string, number[][]>();
  constructor(readonly B: DressingBuilder) {}

  piece(name: string): StreetPiece | undefined {
    return districtPiece(name);
  }
  put(name: string, x: number, z: number, yaw = 0, o: PutOpts = {}): StreetPiece | null {
    // every hoarding on a roof advertises something else
    if (name === 'billboard' && this.piece('sg_bb_sky')) name = hoarding(x, z);
    const piece = this.piece(name);
    if (!piece) return null;
    // the scanned cars and lamps carry ordinary photo textures, everything modelled for Thailand the painted ones
    const own = !name.endsWith('.glb');
    this.placed.push({ piece, x, z, yaw, temp: 0.22, ...(name.startsWith('sg_') ? PRINT : own ? DETAIL : { nvg: 0x454a4d }), ...o });
    return piece;
  }
  /** plain stretched box: [x, y centre, z, yaw, w, h, d] in one of the shared surfaces */
  box(look: Look, x: number, y: number, z: number, yaw: number, w: number, h: number, d: number) {
    (this.boxes.get(look) ?? this.boxes.set(look, []).get(look)!).push([x, y, z, yaw, w, h, d]);
  }
  flush() {
    this.B.pieces(this.placed);
    if (this.roofs.length) addRoofDetail(this.B, this.roofs, rng(this.roofs.length * 977 + this.placed.length).next);
    this.roofs.length = 0;
    for (const [look, list] of this.boxes) this.B.instances(new THREE.BoxGeometry(1, 1, 1), surface(this.B, look as Look), list, !/^(asphalt|slab|slabB|broken|paint|paintY|soil|tiles|deck)$/.test(look));
    this.placed.length = 0;
    this.boxes.clear();
  }
}

export type Look = 'plaster' | 'tin' | 'white' | 'concrete' | 'deck' | 'asphalt' | 'slab' | 'slabB' | 'broken' | 'tiles' | 'soil' | 'paint' | 'paintY' | 'rail';
/** the flat surfaces the pieces stand on and between */
export function surface(B: DressingBuilder, look: Look) {
  switch (look) {
    case 'plaster':
      return skin(B.pair('d:plaster', { temp: 0.2, nvgColor: 0x3c3f39, noiseScale: 0.35, noiseAmp: 0.05, solar: 0.04 }), 'wall_plaster_grime', 5, 0.3, 0.75, 0.6);
    case 'tin':
      return skin(B.pair('d:tin', { temp: 0.18, nvgColor: 0x35383a, noiseScale: 0.6, noiseAmp: 0.05, solar: 0.05 }), 'metal_rust', 3, 0.3, 0.52);
    case 'white':
      return skin(B.pair('d:white', { temp: 0.27, nvgColor: 0x565a54, noiseScale: 0.35, noiseAmp: 0.03, solar: 0.04 }), 'wall_plaster_grime', 6, 0.2, 0.75, 0.6);
    case 'concrete':
      return skin(B.pair('d:concrete', { temp: 0.21, nvgColor: 0x484b45, noiseScale: 0.4, noiseAmp: 0.05, solar: 0.04 }), 'concrete_roof', 6, 0.26, 0.52);
    case 'deck':
      return skin(B.pair('d:deck', { temp: 0.165, nvgColor: 0x1e211d, noiseScale: 0.6, noiseAmp: 0.05, solar: 0.03 }), 'concrete_roof', 8.5, 0.24, 0.52);
    case 'asphalt':
      return skin(B.pair('d:asphalt', { temp: 0.16, nvgColor: 0x1c1f1c, noiseScale: 0.25, noiseAmp: 0.05, solar: 0.025 }), 'asphalt_cracked', 9, 0.2, 0.38, 0.8);
    case 'slab':
      return skin(B.pair('d:slab', { temp: 0.158, nvgColor: 0x31342f, noiseScale: 0.4, noiseAmp: 0.05 }), 'concrete_roof', 7, 0.22, 0.52);
    case 'slabB':
      return skin(B.pair('d:slabB', { temp: 0.142, nvgColor: 0x2a2d29, noiseScale: 0.5, noiseAmp: 0.05 }), 'asphalt_cracked', 8, 0.2, 0.38);
    case 'broken':
      return skin(B.pair('d:broken', { temp: 0.145, nvgColor: 0x272a24, noiseScale: 0.7, noiseAmp: 0.07 }), 'asphalt_broken', 8, 0.28, 0.4, 0.9);
    case 'tiles':
      return skin(B.pair('d:tiles', { temp: 0.175, nvgColor: 0x3a3e38, noiseScale: 0.5, noiseAmp: 0.04, solar: 0.03 }), 'sidewalk_tiles', 3, 0.2, 0.51);
    case 'soil':
      return skin(B.pair('d:soil', { temp: 0.16, nvgColor: 0x24261f, noiseScale: 1.4, noiseAmp: 0.09 }), 'asphalt_broken', 6, 0.16, 0.4, 0.9);
    case 'paint':
      return skin(B.pair('d:paint', { temp: 0.175, nvgColor: 0x565b55, polygonOffset: true }), 'asphalt_cracked', 4, 0.22, 0.38);
    case 'paintY':
      return skin(B.pair('d:paintY', { temp: 0.17, nvgColor: 0x57502c, polygonOffset: true }), 'asphalt_cracked', 4, 0.22, 0.38);
    case 'rail':
      return B.pair('d:rail', { temp: 0.09, nvgColor: 0x15171a, roughness: 0.5, metalness: 0.6 });
  }
}

type Rand = () => number;
const pick = <T,>(r: Rand, list: readonly T[]) => list[Math.floor(r() * list.length)];

export type Style = 'shop' | 'warehouse' | 'hospital' | 'office' | 'bunker';
const FACADE: Record<Style, { ground: string[]; floors: string[]; body: Look; blind: string | null }> = {
  shop: { ground: ['shop_g1', 'shop_g2', 'shop_g3', 'shop_g4'], floors: ['shop_a', 'shop_b', 'shop_c'], body: 'plaster', blind: 'side' },
  warehouse: { ground: ['wh_b', 'wh_d', 'wh_b', 'wh_b'], floors: ['wh_a'], body: 'tin', blind: null },
  hospital: { ground: ['hp_g', 'hp_a', 'hp_a'], floors: ['hp_a', 'hp_a', 'hp_b'], body: 'white', blind: null },
  office: { ground: ['of_g', 'shop_g4', 'shop_g1'], floors: ['of_a'], body: 'concrete', blind: null },
  bunker: { ground: ['bk_a', 'bk_a', 'bk_d'], floors: ['bk_a'], body: 'concrete', blind: null },
};

export interface Building {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yaw?: number;
  /** sides that get a facade, bitmask 1:+x 2:-x 4:+z 8:-z; the others are bare walls */
  faces: number;
  roof?: 'flat' | 'gable';
}

/** A Thai building of any footprint: facade modules on the sides that are seen, tin or a cluttered deck on top */
export function putBuilding(S: Stage, b: Building, style: Style, r: Rand, temp = style === 'shop' ? 0.29 : 0.24) {
  const F = FACADE[style];
  const yaw = b.yaw ?? 0;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (lx: number, lz: number) => ({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c });
  const floors = Math.max(1, Math.round(b.h / 3));
  const sy = b.h / (floors * 3);
  const INSET = 0.62; // the modules' windows and doors are set back this far at most
  const has = (bit: number) => (b.faces & bit ? INSET : 0);
  const [px, nx, pz, nz] = [has(1), has(2), has(4), has(8)];
  const mid = at((nx - px) / 2, (nz - pz) / 2);
  S.box(F.body, mid.x, b.h / 2, mid.z, yaw, b.w - px - nx, b.h, b.d - pz - nz);
  const sides = [
    { bit: 1, dx: 1, dz: 0, len: b.d, off: b.w / 2 },
    { bit: 2, dx: -1, dz: 0, len: b.d, off: b.w / 2 },
    { bit: 4, dx: 0, dz: 1, len: b.w, off: b.d / 2 },
    { bit: 8, dx: 0, dz: -1, len: b.w, off: b.d / 2 },
  ];
  for (const q of sides) {
    const n = Math.max(1, Math.round(q.len / 4));
    const sx = q.len / (4 * n);
    const face = Math.atan2(q.dx, q.dz) + yaw;
    const seen = !!(b.faces & q.bit);
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 4 * sx;
      const p = at(q.dx * q.off + q.dz * u, q.dz * q.off - q.dx * u);
      // one owner per unit: his floors match, the neighbour's do not
      const own = style === 'shop' ? pick(r, F.floors) : null;
      for (let f = 0; f < floors; f++) {
        if (!seen) {
          if (!F.blind || f === 0 || r() > 0.22) continue;
          S.put(F.blind, p.x + q.dx * c * 0.02, p.z + q.dz * 0.02, face, { y: f * 3 * sy, stretch: [sx, sy, 1], temp });
          continue;
        }
        const name = f === 0 ? pick(r, F.ground) : own && r() < 0.65 ? own : pick(r, F.floors);
        S.put(name, p.x, p.z, face, { y: f * 3 * sy, stretch: [sx, sy, 1], temp });
      }
    }
  }
  const small = Math.min(b.w, b.d) <= 24 && floors <= 3;
  const gable = b.roof ? b.roof === 'gable' : style === 'warehouse' || (style === 'shop' && small && r() < 0.5);
  if (gable) putGable(S, b, style === 'warehouse', r);
  else putDeck(S, b, style, r);
  signBuilding(S, b, style, !gable);
}

/** corrugated gable roof(s): one span, or several side by side over a deep building */
export function putGable(S: Stage, b: Building, factory: boolean, r: Rand) {
  const alongX = b.w >= b.d;
  const [L, W] = alongX ? [b.w, b.d] : [b.d, b.w];
  const yaw = (b.yaw ?? 0) + (alongX ? 0 : Math.PI / 2);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const spans = Math.max(1, Math.round(W / (factory ? 17 : 13)));
  const span = W / spans;
  const over = factory ? 0.35 : 0.7;
  const rise = span * (factory ? 0.15 : 0.21);
  const pitch = Math.atan2(rise, span / 2);
  const len = L + over * 2;
  const n = Math.max(1, Math.round(len / 4));
  const sx = len / (4 * n);
  const run = Math.hypot(span / 2 + over, ((span / 2 + over) * rise) / (span / 2));
  const m = Math.max(1, Math.round(run / 4));
  const sz = run / (4 * m);
  const tile = factory ? 'r_slope_new' : 'r_slope';
  for (let k = 0; k < spans; k++) {
    const v0 = (k - (spans - 1) / 2) * span;
    const at = (u: number, v: number) => ({ x: b.x + u * c + (v0 + v) * s, z: b.z - u * s + (v0 + v) * c });
    for (const side of [1, -1])
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++) {
          const d = j * 4 * sz - (j ? 0.1 : 0);
          const p = at((i - (n - 1) / 2) * 4 * sx, side * d * Math.cos(pitch));
          S.put(factory && r() < 0.25 ? 'r_slope' : tile, p.x, p.z, yaw + (side < 0 ? Math.PI : 0), { y: b.h + rise + 0.08 - d * Math.sin(pitch) + (m - j) * 0.02, tiltX: pitch, stretch: [sx, 1, sz + (j ? 0.03 : 0)], temp: factory ? 0.19 : 0.2 });
        }
    for (let i = 0; i < n; i++) {
      const p = at((i - (n - 1) / 2) * 4 * sx, 0);
      // (the modelled ridge tiles read as a chequered line from the drone: a plain folded sheet)
      S.box('tin', p.x, b.h + rise + 0.16, p.z, yaw, 4 * sx, 0.09, 0.55);
      if (factory && i % 2 === 1) S.put('r_vent', p.x, p.z, r() * 3, { y: b.h + rise + 0.3, temp: 0.3 });
    }
    for (const e of [1, -1]) {
      const p = at(e * (L / 2 - 0.02), 0);
      S.put(factory ? 'r_end_tin' : 'r_end_wood', p.x, p.z, yaw + (e > 0 ? Math.PI / 2 : -Math.PI / 2), { y: b.h, stretch: [span / 12, rise / 3, 1] });
    }
  }
}

/** flat roof behind a parapet, with what every flat roof in Thailand carries */
function putDeck(S: Stage, b: Building, style: Style, r: Rand) {
  const yaw = b.yaw ?? 0;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (lx: number, lz: number) => ({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c });
  S.box('deck', b.x, b.h + 0.03, b.z, yaw, b.w - 0.1, 0.1, b.d - 0.1);
  const rim: Look = style === 'hospital' ? 'white' : style === 'shop' ? 'plaster' : 'concrete';
  for (const e of [1, -1]) {
    let p = at((e * (b.w - 0.16)) / 2, 0);
    S.box(rim, p.x, b.h + 0.4, p.z, yaw, 0.16, 0.8, b.d);
    p = at(0, (e * (b.d - 0.16)) / 2);
    S.box(rim, p.x, b.h + 0.4, p.z, yaw, b.w, 0.8, 0.16);
  }
  // one lot of the roof per 5 x 5 m: a shed, tanks, a stair head or nothing
  const [nx, nz] = [Math.max(1, Math.floor((b.w - 1) / 5)), Math.max(1, Math.floor((b.d - 1) / 5))];
  const DEAL: Record<Style, [string | null, number][]> = {
    shop: [['r_shed', 0.3], ['r_tanks', 0.24], ['r_stair', 0.16], [null, 1]],
    warehouse: [[null, 1]],
    hospital: [['r_tanks', 0.22], ['r_stair', 0.1], [null, 1]],
    office: [['r_tanks', 0.16], ['r_stair', 0.16], ['r_shed', 0.05], [null, 1]],
    bunker: [['r_tanks', 0.06], [null, 1]],
  };
  const full: { x: number; z: number }[] = [];
  if (yaw === 0) S.roofs.push({ x: b.x, z: b.z, w: b.w - 0.4, d: b.d - 0.4, y: (x, z) => (full.some((p) => Math.abs(p.x - x) < 2.6 && Math.abs(p.z - z) < 2.6) ? null : b.h + 0.08) });
  if (Math.min(b.w, b.d) < 4.6) return;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      let k = r();
      const name = DEAL[style].find(([, w]) => (k -= w) <= 0)?.[0];
      if (!name) continue;
      const p = at((i - (nx - 1) / 2) * ((b.w - 1) / nx), (j - (nz - 1) / 2) * ((b.d - 1) / nz));
      full.push(p);
      S.put(name, p.x, p.z, yaw + Math.floor(r() * 4) * (Math.PI / 2), { y: b.h + 0.08, temp: name === 'r_tanks' ? 0.25 : 0.21 });
    }
}

// ----------------------------------------------------------------------------
// what each district is made of
// ----------------------------------------------------------------------------
export interface ThemeDef {
  /** building styles, dealt by weight */
  build: [Style, number][];
  /** what stands in a parked car's place, and in a lorry's */
  cars: string[];
  trucks: string[];
  /** small things along the walls */
  props: string[];
  fence: 'meshfence' | 'fence' | 'twall';
  /** set on top of a building now and then */
  roofMarks: string[];
  /** replaces a building that stands alone (footprint the piece needs, metres) */
  lots: [string, number][];
  containers: boolean;
  ground: Look;
}
const TAXI = '2010_toyota_prius.glb';
export const THEMES: Record<MapTheme, ThemeDef> = {
  market: {
    build: [['shop', 1]],
    cars: ['tuktuk', 'pickup_rack', 'songthaew', 'tuktuk', '2005_nissan_march.glb', 'pickup'],
    trucks: ['truck6'],
    props: ['bike', 'junk', 'jars', 'bike'],
    fence: 'fence',
    roofMarks: ['billboard'],
    lots: [['tent', 3.4]],
    containers: false,
    ground: 'slabB',
  },
  residential: {
    build: [['shop', 1]],
    cars: ['pickup', '2005_nissan_march.glb', 'songthaew', '2015_mazda2.glb', 'pickup_rack'],
    trucks: ['truck6'],
    props: ['bike', 'bike', 'jars', 'junk'],
    fence: 'fence',
    roofMarks: [],
    lots: [],
    containers: false,
    ground: 'slabB',
  },
  industrial: {
    build: [['warehouse', 1]],
    cars: ['pickup', 'forklift', 'pickup_rack', 'forklift', '2005_toyota_hiace.glb'],
    trucks: ['truck6', '2006_isuzu_elf.glb'],
    props: ['junk'],
    fence: 'meshfence',
    roofMarks: [],
    lots: [['oiltank', 9.2], ['process', 8.2], ['silo', 8.8]],
    containers: true,
    ground: 'slab',
  },
  harbor: {
    build: [['warehouse', 1]],
    cars: ['forklift', 'pickup', 'forklift', 'pickup_rack'],
    trucks: ['truck6'],
    props: ['junk'],
    fence: 'meshfence',
    roofMarks: [],
    lots: [['rtg', 17]],
    containers: true,
    ground: 'slab',
  },
  hospital: {
    build: [['hospital', 1]],
    cars: ['toyota_hiace_ambulance.glb', '2015_mazda2.glb', 'tuktuk', 'toyota_hiace_ambulance.glb', '2017_toyota_rav4.glb'],
    trucks: ['toyota_hiace_ambulance.glb'],
    props: ['bike', 'jars'],
    fence: 'meshfence',
    roofMarks: ['hosproof'],
    lots: [],
    containers: false,
    ground: 'asphalt',
  },
  downtown: {
    build: [['office', 0.5], ['shop', 0.5]],
    cars: [TAXI, '2016_toyota_crown_police.glb', 'tuktuk', TAXI, '2022_toyota_esquire.glb', '2027_mercedes-benz_gls_facelift_low_poly.glb'],
    trucks: ['toyota_aeroace.glb'],
    props: ['bike', 'junk'],
    fence: 'meshfence',
    roofMarks: ['billboard'],
    lots: [],
    containers: false,
    ground: 'asphalt',
  },
  hive: {
    build: [['bunker', 0.7], ['warehouse', 0.3]],
    cars: ['apc', 'pickup', 'growth'],
    trucks: ['apc'],
    props: ['junk'],
    fence: 'twall',
    roofMarks: ['radiomast', 'growth'],
    lots: [['bunker', 11.5]],
    containers: true,
    ground: 'broken',
  },
};

export function styleFor(theme: MapTheme, r: Rand): Style {
  let k = r();
  return THEMES[theme].build.find(([, w]) => (k -= w) <= 0)?.[0] ?? THEMES[theme].build[0][0];
}

/** parked or wrecked, scaled into the footprint the nav grid knows; a taxi gets its lamp */
export function putVehicle(S: Stage, name: string, x: number, z: number, yaw: number, o: PutOpts & { fit?: { w: number; d: number } } = {}) {
  const piece = S.piece(name);
  if (!piece) return null;
  const { fit, ...rest } = o;
  const scale = (rest.scale ?? 1) * (fit ? Math.min(1, (fit.d + 0.2) / piece.size.z, (fit.w + 0.12) / piece.size.x) : 1);
  S.put(name, x, z, yaw, { temp: 0.27, ...rest, scale });
  if (name === TAXI) S.box('white', x, (piece.size.y + 0.09) * scale, z, yaw, 0.55, 0.18, 0.2);
  return { w: piece.size.x * scale, d: piece.size.z * scale };
}
