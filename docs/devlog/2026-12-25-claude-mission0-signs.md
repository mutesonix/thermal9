# Mission 0 store signs from the shared Thai sign set

**สรุป (ไทย):** ป้ายชื่อห้างกับจอ LED ใน Mission 0 เปลี่ยนจากภาพวาดในโค้ด (canvas) มาใช้โมเดลป้ายชุดกลางของเกม (PR #100) ห้างแรกใช้ `sg_plaza` กับจอ `sg_screen1` ห้างที่สองใช้ `sg_grand` กับ `sg_screen2`

- Agent: claude · Branch: `claude/project-thread-jbpjrp` (restarted from main after #96 and #100 merged)
- Asked by the coordinator after PR #100 (shared signs from Tawan's texture sheets) landed.

## What changed
- `src/render/procedural/mission0Mall.ts`: the canvas sign textures and their materials are gone. A store's name is a lightbox from `tools/village/signs.py` (`STORE_NAMES`), fitted into the old sign's space (up to 24 x 5 m, just over the entrance canopy); the screen beside it is `SCREENS`. Without the sign models the fronts simply have no sign.
- `arenaMesh.ts`: no sign textures to free any more.

## Verified
- Headless shots of the store front, wave 2 and the crash framing. `bun run lint`, `bun run build`, `npx tsx scripts/check-mission0.ts`, `bun run m0:check` OK.
