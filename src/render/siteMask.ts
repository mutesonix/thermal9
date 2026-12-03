import * as THREE from 'three';

// ============================================================================
// SITE MASK — a 1 m occupancy grid of the map's ground plane.
// Roads, sidewalks and the kill-zone are stamped first; buildings stamp their
// footprints; scatterers (forest, grass, props) only use free cells. This is what
// keeps buildings off pathways and trees/grass out of walls and roads.
// ============================================================================
/**
 * Free: open ground · Verge: shoulders/medians (vegetation ok, no buildings) ·
 * Path: road, sidewalk, crossing, kill-zone lanes, FOB yard (keep clear) · Building: footprint
 */
export const Cell = { Free: 0, Verge: 1, Path: 2, Building: 3 } as const;
export type Cell = (typeof Cell)[keyof typeof Cell];

export class SiteMask {
  readonly x0 = -170;
  readonly z0 = -240;
  readonly w = 340;
  readonly h = 320;
  readonly cell = 1;
  readonly data: Uint8Array;

  constructor() {
    this.data = new Uint8Array(this.w * this.h);
  }

  private idx(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }

  get(x: number, z: number): Cell {
    const k = this.idx(x, z);
    return k < 0 ? Cell.Free : (this.data[k] as Cell);
  }

  isFree(x: number, z: number) {
    return this.get(x, z) === Cell.Free;
  }

  /** Vegetation may grow here (open ground or verges, never on paths or inside buildings) */
  isPlantable(x: number, z: number) {
    return this.get(x, z) <= Cell.Verge;
  }

  /** Axis-aligned world rectangle */
  markBox(xa: number, xb: number, za: number, zb: number, v: Cell) {
    for (let z = Math.min(za, zb); z <= Math.max(za, zb); z += this.cell) {
      for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x += this.cell) {
        const k = this.idx(x, z);
        if (k >= 0 && this.data[k] < v) this.data[k] = v;
      }
    }
  }

  /** Iterate cells covered by a rotated rectangle (centre, half extents along local X/Z, yaw) */
  private forRect(cx: number, cz: number, hx: number, hz: number, yaw: number, fn: (k: number) => boolean | void) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const r = Math.hypot(hx, hz);
    for (let z = cz - r; z <= cz + r; z += this.cell) {
      for (let x = cx - r; x <= cx + r; x += this.cell) {
        const dx = x - cx, dz = z - cz;
        // world -> local (inverse yaw)
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        if (Math.abs(lx) > hx || Math.abs(lz) > hz) continue;
        const k = this.idx(x, z);
        if (k < 0) continue;
        if (fn(k) === false) return false;
      }
    }
    return true;
  }

  rectFree(cx: number, cz: number, hx: number, hz: number, yaw: number) {
    return this.forRect(cx, cz, hx, hz, yaw, (k) => this.data[k] === Cell.Free) !== false;
  }

  markRect(cx: number, cz: number, hx: number, hz: number, yaw: number, v: Cell) {
    this.forRect(cx, cz, hx, hz, yaw, (k) => {
      if (this.data[k] < v) this.data[k] = v;
    });
  }

  /** Stamp every triangle of a (flat) mesh in world space */
  markMesh(mesh: THREE.Mesh, v: Cell) {
    mesh.updateWorldMatrix(true, false);
    const geo = mesh.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const index = geo.index;
    const tri = index ? index.count / 3 : pos.count / 3;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < tri; t++) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(mesh.matrixWorld);
      const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
      const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
      const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(d) < 1e-6) continue;
      for (let z = Math.floor(minZ); z <= maxZ; z += this.cell) {
        for (let x = Math.floor(minX); x <= maxX; x += this.cell) {
          const px = x + 0.5, pz = z + 0.5;
          const l1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / d;
          const l2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / d;
          const l3 = 1 - l1 - l2;
          if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
          const k = this.idx(px, pz);
          if (k >= 0 && this.data[k] < v) this.data[k] = v;
        }
      }
    }
  }
}
