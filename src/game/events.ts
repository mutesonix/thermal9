import type { EnemyTypeId } from '../config/balance';
import type { OpIconName } from '../art/opGlyphs';
import { clampToWalk, pointAlong, rng, type ArenaLayout, type Block } from './arena';
import type { SearchState } from './search';
import { sideOpThreat, type SideOpId } from './sideops';
import type { StoryMood, StorySpeaker } from './story';
import type { OperatorEntity } from './types';

// ============================================================================
// MID-MISSION EVENTS: something on the way that is not the mission, and one question about it
//
//  • About 6 in 10 district missions (and Endless side ops) have one, never more. The first mission of a campaign or
//    a run has none, and neither have the Hive recon and the optional missions.
//  • The team halts beside it, the fight waits, and the player picks: get involved, or go on.
//  • The storm is the exception: nobody is asked, it blows over the fight for a while and the mission goes on in it.
//  • Rolled from a seed, so a reload brings the same one; they all come round before any of them is met again.
//
// Pure data + rules; the engine plays them out (updateEvent). `bun run check:events` checks rolls and win rates.
// ============================================================================

export type EventId = 'knock' | 'ambulance' | 'stray' | 'bitten' | 'armoury' | 'radio' | 'storm';
export const EVENT_ORDER: EventId[] = ['knock', 'ambulance', 'stray', 'bitten', 'armoury', 'radio', 'storm'];

export const EVENT_RULES = {
  /** how often an op has one: alleys already stop at every find, so they get fewer */
  CHANCE: { convoy: 0.8, hunt: 0.8, salvage: 0.45 } as Partial<Record<SideOpId, number>>,
  /** route ops: how far along the way it stands; the junction: seconds into the fight */
  FROM: 0.32,
  TO: 0.6,
  HUNT_AT: [12, 20],
  /** once the event is on, nobody new comes while this many are up: no more at once than the op has without one */
  CROWD: { convoy: 15, hunt: 18, salvage: 20 } as Partial<Record<SideOpId, number>>,
  /** the team waits for a quiet moment before it talks (m, s) */
  CLEAR: 12,
  CLEAR_WAIT: 8,
  /** seconds the team holds the spot, and with the hands in it */
  KNOCK_HOLD: 25,
  RADIO_HOLD: 20,
  AMBULANCE_WORK: 4,
  STRAY_WORK: 3.5,
  ARMOURY_WORK: 5,
  AMBULANCE_KITS: 2,
  ARMOURY_FRAGS: 2,
  /** how likely whoever was knocking is a soldier who joins, and the bitten man lasts until he has told all he knows */
  KNOCK_SOLDIER: 0.45,
  BITTEN_HOLDS: 0.55,
  /** seconds the bitten man walks along before it is decided, and how long before that he starts to sway */
  BITTEN_WALK: 14,
  BITTEN_SWAY: 5,
  /** what he does to whoever stands next to him; never the last of somebody */
  BITTEN_HIT: 22,
  /** what he knew: fewer infected on the days left in the district */
  INTEL_COUNT: 0.93,
  /** shut in there for weeks: what is left of a Riot's health */
  RIOT_HP: 0.55,
  /** the wounded soldier's health, once bandaged */
  STRAY_HP: 65,
  /** the storm: how long it blows, and how long it takes to come and to go (s) */
  STORM_SECS: 45,
  STORM_RISE: 4,
  STORM_FALL: 5,
  /** how far the team sees and shoots in it (m; a flare lights targets out to the gun's own range), hit chance lost */
  STORM_SIGHT: 26,
  STORM_HIT: 5,
  /** what is left of the infected's speed against the wind: on foot, and the ones that run */
  STORM_WALKER: 0.7,
  STORM_RUNNER: 0.6,
} as const;
const R = EVENT_RULES;

export const armouryMags = (wave: number) => 8 + Math.min(8, Math.round(wave * 0.6));
export const armouryRiots = (wave: number) => (wave < 9 ? 1 : 2);
export const knockSalvage = (wave: number) => 60 + 10 * wave;
export const tipSalvage = (wave: number) => 70 + 10 * wave;
/** infected that come for the ambulance's alarm */
export const alarmPack = (wave: number) => Math.round(4 + 3 * sideOpThreat(wave));
/** while a spot is held at least this many come, if the op itself has fewer left to send */
export const holdPack = (wave: number) => Math.round(5 + 4 * sideOpThreat(wave));
export const packType = (wave: number, rnd: number): EnemyTypeId => (wave >= 2 && rnd < 0.3 ? 'RUN' : 'SHAM');

