// Plays whole campaigns with a simple commander (buys guns, squad, ammo, repairs; uses mortar, A-10, grenades) to see
// how hard each day really is, and above all how the Hive compares with the districts before it.
//   bun run sim:campaign [campaigns] [first seed] [skill 0-1] [Hive tries per campaign] [Hive first waves, e.g. 11,14]
// Every campaign reaches the Hive with the squad, guns and salvage it earned on the way. A district that is lost is
// tried again (up to 6 times), as a player would. The bot is not a player: compare days with each other, don't read
// the win rates as real ones.
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
let seed = 1;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { GameEngine } = await import('../src/game/engine');
const C = await import('../src/game/campaign');
const { ATTACHMENT_BY_ID, WEAPONS, WEAPON_BY_ID } = await import('../src/config/balance');
const { oneOfAKind } = await import('../src/game/guns');
const { isTired } = await import('../src/game/tired');
const DT = 1 / 30;
const [campaigns, firstSeed, skill, hiveTries] = [2, 3, 4, 5].map((i, k) => Number(process.argv[i] ?? [6, 1, 1, 3][k]));

const hiveStarts = process.argv[6] ? process.argv[6].split(',').map(Number) : [];

interface Day {
  where: string;
  wave: number;
  won: boolean;
  /** wall HP lost on the day, in % of the full wall */
  lost: number;
  /** infected that got within 12 m of the wall, in % of the day's horde */
  close: number;
  secs: number;
  /** weather and theme of the day */
  kind: string;
}
const days: Day[] = [];

const dps = (id: string, mk = 1) => {
  const w = WEAPON_BY_ID[id];
  if (!w || w.isEmplacement) return 0;
  if (w.category === 'LAUNCHER') return id === 'M79' ? 70 : id === 'M32' ? 110 : 60; // splash is not in the formula below
  const burst = w.burst * (60 / w.rpm) + w.pause;
  const cycle = (w.mag / w.burst) * burst + w.reload;
  return ((w.dmg * w.pellets * w.mag) / cycle) * (w.acc / 60) * Math.min(1, w.range / 45) * (0.7 + w.pen / 130) * (1 + ((w.lastRoundMult ?? 1) - 1) / w.mag) * (1 + 0.2 * (mk - 1));
};

/** answer whatever window is open */
function windows(e: any) {
  for (let i = 0; i < 60; i++) {
    if (e.pendingAirdrop) {
      const best = [...e.pendingAirdrop.choices].sort((a: any, b: any) => (b.weaponId ? dps(b.weaponId, 2) : 60) - (a.weaponId ? dps(a.weaponId, 2) : 60))[0];
      e.claimAirdrop(best.id);
    } else if (e.pendingDebrief) e.closeDebrief();
    else if (e.pendingPromotionModal) {
      const m = e.pendingPromotionModal;
      if (m.mode === 'CLASS') e.selectOperatorClass(m.operatorId, m.operatorId % 3 === 2 ? 'GUNNER' : 'RIFLEMAN');
      else if (m.perkChoices?.length) e.selectOperatorPerk(m.operatorId, m.perkChoices[0]);
      else e.dismissPromotionModal();
    } else if (e.lastSideOpResult) e.dismissSideOpResult();
    else return;
  }
}

