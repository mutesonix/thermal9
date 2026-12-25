import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaLayout, Block } from '../../game/arena';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { buildSedanV3 } from '../assets/sedan';
import { arenaTextures, boxProjectUVs, detailedPair } from './arenaTextures';
import { buildKitMeshes, kitHandles, worldDetail, type CityKit } from './cityKit';
import { buildArenaDressing, DressingBuilder, dressingHandles, type StreetDressing } from './streetDressing';
import { themeHandles, themeOf } from './districtArena';
import { getDistrictKit } from './districtKit';
import { buildMission0Thai } from './mission0Mall';
import type { StreetKit } from './streetKit';

// Meshes for the side-op maps (round 17). Everything static is merged per material, so a whole alley is
// a dozen draw calls; it is built when the op starts and thrown away when the team comes home.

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

export interface ArenaMeshes {
  group: THREE.Group;
  /** Mission 0's street detail on a side-op map (null without the street kit, and on Mission 0 itself) */
  dressing: StreetDressing | null;
  dispose: () => void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function buildArenaMeshes(L: ArenaLayout, reg: MaterialRegistry, kit: CityKit | null = null, streetKit: StreetKit | null = null): ArenaMeshes {
  const dress = L.kind === 'mission0' ? null : streetKit;
  const theme = dress && themeOf(L);
  /** Mission 0's blocks as a Thai shopping district (mission0Mall.ts) once the district kit is in */
  const m0Thai = L.kind === 'mission0' && !!getDistrictKit();
  const group = new THREE.Group();
  group.name = 'side-op-arena';
  const pairs: DualMaterialPair[] = [];
  const meshes: THREE.Mesh[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const P = (opts: Parameters<MaterialRegistry['createDualMaterial']>[0]) => {
    const p = reg.createDualMaterial(opts);
    pairs.push(p);
    return p;
  };
  const mat = {
    // as dark as Mission 0's road (cityKit asphalt)
    ground: P({ temp: dress ? 0.135 : L.kind === 'compound' ? 0.18 : 0.19, nvgColor: dress ? 0x1c1f1c : 0x262a26, noiseScale: 0.25, noiseAmp: 0.06, solar: 0.03 }),
    walk: P({ temp: 0.18, solar: 0.03, nvgColor: 0x40463f, noiseScale: 0.5, noiseAmp: 0.04 }),
    gravel: P({ temp: dress ? 0.15 : 0.19, solar: 0.03, nvgColor: 0x2e322b, noiseScale: 1.4, noiseAmp: 0.08 }),
    stripe: P({ temp: 0.17, solar: 0.03, nvgColor: 0x6b706a, polygonOffset: true }),
    concrete: [
      P({ temp: 0.21, nvgColor: 0x4d524b, noiseScale: 0.35, noiseAmp: 0.05, solar: 0.04 }),
      P({ temp: 0.24, nvgColor: 0x575b53, noiseScale: 0.3, noiseAmp: 0.06, solar: 0.04 }),
      P({ temp: 0.27, nvgColor: 0x45493f, noiseScale: 0.4, noiseAmp: 0.05, solar: 0.04 }),
    ],
    trim: P({ temp: 0.19, nvgColor: 0x3a3d38 }),
    glass: P({ temp: 0.12, nvgColor: 0x141814, roughness: 0.25, metalness: 0.5 }),
    lit: P({ temp: 0.5, nvgColor: 0x9db897, nvgEmissive: 0x2f3c2c, nvgEmissiveIntensity: 1 }),
    metal: P({ temp: 0.17, nvgColor: 0x353a34, roughness: 0.6, metalness: 0.5 }),
    dumpster: P({ temp: 0.18, nvgColor: 0x2d3a2f, roughness: 0.7, metalness: 0.4 }),
    wood: P({ temp: 0.22, nvgColor: 0x4a4434, roughness: 0.9 }),
    rubble: P({ temp: 0.2, nvgColor: 0x3d3f39, noiseScale: 2.2, noiseAmp: 0.1 }),
    warmUnit: P({ temp: 0.48, nvgColor: 0x3e423c, roughness: 0.6, metalness: 0.4 }),
    pad: P({ temp: 0.34, nvgColor: 0x5a6056 }),
    sand: P({ temp: 0.28, nvgColor: 0x5b5745, noiseScale: 3, noiseAmp: 0.08 }),
  };
  const parts = new Map<DualMaterialPair, THREE.BufferGeometry[]>();
  const put = (pair: DualMaterialPair, geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) => {
    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    const g = geo.clone().applyMatrix4(_m);
    if (g.index) {
      // mergeGeometries needs one style: keep everything non-indexed
      const ng = g.toNonIndexed();
      g.dispose();
      (parts.get(pair) ?? parts.set(pair, []).get(pair)!).push(ng);
    } else (parts.get(pair) ?? parts.set(pair, []).get(pair)!).push(g);
  };
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const SPH = new THREE.IcosahedronGeometry(0.5, 1);
  const CONE = new THREE.ConeGeometry(0.2, 0.6, 8);

  // ---- ground and painted strips
  const b = L.bounds;
  // round 30: with the city kit the street tiles carry the asphalt / sidewalks; the plain ground drops under them
  const kitRoads = (!!kit || !!theme) && !!L.roads;
  put(mat.ground, new THREE.PlaneGeometry(b.x1 - b.x0, b.z1 - b.z0).rotateX(-Math.PI / 2), (b.x0 + b.x1) / 2, kitRoads ? -0.03 : 0.0, (b.z0 + b.z1) / 2);
  for (const s of L.strips) {
    if (kitRoads) continue;
    const pair = s.kind === 'sidewalk' ? mat.walk : s.kind === 'gravel' ? mat.gravel : mat.stripe;
    const y = s.kind === 'stripe' ? 0.02 : s.kind === 'sidewalk' ? 0.08 : 0.012;
    if (s.kind === 'sidewalk') put(pair, BOX, (s.x0 + s.x1) / 2, 0.075, (s.z0 + s.z1) / 2, 0, s.x1 - s.x0, 0.15, s.z1 - s.z0);
    else put(pair, new THREE.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0).rotateX(-Math.PI / 2), (s.x0 + s.x1) / 2, y, (s.z0 + s.z1) / 2);
  }
  // grime / puddle patches on the walkable ground (cooler, wet). Mission 0 dresses its own ground (mission0Decor)
  if (L.kind !== 'mission0' && !dress) {
    const r = rng(L.seed ^ 0x51ab);
    for (const w of L.walk) {
      const n = Math.floor(((w.x1 - w.x0) * (w.z1 - w.z0)) / 60);
      for (let i = 0; i < n; i++) {
        const sx = 0.8 + r() * 2.2;
        put(mat.glass, new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2), w.x0 + r() * (w.x1 - w.x0), 0.015, w.z0 + r() * (w.z1 - w.z0), r() * 3, sx, 1, sx * (0.5 + r()));
      }
    }
  }

