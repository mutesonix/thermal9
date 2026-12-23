import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { openLink } from '../feedback';
import { SoundEngine } from '../game/audio';
import { ARSENIC_STANDARD, FACTS_AS_OF, LATEST_ROUND, PEAK, PEOPLE, READ_MORE, timesOverStandard } from '../game/realFacts';
import { RIVER_CAPTION, RiverBackdrop } from './RiverBackdrop';

const PAGES = 4;
/** right end of the bars, mg/L */
const SCALE_MAX = 0.025;
const pct = (v: number) => `${(v / SCALE_MAX) * 100}%`;

function Source({ text, url }: { text: string; url: string }) {
  return (
    <button
      type="button"
      className="block text-left text-[12px] lg:text-[14px] short:text-[12px] leading-snug underline-offset-2 hover:underline"
      style={{ color: '#a9a9a5' }}
      onClick={(e) => {
        e.stopPropagation();
        void openLink(url);
      }}
    >
      ที่มา: {text}
    </button>
  );
}

function QrCode({ url }: { url: string }) {
  const { n, d } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const size = qr.getModuleCount();
    let path = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { n: size, d: path };
  }, [url]);
  // four empty modules all round: scanners need them
  return (
    <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} className="block w-full h-full" shapeRendering="crispEdges" role="img" aria-label={`QR ไปที่ ${url}`}>
      <rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

function Rivers() {
  const total = LATEST_ROUND.rivers.reduce((s, r) => s + r.points, 0);
  return (
    <div className="space-y-4 short:space-y-1.5">
      <h2 className="tac-up text-[clamp(20px,3.4vw,42px)] short:text-[21px] font-medium leading-tight">
        พบสารหนูเกินมาตรฐาน {total} จุด ในแม่น้ำ 4 สายทางเหนือ
      </h2>
      <p className="tac-up text-[14px] lg:text-[17px] short:text-[13px]" style={{ ['--i' as string]: 3, color: '#c9c9c5' }}>
        เก็บตัวอย่าง {LATEST_ROUND.sampled} · ค่าสูงสุดของแต่ละสาย หน่วยมิลลิกรัมต่อลิตร
      </p>
      <div className="relative pt-6 short:pt-5">
        {LATEST_ROUND.rivers.map((r, i) => (
          <div key={r.river} className="tac-up grid grid-cols-[minmax(104px,0.3fr)_1fr] gap-3 items-center py-2 short:py-0" style={{ ['--i' as string]: 6 + i * 3 }}>
            <div className="leading-tight">
              <div className="text-[16px] lg:text-[21px] short:text-[15px]">{r.river}</div>
              <div className="text-[12px] lg:text-[14px] short:text-[12px]" style={{ color: '#a9a9a5' }}>เกิน {r.points} จุด</div>
            </div>
            <div className="relative h-7">
              <div className="tac-grow absolute inset-y-2 left-0 rounded-r-[4px]" style={{ ['--i' as string]: 6 + i * 3, width: pct(r.max), background: `linear-gradient(90deg, #7d7d79 ${(ARSENIC_STANDARD / r.max) * 100}%, #f5f5f2 0)` }} />
              <span className="absolute top-1/2 -translate-y-1/2 pl-2 text-[15px] lg:text-[20px] short:text-[15px] tabular-nums whitespace-nowrap hidden sm:block" style={{ left: pct(r.max) }}>{r.label}</span>
              <span className="absolute -top-2.5 right-0 text-[13px] tabular-nums whitespace-nowrap sm:hidden">{r.label}</span>
            </div>
          </div>
        ))}
        {/* the standard, drawn over the same column as the bars */}
        <div className="absolute inset-0 grid grid-cols-[minmax(104px,0.3fr)_1fr] gap-3 pointer-events-none">
          <span />
          <div className="relative">
            <div className="absolute top-5 bottom-0 w-px" style={{ left: pct(ARSENIC_STANDARD), background: '#e0685f' }} />
            <div className="absolute top-0 -translate-x-1/2 text-[12px] lg:text-[14px] short:text-[12px] whitespace-nowrap" style={{ left: pct(ARSENIC_STANDARD) }}>มาตรฐาน {ARSENIC_STANDARD.toFixed(3)}</div>
          </div>
        </div>
      </div>
      <p className="text-[12px] lg:text-[14px] short:text-[12px]" style={{ color: '#c9c9c5' }}>เป็นค่าน้ำผิวดินในแม่น้ำ ไม่ใช่ค่าน้ำประปา</p>
      <Source text={LATEST_ROUND.source} url={LATEST_ROUND.sourceUrl} />
    </div>
  );
}

function Peak() {
  return (
    <div className="grid gap-7 short:gap-4 sm:grid-cols-2">
      <div className="tac-up space-y-2">
        <div className="text-[14px]" style={{ color: '#c9c9c5' }}>{PEAK.river} · {PEAK.sampled}</div>
        <div className="tp-display tac-stamp text-[clamp(60px,11vw,120px)] short:text-[64px]">{timesOverStandard(PEAK.value)} เท่า</div>
        <p className="text-[16px] lg:text-[20px] short:text-[15px] leading-relaxed">
          ของค่ามาตรฐานสารหนู ตรวจพบสูงสุด {PEAK.value} มิลลิกรัมต่อลิตร รอบพฤศจิกายนลดลงมากแล้ว แต่ยังเกินมาตรฐานทั้ง 3 จุดที่ตรวจ
        </p>
        <Source text={PEAK.source} url={PEAK.sourceUrl} />
      </div>
      <div className="tac-up space-y-2" style={{ ['--i' as string]: 22 }}>
        <div className="text-[14px]" style={{ color: '#c9c9c5' }}>อำเภอแม่สาย จังหวัดเชียงราย</div>
        <div className="tp-display text-[clamp(60px,11vw,120px)] short:text-[64px]">{PEOPLE.households}+</div>
        <p className="text-[16px] lg:text-[20px] short:text-[15px] leading-relaxed">
          ครัวเรือนได้รับผลกระทบ หลังประปาหมู่บ้าน {PEOPLE.waterSystems} แห่งต้องหยุดจ่ายน้ำ ตามรายงานข่าว
        </p>
        <Source text={PEOPLE.source} url={PEOPLE.sourceUrl} />
      </div>
    </div>
  );
}

