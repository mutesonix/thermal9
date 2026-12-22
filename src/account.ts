import { isTauriDesktop } from './updater';

/**
 * Accounts + cloud save (client side). Talks to worker/index.ts.
 *
 * The game keeps saving to localStorage exactly as before (keys starting with "thermal9.").
 * This module mirrors those keys to the player's account:
 *   - at boot, after login: pull the cloud copy into localStorage (before the game reads it)
 *   - while playing: push whenever the local keys change (checked every few seconds and when the tab hides)
 * A device remembers whose data it holds ("thermal9.owner"); a different player logging in starts clean.
 *
 * Dev server (no Worker behind it): /api answers with index.html, so accounts are skipped entirely.
 */
export interface AccountUser {
  name: string;
  role: 'admin' | 'player' | 'guest';
  /** this device holds the account's data but there is no live session: progress stays local until they sign in */
  signedOut?: boolean;
}

/**
 * Sign-in page before the game (Tawan, 2026-12-22: off for now). false = everyone goes straight in: a live
 * session keeps its cloud save, everybody else plays from the save on this device. The page itself is still
 * reachable from the small SIGN IN link in the menu footer. Set to true to put it back in front of the game.
 */
const LOGIN_GATE: boolean = false;

/**
 * Guest play (Tawan): no account, progress stays on this device only (never sent to the server).
 * The device is marked with this owner so a guest who comes back lands straight in the game, and a
 * real sign-in later starts that account's own save (guest progress is not merged into it).
 */
const GUEST_OWNER = '__guest__';
const WANT_LOGIN = 'thermal9-want-login'; // sessionStorage: a guest asked for the sign-in screen
// guest progress set aside while an account uses this device (not a "thermal9." key, so it never syncs)
const GUEST_BACKUP = 'thermal9-guest-backup';
export const isGuest = () => current?.role === 'guest';

export function playAsGuest(): AccountUser {
  const owner = localStorage.getItem(OWNER_KEY);
  if (owner !== GUEST_OWNER) {
    if (owner) clearLocal(); // an unowned save (from before accounts) is simply taken over
    try {
      const kept = JSON.parse(localStorage.getItem(GUEST_BACKUP) || 'null') as Record<string, string> | null;
      if (kept) for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
    } catch {
      /* unreadable backup: start clean */
    }
    localStorage.setItem(OWNER_KEY, GUEST_OWNER);
  }
  localStorage.removeItem(GUEST_BACKUP);
  current = { name: 'GUEST', role: 'guest' };
  return current;
}

/** Play from what this device holds, without a session. Never wipes: an account's local save stays that account's. */
export function playLocal(): AccountUser {
  const owner = localStorage.getItem(OWNER_KEY);
  if (!owner || owner === GUEST_OWNER) return playAsGuest();
  current = { name: owner, role: 'player', signedOut: true };
  return current;
}

/** from the main menu footer: show the sign-in screen once */
export function guestToLogin() {
  sessionStorage.setItem(WANT_LOGIN, '1');
  location.reload();
}
export type BootState = { mode: 'dev' } | { mode: 'login' } | { mode: 'user'; user: AccountUser; offline?: boolean };

const OWNER_KEY = 'thermal9.owner';
const STAMP_KEY = 'thermal9.cloudStamp';
const SYNC_PREFIX = 'thermal9.';
const NOT_SYNCED = new Set([OWNER_KEY, STAMP_KEY]);

let current: AccountUser | null = null;
export const currentUser = () => current;

async function apiJson(path: string, init?: RequestInit) {
  const res = await fetch(path, { credentials: 'same-origin', ...init, headers: { 'content-type': 'application/json', ...(init?.headers || {}) } });
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) return { status: -1, body: null as unknown };
  return { status: res.status, body: (await res.json()) as unknown };
}

function localSnapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(SYNC_PREFIX) && !NOT_SYNCED.has(k)) out[k] = localStorage.getItem(k)!;
  }
  return out;
}
function clearLocal() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(SYNC_PREFIX)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
}

