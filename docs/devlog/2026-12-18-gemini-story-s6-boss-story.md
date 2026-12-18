# S6 · Boss Story (`ต้นน้ำ-NN` tags & Hive 3-phase fight)
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/story-s6-boss-story · #33
- สรุป (Thai, 1–2 lines for Tawan): เพิ่มป้ายรหัส `ต้นน้ำ-NN` บนแถบเลือดบอสประจำเขต (ไม่ซ้ำกันในเมือง และไม่ใช้เลข 17 ยกเว้น Hive) พร้อมศึกบอสใหญ่ The Hive 3 เฟส (Rage / Weeping มีหลอดเลือดดาว + ยิงหนวดรัง / Silent ดาวเปิดจุดอ่อน) และวิทยุเนื้อเรื่องที่ไม่หยุดเกม

## What changed
- Created `src/game/bossStory.ts`: `nestBossTag(city, zoneId)` assigns deterministic unique `ต้นน้ำ-01..23` tags per district (reserved `'ต้นน้ำ-17'` for The Hive), plus `HiveBossPhase` (`rage` | `weeping` | `silent`), `HIVE_PHASE_LABEL_TH`, and `HiveBossView`.
- Extended `src/game/types.ts`: added `hiveTendril?: boolean` on `EnemyEntity`, `storyTag?: string | null` on `UISnapshot.activeBoss`, and `hiveBoss` state on `UISnapshot`.
- Updated `src/game/engine.ts`: tracks Hive final boss 3-phase progression (`rage` → spawns 3 tendrils in `weeping` where core hits damage Dao & can fail the op → killing tendrils opens `silent` armor-0 2x weak point), triggers non-blocking `hive_boss_p1..p3` radio scenes + `markSeen`, and provides `focusHiveTendrils()`.
- Updated `src/App.tsx`: displays `ต้นน้ำ-NN` / `ต้นน้ำ-17` pill on `activeBoss`, Dao HP bar + tendril counter + 1-tap `เล็งหนวดรัง` button, and non-blocking PSX radio overlay during boss phase changes.
- Created `scripts/check-boss-story.ts` verifying 200 seeded cities, all 3 Hive phases, weak-point defeat, and Dao failure.

## Why
- Satisfies S6 in `docs/STORY_PLAN.md`, connecting district nest bosses to Project Headwater and making the final Hive encounter climactic without halting combat.

## Files
- src/game/bossStory.ts — `nestBossTag` + Hive phase constants & types
- src/game/types.ts, src/game/engine.ts — Hive 3-phase state machine & boss tag snapshots
- src/App.tsx — Boss bar `ต้นน้ำ-NN` badge, Dao HP / tendrils controls, non-blocking radio strip
- scripts/check-boss-story.ts — automated tag & 3-phase verification
- docs/ARCHITECTURE.md, docs/STATUS.md — updated documentation

## Tested
- `npx tsx scripts/check-boss-story.ts` ✔ (200 cities tagged cleanly, no 17 on districts, 3-phase Hive fight + weak-point win & Dao fail condition verified)
- `npx tsx scripts/check-mission0.ts` ✔ · `npx tsx scripts/check-story.ts` ✔ · `npx tsx scripts/check-campaign.ts 100` ✔
- `bun run lint` ✔ · `bun run build` ✔ (`✓ built in 1.28s`, 142 modules)

## Open issues / next steps
- Final Antigravity task remaining: S7 (Ending podium choice + epilogue + credits + Neon Elegy).
