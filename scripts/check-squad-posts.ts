// Headless check of picking nobody and of soldiers trading places.
//   bun run check:posts
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
const { GameEngine, NOBODY } = await import('../src/game/engine');
const errors: string[] = [];
const ok = (cond: unknown, msg: string) => {
  if (!cond) errors.push(msg);
};
type Engine = InstanceType<typeof GameEngine>;
const run = (e: Engine, s: number) => {
  for (let t = 0; t < s; t += 1 / 30) e.advanceFrame(1 / 30);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

const e = new GameEngine();
e.resetGame();
e.scrap = 9999;
e.fobLevels.barracks = 3;
e.recruitOperator();
ok(e.operators.length === 4, `recruit failed: ${e.operators.length}`);
ok(e.selectedOperatorId === NOBODY, 'somebody is picked at the start');
e.selectOperator(1);
e.deselectOperator();
ok(e.selectedOperatorId === NOBODY, 'deselect did not let go');

// ---- the wall: first and last trade exact posts, walking behind the two in between
const [a, b, c, d] = e.operators;
const at = [a, b, c, d].map((o) => ({ x: o.x, z: o.z }));
ok(e.swapPosts(a.id, d.id), 'swap refused');
ok(near(a.x, at[0].x) && near(d.x, at[3].x), 'they jumped instead of walking');
let closest = 99;
for (let i = 0; i < 30 * 8; i++) {
  e.advanceFrame(1 / 30);
  for (const o of [a, d]) for (const m of [b, c]) closest = Math.min(closest, Math.hypot(o.x - m.x, o.z - m.z));
  closest = Math.min(closest, Math.hypot(a.x - d.x, a.z - d.z));
}
ok(closest > 0.6, `walked through somebody (${closest.toFixed(2)} m)`);
ok(near(a.x, at[3].x) && near(a.z, at[3].z) && near(d.x, at[0].x) && near(d.z, at[0].z), 'did not end on each other\'s posts');
ok(near(b.x, at[1].x) && near(c.x, at[2].x), 'the others moved');
ok(!a.postWalk && !d.postWalk && !a.moveSpeed, 'still walking after 8 s');
ok(Math.abs(Math.sin((a.yaw - Math.PI) / 2)) < 0.05, 'not facing the street again');

// ---- saved, and loaded with nobody picked
const order = e.operators.map((o) => o.id).join();
e.selectOperator(2);
e.saveGame('manual');
const f = new GameEngine();
ok(f.loadGame('manual'), 'load failed');
ok(f.operators.map((o) => o.id).join() === order, 'order lost in the save');
ok(near(f.operators[0].x, at[0].x) && f.operators[0].id === d.id, 'post lost in the save');
ok(f.selectedOperatorId === NOBODY, 'a loaded squad has somebody picked');

// ---- the M2 stays where it stands
const gun = b.weapon!.baseId;
b.weapon!.baseId = 'M2';
ok(!e.swapPosts(b.id, c.id), 'the M2 was moved');
b.weapon!.baseId = gun;

// ---- mid-fight: they hold fire on the way
e.startNextWave();
ok(e.phase === 'COMBAT', 'no fight');
ok(e.swapPosts(b.id, c.id), 'swap refused in a fight');
const shots = b.shotsFired;
run(e, 0.5);
ok(b.postWalk && b.shotsFired === shots, 'fired on the way');
run(e, 6);
ok(!b.postWalk, 'never arrived in the fight');

// ---- a side op: spots in the formation trade, and the wall order comes back afterwards
const g = new GameEngine();
ok(g.loadGame('manual'), 'load 2 failed');
g.wave = 5;
g.sideOpUsedThisBreak = false;
const team = g.operators.slice(0, 3).map((o) => o.id);
g.selectOperator(g.operators[3].id);
ok(g.startSideOp('hunt', team), 'side op refused');
ok(g.selectedOperatorId === NOBODY, 'somebody else got picked when the pick stayed home');
ok(g.swapPosts(team[0], team[2]), 'swap refused on a side op');
ok(g.operators.map((o) => o.id).join() === [team[2], team[1], team[0]].join(), 'formation did not change');
(g as unknown as { addSoldier: (id: number, gun: string, seed: number) => void }).addSoldier(77, 'G19', 77); // rescued on the way
(g as unknown as { finishSideOp: (outcome: string) => void }).finishSideOp('success');
ok(!g.sideOp && g.operators.map((o) => o.id).join() === `${order},77`, `wall order after the side op: ${g.operators.map((o) => o.id)} instead of ${order}`);

// ---- someone fell: the next recruit gets an id of their own
const h = new GameEngine();
h.resetGame();
h.scrap = 9999;
h.operators = h.operators.filter((o) => o.id !== 0);
h.recruitOperator();
ok(new Set(h.operators.map((o) => o.id)).size === h.operators.length, 'two soldiers share an id');

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('squad posts OK');
process.exit(0);
