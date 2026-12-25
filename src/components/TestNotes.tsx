import { useState } from 'react';
import { Icon, type IconName } from '../art/uiIcons';
import { copyFeedback, deviceInfo, FEEDBACK_EMAIL, sendFeedback, type FeedbackKind, type FeedbackVia } from '../feedback';
import { TEST_STAGE } from '../game/credits';
import { IS_TOUCH } from '../game/device';
import { APP_BUILD } from '../version';
import { AMBER, HAIR, TacAlt, TacBar, TacBlock, TacFrame, TacGo, TacPick, useEsc } from './Tac';

/** the version whose welcome the player asked not to see again */
const HIDE_KEY = 'thermal9.betaWelcomeHidden.v1';
/** 0.34.7 -> 0.34: the last number goes up with every update, and that alone must not bring the welcome back */
const series = (v: string) => v.split('.').slice(0, 2).join('.');

export function testWelcomeWanted(): boolean {
  try {
    return series(localStorage.getItem(HIDE_KEY) ?? '') !== series(APP_BUILD.version);
  } catch {
    return true;
  }
}

const ABOUT: { icon: IconName; text: string }[] = [
  { icon: 'drone', text: 'คุมโดรนกล้องความร้อนเหนือกรุงเทพฯ ปี 2038' },
  { icon: 'squad', text: 'สั่งการทีมทหาร เลือกปืน แต่งปืน เรียกยิงสนับสนุน' },
  { icon: 'fob', text: 'สร้างฐาน แล้วยึดเมืองคืนจากผู้ติดเชื้อทีละเขต' },
];

/**
 * First thing after the loading screen: who made the game, what it is, which test stage it is in, and which version.
 * It comes before the intro, so the button press that closes it also lets the browser play the intro's sound.
 */
export function TestWelcome({ onClose }: { onClose: () => void }) {
  const [hide, setHide] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const close = () => {
    if (hide) {
      try {
        localStorage.setItem(HIDE_KEY, APP_BUILD.version);
      } catch {
        /* storage blocked: it shows again next time */
      }
    }
    onClose();
  };
  useEsc(close, !feedback);
  return (
    <>
      <div className="fixed inset-0 z-[96]" style={{ background: 'linear-gradient(rgba(4,4,4,0.6), rgba(4,4,4,0.6)), url(/intro/shot5-last.jpg) center / cover, #040404' }} />
      <TacFrame size="md" z={97} label="ยินดีต้อนรับสู่ THERMAL-9">
        <TacBar title="Welcome">
          <span className="text-[12px] tracking-[0.12em] px-2 py-0.5 border" style={{ color: AMBER, borderColor: AMBER }}>
            {TEST_STAGE.toUpperCase()}
          </span>
        </TacBar>
        <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll">
          <div className="px-4 sm:px-5 py-5 short:py-3 border-b flex flex-wrap items-end justify-between gap-x-6 gap-y-3" style={HAIR}>
            <img src="/brand/thermal9-logo-white.svg" alt="THERMAL-9" className="h-11 short:h-8 w-auto" draggable={false} />
            <div className="text-right max-sm:text-left">
              <div className="tp-num text-[26px] short:text-[20px] leading-none" style={{ color: AMBER }}>
                v{APP_BUILD.version}
              </div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                {APP_BUILD.build ? `build ${APP_BUILD.build} · ` : ''}
                {APP_BUILD.sha}
              </div>
            </div>
          </div>
          {/* side by side on a phone held sideways, so the test note shows without scrolling */}
          <div className="short:flex short:border-b short:[&>section]:flex-1 short:[&>section]:border-b-0" style={HAIR}>
            <TacBlock title="สวัสดีครับ จาก Sunn Studio">
              <p className="text-[14px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                เราคือผู้พัฒนา THERMAL-9 ขอบคุณที่มาช่วยเทสเกมนี้ครับ
              </p>
            </TacBlock>
            <TacBlock title="เกมนี้เล่นอะไร">
              <ul className="flex flex-col gap-2">
                {ABOUT.map((a) => (
                  <li key={a.icon} className="flex items-center gap-3 text-[14px]">
                    <Icon name={a.icon} size={20} strokeWidth={1.4} color="var(--text-muted)" />
                    {a.text}
                  </li>
                ))}
              </ul>
            </TacBlock>
          </div>
          <TacBlock title={`ตอนนี้อยู่ในช่วง ${TEST_STAGE}`} color={AMBER}>
            <p className="text-[14px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              เกมยังไม่เสร็จ อาจเจอบั๊กหรือจุดที่ยังไม่ลงตัว เจออะไรหรืออยากได้อะไร กดปุ่ม Feedback ที่มุมขวาบนของเมนูหลักได้ตลอดครับ
            </p>
          </TacBlock>
        </div>
        <footer className="shrink-0 border-t px-4 sm:px-5 py-3 short:py-2 flex flex-wrap items-center justify-between gap-3" style={HAIR}>
          <label className="flex items-center gap-2 text-[12.5px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} className="w-4 h-4" style={{ accentColor: AMBER }} />
            ไม่ต้องแสดงอีกจนกว่าจะมีเวอร์ชันใหม่
          </label>
          <div className="flex items-center gap-2 ml-auto">
            <TacAlt icon="mail" className="min-h-[48px]" onClick={() => setFeedback(true)}>
              Feedback
            </TacAlt>
            <TacGo onClick={close}>เข้าเกม ▶</TacGo>
          </div>
        </footer>
      </TacFrame>
      {feedback && <FeedbackPanel onClose={() => setFeedback(false)} />}
    </>
  );
}