  // round 19: litter across the walkable ground (paper, cans, chunks of plaster) so it doesn't read as a clean slab
  if (L.kind !== 'mission0' && !dress) {
    const r = rng(L.seed ^ 0x7a11);
    for (const w of L.walk) {
      const n = Math.floor(((w.x1 - w.x0) * (w.z1 - w.z0)) / 9);
      for (let i = 0; i < n; i++) {
        const s = 0.08 + r() * 0.25;
        put(r() < 0.5 ? mat.rubble : mat.trim, BOX, w.x0 + r() * (w.x1 - w.x0), s * 0.25, w.z0 + r() * (w.z1 - w.z0), r() * 3, s * (1 + r()), s * 0.5, s);
      }
    }
  }

  const cars: Block[] = [];
  for (const k of L.blocks) {
    if (theme && themeHandles(k)) continue;
    if (m0Thai && k.kind === 'bldg') continue;
    if (kit && kitHandles(k, kit)) continue;
    if (dress && dressingHandles(k, dress)) continue;
    const ry = k.rot ?? 0;
    const r = rng(k.seed ?? Math.floor(k.x * 131 + k.z * 977));
    switch (k.kind) {
      case 'bldg':
      case 'shed': {
        const conc = mat.concrete[Math.floor(r() * 3)];
        put(conc, BOX, k.x, k.h / 2, k.z, ry, k.w, k.h, k.d);
        // cornice / parapet cap
        put(mat.trim, BOX, k.x, k.h + 0.25, k.z, ry, k.w + 0.35, 0.5, k.d + 0.35);
        // rooftop clutter: water tank / vent box
        if (k.kind === 'bldg' && r() < 0.6) put(mat.metal, CYL, k.x + (r() - 0.5) * k.w * 0.5, k.h + 1.2, k.z + (r() - 0.5) * k.d * 0.5, 0, 1.6, 2, 1.6);
        if (k.kind === 'bldg' && r() < 0.5) put(mat.warmUnit, BOX, k.x + (r() - 0.5) * k.w * 0.5, k.h + 0.7, k.z + (r() - 0.5) * k.d * 0.5, 0, 1.4, 1, 1.0);
        // window grids on the faces that look at the playable space
        const faces = k.faces ?? 0;
        const floors = Math.max(1, Math.floor((k.h - 1.5) / 3.3));
        const face = (axis: 'x' | 'z', sign: number) => {
          const span = axis === 'x' ? k.d : k.w;
          const cols = Math.max(1, Math.floor((span - 1) / 3.1));
          const step = span / cols;
          const fx = axis === 'x' ? k.x + sign * (k.w / 2 + 0.05) : 0;
          const fz = axis === 'z' ? k.z + sign * (k.d / 2 + 0.05) : 0;
          for (let c = 0; c < cols; c++) {
            const off = -span / 2 + step * (c + 0.5);
            // ground floor: roll-up shutters / doors
            if (r() < 0.45) {
              const sh = r() < 0.5 ? mat.metal : mat.trim;
              if (axis === 'x') put(sh, BOX, fx, 1.25, k.z + off, 0, 0.14, 2.5, Math.min(2.6, step * 0.8));
              else put(sh, BOX, k.x + off, 1.25, fz, 0, Math.min(2.6, step * 0.8), 2.5, 0.14);
            }
            for (let f = 1; f < floors; f++) {
              if (r() < 0.12) continue; // bricked up / missing
              const y = 1.2 + f * 3.3;
              const warm = r() < 0.06;
              const g = warm ? mat.lit : mat.glass;
              const ww = Math.min(1.5, step * 0.55);
              if (axis === 'x') {
                put(g, BOX, fx, y, k.z + off, 0, 0.12, 1.6, ww);
                put(mat.trim, BOX, fx + sign * 0.05, y - 0.9, k.z + off, 0, 0.22, 0.14, ww + 0.3); // sill
              } else {
                put(g, BOX, k.x + off, y, fz, 0, ww, 1.6, 0.12);
                put(mat.trim, BOX, k.x + off, y - 0.9, fz + sign * 0.05, 0, ww + 0.3, 0.14, 0.22);
              }
            }
          }
          // round 19: street-level clutter against the wall: bin bags, broken boards, a fallen sign
          for (let c = 0; c < cols; c++) {
            if (r() > 0.3) continue;
            const off = -span / 2 + step * (c + r());
            const out = sign * (0.45 + r() * 0.5);
            const bx = axis === 'x' ? fx + out : k.x + off;
            const bz = axis === 'z' ? fz + out : k.z + off;
            const bags = 1 + Math.floor(r() * 3);
            for (let q = 0; q < bags; q++) put(mat.dumpster, SPH, bx + (r() - 0.5) * 0.9, 0.22, bz + (r() - 0.5) * 0.9, r() * 3, 0.55 + r() * 0.3, 0.42, 0.5 + r() * 0.3);
            if (r() < 0.4) put(mat.wood, BOX, bx + (r() - 0.5) * 0.6, 0.5, bz + (r() - 0.5) * 0.6, r() * 3, 0.08, 1.0 + r() * 0.8, 0.3);
          }
          // a drainpipe or two
          if (r() < 0.7) {
            const off = (r() - 0.5) * span * 0.9;
            if (axis === 'x') put(mat.metal, CYL, fx + sign * 0.12, k.h / 2, k.z + off, 0, 0.16, k.h, 0.16);
            else put(mat.metal, CYL, k.x + off, k.h / 2, fz + sign * 0.12, 0, 0.16, k.h, 0.16);
          }
        };
        if (faces & 1) face('x', 1);
        if (faces & 2) face('x', -1);
        if (faces & 4) face('z', 1);
        if (faces & 8) face('z', -1);
        break;
      }
      case 'wall':
        put(mat.concrete[0], BOX, k.x, k.h / 2, k.z, ry, k.w, k.h, k.d);
        put(mat.trim, BOX, k.x, k.h + 0.12, k.z, ry, k.w + 0.2, 0.24, k.d + 0.2);
        break;
      case 'container':
        put(mat.dumpster, BOX, k.x, k.h / 2, k.z, ry, k.w, k.h, k.d);
        // corrugation ribs
        for (let i = 0; i < 6; i++) {
          const t = -0.5 + (i + 0.5) / 6;
          if (k.w > k.d) put(mat.metal, BOX, k.x + t * k.w, k.h / 2, k.z, ry, 0.08, k.h * 0.95, k.d + 0.06);
          else put(mat.metal, BOX, k.x, k.h / 2, k.z + t * k.d, ry, k.w + 0.06, k.h * 0.95, 0.08);
        }
        break;
      case 'fence':
        put(mat.metal, BOX, k.x, k.h / 2, k.z, 0, Math.max(k.w, 0.06), k.h, Math.max(k.d, 0.06));
        put(mat.metal, BOX, k.x, k.h + 0.2, k.z, 0, Math.max(k.w, 0.2), 0.12, Math.max(k.d, 0.2)); // wire top
        break;
      case 'dumpster':
        put(mat.dumpster, BOX, k.x, k.h / 2, k.z, ry, k.w, k.h, k.d);
        put(mat.metal, BOX, k.x, k.h + 0.05, k.z, ry + 0.06, k.w + 0.1, 0.08, k.d + 0.05);
        break;
      case 'crate':
        put(mat.wood, BOX, k.x, k.h / 2, k.z, ry, k.w, k.h, k.d);
        if (r() < 0.5) put(mat.wood, BOX, k.x + 0.1, k.h + k.h * 0.35, k.z - 0.05, ry + 0.4, k.w * 0.7, k.h * 0.7, k.d * 0.7);
        break;
      case 'barrel':
        put(mat.metal, CYL, k.x, k.h / 2, k.z, 0, k.w, k.h, k.d);
        if (r() < 0.4) put(mat.metal, CYL, k.x + 0.65, k.h / 2, k.z + 0.2, 0, k.w, k.h, k.d);
        break;
      case 'rubble':
        for (let i = 0; i < 6; i++)
          put(mat.rubble, BOX, k.x + (r() - 0.5) * k.w, (r() * 0.6 + 0.2) * k.h * 0.5, k.z + (r() - 0.5) * k.d, r() * 3, 0.3 + r() * 0.7, 0.2 + r() * k.h * 0.6, 0.3 + r() * 0.7);
        break;
      case 'ac':
        put(mat.warmUnit, BOX, k.x, (k.y ?? 3) + k.h / 2, k.z, 0, k.w, k.h, k.d);
        put(mat.metal, BOX, k.x, (k.y ?? 3) - 0.05, k.z, 0, k.w + 0.1, 0.06, k.d + 0.1);
        break;
      case 'stairs':
        // fire-escape landing with a rail
        put(mat.metal, BOX, k.x, k.y ?? 3.5, k.z, 0, k.w, 0.08, k.d);
        put(mat.metal, BOX, k.x, (k.y ?? 3.5) + 0.5, k.z, 0, 0.05, 0.9, k.d);
        put(mat.metal, BOX, k.x, (k.y ?? 3.5) - 1.6, k.z + k.d * 0.35, 0.9, 0.08, 3.4, 0.8);
        break;
      case 'pad':
        put(mat.pad, BOX, k.x, 0.03, k.z, 0, k.w, 0.06, k.d);
        put(mat.stripe, BOX, k.x - 1.1, 0.07, k.z, 0, 0.35, 0.02, 3.2);
        put(mat.stripe, BOX, k.x + 1.1, 0.07, k.z, 0, 0.35, 0.02, 3.2);
        put(mat.stripe, BOX, k.x, 0.07, k.z, 0, 2.2, 0.02, 0.35);
        // sandbag horseshoe round the pickup (not on Mission 0's improvised road LZ)
        for (let i = 0; i < (L.kind === 'mission0' ? 0 : 14); i++) {
          const a = Math.PI * 0.15 + (i / 13) * Math.PI * 1.7;
          put(mat.sand, BOX, k.x + Math.sin(a) * 4.6, 0.3, k.z + Math.cos(a) * 4.6, a, 1.0, 0.6, 0.5);
        }
        break;
      case 'fountain':
        put(mat.concrete[1], CYL, k.x, k.h / 2, k.z, 0, k.w, k.h, k.d);
        put(mat.glass, CYL, k.x, k.h + 0.01, k.z, 0, k.w - 0.6, 0.02, k.d - 0.6);
        put(mat.concrete[2], CYL, k.x, k.h + 1.2, k.z, 0, 0.8, 2.4, 0.8);
        break;
      case 'car':
        cars.push(k);
        break;
      // roadblock kinds without the kit: plain shapes
      case 'cone':
        put(mat.warmUnit, CONE, k.x, k.tipped ? 0.2 : 0.3, k.z, ry);
        break;
      case 'jersey':
        put(mat.concrete[1], BOX, k.x, 0.55, k.z, ry, 2.4, 1.1, 0.6);
        break;
      case 'barrier':
        put(mat.wood, BOX, k.x, 1.1, k.z, ry, k.w, 0.25, 0.08);
        put(mat.wood, BOX, k.x, 0.7, k.z, ry, k.w, 0.25, 0.08);
        break;
      case 'bollard':
        put(mat.metal, CYL, k.x, 0.6, k.z, 0, 0.25, 1.2, 0.25);
        break;
      case 'planter':
        put(mat.concrete[2], BOX, k.x, 0.3, k.z, ry, k.w, 0.5, k.d);
        break;
    }
  }

