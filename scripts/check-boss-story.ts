// Verification script for S6: unique nest-boss tags (ต้นน้ำ-NN) and Hive 3-phase fight.
//   npx tsx scripts/check-boss-story.ts
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() {
    return Object.keys(store).length;
  },
  clear() {
    for (const k of Object.keys(store)) delete store[k];
  },
  getItem: (k: string) => (k in store ? store[k] : null),
  key: (i: number) => Object.keys(store)[i] ?? null,
  removeItem: (k: string) => {
    delete store[k];
  },
  setItem: (k: string, v: string) => {
    store[k] = String(v);
  },
};

const C = await import('../src/game/campaign');
const B = await import('../src/game/bossStory');
const { GameEngine } = await import('../src/game/engine');

const errors: string[] = [];
const assert = (cond: boolean, msg: string) => {
  if (!cond) errors.push(msg);
};

// 1. Check nest-boss tags across 200 seeded cities: unique per district, never 17, Hive === ต้นน้ำ-17
for (let s = 1; s <= 200; s++) {
  const city = C.generateCity(s * 7919);
  const seen = new Set<string>();
  for (const z of city.zones) {
    const tag = B.nestBossTag(city, z.id);
    if (z.archetype === 'lz') {
      assert(tag === null, `LZ should have null boss tag (seed ${s})`);
    } else if (z.archetype === 'hive') {
      assert(tag === 'ต้นน้ำ-17', `Hive should be ต้นน้ำ-17, got ${tag} (seed ${s})`);
    } else {
      assert(!!tag && /^ต้นน้ำ-\d{2}$/.test(tag), `invalid district tag ${tag}`);
      assert(tag !== 'ต้นน้ำ-17', `district ${z.name} must never get ต้นน้ำ-17 (seed ${s})`);
      if (tag) {
        assert(!seen.has(tag), `duplicate tag ${tag} in city seed ${s}`);
        seen.add(tag);
      }
    }
  }
}

// Helper to enter final wave of The Hive in a campaign
function setupHiveBossRun(seed: number) {
  const c = C.newCampaign(seed);
  const city = C.getCity()!;
  const engine = new GameEngine();
  const hiveOp = C.buildOp(city.hiveId);
  assert(engine.startCampaignOp(hiveOp), 'failed to start Hive op');
  const eng = engine as unknown as {
    wave: number;
    phase: string;
    enemies: { id: number; hp: number; maxHp: number; armor: number; isBoss: boolean; hiveTendril?: boolean }[];
    spawnEnemy: (type: 'TYR') => void;
    damageEnemy: (e: unknown, dmg: number, owner: null, isCrit: boolean, dx: number, dz: number) => void;
  };
  eng.wave = hiveOp.finalWave;
  eng.phase = 'COMBAT';
  eng.spawnEnemy('TYR');
  return { c, engine, eng };
}

// 2. Hive 3-phase flow + Dao survival clear
{
  const { engine, eng } = setupHiveBossRun(42);
  let snap = engine.getSnapshot();
  assert(snap.activeBoss?.storyTag === 'ต้นน้ำ-17', `expected Hive storyTag ต้นน้ำ-17, got ${snap.activeBoss?.storyTag}`);
  assert(snap.hiveBoss?.phase === 'rage' && snap.hiveBoss.activeSceneId === 'hive_boss_p1', 'expected phase rage with hive_boss_p1');

  const boss = eng.enemies.find((e) => e.isBoss)!;
  assert(!!boss, 'Hive boss TYR missing');

  // Drop boss below 66% -> weeping + 3 tendrils
  eng.damageEnemy(boss, boss.maxHp * 0.4, null, false, 0, 1);
  snap = engine.getSnapshot();
  assert(snap.hiveBoss?.phase === 'weeping', `expected weeping phase, got ${snap.hiveBoss?.phase}`);
  assert(snap.hiveBoss?.activeSceneId === 'hive_boss_p2', `expected hive_boss_p2 scene, got ${snap.hiveBoss?.activeSceneId}`);
  assert(snap.hiveBoss?.tendrilsAlive === 3, `expected 3 tendrils alive, got ${snap.hiveBoss?.tendrilsAlive}`);
  assert(snap.hiveBoss?.daoHp === 100, `expected Dao HP 100 entering weeping`);

  // Shoot all 3 tendrils -> silent + weak point open
  const tendrils = eng.enemies.filter((e) => e.hiveTendril);
  for (const t of tendrils) eng.damageEnemy(t, t.hp + 50, null, false, 0, 1);
  snap = engine.getSnapshot();
  assert(snap.hiveBoss?.phase === 'silent', `expected silent phase after clearing tendrils, got ${snap.hiveBoss?.phase}`);
  assert(snap.hiveBoss?.weakPointOpen === true, 'expected weakPointOpen=true in silent phase');
  assert(snap.hiveBoss?.activeSceneId === 'hive_boss_p3', `expected hive_boss_p3 scene, got ${snap.hiveBoss?.activeSceneId}`);
  assert(boss.armor === 0, `expected boss armor 0 when weak point open, got ${boss.armor}`);
  assert((snap.hiveBoss?.daoHp ?? 0) === 100, 'Dao HP should remain unharmed when only shooting tendrils');

  // Finish the boss
  eng.damageEnemy(boss, boss.hp + 1000, null, true, 0, 1);
  snap = engine.getSnapshot();
  assert(snap.hiveBoss === null && snap.activeBoss === null, 'expected boss & hiveBoss cleared after defeat');
}

// 3. Shooting the core during weeping hurts Dao -> losing Dao = mission fail
{
  const { engine, eng } = setupHiveBossRun(99);
  const boss = eng.enemies.find((e) => e.isBoss)!;
  eng.damageEnemy(boss, boss.maxHp * 0.4, null, false, 0, 1); // enter weeping
  for (let i = 0; i < 15 && engine.getSnapshot().hiveBoss; i++) {
    eng.damageEnemy(boss, 500, null, false, 0, 1);
  }
  const failSnap = engine.getSnapshot();
  assert(failSnap.campaignReport?.won === false, 'losing Dao during weeping should fail the Hive op');
  assert(failSnap.phase === 'GAMEOVER', 'losing Dao should transition phase to GAMEOVER');
}

if (errors.length) {
  console.error(`check-boss-story FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log('check-boss-story OK: 200 cities tagged cleanly (no 17 on districts), Hive 3-phase + Dao fail condition verified.');
