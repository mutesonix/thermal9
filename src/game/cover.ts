// ============================================================================
// The FOB map's cover: what stands between the wall and the horde that no round goes through (containers, lorries,
// crane legs, houses). The renderer cuts the scenery that is really drawn at two heights (render/coverScan.ts), so
// anything a district gets later stops rounds without being listed anywhere.
// ============================================================================

/** the line of fire: rounds leave the muzzle at 1.48 m and sink a little on the way */
export const FIRE_Y = 1.4;
/** scenery that also reaches this height hides a standing body; lower things (cars, crates) are shot over */
export const HIDE_Y = 1.9;
/** anything narrower than this (posts, poles, tree trunks) does not count (m) */
const MIN_SIZE = 1;

export class CoverGrid {
  readonly cell = 0.25;
  readonly x0 = -62;
  readonly z0 = -145;
  readonly w = 496; // 124 m
  readonly h = 564; // 141 m, up to the wire at z = -4
  private readonly low = new Uint8Array(this.w * this.h);
  private readonly high = new Uint8Array(this.w * this.h);
  private readonly solid = new Uint8Array(this.w * this.h);
  /** nothing solid = nothing to test */
  active = false;

  clear() {
    this.low.fill(0);
    this.high.fill(0);
    this.solid.fill(0);
    this.active = false;
  }

  /** the outline of something at the height of the line of fire, or (`high`) at head height */
  mark(high: boolean, ax: number, az: number, bx: number, bz: number) {
    const to = high ? this.high : this.low;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (this.cell * 0.15)));
    for (let k = 0; k <= n; k++) {
      const c = this.at(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      if (c >= 0) to[c] = 1;
    }
  }

  /** after all the outlines are marked */
  finish() {
    const { w, h, low, high, solid } = this;
    const R = 2; // a cab leans back between the two heights
    for (let i = 0; i < solid.length; i++) {
      if (!low[i]) continue;
      const x = i % w;
      const z = (i - x) / w;
      for (let dz = -R; dz <= R && !solid[i]; dz++)
        for (let dx = -R; dx <= R; dx++) {
          if (x + dx < 0 || z + dz < 0 || x + dx >= w || z + dz >= h || !high[i + dz * w + dx]) continue;
          solid[i] = 1;
          break;
        }
    }
    // drop what is too thin to stand behind
    const seen = new Uint8Array(solid.length);
    const part: number[] = [];
    for (let i = 0; i < solid.length; i++) {
      if (!solid[i] || seen[i]) continue;
      part.length = 0;
      part.push(i);
      seen[i] = 1;
      let [x0, x1, z0, z1] = [w, 0, h, 0];
      for (let k = 0; k < part.length; k++) {
        const x = part[k] % w;
        const z = (part[k] - x) / w;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            if (x + dx < 0 || z + dz < 0 || x + dx >= w || z + dz >= h) continue;
            const n = part[k] + dz * w + dx;
            if (!solid[n] || seen[n]) continue;
            seen[n] = 1;
            part.push(n);
          }
      }
      if (Math.max(x1 - x0, z1 - z0) * this.cell < MIN_SIZE) for (const c of part) solid[c] = 0;
      else this.active = true;
    }
  }

  blocked(x: number, z: number) {
    const c = this.at(x, z);
    return c >= 0 && this.solid[c] === 1;
  }

  /** where along (ax,az)-(bx,bz) cover first stops the line (0..1), or null. Walks every cell the line crosses. */
  hit(ax: number, az: number, bx: number, bz: number): number | null {
    if (!this.active) return null;
    const { cell, w, h, solid } = this;
    const px = (ax - this.x0) / cell;
    const pz = (az - this.z0) / cell;
    const dx = (bx - ax) / cell;
    const dz = (bz - az) / cell;
    let i = Math.floor(px);
    let j = Math.floor(pz);
    const si = dx > 0 ? 1 : -1;
    const sj = dz > 0 ? 1 : -1;
    const stepX = dx ? Math.abs(1 / dx) : Infinity;
    const stepZ = dz ? Math.abs(1 / dz) : Infinity;
    let tx = dx ? (dx > 0 ? i + 1 - px : px - i) * stepX : Infinity;
    let tz = dz ? (dz > 0 ? j + 1 - pz : pz - j) * stepZ : Infinity;
    let t = 0;
    while (t <= 1) {
      if (i >= 0 && j >= 0 && i < w && j < h && solid[j * w + i]) return t;
      if (tx < tz) {
        t = tx;
        tx += stepX;
        i += si;
      } else {
        t = tz;
        tz += stepZ;
        j += sj;
      }
    }
    return null;
  }

  private at(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
}
