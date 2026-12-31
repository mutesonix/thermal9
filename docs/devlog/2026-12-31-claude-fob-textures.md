# FOB textures: yard ground, barrier wall, tent canvas, ground marks
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-r8zkj7 · #PRNUM
- สรุป: ใส่เท็กซ์เจอร์ 4 ภาพของ Tawan: พื้นในฐาน กำแพงบังเกอร์ ผ้าใบเต็นท์ และรอยเลือด รอยล้อ รอยระเบิดบนถนนทุกด่าน

## What changed
- The yard has its own ground (it was the bare terrain, nearly black). Its outer edge crumbles into the soil.
- Barrier blocks show the four panels of the picture, another one on each side. The sand is now visible on top: a lid hid it.
- Both command tents, the barracks tents and the tarpaulins carry the canvas.
- Blood, drag, tyre and blast marks lie in the yard and on the roads of every map, Mission 0 included.
- The tent, wall and ground pictures are separate files, so remodelled props can use them.
## Why
- The yard is on screen most of the game and was the emptiest part of the picture.
## Files
- src/render/procedural/fobTextures.ts (new), fortifications.ts, streetDressing.ts, mission0Dressing.ts
- src/render/glbWorld.ts, src/render/fob/fobField.ts, src/render/DroneRenderer.ts
- public/assets/textures/fob/ (7 files, about 1 MB)
## Tested
- bun run lint ✔ · bun run build ✔
- Still frames, headless: industrial and residential FOB (thermal; industrial and residential night vision), endless FOB, all upgrades bought, one side op, Mission 0
## Open issues / next steps
- Frame rate on a real GPU not measured (the cloud has none).
- Night vision repeats the ground picture without the break-up layer the thermal view has.
