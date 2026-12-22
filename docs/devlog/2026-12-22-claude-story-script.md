# Story script rewrite (film-style) + between-day conversations
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-8wht5s · PR TBD (built on #45 portraits)
- สรุป (Thai, 1–2 lines for Tawan): เขียนบทใหม่ทั้งเกมให้เป็นบทหนังแบบสมจริง ทหารคุยกันกู/มึง ไม่มีประโยคบรรยายเสียงหรือท่าทางแล้ว เติมบทที่ยังเป็น placeholder ครบทุกฉาก (เลื่อนยศ, แฟ้ม intel, ยึดเขต, Hive, ตอนจบ) และเพิ่มบทสนทนาก่อนเริ่มวัน 12 ฉาก

## What changed
- `src/game/storyScript.ts`: every scene rewritten or written (45 scenes). Mission 0 keeps its ids/triggers; only the words changed. Moods use #45's portrait set. Includes the 3 epilogue scenes #34 expects (same ids).
- New story trigger `{ kind: 'day', n, minRank?, minIntel? }` in `src/game/story.ts` + `prepScene()`: in a campaign prep break, plays at most one between-day conversation (earliest unlocked, unseen), and on the Hive op the `hive_pre` scene first, then `hive_recon` once the recon mission is done (both were not shown anywhere before).
- `CampaignState.daysStarted` + `noteCampaignDay()` (campaign.ts), called from `engine.startNextWave()` for campaign days (not side ops / Mission 0).
- `App.tsx`: shows the prep scene with `StorySceneOverlay`, pauses the engine while it is open, marks it seen.
## Why
- Tawan: rewrite the whole script like a realistic film (coarse words fine, no narrated sound effects such as "เสียงใบพัด ฮ. Huey"), and add conversations on some days that move the story or fill in details.
## Files
- src/game/storyScript.ts, src/game/story.ts, src/game/campaign.ts, src/game/engine.ts, src/App.tsx, docs/STATUS.md
## Tested
- bun run lint ✔ · bun run build ✔ · `npx tsx scripts/check-story.ts` ✔ (45 scenes) · `npx tsx scripts/check-campaign.ts` ✔
- Temporary sim: days 1–14 at rank 0 play day_01..05, 07, 10 (rank/intel-gated ones wait); Hive op plays hive_pre, then hive_recon after recon.
## Open issues / next steps
- Merge order: #45 first (this branch contains it), then this PR. #34 (S7 ending) will conflict in storyScript.ts: keep this PR's epilogue scenes, drop #34's placeholders.
- Ending lines assume Sak is alive; if he died (permadeath) his two lines still play.
