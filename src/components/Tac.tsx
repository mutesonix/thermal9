import { useEffect, useRef, type ReactNode } from 'react';
import { Count, GlideMark, Roll } from './motion';
import { Icon, type IconName } from '../art/uiIcons';

/**
 * The tacpad kit: every submenu is the same device as the FOB tacpad and the spec-ops board.
 *
 *   ┌ TacBar: back · title // TACPAD · readouts ┐
 *   ├ TacRail ┬ page                            ┤
 *   └ TacFoot: one amber button (what happens next)
 *
 * Reading rules (Tawan, 2026-12-22/23): picture first, Thai label, one short line; no text under 11px.
 */
export const AMBER = 'var(--signal-amber)';
export const OK = 'var(--signal-ok)';
export const RED = 'var(--signal-danger)';
export const HAIR = { borderColor: 'var(--border-hair)' } as const;
export const pad = (n: number, w = 2) => String(Math.max(0, Math.floor(n))).padStart(w, '0');

/** The device frame. `size="full"` fills the screen, the others are a smaller pad over the dimmed feed. */
export function TacFrame({
  size = 'full',
  z = 60,
  label,
  tone,
  onDismiss,
  guide,
  children,
}: {
  size?: 'full' | 'lg' | 'md' | 'sm';
  z?: number;
  label: string;
  /** frame colour for alarms (FOB lost) */
  tone?: string;
  /** click outside a smaller pad */
  onDismiss?: () => void;
  /** name the button guide (Guide.tsx) finds this screen by */
  guide?: string;
  children: ReactNode;
}) {
  const box = { full: 'flex-1 self-stretch', lg: 'w-full max-w-[1120px] max-h-full', md: 'w-full max-w-[760px] max-h-full', sm: 'w-full max-w-[520px] max-h-full' }[size];
  return (
    <div
      // a full screen covers what is behind it at once (then the frame powers on); a small pad fades in over the feed
      className={`fixed inset-0 p-2 sm:p-4 short:p-1 ${size === 'full' ? '' : 'tp-fade'} flex items-center justify-center select-none`}
      style={{ zIndex: z, background: size === 'full' ? 'rgba(3,3,3,0.93)' : 'rgba(3,3,3,0.8)', fontFamily: 'var(--font-ui)' }}
      role="dialog"
      data-guide={guide}
      aria-modal="true"
      aria-label={label}
      onClick={onDismiss ? (e) => e.target === e.currentTarget && onDismiss() : undefined}
    >
      <div className={`tp-frame tac-boot relative min-w-0 flex flex-col border ${box}`} style={{ borderColor: tone ?? 'var(--border-strong)', background: 'rgba(6,7,7,0.96)', marginLeft: 'env(safe-area-inset-left)', marginRight: 'env(safe-area-inset-right)' }}>
        {children}
      </div>
    </div>
  );
}

export function TacBar({
  back,
  onBack,
  title,
  sub,
  color,
  children,
}: {
  back?: string;
  onBack?: () => void;
  title: string;
  sub?: ReactNode;
  color?: string;
  children?: ReactNode;
}) {
  return (
    <header className="shrink-0 flex items-center gap-3 px-3 sm:px-4 min-h-[46px] short:min-h-[38px] border-b" style={HAIR}>
      {onBack && (
        <button type="button" data-guide="back" data-feel="back" onClick={onBack} className="shrink-0 flex items-center gap-1.5 tp-chip !px-2.5 !py-1.5 !text-[12px] !tracking-normal" title={`${back ?? 'กลับ'} (ESC)`}>
          <Icon name="back" size={12} /> {back ?? 'กลับ'}
        </button>
      )}
      <div className="min-w-0 leading-tight py-1.5 short:py-0.5">
        <div className="text-[12px] tracking-[0.14em] uppercase truncate" style={color ? { color } : undefined}>
          {title} <span className="hidden sm:inline" style={{ color: 'var(--text-dim)' }}>// TACPAD</span>
        </div>
        {sub && (
          <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
            {sub}
          </div>
        )}
      </div>
      <div className="flex-1" />
      {children}
    </header>
  );
}

