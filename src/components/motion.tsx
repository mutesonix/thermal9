import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** UI motion pieces shared by the tacpad kit and the battle HUD. Button presses are in src/uiFeel.ts. */
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** where the mark was last, per group of buttons (the buttons' parent) */
const lastMark = new WeakMap<Element, { x: number; y: number; w: number; h: number }>();

/**
 * The amber mark of the picked item in a rail / tab row. Render it inside the picked button only
 * (`relative isolate` on the button): it slides over from the item that was picked before.
 */
export function GlideMark({ bar = 'left' }: { bar?: 'left' | 'bottom' | 'none' }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const btn = el?.parentElement;
    const group = btn?.parentElement;
    if (!el || !btn || !group) return;
    const now = { x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight };
    const was = lastMark.get(group);
    lastMark.set(group, now);
    if (!was || !now.w || !now.h || reducedMotion() || (was.x === now.x && was.y === now.y)) return;
    el.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${was.x - now.x}px, ${was.y - now.y}px) scale(${was.w / now.w}, ${was.h / now.h})` },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: 280, easing: 'cubic-bezier(0.2, 0.9, 0.2, 1.06)' },
    );
  }, []);
  return <i ref={ref} aria-hidden className={`tac-mark tac-mark-${bar}`} />;
}

const INT = /^\d+$/;

/**
 * A figure that counts to its new value and flares green (more) or amber (spent). Anything that is not a whole
 * number is drawn as it is. `delta` also floats the difference beside it (menus, not the battle HUD).
 */
export function Roll({ value, delta }: { value: ReactNode; delta?: boolean }) {
  const ok = (typeof value === 'number' && Number.isInteger(value) && value >= 0) || (typeof value === 'string' && INT.test(value));
  return ok ? <RollInt text={String(value)} delta={!!delta} /> : <>{value}</>;
}

function RollInt({ text, delta }: { text: string; delta: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  /** what is on screen now, so a change in the middle of a count carries on from there */
  const shown = useRef(Number(text));
  const target = useRef(Number(text));
  useLayoutEffect(() => {
    const el = num.current;
    const to = Number(text);
    const from = shown.current;
    const diff = to - target.current;
    target.current = to;
    if (!el || (!diff && from === to)) return;
    if (reducedMotion()) {
      shown.current = to;
      return;
    }
    const width = text.length;
    const padded = text.length > String(to).length;
    const put = (n: number) => {
      shown.current = n;
      el.textContent = padded ? String(n).padStart(width, '0') : String(n);
    };
    const color = diff > 0 ? 'var(--signal-ok)' : 'var(--signal-amber)';
    if (delta && diff) {
      el.animate([{ color, scale: 1.14 }, { scale: 1 }], { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      const f = document.createElement('i');
      f.className = 'tac-delta';
      f.style.color = color;
      f.textContent = `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`;
      box.current?.append(f);
      f.animate(
        [
          { opacity: 0, transform: 'translateY(0)' },
          { opacity: 1, transform: 'translateY(6px)', offset: 0.18 },
          { opacity: 1, transform: 'translateY(9px)', offset: 0.6 },
          { opacity: 0, transform: 'translateY(14px)' },
        ],
        { duration: 1000, easing: 'ease-out' },
      ).onfinish = () => f.remove();
    }
    const t0 = performance.now();
    const ms = 380;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      put(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    put(from);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, delta]);
  return (
    <span ref={box} className="relative inline-block">
      <span ref={num} className="inline-block">
        {text}
      </span>
    </span>
  );
}