/** Decide what to show before the game mounts */
export async function bootAccount(): Promise<BootState> {
  // Standalone PC tester builds run offline-first with persistent Local Save
  if (isTauriDesktop()) return { mode: 'dev' };
  try {
    const me = await apiJson('/api/me');
    if (me.status === -1) return { mode: 'dev' };
    if (me.status === 401) {
      const wantLogin = !!sessionStorage.getItem(WANT_LOGIN);
      sessionStorage.removeItem(WANT_LOGIN);
      // a returning guest goes straight back in, unless they just asked to sign in
      if (!wantLogin && (!LOGIN_GATE || localStorage.getItem(OWNER_KEY) === GUEST_OWNER)) return { mode: 'user', user: playLocal() };
      return { mode: 'login' };
    }
    if (me.status === 200) {
      const user = (me.body as { user: AccountUser }).user;
      await adoptUser(user);
      return { mode: 'user', user };
    }
  } catch {
    // no network: let the last player on this device keep playing offline
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner === GUEST_OWNER) return { mode: 'user', user: playAsGuest(), offline: true };
    if (owner) {
      current = { name: owner, role: 'player' };
      return { mode: 'user', user: current, offline: true };
    }
    if (import.meta.env.DEV) return { mode: 'dev' };
  }
  if (!LOGIN_GATE) return { mode: 'user', user: playLocal(), offline: true };
  return { mode: 'login' };
}

export async function login(username: string, password: string): Promise<{ ok: true; user: AccountUser } | { ok: false; error: string }> {
  try {
    const r = await apiJson('/api/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    if (r.status === 200) {
      const user = (r.body as { user: AccountUser }).user;
      await adoptUser(user);
      return { ok: true, user };
    }
    return { ok: false, error: r.status === 401 ? 'invalid' : 'server' };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

export async function logout() {
  await pushNow().catch(() => undefined);
  await apiJson('/api/logout', { method: 'POST' }).catch(() => undefined);
  clearLocal();
  location.reload();
}

/** Make localStorage hold this user's data, newest copy wins */
async function adoptUser(user: AccountUser) {
  current = user;
  if (localStorage.getItem(OWNER_KEY)?.toLowerCase() !== user.name.toLowerCase()) {
    // a guest signing in: their progress is not merged into the account, but it is kept for the next guest session
    const guest = localStorage.getItem(OWNER_KEY) === GUEST_OWNER ? JSON.stringify(localSnapshot()) : null;
    clearLocal();
    if (guest) localStorage.setItem(GUEST_BACKUP, guest);
    localStorage.setItem(OWNER_KEY, user.name);
  }
  const localStamp = Number(localStorage.getItem(STAMP_KEY) || 0);
  try {
    const r = await apiJson('/api/save');
    if (r.status !== 200) return;
    const { data, updatedAt } = r.body as { data: Record<string, string> | null; updatedAt: number };
    if (data && updatedAt > localStamp) {
      for (const k of Object.keys(localSnapshot())) localStorage.removeItem(k);
      for (const [k, v] of Object.entries(data)) if (k.startsWith(SYNC_PREFIX)) localStorage.setItem(k, v);
      localStorage.setItem(STAMP_KEY, String(updatedAt));
    } else if (!data || updatedAt < localStamp) {
      void pushNow(); // this device has newer progress (e.g. played offline)
    }
  } catch {
    /* offline: keep local */
  } finally {
    lastPushed = JSON.stringify(localSnapshot());
    startSync();
  }
}

let lastPushed = '';
let pushing: Promise<void> | null = null;
export function pushNow(keepalive = false): Promise<void> {
  if (!current || current.role === 'guest' || current.signedOut) return Promise.resolve();
  const snap = localSnapshot();
  const text = JSON.stringify(snap);
  if (text === lastPushed) return Promise.resolve();
  const updatedAt = Date.now();
  pushing = fetch('/api/save', {
    method: 'PUT',
    credentials: 'same-origin',
    keepalive,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ data: snap, updatedAt }),
  })
    .then((res) => {
      if (res.ok) {
        lastPushed = text;
        localStorage.setItem(STAMP_KEY, String(updatedAt));
      }
    })
    .catch(() => undefined)
    .finally(() => (pushing = null));
  return pushing;
}

let syncing = false;
function startSync() {
  if (syncing) return;
  syncing = true;
  window.setInterval(() => {
    if (!pushing) void pushNow();
  }, 8000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void pushNow(true);
  });
  window.addEventListener('online', () => void pushNow());
}

// ---------------------------------------------------------------- admin
export interface AdminUserRow {
  username: string;
  role: string;
  created_at: number;
  last_login: number | null;
  save_at: number | null;
  best_wave: number | null;
}
export async function adminListUsers(): Promise<AdminUserRow[]> {
  const r = await apiJson('/api/admin/users');
  return r.status === 200 ? (r.body as { users: AdminUserRow[] }).users : [];
}
export async function adminSaveUser(username: string, password: string, role: string) {
  const r = await apiJson('/api/admin/users', { method: 'POST', body: JSON.stringify({ username, password, role }) });
  return r.status === 200;
}
export async function adminDelete(kind: 'users' | 'saves', username: string) {
  const r = await apiJson(`/api/admin/${kind}/${encodeURIComponent(username)}`, { method: 'DELETE' });
  return r.status === 200;
}
