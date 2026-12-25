import { reducedMotion } from './components/motion';
import { SoundEngine, type UiSound } from './game/audio';

/**
 * How every button in the game feels, from one listener on the document (no code in the buttons themselves):
 *   over   : a very soft tick when the mouse reaches a button (never on touch)
 *   down   : the button sinks a few pixels
 *   click  : it springs back, the finger leaves a heat print that cools off, a soft key click, a short vibration (Android)
 *   locked : it shakes its head with a dull knock
 *
 * The kind is read from the button: the amber one = "go", picked / tab-like ones = "tab". Say it yourself with
 * data-feel="back | buy | go | tab | tap | none". Everything is drawn in a layer above the page, so buttons that
 * disappear on click still finish their effect and no layout or React node is touched.
 */
type Kind = 'tap' | 'tab' | 'go' | 'buy' | 'back' | 'deny';
const KINDS = new Set<string>(['tap', 'tab', 'go', 'buy', 'back']);
const SOUND: Record<Kind, UiSound> = { tap: 'tap', tab: 'tab', go: 'go', buy: 'go', back: 'back', deny: 'deny' };
const BUZZ: Record<Kind, number | number[]> = { tap: 8, tab: 6, back: 8, go: 16, buy: 22, deny: [14, 40, 14] };
const SPRING = 'cubic-bezier(0.3, 1.9, 0.5, 1)';

let layer: HTMLElement | null = null;
let held: { el: HTMLElement; anim: Animation | null; from: number; x: number; y: number; id: number } | null = null;
/** last pointer position on a button: the heat print starts there */
let at: { x: number; y: number; t: number; touch: boolean } | null = null;
let lastDeny = 0;
/** last hover: when, and where the mouse was */
let hover = { t: 0, x: -1, y: -1 };

const buttonOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('button, [role="button"], a[href]') : null);
const isOff = (b: HTMLElement) => (b as HTMLButtonElement).disabled === true || b.getAttribute('aria-disabled') === 'true';

function kindOf(b: HTMLElement): Kind {
  const said = b.dataset.feel;
  if (said && KINDS.has(said)) return said as Kind;
  if (b.classList.contains('aaa-btn-amber') || b.classList.contains('c2-btn-amber')) return 'go';
  if (b.hasAttribute('aria-current') || b.hasAttribute('aria-pressed') || b.closest('nav') || b.matches('.tp-chip, .tp-tab, .hud-key')) return 'tab';
  return 'tap';
}

/** the same few pixels on a small key and on a full-width row */
function sink(b: HTMLElement): number {
  // a map label placed with transform: scaling would throw it across the screen
  const m = getComputedStyle(b).transform;
  if (m && m !== 'none') {
    const v = new DOMMatrixReadOnly(m);
    if (Math.abs(v.m41) + Math.abs(v.m42) > 4) return 1;
  }
  return Math.min(0.985, Math.max(0.92, 1 - 7 / Math.max(1, Math.min(b.offsetWidth, 420))));
}

function release(spring: boolean) {
  if (!held) return;
  const { el, anim, from } = held;
  held = null;
  anim?.cancel();
  if (from < 1) el.animate([{ scale: from }, { scale: 1 }], spring ? { duration: 240, easing: SPRING } : { duration: 120, easing: 'ease-out' });
}

/** the part of the button that is really visible (rows are cut off by their scroll box) */
function visibleBox(b: HTMLElement) {
  const r = b.getBoundingClientRect();
  let [l, t, rt, bt] = [r.left, r.top, r.right, r.bottom];
  for (let p = b.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
    const c = p.getBoundingClientRect();
    l = Math.max(l, c.left);
    t = Math.max(t, c.top);
    rt = Math.min(rt, c.right);
    bt = Math.min(bt, c.bottom);
  }
  return { l, t, w: rt - l, h: bt - t };
}

const bit = (cls: string, parent: HTMLElement) => {
  const e = document.createElement('i');
  e.className = cls;
  parent.append(e);
  return e;
};

