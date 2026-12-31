// Headless check of tired soldiers (src/game/tired.ts): who gets tired, what it costs, when it is over.
//   bun run check:tired        (exit 1 on any failure), a few seconds
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
let seed = 7;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const C = await import('../src/game/campaign');
const { SIDE_OPS, SIDE_OP_ORDER, SIDE_OP_RULES } = await import('../src/game/sideops');
const { TIRED, restedFirst } = await import('../src/game/tired');
const { MEDIC } = await import('../src/config/fob');

for (const o of SIDE_OP_ORDER) SIDE_OPS[o].unlockWave = 1;
const DT = 1 / 30;
const errors: string[] = [];
const ok = (what: string, cond: boolean) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) errors.push(what);
};

function unit(n: number) {
  const e: any = new GameEngine();
  e.wave = 5;
  e.operators = Array.from({ length: n }, (_, i) => e.createOperator(i + 1, `T-${i + 1}`, 'M4', i * 7 + 3));
  e.ammoStock = 200;
  e.autoEvent = () => false;
  e.autoSearch = () => null;
  return e;
}
const tiredIds = (e: any) => e.operators.filter((o: any) => o.tired).map((o: any) => o.id).join();
/** the next break: another op may go out */
const start = (e: any, ids: number[]) => {
  e.sideOpUsedThisBreak = false;
  e.salvageRunsLeft = 2;
  e.pendingAirdrop = null;
  e.lastSideOpResult = null;
  if (!e.startSideOp('salvage', ids)) throw new Error(`op did not start: ${e.sideOpBlock('salvage')}`);
};
const run = (e: any, ids: number[]) => (start(e, ids), e.withdrawSideOp());
const reload = (e: any, op: any) => (e.beginReload(op, { reload: 2, burst: 3, category: 'AR', weaponId: 'M4' }, 0), op.reloadDuration);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// ---- who is tired, and for how long
{
  const e = unit(6);
  ok('a new unit is rested', tiredIds(e) === '');
  run(e, [1, 2, 3]);
  ok('those who went are tired, those who stayed are not', tiredIds(e) === '1,2,3');
  ok('the result names them', e.lastSideOpResult.tired.length === 3 && e.lastSideOpResult.wounded.length === 0);
  run(e, [4, 5, 6]);
  ok('the next team goes: the first one is rested', tiredIds(e) === '4,5,6');
  run(e, [4, 1]);
  ok('one goes twice: still tired, the ones who sat it out are not', tiredIds(e) === '1,4');
  ok('the default team is the rested ones first', restedFirst(e.operators, 6).slice(0, 4).map((o: any) => o.id).join() === '2,3,5,6');
}
// ---- what it costs
{
  const e = unit(7);
  run(e, [1, 2]);
  start(e, [1, 4]);
  const [a, b] = e.operators;
  ok(`a tired soldier starts at ${TIRED.START_HP} HP, a rested one full`, a.hp === TIRED.START_HP && b.hp === SIDE_OP_RULES.OP_HP);
  ok('and reloads 20% slower', near(reload(e, a), 2 * TIRED.RELOAD_MULT) && near(reload(e, b), 2));
  ok('the HUD is told', e.getSnapshot().sideOp.tired.join() === '1');
  e.withdrawSideOp();
  ok('starting at 75 is not a wound', !a.wounded && a.hp === SIDE_OP_RULES.OP_HP);
  start(e, [1, 5]);
  e.operators[0].hp = SIDE_OP_RULES.WOUND_PCT - 1;
  e.withdrawSideOp();
  ok('really hurt below 50 still is', !!a.wounded);
  ok('at home reloads are normal again', near(reload(e, a), 2));
}
// ---- the medic's bag stays shut for a soldier who is only tired
{
  const e = unit(6);
  e.operators[1].unitClass = 'MEDIC';
  e.operators[1].level = 4;
  run(e, [1]);
  start(e, [1, 2]);
  const [a, medic] = e.operators;
  const quiet = (secs: number) => {
    for (let t = 0; t < secs; t += DT) {
      e.spawnQueue = [{ type: 'SHAM', delay: 1e9 }];
      e.enemies = [];
      e.advanceFrame(DT);
    }
  };
  quiet(3);
  ok('a medic does not treat tiredness', medic.aidLeft === MEDIC.CHARGES && a.hp === TIRED.START_HP);
  a.hp = TIRED.START_HP - 10;
  quiet(8);
  ok('but does treat a hit', medic.aidLeft === MEDIC.CHARGES - 1 && a.hp > TIRED.START_HP);
}
// ---- small units
{
  const e = unit(5);
  run(e, [1, 2]);
  ok('nobody gets tired in a unit of 5', tiredIds(e) === '' && e.lastSideOpResult.tired.length === 0);
  e.operators[0].tired = true;
  start(e, [1]);
  ok('and what was left of it has no effect', e.operators[0].hp === SIDE_OP_RULES.OP_HP && near(reload(e, e.operators[0]), 2));
  const f = unit(6);
  f.operators[5].wounded = true;
  run(f, [1]);
  ok('wounded ones count towards the 6', tiredIds(f) === '1');
  const g = unit(6);
  start(g, [1, 2]);
  g.sideOp.kia.push(g.operators[1].callsign);
  g.operators.splice(1, 1);
  g.withdrawSideOp();
  ok('down to 5 after the op: nobody is tired', tiredIds(g) === '');
}
// ---- somebody borrowed on the way (mid-mission events), a team that traded places, nobody picked
{
  const e = unit(6);
  e.swapPosts(1, 6);
  start(e, [6, 2, 3]);
  const g = e.createOperator(9000, 'GUEST', 'M4', 3);
  g.guest = true;
  e.operators.push(g);
  e.withdrawSideOp();
  ok('the borrowed soldier leaves and is not among the tired', !e.operators.some((o: any) => o.guest) && e.lastSideOpResult.tired.length === 3 && !e.lastSideOpResult.tired.includes('GUEST'));
  ok('only the team is tired, and the wall order is kept', e.operators.map((o: any) => o.id).join() === '6,2,3,4,5,1' && tiredIds(e) === '6,2,3');
  ok('the game picked nobody', e.selectedOperatorId === -1);
  const f = unit(5);
  start(f, [1, 2]);
  f.operators.push(Object.assign(f.createOperator(9000, 'GUEST', 'M4', 3), { guest: true }));
  f.withdrawSideOp();
  ok('and does not make a unit of 5 count as 6', tiredIds(f) === '');
}
// ---- saves
{
  const e = unit(6);
  run(e, [1, 2]);
  e.saveGame('manual');
  const f: any = new GameEngine();
  f.loadGame('manual');
  ok('it survives a save', tiredIds(f) === '1,2');
  const key = Object.keys(store).find((k) => k.endsWith('manual'))!;
  const old = JSON.parse(store[key]);
  for (const o of old.operators) delete o.tired;
  store[key] = JSON.stringify(old);
  const g: any = new GameEngine();
  g.loadGame('manual');
  ok('an old save loads rested', g.operators.length === 6 && tiredIds(g) === '');
}
// ---- campaign: a rescued recruit, and the next district
{
  C.newCampaign(5);
  const zone = C.getCity()!.zones.find((z) => z.archetype === 'market')!;
  const e: any = new GameEngine();
  e.startCampaignOp(C.buildOp(zone.id));
  while (e.operators.length < 5) e.operators.push(e.createOperator(90 + e.operators.length, `T-${e.operators.length}`, 'M4', 5));
  e.fobLevels.barracks = 9;
  e.squadCap = () => 9;
  e.campaign.missions = ['rescue'];
  e.pendingAirdrop = e.pendingDebrief = e.pendingPromotionModal = null;
  while (e.sideOpBlock(C.MISSIONS.rescue.base) && e.wave < e.campaign.finalWave) e.wave++;
  const id = C.MISSIONS.rescue.base;
  const team = e.operators.slice(0, 2).map((o: any) => o.id);
  if (!e.startSideOp(id, team)) throw new Error(`rescue did not start: ${e.sideOpBlock(id)}`);
  e.finishSideOp('success');
  ok('the rescued recruit counts as the 6th, and is not tired', e.operators.length === 6 && tiredIds(e) === [...team].sort().join());
  e.pendingAirdrop = null;
  e.endCampaignOp(true);
  const f: any = new GameEngine();
  f.startCampaignOp(C.buildOp(C.getCity()!.zones.find((z) => z.id !== zone.id && z.archetype !== 'lz')!.id));
  ok('it goes along to the next district', f.operators.length === 6 && tiredIds(f) === [...team].sort().join());
}

console.log(errors.length ? `\n${errors.length} FAILED` : '\nall good');
process.exit(errors.length ? 1 : 0);
