import type { AttachmentTier } from '../config/balance';
import { buildArena, clampToWalk, pointAlong, rng, routeLength, type ArenaLayout, type Block } from './arena';
import type { FuelDrum } from './districts';
import { SIDE_OP_ARENA, sideOpThreat, type SideOpId } from './sideops';

// ============================================================================
// SEARCHING THE ALLEY (Tawan, 2026-12-27: stop where something is found, and choose whether to go through it)
//
//  • The team halts at each find once nobody is close, and the fight waits for the player's answer:
//    who opens it, or walk on.
//  • Opening takes a few seconds. The opener does not shoot; the others cover.
//  • It can go wrong: an alarm or a loud shutter calls a pack, somebody infected sits in the cupboard,
//    a crate of the army's is always watched.
//  • Every search makes noise. Noise makes the next one riskier, and what it finds better.
//
// Pure rules, no engine state.
// ============================================================================

export type FindKind = 'car' | 'cupboard' | 'shop' | 'crate' | 'box' | 'stairs';

export interface FindDef {
  th: string;
  /** what may be in it, for the panel */
  may: string;
  /** what may go wrong */
  danger: string;
  /** seconds with the hands in it */
  secs: number;
  /** chance that it goes wrong, before any noise */
  risk: number;
  /** how much louder the alley is afterwards */
  noise: number;
  /** the mission depends on it: it can't be left */
  must?: boolean;
}

export const FINDS: Record<FindKind, FindDef> = {
  car: { th: 'รถที่จอดทิ้งไว้', may: 'Salvage และแม็กกระสุน', danger: 'สัญญาณกันขโมยอาจดังเรียกฝูง', secs: 4, risk: 0.25, noise: 1 },
  cupboard: { th: 'ตู้ในบ้าน', may: 'ชุดปฐมพยาบาลหรือ Salvage', danger: 'อาจมีผู้ติดเชื้ออยู่ข้างใน คนเปิดเจ็บ', secs: 3.5, risk: 0.3, noise: 0.5 },
  shop: { th: 'ร้านที่ปิดเหล็กม้วน', may: 'Parts และบางครั้งมีของแต่ง', danger: 'งัดนานและเสียงดัง ฝูงอาจตามมา', secs: 7, risk: 0.4, noise: 1.5 },
  crate: { th: 'ลังของทหาร', may: 'ของแต่งดีๆ หรือกระสุนชุดใหญ่', danger: 'มีฝูงเฝ้าอยู่ เปิดแล้วมาแน่', secs: 5, risk: 1, noise: 1 },
  box: { th: 'ตู้สินค้า', may: 'Salvage และ Parts', danger: 'ประตูตู้ดังลั่น ฝูงอาจตามมา', secs: 5, risk: 0.45, noise: 1 },
  stairs: { th: 'บันไดขึ้นดาดฟ้า', may: 'ปืนของพลซุ่มยิงอยู่ข้างบน', danger: 'คนที่เหลือต้องคุมทางเข้าไว้จนกว่าเขาจะลงมา', secs: 0, risk: 0, noise: 0, must: true },
};
/** what a container's papers say is in it */
export const PAPERS = { medical: 'เครื่องมือแพทย์', cargo: 'อะไหล่เครื่องจักร' } as const;

export const SEARCH_RULES = {
  /** metres of alley the team works through, and how many finds lie along it */
  LENGTH: 95,
  SPOTS: 4,
  /** จ่าศักดิ์'s street is shorter and ends at his door, which the team holds for this long */
  HOME_LENGTH: 66,
  HOME_SPOTS: 2,
  HOME_HOLD: 40,
  /** nobody opens anything with an infected this close (m), but the team does not wait longer than this (s) */
  CLEAR: 13,
  CLEAR_WAIT: 14,
  /** what the infected in the cupboard does to whoever opens it */
  BITE: 25,
  /** added to the chance of trouble per point of noise */
  NOISE_RISK: 0.07,
  /** share of the finds kept when the team pulls out early */
  WITHDRAW_KEEP: 0.5,
} as const;

export interface SearchSpot {
  kind: FindKind;
  along: number;
  /** the thing itself, against the wall, and where the opener stands */
  x: number;
  z: number;
  stand: { x: number; z: number };
  state: 'waiting' | 'done' | 'skipped';
  /** containers: what the papers say, and whether the gun is in this one (the player is not told) */
  note?: keyof typeof PAPERS;
  gun?: boolean;
}

