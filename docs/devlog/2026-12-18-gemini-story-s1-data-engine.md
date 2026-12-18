# S1 · Story data model + trigger engine
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/story-s1-data-engine · #27
- สรุป (Thai, 1–2 lines for Tawan): วางโครงสร้างข้อมูลเนื้อเรื่องและตัวเช็ก Trigger (S1) พร้อม `storySeen`/`intelFound` ในเซฟแคมเปญและสคริปต์ตรวจสอบ `check-story.ts` โดยใช้บทชั่วคราวตาม `STORY_PLAN.md` รอ S2 จาก Claude

## What changed
- Added `storySeen: string[]` and `intelFound: number` to `CampaignState` in `src/game/campaign.ts`, including legacy v1 save migration (`[]` / `0`) in `readKey()` and initialization in `newCampaign()`.
- Created `src/game/story.ts` with `StoryScene`, `StoryTrigger`, `REQUIRED_STORY_TRIGGERS`, `pendingScenes()`, `markSeen()`, `scenesFor()`, `unseenScenesFor()`, `isSeen()`, `sceneById()`, and `allScenes()`.
- Created `src/game/storyScript.ts` with placeholder Thai scene stubs covering every required trigger in `docs/STORY_PLAN.md` without inventing extra plot details.
- Created `scripts/check-story.ts` to validate trigger coverage, unique scene ids, schema validity, old-save migration, and `pendingScenes` / `markSeen` persistence.
- Updated `docs/ARCHITECTURE.md` and `docs/STATUS.md`.

## Why
- S1 unlocks S2 (Claude's Thai script writing against the `StoryScene` schema) and S3–S7 (story UI, campaign hooks, Mission 0, boss story, and ending).

## Files
- src/game/campaign.ts — persist `storySeen` and `intelFound` with old-save migration
- src/game/story.ts — pure story types and trigger engine (`pendingScenes`, `markSeen`, `scenesFor`)
- src/game/storyScript.ts — placeholder scene entries for all required triggers
- scripts/check-story.ts — verification script runnable with `npx tsx`
- docs/ARCHITECTURE.md — document story modules
- docs/STATUS.md — track `gemini/story-s1-data-engine`

## Tested
- `npx tsx scripts/check-story.ts` ✔ (30 scenes, 27 required triggers, save migration + trigger engine verified)
- `npx tsx scripts/check-campaign.ts 100` ✔ (100/100 campaigns won, FOB + district missions OK)
- `bun run lint` ✔ · `bun run build` ✔ (✓ built in 1.28s)

## Open issues / next steps
- Merge S1, then proceed to V1 (PSX thermal dither on `CityMap3D.tsx`) and S3–S7; Claude fills real Thai dialogue in `src/game/storyScript.ts` (S2).