export interface EventDef {
  th: string;
  icon: OpIconName;
  /** who reports it: Sgt. Sak when he is along, else one of the squad; 'civ' speaks for himself */
  who: 'team' | 'civ';
  mood?: StoryMood;
  line: string;
  /** the two answers (the storm asks nothing) */
  go?: { th: string; effect: (wave: number) => string };
  pass?: { th: string; effect: string };
  /** HUD line while the team is at it */
  busy: string;
}

export const EVENTS: Record<EventId, EventDef> = {
  knock: {
    th: 'มีคนเคาะกระจกอยู่ในตึก',
    icon: 'recruit',
    who: 'team',
    mood: 'shocked',
    line: 'ข้างในมีคนครับ ยังไม่ติดเชื้อ ประตูเหล็กค้าง ต้องงัด',
    go: { th: 'งัดประตูให้เขา', effect: () => `คุมหน้าตึก ${R.KNOCK_HOLD} วิ ได้ Salvage หรือทหารใหม่` },
    pass: { th: 'ไปต่อ', effect: 'ไม่เสียเวลา เขาต้องอยู่ในนั้นต่อ' },
    busy: 'คุมหน้าตึกไว้',
  },
  ambulance: {
    th: 'รถพยาบาลที่ยังล็อกอยู่',
    icon: 'kit',
    who: 'team',
    line: 'ประตูหลังยังล็อก แปลว่ายังไม่มีใครเอาของออกไปครับ',
    go: { th: 'ทุบกระจกรถ', effect: () => `ได้ชุดปฐมพยาบาล ${R.AMBULANCE_KITS} ชุด แต่สัญญาณกันขโมยจะเรียกฝูงมา` },
    pass: { th: 'ไม่แตะ', effect: 'ทางยังเงียบ แต่ไม่ได้ของ' },
    busy: 'กำลังเปิดรถพยาบาล',
  },
  stray: {
    th: 'ทหารหน่วยอื่นบาดเจ็บ',
    icon: 'guard',
    who: 'team',
    mood: 'worried',
    line: 'คนของหน่วยอื่นครับ โดนที่ขา แต่ยังถือปืนไหว',
    go: { th: 'ทำแผลให้เขา', effect: () => 'ใช้ชุดปฐมพยาบาล 1 ชุด เขาจะช่วยยิงจนจบภารกิจ' },
    pass: { th: 'เก็บชุดไว้ใช้เอง', effect: 'บอกพิกัดให้หน่วยเขามารับ' },
    busy: 'กำลังทำแผล',
  },
  bitten: {
    th: 'พลเรือนถูกกัดแล้ว',
    icon: 'walk',
    who: 'civ',
    line: 'ผมโดนกัดเมื่อชั่วโมงก่อน แต่ผมเห็นว่าพวกมันออกมาจากไหน ให้ผมไปด้วยเถอะ',
    go: { th: 'ให้เขาเดินตามมา', effect: () => 'อาจได้ข้อมูลของเขตนี้ หรือเขาอาจกลายร่างกลางทีม' },
    pass: { th: 'ให้เขาอยู่ตรงนี้', effect: 'ทีมไม่เสี่ยง แต่ไม่รู้ว่าเขาเห็นอะไร' },
    busy: 'พลเรือนที่ถูกกัดเดินตามทีม',
  },
  armoury: {
    th: 'ตู้ปืนในป้อมตำรวจ',
    icon: 'ammo',
    who: 'team',
    line: 'ตู้ปืนยังล็อกอยู่ครับ แต่ข้างในมีอะไรเดินอยู่ ใส่ชุดเกราะด้วย',
    go: { th: 'งัดตู้ปืน', effect: (w) => `ได้ ${armouryMags(w)} แม็ก ระเบิด ${R.ARMOURY_FRAGS} ลูก แต่ Riot ข้างใน ${armouryRiots(w)} ตัวจะตื่น` },
    pass: { th: 'ปล่อยให้มันหลับ', effect: 'เดินผ่านไปเงียบๆ ไม่ได้ของ' },
    busy: 'กำลังงัดตู้ปืน',
  },
  radio: {
    th: 'สัญญาณวิทยุของหมอพิม',
    icon: 'signal',
    who: 'team',
    line: 'สัญญาณหมอพิมครับ ขาดๆ หายๆ ต้องยืนอยู่ตรงนี้ถึงจะรับได้',
    go: { th: 'รับสัญญาณ', effect: () => `คุมจุดนี้ ${R.RADIO_HOLD} วิ ได้ฟังสิ่งที่เธอจะบอก` },
    pass: { th: 'ปล่อยผ่าน', effect: 'สัญญาณจะหายไป' },
    busy: 'คุมจุดรับสัญญาณไว้',
  },
  storm: {
    th: 'พายุฝน ลมแรง',
    icon: 'storm',
    who: 'team',
    mood: 'worried',
    line: 'พายุเข้าแล้วครับ พวกมันเดินต้านลมไม่ค่อยไหว แต่เราก็มองไม่เห็นไกลเหมือนกัน',
    busy: `ศัตรูช้าลง เราเห็นแค่ ${R.STORM_SIGHT} ม.`,
  },
};

