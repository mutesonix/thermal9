// Level-design checks for OPERATION RECLAIM (reachability, rank soft-lock, pacing) over many seeds.
//   npx tsx scripts/check-campaign.ts [count]
import { cityProblems, generateCity, zonePacingProblems } from '../src/game/campaign';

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
    C.finishOp(true, { scrap: 100 });
    t++;
  }
  if (!C.getCampaign()!.won) stuck++;
  else turns += t;
}
console.log(`play-through: ${N - stuck}/${N} campaigns won, avg ${(turns / Math.max(1, N - stuck)).toFixed(1)} ops`);
if (stuck) process.exit(1);
