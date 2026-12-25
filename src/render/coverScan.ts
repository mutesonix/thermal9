// Cuts the drawn scenery of the FOB map at the height of the line of fire and at head height, for the engine's cover
// grid (game/cover.ts). Outlines of models that stand upright are kept, so a district is scanned in one go.
import * as THREE from 'three';
import { FIRE_Y, HIDE_Y, type CoverGrid } from '../game/cover';

const cuts = new WeakMap<THREE.BufferGeometry, Map<number, Float32Array>>();

/** where the triangles of a geometry cross a level: x, z, x, z per triangle */
function cut(geo: THREE.BufferGeometry, y: number, m?: THREE.Matrix4): Float32Array {
  const pos = geo.getAttribute('position');
  const idx = geo.index;
  const n = idx ? idx.count : pos.count;
  const out: number[] = [];
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i + 2 < n; i += 3) {
    let above = 0;
    for (let k = 0; k < 3; k++) {
      v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k);
      if (m) v[k].applyMatrix4(m);
      if (v[k].y > y) above++;
    }
    if (above === 0 || above === 3) continue;
    for (let k = 0; k < 3; k++) {
      const [a, b] = [v[k], v[(k + 1) % 3]];
      if (a.y > y === b.y > y) continue;
      const t = (y - a.y) / (b.y - a.y);
      out.push(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    }
  }
  return new Float32Array(out);
}

function scan(grid: CoverGrid, geo: THREE.BufferGeometry, m: THREE.Matrix4) {
  const e = m.elements;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const box = new THREE.Box3().copy(geo.boundingBox!).applyMatrix4(m);
  if (box.min.y > HIDE_Y || box.max.y < FIRE_Y || box.max.z < grid.z0 || box.min.x > grid.x0 + grid.w * grid.cell || box.max.x < grid.x0 || box.min.z > grid.z0 + grid.h * grid.cell) return;
  const upright = e[5] > 0 && Math.abs(e[1]) + Math.abs(e[9]) + Math.abs(e[4]) + Math.abs(e[6]) < 1e-4;
  for (const y of [FIRE_Y, HIDE_Y]) {
    if (box.min.y > y || box.max.y < y) continue;
    let s: Float32Array;
    if (upright) {
      const level = Math.round(((y - e[13]) / e[5]) * 100) / 100;
      const kept = cuts.get(geo) ?? new Map<number, Float32Array>();
      cuts.set(geo, kept);
      s = kept.get(level) ?? cut(geo, level);
      kept.set(level, s);
      for (let i = 0; i < s.length; i += 4)
        grid.mark(y === HIDE_Y, e[0] * s[i] + e[8] * s[i + 1] + e[12], e[2] * s[i] + e[10] * s[i + 1] + e[14], e[0] * s[i + 2] + e[8] * s[i + 3] + e[12], e[2] * s[i + 2] + e[10] * s[i + 3] + e[14]);
    } else {
      s = cut(geo, y, m);
      for (let i = 0; i < s.length; i += 4) grid.mark(y === HIDE_Y, s[i], s[i + 1], s[i + 2], s[i + 3]);
    }
  }
}

/** everything visible under these objects, except what is marked `userData.seeThrough` (wire mesh, leaves, canvas) */
export function scanCover(grid: CoverGrid, tops: Iterable<THREE.Object3D>) {
  grid.clear();
  const m = new THREE.Matrix4();
  for (const top of tops)
    top.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.seeThrough) return;
      const inst = mesh as THREE.InstancedMesh;
      if (!inst.isInstancedMesh) return scan(grid, mesh.geometry, mesh.matrixWorld);
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m);
        scan(grid, mesh.geometry, m.premultiply(inst.matrixWorld));
      }
    });
  grid.finish();
}
