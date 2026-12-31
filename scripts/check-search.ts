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
const { FINDS, SEARCH_RULES, opHold, openFind, troubleChance } = await import('../src/game/search');
const { SAK_GUN, districtGun } = await import('../src/game/guns');
const { GUN_MISSIONS } = await import('../src/game/gunMissions');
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
for (const id of ['salvage', 'home', 'vet', 'riot', 'dock', 'roof'] as Op[])
  for (let i = 0; i < 25; i++) {
    const e = start(id);
    const s = e.sideOp;
    const q = s.search;
    const least = { salvage: SEARCH_RULES.SPOTS, home: SEARCH_RULES.HOME_SPOTS, vet: 4, riot: 1, dock: 5, roof: 3 } as Record<string, number>;
    ok(q.spots.length >= least[id], `${id}: too few finds`);
    if (id === 'dock') {
      const med = q.spots.filter((p: any) => p.note === 'medical');
      ok(med.length === 3 && q.spots.filter((p: any) => p.gun).length === 1 && med.some((p: any) => p.gun), 'dock: the gun is not in one of three medical containers');
      ok(s.arena.blocks.filter((b: any) => b.kind === 'container').length === 5, 'dock: a container is missing');
    }
    q.spots.forEach((p: any, k: number) => {
      ok(k === 0 || p.along > q.spots[k - 1].along + 2, `${id}: finds on top of each other`);
      ok(p.kind === 'stairs' ? p.along === q.end : p.along < q.end, `${id}: a find past the end`);
      ok(Math.hypot(p.stand.x - p.x, p.stand.z - p.z) < (id === 'dock' ? 2.6 : 2.2), `${id}: the opener stands away from the find`);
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
    ok(!!op.optional?.includes('cache') === (z.archetype !== 'market' && z.archetype !== 'hive'), `${z.archetype}: the gun's mission offered wrongly`);
    ok(op.gun === districtGun(city, z.id), `${z.archetype}: the op does not know its gun`);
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
  const open = () => (e.campaign.optional ?? []).filter((m: string) => !e.sideOpBlock(C.missionInfo(m as 'home', e.campaign.gun).base)) as string[];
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

// ---- the other named guns: each has its own mission, from the board to the gun in storage
function district(gun: string, seed = 601) {
  C.newCampaign(seed);
  const city = C.getCity()!;
  const zone = city.zones.find((z) => z.archetype !== 'lz' && districtGun(city, z.id) === gun)!;
  // not the first district: that one is played without conditions
  C.getCampaign()!.zones[city.zones.find((z) => z.archetype !== 'lz' && z.id !== zone.id)!.id].everCaptured = true;
  const e: any = new GameEngine();
  e.startCampaignOp(C.buildOp(zone.id));
  e.operators = ['M4', 'M4', 'M249'].map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i * 7 + 3));
  e.autoSearch = (spot: any) => (spot.note === 'cargo' ? null : e.operators[0].id);
  return { e, zone };
}
const resolve = (e: any) => {
  e.campaign.missionsDone = [...e.campaign.missions];
  e.campaign.missions = [];
  e.wave = e.campaign.firstWave + 2;
};
const play = (e: any, secs = 300) => {
  let held = 0;
  let t = 0;
  for (; t < secs && e.sideOp; t += DT) {
    for (const o of e.operators) o.hp = 100;
    if (e.sideOp.search?.stage === 'hold') held += DT;
    e.advanceFrame(DT);
  }
  return { held, t };
};
const owns = (e: any, gun: string) => [...e.inventoryWeapons, ...e.operators.map((o: any) => o.weapon)].filter((w: any) => w?.baseId === gun).length;
for (const [gun, M] of Object.entries(GUN_MISSIONS))
  for (const won of [true, false]) {
    const { e, zone } = district(gun);
    const ids = () => e.operators.map((o: any) => o.id);
    ok(e.campaign.gun === gun && C.missionInfo('cache', gun).base === M.op, `${gun}: another gun's mission`);
    ok(!!e.sideOpBlock(M.op), `${gun}: open before the compulsory missions`);
    resolve(e);
    e.sideOpUsedThisBreak = true;
    ok(!e.sideOpBlock(M.op), `${gun}: shut after the compulsory missions (${e.sideOpBlock(M.op)})`);
    for (const other of Object.values(GUN_MISSIONS)) if (other.op !== M.op) ok(!!e.sideOpBlock(other.op), `${gun}: ${other.op} is open in the wrong district`);
    const avenue = e.drums;
    ok(e.startSideOp(M.op, ids()), `${gun}: does not start`);
    ok(e.sideOp?.conditions.length === 2, `${gun}: not under two conditions`);
    const xp = C.getCampaign()!.xp;
    const { held, t } = play(e);
    ok(Math.abs(held - opHold(M.op)) < 0.5, `${gun}: held for ${held.toFixed(1)} s of ${opHold(M.op)}`);
    ok(e.lastSideOpResult?.outcome === 'success', `${gun}: ends as ${e.lastSideOpResult?.outcome}`);
    ok(owns(e, gun) === 1 && e.gunReveals.some((r: any) => r.id === gun && r.from === M.place), `${gun}: not in storage, or not shown`);
    ok(!!C.getCampaign()!.gunMissionsDone?.includes(gun) && C.getCampaign()!.xp > xp, `${gun}: not noted, or no XP`);
    ok(!e.pendingAirdrop && e.drums === avenue, `${gun}: a reward card on top, or the avenue's drums are gone`);
    ok(!e.campaign.optional.includes('cache') && !!e.sideOpBlock(M.op), `${gun}: can be played twice`);
    console.log(`${gun.padEnd(5)} ${M.op.padEnd(6)} ${t.toFixed(0)} s, held ${held.toFixed(0)} s, ${e.lastSideOpResult?.rewards.join(' · ')}`);
    e.endCampaignOp(won);
    ok(!!C.buildOp(zone.id).optional?.includes('cache') === !won, won ? `${gun}: comes back after it is ours` : `${gun}: gone for good with a lost district`);
  }
{
  // given up: nothing but the truck brings it back. The boss does not have it either
  const { e } = district('PKM');
  resolve(e);
  e.startSideOp('drums', e.operators.map((o: any) => o.id));
  e.withdrawSideOp();
  ok(!owns(e, 'PKM') && !e.campaign.optional.includes('cache') && !C.getCampaign()!.gunMissionsDone?.length, 'a gun for a mission given up');
  for (let i = 0; i < 20; i++) {
    e.openBossAirdrop(false);
    ok(!e.pendingAirdrop.choices.some((c: any) => c.weaponId === 'PKM'), 'the boss still drops the district\'s gun');
    e.pendingAirdrop = null;
  }
  e.endCampaignOp(true);
  ok(!!C.campaignGuns().truck?.offers.some((o) => o.id === 'PKM' && o.missed && o.price === 2500), 'a missed gun is not on the truck');
}
{
  // walking past every container
  const { e } = district('BEN');
  resolve(e);
  e.autoSearch = () => null;
  e.startSideOp('dock', e.operators.map((o: any) => o.id));
  play(e);
  ok(e.lastSideOpResult?.outcome === 'withdraw' && !owns(e, 'BEN'), `no container opened, and it ends as ${e.lastSideOpResult?.outcome}`);
}
{
  // whoever is on the stairs falls: somebody else has to go up, and nobody may refuse
  const { e } = district('M82');
  resolve(e);
  e.autoSearch = (spot: any) => (spot.kind === 'stairs' ? e.operators[1].id : null);
  e.startSideOp('roof', e.operators.map((o: any) => o.id));
  ok(until(e, 'hold', 150), 'nobody goes up to the roof');
  const up = e.operators[1];
  ok(e.sideOp.search.opener === up.id, 'the wrong man goes up');
  for (let i = 0; i < 60; i++) e.advanceFrame(DT);
  ok(up.noFire, 'the man on the stairs still shoots');
  const left = e.sideOp.search.hold;
  e.autoSearch = () => null;
  e.hurtOperator(up, 999);
  ok(until(e, 'clear', 5) && until(e, 'hold', 60), 'nobody takes his place');
  ok(e.sideOp.search.opener !== up.id && e.sideOp.search.opener !== null && e.sideOp.search.hold <= left, 'the search starts over');
}
{
  // a drum goes up: the pack around it is gone, and so is some of the health of whoever stands too close
  const { e } = district('PKM');
  resolve(e);
  e.startSideOp('drums', e.operators.map((o: any) => o.id));
  ok(e.drums.length === 6 && e.drums.every((d: any) => e.operators.every((o: any) => Math.hypot(o.x - d.x, o.z - d.z) > 7)), 'the yard has no drums, or one next to the team');
  const fob = e.baseHp;
  const d = e.drums[3];
  e.spawnEnemy('SHAM', d.x + 1, d.z);
  Object.assign(e.operators[0], { x: d.x + 3, z: d.z, hp: 100 });
  d.fuse = 0.01;
  for (let i = 0; i < 3; i++) e.advanceFrame(DT);
  ok(!e.enemies.some((x: any) => Math.hypot(x.x - d.x, x.z - d.z) < 2) && e.operators[0].hp < 100 && e.baseHp === fob, 'a drum on the yard does the wrong damage');
}

if (errors.length) {
  console.error('check-search FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-search OK');
