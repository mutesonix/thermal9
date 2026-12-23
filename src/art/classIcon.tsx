import { CLASS_STYLE, type SoldierClassId } from '../config/balance';

/**
 * Line-art class insignia (original glyphs, 24x24 grid, stroke only).
 * RECRUIT chevron · RIFLEMAN crossed rifle · MARKSMAN reticle · GUNNER ammo belt · BREACHER breach charge
 */
export function ClassIcon({
  cls,
  size = 16,
  color,
  className,
}: {
  cls: SoldierClassId;
  size?: number;
  color?: string;
  className?: string;
}) {
  const c = color ?? CLASS_STYLE[cls].accent;
  const common = { fill: 'none', stroke: c, strokeWidth: 1.6, strokeLinecap: 'square' as const, strokeLinejoin: 'miter' as const };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-label={cls}>
      {cls === 'RECRUIT' && (
        <g {...common}>
          <path d="M5 14 L12 9 L19 14" />
        </g>
      )}
      {cls === 'RIFLEMAN' && (
        <g {...common}>
          <path d="M3 15 H15 L17 13 H21" />
          <path d="M7 15 V18 H10 L11 15" />
          <path d="M13 15 V17" />
          <path d="M9 13 H13" />
          <rect x="2.2" y="12.2" width="2.2" height="4" strokeWidth={1.2} />
        </g>
      )}
      {cls === 'MARKSMAN' && (
        <g {...common}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 2.5 V8 M12 16 V21.5 M2.5 12 H8 M16 12 H21.5" />
          <circle cx="12" cy="12" r="0.9" fill={c} stroke="none" />
        </g>
      )}
      {cls === 'GUNNER' && (
        <g {...common}>
          <path d="M3 9 L21 9 M3 15 L21 15" />
          {[5, 9, 13, 17].map((x) => (
            <path key={x} d={`M${x} 9 L${x + 1.5} 15`} />
          ))}
          <path d="M19.5 11 V13" strokeWidth={2.2} />
        </g>
      )}
      {cls === 'ENGINEER' && (
        <g {...common}>
          <path d="M4 20 H20" />
          <path d="M7 20 L9 13 H15 L17 20" />
          <path d="M12 13 V9 H20" />
          <circle cx="12" cy="9" r="2.2" />
        </g>
      )}
      {cls === 'DEMO' && (
        <g {...common}>
          <ellipse cx="12" cy="15" rx="8" ry="3.6" />
          <path d="M8 13.6 V11.6 H16 V13.6" />
          <path d="M12 11.6 V6 L15 3.5" />
          <circle cx="15.6" cy="3.2" r="0.9" fill={c} stroke="none" />
        </g>
      )}
      {cls === 'MEDIC' && (
        <g {...common}>
          <path d="M9.5 6 H14.5 V9.5 H18 V14.5 H14.5 V18 H9.5 V14.5 H6 V9.5 H9.5 Z" />
          <path d="M3 7 V3 H7 M17 3 H21 V7 M21 17 V21 H17 M7 21 H3 V17" />
        </g>
      )}
      {cls === 'BREACHER' && (
        <g {...common}>
          <path d="M12 3 L20.5 12 L12 21 L3.5 12 Z" />
          <path d="M12 8 V14" />
          <circle cx="12" cy="16.6" r="0.8" fill={c} stroke="none" />
        </g>
      )}
    </svg>
  );
}

/** Small tag: insignia + short class code, tinted with the class accent */
export function ClassTag({ cls, label, size = 12 }: { cls: SoldierClassId; label: string; size?: number }) {
  const accent = CLASS_STYLE[cls].accent;
  return (
    <span className="inline-flex items-center gap-1" style={{ color: accent }}>
      <ClassIcon cls={cls} size={size} />
      <span>{label}</span>
    </span>
  );
}
