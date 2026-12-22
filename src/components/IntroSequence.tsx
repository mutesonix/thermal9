import { useCallback, useEffect, useRef, useState } from 'react';
import { CREDITS, copyrightLine } from '../game/credits';
import { APP_BUILD } from '../version';
import { TitleFx } from './TitleFx';

/**
 * Game intro: a short sequence of shots with one caption each, skippable at any time.
 * Media slots: drop files into public/intro/ named shot1.mp4 … shot5.mp4 (or .jpg / .webp). A shot with
 * no file falls back to a drawn placeholder (a slow thermal sweep), so the intro works before the art exists.
 * The last shot is the title card: shot5 plays once and holds on its last frame (shot5-last.jpg), with
 * drifting smoke on top (TitleFx), until the player presses a key. After the first viewing, the game opens straight on the title card.
 * See public/intro/README.md.
 */
export interface IntroShot {
  id: string;
  /** tried in order; the first that loads is shown */
  media: string[];
  caption: string;
  sub?: string;
  seconds: number;
}

export const INTRO_SHOTS: IntroShot[] = [
  { id: 'shot1', media: ['/intro/shot1.mp4', '/intro/shot1.webp', '/intro/shot1.jpg'], caption: 'วันที่ 9 การระบาดถึงใจกลางเมือง', sub: 'ระบบไฟฟ้าดับทั้งเมือง กองกำลังป้องกันถอนตัวภายในคืนเดียว', seconds: 5 },
  { id: 'shot2', media: ['/intro/shot2.mp4', '/intro/shot2.webp', '/intro/shot2.jpg'], caption: 'ผู้รอดชีวิตยังติดอยู่ข้างใน', sub: 'สัญญาณขอความช่วยเหลือมาจากโรงพยาบาล ท่าเรือ และย่านที่พักอาศัย', seconds: 5 },
  { id: 'shot3', media: ['/intro/shot3.mp4', '/intro/shot3.webp', '/intro/shot3.jpg'], caption: 'ฝูงผู้ติดเชื้อมีรังอยู่กลางเมือง', sub: 'ยิ่งรังโต ฝูงยิ่งกลับมายึดพื้นที่ที่เราเอาคืนได้', seconds: 5 },
  { id: 'shot4', media: ['/intro/shot4.mp4', '/intro/shot4.webp', '/intro/shot4.jpg'], caption: 'MQ-9 ISR-04 ขึ้นบินเหนือเมือง', sub: 'คุณคุมกล้องโดรนและสั่งการหน่วยรบภาคพื้น', seconds: 5 },
  { id: 'shot5', media: ['/intro/shot5.mp4', '/intro/shot5-last.jpg'], caption: 'Operation Reclaim', sub: 'ยึดเมืองคืนทีละเขต แล้วเผารังให้สิ้นซาก', seconds: 0 },
];

const SEEN_KEY = 'thermal9.introSeen.v1';
export function introSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}
function markIntroSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

/**
 * One shot's picture. Every shot is mounted (and preloaded) from the start and stacked; the active one is
 * faded in over the previous one and started from its first frame, so there is never a black gap between
 * clips (a freshly mounted <video> shows black until it has decoded a frame).
 */
function ShotMedia({ shot, active, startIdx, onEnded }: { shot: IntroShot; active: boolean; startIdx: number; onEnded?: () => void }) {
  const [mediaIdx, setMediaIdx] = useState(startIdx);
  const video = useRef<HTMLVideoElement | null>(null);
  const src = shot.media[mediaIdx];
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) {
      v.currentTime = 0;
      void v.play().catch(() => undefined);
    }
  }, [active, src]);
  const fail = () => setMediaIdx((m) => m + 1);
  const style = { opacity: active ? 1 : 0, transition: 'opacity 650ms ease-in-out' };
  if (!src) return <div className={`absolute inset-0 ${active ? 'intro-placeholder' : ''}`} style={style} aria-hidden />;
  return src.endsWith('.mp4') ? (
    <video
      ref={video}
      src={src}
      className="absolute inset-0 w-full h-full object-cover intro-media"
      style={style}
      preload="auto"
      muted
      playsInline
      onError={fail}
      onEnded={onEnded}
    />
  ) : (
    <img src={src} alt="" className={`absolute inset-0 w-full h-full object-cover intro-media ${active ? 'intro-kenburns' : ''}`} style={style} onError={fail} />
  );
}

