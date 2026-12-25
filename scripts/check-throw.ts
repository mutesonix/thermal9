// Headless check of grenade throws: who throws, and that nothing leaves the hand before the animation says so.
//   bun run check:throw      a few seconds, exit 1 on any failure
(globalThis as unknown as { localStorage: unknown }).localStorage = { length: 0, key: () => null, clear() {}, getItem: () => null, setItem() {}, removeItem() {} };
const { GameEngine } = await import('../src/game/engine');
const { SAK_CALLSIGN } = await import('../src/game/campaign');
const { THROW_RELEASE, THROW_TOTAL, throwClipTime } = await import('../src/game/throwTiming');

const DT = 1 / 30;
const errors: string[] = [];
const ok = (what: string, cond: boolean) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) errors.push(what);
};
const run = (e: any, s: number) => {
  for (let t = 0; t < s - 1e-6; t += DT) {
    if (e.mission0) e.mission0.pendingBeat = null;
    e.stepSimulation(DT);
  }
};
const blasts = (e: any) => e.thermalEvents.filter((x: any) => x.type === 'explosion').length;

{
  const e: any = new GameEngine();
  const who = new Set<number>();
  for (let i = 0; i < 40; i++) {
    e.grenades.frag = 1;
    e.throwGrenade('frag', 0, -18);
    who.add(e.pendingNades[0].throwerId);
    e.pendingNades = [];
    for (const o of e.operators) o.throwing = 0;
  }
  ok(`FOB: any of the squad throws (${who.size} of ${e.operators.length})`, who.size === e.operators.length);

  e.grenades.frag = 2;
  e.throwGrenade('frag', 0, -18);
  e.throwGrenade('frag', 3, -18);
  ok('FOB: two throws at once come from two soldiers', e.pendingNades[0].throwerId !== e.pendingNades[1].throwerId);
  const n = e.pendingNades[0];
  e.thermalEvents = [];
  run(e, THROW_RELEASE - 0.1);
  ok('still in the hand just before the release', n.hold > 0 && n.timer === n.fuse);
  run(e, 0.2);
  ok('in the air just after it', n.hold === 0 && n.timer < n.fuse);
  run(e, n.fuse + 0.2);
  ok('both go off', e.pendingNades.length === 0 && blasts(e) === 2);
  ok('the throwers are free again', e.operators.every((o: any) => !o.throwing));

  e.grenades.frag = 1;
  e.throwGrenade('frag', 0, -18);
  run(e, 0.3);
  e.operators = e.operators.filter((o: any) => o.id !== e.pendingNades[0].throwerId);
  run(e, 0.1);
  ok('a soldier lost before the release: the grenade is not', e.pendingNades.length === 0 && e.grenades.frag === 1);
}
{
  const e: any = new GameEngine();
  e.startMission0();
  const sak = e.renderOperators().find((o: any) => o.callsign === SAK_CALLSIGN);
  e.grenades.frag = 2;
  e.throwGrenade('frag', sak.x, sak.z + 25);
  ok('Mission 0: Sak throws while he still waits at the roadblock', e.pendingNades[0]?.throwerId === sak.id && sak.throwing === THROW_TOTAL);
  run(e, 4);
  ok('Mission 0: it goes off and he is ready again', e.pendingNades.length === 0 && !sak.throwing);
  e.operators.push(...e.m0Standby);
  e.m0Standby = [];
  e.throwGrenade('frag', sak.x, sak.z + 25);
  ok('Mission 0: Sak throws once he fights beside Thana', e.pendingNades[0]?.throwerId === sak.id);
}
let mono = true;
for (let t = 0; t < THROW_TOTAL; t += 0.01) mono &&= throwClipTime(t + 0.01) > throwClipTime(t);
ok('the animation only ever runs forwards', mono);

console.log(errors.length ? `check-throw FAILED (${errors.length})` : 'check-throw OK');
process.exit(errors.length ? 1 : 0);
