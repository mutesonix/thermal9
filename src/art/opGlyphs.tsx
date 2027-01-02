import type { ReactNode } from 'react';
import type { ZoneMission } from '../game/campaign';
import type { SideOpId } from '../game/sideops';

/**
 * Mission pictograms for the spec-ops board (48×48, stroke only, same hand as uiIcons.tsx).
 * One per side op and one per campaign mission, so a mission is recognised before its name is read.
 */
const G: Record<SideOpId | ZoneMission, ReactNode> = {
  // supply crate under a search beam between two alley walls
  salvage: (
    <>
      <path d="M5 6 V42 M43 6 V42 M5 14 H10 M5 24 H10 M5 34 H10 M43 14 H38 M43 24 H38 M43 34 H38" />
      <path d="M14 26 H34 V41 H14 Z M14 31 H34 M22 31 V35 H26 V31" />
      <path d="M24 7 V20 M19 15 L24 20 L29 15" />
    </>
  ),
  // the civilian in the middle of three rifles
  convoy: (
    <>
      <circle cx="24" cy="19" r="4" />
      <path d="M17 34 V30 Q17 26 24 26 Q31 26 31 30 V34" />
      <path d="M24 3 L28 9 H20 Z M5 40 L7 33 L12 38 Z M43 40 L41 33 L36 38 Z" fill="currentColor" />
      <path d="M13 11 Q7 17 7 27 M35 11 Q41 17 41 27 M17 42 Q24 45 31 42" strokeDasharray="3 3" />
    </>
  ),
  // the big one in the crosshair
  hunt: (
    <>
      <circle cx="24" cy="24" r="17" />
      <path d="M24 2 V11 M24 37 V46 M2 24 H11 M37 24 H46" />
      <path d="M15 30 L16 20 L20 16 H28 L32 20 L33 30 L28 34 H20 Z" />
      <path d="M19 23 L22 25 M29 23 L26 25 M21 34 V30 M24 34 V30 M27 34 V30" />
    </>
  ),
  // sealed bunker door with a warning trefoil
  blacksite: (
    <>
      <path d="M4 42 V22 L14 10 H34 L44 22 V42 Z" />
      <path d="M13 42 V25 H35 V42 M24 25 V42" />
      <path d="M24 13 L28 20 H20 Z" fill="currentColor" />
      <path d="M17 33 H20 M28 33 H31" />
    </>
  ),
  // a hand in the cupboard, something in there with it
  scavenge: (
    <>
      <path d="M8 5 H40 V43 H8 Z M24 5 V43 M20 23 V28" />
      <path d="M24 9 L36 13 V39 L24 43" />
      <path d="M45 26 H31 M31 26 L35 21 M31 26 L35 31" />
      <path d="M13 13 H18 M13 34 H18" />
    </>
  ),
  // a house with the revolver's cylinder for a window
  home: (
    <>
      <path d="M4 23 L24 6 L44 23 M9 19 V42 H39 V19" />
      <circle cx="24" cy="28" r="8.5" />
      <circle cx="24" cy="28" r="1.4" fill="currentColor" />
      <path d="M24 22 V22.6 M29.2 25 L28.7 25.3 M29.2 31 L28.7 30.7 M24 34 V33.4 M18.8 31 L19.3 30.7 M18.8 25 L19.3 25.3" strokeWidth="3.2" strokeLinecap="round" />
    </>
  ),
  // a gun with a tag on it
  cache: (
    <>
      <path d="M4 18 H34 V25 H22 L20 34 H12 L14 25 H4 Z" />
      <path d="M34 21 L42 29 M38 27 L45 34 L40 43 L33 36 Z" />
    </>
  ),
  // a bed with something long under it
  vet: (
    <>
      <path d="M5 12 V40 M43 22 V40 M5 30 H43 M5 22 H43 M10 22 V17 H20 V22" />
      <path d="M12 37 H34 M12 34.5 V39.5" strokeWidth="3.4" />
    </>
  ),
  // the riot truck, crates off the back
  riot: (
    <>
      <path d="M4 34 V14 H26 V34 M26 20 H35 L43 27 V34 H4" />
      <circle cx="12" cy="36" r="4" fill="currentColor" />
      <circle cx="35" cy="36" r="4" fill="currentColor" />
      <path d="M8 19 H22 M8 24 H22 M8 29 H22" />
    </>
  ),
  // three containers, one of them marked
  dock: (
    <>
      <path d="M3 26 H23 V41 H3 Z M25 26 H45 V41 H25 Z M14 9 H34 V24 H14 Z" />
      <path d="M8 30 V37 M13 30 V37 M18 30 V37 M30 30 V37 M35 30 V37 M40 30 V37" />
      <path d="M24 12 V21 M19.5 16.5 H28.5" strokeWidth="3.2" />
    </>
  ),
  // the roof, and the way up to it
  roof: (
    <>
      <path d="M8 44 V14 H34 V44 M4 14 H38 M21 44 V36 H27 V44" />
      <path d="M13 20 H17 M13 26 H17 M13 32 H17 M25 20 H29 M25 26 H29" />
      <path d="M12 10 L34 4 M18 8.5 V13" strokeWidth="3" />
      <path d="M43 40 V22 M39 26 L43 21 L47 26" />
    </>
  ),
  // a shut door at the bottom of the stairs
  ward: (
    <>
      <path d="M4 8 H12 V16 H20 V24 H26" />
      <path d="M26 14 H44 V42 H26 Z M35 14 V42" />
      <path d="M31 28 H32.5 M37.5 28 H39" strokeWidth="3" />
      <path d="M6 42 H20 M13 28 V38 M9 34 L13 38 L17 34" />
    </>
  ),
  // two drums, one going up
  drums: (
    <>
      <path d="M5 22 H21 V43 H5 Z M5 29 H21 M5 36 H21" />
      <path d="M27 30 H43 V43 H27 Z M27 36 H43" />
      <path d="M35 27 Q28 21 33 14 Q34 18 37 17 Q36 10 40 5 Q40 12 43 16 Q45 23 39 27 Z" />
    </>
  ),
  // arms up, led out
  rescue: (
    <>
      <circle cx="18" cy="13" r="4.5" />
      <path d="M18 18 V31 M18 31 L12 43 M18 31 L24 43 M18 22 L9 13 V6 M18 22 L27 13 V6" />
      <path d="M31 28 H44 M38 21 L45 28 L38 35" />
    </>
  ),
  // folder with a drive, under the glass
  intel: (
    <>
      <path d="M4 12 H17 L21 17 H40 V26 M4 12 V40 H22" />
      <path d="M10 24 H20 M10 30 H18" />
      <circle cx="31" cy="32" r="8" />
      <path d="M37 38 L44 45" />
    </>
  ),
  // charge on the ammo dump
  demo: (
    <>
      <path d="M6 28 H28 V43 H6 Z M6 33 H28 M13 33 V43 M21 33 V43" />
      <path d="M17 28 V22 H24" />
      <path d="M34 4 L36 12 L44 9 L40 17 L46 21 L38 23 L40 32 L33 26 L27 30 L28 22 L22 17 L30 14 Z" />
    </>
  ),
  // hive cells with an eye on the middle one
  recon: (
    <>
      <path d="M24 13 L34 19 V31 L24 37 L14 31 V19 Z" />
      <path d="M14 19 L6 14 V6 M34 19 L42 14 V6 M24 37 V46 M14 31 L6 36 M34 31 L42 36 M24 13 V4" />
      <path d="M17 25 Q24 18 31 25 Q24 32 17 25 Z" />
      <circle cx="24" cy="25" r="1.8" fill="currentColor" />
    </>
  ),
};

