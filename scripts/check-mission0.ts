// Headless simulation check for Mission 0 (S5).
//   npx tsx scripts/check-mission0.ts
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

// play on the Blender layout the game ships (public/models/mission0/layout.glb), like the browser does
{
  const fs = await import('node:fs');
  const LY = await import('../src/game/mission0Layout');
  const file = process.env.M0_LAYOUT ?? 'public/models/mission0/layout.glb';
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file);
    const { layout, warnings } = LY.parseMission0Layout(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    LY.setMission0Layout(layout, warnings);
    console.log(`layout: ${file}${warnings.length ? ` (${warnings.length} warnings)` : ''}`);
  }
}
const C = await import('../src/game/campaign');
const S = await import('../src/game/story');
const { GameEngine } = await import('../src/game/engine');

const errors: string[] = [];
const assert = (cond: boolean, msg: string) => {
  if (!cond) errors.push(msg);
};

const camp = C.newCampaign(101);
assert(camp.mission0Done === false && camp.sakRecruited === false, 'new campaign should start with mission0Done=false');

const engine = new GameEngine();
assert(engine.startMission0(), 'startMission0() failed');

const beats: string[] = [];
let didHospital = false;
let didSandbags = false;

for (let tick = 0; tick < 5000; tick++) {
  const snap = engine.getSnapshot();
  const m0 = snap.mission0;
  if (!m0) break;

  if (m0.pendingBeat) {
    assert(S.scenesFor({ kind: 'mission0', beat: m0.pendingBeat }).length >= 1, `missing StoryScene for mission0 beat ${m0.pendingBeat}`);
    if (!beats.includes(m0.pendingBeat)) beats.push(m0.pendingBeat);
    engine.ackMission0Beat();
    continue;
  }

  if (m0.stage === 'hospital_start' && !didHospital) {
    didHospital = true;
    engine.setOptic('bhot');
    engine.advanceMission0FromHospital();
    continue;
  }

  if (m0.stage === 'intersection_prep' && !didSandbags) {
    didSandbags = true;
    engine.placeMission0Sandbags();
    continue;
  }

  engine.advanceFrame(0.1);
}

const finalSnap = engine.getSnapshot();
const expectedBeats = ['hospital_start', 'riverside_escort', 'intersection_sak', 'wave2_cop_kia', 'wave3_miniboss', 'heli_crash'];

assert(finalSnap.mission0 === null, `mission0 did not finish cleanly (stuck at ${finalSnap.mission0?.stage})`);
assert(JSON.stringify(beats) === JSON.stringify(expectedBeats), `unexpected beat order: ${beats.join(' -> ')}`);
assert(C.getCampaign()?.mission0Done === true, 'mission0Done should be true after completion');
assert(C.getCampaign()?.sakRecruited === true, 'sakRecruited should be true after completion');
assert(C.mission0CompletedEver() === true, 'mission0CompletedEver() should be true after completion');

// Verify next campaign slot sees mission0CompletedEver() and Sak joins campaign starter roster
const camp2 = C.newCampaign(202);
C.completeMission0(true);
assert(camp2.mission0Done === true && camp2.sakRecruited === true, 'skip Mission 0 should set mission0Done and sakRecruited');
const started = engine.startCampaignOp(C.buildOp(C.getCity()!.zones.find((z) => !C.zoneBlock(z.id))!.id));
assert(started, 'startCampaignOp failed after Mission 0');
const squad = () => engine.getSnapshot().operators;
const hasThana = () => squad().some((o) => /thana/i.test(o.callsign));
assert(squad().some((o) => o.callsign === C.SAK_CALLSIGN), 'Sak did not join campaign starter squad');
assert(!hasThana(), 'Thana must not be in the campaign squad (he is the commander)');
assert(squad().length === 3, `starter squad should be 3, got ${squad().length}`);

// Old saves with Thana in the squad: he becomes an ordinary soldier with the same progress (roster + checkpoint)
{
  const old = (sq: unknown) => {
    const d = JSON.parse(JSON.stringify(sq)) as { operators: { callsign: string; level: number; kills: number }[] };
    Object.assign(d.operators[0], { callsign: 'THANA (THERMAL)', level: 4, kills: 77 });
    d.operators[1].callsign = 'SGT SAK';
    return d;
  };
  const key = 'thermal9.campaign.v1';
  engine.saveGame('auto');
  const saved = JSON.parse(store[key]);
  saved.active.checkpoint = old(saved.active.checkpoint);
  saved.roster = old(saved.active.checkpoint);
  C.abandonCampaign(); // drops the in-memory copy, so the next read comes from storage
  store[key] = JSON.stringify(saved);
  const SL = await import('../src/game/slots');
  const names = SL.slotSummary(SL.activeSlot()).campaign?.squad.join() ?? '';
  assert(!/thana/i.test(names) && names.includes('SAK //'), `slot card squad not migrated: ${names}`);
  for (const start of [() => engine.resumeCampaignOp(), () => engine.startCampaignOp(C.getCampaign()!.active!.op)]) {
    assert(start(), 'old save did not load');
    const o = squad().find((x) => x.id === 0);
    assert(!hasThana() && o?.callsign === 'ALPHA-1 // MILLER' && o.level === 4 && o.kills === 77, `old save not migrated: ${JSON.stringify(o?.callsign)}`);
    assert(squad().some((x) => x.callsign === C.SAK_CALLSIGN), 'Sak lost in old save migration');
  }
}

if (errors.length) {
  console.error(`check-mission0 FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log(`check-mission0 OK: all 6 beats fired in order (${beats.join(' -> ')}), no permadeath, Sak recruited.`);
