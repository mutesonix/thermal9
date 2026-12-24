# Mission conditions and pick 1 of 3 rewards

- Date: 2026-12-24
- Agent: claude
- Branch/PR: claude/project-thread-l6qk9s, #94

## สรุป
ภารกิจย่อยแต่ละครั้งมีเงื่อนไขไม่ซ้ำเดิม (ไฟดับ หมอกหนา น้ำท่วม ฝูงคลั่ง กระสุนจำกัด ถูกล่า) เห็นก่อนออก กดเพิ่มอีกข้อเพื่อรางวัลที่ดีขึ้นได้ และชนะแล้วเลือกรางวัลเอง 1 ใน 3 ใบ

## What changed
- From the second district on, every district mission has one forced condition; Endless side ops too, from the second op of a run. The Hive recon keeps its own fog and has none.
- The board offers a second condition. Forced: +40% Salvage and commander XP. Both: +80%, and the reward cards go up one class.
- Conditions are rolled from district + turn (or run + day): leaving and reloading gives the same ones, and the forced one never repeats the mission before. Dark, fog and hunted never come together, water is not rolled on missions that hold one spot or in districts that already flood.
- A won mission opens three cards: an attachment that fits a gun in the squad, supplies, or people (heals the wounded, or XP for everyone). They replace the random completion loot. The cards are kept in the save until one is picked. Loot from kills, mission effects, the 10% convoy launcher and the Black Site's 35% vault gun stay.
- On the map: flood water with ripples and wakes, and a veil of dark or fog beyond the team's sight that flares open up.
- `check:playtest` fights the Hive boss five times instead of once: about one fight in five goes badly by luck, before and after this change.

## Why
Testers found the missions repetitive. This is set 2 of the plan Tawan approved: the same map should ask for another team tonight, and winning should be a choice.

## Files
`src/game/{conditions,campaign,engine,sideops,types}.ts`, `src/components/{SideOpBoard,SideOps,Reports}.tsx`, `src/components/hud/TopTelemetryBar.tsx`, `src/art/opGlyphs.tsx`, `src/render/fx/{floodWater,sightVeil}.ts`, `src/render/DroneRenderer.ts`, `scripts/{check-conditions,check-playtest-fixes}.ts`

## Tested
- `bun run check:conditions`: rolls over 40 campaigns, reloads, old saves, each card pays what it says; then every mission x condition x pair on days 4, 6, 9 and 13 with a poor squad nobody helps. Forced ones alone: at least 56% won (none: 67 to 100%). The hardest optional pairs go down to 17% on days 9 and 13 (6 fights each). Nothing is unwinnable.
- `sim:campaign`, 3 campaigns before and after: same operations won, so the rewards do not move the main fights much.
- `bun run lint`, `bun run build`, check:districts, check:medic, check:playtest.
- Browser (software rendering) at 1366x768 and 844x390: board, mission, result, cards.

- After merging #93 (Thai districts): lint, build, check:conditions rules, check:districts, check:playtest and check:maps again; flood in market and harbour, fog in industrial, lights-out in hospital and (phone) downtown looked at on the new maps. The full balance table was not run again: #93 leaves layouts and rules as they were.

## Gun measurement (no gun changed)
Five soldiers with the same gun, equal level, nobody helping, all with armour-piercing rounds and the reload perk unless noted. FOB HP left / days won:

| Build | Day 9 (8 fights) | Day 12 (8 fights) |
|---|---|---|
| AR + AP + reload | 93% / 100% | 15% / 25% |
| AR + AP | 88% / 100% | 0% / 0% |
| AR + reload | 19% / 25% | 5% / 13% |
| AR, no kit | 20% / 25% | 0% / 0% |
| LMG | 99% / 100% | 54% / 75% |
| SR25 | 73% / 100% | 21% / 50% |
| M82 | 64% / 100% | 20% / 50% |
| Mixed AR, LMG, DMR, shotgun | 99% / 100% | 40% / 63% |
| SMG | 0% / 0% | 0% / 0% |
| Shotgun (match trigger instead of AP) | 0% / 0% | 0% / 0% |

The AR is not ahead: the LMG and a mixed squad beat it. What decides is armour-piercing rounds. SMG and shotgun squads cannot hold the wall.

## Open issues
- Not played by a person, not run on a real GPU.
- Hunt with a forced condition is still close to 100% for the bot.
- Set 3 (events in the middle of a mission) and 4 are not approved yet.
