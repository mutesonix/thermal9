import { useCallback, useEffect, useMemo, useState } from 'react';
import { SoundEngine } from '../game/audio';
import { NextButton } from './NextButton';
import { evidenceAt, evidenceFor, evidenceUrl } from '../game/evidence';
import { SPEAKER_META, sceneDelivery, storyPortraitUrl, type StoryMood, type StoryScene, type StorySpeaker } from '../game/story';
import { EvidenceOnTable } from './EvidenceCard';

const SEGMENTER =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('th', { granularity: 'grapheme' })
    : null;

function splitGraphemes(text: string): string[] {
  if (SEGMENTER) return Array.from(SEGMENTER.segment(text), (s) => s.segment);
  return Array.from(text);
}

/**
 * Dialogue portrait: character art with the line's expression. Speakers without a face
 * (Nam, news, narrator) and missing files fall back to the PSX / FLIR vector glyph.
 */
export function StoryPortrait({
  speaker,
  mood,
  size = 88,
}: {
  speaker: StorySpeaker;
  mood?: StoryMood;
  /** px, or any CSS length */
  size?: number | string;
}) {
  const meta = SPEAKER_META[speaker];
  const url = storyPortraitUrl(speaker, mood);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url && failedUrl !== url) {
    return (
      <div className="relative shrink-0 overflow-hidden border select-none" style={{ width: size, height: size, borderColor: meta.accent, background: '#15161a' }}>
        <img src={url} alt="" draggable={false} className="block w-full h-full object-cover" onError={() => setFailedUrl(url)} />
      </div>
    );
  }
  return (
    <div
      className="relative shrink-0 overflow-hidden border select-none flex flex-col justify-between"
      style={{
        width: size,
        height: size,
        borderColor: meta.accent,
        background: `radial-gradient(circle at 50% 38%, ${meta.accent}24 0%, #0b0d10 68%, #040507 100%)`,
        imageRendering: 'pixelated',
      }}
      aria-hidden
    >
      {/* Mockup silhouette */}
      <svg viewBox="0 0 64 64" className="w-full h-full">
        {/* Background radar cross */}
        <line x1="0" y1="32" x2="64" y2="32" stroke={meta.accent} strokeOpacity="0.18" strokeWidth="1" />
        <line x1="32" y1="0" x2="32" y2="64" stroke={meta.accent} strokeOpacity="0.18" strokeWidth="1" />
        <circle cx="32" cy="28" r="20" fill="none" stroke={meta.accent} strokeOpacity="0.15" strokeDasharray="2 3" />

        {speaker === 'news' ? (
          <>
            <rect x="14" y="18" width="36" height="24" fill="none" stroke={meta.accent} strokeWidth="2" />
            <path d="M20 30 H28 L31 24 L35 36 L38 30 H44" fill="none" stroke={meta.accent} strokeWidth="2" />
          </>
        ) : speaker === 'nam' ? (
          <>
            <circle cx="32" cy="30" r="14" fill={meta.accent} fillOpacity="0.22" stroke={meta.accent} strokeWidth="1.8" />
            <circle cx="32" cy="30" r="7" fill={meta.accent} fillOpacity="0.45" />
            <path d="M12 30 Q22 14 32 30 T52 30" fill="none" stroke={meta.accent} strokeOpacity="0.7" strokeWidth="1.4" />
          </>
        ) : speaker === 'narrator' ? (
          <>
            <polygon points="32,12 52,32 32,52 12,32" fill="none" stroke={meta.accent} strokeWidth="1.6" />
            <circle cx="32" cy="32" r="4" fill={meta.accent} />
          </>
        ) : (
          <>
            {/* Head + tactical shoulders */}
            <path d="M14 60 V51 Q14 41 32 41 Q50 41 50 51 V60 Z" fill={meta.accent} fillOpacity="0.26" stroke={meta.accent} strokeWidth="1.5" />
            <circle cx="32" cy="26" r="10" fill={meta.accent} fillOpacity="0.32" stroke={meta.accent} strokeWidth="1.5" />
            {/* Visor / eyewear accent per role */}
            {speaker === 'thana' && <rect x="24" y="23" width="16" height="4" fill={meta.accent} />}
            {speaker === 'pakorn' && <path d="M24 24 H30 M34 24 H40" stroke={meta.accent} strokeWidth="2" />}
            {speaker === 'pim' && <rect x="23" y="22" width="18" height="5" fill="#040507" stroke={meta.accent} strokeWidth="1.2" />}
            {speaker === 'sak' && <path d="M22 19 Q32 14 42 19 Z" fill={meta.accent} />}
          </>
        )}
      </svg>

      {/* PSX scanline + dither overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0 1px, transparent 1px 3px), radial-gradient(rgba(255,255,255,0.12) 0.5px, transparent 0.5px)',
          backgroundSize: '100% 3px, 3px 3px',
        }}
      />

      {/* Callsign corner stamp */}
      <div
        className="absolute bottom-0 inset-x-0 px-1 py-0.5 text-[8.5px] font-mono tracking-[0.12em] flex items-center justify-between"
        style={{ background: 'rgba(0,0,0,0.82)', color: meta.accent }}
      >
        <span>{meta.code}</span>
      </div>
    </div>
  );
}

