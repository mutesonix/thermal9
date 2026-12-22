import { useEffect, useRef, type RefObject } from 'react';
import type { DroneRenderer } from '../render/DroneRenderer';
import { GRENADES, type GameEngine } from '../game/engine';
import { SUPPORTS } from '../config/balance';
import { MINES } from '../config/fob';
import { frameDue } from '../frameCap';

/**
 * Round 26 (Tawan): the aim point for skills / grenades / the laser, drawn as thin HUD lock
 * brackets in the same language as the soldier track box (replaces the fat white ground ring).
 * The brackets frame the real footprint on the ground (a disc for blasts, a strip for gun runs and
 * napalm), so the size still reads at a glance. Fire missions already on the way get dashed red
 * brackets with a time-to-impact readout. Updated each frame straight on the DOM.
 */
const MAX_STRIKES = 4;

type Box = { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number };

function brackets(b: Box, len: number) {
  const { x0, y0, x1, y1 } = b;
  const c = Math.min(len, (x1 - x0) * 0.3, (y1 - y0) * 0.3);
  return `M${x0},${y0 + c} V${y0} H${x0 + c} M${x1 - c},${y0} H${x1} V${y0 + c} M${x1},${y1 - c} V${y1} H${x1 - c} M${x0 + c},${y1} H${x0} V${y1 - c}`;
}

