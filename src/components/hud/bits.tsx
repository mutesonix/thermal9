import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '../../art/uiIcons';
import { Roll } from '../motion';
import { TONE_COLOR, type StatusEffect } from './soldierStatus';

/** Shared pieces of the battle HUD, in the FOB tacpad's language (hairline cells, amber icon heads, thin numerals) */

export function HudHead({ icon, title, right, children }: { icon: IconName; title: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <div className="hud-head">
      <span className="flex items-center gap-2 min-w-0">
        <Icon name={icon} size={14} color="var(--signal-amber)" />
        <span className="truncate">{title}</span>
      </span>
      {right !== undefined && <span className="hud-mono shrink-0">{right}</span>}
      {children}
    </div>
  );
}

/** Tacpad readout: a big thin figure over a small label */
export function HudCell({ label, value, color, title, guide, className = '' }: { guide?: string; label: string; value: ReactNode; color?: string; title?: string; className?: string }) {
  return (
    <div className={`hud-cell ${className}`} title={title} data-guide={guide}>
      <div className="hud-num" style={color ? { color } : undefined}>
        <Roll value={value} />
      </div>
      <div className="hud-label">{label}</div>
    </div>
  );
}

export function HudBar({ pct, color = 'var(--text-main)', height = 5, style, ghost }: { /** what was just lost stays lit for a moment (health): red, or this colour */ ghost?: boolean | string; pct: number; color?: string; height?: number; style?: CSSProperties }) {
  const width = `${Math.max(0, Math.min(100, pct))}%`;
  return (
    <div className="hud-bar" style={{ height, ...style }}>
      {ghost && <b style={{ width, background: typeof ghost === 'string' ? ghost : undefined }} />}
      <i style={{ width, background: color }} />
    </div>
  );
}

/** Buff / debuff on a card: icon, short name, seconds left (or its figure) */
export function EffectChip({ fx }: { fx: StatusEffect }) {
  const c = TONE_COLOR[fx.tone];
  return (
    <span className="hud-chip tac-lock" style={{ color: c }} title={`${fx.label} · ${fx.detail}`}>
      <Icon name={fx.icon} size={11} strokeWidth={2} />
      <span>{fx.label}</span>
      {(fx.left !== undefined || fx.value) && <b>{fx.left !== undefined ? `${Math.ceil(fx.left)}s` : fx.value}</b>}
      {fx.left !== undefined && fx.total && <i style={{ width: `${Math.min(100, (fx.left / fx.total) * 100)}%` }} />}
    </span>
  );
}

/** The same effect spelled out in the dossier */
export function EffectRow({ fx }: { fx: StatusEffect }) {
  const c = TONE_COLOR[fx.tone];
  return (
    <div className="hud-effect tac-right" style={{ boxShadow: `inset 2px 0 0 ${c}` }}>
      <Icon name={fx.icon} size={16} color={c} />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2">
          <span className="text-[12.5px]" style={{ fontWeight: 500 }}>
            {fx.label}
          </span>
          {fx.left !== undefined && (
            <span className="hud-mono" style={{ color: c }}>
              {fx.left.toFixed(1)}s
            </span>
          )}
        </div>
        <div className="text-[11px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>
          {fx.detail}
        </div>
        {fx.left !== undefined && fx.total && <HudBar pct={(fx.left / fx.total) * 100} color={c} height={2} style={{ marginTop: 3 }} />}
      </div>
    </div>
  );
}
