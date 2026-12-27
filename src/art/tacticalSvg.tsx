import React from 'react';
import type { DoctrineId, EnemyTypeId, OpticMode, SoldierClassId } from '../config/balance';
import { GunSvg } from './weaponSvg';
import { ATTACHMENT_PHOTOS, MountedGunPhoto } from './mountedGun';

export function tintClass(optic: OpticMode): string {
  return optic === 'nvg' ? 'optic-tint-nvg' : optic === 'bhot' ? 'optic-tint-bhot' : 'optic-tint-whot';
}

// ============================================================================
// 1. OPERATOR DOSSIER PORTRAIT
// White-hot FLIR photo per class, 3 variants each (public/assets/operators/<CLASS>-<1..3>.jpg,
// cropped from the operator sheet by tools/crop-operator-portraits.ps1). The variant is fixed per
// operator by its portrait seed. Falls back to the procedural vector portrait if a file is missing.
// ============================================================================
export const PORTRAIT_VARIANTS = 3;

export function portraitUrl(unitClass: SoldierClassId, seed: number) {
  const v = (Math.abs(Math.floor(seed)) % PORTRAIT_VARIANTS) + 1;
  // specialists keep the portrait of the class they retrained from
  const base = unitClass === 'ENGINEER' ? 'GUNNER' : unitClass === 'DEMO' ? 'BREACHER' : unitClass === 'MEDIC' ? 'RIFLEMAN' : unitClass;
  return `/assets/operators/${base}-${v}.jpg`;
}

export const OperatorPortraitSvg: React.FC<{
  seed: number;
  level: number;
  unitClass: SoldierClassId;
  optic: OpticMode;
  className?: string;
}> = (props) => {
  const [failed, setFailed] = React.useState(false);
  const { seed, unitClass, optic, className = 'w-12 h-12' } = props;
  if (failed) return <OperatorPortraitVector {...props} />;
  return (
    <div className={`dossier-art-frame shrink-0 ${className}`}>
      <img
        src={portraitUrl(unitClass, seed)}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
        className={`w-full h-full block object-cover ${optic === 'whot' ? '' : tintClass(optic)}`}
        style={{ objectPosition: '50% 30%' }}
      />
    </div>
  );
};

