// Headless check of the engineer's turrets: `bun run check:turrets` (exit 1 on any failure, a few seconds).
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  length: 0,
  key: () => null,
  clear() {},
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = String(v)),
  removeItem: (k: string) => void delete store[k],
};
const { GameEngine } = await import('../src/game/engine');
const { TURRETS, TURRET_CLEAR, TURRET_ORDER, TURRET_SLOTS_X, TURRET_Z } = await import('../src/config/fob');

const DT = 1 / 30;
let bad = 0;
const ok = (what: string, cond: boolean) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) bad++;
};
/** a fight with turrets only */
function field(types: string[]) {
  const e: any = new GameEngine();
  e.operators = [];
  e.enemies = [];
  e.turrets = types.map((type, slot) => ({ id: slot + 1, type, slot, x: TURRET_SLOTS_X[slot], z: TURRET_Z, yaw: Math.PI, cd: 0, targetId: null, flash: 1 }));
  return e;
}
const step = (e: any, secs: number, each?: () => void) => {
  for (let t = 0; t < secs; t += DT) {
    e.updateTurrets(DT);
    e.updateProjectiles(DT);
    each?.();
  }
};

for (const type of TURRET_ORDER) {
  const def = TURRETS[type];
  // far, mid, and pressed against the wire right in front of the barrel
  for (const [where, z] of [['far', -def.range * 0.8], ['mid', -20], ['at the wire', -1.4]] as const) {
    const e = field([type]);
    e.spawnEnemy('JUG', TURRET_SLOTS_X[0], z);
    const foe = e.enemies[0];
    foe.hp = foe.maxHp = 1e6;
    foe.armor = 0;
    let shots = 0;
    const secs = 12;
    step(e, secs, () => {
      foe.x = TURRET_SLOTS_X[0];
      foe.z = z;
      shots += e.thermalEvents.filter((v: any) => v.type === 'muzzle').length;
      e.thermalEvents.length = 0;
    });
    const perShot = (1e6 - foe.hp) / Math.max(1, shots);
    ok(`${type} ${where}: ${shots} shots, ${perShot.toFixed(0)} damage a shot (${def.dmg} on paper)`, shots > 2 && perShot > def.dmg * 0.6);
  }
}

// rounds leave from the muzzle height and are not under the ground when they get there
{
  const e = field(['ROCKET']);
  e.spawnEnemy('JUG', TURRET_SLOTS_X[0], -60);
  step(e, 0.7);
  const b = e.projectiles[0];
  ok(`rocket round flies at ${b?.y.toFixed(2)} m`, !!b && b.y > 0.9 && b.y <= TURRETS.ROCKET.muzzle.y);
}

// nobody stands inside a turret, or inside a mate who stepped aside
for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const e = field(['SENTRY', 'SENTRY', 'CANNON', 'ROCKET']);
  e.operators = Array.from({ length: n }, (_, i) => e.createOperator(i + 1, `T-${i}`, 'M4A1', i * 7 + 3));
  e.repositionOperators();
  const xs: number[] = e.operators.map((o: any) => o.x).sort((a: number, b: number) => a - b);
  const clear = Math.min(...xs.flatMap((x) => TURRET_SLOTS_X.map((t) => Math.abs(x - t))));
  const gap = Math.min(99, ...xs.slice(1).map((x, i) => x - xs[i]));
  ok(`squad of ${n}: ${clear.toFixed(2)} m from the nearest turret, ${gap.toFixed(2)} m between soldiers`, clear >= TURRET_CLEAR - 1e-6 && gap > 0.9);
}
process.exit(bad ? 1 : 0);
