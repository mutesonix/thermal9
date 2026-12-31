// Headless check of the side ops: how the infected arrive and move, and how hard each op is by day.
//   bun run check:sideops            movement on every side-op map + the difficulty table (exit 1 on any failure)
//   bun run check:sideops move|balance [seeds] [op]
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
const { rollConditions } = await import('../src/game/conditions');
const { SIDE_OPS, isGunRun, isOptionalOp, ALL_SIDE_OPS: SIDE_OP_ORDER } = await import('../src/game/sideops');

// the campaign plays them earlier than Endless offers them
for (const o of SIDE_OP_ORDER) SIDE_OPS[o].unlockWave = 1;
const DT = 1 / 30;
const what = process.argv[2] ?? 'all';
const N = Number(process.argv[3] ?? 6);
/** `none` as the fifth word: the team walks past everything it finds */
const OPEN = process.argv[5] !== 'none';
const OPS = process.argv[4] ? SIDE_OP_ORDER.filter((o) => o === process.argv[4]) : SIDE_OP_ORDER;
const errors: string[] = [];
const TALL = new Set(['bldg', 'shed', 'container', 'fence', 'wall']);
const LOW = new Set(['car', 'dumpster', 'crate', 'barrel', 'planter', 'jersey', 'fountain']);

/** a careful player at the finds: the healthiest soldier opens it, unless the team is hurt */
const openIt = (e: any) => (spot: any) => {
  const best = [...e.operators].sort((a: any, b: any) => b.hp - a.hp)[0];
  if (spot.note) return spot.note === 'medical' ? best.id : null; // containers: by their papers
  return best.hp > 55 ? best.id : null;
};
/** the one thing the player does here: points at a drum when a pack is around it and the team is not */
function useDrums(e: any) {
  const d = e.drums.find((d: any) => e.enemies.filter((x: any) => Math.hypot(x.x - d.x, x.z - d.z) < 5).length >= 3 && e.operators.every((o: any) => Math.hypot(o.x - d.x, o.z - d.z) > 7));
  e.laserActive = !!d;
  if (d) e.setLaserCoords(d.x, d.z);
}
function start(id: string, day: number, guns: string[], level = 1, mk = 1, search = true, conditions = false) {
  const e: any = new GameEngine();
  e.wave = day;
  if (isOptionalOp(id as any)) e.sideOpBlock = () => null; // campaign only
  // the way to a named gun is always under both conditions
  if (isGunRun(id as any) && conditions) {
    const cond = rollConditions(id as any, Math.floor(Math.random() * 1e9));
    e.sideOpConditions = () => cond;
  }
  store['thermal9.blacksite.day'] = '';
  e.operators = guns.map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i * 7 + 3));
  for (const o of e.operators) {
    o.level = level;
    o.weapon.mk = mk;
  }
  e.ammoStock = 60;
  e.autoEvent = () => false;
  e.autoSearch = search ? openIt(e) : () => null;
  if (!e.startSideOp(id, e.operators.map((o: any) => o.id))) throw new Error(`${id} day ${day}: ${e.sideOpBlock(id)}`);
  return e;
}

