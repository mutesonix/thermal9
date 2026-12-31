import { useEffect, useRef, useState, type RefObject } from 'react';
import type { GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';
import type { DroneRenderer } from '../../render/DroneRenderer';
import { Icon } from '../../art/uiIcons';
import { Roll, useReact } from '../motion';
import { HudBar, HudCell } from './bits';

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
}

const NIGHT_TH = { FOG: 'หมอกลง', RAIN: 'ฝนตก', JAMMED: 'กล้องถูกกวน', BLACKOUT: 'แบตกล้อง' } as const;

/**
 * Top strip of the battle tacpad, one row of readouts:
 *  where + which day · phase / infected left · night · FOB integrity · salvage, parts, magazines
 *  then the camera (WHOT/BHOT 1-2, zoom Z), speed, system popover and menu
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
  // กระสุนจำกัด: the team has only what it brought along
  const carried = snap.sideOp?.mags ?? null;
  const lowAmmo = carried !== null ? carried < 3 : snap.ammoStock < 6;

  const day = useReact<HTMLDivElement, number>(snap.wave, () => 'pop');
  const fob = useReact<HTMLDivElement, number>(snap.baseHp, (was, now) => (now < was ? 'hit' : now > was + 5 && 'good'));

  const camp = snap.campaign;
  const contacts = snap.sideOp ? snap.sideOp.hostiles : snap.hostilesRemaining;

  return (
    <header className="aaa-layer hud-panel hud-strip hud-strip-top z-30">
      {/* everything up to the camera scrolls sideways on a phone */}
      <div className="flex items-stretch flex-1 min-w-0 aaa-scroll-x">
        <div className="hud-cell max-w-[210px]">
          <div ref={day} className="hud-num origin-left">{camp ? `DAY ${camp.waveIndex}/${camp.waveCount}` : `DAY ${String(snap.wave).padStart(2, '0')}`}</div>
          <div className="hud-label truncate">{camp ? `${camp.name} · ${camp.kind === 'defend' ? 'ป้องกันเขต' : 'ยึดเขต'}` : 'ตั้งรับไม่สิ้นสุด'}</div>
        </div>

        {isCombat ? (
          <HudCell key="combat" className="tac-drop" label={snap.sideOp ? 'ผู้ติดเชื้อในภารกิจ' : 'ผู้ติดเชื้อเหลือ'} value={contacts} color="var(--signal-danger)" />
        ) : (
          <HudCell key="prep" className="tac-drop" label="เตรียมแนวรับ" value="PREP" color="var(--signal-amber)" />
        )}

        {snap.night !== 'CLEAR' && (
          <div key={snap.night} className="hud-cell tac-drop">
            {snap.night === 'BLACKOUT' ? (
              <div className="hud-num" style={{ color: snap.thermalBattery < 25 ? 'var(--signal-danger)' : 'var(--signal-amber)' }}>
                {Math.max(0, Math.round(snap.thermalBattery))}%
              </div>
            ) : (
              <Icon name={snap.night === 'JAMMED' ? 'signal' : 'cloud'} size={18} color="var(--signal-amber)" />
            )}
            <div className="hud-label">{NIGHT_TH[snap.night]}</div>
          </div>
        )}

        <div ref={fob} data-guide="hud-fob" className="hud-cell flex-1 !shrink min-w-[130px] max-w-[300px]">
          <div className="flex items-baseline justify-between gap-2">
            <span className="hud-label">FOB</span>
            <span className="tabular-nums text-[13px]" style={{ color: hpColor }}>
              <Roll value={Math.max(0, Math.ceil(snap.baseHp))} />
              <span style={{ color: 'var(--text-muted)' }}>/{snap.baseMaxHp}</span>
            </span>
          </div>
          <HudBar pct={hpPct} color={hpColor} height={6} ghost />
        </div>

        <HudCell guide="hud-salvage" label="SALVAGE" value={snap.scrap} color="var(--signal-amber)" title="ใช้ซื้อของ เรียกยิงสนับสนุน และเลื่อนยศ" />
        <HudCell label="PARTS" value={snap.parts} title="ชิ้นส่วนอัปเกรดปืน" />
        <HudCell
          label={(carried ?? snap.ammoStock) < 1 ? 'แม็กหมด' : carried !== null ? 'แม็กที่พกมา' : 'แม็กในคลัง'}
          value={carried !== null ? carried : `${Math.floor(snap.ammoStock)}/${snap.ammoCap}`}
          color={lowAmmo ? 'var(--signal-danger)' : undefined}
          title="แม็กสำรองในคลัง (ซื้อเพิ่มใน ARMORY → FOB)"
        />
      </div>

      {/* camera, speed, system */}
      <div ref={utilRef} className="relative flex items-stretch shrink-0 border-l" style={{ borderColor: 'var(--border-hair)' }}>
        {(['whot', 'bhot'] as const).map((m, idx) => (
          <button key={m} onClick={() => engine.setOptic(m)} className="hud-key" data-on={snap.optic === m} title={`โหมดกล้อง (${idx + 1})`}>
            {m.toUpperCase()}
          </button>
        ))}
        {(snap.optic === 'nvg' || snap.optic === 'cctv') && (
          <span className="hud-key" data-on="true" title={snap.optic === 'cctv' ? 'สัญญาณถูกกวน: วันนี้ใช้ได้แค่ CCTV' : 'แบตกล้องความร้อนหมด: ใช้ NVG'}>
            {snap.optic.toUpperCase()}
          </span>
        )}
        <button onClick={() => engine.toggleFov()} className="hud-key" data-on={snap.fovMode === 'NFOV'} title="ซูมกล้อง (Z)">
          {snap.fovMode}
        </button>
        <button onClick={() => engine.toggleGameSpeed()} className="hud-key" data-on={snap.gameSpeed === 2} title="ความเร็วเกม (Space)">
          {snap.gameSpeed}x
        </button>
        <button onClick={() => setUtilOpen((v) => !v)} className="hud-key" data-on={utilOpen} title="ระบบ กล้อง และคู่มือ" aria-label="ระบบ กล้อง และคู่มือ" aria-expanded={utilOpen}>
          <Icon name="mod" size={16} />
        </button>
        <button onClick={onOpenMenu} className="hud-key" style={{ color: 'var(--text-main)' }} title="เมนู / เซฟ (Esc)">
          MENU
        </button>

        {/* Floating System & Camera Popover */}
        {utilOpen && (
          <div className="hud-panel tac-drop absolute right-[-1px] top-full w-[250px] p-2.5 z-50 flex flex-col gap-2 text-[11px] font-mono-tech shadow-2xl">
            <div className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: 'var(--border-hair)' }}>
              <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                ระบบและกล้อง
              </span>
              <span className="text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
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
              <div className="text-[10.5px] tracking-[0.12em] mb-1" style={{ color: 'var(--text-muted)' }}>
                หมุนกล้องโดรน ([ / ] / C)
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
