# Every district looks like its own part of a Thai town

- **Date:** 2026-12-24
- **Agent:** claude
- **Branch / PR:** claude/project-thread-tforlh / #92 (on top of #87)

## สรุป
แมพหลัก (FOB) ทั้ง 7 เขตและแมพภารกิจรองไม่ใช้ถนน รถ รั้ว และอาคารชุดเดียวกันแล้ว แต่ละเขตมีของตัวเองแบบเมืองไทย:
ตลาดมีแถวเต็นท์และตุ๊กตุ๊ก, ที่พักอาศัยเป็นตึกแถวกับบ้านหลังคาสังกะสี, นิคมมีโรงงานหลังคาจั่ว ถังน้ำมัน และแนวท่อ,
ท่าเรือมีเครนยกตู้ เรือ และน้ำ, โรงพยาบาลมีตึกขาว ป้าย และรถพยาบาล, ใจกลางเมืองมีสะพานลอยและทางยกระดับ, รังใหญ่เป็นฐานคอนกรีตที่ถูกยึด
ผังแมพ เส้นทางเดิน และความยากไม่เปลี่ยน

## What changed
- 64 new models in nine sets (`public/models/src/districts/`, 4.7 MB), modelled in Blender by `tools/village/districts.py`:
  facade modules, tin roofs, Thai vehicles and the landmarks of each district. No downloaded assets.
- FOB avenue: `buildDistrictAvenue()` lays a new road, verges, fences, vehicles and buildings for the archetype of the
  district, and hides the old avenue's (road marks and litter included) until the district ends. The FOB itself is untouched.
- Market keeps the narrow alley of #87 and gains rows of tents and tuk-tuks.
- Side ops: `ArenaLayout.theme` says which district a map lies in. Buildings, streets, fences, containers and parked cars
  are drawn from that district's kit. Endless picks a theme from the map seed. Layouts are byte for byte the same.
- `compress.sh` sorts the sets into `village` or `districts`.

## Why
Tawan: the road in the middle, the cars and the fences were the same everywhere; only the edges changed, which are hardly seen.

## Files
`src/render/procedural/districtKit.ts`, `districtAvenue.ts`, `districtArena.ts` (new); `districtScene.ts`, `streetDressing.ts`,
`arenaMesh.ts`, `cityKit.ts`, `streetKit.ts`, `villageKit.ts`, `environment.ts`, `DroneRenderer.ts`; `src/game/arena.ts`,
`src/game/engine.ts`; `tools/village/`.

## Tested
- `bun run lint`, `bun run build`: pass.
- Headless Edge: all 7 FOB maps and 14 side-op maps rendered in WHOT, two side-op maps in NVG.
- A full TIDE wave without defenders on each of the 7 FOB maps in the page: everyone arrives, nobody stuck.
- 84 to 103 fps on the FOB maps on the desktop used (no phone tested).
- `check:maps`, `check:districts`, `check:playtest`: pass.
- `check:nav` and `check:sideops` (black site) fail; `check:nav` gives the same numbers and `check:sideops` the same
  failure on the branch this one starts from.

## Open issues
- The elevated railway downtown lies beyond the usual view; it shows when the camera looks further up the road.
- FOB maps were not looked at in NVG: the test rig did not switch the optic there.
- Not tried on a phone.