/** spend the break the way a sensible player does */
function shop(e: any) {
  const arm = () => {
    // best guns into the hands of the squad
    for (const op of [...e.operators].sort((a: any, b: any) => b.level - a.level)) {
      const best = [...e.inventoryWeapons].sort((a: any, b: any) => dps(b.baseId, b.mk) - dps(a.baseId, a.mk))[0];
      if (best && dps(best.baseId, best.mk) > (op.weapon ? dps(op.weapon.baseId, op.weapon.mk) : 0) && e.canEquipWeapon(op.id, best.uid).ok) e.equipWeapon(op.id, best.uid);
    }
    for (const op of e.operators) if (op.weapon) for (let i = 0; i < 2; i++) e.mergeWeapon(op.weapon.uid);
    for (const w of [...e.inventoryWeapons]) if (!w.vaultUid && !oneOfAKind(w.baseId)) e.dismantleWeapon(w.uid);
    for (const a of [...e.inventoryAttachments]) for (const op of e.operators) if (op.weapon && e.canMountAttachment(op.weapon, a.baseId).ok && op.weapon.attachments.length < 5) {
      const before = op.weapon.attachments.length;
      e.mountAttachmentOnWeapon(a.uid, op.weapon.uid);
      if (op.weapon.attachments.length > before) break;
    }
    for (const a of [...e.inventoryAttachments]) if (e.inventoryAttachments.length > 4) e.breakAttachment(a.uid);
    for (const op of [...e.operators].sort((a: any, b: any) => (b.weapon ? dps(b.weapon.baseId) : 0) - (a.weapon ? dps(a.weapon.baseId) : 0))) if (op.weapon) e.upgradeGun(op.weapon.uid);
  };
  arm();
  while (e.baseHp < e.baseMaxHp - 150 && e.repairsThisWave < 2) {
    const s = e.scrap;
    e.repairFob();
    if (e.scrap === s) break;
  }
  while (e.ammoStock < e.ammoCap() * 0.7 && e.scrap >= 55) e.buyAmmo();
  for (let guard = 0; guard < 20; guard++) {
    const s = e.scrap;
    const reserve = 120;
    const weak = [...e.operators].filter((o: any) => o.weapon).sort((a: any, b: any) => dps(a.weapon.baseId, a.weapon.mk) - dps(b.weapon.baseId, b.weapon.mk))[0];
    const now = weak ? dps(weak.weapon.baseId, weak.weapon.mk) : 0;
    const gun = WEAPONS.filter((w: any) => e.gunOnSale(w) && w.cost <= e.scrap - reserve / 2 && dps(w.id) > now * 1.25).sort((a: any, b: any) => (dps(b.id) - now) / b.cost - (dps(a.id) - now) / a.cost)[0];
    if (gun) {
      e.buyWeapon(gun.id);
      arm();
    } else if (e.scrap > 400 + reserve && e.operators.length < e.squadCap()) e.recruitOperator();
    else if (e.fobLevels.barracks < 6 && e.scrap > 900 + reserve) e.upgradeFob('barracks');
    else if (e.fobLevels.bunker < 4 && e.scrap > 500 + reserve) e.upgradeFob('bunker');
    else if (e.scrap > 140 * e.wallLevel + 350 + reserve) e.upgradeWall();
    if (e.scrap === s) break;
  }
  while (e.grenades.frag < e.grenadeCap() && e.scrap > 350) {
    const s = e.scrap;
    e.buyGrenade('frag');
    if (e.scrap === s) break;
  }
}

/** the thickest knot of infected in a band of the street */
function knot(e: any, zMin: number, zMax: number, r: number) {
  let best: any = null;
  let n = 0;
  const pool = e.enemies.filter((q: any) => q.z > zMin && q.z < zMax && Math.abs(q.x) < 13 && !q.hiveTendril);
  for (let i = 0; i < Math.min(14, pool.length); i++) {
    const c = pool[Math.floor(Math.random() * pool.length)];
    const k = pool.reduce((s: number, q: any) => s + (Math.hypot(q.x - c.x, q.z - c.z) < r ? 1 : 0), 0);
    if (k > n) [best, n] = [c, k];
  }
  return { at: best, n };
}

