import * as THREE from 'three';
import type { ArenaLayout, Block } from '../../game/arena';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { loadOptionalGlb, pairWithOriginal } from '../glbWorld';

// ============================================================================
// CITY KIT (round 30) — dresses a procedural side-op map with real models:
//   citykit.glb    Quaternius "Downtown City MegaKit" (CC0): modular facades, street tiles, props
//   roadblocks.glb "Cones & Barriers": cones, jersey / type 2 / type 3 barriers, bollards
// (built by tools/build-citykit.mjs). Every building is assembled from 2 m x 3 m facade modules picked
// per seed: style, window pattern, floor count, corner columns, cornice, roof units. All pieces are
// GPU-instanced (one InstancedMesh per piece part), so a whole downtown is a few hundred draw calls.
// If the files are missing the box renderer in arenaMesh.ts draws everything as before.
// ============================================================================

interface KitPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  rel: THREE.Matrix4;
}
interface KitPiece {
  name: string;
  parts: KitPart[];
}
export interface CityKit {
  pieces: Map<string, KitPiece>;
  roadblocks: boolean;
}

let kit: CityKit | null = null;
let loading: Promise<CityKit | null> | null = null;

function collect(root: THREE.Object3D, into: Map<string, KitPiece>) {
  root.updateMatrixWorld(true);
  for (const holder of root.children) {
    const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    const parts: KitPart[] = [];
    holder.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      parts.push({ geometry: m.geometry, material: mat, rel: inv.clone().multiply(m.matrixWorld) });
    });
    if (parts.length) into.set(holder.name, { name: holder.name, parts });
  }
}

/** Starts loading the kit (once). Resolves null when citykit.glb is not deployed. */
export function loadCityKit(): Promise<CityKit | null> {
  loading ??= (async () => {
    const [city, rb] = await Promise.all([loadOptionalGlb('citykit.glb'), loadOptionalGlb('roadblocks.glb')]);
    if (!city) return null;
    const pieces = new Map<string, KitPiece>();
    collect(city.scene, pieces);
    if (rb) collect(rb.scene, pieces);
    kit = { pieces, roadblocks: !!rb };
    console.info(`[GLB] city kit: ${pieces.size} pieces`);
    return kit;
  })();
  return loading;
}
export const getCityKit = () => kit;

// ----------------------------------------------------------------------------
// facade styles: [piece, width in 2 m slots]
// ----------------------------------------------------------------------------
type Mod = [string, number];
interface Style {
  ground: Mod[];
  door: Mod;
  windows: Mod[];
  plain: Mod;
  corner: [string, string, string];
  cap?: string;
  cornice: string;
}
const STYLES: Style[] = [
  {
    ground: [['Brick_BottomTrim', 1], ['Brick_Window_Trim_Single', 1]],
    door: ['DoorFrame_Wooden', 1],
    windows: [['Brick_Window_Trim_Single', 1], ['Brick_Window_Square_Single', 1], ['Brick_Window_Trim', 1], ['Brick_Inset_Window', 2], ['Brick_Window_CurvedDouble', 2], ['Brick_RedWhite_DoubleWindow', 2]],
    plain: ['Brick_Plain_3', 1],
    corner: ['Brick_CornerColumn_Bottom', 'Brick_CornerColumn_Center', 'Brick_CornerColumn_Top'],
    cap: 'Brick_CornerColumn_CapShort',
    cornice: 'Cornice_Brick_Center',
  },
  {
    ground: [['Metal_FirstFloor_Window', 1], ['Metal_FirstFloor_Window', 1], ['Metal_FirstFloor_Wall', 1]],
    door: ['DoorFrame_Metal_Single', 1],
    windows: [['Metal_FullWindow', 1], ['Metal_Window_Half', 1], ['Metal_Window', 2]],
    plain: ['Metal_Plain_3', 1],
    corner: ['Metal_Column_Bottom', 'Metal_Column_Center', 'Metal_Column_Top'],
    cornice: 'Cornice_Metal_Center',
  },
  {
    ground: [['Trim_FirstFloor_Window_001', 1], ['Trim_FirstFloor_Wall', 1]],
    door: ['DoorFrame_Trim', 1],
    windows: [['Trim_Window', 1], ['Trim_Window', 1], ['Trim_Plain_3', 1]],
    plain: ['Trim_Plain_3', 1],
    corner: ['Trim_Column_Bottom', 'Trim_Column_Center', 'Trim_Column_Top'],
    cornice: 'Cornice_Trim_Center',
  },
];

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

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

