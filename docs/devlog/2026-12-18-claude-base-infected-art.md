# Generated art in game: FOB skyline + Infected index portraits
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-3l6jab · (PR below)
- สรุป (Thai, 1–2 lines for Tawan): ใส่ภาพที่ Tawan เจนมา 25 ภาพ สกายไลน์เหนือฐาน FOB โตตามห้องที่สร้าง (14 ภาพ) และรูปซอมบี้ใน Infected index ครบ 11 ตัว ยังขาดภาพห้องในฐาน 11 ภาพ + tile 2 ภาพ

## What changed
- `src/components/FobSkyline.tsx` (new): replaces the hand-drawn SVG surface line on the FOB base screen. Background `sky_base` + props keyed out of black. Generator ×1–3, Workshop ×1–2, Comms mast grows 1→3, Quarters add huts (1 always), Motor pool humvee/truck/humvee, Engineering adds HESCO then watchtower; bunker + HQ always. Rooms under construction show scaffolding in their slot. HQ flagpole rises with commander rank. Endless mode shows the bare base.
- `BaseBuilder` takes `onChange` so the skyline redraws when a room is dug/built/demolished.
- `ZombieIndex`: big white-hot portrait per infected type (`public/assets/infected/*.webp`), tinted for BHOT/NVG like operator photos; falls back to the old SVG if an image fails.
- Art: Tawan's `D:\THERMAL\addgraphics\skyline_v1` and `zombies_v1` (Nano Banana). Skyline props cropped to content (base on bottom edge) with luminance alpha so they sit opaque on the ground; webp, ~1.5 MB total.
## Files
- src/components/FobSkyline.tsx, FrontEnd.tsx, BaseBuilder.tsx, ZombieIndex.tsx; public/assets/base/skyline/*, public/assets/infected/*; docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run lint, bun run build pass. Skyline layout checked with an offline composite (all rooms built).
## Open issues / next steps
- Not generated yet: room_operations, room_command, room_barracks, room_intel, room_training, room_generator, room_workshop, room_motorpool, room_comms, room_quarters, room_engineering, tile_rock, tile_empty (docs/BASE_INFECTED_ART_PROMPTS.md). Wire them into the room cards / excavation grid when they arrive.
