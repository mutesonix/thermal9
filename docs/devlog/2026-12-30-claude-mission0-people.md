# Thana, Sgt. Sak and the police remodelled
- Date: 2026-12-30
- Agent: claude
- Branch / PR: claude/project-thread-g02bkx, PR #112
- สรุป: ปั้นธนา จ่าศักดิ์ และตำรวจชายหญิงใน Mission 0 ใหม่ให้เข้าชุดกับทหารใหม่ ตามภาพตัวละครในเนื้อเรื่อง มือกำปืนพกจริงและเล็งสองมือ

## What changed
- Thana: swept-back hair, long dark field coat, headset round the neck, ring on a cord. No army kit.
- Sgt. Sak: moustache, aviators on his head, reflective vest, whistle, duty belt, high boots.
- Traffic police: a man and a woman in uniform, reflective vest and peaked cap; one of the men goes bareheaded.
- Pistols: the sculpted handgun sits in a closed hand and follows it, and the free hand supports it when aiming. It was a
  box floating at the wrist.
- Dao reads slightly warmer in WHOT / BHOT, the same setting as the others.

## Why
Tawan: model Thana, Sak and the Mission 0 police to match the new soldiers.

## Files
- tools/soldiers/people.py (new), build_soldiers.py
- public/models/src/thana.glb, sak.glb, cop_m.glb, cop_f.glb
- src/render/procedural/psxHumanRig.ts (`CAST`, `holdGun`), mission0Decor.ts, src/render/DroneRenderer.ts, src/game/mission0.ts

## Tested
- bun run lint, build, check:throw, check:medic, check:playtest, check:cover, check-mission0: all pass
- Real game in headless Edge on the GPU: start of Mission 0, the roadblock in wave 2 with everyone aiming, Sak's throw, WHOT,
  BHOT, NVG and CCTV. The fight was fast-forwarded by script, not played by hand
- Test page: idle, aim, walk, jog, sprint, crouch, throw, death

## Open issues / next steps
- The fleeing civilians are still PSX models.
- Not looked at: the helicopter ending with the new models.
- NVG and CCTV at the roadblock are washed out by the lights in the test pictures, so the people are hard to see there. Not
  compared with main, so it is unknown whether that is older than this change.
