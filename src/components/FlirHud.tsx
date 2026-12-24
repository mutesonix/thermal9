import { useEffect, useState, type ReactElement, type RefObject } from 'react';
import type { DroneRenderer } from '../render/DroneRenderer';
import type { UISnapshot } from '../game/types';
import { getArmedLabel } from './hud/hudHelpers';

/**
 * Gunship / ISR FLIR symbology over the 3D viewport:
 *  - Decorative framing (crosshair, brackets, heading tape, depression scale, ACFT/TGT blocks)
 *    sits at atmospheric opacity (.aaa-flir-ambient / .aaa-flir-reticle) so 3D targets stay clear.
 *  - Tactical alerts (Armed fire-support designation cue) stay crisp 100% opacity in Tactical Amber.
 */

const AO_LAT = 13 + 44.218 / 60;
const AO_LON = 100 + 31.604 / 60;
const SCALE = 23;

function fmtLat(deg: number) {
  const d = Math.floor(Math.abs(deg));
  const m = (Math.abs(deg) - d) * 60;
  return `${deg >= 0 ? 'N' : 'S'} ${String(d).padStart(2, '0')}° ${m.toFixed(3).padStart(6, '0')}'`;
}
function fmtLon(deg: number) {
  const d = Math.floor(Math.abs(deg));
  const m = (Math.abs(deg) - d) * 60;
  return `${deg >= 0 ? 'E' : 'W'} ${String(d).padStart(3, '0')}° ${m.toFixed(3).padStart(6, '0')}'`;
}
function toLatLon(x: number, z: number) {
  const lat = AO_LAT + (-z * SCALE) / 1852 / 60;
  const lon = AO_LON + (x * SCALE) / (1852 * Math.cos((AO_LAT * Math.PI) / 180)) / 60;
  return { lat, lon };
}
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

interface Telemetry {
  headingDeg: number;
  pitchDeg: number;
  fov: number;
  slantM: number;
  altM: number;
  lookX: number;
  lookZ: number;
}

const ZERO: Telemetry = { headingDeg: 0, pitchDeg: 52, fov: 34, slantM: 80, altM: 62, lookX: 0, lookZ: -18 };

const Corner = ({ x, y, dx, dy, len = 16 }: { x: string; y: string; dx: number; dy: number; len?: number }) => (
  <svg x={x} y={y} overflow="visible">
    <polyline points={`${dx * len},0 0,0 0,${dy * len}`} />
  </svg>
);

