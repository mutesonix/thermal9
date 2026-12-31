import { Icon, type IconName } from '../art/uiIcons';

/** One upgrade in a list beside the FOB hologram: level, what the next one gives, buy button. The picked row says more. */
export function FobUpgradeRow({
  icon,
  name,
  th,
  level,
  max,
  now,
  next,
  price,
  unit,
  block,
  adds,
  on,
  onPick,
  onBuy,
}: {
  icon: IconName;
  name: string;
  th: string;
  level: number;
  /** null = no last level */
  max: number | null;
  /** what the current level gives; null = nothing yet */
  now: string | null;
  next: string | null;
  price: number | null;
  unit: IconName | '★';
  /** why it can't be bought (shown on the button) */
  block: string | null;
  /** the next level puts something new on the field */
  adds: boolean;
  on: boolean;
  onPick: () => void;
  onBuy: () => void;
}) {
  const pips = max ?? Math.max(7, level + 1);
  return (
    <div
      className="tp-item tp-reveal flex items-stretch"
      data-on={on || undefined}
      style={{ borderColor: on ? 'var(--signal-amber)' : undefined, background: on ? 'rgba(232,163,61,0.06)' : 'rgba(8,8,8,0.92)' }}
    >
      <button type="button" onClick={onPick} className="min-w-0 flex-1 text-left px-3 py-2.5 flex gap-3" aria-pressed={on}>
        <Icon name={icon} size={20} strokeWidth={1.4} color={on ? 'var(--signal-amber)' : level ? 'var(--text-main)' : 'var(--text-muted)'} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-[13.5px] leading-tight truncate" style={{ fontWeight: 500 }}>
              {th}
            </span>
            <span className="tp-num text-[17px] shrink-0">
              {level}
              {max !== null && <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>/{max}</span>}
            </span>
          </span>
          {on && <span className="tp-label block mt-0.5 truncate">{name}</span>}
          <span className="flex gap-[3px] mt-1.5" aria-hidden>
            {Array.from({ length: pips }, (_, i) => (
              <i
                // keyed by lit / unlit, so a pip that was just bought fills in
                key={`${i}${i < level ? '+' : ''}`}
                className={`h-[3px] flex-1 ${i < level ? 'tac-pip' : ''}`}
                style={{ background: i < level ? '#e9ebe9' : i === level && next !== null && on ? 'var(--signal-amber)' : 'rgba(255,255,255,0.14)' }}
              />
            ))}
          </span>
          <span className="block text-[11.5px] mt-1.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
            {(on || next === null) && now}
            {next !== null && (
              <>
                {now && (on ? ' → ' : '→ ')}
                <span style={{ color: 'var(--signal-amber)' }}>{next}</span>
              </>
            )}
          </span>
          {adds && on && (
            <span className="block text-[11px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
              ส่วนสีเหลืองในภาพคือของที่จะขึ้นในสนาม
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        data-feel="buy"
        onClick={() => {
          onPick();
          onBuy();
        }}
        disabled={next === null || !!block}
        title={block ?? undefined}
        className={`shrink-0 w-[92px] border-l flex flex-col items-center justify-center gap-0.5 px-1 text-center disabled:cursor-not-allowed ${next !== null && !block ? 'hover:bg-white/10' : ''}`}
        style={{ borderColor: 'var(--border-hair)', color: next === null ? 'var(--text-dim)' : block ? 'var(--text-muted)' : 'var(--signal-amber)' }}
      >
        {next === null ? (
          <span className="tp-label">เต็มแล้ว</span>
        ) : (
          <>
            <span className="tp-num text-[20px] inline-flex items-center gap-1">
              {unit === '★' ? <span className="text-[13px]">★</span> : <Icon name={unit} size={12} />} {price}
            </span>
            <span className="text-[10.5px] leading-tight">{block ?? 'อัปเกรด'}</span>
          </>
        )}
      </button>
    </div>
  );
}
