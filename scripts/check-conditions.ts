// Headless check of the mission conditions (src/game/conditions.ts): the rolls, the rewards and the win rates.
//   bun run check:conditions                       everything (exit 1 on any failure)
//   bun run check:conditions rules                 rolls, saves and reward cards only
//   bun run check:conditions balance [seeds] [op] [single|pair]   win rate of every op under every condition, by day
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
let seed = 7;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const { SIDE_OPS, SIDE_OP_ORDER } = await import('../src/game/sideops');
const { CONDITION_ORDER, clash, conditionsFor, rollConditions } = await import('../src/game/conditions');
const campaign = await import('../src/game/campaign');
type Cond = import('../src/game/conditions').ConditionId;
type Op = import('../src/game/sideops').SideOpId;

const DT = 1 / 30;
const what = process.argv[2] ?? 'all';
const N = Number(process.argv[3] ?? 3);
const OPS = process.argv[4] ? SIDE_OP_ORDER.filter((o) => o === process.argv[4]) : SIDE_OP_ORDER;
const ONLY = process.argv[5];
const errors: string[] = [];
const ok = (yes: boolean, msg: string) => {
  if (!yes && !errors.includes(msg)) errors.push(msg);
};
for (const o of SIDE_OP_ORDER) SIDE_OPS[o].unlockWave = 1;

function start(id: Op, day: number, conds: Cond[], guns: string[], level = 1, mk = 1) {
  const e: any = new GameEngine();
  e.wave = day;
  store['thermal9.blacksite.day'] = '';
  e.operators = guns.map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i * 7 + 3));
  for (const o of e.operators) {
    o.level = level;
    o.weapon.mk = mk;
  }
  e.ammoStock = 60;
  // at a find: the healthiest soldier opens it, unless the whole team is hurt
  e.autoEvent = () => false;
  e.autoSearch = () => {
    const best = [...e.operators].sort((a: any, b: any) => b.hp - a.hp)[0];
    return best.hp > 55 ? best.id : null;
  };
  e.sideOpConditions = () => (conds.length ? { forced: conds[0], extra: conds[1] ?? conds[0] } : null);
  if (!e.startSideOp(id, e.operators.map((o: any) => o.id), conds.length > 1)) throw new Error(`${id} day ${day}: ${e.sideOpBlock(id)}`);
  return e;
}

