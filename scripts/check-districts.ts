// Headless check of the district rules, the signature infected and the next-day forecast (src/game/districts.ts):
// first district plain, forecast kept over a reload, old saves, the wall in a narrow alley, bans, drums, numbers.
//   bun run check:districts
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
let seed = 11;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const C = await import('../src/game/campaign');
const D = await import('../src/game/districts');
const DT = 1 / 30;
const errors: string[] = [];
const ok = (cond: unknown, msg: string) => {
  if (!cond) errors.push(msg);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** a campaign one district in, with a zone of this kind next to attack */
function zoneOf(arche: string, first = false): number {
  for (let s = 1; s < 4000; s++) {
    const z = C.generateCity(s).zones.find((q) => q.archetype === arche && q.tier === 2);
    if (!z) continue;
    const c = C.newCampaign(s);
    c.mission0Done = true;
    if (!first) {
      const o = C.getCity()!.zones.find((q) => q.archetype !== 'lz' && q.archetype !== 'hive' && q.id !== z.id)!;
      c.zones[o.id].status = 'player';
      c.zones[o.id].everCaptured = true;
    }
    C.saveCampaign();
    return z.id;
  }
  throw new Error(`no ${arche} zone found`);
}
function start(arche: string, first = false): any {
  const e: any = new GameEngine();
  const zone = zoneOf(arche, first);
  e.startCampaignOp(C.buildOp(zone));
  e.campaign.missionsDone = [...e.campaign.missions];
  e.showRadio = () => {};
  return e;
}
const squad = (e: any, guns: string[]) => {
  e.operators = guns.map((g, i) => e.createOperator(i + 1, `T${i} x`, g, i * 7 + 3));
  e.repositionOperators();
};
const onWall = (e: any) => e.operators.filter((o: any) => !o.resting).map((o: any) => o.id);

// ---- rules: none in the first district, then the district's own
for (const [arche, d] of Object.entries(D.DISTRICTS)) {
  ok(start(arche, true).districtRule() === null, `${arche}: the first district already has a rule`);
  const e = start(arche);
  ok(e.districtRule() === d!.rule, `${arche}: rule is ${e.districtRule()}, not ${d!.rule}`);
  ok(e.campaign.signature === d!.signature, `${arche}: wrong signature infected`);
  const night = e.dayForecast().night;
  if (d!.rule === 'blackout' || d!.rule === 'jammed') ok(night === d!.rule.toUpperCase(), `${arche}: forecast night is ${night}`);

  // what was forecast is what comes, and a reload cannot re-roll it
  const f = { ...e.dayForecast() };
  e.saveGame('auto');
  for (let i = 0; i < 5; i++) {
    const r: any = new GameEngine();
    r.resumeCampaignOp();
    ok(same(r.dayForecast(), f), `${arche}: the forecast changed on reload`);
  }
  e.startNextWave();
  ok(e.night === f.night, `${arche}: forecast ${f.night}, got ${e.night}`);
}

// ---- the Hive opens with a clear sky and a mixed horde, then anything goes
{
  const op = { archetype: 'hive', kind: 'capture', firstWave: 12, finalWave: 16, boss: 'major', zoneId: 1, rule: null } as never;
  const roll = (w: number) => Array.from({ length: 200 }, () => D.rollForecast(w, op));
  ok(roll(12).every((f) => f.night === 'CLEAR' && !f.theme), 'hive: the first day has special weather or a themed horde');
  ok(roll(13).some((f) => f.night !== 'CLEAR') && roll(13).some((f) => f.theme), 'hive: the second day is always plain');
}

// ---- a checkpoint and an op from before this version
{
  const e = start('market');
  e.saveGame('auto');
  const a = C.getCampaign()!.active!;
  delete (a.checkpoint as any).forecast;
  delete (a.checkpoint as any).wall;
  delete a.op.rule;
  delete a.op.signature;
  const r: any = new GameEngine();
  ok(r.resumeCampaignOp(), 'an old checkpoint does not load');
  ok(r.districtRule() === null && r.dayForecast(), 'an old op should go on without a rule');
  ok(r.operators.every((o: any) => !o.resting), 'an old op rests soldiers');
  r.startNextWave();
  ok(r.phase === 'COMBAT', 'an old op does not start its day');
}

// ---- narrow alley: cap, picking, saving, wounds
{
  const e = start('market');
  squad(e, ['M4', 'MP5', 'M870', 'H416', 'M4']);
  ok(onWall(e).length === 3, `narrow: ${onWall(e).length} on the wall, not 3`);
  e.postToWall(4);
  ok(onWall(e).includes(4) && onWall(e).length === 3, 'narrow: picking a soldier does not swap one');
  const picked = onWall(e);
  const r: any = new GameEngine();
  r.resumeCampaignOp();
  ok(same(onWall(r), picked), 'narrow: the pick is lost on reload');
  e.operators.find((o: any) => o.id === 4).wounded = 1;
  e.repositionOperators();
  ok(!onWall(e).includes(4) && onWall(e).length === 3, 'narrow: a wounded soldier keeps the place on the wall');
  e.startNextWave();
  e.postToWall(1);
  for (let i = 0; i < 30 * 15; i++) e.advanceFrame(DT);
  ok(e.operators.filter((o: any) => o.resting).every((o: any) => !o.shotsFired), 'narrow: a resting soldier fired');
  // the next district has no cap
  e.campaign.rule = null;
  e.phase = 'PREP';
  e.repositionOperators();
  ok(e.operators.every((o: any) => !o.resting), 'soldiers go on resting after the narrow alley');
  ok(D.NARROW.hordeMult(2, 6) < D.NARROW.hordeMult(3, 6), 'narrow: fewer defenders do not mean a smaller horde');
}

// ---- people in the houses: no heavy support
{
  const e = start('residential');
  e.wave = 8;
  e.scrap = 5000;
  e.startNextWave();
  for (const s of ['mortar', 'napalm', 'a10']) {
    e.armSupport(s);
    ok(!e.armedSupport, `residential: ${s} can still be called in`);
    e.armedSupport = null;
  }
}

// ---- fuel drums: they stand, go off, and hurt what is near
{
  const e = start('industrial');
  ok(e.drums.length > 0, 'industrial: no drums on the street');
  e.startNextWave();
  e.spawnQueue = [];
  e.enemies = [];
  const d = e.drums[e.drums.length - 1];
  e.spawnEnemy('SHAM', d.x + 1, d.z);
  e.spawnEnemy('SHAM', 0, -90); // keeps the day going
  d.fuse = 0.05;
  for (let i = 0; i < 12; i++) e.advanceFrame(DT);
  ok(!e.drums.includes(d), 'industrial: a lit drum never goes off');
  ok(e.enemies.length === 1, 'industrial: the drum did not kill the infected beside it');
}

// ---- cold infected hide from the thermal camera until they are close
{
  const e = start('hospital');
  e.startNextWave();
  e.spawnQueue = [];
  e.enemies = [];
  e.spawnEnemy('COLD', 0, -40);
  const c = e.enemies[0];
  ok(e.unseenCold(c, 40), 'hospital: a cold one is seen at 40 m');
  c.revealed = true;
  ok(!e.unseenCold(c, 40), 'hospital: a lit cold one is still unseen');
}

// ---- never more on the street than the game already allows (the largest horde without a district is 300)
for (const [arche, d] of Object.entries(D.DISTRICTS))
  for (const wave of [5, 8, 11]) {
    const e = start(arche);
    e.wave = wave;
    squad(e, ['M4', 'M4', 'M4']);
    e.startNextWave();
    e.baseHp = e.baseMaxHp = 1e9;
    let peak = 0;
    for (let i = 0; i < 30 * 45; i++) {
      e.advanceFrame(DT);
      peak = Math.max(peak, e.enemies.length);
    }
    ok(peak <= 300, `${arche} (${d!.rule}) wave ${wave}: ${peak} infected at once`);
  }

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('districts OK: rules, forecast, old saves, wall, bans, drums, cold ones, numbers');
export {};
