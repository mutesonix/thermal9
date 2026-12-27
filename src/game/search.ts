import type { AttachmentTier } from '../config/balance';
import { clampToWalk, pointAlong, rng, type ArenaLayout, type Block } from './arena';
import { sideOpThreat } from './sideops';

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

export type FindKind = 'car' | 'cupboard' | 'shop' | 'crate';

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
}

export const FINDS: Record<FindKind, FindDef> = {
  car: { th: 'รถที่จอดทิ้งไว้', may: 'Salvage และแม็กกระสุน', danger: 'สัญญาณกันขโมยอาจดังเรียกฝูง', secs: 4, risk: 0.25, noise: 1 },
  cupboard: { th: 'ตู้ในบ้าน', may: 'ชุดปฐมพยาบาลหรือ Salvage', danger: 'อาจมีผู้ติดเชื้ออยู่ข้างใน คนเปิดเจ็บ', secs: 3.5, risk: 0.3, noise: 0.5 },
  shop: { th: 'ร้านที่ปิดเหล็กม้วน', may: 'Parts และบางครั้งมีของแต่ง', danger: 'งัดนานและเสียงดัง ฝูงอาจตามมา', secs: 7, risk: 0.4, noise: 1.5 },
  crate: { th: 'ลังของทหาร', may: 'ของแต่งดีๆ หรือกระสุนชุดใหญ่', danger: 'มีฝูงเฝ้าอยู่ เปิดแล้วมาแน่', secs: 5, risk: 1, noise: 1 },
};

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
  /** what the last find brought, for the HUD */
  last: { seq: number; text: string; bad: boolean } | null;
}

/** trouble in 0..1 */
export const troubleChance = (kind: FindKind, noise: number) => Math.min(1, FINDS[kind].risk + (kind === 'crate' ? 0 : noise * SEARCH_RULES.NOISE_RISK));
export function riskLabel(kind: FindKind, noise: number): { th: string; level: 1 | 2 | 3 } {
  const p = troubleChance(kind, noise);
  return p < 0.35 ? { th: 'ต่ำ', level: 1 } : p < 0.55 ? { th: 'กลาง', level: 2 } : { th: 'สูง', level: 3 };
}

const CLUTTER = new Set<Block['kind']>(['dumpster', 'crate', 'barrel', 'rubble', 'car']);

/** places the finds along the alley (same map, same finds) and puts their props into it */
export function placeFinds(arena: ArenaLayout, home: boolean): SearchState {
  const R = rng(arena.seed ^ 0x51ed270b);
  const end = Math.min(arena.routeLen, home ? SEARCH_RULES.HOME_LENGTH : SEARCH_RULES.LENGTH);
  const n = home ? SEARCH_RULES.HOME_SPOTS : SEARCH_RULES.SPOTS + (R.chance(0.5) ? 1 : 0);
  // the crate comes late: by then there is something to lose
  const bag: FindKind[] = home ? ['car', 'cupboard'] : (['car', 'cupboard', 'shop', 'cupboard', 'car'] as FindKind[]).slice(0, n - 1);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(R.next() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (!home) bag.push('crate');
  const gap = (end - 14) / n;
  const spots = bag.map((kind, i): SearchSpot => {
    let best: SearchSpot | null = null;
    let room = -1;
    for (let t = 0; t < 8; t++) {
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
  // clear what already stands there, then set the prop down
  for (const s of spots) {
    arena.blocks = arena.blocks.filter((b) => !(CLUTTER.has(b.kind) && Math.abs(b.x - s.x) < 2.4 && Math.abs(b.z - s.z) < 3.8));
    const side = Math.sign(s.x - s.stand.x);
    if (s.kind === 'car') arena.blocks.push({ kind: 'car', x: s.x, z: s.z, w: 1.8, d: 4.3, h: 1.4, rot: R.range(-0.06, 0.06) });
    else if (s.kind === 'crate') arena.blocks.push({ kind: 'crate', x: s.x + side * 0.2, z: s.z, w: 1.2, d: 1.2, h: 1.0, rot: R.range(-0.2, 0.2) });
  }
  return { spots, at: 0, stage: 'walk', timer: 0, work: 0, opener: null, noise: 0, found: nothingFound(), end, hold: home ? SEARCH_RULES.HOME_HOLD : null, last: null };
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
  } else if (rnd() < 0.42) out.tier = rnd() < 0.15 + 0.2 * Math.min(1, T) + noise * 0.05 ? 'spec' : 'tactical';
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
