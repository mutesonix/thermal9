import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetState } from '../preload';
import { IS_TOUCH } from '../game/device';
import { VERSION_LABEL } from '../version';
import '../styles/loading.css';

/**
 * Loading screen: stays up until every file is downloaded, the battlefield and Mission 0 are built and all
 * shaders are linked (see src/preload.ts and DroneRenderer.warmUp). Drawn like the campaign tacmap: a
 * monochrome hologram city whose towers light up from the FOB outwards as the bar fills.
 * What moves is animated by CSS transforms only, so it keeps moving while the main thread builds the scene.
 */
export interface LoadState {
  assets: AssetState;
  /** GLB packs parsed and placed on the field */
  world: { done: number; total: number; label: string };
  /** DroneRenderer.warmUp steps */
  warm: { done: number; total: number };
  /** campaign city maps built and drawn once */
  maps: { done: number; total: number };
  ready: boolean;
}
const NONE = { done: 0, total: 0 };
export const INITIAL_LOAD: LoadState = {
  assets: { models: NONE, images: NONE, sound: NONE },
  world: { ...NONE, label: '' },
  warm: NONE,
  maps: NONE,
  ready: false,
};

const frac = (p: { done: number; total: number }) => (p.total ? Math.min(1, p.done / p.total) : 0);
const mb = (n: number) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0);

const TIPS = [
  'ทหารยิงเองอัตโนมัติ หน้าที่คุณคือเลือกปืน แต่งปืน และเรียกการสนับสนุนให้ถูกจังหวะ',
  IS_TOUCH ? 'แตะพื้นค้างเพื่อชี้เป้าด้วย IR Designator ทหารจะยิงแม่นขึ้น' : 'คลิกซ้ายค้างบนพื้นเพื่อชี้เป้าด้วย IR Designator ทหารจะยิงแม่นขึ้น',
  'มีปืนรุ่นเดียวกัน 2 กระบอก รวมเป็น Mk.II ได้ แรงขึ้นและมีช่องแต่งเพิ่ม',
  'ใช้ปืนให้ตรงสายของทหารจะได้โบนัส ผิดสายจะแม่นน้อยลงและรีโหลดช้า',
  'ของแต่งหายากไม่มีขาย ต้องเก็บจากผู้ติดเชื้อ มินิบอส และบอส',
  IS_TOUCH ? 'ใช้สองนิ้วเพื่อซูมและหมุนกล้องโดรน' : 'กด Z เพื่อสลับกล้องโดรนระหว่างมุมกว้างกับซูมแคบ',
];

// ---- hologram city -------------------------------------------------------------------------------
const W = 1600;
const H = 900;
const CELL = 44;
const HQ = { x: 1050, y: 520 };
/** ground plane → screen (isometric) */
const iso = (gx: number, gy: number) => ({ x: HQ.x + (gx - gy) * CELL * 0.87, y: HQ.y + (gx + gy) * CELL * 0.45 });

interface Tower {
  left: string;
  right: string;
  top: string;
  /** 0..1: how full the bar is when this tower lights up */
  at: number;
  /** out of the focus plane (the near and far edges of the map) */
  soft: boolean;
}

function buildCity(): Tower[] {
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const out: (Tower & { depth: number })[] = [];
  const pt = (p: { x: number; y: number }, h = 0) => `${p.x.toFixed(1)},${(p.y - h).toFixed(1)}`;
  for (let gx = -15; gx <= 13; gx++)
    for (let gy = -13; gy <= 17; gy++) {
      const r = rnd();
      const tall = rnd();
      const w = 0.5 + rnd() * 0.32;
      const d = Math.hypot(gx, gy);
      // streets every 4th line, open ground round the FOB, a river across the map
      if (gx % 4 === 0 || gy % 5 === 0 || d < 2.2 || r < 0.3 || Math.abs(gx + 8 + Math.sin(gy * 0.45) * 1.6) < 1.1) continue;
      const c = iso(gx, gy);
      if (c.x < -60 || c.x > W + 60 || c.y < 40 || c.y > H + 160) continue;
      const h = 8 + tall * 26 + (tall > 0.86 ? 70 + rnd() * 110 : 0);
      const a = iso(gx - w / 2, gy + w / 2);
      const b = iso(gx + w / 2, gy + w / 2);
      const e = iso(gx + w / 2, gy - w / 2);
      const f = iso(gx - w / 2, gy - w / 2);
      out.push({
        left: `${pt(a)} ${pt(b)} ${pt(b, h)} ${pt(a, h)}`,
        right: `${pt(b)} ${pt(e)} ${pt(e, h)} ${pt(b, h)}`,
        top: `${pt(a, h)} ${pt(b, h)} ${pt(e, h)} ${pt(f, h)}`,
        at: Math.min(0.98, d / 17),
        soft: c.y < 230 || c.y > 760,
        depth: gx + gy,
      });
    }
  return out.sort((p, q) => p.depth - q.depth);
}