export interface Found {
  salvage: number;
  parts: number;
  mags: number;
  medkits: number;
}
export const nothingFound = (): Found => ({ salvage: 0, parts: 0, mags: 0, medkits: 0 });

export interface SearchState {
  spots: SearchSpot[];
  /** the find the team is at, or walks to next (spots.length = none left) */
  at: number;
  stage: 'walk' | 'clear' | 'ask' | 'open' | 'hold';
  /** seconds in this stage, and with the hands in the find */
  timer: number;
  work: number;
  opener: number | null;
  noise: number;
  found: Found;
  /** metres to the end of the job, and the seconds left to hold there */
  end: number;
  hold: number | null;
  /** the thing at the end of the way, and where the team holds when that is not on the route */
  goal?: { x: number; z: number };
  post?: { x: number; z: number; tx: number; tz: number };
  /** containers: the gun is in the bags */
  gun?: boolean;
  /** what the last find brought, for the HUD */
  last: { seq: number; text: string; bad: boolean } | null;
}

/** trouble in 0..1 */
export const troubleChance = (kind: FindKind, noise: number) => Math.min(1, FINDS[kind].risk + (kind === 'crate' || FINDS[kind].must ? 0 : noise * SEARCH_RULES.NOISE_RISK));
export function riskLabel(kind: FindKind, noise: number): { th: string; level: 1 | 2 | 3 } {
  const p = troubleChance(kind, noise);
  return p < 0.35 ? { th: 'ต่ำ', level: 1 } : p < 0.55 ? { th: 'กลาง', level: 2 } : { th: 'สูง', level: 3 };
}

const CLUTTER = new Set<Block['kind']>(['dumpster', 'crate', 'barrel', 'rubble', 'car']);

/** what a search consists of: metres to its end, what lies on the way, and how long the team holds there */
interface Plan {
  length: number;
  finds: FindKind[];
  /** the last find always comes last */
  prize?: FindKind;
  hold?: number;
}
const PLAN: Partial<Record<SideOpId, Plan>> = {
  salvage: { length: SEARCH_RULES.LENGTH, finds: ['car', 'cupboard', 'shop', 'cupboard'], prize: 'crate' },
  scavenge: { length: SEARCH_RULES.LENGTH, finds: ['car', 'cupboard', 'shop', 'cupboard'], prize: 'crate' },
  home: { length: SEARCH_RULES.HOME_LENGTH, finds: ['car', 'cupboard'], hold: SEARCH_RULES.HOME_HOLD },
  // a lane of houses, most of the way with something to open
  vet: { length: 80, finds: ['cupboard', 'cupboard', 'car', 'shop'], hold: 20 },
  // a short way in, a long time at the truck
  riot: { length: 36, finds: ['car'], hold: 66 },
  dock: { length: 108, finds: ['box', 'box', 'box', 'box', 'box'] },
  roof: { length: 72, finds: ['car', 'shop'], prize: 'stairs', hold: 35 },
  ward: { length: 0, finds: [], hold: 45 },
};
/** crates on the riot police's truck: one comes down every hold / 3 seconds */
export const TRUCK_CRATES = 3;
export const opHold = (id: SideOpId) => PLAN[id]?.hold ?? 0;
/** metres of its route the team works through */
export const opLength = (id: SideOpId, routeLen: number) => Math.min(routeLen, PLAN[id]?.length || routeLen);

/** what the end of the way is called: over it on the picture, on the way there, and while it is held */
export const GOAL: Partial<Record<SideOpId, { mark: string; way: string; hold: string }>> = {
  home: { mark: 'บ้านจ่าศักดิ์', way: 'ระยะถึงบ้านจ่า', hold: 'คุมหน้าบ้านไว้' },
  vet: { mark: 'บ้านทหารผ่านศึก', way: 'ระยะถึงบ้าน', hold: 'คุมหน้าบ้านไว้' },
  riot: { mark: 'รถปราบจลาจล', way: 'ระยะถึงรถ', hold: 'กำลังขนลังลง' },
  dock: { mark: '', way: 'ระยะถึงทางออก', hold: '' },
  roof: { mark: 'ตึกสำนักข่าว', way: 'ระยะถึงตึกสำนักข่าว', hold: 'คุมทางเข้าตึก' },
  ward: { mark: 'ประตูชั้นใต้ดิน', way: 'ระยะถึงประตู', hold: 'คุมประตูไว้' },
};

