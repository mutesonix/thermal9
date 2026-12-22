# Mission 0 round 5: generated textures, hospital doors, police at the cars, real sandbags, Huey landing + rotor wash, burst debris

**สรุป (ไทย):** ใส่ texture ที่ Tawan เจนมา (ถนน ฟุตปาท ผนัง ดาดฟ้า เหล็ก หนวด รอยแตก) คนวิ่งออกจากประตูโรงพยาบาล ไม่วาปโผล่ ดาวเปลี่ยนเป็นโมเดลผู้หญิงชัดขึ้น ตำรวจประจำข้างรถ (ครึ่งหนึ่งนั่งยอง) และแก้ตัวที่กระตุก คนไม่ตัดมุมทะลุตึกที่สี่แยก กระสอบทรายขึ้นจริงตอนกดวาง ซอมบี้เยอะขึ้น ฮ. ลงกลางถนนแบบบินจริง (เงยหัวชะลอ เด้งตอนแตะพื้น) ไม่ทับตึก/รถ flare เห็นชัด ลมใบพัดพัดควัน กระดาษ หมอก (ระบบใช้ซ้ำได้) ตำรวจขึ้น ฮ. ตอนจบ หนวดพุ่งแล้วเศษถนนกระเด็นแบบ physics และ ฮ. ไต่สูงขึ้นก่อนโดนดึง

- Agent: claude · Branch: `claude/project-thread-jbpjrp` (PR #44)

## Changes
- **Textures** (`public/assets/textures/m0/`, from `addgraphics/20261222/tex`): `thermalShaders.ts` gains `uDetailWorld` (world-space box projection of the detail map, metres per repeat) so kit pieces tile evenly whatever their UVs. `cityKit.ts` `worldDetail()` puts asphalt_cracked / sidewalk_tiles / wall_plaster_grime / concrete_roof / metal_rust on the city-kit materials (thermal side; NVG keeps the kit albedo); this reaches every city-kit map, not only Mission 0. The crack sheet is split into four alpha decals used by `mission0Dressing.ts`; tentacle_skin wraps the Hive tentacles.
- **Civilians** come out of two lit hospital doorways (`HOSPITAL_DOORS`) in a stream from the first frame; nobody is placed in shot any more. They turn into the cross street only when level with its footpath (cutting the corner took them through the corner blocks).
- **Dao** uses `Character_Female_08` (slim, long hair, skirt silhouette); Female_02 joins the civilian cast.
- **Police**: posts moved behind the two police cars, clear of the car bodies and the sandbag line (overlapping the old barrier blocks made collision push them every frame = the twitching cop). They hold their posts from the moment Thana arrives until the Huey is down; half of them kneel (`crouch` = UAL `Crouch_Idle_Loop`). At the LZ they wait clear of the rotor, run in once the skids touch (`engine.setMission0HeliDown`) and disappear aboard.
- **Sandbags**: placing them drops low bag walls into place bag by bag (gap between the cars + both outer ends), `mission0SandbagBlocks()` matches.
- **More infected**: waves are 12 / 18 / 38 (`stream()` in `MISSION0_WAVES`).
- **Huey**: lands dead centre of the avenue, nose along it (no building / car overlap). Approach and landing are flown with limited acceleration: banking, nose-up flare, slow ground-effect settle, lateral wander, skid bounce. Flares are bigger with hot ground pools and more smoke. Poles and cross-street wires are kept off the LZ.
- **Rotor wash** `src/render/fx/rotorWash.ts`: shared wind field (downwash column, ground outflow with ground effect, edge curl). The Huey registers as a source; smoke puffs (`DroneRenderer`), LZ paper, loose paper and fog banks read it. Any scene can call `rotorWash.set(id, x, y, z, power)`.
- **Crash**: the Huey climbs to ~14 m before the grab (timeline grab 3.4 / impact 6.2 / beat 9.6); each LZ crater throws ~34 tumbling, bouncing asphalt chunks with dust where they land.
- `layout.glb` re-exported (`bun run m0:export`) for the new posts and flare ring.

## Verified
- `npx tsx scripts/check-mission0.ts` OK, `bun run m0:check` clean, `bun run lint` + `bun run build` OK.
- Headless shots: opening, wave 2 (police kneeling at the cars), extract (flares), crash at 3.0 s (debris + climb). Landing controller simulated: hover reached within wave 3, touchdown ~7.6 s after the extract call.