class Placer {
  map = new Map<string, THREE.Matrix4[]>();
  constructor(private pieces: Map<string, KitPiece>) {}
  has(name: string) {
    return this.pieces.has(name);
  }
  add(name: string, x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1, sz = 1, tiltX = 0, tiltZ = 0) {
    if (!this.pieces.has(name)) return;
    _e.set(tiltX, yaw, tiltZ, 'YXZ');
    _q.setFromEuler(_e);
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    (this.map.get(name) ?? this.map.set(name, []).get(name)!).push(m);
  }
}

// street pieces sit with their asphalt at y = -0.15: lift them so the asphalt is the game's ground (y = 0)
const ROAD_Y = 0.15;

/** kit names of the roadblock models per block kind / variant */
const ROADBLOCK: Partial<Record<Block['kind'], string[]>> = {
  cone: ['Traffic_cone_round', 'Traffic_cone_square_rubber', 'Construction_cone'],
  jersey: ['Jersey_barrier', 'Jersey_barrier_dirty', 'Jersey_barrier_broken_center_dirty', 'Jersey_barrier_broken_edge_dirty'],
  barrier: ['Type_3_barrier_3_planks', 'Type_3_barrier_broken_planks', 'Type_2_barrier_top_bottom'],
  bollard: ['concrete_retro_bollard', 'security_bollard', 'square_bollard_reflectors'],
  planter: ['Sidewalk_Planter'],
};

/** Which block kinds the kit draws itself (arenaMesh skips them when the kit is in) */
export function kitHandles(k: Block, K: CityKit): boolean {
  if (k.kind === 'bldg' || k.kind === 'shed') return true;
  const names = ROADBLOCK[k.kind];
  return !!names && K.pieces.has(names[0]);
}

/** `themed`: the map is drawn out of its district's kit (districtArena.ts), which leaves the roadblocks and furniture */
export function buildKitMeshes(L: ArenaLayout, reg: MaterialRegistry, K: CityKit, themed = false, ownBuildings = themed) {
  const P = new Placer(K.pieces);
  const R = rng(L.seed ^ 0x2c17);

  // ---------------- buildings
  for (const k of L.blocks) {
    if (ownBuildings || (k.kind !== 'bldg' && k.kind !== 'shed')) continue;
    building(P, k);
  }

  // ---------------- streets
  if (L.roads && !themed) {
    for (const s of L.roads.streets) {
      const piece = s.a >= 6 ? 'Street_4Lane' : 'Street_2Lane';
      const n = Math.round((s.s1 - s.s0) / 6);
      for (let i = 0; i < n; i++) {
        const t = s.s0 + 3 + i * 6;
        if (s.axis === 'x') P.add(piece, t, ROAD_Y, s.c, 0);
        else P.add(piece, s.c, ROAD_Y, t, Math.PI / 2);
        // manholes / drains in the lanes
        if (R() < 0.18) {
          const off = (R() - 0.5) * s.a;
          if (s.axis === 'x') P.add('Prop_ManholeCover', t, 0.005, s.c + off, R() * 3);
          else P.add('Prop_ManholeCover', s.c + off, 0.005, t, R() * 3);
        }
        if (R() < 0.25) {
          const side = R() < 0.5 ? -1 : 1;
          if (s.axis === 'x') P.add('Prop_Drain', t, 0.004, s.c + side * (s.a - 0.35), 0);
          else P.add('Prop_Drain', s.c + side * (s.a - 0.35), 0.004, t, 0);
        }
      }
    }
    for (const j of L.roads.junctions) {
      // asphalt cross: the avenue's bar through the junction + the two side arms over the sidewalk line
      P.add('Street_Asphalt_6x6', j.x, ROAD_Y - 0.001, j.z, 0, (2 * j.ax) / 6, 1, (2 * j.az + 6) / 6);
      for (const sx of [-1, 1]) P.add('Street_Asphalt_6x6', j.x + sx * (j.ax + 1.5), ROAD_Y - 0.001, j.z, 0, 0.5, 1, (2 * j.az) / 6);
      // sidewalk corners, the rounded kerb towards the junction
      const yawFor = (sx: number, sz: number) => (sx > 0 ? (sz > 0 ? -Math.PI / 2 : 0) : sz > 0 ? Math.PI : Math.PI / 2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add('Sidewalk_Corner_Round_3m', j.x + sx * (j.ax + 1.5), ROAD_Y, j.z + sz * (j.az + 1.5), yawFor(sx, sz));
      // zebra crossings on all four arms
      for (const sz of [-1, 1]) P.add('Decal_Crosswalk', j.x, ROAD_Y + 0.004, j.z + sz * (j.az + 1.5), Math.PI / 2, 3 / 4.54, 1, (2 * j.ax) / 5.43);
      for (const sx of [-1, 1]) P.add('Decal_Crosswalk', j.x + sx * (j.ax + 1.5), ROAD_Y + 0.004, j.z, 0, 3 / 4.54, 1, (2 * j.az) / 5.43);
    }
  }

  // ---------------- open asphalt (car parks): 6 m asphalt tiles stretched to fill the lot
  for (const r of themed ? [] : L.roads?.lots ?? []) {
    const nx = Math.max(1, Math.round((r.x1 - r.x0) / 6));
    const nz = Math.max(1, Math.round((r.z1 - r.z0) / 6));
    const sx = (r.x1 - r.x0) / nx;
    const sz = (r.z1 - r.z0) / nz;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) P.add('Street_Asphalt_6x6', r.x0 + (i + 0.5) * sx, ROAD_Y - 0.002, r.z0 + (j + 0.5) * sz, 0, sx / 6, 1, sz / 6);
    for (let i = 0; i < nx; i++) if (R() < 0.3) P.add('Prop_Drain', r.x0 + (i + 0.5) * sx, 0.004, r.z0 + 0.4, 0);
  }

  // ---------------- roadblocks and street furniture
  for (const k of L.blocks) {
    const names = ROADBLOCK[k.kind];
    if (!names) continue;
    const name = names[(k.variant ?? 0) % names.length];
    if (k.tipped) P.add(name, k.x, 0.2, k.z, k.rot ?? 0, 1, 1, 1, Math.PI / 2 - 0.25, 0);
    else P.add(name, k.x, k.kind === 'planter' ? 0.15 : 0, k.z, k.rot ?? 0);
  }

  return instance(P, K, reg, L);
}

