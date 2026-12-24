import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundEngine } from '../game/audio';
import { FACT_CARDS } from '../game/realFacts';

const FADE_IN = 1600;
const FADE_OUT = 1300;
/** black between two cards */
const GAP = 500;

/**
 * The last thing in the game: real facts about the rivers in the north, as text cards that fade in and out on black.
 * They play by themselves and return to the menu; a tap, Space or Enter moves on sooner, Esc leaves.
 * Text and timing live in src/game/realFacts.ts. Preview: ?ending=facts
 */
export function RealFacts({ onDone }: { onDone: () => void }) {
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    SoundEngine.playMusic('elegy', 0.28);
  }, []);

  // black → fade in → hold → fade out
  useEffect(() => {
    const show = window.setTimeout(() => {
      shownAt.current = performance.now();
      setVisible(true);
    }, GAP);
    const hide = window.setTimeout(() => setVisible(false), GAP + FADE_IN + FACT_CARDS[idx].hold * 1000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [idx]);

  // once a card has faded out, by itself or by a tap, the next one starts
  useEffect(() => {
    if (visible || shownAt.current === 0) return;
    const t = window.setTimeout(() => {
      shownAt.current = 0;
      if (idx + 1 < FACT_CARDS.length) setIdx(idx + 1);
      else done.current();
    }, FADE_OUT);
    return () => window.clearTimeout(t);
  }, [visible, idx]);

  const next = useCallback(() => {
    // a tap left over from the scene before must not skip a card
    if (shownAt.current && performance.now() - shownAt.current > 700) setVisible(false);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') done.current();
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next]);

  const card = FACT_CARDS[idx];
  return (
    <div className="fixed inset-0 z-[96] bg-black select-none flex items-center justify-center px-7 sm:px-12" style={{ fontFamily: 'var(--font-ui)', color: '#f2f2ef' }} onClick={next}>
      <div
        key={idx}
        className="text-center"
        style={{ opacity: visible ? 1 : 0, transition: `opacity ${visible ? FADE_IN : FADE_OUT}ms ease-in-out` }}
      >
        {card.lines.map((l) => (
          <p key={l} className="text-[clamp(19px,2.5vw,38px)] leading-[1.75] text-balance">{l}</p>
        ))}
        {card.source && (
          <p className="mt-6 short:mt-4 text-[clamp(12px,1vw,16px)] leading-snug text-balance" style={{ color: '#9a9a96' }}>ที่มา: {card.source}</p>
        )}
      </div>
    </div>
  );
}