export const OperatorPortraitVector: React.FC<{
  seed: number;
  level: number;
  unitClass: SoldierClassId;
  optic: OpticMode;
  className?: string;
}> = ({ seed, level, unitClass, optic, className = 'w-12 h-12' }) => {
  const h = Math.abs(seed * 2654435761) >>> 0;
  const hasGoggles = h % 3 === 0 || unitClass === 'BREACHER';
  const hasHeadset = h % 2 === 0 || unitClass === 'MARKSMAN';
  const hasMask = h % 5 === 0 || unitClass === 'GUNNER';
  const jawWidth = 22 + (h % 6);
  const isCplPlus = level >= 3;
  const isLtPlus = level >= 6;
  const gradId = `pgrad_${seed}_${level}`;

  return (
    <div className={`dossier-art-frame shrink-0 ${className}`}>
      <svg viewBox="0 0 120 120" className={`w-full h-full block ${tintClass(optic)}`} aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="46%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#3c423e" />
            <stop offset="65%" stopColor="#1b1f1d" />
            <stop offset="100%" stopColor="#0c0e0d" />
          </radialGradient>
        </defs>
        <rect width="120" height="120" fill={`url(#${gradId})`} />

        {/* Subtle dossier alignment ticks */}
        <path d="M8 18 V8 H18 M102 8 H112 V18 M8 102 V112 H18 M102 112 H112 V102" stroke="#5b6660" strokeWidth="1" fill="none" opacity="0.55" />

        {/* Shoulders & Plate Carrier */}
        <path d="M12 120 C16 94 34 86 60 86 C86 86 104 94 108 120 Z" fill="#2d3330" />
        <path d="M30 120 L34 89 L46 88 L46 120 Z M74 120 L74 88 L86 89 L90 120 Z" fill="#464f4a" />
        <rect x="44" y="96" width="32" height="24" fill="#373f3b" stroke="#5a645f" strokeWidth="1" />
        {/* MOLLE webbing */}
        <line x1="46" y1="103" x2="74" y2="103" stroke="#1e2321" strokeWidth="1.5" />
        <line x1="46" y1="110" x2="74" y2="110" stroke="#1e2321" strokeWidth="1.5" />

        {/* Neck */}
        <rect x="50" y="72" width="20" height="17" fill="#77807b" />
        <path d="M50 76 Q60 83 70 76 L70 86 L50 86 Z" fill="#515954" />

        {/* Head & Face (high-contrast flash photography look) */}
        <path
          d={`M${60 - jawWidth} 44 C${60 - jawWidth} 24 ${60 + jawWidth} 24 ${60 + jawWidth} 44 L${60 + jawWidth - 4} 66 C${60 + jawWidth - 9} 78 ${60 - jawWidth + 9} 78 ${60 - jawWidth + 4} 66 Z`}
          fill="#a9b2ad"
        />
        {/* Side shadow modeling */}
        <path
          d={`M60 28 C${60 + jawWidth} 28 ${60 + jawWidth} 44 ${60 + jawWidth - 4} 66 C${60 + jawWidth - 9} 77 65 78 60 78 Z`}
          fill="#6e7772"
          opacity="0.45"
        />

        {/* Eyes & Brow */}
        <rect x="44" y="49" width="11" height="2.6" fill="#1b1f1d" />
        <rect x="64" y="49" width="11" height="2.6" fill="#1b1f1d" />
        <circle cx="50" cy="54" r="2.1" fill="#151816" />
        <circle cx="69" cy="54" r="2.1" fill="#151816" />

        {/* Nose & Mouth / Tactical Half-Mask */}
        <path d="M59 51 L57 61 L63 61" stroke="#454d48" strokeWidth="1.4" fill="none" />
        {hasMask ? (
          <path d="M40 62 Q60 58 80 62 L76 76 Q60 80 44 76 Z" fill="#2c322f" stroke="#4f5853" strokeWidth="1" />
        ) : (
          <path d="M51 68 Q60 66.5 69 68" stroke="#303633" strokeWidth="1.8" fill="none" />
        )}

        {/* Battle-Hardened CPL Progression: Cheek scar & field grime */}
        {isCplPlus && (
          <>
            <path d="M44 58 L51 64" stroke="#2a2e2c" strokeWidth="1.6" />
            <path d="M44.6 57.5 L51.6 63.5" stroke="#d5ddd8" strokeWidth="0.7" opacity="0.7" />
            <ellipse cx="71" cy="63" rx="6" ry="3.2" fill="#2d3330" opacity="0.35" />
          </>
        )}

        {/* Battle-Hardened LT Progression: Weathered stare & brow scar */}
        {isLtPlus && (
          <>
            <path d="M67 44 L73 57" stroke="#222624" strokeWidth="1.7" />
            <path d="M43 56 Q50 58 55 56 M64 56 Q70 58 75 56" stroke="#2b302d" strokeWidth="1.1" fill="none" opacity="0.75" />
          </>
        )}

        {/* Tactical Goggles / Eye Pro */}
        {hasGoggles && (
          <g>
            <rect x="40" y="49" width="17" height="9" fill="#1b201e" stroke="#6d7872" strokeWidth="1.2" opacity="0.88" />
            <rect x="62" y="49" width="17" height="9" fill="#1b201e" stroke="#6d7872" strokeWidth="1.2" opacity="0.88" />
            <line x1="57" y1="53" x2="62" y2="53" stroke="#6d7872" strokeWidth="1.5" />
          </g>
        )}

        {/* FAST Ballistic Helmet & NVG Shroud */}
        <path d="M31 44 C31 19 89 19 89 44 L86 48 C76 41 44 41 34 48 Z" fill="#3a423e" stroke="#65706a" strokeWidth="1.2" />
        <rect x="53" y="26" width="14" height="12" fill="#1e2321" stroke="#7c8781" strokeWidth="1" />
        <circle cx="60" cy="32" r="2.5" fill="#6f7a74" />

        {/* Helmet Scuffs at LT+ */}
        {isLtPlus && (
          <path d="M39 33 L47 36 M74 28 L82 34 M42 26 L46 29" stroke="#b9c2bc" strokeWidth="1.1" opacity="0.65" />
        )}

        {/* Comms Headset */}
        {hasHeadset && (
          <g>
            <rect x="30" y="47" width="7" height="16" fill="#232826" stroke="#606b65" strokeWidth="1" />
            <rect x="83" y="47" width="7" height="16" fill="#232826" stroke="#606b65" strokeWidth="1" />
            <path d="M35 61 Q44 68 54 67" stroke="#535d57" strokeWidth="1.4" fill="none" />
          </g>
        )}
      </svg>
    </div>
  );
};