  // round 19: real-size surface detail (stained concrete, broken asphalt, rusty steel) on the merged meshes
  const tx = arenaTextures();
  const asphaltSet = new Set<DualMaterialPair>([mat.ground, mat.walk, mat.gravel]);
  const concreteSet = new Set<DualMaterialPair>([...mat.concrete, mat.trim, mat.rubble, mat.pad]);
  const groundNvg = (p: DualMaterialPair) => detailedPair(p, tx.asphalt, 0, 0.075).nvg;
  const metalSet = new Set<DualMaterialPair>([mat.metal, mat.dumpster, mat.warmUnit]);
  for (const [basePair, list] of parts) {
    const geo = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    if (!geo) continue;
    geos.push(geo);
    let pair = basePair;
    if (dress && asphaltSet.has(basePair)) {
      // Mission 0's cracked asphalt; the walled compound stands on the broken-up version of it
      pair = L.kind === 'compound' ? worldDetail(basePair, groundNvg(basePair), 'asphalt_broken', 8, 0.24, 0.4, 0.9) : worldDetail(basePair, groundNvg(basePair), 'asphalt_cracked', 9, 0.2, 0.38, 0.8);
    } else if (asphaltSet.has(basePair)) {
      boxProjectUVs(geo, 7);
      pair = detailedPair(basePair, tx.asphalt, 0.45, 0.075);
    } else if (concreteSet.has(basePair)) {
      boxProjectUVs(geo, 4.5);
      pair = detailedPair(basePair, tx.concrete, 0.38, 0.25);
      if (dress) pair.thermal.uniforms.uTopCool.value = 0.1;
    } else if (metalSet.has(basePair)) {
      boxProjectUVs(geo, 2.2);
      pair = detailedPair(basePair, tx.metal, 0.3, 0.15);
    }
    if (pair !== basePair) pairs.push(pair);
    const mesh = new THREE.Mesh(geo, pair.thermal);
    mesh.castShadow = basePair !== mat.ground && basePair !== mat.stripe && basePair !== mat.glass;
    mesh.receiveShadow = true;
    reg.bind(mesh, pair);
    meshes.push(mesh);
    group.add(mesh);
  }
  BOX.dispose();
  CYL.dispose();
  SPH.dispose();
  CONE.dispose();