// ----------------------------------------------------------------------------
// modular building
// ----------------------------------------------------------------------------
function building(P: Placer, k: Block) {
  const r = rng(k.seed ?? Math.floor(k.x * 131 + k.z * 977));
  const st = STYLES[(k.style ?? 0) % STYLES.length];
  const floors = Math.max(1, Math.round(k.h / 3));
  const sy = k.h / (floors * 3);
  const faces = k.faces ?? 15;
  const yawBase = k.rot ?? 0;
  // the building's window pattern: one main module, every few bays another
  const main = st.windows[Math.floor(r() * st.windows.length)];
  const alt = st.windows[Math.floor(r() * st.windows.length)];
  const altEvery = 2 + Math.floor(r() * 3);
  const shopfront = st.ground[Math.floor(r() * st.ground.length)];

  // faces: outward normal, centre and length
  const cos = Math.cos(yawBase);
  const sin = Math.sin(yawBase);
  const toWorld = (lx: number, lz: number) => ({ x: k.x + lx * cos + lz * sin, z: k.z - lx * sin + lz * cos });
  const faceDefs: { bit: number; nx: number; nz: number; len: number; off: number }[] = [
    { bit: 1, nx: 1, nz: 0, len: k.d, off: k.w / 2 },
    { bit: 2, nx: -1, nz: 0, len: k.d, off: k.w / 2 },
    { bit: 4, nx: 0, nz: 1, len: k.w, off: k.d / 2 },
    { bit: 8, nx: 0, nz: -1, len: k.w, off: k.d / 2 },
  ];
  for (const f of faceDefs) {
    const street = (faces & f.bit) !== 0;
    const yaw = Math.atan2(f.nx, f.nz) + yawBase;
    const n = Math.max(1, Math.round(f.len / 2));
    const sx = f.len / (2 * n);
    // bay sequence for this face (same on every floor so windows line up)
    const bays: Mod[] = [];
    let used = 0;
    let bay = 0;
    while (used < n) {
      let m: Mod = street ? (bay % altEvery === altEvery - 1 ? alt : main) : st.plain;
      if (m[1] > n - used) m = street ? st.windows.find((w) => w[1] === 1) ?? st.plain : st.plain;
      bays.push(m);
      used += m[1];
      bay++;
    }
    const doorBay = street ? Math.floor(r() * bays.length) : -1;
    // local tangent (piece +x) in building-local coords
    const tx = f.nz;
    const tz = -f.nx;
    let u = -f.len / 2;
    bays.forEach((m, bi) => {
      const w = m[1] * 2 * sx;
      const centre = u + w / 2;
      u += w;
      const lx = f.nx * f.off + tx * centre;
      const lz = f.nz * f.off + tz * centre;
      const p = toWorld(lx, lz);
      for (let fl = 0; fl < floors; fl++) {
        let name = m[0];
        if (fl === 0) name = !street ? st.plain[0] : bi === doorBay ? st.door[0] : m[1] === 1 ? shopfront[0] : st.plain[0];
        // a 4 m window module over a 2-slot shopfront: two ground pieces side by side
        if (fl === 0 && m[1] === 2 && street && bi !== doorBay) {
          for (const h of [-0.5, 0.5]) {
            const q = toWorld(lx + tx * h * 2 * sx, lz + tz * h * 2 * sx);
            P.add(shopfront[0], q.x, fl * 3 * sy, q.z, yaw, sx, sy, 1);
          }
          continue;
        }
        if (fl === 0 && m[1] === 2) {
          for (const h of [-0.5, 0.5]) {
            const q = toWorld(lx + tx * h * 2 * sx, lz + tz * h * 2 * sx);
            P.add(street && bi === doorBay && h < 0 ? st.door[0] : st.plain[0], q.x, 0, q.z, yaw, sx, sy, 1);
          }
          continue;
        }
        // some upper windows boarded up / blown out -> plain wall
        if (fl > 0 && street && m[1] === 1 && r() < 0.08) name = st.plain[0];
        P.add(name, p.x, fl * 3 * sy, p.z, yaw, sx, sy, 1);
        // window AC units on street faces
        if (fl > 0 && street && r() < 0.06) P.add('Prop_ACUnit', p.x, fl * 3 * sy + 0.25, p.z, yaw);
      }
      // cornice along the roof line
      for (let c = 0; c < m[1]; c++) {
        const q = toWorld(lx + tx * (c - (m[1] - 1) / 2) * 2 * sx, lz + tz * (c - (m[1] - 1) / 2) * 2 * sx);
        P.add(st.cornice, q.x, k.h, q.z, yaw, sx, 1, 1);
      }
    });
  }
  // corner columns
  for (const [cx, cz, yaw] of [
    [1, 1, 0],
    [1, -1, Math.PI / 2],
    [-1, -1, Math.PI],
    [-1, 1, -Math.PI / 2],
  ] as const) {
    const p = toWorld((cx * k.w) / 2, (cz * k.d) / 2);
    for (let fl = 0; fl < floors; fl++) P.add(fl === 0 ? st.corner[0] : fl === floors - 1 ? st.corner[2] : st.corner[1], p.x, fl * 3 * sy, p.z, yaw + yawBase, 1, sy, 1);
    if (st.cap) P.add(st.cap, p.x, k.h - 2.8, p.z, yaw + yawBase);
  }
  // flat roof + rooftop units
  const nx = Math.max(1, Math.ceil(k.w / 4));
  const nz = Math.max(1, Math.ceil(k.d / 4));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const p = toWorld(-k.w / 2 + (i + 0.5) * (k.w / nx), -k.d / 2 + (j + 0.5) * (k.d / nz));
      P.add('Roof_4x4', p.x, k.h + 0.22, p.z, yawBase, k.w / nx / 4, 1, k.d / nz / 4);
    }
  const units = Math.floor((k.w * k.d) / 70);
  for (let i = 0; i < Math.min(5, units); i++) {
    const p = toWorld((r() - 0.5) * (k.w - 3), (r() - 0.5) * (k.d - 3));
    P.add('Prop_ACUnit', p.x, k.h + 0.02, p.z, yawBase + Math.floor(r() * 4) * (Math.PI / 2), 1.6, 1.6, 1.6);
  }
}

