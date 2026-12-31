import type { AttachmentSlot, WeaponCategory } from '../config/balance';

/**
 * UI icon set: original line-art glyphs on a 24×24 grid, stroke only, square caps (matches ClassIcon).
 * Used on every Armory heading, tab, sub-tab, stat and slot so the screens read without the text.
 */
export type IconName =
  | 'squad'
  | 'soldier'
  | 'shop'
  | 'fob'
  | 'gun'
  | 'mods'
  | 'storage'
  | 'salvage'
  | 'parts'
  | 'wave'
  | 'hit'
  | 'pen'
  | 'range'
  | 'dmg'
  | 'mod'
  | 'xp'
  | 'hp'
  | 'kills'
  | 'perk'
  | 'recruit'
  | 'dismantle'
  | 'unequip'
  | 'close'
  | 'logistics'
  | 'specialist'
  | 'grenade'
  | 'doctrine'
  | 'codex'
  | 'lock'
  | 'all'
  | 'mail'
  | 'map'
  | 'signal'
  | 'task'
  | 'back'
  | 'swap'
  | 'acid'
  | 'flame'
  | 'rapid'
  | 'drone'
  | 'cloud'
  | 'mortar'
  | 'jet'
  | 'flash'
  | 'flare'
  | 'molotov'
  | 'mine'
  | 'medkit'
  | 'tired'
  | 'play'
  | 'save'
  | 'load'
  | 'book'
  | 'settings'
  | 'sound'
  | 'screen'
  | 'exit'
  | 'film'
  | 'power'
  | `slot-${AttachmentSlot}`
  | 'slot-stock'
  | `cat-${WeaponCategory}`;