/** the map an op is fought on. The basement door's compound gets a way through it, from the street to the door */
export function opArena(id: SideOpId, seed: number): ArenaLayout {
  const L = buildArena(SIDE_OP_ARENA[id], seed);
  if (id !== 'ward') return L;
  const { x, z } = L.route[0]; // the middle of the yard, 6 m on this side of it
  const mid = z - 6;
  // the shed over the stairs stands at the far left, the container that was there on the near side
  for (const b of L.blocks) {
    if (b.kind === 'shed') b.z = mid - 14;
    else if (b.kind === 'container' && Math.abs(b.x - (x - 9)) < 0.1) b.z = mid + 9;
  }
  L.route = [{ x, z: mid + 36 }, { x, z: mid - 6 }, { x: x - 5.5, z: mid - 14 }];
  L.routeLen = routeLength(L.route);
  const clear = Array.from({ length: Math.ceil(L.routeLen) }, (_, i) => pointAlong(L.route, i));
  L.blocks = L.blocks.filter((b) => !(CLUTTER.has(b.kind) && (clear.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 3) || Math.hypot(b.x - (x - 12), b.z - (mid - 14)) < 6)));
  // the way they come at the door: from everywhere but the street behind the team, until it is through the yard
  for (const s of L.spawns) s.along = s.z > mid + 30 ? 0 : L.routeLen + 6;
  return L;
}

/** fuel drums on the chemical yard: six round the team, where the packs come through and none close enough to hurt it */
export function yardDrums(L: ArenaLayout): FuelDrum[] {
  const R = rng(L.seed ^ 0x2f6e2b1);
  const team = L.route[0];
  const at: { x: number; z: number }[] = [];
  for (let t = 0; t < 200 && at.length < 6; t++) {
    const a = R.range(0, Math.PI * 2);
    const d = R.range(9.5, 15);
    const p = { x: team.x + Math.sin(a) * d, z: team.z + Math.cos(a) * d };
    const on = clampToWalk(L.walk, p.x, p.z, 1.2);
    if (Math.hypot(on.x - p.x, on.z - p.z) > 0.01 || at.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (t < 100 ? 7.5 : 5))) continue;
    at.push(p);
  }
  for (const p of at) L.blocks = L.blocks.filter((b) => !((CLUTTER.has(b.kind) || b.kind === 'planter') && Math.hypot(b.x - p.x, b.z - p.z) < 3.4));
  return at.map((p, i) => ({ id: i + 1, ...p, yaw: R.range(0, Math.PI * 2), fuse: null }));
}

const STREET_CLUTTER = new Set<Block['kind']>(['planter', 'cone', 'jersey', 'barrier', 'bollard']);
/** a place against the houses of a street, whichever way it runs, clear of the junctions */
function streetSpot(arena: ArenaLayout, kind: FindKind, alongs: number[], R: ReturnType<typeof rng>): SearchSpot {
  const r = kind === 'box' ? 1.5 : 0.9;
  const on = (x: number, z: number) => {
    const p = clampToWalk(arena.walk, x, z, r);
    return Math.hypot(p.x - x, p.z - z) < 0.01;
  };
  let best: SearchSpot | null = null;
  let room = Infinity;
  for (const along of alongs) {
    const mid = pointAlong(arena.route, along);
    const a = pointAlong(arena.route, along - 1);
    const len = Math.hypot(mid.x - a.x, mid.z - a.z) || 1;
    const [tx, tz] = [(mid.x - a.x) / len, (mid.z - a.z) / len];
    for (const side of R.chance(0.5) ? [-1, 1] : [1, -1]) {
      const [nx, nz] = [-tz * side, tx * side];
      // how far it is to the wall here and at both ends of the thing: at a junction there is none
      const reach = (o: number) => {
        let d = 2;
        while (d < 14 && on(mid.x + tx * o + nx * (d + 0.25), mid.z + tz * o + nz * (d + 0.25))) d += 0.25;
        return d;
      };
      const d = reach(0);
      const ends = [reach(-4), reach(4)];
      const score = (d > 11 ? 40 : 0) + ends.reduce((n, e) => n + Math.abs(e - d) * 3, 0) + Math.abs(d - 7.5);
      if (score >= room) continue;
      room = score;
      const [x, z] = [mid.x + nx * Math.min(d, 9), mid.z + nz * Math.min(d, 9)];
      const back = kind === 'box' ? 2 : 1.7;
      best = { kind, along, x, z, stand: { x: x - nx * back, z: z - nz * back }, state: 'waiting' };
    }
  }
  return best!;
}

