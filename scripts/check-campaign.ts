// Level-design checks for OPERATION RECLAIM (reachability, rank soft-lock, pacing) over many seeds.
//   npx tsx scripts/check-campaign.ts [count]
import { WAVE_CONFIG } from '../src/config/balance';
import { CAMPAIGN_RULES, cityProblems, generateCity, missionDue, zonePacingProblems, type CampaignOp } from '../src/game/campaign';

const n = Number(process.argv[2] ?? 1000);
let bad = 0;
const tiers: Record<number, number> = {};
for (let seed = 1; seed <= n; seed++) {
  const city = generateCity(seed * 7919);
  for (const z of city.zones) tiers[z.tier] = (tiers[z.tier] ?? 0) + 1;
  const p = cityProblems(city);
  if (p.length) {
    bad++;
    if (bad <= 10) console.log(`seed ${seed * 7919}:`, p.join(' | '));
  }
}
for (const t of [1, 2, 3, 4, 5]) {
  const p = zonePacingProblems(t);
  if (p.length) console.log(`tier ${t} pacing:`, p.join(' | '));
}
// no cliff between tiers: each opens at most 3 waves above where the one before it opened (the Hive used to open 7
// above tier 3, the last district in 5 of 6 cities)
for (const t of [2, 3, 4, 5]) {
  const step = CAMPAIGN_RULES.TIER_FIRST_WAVE[t] - CAMPAIGN_RULES.TIER_FIRST_WAVE[t - 1];
  if (step < 1 || step > 3) {
    bad++;
    console.log(`tier ${t} opens ${step} waves above tier ${t - 1}`);
  }
}
{
  const hive = CAMPAIGN_RULES.TIER_FIRST_WAVE[5];
  const last = CAMPAIGN_RULES.TIER_FIRST_WAVE[3] + CAMPAIGN_RULES.TIER_WAVES[3] - 1;
  if (hive - last > 3) {
    bad++;
    console.log(`the Hive opens at wave ${hive}, but a city without a tier-4 district ends at wave ${last}`);
  }
}
// inside the Hive: every day's horde (count x HP) is heavier than the day before, never by more than a third
{
  const load = CAMPAIGN_RULES.HIVE_HORDE.map((m, i) => {
    const w = CAMPAIGN_RULES.TIER_FIRST_WAVE[5] + i;
    return Math.min(260, WAVE_CONFIG.baseEnemyCount(w) * m) * WAVE_CONFIG.hpMult(w);
  });
  if (load.length !== CAMPAIGN_RULES.TIER_WAVES[5] || load.some((v, i) => i > 0 && (v < load[i - 1] || v > load[i - 1] * 1.33))) {
    bad++;
    console.log(`the Hive does not climb evenly: ${load.map(Math.round).join(' ')}`);
  }
}
console.log(`${n} cities, ${bad} with problems. districts per tier:`, tiers);
if (bad) process.exit(1);

// Play-through check: an always-winning commander who answers counterattacks first and otherwise takes the
// easiest open district must reach and beat the Hive (no soft-lock from threat, deadlines or the rank gate).
const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] };
const C = await import('../src/game/campaign');
let stuck = 0;
let turns = 0;
const N = Math.min(n, 300);
for (let i = 1; i <= N; i++) {
  C.newCampaign(i * 104729);
  const city = C.getCity()!;
  let t = 0;
  while (!C.getCampaign()!.won && t < 60) {
    const c = C.getCampaign()!;
    const open = city.zones.filter((z) => !C.zoneBlock(z.id));
    const pick = open.find((z) => c.zones[z.id].status === 'contested') ?? open.sort((a, b) => a.tier - b.tier)[0];
    if (!pick) break;
    C.beginOp(C.buildOp(pick.id));
    C.finishOp(true, { scrap: 100, operators: [], inventoryWeapons: [], inventoryAttachments: [], uidCounter: 1 });
    t++;
  }
  if (!C.getCampaign()!.won) stuck++;
  else turns += t;
}
console.log(`play-through: ${N - stuck}/${N} campaigns won, avg ${(turns / Math.max(1, N - stuck)).toFixed(1)} ops`);
if (stuck) process.exit(1);