/**
 * Full-screen cutscene or bottom PSX RPG radio dialogue overlay (S3).
 */
export function StorySceneOverlay({
  scene,
  mode,
  onDone,
}: {
  scene: StoryScene;
  mode?: 'cutscene' | 'radio';
  onDone: (choiceId?: string) => void;
}) {
  const delivery = mode ?? (sceneDelivery(scene) === 'radio' ? 'radio' : 'cutscene');
  const [lineIdx, setLineIdx] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [bgFailed, setBgFailed] = useState(false);
  /** the paper is open full width (upright phone) */
  const [zoomed, setZoomed] = useState(false);

  const line = scene.lines[Math.min(lineIdx, Math.max(0, scene.lines.length - 1))];
  const graphemes = useMemo(() => splitGraphemes(line?.th ?? ''), [line?.th]);
  const isComplete = charCount >= graphemes.length;
  const isLastLine = lineIdx >= scene.lines.length - 1;
  const hasChoices = isLastLine && isComplete && !!scene.choices?.length;
  const speakerMeta = line ? SPEAKER_META[line.speaker] : SPEAKER_META.narrator;

  useEffect(() => {
    setLineIdx(0);
    setCharCount(0);
    setBgFailed(false);
    setZoomed(false);
  }, [scene.id]);

  // Preload every expression in the scene so the portrait never blinks between lines
  useEffect(() => {
    for (const l of scene.lines) {
      const url = storyPortraitUrl(l.speaker, l.mood);
      if (url) new Image().src = url;
    }
    for (const e of evidenceFor(scene.id)) {
      const url = evidenceUrl(e);
      if (url) new Image().src = url;
    }
  }, [scene]);

  useEffect(() => {
    if (scene.music) SoundEngine.playMusic(scene.music, 0.38);
  }, [scene.id, scene.music]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setCharCount(graphemes.length);
      return;
    }
    setCharCount(0);
  }, [lineIdx, scene.id, graphemes.length]);

  useEffect(() => {
    if (charCount >= graphemes.length) return;
    const t = window.setTimeout(() => setCharCount((c) => Math.min(graphemes.length, c + 1)), 22);
    return () => window.clearTimeout(t);
  }, [charCount, graphemes.length]);

  const advance = useCallback(() => {
    if (!isComplete) {
      setCharCount(graphemes.length);
      return;
    }
    if (!isLastLine) {
      setLineIdx((i) => i + 1);
      setCharCount(0);
      return;
    }
    if (!scene.choices?.length) onDone();
  }, [isComplete, graphemes.length, isLastLine, scene.choices, onDone]);

  // Skipping a scene that ends in a choice goes to the choice: it is never picked for the player
  const skip = useCallback(() => {
    if (!scene.choices?.length) {
      onDone();
      return;
    }
    const last = Math.max(0, scene.lines.length - 1);
    if (lineIdx !== last) setLineIdx(last);
    else setCharCount(graphemes.length);
  }, [scene, lineIdx, graphemes.length, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (zoomed && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setZoomed(false);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        skip();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (hasChoices) return;
        advance();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [advance, hasChoices, skip, zoomed]);

  const visibleText = graphemes.slice(0, charCount).join('');
  const showFullCutscene = delivery === 'cutscene';
  const hasBgMedia = Boolean(scene.bg && !bgFailed);
  const evidence = evidenceAt(scene.id, lineIdx);

  return (
    <div
      className={`fixed inset-0 z-[96] select-none flex flex-col justify-end transition-[padding] duration-300 ${
        evidence?.kind === 'paper' ? 'desk:pl-[calc(var(--sheet)+1.5rem)]' : ''
      } ${
        showFullCutscene ? (hasBgMedia ? 'bg-black' : 'bg-black/25') : 'bg-black/15'
      }`}
      // --sheet: width of an A4 page between the two letterbox bars
      style={{ fontFamily: 'var(--font-ui)', ['--sheet' as string]: 'min(calc((86vh - 32px) * 0.707), 640px)' }}
      onClick={() => {
        if (!hasChoices) advance();
      }}
    >
      {/* Letterbox framing & optional custom cutscene image/video */}
      {showFullCutscene && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {hasBgMedia &&
            (scene.bg!.endsWith('.mp4') ? (
              <video
                key={scene.bg}
                src={scene.bg}
                className="w-full h-full object-cover opacity-85"
                autoPlay
                muted
                playsInline
                loop
                onError={() => setBgFailed(true)}
              />
            ) : (
              <img src={scene.bg} alt="" className="intro-kenburns w-full h-full object-cover opacity-85" onError={() => setBgFailed(true)} />
            ))}
          {/* Letterbox bars */}
          <div className="tac-bar-top absolute top-0 inset-x-0 h-[7vh] bg-black/95 border-b border-white/10 flex items-center justify-between px-4 sm:px-8">
            <span className="font-mono text-[10px] tracking-[0.22em]" style={{ color: 'var(--signal-amber)' }}>
              THERMAL-9 // {scene.subject ?? scene.id.toUpperCase()}
            </span>
            <button
              type="button"
              className="tp-chip pointer-events-auto"
              onClick={(e) => {
                e.stopPropagation();
                skip();
              }}
            >
              ESC · SKIP
            </button>
          </div>
          <div className="tac-bar-bottom absolute bottom-0 inset-x-0 h-[7vh] bg-black/95 border-t border-white/10" />
        </div>
      )}

      {/* The paper or photo being talked about. No room for it on a phone held sideways: it stays readable in Comms */}
      {evidence && <EvidenceOnTable key={evidence.id} item={evidence} zoomed={zoomed} onZoom={setZoomed} />}

      {/* PSX RPG Codec / Dialogue box */}
      <div
        className="relative z-10 w-full max-w-[920px] mx-auto px-3 sm:px-6 pb-4 sm:pb-8"
        data-dialogue
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          key={scene.id}
          className="tac-drop border p-3.5 sm:p-5 shadow-2xl"
          style={{
            background: 'rgba(6, 8, 10, 0.96)',
            borderColor: speakerMeta.accent,
            transition: 'border-color 0.25s',
            boxShadow: `0 0 0 1px rgba(255,255,255,0.08), inset 0 0 28px rgba(0,0,0,0.9)`,
          }}
        >
          {/* Header strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b" style={{ borderColor: 'var(--border-hair)' }}>
            <div className="flex items-center gap-2">
              <span
                className="px-1.5 py-0.5 text-[10px] font-mono tracking-[0.16em]"
                style={{ background: `${speakerMeta.accent}24`, color: speakerMeta.accent, border: `1px solid ${speakerMeta.accent}66` }}
              >
                {delivery === 'radio' ? 'COMMS · RADIO' : 'FEED · CUTSCENE'}
              </span>
              {scene.subject && (
                <span className="text-[11px] font-mono tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                  {scene.subject}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tracking-[0.16em]" style={{ color: 'var(--text-dim)' }}>
                {String(lineIdx + 1).padStart(2, '0')}/{String(scene.lines.length).padStart(2, '0')}
              </span>
              {!showFullCutscene && (
                <button type="button" className="tp-chip" onClick={() => onDone()}>
                  ESC · SKIP
                </button>
              )}
            </div>
          </div>

          {/* Portrait + Text body */}
          <div
            className="flex flex-col sm:flex-row items-start gap-3.5 sm:gap-5 cursor-pointer"
            onClick={() => {
              if (!hasChoices) advance();
            }}
          >
            {/* keyed: whoever takes over the talking slides in */}
            <div key={line?.speaker} className="tac-left shrink-0">
              <StoryPortrait speaker={line?.speaker ?? 'narrator'} mood={line?.mood} size="clamp(84px, 9vw, 116px)" />
            </div>
            <div className="flex-1 min-w-0 w-full">
              <div key={line?.speaker} className="tac-wipe flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="text-[16px] sm:text-[18px] font-semibold" style={{ color: speakerMeta.accent }}>
                  {speakerMeta.name}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {speakerMeta.role}
                </span>
              </div>
              <p className="mt-2 text-[15px] sm:text-[17px] leading-relaxed min-h-[3.2em]" style={{ color: 'var(--text-main)' }}>
                {visibleText}
                {!isComplete && <span className="inline-block w-2 h-4 ml-1 align-middle animate-pulse" style={{ background: speakerMeta.accent }} />}
              </p>
            </div>
          </div>

          {/* Choices or Continue prompt */}
          {hasChoices ? (
            <div className="mt-4 pt-3 border-t flex flex-wrap gap-2.5" style={{ borderColor: 'var(--border-hair)' }}>
              {scene.choices!.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onDone(ch.id)}
                  data-feel="go"
                  style={{ ['--i' as string]: idx * 2 }}
                  className={idx === 0 ? 'tac-up tp-chip px-4 py-2 text-[13px]' : 'tac-up aaa-btn-amber px-4 py-2 text-[13px]'}
                >
                  {ch.th}
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-3 pt-3 border-t flex justify-end" style={{ borderColor: 'var(--border-hair)' }}>
              <NextButton className="w-full sm:w-[230px]" hotkey="Space" ready={isComplete} arrow={!(isComplete && isLastLine)} onClick={advance}>
                {!isComplete ? 'แสดงทั้งหมด' : isLastLine ? 'จบบทสนทนา' : 'ต่อไป'}
              </NextButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
