import { useLayoutEffect, useRef, useState } from 'react';
import { evidenceUrl, type Evidence } from '../game/evidence';

const INK = '#17181a';
/** looped Thai serif, for the look of a typed Thai document (src/fonts.css) */
const TYPED = "'Trirong', 'MiSans Thai', serif";
/** The state seal of the game's world, drawn for it. Never put the Garuda here: its use is restricted by Thai law. */
const SEAL = '/assets/emblem/state-seal.svg';

/** One piece of evidence: a typed paper, a handwritten page, or a photo (its note alone until the picture exists). */
export function EvidenceCard({ item }: { item: Evidence }) {
  if (item.kind === 'photo') {
    const url = evidenceUrl(item);
    return (
      <figure className="w-full max-w-[460px] border" style={{ borderColor: 'var(--border-hair)', background: '#0b0c0e' }}>
        {url && <img src={url} alt={item.title} draggable={false} className="block w-full aspect-[3/2] object-cover" />}
        <figcaption className="px-3 py-2.5">
          <div className="text-[14px] font-semibold" style={{ color: 'var(--text-main)' }}>
            {item.title}
          </div>
          <div className="text-[13px] leading-relaxed mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {item.note}
          </div>
        </figcaption>
      </figure>
    );
  }
  const letter = item.look === 'letter';
  return (
    <article
      className="relative w-full max-w-[460px] px-4 sm:px-5 py-4 shadow-2xl"
      style={{
        color: INK,
        fontFamily: letter ? undefined : TYPED,
        background: letter ? 'linear-gradient(160deg, #e2ded1, #d5d0c1)' : 'linear-gradient(160deg, #dcdbd6, #cfcec8)',
      }}
    >
      {letter ? (
        <div className="text-[12px] mb-1" style={{ opacity: 0.62 }}>
          {item.title}
        </div>
      ) : item.official ? (
        <header className="mb-2">
          {/* as on a Thai government letter: number left, seal in the middle, office right */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 text-[12.5px] leading-snug">
            <div>{item.official}</div>
            <img src={SEAL} alt="" draggable={false} className="w-[84px] h-auto" />
            <div className="pl-2">{item.from?.split(' · ').map((l) => <div key={l}>{l}</div>)}</div>
          </div>
          <div className="text-[18px] font-[600] leading-snug text-center mt-2">{item.title}</div>
        </header>
      ) : (
        <header className="pb-1.5 mb-1.5 border-b" style={{ borderColor: INK }}>
          {item.from && <div className="text-[12.5px]">{item.from}</div>}
          <div className="text-[18px] font-[600] leading-snug">{item.title}</div>
        </header>
      )}
      {item.rows && (
        <dl>
          {item.rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-2 py-[3px] text-[14.5px] leading-snug">
              <dt className="max-w-[55%]">{k}</dt>
              <span aria-hidden className="flex-1 min-w-3 border-b border-dotted" style={{ borderColor: 'rgba(23,24,26,0.55)' }} />
              <dd className="text-right max-w-[62%]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {item.body?.map((p) => (
        <p key={p} className={letter ? 'text-[15px] leading-[28px]' : 'text-[14.5px] leading-relaxed mt-1.5'}>
          {p}
        </p>
      ))}
      {item.stamp && (
        <div className="flex justify-end mt-3">
          <span className="px-2.5 py-0.5 border-2 text-[16px] font-[600] -rotate-3" style={{ color: '#8c2a22', borderColor: '#8c2a22' }}>
            {item.stamp}
          </span>
        </div>
      )}
    </article>
  );
}

/** The piece over a story scene, made smaller when the room above the dialogue box is too low for it. */
export function EvidenceOnTable({ item }: { item: Evidence }) {
  const room = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => {
      if (!room.current || !card.current) return;
      const pad = getComputedStyle(room.current);
      const free = room.current.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
      setScale(Math.min(1, free / Math.max(1, card.current.offsetHeight)));
    };
    fit();
    // the dialogue box grows and shrinks with its text
    const ro = new ResizeObserver(fit);
    ro.observe(room.current!);
    ro.observe(card.current!);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={room} className="short:hidden relative z-10 flex-1 min-h-0 flex items-center justify-center overflow-hidden px-3 pt-[calc(7vh+8px)] pb-3 pointer-events-none">
      <div ref={card} data-evidence className="shrink-0 w-full max-w-[460px]" style={{ transform: `scale(${scale})` }}>
        <div className="tac-drop">
          <EvidenceCard item={item} />
        </div>
      </div>
    </div>
  );
}
