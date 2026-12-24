# The Hive climbs instead of jumping

- Date: 2026-12-24
- Agent: claude
- Branch/PR: claude/project-thread-tqlez7, #NN (on top of #86, which is on top of #84)

## สรุป
Hive ไม่ยากแบบกระโดดแล้ว: วันแรกยากกว่าเขตก่อนหน้านิดเดียว แล้วหนักขึ้นทุกวันจนถึงวันบอส ซึ่งฝูงยังหนักเท่าเดิม

## What changed
- The Hive runs on engine waves 12 to 16 (was 16 to 20). Tiers now open at 1, 3, 6, 9, 12.
- Its first day has a clear sky and a mixed horde; from day 2 weather and themes are rolled as before.
- The horde is evened out by day (`HIVE_HORDE`): day 3, right after the recon, is 12% smaller, day 4 is 25% larger. Count x HP now rises every day.
- An assault already under way in a save keeps its old wave numbers.
- New `bun run sim:campaign`: a bot plays whole campaigns and reports every day's wins, wall damage and how much of the horde got close. `check-campaign.ts` now fails if a tier or a Hive day jumps.

## Why
Tester Warunyou died at the Hive and found it far harder than everything before it. The gap was bigger than first thought: 84% of cities (4,204 of 5,000) have no tier-4 district, so players went from wave 9 straight to wave 16.

## Files
`src/game/{campaign,districts,engine}.ts`, `scripts/{sim-campaign,check-campaign,check-districts}.ts`, `package.json`, `docs/ARCHITECTURE.md`

## Tested
- Same 12 campaigns before and after, 3 Hive attempts each: won 6 of 36 before, 24 of 36 after. Wall lost on the Hive's first day: 48% before, 1% after.
- Final day: horde count x HP 1,030 (was 1,024). The boss itself has 11% less HP.
- `bun run lint`, `bun run build`; check-campaign, districts, playtest, boss-story, story, ending, medic, turrets, mission0 pass.

## Open issues
- Not played by a person. The bot is not a player: its win rates only compare days and versions.
- The districts before the Hive are almost free for the bot (hardly any wall damage). Not touched: Tawan plays first.
- Most of the bot's losses are on days 2 and 3, usually with a runner horde, a jammed camera or fog.
