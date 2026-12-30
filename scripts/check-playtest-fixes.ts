// Headless check of what the first alpha testers tripped over: class/perk picks that were put off, line of sight on
// side ops, intel played right before the boss, the Hive's shielded core, mission rewards on the result, merging.
//   bun run check:playtest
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
const DT = 1 / 30;
const errors: string[] = [];
const ok = (cond: unknown, msg: string) => {
  if (!cond) errors.push(msg);
};
const copy = (v: unknown) => JSON.parse(JSON.stringify(v));

// ---- class / perk picks
{
  const e: any = new GameEngine();
  const op = e.operators[0];
  e.scrap = 1e6;
  op.level = 2;
  e.onOperatorRankedUp(op);
  ok(e.pendingPromotionModal?.mode === 'CLASS', 'no class pick at level 2');
  e.dismissPromotionModal();
  ok(!e.pendingPromotionModal && op.pendingPromotion, 'a class pick put off is not marked as owed');

  const f: any = new GameEngine();
  const old = copy(e.buildSaveData());
  for (const o of old.operators) o.pendingPromotion = false; // what older versions saved
  f.applySaveData(old);
  ok(f.operators[0].pendingPromotion, 'an owed pick is lost by saving and loading');

  op.level = 5;
  e.openPromotion(op.id);
  ok(e.pendingPromotionModal?.mode === 'CLASS', 'the owed class pick does not reopen');
  e.selectOperatorClass(op.id, 'RIFLEMAN');
  ok(e.pendingPromotionModal?.mode === 'PERK', 'perks earned before the class was picked are not offered');
  const offer = e.pendingPromotionModal.perkChoices.join();
  e.dismissPromotionModal();
  e.openPromotion(op.id);
  ok(e.pendingPromotionModal.perkChoices.join() === offer, 'putting a perk off rerolls it');
  for (let i = 0; i < 2; i++) e.selectOperatorPerk(op.id, e.pendingPromotionModal.perkChoices[0]);
  ok(op.perks.length === 2 && new Set(op.perks).size === 2, `level 5 should hold 2 different perks: ${op.perks}`);
  ok(!e.pendingPromotionModal && !op.pendingPromotion, 'still asking with nothing owed');
}

// ---- side ops: nothing is shot through a building, and walls do not freeze the fight
for (const id of ['salvage', 'convoy', 'hunt']) {
  let kills = 0;
  let through = 0;
  let won = 0;
  const N = 4;
  for (let s = 0; s < N; s++) {
    const e: any = new GameEngine();
    e.wave = 8;
    e.operators = ['M4', 'M4', 'MP5', 'M870'].map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i));
    for (const o of e.operators) o.level = 3;
    e.ammoStock = 200;
    e.autoEvent = () => false;
    e.autoSearch = () => null;
    const D = (await import('../src/game/sideops')).SIDE_OPS as any;
    D[id].unlockWave = 1;
    ok(e.startSideOp(id, e.operators.map((o: any) => o.id)), `${id}: ${e.sideOpBlock(id)}`);
    const hurt = e.damageEnemy.bind(e);
    e.damageEnemy = (t: any, d: number, o: any, ...r: unknown[]) => {
      if (o && t.hp > 0 && t.hp <= d) {
        kills++;
        if (e.sightBlocked(o.x, o.z, t.x, t.z)) through++;
      }
      hurt(t, d, o, ...r);
    };
    for (let t = 0; t < 400 && e.sideOp; t += DT) e.advanceFrame(DT);
    ok(!e.sideOp, `${id}: never ended`);
    if (e.lastSideOpResult?.outcome === 'success') won++;
  }
  console.log(`${id}: ${kills} kills, ${through} with a building between, ${won}/${N} won`);
  // a round already in the air may land as the target rounds a corner
  ok(kills > 20 && through / kills < 0.05, `${id}: ${through} of ${kills} kills through buildings`);
}

