import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { DroneRenderer } from '../render/DroneRenderer';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { getCampaign } from '../game/campaign';
import { Icon } from '../art/uiIcons';
import { NextButton } from './NextButton';
import { guideState, saveGuide } from './guideState';
import { GUIDE_STEPS, countGuns, type GuideCtx, type GuideScreen, type GuideStep, type GuideWay } from './guideSteps';

/**
 * Button guide (Tawan, 2026-12-23): lights up the real button to press, one step at a time, over the FOB tacpad,
 * the city map and the battlefield. What it teaches is in guideSteps.ts. It runs by itself on the first campaign
 * op and again on any turn from "How to play".
 *
 * It looks for the button ten times a second and only points at one the player can really see and press: if a
 * dialog covers it or it isn't there, the guide hides and waits, so it can never lock the game.
 */
type Shown = { step: GuideStep; way: GuideWay; key: string };
type Rect = { x: number; y: number; w: number; h: number };

const EVERY_MS = 100;
const GAP = 14; // card to button
const EDGE = 10; // card to screen edge

/** Safari before CSS zoom was standardised reports rects without the zoom of the panels (index.css: .c2-shell) */
let legacyZoom: boolean | null = null;
function zoomFix(el: Element): number {
  if (legacyZoom === null) {
    const outer = document.createElement('div');
    outer.style.cssText = 'position:fixed;left:0;top:0;width:100px;zoom:0.5;visibility:hidden';
    const inner = document.createElement('div');
    inner.style.cssText = 'width:100px;height:1px';
    outer.appendChild(inner);
    document.body.appendChild(outer);
    legacyZoom = inner.getBoundingClientRect().width > 75;
    outer.remove();
  }
  if (!legacyZoom) return 1;
  let z = 1;
  for (let e: Element | null = el; e; e = e.parentElement) z *= Number(getComputedStyle(e).zoom) || 1;
  return z;
}

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  const z = zoomFix(el);
  return { x: r.left * z, y: r.top * z, w: r.width * z, h: r.height * z };
}

// the roster is only a drawer on phones, the soldier panel closes on a PC too
const inClosedDrawer = (el: Element) => !!el.closest('[data-drawer="right"][data-open="false"], .c2-compact [data-drawer="left"][data-open="false"]');
const findAll = (sel: string) => [...document.querySelectorAll(sel)].filter((el) => !inClosedDrawer(el) && el.getClientRects().length > 0);

/** the part of a control that shows: inside the screen and inside every scrolling panel around it */
function visibleRect(el: Element): Rect {
  const r = rectOf(el);
  let x0 = Math.max(0, r.x);
  let y0 = Math.max(0, r.y);
  let x1 = Math.min(window.innerWidth, r.x + r.w);
  let y1 = Math.min(window.innerHeight, r.y + r.h);
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflow === 'visible') continue;
    const b = rectOf(p);
    x0 = Math.max(x0, b.x);
    y0 = Math.max(y0, b.y);
    x1 = Math.min(x1, b.x + b.w);
    y1 = Math.min(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** nothing but the guide itself is drawn over the control */
function reachable(el: Element, root: Element | null): boolean {
  const full = rectOf(el);
  const r = visibleRect(el);
  // most of a button has to be in view; a tall block is fine once a good part of it shows
  if (r.w < Math.min(full.w * 0.8, 160) || r.h < Math.min(full.h * 0.8, 120) || r.w <= 0 || r.h <= 0) return false;
  const top = document.elementsFromPoint(r.x + r.w / 2, r.y + r.h / 2).find((e) => !root?.contains(e));
  return !!top && (el.contains(top) || top.contains(el));
}

/** scroll the panels around a control (never the page itself) until it shows */
function reveal(el: Element) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    const a = rectOf(el);
    const b = rectOf(p);
    const z = b.w / Math.max(1, (p as HTMLElement).offsetWidth) || 1;
    if (/auto|scroll/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) {
      // a block taller than its panel shows its beginning
      p.scrollTop += (a.h > b.h ? a.y - b.y - 8 : a.y + a.h / 2 - (b.y + b.h / 2)) / z;
    }
    if (/auto|scroll/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) {
      p.scrollLeft += (a.w > b.w ? a.x - b.x - 8 : a.x + a.w / 2 - (b.x + b.w / 2)) / z;
    }
  }
}

