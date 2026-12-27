// Headless check that nothing big on the FOB map can be shot through.
//   bun run check:cover
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
const THREE = await import('three');
const { GameEngine } = await import('../src/game/engine');
const { scanCover } = await import('../src/render/coverScan');

const errors: string[] = [];
const ok = (what: string, good: boolean) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`);
  if (!good) errors.push(what);
};
const box = (x: number, z: number, w: number, h: number, d: number, yaw = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  m.position.set(x, h / 2, z);
  m.rotation.y = yaw;
  m.updateMatrixWorld(true);
  return m;
};
const scene = (list: InstanceType<typeof THREE.Object3D>[]) => {
  const e: any = new GameEngine();
  scanCover(e.cover, list);
  return e;
};
/** one gun in the middle of the wall and one infected that stands still */
const duel = (e: any, x: number, z: number, seconds = 12) => {
  e.devPreviewWave(1, 'TIDE');
  e.spawnQueue = [];
  e.enemies = [];
  e.operators.length = 1;
  e.operators[0].x = 0;
  e.operators[0].weapon = e.createWeapon('M4', 1); // a pistol no longer reaches this far
  e.spawnEnemy('SHAM', x, z);
  const body = e.enemies[0];
  body.hp = body.maxHp = 1e6;
  let shots = 0;
  for (let t = 0; t < seconds; t += 1 / 30) {
    Object.assign(body, { x, z });
    e.enemies = [body];
    e.spawnQueue = [];
    e.baseHp = e.baseMaxHp;
    e.advanceFrame(1 / 30);
    shots = Math.max(shots, e.operators[0].shotsFired);
  }
  return { shots, damage: 1e6 - body.hp };
};

const container = () => box(0, -20, 2.5, 2.6, 6.1);
let r = duel(scene([]), 0, -26);
ok('open road: shot at and hit', r.shots > 0 && r.damage > 0);
r = duel(scene([container()]), 0, -26);
ok('behind a container: neither shot at nor hit', r.shots === 0 && r.damage === 0);
r = duel(scene([container()]), 6, -26);
ok('beside a container: shot at and hit', r.damage > 0);
r = duel(scene([box(0, -20, 1.8, 1.5, 4.2)]), 0, -26);
ok('behind a car: shot over the roof', r.damage > 0);
r = duel(scene([box(0, -20, 0.3, 8, 0.3)]), 0, -26);
ok('behind a pole: still hit', r.damage > 0);
const net = box(0, -20, 6, 3, 0.1);
net.userData.seeThrough = true;
r = duel(scene([net]), 0, -26);
ok('behind wire mesh: still hit', r.damage > 0);

// rounds at every angle against a container turned any way
{
  let through = 0;
  for (let k = 0; k < 24; k++) {
    const e = scene([box(0, -40, 2.5, 2.6, 6.1, (k * Math.PI) / 24)]);
    for (let a = 0; a < 360; a++) {
      const [c, s] = [Math.cos((a * Math.PI) / 180) * 12, Math.sin((a * Math.PI) / 180) * 12];
      for (const o of [-0.8, 0, 0.8]) if (e.cover.hit(c + o, -40 + s, o - c, -40 - s) === null) through++;
    }
  }
  ok(`26,000 lines through a turned container: ${through} got through`, through === 0);
}

// a spitter that would stand off behind a container comes on until the wall can see it
{
  const e = scene([box(0, -24, 14, 2.6, 2.5)]);
  e.devPreviewWave(1, 'TIDE');
  e.spawnQueue = [];
  e.enemies = [];
  e.spawnEnemy('SPIT', 0, -40);
  const id = e.enemies[0].id;
  let t = 0;
  for (; t < 90 && e.enemies.some((q: any) => q.id === id); t += 1 / 30) {
    e.spawnQueue = [];
    e.enemies = e.enemies.filter((q: any) => q.id === id);
    e.baseHp = e.baseMaxHp;
    e.advanceFrame(1 / 30);
  }
  ok(`spitter behind cover is killed in the end (${t.toFixed(0)} s)`, t < 90);
}

if (errors.length) process.exit(1);
console.log('cover: all good');
