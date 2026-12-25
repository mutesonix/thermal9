// THAI SIGNS (Tawan's texture sheets, 2026-12-25): hoardings, shop signs, names of buildings, pylons and cloth banners,
// modelled in Blender from those pictures (tools/village/signs_atlas.py, signs.py). putBuilding() hangs them on every
// shophouse, office block and factory it builds, so any map that is built from the district kit gets them; streets add
// their own with Stage.put('sg_...'). All made-up names: no sign may carry a real brand.
import type { Building, Stage, Style } from './districtKit';

const pics = (kind: string, names: string) => names.split(' ').map((n) => `sg_${kind}${n}`);
/** on legs, for a roof, or 6 m up on a `sg_mast` */
export const HOARDINGS = pics('bb_', 'thaitea siamnet noodles sky siamtea cola net5g metro smart5g skyville thanakit');
/** over a shop's door */
const SHOPS = pics('', 'gold kitchen maethong dental pharmacy massage cafe goldshop yaowarat');
/** stick out over the pavement, read from both sides */
const BLADES = pics('p_', 'dental law tutor gold law2 tutor2');
/** a building's name on its front (not sg_krungsiam: green with a leaf, too close to a real bank) */
const NAMES = pics('', 'terrace center commerce metropol hotel cinema pratunam roongruang avenue ratchada');
const OFFICES = pics('', 'metropol ratchada plaza galleria grand commerce center roongruang');
const FACTORIES = pics('', 'maethong roongruang commerce kitchen');
/** solid letters along the edge of a flat roof */
const LETTERS = pics('l_', 'tower plaza city metro');

/** its own dice, from where the thing stands: signs change nothing else about a map */
export function signDice(x: number, z: number) {
  let a = (Math.imul(Math.round(x * 10) + 7919, 73856093) ^ Math.imul(Math.round(z * 10) - 104729, 19349663)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** no two alike side by side: walks through a list from a random place */
const deal = (r: () => number, list: string[]) => {
  let i = Math.floor(r() * list.length);
  return () => list[i++ % list.length];
};

export const hoarding = (x: number, z: number) => HOARDINGS[Math.floor(signDice(x, z)() * HOARDINGS.length)];

/** warm enough to read against the wall, cooler than anybody walking under it */
const LIT = 0.3;
const DEAD = 0.24;

export function signBuilding(S: Stage, b: Building, style: Style, flat: boolean) {
  if (style === 'hospital' || style === 'bunker' || !S.piece('sg_gold')) return;
  const r = signDice(b.x, b.z);
  const yaw = b.yaw ?? 0;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (lx: number, lz: number) => ({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c });
  const shop = deal(r, SHOPS);
  const blade = deal(r, BLADES);
  const name = deal(r, style === 'office' ? OFFICES : style === 'warehouse' ? FACTORIES : NAMES);
  const floors = Math.max(1, Math.round(b.h / 3));
  const storey = b.h / floors;
  const sides = [
    { bit: 1, dx: 1, dz: 0, len: b.d, off: b.w / 2 },
    { bit: 4, dx: 0, dz: 1, len: b.w, off: b.d / 2 },
    { bit: 2, dx: -1, dz: 0, len: b.d, off: b.w / 2 },
    { bit: 8, dx: 0, dz: -1, len: b.w, off: b.d / 2 },
  ].filter((q) => b.faces & q.bit);
  /** `u` along the wall, `out` from it */
  const hang = (piece: string, q: (typeof sides)[number], u: number, y: number, out: number, scale: number, temp = r() < 0.7 ? LIT : DEAD) => {
    const p = at(q.dx * (q.off + out) + q.dz * u, q.dz * (q.off + out) - q.dx * u);
    S.put(piece, p.x, p.z, Math.atan2(q.dx, q.dz) + yaw, { y, scale, temp });
  };

  // the building's name: high on its widest wall that is seen; on an office block sometimes along the roof instead
  const big = sides.slice().sort((p, q) => q.len - p.len)[0];
  let named: typeof big | null = null;
  if (big && big.len >= 9 && r() < (style === 'office' ? 0.9 : style === 'warehouse' ? 0.6 : 0.4)) {
    if (style === 'office' && flat && b.h >= 9 && r() < 0.45) {
      const piece = LETTERS[Math.floor(r() * LETTERS.length)];
      const w = S.piece(piece)!.size.x;
      hang(piece, big, 0, b.h + 0.1, -0.75, Math.min(1, (big.len - 0.6) / w), 0.3);
    } else if (floors > 1) {
      const piece = name();
      const { x: w, y: h } = S.piece(piece)!.size;
      const k = Math.min(1.5, (big.len * (style === 'shop' ? 0.62 : 0.72)) / w, (storey * 1.1) / h);
      named = big;
      // low enough for the drone, which looks at the foot of a tall block
      hang(piece, big, 0, Math.min(b.h - h * k - 0.15, storey * 1.75), 0.75, k);
    }
  }
  if (style === 'warehouse') return;
  for (const q of sides) {
    const n = Math.max(1, Math.round(q.len / 4));
    const unit = q.len / n;
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * unit;
      const clear = floors > 1 && !(q === named && Math.abs(u) < q.len * 0.36 + unit / 2);
      if (clear && r() < (style === 'shop' ? 0.62 : 0.3)) {
        const piece = shop();
        hang(piece, q, u, storey * 1.08, 0.8, Math.min(1.05, (unit - 0.25) / S.piece(piece)!.size.x));
      }
      // one under the other up the party wall, as they grow over the years
      if (clear && i && r() < (style === 'shop' ? 0.36 : 0.15)) for (let k = 0, y = storey * 1.55; k < (floors > 2 && r() < 0.5 ? 2 : 1); k++, y += 1.45) hang(blade(), q, u - unit / 2, y, 0, 1);
    }
  }
}