if (what !== 'balance') {
  // ---- rolls
  for (const id of SIDE_OP_ORDER)
    for (let s = 0; s < 4000; s++) {
      const last = CONDITION_ORDER[s % 6];
      const a = rollConditions(id, s * 7919, [last], s % 3 ? undefined : 'flood');
      const b = rollConditions(id, s * 7919, [last], s % 3 ? undefined : 'flood');
      ok(a.forced === b.forced && a.extra === b.extra, 'the same seed gives different conditions');
      ok(!!a.forced && !!a.extra, `${id}: no condition left to roll`);
      ok(a.forced !== last, `${id}: repeats the condition of the mission before`);
      ok(!clash(a.forced, a.extra), `${id}: ${a.forced} + ${a.extra} offered together`);
      ok(conditionsFor(id).includes(a.forced) && conditionsFor(id).includes(a.extra), `${id}: a condition this op can't have`);
      ok(!!(s % 3) || (a.forced !== 'flood' && a.extra !== 'flood'), 'flooded twice');
    }
  // ---- campaigns: none in the first district, one on every later mission, the same after a reload, never twice in a row
  const seen: Record<string, number> = {};
  let hiveOps = 0;
  for (let c = 0; c < 40; c++) {
    const st = campaign.newCampaign(1000 + c);
    const city = campaign.getCity()!;
    let last: Cond | null = null;
    for (let turn = 0; turn < 7; turn++) {
      st.xp = 5000;
      const z = city.zones.find((o) => campaign.zoneBlock(o.id) === null && st.zones[o.id].status === 'enemy');
      if (!z) break;
      const op = campaign.buildOp(z.id);
      ok(JSON.stringify(op) === JSON.stringify(campaign.buildOp(z.id)), 'opening the district again rolls other conditions');
      if (turn === 0) ok(!op.conditions, 'conditions in the first district');
      else if (z.archetype === 'hive') {
        hiveOps++;
        ok(!op.conditions, 'the Hive has a condition');
      } else
        for (const m of op.missions) {
          const f: Cond | undefined = op.conditions?.[m]?.forced;
          ok(!!f, `${m}: no condition in a later district`);
          if (!f) continue;
          ok(f !== last, 'the same condition twice in a row in a campaign');
          seen[f] = (seen[f] ?? 0) + 1;
          campaign.noteCondition(f);
          last = f;
        }
      st.zones[z.id].everCaptured = true;
      st.zones[z.id].status = 'player';
      st.turn++;
    }
  }
  console.log('rolled in 40 campaigns:', CONDITION_ORDER.map((k) => `${k} ${seen[k] ?? 0}`).join(', '), `· ${hiveOps} Hive ops without`);
  ok(CONDITION_ORDER.every((k) => seen[k] > 20), 'a condition hardly ever comes up');
  campaign.abandonCampaign();

  // ---- endless: the first op is played straight, later ones roll the same after a reload
  const e: any = new GameEngine();
  ok(e.sideOpConditions('salvage') === null, 'endless: a condition on the very first side op');
  e.wave = 5;
  e.startSideOp('salvage', [0, 1, 2]);
  e.finishSideOp('withdraw');
  e.dismissSideOpResult();
  const before = JSON.stringify(SIDE_OP_ORDER.map((o) => e.sideOpConditions(o)));
  ok(!before.includes('null'), 'endless: no condition from the second op on');
  e.saveGame('auto');
  const back: any = new GameEngine();
  back.loadGame('auto');
  ok(JSON.stringify(SIDE_OP_ORDER.map((o) => back.sideOpConditions(o))) === before, 'endless: a reload rolls other conditions');
  // a save from before the conditions
  const old = JSON.parse(store['thermal9.save.v1.auto']);
  for (const k of ['runSeed', 'sideOpsRun', 'lastCondition', 'missionReward']) delete old[k];
  store['thermal9.save.v1.auto'] = JSON.stringify(old);
  back.loadGame('auto');
  const o1 = JSON.stringify(back.sideOpConditions('salvage'));
  back.loadGame('auto');
  ok(o1 !== 'null' && JSON.stringify(back.sideOpConditions('salvage')) === o1, 'an old save rolls other conditions on every load');

  // ---- reward cards: three of them, kept over a reload, each paid once
  for (const id of SIDE_OP_ORDER)
    for (const conds of [[], ['frenzy'], ['frenzy', 'ammo']] as Cond[][])
      for (let pick = 0; pick < 3; pick++) {
        const g = start(id, 6, conds, ['M4', 'M4', 'M9A4'], 3);
        g.ammoStock = 10;
        g.operators[1].hp = 20; // comes back wounded
        const scrap = g.scrap;
        g.sideOp.earned = 100;
        g.finishSideOp('success');
        const r = g.lastSideOpResult;
        const pct = [0, 40, 80][conds.length];
        ok(r.conditions.pct === pct && r.conditions.salvage === Math.round(((r.salvage - r.conditions.salvage) + 100) * (pct / 100)), `${id}: ${conds.length} conditions pay ${r.conditions.pct}%, +${r.conditions.salvage}`);
        ok(g.scrap === scrap + r.salvage, `${id}: Salvage paid differs from the result screen`);
        ok(g.pendingAirdrop?.choices.length === 3, `${id}: ${g.pendingAirdrop?.choices.length} reward cards`);
        g.saveGame('auto');
        const h: any = new GameEngine();
        h.loadGame('auto');
        ok(h.pendingAirdrop?.choices.length === 3, 'a reload loses the reward cards');
        const card = h.pendingAirdrop.choices[pick];
        const was = { scrap: h.scrap, parts: h.inventoryAttachments.length, ammo: h.ammoStock, kits: h.medkits, wounded: h.operators.filter((o: any) => o.wounded).length };
        h.claimAirdrop(card.id);
        ok(!h.pendingAirdrop, 'the cards stay after a choice');
        if (card.category === 'ATTACHMENT') ok(h.inventoryAttachments.length === was.parts + 1, 'the attachment card gives nothing');
        if (card.category === 'SUPPLY') ok(h.scrap === was.scrap + card.bonusSalvage && h.ammoStock === was.ammo + card.mags && h.medkits === was.kits + card.medkits, 'the supply card pays something else than it says');
        if (card.category === 'PERSONNEL') ok(was.wounded === 1 && !h.operators.some((o: any) => o.wounded), 'the personnel card leaves someone wounded');
        const again: any = new GameEngine();
        again.loadGame('auto');
        ok(!again.pendingAirdrop, 'a reload brings the reward cards back');
      }
  // losing or leaving gives no cards and no bonus
  for (const out of ['withdraw', 'wiped', 'failed'] as const) {
    const g = start('salvage', 6, ['dark', 'ammo'], ['M4', 'M4', 'M9A4'], 3);
    g.finishSideOp(out);
    ok(!g.pendingAirdrop && g.lastSideOpResult.conditions.pct === 0, `${out}: pays the conditions' bonus`);
    ok(g.night === 'CLEAR' && g.thermalBattery === 100, 'the dark follows the team home');
  }
}

