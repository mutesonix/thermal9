// STREET KIT — Mission 0's vehicles, street furniture and crates as shared, ready-to-instance pieces, so every
// other map (the FOB avenue and the side ops) is dressed with the same models (Tawan, 2026-12-22).
// Each model is baked once: skinned car bodies are frozen in their rest pose, node transforms are applied, and
// parts that share a material are merged, so a whole street of cars costs a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M0_CAR_SIZES } from '../../game/mission0';
import { glbLoader, loadOptionalGlb, pairWithOriginal } from '../glbWorld';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { MODEL_FRONT_YAW, armDirection, cratePieces, splitPack } from './mission0Decor';

export interface StreetPiece {
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** metres after baking; long side along z, standing on y = 0, centred on the origin */
  size: THREE.Vector3;
  /** wire mesh, leaves, canvas: rounds go through it (coverScan.ts) */
  seeThrough?: boolean;
}

export type StreetVehicle = 'car' | 'van' | 'truck';
export interface StreetKit {
  vehicles: Record<StreetVehicle, StreetPiece[]>;
  /** by file name, for the places that want one particular model */
  byFile: Map<string, StreetPiece>;
  /** street_light, traffic_light_L (pole at the origin, arm towards +z), busstop, dumpster, trash can */
  furniture: Map<string, StreetPiece>;
  /** light pieces first (cardboard box, bare pallet), then the wooden crates */
  crates: StreetPiece[];
}

const CARS = '/models/mission0/cars/';
const VEHICLES: [string, StreetVehicle][] = [
  ['2005_nissan_march.glb', 'car'],
  ['2015_mazda2.glb', 'car'],
  ['2016_toyota_crown_police.glb', 'car'],
  ['2017_toyota_rav4.glb', 'car'],
  ['2010_toyota_prius.glb', 'car'],
  ['2027_mercedes-benz_gls_facelift_low_poly.glb', 'car'],
  ['2022_toyota_esquire.glb', 'van'],
  ['2005_toyota_hiace.glb', 'van'],
  ['toyota_hiace_ambulance.glb', 'van'],
  ['2006_isuzu_elf.glb', 'truck'],
  ['toyota_aeroace.glb', 'truck'],
  ['daf_trailer.glb', 'truck'],
];
const FURNITURE: [string, boolean][] = [
  ['street_light.glb', true],
  ['traffic_light_L.glb', true],
  ['busstop_graffiti.glb', false],
  ['dumpster_full_lid_open.glb', false],
  ['metaltrashcan_beaten_overflowing.glb', false],
];

/** Freeze an object into plain merged geometry: one part per material, transforms and bones applied */
export function bakePiece(obj: THREE.Object3D, finish: THREE.Matrix4): StreetPiece {
  obj.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry;
    const pos = src.getAttribute('position');
    const nor = src.getAttribute('normal');
    const uv = src.getAttribute('uv');
    const world = finish.clone().multiply(m.matrixWorld);
    nm.getNormalMatrix(world);
    const skinned = (m as THREE.SkinnedMesh).isSkinnedMesh;
    const P = new Float32Array(pos.count * 3);
    const N = new Float32Array(pos.count * 3);
    const U = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      m.getVertexPosition(i, v).applyMatrix4(world).toArray(P, i * 3);
      if (nor && !skinned) v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
      if (uv) {
        U[i * 2] = uv.getX(i);
        U[i * 2 + 1] = uv.getY(i);
      }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    const index = src.index ? Array.from(src.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    // a mirrored node flips the winding
    if (world.determinant() < 0) for (let i = 0; i + 2 < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    g.setIndex(index);
    if (!nor || skinned) g.computeVertexNormals();
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    (byMat.get(mat) ?? byMat.set(mat, []).get(mat)!).push(g);
  });
  const parts: StreetPiece['parts'] = [];
  const box = new THREE.Box3();
  for (const [material, list] of byMat) {
    const geometry = list.length > 1 ? mergeGeometries(list) : list[0];
    if (!geometry) continue;
    if (list.length > 1) for (const g of list) g.dispose();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    box.union(geometry.boundingBox!);
    parts.push({ geometry, material });
  }
  return { parts, size: box.getSize(new THREE.Vector3()) };
}

/** Bake a model turned by `yaw`, `length` metres long (0 = as authored), centred and standing on the ground */
export function bakeCentred(obj: THREE.Object3D, yaw: number, length: number): StreetPiece {
  const turn = new THREE.Matrix4().makeRotationY(yaw);
  obj.updateMatrixWorld(true);
  const probe = bakePiece(obj, turn);
  const box = new THREE.Box3();
  for (const p of probe.parts) box.union(p.geometry.boundingBox!);
  const c = box.getCenter(new THREE.Vector3());
  const s = length ? length / Math.max(0.01, probe.size.z) : 1;
  const fix = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
  for (const p of probe.parts) {
    p.geometry.applyMatrix4(fix);
    p.geometry.computeBoundingBox();
    p.geometry.computeBoundingSphere();
  }
  probe.size.multiplyScalar(s);
  return probe;
}

let kit: StreetKit | null = null;
let loading: Promise<StreetKit | null> | null = null;
export const getStreetKit = () => kit;

