/**
 * THERMAL-9 backend (Cloudflare Worker). Static game files are served by the ASSETS binding;
 * this script only answers /api/*.
 *
 *   POST /api/login   {username, password}      -> sets the session cookie
 *   POST /api/logout
 *   GET  /api/me                                -> {user} | 401
 *   GET  /api/pc-build                          -> {version, url} of the newest published Windows installer | 404
 *   GET  /api/save                              -> {data, updatedAt} (this user's cloud save)
 *   PUT  /api/save    {data, updatedAt}         -> stores it (last write wins)
 *   GET  /api/admin/users                        (admin) list accounts + progress
 *   POST /api/admin/users {username,password,role} (admin) create / reset password
 *   DELETE /api/admin/users/:name                (admin) remove account (+ its save)
 *   DELETE /api/admin/saves/:name                (admin) wipe a player's save
 *
 * Storage: D1 database bound as DB. Tables are created on first request (no migration step).
 * Passwords are stored only as PBKDF2-SHA256 hashes. Nothing secret lives in the repo:
 * the first accounts come from the SEED_USERS secret (see DEPLOY.md), set in the Cloudflare dashboard.
 *
 * Google / Discord login (next patch) plug in through the `identities` table: one user can own
 * several identities (provider + provider id), so a beta account can later be linked to Google.
 */

interface D1Result<T> { results: T[] }
interface D1Stmt { bind(...v: unknown[]): D1Stmt; first<T = Record<string, unknown>>(): Promise<T | null>; all<T = Record<string, unknown>>(): Promise<D1Result<T>>; run(): Promise<unknown> }
interface D1 { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<unknown>; exec(sql: string): Promise<unknown> }
interface Env {
  DB: D1;
  ASSETS: { fetch(req: Request): Promise<Response> };
  /** "admin:pass:admin,beta1:pass,..." or JSON [{username,password,role}] â€” only read to seed an empty table */
  SEED_USERS?: string;
}

// Kept modest: the Workers free plan allows ~10 ms CPU per request and PBKDF2 runs on that budget
const PBKDF2_ITER = 10_000;
const SESSION_DAYS = 30;
const MAX_SAVE_BYTES = 900_000;
const enc = new TextEncoder();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_salt TEXT, pass_hash TEXT,
  role TEXT NOT NULL DEFAULT 'player',
  created_at INTEGER NOT NULL, last_login INTEGER
);
CREATE TABLE IF NOT EXISTS identities (
  provider TEXT NOT NULL, provider_id TEXT NOT NULL, user_id INTEGER NOT NULL, email TEXT,
  PRIMARY KEY (provider, provider_id)
);
CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL, best_wave INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`;

// ---------------------------------------------------------------- helpers
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer)));
const b64url = (buf: ArrayBuffer | Uint8Array) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/**
 * pass_salt is stored as "<iterations>:<salt b64>" (a bare salt means the old 100k setting).
 * Seed accounts are stored with pass_salt = 'seed' and no hash: their first login is checked against
 * the SEED_USERS secret and hashed then â€” one hash per request keeps us inside the free plan's CPU budget.
 */
async function hashPassword(password: string, stored?: string) {
  let iter = PBKDF2_ITER;
  let saltB64 = stored;
  if (stored && stored.includes(':')) {
    const [i, s] = stored.split(':');
    iter = Number(i) || PBKDF2_ITER;
    saltB64 = s;
  } else if (stored) iter = 100_000;
  const salt = saltB64 ? fromB64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return { salt: `${iter}:${b64(salt)}`, hash: b64(bits) };
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

let ready: Promise<void> | null = null;
async function init(env: Env) {
  ready ??= (async () => {
    for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await env.DB.prepare(stmt).run();
    // Apply SEED_USERS whenever its value changes (fingerprint kept in config). This also repairs a
    // first boot that ran before the secret existed, or with a typo in it. Accounts added later in
    // the admin console are untouched unless the same name is in the seed.
    if (env.SEED_USERS && env.SEED_USERS.trim()) {
      const fp = b64(await crypto.subtle.digest('SHA-256', enc.encode(env.SEED_USERS.trim())));
      const seen = await env.DB.prepare("SELECT v FROM config WHERE k = 'seed_fp'").first<{ v: string }>();
      if (seen?.v !== fp) {
        for (const u of parseSeed(env.SEED_USERS))
          if (u.username && u.password)
            await env.DB.prepare(
              `INSERT INTO users (username, pass_salt, pass_hash, role, created_at) VALUES (?, 'seed', '', ?, ?)
               ON CONFLICT(username) DO UPDATE SET pass_salt = 'seed', pass_hash = '', role = excluded.role`
            ).bind(u.username, u.role === 'admin' ? 'admin' : 'player', Date.now()).run();
        await env.DB.prepare("INSERT INTO config (k, v) VALUES ('seed_fp', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(fp).run();
      }
    }
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}
function parseSeed(raw: string): { username: string; password: string; role: string }[] {
  // tolerate a value pasted with surrounding quotes / backticks or spaces
  const t = raw.trim().replace(/^[`'"]+|[`'"]+$/g, '').trim();
  if (t.startsWith('[')) return JSON.parse(t);
  return t.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const [username, password, role] = entry.split(':').map((x) => (x ?? '').trim());
    return { username, password, role: (role || 'player').toLowerCase() };
  });
}
async function upsertUser(env: Env, username: string, password: string, role: string) {
  const { salt, hash } = await hashPassword(password);
  await env.DB.prepare(
    `INSERT INTO users (username, pass_salt, pass_hash, role, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(username) DO UPDATE SET pass_salt = excluded.pass_salt, pass_hash = excluded.pass_hash, role = excluded.role`
  ).bind(username, salt, hash, role === 'admin' ? 'admin' : 'player', Date.now()).run();
}