// ----------------------------------------------------------------------------
// thermal look per material / piece + instancing
// ----------------------------------------------------------------------------
const THERMAL_BASE = new WeakMap<MaterialRegistry, Record<string, DualMaterialPair>>();
function basePairs(reg: MaterialRegistry) {
  let b = THERMAL_BASE.get(reg);
  if (!b) {
    b = {
      // round 8 (Tawan): the road read too light, so it sits a step colder (and darker on NVG) than the kerbs
      asphalt: reg.createDualMaterial({ temp: 0.135, nvgColor: 0x1c1f1c, noiseScale: 0.25, noiseAmp: 0.05, solar: 0.025 }),
      sidewalk: reg.createDualMaterial({ temp: 0.18, nvgColor: 0x40463f, noiseScale: 0.5, noiseAmp: 0.04, solar: 0.03 }),
      brick: reg.createDualMaterial({ temp: 0.24, nvgColor: 0x4d524b, noiseScale: 0.35, noiseAmp: 0.04, solar: 0.04 }),
      concrete: reg.createDualMaterial({ temp: 0.22, nvgColor: 0x575b53, noiseScale: 0.3, noiseAmp: 0.04, solar: 0.04 }),
      trim: reg.createDualMaterial({ temp: 0.2, nvgColor: 0x3a3d38 }),
      glass: reg.createDualMaterial({ temp: 0.12, nvgColor: 0x141814, roughness: 0.25, metalness: 0.5 }),
      interior: reg.createDualMaterial({ temp: 0.3, nvgColor: 0x2a2d28 }),
      // (Tawan: the roofs read too light and too tiled)
      roof: reg.createDualMaterial({ temp: 0.135, nvgColor: 0x1e211d, noiseScale: 0.6, noiseAmp: 0.05, solar: 0.03 }),
      warmUnit: reg.createDualMaterial({ temp: 0.36, nvgColor: 0x3e423c, roughness: 0.6, metalness: 0.4 }),
      plastic: reg.createDualMaterial({ temp: 0.23, nvgColor: 0x4a4a44 }),
      jersey: reg.createDualMaterial({ temp: 0.25, nvgColor: 0x55594f, noiseScale: 0.8, noiseAmp: 0.05, solar: 0.04 }),
      metal: reg.createDualMaterial({ temp: 0.17, nvgColor: 0x353a34, roughness: 0.6, metalness: 0.5 }),
      dirt: reg.createDualMaterial({ temp: 0.26, nvgColor: 0x2b2a22, noiseScale: 2, noiseAmp: 0.08 }),
    };
    THERMAL_BASE.set(reg, b);
  }
  return b;
}
const decalPairs = new WeakMap<THREE.Texture, DualMaterialPair>();

