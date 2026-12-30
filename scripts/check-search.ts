// Headless check of searching the alleys (src/game/search.ts), the optional missions and จ่าศักดิ์'s house.
//   bun run check:search        (exit 1 on any failure)
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
// same run every time
let seed = 23;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const { SIDE_OPS } = await import('../src/game/sideops');
const { FINDS, SEARCH_RULES, openFind, troubleChance } = await import('../src/game/search');
const { SAK_GUN } = await import('../src/game/guns');
const C = await import('../src/game/campaign');
const S = await import('../src/game/story');
type Op = import('../src/game/sideops').SideOpId;
type Kind = import('../src/game/search').FindKind;

const DT = 1 / 30;
const errors: string[] = [];
const ok = (yes: boolean, msg: string) => {
  if (!yes && !errors.includes(msg)) errors.push(msg);
};
SIDE_OPS.salvage.unlockWave = 1;

/** a strong squad nobody can kill, so that only the search itself is tested */
function start(id: Op, day = 6) {
  const e: any = new GameEngine();
  e.wave = day;
  e.operators = ['M4', 'M4', 'M249'].map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i * 7 + 3));
  for (const o of e.operators) o.level = 6;
  e.ammoStock = 60;
  if (id !== 'salvage') e.sideOpBlock = () => null;
  ok(e.startSideOp(id, e.operators.map((o: any) => o.id)), `${id} does not start`);
  return e;
}
/** runs until the op asks, ends, or `secs` pass; the team stays alive */
function until(e: any, stage: string, secs = 90) {
  for (let t = 0; t < secs && e.sideOp && e.sideOp.search.stage !== stage; t += DT) {
    for (const o of e.operators) o.hp = Math.max(o.hp, 60);
    e.advanceFrame(DT);
  }
  return e.sideOp?.search.stage === stage;
}

// ---- where the finds lie: the same on the same map, on the walkable side of a wall, in order, the crate last
for (const id of ['salvage', 'home'] as Op[])
  for (let i = 0; i < 25; i++) {
    const e = start(id);
    const s = e.sideOp;
    const q = s.search;
    ok(q.spots.length >= (id === 'home' ? SEARCH_RULES.HOME_SPOTS : SEARCH_RULES.SPOTS), `${id}: too few finds`);
    q.spots.forEach((p: any, k: number) => {
      ok(k === 0 || p.along > q.spots[k - 1].along + 2, `${id}: finds on top of each other`);
      ok(p.along < q.end, `${id}: a find past the end`);
      ok(Math.hypot(p.stand.x - p.x, p.stand.z - p.z) < 2.2, `${id}: the opener stands away from the find`);
      ok(k === q.spots.length - 1 || p.kind !== 'crate', `${id}: the crate is not last`);
    });
  }

// ---- the fight waits for the answer, walking on costs nothing, opening makes noise
{
  const e = start('salvage');
  ok(until(e, 'ask'), 'the team never stops at the first find');
  const at = e.sideOp.elapsed;
  const bodies = e.enemies.length;
  for (let i = 0; i < 300; i++) e.advanceFrame(DT);
  ok(e.sideOp.elapsed === at && e.enemies.length === bodies, 'the fight goes on while the player decides');
  e.chooseSearch(null);
  ok(e.sideOp.search.at === 1 && e.sideOp.search.noise === 0 && e.sideOp.search.spots[0].state === 'skipped', 'walking on is not free');
  ok(until(e, 'ask'), 'the team never reaches the second find');
  const who = e.operators[1];
  e.chooseSearch(who.id);
  ok(e.sideOp.search.opener === who.id, 'somebody else opens it');
  ok(until(e, 'walk', 30) && e.sideOp.search.noise > 0 && e.sideOp.search.last, 'opening never ends');
  // pulling out keeps half
  Object.assign(e.sideOp.search.found, { salvage: 100, parts: 4, mags: 0, medkits: 0 });
  const [scrap, parts] = [e.scrap, e.parts];
  e.withdrawSideOp();
  ok(e.scrap - scrap === 50 && e.parts - parts === 2, 'pulling out does not keep half of what was found');
}
// ---- the opener dies with the hands in it: somebody else is asked, the find is still there
{
  const e = start('salvage');
  until(e, 'ask');
  const who = e.operators[0];
  e.chooseSearch(who.id);
  e.hurtOperator(who, 999);
  ok(until(e, 'ask', 60) && e.sideOp.search.at === 0, 'the find is lost with its opener');
}