// ============================================================================
// 2. WEAPON SIDE-PROFILE TECHNICAL SILHOUETTE SVG (All 15 Firearms)
// ============================================================================
/** Thermal product shots (cut out by scripts/cutout-guns.py → public/assets/weapons/<ID>.webp, 3:1 transparent) */
export const WEAPON_PHOTOS = new Set(['G19', 'M2', 'M9A4', 'SAK357', 'MP5', 'VEC', 'M4', 'AK74', 'H416', 'M870', 'BEN', 'SR25', 'M82', 'M249', 'RPK', 'PKM', 'M79', 'M32', 'CG84', 'SPEAR']);

/** Weapon art: the photo when one exists, else the part-based technical illustrator (art/weaponSvg.tsx) */
export const WeaponCardSvg: React.FC<{
  weaponId: string;
  optic: OpticMode;
  attachments?: readonly string[];
  className?: string;
}> = ({ weaponId, optic, attachments = [], className = 'w-full h-16' }) => {
  const [failed, setFailed] = React.useState(false);
  if (failed || !WEAPON_PHOTOS.has(weaponId)) return <GunSvg weaponId={weaponId} optic={optic} attachments={attachments} className={className} />;
  // parts with cut-out art are fitted onto the photo at the gun's measured mount points (art/mountedGun.tsx)
  if (attachments.some((a) => ATTACHMENT_PHOTOS.has(a)))
    return (
      <MountedGunPhoto
        weaponId={weaponId}
        attachments={attachments}
        className={className}
        imgClassName={optic === 'whot' ? '' : tintClass(optic)}
        onError={() => setFailed(true)}
      />
    );
  return (
    <img
      src={`/assets/weapons/${weaponId}.webp`}
      alt=""
      draggable={false}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`block object-contain ${className} ${optic === 'whot' ? '' : tintClass(optic)}`}
    />
  );
};

