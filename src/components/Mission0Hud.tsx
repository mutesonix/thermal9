import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../game/engine';
import { MISSION0_CRASH, MISSION0_STAGE_PLACE } from '../game/mission0';
import { markSeen, scenesFor } from '../game/story';
import type { UISnapshot } from '../game/types';
import { IntroSequence } from './IntroSequence';
import { StorySceneOverlay } from './StoryScene';

/**
 * Mission 0 HUD (Tawan, round 2): the main C2 HUD is hidden for the tutorial; this keeps only the objective,
 * the two things the player does (point targets for Thana, throw a grenade) and the tutorial buttons.
 * After boarding the Huey everything is a cutscene: letterbox, shaking + blurred picture, no input. When the
 * Huey is down, Thana blacks out (eyelids close), a short narration tells what happened, the intro clips play
 * without text, then the game moves on to the FOB.
 */
const NARRATION = [
  'ธนาลืมตาขึ้นมา มือข้างที่จับดาวไว้ว่างเปล่า',
  'ไม่มีเลือด ไม่มีร่าง มีแค่รอยลากบนถนน ที่มุ่งลงไปใต้ดิน',
  'สามวันต่อมา ศบฟ. ยื่นข้อเสนอเดียวให้เขา: ยึดเมืองคืนมา แล้วจะได้เธอคืน',
  'เขาตอบตกลง โดยไม่ถามสักคำว่า ทำไมต้องเป็นเขา',
];

type After = 'eyes' | 'narration' | 'intro';

