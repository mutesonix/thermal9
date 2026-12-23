import { useEffect, useRef, type ReactNode } from 'react';
import type { FobState, StructId } from '../game/fobState';
import { FOB_STRUCTURE } from '../render/fob/fobStructures';
import { fobHoloView } from '../render/fob/fobHolo';

/**
 * The FOB hologram panel (src/render/fob/fobHolo.ts) with HTML pins: name and level of each structure in `ids`.
 * `focus` is lit, circled and shows its next level in amber. Drag to turn, wheel to zoom, tap a pin to pick it.
 */
export function FobHolo({
  state,
  focus,
  ids,
  onPick,
  className = '',
  children,
}: {
  state: FobState;
  focus: StructId | null;
  ids: readonly StructId[];
  onPick?: (id: StructId) => void;
  className?: string;
  children?: ReactNode;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const pins = useRef(new Map<StructId, { pin: HTMLElement | null; stem: SVGLineElement | null }>());
  const slot = (id: StructId) => pins.current.get(id) ?? (pins.current.set(id, { pin: null, stem: null }), pins.current.get(id)!);

  useEffect(() => {
    const el = mount.current;
    const view = fobHoloView();
    if (!el || !view) return;
    view.attach({ el, pins: pins.current });
    return () => view.detach(el);
  }, []);

  const sig = JSON.stringify([state, focus]);
  useEffect(() => {
    fobHoloView()?.set(state, focus);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`tp-frame relative overflow-hidden border ${className}`} style={{ borderColor: 'var(--border-hair)', background: '#030303' }}>
      <div ref={mount} className="absolute inset-0" role="img" aria-label="โฮโลแกรมฐาน FOB" />
      <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        {ids.map((id) => (
          <line
            key={id}
            ref={(n) => {
              slot(id).stem = n;
              if (!n && !slot(id).pin) pins.current.delete(id);
            }}
            stroke={id === focus ? 'var(--signal-amber)' : '#fff'}
            strokeOpacity={id === focus ? 0.9 : 0.35}
          />
        ))}
      </svg>
      {ids.map((id) => {
        const s = FOB_STRUCTURE.get(id);
        const lv = Math.max(s?.base ?? 0, state.levels[id] ?? 0);
        const on = id === focus;
        return (
          <div
            key={id}
            ref={(n) => {
              slot(id).pin = n;
            }}
            className="absolute left-0 top-0 will-change-transform"
            style={{ visibility: 'hidden', zIndex: on ? 2 : 1 }}
          >
            <button
              type="button"
              onClick={() => onPick?.(id)}
              className="absolute -translate-x-1/2 -translate-y-full whitespace-nowrap px-1.5 py-0.5 border text-[11px] leading-tight hover:bg-white/10"
              style={{
                borderColor: on ? 'var(--signal-amber)' : 'rgba(255,255,255,0.28)',
                color: on ? 'var(--signal-amber)' : lv ? '#f2f2ef' : 'rgba(255,255,255,0.55)',
                background: 'rgba(3,3,3,0.72)',
              }}
              aria-pressed={on}
            >
              {s?.label} <span className="font-mono opacity-70">{lv || '–'}</span>
            </button>
          </div>
        );
      })}
      {children}
    </div>
  );
}
