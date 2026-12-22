# Mission 0 round 7: power lines, no hop in runs, civilians round cars, plain infected, nobody falls, script, no radio bed

**สรุป (ไทย):** เพิ่มสายไฟให้เสาไฟฟ้าครบทุกต้น เอาท่ากระโดดออกจากคนที่วิ่ง ให้คนธรรมดาหลบรถแทนการวิ่งติด Mission 0 มีแค่ซอมบี้ธรรมดา (ไม่มีตัวที่ยิงได้) ตำรวจไม่ล้มหรือตายแล้วและแก้บทให้ตรงกัน และเอาเสียง ว. ทหารออกจาก Mission 0

- Agent: claude · Branch: `claude/project-thread-jbpjrp`

## Changes
- `mission0Dressing.ts`: every utility pole is strung to the next pole on its kerb, even across a gap left where a pole was dropped for a car (before, a gap of more than 15 m broke the run, so many poles had no lines). Spans never cross the Huey's LZ. Wires are a little thicker and warmer so they read from the drone. A few spans across the street are kept.
- `psxHumanRig.ts`: sprint, jog and walk clips pin the lowest foot to the floor on every frame. The run cycle's flight phase read as a hop from above. Idle, crouch, death and roll keep the single per-clip ground offset from round 6.
- `mission0Decor.ts`: civilians steer round cars. They try the straight line, then wider angles to the side they last dodged to, then the other side, and run the first heading whose next 1.6 m is clear. The old sideways slide did nothing against a car square across the path. A 20 s headless sample at the start: 1 of 233 run samples moved less than 0.6 m in 2 s (a civilian just out of the doors).
- `mission0.ts`: all three waves are SHAM only. No SPIT (it shoots) and no RUN.
- `engine.ts`: at the wave-2 beat the fuel tanker still goes up down the cross street, but the cop no longer dies or falls; he stays on his post and boards the Huey. The beat id `wave2_cop_kia` is kept so saves and story triggers still match.
- `storyScript.ts`: the wave-2 lines no longer have Piak being bitten (now Sak calls him back behind the car, and they talk ammo and the Huey). The wave-3 lines no longer mention a big one, because there is no mini-boss: it is just more of them.
- `App.tsx`: the battlefield ambience bed (`ambient_bg.mp3`, with the military radio chatter) is off while Mission 0 runs. Every other mode keeps it.

## Verified
- `bun run lint`, `bun run build`, `npx tsx scripts/check-mission0.ts` (all 6 beats, no permadeath), `bun run m0:check` clean.
- Headless shots: lines visible between the poles at the intersection.
