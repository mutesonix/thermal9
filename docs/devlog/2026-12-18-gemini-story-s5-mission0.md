# S5 · Mission 0 (Tutorial)
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/story-s5-mission0 · #31
- สรุป (Thai, 1–2 lines for Tawan): เพิ่มด่าน Mission 0 แบบ Hand-made (ลานจอดรถโรงพยาบาล → ถนนเลียบแม่น้ำกาง → สี่แยกรถตำรวจ → จุดรับตัว ฮ.) สอนคุมกล้อง Thermal, พาดาวเดิน, วางกระสอบทราย, 3 Wave พร้อมเหตุสคริปต์และมินิบอส จบแล้วได้จ่าศักดิ์เข้าทีม

## What changed
- Created `src/game/mission0.ts` with the unseeded hand-made 3-zone tutorial arena (`Hospital Car Park`, `Riverside Road`, `Police-Car Intersection + Heli Extraction Pad`), fixed 3-wave spawn queues (`MISSION0_WAVES`), and sandbag cover blocks (`MISSION0_SANDBAG_BLOCKS`).
- Registered `'mission0'` in `src/game/arena.ts` (`buildArena`).
- Added `mission0Done`, `sakRecruited`, `mission0CompletedEver()`, and `completeMission0()` (including cross-slot skip unlock + legacy save migration) in `src/game/campaign.ts`.
- Implemented Mission 0 simulation state, tutorial objectives, thermal toggle tracking, sandbag placement, zero-permadeath/Dao protection, Wave 2 scripted cop KIA, Wave 3 mini-boss, timed heli extraction, and Sak starter recruitment in `src/game/engine.ts` (`UISnapshot.mission0` in `src/game/types.ts`).
- Built `src/components/Mission0Hud.tsx` and wired launch/skip UI in `src/components/FrontEnd.tsx`, `src/components/CampaignScreen.tsx`, and `src/App.tsx` (with `?mission0=1` dev hook).
- Created `scripts/check-mission0.ts` headless end-to-end simulation check.

## Why
- Gives players a playable, non-punishing campaign opening introducing Thana (THERMAL), Dao, Sgt. Sak, thermal camera switching, FOB sandbags, and the heli crash inciting incident before reaching FOB Anchor.

## Files
- src/game/mission0.ts — hand-made arena layout, stages, sandbags & wave queues
- src/game/arena.ts — `'mission0'` arena dispatch
- src/game/campaign.ts — `mission0Done`, `sakRecruited`, skip tracking
- src/game/types.ts, src/game/engine.ts — Mission 0 state machine & snapshot
- src/components/Mission0Hud.tsx — tutorial directive bar + beat cutscene hook
- src/components/FrontEnd.tsx, src/components/CampaignScreen.tsx, src/App.tsx — launch/skip UI + `?mission0=1`
- scripts/check-mission0.ts — headless Mission 0 end-to-end verifier
- docs/ARCHITECTURE.md, docs/STATUS.md — updated documentation

## Tested
- `npx tsx scripts/check-mission0.ts` ✔ (all 6 beats in order, no permadeath, Sgt. Sak recruited, cross-slot skip + starter squad verified)
- `npx tsx scripts/check-story.ts` ✔
- `npx tsx scripts/check-campaign.ts 100` ✔
- `bun run lint` ✔ · `bun run build` ✔

## Open issues / next steps
- Needs S8 story review + merge; next Antigravity tasks are V1 (PSX thermal dither on `CityMap3D.tsx`), S6 (Boss story), and S7 (Ending).
