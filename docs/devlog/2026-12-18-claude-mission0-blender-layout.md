# 2026-12-18 · claude · Mission 0 map editable in Blender

**สรุป (ไทย):** Mission 0 แก้ฉากใน Blender ได้แล้ว โดยเกมอ่าน `public/models/mission0/layout.glb` จากชื่อ object (CAR_, BLDG_, PROP_, FURN_, ASSET_, NAV_, COL_, SPAWN_W1-3, SQUAD_, FLARE, FIRE) ถ้าตั้งชื่อผิดจะขึ้นคำเตือนแล้วข้ามชิ้นนั้นไป เกมไม่พัง มีคำสั่ง export แมพเดิมเป็นไฟล์ Blender และคำสั่งตรวจไฟล์ วิธีใช้อยู่ใน docs/MISSION0_BLENDER.md

## Changes
- `src/game/mission0Layout.ts` (new): pure GLB-JSON parser (no three.js), node hierarchy -> world transforms, name grammar `<PREFIX>_<arg>+opt`, Blender `.001` suffixes stripped, Thai warnings; `setMission0Layout` / `loadMission0Layout` (fetch once, a missing or broken file keeps the hand-made map).
- `src/game/mission0.ts`: every category the file has replaces the hand-made one (vehicles, buildings, props, NAV walk rects, spawns, squad posts, furniture, flares, rooftop fires); new `mission0Posts()`, `mission0Furniture()`, `mission0Flares()`, `mission0Assets()`, `mission0LayoutProblems()`; COL_ boxes and `+solid` assets join the vehicle push-out (buildings are kept out by NAV, as before: adding building push-out wedged infected in the alley).
- `arena.ts`: `Spawn.wave`; `engine.ts` picks Mission 0 spawns by wave tag instead of by index, posts from `mission0Posts()`.
- `mission0Decor.ts`: lamps/furniture/flares/ASSET_ models from the layout (the flare ring's RNG draws are kept, so nothing else in the decor moves).
- `App.tsx`: waits for the layout before `startMission0()`; dev-only orange warning box.
- `scripts/export-mission0-layout.ts` (`bun run m0:export`): writes the hand-made map as named proxy boxes + REF_ roads/route; `scripts/check-mission0-layout.ts` (`bun run m0:check`): warnings + diff against the code map. `check-mission0.ts` now plays on the shipped layout.
- Shipped `public/models/mission0/layout.glb` = export of the current map (round trip identical, 29 KB).

## Verify
`bun run m0:check` -> identical to code map, no warnings; a hand-broken copy (bad prefix, unknown car, car on route, scaled ASSET) gives the right warnings and the game shows them without breaking (screenshots). `check-mission0` OK with and without the layout. lint + build OK.
