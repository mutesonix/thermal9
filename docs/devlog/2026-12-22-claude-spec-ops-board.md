# Spec-ops mission board you can read by eye
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-6uzwh3 · #70
- สรุป: หน้าเข้าภารกิจ spec ops เปลี่ยนจากตัวหนังสือล้วนเป็นภาพแบบ tacmap: แผนที่โฮโลแกรม 3D ของด่านจริงที่กำลังจะไปเล่น มีเส้นทางทีม ทางที่ฝูงเข้า จุดรับตัว และ Juggernaut ขยับให้เห็น พร้อมไอคอนภารกิจ ขั้นตอน 3 ช่อง รูปศัตรู รางวัล / สิ่งที่เสีย และเลือกทีมจากการ์ดรูปทหาร

## What changed
- New `SideOpBoard.tsx` replaces `SideOpsModal` (campaign district missions and Endless side ops; same rules and locks).
- New `OpMap.tsx`: the op's own arena in the tacmap hologram look; amber = team and route, red = the real entrances, drag to turn, wheel to zoom.
- New `opGlyphs.tsx`: 8 mission pictograms + small icons.
- `engine.sideOpSeed(id)`: the board shows the map that will be played. Campaign seeds are unchanged; Endless rolls a map when the board first shows it and a new one after each launch.
- `sideOpSalvage()` moved out of the engine so the board shows the real amount (same numbers).
- Loading screen also warms the mission map's shaders.
## Why
- Tawan: entering a spec-ops mission was text only and hard to grasp visually.
## Files
- src/components/SideOpBoard.tsx, OpMap.tsx, SideOps.tsx, CityMap3D.tsx, ZombieIndex.tsx, src/art/opGlyphs.tsx, src/render/holoMap.ts, src/game/engine.ts, sideops.ts, src/App.tsx
## Tested
- bun run lint ✔ · bun run build ✔ · check:sideops move, 1 seed on each of the 4 maps ✔ (difficulty table not run, balance untouched)
- Headless Chrome (software GPU): all 4 campaign missions, Endless Salvage Run, wounded soldier, 1024 / 1440 / 1920 wide, phone landscape, tablet portrait; launching plays the seed the board showed.
## Open issues / next steps
- Frame rate not measured on a real GPU.
- The DISTRICT OPS / SIDE OPS button and the live in-mission panel are restyled in the HUD thread's PR.
