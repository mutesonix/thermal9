const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] };
(globalThis as any).window = globalThis;
const { GameEngine } = await import('./src/game/engine');
for (const id of ['convoy', 'hunt'] as const) {
  for (let trial = 0; trial < 3; trial++) {
    const e: any = new GameEngine();
    e.phase = 'PREP';
    e.wave = Number(process.env.W || 6);
    const ok = e.startSideOp(id, e.operators.map((o: any) => o.id));
    if (!ok) { console.log(id, 'start blocked:', e.sideOpBlock(id)); break; }
    const L = e.sideOp.arena;
    let maxStuck = 0, stuckIds = new Set<number>(), t = 0, kills = 0;
    const last = new Map<number, { x: number; z: number; t: number }>();
    let result: any = null;
    for (; t < 400 && e.sideOp; t += 1 / 30) {
      e.advanceFrame(1 / 30);
      for (const en of e.enemies) {
        const p = last.get(en.id);
        if (!p || Math.hypot(en.x - p.x, en.z - p.z) > 1) last.set(en.id, { x: en.x, z: en.z, t });
        else if (t - p.t > 8 && !en.attacking) {
          const nd = Math.min(...e.operators.map((o: any) => Math.hypot(o.x - en.x, o.z - en.z)));
          if (nd > 8) { stuckIds.add(en.id); }
        }
      }
    }
    result = e.lastSideOpResult;
    console.log(id, 'seed', L.seed, 'sim', t.toFixed(0) + 's', 'progress', e.sideOp ? (e.sideOp.progress / Math.max(1, L.routeLen)).toFixed(2) : 'done', 'result', result?.outcome ?? result?.result ?? JSON.stringify(result)?.slice(0, 80), 'stuck enemies', stuckIds.size, 'alive', e.enemies.length);
  }
}
