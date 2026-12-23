# Mission 0's people no longer stay standing at the FOB wall
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-030f7i · #PRNUM
- สรุป: คนไม่มีชื่อที่ยืนหลังกำแพงคือ ธนา จ่าศักดิ์ และตำรวจจาก Mission 0 ที่ภาพค้างอยู่ ตอนนี้หายไปแล้ว

## What changed
- `syncOperators` tracks Mission 0 bodies and squad soldiers by separate id sets when it removes unused ones.
## Why
- When Mission 0 ends its 7 people are lined up at the FOB wall for a moment. The new squad reuses ids 0, 1, 2, so the
  clean-up thought Thana, Sak and the cop were still in use and left them there until the game was restarted.
- They were pictures only: no shooting, no health, no effect on the fight.
## Files
- src/render/DroneRenderer.ts — `syncOperators`
## Tested
- Browser (software GPU): Mission 0 start → end → new squad. Before: 3 bodies left at x -8.7, -5.8, -2.9 (as in Tawan's
  screenshot). After: none, 3 squad soldiers drawn.
- bun run lint ✔ · bun run build ✔ · scripts/check-mission0.ts ✔
## Open issues / next steps
- Mission 0 was jumped to its end by script, not played through by hand.
