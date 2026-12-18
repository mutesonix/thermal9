import { useEffect, useRef, useState, type RefObject } from 'react';
import type { GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';
import type { DroneRenderer } from '../../render/DroneRenderer';

interface TopTelemetryBarProps {
  snap: UISnapshot;
  engine: GameEngine;
  rendererRef: RefObject<DroneRenderer | null>;
  showDebug: boolean;
  onToggleDebug: () => void;
  devAllowed: boolean;
  showDev: boolean;
  onToggleDev: () => void;
  onOpenIntel: () => void;
  onOpenTutorial: () => void;
  onOpenMenu: () => void;
  compact: boolean;
}

/**
 * Floating Top C2 Telemetry Bar:
 *  Left   : Wave numeral + phase chip + night/weather hazard indicator
 *  Center : FOB Perimeter integrity bar + Salvage / Parts / Ammo Mags
 *  Right  : Optic selector WHOT/BHOT (1-2) + Zoom (Z) + Speed (1x/2x) + Utility Popover + Menu
 */
export function TopTelemetryBar({
  snap,
  engine,
  rendererRef,
  showDebug,
  onToggleDebug,
  devAllowed,
  showDev,
  onToggleDev,
  onOpenIntel,
  onOpenTutorial,
  onOpenMenu,
  compact,
}: TopTelemetryBarProps) {
  const [utilOpen, setUtilOpen] = useState(false);
  const utilRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!utilOpen) return;
    const onDown = (e: PointerEvent) => {
      if (utilRef.current && !utilRef.current.contains(e.target as Node)) {
        setUtilOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUtilOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [utilOpen]);

  const hpPct = Math.max(0, Math.min(100, (snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100));
  const hpColor =
    hpPct <= 30 ? 'var(--signal-danger)' : hpPct <= 60 ? 'var(--signal-amber)' : 'var(--text-main)';
  const isCombat = snap.phase === 'COMBAT';
  const lowAmmo = snap.ammoStock < 6;

  return (
    <header
      className="aaa-layer aaa-dock-top pointer-events-none absolute top-2 left-2 right-2 z-30 flex items-start justify-between gap-2"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* ── Left Cluster: Wave & Mission State ──────────────────────────── */}
      <div className="pointer-events-auto aaa-dock px-2.5 py-1.5 flex items-center gap-2.5 shrink-0">
        <div className="flex items-baseline gap-2 font-mono-tech">
          <span className="text-[9px] tracking-[0.14em] truncate max-w-[140px]" style={{ color: 'var(--text-muted)' }}>
            {snap.campaign
              ? `${snap.campaign.name.toUpperCase()} · ${snap.campaign.kind === 'defend' ? 'DEFEND' : 'RECLAIM'}`
              : 'WAVE'}
          </span>
          <span className="text-[18px] leading-none font-semibold" style={{ color: 'var(--text-main)' }}>
            {snap.campaign ? `${snap.campaign.waveIndex}/${snap.campaign.waveCount}` : String(snap.wave).padStart(2, '0')}
          </span>
        </div>

        <span
          className="px-1.5 py-0.5 text-[10px] font-mono-tech font-semibold tracking-[0.12em] border"
          style={{
            borderColor: isCombat ? 'var(--signal-danger)' : 'var(--signal-amber-border)',
            background: isCombat ? 'var(--signal-danger-bg)' : 'var(--signal-amber-bg)',
            color: isCombat ? 'var(--signal-danger)' : 'var(--signal-amber)',
          }}
        >
          {isCombat
            ? snap.sideOp
              ? `SIDE OP · ${snap.sideOp.hostiles}`
              : `COMBAT · ${snap.hostilesRemaining}`
            : 'PREP'}
        </span>

        {snap.night !== 'CLEAR' && (
          <div
            className="hidden sm:flex items-center gap-1.5 pl-2 border-l text-[10px] font-mono-tech"
            style={{ borderColor: 'var(--border-hair)', color: 'var(--signal-amber)' }}
          >
            <span className="font-semibold">
              {snap.night === 'FOG' ? 'FOG' : snap.night === 'RAIN' ? 'RAIN' : snap.night === 'JAMMED' ? 'JAM' : 'BATT'}
            </span>
            {snap.night === 'BLACKOUT' && (
              <div className="flex items-center gap-1">
                <div className="w-10 h-1.5 bg-black border" style={{ borderColor: 'var(--border-strong)' }}>
                  <div
                    className="h-full transition-[width] duration-300"
                    style={{
                      width: `${Math.round(snap.thermalBattery)}%`,
                      background: snap.thermalBattery < 25 ? 'var(--signal-danger)' : 'var(--signal-amber)',
                    }}
                  />
                </div>
                <span>{snap.thermalBattery <= 0 ? '0%' : `${Math.round(snap.thermalBattery)}%`}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Center Cluster: FOB Integrity & Logistics ───────────────────── */}
      <div className="pointer-events-auto aaa-dock px-2 lg:px-2.5 py-1.5 flex items-center gap-2 lg:gap-3 aaa-scroll-x min-w-0">
        <div className="min-w-[78px] sm:min-w-[110px] lg:min-w-[148px]">
          <div className="flex justify-between items-baseline text-[9.5px] font-mono-tech mb-0.5">
            <span style={{ color: 'var(--text-muted)' }}>FOB</span>
            <span className="font-semibold" style={{ color: hpColor }}>
              {Math.max(0, Math.ceil(snap.baseHp))}/{snap.baseMaxHp}
            </span>
          </div>
          <div className="w-full h-1.5 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
            <div className="h-full transition-all duration-150" style={{ width: `${hpPct}%`, backgroundColor: hpColor }} />
          </div>
        </div>

        <div className="h-5 w-px shrink-0" style={{ background: 'var(--border-hair)' }} />

        <div className="flex items-center gap-3 font-mono-tech shrink-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[9px] tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
              SALV
            </span>
            <span className="text-[14px] leading-none font-semibold" style={{ color: 'var(--signal-amber)' }}>
              {snap.scrap}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[9px] tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
              PARTS
            </span>
            <span className="text-[14px] leading-none font-semibold">{snap.parts}</span>
          </div>
          <div
            className="hidden lg:flex items-baseline gap-1.5 pl-2 border-l"
            style={{ borderColor: 'var(--border-hair)' }}
            title="แม็กสำรองในคลัง (ซื้อเพิ่มใน ARMORY → FOB)"
          >
            <span className="text-[9px] tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
              MAGS
            </span>
            <span
              className="text-[13px] leading-none font-semibold"
              style={{ color: lowAmmo ? 'var(--signal-danger)' : 'var(--text-main)' }}
            >
              {Math.floor(snap.ammoStock)}/{snap.ammoCap}
              {snap.ammoStock < 1 && ' DRY'}
            </span>
          </div>
        </div>
      </div>

      {/* ── Right Cluster: Sensor Optics, Speed, Utility Popover & Menu ─── */}
      <div ref={utilRef} className="pointer-events-auto relative flex items-center gap-1.5 shrink-0">
        <div className="aaa-dock p-1 flex items-center gap-0.5 text-[10.5px] font-mono-tech">
          {(['whot', 'bhot'] as const).map((m, idx) => {
            const active = snap.optic === m;
            return (
              <button
                key={m}
                onClick={() => engine.setOptic(m)}
                className={`px-1.5 lg:px-2 py-1 whitespace-nowrap items-center gap-1 ${
                  active ? 'aaa-btn-amber' : 'aaa-btn'
                } flex`}
                title={`Sensor Mode (${idx + 1})`}
              >
                <span>{m.toUpperCase()}</span>
              </button>
            );
          })}
          {(snap.optic === 'nvg' || snap.optic === 'cctv') && (
            <span
              className="px-1.5 lg:px-2 py-1 whitespace-nowrap aaa-btn-armed flex items-center"
              title={snap.optic === 'cctv' ? 'Sensor jammed: CCTV forced this wave' : 'Thermal core depleted: NVG forced this wave'}
            >
              {snap.optic.toUpperCase()} · FORCED
            </span>
          )}

          <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border-hair)' }} />

          <button
            onClick={() => engine.toggleFov()}
            className={`px-2 py-1 whitespace-nowrap ${snap.fovMode === 'NFOV' ? 'aaa-btn-armed' : 'aaa-btn'}`}
            title="Optical Zoom (Z)"
          >
            {snap.fovMode}
          </button>

          <button
            onClick={() => engine.toggleGameSpeed()}
            className={`px-2 py-1 whitespace-nowrap font-semibold ${snap.gameSpeed === 2 ? 'aaa-btn-amber' : 'aaa-btn'}`}
            title="Simulation Speed (Space)"
          >
            {snap.gameSpeed}x
          </button>
        </div>

        {/* Utility Popover Trigger + Menu */}
        <div className="aaa-dock p-1 flex items-center gap-0.5 text-[10.5px] font-mono-tech">
          <button
            onClick={() => setUtilOpen((v) => !v)}
            className={`px-2 py-1 whitespace-nowrap ${utilOpen ? 'aaa-btn-armed' : 'aaa-btn'}`}
            title="System, Camera & Reference"
            aria-expanded={utilOpen}
          >
            ⚙ {!compact && <span className="hidden xl:inline">SYS</span>}
          </button>
          <button onClick={onOpenMenu} className="aaa-btn px-2 py-1 whitespace-nowrap font-semibold" title="Menu / Save (Esc)">
            MENU
          </button>
        </div>

        {/* Floating System & Camera Popover */}
        {utilOpen && (
          <div className="aaa-dock-strong absolute right-0 top-[calc(100%+6px)] w-[236px] p-2.5 z-50 flex flex-col gap-2 text-[11px] font-mono-tech shadow-2xl">
            <div className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: 'var(--border-hair)' }}>
              <span className="text-[10px] tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
                SYSTEM &amp; GIMBAL
              </span>
              <span className="text-[9.5px]" style={{ color: 'var(--text-dim)' }}>
                {snap.mgrs}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button onClick={() => engine.toggleMute()} className="aaa-btn px-2 py-1.5 text-left flex justify-between">
                <span>SFX</span>
                <strong style={{ color: snap.muted ? 'var(--signal-danger)' : 'var(--signal-ok)' }}>
                  {snap.muted ? 'OFF' : 'ON'}
                </strong>
              </button>
              <button onClick={() => engine.toggleQuality()} className="aaa-btn px-2 py-1.5 text-left flex justify-between">
                <span>QUAL</span>
                <strong>{snap.quality}</strong>
              </button>
            </div>

            <div>
              <div className="text-[9.5px] tracking-[0.12em] mb-1" style={{ color: 'var(--text-muted)' }}>
                DRONE GIMBAL ([ / ] / C)
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button onClick={() => rendererRef.current?.nudgeOrbit(-10)} className="aaa-btn py-1">
                  ◀ ROT
                </button>
                <button onClick={() => rendererRef.current?.nudgeOrbit(10)} className="aaa-btn py-1">
                  ROT ▶
                </button>
                <button onClick={() => rendererRef.current?.resetCamera()} className="aaa-btn py-1">
                  RESET
                </button>
              </div>
            </div>

            <div className="border-t pt-2 flex flex-col gap-1" style={{ borderColor: 'var(--border-hair)' }}>
              <button
                onClick={() => {
                  setUtilOpen(false);
                  onOpenIntel();
                }}
                className="aaa-btn px-2 py-1.5 text-left flex justify-between"
              >
                <span>INFECTED INDEX</span>
                <span style={{ color: 'var(--text-muted)' }}>ข้อมูลซอมบี้</span>
              </button>
              <button
                onClick={() => {
                  setUtilOpen(false);
                  onOpenTutorial();
                }}
                className="aaa-btn px-2 py-1.5 text-left flex justify-between"
              >
                <span>FIELD MANUAL</span>
                <span style={{ color: 'var(--text-muted)' }}>?</span>
              </button>
              <button
                onClick={() => {
                  setUtilOpen(false);
                  onToggleDebug();
                }}
                className={`px-2 py-1.5 text-left flex justify-between ${showDebug ? 'aaa-btn-armed' : 'aaa-btn'}`}
              >
                <span>BALANCE TELEMETRY</span>
                <span className="aaa-keycap">F3</span>
              </button>
              {devAllowed && (
                <button
                  onClick={() => {
                    setUtilOpen(false);
                    onToggleDev();
                  }}
                  className={`px-2 py-1.5 text-left flex justify-between ${showDev ? 'aaa-btn-armed' : 'aaa-btn'}`}
                >
                  <span>ADMIN DEV TOOLS</span>
                  <span className="aaa-keycap">F9</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
