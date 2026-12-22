# Waves shown as days
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-8bricg · #41
- สรุป: ตัวนับ wave ทั้งเกมเปลี่ยนเป็นวัน (1 wave = 1 วัน) ความยากและเซฟเดิมไม่เปลี่ยน ในแคมเปญนับวันของแต่ละเขตเริ่มที่ 1

## What changed
- HUD, deploy button, debrief, menus, save slots, armory locks, tutorial, radio lines and rank/perk text say DAY / วัน.
- New `engine.dayLabel()`: in a campaign district the day counts from 1 everywhere, so the button, radio and unlock locks match the HUD's DAY 1/3
  (before, the HUD said 1/3 while the button said WAVE 06).
- Black Site's once-a-day limit now says it follows the real calendar, since "day" also means a game day.
## Why
- Tawan asked for level progress in days instead of waves.
## Files
- src/game/engine.ts — `dayLabel()`, radio text
- src/components/* and hud/* — labels · src/config/balance.ts, src/game/{campaign,meta,sideops}.ts — descriptions
## Tested
- bun run lint ✔ · bun run build ✔ · check-campaign ✔ · browser: endless day 1, campaign tier-2 district (DAY 1/4), start of combat, debrief (day ended by script, not fought)
## Open issues / next steps
- Mission 0 (HUD "WAVE 1/3", objectives) is left alone; it is being edited on another branch.
- The Infected index ("พบตั้งแต่วันที่ N") lists endless days; it has no district context.