  // wrecked sedans (the detailed procedural asset), turned so their long side follows the block
  for (const c of cars) {
    const built = buildSedanV3(reg);
    const box = new THREE.Box3().setFromObject(built.bodyGroup);
    const size = box.getSize(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.add(built.group);
    if (size.x > size.z) built.group.rotation.y = Math.PI / 2;
    holder.position.set(c.x, 0, c.z);
    holder.rotation.y = c.rot ?? 0;
    built.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        meshes.push(m);
      }
    });
    group.add(holder);
  }

  const kitMeshes = kit ? buildKitMeshes(L, reg, kit, !!theme, !!theme || m0Thai) : null;
  if (kitMeshes) group.add(kitMeshes.group);
  const thai = m0Thai ? new DressingBuilder(reg, 'Mission0Thai') : null;
  const signTex = thai ? buildMission0Thai(thai, L) : [];
  if (thai) group.add(thai.group);
  const dressing = dress ? buildArenaDressing(L, reg, dress) : null;
  if (dressing) group.add(dressing.group);

  return {
    group,
    dressing,
    dispose() {
      dressing?.dispose();
      kitMeshes?.dispose();
      thai?.dispose();
      for (const t of signTex) t.dispose();
      for (const m of meshes) reg.unbind(m);
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      for (const g of geos) g.dispose();
      for (const p of pairs) {
        p.thermal.dispose();
        p.nvg.dispose();
      }
      group.removeFromParent();
    },
  };
}

