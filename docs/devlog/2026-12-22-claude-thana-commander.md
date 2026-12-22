# Thana is the commander, not a squad soldier
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-vrtai4
- สรุป: ธนาเป็นผู้บัญชาการอย่างเดียว ไม่อยู่ในทีมที่ลงสนามแล้ว จ่าศักดิ์ยังอยู่ในทีม เซฟเก่าที่มีธนาจะกลายเป็นทหารทั่วไปโดยเลเวลและปืนไม่หาย

## What changed
- The campaign's starting squad is ALPHA-1, Sak and CHARLIE-3 (still 3 soldiers, same guns). Thana no longer takes slot 0.
- Old saves (squad and mid-op checkpoint, main and backup copy): the "THANA" soldier becomes ALPHA-1 // MILLER with the same level, class, gun and kills.
- Sak's callsign is now `SAK // จ่าศักดิ์`, because the HUD shows only the first word and he appeared as "SGT".
- Mission 0 is unchanged: Thana still escorts Dao on foot there.
## Why
- Tawan: Thana should be the commander, not a soldier who shoots and dies in the field; Sak can stay.
## Files
- src/game/engine.ts — starting squad names
- src/game/campaign.ts — `SAK_CALLSIGN`, `fixSquadNames()` run when a campaign is read
- src/game/slots.ts — save-slot cards use the same conversion
- scripts/check-mission0.ts — new checks for the squad and old saves
- docs/STORY_PLAN.md — new fixed story fact
## Tested
- bun run lint ✔ · bun run build ✔ · check-mission0 ✔ · check-campaign ✔ · check-story ✔
## Open issues / next steps
- The Hive finale script still has Thana going into the nest in person (the ending needs him there). No squad soldier represents him.
