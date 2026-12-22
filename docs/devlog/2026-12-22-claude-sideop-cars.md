# Escort / Hunt: infected walk round parked cars
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-it81m8 (follow-up to #51)
- สรุป: แผนที่ Escort และ Hunt ซอมบี้เดินอ้อมรถที่จอดแล้ว ไม่เดินทะลุ และตรวจแผนที่สุ่ม 600 แบบว่าไม่มีทางโดนรถขวาง

## What changed
- Parked cars on the street-grid maps now block infected, who path round them (A* on the 0.5 m grid).
- Spots shut in by cars count as closed. A contact pinned for 2 s climbs over the car, so an op can never hang.
- `check:maps` now also fails if a car blocks the team's route, or cuts off a spawn, mouth, street node or the pickup.
## Why
- Infected walked straight through parked cars on these maps.
## Files
- src/game/nav.ts, src/game/engine.ts, src/game/types.ts, scripts/check-citygen.ts
## Tested
- check:maps: 300 seeds per map type, 0 failures
- 16 simulated Hunt ops, 480 infected, nobody shooting: time inside cars 554 s -> 0 s; about as many reached the team (418 -> 415)
- 8 simulated Escort ops: 4 s -> 0 s, 163 of 240 reached the team in both
- check:nav, check-mission0, lint, build. Simulation only, not watched on screen.
## Open issues / next steps
- Soldiers and the VIP still have no car collision (their route is kept clear of cars). Barriers, bollards and dumpsters do not block anyone.