/** places the finds along the way (same map, same finds) and puts their props into it; null = nothing to search here */
export function placeFinds(arena: ArenaLayout, id: SideOpId): SearchState | null {
  const plan = PLAN[id];
  if (!plan) return null;
  const R = rng(arena.seed ^ 0x51ed270b);
  const end = opLength(id, arena.routeLen);
  const bag = [...plan.finds];
  if ((id === 'salvage' || id === 'scavenge') && !R.chance(0.5)) bag.pop();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(R.next() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  // the crate comes late: by then there is something to lose
  if (plan.prize) bag.push(plan.prize);
  const n = bag.length;
  const wide = arena.kind === 'street';
  const gap = (end - 14) / Math.max(1, n);
  const spots = bag.map((kind, i): SearchSpot => {
    if (wide) return streetSpot(arena, kind, kind === 'stairs' ? [end] : Array.from({ length: 30 }, () => 12 + gap * (i + 0.15 + R.next() * 0.7)), R);
    let best: SearchSpot | null = null;
    let room = -1;
    for (let t = 0; t < (room < 10 ? 40 : 8); t++) {
      const along = 12 + gap * (i + 0.2 + R.next() * 0.6);
      const mid = pointAlong(arena.route, along);
      const side = R.chance(0.5) ? -1 : 1;
      const wall = clampToWalk(arena.walk, mid.x + side * 6, mid.z, 0.9);
      // no side passage here: there is a wall to put it against
      const open = arena.spawns.some((s) => Math.abs(s.mouth.z - mid.z) < 4.5 && Math.sign(s.mouth.x - mid.x) === side && Math.abs(s.mouth.x - mid.x) > 0.5);
      const w = Math.abs(wall.x - mid.x);
      const score = (open || w > 5 ? 0 : 10) + w;
      if (score <= room) continue;
      room = score;
      best = { kind, along, x: wall.x, z: wall.z, stand: { x: wall.x - side * 1.7, z: wall.z + 0.3 }, state: 'waiting' };
    }
    return best!;
  });
  if (id === 'dock') {
    // three of the five carry the medical papers, and the gun is in one of those: never the same one twice
    const order = [0, 1, 2, 3, 4].sort(() => R.next() - 0.5).slice(0, 3);
    spots.forEach((s, i) => (s.note = order.includes(i) ? 'medical' : 'cargo'));
    spots[order[Math.floor(Math.random() * 3)]].gun = true;
  }
  // clear what already stands there, then set the prop down
  for (const s of spots) {
    const box = s.kind === 'box';
    // on a street that runs across the map everything lies the other way round
    const across = wide && Math.abs(s.z - s.stand.z) > Math.abs(s.x - s.stand.x);
    const [rx, rz] = box ? [3.4, 6] : [2.4, 3.8];
    arena.blocks = arena.blocks.filter((b) => !((CLUTTER.has(b.kind) || (wide && STREET_CLUTTER.has(b.kind))) && Math.abs(b.x - s.x) < (across ? rz : rx) && Math.abs(b.z - s.z) < (across ? rx : rz)));
    const side = Math.sign(s.x - s.stand.x);
    if (s.kind === 'car') arena.blocks.push({ kind: 'car', x: s.x, z: s.z, w: 1.8, d: 4.3, h: 1.4, rot: R.range(-0.06, 0.06) + (across ? Math.PI / 2 : 0) });
    else if (s.kind === 'crate') arena.blocks.push({ kind: 'crate', x: s.x + side * 0.2, z: s.z, w: 1.2, d: 1.2, h: 1.0, rot: R.range(-0.2, 0.2) });
    else if (box) arena.blocks.push({ kind: 'container', x: s.x, z: s.z, w: across ? 6 : 2.4, d: across ? 2.4 : 6, h: 2.6 });
  }
  const out: SearchState = { spots, at: 0, stage: 'walk', timer: 0, work: 0, opener: null, noise: 0, found: nothingFound(), end, hold: plan.hold ?? null, last: null };
  if (id === 'dock') out.gun = false;
  if (id === 'riot') {
    // the truck stands against a wall at the end of the way, with no passage behind it; the team holds this side of it
    let at = { x: 0, z: 0, side: 1, open: Infinity };
    for (const ahead of [4.5, 6, 7.5, 9])
      for (const side of [1, -1]) {
        const mid = pointAlong(arena.route, end + ahead);
        const x = clampToWalk(arena.walk, mid.x + side * 6, mid.z, 1.2).x;
        const near = arena.spawns.filter((q) => Math.abs(q.mouth.z - mid.z) < 6 && Math.sign(q.mouth.x - mid.x) === side && Math.abs(q.mouth.x - mid.x) > 0.5).length;
        // the wider the alley here, the better they get round it
        const open = near * 20 - Math.min(clampToWalk(arena.walk, x, mid.z - 3, 1.2).x * side, x * side, clampToWalk(arena.walk, x, mid.z + 3, 1.2).x * side) + mid.x * side;
        if (open < at.open) at = { x: Math.min(clampToWalk(arena.walk, x, mid.z - 3, 1.2).x * side, x * side, clampToWalk(arena.walk, x, mid.z + 3, 1.2).x * side) * side, z: mid.z, side, open };
      }
    arena.blocks = arena.blocks.filter((b) => !(CLUTTER.has(b.kind) && Math.abs(b.z - at.z) < 6));
    arena.blocks.push({ kind: 'car', x: at.x, z: at.z, w: 2.2, d: 5.6, h: 2.3, variant: 1 });
    out.goal = { x: at.x, z: at.z + 2 };
  } else if (id === 'roof') {
    const door = spots[spots.length - 1];
    out.goal = { x: door.x, z: door.z };
    // the ones below stand on the pavement in front of it
    const dx = (door.stand.x - door.x) / 1.7;
    const dz = (door.stand.z - door.z) / 1.7;
    out.post = { x: door.stand.x + dx * 1.2, z: door.stand.z + dz * 1.2, tx: -dz, tz: dx };
  } else if (id === 'ward') out.goal = { x: arena.route[2].x - 3, z: arena.route[2].z };
  else if (plan.hold) out.goal = { x: arena.route[0].x - 3, z: arena.route[0].z - end };
  return out;
}

export interface FindResult extends Found {
  /** an attachment of this class */
  tier: AttachmentTier | null;
  trouble: 'none' | 'pack' | 'bite';
  /** infected that come for the noise */
  pack: number;
}

/** what is in it. Noise makes it better: the deeper and louder, the more there is to win and to lose */
export function openFind(kind: FindKind, wave: number, noise: number, rnd = Math.random): FindResult {
  const T = sideOpThreat(wave);
  const rich = 1 + noise * 0.12;
  const out: FindResult = { ...nothingFound(), tier: null, trouble: 'none', pack: 0 };
  const some = (lo: number, hi: number) => Math.round((lo + (hi - lo) * rnd()) * rich);
  if (kind === 'car') {
    out.salvage = some(18, 34) + wave * 3;
    if (rnd() < 0.6) out.mags = 1 + Math.floor(rnd() * 2);
  } else if (kind === 'cupboard') {
    if (rnd() < 0.45) out.medkits = 1;
    else out.salvage = some(14, 28) + wave * 2;
  } else if (kind === 'shop') {
    out.parts = some(1, 2.4);
    if (rnd() < 0.12 + noise * 0.03) out.tier = 'tactical';
  } else if (kind === 'box') {
    out.salvage = some(16, 30) + wave * 2;
    if (rnd() < 0.5) out.parts = 1;
  } else if (kind === 'stairs') return out;
  else if (rnd() < 0.42) out.tier = rnd() < 0.15 + 0.2 * Math.min(1, T) + noise * 0.05 ? 'spec' : 'tactical';
  else out.mags = 5 + Math.floor(rnd() * 4);
  if (rnd() < troubleChance(kind, noise)) {
    if (kind === 'cupboard') out.trouble = 'bite';
    else {
      out.trouble = 'pack';
      out.pack = Math.round((4 + 5 * T + noise * 0.8) * (kind === 'crate' ? 1.25 : 1));
    }
  }
  return out;
}

/** "120 Salvage, 2 Parts" */
export const foundText = (f: Found) =>
  [f.salvage && `${f.salvage} Salvage`, f.parts && `${f.parts} Parts`, f.mags && `${f.mags} แม็ก`, f.medkits && `ชุดปฐมพยาบาล ${f.medkits}`].filter(Boolean).join(', ');
