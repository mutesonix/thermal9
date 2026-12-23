# Soldiers get generated Thai names
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-o19xd4
- สรุป: ทหารทุกคนได้ชื่อไทยแบบสุ่ม (ชื่อ + นามสกุล) แทนชื่ออังกฤษ เซฟเก่าเปลี่ยนให้เองโดยเลเวล ปืน และ kill ไม่หาย

## What changed
- New soldiers (starting squad, hired, recruited, replacements, Mission 0's police) get a random Thai name and surname. First names never repeat inside a squad, because small labels show only the first name.
- Old saves: English callsigns become Thai names on load, always the same name for the same soldier.
- Soldiers on portrait variant 2 get women's names, matching the new portrait prompts (all classes but MARKSMAN, where the woman is variant 1).
- Sak's name in the squad is just `จ่าศักดิ์`, and Mission 0's Thana is `ธนา`. Story text is unchanged.
## Why
- Tawan: generated soldier names should be Thai, not English.
## Files
- src/game/names.ts — name lists, generator, conversion of old names
- src/game/engine.ts — `addSoldier()` is the one way an ordinary soldier joins
- src/game/campaign.ts — `fixSquadNames()`, `SAK_CALLSIGN`
- src/config/balance.ts — `OPERATOR_CALLSIGNS` removed
- scripts/check-mission0.ts — names are Thai and unique; old campaign and Endless saves convert
## Tested
- bun run lint ✔ · bun run build ✔ · check-mission0 / campaign / story / boss-story / ending ✔ · old campaign save opened in the browser (FOB Squad page)
## Open issues / next steps
- When the women's portraits go in, MARKSMAN variants 1 and 2 need swapping. Sak (variant 2) needs his own portrait.
