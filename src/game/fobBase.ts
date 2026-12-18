/**
 * FOB Anchor base building (campaign only) — the base-between-missions layer, THERMAL's own rooms.
 *
 * Below the fixed command level there is a 4×3 grid of rock. Each cell is excavated (salvage + 1 turn), then a
 * room is built in it (salvage + power + turns). A turn = one campaign op settled (finishOp). Up to
 * BASE_RULES.PROJECTS jobs run at once. Rooms of the same kind side by side give an adjacency bonus.
 * Salvage is the squad's own (CampaignState.roster.scrap), so building competes with guns and gear.
 *
 * Effects are read by campaign.ts (XP, supply per turn, squad slots) and engine.startCampaignOp (parts, wall).
 * This file has no runtime imports from campaign.ts (it is imported by it); rank gates take the rank index.
 */
import type { IconName } from '../art/uiIcons';

export type RoomId = 'generator' | 'workshop' | 'motorpool' | 'comms' | 'quarters' | 'engineering';

export interface RoomDef {
  id: RoomId;
  name: string;
  th: string;
  icon: IconName;
  cost: number;
  turns: number;
  /** power drawn (generator: negative = supplies) */
  power: number;
  /** commander rank index needed (campaign.ts COMMANDER_RANKS) */
  rank: number;
  effect: string;
  adjacency?: string;
}

export const ROOMS: Record<RoomId, RoomDef> = {
  generator: { id: 'generator', name: 'Generator', th: 'เครื่องปั่นไฟ', icon: 'dmg', cost: 90, turns: 1, power: -3, rank: 0, effect: 'ไฟ +3', adjacency: 'ติดกับ Generator อีกห้อง: ไฟ +1' },
  workshop: { id: 'workshop', name: 'Workshop', th: 'โรงช่าง', icon: 'mod', cost: 120, turns: 2, power: 1, rank: 0, effect: 'Parts +2 ทุกครั้งที่ออกรบ', adjacency: 'ติดกับ Workshop อีกห้อง: Parts +1' },
  motorpool: { id: 'motorpool', name: 'Motor pool', th: 'โรงรถ · ส่งกำลังบำรุง', icon: 'logistics', cost: 140, turns: 2, power: 1, rank: 0, effect: 'Salvage +40 ทุกตา', adjacency: 'ติดกับ Motor pool อีกห้อง: Salvage +20' },
  comms: { id: 'comms', name: 'Comms uplink', th: 'ห้องสื่อสาร', icon: 'range', cost: 150, turns: 2, power: 2, rank: 1, effect: 'XP แคมเปญ +20%', adjacency: 'ติดกับ Comms อีกห้อง: XP +10%' },
  quarters: { id: 'quarters', name: 'Quarters', th: 'ห้องพักกำลังพล', icon: 'squad', cost: 160, turns: 2, power: 1, rank: 2, effect: 'ทีม +1 ที่' },
  engineering: { id: 'engineering', name: 'Engineering bay', th: 'ห้องวิศวกรรม', icon: 'fob', cost: 180, turns: 3, power: 2, rank: 3, effect: 'กำแพง FOB เริ่มที่ระดับ +1 (สูงสุด +2)' },
};
export const ROOM_ORDER: RoomId[] = ['generator', 'workshop', 'motorpool', 'comms', 'quarters', 'engineering'];

export const BASE_RULES = {
  COLS: 4,
  ROWS: 3,
  /** power from the command level itself */
  CORE_POWER: 3,
  /** jobs (excavation or construction) running at once */
  PROJECTS: 2,
  /** excavation cost by depth row 0..2 */
  DIG_COST: [30, 60, 90],
  DIG_TURNS: 1,
  /** salvage back when a room is torn down */
  REFUND: 0.5,
  /** cells already cleared when the campaign starts */
  START_CLEAR: [0, 1],
};

export interface BaseCell {
  dug: boolean;
  room: RoomId | null;
  /** a job in progress on this cell: 'dig' or a room, with turns left */
  job: { kind: 'dig' | RoomId; turns: number } | null;
}
export interface BaseState {
  v: 1;
  cells: BaseCell[];
}

export function newBase(): BaseState {
  const n = BASE_RULES.COLS * BASE_RULES.ROWS;
  return { v: 1, cells: Array.from({ length: n }, (_, i) => ({ dug: BASE_RULES.START_CLEAR.includes(i), room: null, job: null })) };
}

const rowOf = (i: number) => Math.floor(i / BASE_RULES.COLS);
const neighbours = (i: number) => {
  const c = i % BASE_RULES.COLS;
  const r = rowOf(i);
  const out: number[] = [];
  if (c > 0) out.push(i - 1);
  if (c < BASE_RULES.COLS - 1) out.push(i + 1);
  if (r > 0) out.push(i - BASE_RULES.COLS);
  if (r < BASE_RULES.ROWS - 1) out.push(i + BASE_RULES.COLS);
  return out;
};
/** a rock cell can be dug once a neighbour is open (or it is on the top row, next to the command level) */
export function canReach(b: BaseState, i: number) {
  return rowOf(i) === 0 || neighbours(i).some((n) => b.cells[n].dug);
}
/** same-kind rooms side by side */
export function adjacentSame(b: BaseState, i: number) {
  const room = b.cells[i].room;
  return !!room && neighbours(i).some((n) => b.cells[n].room === room);
}