// ---- movement: nobody shoots, so every body has to walk all the way in
if (what !== 'balance')
  for (const id of OPS) {
    let bodies = 0, inTall = 0, inLow = 0, seenSpawn = 0, jumps = 0, worst = 0, far = 0, secs = 0;
    const stuck = new Set<string>();
    for (let s = 0; s < N; s++) {
      const e = start(id, 6, ['G19', 'G19', 'M9A4'], 1, 1, false); // whoever sits in a cupboard is meant to be seen
      const L = e.sideOp.arena;
      const solid = L.blocks.filter((b: any) => TALL.has(b.kind) || LOW.has(b.kind));
      const last = new Map<number, { x: number; z: number; ax: number; az: number; t: number }>();
      for (const o of e.operators) o.weapon = null;
      for (let t = 0; t < 80 && e.sideOp; t += DT) {
        for (const o of e.operators) o.hp = 100;
        if (e.sideOp.convoyHp !== null) e.sideOp.convoyHp = 1e6;
        if (e.sideOp.timeLeft !== null) e.sideOp.timeLeft = 50;
        e.advanceFrame(DT);
        if (!e.sideOp) break;
        secs += DT;
        for (const en of e.enemies) {
          const p = last.get(en.id);
          const team = Math.min(...e.operators.map((o: any) => Math.hypot(o.x - en.x, o.z - en.z)));
          if (!p) {
            bodies++;
            if (e.onCamera?.(en.x, en.z)) seenSpawn++;
            last.set(en.id, { x: en.x, z: en.z, ax: en.x, az: en.z, t });
          } else {
            const step = Math.hypot(en.x - p.x, en.z - p.z);
            worst = Math.max(worst, step);
            if (step > 0.55) jumps++;
            p.x = en.x;
            p.z = en.z;
            if (en.attacking || en.speedNow === 0 || team < 4 || Math.hypot(en.x - p.ax, en.z - p.az) > 1) {
              p.ax = en.x;
              p.az = en.z;
              p.t = t;
            } else if (t - p.t > 3) stuck.add(`${s}:${en.id}`);
          }
          for (const b of solid) {
            const c = Math.cos(b.rot ?? 0), q = Math.sin(b.rot ?? 0), dx = en.x - b.x, dz = en.z - b.z;
            if (Math.abs(dx * c - dz * q) < b.w / 2 - 0.05 && Math.abs(dx * q + dz * c) < b.d / 2 - 0.05) {
              if (TALL.has(b.kind)) inTall += DT;
              else inLow += DT;
              break;
            }
          }
        }
      }
      if (e.sideOp) for (const en of e.enemies) if (Math.min(...e.operators.map((o: any) => Math.hypot(o.x - en.x, o.z - en.z))) > 12 ) far++;
    }
    console.log(`${id.padEnd(10)} ${bodies} infected: ${seenSpawn} appeared on camera, ${inTall.toFixed(1)} s inside buildings, ${inLow.toFixed(1)} s inside cars and props, ${jumps} jumps (longest step ${worst.toFixed(2)} m), ${stuck.size} stuck, ${far} not there after 80 s`);
    if (seenSpawn || inTall > 0 || inLow > 0 || jumps || stuck.size > bodies * 0.02) errors.push(`${id}: infected appear on camera, cut through buildings, jump or get stuck`);
  }

// ---- difficulty: what the squad can own by then, no player input
// day, guns, soldier level, gun mark: deliberately on the poor side for the day
const KIT: [number, string[], number, number][] = [
  [2, ['G19', 'M9A4', 'G19'], 1, 1],
  [3, ['G19', 'M9A4', 'G19'], 2, 1],
  [4, ['M4', 'M9A4', 'G19'], 2, 1],
  [6, ['M4', 'M4', 'M9A4'], 3, 1],
  [9, ['M4', 'H416', 'M249'], 4, 1],
  [13, ['H416', 'SPEAR', 'PKM'], 6, 2],
  [18, ['SPEAR', 'SPEAR', 'PKM'], 7, 2],
];
if (what !== 'move') {
  console.log('\nwon / team left / seconds, nobody helping the squad (named guns: under two conditions, and somebody pointing at the drums)');
  for (const id of OPS)
    for (const [day, guns, level, mk] of KIT) {
      let won = 0, alive = 0, secs = 0, kills = 0, hurt = 0, salvage = 0, parts = 0, bits = 0;
      const n = N * 4;
      for (let s = 0; s < n; s++) {
        const e = start(id, day, guns, level, mk, OPEN, true);
        const parts0 = e.parts;
        let t = 0;
        let low = 100;
        for (; t < 300 && e.sideOp; t += DT) {
          if (id === 'drums') useDrums(e);
          e.advanceFrame(DT);
          if (e.sideOp) low = Math.min(low, ...e.operators.map((o: any) => o.hp));
        }
        hurt += e.lastSideOpResult?.kia.length ? 0 : low;
        const r = e.lastSideOpResult;
        if (r?.outcome === 'success') won++;
        alive += guns.length - (r?.kia.length ?? 3);
        secs += t;
        kills += e.kills;
        salvage += r?.salvage ?? 0;
        parts += e.parts - parts0;
        bits += r?.gained.length ?? 0;
      }
      console.log(`${id.padEnd(10)} day ${String(day).padStart(2)} ${guns.join('+').padEnd(18)} ${String(Math.round((won / n) * 100)).padStart(3)}% won, ${(alive / n).toFixed(1)}/3 alive, worst hurt ${(hurt / n).toFixed(0)} HP, ${(secs / n).toFixed(0)} s, ${(kills / n).toFixed(0)} kills, brought ${(salvage / n).toFixed(0)} Salvage ${(parts / n).toFixed(1)} Parts ${(bits / n).toFixed(1)} attachments`);
    }
}
if (errors.length) {
  console.error('check-sideops FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-sideops OK');
