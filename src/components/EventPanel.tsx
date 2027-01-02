import { useEffect, useState } from 'react';
import { ClassIcon } from '../art/classIcon';
import { OpIcon } from '../art/opGlyphs';
import { SAK_CALLSIGN } from '../game/campaign';
import type { GameEngine } from '../game/engine';
import { EVENTS, PIM_CALLS, eventHalts, type EventState } from '../game/events';
import { SPEAKER_META, storyPortraitUrl } from '../game/story';
import type { UISnapshot } from '../game/types';
import { soldierName } from './hud/soldierName';
import { TacGo } from './Tac';

const AMBER = 'var(--signal-amber)';
const FRAME = 'tp-frame tac-up pointer-events-auto w-full max-w-[620px] border';
const frameStyle = { borderColor: AMBER, background: 'rgba(6,7,7,0.95)', fontFamily: 'var(--font-ui)' };
const PLACE = 'fixed inset-x-0 bottom-[120px] short:bottom-2 z-[45] flex justify-center px-3 pointer-events-none';

/**
 * Something on the way that is not the mission (events.ts): the fight waits, and the player gets involved or goes on.
 * Keys 1 and 2, Space goes on. Dr. Pim's call afterwards is read one line at a time.
 */
export function EventPanel({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const e = snap.sideOp?.event;
  if (!e) return null;
  if (e.stage === 'ask') return <Ask snap={snap} engine={engine} e={e} />;
  if (e.stage === 'tell') return <Call engine={engine} e={e} />;
  if (e.id === 'storm') return e.stage === 'storm' && e.timer < 7 ? <StormWarning snap={snap} /> : null;
  if (e.stage !== 'work' && e.stage !== 'hold') return null;
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-[205px] short:bottom-[92px] z-30 w-[min(320px,88vw)] hud-panel px-3 py-2.5 pointer-events-none">
      <div className="flex justify-between text-[13px]">
        <span>{EVENTS[e.id].busy}</span>
        <span className="tabular-nums" style={{ color: AMBER }}>
          {Math.ceil(e.left)} วิ
        </span>
      </div>
      <div className="h-[5px] mt-2" style={{ background: 'rgba(255,255,255,0.13)' }}>
        <div className="h-full" style={{ width: `${Math.min(100, (1 - e.left / Math.max(0.1, e.total)) * 100)}%`, background: AMBER }} />
      </div>
    </div>
  );
}

/** Sak (or the first of the squad) and his portrait, for whoever speaks for the team */
function speaker(snap: UISnapshot, mood: (typeof EVENTS)[keyof typeof EVENTS]['mood']) {
  const sak = snap.operators.some((o) => o.callsign === SAK_CALLSIGN);
  const op = snap.operators[0];
  return { op, face: sak ? storyPortraitUrl('sak', mood) : null, name: sak ? SPEAKER_META.sak.name : op ? soldierName(op.callsign).short : '' };
}

/** the storm is here: what it does to both sides. The fight goes on behind it, nothing to press.
 *  A phone held sideways has no room for it: there the line in the op panel says the same */
