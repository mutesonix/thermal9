# Land the two leftover PRs: campaign ending (#34) and skyline prompts (#24)
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-a4eace (contains #34 and #24)
- สรุป (Thai, 1–2 lines for Tawan): รวม PR ที่ค้าง 2 อันเข้าเกม ฉากจบเล่นได้ครบแล้ว (เลือกบนโพเดียม → บทส่งท้าย → เครดิต → หลังเครดิต) โดยใช้บทใหม่ใน main

## What changed
- #34 merged with its conflicts resolved: main's rewritten script kept, the placeholder epilogues dropped.
- Skipping the podium scene (ESC) now jumps to the choice; before, it silently picked "ยิ้มรับเหรียญ".
- After a win the tacpad Comms card offers only the podium, and it opens the whole ending. Before, it listed all three epilogues and the post-credit scene.
- The ending button on the after-action screen goes away once the ending has been played.
- The ending plays on black, without the battlefield ambience.
- #24 merged as is, with a note that the art is already in the game.
## Why
- Tawan asked to close what was already done and merge the rest. Neither was in main.
## Files
- src/components/EndingSequence.tsx, StoryScene.tsx, FrontEnd.tsx, Modals.tsx; src/App.tsx; src/game/ending.ts, story.ts, campaign.ts
- scripts/check-ending.ts; docs/FOB_SKYLINE_ART_PROMPTS.md
## Tested
- bun run lint ✔ · bun run build ✔ · check-ending, check-story, check-boss-story, check-mission0 ✔ · all 3 endings played through in a browser via `?ending=1&intel=5|2|0`
## Open issues / next steps
- The full Hive fight → ending path was not played by hand.
