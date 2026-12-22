import type { ReactNode } from 'react';
import { setDepthOfField, useDepthOfField } from '../lens';
import { setFullscreen, setWindowSize, useDisplay } from '../display';

/**
 * Depth of field and fullscreen / windowed rows for both settings panels (front-end hub and in-game menu).
 * `cell` = the in-game menu's tp-cell grid rows; `row` = the hub settings modal's hairline rows (as VolumeSliders).
 */
export function DisplaySettings({ variant }: { variant: 'row' | 'cell' }) {
  const d = useDisplay();
  const dof = useDepthOfField();
  return (
    <>
      <Line variant={variant} label="Depth of field" th="ชัดตื้น · RENDER HIGH">
        <Chip on={dof} onClick={() => setDepthOfField(true)}>
          FILMIC
        </Chip>
        <Chip on={!dof} onClick={() => setDepthOfField(false)}>
          OFF
        </Chip>
      </Line>
      {d.supported && (
        <Line variant={variant} label="Display" th="หน้าจอ · F11">
          <Chip on={d.fullscreen} onClick={() => void setFullscreen(true)}>
            FULLSCREEN
          </Chip>
          <Chip on={!d.fullscreen} onClick={() => void setFullscreen(false)}>
            WINDOWED
          </Chip>
        </Line>
      )}
      {d.desktop && !d.fullscreen && (
        <Line variant={variant} label="Window" th="ขนาดหน้าต่าง">
          {d.presets.map((p) => (
            <Chip
              key={p.width}
              on={!d.maximized && d.size?.width === p.width && d.size.height === p.height}
              onClick={() => void setWindowSize(p)}
            >
              {p.width}×{p.height}
            </Chip>
          ))}
          <Chip on={d.maximized} onClick={() => void setWindowSize('max')}>
            MAX
          </Chip>
        </Line>
      )}
    </>
  );
}

function Line({ variant, label, th, children }: { variant: 'row' | 'cell'; label: string; th: string; children: ReactNode }) {
  return variant === 'cell' ? (
    <div className="tp-cell flex items-center gap-3 text-[12px] tracking-[0.12em]">
      <div className="w-28 shrink-0">
        <div>{label.toUpperCase()}</div>
        <div className="tp-label">{th}</div>
      </div>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  ) : (
    <div className="py-2.5 border-t flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-hair)' }}>
      <span className="tp-label shrink-0">
        {label} · {th}
      </span>
      <span className="flex flex-wrap justify-end gap-1">{children}</span>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button data-on={on} onClick={onClick} className="tp-chip">
      {children}
    </button>
  );
}
