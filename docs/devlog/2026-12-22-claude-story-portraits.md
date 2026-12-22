# Story character portraits in dialogue
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-yboc8m
- สรุป: ใส่ภาพตัวละครของ Tawan แทนภาพ MOCK ในบทสนทนา ธนา ดาว จ่าศักดิ์ ผอ.ปกรณ์ ดร.พิม คนละ 6 สีหน้า เปลี่ยนตามบทพูด

## What changed
- 30 portraits (5 characters x 6 expressions) cut from Tawan's expression sheets.
- `StoryLine.mood` picks the expression; every line spoken by these characters in an emotional beat has one, the rest use neutral.
- `StoryPortraitMockup` is now `StoryPortrait`: art first, vector glyph for Nam / news / narrator or a missing file. "MOCK" label removed.
- Dialogue portrait grows from 84 to 116 px on desktop, and all expressions of a scene are preloaded.
## Why
- Tawan generated the art; the radio dialogue still showed a placeholder.
## Files
- src/game/story.ts, src/game/storyScript.ts (mood only, no text changes), src/components/StoryScene.tsx, src/components/CommsInbox.tsx, src/App.tsx
- scripts/crop-story-portraits.py, scripts/check-story.ts, public/assets/story/
## Tested
- bun run lint, bun run build, check-story (every mood has a file)
- Browser: `?story=m0_intersection_sak` at 1440x900, 390x844, 844x390; `?story=rank_2_cpt`, `?story=hive_boss_p1` (glyph fallback)
- Not played through Mission 0 or the comms inbox by hand
## Open issues / next steps
- Pose sheets (4 per character) are not used yet; they suit cutscene stills.
