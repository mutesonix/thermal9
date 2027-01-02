// Headless check of the mid-mission events (src/game/events.ts): the rolls, both answers, the pay, the win rates.
//   bun run check:events                     everything (exit 1 on any failure)
//   bun run check:events rules [-] [op]      rolls, placing, saves and what each answer does
//   bun run check:events balance [runs] [op] win rate by day: no event, passed by, got involved
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
let seed = 11;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const { SIDE_OPS } = await import('../src/game/sideops');
const E = await import('../src/game/events');
const campaign = await import('../src/game/campaign');
type Op = import('../src/game/sideops').SideOpId;
type Ev = import('../src/game/events').EventId;

const DT = 1 / 30;
const what = process.argv[2] ?? 'all';
const N = Number(process.argv[3] ?? 8);
const ALL: Op[] = ['convoy', 'salvage', 'hunt'];
const OPS = process.argv[4] ? ALL.filter((o) => o === process.argv[4]) : ALL;
const errors: string[] = [];
const ok = (yes: boolean, msg: string) => {
  if (!yes && !errors.includes(msg)) errors.push(msg);
};
for (const o of ALL) SIDE_OPS[o].unlockWave = 1;
for (const [k, d] of Object.entries(E.EVENTS)) ok([d.th, d.line, ...(k === 'storm' ? [] : [d.go?.th, d.go?.effect(5), d.pass?.th, d.pass?.effect]), d.busy].every((t) => !!t && /[ก-๙]/.test(t) && !/[—→]/.test(t)), `${k}: text`);

function start(id: Op, day: number, ev: Ev | null, go: boolean, guns = ['M4', 'M4', 'M9A4'], level = 3, mk = 1) {
  const e: any = new GameEngine();
  e.wave = day;
  e.operators = guns.map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i * 7 + 3));
  for (const o of e.operators) {
    o.level = level;
    o.weapon.mk = mk;
  }
  e.ammoStock = 60;
  e.medkits = 2;
  e.autoSearch = () => {
    const best = [...e.operators].sort((a: any, b: any) => b.hp - a.hp)[0];
    return best.hp > 55 ? best.id : null;
  };
  e.autoEvent = () => go;
  e.sideOpEvent = () => ev;
  if (!e.startSideOp(id, e.operators.map((o: any) => o.id))) throw new Error(`${id} day ${day}: ${e.sideOpBlock(id)}`);
  return e;
}

