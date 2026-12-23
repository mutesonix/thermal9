import React, { useLayoutEffect, useRef, useState } from 'react';
import { ATTACHMENT_BY_ID, type AttachmentSlot, type OpticMode } from '../config/balance';
import MOUNTS from '../config/gunMounts.json';
import ART_LIST from '../config/attachmentArt.json';

/**
 * Procedural attachment fitting on the thermal gun photos.
 *
 * Each gun photo (public/assets/weapons/<ID>.webp, 900×300) has measured mount points in
 * src/config/gunMounts.json (scripts/gun-mounts.py): {x, y} in canvas fractions + which edge of the part
 * sits on that point, and the photo's real scale (mm per canvas px). Each attachment cut-out
 * (public/assets/attachments/<id>.webp, drawn at 3 px/mm per docs/ATTACHMENT_ART_SPEC.md) has its real
 * size here. Size = real mm ÷ the gun's mm/px, position = the slot's anchor, so one part fits every gun
 * that has that slot without per-gun art.
 */
export type MountSlot = AttachmentSlot | 'stock';
export type MountEdge = 'bottom' | 'top' | 'left' | 'center';
export interface GunMount {
  mmPerPx: number;
  /** photo shot at a tilt: parts rotate with it (degrees, + = clockwise) */
  angle?: number;
  slots: Partial<Record<MountSlot, { x: number; y: number; edge: MountEdge }>>;
}
export const GUN_MOUNTS = MOUNTS as Record<string, GunMount>;

/** real size of each part along its main axis (w = length, h = height) — from the art spec */
export const ATTACHMENT_ART: Record<string, { mm: number; axis: 'w' | 'h' }> = {
  t2_reddot: { mm: 70, axis: 'w' },
  eotech_exps3: { mm: 100, axis: 'w' },
  g33_combo: { mm: 230, axis: 'w' },
  lpvo: { mm: 260, axis: 'w' },
  xm157: { mm: 210, axis: 'w' },
  a2_comp: { mm: 57, axis: 'w' },
  warcomp: { mm: 60, axis: 'w' },
  socom_rc2: { mm: 160, axis: 'w' },
  hyperion: { mm: 180, axis: 'w' },
  peq15: { mm: 110, axis: 'w' },
  m600: { mm: 140, axis: 'w' },
  vfg: { mm: 100, axis: 'h' },
  pmag40: { mm: 250, axis: 'h' },
  surefire_60: { mm: 210, axis: 'h' },
};

/**
 * Cut-outs that exist in public/assets/attachments/ — written by scripts/cutout-attachments.py, so new art
 * appears on the guns with no code change. Parts without art simply don't draw (the Gunsmith still shows the mount).
 */
export const ATTACHMENT_PHOTOS = new Set<string>(ART_LIST as string[]);

export const attachmentArtUrl = (id: string) => `/assets/attachments/${id}.webp`;

/** muzzle devices slip over the existing crown: overlap by this much (mm) */
const MUZZLE_OVERLAP_MM = 12;
/** a magazine's top sits this far up inside the magwell (mm), so it covers the photo's own mag */
const MAG_INSERT_MM = 45;

function useContainSize(ratio: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const W = el.clientWidth;
      const H = el.clientHeight || W / ratio;
      const w = Math.min(W, H * ratio);
      setSize({ w, h: w / ratio });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio]);
  return { ref, size };
}

/** Gun photo with its mounted parts drawn on; `children` render in canvas space (0..100% of the 3:1 photo) */
export function MountedGunPhoto({
  weaponId,
  attachments = [],
  className = 'w-full h-16',
  imgClassName = '',
  onError,
  children,
}: {
  weaponId: string;
  attachments?: readonly string[];
  optic?: OpticMode;
  className?: string;
  imgClassName?: string;
  onError?: () => void;
  children?: React.ReactNode;
}) {
  const { ref, size } = useContainSize(3);
  const mount = GUN_MOUNTS[weaponId];
  // a suppressor reaches past the photo: shrink the gun so the whole thing stays in its box (the bench has its own room)
  const muzzle = children ? undefined : attachments.find((id) => ATTACHMENT_BY_ID[id]?.slot === 'muzzle' && ATTACHMENT_PHOTOS.has(id));
  const at = mount?.slots.muzzle;
  const over = muzzle && at ? Math.max(0, at.x + (ATTACHMENT_ART[muzzle].mm - MUZZLE_OVERLAP_MM) / mount.mmPerPx / 900 - 1) : 0;
  const k = 1 / (1 + over);
  return (
    <div ref={ref} className={`relative ${className}`}>
      {size && (
        <div className="absolute left-1/2 top-1/2" style={{ width: size.w * k, height: size.h * k, marginLeft: (-size.w * k * over) / 2, transform: 'translate(-50%, -50%)' }}>
          <img src={`/assets/weapons/${weaponId}.webp`} alt="" draggable={false} onError={onError} className={`absolute inset-0 w-full h-full block ${imgClassName}`} />
          {mount &&
            attachments.map((id) => {
              const art = ATTACHMENT_ART[id];
              const slot = ATTACHMENT_BY_ID[id]?.slot;
              const p = slot ? mount.slots[slot] : undefined;
              if (!art || !p || !ATTACHMENT_PHOTOS.has(id) || p.edge === 'center') return null;
              const lenFrac = art.mm / mount.mmPerPx / (art.axis === 'w' ? 900 : 300); // of canvas width / height
              const style: React.CSSProperties = { position: 'absolute', left: `${p.x * 100}%`, top: `${p.y * 100}%`, pointerEvents: 'none' };
              if (art.axis === 'w') style.width = `${lenFrac * 100}%`;
              else style.height = `${lenFrac * 100}%`;
              const overlap = slot === 'muzzle' ? ((MUZZLE_OVERLAP_MM / art.mm) * 100).toFixed(1) : '0';
              const insert = slot === 'magazine' ? ((MAG_INSERT_MM / art.mm) * 100).toFixed(1) : '0';
              style.transform =
                p.edge === 'bottom' ? 'translate(-50%, -100%)' : p.edge === 'top' ? `translate(-50%, -${insert}%)` : `translate(-${overlap}%, -50%)`;
              // rotate about the point that touches the gun
              style.transformOrigin = p.edge === 'bottom' ? '50% 100%' : p.edge === 'top' ? `50% ${insert}%` : `${overlap}% 50%`;
              if (mount.angle) style.transform += ` rotate(${mount.angle}deg)`;
              // handgun lights hang under the frame: same art, flipped so its rail base meets the dust cover
              if (p.edge === 'top' && slot === 'rail') style.transform += ' scaleY(-1)';
              return <img key={id} src={attachmentArtUrl(id)} alt="" draggable={false} className={imgClassName} style={style} />;
            })}
          {children}
        </div>
      )}
    </div>
  );
}