export function Guide({
  snap,
  engine,
  rendererRef,
  screen,
  blocked,
  compact,
  onStep,
  onPause,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  rendererRef: RefObject<DroneRenderer | null>;
  /** which screen the player is on; null = none the guide teaches */
  screen: GuideScreen | null;
  /** a story scene, intro or manual is over everything */
  blocked: boolean;
  compact: boolean;
  /** a new step begins (closes the phone drawers) */
  onStep: () => void;
  onPause: (hold: boolean) => void;
}) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [closed, setClosed] = useState(false); // "you can reopen it here" note
  const live = useRef({ snap, screen, blocked, compact, onStep, onPause });
  live.current = { snap, screen, blocked, compact, onStep, onPause };
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLDivElement>(null);
  const shades = useRef<(HTMLDivElement | null)[]>([]);
  const next = useRef<HTMLButtonElement>(null);
  const target = useRef<Element | null>(null);
  const shownRef = useRef<Shown | null>(null);
  const finish = useRef<(id: string) => void>(() => {});

  // ---- which step, which button
  useEffect(() => {
    let stepId: string | null = null;
    let at = countGuns(live.current.snap);
    let fight = 0;
    let held = false;
    let lastReveal = 0;
    let last = performance.now();

    const inView = () => {
      const r = rendererRef.current;
      if (!r) return 0;
      return engine.enemies.filter((e) => {
        const p = r.projectToScreen(e.x, 0.5, e.z);
        return !!p && p.x > 20 && p.x < window.innerWidth - 20 && p.y > 70 && p.y < window.innerHeight - 80;
      }).length;
    };
    const show = (next: Shown | null, el: Element | null) => {
      target.current = el;
      const hold = !!next?.step.pause;
      if (hold !== held) live.current.onPause((held = hold));
      if (next?.key === shownRef.current?.key) return;
      shownRef.current = next;
      setShown(next);
    };
    finish.current = (id) => {
      const st = guideState();
      if (!st.seen.includes(id)) saveGuide({ seen: [...st.seen, id] });
      tick();
    };

    const tick = () => {
      const now = performance.now();
      const { snap: s, screen: scr, blocked: stop, compact: small } = live.current;
      if (s.phase !== 'COMBAT' || s.sideOp) fight = 0;
      else if (!held && !stop) fight += Math.min(0.5, (now - last) / 1000);
      last = now;

      const st = guideState();
      const firstOp = (getCampaign()?.turn ?? 1) === 1;
      if (!scr || stop || st.off || (!firstOp && !st.replay) || s.phase === 'GAMEOVER') return show(null, null);

      const ctx: GuideCtx = { snap: s, engine, compact: small, replay: st.replay, fight, at, inView, has: (sel) => findAll(sel).length > 0 };
      // finishing a step often ends the situation it belongs to (the day starts, the skill cools down), so look at that first
      const open = GUIDE_STEPS.find((q) => q.id === stepId);
      if (open?.done && !st.seen.includes(open.id) && open.screen === scr && open.done(ctx)) saveGuide({ seen: [...st.seen, open.id] });
      let step: GuideStep | undefined;
      for (const cand of GUIDE_STEPS) {
        if (cand.screen !== scr || guideState().seen.includes(cand.id) || (cand.when && !cand.when(ctx))) continue;
        if (cand.id !== stepId) {
          stepId = cand.id;
          ctx.at = at = countGuns(s);
          live.current.onStep();
        }
        if (cand.done?.(ctx)) {
          saveGuide({ seen: [...guideState().seen, cand.id] });
          continue;
        }
        step = cand;
        break;
      }
      if (!step) return show(null, null);

      for (let i = 0; i < step.ways.length; i++) {
        const way = step.ways[i];
        if (way.when && !way.when(ctx)) continue;
        const key = `${step.id}:${i}`;
        if (!way.sel) {
          if (findAll('[role="dialog"]').some((d) => !root.current?.contains(d))) continue;
          return show({ step, way, key }, null);
        }
        const all = findAll(way.sel);
        // stay on the same button while it is still there (the lists re-order)
        const keep = shownRef.current?.key === key && target.current && all.includes(target.current) ? target.current : null;
        const el = keep && reachable(keep, root.current) ? keep : all.find((e) => reachable(e, root.current));
        if (el) return show({ step, way, key }, el);
        // it is there but scrolled out of sight: bring it in, and look again on the next tick
        const off = all[0];
        if (off && now - lastReveal > 1200) {
          lastReveal = now;
          reveal(off);
          return;
        }
      }
      show(null, null);
    };

    const onClick = (e: MouseEvent) => {
      const cur = shownRef.current;
      if (!cur || cur.step.done || cur.way.read || cur.way.more) return;
      if (target.current?.contains(e.target as Node)) finish.current(cur.step.id);
    };
    document.addEventListener('click', onClick, true);
    const timer = window.setInterval(tick, EVERY_MS);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('click', onClick, true);
      if (held) live.current.onPause(false);
    };
  }, [engine, rendererRef]);

  // ---- follow the button on screen
  useEffect(() => {
    if (!shown) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    // the light closes in on the first button, then slides from one to the next
    let cur: Rect | null = null;
    const px = (el: HTMLElement | null, x: number, y: number, w: number, h: number) => {
      if (el) el.style.cssText = `transform:translate(${x}px,${y}px);width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`;
    };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const W = window.innerWidth;
      const H = window.innerHeight;
      const k = calm ? 1 : 1 - Math.exp(-Math.min(0.1, (t - last) / 1000) * 13);
      last = t;
      const c = card.current;
      if (!c) return;
      const cw = c.offsetWidth;
      const ch = c.offsetHeight;
      const el = target.current;
      if (!shown.way.sel || !el || !el.isConnected) {
        shades.current.forEach((d) => px(d, 0, 0, 0, 0));
        if (ring.current) ring.current.style.opacity = '0';
        if (arrow.current) arrow.current.style.opacity = '0';
        // words only: off to the right, so the ground to look at or tap stays clear
        c.style.transform = `translate(${W - cw - Math.min(44, W * 0.05)}px,${Math.max(EDGE, Math.min(H - ch - EDGE, Math.max(122, H * 0.16)))}px)`;
        c.style.opacity = '1';
        return;
      }
      const r = visibleRect(el);
      const goal = { x: Math.max(2, r.x - 5), y: Math.max(2, r.y - 5), w: 0, h: 0 };
      goal.w = Math.min(W - 2, r.x + r.w + 5) - goal.x;
      goal.h = Math.min(H - 2, r.y + r.h + 5) - goal.y;
      const from: Rect = cur ?? lastLight ?? { x: 0, y: 0, w: W, h: H };
      cur = { x: from.x + (goal.x - from.x) * k, y: from.y + (goal.y - from.y) * k, w: from.w + (goal.w - from.w) * k, h: from.h + (goal.h - from.h) * k };
      lastLight = cur;

      const [top, bottom, left, right] = shades.current;
      px(top, 0, 0, W, cur.y);
      px(bottom, 0, cur.y + cur.h, W, H - cur.y - cur.h);
      px(left, 0, cur.y, cur.x, cur.h);
      px(right, cur.x + cur.w, cur.y, W - cur.x - cur.w, cur.h);
      px(ring.current, cur.x, cur.y, cur.w, cur.h);

      // the card goes on the first side with room for it and the arrow
      const need = GAP + 20;
      const cx = Math.max(EDGE, Math.min(W - cw - EDGE, goal.x + goal.w / 2 - cw / 2));
      const cy = Math.max(EDGE, Math.min(H - ch - EDGE, goal.y + goal.h / 2 - ch / 2));
      const spots: [boolean, number, number, number, number, number][] = [
        // fits, card x, card y, arrow x, arrow y, arrow turn
        [goal.y - ch - need >= EDGE, cx, goal.y - ch - need, goal.x + goal.w / 2, goal.y - 14, 0],
        [goal.y + goal.h + ch + need <= H - EDGE, cx, goal.y + goal.h + need, goal.x + goal.w / 2, goal.y + goal.h + 14, 180],
        [goal.x + goal.w + cw + need <= W - EDGE, goal.x + goal.w + need, cy, goal.x + goal.w + 14, goal.y + goal.h / 2, 90],
        [goal.x - cw - need >= EDGE, goal.x - cw - need, cy, goal.x - 14, goal.y + goal.h / 2, -90],
      ];
      const spot = spots.find((s) => s[0]);
      // a block that fills the screen: the card sits inside its lower edge, no arrow
      const [, x, y, ax, ay, turn] = spot ?? [true, cx, H - ch - EDGE, 0, 0, 0];
      c.style.transform = `translate(${x}px,${y}px)`;
      c.style.opacity = '1';
      if (ring.current) ring.current.style.opacity = '1';
      if (arrow.current) {
        arrow.current.style.opacity = spot ? '1' : '0';
        arrow.current.style.transform = `translate(${ax}px,${ay}px) rotate(${turn}deg)`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [shown]);

  useEffect(() => {
    if (!closed) return;
    const t = window.setTimeout(() => setClosed(false), 4500);
    return () => window.clearTimeout(t);
  }, [closed]);

  // Enter = the "next" button of a card that is only read
  useEffect(() => {
    if (!shown?.way.read) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || live.current.blocked) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, .guide-link')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      next.current?.click();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shown]);

  if (closed && !shown) {
    return createPortal(
      <div className="guide-note" role="status">
        ปิดคำแนะนำแล้ว เปิดใหม่ได้ที่ วิธีเล่น
      </div>,
      document.body
    );
  }
  if (!shown) return null;
  const { step, way } = shown;
  const part = GUIDE_STEPS.filter((s) => s.screen === step.screen && s.part === step.part);
  const n = part.indexOf(step);
  // a tap on the dark or on the lit block, which can't be pressed in a "read" step: show where to press instead
  const pointToNext = () => {
    next.current?.animate([{ scale: 1 }, { scale: 1.07, filter: 'brightness(1.35)' }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
  };
  return createPortal(
    <div ref={root} className="guide" data-soft={!!way.soft}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} ref={(d) => void (shades.current[i] = d)} className="guide-shade" onPointerDown={pointToNext} />
      ))}
      <div ref={ring} className="guide-ring" data-press={!way.read} onPointerDown={pointToNext} style={{ pointerEvents: way.read && !way.soft ? 'auto' : 'none' }}>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div ref={arrow} className="guide-arrow" data-press={!way.read} style={{ opacity: 0 }}>
        <svg viewBox="0 0 28 26" width="28" height="26" aria-hidden>
          <path d="M3 2L14 13L25 2M3 12L14 23L25 12" fill="none" stroke="currentColor" strokeWidth="3" />
        </svg>
      </div>
      <div ref={card} className="guide-card" style={{ opacity: 0 }} role="status" aria-live="polite">
        <div className="guide-card-head">
          <span>{step.part}</span>
          <span className="guide-pips" aria-label={`ขั้นที่ ${n + 1} จาก ${part.length}`}>
            {part.map((p, i) => (
              <i key={p.id} data-on={i <= n} />
            ))}
          </span>
        </div>
        <div className="guide-card-text">{way.text}</div>
        {way.hint && <div className="guide-card-hint">{way.hint}</div>}
        <div className="guide-card-foot">
          <button
            type="button"
            className="guide-link"
            onClick={() => {
              saveGuide({ off: true, replay: false });
              setClosed(true);
            }}
          >
            <Icon name="close" size={10} /> ปิดการสอน
          </button>
          {way.read ? (
            <NextButton ref={next} className="flex-1" hotkey="Enter" onClick={() => finish.current(step.id)}>
              ต่อไป
            </NextButton>
          ) : (
            <button type="button" className="guide-link" onClick={() => finish.current(step.id)}>
              ข้ามขั้นนี้
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** where the light was last, so it slides on to the next button */
let lastLight: Rect | null = null;