export interface EventLine {
  speaker: StorySpeaker;
  mood?: StoryMood;
  th: string;
}

/**
 * What Dr. Pim says on the radio, in order. A bonus: nothing here is needed to follow the story, nothing is told
 * before its reveal, and it does not count as intel. `minIntel` = intel files the campaign must have found first.
 */
export const PIM_CALLS: { minIntel: number; lines: EventLine[] }[] = [
  {
    minIntel: 1,
    lines: [
      { speaker: 'pim', mood: 'whisper', th: 'มีเวลาไม่ถึงนาที เขาตัดเสาสัญญาณทีละต้น เหลือต้นนี้อยู่ต้นเดียวแถวคุณ' },
      { speaker: 'pim', mood: 'guilt', th: 'ถ้าช่วยใครออกมาได้ จดชื่อเขาไว้ด้วย ฉันไม่อยากให้เหลือแต่ตัวเลขอีกแล้ว' },
      { speaker: 'thana', th: 'จดอยู่ทุกคน' },
    ],
  },
  {
    minIntel: 2,
    lines: [
      { speaker: 'pim', mood: 'whisper', th: 'เมื่อคืนมีรถ ศบฟ. มาจอดหน้าตึกฉันสองคัน เขาไม่ได้ขึ้นมา ฉันปิดไฟแล้วนั่งพื้นอยู่จนเช้า' },
      { speaker: 'thana', mood: 'command', th: 'ย้ายที่คืนนี้' },
      { speaker: 'pim', mood: 'relief', th: 'ย้ายแล้ว เอามาแค่วิทยุกับรายชื่อ' },
    ],
  },
  {
    minIntel: 3,
    lines: [
      { speaker: 'pim', th: 'น้ำประปาฝั่งนี้ยังไหลอยู่ อย่าให้คนของคุณดื่ม' },
      { speaker: 'pim', mood: 'guilt', th: 'คนที่ริมน้ำกางต้มน้ำก่อนดื่มทุกวัน เขาทำถูกทุกอย่าง เขาแค่ไม่มีใครบอกว่าต้มแล้วก็ไม่หาย' },
      { speaker: 'thana', mood: 'grief', th: 'ดาวก็ต้ม' },
    ],
  },
];
export const pimCall = (heard: number, intel: number) => PIM_CALLS.findIndex((c, i) => i === heard && c.minIntel <= intel);