/** a figure in the status bar: icon, number, unit */
export function TacRes({ icon, value, label, amber }: { icon: IconName; value: ReactNode; label: string; amber?: boolean }) {
  return (
    <span className="shrink-0 flex items-center gap-1.5" title={label} aria-label={`${label} ${value}`}>
      <Icon name={icon} size={16} color={amber ? AMBER : 'var(--text-muted)'} />
      <span className="tp-num text-[20px]" style={amber ? { color: AMBER } : undefined}>
        <Roll value={value} delta />
      </span>
      <span className="hidden md:inline text-[11px]" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
    </span>
  );
}

export interface RailItem<T extends string> {
  id: T;
  icon: IconName;
  th: string;
  en?: string;
  /** small figure in the corner */
  badge?: ReactNode;
  /** badge colour; default muted */
  alert?: boolean;
  disabled?: boolean;
}

/** pictogram rail: down the left on a PC, a swipe row on a phone */
export function TacRail<T extends string>({ items, value, onPick, label, wide }: { items: RailItem<T>[]; value: T; onPick: (id: T) => void; label: string; wide?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  // the row scrolls on a phone: keep the picked one in sight
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <nav ref={nav} className={`shrink-0 flex lg:flex-col short:flex-col overflow-x-auto lg:overflow-x-hidden short:overflow-x-hidden lg:overflow-y-auto short:overflow-y-auto aaa-scroll border-b lg:border-b-0 short:border-b-0 lg:border-r short:border-r ${wide ? 'lg:w-[216px] short:w-[168px]' : 'lg:w-[112px] short:w-[88px]'}`} style={HAIR} aria-label={label}>
      {items.map((s, i) => {
        const on = s.id === value;
        return (
          <button
            key={s.id}
            type="button"
            data-guide={`rail-${s.id}`}
            disabled={s.disabled}
            onClick={() => onPick(s.id)}
            aria-current={on || undefined}
            className={`relative isolate shrink-0 tp-reveal hover:bg-white/[0.04] disabled:opacity-35 disabled:hover:bg-transparent border-r lg:border-r-0 short:border-r-0 lg:border-b short:border-b ${
              wide ? 'flex items-center gap-3 px-3.5 py-2.5 short:px-2.5 short:gap-2 text-left min-w-[150px] lg:min-w-0 short:min-w-0' : 'flex flex-col items-center gap-1.5 px-2 py-2.5 lg:py-3.5 short:px-1 short:py-1.5 short:gap-0.5 text-center w-[92px] lg:w-full short:w-full'
            }`}
            style={{
              ['--i' as string]: i,
              ...HAIR,
              color: on ? AMBER : 'var(--text-main)',
            }}
          >
            {on && <GlideMark />}
            <Icon name={s.icon} size={wide ? 20 : 25} strokeWidth={1.35} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] leading-tight">{s.th}</span>
              {s.en && (
                <span className="block short:hidden text-[11px] leading-tight mt-0.5 truncate" style={{ color: 'var(--text-dim)' }}>
                  {s.en}
                </span>
              )}
            </span>
            {s.badge !== undefined && (
              <span
                className={`${wide ? 'shrink-0' : 'absolute right-1.5 top-1.5'} min-w-[17px] h-[17px] px-1 text-[11px] leading-[17px] text-center tabular-nums`}
                style={s.alert ? { background: AMBER, color: '#090909' } : { color: 'var(--text-muted)' }}
              >
                {s.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/** page heading inside a pane */
export function TacHead({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 mb-3 short:mb-2">
      <div className="min-w-0">
        {/* keyed: the heading wipes in again when the page changes */}
        <div key={title} className="tp-display tac-wipe text-[26px] short:text-[19px] !leading-[1.15]">
          {title}
        </div>
        {note && (
          <div className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {note}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

/** a labelled block in a side column, hairline under it */
export function TacBlock({ title, right, color, children }: { title?: ReactNode; right?: ReactNode; color?: string; children: ReactNode }) {
  return (
    <section className="px-4 py-3 border-b last:border-b-0" style={HAIR}>
      {title && (
        <div className="flex items-baseline justify-between gap-2 text-[13px] mb-2" style={{ color: color ?? 'var(--text-main)' }}>
          <span>{title}</span>
          {right !== undefined && (
            <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {right}
            </span>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** boxed icon + a big value + what it is */
export function TacTile({ icon, big, label, color }: { icon: IconName; big: ReactNode; label: ReactNode; color?: string }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <span className="shrink-0 w-[38px] h-[38px] flex items-center justify-center border" style={{ color: color ?? 'var(--text-main)', borderColor: 'var(--border-strong)' }}>
        <Icon name={icon} size={21} strokeWidth={1.4} />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-[18px] tabular-nums" style={color ? { color } : undefined}>
          <Count value={big} />
        </span>
        <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>
          {label}
        </span>
      </span>
    </div>
  );
}

/** a bar with its name and figure; `to` draws the change against the current value (green better, red worse) */
export function TacStat({ icon, label, value, pct, from, better }: { icon?: IconName; label: string; value: ReactNode; pct: number; from?: number; better?: boolean }) {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  const a = clamp(from ?? pct);
  const b = clamp(pct);
  const col = better === undefined ? undefined : better ? OK : RED;
  return (
    <div className="grid grid-cols-[92px_minmax(0,1fr)_58px] items-center gap-2 text-[12.5px]">
      <span className="flex items-center gap-1.5 min-w-0" style={{ color: 'var(--text-muted)' }}>
        {icon && <Icon name={icon} size={14} />}
        <span className="truncate">{label}</span>
      </span>
      <span className="relative block h-[5px]" style={{ background: 'rgba(255,255,255,0.1)' }}>
        <span className="tac-slide tac-grow absolute inset-y-0 left-0" style={{ width: `${Math.min(a, b)}%`, background: 'var(--text-main)' }} />
        {col && <span className="tac-slide absolute inset-y-0" style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%`, background: col }} />}
      </span>
      <span className="text-right tabular-nums" style={col ? { color: col } : undefined}>
        {value}
      </span>
    </div>
  );
}

/** the one thing to press on a page */
export function TacGo({ icon, children, onClick, disabled, guide, className = '' }: { guide?: string; icon?: IconName; children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button type="button" data-guide={guide} onClick={onClick} disabled={disabled} className={`aaa-btn-amber tac-go min-h-[48px] px-6 py-2 inline-flex items-center justify-center gap-2.5 text-[15px] tracking-[0.03em] ${className}`}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  );
}

/** second choice beside TacGo */
export function TacAlt({ icon, children, onClick, disabled, color, className = '' }: { icon?: IconName; children: ReactNode; onClick?: () => void; disabled?: boolean; color?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`aaa-btn min-h-[36px] px-3.5 py-1.5 inline-flex items-center justify-center gap-2 text-[13px] ${className}`}
      style={color ? { color, borderColor: color } : { borderColor: 'var(--border-strong)' }}
    >
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

/** a purchase: what you get, then the price with its currency icon; `quiet` = outlined, for a wall of cards */
export function TacBuy({ get, price, unit, onClick, disabled, why, quiet, className = '' }: { quiet?: boolean; get: ReactNode; price?: number; unit?: IconName; onClick: () => void; disabled?: boolean; why?: string | null; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={why ?? undefined}
      data-feel="buy"
      className={`${disabled || quiet ? 'aaa-btn' : 'aaa-btn-amber'} min-h-[36px] px-3 py-1.5 inline-flex items-center justify-center gap-2 text-[13px] ${className}`}
      style={quiet && !disabled ? { color: AMBER, borderColor: 'var(--signal-amber-border)' } : undefined}
    >
      {why ?? get}
      {!why && price !== undefined && unit && (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Icon name={unit} size={13} /> {price}
        </span>
      )}
    </button>
  );
}

/** pick one of a few (filters, on/off) */
export function TacPick<T extends string>({ items, value, onPick, label }: { items: { id: T; label: ReactNode; icon?: IconName }[]; value: T; onPick: (id: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap" role="group" aria-label={label}>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(it.id)}
            className="min-h-[32px] px-2.5 -ml-px -mt-px first:ml-0 border inline-flex items-center gap-1.5 text-[12px] hover:bg-white/[0.05]"
            style={{ borderColor: on ? AMBER : 'var(--border-hair)', color: on ? AMBER : 'var(--text-muted)', position: 'relative', isolation: 'isolate', zIndex: on ? 1 : 0 }}
          >
            {on && <GlideMark bar="none" />}
            {it.icon && <Icon name={it.icon} size={15} />}
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

export function TacEmpty({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className="py-10 px-4 flex flex-col items-center gap-3 text-center text-[13px] border border-dashed" style={{ ...HAIR, color: 'var(--text-muted)' }}>
      <Icon name={icon} size={34} strokeWidth={1.1} color="var(--text-dim)" />
      <div>{children}</div>
    </div>
  );
}

/** ESC closes this screen only, not the menu or armory it was opened from */
export function useEsc(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose, active]);
}
