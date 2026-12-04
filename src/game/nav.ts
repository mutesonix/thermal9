// ============================================================================
// Round 28 (Tawan): ground navigation for the horde on the main map.
// The renderer bakes the real scenery (wrecks, props, lamp posts, buildings, walls) into a 0.5 m
// blocked grid once the GLB world has loaded, plus the side alleys between the buildings where the
// horde pours in from. The engine steers infected around blocked cells, so they flow around cars
// instead of walking through them. Without the GLB world the grid stays empty and nothing changes.
// ============================================================================

/** a side alley between buildings that opens onto the avenue */
export interface Alley {
  /** -1 = west flank, +1 = east flank */
  side: -1 | 1;
  /** alley centreline */
  z: number;
  /** clear half width of the alley (m) */
  halfW: number;
  /** |x| far up the alley where contacts appear (out of the camera's view) */
  outerX: number;
}

export class NavGrid {
  readonly cell = 0.5;
  readonly x0 = -80;
  readonly z0 = -185;
  readonly w = 320; // 160 m
  readonly h = 380; // 190 m
  readonly data = new Uint8Array(320 * 380);
  /** anything stamped at all (no GLB world -> no steering cost) */
  active = false;

  clear() {
    this.data.fill(0);
    this.active = false;
  }

  blocked(x: number, z: number) {
    if (!this.active) return false;
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return false;
    return this.data[j * this.w + i] === 1;
  }

  /**
   * stamp a rectangle footprint given as its corners in order [min,min, max,min, max,max, min,max]
   * of the object's local box (any rotation), grown by `inflate` metres on every side
   */
  stampQuad(q: ArrayLike<number>, inflate: number) {
    let ux = q[2] - q[0], uz = q[3] - q[1];
    let wx = q[6] - q[0], wz = q[7] - q[1];
    const ul = Math.hypot(ux, uz) || 1, wl = Math.hypot(wx, wz) || 1;
    ux /= ul; uz /= ul; wx /= wl; wz /= wl;
    const su = [-1, 1, 1, -1], sw = [-1, -1, 1, 1];
    const p: number[] = [];
    for (let k = 0; k < 4; k++) {
      p.push(q[k * 2] + (su[k] * ux + sw[k] * wx) * inflate, q[k * 2 + 1] + (su[k] * uz + sw[k] * wz) * inflate);
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let k = 0; k < 4; k++) {
      minX = Math.min(minX, p[k * 2]);
      maxX = Math.max(maxX, p[k * 2]);
      minZ = Math.min(minZ, p[k * 2 + 1]);
      maxZ = Math.max(maxZ, p[k * 2 + 1]);
    }
    // winding sign so the edge test works either way round
    let area = 0;
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      area += p[k * 2] * p[n * 2 + 1] - p[n * 2] * p[k * 2 + 1];
    }
    const sgn = area >= 0 ? 1 : -1;
    for (let z = Math.floor((minZ - this.z0) / this.cell); z <= Math.floor((maxZ - this.z0) / this.cell); z++) {
      if (z < 0 || z >= this.h) continue;
      const pz = this.z0 + (z + 0.5) * this.cell;
      for (let x = Math.floor((minX - this.x0) / this.cell); x <= Math.floor((maxX - this.x0) / this.cell); x++) {
        if (x < 0 || x >= this.w) continue;
        const px = this.x0 + (x + 0.5) * this.cell;
        let inside = true;
        for (let k = 0; k < 4 && inside; k++) {
          const n = (k + 1) % 4;
          const ex = p[n * 2] - p[k * 2];
          const ez = p[n * 2 + 1] - p[k * 2 + 1];
          if (sgn * (ex * (pz - p[k * 2 + 1]) - ez * (px - p[k * 2])) < 0) inside = false;
        }
        if (inside) this.data[z * this.w + x] = 1;
      }
    }
    this.active = true;
  }

  /** a short segment from (x,z) to (x2,z2) touches no blocked cell */
  clearLine(x: number, z: number, x2: number, z2: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x, z2 - z) / (this.cell * 0.8)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      if (this.blocked(x + (x2 - x) * t, z + (z2 - z) * t)) return false;
    }
    return true;
  }
}