export function OpGlyph({ id, size = 48, className, strokeWidth = 1.8 }: { id: SideOpId | ZoneMission; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={`shrink-0 ${className ?? ''}`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="miter" aria-hidden>
      {G[id]}
    </svg>
  );
}

export type OpIconName =
  | 'clock' | 'crate' | 'exfil' | 'walk' | 'guard' | 'skull' | 'jug' | 'flood' | 'fire' | 'fog' | 'vault' | 'weak' | 'dayMinus' | 'recruit' | 'less' | 'more' | 'coin'
  | 'storm' | 'dark' | 'frenzy' | 'ammo' | 'gunLost' | 'half' | 'blast' | 'doc' | 'insert' | 'none' | 'sweep' | 'star' | 'home' | 'kit' | 'signal';

/** Small 24×24 pictograms: steps, rewards and losses on the board and the pins on its map */
const I: Record<OpIconName, ReactNode> = {
  kit: <><path d="M3 8 H21 V20 H3 Z M8 8 V4.5 H16 V8 M12 10.5 V17.5 M8.5 14 H15.5" /></>,
  signal: <><path d="M12 11 V21 M8 21 H16 M8.5 14 A5 5 0 0 1 8.5 6 M15.5 6 A5 5 0 0 1 15.5 14 M5.5 17 A9.5 9.5 0 0 1 5.5 3 M18.5 3 A9.5 9.5 0 0 1 18.5 17" /><circle cx="12" cy="10" r="1.6" fill="currentColor" /></>,
  clock: <><circle cx="12" cy="13" r="8" /><path d="M12 8 V13 L15.5 15 M9.5 2.5 H14.5" /></>,
  crate: <><path d="M3 8 H21 V20 H3 Z M3 12.5 H21 M10 12.5 V15.5 H14 V12.5 M6 8 L8 4 H16 L18 8" /></>,
  exfil: <><circle cx="12" cy="12" r="9" /><path d="M9 7.5 V16.5 M15 7.5 V16.5 M9 12 H15" /></>,
  walk: <><circle cx="13" cy="4.5" r="2" /><path d="M12.5 8 L11 14 L15 17 V21.5 M11 14 L7.5 21.5 M12.5 8 L8 10.5 V14 M12.5 8 L16 12 H18.5" /></>,
  guard: <><circle cx="12" cy="9.5" r="2.5" /><path d="M7.5 17 Q7.5 13.5 12 13.5 Q16.5 13.5 16.5 17" /><path d="M12 2 L20.5 5 V12 Q20.5 18.5 12 22 Q3.5 18.5 3.5 12 V5 Z" /></>,
  skull: <><path d="M5 11 Q5 3.5 12 3.5 Q19 3.5 19 11 V14 L16.5 16 V20.5 H7.5 V16 L5 14 Z M10.5 20 V17.5 M13.5 20 V17.5" /><path d="M8 10.5 H10.5 V13 H8 Z M13.5 10.5 H16 V13 H13.5 Z" fill="currentColor" stroke="none" /></>,
  jug: <><path d="M4 20 L5 12 L9 9 H15 L19 12 L20 20 M9 9 V5.5 L12 3.5 L15 5.5 V9 M8 20 V15 M16 20 V15 M10 12.5 H14" /></>,
  flood: <><path d="M2.5 9 Q5 6.5 7.5 9 T12.5 9 T17.5 9 T22 9 M2.5 14 Q5 11.5 7.5 14 T12.5 14 T17.5 14 T22 14 M2.5 19 Q5 16.5 7.5 19 T12.5 19 T17.5 19 T22 19" /></>,
  fire: <><path d="M12 2.5 Q13 7 16.5 10 Q19 12.5 19 15.5 Q19 21.5 12 21.5 Q5 21.5 5 15.5 Q5 12 8 9.5 Q8.5 12 10.5 12.5 Q9.5 7 12 2.5 Z" /></>,
  storm: <><path d="M6 11 A4 4 0 0 1 7 3.5 A5 5 0 0 1 16.5 4.5 A3.5 3.5 0 0 1 18 11 Z M8 14 L6 19 M13 14 L11 19 M18 14 L16 19" /></>,
  fog: <><path d="M3 7 H15 M18 7 H21 M3 12 H6 M9 12 H21 M3 17 H13 M16 17 H21" /></>,
  vault: <><path d="M3.5 4 H20.5 V19 H3.5 Z M6 19 V21.5 M18 19 V21.5" /><circle cx="12" cy="11.5" r="4" /><path d="M12 7.5 V5.5 M12 15.5 V17.5 M8 11.5 H6 M16 11.5 H18" /></>,
  weak: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3" fill="currentColor" /><path d="M12 1.5 V6 M12 18 V22.5 M1.5 12 H6 M18 12 H22.5" /></>,
  dayMinus: <><path d="M3.5 5.5 H20.5 V20.5 H3.5 Z M3.5 10 H20.5 M8 3 V7 M16 3 V7 M8.5 15.5 H15.5" /></>,
  recruit: <><circle cx="9.5" cy="8" r="3.5" /><path d="M3 20 V18 Q3 14 9.5 14 Q16 14 16 18 V20 M19 6 V12 M16 9 H22" /></>,
  less: <><path d="M4 5 L10 12 L13 9 L20 18 M20 12.5 V18 H14.5" /></>,
  more: <><path d="M4 19 L10 12 L13 15 L20 6 M20 11.5 V6 H14.5" /></>,
  coin: <><path d="M12 3 L20 7.5 V16.5 L12 21 L4 16.5 V7.5 Z M8.5 9.5 H15.5 M8.5 14.5 H15.5" /></>,
  gunLost: <><path d="M3 9 H19 L21 11 H13 L12 14 H9 L8 18.5 H4.5 L6 12 H3 Z M4 3 L20 21" /></>,
  half: <><path d="M4 8 H20 V20 H4 Z M4 8 L7 4 H17 L20 8 M12 8 V20" /><path d="M12 8 H20 V20 H12 Z" fill="currentColor" fillOpacity="0.35" stroke="none" /></>,
  blast: <><path d="M12 2 L13.8 7.5 L19 5 L17 10.2 L22 12 L17 13.8 L19 19 L13.8 16.5 L12 22 L10.2 16.5 L5 19 L7 13.8 L2 12 L7 10.2 L5 5 L10.2 7.5 Z" /></>,
  doc: <><path d="M5.5 3 H14.5 L18.5 7 V21 H5.5 Z M14.5 3 V7 H18.5 M8.5 11 H15.5 M8.5 14.5 H15.5 M8.5 18 H13" /></>,
  insert: <><path d="M12 2.5 V14 M7.5 9.5 L12 14 L16.5 9.5" /><path d="M4 17 L12 21.5 L20 17" /></>,
  none: <><circle cx="12" cy="12" r="8.5" /><path d="M6 6 L18 18" /></>,
  sweep: <><path d="M6 3 V21 M18 3 V21 M12 20 V5 M9 8 L12 4.5 L15 8" /></>,
  star: <><path d="M12 3 L14.6 9 L21 9.6 L16.2 13.9 L17.6 20.3 L12 17 L6.4 20.3 L7.8 13.9 L3 9.6 L9.4 9 Z" /></>,
  dark: <><path d="M9 17 Q6 14.5 6 10.5 Q6 4 12 4 Q18 4 18 10.5 Q18 14.5 15 17 V20 H9 Z M9 17 H15" /><path d="M3 21.5 L21 2.5" /></>,
  frenzy: <><circle cx="15" cy="4.5" r="2" /><path d="M14 8 L10.5 13.5 L15 16 L13.5 21.5 M10.5 13.5 L6 19.5 M14 8 L9.5 8.5 L8 11.5 M14 8 L17 11.5 L20.5 10.5 M2 8 H5.5 M2 12 H4.5 M2 16 H4" /></>,
  ammo: <><path d="M4 21 V11 Q4 6 6.5 3.5 Q9 6 9 11 V21 Z M4 17.5 H9" /><path d="M15 21 V11 Q15 6 17.5 3.5 Q20 6 20 11 V21 Z M15 17.5 H20" strokeDasharray="2 2" /></>,
  home: <><path d="M4 20 V11 L12 4.5 L20 11 V20 Z M9.5 20 V14 H14.5 V20" /></>,
};

export function OpIcon({ name, size = 20, className, strokeWidth = 1.6 }: { name: OpIconName; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className ?? ''}`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="miter" aria-hidden>
      {I[name]}
    </svg>
  );
}