/** Starts loading the kit (once). A file that is missing is left out; null when no vehicle loads at all. */
export function loadStreetKit(): Promise<StreetKit | null> {
  loading ??= (async () => {
    const get = (url: string) => glbLoader.loadAsync(url).catch(() => null);
    const [cars, pack, furn, crates] = await Promise.all([
      Promise.all(VEHICLES.map(([f]) => get(CARS + f))),
      get(CARS + 'traffic_pack.glb'),
      Promise.all(FURNITURE.map(([f]) => get('/models/mission0/' + f))),
      loadOptionalGlb('crates.glb'),
    ]);
    const out: StreetKit = { vehicles: { car: [], van: [], truck: [] }, byFile: new Map(), furniture: new Map(), crates: [] };
    VEHICLES.forEach(([file, cls], i) => {
      const g = cars[i];
      if (!g) return;
      const piece = bakeCentred(g.scene, MODEL_FRONT_YAW[file] ?? 0, M0_CAR_SIZES[file][0]);
      out.byFile.set(file, piece);
      out.vehicles[cls].push(piece);
    });
    if (pack) {
      const protos = splitPack(pack);
      for (const cls of ['car', 'van', 'truck'] as const)
        for (const p of protos[cls].slice(0, 5)) out.vehicles[cls].push(bakeCentred(p.group, 0, M0_CAR_SIZES[`pack:${cls}`][0]));
    }
    FURNITURE.forEach(([file, arm], i) => {
      const g = furn[i];
      if (!g) return;
      let yaw = 0;
      if (arm) {
        const d = armDirection(g.scene);
        yaw = -Math.atan2(d.x, d.y);
      }
      const piece = bakeCentred(g.scene, yaw, 0);
      // lamps: the pole stands on the origin and the arm reaches out along +z (as in Mission 0)
      if (arm) for (const p of piece.parts) p.geometry.translate(0, 0, piece.size.z / 2 - 0.25);
      out.furniture.set(file, piece);
    });
    if (crates)
      for (const c of cratePieces(crates)) {
        const holder = new THREE.Group();
        c.group.scale.setScalar(c.scale);
        holder.add(c.group);
        const piece = bakeCentred(holder, 0, 0);
        // the loaded pallet is 147k triangles on its own: fine once by the FOB tent, not repeated down a street
        if (piece.parts.reduce((n, p) => n + p.geometry.index!.count / 3, 0) <= 15000) out.crates.push(piece);
      }
    const tris = (p: StreetPiece) => p.parts.reduce((n, q) => n + q.geometry.index!.count, 0);
    out.crates.sort((a, b) => tris(a) - tris(b));
    // night vision multiplies the light it gets: showroom-white paint under the FOB's floodlights blooms into a
    // blob, so the bodywork is dulled to the soot and dust it would carry
    const paint = new Set(Object.values(out.vehicles).flatMap((list) => list.flatMap((p) => p.parts.map((q) => q.material))));
    for (const m of paint as Set<THREE.MeshStandardMaterial>) {
      if (!m.isMeshStandardMaterial) continue;
      m.color.multiplyScalar(0.3);
      m.emissiveIntensity = 0;
      m.metalness = Math.min(m.metalness, 0.3);
      m.roughness = Math.max(m.roughness, 0.6);
    }
    if (!out.byFile.size) return null;
    kit = out;
    const n = out.vehicles;
    console.info(`[GLB] street kit: ${n.car.length} cars, ${n.van.length} vans, ${n.truck.length} trucks, ${out.furniture.size} street pieces, ${out.crates.length} crates`);
    return kit;
  })();
  return loading;
}

export interface StreetPlacement {
  piece: StreetPiece;
  x: number;
  z: number;
  yaw: number;
  y?: number;
  scale?: number;
  /** on top of `scale`, along the piece's own axes */
  stretch?: [number, number, number];
  tiltX?: number;
  tiltZ?: number;
  /** surface temperature (0..1); pieces with the same one share a material */
  temp: number;
  nvg?: number;
  detail?: number;
  /** brightness of the model's texture that leaves the temperature unchanged */
  detailMid?: number;
}

const _d = new THREE.Object3D();
/** Draw placements as instanced meshes, one per (piece part, temperature). */
export function instanceStreetPieces(reg: MaterialRegistry, list: StreetPlacement[], basePair: (temp: number, nvg: number) => DualMaterialPair): THREE.InstancedMesh[] {
  const groups = new Map<string, StreetPlacement[]>();
  const ids = new Map<StreetPiece, number>();
  for (const p of list) {
    if (!ids.has(p.piece)) ids.set(p.piece, ids.size);
    const key = `${ids.get(p.piece)}|${p.temp}|${p.nvg ?? 0}|${p.detail ?? 0.35}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
  }
  const out: THREE.InstancedMesh[] = [];
  for (const g of groups.values()) {
    const { piece, temp, nvg = 0x454a4d, detail = 0.35 } = g[0];
    for (const part of piece.parts) {
      const pair = pairWithOriginal(basePair(temp, nvg), part.material, detail);
      if (g[0].detailMid !== undefined) pair.thermal.uniforms.uDetailMid.value = g[0].detailMid;
      const im = new THREE.InstancedMesh(part.geometry, pair.thermal, g.length);
      g.forEach((p, i) => {
        _d.position.set(p.x, p.y ?? 0, p.z);
        _d.rotation.set(p.tiltX ?? 0, p.yaw, p.tiltZ ?? 0, 'YXZ');
        _d.scale.setScalar(p.scale ?? 1);
        if (p.stretch) _d.scale.set(_d.scale.x * p.stretch[0], _d.scale.y * p.stretch[1], _d.scale.z * p.stretch[2]);
        _d.updateMatrix();
        im.setMatrixAt(i, _d.matrix);
      });
      im.userData.seeThrough = piece.seeThrough;
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      reg.bind(im, pair);
      out.push(im);
    }
  }
  return out;
}