function fight(e: any, where: string): boolean {
  const wave = e.wave;
  const hp0 = e.baseHp;
  const f = e.dayForecast();
  const kind = [f.night === 'CLEAR' ? '' : f.night, f.theme, f.boss ? `${f.boss} boss` : ''].filter(Boolean).join(' ') || 'plain';
  e.startNextWave();
  if (e.phase !== 'COMBAT') throw new Error(`${where} wave ${wave}: does not start`);
  const horde = e.spawnQueue.length;
  const close = new Set<number>();
  let low = e.baseHp;
  let secs = 0;
  for (; secs < 420 && e.phase === 'COMBAT'; secs += DT) {
    e.advanceFrame(DT);
    if (e.pendingAirdrop) windows(e); // a dead boss stops the clock until the crate is picked
    low = Math.min(low, e.baseHp);
    const tick = Math.round(secs / DT);
    if (tick % 10 === 0) for (const q of e.enemies) if (q.z > -12) close.add(q.id);
    if (tick % 30 === 0 && Math.random() < skill * 0.6) {
      const boss = e.enemies.find((q: any) => q.isBoss || q.isMiniBoss);
      const shielded = e.hiveBoss?.phase === 'weeping';
      const m = knot(e, -58, -14, 6);
      if (e.cooldowns.mortar <= 0 && m.n >= 7) {
        e.armSupport('mortar');
        if (e.armedSupport) e.onPointerDown(m.at.x, Math.min(-13, m.at.z + m.at.baseSpeed * 4));
      } else if (boss && !shielded && boss.z > -60 && e.cooldowns.a10 <= 0) {
        e.armSupport('a10');
        if (e.armedSupport) e.onPointerDown(boss.x, boss.z + boss.baseSpeed * 5);
      } else {
        const g = knot(e, -30, -9, 5);
        if (g.n >= 6 && e.grenades.frag > 0) {
          e.armedSupport = 'frag';
          e.onPointerDown(g.at.x, g.at.z + 2);
        }
      }
      e.onPointerUp();
    }
  }
  const won = e.phase !== 'GAMEOVER' && secs < 420;
  days.push({ where, wave, won, lost: won ? Math.round((100 * (hp0 - low)) / e.baseMaxHp) : 100, close: Math.round((100 * close.size) / Math.max(1, horde)), secs, kind });
  return won;
}

function mission(e: any, optional?: string) {
  // played for real by the four best soldiers; the result only matters for what it hands the main fight
  const m = optional ?? e.campaign.missions[0];
  const id = C.missionInfo(m as keyof typeof C.MISSIONS, e.campaign.gun).base;
  // two teams take turns: a tired soldier only goes when two levels better than the rested one
  const rank = (o: any) => o.level - (isTired(o, e.operators.length) ? 2 : 0);
  const team = [...e.operators].filter((o: any) => o.weapon && !o.wounded).sort((a: any, b: any) => rank(b) - rank(a)).slice(0, 4).map((o: any) => o.id);
  e.autoEvent = () => e.sideOp.kitsLeft > 0;
  // at a find: the healthiest soldier opens it, unless the whole team is hurt (containers: by their papers)
  e.autoSearch = (spot: any) => {
    const best = [...e.operators].sort((a: any, b: any) => b.hp - a.hp)[0];
    if (spot.note) return spot.note === 'medical' ? best.id : null;
    return best.hp > 55 ? best.id : null;
  };
  if (!e.startSideOp(id, team)) {
    if (optional) {
      e.campaign.optional = e.campaign.optional.filter((x: string) => x !== m);
      return;
    }
    e.campaign.missions.shift();
    (e.campaign.missionsFailed ??= []).push(m);
    return;
  }
  for (let t = 0; t < 400 && e.sideOp; t += DT) {
    if (e.sideOp.id === 'drums') {
      // points at a drum when a pack is round it and the team is not
      const d = e.drums.find((d: any) => e.enemies.filter((x: any) => Math.hypot(x.x - d.x, x.z - d.z) < 5).length >= 3 && e.operators.every((o: any) => Math.hypot(o.x - d.x, o.z - d.z) > 7));
      e.laserActive = !!d;
      if (d) e.setLaserCoords(d.x, d.z);
    }
    e.advanceFrame(DT);
  }
  e.laserActive = false;
  if (e.sideOp) e.withdrawSideOp();
}

