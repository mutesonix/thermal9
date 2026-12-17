import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Game intro: a short sequence of shots with one caption each, skippable at any time.
 * Media slots: drop files into public/intro/ named shot1.mp4 … shot5.mp4 (or .jpg / .webp). A shot with
 * no file falls back to a drawn placeholder (a slow thermal sweep), so the intro works before the art exists.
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
  { id: 'shot5', media: ['/intro/shot5.mp4', '/intro/shot5.webp', '/intro/shot5.jpg'], caption: 'Operation Reclaim', sub: 'ยึดเมืองคืนทีละเขต แล้วเผารังให้สิ้นซาก', seconds: 5 },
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

export function IntroSequence({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [mediaIdx, setMediaIdx] = useState(0);
  const shot = INTRO_SHOTS[i];
  const timer = useRef<number | null>(null);
  const finish = useCallback(() => {
    markIntroSeen();
    onDone();
  }, [onDone]);
  const next = useCallback(() => {
    if (i + 1 >= INTRO_SHOTS.length) finish();
    else {
      setI(i + 1);
      setMediaIdx(0);
    }
  }, [i, finish]);

  useEffect(() => {
    timer.current = window.setTimeout(next, shot.seconds * 1000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [shot, next]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [finish, next]);

  const src = shot.media[mediaIdx];
  const fail = () => setMediaIdx((m) => m + 1);
  return (
    <div className="fixed inset-0 z-[95] bg-black select-none" style={{ fontFamily: 'var(--font-ui)' }} onClick={next}>
      {src ? (
        src.endsWith('.mp4') ? (
          <video key={src} src={src} className="absolute inset-0 w-full h-full object-cover intro-media" autoPlay muted playsInline onError={fail} />
        ) : (
          <img key={src} src={src} alt="" className="absolute inset-0 w-full h-full object-cover intro-media intro-kenburns" onError={fail} />
        )
      ) : (
        <div key={shot.id} className="absolute inset-0 intro-placeholder" aria-hidden />
      )}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(0deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.1) 45%, rgba(0,0,0,0.35) 100%)' }} />
      <div key={`cap-${shot.id}`} className="absolute left-0 right-0 bottom-[12%] px-6 sm:px-16 max-w-[900px] intro-caption">
        <div className={i === INTRO_SHOTS.length - 1 ? 'tp-display text-[48px] sm:text-[72px] leading-none' : 'text-[26px] sm:text-[36px] leading-tight'} style={{ fontWeight: 500 }}>
          {shot.caption}
        </div>
        {shot.sub && (
          <div className="mt-3 text-[15px] sm:text-[18px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {shot.sub}
          </div>
        )}
      </div>
      <div className="absolute left-6 sm:left-16 bottom-[6%] flex gap-1.5" aria-hidden>
        {INTRO_SHOTS.map((s, k) => (
          <span key={s.id} className="h-[2px] w-8" style={{ background: k <= i ? 'var(--text-main)' : 'var(--border-strong)' }} />
        ))}
      </div>
      <button
        className="absolute right-4 top-4 sm:right-8 sm:top-6 px-4 py-2 border text-[14px] hover:bg-white hover:text-black"
        style={{ borderColor: 'var(--border-strong)', background: 'rgba(0,0,0,0.5)' }}
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
        autoFocus
      >
        ข้ามอินโทร (Esc)
      </button>
    </div>
  );
}