export function IntroSequence({
  onDone,
  titleOnly = false,
  bare = false,
  onStage,
}: {
  onDone: () => void;
  titleOnly?: boolean;
  /** after Mission 0: the clips only, no captions, credits or prompt; ends by itself */
  bare?: boolean;
  onStage?: (stage: 'story' | 'title') => void;
}) {
  const last = INTRO_SHOTS.length - 1;
  const [i, setI] = useState(titleOnly ? last : 0);
  const shot = INTRO_SHOTS[i];
  const isTitle = i === last;
  const timer = useRef<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => onStage?.(isTitle ? 'title' : 'story'), [isTitle, onStage]);
  // The parent can re-render every frame (Mission 0's HUD does) and hand us a new onDone each time. Keep
  // every callback stable through refs, so the shot timers below are only reset when the shot changes:
  // with onDone in their deps the 5 s timer was restarted every frame and never fired (stuck on shot 1).
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const iRef = useRef(i);
  iRef.current = i;
  const finished = useRef(false);
  const leavingRef = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    markIntroSeen();
    doneRef.current();
  }, []);
  // story shots advance on their own; the title card waits for the player (bare: it ends by itself)
  const next = useCallback(() => {
    if (iRef.current >= last) finish();
    else setI(iRef.current + 1);
  }, [last, finish]);
  const toTitle = useCallback(() => {
    if (bare) finish();
    else if (iRef.current < last) setI(last);
    else finish();
  }, [last, finish, bare]);
  const fadeOut = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    window.setTimeout(finish, 1400);
  }, [finish]);

  useEffect(() => {
    if (isTitle) {
      if (!bare) return;
      // bare: let the last clip play, hold its final frame with the logo a moment, then fade out
      timer.current = window.setTimeout(fadeOut, 9000);
    } else timer.current = window.setTimeout(next, INTRO_SHOTS[i].seconds * 1000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [i, next, isTitle, bare, fadeOut]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') toTitle();
      else if (bare) return;
      else if (isTitle) finish(); // any key starts
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [finish, next, toTitle, isTitle, bare]);

  return (
    <div
      className="fixed inset-0 z-[95] bg-black select-none overflow-hidden"
      style={{ fontFamily: 'var(--font-ui)', opacity: leaving ? 0 : 1, transition: 'opacity 1.3s ease-in' }}
      onClick={bare ? undefined : isTitle ? finish : next}
    >
      {INTRO_SHOTS.map((sh, k) => (
        <ShotMedia
          key={sh.id}
          shot={sh}
          active={k === i}
          startIdx={titleOnly && k === last ? 1 : 0}
          onEnded={k === last && bare ? () => window.setTimeout(fadeOut, 2200) : undefined}
        />
      ))}

      {bare ? (
        isTitle && (
          <div className="absolute inset-0 flex items-center justify-center px-6 pb-[10vh]" style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0.9) 100%)' }}>
            <TitleFx />
            <img src="/brand/thermal9-logo-white.svg" alt={CREDITS.title} className="relative w-[min(760px,82vw)] h-auto intro-logo" draggable={false} />
          </div>
        )
      ) : isTitle ? (
        <>
          <TitleFx />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(0deg, rgba(0,0,0,0.85) 0%, transparent 28%), radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.55) 60%, rgba(0,0,0,0.9) 100%)' }} />
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-[10vh]">
            <img src="/brand/thermal9-logo-white.svg" alt={CREDITS.title} className="w-[min(760px,82vw)] h-auto intro-logo" draggable={false} />
            <div className="mt-5 text-[15px] sm:text-[18px] tracking-[0.04em] text-center intro-caption" style={{ color: 'var(--text-muted)' }}>
              {shot.sub}
            </div>
            <div className="mt-12 text-[14px] sm:text-[16px] tracking-[0.06em] intro-press">กดปุ่มใดก็ได้เพื่อเริ่ม</div>
          </div>
          <div className="absolute left-0 right-0 bottom-0 px-6 sm:px-10 pb-4 sm:pb-6 flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-8 intro-credits" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
            <div className="text-[12px] leading-snug shrink-0 flex items-end gap-3" style={{ color: 'var(--text-muted)' }}>
              {CREDITS.studioLogo && <img src={CREDITS.studioLogo} alt={CREDITS.studio} className="h-9 w-auto opacity-90" draggable={false} />}
              <div>
                <div style={{ color: 'var(--text-main)' }}>{CREDITS.createdBy}</div>
                <div>{CREDITS.studio}</div>
              </div>
            </div>
            <div className="flex-1 text-[10.5px] sm:text-[11px] leading-snug" style={{ color: 'var(--text-dim)' }}>
              {CREDITS.claims.map((c) => (
                <div key={c}>{c}</div>
              ))}
            </div>
            <div className="text-[11px] leading-snug sm:text-right shrink-0" style={{ color: 'var(--text-dim)' }}>
              <div>{copyrightLine()}</div>
              <div>v{APP_BUILD.version}</div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="absolute inset-0" style={{ background: 'linear-gradient(0deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.1) 45%, rgba(0,0,0,0.35) 100%)' }} />
          <div key={`cap-${shot.id}`} className="absolute left-0 right-0 bottom-[12%] px-6 sm:px-16 max-w-[900px] intro-caption">
            <div className="text-[26px] sm:text-[36px] leading-tight" style={{ fontWeight: 500 }}>
              {shot.caption}
            </div>
            {shot.sub && (
              <div className="mt-3 text-[15px] sm:text-[18px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {shot.sub}
              </div>
            )}
          </div>
          <div className="absolute left-6 sm:left-16 bottom-[6%] flex gap-1.5" aria-hidden>
            {INTRO_SHOTS.slice(0, last).map((s, k) => (
              <span key={s.id} className="h-[2px] w-8" style={{ background: k <= i ? 'var(--text-main)' : 'var(--border-strong)' }} />
            ))}
          </div>
          <button
            className="absolute right-4 top-4 sm:right-8 sm:top-6 px-4 py-2 border text-[14px] hover:bg-white hover:text-black"
            style={{ borderColor: 'var(--border-strong)', background: 'rgba(0,0,0,0.5)' }}
            onClick={(e) => {
              e.stopPropagation();
              toTitle();
            }}
            autoFocus
          >
            ข้ามอินโทร (Esc)
          </button>
        </>
      )}
    </div>
  );
}