export function TargetDesignator({
  engine,
  rendererRef,
  hidden,
}: {
  engine: GameEngine;
  rendererRef: RefObject<DroneRenderer | null>;
  hidden: boolean;
}) {
  const clipRect = useRef<SVGRectElement>(null);
  const aimG = useRef<SVGGElement>(null);
  const aimBox = useRef<SVGPathElement>(null);
  const aimCross = useRef<SVGPathElement>(null);
  const aimTag = useRef<SVGTextElement>(null);
  const strikeG = useRef<(SVGGElement | null)[]>([]);
  const strikeBox = useRef<(SVGPathElement | null)[]>([]);
  const strikeTag = useRef<(SVGTextElement | null)[]>([]);

  useEffect(() => {
    let raf = 0;
    // screen box around a ground rectangle (half extents hx, hz) centred on (x, z)
    const project = (r: DroneRenderer, x: number, z: number, hx: number, hz: number): Box | null => {
      const pts = [
        r.projectToScreen(x - hx, 0.05, z - hz),
        r.projectToScreen(x + hx, 0.05, z - hz),
        r.projectToScreen(x + hx, 0.05, z + hz),
        r.projectToScreen(x - hx, 0.05, z + hz),
        r.projectToScreen(x, 0.05, z),
      ];
      if (pts.some((p) => !p)) return null;
      const xs = pts.map((p) => p!.x);
      const ys = pts.map((p) => p!.y);
      const minSize = 18;
      let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const cx = pts[4]!.x, cy = pts[4]!.y;
      if (x1 - x0 < minSize) (x0 = cx - minSize / 2), (x1 = cx + minSize / 2);
      if (y1 - y0 < minSize) (y0 = cy - minSize / 2), (y1 = cy + minSize / 2);
      return { x0, y0, x1, y1, cx, cy };
    };

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (!frameDue(ts)) return;
      const r = rendererRef.current;
      if (!r || !aimG.current) return;
      // keep the symbology inside the sensor picture (big strips would spill onto the side panels)
      const vp = r.projectToScreen(0, 0, -20)?.rect;
      if (vp && clipRect.current) {
        clipRect.current.setAttribute('x', String(vp.left));
        clipRect.current.setAttribute('y', String(vp.top));
        clipRect.current.setAttribute('width', String(vp.width));
        clipRect.current.setAttribute('height', String(vp.height));
      }

      // 1. current aim point
      const armed = engine.armedSupport;
      let hx = 0, hz = 0, label = '';
      if (armed === 'mortar') (hx = hz = SUPPORTS.MORTAR.radius), (label = `60MM · R${SUPPORTS.MORTAR.radius}M`);
      else if (armed === 'a10') (hx = SUPPORTS.A10.width / 2), (hz = SUPPORTS.A10.length / 2), (label = `GUN RUN · ${SUPPORTS.A10.length}M`);
      else if (armed === 'napalm') (hx = SUPPORTS.NAPALM.length / 2), (hz = SUPPORTS.NAPALM.patchRadius), (label = `NAPALM · ${SUPPORTS.NAPALM.length}M`);
      else if (armed && armed.startsWith('mine')) (hx = hz = MINES[Number(armed.slice(4)) as 1 | 2 | 3].radius ?? 2), (label = `MINE T${armed.slice(4)}`);
      else if (armed) (hx = hz = GRENADES[armed as keyof typeof GRENADES].radius), (label = GRENADES[armed as keyof typeof GRENADES].name);
      else if (engine.laserActive) (hx = hz = 1.2), (label = 'IR MARK');
      const box = hx > 0 ? project(r, engine.laserWorldX, engine.laserWorldZ, hx, hz) : null;
      if (!box) aimG.current.style.display = 'none';
      else {
        aimG.current.style.display = '';
        aimBox.current!.setAttribute('d', brackets(box, 12));
        const g = 4, l = 9;
        aimCross.current!.setAttribute(
          'd',
          `M${box.cx - g - l},${box.cy} H${box.cx - g} M${box.cx + g},${box.cy} H${box.cx + g + l} M${box.cx},${box.cy - g - l} V${box.cy - g} M${box.cx},${box.cy + g} V${box.cy + g + l}`
        );
        aimTag.current!.setAttribute('x', String(box.x1 + 6));
        aimTag.current!.setAttribute('y', String(box.y0 + 8));
        aimTag.current!.textContent = label;
      }

      // 2. fire missions in flight
      const strikes = engine.delayedStrikes;
      for (let i = 0; i < MAX_STRIKES; i++) {
        const g = strikeG.current[i];
        if (!g) continue;
        const s = strikes[i];
        const b = s
          ? s.type === 'mortar'
            ? project(r, s.x, s.z, SUPPORTS.MORTAR.radius, SUPPORTS.MORTAR.radius)
            : s.type === 'a10'
            ? project(r, s.x, s.z, SUPPORTS.A10.width / 2, SUPPORTS.A10.length / 2)
            : project(r, s.x, s.z, SUPPORTS.NAPALM.length / 2, SUPPORTS.NAPALM.patchRadius)
          : null;
        if (!s || !b) {
          g.style.display = 'none';
          continue;
        }
        g.style.display = '';
        strikeBox.current[i]!.setAttribute('d', brackets(b, 10));
        const tag = strikeTag.current[i]!;
        tag.setAttribute('x', String(b.x1 + 6));
        tag.setAttribute('y', String(b.y1));
        tag.textContent = s.timer > 0 ? `${s.type === 'mortar' ? 'SPLASH' : 'IMPACT'} ${s.timer.toFixed(1)}S` : s.type === 'mortar' ? 'SPLASH' : 'IMPACT';
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine, rendererRef]);

  return (
    <svg className="fixed inset-0 w-screen h-screen pointer-events-none z-[24]" style={{ display: hidden ? 'none' : undefined }}>
      <defs>
        <clipPath id="tgt-designator-clip">
          <rect ref={clipRect} x={0} y={0} width={0} height={0} />
        </clipPath>
      </defs>
      <g clipPath="url(#tgt-designator-clip)" style={{ filter: 'drop-shadow(0 0 1.5px rgba(0,0,0,0.9))', fontFamily: 'var(--font-ui)' }}>
        {Array.from({ length: MAX_STRIKES }, (_, i) => (
          <g key={i} ref={(el) => void (strikeG.current[i] = el)} style={{ display: 'none', color: 'var(--accent-crimson)' }}>
            <path ref={(el) => void (strikeBox.current[i] = el)} fill="none" stroke="currentColor" strokeWidth={1.1} strokeDasharray="4 3" />
            <text ref={(el) => void (strikeTag.current[i] = el)} fill="currentColor" fontSize={9.5} letterSpacing="0.1em" />
          </g>
        ))}
        <g ref={aimG} style={{ display: 'none', color: 'var(--accent-amber)' }}>
          <path ref={aimBox} fill="none" stroke="currentColor" strokeWidth={1.2} />
          <path ref={aimCross} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.9} />
          <text ref={aimTag} fill="currentColor" fontSize={10} letterSpacing="0.1em" />
        </g>
      </g>
    </svg>
  );
}
