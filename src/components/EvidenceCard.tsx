import { useLayoutEffect, useRef, useState } from 'react';
import { evidenceUrl, type Evidence, type Paper, type Photo } from '../game/evidence';

const INK = '#17181a';
/** looped Thai serif, for the look of a typed Thai document (src/fonts.css) */
const TYPED = "'Trirong', 'MiSans Thai', serif";
/** The state seal of the game's world, drawn for it. Never put the Garuda here: its use is restricted by Thai law. */
const SEAL = '/assets/emblem/state-seal.svg';
/** pen signatures, none of them readable */
const SCRIBBLES = [
  'M14 27C20 8 27 6 26 18S17 36 24 26 38 12 40 21 45 29 51 20 58 14 60 22 68 27 74 19 82 15 86 21 97 24 108 13',
  'M12 22C22 4 34 10 26 24S14 34 30 25 46 10 50 16 42 32 54 25 66 16 70 21 80 26 88 18M30 33C54 27 80 27 106 30',
  'M18 30C16 14 24 4 30 12S24 34 36 24 44 8 52 14 48 30 60 24 72 12 78 18 84 28 104 10',
  'M16 12C14 26 18 34 28 28S38 8 30 8 26 26 42 27 54 14 60 20 70 28 78 22M50 33C70 30 88 24 102 12',
  'M20 32C28 20 34 4 38 8S30 30 38 28 52 18 54 23 62 27 68 22 78 18 82 23 94 25 104 20M26 20C40 17 56 15 72 14',
];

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
  return <PaperSheet item={item} />;
}

/** An A4 sheet. Every size inside is relative to its width, so it reads the same at any scale. */
function PaperSheet({ item }: { item: Paper }) {
  const letter = item.look === 'letter';
  const secret = item.stamp?.startsWith('ลับ');
  const mark = 'px-[0.5em] border-[0.11em] text-[1.15em] font-[600] leading-[1.6]';
  const red = { color: '#8c2a22', borderColor: '#8c2a22' };
  return (
    <article
      className="@container relative w-full max-w-[460px] aspect-[210/297] overflow-hidden shadow-2xl"
      style={{
        color: INK,
        fontFamily: letter ? undefined : TYPED,
        background: letter ? 'linear-gradient(160deg, #e2ded1, #d5d0c1)' : 'linear-gradient(160deg, #dcdbd6, #cfcec8)',
      }}
    >
      <div className="absolute inset-0 flex flex-col px-[7cqw] pt-[8cqw] pb-[6cqw] text-[3.6cqw] leading-snug">
        {secret && (
          <div className="flex justify-center -mt-[4.5cqw] mb-[1.5cqw]">
            <span className={mark} style={red}>{item.stamp}</span>
          </div>
        )}
        {letter ? (
          <div className="text-[0.8em] mb-[1.2em]" style={{ opacity: 0.62 }}>{item.title}</div>
        ) : item.official ? (
          <header className="mb-[1.3em]">
            {/* as on a Thai government letter: number left, seal in the middle, office right */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-[0.6em] text-[0.87em]">
              <div>{item.official}</div>
              <img src={SEAL} alt="" draggable={false} className="w-[21cqw] h-auto" />
              <div className="pl-[0.6em]">{item.from?.split(' · ').map((l) => <div key={l}>{l}</div>)}</div>
            </div>
            <div className="text-[1.3em] font-[600] text-center mt-[0.9em]">{item.title}</div>
          </header>
        ) : (
          <header className="pb-[0.5em] mb-[0.9em] border-b" style={{ borderColor: INK }}>
            {item.from && <div className="text-[0.87em]">{item.from}</div>}
            <div className="text-[1.3em] font-[600]">{item.title}</div>
          </header>
        )}
        {item.rows && (
          <dl>
            {item.rows.map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-[0.5em] py-[0.38em]">
                <dt className="max-w-[55%]">{k}</dt>
                <span aria-hidden className="flex-1 min-w-[0.8em] border-b border-dotted" style={{ borderColor: 'rgba(23,24,26,0.55)' }} />
                <dd className="text-right max-w-[74%]">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {item.body?.map((p) => (
          <p key={p} className={letter ? 'text-[1.12em] leading-[1.95]' : 'leading-relaxed mt-[0.7em]'}>
            {/* a list never starts a line with its separator */}
            {p.replace(/ · /g, '\u00a0· ')}
          </p>
        ))}
        <div className="mt-auto flex items-end justify-between gap-[1em]">
          <div>
            {item.stamp && !secret && (
              <span className={`inline-block mb-[1.2em] -rotate-6 ${mark}`} style={red}>{item.stamp}</span>
            )}
          </div>
          {item.sign && (
            <div className="w-[46cqw] text-center text-[0.93em]">
              <div className="relative h-[3.2em] border-b border-dotted" style={{ borderColor: 'rgba(23,24,26,0.55)' }}>
                {item.sign.pen !== undefined && (
                  <svg viewBox="0 0 120 40" className="absolute inset-0 w-full h-full" fill="none" stroke="#1f2f63" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                    <path d={SCRIBBLES[item.sign.pen]} />
                  </svg>
                )}
              </div>
              <div className="mt-[0.3em]">({item.sign.name})</div>
              <div>{item.sign.role}</div>
            </div>
          )}
        </div>
        {secret && (
          <div className="flex justify-center mt-[2cqw] -mb-[2.5cqw]">
            <span className={mark} style={red}>{item.stamp}</span>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * The piece over a story scene. A paper is a whole A4 sheet: beside the dialogue on a wide screen (class `desk`, the
 * scene makes room for it), above it on a phone held upright, where a tap opens it full width (`onZoom`).
 */
export function EvidenceOnTable({ item, zoomed, onZoom }: { item: Evidence; zoomed: boolean; onZoom: (open: boolean) => void }) {
  if (item.kind === 'photo') return <PhotoOnTable item={item} />;
  return (
    <>
      <div
        data-evidence-room
        className="short:hidden relative z-10 flex-1 min-h-0 flex flex-col px-3 pt-[calc(7vh+8px)] pb-3 pointer-events-none desk:absolute desk:left-6 desk:inset-y-0 desk:w-[var(--sheet)] desk:p-0 desk:py-[calc(7vh+16px)]"
      >
        <div className="flex-1 min-h-0 flex items-center justify-center [container-type:size]">
          <button
            type="button"
            data-evidence
            aria-label={`เปิดอ่าน ${item.title}`}
            className="tac-drop block text-left w-[min(100cqw,70.7cqh)] pointer-events-auto desk:pointer-events-none [&>article]:max-w-none"
            onClick={(e) => {
              e.stopPropagation();
              onZoom(true);
            }}
          >
            <EvidenceCard item={item} />
          </button>
        </div>
        <div className="desk:hidden text-center text-[12px] pt-1.5" style={{ color: 'var(--text-muted)' }}>แตะเอกสารเพื่ออ่าน</div>
      </div>
      {zoomed && (
        <div
          data-evidence-zoom
          className="desk:hidden absolute inset-0 z-30 flex items-center justify-center bg-black/90 p-2 [container-type:size]"
          onClick={(e) => {
            e.stopPropagation();
            onZoom(false);
          }}
        >
          <div className="w-[min(100cqw,70.7cqh)] [&>article]:max-w-none">
            <EvidenceCard item={item} />
          </div>
        </div>
      )}
    </>
  );
}

/** A photo over the scene, made smaller when the room above the dialogue box is too low for it. */
function PhotoOnTable({ item }: { item: Photo }) {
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
