// GORE: a body torn apart by a blast or by something huge. The skinned model itself is cut at the joints, once per
// model, in its bind pose; the open ends get a stump of flesh. The pieces are rigid bodies in the debris field.
import * as THREE from 'three';
import type { DualMaterialPair } from '../thermalShaders';
import type { DebrisField, ShardShape } from './debris';
import { mixamoName } from './ragdoll';

/** which piece a bone belongs to, and the bone that carries the piece */
function pieceOf(bone: string): string {
  const n = mixamoName(bone);
  const side = /^Left/.test(n) ? 'Left' : 'Right';
  if (/^(Head|Neck)/.test(n)) return 'Head';
  if (/ForeArm|Hand/.test(n)) return `${side}ForeArm`;
  if (/^(Left|Right)Arm/.test(n)) return `${side}Arm`;
  if (/UpLeg/.test(n)) return `${side}UpLeg`;
  if (/Leg|Foot|Toe/.test(n)) return `${side}Leg`;
  return /^(Spine1|Spine2|LeftShoulder|RightShoulder)/.test(n) ? 'Spine2' : 'Hips';
}

export interface Gib {
  /** name of the skinned mesh it was cut from */
  mesh: string;
  bone: string;
  shape: ShardShape;
  /** the raw ends, same axes as the shape */
  flesh: THREE.BufferGeometry | null;
}

const v = new THREE.Vector3();

/** cut every skinned mesh under `root` at the joints */
export function cutBody(root: THREE.Object3D): Gib[] {
  const out: Gib[] = [];
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) out.push(...cutMesh(m));
  });
  return out;
}

