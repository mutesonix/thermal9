import { WEAPONS, WEAPON_BY_ID } from '../config/balance';
import type { City } from './campaign';
import type { WeaponInstance } from './types';

// ============================================================================
// WHERE GUNS COME FROM (Tawan, 2026-12-27: guns were too easy to get, so getting one meant nothing)
//
//  • ISSUE: the shop sells them, as many as you can pay for. Two of a kind merge into a higher Mk.
//  • RARE: one of each. The campaign's supply truck brings two after a district is taken; you may buy one.
//  • NAMED: one of each per campaign, never sold. Each belongs to a district: the market's is Sak's own
//    revolver (mission "กลับบ้านจ่า"), the others have a mission each (gunMissions.ts), the Hive's comes with its recon.
//    A named gun survives its holder: it goes back to storage with their name in its record.
//  • One of a kind means nothing to merge with, so rare and named guns are upgraded with Parts.
//
// Endless keeps its shop, but sells only one of each rare / named gun. Pure rules, no engine state.
// ============================================================================

export type GunGroup = 'issue' | 'rare' | 'named';

export const ISSUE_GUNS = ['G19', 'M9A4', 'MP5', 'M870', 'RPK', 'M4'] as const;
export const RARE_GUNS = ['AK74', 'VEC', 'SR25', 'M249'] as const;
/** on the armory wall, in this order */
export const NAMED_GUNS = ['SAK357', 'M79', 'M32', 'BEN', 'H416', 'PKM', 'M82', 'CG84', 'SPEAR', 'M2'] as const;
export const SAK_GUN = 'SAK357';

export const GUN_RULES = {
  /** guns the truck shows after a captured district (one may be bought) */
  TRUCK_SHOWS: 2,
  /** a named gun left behind turns up on the next truck, once, at this price */
  MISSED_PRICE: 2500,
  /** Parts to bring a one-of-a-kind gun to Mk.II and Mk.III */
  MK_PARTS: { 2: 8, 3: 16 } as Record<2 | 3, number>,
} as const;

export const gunGroup = (id: string): GunGroup =>
  (ISSUE_GUNS as readonly string[]).includes(id) ? 'issue' : (RARE_GUNS as readonly string[]).includes(id) ? 'rare' : 'named';
export const oneOfAKind = (id: string) => gunGroup(id) !== 'issue';

/** what is known about a gun, shown when it is found and on the armory wall */
export interface GunLore {
  /** one line of its past, for the reveal screen */
  story: string;
  /** armory wall, before it is found */
  hint: string;
}
export const GUN_LORE: Record<string, GunLore> = {
  AK74: { story: 'ของกลางจากด่านชายแดน ป้ายหลักฐานยังผูกอยู่ที่ด้ามจับ', hint: 'รถเสบียง' },
  VEC: { story: 'สนามยิงปืนเอกชนแห่งหนึ่งส่งมาให้ เจ้าของไม่กลับมาเปิดร้านอีก', hint: 'รถเสบียง' },
  SR25: { story: 'พลแม่นปืนคนเดิมจดระยะยิงไว้ข้างพานท้าย ตัวเลขสุดท้ายยังไม่มีใครขีดฆ่า', hint: 'รถเสบียง' },
  M249: { story: 'ถอดมาจากรถหุ้มเกราะที่ไม่ได้กลับเข้ากรมกอง', hint: 'รถเสบียง' },
  SAK357: { story: 'ปืนประจำตัวจ่าศักดิ์ เคยทิ้งไว้ให้ลูกกับเมียในคืนแรก', hint: 'ย่านตลาด บ้านของจ่าศักดิ์' },
  M79: { story: 'ทหารผ่านศึกคนหนึ่งเก็บไว้ใต้เตียงมาหลายสิบปี', hint: 'ย่านที่พักอาศัย บ้านทหารผ่านศึก' },
  M32: { story: 'มากับรถหน่วยปราบจลาจลที่ติดอยู่ในซอย ลังกระสุนยังไม่ได้เปิด', hint: 'ย่านที่พักอาศัย รถปราบจลาจล' },
  BEN: { story: 'อยู่ในตู้สินค้าที่แจ้งว่าเป็นเครื่องมือแพทย์ ปลายทางคือ ศบฟ.', hint: 'ท่าเรือ ตู้สินค้าที่แจ้งผิด' },
  H416: { story: 'ของหน่วยที่เฝ้าชั้นใต้ดินโรงพยาบาล ไม่มีใครบอกว่าเขาเฝ้าอะไร', hint: 'โรงพยาบาล ประตูชั้นใต้ดิน' },
  PKM: { story: 'ยามของบริษัทเหมืองใช้เฝ้าถังสารเคมี', hint: 'นิคมอุตสาหกรรม ลานถังสารเคมี' },
  M82: { story: 'พลซุ่มยิงทิ้งไว้บนดาดฟ้า ข้างคำสั่งให้ยิงคนที่ข้ามแนวกั้น', hint: 'ใจกลางเมือง ดาดฟ้าตึกสำนักข่าว' },
  CG84: { story: 'ของทีมที่ลงไปในรังก่อนเรา แล้วไม่ได้กลับขึ้นมา', hint: 'ใต้รังใหญ่' },
  SPEAR: { story: 'เลขเครื่องไม่อยู่ในบัญชีคลังกลางเล่มไหนเลย', hint: 'ศบฟ. จ่ายให้ตอนอนุมัติบุกรัง' },
  M2: { story: 'กู้มาจากแนวป้องกันเก่า แบกกันสี่คนกว่าจะถึงกำแพง', hint: 'ป้องกันเขตที่ถูกตีกลับให้สำเร็จ' },
};

