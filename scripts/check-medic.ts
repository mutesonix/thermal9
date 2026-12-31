// Headless check of first aid: medkits, the MEDIC class and what they do to side-op odds.
//   bun run check:medic                 rules (exit 1 on any failure), a few seconds
//   bun run check:medic odds [row] [n] [seed]  win / survival comparison: one row (0-4) or all, n runs each (slow)
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
let seed = Number(process.argv[5] ?? 11);
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const { SIDE_OPS, SIDE_OP_ORDER } = await import('../src/game/sideops');
const { MEDIC, MEDKIT, SPECIALIST_RULES } = await import('../src/config/fob');

for (const o of SIDE_OP_ORDER) SIDE_OPS[o].unlockWave = 1;
const DT = 1 / 30;
const errors: string[] = [];
const ok = (what: string, cond: boolean) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) errors.push(what);
};

function squad(day: number, guns: string[], level = 1, medic = false) {
  const e: any = new GameEngine();
  e.wave = day;
  store['thermal9.blacksite.day'] = '';
  e.operators = guns.map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i * 7 + 3));
  for (const o of e.operators) o.level = level;
  if (medic) e.operators[1].unitClass = 'MEDIC';
  e.ammoStock = 60;
  e.autoEvent = () => false;
  e.autoSearch = () => null;
  return e;
}
const go = (e: any, id: string) => e.startSideOp(id, e.operators.map((o: any) => o.id));
/** run without contacts, so only first aid touches anyone's health */
const quiet = (e: any, secs: number, each?: () => void) => {
  for (let t = 0; t < secs; t += DT) {
    e.spawnQueue = e.spawnQueue.length ? [{ type: 'SHAM', delay: 1e9 }] : e.spawnQueue;
    e.enemies = [];
    e.advanceFrame(DT);
    each?.();
  }
};

const oddsOnly = process.argv[2] === 'odds';
if (!oddsOnly) {
// ---- medkits
{
  const e = squad(1, ['G19', 'M9A4', 'G19']);
  ok('a new run has no medkits', e.medkits === 0);
  e.scrap = 1000;
  for (let i = 0; i < 9; i++) e.buyMedkit();
  ok(`they can be bought on day 1, up to ${MEDKIT.CAP}`, e.medkits === MEDKIT.CAP && e.scrap === 1000 - MEDKIT.CAP * MEDKIT.COST);
  e.operators[0].wounded = true;
  ok('a wounded soldier is fit again after one', e.useMedkit() && !e.operators[0].wounded && e.medkits === MEDKIT.CAP - 1);
  ok('nobody hurt: none is wasted', !e.useMedkit() && e.medkits === MEDKIT.CAP - 1);
  e.saveGame('manual');
  const f: any = new GameEngine();
  f.loadGame('manual');
  ok('the store survives a save', f.medkits === e.medkits);
  go(e, 'salvage');
  ok(`a team carries ${MEDKIT.PER_OP}`, e.getSnapshot().medkits === MEDKIT.PER_OP);
  e.operators[2].hp = 30;
  e.operators[1].hp = 60;
  e.useMedkit();
  ok('the worst hurt goes first', !!e.operators[2].treating && !e.operators[1].treating);
  quiet(e, MEDKIT.TIME / 2);
  ok('no shooting while patching up', e.operators[2].noFire && e.operators[2].currentTargetId === null);
  quiet(e, MEDKIT.TIME);
  ok(`+${MEDKIT.HEAL} HP`, Math.abs(e.operators[2].hp - (30 + MEDKIT.HEAL)) < 0.01 && !e.operators[2].treating);
  e.useMedkit(e.operators[1].id);
  quiet(e, MEDKIT.TIME + 0.2);
  ok('health never passes 100', e.operators[1].hp === 100);
  ok('two kits gone from the store', e.medkits === MEDKIT.CAP - 3);
}
// ---- medic
{
  const e = squad(SPECIALIST_RULES.MEDIC_UNLOCK_WAVE - 1, ['M4', 'M4', 'M4'], 4);
  e.scrap = 5000;
  const [a, b] = e.operators;
  a.unitClass = 'RIFLEMAN';
  b.unitClass = 'GUNNER';
  ok('locked the day before', !!e.retrainBlock(a.id, 'MEDIC'));
  e.wave++;
  a.level = 3;
  ok('SGT needed', !!e.retrainBlock(a.id, 'MEDIC'));
  a.level = 4;
  ok('only from a Rifleman', !!e.retrainBlock(b.id, 'MEDIC'));
  e.retrainSpecialist(a.id, 'MEDIC');
  ok('retrained, keeps the rifle', a.unitClass === 'MEDIC' && !!a.weapon);
}
for (const id of SIDE_OP_ORDER) {
  const e = squad(9, ['M4', 'M4', 'M4'], 4, true);
  go(e, id);
  const medic = e.operators[1];
  const pal = e.operators[2];
  pal.hp = 20;
  medic.aidLeft = 1;
  let gap = 99, far = 0;
  quiet(e, 9, () => {
    if (medic.treating && medic.treating.left < medic.treating.total) {
      gap = Math.hypot(medic.x - pal.x, medic.z - pal.z);
      far = Math.max(far, gap);
    }
  });
  ok(`${id}: the medic runs over and treats (${pal.hp.toFixed(0)} HP, at most ${far.toFixed(1)} m away)`, Math.abs(pal.hp - 20 - MEDIC.HEAL) < 0.01 && far < 4 && medic.aidLeft === 0);
}
{
  const e = squad(12, ['M4', 'M4', 'M4'], 7, true);
  go(e, 'hunt');
  const [a, , c] = e.operators;
  e.hurtOperator(a, 500);
  ok('STABILIZE saves the first one', a.hp === MEDIC.STABILIZE_HP && e.operators.includes(a));
  e.hurtOperator(c, 500);
  ok('but only once', !e.operators.includes(c));
}
{
  const e = squad(12, ['M4', 'M4', 'M4', 'M4'], 5, true);
  const ids = e.operators.filter((o: any) => o.unitClass !== 'MEDIC').map((o: any) => o.id);
  e.startSideOp('hunt', ids);
  e.operators[0].hp = 10;
  e.operators[1].hp = 40;
  e.withdrawSideOp();
  const r = e.lastSideOpResult;
  ok('AID STATION: a medic left at the FOB treats the worst one', r.treated.length === 1 && r.wounded.length === 1 && e.operators.filter((o: any) => o.wounded).length === 1 && !e.operators.find((o: any) => o.id === ids[0]).wounded);
}

}