function cutMesh(mesh: THREE.SkinnedMesh): Gib[] {
  const src = mesh.geometry;
  const pos = src.getAttribute('position');
  const joint = src.getAttribute('skinIndex');
  const weight = src.getAttribute('skinWeight');
  if (!joint || !weight) return [];
  const names = mesh.skeleton.bones.map((b) => pieceOf(b.name));
  const n = src.index ? src.index.count : pos.count;
  const at = (i: number) => (src.index ? src.index.getX(i) : i);

  // vertices split along texture seams are one point for the cut
  const weld = new Int32Array(pos.count);
  const seen = new Map<string, number>();
  const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
  const grid = 20000 / Math.max(1e-6, box.getSize(v).length());
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * grid)},${Math.round(pos.getY(i) * grid)},${Math.round(pos.getZ(i) * grid)}`;
    let k = seen.get(key);
    if (k === undefined) seen.set(key, (k = i));
    weld[i] = k;
  }

  // a triangle goes with the piece that pulls on it most
  const parts = new Map<string, number[]>();
  const edges = new Map<string, Set<string>>();
  for (let i = 0; i + 2 < n; i += 3) {
    const tri = [at(i), at(i + 1), at(i + 2)];
    const pull: Record<string, number> = {};
    for (const t of tri) for (let c = 0; c < 4; c++) {
      const w = weight.getComponent(t, c);
      if (w > 0) pull[names[joint.getComponent(t, c)]] = (pull[names[joint.getComponent(t, c)]] ?? 0) + w;
    }
    const best = Object.keys(pull).reduce((a, b) => (pull[b] > pull[a] ? b : a), Object.keys(pull)[0] ?? 'Hips');
    let list = parts.get(best);
    if (!list) parts.set(best, (list = []));
    list.push(...tri);
    for (let c = 0; c < 3; c++) {
      const a = weld[tri[c]];
      const b = weld[tri[(c + 1) % 3]];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      let s = edges.get(key);
      if (!s) edges.set(key, (s = new Set()));
      s.add(best);
    }
  }

  // the rim of each cut, by the two pieces it lies between
  const rims = new Map<string, [number, number][]>();
  for (const [key, s] of edges) {
    if (s.size < 2) continue;
    const [a, b] = key.split('_').map(Number);
    const p = [...s];
    for (const x of p) for (const y of p) {
      if (x === y) continue;
      const id = `${x}|${y}`;
      let r = rims.get(id);
      if (!r) rims.set(id, (r = []));
      r.push([a, b]);
    }
  }

  const out: Gib[] = [];
  for (const [bone, list] of parts) {
    if (list.length < 60) continue; // crumbs along a seam
    const map = new Map<number, number>();
    const index = list.map((i) => {
      let k = map.get(i);
      if (k === undefined) map.set(i, (k = map.size));
      return k;
    });
    const verts = [...map.keys()];
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      const a = src.getAttribute(name);
      if (!a) continue;
      const data = new Float32Array(verts.length * size);
      verts.forEach((k, i) => {
        for (let c = 0; c < size; c++) data[i * size + c] = a.getComponent(k, c);
      });
      geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    geometry.setIndex(index);
    geometry.computeBoundingBox();
    const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
    const half = geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);

    const flesh: number[] = [];
    for (const [id, rim] of rims) {
      if (!id.startsWith(`${bone}|`) || rim.length < 5) continue;
      const mid = new THREE.Vector3();
      for (const [a, b] of rim) mid.add(v.fromBufferAttribute(pos, a)).add(v.fromBufferAttribute(pos, b));
      mid.divideScalar(rim.length * 2);
      let radius = 0;
      for (const [a] of rim) radius += v.fromBufferAttribute(pos, a).distanceTo(mid) / rim.length;
      // a torn stump: it stands out of the cut, uneven
      const out1 = mid.clone().sub(centre).normalize().multiplyScalar(radius * 0.55);
      const push = (p: THREE.Vector3) => flesh.push(p.x - centre.x, p.y - centre.y, p.z - centre.z);
      const ring = (i: number) => {
        const p = new THREE.Vector3().fromBufferAttribute(pos, i);
        const k = 0.35 + 0.55 * Math.abs(Math.sin(i * 12.9898));
        return [p, p.clone().lerp(mid, 0.42).addScaledVector(out1, k)] as const;
      };
      for (const [a, b] of rim) {
        const [a0, a1] = ring(a);
        const [b0, b1] = ring(b);
        for (const p of [a0, b0, b1, a0, b1, a1, a1, b1, mid]) push(p);
      }
    }
    let raw: THREE.BufferGeometry | null = null;
    if (flesh.length) {
      raw = new THREE.BufferGeometry();
      raw.setAttribute('position', new THREE.Float32BufferAttribute(flesh, 3));
      raw.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((flesh.length / 3) * 2), 2));
      raw.computeVertexNormals();
    }
    geometry.translate(-centre.x, -centre.y, -centre.z);
    out.push({ mesh: mesh.name, bone, shape: { geometry, centre, half }, flesh: raw });
  }
  return out;
}

export interface Tear {
  field: DebrisField;
  /** the sensor look of the mesh a piece was cut from */
  look: (mesh: string) => DualMaterialPair | undefined;
  flesh: DualMaterialPair;
  dx: number;
  dz: number;
  /** m/s */
  force: number;
  /** every flying piece reports here: place, speed, and whether it just hit the road */
  wet: (p: THREE.Vector3, vel: THREE.Vector3, dt: number, hit: boolean) => void;
}

/** throw the pieces of the body posed under `root` */
export function tearApart(root: THREE.Object3D, gibs: readonly Gib[], t: Tear) {
  root.updateWorldMatrix(true, true);
  const meshes = new Map<string, THREE.SkinnedMesh>();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) meshes.set(m.name, m);
  });
  const heart = new THREE.Vector3();
  const at = new THREE.Matrix4();
  let first = true;
  for (const g of gibs) {
    const m = meshes.get(g.mesh);
    const pair = t.look(g.mesh);
    if (!m || !pair) continue;
    const k = m.skeleton.bones.findIndex((b) => mixamoName(b.name) === g.bone);
    if (k < 0) continue;
    if (first) {
      const h = m.skeleton.bones.find((b) => mixamoName(b.name) === 'Spine1');
      if (h) heart.setFromMatrixPosition(h.matrixWorld);
      first = false;
    }
    at.copy(m.skeleton.bones[k].matrixWorld).multiply(m.skeleton.boneInverses[k]).multiply(m.bindMatrix);
    const piece = new THREE.Mesh(g.shape.geometry);
    piece.userData.pair = pair;
    if (g.flesh) {
      const raw = new THREE.Mesh(g.flesh);
      raw.userData.pair = t.flesh;
      raw.castShadow = true;
      piece.add(raw);
    }
    const away = g.shape.centre.clone().applyMatrix4(at).sub(heart);
    // the trunk is heavy, a forearm is not
    const light = g.bone === 'Hips' || g.bone === 'Spine2' ? 0.45 : g.bone === 'Head' ? 0.8 : 1;
    const vel = away.multiplyScalar(4.2 * light);
    vel.x += (t.dx * (0.5 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.7) * t.force * light;
    vel.z += (t.dz * (0.5 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.7) * t.force * light;
    vel.y = (0.35 + Math.random() * 0.75) * t.force * light;
    const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(17 * light);
    t.field.add(g.shape, piece, at, vel, spin, g.flesh ? t.wet : undefined);
  }
}
