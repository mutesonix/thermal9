# Mission 0 civilians: feet grip the road, no jerking, looks over the shoulder
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-q4k73s · #PRNUM
- สรุป: พลเรือนใน Mission 0 วิ่งแล้วเท้าเกาะพื้น ตัวไม่กระตุก หันมองหลังเป็นระยะ และไม่วิ่งทะลุตัวกัน

## What changed
- The legs are played at the speed the person really covers (`PSX_GAIT_SPEED`), so feet no longer skate.
- Civilians run at 4.3–6.7 m/s (was 2.6–4.5): at the old speed, matching legs would look like slow motion.
- Baked walk / jog / sprint clips follow a smoothed floor line (`smoothFloor`) with at most 8 cm of flight, instead of
  pinning the lowest foot every frame. This is shared, so Thana, Sak, Dao and the police get the smoother clips too.
- Every few seconds a runner looks back over a shoulder (`setLookBack`).
- Runners push apart instead of passing through each other.
## Why
- Tawan: the running civilians in Mission 0 look bad.
## Files
- src/render/procedural/psxHumanRig.ts — smoothFloor, PSX_GAIT_SPEED, setLookBack
- src/render/procedural/mission0Decor.ts — civilian speed, leg rate, look back, elbow room
## Tested
- Test scene, before -> after: planted-foot slip per metre run, jog 0.85 -> 0.02 m, sprint 0.85 -> 0.11 m;
  fastest hip jerk, jog 2.25 -> 1.26–1.52 m/s, sprint 3.22 -> 1.05 m/s
- Mission 0 headless (software GL): start of the mission, runners overlapping 7.7% -> 0.8% of the time, none stuck
- bun run lint ✔ · bun run build ✔ · scripts/check-mission0.ts passes, but fails now and then on unchanged main too (7 of 40 runs)
## Open issues / next steps
- Not seen on a real GPU. No limp clip yet, and getting up is still the death clip played backwards.
- Dao, Thana, Sak and the police still use their own leg rates, which do not match the ground speed.