// Generated surface set (Tawan, addgraphics/20261222/tex): greyscale variation on the thermal side, projected in
// world space so every kit piece tiles the same way whatever its UVs. NVG keeps the kit's own albedo.
const SURFACE_TEX = '/assets/textures/m0/';
const surfaceTexCache = new Map<string, THREE.Texture>();
export function surfaceTexture(name: string): THREE.Texture {
  let t = surfaceTexCache.get(name);
  if (!t) {
    t = new THREE.TextureLoader().load(SURFACE_TEX + name + '.webp');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    surfaceTexCache.set(name, t);
  }
  return t;
}
const worldDetailCache = new WeakMap<THREE.ShaderMaterial, Map<THREE.Material, DualMaterialPair>>();
/** `pair` with `tex` as world-projected emissivity detail (`metres` per repeat, `breakUp` 0..1
 *  hides that it repeats); the kit material stays the NVG side */
export function worldDetail(pair: DualMaterialPair, mat: THREE.Material, tex: string, metres: number, amp: number, mid: number, breakUp = 0): DualMaterialPair {
  let per = worldDetailCache.get(pair.thermal);
  if (!per) worldDetailCache.set(pair.thermal, (per = new Map()));
  let out = per.get(mat);
  if (!out) {
    const base = pairWithOriginal(pair, mat, 0);
    const thermal = pair.thermal.clone();
    thermal.defaultAttributeValues = pair.thermal.defaultAttributeValues;
    for (const key of Object.keys(thermal.uniforms)) if (!key.startsWith('uDetail')) thermal.uniforms[key] = pair.thermal.uniforms[key];
    thermal.uniforms.uDetailMap.value = surfaceTexture(tex);
    thermal.uniforms.uDetailAmp.value = amp;
    thermal.uniforms.uDetailMid.value = mid;
    thermal.uniforms.uDetailWorld.value = metres;
    thermal.uniforms.uDetailBreak.value = breakUp;
    out = { thermal, nvg: base.nvg, setTemperature: pair.setTemperature };
    per.set(mat, out);
  }
  return out;
}

