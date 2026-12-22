// Seed sweep for the procedural side-op maps (pattern from the procedural-gen skill):
// determinism, validity of every map, and the spread of the numbers that matter for pacing.
// Run: npx tsx scripts/check-citygen.ts [seeds=300] [street|plaza]     (exit 1 on any failure)
import { buildCarNav, pushOutOfBoxes } from '../src/game/nav';
import { buildArena, navPath, pointAlong, segmentClear, type ArenaKind, type ArenaLayout } from '../src/game/arena';

const N = Number(process.argv[2] ?? 300);
// optional second argument: check one kind only (the two can run side by side)
const KINDS: ArenaKind[] = process.argv[3] ? [process.argv[3] as ArenaKind] : ['street', 'plaza'];
const failures: string[] = [];
const stats: Record<string, Record<string, number[]>> = {};
const push = (kind: string, key: string, v: number) => ((stats[kind] ??= {})[key] ??= []).push(v);

function validate(L: ArenaLayout, tag: string) {
  for (let i = 1; i < L.route.length; i++) if (!segmentClear(L.walk, L.route[i - 1], L.route[i], 0.4)) failures.push(`${tag}: route leg ${i} leaves the streets`);
  if (!L.nav) failures.push(`${tag}: no nav graph`);
  let longest = 0;
  for (const sp of L.spawns) {
    const pts = [sp, ...navPath(L.nav!, L.walk, sp, sp.mouth), sp.mouth];
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      if (!segmentClear(L.walk, pts[i - 1], pts[i], 0.3)) failures.push(`${tag}: spawn (${sp.x.toFixed(0)},${sp.z.toFixed(0)}) cannot reach its mouth`);
      len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    longest = Math.max(longest, len);
  }
  // parked cars: the team's lane stays free and every contact can walk from its spawn to the team round them
  const cars = buildCarNav(L)!;
  for (let s = 0; s <= L.routeLen; s += 0.5) {
    const p = pointAlong(L.route, s);
    const q = pushOutOfBoxes(cars.cars, p.x, p.z, 0.45);
    if (q.x !== p.x || q.z !== p.z) {
      failures.push(`${tag}: a car blocks the team's route at ${s.toFixed(0)} m`);
      break;
    }
  }
  const team = pointAlong(L.route, 0);
  cars.grid.solve([cars.grid.nearestOpen(team.x, team.z)]);
  const reach = (what: string, x: number, z: number) => {
    const c = cars.grid.nearestOpen(x, z);
    if (c < 0 || cars.grid.dist[c] === Infinity) failures.push(`${tag}: ${what} (${x.toFixed(0)},${z.toFixed(0)}) is cut off by cars`);
  };
  for (const sp of L.spawns) {
    reach('spawn', sp.x, sp.z);
    reach('mouth', sp.mouth.x, sp.mouth.z);
  }
  if (L.extraction) reach('pickup', L.extraction.x, L.extraction.z);
  for (const n of L.nav!.nodes) reach('street node', n.x, n.z);
  for (const b of L.blocks) {
    if (b.kind !== 'bldg') continue;
    for (const w of L.walk)
      if (b.x - b.w / 2 < w.x1 - 0.01 && b.x + b.w / 2 > w.x0 + 0.01 && b.z - b.d / 2 < w.z1 - 0.01 && b.z + b.d / 2 > w.z0 + 0.01) {
        failures.push(`${tag}: building at (${b.x.toFixed(0)},${b.z.toFixed(0)}) stands on a street`);
        break;
      }
  }
  for (const s of L.roads?.streets ?? []) {
    const tiles = (s.s1 - s.s0) / 6;
    if (s.s1 <= s.s0 || Math.abs(tiles - Math.round(tiles)) > 0.01) failures.push(`${tag}: street run of ${(s.s1 - s.s0).toFixed(1)} m is not whole 6 m tiles`);
  }
  if (L.extraction && !L.walk.some((w) => L.extraction!.x > w.x0 && L.extraction!.x < w.x1 && L.extraction!.z > w.z0 && L.extraction!.z < w.z1)) failures.push(`${tag}: pickup is off the streets`);
  return longest;
}

for (const kind of KINDS) {
  const seen = new Set<string>();
  for (let i = 0; i < N; i++) {
    const seed = (i * 2654435761) >>> 0;
    const tag = `${kind} seed ${seed}`;
    const L = buildArena(kind, seed);
    const json = JSON.stringify(L);
    if (json !== JSON.stringify(buildArena(kind, seed))) failures.push(`${tag}: not deterministic`);
    seen.add(json);
    const longest = validate(L, tag);
    push(kind, 'route m', L.routeLen);
    push(kind, 'spawns', L.spawns.length);
    push(kind, 'longest spawn walk m', longest);
    push(kind, 'buildings', L.blocks.filter((b) => b.kind === 'bldg').length);
    push(kind, 'cars', L.blocks.filter((b) => b.kind === 'car').length);
    push(kind, 'map size m', Math.max(L.bounds.x1 - L.bounds.x0, L.bounds.z1 - L.bounds.z0) - 60);
  }
  if (seen.size < N * 0.95) failures.push(`${kind}: only ${seen.size} distinct maps out of ${N} seeds`);
}

const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
for (const [kind, s] of Object.entries(stats)) {
  console.log(`\n${kind} (${N} seeds)            min   median    max`);
  for (const [k, v] of Object.entries(s)) console.log(`  ${k.padEnd(22)} ${q(v, 0).toFixed(0).padStart(5)} ${q(v, 0.5).toFixed(0).padStart(8)} ${q(v, 0.999).toFixed(0).padStart(6)}`);
}
console.log(`\nfailures: ${failures.length}`);
for (const f of failures.slice(0, 20)) console.log('  ' + f);
process.exit(failures.length ? 1 : 0);
