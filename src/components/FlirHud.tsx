import { useEffect, useState, type ReactElement, type RefObject } from 'react';
import type { DroneRenderer } from '../render/DroneRenderer';
import type { UISnapshot } from '../game/types';

/**
 * Gunship / ISR FLIR symbology over the 3D viewport:
 * hairline white crosshair with centre gap, corner brackets, heading tape, depression scale,
 * date/time + sensor tags, aircraft & target coordinate blocks, RECORDING indicator.
 * All numbers derive from the live gimbal (heading, depression, slant range, look point).
 */

// Fictional area of operations origin (corridor FOB). 1 arc-minute of latitude = 1852 m.
const AO_LAT = 13 + 44.218 / 60;
const AO_LON = 100 + 31.604 / 60;
// Game metres -> notional sensor metres (the 80 m gimbal orbit reads as a ~1,400 m MQ-9 slant)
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

/** L-shaped corner bracket at a percentage anchor; dx/dy = direction of the legs */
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
  // Aircraft sits behind the look point along the heading (camera orbit), at notional altitude
  const acftOffset = Math.cos((t.pitchDeg * Math.PI) / 180) * 80;
  const acft = toLatLon(t.lookX, t.lookZ + acftOffset);
  const altFt = t.altM * SCALE * 3.28084;
  const slantNm = (t.slantM * SCALE) / 1852;
  const gndNm = (acftOffset * SCALE) / 1852;
  const tgtElevFt = 128;

  const date = `${String(now.getDate()).padStart(2, '0')}${MONTHS[now.getMonth()]}${String(now.getFullYear()).slice(2)}`;
  const time = now.toTimeString().slice(0, 8);
  const tz = -now.getTimezoneOffset() / 60;

  // Heading tape: 6 px per degree, ±22 degrees visible (clear of the ACFT / TGT blocks)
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

  // Depression scale: 0 at the camera's look line, ±2 deg window, 34 px per degree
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

  const blk = 'hud-blk absolute text-[11px] leading-[1.45] whitespace-pre';
  const sensor = snap.optic === 'nvg' ? 'NVG' : snap.optic === 'cctv' ? 'CCTV' : snap.optic === 'bhot' ? 'BHOT' : 'WHOT';

  return (
    <div className="flir-hud absolute inset-0 z-10 select-none">
      <svg className="absolute inset-0 w-full h-full">
        {/* Target box corner brackets */}
        <Corner x="28%" y="24%" dx={1} dy={1} len={18} />
        <Corner x="72%" y="24%" dx={-1} dy={1} len={18} />
        <Corner x="28%" y="76%" dx={1} dy={-1} len={18} />
        <Corner x="72%" y="76%" dx={-1} dy={-1} len={18} />

        {/* Crosshair with centre gap + inner gate */}
        <svg x="50%" y="50%" overflow="visible">
          <line x1={-150} y1={0} x2={-40} y2={0} />
          <line x1={40} y1={0} x2={150} y2={0} />
          <line x1={0} y1={-150} x2={0} y2={-40} />
          <line x1={0} y1={40} x2={0} y2={150} />
          <line x1={-14} y1={0} x2={14} y2={0} />
          <polyline points="-30,-22 -30,-30 -22,-30" />
          <polyline points="22,-30 30,-30 30,-22" />
          <polyline points="-30,22 -30,30 -22,30" />
          <polyline points="22,30 30,30 30,22" />
          <text x={-96} y={-10} fontSize={12} fill="currentColor" stroke="none" textAnchor="middle">
            N
          </text>
        </svg>

        {/* Depression scale (left) */}
        <svg x="5%" y="50%" overflow="visible">
          {depTicks}
          <text x={14} y={4} fontSize={11} fill="currentColor" stroke="none">
            {'<'}
            {Math.round(t.pitchDeg)}
          </text>
        </svg>
      </svg>

      {/* Heading tape (bottom centre) */}
      <svg className="absolute overflow-visible" style={{ left: '50%', bottom: 72, width: 1, height: 1 }}>
        <clipPath id="tapeClip">
          <rect x={-SPAN * PX} y={-20} width={2 * SPAN * PX} height={40} />
        </clipPath>
        <g clipPath="url(#tapeClip)">{tapeTicks}</g>
        <line x1={0} y1={12} x2={0} y2={18} />
        <path d="M -4 26 L 0 20 L 4 26" />
        <text x={0} y={42} fontSize={12} fill="currentColor" stroke="none" textAnchor="middle">
          {String(hdg).padStart(3, '0')}°T
        </text>
      </svg>

      {/* Top-left: date/time + mode tags */}
      <div className={blk} style={{ left: 14, top: 10 }}>
        {`${date}\n${time}\nUTC${tz >= 0 ? '+' : ''}${tz.toFixed(1)}`}
      </div>
      <div className={blk} style={{ left: 120, top: 10 }}>
        <span className="tag">{sensor}</span>
        {`\n${snap.fovMode}  ${Math.round(t.fov)}°`}
      </div>
      <div className={blk} style={{ left: 196, top: 10 }}>
        {`AUTO\nWAVE ${String(snap.wave).padStart(2, '0')}`}
      </div>
      {snap.night !== 'CLEAR' && (
        <div className={blk} style={{ left: 14, top: 78 }}>
          <span className="tag" style={{ borderColor: 'var(--accent-amber)', color: 'var(--accent-amber)' }}>
            {snap.night === 'FOG' ? 'FOG' : snap.night === 'RAIN' ? 'RAIN' : 'THERM BATT'}
          </span>
          {snap.night === 'BLACKOUT' ? (
            <div className="mt-1 flex items-center gap-1.5">
              <div className="h-[5px] w-[64px] border" style={{ borderColor: 'var(--border-strong)' }}>
                <div
                  className="h-full transition-[width] duration-300"
                  style={{
                    width: `${Math.round(snap.thermalBattery)}%`,
                    background: snap.thermalBattery < 25 ? 'var(--accent-crimson)' : 'var(--text-primary)',
                  }}
                />
              </div>
              <span>{snap.thermalBattery <= 0 ? 'DEPLETED' : `${Math.round(snap.thermalBattery)}%`}</span>
            </div>
          ) : (
            `\n${snap.night === 'FOG' ? 'SENSOR RNG 40M' : 'LOW CONTRAST'}`
          )}
        </div>
      )}

      {/* Top-centre: sensor status */}
      <div className={`${blk} -translate-x-1/2 text-center`} style={{ left: '50%', top: 10 }}>
        <span className="tag">{snap.phase === 'COMBAT' ? 'TRK' : 'STBY'}</span>
        {`\nDL:LL`}
      </div>

      {/* Top-right: look-point position + height above target (below the gimbal buttons) */}
      <div className={`${blk} text-right`} style={{ right: 14, top: 38 }}>
        {`${fmtLat(look.lat)}\n${fmtLon(look.lon)}\n${Math.round(altFt).toLocaleString('en-US')} HAT`}
      </div>

      {/* Armed fire-support cue */}
      {snap.armedSupport && (
        <div className={`${blk} -translate-x-1/2 text-center`} style={{ left: '50%', top: 'calc(50% - 190px)' }}>
          <span className="tag">
            {snap.armedSupport === 'mortar'
              ? '60MM MORTAR'
              : snap.armedSupport === 'a10'
              ? 'A-10 30MM'
              : snap.armedSupport === 'frag'
              ? 'M67 FRAG'
              : snap.armedSupport === 'flash'
              ? 'M84 FLASHBANG'
              : snap.armedSupport === 'flare'
              ? 'RED PARA FLARE'
              : snap.armedSupport === 'molotov'
              ? 'MOLOTOV'
              : snap.armedSupport === 'napalm'
              ? 'NAPALM RUN'
              : snap.armedSupport.startsWith('mine')
              ? `MINE T${snap.armedSupport.slice(4)}`
              : 'CONCUSSION'}
          </span>
          {snap.armedSupport.startsWith('mine') ? `\nTAP THE FIELD TO PLANT` : `\nARMED · DESIGNATE TARGET`}
        </div>
      )}

      {/* Bottom-left: aircraft block + recording */}
      <div className={blk} style={{ left: 30, bottom: 60 }}>
        {`ACFT\n${fmtLat(acft.lat)}\n${fmtLon(acft.lon)}\nALT  ${Math.round(altFt).toLocaleString('en-US')} FT`}
      </div>
      <div className={blk} style={{ left: 30, bottom: 30 }}>
        <span className="rec-dot" />
        RECORDING
      </div>

      {/* Bottom-right: target block */}
      <div className={blk} style={{ right: 30, bottom: 30 }}>
        {`TGT\n${fmtLat(look.lat)}\n${fmtLon(look.lon)}\nRNG  ${gndNm.toFixed(1)} NM\nELV  ${tgtElevFt} FT\nBRG  ${String(hdg).padStart(3, '0')}°T\nSLR  ${slantNm.toFixed(1)} NM\n${snap.mgrs}`}
      </div>

      {/* Control hint (dim, bottom centre) */}
      <div
        className="absolute left-1/2 -translate-x-1/2 text-[9px] tracking-[0.12em] opacity-45 whitespace-nowrap"
        style={{ bottom: 6 }}
      >
        SHIFT+RMB / [ ] ORBIT · WHEEL ZOOM · C RESET
      </div>
    </div>
  );
}
