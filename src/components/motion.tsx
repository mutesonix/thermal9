import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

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

const ONE_NUMBER = /^(\D*)(\d+)(\D.*|)$/;

/**
 * A result figure ("+12", "87%", "3/9") that counts up from zero when its screen opens, and from the old
 * value when it changes. Text without a number, and elements, are drawn as they are.
 */
export function Count({ value, delay = 120 }: { value: ReactNode; delay?: number }) {
  const m = typeof value === 'number' || typeof value === 'string' ? ONE_NUMBER.exec(String(value)) : null;
  return m ? <CountText pre={m[1]} num={m[2]} post={m[3]} delay={delay} /> : <>{value}</>;
}

function CountText({ pre, num, post, delay }: { pre: string; num: string; post: string; delay: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    const to = Number(num);
    const from = shown.current;
    if (!el || from === to) return;
    if (reducedMotion()) {
      shown.current = to;
      return;
    }
    const put = (n: number) => {
      shown.current = n;
      el.textContent = String(n).padStart(num.length > String(to).length ? num.length : 0, '0');
    };
    const t0 = performance.now() + (first.current ? delay : 0);
    const ms = Math.min(900, 320 + Math.abs(to - from) * 12);
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      put(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        first.current = false;
        el.animate([{ scale: 1.16, filter: 'brightness(1.7)' }, { scale: 1, filter: 'brightness(1)' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      }
    };
    put(from);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [num, delay]);
  return (
    <>
      {pre}
      <span ref={ref} className="inline-block">
        {num}
      </span>
      {post}
    </>
  );
}

/** one-shot reactions of a HUD piece to something that happened to it */
const FX = {
  /** took damage */
  hit: [
    [
      { boxShadow: 'inset 0 0 0 2px var(--signal-danger), inset 0 0 26px var(--signal-danger)', transform: 'translate(-4px, 0)' },
      { transform: 'translate(3px, 0)', offset: 0.18 },
      { transform: 'translate(-2px, 0)', offset: 0.36 },
      { transform: 'translate(0, 0)', offset: 0.55 },
      { boxShadow: 'inset 0 0 0 2px transparent, inset 0 0 26px transparent', transform: 'translate(0, 0)' },
    ],
    420,
  ],
  /** ready again */
  ready: [
    [
      { boxShadow: 'inset 0 0 0 2px var(--signal-amber), inset 0 0 22px var(--signal-amber), 0 0 18px var(--signal-amber)', filter: 'brightness(1.9)', scale: 1.07 },
      { boxShadow: 'inset 0 0 0 1px transparent, inset 0 0 22px transparent, 0 0 18px transparent', filter: 'brightness(1)', scale: 1 },
    ],
    520,
  ],
  /** gained something: level, health */
  good: [
    [
      { boxShadow: 'inset 0 0 0 2px var(--signal-ok), inset 0 0 24px var(--signal-ok)', filter: 'brightness(1.6)' },
      { boxShadow: 'inset 0 0 0 2px transparent, inset 0 0 24px transparent', filter: 'brightness(1)' },
    ],
    640,
  ],
  /** a part clicks onto something big */
  snap: [[{ scale: 1.035, filter: 'brightness(1.9)' }, { scale: 0.995, filter: 'brightness(1.2)', offset: 0.5 }, { scale: 1, filter: 'brightness(1)' }], 340],
  /** the figure changed */
  pop: [[{ scale: 1.28, filter: 'brightness(1.8)' }, { scale: 1, filter: 'brightness(1)' }], 300],
} satisfies Record<string, [Keyframe[], number]>;
export type Fx = keyof typeof FX;

/**
 * Plays a reaction on the element when `value` changes. `pick` says which one, or null for none. At most one
 * every 400 ms (steady damage must not strobe). `on` shares the element of an earlier call.
 */
export function useReact<E extends HTMLElement, T>(value: T, pick: (was: T, now: T) => Fx | null | false, on?: RefObject<E | null>): RefObject<E | null> {
  const own = useRef<E>(null);
  const ref = on ?? own;
  const was = useRef(value);
  const last = useRef(0);
  useEffect(() => {
    const before = was.current;
    was.current = value;
    if (Object.is(before, value) || !ref.current || reducedMotion()) return;
    const fx = pick(before, value);
    if (!fx || performance.now() - last.current < 400) return;
    last.current = performance.now();
    ref.current.animate(FX[fx][0], { duration: FX[fx][1], easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    // `pick` is a plain rule, only the value matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return ref;
}
