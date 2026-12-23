import { useEffect, useRef, type RefObject } from 'react';
import type { DroneRenderer } from '../render/DroneRenderer';
import type { GameEngine } from '../game/engine';
import { frameDue } from '../frameCap';
import { soldierName } from './hud/soldierName';
import { soldierHealth } from './hud/soldierStatus';

const PLATES = 16;
/** health bar width: narrower where the soldiers themselves are drawn small */
const plateWidth = () => (window.innerWidth < 1000 ? 30 : 46);

/**
 * Track-box symbology for the selected operator (replaces the ground ring):
 * a leader line runs from the operator's roster card into the sensor view and ends on a
 * bracketed track box around the soldier, with a small data tag (callsign · weapon · HIT%).
 * Every other soldier carries a small plate under the feet: name, health bar, and a mark while acid, a wound
 * or a reload holds them back.
 * Drawn on a fixed full-window SVG so the line can cross from the side panel into the viewport.
 * Updated every animation frame directly on the DOM (no React re-render per frame).
 */
export function SelectionTracker({
  engine,
  rendererRef,
  hidden,
  leader,
}: {
  engine: GameEngine;
  rendererRef: RefObject<DroneRenderer | null>;
  hidden: boolean;
  /** draw the track box + line for the selected soldier (off on phones while the roster drawer is shut) */
  leader: boolean;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const boxRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const tagRef = useRef<SVGTextElement>(null);
  const tag2Ref = useRef<SVGTextElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const plateRefs = useRef<(SVGGElement | null)[]>([]);

  useEffect(() => {
    let raf = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (!frameDue(ts)) return;
      const g = groupRef.current;
      const r = rendererRef.current;
      if (!g || !r) return;
      const PLATE_W = plateWidth();
      const panels = Array.from(document.querySelectorAll('[data-drawer][data-open="true"], .hud-side[data-drawer="left"]'), (el) => el.getBoundingClientRect());
      const covered = (x: number, y: number) => panels.some((b) => x > b.left - PLATE_W / 2 && x < b.right + PLATE_W / 2 && y > b.top && y < b.bottom);
      // health plates, left to right so a crowded wall drops names before it overlaps them
      const spots = engine.operators
        .map((o) => ({ o, p: r.projectToScreen(o.x, 0.05, o.z) }))
        .filter((s) => s.p && s.p.x > s.p.rect.left && s.p.x < s.p.rect.right && s.p.y > s.p.rect.top && s.p.y < s.p.rect.bottom && !covered(s.p.x, s.p.y))
        .sort((a, b) => a.p!.x - b.p!.x);
      const named: { x: number; y: number; w: number }[] = [];
      for (let i = 0; i < PLATES; i++) {
        const el = plateRefs.current[i];
        if (!el) continue;
        const s = spots[i];
        el.style.display = s ? '' : 'none';
        if (!s) continue;
        const { o, p } = s;
        const hp = soldierHealth(o, !!engine.sideOp);
        el.setAttribute('transform', `translate(${p!.x.toFixed(1)},${(p!.y + 9).toFixed(1)})`);
        const [back, bar, text] = Array.from(el.children) as SVGElement[];
        back.setAttribute('stroke', o.acidDebuffTimer > 0 ? 'var(--signal-danger)' : 'none');
        back.setAttribute('x', String(-PLATE_W / 2 - 1));
        back.setAttribute('width', String(PLATE_W + 2));
        bar.setAttribute('x', String(-PLATE_W / 2));
        bar.setAttribute('width', String((PLATE_W * hp.pct) / 100));
        bar.setAttribute('fill', hp.color);
        const label = (o.unitClass === 'MEDIC' ? '✚ ' : '') + soldierName(o.callsign).short;
        const w = Math.max(PLATE_W, label.length * 6.5);
        const free = !named.some((n) => Math.abs(n.x - p!.x) < (n.w + w) / 2 + 4 && Math.abs(n.y - p!.y) < 20)
          && !spots.some((n) => n !== s && Math.abs(n.p!.x - p!.x) < (PLATE_W + w) / 2 && n.p!.y > p!.y && n.p!.y - p!.y < 24);
        // the selected soldier already has the full tag beside the track box
        text.style.display = free && !(leader && o.id === engine.selectedOperatorId) ? '' : 'none';
        if (free) named.push({ x: p!.x, y: p!.y, w });
        const note = o.wounded && !engine.sideOp ? ' · บาดเจ็บ' : o.resting ? ' · พัก' : o.treating ? ' · ทำแผล' : o.acidDebuffTimer > 0 ? ' · พิษ' : o.reloading > 0 ? ' · รีโหลด' : '';
        if (text.textContent !== label + note) text.textContent = label + note;
      }
      const op = leader ? engine.operators.find((o) => o.id === engine.selectedOperatorId) : undefined;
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
      tagRef.current!.textContent = soldierName(op.callsign).name;
      tag2Ref.current!.setAttribute('x', String(x1 + 6));
      tag2Ref.current!.setAttribute('y', String(y0 + 22));
      tag2Ref.current!.textContent = `${op.reloading > 0 ? 'รีโหลด' : `${op.ammo} นัด`} · HIT ${op.currentHitPct}%`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine, rendererRef, leader]);

  return (
    <svg
      className="fixed inset-0 w-screen h-screen pointer-events-none z-[25]"
      style={{ display: hidden ? 'none' : undefined, color: 'var(--accent-amber)' }}
    >
      <g style={{ filter: 'drop-shadow(0 0 1.5px rgba(0,0,0,0.95))', fontFamily: 'var(--font-ui)' }}>
        {Array.from({ length: PLATES }, (_, i) => (
          <g key={i} ref={(el) => void (plateRefs.current[i] = el)} style={{ display: 'none' }}>
            <rect y={-1} height={6} fill="rgba(0,0,0,0.72)" strokeWidth={1} />
            <rect y={0} height={4} />
            <text y={17} textAnchor="middle" fill="var(--text-main)" fontSize={11} />
          </g>
        ))}
      </g>
      <g ref={groupRef} style={{ filter: 'drop-shadow(0 0 1.5px rgba(0,0,0,0.9))' }}>
        <path ref={pathRef} fill="none" stroke="currentColor" strokeWidth={1.1} opacity={0.85} />
        <circle ref={dotRef} r={2.5} fill="currentColor" />
        <path ref={boxRef} fill="none" stroke="currentColor" strokeWidth={1.6} />
        <text ref={tagRef} fill="currentColor" fontSize={12.5} letterSpacing="0.04em" style={{ fontFamily: 'var(--font-ui)' }} />
        <text ref={tag2Ref} fill="currentColor" fontSize={11} letterSpacing="0.03em" opacity={0.85} style={{ fontFamily: 'var(--font-ui)' }} />
      </g>
    </svg>
  );
}
