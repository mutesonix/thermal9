import { useEffect, useState } from 'react';
import { ATTACHMENT_BY_ID, ATTACHMENT_TIERS } from '../config/balance';
import type { UISnapshot } from '../game/types';

/** Recent attachment drops, colour-coded by loot class; each line fades after 7 s */
export function LootFeed({ feed }: { feed: UISnapshot['lootFeed'] }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  const now = performance.now();
  const live = (feed ?? []).filter((l) => now - l.at < 7000);
  if (!live.length) return null;
  return (
    <div className="absolute right-3 bottom-[128px] z-20 pointer-events-none flex flex-col items-end gap-1">
      {live.map((l) => {
        const tier = ATTACHMENT_TIERS[l.tier];
        const def = ATTACHMENT_BY_ID[l.attachmentId];
        return (
          <div
            key={l.id}
            className="px-2.5 py-1 text-[11.5px] tracking-[0.08em] tp-reveal"
            style={{ background: 'rgba(5,5,5,0.78)', borderRight: `2px solid ${tier.color}`, opacity: now - l.at > 5500 ? 0.4 : 1, transition: 'opacity .6s' }}
          >
            <span style={{ color: tier.color }}>{tier.label}</span>
            <span className="mx-1.5" style={{ color: 'var(--text-dim)' }}>
              ·
            </span>
            <span style={{ color: 'var(--text-main)' }}>{def?.name ?? l.attachmentId}</span>
            <span className="ml-1.5" style={{ color: 'var(--text-dim)' }}>
              ← {l.source}
            </span>
          </div>
        );
      })}
    </div>
  );
}
