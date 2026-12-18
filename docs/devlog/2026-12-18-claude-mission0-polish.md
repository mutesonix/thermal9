# Mission 0 polish: real assets, retargeted animation, city-kit streets, heli crash cutscene
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-jbpjrp · (PR link in STATUS.md)
- สรุป (Thai, 1–2 lines for Tawan): รับงาน Mission 0 ต่อจาก Antigravity: ใช้รถ 13 รุ่น + traffic pack จาก add_20261218_v2 จัดเป็นแถวจอด/รถติด/ด่านตำรวจ/ซากไหม้, พลเรือน 16 แบบจาก Characters_PSX ที่ retarget animation UAL (วิ่ง/เดิน/ยืน/ตาย) จริง ไม่ทะลุรถ วิ่งทางเดียวกับซอมบี้, พื้นถนนเป็น city kit แบบ procedural, เสาไฟ/กระดาษ A4/ขยะ/ลังไม้, ใบพัด ฮ. หมุนตลอด, ไฟ+ควันบนรถ/หลังคา, หนวด Hive คว้าดาวและดึง ฮ. ตกเป็นคัตซีนสด

## What changed
- Started from Antigravity's uncommitted `gemini/mission0-cinematic-overhaul` working tree (commit `8139807`, kept as-is incl. its devlog) and reworked it.
- `src/render/procedural/psxHumanRig.ts`: rewritten. UAL1 clips (Sprint/Jog/Walk/Idle/Death01) are baked per-character onto the Mixamo-rigged Characters_PSX FBX: facing aligned from the shoulder line, each bone's rest pre-aligned along a fixed chain child, world-delta rotation transfer at 30 fps, hips delta scaled by leg ratio. Fixes the sideways strides / stuck-out arms.
- `src/game/mission0.ts`: new layout tail on a shared avenue + cross street (one junction), hospital car park lot, riverside blocks + alley; `mission0Vehicles()` (44 deterministic vehicles: parking rows, bumper-to-bumper jam, police roadblock, cross-street wrecks), `mission0BurningSpots()` (burning wrecks + 3 roof fires), OBB push-out for people vs cars, all infected spawns on the hospital (+z) side, `MISSION0_CRASH` cutscene timings.
- `src/render/procedural/mission0Decor.ts`: rewritten. Named car GLBs (cloned with `SkeletonUtils.clone`, they are skinned) + vehicles split out of the traffic pack, street lights / traffic lights recentred on their bases, bus stop, dumpsters, bins, crates, A4-size papers + debris + wind sheets, river, 14 civilians on lanes with look-ahead steering, Bell Huey at native scale with rotors spun on wall-clock time (the FBX "Take 001" only half-turned them), wave-3 hover → landing with dust → lift / tentacle grab / crash, 8 instanced tentacles (5 at the LZ, 3 foreshadow).
- `src/render/procedural/cityKit.ts` + `arena.ts`: `roads.lots` tiles parking lots with `Street_Asphalt_6x6`; Mission 0 uses the procedural city-kit streets instead of the flat ground. `arenaMesh.ts` skips grime/litter boxes for mission0.
- `src/game/engine.ts`: fires can sit at a height (`FireZone.y`); Mission 0 fires no longer leak into every side op; extraction ends into a live crash cutscene (`crashT`, `getMission0CrashT()`), `heli_crash` beat fires after it.
- `src/render/DroneRenderer.ts`: fire/ember height, tall smoke columns over standing fires, larger puff cap in mission0, camera frames the LZ during the crash.
- `public/models/mission0/`: cars/ (meshopt + webp, traffic pack 38.7→4 MB), chars/ (18 Characters_PSX FBX+PNG, UAL1_Standard.glb 7.6→2.5 MB), street furniture GLBs. Antigravity's unused flat_*.glb buildings removed.

## Why
- Tawan: Mission 0 looked "lame": paper too big, cars badly placed, animations wrong/unused, poor ground texture, rotor stops, no smoke/fire, no Hive tentacles, and the provided assets were not used.

## Files
- src/game/mission0.ts, src/game/engine.ts, src/game/arena.ts
- src/render/DroneRenderer.ts, src/render/glbWorld.ts, src/render/procedural/{mission0Decor,psxHumanRig,cityKit,arenaMesh}.ts
- public/models/mission0/**
- docs/ARCHITECTURE.md, docs/STATUS.md

## Tested
- `npx tsx scripts/check-mission0.ts` OK (all 6 beats in order), `bun run lint`, `bun run build` pass.
- Headless screenshots of every stage (start, wave 1–3, extract, crash cutscene t≈1–7 s) in WHOT and NVG.

## Open issues / next steps
- Not yet checked on a real GPU / at full frame rate; swiftshader only.
- Tentacle look is procedural spheres; a real Hive tentacle model would read better.