/**
 * The last thing in the game: real figures about the rivers in the north, kept apart from the fiction.
 * Text, numbers, link and photo live in src/game/realFacts.ts. Preview: ?ending=facts
 */
export function RealFacts({ onDone }: { onDone: () => void }) {
  const [page, setPage] = useState(0);
  const shownAt = useRef(0);
  const last = page === PAGES - 1;

  useEffect(() => {
    SoundEngine.playMusic('elegy', 0.28);
  }, []);
  useEffect(() => {
    shownAt.current = performance.now();
  }, [page]);

  const next = useCallback(() => {
    // a tap left over from the scene before must not skip a page
    if (performance.now() - shownAt.current < 700) return;
    setPage((p) => Math.min(p + 1, PAGES - 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') onDone();
      else if ((e.key === ' ' || e.key === 'Enter') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, onDone]);

  return (
    <div className="fixed inset-0 z-[96] bg-[#040507] select-none overflow-hidden" style={{ fontFamily: 'var(--font-ui)', color: '#f5f5f2' }} onClick={next}>
      <div className="absolute inset-0 transition-opacity duration-[2400ms]" style={{ opacity: page === 0 ? 0.5 : 0.9 }}>
        <RiverBackdrop />
      </div>
      <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(4,5,7,0.82), rgba(4,5,7,0.6) 60%, rgba(4,5,7,0.15))' }} />
      <div className="sensor-overlay absolute inset-0" />

      <div className="absolute inset-0 overflow-y-auto">
        <div className="min-h-full flex flex-col justify-center mx-auto w-full max-w-[1240px] px-6 sm:px-10 pt-8 pb-24 short:pt-4 short:pb-16">
          <div key={page}>
            {page === 0 && (
              <div className="space-y-6">
                <p className="tac-up text-[clamp(18px,2.6vw,26px)]" style={{ color: '#c9c9c5' }}>เรื่องที่คุณเพิ่งเล่นจบ เป็นเรื่องแต่ง</p>
                <p className="tac-up text-[clamp(28px,5.2vw,56px)] font-medium leading-[1.25]" style={{ ['--i' as string]: 34 }}>
                  แต่แม่น้ำที่มีสารหนู<br />เกินมาตรฐาน มีอยู่จริง
                </p>
              </div>
            )}
            {page === 1 && <Rivers />}
            {page === 2 && <Peak />}
            {last && (
              <div className="grid gap-7 short:gap-5 sm:grid-cols-[1fr_auto] short:grid-cols-[1fr_auto] items-center">
                <div className="tac-up space-y-4">
                  <h2 className="text-[clamp(24px,4vw,42px)] font-medium leading-[1.3]">เรื่องในเกมจบแล้ว<br />เรื่องของแม่น้ำยังไม่จบ</h2>
                  <p className="text-[16px] lg:text-[20px] short:text-[15px] leading-relaxed max-w-[46ch]" style={{ color: '#dcdcd8' }}>
                    ตัวเลขเหล่านี้เปลี่ยนไปทุกรอบที่ตรวจ สแกนเพื่อดูผลล่าสุดจากหน่วยงานที่ตรวจน้ำโดยตรง
                  </p>
                  <p className="text-[12px] lg:text-[14px] short:text-[12px]" style={{ color: '#a9a9a5' }}>ข้อมูลในหน้านี้รวบรวมถึงวันที่ {FACTS_AS_OF}</p>
                  <div className="flex flex-wrap gap-3 pt-1" onClick={(e) => e.stopPropagation()}>
                    <button type="button" data-feel="go" className="aaa-btn-amber tac-go px-5 py-2.5 text-[14px]" onClick={onDone}>กลับหน้าหลัก</button>
                    <button type="button" className="aaa-btn px-5 py-2.5 text-[14px]" onClick={() => void openLink(READ_MORE.url)}>เปิดลิงก์</button>
                  </div>
                </div>
                <div className="tac-up w-[180px] lg:w-[240px] short:w-[150px] space-y-2" style={{ ['--i' as string]: 6 }}>
                  <div className="aspect-square"><QrCode url={READ_MORE.url} /></div>
                  <p className="text-[12px] lg:text-[14px] short:text-[12px] leading-snug" style={{ color: '#c9c9c5' }}>{READ_MORE.label}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 px-6 sm:px-10 py-4 short:py-2 flex items-center justify-between gap-4 text-[12px] lg:text-[14px] short:text-[12px]" style={{ color: '#a9a9a5', background: 'linear-gradient(0deg, rgba(4,5,7,0.95), transparent)' }}>
        <span>{RIVER_CAPTION}</span>
        {!last && (
          <span className="flex items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="py-2" onClick={onDone}>ข้าม</button>
            <button type="button" className="py-2 text-[14px]" style={{ color: '#f5f5f2' }} onClick={next}>ต่อไป ▶</button>
          </span>
        )}
      </div>
    </div>
  );
}