/** Mission 0's road and footpath surfaces, for maps whose streets are not built from the kit (`mat` = NVG side) */
export const roadSurface = (reg: MaterialRegistry, mat: THREE.Material) => worldDetail(basePairs(reg).asphalt, mat, 'asphalt_cracked', 9, 0.2, 0.38, 0.8);
export const footpathSurface = (reg: MaterialRegistry, mat: THREE.Material) => worldDetail(basePairs(reg).sidewalk, mat, 'sidewalk_tiles', 3, 0.2, 0.51);

function thermalFor(reg: MaterialRegistry, piece: string, mat: THREE.Material): DualMaterialPair {
  const b = basePairs(reg);
  const n = mat.name;
  const std = mat as THREE.MeshStandardMaterial;
  if (/StreetDecals/.test(n) && std.map) {
    // lane paint / zebra stripes: cut out of the texture's alpha so the asphalt shows round them
    let pair = decalPairs.get(std.map);
    if (!pair) {
      const base = reg.createDualMaterial({ temp: 0.165, nvgColor: 0x6b706a, alphaMap: std.map, alphaCutoff: 0.35, polygonOffset: true });
      std.alphaTest = 0.35;
      std.transparent = false;
      std.depthWrite = true;
      std.polygonOffset = true;
      std.polygonOffsetFactor = -2;
      std.polygonOffsetUnits = -2;
      pair = pairWithOriginal(base, std, 0.15);
      decalPairs.set(std.map, pair);
    }
    return pair;
  }
  if (/^(Street_|Sidewalk_Corner|Sidewalk_Straight)/.test(piece))
    return /Asphalt/.test(n) ? roadSurface(reg, mat) : footpathSurface(reg, mat);
  if (/Glass/.test(n)) return pairWithOriginal(b.glass, mat, 0);
  if (/FakeInterior|InteriorFloor/.test(n)) return pairWithOriginal(b.interior, mat, 0.2);
  if (/ACUnit/.test(piece)) return pairWithOriginal(b.warmUnit, mat, 0.2);
  if (/Roof_|Asphalt/.test(piece + n)) return worldDetail(b.roof, mat, 'concrete_roof', 8.5, 0.24, 0.52, 1);
  if (/cone/i.test(piece)) return pairWithOriginal(b.plastic, mat, 0.35);
  if (/Jersey|concrete_retro/i.test(piece)) return pairWithOriginal(b.jersey, mat, 0.3);
  if (/bollard|Type_[23]/i.test(piece)) return worldDetail(b.metal, mat, 'metal_rust', 1.5, 0.25, 0.52);
  if (/Dirt/.test(n)) return pairWithOriginal(b.dirt, mat, 0.2);
  if (/RedBrick|Roof_Slate/.test(n)) return worldDetail(b.brick, mat, 'wall_plaster_grime', 5, 0.3, 0.75, 0.6);
  if (/MetalConcrete|Concrete/.test(n)) return worldDetail(b.concrete, mat, 'wall_plaster_grime', 5, 0.3, 0.75, 0.6);
  return pairWithOriginal(b.trim, mat, 0.25);
}

function instance(P: Placer, K: CityKit, reg: MaterialRegistry, L: ArenaLayout) {
  const group = new THREE.Group();
  group.name = 'city-kit';
  const meshes: THREE.InstancedMesh[] = [];
  const tmp = new THREE.Matrix4();
  let instances = 0;
  for (const [name, mats] of P.map) {
    const piece = K.pieces.get(name)!;
    const ground = /^(Street_|Sidewalk_Corner|Sidewalk_Straight|Decal_|Prop_Manhole|Prop_Drain|Roof_)/.test(name);
    for (const part of piece.parts) {
      const pair = thermalFor(reg, name, part.material);
      const im = new THREE.InstancedMesh(part.geometry, pair.thermal, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, part.rel)));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = !ground;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = name;
      reg.bind(im, pair);
      group.add(im);
      meshes.push(im);
      instances += mats.length;
    }
  }
  console.info(`[CityKit] ${L.kind} seed ${L.seed}: ${P.map.size} pieces, ${meshes.length} draws, ${instances} instances`);
  return {
    group,
    dispose() {
      for (const m of meshes) {
        reg.unbind(m);
        m.dispose();
      }
      group.removeFromParent();
    },
  };
}