export function Mission0Hud({
  snap,
  engine,
  hold = false,
  onMission0Complete,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  /** the chapter card is still up: keep the opening dialogue back until it has faded */
  hold?: boolean;
  onMission0Complete: () => void;
}) {
  const m0 = snap.mission0;
  const [after, setAfter] = useState<After | null>(null);
  const crashBeat = m0?.pendingBeat === 'heli_crash';
  useEffect(() => {
    if (crashBeat && after === null) setAfter('eyes');
  }, [crashBeat, after]);

  // no input during the cutscene (the canvas, hot keys and wheel all stop)
  const cutscene = !!m0 && m0.stage === 'done';
  useEffect(() => {
    if (!cutscene) return;
    const block = (e: Event) => {
      if (e instanceof KeyboardEvent && after === 'intro') return; // the intro handles its own Esc
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    window.addEventListener('keydown', block, true);
    window.addEventListener('wheel', block, { capture: true, passive: false });
    return () => {
      window.removeEventListener('keydown', block, true);
      window.removeEventListener('wheel', block, true);
    };
  }, [cutscene, after]);

  if (!m0) return null;

  const finishCrash = () => {
    const scene = scenesFor({ kind: 'mission0', beat: 'heli_crash' })[0];
    if (scene) markSeen(scene.id);
    engine.ackMission0Beat();
    onMission0Complete();
  };

  if (cutscene) {
    return (
      <>
        <CrashCutscene crashT={m0.crashT ?? 0} dark={after !== null} />
        {after === 'eyes' && <EyesClose onDone={() => setAfter('narration')} />}
        {after === 'narration' && <Narration onDone={() => setAfter('intro')} />}
        {after === 'intro' && <IntroSequence bare onDone={finishCrash} />}
      </>
    );
  }

  const beatScene = m0.pendingBeat && !hold ? scenesFor({ kind: 'mission0', beat: m0.pendingBeat })[0] ?? null : null;
  const frags = snap.grenades?.frag ?? 0;
  const armed = snap.armedSupport === 'frag';

  return (
    <>
      <div
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[65] w-[min(92vw,560px)] px-3 py-2 border pointer-events-auto m0-hud"
        style={{ fontFamily: 'var(--font-ui)', background: 'rgba(6, 8, 10, 0.72)', borderColor: 'rgba(232,163,61,0.55)' }}
      >
        <div className="text-[10px] font-mono tracking-[0.16em]" style={{ color: 'var(--signal-amber)' }}>
          MISSION 0 · {MISSION0_STAGE_PLACE[m0.stage] || 'คืนแรก'}
        </div>
        <div key={m0.objectiveTh} className="tac-wipe text-[13px] sm:text-[14px] font-medium mt-0.5" style={{ color: 'var(--text-main)' }}>
          {m0.objectiveTh}
        </div>

        {m0.stage === 'hospital_start' && !m0.pendingBeat && (
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" className="tp-chip px-3 py-1.5" onClick={() => engine.setOptic(snap.optic === 'whot' ? 'bhot' : 'whot')}>
              {m0.thermalToggled ? `กล้อง ${snap.optic.toUpperCase()} ✓` : 'ลองสลับกล้อง WHOT / BHOT'}
            </button>
            <button type="button" data-feel="go" className="aaa-btn-amber tac-go px-3.5 py-1.5 text-[11px] tracking-[0.12em]" onClick={() => engine.advanceMission0FromHospital()}>
              พาดาวหนี ▶
            </button>
          </div>
        )}

        {m0.stage === 'intersection_prep' && !m0.pendingBeat && (
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" data-feel="go" className="aaa-btn-amber tac-go px-3.5 py-1.5 text-[11px] tracking-[0.12em]" onClick={() => engine.placeMission0Sandbags()}>
              วางกระสอบทราย ▶
            </button>
          </div>
        )}

        {m0.stage === 'heli_extract' && (
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono" style={{ color: 'var(--signal-amber)' }}>
              <span>ขึ้น ฮ.</span>
              <span>{(m0.extractLeft ?? m0.extractTotal).toFixed(1)}s</span>
            </div>
            <div className="h-1 bg-white/10 mt-1 overflow-hidden">
              <div
                className="h-full transition-all"
                style={{ width: `${Math.round(((m0.extractTotal - (m0.extractLeft ?? m0.extractTotal)) / m0.extractTotal) * 100)}%`, background: 'var(--signal-amber)' }}
              />
            </div>
          </div>
        )}
      </div>

      {/* the only controls: point targets (Thana shoots them) and a grenade */}
      {!m0.pendingBeat && m0.stage !== 'hospital_start' && (
        <div className="tac-up fixed bottom-5 left-1/2 -translate-x-1/2 z-[65] flex items-center gap-2 pointer-events-auto" style={{ fontFamily: 'var(--font-ui)' }}>
          <div className="px-3 py-2 border text-[12px]" style={{ background: 'rgba(6,8,10,0.72)', borderColor: 'var(--border-hair)', color: 'var(--text-muted)' }}>
            <span style={{ color: 'var(--text-main)' }}>คลิกซ้ายค้าง</span> ชี้เป้าให้ธนายิง
          </div>
          <button
            type="button"
            disabled={frags <= 0}
            onClick={() => engine.armGrenade('frag')}
            className="px-3.5 py-2 border text-[12px] disabled:opacity-40"
            style={{
              background: armed ? 'rgba(232,163,61,0.25)' : 'rgba(6,8,10,0.72)',
              borderColor: armed ? 'var(--signal-amber)' : 'var(--border-hair)',
              color: armed ? 'var(--signal-amber)' : 'var(--text-main)',
            }}
          >
            <span key={String(armed)} className={armed ? 'tac-drop inline-block' : undefined}>{armed ? 'คลิกจุดที่จะขว้าง' : 'ขว้างระเบิด'}</span> <span className="font-mono opacity-70">G ×{frags}</span>
          </button>
        </div>
      )}

      {beatScene && (
        <StorySceneOverlay
          scene={beatScene}
          onDone={() => {
            markSeen(beatScene.id);
            engine.ackMission0Beat();
          }}
        />
      )}
    </>
  );
}

/** letterbox + shake/blur + subtitles over the live crash, and a full-screen catcher so nothing can be clicked */
function CrashCutscene({ crashT, dark }: { crashT: number; dark: boolean }) {
  const C = MISSION0_CRASH;
  // same words as the m0_heli_crash scene in storyScript.ts; Dao's "ขอโทษนะ" is answered in the ending
  const line =
    crashT >= C.burst + 0.2 && crashT < C.grab - 0.2
      ? { who: 'จ่าศักดิ์', th: 'ผู้พัน! ข้างล่าง!' }
      : crashT >= C.grab - 0.2 && crashT < C.grab + 1
        ? { who: 'ธนา', th: 'ดาว! จับมือพี่ไว้!' }
        : crashT >= C.grab + 1 && crashT < C.impact - 0.2
          ? { who: 'ดาว', th: 'พี่... ดาวขอโทษนะ' }
          : crashT >= C.impact - 0.2 && crashT < C.impact + 1.2
            ? { who: 'ธนา', th: 'ดาว!' }
            : null;
  return (
    <div className="fixed inset-0 z-[90] cursor-none" onPointerDown={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
      <div className="absolute inset-0 m0-cut-blur" style={{ opacity: dark ? 0 : 1 }} />
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,0.7) 100%)' }} />
      <div className="absolute left-0 right-0 top-0 bg-black m0-letterbox" />
      <div className="absolute left-0 right-0 bottom-0 bg-black m0-letterbox" />
      {line && !dark && (
        <div key={line.th} className="absolute left-0 right-0 bottom-[14vh] text-center px-6 intro-caption" style={{ fontFamily: 'var(--font-ui)' }}>
          <span className="text-[12px] tracking-[0.16em] mr-2" style={{ color: 'var(--signal-amber)' }}>
            {line.who}
          </span>
          <span className="text-[20px] sm:text-[24px]" style={{ color: 'var(--text-main)', textShadow: '0 2px 8px #000' }}>
            {line.th}
          </span>
        </div>
      )}
    </div>
  );
}