/** heat print + frame, drawn over the button */
function draw(b: HTMLElement, kind: Kind, x?: number, y?: number) {
  const { l, t, w, h } = visibleBox(b);
  if (w < 4 || h < 4 || w > innerWidth * 0.95) return;
  if (!layer?.isConnected) {
    layer = document.createElement('div');
    layer.className = 'feel-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  while (layer.childElementCount > 5) layer.firstElementChild!.remove();
  const box = document.createElement('div');
  box.className = 'feel-box';
  box.dataset.kind = kind;
  box.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`;
  layer.append(box);

  const calm = reducedMotion();
  const strong = kind === 'go' || kind === 'buy';
  const px = x === undefined ? w / 2 : Math.min(w, Math.max(0, x - l));
  const py = y === undefined ? h / 2 : Math.min(h, Math.max(0, y - t));
  const clip = bit('feel-clip', box);
  const heat = bit('feel-heat', clip);
  const size = calm ? Math.max(w, h) * 2 : Math.min(560, Math.max(120, Math.hypot(w, h) * 1.5));
  heat.style.cssText = `left:${px - size / 2}px;top:${py - size / 2}px;width:${size}px;height:${size}px`;
  const life = strong ? 560 : 420;
  heat.animate(calm ? [{ opacity: 0.5 }, { opacity: 0 }] : [{ opacity: 1, transform: 'scale(0.12)' }, { opacity: 0.85, transform: 'scale(0.7)', offset: 0.35 }, { opacity: 0, transform: 'scale(1)' }], {
    duration: life,
    easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)',
    fill: 'forwards',
  });

  if (!calm && kind !== 'deny') {
    // drafting corners lock on to the button
    const c = bit('feel-corners', box);
    const out = strong ? 9 : 5;
    c.animate([{ inset: `${-out}px`, opacity: 1 }, { inset: '-1px', opacity: 1, offset: 0.45 }, { inset: '-1px', opacity: 0 }], { duration: life, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' });
  }
  if (!calm && strong) {
    const ring = bit('feel-ring', box);
    ring.animate([{ inset: '0px', opacity: 0.9 }, { inset: '-14px', opacity: 0 }], { duration: 460, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)', fill: 'forwards' });
  }
  if (!calm && kind === 'buy') {
    for (let i = 0; i < 10; i++) {
      const s = bit('feel-spark', box);
      const side = i % 2 ? 1 : -1;
      const sx = w * ((i + 0.5) / 10);
      s.style.left = `${sx}px`;
      s.style.top = side < 0 ? '0' : '100%';
      const dx = (sx / w - 0.5) * 46 + (Math.random() - 0.5) * 16;
      s.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${dx}px, ${side * (16 + Math.random() * 20)}px) scale(0.3)`, opacity: 0 }], { duration: 380 + Math.random() * 180, easing: 'cubic-bezier(0.1, 0.8, 0.4, 1)', fill: 'forwards' });
    }
  }
  setTimeout(() => box.remove(), life + 60);
}

function buzz(kind: Kind) {
  if (at?.touch && performance.now() - at.t < 800) navigator.vibrate?.(BUZZ[kind]);
}

function deny(b: HTMLElement, x: number, y: number) {
  const now = performance.now();
  if (now - lastDeny < 220) return;
  lastDeny = now;
  SoundEngine.playUi('deny');
  buzz('deny');
  draw(b, 'deny', x, y);
  if (!reducedMotion()) b.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '-3px' }, { translate: '2px' }, { translate: '0' }], { duration: 260, easing: 'ease-out' });
}

export function initUiFeel() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      release(false);
      const b = buttonOf(e.target);
      if (!b || b.dataset.feel === 'none') return;
      at = { x: e.clientX, y: e.clientY, t: performance.now(), touch: e.pointerType === 'touch' };
      if (isOff(b)) {
        // a finger may only be starting to scroll the list: wait for it to lift (pointerup)
        if (e.pointerType !== 'touch') deny(b, e.clientX, e.clientY);
        else held = { el: b, anim: null, from: 1, x: e.clientX, y: e.clientY, id: e.pointerId };
        return;
      }
      const from = reducedMotion() ? 1 : sink(b);
      const anim = from < 1 ? b.animate([{ scale: 1 }, { scale: from }], { duration: 70, easing: 'ease-out', fill: 'forwards' }) : null;
      held = { el: b, anim, from, x: e.clientX, y: e.clientY, id: e.pointerId };
      // on touch the only sound is the click itself, or scrolling a list would tick
      if (e.pointerType !== 'touch') SoundEngine.playUi('press');
    },
    true,
  );
  document.addEventListener(
    'pointermove',
    (e) => {
      // turned into a drag (guns in the armory) or a scroll
      if (held && e.pointerId === held.id && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 14) release(false);
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'pointerup',
    (e) => {
      if (!held || e.pointerId !== held.id) return;
      if (isOff(held.el)) deny(held.el, e.clientX, e.clientY);
      release(true);
    },
    true,
  );
  document.addEventListener('pointercancel', () => release(false), true);
  window.addEventListener('blur', () => release(false));

  document.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const still = e.clientX === hover.x && e.clientY === hover.y;
      hover.x = e.clientX;
      hover.y = e.clientY;
      const b = buttonOf(e.target);
      // moving inside one button, or a new screen opening under a mouse that didn't move
      if (still || !b || b === buttonOf(e.relatedTarget) || b.dataset.feel === 'none' || isOff(b)) return;
      const now = performance.now();
      if (now - hover.t < 60) return;
      hover.t = now;
      SoundEngine.playUi('hover');
    },
    { capture: true, passive: true },
  );

  // before React's own handler, so the button is still there to be measured
  document.addEventListener(
    'click',
    (e) => {
      const b = buttonOf(e.target);
      if (!b || b.dataset.feel === 'none' || isOff(b)) return;
      const kind = kindOf(b);
      SoundEngine.playUi(SOUND[kind]);
      buzz(kind);
      // detail 0 = Enter / Space on a focused button: the print starts in the middle
      if (e.detail > 0) draw(b, kind, e.clientX, e.clientY);
      else draw(b, kind);
    },
    true,
  );

  // sliders have notches
  const notch = new WeakMap<Element, number>();
  document.addEventListener(
    'input',
    (e) => {
      const r = e.target;
      if (!(r instanceof HTMLInputElement) || r.type !== 'range') return;
      const span = Number(r.max || 100) - Number(r.min || 0) || 1;
      const n = Math.round(((Number(r.value) - Number(r.min || 0)) / span) * 20);
      if (notch.get(r) === n) return;
      notch.set(r, n);
      SoundEngine.playUi('notch');
    },
    true,
  );
}
