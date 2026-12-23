# Test stage is Alpha Test
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-qh70m2 · PRNUM
- สรุป: เปลี่ยนคำว่า Beta ที่ผู้เล่นเห็นเป็น Alpha Test ทั้งหมด

## What changed
- The welcome screen and the (switched off) sign-in page read the stage from `TEST_STAGE` in `src/game/credits.ts`.
- `BetaNotes.tsx` is now `TestNotes.tsx`, so the next stage change is one line.
## Why
- Tawan asked for alpha test in place of beta.
## Files
- src/game/credits.ts · src/components/TestNotes.tsx, AccountScreens.tsx, FrontEnd.tsx · src/App.tsx · src/feedback.ts
## Tested
- bun run lint ✔ · bun run build ✔ · welcome screen in headless Chromium at 844x390
## Open issues / next steps
- Players who hid the welcome for v0.34.0 see the new wording from the next version.