export interface EventState {
  id: EventId;
  /** wait = still ahead · clear = halted, waiting for quiet · ask = the player's turn · work = somebody has their
   *  hands in it · hold = the team guards the spot · storm = it blows · tell = Dr. Pim is talking · done / passed */
  stage: 'wait' | 'clear' | 'ask' | 'work' | 'hold' | 'storm' | 'tell' | 'done' | 'passed';
  /** metres along the route, or seconds into the fight where the team has nowhere to go */
  at: number;
  /** the thing itself, the way it faces, and where whoever deals with it stands */
  x: number;
  z: number;
  yaw: number;
  stand: { x: number; z: number };
  /** seconds in this stage, seconds of work / holding left and in all */
  timer: number;
  left: number;
  total: number;
  worker: number | null;
  /** 0..1, decides how it turns out */
  luck: number;
  /** somebody walking with the team */
  follow: { x: number; z: number; yaw: number; speed: number; stride: number; gone: boolean } | null;
  /** the wounded soldier, until he joins (then he is one of the operators, marked `guest`) */
  guest: OperatorEntity | null;
  /** which of Dr. Pim's calls it is */
  call: number;
  /** paid when the team gets back */
  loot: { salvage: number; soldier: boolean; intel: boolean };
  /** how it went, for the HUD and the result screen */
  note: { text: string; bad: boolean } | null;
}

/** how hard the storm blows right now, 0..1 */
export const stormLevel = (e: EventState | null | undefined) => (e?.stage === 'storm' ? Math.max(0, Math.min(1, e.timer / R.STORM_RISE, e.left / R.STORM_FALL)) : 0);

/** the team stands still for it */
export const eventHalts = (e: EventState | null) => !!e && (e.stage === 'clear' || e.stage === 'ask' || e.stage === 'work' || e.stage === 'hold' || e.stage === 'tell');
/** the fight waits for the player */
export const eventPauses = (e: EventState | null | undefined) => e?.stage === 'ask' || e?.stage === 'tell';

/** the escort has a civilian of its own to look after */
export const eventsFor = (op: SideOpId): EventId[] => (R.CHANCE[op] ? EVENT_ORDER.filter((e) => !(op === 'convoy' && e === 'bitten')) : []);

