import { useState } from 'react';
import { SoundEngine, type VolumeChannel, type VolumeSettings } from '../game/audio';

const CHANNELS: { id: VolumeChannel; label: string; th: string }[] = [
  { id: 'master', label: 'Master', th: 'เสียงรวม' },
  { id: 'sfx', label: 'SFX', th: 'เสียงปืน · เอฟเฟกต์' },
  { id: 'music', label: 'Soundtrack', th: 'เพลงประกอบ' },
];

/**
 * Master / SFX / Soundtrack volume sliders for both settings panels (front-end hub and in-game menu).
 * Values live in SoundEngine (saved in localStorage), so the two panels always agree.
 * `cell` = the in-game menu's tp-cell grid rows; `row` = the hub settings modal's hairline rows.
 */
export function VolumeSliders({ variant }: { variant: 'row' | 'cell' }) {
  const [vol, setVol] = useState<VolumeSettings>(() => SoundEngine.getVolumes());
  const set = (ch: VolumeChannel, v: number) => {
    SoundEngine.init(); // the slider drag is a user gesture: unlock audio so the change is heard
    SoundEngine.setVolume(ch, v);
    setVol(SoundEngine.getVolumes());
  };
  return (
    <>
      {CHANNELS.map((c) => {
        const pct = Math.round(vol[c.id] * 100);
        const slider = (
          <span className="flex items-center gap-2.5 flex-1 min-w-0 justify-end">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              aria-label={`${c.label} volume`}
              className="tp-range w-[160px] sm:w-[200px] shrink-0"
              onChange={(e) => set(c.id, Number(e.target.value) / 100)}
              onPointerUp={() => c.id === 'sfx' && SoundEngine.previewSfx()}
              onKeyUp={() => c.id === 'sfx' && SoundEngine.previewSfx()}
            />
            <span className="tp-num text-[11px] w-8 text-right tabular-nums" style={{ color: pct ? 'var(--text-main)' : 'var(--text-dim)' }}>
              {pct}
            </span>
          </span>
        );
        return variant === 'cell' ? (
          <div key={c.id} className="tp-cell flex items-center gap-3 text-[12px] tracking-[0.12em]">
            <div className="w-28 shrink-0">
              <div>{c.label.toUpperCase()}</div>
              <div className="tp-label">{c.th}</div>
            </div>
            {slider}
          </div>
        ) : (
          <div key={c.id} className="py-2.5 border-t flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-hair)' }}>
            <span className="tp-label shrink-0">
              {c.label} · {c.th}
            </span>
            {slider}
          </div>
        );
      })}
    </>
  );
}
