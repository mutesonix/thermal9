# S3 + S4 · PSX RPG Dialogue Overlay & FOB Comms/Mail Terminal
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/story-comms-dialogue · #29
- สรุป (Thai, 1–2 lines for Tawan): เพิ่มหน้าต่าง Dialogue สไตล์ PSX RPG พร้อม Mockup Portrait, คัตซีน, Hook ทดสอบ `?story=<id>`, ระบบ Comms/Mail Inbox และคลังข่าวกรองในฐาน FOB Anchor โดยเก็บ `intelFound` จากภารกิจ Intel

## What changed
- Built `src/components/StoryScene.tsx`:
  - `StoryPortraitMockup`: PSX scanline + thermal dither SVG portrait mockup with speaker callsign code (replaceable once final portraits are generated).
  - `StorySceneOverlay`: Fullscreen letterbox cutscene (`.mp4`/image/fallback backdrop + music trigger) and radio codec bar modes, Thai grapheme-safe typewriter, Space/Tap advance, Esc skip, and decision buttons (`choices`).
- Built `src/components/CommsInbox.tsx`:
  - 3-tab FOB Anchor terminal (`INBOX` for Pakorn rank mail & capture reports, `INTEL` for Dr. Pim/SOURCE Headwater leaks with encrypted lock states, `ARCHIVE` to replay seen scenes).
- Wired `?story=<sceneId>` dev preview hook in `src/App.tsx` (pauses engine via `setPausedByModal`) and added the Incoming Comms banner + Comms & Intel room tile in `src/components/FrontEnd.tsx`.
- Incremented `campaign.intelFound` on `intel` mission success in `src/game/campaign.ts` and extended `scripts/check-story.ts` with headless rank 1..6 + intel 1..5 trigger verification.

## Why
- Satisfies S3 (cutscene/dialogue UI) and S4 (campaign triggers + FOB comms/intel room) so Tawan and Claude can test scenes live while portraits and final scripts are prepared.

## Files
- src/components/StoryScene.tsx — PSX RPG dialogue overlay & mockup portrait
- src/components/CommsInbox.tsx — FOB Comms / Mail Inbox & Intel Archive terminal
- src/components/FrontEnd.tsx — Incoming Comms banner + Comms & Intel room + replay hook
- src/App.tsx — `?story=<sceneId>` preview hook
- src/game/campaign.ts — increment `intelFound` on `intel` mission success
- scripts/check-story.ts — verify rank 1..6 and intel 1..5 headless playthrough triggers
- docs/ARCHITECTURE.md, docs/STATUS.md — updated docs

## Tested
- `npx tsx scripts/check-story.ts` ✔ (30 scenes, 27 triggers, migration, rank 1..6 + intel 1..5 headless triggers)
- `npx tsx scripts/check-campaign.ts 100` ✔ (100/100 campaigns won, FOB + district missions OK)
- `bun run lint` ✔ · `bun run build` ✔ (✓ built in 804ms, 138 modules)

## Open issues / next steps
- Needs PR #27 (`gemini/story-s1-data-engine`) merged first, then merge this PR.
- Next: S5 (Mission 0 playable tutorial) and V1 (PSX thermal dither on `CityMap3D.tsx`).
