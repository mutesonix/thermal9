# Campaign map: city continues past the edge, fades into fog
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-zhqly8 · #37
- สรุป: แผนที่เมืองไม่ขาดที่ขอบแล้ว ถนน ตึก และแม่น้ำต่อออกไปรอบๆ แบบไม่มีรอยต่อ ยิ่งไกลยิ่งเตี้ยและบางลง แล้วกลืนเข้าหมอก

## What changed
- New `src/components/cityMapOutskirts.ts`, called once from CityMap3D: a street grid that starts at each city edge and runs 1500 units out, blocks + instanced buildings (lower and sparser with distance), the river stretched straight out of both edges, a ground texture and two haze layers that fade it all into the fog colour.
- The outskirts get the same dark wash as districts with no intel, so they meet unexplored districts without a seam; explored districts still stand out with their tint.
- Pan limit widened (±0.7 of the map) so the outskirts can be seen. Same seed → same outskirts. Nothing out there is selectable.
## Why
- Tawan: the map should carry on seamlessly past its edge, with fog only when it gets far; fog on the other edges too.
## Files
- src/components/cityMapOutskirts.ts (new), src/components/CityMap3D.tsx
## Tested
- bun run lint ✔ · bun run build ✔ · screenshots of the full tacmap (normal + zoomed out) and the FOB tacpad preview.