if (what !== 'balance') {
  // ---- rolls: the same after a reload, they all come round before any is met again, about 6 in 10
  const count: Record<string, number> = {};
  let ops = 0, met = 0, early = 0;
  for (let run = 0; run < 400; run++) {
    let seen: Ev[] = [];
    let last: Ev | null = null;
    const round = new Set<Ev>();
    for (let m = 0; m < 16; m++) {
      const op = ALL[(run + m) % 3];
      const s = run * 7919 + m * 104729;
      const a = E.rollEvent(op, s, seen);
      ok(a === E.rollEvent(op, s, seen), 'the same seed gives another event');
      ops++;
      if (!a) continue;
      met++;
      count[a] = (count[a] ?? 0) + 1;
      ok(E.eventsFor(op).includes(a), `${op}: ${a} can't happen there`);
      ok(a !== last, `${a} twice in a row`);
      if (round.has(a)) early++;
      round.add(a);
      if (round.size === E.EVENT_ORDER.length) round.clear();
      last = a;
      seen = E.noteSeen(seen, a);
    }
  }
  console.log(`met on ${Math.round((met / ops) * 100)}% of ${ops} ops, ${early} of ${met} before the round was full ·`, E.EVENT_ORDER.map((k) => `${k} ${count[k] ?? 0}`).join(', '));
  ok(met / ops > 0.5 && met / ops < 0.72, 'not about 6 in 10');
  ok(early / met < 0.06, 'events come back too soon');
  for (const op of ['blacksite', 'scavenge', 'home'] as Op[]) for (let s = 0; s < 200; s++) ok(!E.rollEvent(op, s * 977, []), `${op} has an event`);

  // ---- every event on many maps: it opens, both answers play out, nothing hangs, the thing is in reach
  for (const op of OPS)
    for (const ev of E.eventsFor(op))
      for (const go of ev === 'storm' ? [true] : [true, false]) {
        let opened = 0, turned = 0, told = 0, joined = 0, guests = 0;
        const runs = 6;
        for (let i = 0; i < runs; i++) {
          const e = start(op, 2 + i, ev, go);
          const L = e.sideOp.arena;
          const x = e.sideOp.event;
          const mid = L.blocks.filter((b: any) => !b.event && ['bldg', 'wall', 'container', 'shed', 'fountain'].includes(b.kind) && (b.y ?? 0) < 1 && Math.abs(b.x - x.x) < b.w / 2 - 0.3 && Math.abs(b.z - x.z) < b.d / 2 - 0.3);
          ok(!mid.length, `${op}/${ev}: stands inside a ${mid[0]?.kind}`);
          let asked = false, stuck = 0, t = 0, tail = 0;
          for (; t < 500 && e.sideOp; t += DT) {
            for (const o of e.operators) o.hp = Math.max(o.hp, 60);
            if (e.sideOp.convoyHp !== null) e.sideOp.convoyHp = 1000;
            e.advanceFrame(DT);
            const v = e.sideOp?.event;
            if (!v) break;
            if (v.stage !== 'wait' && v.stage !== 'clear') asked = true;
            stuck = v.stage === 'work' ? stuck + DT : 0;
            tail = Math.max(tail, stuck);
            if (e.operators.some((o: any) => o.guest)) guests = Math.max(guests, 1);
          }
          ok(tail < 20, `${op}/${ev}: nobody gets to it (${tail.toFixed(0)} s)`);
          ok(!e.sideOp, `${op}/${ev} (${go ? 'go' : 'pass'}): the op never ends`);
          const r = e.lastSideOpResult;
          ok(!e.operators.some((o: any) => o.guest || o.id === 9000), `${ev}: the borrowed soldier stays on the squad`);
          ok(!r?.event === !asked, `${op}/${ev}: met but not on the result screen`);
          if (!asked) continue;
          opened++;
          ok(r.event.id === ev && !!r.event.text, `${ev}: empty line on the result screen`);
          ok(e.eventsSeen.includes(ev), `${ev}: not ticked off`);
          if (r.event.bad) turned++;
          if (/บอก|ชี้ทาง/.test(r.event.text) && ev === 'bitten') told++;
          if (e.operators.length > 3) joined++;
          if (!go) ok(r.event.text === 'เดินผ่านไป', `${ev}: passed by, but it says ${r.event.text}`);
        }
        ok(opened >= (op === 'hunt' ? 4 : 6), `${op}/${ev}: opened on ${opened} of ${runs}`);
        if (go && ev === 'bitten') ok(turned > 0 && told > 0, `bitten: turned ${turned}, told ${told} of ${opened}`);
        if (go && ev === 'stray') ok(guests > 0, 'the wounded soldier never fights');
        if (!go) ok(!joined, `${ev}: passed by, and somebody joined`);
      }

  // ---- the storm: slows them, blinds us, never stops the team, and everything is as before once it is over
  {
    const walk = (op: Op, storm: boolean) => {
      const e = start(op, 6, 'storm', true);
      const v = e.sideOp.event;
      e.spawnQueue = [];
      if (storm) {
        v.stage = 'storm';
        v.timer = 10;
        v.left = 30;
      } else v.at = 1e9;
      const L = e.sideOp.arena;
      const far = L.route[Math.min(1, L.route.length - 1)];
      const out: Record<string, number> = {};
      for (const type of ['SHAM', 'RUN'] as const) {
        e.enemies = [];
        e.spawnEnemy(type, far.x, far.z - (L.routeLen ? 0 : 18));
        const q = e.enemies[0];
        q.hp = q.maxHp = 1e6;
        q.route = [];
        let sum = 0;
        for (let i = 0; i < 45; i++) {
          e.sideOpEnemyStep(q, DT);
          if (i >= 15) sum += Math.hypot(q.vx, q.vz);
        }
        out[type] = sum / 30;
      }
      return { ...out, sight: e.weatherMods().sensorRange, hit: e.weatherMods().hitPenalty } as Record<string, number>;
    };
    const dry = walk('hunt', false);
    const wet = walk('hunt', true);
    console.log(`storm: walker ${dry.SHAM.toFixed(2)} -> ${wet.SHAM.toFixed(2)} m/s, runner ${dry.RUN.toFixed(2)} -> ${wet.RUN.toFixed(2)} m/s, sight ${dry.sight} -> ${wet.sight} m, hit -${wet.hit - dry.hit}`);
    ok(wet.SHAM < dry.SHAM * 0.85 && wet.RUN < dry.RUN * 0.8, 'storm: the infected are not slower');
    ok(wet.sight === E.EVENT_RULES.STORM_SIGHT && wet.hit === dry.hit + E.EVENT_RULES.STORM_HIT, 'storm: we see as far as ever');
    const e = start('convoy', 6, 'storm', true);
    let halted = 0, blew = 0, peak = 0;
    for (let t = 0; t < 400 && e.sideOp && e.sideOp.event.stage !== 'done'; t += DT) {
      for (const o of e.operators) o.hp = 100;
      e.sideOp.convoyHp = 1000;
      if (e.sideOp.event.stage === 'storm') e.sideOp.progress = Math.min(e.sideOp.progress, e.sideOp.arena.routeLen - 6);
      e.advanceFrame(DT);
      if (!e.sideOp) break;
      if (E.eventHalts(e.sideOp.event)) halted++;
      if (e.sideOp.event.stage === 'storm') blew += DT;
      peak = Math.max(peak, e.stormLevel());
    }
    ok(!halted && peak === 1 && Math.abs(blew - E.EVENT_RULES.STORM_SECS) < 1, `storm: halted ${halted}, blew ${blew.toFixed(0)} s, peak ${peak}`);
    ok(!!e.sideOp && e.stormLevel() === 0 && e.weatherMods().sensorRange > 100, 'storm: still blind after it');
    const g: any = new GameEngine();
    g.sideOpsRun = 3;
    let storms = 0;
    for (let s = 0; s < 3000; s++) {
      g.runSeed = s * 7919;
      const op = ALL[s % 3];
      const c = g.sideOpConditions(op);
      for (const extra of [false, true]) {
        if (g.sideOpEvent(op, extra) !== 'storm') continue;
        storms++;
        ok(!['dark', 'fog'].some((q) => c.forced === q || (extra && c.extra === q)), 'storm: in the dark or the fog');
      }
    }
    ok(storms > 200, `storm: only ${storms} of 6000`);
  }

  // ---- what each answer hands over
  {
    const to = (id: Ev, op: Op = 'salvage', kits = 2) => {
      const e = start(op, 6, id, true);
      e.medkits = kits;
      e.sideOp.kitsLeft = kits;
      e.sideOp.search && (e.autoSearch = () => null);
      return e;
    };
    const until = (e: any, stage: string[]) => {
      for (let t = 0; t < 300 && e.sideOp && !stage.includes(e.sideOp.event.stage); t += DT) {
        for (const o of e.operators) o.hp = 100;
        e.advanceFrame(DT);
      }
    };
    let e = to('ambulance');
    until(e, ['done']);
    ok(e.medkits === 4 && e.sideOp.kitsLeft === 4, `ambulance: ${e.medkits} medkits`);
    e = to('stray');
    until(e, ['done']);
    ok(e.medkits === 1 && e.operators.length === 4 && e.operators[3].guest, 'stray: no medkit used, or nobody joined');
    const xp = e.operators[3].xp;
    e.grantOperatorXp(e.operators[3], 500);
    ok(e.operators[3].xp === xp, 'stray: the borrowed soldier ranks up');
    e.hurtOperator(e.operators[3], 999);
    ok(e.operators.length === 3 && !e.sideOp.kia.length, 'stray: his death counts as ours');
    e = to('stray', 'salvage', 0);
    until(e, ['done', 'passed']);
    ok(e.sideOp.event.stage === 'passed', 'stray: bandaged without a medkit');
    e = to('armoury');
    const mags = e.ammoStock, frags = e.grenades.frag;
    until(e, ['done']);
    ok(e.grenades.frag === frags + 2 && e.enemies.filter((q: any) => q.type === 'RIOT').length >= E.armouryRiots(6), 'armoury: no grenades or nobody inside');
    void mags;
    for (const luck of [0.1, 0.9]) {
      e = to('knock');
      e.fobLevels.barracks = 2; // a bunk is free
      e.sideOp.event.luck = luck;
      until(e, ['done']);
      const scrap = e.scrap;
      e.finishSideOp('success');
      ok(luck < 0.45 ? e.operators.length === 4 : e.scrap >= scrap + E.knockSalvage(6), `knock (${luck}): nothing for it`);
      e = to('knock');
      e.sideOp.event.luck = luck;
      until(e, ['done']);
      e.finishSideOp('wiped');
      ok(e.operators.length === 3 && e.lastSideOpResult.event.bad, 'knock: paid although nobody came back');
    }
    // the player's turn: nothing moves until it is answered
    e = to('radio');
    e.autoEvent = null;
    until(e, ['ask']);
    const t0 = e.sideOp.elapsed;
    for (let i = 0; i < 90; i++) e.advanceFrame(DT);
    ok(e.sideOp.elapsed === t0, 'the fight goes on while the player decides');
    e.chooseEvent(true);
    until(e, ['tell']);
    ok(e.sideOp.event.stage === 'tell' && !!E.PIM_CALLS[e.sideOp.event.call], 'radio: nothing to hear');
    e.closeEventTalk();
    e.finishSideOp('success');
    ok(e.pimCalls === 1, 'radio: the same call would play again');
    e.saveGame('auto');
    const back: any = new GameEngine();
    back.loadGame('auto');
    ok(back.pimCalls === 1 && back.eventsSeen[0] === 'radio', 'a reload forgets the events met');
    const old = JSON.parse(store['thermal9.save.v1.auto']);
    delete old.eventsSeen;
    delete old.pimCalls;
    store['thermal9.save.v1.auto'] = JSON.stringify(old);
    back.loadGame('auto');
    ok(back.eventsSeen.length === 0 && back.pimCalls === 0, 'an old save does not load');
  }

  // ---- campaign: none in the first district, the same when the op is opened again, Dr. Pim only once she is known
  let camp = 0, had = 0;
  for (let c = 0; c < 30; c++) {
    const st = campaign.newCampaign(5000 + c);
    const city = campaign.getCity()!;
    for (let turn = 0; turn < 6; turn++) {
      st.xp = 5000;
      const z = city.zones.find((o) => campaign.zoneBlock(o.id) === null && st.zones[o.id].status === 'enemy');
      if (!z) break;
      const op = campaign.buildOp(z.id);
      const e: any = new GameEngine();
      e.startCampaignOp(op);
      for (const m of op.missions) {
        const base = campaign.MISSIONS[m].base;
        const a = e.sideOpEvent(base);
        ok(a === e.sideOpEvent(base), 'campaign: another event when asked again');
        if (turn === 0 || z.archetype === 'hive') ok(!a, 'campaign: an event in the first district or the Hive');
        else {
          camp++;
          if (a) had++;
        }
        ok(a !== 'radio' || st.intelFound >= 1, 'Dr. Pim calls before anybody knows her');
        if (a) campaign.noteEvent(a, a === 'radio');
        if (m === 'intel') st.intelFound++;
      }
      st.active = null;
      st.zones[z.id].everCaptured = true;
      st.zones[z.id].status = 'player';
      st.turn++;
    }
  }
  console.log(`campaign: ${had} of ${camp} missions after the first district`);
  ok(had / camp > 0.45 && had / camp < 0.75, 'campaign: not about 6 in 10');
  campaign.abandonCampaign();
}

