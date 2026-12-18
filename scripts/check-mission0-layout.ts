// Checks a Mission 0 Blender layout before you run the game:
//   npx tsx scripts/check-mission0-layout.ts [file.glb]      (default public/models/mission0/layout.glb)
// Prints every warning (bad names, unknown models, squad / spawns off the walkable area, cars on the
// team route) and how the map differs from the hand-made one in mission0.ts. Exit code 1 = warnings.
import fs from 'node:fs';

const FILE = process.argv[2] ?? 'public/models/mission0/layout.glb';
const LY = await import('../src/game/mission0Layout');
const M = await import('../src/game/mission0');

LY.setMission0Layout(null);
const base = {
  arena: M.buildMission0Arena(),
  cars: M.mission0Vehicles().map((v) => ({ ...v })),
  posts: M.mission0Posts(),
  furn: M.mission0Furniture(),
  fires: M.mission0BurningSpots().map((f) => ({ ...f })),
};

const raw = fs.readFileSync(FILE);
const { layout, warnings } = LY.parseMission0Layout(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
LY.setMission0Layout(layout, warnings);
const problems = [...M.mission0LayoutProblems()];
const arena = M.buildMission0Arena();
const cars = M.mission0Vehicles();
const posts = M.mission0Posts();

// ---- sanity checks on where things ended up
const inWalk = (x: number, z: number, m = 0) => arena.walk.some((r) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m);
const fmt = (x: number, z: number) => `(${(x - LY.M0_LAYOUT_ORIGIN_X).toFixed(1)}, ${(-z).toFixed(1)}) ใน Blender`;
for (const [n, p] of [['SQUAD_SAK', posts.sak], ['SQUAD_COP', posts.cop], ...posts.extra.map((e, i) => [`SQUAD_${e.model} #${i + 1}`, e] as const)] as const) {
  if (!inWalk(p.x, p.z)) problems.push(`${n} ยืนนอกพื้นที่เดิน NAV ที่ ${fmt(p.x, p.z)} — เดินไม่ได้`);
}
for (const [i, sp] of arena.spawns.entries()) {
  if (!inWalk(sp.x, sp.z, 1.5)) problems.push(`SPAWN #${i + 1} (W${sp.wave}) อยู่นอก NAV ที่ ${fmt(sp.x, sp.z)} — ซอมบี้จะถูกดันเข้ามาที่ขอบ`);
  if (!inWalk(sp.mouth.x, sp.mouth.z)) problems.push(`MOUTH ของ SPAWN #${i + 1} อยู่นอก NAV ที่ ${fmt(sp.mouth.x, sp.mouth.z)}`);
}
for (const w of [1, 2, 3]) if (!arena.spawns.some((s) => s.wave === w)) problems.push(`ไม่มี SPAWN_W${w} — wave นั้นจะใช้จุดเกิดทั้งหมดแทน`);
// buildings don't block on their own: the NAV rects keep people out of them
for (const b of arena.blocks.filter((q) => q.kind === 'bldg')) {
  const hit = arena.walk.find((r) => Math.min(r.x1, b.x + b.w / 2) - Math.max(r.x0, b.x - b.w / 2) > 1 && Math.min(r.z1, b.z + b.d / 2) - Math.max(r.z0, b.z - b.d / 2) > 1);
  if (hit) problems.push(`ตึกที่ ${fmt(b.x, b.z)} ทับพื้นที่เดิน NAV — คน/ซอมบี้จะเดินทะลุ: หด NAV ออก หรือวาง COL_ ทับตึก`);
}
// cars sitting on the team route (the escort walks the centreline)
for (const v of cars) {
  for (let i = 1; i < arena.route.length; i++) {
    const a = arena.route[i - 1];
    const b = arena.route[i];
    for (let t = 0; t <= 1; t += 0.02) {
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const dx = x - v.x;
      const dz = z - v.z;
      const c = Math.cos(v.rot);
      const s = Math.sin(v.rot);
      if (Math.abs(dx * c - dz * s) < v.width / 2 + 0.3 && Math.abs(dx * s + dz * c) < v.length / 2 + 0.3) {
        problems.push(`${v.file} ที่ ${fmt(v.x, v.z)} ขวางทางเดินของทีม (เส้นเหลือง REF_team_route)`);
        t = 2;
        i = arena.route.length;
      }
    }
  }
}

// ---- what changed against the hand-made map
const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
const sameList = <T,>(a: readonly T[], b: readonly T[], eq: (x: T, y: T) => boolean) => a.length === b.length && a.every((x, i) => eq(x, b[i]));
const diffs: string[] = [];
if (!sameList(base.cars, cars, (a, b) => a.file === b.file && near(a.x, b.x) && near(a.z, b.z) && near(Math.sin(a.rot - b.rot), 0) && !!a.burning === !!b.burning && !!a.crashed === !!b.crashed && (a.variant ?? 0) === (b.variant ?? 0)))
  diffs.push(`รถ: ${base.cars.length} → ${cars.length} คัน (มีการย้าย/เพิ่ม/ลบ)`);
const bl = (k: (b: (typeof arena.blocks)[number]) => boolean) => [base.arena.blocks.filter(k), arena.blocks.filter(k)] as const;
const [b0, b1] = bl((b) => b.kind === 'bldg');
if (!sameList(b0, b1, (a, b) => near(a.x, b.x) && near(a.z, b.z) && near(a.w, b.w) && near(a.d, b.d) && near(a.h, b.h) && a.style === b.style)) diffs.push(`ตึก: ${b0.length} → ${b1.length}`);
const [p0, p1] = bl((b) => b.kind !== 'bldg');
if (!sameList(p0, p1, (a, b) => a.kind === b.kind && near(a.x, b.x) && near(a.z, b.z))) diffs.push(`ของกั้นถนน: ${p0.length} → ${p1.length}`);
if (!sameList(base.arena.walk, arena.walk, (a, b) => near(a.x0, b.x0) && near(a.x1, b.x1) && near(a.z0, b.z0) && near(a.z1, b.z1))) diffs.push(`พื้นที่เดิน NAV: ${base.arena.walk.length} → ${arena.walk.length}`);
if (!sameList(base.arena.spawns, arena.spawns, (a, b) => near(a.x, b.x) && near(a.z, b.z) && near(a.mouth.x, b.mouth.x) && near(a.mouth.z, b.mouth.z) && a.wave === b.wave)) diffs.push(`จุดเกิดซอมบี้: ${base.arena.spawns.length} → ${arena.spawns.length}`);
if (!near(base.posts.sak.x, posts.sak.x) || !near(base.posts.sak.z, posts.sak.z) || base.posts.extra.length !== posts.extra.length) diffs.push(`ตำรวจ: ${base.posts.extra.length + 2} → ${posts.extra.length + 2} นาย`);
const furn = M.mission0Furniture();
if (!sameList(base.furn, furn, (a, b) => a.file === b.file && near(a.x, b.x) && near(a.z, b.z))) diffs.push(`ของตกแต่ง FURN: ${base.furn.length} → ${furn.length}`);
const fires = M.mission0BurningSpots();
if (!sameList(base.fires, fires, (a, b) => near(a.x, b.x) && near(a.z, b.z) && near(a.r, b.r))) diffs.push(`กองไฟ: ${base.fires.length} → ${fires.length}`);
if (layout.assets.length) diffs.push(`ASSET_ อิสระ: ${layout.assets.length} ชิ้น (${[...new Set(layout.assets.map((a) => a.file))].join(', ')})`);
for (const a of layout.assets) if (!fs.existsSync(`public/models/mission0/${a.file}`)) problems.push(`${a.name}: ไม่มีไฟล์ public/models/mission0/${a.file}`);

console.log(`layout: ${FILE}`);
console.log(diffs.length ? `ต่างจากแมพเดิมในโค้ด:\n  - ${diffs.join('\n  - ')}` : 'เหมือนแมพเดิมในโค้ดทุกอย่าง');
if (problems.length) {
  console.log(`\nคำเตือน ${problems.length} ข้อ:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log('\nไม่มีคำเตือน ✓');
