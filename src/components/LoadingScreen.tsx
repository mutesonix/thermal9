/**
 * Boot screen shown until the 3D world (all GLB packs + shader compile), the sound files and the
 * fonts are in. The menu, and therefore the first wave, only appear after it.
 */
export interface LoadState {
  world: { done: number; total: number; label: string };
  sound: { done: number; total: number };
  fonts: boolean;
}

const LABELS: Record<string, string> = {
  city: 'CITY BLOCK',
  buildings: 'STRUCTURES',
  forest: 'TREE LINE',
  grass: 'GROUND COVER',
  zombies: 'INFECTED MODELS',
  vehicles: 'WRECKED VEHICLES',
  a10: 'A-10 CAS',
  'street props': 'STREET DEBRIS',
  humvee: 'FOB VEHICLES',
  'fob props': 'FOB EQUIPMENT',
};

export function LoadingScreen({ state }: { state: LoadState }) {
  const w = state.world.total ? state.world.done / state.world.total : 0;
  const s = state.sound.total ? state.sound.done / state.sound.total : 0;
  const pct = Math.min(100, Math.floor((w * 0.7 + s * 0.25 + (state.fonts ? 0.05 : 0)) * 100));
  const rows: [string, string, boolean][] = [
    ['01', `TERRAIN & MODELS · ${state.world.done}/${state.world.total || '—'}`, state.world.total > 0 && state.world.done >= state.world.total],
    ['02', `AUDIO · ${state.sound.done}/${state.sound.total || '—'}`, state.sound.total > 0 && state.sound.done >= state.sound.total],
    ['03', 'TYPEFACES', state.fonts],
  ];
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 select-none tp-fade" style={{ background: '#040404', fontFamily: 'var(--font-ui)' }}>
      <div className="w-[520px] max-w-full">
        <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
          JSOC // ISR TASK FORCE · MQ-9 ISR-04 · SENSOR BOOT
        </div>
        <div className="mt-4 flex items-end justify-between">
          <div className="flex items-end gap-4">
            <div className="tp-display text-[64px] menu-big">T9</div>
            <div className="pb-2">
              <div className="tp-head">Initialising feed</div>
              <div className="tp-label mt-0.5">กำลังโหลดฉากและเสียง</div>
            </div>
          </div>
          <div className="tp-display text-[64px] menu-big tabular-nums">
            {String(pct).padStart(2, '0')}
            <span className="text-[22px] align-top ml-1" style={{ color: 'var(--text-muted)' }}>
              %
            </span>
          </div>
        </div>
        <div className="mt-3 h-[2px] w-full" style={{ background: 'var(--border-hair)' }}>
          <div className="h-full transition-[width] duration-300" style={{ width: `${pct}%`, background: 'var(--text-primary, #eee)' }} />
        </div>
        <div className="mt-5 tp-grid grid-cols-1">
          {rows.map(([no, label, ok]) => (
            <div key={no} className="tp-cell flex items-center justify-between py-2 text-[11px] tracking-[0.14em]">
              <span>
                <span style={{ color: 'var(--text-dim)' }}>{no}</span>
                <span className="ml-3">{label}</span>
              </span>
              <span style={{ color: ok ? 'var(--text-primary, #eee)' : 'var(--text-dim)' }}>{ok ? 'READY' : 'LOADING…'}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 text-[10px] tracking-[0.16em] h-4" style={{ color: 'var(--text-dim)' }}>
          {state.world.label ? `LAST · ${LABELS[state.world.label] ?? state.world.label.toUpperCase()}` : 'CONNECTING TO MQ-9 DATALINK…'}
        </div>
      </div>
    </div>
  );
}
