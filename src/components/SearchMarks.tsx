import { useEffect, useRef, type RefObject } from 'react';
import type { DroneRenderer } from '../render/DroneRenderer';
import type { GameEngine } from '../game/engine';
import { EVENTS } from '../game/events';
import { FINDS, GOAL, PAPERS } from '../game/search';
import { frameDue } from '../frameCap';

const MAX = 7;

/** amber marks over what waits on the way (a mid-mission event), the finds that are still shut (and the place at the end), and over the drums that can be shot, set on the picture every frame */
export function SearchMarks({ engine, rendererRef, hidden }: { engine: GameEngine; rendererRef: RefObject<DroneRenderer | null>; hidden: boolean }) {
  const refs = useRef<(SVGGElement | null)[]>([]);
  useEffect(() => {
    let raf = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (!frameDue(ts)) return;
      const s = engine.sideOp;
      const r = rendererRef.current;
      const marks: { x: number; y: number; z: number; label: string; on: boolean }[] = [];
      if (s?.search && r) {
        const q = s.search;
        q.spots.forEach((p, i) => {
          if (p.state === 'waiting' && p.kind !== 'stairs' && p.along - s.progress < 40) marks.push({ x: p.x, y: 1.5, z: p.z, label: p.note ? PAPERS[p.note] : FINDS[p.kind].th, on: i === q.at && q.stage !== 'walk' });
        });
        if (q.goal) marks.push({ x: q.goal.x, y: 2.2, z: q.goal.z, label: GOAL[s.id]?.mark ?? '', on: q.stage === 'hold' });
      } else if (s?.id === 'drums' && r) {
        for (const d of engine.drums) marks.push({ x: d.x, y: 1.3, z: d.z, label: 'กดค้างเพื่อยิง', on: d.fuse !== null });
      }
      const ev = s?.event;
      if (ev && r && ev.id !== 'storm' && ev.stage !== 'done' && ev.stage !== 'passed' && Math.hypot(ev.x - (engine.operators[0]?.x ?? 0), ev.z - (engine.operators[0]?.z ?? 0)) < 40)
        marks.push({ x: ev.x, y: ev.id === 'bitten' || ev.id === 'stray' || ev.id === 'radio' ? 2 : 3.1, z: ev.z, label: EVENTS[ev.id].th, on: ev.stage !== 'wait' });
      else if (ev?.id === 'bitten' && ev.follow && !ev.follow.gone && ev.left > 0 && r) marks.push({ x: ev.follow.x, y: 2, z: ev.follow.z, label: 'ถูกกัด', on: true });
      for (let i = 0; i < MAX; i++) {
        const el = refs.current[i];
        if (!el) continue;
        const m = marks[i];
        const p = m && r!.projectToScreen(m.x, m.y, m.z);
        const show = !!p && p.x > p.rect.left && p.x < p.rect.right && p.y > p.rect.top && p.y < p.rect.bottom;
        el.style.display = show ? '' : 'none';
        if (!show) continue;
        el.setAttribute('transform', `translate(${p!.x.toFixed(1)},${p!.y.toFixed(1)})`);
        el.style.opacity = m.on ? '1' : '0.75';
        const text = el.lastElementChild as SVGTextElement;
        if (text.textContent !== m.label) text.textContent = m.label;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine, rendererRef]);
  return (
    <svg className="fixed inset-0 w-screen h-screen pointer-events-none z-[15]" style={{ display: hidden ? 'none' : undefined, color: 'var(--signal-amber)' }} aria-hidden>
      {Array.from({ length: MAX }, (_, i) => (
        <g key={i} ref={(el) => void (refs.current[i] = el)} style={{ display: 'none', filter: 'drop-shadow(0 0 2px #000)', fontFamily: 'var(--font-ui)' }}>
          <path d="M0 0 V-16" stroke="currentColor" strokeWidth={1.2} />
          <path d="M0 -30 L7 -23 L0 -16 L-7 -23 Z" fill="rgba(0,0,0,0.6)" stroke="currentColor" strokeWidth={1.6} />
          <circle cy={-23} r={1.8} fill="currentColor" />
          <text y={-36} textAnchor="middle" fill="currentColor" fontSize={12.5} />
        </g>
      ))}
    </svg>
  );
}
