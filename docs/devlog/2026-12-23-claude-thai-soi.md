# Narrow alley becomes an old Thai neighbourhood

- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-78fvkt · #87 (on top of #86)
- สรุป: เขตซอยแคบไม่มีตู้คอนเทนเนอร์แล้ว สองข้างเป็นบ้านไม้ ตึกแถว เพิงสังกะสี รถเข็น มอเตอร์ไซค์ และสายไฟพันกัน โมเดลปั้นใหม่ด้วย Blender ความกว้างซอยและความยากเท่าเดิม

## What changed
- Nine houses and nine street props modelled in Blender (`tools/village/`), about 4 MB in all.
- `buildNarrowStreet()` lays them out along the avenue: front and back row, poles with cables over the lane, stalls and motorbikes along the fronts, concrete paving, fences in the gaps.
- The avenue's wrecks, barriers, lamps and wires on that strip are hidden during the district and come back after it.
- The strip between two alley mouths is solid for the infected, so none wander behind the houses.
- The left wall lamp points along the front of the FOB in this district: on night vision it burnt out the first house.
- The village models load on the loading screen.

## Why
Tawan: containers do not suit Thailand; he sent a picture of the neighbourhood he wants and asked for this one level first.

## Files
`src/render/procedural/{districtScene,villageKit,streetKit,streetDressing}.ts`, `src/render/DroneRenderer.ts`, `src/game/districts.ts` (comment), `tools/village/`, `public/models/src/village/`, `MAPS.md`

## Tested
- `bun run lint`, `bun run build`, `bun run check:districts`: pass.
- Walking grid exported from the browser, 150 infected with nobody shooting, 3 runs plus 2 other district seeds: all reach the wall, none stuck, none walking through scenery.
- `bun run check:nav` fails exactly as it does on #86 without this change (main map 5 stuck of 149, Mission 0 on its known count).
- Headless Chrome: white-hot and night vision, orbit to both sides, a fight with the HUD, leaving and re-entering the district (hidden dressing is restored, no geometry leak).
- The district adds 29 meshes and about 420,000 triangles.

## Open issues
- Not played by a person. Frame rate on a real GPU is not measured.
- From the far left of the orbit the two-storey houses hide the left edge of the lane.
