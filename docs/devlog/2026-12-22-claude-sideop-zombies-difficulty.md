# Side ops: no more warping infected, difficulty climbs by day
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-hpv7a4 · #62
- สรุป: ซอมบี้ใน side op เกิดนอกสายตากล้องเสมอ เดินอ้อมตึก ตู้ รถ และของขวาง ไม่ค้างตามมุมซอย ส่วนความยากไต่ตามวัน ภารกิจบังคับวันแรกๆ ชนะได้ด้วยปืนพก

## What changed
- Contacts spawn only out of the camera's frame or behind a building. If there is no such spot, they wait. They hurry until the player can see them.
- Collision and way-finding on all four maps, not only cars on two: containers, sheds, dumpsters, crates, barrels, planters, jersey barriers. The Juggernaut has its own wider grid.
- Alley joints no longer hold infected against a wall that is not there. The "walk through the car after 2 s" fallback is gone.
- `sideOpThreat(day)` drives numbers, types, HP and the Juggernaut (8% HP and light armour on day 2, full-grown on day 24). Spitters from day 5, bloaters from 6, plated from 8-9, a possible second Juggernaut from 16 (Hunt) / 20 (Black Site).
- `bun run check:sideops [move|balance] [seeds] [op]`.
## Why
- Tawan: infected warp or run through buildings in some side ops, and some ops are too hard for pistols.
## Files
- src/game/engine.ts, nav.ts, sideops.ts, types.ts, src/render/DroneRenderer.ts, scripts/check-sideops.ts
## Tested
- Same simulation before -> after (5 maps per op, nobody shooting, seconds are summed over all bodies): appeared on camera 38 -> 0; inside buildings / containers 2 s -> 0; inside cars and props 130 s -> 0; stuck 217 -> 0
- Win rate with three pistols on day 2, no player input: Escort 0% -> 100%, Hunt 0% -> 100%, Black Site 0% -> 100%, Salvage 100% (it was easy because infected got stuck)
- Day 18 with modest gear, no player input: 75-92% depending on the op
- Real renderer in a headless browser, 27 s of each op: no contact spawned inside the live camera's view
- check:maps (150 seeds per map type), check:nav, check-campaign, check-mission0, lint, build. Not played through by hand.
## Open issues / next steps
- Soldiers still shoot through buildings on side ops (there is no line-of-sight check).
- Soldiers and the VIP have no collision with props.