// FOB base: random build/dig/demolish sequences never overdraw power, jobs finish on time, and with a generator
// every room can be built at the top rank (no room is unreachable).
const B = await import('../src/game/fobBase');
let baseBad = 0;
for (let s = 1; s <= 400; s++) {
  let r = s;
  const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const b = B.newBase();
  for (let step = 0; step < 80; step++) {
    const i = Math.floor(rnd() * b.cells.length);
    const a = rnd();
    if (a < 0.35) B.startDig(b, i, 9999);
    else if (a < 0.8) B.startBuild(b, i, B.ROOM_ORDER[Math.floor(rnd() * B.ROOM_ORDER.length)], 9999, 6);
    else if (a < 0.88) B.demolish(b, i);
    else B.advanceBase(b);
    const e = B.baseEffects(b);
    if (e.powerUsed > e.powerMax) {
      baseBad++;
      console.log(`base seed ${s}: power ${e.powerUsed}/${e.powerMax} after step ${step}`);
      break;
    }
  }
}
{
  const b = B.newBase();
  B.startBuild(b, 0, 'generator', 9999, 6);
  B.advanceBase(b);
  for (const id of B.ROOM_ORDER.filter((x) => x !== 'generator')) {
    const why = B.buildBlock(b, 1, id, 9999, 6);
    if (why) (baseBad++, console.log(`base: ${id} can't be built next to a generator: ${why}`));
  }
}
console.log(`FOB base: ${baseBad ? `${baseBad} problems` : 'power + reachability OK'}`);
if (baseBad) process.exit(1);

// Compulsory district missions: in every capture op, each mission becomes due in a break (after wave 1 / before
// the boss wave; Hive recon after wave 2), never before wave 1 is cleared, and resolving them always unlocks deploy
// (also when intel shortens the op or a mission is lost).
{
  let misBad = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const city = generateCity(seed * 7919);
    for (const z of city.zones) {
      if (!z.missions.length) continue;
      for (let trial = 0; trial < 4; trial++) {
        const first = CAMPAIGN_RULES.TIER_FIRST_WAVE[z.tier];
        const op: CampaignOp = {
          zoneId: z.id, kind: 'capture', name: z.name, archetype: z.archetype, hazard: z.hazard, tier: z.tier, mapSeed: z.mapSeed,
          firstWave: first, finalWave: first + CAMPAIGN_RULES.TIER_WAVES[z.tier] - 1, boss: 'mini',
          missions: [...z.missions], missionsDone: [], countMult: 1,
        };
        const playedAt: number[] = [];
        let wave = first; // next wave to deploy
        let guard = 0;
        while (wave <= op.finalWave && guard++ < 20) {
          while (missionDue(op, wave)) {
            if (guard++ > 20) break;
            const m = op.missions[0];
            op.missions = op.missions.slice(1);
            playedAt.push(wave);
            if (trial % 2 === 0) {
              op.missionsDone.push(m);
              if (m === 'intel') op.finalWave = Math.max(wave, op.finalWave - 1);
            } else (op.missionsFailed ??= []).push(m);
          }
          wave++; // deploy + clear
        }
        const why =
          guard >= 20 ? 'deploy never unlocks'
          : op.missions.length ? `${op.missions.length} mission(s) never came due`
          : playedAt.some((w) => w <= first) ? 'mission due before wave 1 was cleared'
          : z.archetype === 'hive' && playedAt[0] !== Math.min(first + 2, op.finalWave) ? `hive recon at ${playedAt[0] - first + 1}`
          : '';
        if (why && misBad++ < 10) console.log(`missions seed ${seed} ${z.archetype} t${z.tier}: ${why} (played before waves ${playedAt.map((w) => w - first + 1).join(',')})`);
      }
    }
  }
  console.log(`District missions: ${misBad ? `${misBad} problems` : 'schedule OK (after W1 + before boss, hive after W2)'}`);
  if (misBad) process.exit(1);
}