const P: Record<string, React.ReactNode> = {
  // menu
  play: <path d="M7 4 L19 12 L7 20 Z" />,
  save: (
    <>
      <path d="M4 4 H17 L20 7 V20 H4 Z" />
      <path d="M8 4 V9 H15 V4 M7 20 V13 H17 V20" />
    </>
  ),
  load: <path d="M3 19 V5 H9 L11 8 H21 V19 Z M12 11 V16 M9.5 13.5 L12 11 L14.5 13.5" />,
  book: <path d="M12 6 Q8 4 3 5 V19 Q8 18 12 20 Q16 18 21 19 V5 Q16 4 12 6 Z M12 6 V20" />,
  settings: (
    <>
      <path d="M3 6 H13 M17 6 H21 M3 12 H6 M10 12 H21 M3 18 H12 M16 18 H21" />
      <path d="M13 4 H17 V8 H13 Z M6 10 H10 V14 H6 Z M12 16 H16 V20 H12 Z" />
    </>
  ),
  sound: <path d="M3 9.5 H7 L12 5 V19 L7 14.5 H3 Z M15.5 9 Q17.5 12 15.5 15 M18 6.5 Q21.5 12 18 17.5" />,
  screen: <path d="M3 5 H21 V16 H3 Z M9 20 H15 M12 16 V20" />,
  exit: <path d="M14 4 H4 V20 H14 M9 12 H21 M17 8 L21 12 L17 16" />,
  film: <path d="M3 5 H21 V19 H3 Z M7 5 V19 M17 5 V19 M3 9.7 H7 M3 14.3 H7 M17 9.7 H21 M17 14.3 H21" />,
  power: <path d="M12 3 V12 M7 6 A8 8 0 1 0 17 6" />,
  // people
  squad: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20 V17 Q3 13.5 9 13.5 Q15 13.5 15 17 V20" />
      <path d="M16 5.5 A3 3 0 0 1 16 11" />
      <path d="M18 13.8 Q21 14.5 21 17 V20" />
    </>
  ),
  soldier: (
    <>
      <path d="M7 9 Q7 4 12 4 Q17 4 17 9 Z" />
      <path d="M6 9 H18" />
      <path d="M8.5 9 V12 Q8.5 15 12 15 Q15.5 15 15.5 12 V9" />
      <path d="M5 21 V19 Q5 16.5 9 16 L12 18 L15 16 Q19 16.5 19 19 V21" />
    </>
  ),
  recruit: (
    <>
      <circle cx="10" cy="8" r="3" />
      <path d="M4 20 V17 Q4 13.5 10 13.5 Q13 13.5 14.5 14.5" />
      <path d="M18 13 V21 M14 17 H22" />
    </>
  ),
  specialist: (
    <>
      <circle cx="12" cy="7.5" r="3" />
      <path d="M5 20 V17 Q5 13.5 12 13.5 Q19 13.5 19 17 V20" />
      <path d="M9 17.5 L12 15.5 L15 17.5" />
    </>
  ),
  // sections
  shop: (
    <>
      <path d="M3 9 L5 4 H19 L21 9" />
      <path d="M3 9 H21 V11 Q21 12.5 19 12.5 Q17 12.5 17 11 Q17 12.5 14.5 12.5 Q12 12.5 12 11 Q12 12.5 9.5 12.5 Q7 12.5 7 11 Q7 12.5 5 12.5 Q3 12.5 3 11 Z" />
      <path d="M4.5 12.5 V20 H19.5 V12.5" />
      <path d="M10 20 V15.5 H14 V20" />
    </>
  ),
  fob: (
    <>
      <path d="M2 20 H22" />
      <path d="M4 20 V12 L12 7 L20 12 V20" />
      <path d="M9 20 V15 H15 V20" />
      <path d="M12 7 V2.5 L16 3.8 L12 5" />
    </>
  ),
  gun: (
    <>
      <path d="M2 10 H17 L18 9 H22 V11.5 H18" />
      <path d="M2 10 V13.5 L6 14 L7.5 13 H13" />
      <path d="M8 13 L7 19 H10 L11 13" />
      <path d="M13 13 L14 16.5 H16.5 L15.5 11.5" />
    </>
  ),
  mods: (
    <>
      <rect x="3" y="7" width="18" height="13" />
      <path d="M3 11 H21" />
      <path d="M9 7 V4 H15 V7" />
      <path d="M10 14.5 H14" />
    </>
  ),
  storage: (
    <>
      <path d="M3 8 L12 4 L21 8 V20 H3 Z" />
      <path d="M3 13 H21 M7 13 V20 M17 13 V20" />
    </>
  ),
  logistics: (
    <>
      <rect x="2" y="7" width="12" height="9" />
      <path d="M14 10 H18 L21.5 13 V16 H14" />
      <circle cx="6" cy="18" r="1.8" />
      <circle cx="17.5" cy="18" r="1.8" />
    </>
  ),
  codex: (
    <>
      <path d="M5 3.5 H17 V20.5 H5 Z" />
      <path d="M8 3.5 V20.5" />
      <path d="M11 8 H15 M11 11 H15" />
    </>
  ),
  doctrine: (
    <>
      <path d="M12 3 L20 6 V12 Q20 18 12 21 Q4 18 4 12 V6 Z" />
      <path d="M8.5 12 L11 14.5 L15.5 9.5" />
    </>
  ),
  // resources
  salvage: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3 V6 M12 18 V21 M3 12 H6 M18 12 H21 M5.6 5.6 L7.8 7.8 M16.2 16.2 L18.4 18.4 M5.6 18.4 L7.8 16.2 M16.2 7.8 L18.4 5.6" />
    </>
  ),
  parts: (
    <>
      <path d="M12 3 L19.5 7.5 V16.5 L12 21 L4.5 16.5 V7.5 Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  wave: (
    <>
      <path d="M2 15 Q5 9 8 15 T14 15 T20 15" />
      <path d="M2 9 Q5 3 8 9 T14 9 T20 9" opacity={0.5} />
    </>
  ),
  // stats
  hit: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22" />
    </>
  ),
  pen: (
    <>
      <path d="M3 12 H15" />
      <path d="M11 8 L15 12 L11 16" />
      <path d="M18 5 V19 M21 5 V19" />
    </>
  ),
  range: (
    <>
      <path d="M3 18 H21" />
      <path d="M3 15 V21 M21 15 V21" />
      <path d="M6 11 Q12 3 18 11" />
      <path d="M16 8.5 L18 11 L15 11.5" />
    </>
  ),
  dmg: (
    <>
      <path d="M13 2.5 L5 13.5 H11 L10 21.5 L19 9.5 H13 Z" />
    </>
  ),
  mod: (
    <>
      <path d="M5 21 V14 M5 10 V3 M12 21 V12 M12 8 V3 M19 21 V16 M19 12 V3" />
      <path d="M2.5 14 H7.5 M9.5 8 H14.5 M16.5 16 H21.5" />
    </>
  ),
  xp: (
    <>
      <path d="M5 13 L12 7 L19 13" />
      <path d="M5 18.5 L12 12.5 L19 18.5" />
      <path d="M12 2.5 V5" />
    </>
  ),
  hp: (
    <>
      <path d="M9 3 H15 V9 H21 V15 H15 V21 H9 V15 H3 V9 H9 Z" />
    </>
  ),
  kills: (
    <>
      <path d="M6 10 Q6 3.5 12 3.5 Q18 3.5 18 10 V14 H15.5 V17.5 H8.5 V14 H6 Z" />
      <circle cx="9.5" cy="10" r="1.4" />
      <circle cx="14.5" cy="10" r="1.4" />
      <path d="M10.5 17.5 V20.5 M13.5 17.5 V20.5" />
    </>
  ),
  perk: (
    <>
      <path d="M12 3 L14.6 8.8 L21 9.4 L16.2 13.6 L17.6 20 L12 16.6 L6.4 20 L7.8 13.6 L3 9.4 L9.4 8.8 Z" />
    </>
  ),
  grenade: (
    <>
      <circle cx="12" cy="14.5" r="6" />
      <path d="M10 8.8 V6.5 H14 V8.8" />
      <path d="M14 6.5 Q18 5 19 2.5" />
      <path d="M9 14.5 H15 M12 11.5 V17.5" opacity={0.6} />
    </>
  ),
  // actions
  dismantle: (
    <>
      <path d="M8 6 H21 V18 H8 L2.5 12 Z" />
      <path d="M11.5 9 L17.5 15 M17.5 9 L11.5 15" />
    </>
  ),
  unequip: (
    <>
      <path d="M12 3 V15" />
      <path d="M7 10 L12 15 L17 10" />
      <path d="M4 19 H20" />
    </>
  ),
  close: <path d="M5 5 L19 19 M19 5 L5 19" />,
  // tacpad (FOB hub)
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13" />
      <path d="M3 6 L12 13 L21 6" />
    </>
  ),
  map: (
    <>
      <path d="M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20 Z" />
      <path d="M9 4 V18 M15 6 V20" />
    </>
  ),
  signal: (
    <>
      <path d="M4 20 V17 M9 20 V13 M14 20 V9 M19 20 V5" />
    </>
  ),
  task: (
    <>
      <path d="M12 3 V21 M3 12 H21" />
      <circle cx="12" cy="12" r="6" />
    </>
  ),
  swap: (
    <>
      <path d="M4 8.5 H19 M15 4.5 L19 8.5 L15 12.5" />
      <path d="M20 16.5 H5 M9 12.5 L5 16.5 L9 20.5" />
    </>
  ),
  back: <path d="M15 5 L8 12 L15 19" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" />
      <path d="M8 10.5 V7.5 Q8 3.5 12 3.5 Q16 3.5 16 7.5 V10.5" />
      <path d="M12 14.5 V16.5" />
    </>
  ),
  all: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" />
    </>
  ),
  // battle HUD: soldier effects + support calls
  acid: (
    <>
      <path d="M12 3 Q18.5 11 18.5 15 A6.5 6.5 0 0 1 5.5 15 Q5.5 11 12 3 Z" />
      <path d="M9 15.5 A3 3 0 0 0 12 18.5" />
    </>
  ),
  flame: (
    <>
      <path d="M12 2.5 Q18.5 9 18 15 Q17.5 21 12 21 Q6.5 21 6 15 Q6 11.5 8.5 9.5 Q9 12 10.5 12.5 Q9.5 7 12 2.5 Z" />
    </>
  ),
  rapid: (
    <>
      <path d="M3 6 L9 12 L3 18 M9.5 6 L15.5 12 L9.5 18 M16 6 L22 12 L16 18" />
    </>
  ),
  drone: (
    <>
      <path d="M2 10 H22 M12 5 V16 M8 19 H16 M12 16 L8 19 M12 16 L16 19" />
      <path d="M2 10 L12 7.5 L22 10" />
    </>
  ),
  cloud: (
    <>
      <path d="M6 14 Q2.5 14 2.5 10.8 Q2.5 8 5.8 7.8 Q7 4 11.5 4 Q16 4 17 7.8 Q21.5 8 21.5 11 Q21.5 14 18 14 Z" />
      <path d="M7 17.5 L6 20.5 M12 17.5 L11 20.5 M17 17.5 L16 20.5" />
    </>
  ),
  mortar: (
    <>
      <path d="M7 17 L15 5 L18.5 7.3 L10.5 19.3 Z" />
      <path d="M4 20.5 H15 M14 13.5 L19 20.5" />
    </>
  ),
  jet: (
    <>
      <path d="M12 2.5 L13.5 8 L22 13 V15.5 L13.5 14 L13 18.5 L16 21 H8 L11 18.5 L10.5 14 L2 15.5 V13 L10.5 8 Z" />
    </>
  ),
  flash: (
    <>
      <circle cx="12" cy="12" r="3.4" />
      <path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22 M5 5 L7.8 7.8 M16.2 16.2 L19 19 M5 19 L7.8 16.2 M16.2 7.8 L19 5" />
    </>
  ),
  flare: (
    <>
      <path d="M4 9 Q12 -1 20 9 Z" />
      <path d="M4 9 L12 17 L20 9 M12 9 V17" />
      <path d="M10.5 18.5 H13.5 V21.5 H10.5 Z" />
    </>
  ),
  molotov: (
    <>
      <path d="M10 9 H14 V12 L16.5 14.5 V21.5 H7.5 V14.5 L10 12 Z" />
      <path d="M12 9 Q9 6.5 12 2.5 Q15 6 12 9" />
      <path d="M7.5 17 H16.5" />
    </>
  ),
  mine: (
    <>
      <path d="M3 18 H21 L18.5 12 H5.5 Z" />
      <path d="M9.5 12 V9.5 H14.5 V12 M12 9.5 V5" />
    </>
  ),
  // two Zs: needs sleep
  tired: (
    <>
      <path d="M4 10 H13 L4 20 H13" />
      <path d="M14.5 3.5 H20.5 L14.5 10.5 H20.5" />
    </>
  ),
  medkit: (
    <>
      <path d="M3 8 H21 V20 H3 Z" />
      <path d="M8.5 8 V4.5 H15.5 V8" />
      <path d="M12 10.8 V17.2 M8.8 14 H15.2" />
    </>
  ),
  // attachment slots
  'slot-optic': (
    <>
      <rect x="3" y="8" width="18" height="7" rx="1" />
      <path d="M7 15 V18 H10 V15 M14 15 V18 H17 V15" />
      <circle cx="12" cy="11.5" r="1.6" />
    </>
  ),
  'slot-muzzle': (
    <>
      <rect x="6" y="8.5" width="15" height="7" />
      <path d="M2 10.5 H6 M2 13.5 H6" />
      <path d="M10 8.5 V15.5 M14 8.5 V15.5 M18 8.5 V15.5" />
    </>
  ),
  'slot-rail': (
    <>
      <path d="M2 14 H22" />
      <path d="M2 14 V11 H5 V14 M8 14 V11 H11 V14 M14 14 V11 H17 V14 M20 14 V11 H22" />
      <path d="M8 18 L12 14" opacity={0.6} />
    </>
  ),
  'slot-underbarrel': (
    <>
      <path d="M3 7 H21" />
      <path d="M9 7 V9 H15 V7" />
      <path d="M10 9 L9 20 H14 L14 9" />
    </>
  ),
  'slot-magazine': (
    <>
      <path d="M8 3 H15 L16 11 Q17 17 19 21 H12 Q10 17 9 11 Z" />
      <path d="M9.5 7 H15.5" />
    </>
  ),
  'slot-trigger': (
    <>
      <path d="M4 7 H20" />
      <path d="M7 7 Q6 17 12 17 Q18 17 17 7" />
      <path d="M12 7 Q12.5 11 11 13.5" />
    </>
  ),
  'slot-ammo': (
    <>
      <path d="M6 21 V10 Q6 4 8 3 Q10 4 10 10 V21 Z" />
      <path d="M14 21 V10 Q14 4 16 3 Q18 4 18 10 V21 Z" />
      <path d="M6 17 H10 M14 17 H18" />
    </>
  ),
  'slot-stock': (
    <>
      <path d="M21 8 H11 L4 6 V18 L11 15 H21" />
      <path d="M8 10 H14" />
    </>
  ),
  // weapon categories
  'cat-HANDGUN': (
    <>
      <path d="M3 8 H19 V11.5 H10" />
      <path d="M10 11.5 L8.5 19 H5 L6.5 11.5" />
      <path d="M10 11.5 Q11 14.5 13 13.5" />
    </>
  ),
  'cat-SMG': (
    <>
      <path d="M3 9 H17 V12.5 H3 Z" />
      <path d="M17 10.5 H21" />
      <path d="M7 12.5 L6 18 H9 L10 12.5" />
      <path d="M12 12.5 V20 H14.5 V12.5" />
    </>
  ),
  'cat-AR': (
    <>
      <path d="M2 10 H20 M20 10.8 H22.5" />
      <path d="M2 10 V14 L6 14.5 L7.5 13 H14 V10" />
      <path d="M8 13 L7 19 H10 L11 13" />
      <path d="M13 13 L14 18 H16.5 L15.5 13" />
    </>
  ),
  'cat-SHOTGUN': (
    <>
      <path d="M2 10.5 H22 M8 12.5 H20" />
      <path d="M2 10.5 V14.5 L7 13.5" />
      <path d="M9 12.5 L8 18 H11 L11.5 12.5" />
    </>
  ),
  'cat-SNIPER': (
    <>
      <path d="M2 12 H22" />
      <path d="M2 12 V15.5 L8 15 L9 12" />
      <rect x="8" y="7" width="7" height="3" />
      <path d="M10 10 V12 M13 10 V12 M17 12 L16 17" />
    </>
  ),
  'cat-LMG': (
    <>
      <path d="M2 10 H19 M19 10.8 H22" />
      <path d="M2 10 V14 L7 14 L8 13 H15 V10" />
      <path d="M10 13 V18 Q12 20 14 18 V13" />
      <path d="M18 13 L16.5 18 M18 13 L19.5 18" />
    </>
  ),
  'cat-LAUNCHER': (
    <>
      <rect x="3" y="9" width="15" height="5" rx="2.5" />
      <path d="M18 10.5 H22 V12.5 H18" />
      <path d="M8 14 L7 19 H10 L11 14" />
    </>
  ),
};

export function Icon({
  name,
  size = 14,
  color = 'currentColor',
  className,
  strokeWidth = 1.6,
  title,
}: {
  name: IconName;
  size?: number;
  color?: string;
  className?: string;
  strokeWidth?: number;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`inline-block shrink-0 ${className ?? ''}`}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {P[name] ?? P.all}
    </svg>
  );
}

/** Label with a leading icon — the pattern used on every tab, chip and stat */
export function IconLabel({ icon, children, size = 13, gap = 'gap-1.5', color }: { icon: IconName; children: React.ReactNode; size?: number; gap?: string; color?: string }) {
  return (
    <span className={`inline-flex items-center ${gap}`}>
      <Icon name={icon} size={size} color={color} />
      <span>{children}</span>
    </span>
  );
}