/** Thana blacks out: the eyelids close, flicker open twice, then shut */
function EyesClose({ onDone }: { onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = window.setTimeout(() => done.current(), 4600);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="fixed inset-0 z-[92] pointer-events-auto">
      <div className="absolute inset-0 m0-eyes-blur" />
      <div className="absolute left-0 right-0 top-0 m0-lid-top" />
      <div className="absolute left-0 right-0 bottom-0 m0-lid-bottom" />
    </div>
  );
}

/** black screen, a few lines of what happened next, one at a time (click to hurry) */
function Narration({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = window.setTimeout(() => (n + 1 >= NARRATION.length ? done.current() : setN(n + 1)), n + 1 >= NARRATION.length ? 4200 : 3600);
    return () => window.clearTimeout(t);
  }, [n]);
  return (
    <div
      className="fixed inset-0 z-[93] bg-black flex items-center justify-center px-8 cursor-pointer"
      style={{ fontFamily: 'var(--font-ui)' }}
      onClick={() => (n + 1 >= NARRATION.length ? done.current() : setN(n + 1))}
    >
      <div key={n} className="max-w-[760px] text-center text-[20px] sm:text-[26px] leading-relaxed m0-narration" style={{ color: 'var(--text-main)' }}>
        {NARRATION[n]}
      </div>
    </div>
  );
}

/** "BANGKOK 2038": fade to black over the menu, the place and year settle in, then the mission fades up */
export function ChapterCard({ onCovered, onDone }: { onCovered: () => void; onDone: () => void }) {
  const [phase, setPhase] = useState<'in' | 'text' | 'textOut' | 'out'>('in');
  const cb = useRef({ onCovered, onDone });
  cb.current = { onCovered, onDone };
  useEffect(() => {
    const ts = [
      window.setTimeout(() => cb.current.onCovered(), 800),
      window.setTimeout(() => setPhase('text'), 1200),
      window.setTimeout(() => setPhase('textOut'), 4400),
      window.setTimeout(() => setPhase('out'), 5400),
      window.setTimeout(() => cb.current.onDone(), 7000),
    ];
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, []);
  return (
    <div
      className="fixed inset-0 z-[200] bg-black flex items-center justify-center select-none m0-card"
      style={{ opacity: phase === 'out' ? 0 : 1, transition: phase === 'out' ? 'opacity 1.5s ease-in-out' : 'opacity 0.7s ease-out', pointerEvents: phase === 'out' ? 'none' : 'auto' }}
    >
      <div
        className="tp-display text-[34px] sm:text-[52px] uppercase"
        style={{
          color: 'var(--text-main)',
          opacity: phase === 'text' ? 1 : 0,
          letterSpacing: phase === 'in' ? '0.42em' : phase === 'text' ? '0.62em' : '0.7em',
          filter: phase === 'text' ? 'blur(0)' : 'blur(6px)',
          transition: 'opacity 1.4s ease-in-out, letter-spacing 4.2s cubic-bezier(0.2,0.6,0.2,1), filter 1.4s ease-in-out',
          paddingLeft: '0.62em',
        }}
      >
        BANGKOK 2038
      </div>
    </div>
  );
}
