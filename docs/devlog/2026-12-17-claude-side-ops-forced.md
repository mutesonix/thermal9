# Compulsory district missions in the campaign
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/side-ops-forced · #16
- สรุป (Thai, 1–2 lines for Tawan): ในแคมเปญ ภารกิจเสริมของเขตเป็นภารกิจบังคับแล้ว เล่นหลัง wave 1 และในช่วงพักก่อน wave บอส (รังใหญ่: หลัง wave 2) ถ้ายังไม่ออกภารกิจจะส่ง wave ถัดไปไม่ได้ ถ้าภารกิจล้มเหลวหรือถอนตัว จะเสียรางวัลและโดนบทลงโทษตอนสู้บอส ส่วนโหมด Endless ภารกิจเสริมยังเลือกเล่นได้ตามเดิม

## What changed
- `campaign.ts`: `missionDueWave` / `missionDue` / `nextMissionWave` schedule. A 2-mission district: slot 1 before wave 2, slot 2 before the boss (final) wave; the Hive's recon before wave 3. If intel shortens the op, both can fall in the same break. New `CampaignOp` fields `missionsFailed`, `bossCountMult`, `weakPoint`; `MISSION_FAIL` texts; `recordMissionFailed` log line.
- Penalties for losing (withdraw / wiped / failed) a mission: no reward and no XP. Demolition lost → boss wave +20% contacts. Intel lost → no shortcut and no weak point. Rescue lost → no recruit. Recon lost → no boss loot. A lost mission stays open on the district if the op is lost and retried.
- Intel success now also marks the nest boss's weak point: +25% damage to it on the final wave.
- `engine.ts`: `campaignMissionDue()`; `startNextWave` refuses while one is due (radio line); `sideOpBlock` opens campaign missions only when due (no one-per-break limit for them); `finishSideOp` handles lost missions; snapshot carries `missionDue` / `nextMissionWave` / `missionsFailed`.
- HUD (`CommandDeck.tsx`): in the campaign the button reads DISTRICT OPS, showing "บังคับ · ออกเลย" when a mission is due or "ถัดไปก่อน Wn" otherwise. While a mission is due, the deploy button becomes MISSION FIRST and opens the board. In Endless the button reads "LOOT RUN · ไม่บังคับ".
- Board (`SideOps.tsx`): COMPULSORY header and an "If lost / withdrawn" cell. The withdraw confirm says it counts as a failure.
- Endless rules unchanged (optional, one per break, unlock waves, salvage-run and black-site limits).
## Why
- Tawan: side quests optional only in Endless; in the campaign they are compulsory. Tawan picked "after wave 1 + before the boss wave" on the decision card.
## Files
- src/game/campaign.ts, src/game/engine.ts, src/game/types.ts, src/components/hud/CommandDeck.tsx, src/components/SideOps.tsx, scripts/check-campaign.ts, docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- npx tsx scripts/check-campaign.ts 300: cities OK, 300/300 play-throughs won, FOB base OK. New check: across 300 cities × 4 trials (win/lose, with intel shortening), every mission comes due, never before wave 1, Hive recon after wave 2, and deploy always unlocks.
- Headless Chrome, tier-1 district: wave 1 deploys and DISTRICT OPS is disabled ("ถัดไปก่อน W2"). In the break before wave 2 the button reads MISSION FIRST, the board is marked compulsory, and a forced `startNextWave` stays in PREP. Withdrawing marks the mission failed and unlocks deploy until the boss break.
