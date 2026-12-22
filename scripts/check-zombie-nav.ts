// Headless check that infected never get stuck on cars (Mission 0 and the main map).
//   bun run check:nav
import fs from 'node:fs';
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
const LY = await import('../src/game/mission0Layout');
const C = await import('../src/game/campaign');
const { GameEngine } = await import('../src/game/engine');

const DT = 1 / 30;
const errors: string[] = [];

/** counts bodies that stay within 1 m for over 3 s while they still have somewhere to go */
function stuckMeter() {
  const last = new Map<number, { x: number; z: number; t: number }>();
  const stuck = new Set<number>();
  return {
    stuck,
    sample(t: number, list: any[], busy: (e: any) => boolean) {
      for (const e of list) {
        const p = last.get(e.id);
        if (!p || busy(e) || Math.hypot(e.x - p.x, e.z - p.z) > 1) last.set(e.id, { x: e.x, z: e.z, t });
        else if (t - p.t > 3) stuck.add(e.id);
      }
    },
  };
}

// ---- main map: a staggered jam of wrecks, with U-shaped pockets that open toward the horde
{
  const e: any = new GameEngine();
  const quad = (x: number, z: number, w: number, d: number) => [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2];
  const quads: number[][] = [];
  for (const [x, z] of [[-6, -30], [5, -45], [-2, -62], [7, -75]]) quads.push(quad(x, z, 9, 2), quad(x - 4.5, z - 3, 2, 5), quad(x + 4.5, z - 3, 2, 5));
  e.setWorldNav(quads, []);
  for (const o of e.operators) o.weapon = null;
  e.devPreviewWave(6, 'TIDE');
  const m = stuckMeter();
  const seen = new Set<number>();
  let ghosted = 0;
  for (let t = 0; t < 125; t += DT) {
    e.baseHp = e.baseMaxHp;
    e.advanceFrame(DT);
    for (const en of e.enemies) {
      seen.add(en.id);
      if (en.ghost > 0) ghosted++;
    }
    m.sample(t, e.enemies, (en) => en.z > -6);
    e.enemies = e.enemies.filter((en: any) => en.z < -3.5);
  }
  console.log(`main map: ${seen.size} infected, ${m.stuck.size} stuck, ${e.enemies.length} never arrived, ${(ghosted * DT).toFixed(1)} s walking through scenery`);
  if (e.enemies.length || m.stuck.size > seen.size * 0.03) errors.push('main map: infected got stuck');
}

// ---- Mission 0, on the Blender layout the game ships
{
  const raw = fs.readFileSync('public/models/mission0/layout.glb');
  const { layout, warnings } = LY.parseMission0Layout(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
  LY.setMission0Layout(layout, warnings);
  for (const stage of ['riverside_wave1', 'wave2_defense']) {
    C.newCampaign(101);
    const e: any = new GameEngine();
    e.startMission0();
    for (let i = 0; i < 20000 && e.mission0.stage !== stage; i++) {
      const v = e.getSnapshot().mission0;
      if (v.pendingBeat) e.ackMission0Beat();
      else if (v.stage === 'hospital_start') e.advanceMission0FromHospital();
      else if (v.stage === 'intersection_prep') e.placeMission0Sandbags();
      else e.advanceFrame(DT);
    }
    const m = stuckMeter();
    const seen = new Set<number>();
    const reached = new Set<number>();
    const there = (en: any) => en.attacking || (en.type === 'SPIT' && en.speedNow === 0);
    for (let t = 0, n = 0; t < 60; t += DT) {
      // nobody shoots and nobody dies: every one of them has to walk all the way in
      for (const o of e.operators) {
        o.weapon = null;
        o.hp = o.maxHp;
      }
      e.sideOp.convoyHp = 1e6;
      if (n < 40 && t > n * 0.4) {
        e.spawnSideOpContact(n % 6 === 5 ? 'SPIT' : n % 2 ? 'RUN' : 'SHAM');
        n++;
      }
      for (const en of e.enemies) en.hp = 1e6;
      while (e.getSnapshot().mission0?.pendingBeat) e.ackMission0Beat();
      e.advanceFrame(DT);
      m.sample(t, e.enemies, there);
      for (const en of e.enemies) {
        seen.add(en.id);
        if (there(en)) reached.add(en.id);
      }
    }
    console.log(`mission 0 ${stage}: ${seen.size} infected, ${m.stuck.size} stuck, ${reached.size} reached the team`);
    if (m.stuck.size || reached.size < seen.size) errors.push(`mission 0 ${stage}: infected got stuck`);
  }
}

if (errors.length) {
  console.error('check-zombie-nav FAILED');
  for (const x of errors) console.error(' -', x);
  process.exit(1);
}
console.log('check-zombie-nav OK');
