# Button guide: step-by-step tutorial on the real screens

- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-qaxrkm · #PRNUM
- สรุป: สอนเล่นโดยหรี่จอแล้วไฮไลต์ปุ่มจริงที่ต้องกดทีละขั้น ตั้งแต่ FOB, แผนที่เมือง, คลังแสง, สนามรบ ไปจนถึงช่วงพักวันที่ 2 เปิดเองในเขตแรก และเปิดซ้ำได้จากหน้า วิธีเล่น

## What changed
- `Guide.tsx` draws the light, arrow and card; `guideSteps.ts` holds the lessons; `guideState.ts` saves progress per save slot (`thermal9.guide.v1`).
- Controls are found by `data-guide` attributes. If the control is covered or missing, the guide hides and waits.
- Rapid fire and mortar lessons pause the fight and wait until infected are on camera.
- "How to play" has a button that restarts the guide on any campaign turn.
- Replaces `CampaignCoach.tsx`, which was text only.
## Why
- Tawan, 2026-12-23: a tutorial that highlights the buttons step by step.
## Files
- `src/components/{Guide,guideSteps,guideState}`, `src/index.css`, `src/App.tsx`, `src/game/slots.ts`; one-line `data-guide` additions in the menus and HUD.
## Tested
- `bun run lint`, `bun run build`.
- Headless Chrome at 1440x860 and 844x390 (touch): a script pressed only what the guide pointed at, from the FOB to the first district mission. The fights were sped up and cleared by script.
- Replay from turn 5, skip, close, presses outside the light.
## Open issues / next steps
- Not tried on a real iPhone. Old Safari reports zoomed panels differently; there is a correction for it, untested.
- The boss-day step and the Mission 0 step were not reached in the test.
- Side missions themselves have no button lessons yet.
- Contains #74 and #75.
