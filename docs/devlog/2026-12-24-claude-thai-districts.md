# Every district looks like its own part of a Thai town

- **Date:** 2026-12-24
- **Agent:** claude
- **Branch / PR:** claude/project-thread-tforlh / #93 (first #92, which was merged into #87's branch after that had gone into main)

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

## Second round (same day, Tawan's review)
- Downtown: the left rows stand 3 m further back, so the footbridge stairs and the crossing are clear of them. The cables
  on that side start behind the bridge.
- Harbour: `harborWater.ts` replaces the flat dark sheet. Swell and chop move, foam surges up the quay and the hulls about
  every six seconds and drifts back out as lace, whitecaps ride the higher swell. Water and foam were then
  made half as bright on screen (`BRIGHT`), as Tawan asked. Moored ships heave and roll a little.
- The ship's right side was missing (Blender drops a face laid on the points of another): hull sides now have their own
  points and the bow is closed. Same fix for the hospital's flag. Both sets rebuilt.

## Why
Tawan: the road in the middle, the cars and the fences were the same everywhere; only the edges changed, which are hardly seen.

## Files
`src/render/procedural/districtKit.ts`, `districtAvenue.ts`, `districtArena.ts`, `harborWater.ts` (new); `districtScene.ts`, `streetDressing.ts`,
`arenaMesh.ts`, `cityKit.ts`, `streetKit.ts`, `villageKit.ts`, `environment.ts`, `DroneRenderer.ts`; `src/game/arena.ts`,
`src/game/engine.ts`; `tools/village/`.

## Tested
- `bun run lint`, `bun run build`: pass.
- Headless Edge: all 7 FOB maps and 14 side-op maps rendered in WHOT, two side-op maps in NVG.
- A full TIDE wave without defenders on each of the 7 FOB maps in the page: everyone arrives, nobody stuck.
- 84 to 103 fps on the FOB maps on the desktop used (no phone tested).
- Second round: harbour, downtown and hospital rendered again; harbour, downtown and market also in NVG. Wave run again on
  the first three: everyone arrives; one of 128 stood still for over 3 s in downtown before going on. Harbour 142 fps.
- `check:maps`, `check:districts`, `check:playtest`: pass.
- `check:nav` and `check:sideops` (black site) fail; `check:nav` gives the same numbers and `check:sideops` the same
  failure on the branch this one starts from.

## Open issues
- The elevated railway downtown lies beyond the usual view; it shows when the camera looks further up the road.
- Of the FOB maps only harbour, downtown and market were looked at in NVG.
- Not tried on a phone.
