# S7 · Campaign Ending Sequence (Podium Choice, Epilogue & Credits)
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/story-s7-ending · #34
- สรุป (Thai, 1–2 lines for Tawan): เพิ่มลำดับฉากจบหลังพิชิต The Hive (พิธีรับเหรียญ + ตัวเลือก "ยิ้มรับเหรียญ" / "พูดความจริง" แยกผลตามจำนวน `intelFound` + หน้า Credits พร้อมคำชี้แจงเรื่องสมมติ + เพลง Neon Elegy + ช็อตหลังเครดิต "ต้นน้ำ-24")

## What changed
- Created `src/game/ending.ts` with `resolveEndingOutcome(choice, intelFound)` (`smile` | `truth_full` when `intelFound >= 5` | `truth_partial`), `epilogueSceneId()`, and `ENDING_LABEL_TH`.
- Added 3 epilogue cutscene entries (`hive_end_epilogue_smile`, `hive_end_epilogue_truth_full`, `hive_end_epilogue_truth_partial`, all set to `music: 'elegy'`) to `src/game/storyScript.ts`.
- Added `endingOutcome` and `recordEnding()` persistence to `src/game/campaign.ts`.
- Created `src/components/EndingSequence.tsx` orchestrating `podium` → `epilogue` → `credits` (with `CREDITS` + Thai fiction disclaimer + Endless unlock badge) → `hive_end_postcredit` (`ต้นน้ำ-24`), playing Neon Elegy (`elegy`).
- Wired `onEnding` into `GameOverModal` (`src/components/Modals.tsx`) when `campaignWon` is true, and added `?ending=1` (+ optional `?intel=<n>`) preview hook in `src/App.tsx`.
- Created `scripts/check-ending.ts` verification script and updated `docs/ARCHITECTURE.md` and `docs/STATUS.md`.

## Why
- Completes the final Antigravity deliverable (S7) in `docs/STORY_PLAN.md`, tying `intelFound` from district missions into the campaign finale and closing the story arc cleanly into Endless mode.

## Files
- src/game/ending.ts — ending branch resolution & epilogue scene helpers
- src/game/storyScript.ts — 3 epilogue cutscene stubs
- src/game/campaign.ts — persist `endingOutcome` via `recordEnding()`
- src/components/EndingSequence.tsx — podium → epilogue → credits → post-credit sequence
- src/components/Modals.tsx, src/App.tsx — campaign victory ending trigger & `?ending=1` preview hook
- scripts/check-ending.ts — automated ending verification
- docs/ARCHITECTURE.md, docs/STATUS.md — updated documentation

## Tested
- `npx tsx scripts/check-ending.ts` ✔ (3 ending branches, Neon Elegy cues, persistence & fiction disclaimer)
- `npx tsx scripts/check-mission0.ts` ✔ · `npx tsx scripts/check-story.ts` ✔ (33 scenes) · `npx tsx scripts/check-campaign.ts 100` ✔
- `bun run lint` ✔ · `bun run build` ✔

## Open issues / next steps
- All Antigravity code tasks (`S1`, `S3`, `S4`, `S5`, `S6`, `S7`, `V1`) are implemented in PRs awaiting Claude's S2 final Thai script + S8 story review + Tawan's merges.