/** HMAC key for session tokens: generated once and kept in the database (never in the repo) */
let hmacKey: Promise<CryptoKey> | null = null;
function sessionKey(env: Env) {
  hmacKey ??= (async () => {
    let row = await env.DB.prepare("SELECT v FROM config WHERE k = 'session_key'").first<{ v: string }>();
    if (!row) {
      await env.DB.prepare("INSERT OR IGNORE INTO config (k, v) VALUES ('session_key', ?)").bind(b64(crypto.getRandomValues(new Uint8Array(32)))).run();
      row = await env.DB.prepare("SELECT v FROM config WHERE k = 'session_key'").first<{ v: string }>();
    }
    return crypto.subtle.importKey('raw', fromB64(row!.v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  })();
  return hmacKey;
}
interface Session { uid: number; name: string; role: string; exp: number }
async function signSession(env: Env, s: Session) {
  const body = b64url(enc.encode(JSON.stringify(s)));
  const sig = await crypto.subtle.sign('HMAC', await sessionKey(env), enc.encode(body));
  return body + '.' + b64url(sig);
}
async function readSession(env: Env, req: Request): Promise<Session | null> {
  const m = /(?:^|;\s*)t9s=([^;]+)/.exec(req.headers.get('cookie') || '');
  if (!m) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig) return null;
  const pad = (s: string) => s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const ok = await crypto.subtle.verify('HMAC', await sessionKey(env), fromB64(pad(sig)), enc.encode(body));
  if (!ok) return null;
  const s = JSON.parse(new TextDecoder().decode(fromB64(pad(body)))) as Session;
  return s.exp > Date.now() ? s : null;
}
const cookie = (value: string, maxAge: number) => `t9s=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

// ---------------------------------------------------------------- newest PC installer
const RELEASES = 'https://github.com/mutesonix/thermal9/releases';
/** Reads the same feed as the in-game updater, so the web button and the updater always agree. Browsers can't (no CORS). */
async function pcBuild(): Promise<Response> {
  const init = { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 300, '400-599': 30 } } };
  const feed = await fetch(`${RELEASES}/latest/download/latest.json`, init as RequestInit);
  const version = feed.ok ? ((await feed.json()) as { version?: string }).version?.replace(/^v/, '') : undefined;
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return json({ error: 'no_release' }, 404);
  return json({ version, url: `${RELEASES}/download/v${version}/THERMAL-9_${version}_x64-setup.exe` });
}

// ---------------------------------------------------------------- routes
async function api(req: Request, env: Env, url: URL): Promise<Response> {
  await init(env);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method;

  if (path === '/api/login' && method === 'POST') {
    const { username, password } = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
    if (!username || !password) return json({ error: 'missing' }, 400);
    const u = await env.DB.prepare('SELECT id, username, pass_salt, pass_hash, role FROM users WHERE username = ?').bind(username.trim()).first<{ id: number; username: string; pass_salt: string; pass_hash: string; role: string }>();
    if (u && u.pass_salt === 'seed') {
      // first login of a seeded account: compare with the secret, then store a real hash
      const seed = parseSeed(env.SEED_USERS || '').find((x) => x.username === u.username);
      if (!seed || !safeEqual(seed.password, password)) return json({ error: 'invalid' }, 401);
      await upsertUser(env, u.username, password, u.role);
    } else {
      // hash even when the user is unknown so timing does not reveal which names exist
      const check = await hashPassword(password, u?.pass_salt || `${PBKDF2_ITER}:${b64(new Uint8Array(16))}`);
      if (!u || !u.pass_hash || !safeEqual(check.hash, u.pass_hash)) return json({ error: 'invalid' }, 401);
    }
    await env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(Date.now(), u.id).run();
    const token = await signSession(env, { uid: u.id, name: u.username, role: u.role, exp: Date.now() + SESSION_DAYS * 864e5 });
    return json({ user: { name: u.username, role: u.role } }, 200, { 'set-cookie': cookie(token, SESSION_DAYS * 86400) });
  }
  if (path === '/api/logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });

  // Setup check (no secrets): is the database there, how many accounts, is SEED_USERS visible to the Worker
  if (path === '/api/health') {
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
    const admins = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").first<{ n: number }>();
    return json({ ok: true, users: n?.n ?? 0, admins: admins?.n ?? 0, seedUsersSet: !!env.SEED_USERS?.trim() });
  }

  const s = await readSession(env, req);
  if (!s) return json({ error: 'auth' }, 401);

  if (path === '/api/me') return json({ user: { name: s.name, role: s.role } });

  if (path === '/api/save') {
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT data, updated_at FROM saves WHERE user_id = ?').bind(s.uid).first<{ data: string; updated_at: number }>();
      return json(row ? { data: JSON.parse(row.data), updatedAt: row.updated_at } : { data: null, updatedAt: 0 });
    }
    if (method === 'PUT') {
      const text = await req.text();
      if (text.length > MAX_SAVE_BYTES) return json({ error: 'too_large' }, 413);
      const { data, updatedAt } = JSON.parse(text) as { data: Record<string, string>; updatedAt: number };
      let best = 0;
      try {
        best = JSON.parse(data['thermal9.meta.v1'] || '{}').bestWave || 0;
      } catch {
        /* ignore */
      }
      await env.DB.prepare(
        `INSERT INTO saves (user_id, data, updated_at, best_wave) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, best_wave = excluded.best_wave`
      ).bind(s.uid, JSON.stringify(data), updatedAt || Date.now(), best).run();
      return json({ ok: true });
    }
  }

  if (path.startsWith('/api/admin/')) {
    if (s.role !== 'admin') return json({ error: 'forbidden' }, 403);
    if (path === '/api/admin/users' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT u.username, u.role, u.created_at, u.last_login, s.updated_at AS save_at, s.best_wave
         FROM users u LEFT JOIN saves s ON s.user_id = u.id ORDER BY u.role = 'admin' DESC, u.username`
      ).all();
      return json({ users: rows.results });
    }
    if (path === '/api/admin/users' && method === 'POST') {
      const { username, password, role } = (await req.json().catch(() => ({}))) as { username?: string; password?: string; role?: string };
      if (!username || !/^[A-Za-z0-9_.-]{2,24}$/.test(username) || !password || password.length < 6) return json({ error: 'invalid' }, 400);
      await upsertUser(env, username, password, role || 'player');
      return json({ ok: true });
    }
    const del = /^\/api\/admin\/(users|saves)\/([^/]+)$/.exec(path);
    if (del && method === 'DELETE') {
      const name = decodeURIComponent(del[2]);
      const u = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(name).first<{ id: number }>();
      if (!u) return json({ error: 'not_found' }, 404);
      if (del[1] === 'users' && name.toLowerCase() === s.name.toLowerCase()) return json({ error: 'self' }, 400);
      const stmts = [env.DB.prepare('DELETE FROM saves WHERE user_id = ?').bind(u.id)];
      if (del[1] === 'users') stmts.push(env.DB.prepare('DELETE FROM identities WHERE user_id = ?').bind(u.id), env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id));
      await env.DB.batch(stmts);
      return json({ ok: true });
    }
  }
  return json({ error: 'not_found' }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        // public and needs no database
        if (url.pathname === '/api/pc-build') return await pcBuild();
        return await api(req, env, url);
      } catch (e) {
        return json({ error: 'server', detail: String(e) }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
};
