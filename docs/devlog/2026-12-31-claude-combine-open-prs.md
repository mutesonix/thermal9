# All open PRs combined into one
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-98m2qz · #PRNUM
- สรุป: รวม PR ที่ค้างอยู่ทั้งหมด (#111 #112 #113 #114 #116 #117 #118) เป็น PR เดียวและแก้จุดที่ชนกันแล้ว กด merge อันนี้อันเดียวพอ

## What changed
- Merged the seven branches with their full history, so GitHub marks each of them as merged once this one goes in with a merge commit.
- `engine.ts`: soldiers' posts (#118), mid-mission events (#111) and gun missions + tired soldiers (#114) side by side.
  - A soldier borrowed on the way is never tired and does not count towards the 6 that tiredness needs.
  - The squad comes back in wall order (#118), not sorted by id.
  - When the borrowed soldier dies nobody gets picked for the player (#111 still picked the first one).
- `scripts/check-tired.ts`: `autoEvent` set, and four checks for the rules above.
- `sim-campaign.ts` answers events and rotates tired teams.
## Why
- Tawan could not merge them: they conflicted with main or with each other, and each merge broke the next.
## Files
- src/game/engine.ts, src/components/SearchMarks.tsx, src/components/SideOps.tsx, src/render/DroneRenderer.ts, scripts/, docs/STATUS.md
## Tested
- lint ✔ · build ✔
- Full: check:tired, posts, search, medic, playtest, districts, cover, throw, turrets ✔
- check:events, check:sideops, check:conditions: rules and movement in full; the win-rate tables ran in pieces with fewer runs than the default, except the convoy and salvage condition pairs, which ran at the default. At one seed per cell those two had cells with no win; at the default number none did.
- sim:campaign, 4 campaigns: all districts and all 12 Hive runs won
- Headless Chrome (software rendering): FOB, a salvage run stopped at an event, the drum yard with tired soldiers and one drum blown up, start of Mission 0. No page errors.
- Not run: check:nav (already failing on main according to #114), check:maps. Not tried on a real phone or a real graphics card.
## Open issues / next steps
- Merge with "Create a merge commit". With a squash the seven PRs stay open and conflict.