// ---- intel pays in either slot, and every mission says what it brought
for (const slot of [0, 1]) {
  C.newCampaign(5);
  const zone = C.getCity()!.zones.find((z) => z.missions.includes('intel') && z.archetype !== 'hive')!;
  const e: any = new GameEngine();
  e.startCampaignOp(C.buildOp(zone.id));
  if (slot) {
    e.campaign.missionsDone = e.campaign.missions.filter((m: string) => m !== 'intel');
    e.wave = e.campaign.finalWave;
  } else e.wave = e.campaign.firstWave + 1;
  const last = e.campaign.finalWave;
  const boss = e.campaign.bossCountMult ?? 1;
  if (slot) e.campaign.missions = ['intel'];
  ok(e.startSideOp('salvage', e.operators.map((o: any) => o.id)), `intel slot ${slot}: ${e.sideOpBlock('salvage')}`);
  e.finishSideOp('success');
  const r = e.lastSideOpResult;
  if (slot) ok(e.campaign.finalWave === last && e.campaign.bossCountMult < boss, 'late intel brings nothing');
  else ok(e.campaign.finalWave === last - 1, 'early intel skips no day');
  console.log(`intel, mission ${slot + 1}:`, r.rewards.join(' | '));
  ok(r.rewards.length >= 3, 'intel rewards missing from the result');
}

// ---- Hive boss: soldiers on "strongest" leave the shielded core alone
// (one fight in five goes badly by luck alone, so five are fought and most must end with Dao alive)
let daoLost = 0;
for (let fight = 0; fight < 5; fight++) {
  C.newCampaign(5);
  const zone = C.getCity()!.zones.find((z) => z.archetype === 'hive')!;
  const e: any = new GameEngine();
  e.campaign = C.buildOp(zone.id);
  e.campaign.missions = [];
  e.operators = ['SPEAR', 'SPEAR', 'SPEAR', 'PKM', 'SR25', 'M82', 'SPEAR'].map((g, i) => e.createOperator(i + 1, `T-${i}`, g, i));
  for (const o of e.operators) Object.assign(o, { level: 7, unitClass: 'RIFLEMAN', targetMode: 'STRONGEST' }), (o.weapon.mk = 3), (o.weapon.attachments = ['tungsten_ap']);
  e.ammoStock = 900;
  e.repositionOperators();
  e.wave = e.campaign.finalWave;
  e.baseMaxHp = e.baseHp = 1e6; // only the boss is being tested
  let end = '';
  e.endCampaignOp = (w: boolean) => {
    end = w ? 'won' : 'Dao died';
    e.phase = 'GAMEOVER';
  };
  e.startNextWave();
  let weeping = 0;
  let dao = 0;
  for (let t = 0; t < 400 && e.phase === 'COMBAT'; t += DT) {
    e.advanceFrame(DT);
    if (e.hiveBoss?.phase === 'weeping') weeping += DT;
    dao = e.hiveBoss?.daoHp ?? dao;
  }
  console.log(`hive on "strongest": ${end || 'boss down'}, ${weeping.toFixed(1)} s of tendrils, Dao ${Math.round(dao)} hp`);
  ok(weeping > 0, 'hive boss: no tendril phase');
  if (end === 'Dao died') daoLost++;
}
ok(daoLost <= 2, `hive boss: Dao died in ${daoLost} of 5 fights`);

// ---- merging into a gun a soldier holds
{
  const e: any = new GameEngine();
  const op = e.operators[0];
  const spare = e.createOperator(99, 'X', op.weapon.baseId, 1).weapon;
  e.inventoryWeapons = [spare];
  e.mergeWeapon(op.weapon.uid);
  ok(op.weapon.mk === 2 && e.inventoryWeapons.length === 0, 'a stored duplicate does not merge into the held gun');
}

if (errors.length) {
  console.error('check-playtest-fixes FAILED:\n  ' + errors.join('\n  '));
  process.exit(1);
}
console.log('check-playtest-fixes OK');
