# Mission 0 round 9: Thai shopping district, a real helicopter crash

**สรุป (ไทย):** แมพ Mission 0 เปลี่ยนเป็นย่านห้างแบบไทย (โรงพยาบาล ตึกแถว ออฟฟิศจากชุดโมเดลเขตไทย และห้างสรรพสินค้า 2 หลังที่มีป้ายชื่อภาษาไทยกับจอ LED) ฉาก ฮ. ตกใหม่: ใบพัดฟาดพื้นแล้วหัก เหลือตอใบงอติดดุม ชิ้นใบพัดปลิวกระเด้งพื้นและรถ หางหักปลิว ตัวเครื่องเด้งแล้วไถล ฝุ่นใต้ใบพัดเป็นแผ่นฝุ่นราบกับพื้นแทนก้อนกลม ตำรวจหยุดยิงตอน ฮ. ตก และดาวตัวเล็กกว่าธนาชัดขึ้น

- Agent: claude · Branch: `claude/project-thread-jbpjrp`
- Tawan's notes (2026-12-24): smoke under the Huey still round; Thana still looks smaller than Dao; police must stop firing when the Huey goes down; make the map Thai like the other districts but a mall area ("คนห้าง", read as ย่านห้าง: Claude's reading, not confirmed); the crash should look real: blades strike, bend, break and fly, no clipping.

## What changed
- `src/render/procedural/mission0Mall.ts` (new): Mission 0's blocks drawn from the district kit by block seed: hospital (start), shophouses by the river, offices down the avenue, and two department stores (north-east corner of the junction, and the one by the LZ the crash is framed against). A store: tall box, glass ground floor between piers, entrance canopy on posts, cladding fins, a lit Thai name sign (canvas texture, redrawn once the Thai font is in) and on the first one an LED advert screen; chillers and a billboard on the roof. Made-up store names only. Footprints are unchanged (the walking grid and the fight are as before); the stores are drawn at least 13 m high, buildings do not collide.
- `arenaMesh.ts` / `cityKit.ts`: Mission 0 with the district kit loaded skips the downtown buildings (`buildKitMeshes(..., ownBuildings)`), keeps its city-kit roads. `mission0Dressing.ts` drops its box signs, awnings, tanks, masts and dishes then (the Thai buildings carry their own).
- Crash (`mission0Decor.ts`): the rotor breaks the moment its disc reaches the road (or at impact): bent stubs stay on the hub, four blade pieces leave on the spin tangent at 13–24 m/s, tumble, bounce on the road, glance off cars and props (`pushOutOfMission0Obstacles`) and come to rest; the tail rotor tears off at impact. The body bounces twice, skids along its line of travel and rocks to a stop. Everything resets if the mission restarts.
- Rotor-wash dust (`DroneRenderer.ts`): flat streaks lying on the ground, stretched along the wash direction (`spawnSmokePuff` opts `flat`, `aspect`), not upright sprites. `wispSmoke.ts` textures are domain-warped filaments.
- `engine.ts`: nobody fires in Mission 0 once the stage is `done` (the crash).
- Dao 0.84 (was 0.93), Thana 1.1 (was 1.06).

## Verified
- Headless shots of the start, wave 2, the store front, and the crash at several times (blade pieces in flight at 6.6 s, resting about 25 m out at 9 s).
- `bun run lint`, `bun run build`, `npx tsx scripts/check-mission0.ts`, `bun run m0:check` OK. Layout data is unchanged, so no `m0:export`.

## Not done / open
- The impact explosion's volumetric fireball (shared explosion FX, tuned in the FX Editor) is still lumpy; not changed here.
- Frame rate on a real GPU not measured.

## Follow-up: the empty patch by the store (Tawan, 2026-12-25)
- Cause: the river's water plane sat at y −0.35, under the street ground that has covered the whole map since the city-kit streets, so the river showed as bare ground. The water now lies just above it (`WY` in `mission0Decor.ts`), with a canvas ripple texture.
- The stretch between the car park and the store now has a wooden pier with a sala and a Thai name board, a river bus and long-tail boats tied up (bobbing), one capsized, one burning with smoke, water hyacinth rafts and floating rubbish.

## Follow-up: new boats (Tawan, 2026-12-25: the boats did not look good, match the game's look)
- The code-built boxes are gone. The pier, river bus and long-tail boats are now Blender models in a new `river` set of `tools/village/districts.py` (same kit, painted and baked like the Thai buildings): `longtail` (canopy), `longtail_open`, `riverbus`, `pier` (deck on piles, tyre fenders, rail, a Thai sala). Built with `python tools/village/build_village.py <out> river` and `tools/village/compress.sh <out>` into `public/models/src/districts/river.glb` (447 KB); `river.blend` is in project files under `models/village/`. `districtKit.ts` loads the set; `mission0Mall.ts` (`RIVER`) places them; one long-tail is on fire (smoke from `mission0Decor.ts`), one capsized.
- The round hyacinth blobs and the canvas pier sign are removed (signs go to the shared Thai sign set).
