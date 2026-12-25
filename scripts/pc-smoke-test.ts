// Starts the installed Windows game and checks that it really is the build we just made: the loading screen
// (data-build attribute) or the menu must carry this version and this commit. It also checks that every model in
// public/models/src loads: a model that does not is quietly replaced by an old stand-in, so the game would still start. Used by .github/workflows/release-pc.yml before a release goes out.
//   bun scripts/pc-smoke-test.ts <path to thermal9.exe> <version> <screenshot.png> [commit, default: HEAD]
// The game must already be allowed to open debugging port 9222 (the workflow sets the WebView2 policy for that).
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [exe, version, shot, commit] = process.argv.slice(2);
const sha = commit || execSync('git rev-parse --short HEAD').toString().trim();
const PORT = 9222;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const game = spawn(exe, [], { stdio: 'ignore' });
let exited: number | null | undefined;
game.on('exit', (code) => (exited = code));

async function connect() {
  let last = 'nothing answers on the debugging port';
  for (let i = 0; i < 60; i++) {
    if (exited !== undefined) throw new Error(`the game closed by itself (exit code ${exited})`);
    try {
      const pages = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()) as { type: string; url: string; webSocketDebuggerUrl: string }[];
      const page = pages.find((p) => p.type === 'page' && p.url.includes('tauri.localhost'));
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
        return ws;
      }
    } catch (e) {
      last = String(e); // not up yet
    }
    await sleep(1000);
  }
  throw new Error(`could not reach the game window within 60 s (${last})`);
}

let failed = '';
try {
  const ws = await connect();
  let id = 0;
  // what the game's loader reports (loadOptionalGlb in src/render/glbWorld.ts)
  const loaded = new Set<string>();
  const missing = new Set<string>();
  ws.addEventListener('message', (e: MessageEvent) => {
    const m = JSON.parse(String(e.data));
    if (m.method !== 'Runtime.consoleAPICalled') return;
    const [, ok, bad] = /^\[GLB\] (?:loaded (\S+)|(?:failed to load )?(\S+\.glb)(?: not found)?, keeping)/.exec(String(m.params.args[0]?.value ?? '')) ?? [];
    if (ok) loaded.add(ok);
    if (bad) missing.add(bad);
  });
  const call = (method: string, params: object = {}) =>
    new Promise<any>((resolve, reject) => {
      const mine = ++id;
      const timer = setTimeout(() => reject(new Error(`${method}: no answer in 60 s`)), 60_000);
      const onMessage = (e: MessageEvent) => {
        const m = JSON.parse(String(e.data));
        if (m.id !== mine) return;
        clearTimeout(timer);
        ws.removeEventListener('message', onMessage);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      };
      ws.addEventListener('message', onMessage);
      ws.send(JSON.stringify({ id: mine, method, params }));
    });

  await call('Runtime.enable'); // also sends the messages from before we connected

  let text = '';
  let found = false;
  const deadline = Date.now() + 120_000; // loading without a graphics card is slow
  while (!found && Date.now() < deadline) {
    const r = await call('Runtime.evaluate', { expression: `document.body.innerText + ' ' + (document.querySelector('[data-build]')?.dataset.build ?? '')`, returnByValue: true });
    text = String(r.result.value ?? '');
    const lower = text.toLowerCase();
    found = lower.includes(`v${version}`) && lower.includes(sha.toLowerCase());
    if (!found) await sleep(1000);
  }
  const models = fs.readdirSync('public/models/src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.glb'))
    .map((f) => f.split(path.sep).join('/'));
  const waiting = () => models.filter((f) => !loaded.has(f));
  const modelsBy = Date.now() + 300_000;
  while (found && !missing.size && waiting().length && Date.now() < modelsBy) await sleep(1000);

  const png = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(shot, Buffer.from(png.data, 'base64'));
  if (!found) throw new Error(`v${version} (${sha}) is not in the page. The game shows:\n${text.slice(0, 500)}`);
  if (exited !== undefined) throw new Error(`the game closed by itself (exit code ${exited})`);
  if (waiting().length) throw new Error(`the installed game does not use ${waiting().length} of ${models.length} models, so players would see old stand-ins: ${waiting().join(', ')}`);
  console.log(`OK: the installed game runs, shows v${version}, commit ${sha}, and loaded all ${models.length} models`);
} catch (e) {
  failed = e instanceof Error ? e.message : String(e);
}
game.kill();
if (failed) {
  console.log(`::error::${failed.replace(/\n/g, '%0A')}`);
  process.exit(1);
}
process.exit(0);
