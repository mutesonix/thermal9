import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { SoundEngine } from '../game/audio';
import { recordEnding } from '../game/campaign';
import { CREDITS, copyrightLine } from '../game/credits';
import { ENDING_LABEL_TH, epilogueSceneId, resolveEndingOutcome, type EndingChoice, type EndingOutcome } from '../game/ending';
import { markSeen, sceneById } from '../game/story';
import { RealFacts } from './RealFacts';
import { StorySceneOverlay } from './StoryScene';

/** The ending plays on black: no battlefield or menu behind the scenes */
function Backdrop({ children }: { children: ReactNode }) {
  return <div className="fixed inset-0 z-[95] bg-[#040507]">{children}</div>;
}

type EndingStage = 'podium' | 'epilogue' | 'credits' | 'postcredit' | 'facts';

/**
 * Campaign ending sequence (S7):
 * podium choice ("ยิ้มรับเหรียญ" / "พูดความจริง") → epilogue (intel-branched) → credits (Neon Elegy) → "ต้นน้ำ-24" post-credit
 * → real river figures (RealFacts), last so that no fiction follows them.
 */
export function EndingSequence({
  intelFound,
  startAt = 'podium',
  onDone,
}: {
  intelFound: number;
  /** preview only: ?ending=facts */
  startAt?: EndingStage;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<EndingStage>(startAt);
  const [outcome, setOutcome] = useState<EndingOutcome>('smile');

  useEffect(() => {
    SoundEngine.playMusic('elegy', 0.42);
  }, []);

  const advanceCredits = useCallback(() => {
    setStage('postcredit');
  }, []);

  useEffect(() => {
    if (stage !== 'credits') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') setStage('facts');
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        advanceCredits();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, advanceCredits]);

  if (stage === 'podium') {
    const podium = sceneById('hive_end_podium');
    if (!podium) return null;
    return (
      <Backdrop>
        <StorySceneOverlay
          key={podium.id}
          scene={podium}
          onDone={(choiceId) => {
            const choice: EndingChoice = choiceId === 'truth' ? 'truth' : 'smile';
            const resolved = resolveEndingOutcome(choice, intelFound);
            setOutcome(resolved);
            markSeen(podium.id);
            recordEnding(resolved);
            setStage('epilogue');
          }}
        />
      </Backdrop>
    );
  }

  if (stage === 'epilogue') {
    const ep = sceneById(epilogueSceneId(outcome));
    if (!ep) {
      setStage('credits');
      return null;
    }
    return (
      <Backdrop>
        <StorySceneOverlay
          key={ep.id}
          scene={ep}
          onDone={() => {
            markSeen(ep.id);
            setStage('credits');
          }}
        />
      </Backdrop>
    );
  }

  if (stage === 'credits') {
    return (
      <div
        className="fixed inset-0 z-[96] bg-[#040507] flex flex-col items-center justify-center p-6 select-none overflow-y-auto"
        style={{ fontFamily: 'var(--font-ui)' }}
        onClick={advanceCredits}
      >
        <div className="sensor-overlay absolute inset-0 pointer-events-none" />
        <div className="tac-boot relative z-10 max-w-xl w-full border p-6 sm:p-8 text-center space-y-5" style={{ borderColor: 'var(--signal-amber)', background: 'rgba(6,8,10,0.94)' }}>
          <div className="tac-up font-mono text-[11px] tracking-[0.22em]" style={{ color: 'var(--signal-amber)', ['--i' as string]: 4 }}>
            {ENDING_LABEL_TH[outcome]}
          </div>

          <div>
            <img src="/brand/thermal9-logo-white.svg" alt={CREDITS.title} className="h-12 w-auto mx-auto opacity-95" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
            <div className="tp-display tac-stamp text-[38px] leading-none mt-2">{CREDITS.title}</div>
            <div className="text-[13px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {CREDITS.createdBy} · {CREDITS.studio}
            </div>
          </div>

          <div className="tac-up py-3 border-y space-y-1.5 text-[11.5px]" style={{ ['--i' as string]: 8, borderColor: 'var(--border-hair)', color: 'var(--text-muted)' }}>
            {CREDITS.claims.map((c, i) => (
              <p key={i}>{c}</p>
            ))}
            <p style={{ color: 'var(--text-dim)' }}>
              ชื่อสถานที่สมมติ (แม่น้ำกาง), หน่วยงาน (ศบฟ.) ตัวละคร และเหตุการณ์ทั้งหมดในเกมนี้เป็นเรื่องแต่งขึ้นเพื่อความบันเทิงเท่านั้น
            </p>
          </div>

          <div className="tac-alarm inline-block px-3 py-1 border font-mono text-[10.5px] tracking-[0.18em]" style={{ borderColor: 'var(--signal-amber)', color: 'var(--signal-amber)' }}>
            ENDLESS MODE UNLOCKED · {copyrightLine()}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}>
            <button type="button" data-feel="go" className="aaa-btn-amber tac-go px-5 py-2 text-[12px] tracking-[0.14em]" onClick={advanceCredits}>
              ชมฉากหลังเครดิต ▶
            </button>
            <button type="button" className="tp-chip" onClick={() => setStage('facts')}>
              ESC · ข้ามฉากหลังเครดิต
            </button>
          </div>
        </div>
      </div>
    );
  }

  const post = sceneById('hive_end_postcredit');
  if (stage === 'facts' || !post) return <RealFacts onDone={onDone} />;
  return (
    <Backdrop>
      <StorySceneOverlay
        key={post.id}
        scene={post}
        onDone={() => {
          markSeen(post.id);
          setStage('facts');
        }}
      />
    </Backdrop>
  );
}
