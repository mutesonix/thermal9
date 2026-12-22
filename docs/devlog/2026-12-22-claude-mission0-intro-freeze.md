# 2026-12-22 · claude · Fix: intro after Mission 0 stuck on the first shot

**สรุป (ไทย):** แก้บั๊กหลังจบ Mission 0 ที่คลิปอินโทรค้างอยู่ shot แรกและกดอะไรไม่ได้ สาเหตุคือ HUD ของ Mission 0 render ใหม่ทุกเฟรม ทำให้ตัวจับเวลา 5 วินาทีของแต่ละ shot ถูกรีเซ็ตตลอด แก้ให้ตัวจับเวลารีเซ็ตเฉพาะตอนเปลี่ยน shot

## Cause
`Mission0Hud` re-renders every frame and passes a new `onDone` to `<IntroSequence bare>`. `finish` / `next` depended on it, and the shot timer effect depended on `next`, so the 5 s timer was cleared and restarted every frame and never fired. In bare mode clicks and keys are ignored (except Esc), so the player was stuck.

## Fix
`IntroSequence` keeps `onDone`, the current shot and the leaving flag in refs; `finish` / `next` / `fadeOut` are stable and `finish` runs once; the timer effect only re-runs when the shot changes.

## Verify
Headless run from the crash to the end, real time: eyes-close, narration, shot1 → shot5 advance every ~5 s, the logo holds, then the mission ends and the game moves on (stage null at ~66 s).
