/**
 * Profile save slots: 3 per player (Tawan, 2026-12-17).
 *
 * A slot is a whole play-through: campaign, squad, FOB, Command upgrades / medals, Vault, Endless unlock,
 * and the auto + manual operation saves. The game code keeps reading and writing its usual
 * `thermal9.*` keys; those keys always hold the ACTIVE slot ("live" copy). The other slots sit parked as one
 * JSON blob each under `thermal9.slot.<n>`. Switching parks the live keys, unparks the target, then reloads
 * so every module cache (engine, campaign, meta) starts clean.
 *
 * Because parked slots are ordinary `thermal9.*` keys, account.ts mirrors all 3 slots to the cloud save with
 * no server change. Existing progress (from before slots) simply is slot 1.
 */
import { pushNow } from '../account';
import { COMMANDER_RANKS, fixSquadNames, rankIndex, type CampaignState } from './campaign';

export const SLOT_COUNT = 3;
const ACTIVE_KEY = 'thermal9.slot.active';
const PARK = (n: number) => `thermal9.slot.${n}`;
const NAME_KEY = 'thermal9.slot.name';

/** keys that belong to a play-through (everything else, e.g. intro seen / account stamp, is per device) */
const SCOPED = ['thermal9.save.v1.', 'thermal9.campaign.v1', 'thermal9.campaignCompleted', 'thermal9.meta.v1', 'thermal9.blacksite.day', 'thermal9.coach.v1', 'thermal9.guide.v1', NAME_KEY, 'thermal9.slot.lastPlayed'];
const isScoped = (k: string) => SCOPED.some((p) => k === p || k.startsWith(p));

interface Parked {
  parkedAt: number;
  keys: Record<string, string>;
}

export interface SlotSummary {
  n: number;
  active: boolean;
  empty: boolean;
  name: string;
  lastPlayed: number | null;
  campaign: null | { held: number; total: number; turn: number; rank: string; rankTh: string; won: boolean; squad: string[]; inOp: string | null };
  endless: null | { wave: number; savedAt: number };
  medals: number;
  bestWave: number;
  endlessUnlocked: boolean;
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function activeSlot(): number {
  const n = Number(safe(() => localStorage.getItem(ACTIVE_KEY), null));
  return n >= 1 && n <= SLOT_COUNT ? n : 1;
}

function liveKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (isScoped(k)) out[k] = localStorage.getItem(k)!;
  }
  return out;
}

function readParked(n: number): Parked | null {
  return safe(() => {
    const raw = localStorage.getItem(PARK(n));
    return raw ? (JSON.parse(raw) as Parked) : null;
  }, null);
}

function keysOf(n: number): Record<string, string> {
  return n === activeSlot() ? liveKeys() : readParked(n)?.keys ?? {};
}

function parse<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  return safe(() => JSON.parse(raw) as T, null);
}

export function slotSummary(n: number): SlotSummary {
  const k = keysOf(n);
  const active = n === activeSlot();
  type Camp = { zones: { status: string }[]; turn: number; xp: number; won: boolean; roster: { operators?: { callsign?: string }[] } | null; active: { op: { name: string } } | null };
  const camp = parse<Camp>(k['thermal9.campaign.v1']);
  fixSquadNames(camp?.roster);
  const meta = parse<{ medals?: number; bestWave?: number }>(k['thermal9.meta.v1']);
  const saves = ['auto', 'manual']
    .map((s) => parse<{ wave: number; savedAt: number }>(k['thermal9.save.v1.' + s]))
    .filter((s): s is { wave: number; savedAt: number } => !!s && typeof s.wave === 'number');
  const endless = saves.sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;
  const ri = camp ? rankIndex(camp.xp ?? 0) : 0;
  const rank = COMMANDER_RANKS[ri];
  const lastPlayed = Number(k['thermal9.slot.lastPlayed']) || (active ? null : readParked(n)?.parkedAt ?? null) || endless?.savedAt || null;
  return {
    n,
    active,
    empty: !camp && !endless && !meta,
    name: k[NAME_KEY] || `OPERATION ${String(n).padStart(2, '0')}`,
    lastPlayed,
    campaign: camp
      ? {
          held: camp.zones.filter((z) => z.status !== 'enemy').length,
          total: camp.zones.length,
          turn: camp.turn,
          rank: rank?.code ?? '',
          rankTh: rank?.th ?? '',
          won: !!camp.won,
          squad: (camp.roster?.operators ?? []).map((o) => o.callsign ?? '').filter(Boolean),
          inOp: camp.active?.op.name ?? null,
        }
      : null,
    endless,
    medals: meta?.medals ?? 0,
    bestWave: meta?.bestWave ?? 0,
    endlessUnlocked: k['thermal9.campaignCompleted'] === '1' || !!camp?.won,
  };
}

/** the campaign saved in slot n, parked or live (read-only copy, for the slot screen's map) */
export function slotCampaign(n: number): CampaignState | null {
  const c = parse<CampaignState>(keysOf(n)['thermal9.campaign.v1']);
  return c && c.v === 1 && Array.isArray(c.zones) ? c : null;
}

/** switchSlot reloads the page: this tells the reloaded game to skip the title card and open that slot's menu */
const OPEN_HUB = 'thermal9-open-hub';
export const OPENED_BY_SWITCH = safe(() => {
  const v = sessionStorage.getItem(OPEN_HUB) === '1';
  sessionStorage.removeItem(OPEN_HUB);
  return v;
}, false);

export const allSlots = () => Array.from({ length: SLOT_COUNT }, (_, i) => slotSummary(i + 1));

/** stamp the active slot as played now (called when an op starts or the game saves) */
export function touchActiveSlot() {
  safe(() => localStorage.setItem('thermal9.slot.lastPlayed', String(Date.now())), undefined);
}

export function renameActiveSlot(name: string) {
  const v = name.trim().slice(0, 24);
  safe(() => (v ? localStorage.setItem(NAME_KEY, v) : localStorage.removeItem(NAME_KEY)), undefined);
}

/** make slot n the live one; reloads the page unless n is already active */
export async function switchSlot(n: number) {
  const cur = activeSlot();
  if (n === cur || n < 1 || n > SLOT_COUNT) return;
  const live = liveKeys();
  const target = readParked(n)?.keys ?? {};
  try {
    localStorage.setItem(PARK(cur), JSON.stringify({ parkedAt: Date.now(), keys: live } satisfies Parked));
    for (const key of Object.keys(live)) localStorage.removeItem(key);
    for (const [key, v] of Object.entries(target)) localStorage.setItem(key, v);
    localStorage.removeItem(PARK(n));
    localStorage.setItem(ACTIVE_KEY, String(n));
  } catch {
    return; // storage full / unavailable: stay on the current slot
  }
  await safe(() => pushNow(), Promise.resolve());
  safe(() => sessionStorage.setItem(OPEN_HUB, '1'), undefined);
  location.reload();
}

/** wipe slot n (the caller confirms first). The active slot is cleared in place and the page reloads. */
export async function deleteSlot(n: number) {
  if (n === activeSlot()) {
    for (const key of Object.keys(liveKeys())) localStorage.removeItem(key);
    await safe(() => pushNow(), Promise.resolve());
    location.reload();
    return;
  }
  safe(() => localStorage.removeItem(PARK(n)), undefined);
  await safe(() => pushNow(), Promise.resolve());
}