/** The escorted civilian: a plain warm figure in street clothes, no gear, hands up by the chest */
export function buildCivilianRig(reg: MaterialRegistry) {
  const skin = reg.createDualMaterial({ temp: 0.92, nvgColor: 0x8a9484 });
  const shirt = reg.createDualMaterial({ temp: 0.68, nvgColor: 0x6d7468 });
  const pants = reg.createDualMaterial({ temp: 0.5, nvgColor: 0x2f342d });
  const root = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, pair: DualMaterialPair, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, pair.thermal);
    m.position.set(x, y, z);
    m.castShadow = true;
    reg.bind(m, pair);
    parent.add(m);
    meshes.push(m);
    return m;
  };
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.62, 4, 8);
  const lLeg = new THREE.Group();
  lLeg.position.set(-0.13, 0.88, 0);
  add(lLeg, legGeo, pants, 0, -0.42, 0);
  const rLeg = new THREE.Group();
  rLeg.position.set(0.13, 0.88, 0);
  add(rLeg, legGeo, pants, 0, -0.42, 0);
  root.add(lLeg, rLeg);
  const body = new THREE.Group();
  body.position.y = 0.9;
  root.add(body);
  const torso = add(body, new THREE.CapsuleGeometry(0.19, 0.36, 4, 10), shirt, 0, 0.3, 0);
  torso.scale.set(1.1, 1, 0.75);
  add(body, new THREE.SphereGeometry(0.13, 10, 10), skin, 0, 0.78, 0.02);
  const armGeo = new THREE.CapsuleGeometry(0.06, 0.46, 4, 8);
  const lArm = new THREE.Group();
  lArm.position.set(-0.26, 0.56, 0);
  add(lArm, armGeo, shirt, 0, -0.26, 0);
  add(lArm, new THREE.SphereGeometry(0.055, 8, 8), skin, 0, -0.54, 0);
  const rArm = new THREE.Group();
  rArm.position.set(0.26, 0.56, 0);
  add(rArm, armGeo, shirt, 0, -0.26, 0);
  add(rArm, new THREE.SphereGeometry(0.055, 8, 8), skin, 0, -0.54, 0);
  body.add(lArm, rArm);
  return {
    root,
    lLeg,
    rLeg,
    lArm,
    rArm,
    body,
    dispose() {
      for (const m of meshes) {
        reg.unbind(m);
        m.geometry.dispose();
      }
      for (const p of [skin, shirt, pants]) {
        p.thermal.dispose();
        p.nvg.dispose();
      }
      root.removeFromParent();
    },
  };
}