const KINDS: { id: FeedbackKind; label: string; icon: IconName }[] = [
  { id: 'bug', label: 'เจอบั๊ก', icon: 'hit' },
  { id: 'idea', label: 'อยากได้ / ไอเดีย', icon: 'flare' },
  { id: 'other', label: 'อื่นๆ', icon: 'mail' },
];
const HINT: Record<FeedbackKind, string> = {
  bug: 'เกิดอะไรขึ้น ตอนนั้นกำลังทำอะไรอยู่ในเกม',
  idea: 'อยากให้เกมมีอะไร หรือปรับตรงไหน',
  other: 'ชอบอะไร ไม่ชอบอะไร บอกได้หมดครับ',
};
const NOTE = {
  filled: 'เปิดอีเมลให้แล้ว กดส่งในหน้านั้นได้เลย ถ้าไม่มีอะไรเปิดขึ้นมา ลองอีกปุ่มหรือกดคัดลอก',
  paste: 'ข้อความยาวเกินลิงก์ เลยคัดลอกไว้ให้แล้ว วางลงในอีเมลที่เปิดขึ้นมาแล้วกดส่งได้เลย',
  failed: `เปิดอีเมลไม่ได้ คัดลอกข้อความแล้วส่งมาที่ ${FEEDBACK_EMAIL} แทนนะครับ`,
  copied: `คัดลอกแล้ว ส่งมาที่ ${FEEDBACK_EMAIL} ได้เลย`,
  uncopied: `คัดลอกไม่ได้ เลือกข้อความเองแล้วส่งมาที่ ${FEEDBACK_EMAIL}`,
};

/** closing the panel keeps what was typed until the game is closed */
let draft: { kind: FeedbackKind; text: string } = { kind: 'bug', text: '' };

export function FeedbackPanel({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState(draft.kind);
  const [text, setText] = useState(draft.text);
  const [note, setNote] = useState<keyof typeof NOTE | null>(null);
  draft = { kind, text };
  useEsc(onClose);
  const empty = !text.trim();
  const send = async (via: FeedbackVia) => setNote(await sendFeedback(via, kind, text));
  // phones have a mail app; many PCs have none set up, so Gmail in the browser comes first there
  const first: FeedbackVia = IS_TOUCH ? 'mail' : 'gmail';
  const second: FeedbackVia = IS_TOUCH ? 'gmail' : 'mail';
  const label = { mail: 'เปิดแอปอีเมล', gmail: 'ส่งด้วย Gmail' };
  return (
    <TacFrame size="md" z={98} label="ส่ง feedback">
      <TacBar back="กลับ" onBack={onClose} title="Feedback" sub="ส่งถึงผู้พัฒนาโดยตรง" />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-4 sm:px-5 py-4 short:py-2 flex flex-col gap-3 short:gap-2">
        <TacPick label="ประเภท" items={KINDS} value={kind} onPick={setKind} />
        <textarea
          autoFocus={!IS_TOUCH}
          aria-label="ข้อความ"
          value={text}
          maxLength={2000}
          placeholder={HINT[kind]}
          onChange={(e) => {
            setText(e.target.value);
            setNote(null);
          }}
          className="select-text shrink-0 w-full h-[180px] short:h-[96px] resize-none border px-3 py-2.5 text-[16px] leading-relaxed aaa-scroll"
          style={{ background: 'rgba(5,6,6,0.8)', borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
        />
        <div className="text-[11.5px] leading-relaxed break-words" style={{ color: 'var(--text-muted)' }}>
          ข้อมูลที่แนบไปด้วย: <span className="whitespace-pre-line">{deviceInfo()}</span>
        </div>
        {note && (
          <p role="status" className="tac-drop border-l-2 pl-3 text-[13px] leading-relaxed" style={{ borderColor: AMBER }}>
            {NOTE[note]}
          </p>
        )}
      </div>
      <footer className="shrink-0 border-t px-4 sm:px-5 py-3 short:py-2 flex flex-wrap items-center gap-2" style={HAIR}>
        <span className="select-text text-[12.5px] mr-auto" style={{ color: 'var(--text-muted)' }}>
          {FEEDBACK_EMAIL}
        </span>
        <TacAlt disabled={empty} className="min-h-[48px]" onClick={() => void copyFeedback(kind, text).then((ok) => setNote(ok ? 'copied' : 'uncopied'))}>
          คัดลอก
        </TacAlt>
        <TacAlt disabled={empty} className="min-h-[48px]" onClick={() => void send(second)}>
          {label[second]}
        </TacAlt>
        <TacGo icon="mail" disabled={empty} onClick={() => void send(first)}>
          {label[first]}
        </TacGo>
      </footer>
    </TacFrame>
  );
}