// ---- difficulty: the squads of check-conditions, nobody helping them. Day, guns, soldier level, gun mark
const KIT: [number, string[], number, number][] = [
  [4, ['M4', 'M9A4', 'G19'], 2, 1],
  [6, ['M4', 'M4', 'M9A4'], 3, 1],
  [9, ['M4', 'H416', 'M249'], 4, 1],
  [13, ['H416', 'SPEAR', 'PKM'], 6, 2],
];
if (what !== 'rules') {
  console.log('\n% won (soldiers left of 3, most infected at once) by day, nobody helping the squad');
  for (const id of OPS) {
    const base: number[] = [];
    for (const [ev, go] of [[null, false], ...E.eventsFor(id).map((k) => [k, true] as const)] as [Ev | null, boolean][]) {
      const cells: string[] = [];
      KIT.forEach(([day, guns, level, mk], k) => {
        let won = 0, alive = 0, most = 0, secs = 0;
        if (process.env.ONLY && !process.env.ONLY.split(",").includes(ev ?? "-")) return;
        const n = ev ? N : N * 2;
        for (let i = 0; i < n; i++) {
          const e = start(id, day, ev, go, guns, level, mk);
          let t = 0;
          for (; t < 400 && e.sideOp; t += DT) {
            e.advanceFrame(DT);
            most = Math.max(most, e.enemies.length);
          }
          if (e.lastSideOpResult?.outcome === 'success') won++;
          alive += 3 - (e.lastSideOpResult?.kia.length ?? 3);
          secs += t;
        }
        if (!ev) base[k] = most;
        cells.push(`d${day} ${String(Math.round((won / n) * 100)).padStart(3)}% ${(alive / n).toFixed(1)} max ${most} ${(secs / n).toFixed(0)}s`);
        ok(won > 0, `${id} on day ${day} with ${ev ?? 'no event'} was never won`);
      });
      console.log(`${id.padEnd(8)} ${(ev ?? '-').padEnd(10)} ${cells.join('   ')}`);
    }
  }
}
if (errors.length) {
  console.error('check-events FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-events OK');
