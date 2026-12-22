# FOB Humvees look like Humvees again in WHOT / BHOT
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-hy930l · #PRNUM
- สรุป: โมเดล Humvee ไม่ได้หาย แต่ลายพื้นผิวในกล้องความร้อนจางจนดูเป็นรถกล่อง ตอนนี้กระจก ประตู กระจังหน้า และลายพรางกลับมาชัดแล้ว

## What changed
- `loadHumvees`: thermal paint detail 0.14 to 0.55 (tyres 0.4), centred on the texture's own dark mean; hull temp 0.30 to 0.36; tyres 0.44 to 0.36.
- NVG / CCTV paint is untouched (Tawan asked for it dull in round 23).
## Why
- Tawan: the battlefield Humvee became a plain box. The GLB still loads, but its windows, doors and grille exist only in the texture, and round 23 cut that texture's thermal strength (0.32 to 0.14) while dulling the paint for NVG.
## Files
- src/render/glbWorld.ts, MAPS.md
## Tested
- bun run lint ✔ · bun run build ✔
- Headless stills before/after: game view, close-up, WHOT, BHOT, NVG.
- Full loading warm-up (hardware GPU path forced): the fallback box MRAP stays hidden and both Humvees stay visible.
## Open issues / next steps
- Not seen on a real GPU or on the live site.