// ---- what comes out, and how often it goes wrong
for (const kind of Object.keys(FINDS) as Kind[]) {
  const n = 4000;
  let bad = 0, sal = 0, parts = 0, mags = 0, med = 0, att = 0;
  for (let i = 0; i < n; i++) {
    const r = openFind(kind, 6, 1.5);
    bad += r.trouble === 'none' ? 0 : 1;
    [sal, parts, mags, med, att] = [sal + r.salvage, parts + r.parts, mags + r.mags, med + r.medkits, att + (r.tier ? 1 : 0)];
    ok(kind === 'cupboard' ? r.trouble !== 'pack' : r.trouble !== 'bite', `${kind}: the wrong kind of trouble`);
  }
  ok(Math.abs(bad / n - troubleChance(kind, 1.5)) < 0.03, `${kind}: the panel promises another risk than it runs`);
  console.log(`${kind.padEnd(9)} day 6: trouble ${Math.round((100 * bad) / n)}%, ${(sal / n).toFixed(0)} Salvage, ${(parts / n).toFixed(1)} Parts, ${(mags / n).toFixed(1)} mags, ${(med / n).toFixed(2)} medkits, ${(att / n).toFixed(2)} attachments`);
}

// ---- campaign: scavenge once in every captured district, the house in the market until the revolver is home
for (let c = 0; c < 12; c++) {
  C.newCampaign(500 + c);
  const city = C.getCity()!;
  for (const z of city.zones) {
    if (z.archetype === 'lz') continue;
    const op = C.buildOp(z.id);
    ok(!!op.optional?.includes('scavenge') === (z.archetype !== 'hive'), `${z.archetype}: scavenge offered wrongly`);
    ok(!!op.optional?.includes('home') === (z.archetype === 'market'), `${z.archetype}: the house offered wrongly`);
  }
}
for (const alive of [true, false]) {
  C.newCampaign(501);
  const market = C.getCity()!.zones.find((z) => z.archetype === 'market')!;
  const e: any = new GameEngine();
  e.startCampaignOp(C.buildOp(market.id));
  e.autoEvent = () => false;
  e.autoSearch = () => null;
  if (!alive) e.operators = e.operators.map((_: any, i: number) => e.createOperator(i + 1, `T-${i}`, 'M4', i));
  while (e.operators.length < 3) e.operators.push(e.createOperator(90 + e.operators.length, `X-${e.operators.length}`, 'M4', 5));
  const open = () => (e.campaign.optional ?? []).filter((m: string) => !e.sideOpBlock(C.MISSIONS[m as 'home'].base)) as string[];
  const scene = () => S.prepScene({ ...e.campaign, optionalOpen: open() }, undefined, alive);
  ok(!open().includes('home') && !open().includes('scavenge'), 'optional missions open before the compulsory ones');
  ok(scene()?.trigger.kind !== 'home', 'the house is talked about before it can be reached');
  // both compulsory missions done
  e.campaign.missionsDone = [...e.campaign.missions];
  e.campaign.missions = [];
  e.wave = e.campaign.firstWave + 2;
  ok(open().includes('home') && open().includes('scavenge'), 'optional missions stay shut after the compulsory ones');
  const ask = scene();
  ok(ask?.id === (alive ? 'home_ask' : 'home_ask_alone'), `the wrong scene before the house: ${ask?.id}`);
  if (ask) S.markSeen(ask.id);
  ok(e.startSideOp('home', e.operators.map((o: any) => o.id)), 'the house does not start');
  ok(e.sideOp?.conditions.length !== 1, 'the house runs with one condition only');
  let held = 0;
  for (let t = 0; t < 400 && e.sideOp; t += DT) {
    for (const o of e.operators) o.hp = 100;
    if (e.sideOp.search.stage === 'hold') held += DT;
    e.advanceFrame(DT);
  }
  ok(Math.abs(held - SEARCH_RULES.HOME_HOLD) < 0.5, `the house is held for ${held.toFixed(1)} s`);
  ok(e.lastSideOpResult?.outcome === 'success', `the house ends as ${e.lastSideOpResult?.outcome}`);
  ok([...e.inventoryWeapons, ...e.operators.map((o: any) => o.weapon)].some((w: any) => w?.baseId === SAK_GUN), 'no revolver after the house');
  ok(!e.pendingAirdrop, 'the house pays a reward card on top');
  ok(!open().includes('home'), 'the house can be played twice');
  const after = scene();
  ok(after?.id === (alive ? 'home_after' : 'home_after_alone'), `the wrong scene after the house: ${after?.id}`);
  if (after) S.markSeen(after.id);
  ok(scene()?.trigger.kind !== 'home', 'the house is told twice');
  // a lost district puts the team back as it was before: the revolver is in the house again. Won, it is ours
  e.endCampaignOp(alive);
  ok(!!C.buildOp(market.id).optional?.includes('home') === !alive, alive ? 'the house comes back after the revolver is home' : 'the revolver is gone for good with a lost district');
}

if (errors.length) {
  console.error('check-search FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-search OK');
