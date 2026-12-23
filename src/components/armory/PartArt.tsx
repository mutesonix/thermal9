import { ATTACHMENT_TIERS, SLOT_LABELS, type AttachmentDef } from '../../config/balance';
import { ATTACHMENT_PHOTOS, attachmentArtUrl } from '../../art/mountedGun';
import { Icon } from '../../art/uiIcons';
import type { ReactNode } from 'react';

/** the part's photo, or its slot pictogram while it has none */
export function PartArt({ def, className = 'h-[64px]' }: { def: AttachmentDef; className?: string }) {
  return (
    <span className={`flex items-center justify-center w-full ${className}`}>
      {ATTACHMENT_PHOTOS.has(def.id) ? (
        <img src={attachmentArtUrl(def.id)} alt="" draggable={false} className="max-h-full max-w-[82%] object-contain" />
      ) : (
        <Icon name={`slot-${def.slot}`} size={42} color="var(--text-dim)" strokeWidth={1} />
      )}
    </span>
  );
}

/** weapon part as a card: photo, what it does, what it costs you */
export function PartTile({ def, on, owned, onPick, children, index = 0 }: { def: AttachmentDef; on?: boolean; owned?: number; onPick?: () => void; children?: ReactNode; index?: number }) {
  const tier = ATTACHMENT_TIERS[def.tier];
  return (
    <div
      className="tp-item tp-reveal flex flex-col"
      style={{ ['--i' as string]: Math.min(index, 12), borderColor: on ? 'var(--signal-amber)' : undefined, background: on ? 'var(--signal-amber-bg)' : undefined, boxShadow: `inset 0 2px 0 ${tier.color}` }}
    >
      <button type="button" onClick={onPick} aria-pressed={on} className="flex-1 text-left p-3 pb-2 flex flex-col">
        <span className="flex items-center justify-between gap-2 text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 min-w-0" style={{ color: 'var(--text-muted)' }}>
            <Icon name={`slot-${def.slot}`} size={15} /> <span className="truncate">{SLOT_LABELS[def.slot].th}</span>
          </span>
          <span className="shrink-0" style={{ color: tier.color }}>
            {tier.th}
          </span>
        </span>
        <PartArt def={def} className="h-[62px] my-1.5" />
        <span className="text-[13px] leading-tight" style={{ fontWeight: 500 }}>
          {def.name}
          {!!owned && (
            <span className="ml-1.5 text-[11.5px]" style={{ color: 'var(--signal-ok)' }}>
              มี {owned}
            </span>
          )}
        </span>
        <span className="text-[12px] mt-1 leading-snug" style={{ color: 'var(--signal-ok)' }}>
          {def.statText}
        </span>
        <span className="text-[11.5px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
          {def.tradeoffText}
        </span>
      </button>
      {children && <div className="px-3 pb-3 flex gap-1.5">{children}</div>}
    </div>
  );
}