function HoloCity({ progress }: { progress: number }) {
  const city = useMemo(buildCity, []);
  const grid = useMemo(() => {
    const lines: string[] = [];
    const seg = (a: { x: number; y: number }, b: { x: number; y: number }) => lines.push(`M${a.x.toFixed(0)} ${a.y.toFixed(0)}L${b.x.toFixed(0)} ${b.y.toFixed(0)}`);
    for (let g = -16; g <= 20; g += 4) seg(iso(g, -20), iso(g, 20));
    for (let g = -20; g <= 20; g += 5) seg(iso(-20, g), iso(20, g));
    return lines.join('');
  }, []);
  // progress moves in small steps: only redraw the towers when one of them changes
  const lit = useMemo(() => city.map((t) => t.at <= progress), [city, progress]);
  return (
    <svg className="ld-city" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ld-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.62" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="ld-glass-dim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <path d={grid} className="ld-grid" />
      <g className="ld-rings">
        {[90, 190, 330, 500].map((r) => (
          <ellipse key={r} cx={HQ.x} cy={HQ.y} rx={r} ry={r * 0.52} strokeDasharray={r === 330 ? '2 7' : undefined} />
        ))}
      </g>
      {[true, false].map((soft) => (
        <g key={String(soft)} className={soft ? 'ld-soft' : undefined}>
          {city.map((t, i) =>
            t.soft === soft ? (
              <g key={i} className={`ld-tower ${lit[i] ? 'is-lit' : ''}`}>
                <polygon points={t.left} fill="url(#ld-glass-dim)" />
                <polygon points={t.right} fill="url(#ld-glass)" />
                <polygon points={t.top} fill="#fff" fillOpacity="0.5" />
              </g>
            ) : null
          )}
        </g>
      ))}
      <g className="ld-hq">
        <ellipse cx={HQ.x} cy={HQ.y} rx="26" ry="13.5" />
        <path d={`M${HQ.x} ${HQ.y}V${HQ.y - 74}`} />
        <rect x={HQ.x - 24} y={HQ.y - 100} width="48" height="26" />
        <text x={HQ.x} y={HQ.y - 82} textAnchor="middle">
          HQ
        </text>
      </g>
    </svg>
  );
}

export function LoadingScreen({ state, onSkip }: { state: LoadState; onSkip: () => void }) {
  const { assets, world, warm, maps, ready } = state;
  const bytes = {
    done: assets.models.done + assets.images.done + assets.sound.done,
    total: assets.models.total + assets.images.total + assets.sound.total,
  };
  // the number of field packs grows while they start, so the bar is never allowed to step back
  const best = useRef(0);
  const raw = ready ? 1 : Math.min(0.99, frac(bytes) * 0.55 + frac(world) * 0.15 + frac(warm) * 0.25 + frac(maps) * 0.05);
  best.current = Math.max(best.current, raw);
  const pct = Math.floor(best.current * 100);

  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const t = window.setInterval(() => setTip((k) => (k + 1) % TIPS.length), 6000);
    return () => window.clearInterval(t);
  }, []);

  // a dead connection must not lock the player out: after 45 s without progress offer to go in anyway
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    const t = window.setTimeout(() => setStalled(true), 45_000);
    return () => window.clearTimeout(t);
  }, [bytes.done, world.done, warm.done, maps.done]);

  const files = (p: { done: number; total: number }) => (p.total ? `${mb(p.done)} / ${mb(p.total)} MB` : '');
  const rows: [th: string, en: string, detail: string, p: { done: number; total: number }][] = [
    ['โมเดล 3D', 'MODELS', files(assets.models), assets.models],
    ['ภาพและวิดีโอ', 'IMAGERY', files(assets.images), assets.images],
    ['เสียงและเพลง', 'AUDIO', files(assets.sound), assets.sound],
    ['สร้างสนามรบ', 'BATTLEFIELD', world.total ? `${world.done} / ${world.total}` : '', world],
    ['เตรียมกราฟิกและภารกิจ', 'SHADERS', warm.total ? `${warm.done} / ${warm.total}` : '', warm],
    ['แผนที่แคมเปญ', 'TACMAP', maps.total ? `${maps.done} / ${maps.total}` : '', maps],
  ];
  const current = ready ? -1 : rows.findIndex(([, , , p]) => frac(p) < 1);

  return (
    <div className={`ld-root ${ready ? 'is-ready' : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="กำลังโหลดเกม">
      <HoloCity progress={best.current} />
      <div className="ld-radar" aria-hidden>
        <i />
      </div>
      <div className="ld-shade" aria-hidden />

      <header className="ld-top">
        <span>BANGKOK · 13°44'N 100°31'E</span>
        <span className="ld-link">{ready ? 'LINK ESTABLISHED' : 'ACQUIRING FEED'}</span>
      </header>

      <main className="ld-panel">
        <img src="/brand/thermal9-logo-white.svg" alt="THERMAL-9" className="ld-logo" draggable={false} />
        <div className="ld-count">
          <b>{pct}</b>
          <span>%</span>
        </div>
        <div className="ld-bar">
          <i style={{ transform: `scaleX(${best.current})` }} />
        </div>
        <ul className="ld-rows">
          {rows.map(([th, en, detail, p], i) => {
            const ok = ready || (p.total > 0 && p.done >= p.total);
            return (
              <li key={en} className={ok ? 'is-ok' : i === current ? 'is-now' : ''}>
                <i aria-hidden />
                <span>{th}</span>
                <small>{en}</small>
                <em>{ok ? 'พร้อม' : p.done > 0 || i === current ? detail || 'รอ' : 'รอ'}</em>
              </li>
            );
          })}
        </ul>
        {stalled && !ready && (
          <div className="ld-stall">
            <span>โหลดนานกว่าปกติ อินเทอร์เน็ตอาจช้าหรือหลุด</span>
            <button type="button" onClick={onSkip}>
              เข้าเกมเลย (อาจกระตุก)
            </button>
          </div>
        )}
      </main>

      <footer className="ld-foot">
        <p key={tip}>{TIPS[tip]}</p>
        <span>{VERSION_LABEL}</span>
      </footer>
    </div>
  );
}