/** Previous simplified silhouettes (kept for reference) */
export const WeaponCardSvgLegacy: React.FC<{
  weaponId: string;
  optic: OpticMode;
  attachments?: readonly string[];
  className?: string;
}> = ({ weaponId, optic, attachments = [], className = 'w-full h-16' }) => {
  const hasSuppressor = attachments.includes('socom_rc2');
  const hasOptic = attachments.includes('lpvo') || attachments.includes('xm157');
  const hasDrum = attachments.includes('surefire_60');

  const renderSilhouette = () => {
    switch (weaponId) {
      case 'G19':
      case 'M9A4':
        return (
          <g>
            <path d="M62 24 H136 V36 H86 L80 62 H64 L69 36 H62 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="88" y="36" width="14" height="9" fill="none" stroke="#9aa59f" strokeWidth="1.4" />
            {weaponId === 'M9A4' && <rect x="136" y="27" width="10" height="5" fill="#9ea8a2" />}
            {hasSuppressor && <rect x="142" y="25" width="34" height="8" fill="#89948e" />}
          </g>
        );
      case 'MP5':
      case 'VEC':
        return (
          <g>
            <path d="M22 30 H52 V24 H132 V38 H108 L104 62 H94 L98 38 H74 L69 58 H58 L62 38 H50 V44 H22 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="132" y="28" width="24" height="5" fill="#9ea8a2" />
            {weaponId === 'VEC' && <path d="M98 38 H126 L120 62 H108 Z" fill="#b4bdb8" />}
            {hasSuppressor && <rect x="154" y="26" width="28" height="9" fill="#89948e" />}
          </g>
        );
      case 'M870':
      case 'BEN':
        return (
          <g>
            <path d="M16 40 L48 30 H126 V37 H80 L50 48 L18 52 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="108" y="27" width="76" height="5" fill="#b8c1bc" />
            <rect x="114" y="33" width="56" height="5" fill="#89948e" />
            <rect x="122" y="34" width="28" height="7" fill="#59635d" />
            {weaponId === 'BEN' && <path d="M56 38 L52 56 H62 L66 38 Z" fill="#b8c1bc" />}
          </g>
        );
      case 'SR25':
      case 'M82':
        return (
          <g>
            <path d="M12 28 H46 V24 H134 V38 H102 V56 H92 V38 H66 L61 56 H52 L56 38 H46 V43 H12 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="134" y="28" width={weaponId === 'M82' ? '52' : '40'} height={weaponId === 'M82' ? '6' : '4'} fill="#b4bdb8" />
            {weaponId === 'M82' && <path d="M184 25 L194 25 L191 37 L184 37 Z" fill="#8e9993" />}
            {/* Precision Scope */}
            <path d="M62 15 H114 L120 13 V22 L114 20 H62 Z" fill="#9ea8a2" stroke="#4b544f" strokeWidth="1" />
            <line x1="74" y1="20" x2="74" y2="24" stroke="#cfd6d2" strokeWidth="2.5" />
            <line x1="100" y1="20" x2="100" y2="24" stroke="#cfd6d2" strokeWidth="2.5" />
            {/* Bipod */}
            <line x1="138" y1="38" x2="148" y2="54" stroke="#9ea8a2" strokeWidth="2" />
            {hasSuppressor && <rect x="174" y="26" width="22" height="8" fill="#89948e" />}
          </g>
        );
      case 'M249':
      case 'PKM':
      case 'M2':
        return (
          <g>
            <path d="M14 28 H48 V22 H138 V40 H70 L64 56 H55 L59 40 H48 V46 H14 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="86" y="40" width="28" height="22" fill="#9ba6a0" stroke="#454f49" strokeWidth="1.2" />
            <rect x="138" y="27" width={weaponId === 'M2' ? '52' : '40'} height={weaponId === 'M2' ? '8' : '5'} fill="#b8c1bc" />
            <line x1="146" y1="40" x2="158" y2="62" stroke="#9ea8a2" strokeWidth="2.5" />
            {weaponId === 'M2' && <line x1="100" y1="40" x2="88" y2="68" stroke="#808b85" strokeWidth="2.8" />}
          </g>
        );
      case 'M79':
        return (
          <g>
            <path d="M18 30 H58 L64 26 H150 V40 H70 L64 56 H55 L58 40 H18 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="80" y="24" width="72" height="18" rx="2" fill="#a9b3ad" stroke="#4b544f" strokeWidth="1.2" />
          </g>
        );
      case 'M32':
        return (
          <g>
            <path d="M14 30 H50 V26 H66 V44 H58 L54 58 H46 L48 44 H14 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <circle cx="86" cy="36" r="15" fill="#9ea8a2" stroke="#454f49" strokeWidth="1.4" />
            <circle cx="86" cy="36" r="5" fill="#6f7a74" />
            <rect x="100" y="28" width="62" height="14" fill="#b8c1bc" stroke="#4b544f" strokeWidth="1.2" />
          </g>
        );
      case 'CG84':
        return (
          <g>
            <rect x="20" y="24" width="160" height="20" rx="4" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <path d="M10 22 L24 26 V42 L10 46 Z" fill="#a9b3ad" stroke="#4b544f" strokeWidth="1" />
            <rect x="74" y="44" width="10" height="16" fill="#9ba6a0" />
            <rect x="104" y="44" width="10" height="14" fill="#9ba6a0" />
            <rect x="86" y="14" width="26" height="9" fill="#9ea8a2" stroke="#4b544f" strokeWidth="1" />
          </g>
        );
      default:
        // ARs (M4, AK74, H416, SPEAR)
        return (
          <g>
            <path d="M16 28 H48 V24 H136 V37 H106 V38 H72 L67 56 H58 L62 37 H48 V44 H16 Z" fill="#cfd6d2" stroke="#535e58" strokeWidth="1.2" />
            <rect x="136" y="28" width="34" height="4.5" fill="#b4bdb8" />
            {hasDrum ? (
              <circle cx="96" cy="49" r="11" fill="#9ea8a2" stroke="#464f4a" strokeWidth="1.2" />
            ) : (
              <path d="M90 37 H101 L106 58 L95 59 Z" fill="#a8b2ac" stroke="#464f4a" strokeWidth="1" />
            )}
            {(hasOptic || weaponId === 'SPEAR') && (
              <rect x="68" y="16" width="38" height="7" fill="#9ea8a2" stroke="#464f4a" strokeWidth="1" />
            )}
            {hasSuppressor && <rect x="166" y="26" width="26" height="8.5" fill="#89948e" />}
          </g>
        );
    }
  };

  return (
    <div className={`dossier-art-frame ${className}`}>
      <svg viewBox="0 0 200 72" className={`w-full h-full block ${tintClass(optic)}`} aria-hidden="true">
        <rect width="200" height="72" fill="#0d100f" />
        {/* Faint orthographic calibration grid */}
        <path d="M0 36 H200 M100 0 V72 M50 0 V72 M150 0 V72" stroke="#222a26" strokeWidth="0.7" />
        {renderSilhouette()}
      </svg>
    </div>
  );
};

