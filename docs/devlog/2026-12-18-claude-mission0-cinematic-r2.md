# Mission 0 round 2: cinematic pass (camera, crowd, Dao, roadblock, LZ, crash cutscene, chapter card)
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-jbpjrp · #35
- สรุป (Thai, 1–2 lines for Tawan): Mission 0 รอบ 2: กล้องกลับฝั่งมองย้อนไปทางที่ซอมบี้ไล่, คน 46 คน, ดาววิ่งนำก้มตัวกุมหัว ธนาเดินถอยหลังยิง, ตำรวจ+จ่าศักดิ์อยู่ที่ด่านตั้งแต่แรกแล้วเริ่มยิงเมื่อมาถึง, ไม่มีลาน H แต่มี flare บนถนน, ใบพัด motion blur + ลมพัดกระดาษปลิว, ควันทั่วเมือง, ซ่อน UI หลัก, ระเบิดอยู่ไกลคน, คัตซีน ฮ. ตกกดอะไรไม่ได้ ภาพสั่นเบลอ หนวดหดหาย ตาหลับ ข้อความเล่าเรื่อง แล้วเข้า intro ไม่มีข้อความ, กด Campaign เข้า Mission 0 พร้อม BANGKOK 2038, เพลงทุกช่วง

## What changed
- Camera (`DroneRenderer.updateCameraAndSensors`): Mission 0 yaw +π, target between Thana and Dao pushed 4.5 m up-street (towards the chase); looks ahead at the LZ during the extract, frames the LZ + shakes during the crash.
- Team (`engine.moveSideOpTeam`): in Mission 0 Dao runs 3.4 m ahead, Thana backs up behind her facing the threat, no bounding; escort speed 1.75. Dao plays a jog with a new cower overlay (`PsxHumanHandle.setCower`: spine lean + both hands on the head, world-space aims so it works on any Mixamo model).
- Roadblock: Sgt. Sak and the cop exist from the start (`engine.m0Standby`, drawn via `engine.renderOperators()`), hold their `m0Post`, and join the squad (start shooting) when Thana gets within 13 m. The cop is a Characters_PSX policeman (`OperatorEntity.psxModel`); when he is killed he plays the death clip and his body stays.
- Explosions moved away from people (behind the hospital, far down the cross streets); the tentacle burst is rubble/dust only.
- LZ: painted H pad removed; 7 lit road flares (hot cores, 2 flickering red lights kept in the scene at 0 until lit, flare smoke).
- Huey: translucent motion-blur discs over both rotors (opacity follows rotor speed); rotor wash pushes 90 loose sheets/cards round the LZ (radial push + lift, gravity, drag, ground skid, bounce off cars).
- City: 16 distant smoke columns (`spawnPuff 'tower'`); crowd 14 → 46 civilians, spawning until the intersection prep.
- HUD: Mission 0 hides TopTelemetryBar / SquadDock / inspector / CommandDeck / selection tags / loot feed; `Mission0Hud` keeps the objective, tutorial buttons, "hold LMB = point targets" and a grenade button.
- Crash cutscene (`Mission0Hud`): letterbox, blur/judder, subtitles, input blocked; tentacles sink after impact (`MISSION0_CRASH.beat` 7.4 → 8.6); then eyelids close (`EyesClose`), narration (`NARRATION`), `IntroSequence bare` (clips only, no text) and the FOB.
- `IntroSequence`: all shots mounted + preloaded and cross-faded (no black frame between clips; the title shot no longer fades in from black).
- Start: Hub "Campaign" on a campaign without Mission 0, and the FOB Mission 0 button, open `ChapterCard` ("BANGKOK 2038" fades in over black), which starts Mission 0 under the black.
- Music: Elegy (car park) → Quiet Tension (run to the roadblock) → Ostinato of Dread (wave 2) → Wall of Noise (wave 3 + extract) → silence over the crash → Elegy for the black-out, narration and intro.

## Why
- Tawan's round-2 feedback on Mission 0 (more people, Dao leading and cowering, police already there, camera looking back, no H pad, flares, rotor blur + wash, hidden HUD, explosions away from people, a real cutscene ending, BANGKOK 2038 opening, music).

## Files
- src/game/{engine,mission0,types}.ts
- src/render/DroneRenderer.ts, src/render/procedural/{mission0Decor,psxHumanRig}.ts
- src/components/{Mission0Hud,IntroSequence,FrontEnd}.tsx, src/App.tsx, src/index.css

## Tested
- `npx tsx scripts/check-mission0.ts` OK, `bun run lint`, `bun run build` pass.
- Headless screenshots: car park, run down the avenue (Dao cowering ahead of Thana), roadblock, wave 2, extract, crash t≈1.5–8 s, black-out + narration.

## Open issues / next steps
- Not checked on a real GPU. ChapterCard and the bare intro were checked by code only, not filmed.
- No new music file: Mission 0 reuses the existing six tracks.