// ---- odds: same squad and day, without first aid / with 3 medkits used by a sensible player / with a medic
const N = Number(process.argv[4] ?? 40);
const ROWS = [
  ['convoy', 3, ['G19', 'M9A4', 'G19'], 2],
  ['hunt', 4, ['M4', 'M9A4', 'G19'], 2],
  ['hunt', 9, ['M4', 'M4', 'M249'], 4],
  ['blacksite', 9, ['M4', 'M4', 'M249'], 4],
  ['blacksite', 13, ['H416', 'H416', 'PKM'], 6],
] as [string, number, string[], number][];
for (const [id, day, guns, level] of oddsOnly ? ROWS.filter((_, i) => !process.argv[3] || i === Number(process.argv[3])) : []) {
  const out: string[] = [];
  for (const mode of ['none', 'medkits', 'medic']) {
    if (mode === 'medic' && level < 4) continue;
    let won = 0, left = 0;
    for (let s = 0; s < N; s++) {
      const e = squad(day, guns, level, mode === 'medic');
      if (mode === 'medkits') e.medkits = 3;
      go(e, id);
      for (let t = 0; t < 300 && e.sideOp; t += DT) {
        e.advanceFrame(DT);
        if (e.sideOp && mode === 'medkits') {
          const p = e.medkitPatient();
          if (p && p.hp < 50) e.useMedkit(p.id);
        }
      }
      const r = e.lastSideOpResult;
      if (r?.outcome === 'success') won++;
      left += 3 - (r?.kia.length ?? 3);
    }
    out.push(`${mode} ${Math.round((won / N) * 100)}% / ${(left / N).toFixed(1)}`);
  }
  console.log(`${id.padEnd(10)} day ${String(day).padStart(2)}  ${out.join('   ')}`);
}
if (errors.length) {
  console.error('check-medic FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-medic OK');