const DISTRICT_GUN: Partial<Record<City['zones'][number]['archetype'], string>> = {
  market: SAK_GUN,
  harbor: 'BEN',
  hospital: 'H416',
  industrial: 'PKM',
  downtown: 'M82',
  hive: 'CG84',
};
/** the named gun that lies in a district (null = the landing zone); of the two residential ones the first has the M79 */
export function districtGun(city: City, zoneId: number): string | null {
  const z = city.zones[zoneId];
  if (z.archetype === 'residential') return city.zones.find((o) => o.archetype === 'residential')!.id === zoneId ? 'M79' : 'M32';
  return DISTRICT_GUN[z.archetype] ?? null;
}

/** guns with the squad and in storage, from the live engine or from save data */
export interface GunHolders {
  operators: { id: number; callsign?: string; weapon: WeaponInstance | null }[];
  inventoryWeapons: WeaponInstance[];
}
export const ownsGun = (s: GunHolders, id: string) => s.inventoryWeapons.some((w) => w.baseId === id) || s.operators.some((o) => o.weapon?.baseId === id);

/** a one-of-a-kind gun changed hands: it remembers who carried it */
export function noteHolder(w: WeaponInstance, name: string) {
  if (!oneOfAKind(w.baseId)) return;
  const log = (w.record ??= []);
  if (!log.some((r) => r.name === name && !r.fell)) log.push({ name, kills: 0 });
}
export function noteKill(w: WeaponInstance, name: string) {
  if (!oneOfAKind(w.baseId)) return;
  noteHolder(w, name);
  w.record!.find((r) => r.name === name && !r.fell)!.kills++;
}
export const gunKills = (w: WeaponInstance) => (w.record ?? []).reduce((s, r) => s + r.kills, 0);

/** the soldier fell: a named gun is brought home with their name in it, any other gun is lost (null) */
export function recoverGun(w: WeaponInstance | null, name: string): WeaponInstance | null {
  if (!w || gunGroup(w.baseId) !== 'named') return null;
  noteHolder(w, name);
  const r = w.record!.find((x) => x.name === name && !x.fell)!;
  r.fell = true;
  return w;
}

/** save data without the fallen: their named guns are back in storage */
export function withoutFallen<T extends GunHolders>(data: T, dead: number[]): T {
  if (!dead.length) return data;
  const back: WeaponInstance[] = [];
  for (const o of data.operators) {
    if (!dead.includes(o.id) || !o.weapon) continue;
    const w = recoverGun({ ...o.weapon, record: o.weapon.record?.map((r) => ({ ...r })) }, o.callsign ?? `#${o.id}`);
    if (w && !data.inventoryWeapons.some((x) => x.uid === w.uid)) back.push(w);
  }
  return { ...data, operators: data.operators.filter((o) => !dead.includes(o.id)), inventoryWeapons: [...data.inventoryWeapons, ...back] };
}

// ---------------------------------------------------------------- the supply truck
export interface TruckOffer {
  id: string;
  price: number;
  /** a named gun that was left behind: on this truck only */
  missed?: boolean;
}
export interface GunState {
  /** standing at FOB Anchor since the last captured district; null = gone or sold out */
  truck: { offers: TruckOffer[] } | null;
  /** rare guns already bought: a second one never comes */
  bought: string[];
  /** named guns left behind in a district that has been taken, waiting for their one truck */
  missed: string[];
  /** the emplacement for the first counterattack beaten back */
  m2?: boolean;
  /** ศบฟ. has handed over the SPEAR (the scene plays before the gun is shown) */
  spear?: boolean;
  /** guns to be shown on the city map */
  reveals: GunReveal[];
}
export interface GunReveal {
  id: string;
  /** where it came from, in the player's words */
  from: string;
}
export const newGunState = (): GunState => ({ truck: null, bought: [], missed: [], reveals: [] });

/** what the next truck brings: rare guns nobody bought yet, and at most one named gun that was left behind */
export function rollTruck(g: GunState, owns: (id: string) => boolean, rnd = Math.random): GunState['truck'] {
  const pool = RARE_GUNS.filter((id) => !g.bought.includes(id) && !owns(id)) as string[];
  const offers: TruckOffer[] = [];
  while (pool.length && offers.length < GUN_RULES.TRUCK_SHOWS) {
    const [id] = pool.splice(Math.floor(rnd() * pool.length), 1);
    offers.push({ id, price: WEAPON_BY_ID[id].cost });
  }
  const missed = g.missed.find((id) => !owns(id));
  if (missed) offers.push({ id: missed, price: GUN_RULES.MISSED_PRICE, missed: true });
  return offers.length ? { offers } : null;
}

if (WEAPONS.some((w) => oneOfAKind(w.id) && !GUN_LORE[w.id])) throw new Error('guns.ts: a one-of-a-kind gun has no lore');