export interface BaseEffects {
  powerMax: number;
  powerUsed: number;
  parts: number;
  supply: number;
  xpMult: number;
  squad: number;
  wall: number;
}

export function baseEffects(b: BaseState | null | undefined): BaseEffects {
  const e: BaseEffects = { powerMax: BASE_RULES.CORE_POWER, powerUsed: 0, parts: 0, supply: 0, xpMult: 1, squad: 0, wall: 0 };
  if (!b) return e;
  b.cells.forEach((cell, i) => {
    // rooms being built already reserve their power
    const building = cell.job && cell.job.kind !== 'dig' ? ROOMS[cell.job.kind] : null;
    if (building && building.power > 0) e.powerUsed += building.power;
    if (!cell.room) return;
    const def = ROOMS[cell.room];
    const adj = adjacentSame(b, i);
    if (def.power < 0) e.powerMax += -def.power + (adj ? 1 : 0);
    else e.powerUsed += def.power;
    switch (cell.room) {
      case 'workshop':
        e.parts += 2 + (adj ? 1 : 0);
        break;
      case 'motorpool':
        e.supply += 40 + (adj ? 20 : 0);
        break;
      case 'comms':
        e.xpMult += 0.2 + (adj ? 0.1 : 0);
        break;
      case 'quarters':
        e.squad += 1;
        break;
      case 'engineering':
        e.wall = Math.min(2, e.wall + 1);
        break;
    }
  });
  return e;
}

export const activeJobs = (b: BaseState) => b.cells.filter((c) => c.job).length;

/** what stops this action, or null if it can go ahead */
export function digBlock(b: BaseState, i: number, salvage: number): string | null {
  const c = b.cells[i];
  if (c.dug || c.job) return 'ขุดแล้ว';
  if (!canReach(b, i)) return 'ต้องขุดช่องข้างๆ ก่อน';
  if (activeJobs(b) >= BASE_RULES.PROJECTS) return `ทำได้ทีละ ${BASE_RULES.PROJECTS} งาน`;
  if (salvage < BASE_RULES.DIG_COST[rowOf(i)]) return 'Salvage ไม่พอ';
  return null;
}
export function buildBlock(b: BaseState, i: number, room: RoomId, salvage: number, rank: number): string | null {
  const c = b.cells[i];
  const def = ROOMS[room];
  if (!c.dug || c.room || c.job) return 'ช่องนี้ไม่ว่าง';
  if (rank < def.rank) return 'ยศยังไม่ถึง';
  if (activeJobs(b) >= BASE_RULES.PROJECTS) return `ทำได้ทีละ ${BASE_RULES.PROJECTS} งาน`;
  if (def.power > 0) {
    const e = baseEffects(b);
    if (e.powerUsed + def.power > e.powerMax) return 'ไฟไม่พอ · สร้าง Generator ก่อน';
  }
  if (salvage < def.cost) return 'Salvage ไม่พอ';
  return null;
}

export const digCost = (i: number) => BASE_RULES.DIG_COST[rowOf(i)];

/** start a dig; returns the salvage spent (0 = refused) */
export function startDig(b: BaseState, i: number, salvage: number): number {
  if (digBlock(b, i, salvage)) return 0;
  b.cells[i].job = { kind: 'dig', turns: BASE_RULES.DIG_TURNS };
  return digCost(i);
}
export function startBuild(b: BaseState, i: number, room: RoomId, salvage: number, rank: number): number {
  if (buildBlock(b, i, room, salvage, rank)) return 0;
  b.cells[i].job = { kind: room, turns: ROOMS[room].turns };
  return ROOMS[room].cost;
}
/** tear down a finished room (or cancel a build): salvage back */
export function demolish(b: BaseState, i: number): number {
  const c = b.cells[i];
  if (c.job && c.job.kind !== 'dig') {
    const refund = ROOMS[c.job.kind].cost; // cancelled before it was finished: full refund
    c.job = null;
    return refund;
  }
  if (!c.room) return 0;
  const def = ROOMS[c.room];
  // a generator can't go if the rooms it feeds would lose power
  if (def.power < 0) {
    const after = baseEffects({ ...b, cells: b.cells.map((x, k) => (k === i ? { ...x, room: null } : x)) });
    if (after.powerUsed > after.powerMax) return -1;
  }
  c.room = null;
  return Math.round(def.cost * BASE_RULES.REFUND);
}

/** one campaign turn passes: jobs advance; returns log lines */
export function advanceBase(b: BaseState): string[] {
  const out: string[] = [];
  for (const c of b.cells) {
    if (!c.job) continue;
    c.job.turns--;
    if (c.job.turns > 0) continue;
    if (c.job.kind === 'dig') {
      c.dug = true;
      out.push('ฐาน FOB — ขุดพื้นที่ใหม่เสร็จ');
    } else {
      c.room = c.job.kind;
      out.push(`ฐาน FOB — สร้าง ${ROOMS[c.job.kind].name} เสร็จ`);
    }
    c.job = null;
  }
  return out;
}
