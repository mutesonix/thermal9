# Story script: more tension, scenes for the later days
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-df5imp · #88
- สรุป (Thai): ปรับบทเกมทั้งเรื่องให้เข้มข้นขึ้นโดยคงเนื้อเรื่องเดิม เพิ่มบทคุยระหว่างวันอีก 8 ฉาก (วันที่ 14 ถึง 31) และฉากก่อนบุกรังอีกแบบสำหรับคนที่เก็บแฟ้มลับครบ 5

## What changed
- `storyScript.ts`: most scenes sharpened (same ids, triggers and plot). Clues planted early are paid off later: form ศบฟ.-7, "burned already", the cot in room 402, infected turning towards Dao. Hive phase 1 and 2 callouts are unchanged.
- 8 new between-day scenes (day 14, 16, 18, 20, 22, 25, 28, 31). The old script had nothing new after day 12.
- `hive_pre_truth` replaces `hive_pre` when all 5 intel files are found; before, Thana walked in as if he had never read the bombing order.
- Mission 0 crash subtitles: Dao now says "ขอโทษนะ". The ending refers to it, but the live crash had her calling for help instead, so players never heard it. Narration after the crash rewritten.
- Mission 0's road is no longer called แม่น้ำกาง (that river is in Chiang Rai, the mission is in Bangkok).
- hive_pre no longer calls Thana "ท่านนายพล": the Hive opens at Lieutenant Colonel.
## Why
- Tawan asked for the script to be as intense as before, after the balance work.
## Files
- src/game/storyScript.ts, src/game/story.ts, src/game/mission0.ts, src/components/Mission0Hud.tsx, scripts/check-story.ts, docs/STORY_PLAN.md
## Tested
- bun run lint, bun run build, check-story / boss-story / ending / mission0 / campaign
- All 290 lines rendered in the dialogue box at 1440x900, 390x844, 844x390: none overflow. Crash subtitles rendered at 4 timestamps.
- Not played through by hand. Merges without conflicts with #84, #85, #86 and #87.
## Open issues / next steps
- Sak still speaks in later scenes if he has died in battle (permadeath); this was already so before this change.
