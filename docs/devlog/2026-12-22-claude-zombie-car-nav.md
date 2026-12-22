# Infected no longer get stuck on cars
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-it81m8 · #51
- สรุป: ซอมบี้รู้ทางอ้อมรถจริงแล้ว ไม่ยืนดันรถค้าง ทั้งเกมปกติและ Mission 0 ทดสอบซ้ำได้ด้วย `bun run check:nav`

## What changed
- New `NavField`: walking distance to a goal over a 0.5 m grid. When a car blocks the straight way, infected follow it round.
- Main map: one field to the wire, built when the scenery is baked. It replaces the "try a few angles" steering.
- Mission 0: fields to the team and to Dao, refreshed as they move. A waypoint hidden behind a car is dropped.
- "Walk through the scenery" stays only as a last resort, triggered when a body makes no progress along its real way.
- `bun run check:nav`: fails if infected get stuck on a wreck jam or in Mission 0.
## Why
- They only looked 1.5-3 m ahead (or were pushed out of the car's side), so a car across the way or a pocket between two cars held them until they ghosted through it.
## Files
- src/game/nav.ts, src/game/engine.ts, src/game/types.ts, scripts/check-zombie-nav.ts
## Tested
- Real main-map scenery, 149 infected, seeds 1 and 2, before -> after: stuck bodies 22 and 9 -> 2 and 2; time walking through cars 218 s and 195 s -> 5 s and 5 s
- Mission 0 roadblock, nobody shooting: 48 of 51 and 46 of 51 reached the team -> all did in every run; also run merged with PR #48
- check-mission0, lint, build. Simulation only, not watched on screen.
## Open issues / next steps
- Infected reach the wire a little sooner (about 10% less time on the field), so waves may feel slightly harder.
- Side-op city maps (Escort / Hunt) have no car collision, so infected still walk through parked cars there.