// ============================================================================
// 3. ENEMY / BOSS INTEL SILHOUETTE SVG
// ============================================================================
export const EnemyIntelSvg: React.FC<{
  type: EnemyTypeId;
  optic: OpticMode;
  className?: string;
}> = ({ type, optic, className = 'w-14 h-14' }) => {
  return (
    <div className={`dossier-art-frame shrink-0 ${className}`}>
      <svg viewBox="0 0 80 80" className={`w-full h-full block ${tintClass(optic)}`} aria-hidden="true">
        <rect width="80" height="80" fill="#0d100f" />
        <path d="M6 12 V6 H12 M68 6 H74 V12 M6 68 V74 H12 M68 74 H74 V68" stroke="#4b5650" strokeWidth="1" fill="none" />
        {type === 'TYR' ? (
          <g>
            <path d="M16 74 L22 36 L14 26 L28 14 L52 14 L66 26 L58 36 L64 74 Z" fill="#5e6862" />
            <circle cx="40" cy="40" r="11" fill="#ffffff" />
            <circle cx="40" cy="18" r="8" fill="#8d9791" />
          </g>
        ) : type === 'JUG' ? (
          <g>
            <path d="M18 74 L24 32 L32 22 H48 L56 32 L62 74 Z" fill="#4f5853" />
            <circle cx="40" cy="20" r="9" fill="#6b756f" />
            <rect x="28" y="34" width="6" height="14" fill="#ffffff" />
            <rect x="46" y="34" width="6" height="14" fill="#ffffff" />
          </g>
        ) : type === 'SPIT' ? (
          <g>
            <circle cx="40" cy="22" r="8" fill="#8f9a94" />
            <path d="M26 74 L30 34 H50 L54 74 Z" fill="#69736d" />
            <circle cx="40" cy="44" r="11" fill="#ffffff" />
          </g>
        ) : type === 'RIOT' ? (
          <g>
            <circle cx="38" cy="20" r="8" fill="#6c7670" />
            <rect x="28" y="30" width="20" height="44" fill="#505954" />
            <rect x="44" y="24" width="16" height="44" fill="#9ea8a2" stroke="#222825" strokeWidth="1.5" />
          </g>
        ) : (
          <g>
            <circle cx={type === 'RUN' ? 46 : 40} cy="21" r="7.5" fill="#9aa49e" />
            <path d={type === 'RUN' ? 'M26 74 L38 30 L56 34 L48 74 Z' : 'M30 74 L33 32 H47 L50 74 Z'} fill="#79847e" />
          </g>
        )}
      </svg>
    </div>
  );
};

// ============================================================================
// 4. DOCTRINE & ATTACHMENT EMBLEM SVG
// ============================================================================
export const DoctrineBadgeSvg: React.FC<{
  kind: DoctrineId | string;
  optic: OpticMode;
  className?: string;
}> = ({ kind, optic, className = 'w-full h-16' }) => {
  return (
    <div className={`dossier-art-frame ${className}`}>
      <svg viewBox="0 0 180 68" className={`w-full h-full block ${tintClass(optic)}`} aria-hidden="true">
        <rect width="180" height="68" fill="#0d100f" />
        <path d="M12 34 H168 M90 8 V60" stroke="#26302b" strokeWidth="1" />
        <circle cx="90" cy="34" r="22" fill="none" stroke="#85918a" strokeWidth="1.4" />
        {kind === 'hog_driver' ? (
          <path d="M62 34 L90 22 L118 34 L90 38 Z M85 20 H95 V48 H85 Z" fill="#cfd6d2" />
        ) : kind === 'danger_close' ? (
          <g>
            <circle cx="90" cy="34" r="12" fill="none" stroke="#d8deda" strokeWidth="1.6" strokeDasharray="4 3" />
            <circle cx="90" cy="34" r="4" fill="#d8deda" />
          </g>
        ) : kind === 'hesco_reinforcement' ? (
          <path d="M74 22 H106 V46 L90 54 L74 46 Z" fill="#9ea8a2" stroke="#d8deda" strokeWidth="1.4" />
        ) : (
          <g>
            <path d="M72 34 H84 M96 34 H108 M90 16 V28 M90 40 V52" stroke="#d8deda" strokeWidth="2" />
            <circle cx="90" cy="34" r="3" fill="#d8deda" />
          </g>
        )}
      </svg>
    </div>
  );
};