function hash(seed: number, salt: number) {
  let t = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** what this op meets on the way (null = nothing). `seen` = met in this round of them all, oldest first */
export function rollEvent(op: SideOpId, seed: number, seen: readonly EventId[], ban: readonly EventId[] = []): EventId | null {
  if (hash(seed, 11) >= (R.CHANCE[op] ?? 0)) return null;
  const fits = eventsFor(op).filter((e) => !ban.includes(e));
  const fresh = fits.filter((e) => !seen.includes(e));
  if (fresh.length) return fresh[Math.floor(hash(seed, 12) * fresh.length)];
  // the only ones left can't happen here: the one met longest ago, unless that was just now
  return seen.length >= 4 ? (seen.find((e) => fits.includes(e)) ?? null) : null;
}

/** one more met: after all of them the round starts again, without the last one straight away */
export function noteSeen(seen: readonly EventId[], id: EventId): EventId[] {
  const next = [...seen.filter((e) => e !== id), id];
  return next.length >= EVENT_ORDER.length ? [id] : next;
}

/** footprint of the thing, width x depth (m) as seen from its front; null = nothing solid */
export const EVENT_SIZE: Record<EventId, { w: number; d: number; h: number } | null> = {
  knock: { w: 3.4, d: 1.5, h: 2.9 },
  ambulance: { w: 5.2, d: 2, h: 2.4 },
  stray: null,
  bitten: null,
  armoury: { w: 2.6, d: 2.2, h: 2.8 },
  storm: null,
  radio: { w: 0.9, d: 0.7, h: 1 },
};

const CLUTTER = new Set<Block['kind']>(['dumpster', 'crate', 'barrel', 'rubble', 'car', 'cone', 'barrier', 'bollard', 'jersey', 'planter']);
const SOLID = new Set<Block['kind']>(['bldg', 'wall', 'container', 'shed', 'fence', 'fountain', 'stairs']);

/** finds it a place beside the way, clears what stands there and puts its block into the map */
export function placeEvent(id: EventId, op: SideOpId, arena: ArenaLayout, seed: number, search: SearchState | null): EventState {
  const r = rng(seed ^ 0x2f6e2b1);
  const size = EVENT_SIZE[id];
  const w = size?.w ?? 0.9;
  const d = size?.d ?? 0.7;
  // a person or a tripod stands clear of the awnings, where the drone sees them; the big things are set against the wall
  const back = size && size.h > 2 ? d / 2 + 0.1 : 1.7;
  const route = arena.routeLen > 0;
  const end = search?.end ?? arena.routeLen;
  let best: { score: number; at: number; x: number; z: number; nx: number; nz: number } | null = null;
  for (let t = 0; t < 40; t++) {
    let at: number, mid: { x: number; z: number }, nx: number, nz: number, reach: number;
    if (route) {
      at = end * r.range(R.FROM, R.TO);
      mid = pointAlong(arena.route, at);
      const a = pointAlong(arena.route, at - 3);
      const b = pointAlong(arena.route, at + 3);
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const side = r.chance(0.5) ? 1 : -1;
      nx = (side * -(b.z - a.z)) / l;
      nz = (side * (b.x - a.x)) / l;
      reach = 9;
    } else {
      // round the junction, on the far side of it as the drone sees it
      at = r.range(R.HUNT_AT[0], R.HUNT_AT[1]);
      mid = arena.route[0];
      const side = r.range(-1.15, 1.15);
      // square to the streets, or it looks dropped there
      nx = Math.abs(side) > 0.78 ? Math.sign(side) : 0;
      nz = nx ? 0 : -1;
      mid = { x: mid.x + (nx ? 0 : side * 5), z: mid.z + (nx ? r.range(-5, 0) : 0) };
      reach = r.range(6.5, 9);
    }
    const p = clampToWalk(arena.walk, mid.x + nx * reach, mid.z + nz * reach, back);
    const off = (p.x - mid.x) * nx + (p.z - mid.z) * nz;
    const drift = Math.abs((p.x - mid.x) * nz) + Math.abs((p.z - mid.z) * nx);
    let score = 20 - drift * 4 - Math.abs(off - 5);
    if (off < 1.6 + d / 2) score -= 12;
    // the walls on the drone's own side of the street hide what stands against them
    if (nx > 0.5 || nz > 0.5) score -= 14;
    // a side passage is where they come from, a find is a stop of its own
    for (const s of arena.spawns) if (Math.hypot(s.mouth.x - p.x, s.mouth.z - p.z) < w / 2 + 2.2) score -= 8;
    for (const s of search?.spots ?? []) if (Math.abs(s.along - at) < 6.5) score -= 9;
    for (const b of arena.blocks) if (SOLID.has(b.kind) && (b.y ?? 0) < 1 && Math.abs(b.x - p.x) < (b.w + (nx ? d : w)) / 2 - 0.2 && Math.abs(b.z - p.z) < (b.d + (nx ? w : d)) / 2 - 0.2) score -= 15;
    if (!best || score > best.score) best = { score, at, x: p.x, z: p.z, nx, nz };
  }
  const { at, x, z, nx, nz } = best!;
  const made = (stand: { x: number; z: number }, yaw: number): EventState => ({
    id,
    stage: 'wait',
    at,
    x,
    z,
    yaw,
    stand,
    timer: 0,
    left: 0,
    total: 0,
    worker: null,
    luck: r.next(),
    follow: null,
    guest: null,
    call: -1,
    loot: { salvage: 0, soldier: false, intel: false },
    note: null,
  });
  if (id === 'storm') return made({ x, z }, 0); // it is everywhere: nothing to clear a place for
  const half = { x: (nx ? d : w) / 2, z: (nx ? w : d) / 2 };
  arena.blocks = arena.blocks.filter((b) => !(CLUTTER.has(b.kind) && Math.abs(b.x - x) < half.x + Math.max(b.w, b.d) / 2 + 0.5 && Math.abs(b.z - z) < half.z + Math.max(b.w, b.d) / 2 + 0.5));
  const yaw = Math.atan2(-nx, -nz);
  if (size) arena.blocks.push({ kind: 'car', x, z, w: half.x * 2, d: half.z * 2, h: size.h, event: true });
  const out = d / 2 + 0.9;
  return made(clampToWalk(arena.walk, x - nx * out, z - nz * out, 0.5), yaw);
}

/** what passing it by leaves behind, told on the way home */
export const PASSED_SAK: Partial<Record<EventId, EventLine>> = {
  knock: { speaker: 'sak', mood: 'worried', th: 'คนในตึกนั้น... พอเราเดินผ่าน เขาก็หยุดเคาะครับผู้พัน' },
};