/** attachments found before the Hive, by class and source */
const found: Record<string, number> = {};
function countParts(e: any) {
  const add = (src: string, tier: string) => (found[`${tier} ${src}`] = (found[`${tier} ${src}`] ?? 0) + 1);
  const loot = e.rollLoot.bind(e);
  e.rollLoot = (q: any) => {
    const [bag, haul] = [e.inventoryAttachments.length, e.sideOp?.haul.length ?? 0];
    loot(q);
    for (const a of e.inventoryAttachments.slice(bag)) add('kill', ATTACHMENT_BY_ID[a.baseId].tier);
    for (const h of e.sideOp?.haul.slice(haul) ?? []) add('mission kill', h.tier);
  };
  const open = e.openSpot.bind(e);
  e.openSpot = (...a: any[]) => {
    const n = e.sideOp.haul.length;
    open(...a);
    for (const h of e.sideOp?.haul.slice(n) ?? []) add('search', h.tier);
  };
  const claim = e.claimAirdrop.bind(e);
  e.claimAirdrop = (id: string) => {
    const c = e.pendingAirdrop?.choices.find((x: any) => x.id === id);
    if (c?.attachmentId) add(e.pendingAirdrop.mission ? 'reward' : 'boss crate', ATTACHMENT_BY_ID[c.attachmentId].tier);
    claim(id);
  };
}

const extras: Record<string, { won: number; n: number }> = {};

/** one district from start to end; false = lost */
function runOp(zoneId: number, label?: string): boolean {
  const e: any = new GameEngine();
  const op = C.buildOp(zoneId);
  if (!label) countParts(e);
  e.startCampaignOp(op);
  const where = label ?? (op.kind === 'defend' ? 'defence' : `tier ${op.tier}`);
  while (!e.campaignReport) {
    windows(e);
    if (e.campaignWonPending) {
      e.advanceFrame(DT);
      continue;
    }
    if (e.phase === 'GAMEOVER') break;
    while (e.campaignMissionDue()) {
      mission(e);
      windows(e);
    }
    // what is optional goes when the squad is fit for it
    for (const m of [...(e.campaign.optional ?? [])]) {
      if (e.sideOpBlock(C.missionInfo(m as keyof typeof C.MISSIONS, e.campaign.gun).base) || e.operators.filter((o: any) => o.weapon && !o.wounded).length < 4) continue;
      mission(e, m);
      const r = (extras[m] ??= { won: 0, n: 0 });
      r.n++;
      if (e.lastSideOpResult?.outcome === 'success') r.won++;
      windows(e);
    }
    shop(e);
    windows(e);
    if (!fight(e, where)) {
      if (!e.campaignReport) e.endCampaignOp(false);
      return false;
    }
  }
  return !!e.campaignReport?.won;
}

/** what a player looks at on the city map: the truck's best gun */
const trucks = { came: 0, bought: 0 };
function visitTruck() {
  const g = C.campaignGuns();
  while (g.reveals.length) C.dismissGunReveal();
  const offers = (g.truck?.offers ?? []).filter((o) => !C.truckBlock(o.id)).sort((a, b) => dps(b.id) - dps(a.id));
  if (g.truck) trucks.came++;
  if (offers[0] && C.buyFromTruck(offers[0].id)) trucks.bought++;
}