export function FlirHud({ snap, rendererRef }: { snap: UISnapshot; rendererRef: RefObject<DroneRenderer | null> }) {
  const [t, setT] = useState<Telemetry>(ZERO);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 66) return; // ~15 Hz symbology refresh
      last = ts;
      const r = rendererRef.current;
      if (r) setT(r.getTelemetry());
      setNow(new Date());
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [rendererRef]);

  const hdg = Math.round(t.headingDeg) % 360;
  const look = toLatLon(t.lookX, t.lookZ);
  const acftOffset = Math.cos((t.pitchDeg * Math.PI) / 180) * 80;
  const acft = toLatLon(t.lookX, t.lookZ + acftOffset);
  const altFt = t.altM * SCALE * 3.28084;
  const slantNm = (t.slantM * SCALE) / 1852;
  const gndNm = (acftOffset * SCALE) / 1852;
  const tgtElevFt = 128;

  const date = `${String(now.getDate()).padStart(2, '0')}${MONTHS[now.getMonth()]}${String(now.getFullYear()).slice(2)}`;
  const time = now.toTimeString().slice(0, 8);
  const tz = -now.getTimezoneOffset() / 60;

  // Heading tape: 6 px per degree, ±22 degrees visible
  const PX = 6;
  const SPAN = 22;
  const tapeTicks: ReactElement[] = [];
  const start = Math.floor((t.headingDeg - SPAN) / 5) * 5;
  for (let d = start; d <= t.headingDeg + SPAN; d += 5) {
    const x = (d - t.headingDeg) * PX;
    const major = ((d % 10) + 10) % 10 === 0;
    tapeTicks.push(<line key={`t${d}`} x1={x} y1={0} x2={x} y2={major ? 9 : 5} />);
    if (major) {
      const label = String((((d % 360) + 360) % 360) / 10).padStart(2, '0');
      tapeTicks.push(
        <text key={`l${d}`} x={x} y={-6} textAnchor="middle" fontSize={11} fill="currentColor" stroke="none">
          {label}
        </text>
      );
    }
  }

  // Depression scale
  const DEP = 34;
  const depTicks: ReactElement[] = [];
  for (let k = -2; k <= 1; k++) {
    const y = -k * DEP;
    depTicks.push(<line key={`d${k}`} x1={0} y1={y} x2={10} y2={y} />);
    depTicks.push(
      <text key={`dl${k}`} x={-6} y={y + 4} textAnchor="end" fontSize={11} fill="currentColor" stroke="none">
        {k >= 0 ? `0${k}` : `-0${-k}`}
      </text>
    );
    for (let m = 1; m < 5; m++) {
      const ym = y - (m * DEP) / 5;
      if (k < 1) depTicks.push(<line key={`dm${k}${m}`} x1={4} y1={ym} x2={8} y2={ym} />);
    }
  }

  const blk = 'hud-blk aaa-flir-ambient absolute text-[10.5px] leading-[1.4] whitespace-pre';
  const sensor = snap.optic === 'nvg' ? 'NVG' : snap.optic === 'cctv' ? 'CCTV' : snap.optic === 'bhot' ? 'BHOT' : 'WHOT';
  const armedInfo = snap.armedSupport && !snap.mission0?.drill ? getArmedLabel(snap.armedSupport) : null;

  return (
    <div className="flir-hud absolute inset-0 z-10 select-none">
      <svg className="aaa-flir-reticle absolute inset-0 w-full h-full">
        {/* Target box corner brackets */}
        <Corner x="28%" y="22%" dx={1} dy={1} len={18} />
        <Corner x="72%" y="22%" dx={-1} dy={1} len={18} />
        <Corner x="28%" y="76%" dx={1} dy={-1} len={18} />
        <Corner x="72%" y="76%" dx={-1} dy={-1} len={18} />

        {/* Crosshair with centre gap + inner gate */}
        <svg x="50%" y="50%" overflow="visible">
          <line x1={-130} y1={0} x2={-40} y2={0} />
          <line x1={40} y1={0} x2={130} y2={0} />
          <line x1={0} y1={-130} x2={0} y2={-40} />
          <line x1={0} y1={40} x2={0} y2={130} />
          <line x1={-14} y1={0} x2={14} y2={0} />
          <polyline points="-30,-22 -30,-30 -22,-30" />
          <polyline points="22,-30 30,-30 30,-22" />
          <polyline points="-30,22 -30,30 -22,30" />
          <polyline points="22,30 30,30 30,22" />
          <text x={-90} y={-10} fontSize={12} fill="currentColor" stroke="none" textAnchor="middle">
            N
          </text>
        </svg>

        {/* Depression scale (clear of left SquadDock) */}
        <svg x="24%" y="50%" overflow="visible" className="hidden lg:block">
          {depTicks}
          <text x={14} y={4} fontSize={11} fill="currentColor" stroke="none">
            {'<'}
            {Math.round(t.pitchDeg)}
          </text>
        </svg>
      </svg>

      {/* Heading tape (above CommandDeck & control hint) */}
      <svg className="aaa-flir-ambient absolute overflow-visible hidden sm:block" style={{ left: '50%', bottom: 140, width: 1, height: 1 }}>
        <clipPath id="tapeClip">
          <rect x={-SPAN * PX} y={-20} width={2 * SPAN * PX} height={40} />
        </clipPath>
        <g clipPath="url(#tapeClip)">{tapeTicks}</g>
        <line x1={0} y1={12} x2={0} y2={18} />
        <path d="M -4 26 L 0 20 L 4 26" />
        <text x={0} y={42} fontSize={11.5} fill="currentColor" stroke="none" textAnchor="middle">
          {String(hdg).padStart(3, '0')}°T
        </text>
      </svg>

      {/* Top-left ambient timestamp + optical sensor readout (clear of TopTelemetryBar & SquadDock) */}
      <div className={`${blk} left-3 lg:left-[286px] top-[70px]`}>
        {`${date} · ${time} UTC${tz >= 0 ? '+' : ''}${tz.toFixed(0)}\n`}
        <span className="tag">{sensor}</span>
        {`  ${snap.fovMode} ${Math.round(t.fov)}° · ${snap.phase === 'COMBAT' ? 'TRK' : 'STBY'}`}
      </div>

      {/* NUC calibration badge */}
      {snap.nucActive && (
        <div
          className="tac-drop absolute top-[100px] right-3 z-20 px-2 py-0.5 border font-mono-tech text-[10px] font-semibold"
          style={{ borderColor: 'var(--signal-amber)', background: 'var(--dock-bg-strong)', color: 'var(--signal-amber)' }}
        >
          NUC CALIBRATING
        </div>
      )}

      {/* High-priority Armed Fire-Support Cue (100% opacity Tactical Amber) */}
      {armedInfo && (
        <div
          key={armedInfo.title}
          className="hud-panel tac-drop absolute top-[68px] left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 border font-mono-tech text-center shadow-lg"
          style={{
            borderColor: 'var(--signal-amber)',
            background: 'var(--dock-bg-strong)',
            color: 'var(--signal-amber)',
          }}
        >
          <div className="text-[13px] tracking-[0.08em]">{armedInfo.title}</div>
          <div className="text-[11.5px]" style={{ color: 'var(--text-main)' }}>
            {armedInfo.action} · Esc ยกเลิก
          </div>
        </div>
      )}

      {/* Bottom-left: aircraft block + recording (clear of SquadDock & CommandDeck) */}
      <div className={`${blk} hidden lg:block left-[286px] bottom-[98px]`}>
        {`ACFT ${fmtLat(acft.lat)} ${fmtLon(acft.lon)}\nALT  ${Math.round(altFt).toLocaleString('en-US')} FT`}
      </div>
      <div className={`${blk} hidden lg:block left-[286px] bottom-[80px]`}>
        <span className="rec-dot" />
        RECORDING
      </div>

      {/* Bottom-right: target block */}
      <div className={`${blk} hidden md:block text-right right-4 bottom-[80px]`}>
        {`TGT  ${fmtLat(look.lat)}\n     ${fmtLon(look.lon)}\nRNG ${gndNm.toFixed(1)} NM · ELV ${tgtElevFt} FT · SLR ${slantNm.toFixed(1)} NM`}
      </div>

      {/* Control hint (subtle, centred above CommandDeck) */}
      <div
        className="aaa-flir-ambient absolute left-1/2 -translate-x-1/2 text-[9px] tracking-[0.12em] whitespace-nowrap hidden xl:block"
        style={{ bottom: 74 }}
      >
        LMB HOLD IR MARK · RMB PAN · SHIFT+RMB / [ ] ORBIT · WHEEL ZOOM · C RESET
      </div>
    </div>
  );
}
