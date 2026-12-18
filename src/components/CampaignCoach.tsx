import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { WEAPON_BY_ID } from '../config/balance';
import { getCampaign } from '../game/campaign';
import { IS_TOUCH } from '../game/device';

/**
 * First-op tutorial for the campaign: one short instruction at a time, each step done by doing it in the
 * real game (level-design skill: teach where failure is cheap, then test). Skippable, shown once.
 */
type Step = { id: string; text: string; hint?: string; done?: (s: UISnapshot, e: GameEngine, at: StepStart) => boolean };
type StepStart = { selected: number; mortar: number; wave: number };

const STEPS: Step[] = [
  {
    id: 'camera',
    text: 'นี่คือภาพจากกล้องโดรนเหนือ FOB ของเขตแรก',
    hint: IS_TOUCH ? 'ลากนิ้วเพื่อเลื่อนกล้อง ใช้สองนิ้วซูม' : 'คลิกขวาลากเพื่อเลื่อนกล้อง ล้อเมาส์เพื่อซูม',
  },
  {
    id: 'squad',
    text: 'ทหารยิงเอง แต่คุณเลือกได้ว่าให้สนใจเป้าแบบไหน',
    hint: 'แตะการ์ดทหารด้านซ้ายเพื่อเลือก แล้วตั้ง Target priority ทางขวา',
    done: (s, _e, at) => s.selectedOperatorId !== at.selected,
  },
  {
    id: 'armory',
    text: 'ทีมออกรบด้วยปืนพก ไปซื้อปืนที่ดีกว่าในคลังแสง',
    hint: IS_TOUCH ? 'กด ARMORY ด้านล่าง แล้วซื้อปืนในหมวด Quartermaster' : 'กด Tab เพื่อเปิดคลังแสง ซื้อปืนในหมวด Quartermaster แล้วติดให้ทหาร',
    done: (s) => s.operators.some((o) => o.weapon && WEAPON_BY_ID[o.weapon.baseId]?.category !== 'HANDGUN'),
  },
  {
    id: 'deploy',
    text: 'พร้อมแล้วก็เริ่ม wave แรก',
    hint: 'กด Deploy wave ด้านล่าง',
    done: (s) => s.phase === 'COMBAT',
  },
  {
    id: 'support',
    text: 'ฝูงหนาเมื่อไหร่ เรียกปืนครกถล่มได้',
    hint: IS_TOUCH ? 'กดปุ่ม Mortar แล้วแตะพื้นตรงกลางฝูง' : 'กด Q แล้วคลิกพื้นตรงกลางฝูง',
    done: (s, _e, at) => s.cooldowns.mortar > at.mortar + 0.5 || (s.phase === 'PREP' && s.wave > at.wave),
  },
  {
    id: 'break',
    text: 'ช่วงพักระหว่าง wave คือเวลาเตรียมตัว',
    hint: 'ซ่อม FOB ซื้อของ หรือกด Side ops เพื่อออกภารกิจย่อยของเขตนี้ (ทหารที่ตายจะตายถาวร)',
    done: (s) => s.phase === 'PREP' && !!s.sideOp,
  },
  {
    id: 'boss',
    text: 'wave สุดท้ายของเขตมีบอสรัง ฆ่ามันแล้วเขตนี้จะเป็นของเรา',
    hint: 'หลังยึดได้ จะกลับไปที่แผนที่เมืองเพื่อเลือกเขตต่อไป',
  },
];

const KEY = 'thermal9.coach.v1';
const isDone = () => {
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return true;
  }
};

export function CampaignCoach({ snap, engine, paused }: { snap: UISnapshot; engine: GameEngine; paused: boolean }) {
  const [idx, setIdx] = useState(0);
  const [off, setOff] = useState(isDone);
  const start = useRef<StepStart>({ selected: snap.selectedOperatorId, mortar: snap.cooldowns.mortar, wave: snap.wave });
  const firstOp = (getCampaign()?.turn ?? 99) === 1;
  const step = STEPS[idx];

  const finish = () => {
    try {
      localStorage.setItem(KEY, 'done');
    } catch {
      /* storage unavailable */
    }
    setOff(true);
  };
  const advance = () => {
    if (idx + 1 >= STEPS.length) return finish();
    start.current = { selected: snap.selectedOperatorId, mortar: snap.cooldowns.mortar, wave: snap.wave };
    setIdx(idx + 1);
  };

  // a step whose action has been done moves on by itself
  useEffect(() => {
    if (off || !firstOp || !step?.done) return;
    if (step.done(snap, engine, start.current)) advance();
  });

  if (off || !firstOp || paused || !step || snap.phase === 'GAMEOVER' || (snap.sideOp && step.id !== 'break')) return null;
  return (
    <div
      className="aaa-dock-strong absolute left-1/2 -translate-x-1/2 bottom-[84px] sm:bottom-[92px] z-40 w-[min(460px,calc(100vw-24px))] border coach-in"
      style={{
        borderColor: 'var(--border-strong)',
        borderLeft: '3px solid var(--signal-amber)',
        fontFamily: 'var(--font-ui)',
      }}
      role="status"
      aria-live="polite"
    >
      <div className="px-4 py-3 flex gap-4 items-start">
        <div className="tp-num text-[22px] leading-none pt-0.5" style={{ color: 'var(--signal-amber)' }} aria-hidden>
          {idx + 1}/{STEPS.length}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14.5px] leading-snug" style={{ fontWeight: 500 }}>
            {step.text}
          </div>
          {step.hint && (
            <div className="text-[12px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
              {step.hint}
            </div>
          )}
        </div>
      </div>
      <div className="px-4 pb-3 flex justify-between items-center">
        <button className="text-[11.5px] hover:underline" style={{ color: 'var(--text-dim)' }} onClick={finish}>
          ปิดคำแนะนำ
        </button>
        {!step.done || idx === STEPS.length - 1 ? (
          <button className="px-4 py-1.5 text-[12px] aaa-btn-amber" onClick={advance}>
            {idx === STEPS.length - 1 ? 'เข้าใจแล้ว' : 'ต่อไป'}
          </button>
        ) : (
          <button className="text-[11.5px] hover:underline" style={{ color: 'var(--text-dim)' }} onClick={advance}>
            ข้ามขั้นนี้
          </button>
        )}
      </div>
    </div>
  );
}