function StormWarning({ snap }: { snap: UISnapshot }) {
  const def = EVENTS.storm;
  const { op, face, name } = speaker(snap, def.mood);
  return (
    <div className={`${PLACE} short:hidden`}>
      <div role="status" className={FRAME.replace('pointer-events-auto', 'pointer-events-none').replace('max-w-[620px]', 'max-w-[520px]')} style={frameStyle}>
        <div className="px-4 py-3 flex items-center gap-4">
          <span className="shrink-0 w-[56px] h-[56px] flex items-center justify-center border overflow-hidden" style={{ borderColor: 'var(--border-strong)', color: AMBER }}>
            {face ? <img src={face} alt="" className="w-full h-full object-cover object-top" /> : op ? <ClassIcon cls={op.unitClass} size={28} /> : <OpIcon name={def.icon} size={28} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[18px] leading-tight flex items-center gap-2">
              <span style={{ color: AMBER }}>
                <OpIcon name={def.icon} size={20} />
              </span>
              {def.th}
              <span className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                {def.busy}
              </span>
            </div>
            <div className="text-[14px] mt-1 leading-snug">
              <span style={{ color: 'var(--text-muted)' }}>{name}</span> {def.line}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Ask({ snap, engine, e }: { snap: UISnapshot; engine: GameEngine; e: EventState }) {
  const def = EVENTS[e.id];
  const noKit = e.id === 'stray' && snap.medkits <= 0;
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const go = ev.key === '1' ? true : ev.key === '2' || ev.key === ' ' ? false : null;
      if (go === null || (go && noKit)) return;
      ev.preventDefault();
      ev.stopPropagation();
      engine.chooseEvent(go);
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [engine, noKit]);
  const team = speaker(snap, def.mood);
  const op = team.op;
  const face = def.who === 'team' ? team.face : null;
  const name = def.who === 'civ' ? 'พลเรือน' : team.name;
  if (!def.go || !def.pass) return null;
  return (
    <div className={PLACE}>
      <div role="dialog" aria-label={def.th} className={FRAME} style={frameStyle}>
        <div className="px-4 pt-3 pb-3 short:py-2 flex items-center gap-4">
          <span className="shrink-0 w-[64px] h-[64px] short:w-[52px] short:h-[52px] flex items-center justify-center border overflow-hidden" style={{ borderColor: 'var(--border-strong)', color: AMBER }}>
            {face ? <img src={face} alt="" className="w-full h-full object-cover object-top" /> : def.who === 'civ' || !op ? <OpIcon name={def.icon} size={32} /> : <ClassIcon cls={op.unitClass} size={30} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[19px] leading-tight flex items-center gap-2">
              <span style={{ color: AMBER }}>
                <OpIcon name={def.icon} size={20} />
              </span>
              {def.th}
            </div>
            <div className="text-[14px] mt-1.5 short:mt-1 leading-snug">
              <span style={{ color: 'var(--text-muted)' }}>{name}</span> {def.line}
            </div>
          </div>
        </div>
        <div className="border-t px-4 py-3 short:py-2 grid grid-cols-2 gap-2" style={{ borderColor: 'var(--border-hair)' }}>
          {[
            { n: 1, go: true, th: def.go.th, effect: noKit ? 'ไม่มีชุดปฐมพยาบาลเหลือแล้ว' : def.go.effect(snap.wave), off: noKit },
            { n: 2, go: false, th: def.pass.th, effect: def.pass.effect, off: false },
          ].map((o) => (
            <button key={o.n} type="button" disabled={o.off} onClick={() => engine.chooseEvent(o.go)} className="tp-item px-3 py-2.5 short:py-2 flex items-start gap-3 text-left min-h-[48px]">
              <span className="tp-num text-[17px] hidden sm:block short:hidden" style={{ color: 'var(--text-dim)' }}>
                {o.n}
              </span>
              <span className="min-w-0 leading-snug">
                <span className="block text-[15px]" style={{ color: o.go && !o.off ? AMBER : undefined }}>
                  {o.th}
                </span>
                <span className="block text-[12.5px] mt-0.5" style={{ color: o.off ? 'var(--signal-danger)' : 'var(--text-muted)' }}>
                  {o.effect}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Call({ engine, e }: { engine: GameEngine; e: EventState }) {
  const lines = PIM_CALLS[e.call]?.lines ?? [];
  const [at, setAt] = useState(0);
  const last = at >= lines.length - 1;
  const next = () => (last ? engine.closeEventTalk() : setAt(at + 1));
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      ev.preventDefault();
      ev.stopPropagation();
      next();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  const l = lines[at];
  if (!l) return null;
  const who = SPEAKER_META[l.speaker];
  const face = storyPortraitUrl(l.speaker, l.mood);
  return (
    <div className={PLACE}>
      <div role="dialog" aria-label={EVENTS.radio.th} className={FRAME} style={frameStyle}>
        <div key={at} className="tac-left px-4 py-4 short:py-3 flex items-start gap-4">
          {face && <img src={face} alt="" className="shrink-0 w-[92px] h-[92px] short:w-[72px] short:h-[72px] object-cover object-top border" style={{ borderColor: 'var(--border-strong)' }} />}
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px]" style={{ color: who.accent }}>
              {who.name}
            </div>
            <div className="text-[17px] short:text-[15.5px] leading-[1.55] mt-1">{l.th}</div>
          </div>
        </div>
        <div className="border-t px-4 py-3 short:py-2 flex items-center justify-between" style={{ borderColor: 'var(--border-hair)' }}>
          <span className="text-[12.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {at + 1}/{lines.length}
          </span>
          <TacGo onClick={next} className="min-w-[150px]">
            {last ? 'กลับไปที่ภารกิจ' : 'ฟังต่อ'}
          </TacGo>
        </div>
      </div>
    </div>
  );
}

/** the op panel's line about it: what is going on, then what came of it */
export function EventLineHud({ e }: { e: EventState }) {
  const going = e.id === 'bitten' && e.follow && !e.follow.gone && e.left > 0;
  const blowing = e.stage === 'storm';
  const text = going ? EVENTS.bitten.busy : blowing ? `พายุฝน อีก ${Math.ceil(e.left)} วิ ${EVENTS.storm.busy}` : e.note?.text;
  if (!text || eventHalts(e)) return null;
  return (
    <div key={blowing ? 'storm' : text} className="tac-drop px-3 pt-2 text-[12px] leading-snug" style={{ color: going || blowing ? AMBER : e.note?.bad ? 'var(--signal-danger)' : 'var(--signal-ok)' }}>
      {text}
    </div>
  );
}