// ---- difficulty: the squads of check-sideops, nobody helping them. Day, guns, soldier level, gun mark
const KIT: [number, string[], number, number][] = [
  [4, ['M4', 'M9A4', 'G19'], 2, 1],
  [6, ['M4', 'M4', 'M9A4'], 3, 1],
  [9, ['M4', 'H416', 'M249'], 4, 1],
  [13, ['H416', 'SPEAR', 'PKM'], 6, 2],
];
if (what !== 'rules') {
  console.log('\n% won (soldiers left of 3) by day, nobody helping the squad');
  for (const id of OPS) {
    const singles: Cond[][] = [[], ...conditionsFor(id).map((c) => [c])];
    const all = conditionsFor(id);
    const pairs: Cond[][] = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (!clash(all[i], all[j])) pairs.push([all[i], all[j]]);
    for (const conds of [...(ONLY === 'pair' ? [] : singles), ...(ONLY === 'single' ? [] : pairs)]) {
      const cells: string[] = [];
      for (const [day, guns, level, mk] of KIT) {
        const n = conds.length > 1 ? N * 2 : N * 4;
        let won = 0, alive = 0, most = 0, secs = 0, mags = 0;
        for (let s = 0; s < n; s++) {
          const e = start(id, day, conds, guns, level, mk);
          let t = 0;
          for (; t < 400 && e.sideOp; t += DT) {
            e.advanceFrame(DT);
            most = Math.max(most, e.enemies.length);
          }
          const r = e.lastSideOpResult;
          if (r?.outcome === 'success') won++;
          alive += guns.length - (r?.kia.length ?? 3);
          secs += t;
          mags += 60 - e.ammoStock;
        }
        const pct = Math.round((won / n) * 100);
        cells.push(`d${day} ${String(pct).padStart(3)}% ${(alive / n).toFixed(1)} ${(secs / n).toFixed(0)}s`);
        if (process.env.MORE) cells.push(`(max ${most}, ${(mags / n).toFixed(0)} mags)`);
        if (won === 0) errors.push(`${id} on day ${day} with ${conds.join(' + ') || 'no condition'} was never won`);
      }
      console.log(`${id.padEnd(10)} ${(conds.join(' + ') || '-').padEnd(18)} ${cells.join('  ')}`);
    }
  }
}
if (errors.length) {
  console.error('check-conditions FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-conditions OK');
