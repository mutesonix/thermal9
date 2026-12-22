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

// ============================================================================
// Walking distance to a goal over a grid of open / blocked cells. Looking a metre or two ahead is not
// enough to get round a car parked across the way (or a pocket between two of them): the body slides to
// the middle of the door and pushes there forever. Every step downhill in this field is a step along a
// real way round, so whoever follows it cannot be trapped by any arrangement of scenery.
// ============================================================================

const SQ2 = Math.SQRT2;
const NB: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQ2],
  [1, -1, SQ2],
  [-1, 1, SQ2],
  [-1, -1, SQ2],
];

export class NavField {
  /** walking distance to the goal in metres (cells hugging scenery count extra); Infinity = no way there */
  readonly dist: Float32Array;
  /** 1 = a body may stand here */
  readonly open: Uint8Array;
  private readonly cost: Float32Array;
  // binary heap of (key, cell); stale entries are skipped when popped
  private heapK: number[] = [];
  private heapC: number[] = [];

  constructor(readonly x0: number, readonly z0: number, readonly w: number, readonly h: number, readonly cell = 0.5) {
    this.dist = new Float32Array(w * h).fill(Infinity);
    this.open = new Uint8Array(w * h);
    this.cost = new Float32Array(w * h).fill(1);
  }

  cellX(i: number) {
    return this.x0 + ((i % this.w) + 0.5) * this.cell;
  }
  cellZ(i: number) {
    return this.z0 + (Math.floor(i / this.w) + 0.5) * this.cell;
  }
  /** cell index at a point, -1 off the grid */
  at(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }

  /** decide which cells are open (called with the cell centre) */
  setOpen(isOpen: (x: number, z: number) => boolean) {
    const { w, h, open, cost } = this;
    for (let i = 0; i < open.length; i++) open[i] = isOpen(this.cellX(i), this.cellZ(i)) ? 1 : 0;
    // keep a little off the bodywork where there is room
    for (let i = 0; i < open.length; i++) {
      const x = i % w;
      const z = (i - x) / w;
      cost[i] = 1;
      for (const [dx, dz] of NB) {
        if (x + dx < 0 || z + dz < 0 || x + dx >= w || z + dz >= h || !open[i + dz * w + dx]) {
          cost[i] = 1.6;
          break;
        }
      }
    }
  }

  private push(k: number, c: number) {
    const K = this.heapK;
    const C = this.heapC;
    let i = K.length;
    K.push(k);
    C.push(c);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= k) break;
      K[i] = K[p];
      C[i] = C[p];
      i = p;
    }
    K[i] = k;
    C[i] = c;
  }
  private pop() {
    const K = this.heapK;
    const C = this.heapC;
    const top = C[0];
    const k = K.pop()!;
    const c = C.pop()!;
    const n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let m = i * 2 + 1;
        if (m >= n) break;
        if (m + 1 < n && K[m + 1] < K[m]) m++;
        if (K[m] >= k) break;
        K[i] = K[m];
        C[i] = C[m];
        i = m;
      }
      K[i] = k;
      C[i] = c;
    }
    return top;
  }

  /**
   * Fill `dist` outward from the goal cells. `allowed` limits which open cells may be entered; with
   * `keep`, distances already found stay and the fill carries on from all of them.
   */
  solve(goals: Iterable<number>, allowed?: (cell: number) => boolean, keep = false) {
    const { w, h, dist, open, cost, cell } = this;
    if (!keep) dist.fill(Infinity);
    for (const g of goals) {
      if (g < 0) continue;
      if (!keep) dist[g] = 0;
      this.push(dist[g], g);
    }
    while (this.heapK.length) {
      const k = this.heapK[0];
      const c = this.pop();
      if (k > dist[c]) continue;
      const x = c % w;
      const z = (c - x) / w;
      for (const [dx, dz, len] of NB) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        const n = nz * w + nx;
        if (!open[n] || (allowed && !allowed(n))) continue;
        // never cut a corner diagonally
        if (dx && dz && (!open[c + dx] || !open[c + dz * w])) continue;
        const nd = dist[c] + len * cell * cost[n];
        if (nd < dist[n] - 1e-4) {
          dist[n] = nd;
          this.push(dist[n], n);
        }
      }
    }
  }

  /** nearest cell to a point that has a way to the goal (bodies can be nudged onto a blocked cell), -1 = none close */
  nearest(x: number, z: number, reach = 3) {
    const c = this.at(x, z);
    if (c >= 0 && this.dist[c] < Infinity) return c;
    const cx = Math.floor((x - this.x0) / this.cell);
    const cz = Math.floor((z - this.z0) / this.cell);
    let best = -1;
    let bd = Infinity;
    for (let j = Math.max(0, cz - reach); j <= Math.min(this.h - 1, cz + reach); j++)
      for (let i = Math.max(0, cx - reach); i <= Math.min(this.w - 1, cx + reach); i++) {
        const n = j * this.w + i;
        if (this.dist[n] === Infinity) continue;
        const d = (this.cellX(n) - x) ** 2 + (this.cellZ(n) - z) ** 2;
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
    return best;
  }

  /** walking distance from a point (Infinity = no way) */
  distAt(x: number, z: number) {
    const c = this.nearest(x, z);
    return c < 0 ? Infinity : this.dist[c];
  }

  /** a straight walk between two points stays on open cells */
  clearLine(x: number, z: number, x2: number, z2: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x, z2 - z) / (this.cell * 0.5)));
    for (let s = 1; s <= steps; s++) {
      const c = this.at(x + ((x2 - x) * s) / steps, z + ((z2 - z) * s) / steps);
      if (c < 0 || !this.open[c]) return false;
    }
    return true;
  }

  /**
   * Unit heading along the way to the goal, or null when there is none. Aims at the furthest of the next
   * `look` cells on the way that can be walked to in a straight line, so the path reads as an arc.
   */
  heading(x: number, z: number, look = 6): [number, number] | null {
    let c = this.nearest(x, z, 6);
    if (c < 0) return null;
    let ax = this.cellX(c);
    let az = this.cellZ(c);
    // off the open cells: step back onto them first
    const onGrid = c === this.at(x, z);
    for (let s = 0; onGrid && s < look; s++) {
      let best = c;
      const cx = c % this.w;
      const cz = (c - cx) / this.w;
      for (const [dx, dz] of NB) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= this.w || nz >= this.h) continue;
        const n = c + dz * this.w + dx;
        if (this.dist[n] >= this.dist[best]) continue;
        if (dx && dz && (!this.open[c + dx] || !this.open[c + dz * this.w])) continue;
        best = n;
      }
      if (best === c) break;
      c = best;
      if (s > 0 && !this.clearLine(x, z, this.cellX(c), this.cellZ(c))) break;
      ax = this.cellX(c);
      az = this.cellZ(c);
    }
    const d = Math.hypot(ax - x, az - z);
    return d < 1e-3 ? null : [(ax - x) / d, (az - z) / d];
  }
}
