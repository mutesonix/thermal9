# District rules, signature infected and the next-day forecast

- Date: 2026-12-23
- Agent: claude
- Branch/PR: claude/project-thread-l6qk9s, #86 (on top of #84)

## สรุป
แต่ละเขตในแคมเปญเล่นไม่เหมือนกันแล้ว: มีกฎบังคับประจำเขตและซอมบี้ประจำเขต เขตซอยแคบเฝ้าป้อมได้แค่ 2-3 นายและเลือกตัวเองได้ และช่วงพักมีการ์ดพยากรณ์บอกว่าวันถัดไปจะเจออะไร

## What changed
- Forecast card in every break (campaign and endless): weather, horde, side most of it comes from, the district's rule, and what works against it. The roll is saved, so a reload gives the same day. A boss day only says there is a boss.
- One forced rule per kind of district. The first district of a campaign has none, the Hive is unchanged.
  - Market: narrow alley. 2 soldiers on the wall in tier 1, 3 from tier 2; the player picks who, the rest wait in the yard. Containers and shophouses close the road to 13.5 m, sight is 22 m, the horde and bosses shrink with it, shotguns and SMGs do +50% within 15 m.
  - Residential: people in the houses, no mortar, napalm or A-10.
  - Industrial: fuel drums on the road. Hold the mark on one to have it shot; near the wall it hurts the base.
  - Harbor: most of the horde comes out of the side alleys.
  - Hospital: the thermal battery drains fast, then NVG.
  - Downtown: jammed, CCTV only.
  - Boss days keep the rule but not the blackout or the jamming.
- About 1 in 4 or 5 of the horde is the district's own infected: runners, brood mothers, bombers, spitters, riot police, and a new one, the cold infected (`COLD`), nearly invisible on thermal until close or lit by a flare. Weaker in early districts.
- Hard rules bring fewer infected (`horde` in `DISTRICTS`), each worth more, so a day pays about the same.
- The campaign map and the FOB tacpad show the rule and the district's infected before the attack; the day report says what they did.
- Fixed on the way: a blast that set off another one inside the same loop (A-10 or mortar on bombers) could crash the game.

## Why
Tester Warunyou found the missions repetitive. Tawan wanted the constraint forced by the district, and approved set 1 of the plan. The numbers and the choice of which soldier steps down when another is picked are Claude's.

## Files
`src/game/{districts,campaign,engine,types}.ts`, `src/config/balance.ts`, `src/render/procedural/{districtScene,streetDressing}.ts`, `src/render/{DroneRenderer,glbWorld,thermalShaders}.ts`, `src/components/hud/{ForecastCard,CommandDeck,BattleBanner}.tsx`, `src/components/hud/soldierStatus.ts`, `src/components/{CampaignScreen,FobTacpad,Reports,SelectionTracker,ZombieIndex}.tsx`, `src/App.tsx`, `scripts/check-districts.ts`

## Tested
- `bun run lint`, `bun run build`, new `bun run check:districts`; check-campaign, boss-story, ending, mission0, mission0-layout, story, maps, medic, turrets, playtest pass.
- `check:nav` fails, and fails on #84 too: Mission 0 infected count as stuck there. Its main-map part sits on its limit (4 allowed): over 8 seeds 4.1 stuck on average on #84, 5.1 here, out of 149.
- `check:sideops`: the blacksite movement part fails at the script's own seed (3 of 138 stuck, 2 allowed; none on #84), but none stuck in 8 other seeds. Side-op code was not changed; the random numbers fall differently.
- Simulated days with a simple bot and typical gear, 6 to 8 runs each, waves 1 to 13: no district and day is unwinnable. Most are 80 to 100%. Lowest: harbor wave 8 at 33% (no rule: 33 to 80%), and the wave 13 boss at 50 to 100% (no rule: 50 to 88%).
- Headless Chrome at 1366x768 and 844x390 (touch): card, wall picker, map card, day report, narrow street, drums, cold infected, NVG and CCTV.

## Open issues
- Not played by a person, nor on a real phone or GPU. The bot is not a player: win rates only compare districts.
- The cold infected share the ordinary bodies and the shambler's portrait.
- Infected walk through fuel drums.
- Spitters stop at their range in a narrow alley as they do elsewhere, so a day can end on a few standing far off.