const ops: Record<string, { won: number; n: number }> = {};
const tally = (k: string, won: boolean) => {
  const o = (ops[k] ??= { won: 0, n: 0 });
  o.n++;
  if (won) o.won++;
};
for (let i = 0; i < campaigns; i++) {
  seed = (firstSeed + i) * 7919;
  for (const k of Object.keys(store)) delete store[k];
  C.newCampaign((firstSeed + i) * 104729);
  C.completeMission0(true);
  const city = C.getCity()!;
  let tries = 0;
  for (let turn = 0; turn < 40; turn++) {
    visitTruck();
    const c = C.getCampaign()!;
    const open = city.zones.filter((z) => !C.zoneBlock(z.id));
    const pick = open.find((z) => c.zones[z.id].status === 'contested') ?? open.sort((a, b) => a.tier - b.tier)[0];
    if (!pick || pick.archetype === 'hive') break;
    const kind = c.zones[pick.id].status === 'contested' ? 'defence' : `tier ${pick.tier}`;
    const won = runOp(pick.id);
    tally(kind, won);
    if (!won && ++tries > 6) break;
  }
  if (C.zoneBlock(city.hiveId)) {
    console.log(`campaign ${firstSeed + i}: never reached the Hive (${C.zoneBlock(city.hiveId)})`);
    continue;
  }
  const saved = JSON.stringify(C.getCampaign());
  const r = C.getCampaign()!.roster as any;
  console.log(`campaign ${firstSeed + i}: Hive on turn ${C.getCampaign()!.turn}, ${r.operators.length} soldiers (levels ${r.operators.map((o: any) => o.level).join(',')}), ${r.operators.map((o: any) => `${o.weapon?.baseId}${o.weapon?.mk}`).join(' ')}, ${r.scrap} salvage`);
  if (process.env.ARSENAL) console.log(`  storage: ${r.inventoryWeapons.map((w: any) => w.baseId + w.mk).join(' ')} · parts ${r.parts}`);
  // the same squad tries every start being compared
  for (const first of hiveStarts.length ? hiveStarts : [null])
    for (let k = 0; k < hiveTries; k++) {
      seed = (firstSeed + i) * 7919 + k + 1;
      Object.assign(C.getCampaign()!, JSON.parse(saved));
      if (first !== null) C.CAMPAIGN_RULES.TIER_FIRST_WAVE[5] = first;
      const name = first === null ? 'Hive' : `Hive@${first}`;
      tally(name, runOp(city.hiveId, name));
    }
}

const mean = (l: number[]) => (l.length ? Math.round(l.reduce((s, v) => s + v, 0) / l.length) : 0);
console.log('\nwhere     wave  days   won   wall lost   reached the wall   length');
for (const where of ['tier 1', 'tier 2', 'tier 3', 'tier 4', 'defence', ...new Set(days.map((d) => d.where).filter((w) => w.startsWith('Hive')))])
  for (const wave of [...new Set(days.filter((d) => d.where === where).map((d) => d.wave))].sort((a, b) => a - b)) {
    const l = days.filter((d) => d.where === where && d.wave === wave);
    console.log(`${where.padEnd(9)} ${String(wave).padStart(4)}  ${String(l.length).padStart(4)}  ${String(mean(l.map((d) => (d.won ? 100 : 0)))).padStart(3)}%  ${String(mean(l.map((d) => d.lost))).padStart(8)}%  ${String(mean(l.map((d) => d.close))).padStart(15)}%  ${String(mean(l.map((d) => d.secs))).padStart(6)}s`);
  }
const lostHive = days.filter((d) => !d.won && d.where.startsWith('Hive'));
if (lostHive.length) console.log('\nHive days lost: ' + lostHive.map((d) => `${d.where} wave ${d.wave} (${d.kind})`).join(' · '));
console.log('\nattachments found: ' + Object.entries(found).sort().map(([k, n]) => `${k} ${n}`).join(' · '));
console.log('optional missions won: ' + Object.entries(extras).map(([k, o]) => `${k} ${o.won}/${o.n}`).join(' · '));
console.log(`supply truck: came ${trucks.came} times, bought from ${trucks.bought}`);
console.log('\noperations won: ' + Object.entries(ops).map(([k, o]) => `${k} ${o.won}/${o.n}`).join(' · '));
export {};
