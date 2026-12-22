import { useEffect, useRef, type RefObject } from 'react';
import type { DroneRenderer } from '../render/DroneRenderer';
import type { GameEngine } from '../game/engine';
import { frameDue } from '../frameCap';

/**
 * Track-box symbology for the selected operator (replaces the ground ring):
 * a leader line runs from the operator's roster card into the sensor view and ends on a
 * bracketed track box around the soldier, with a small data tag (callsign · weapon · HIT%).
 * Drawn on a fixed full-window SVG so the line can cross from the side panel into the viewport.
 * Updated every animation frame directly on the DOM (no React re-render per frame).
 */
export function SelectionTracker({
  engine,
  rendererRef,
  hidden,
}: {
  engine: GameEngine;
  rendererRef: RefObject<DroneRenderer | null>;
  hidden: boolean;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const boxRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const tagRef = useRef<SVGTextElement>(null);
  const tag2Ref = useRef<SVGTextElement>(null);
  const groupRef = useRef<SVGGElement>(null);

  useEffect(() => {
    let raf = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (!frameDue(ts)) return;
      const g = groupRef.current;
      const r = rendererRef.current;
      if (!g || !r) return;
      const op = engine.operators.find((o) => o.id === engine.selectedOperatorId);
      const card = op ? (document.querySelector(`[data-op-card="${op.id}"]`) as HTMLElement | null) : null;
      const feet = op ? r.projectToScreen(op.x, 0.05, op.z) : null;
      const head = op ? r.projectToScreen(op.x, 1.95, op.z) : null;
      if (!op || !card || !feet || !head) {
        g.style.display = 'none';
        return;
      }
      const vp = feet.rect;
      // soldier box in screen space (height from projected head/feet, aspect ~0.6), min size for readability
      const h = Math.max(26, Math.abs(feet.y - head.y) * 1.25);
      const w = Math.max(20, h * 0.62);
      const cx = (feet.x + head.x) / 2;
      const cy = (feet.y + head.y) / 2;
      const inView = cx > vp.left && cx < vp.right && cy > vp.top && cy < vp.bottom;
      if (!inView) {
        g.style.display = 'none';
        return;
      }
      g.style.display = '';
      const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
      const c = Math.min(8, w * 0.3);
      boxRef.current!.setAttribute(
        'd',
        `M${x0},${y0 + c} V${y0} H${x0 + c} M${x1 - c},${y0} H${x1} V${y0 + c} M${x1},${y1 - c} V${y1} H${x1 - c} M${x0 + c},${y1} H${x0} V${y1 - c}`
      );
      // leader: out of the card's right edge, short horizontal run into the viewport, then a smooth
      // curve that lands on the box's upper-left corner
      const cr = card.getBoundingClientRect();
      const sx = cr.right + 2;
      const sy = cr.top + cr.height / 2;
      const ex = x0 - 3;
      const ey = y0 + 6;
      const kx = Math.max(vp.left + 18, sx + 22);
      pathRef.current!.setAttribute('d', `M${sx},${sy} H${kx} C${kx + (ex - kx) * 0.45},${sy} ${ex - (ex - kx) * 0.25},${ey} ${ex},${ey}`);
      dotRef.current!.setAttribute('cx', String(sx));
      dotRef.current!.setAttribute('cy', String(sy));
      tagRef.current!.setAttribute('x', String(x1 + 6));
      tagRef.current!.setAttribute('y', String(y0 + 8));
      tagRef.current!.textContent = `${op.callsign.split(' ')[0]}`;
      tag2Ref.current!.setAttribute('x', String(x1 + 6));
      tag2Ref.current!.setAttribute('y', String(y0 + 20));
      tag2Ref.current!.textContent = `${op.reloading > 0 ? 'RELOAD' : `${op.ammo} RDS`} · HIT ${op.currentHitPct}%`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine, rendererRef]);

  return (
    <svg
      className="fixed inset-0 w-screen h-screen pointer-events-none z-[25]"
      style={{ display: hidden ? 'none' : undefined, color: 'var(--accent-amber)' }}
    >
      <g ref={groupRef} style={{ filter: 'drop-shadow(0 0 1.5px rgba(0,0,0,0.9))' }}>
        <path ref={pathRef} fill="none" stroke="currentColor" strokeWidth={1.1} opacity={0.85} />
        <circle ref={dotRef} r={2.5} fill="currentColor" />
        <path ref={boxRef} fill="none" stroke="currentColor" strokeWidth={1.6} />
        <text ref={tagRef} fill="currentColor" fontSize={11} letterSpacing="0.1em" style={{ fontFamily: 'var(--font-ui)' }} />
        <text ref={tag2Ref} fill="currentColor" fontSize={9.5} letterSpacing="0.08em" opacity={0.75} style={{ fontFamily: 'var(--font-ui)' }} />
      </g>
    </svg>
  );
}
