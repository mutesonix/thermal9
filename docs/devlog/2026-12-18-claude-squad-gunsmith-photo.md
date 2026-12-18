# Squad inspector gunsmith: real gun photo with fitted parts
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-m7nzvn · PR (see STATUS)
- สรุป (Thai, 1–2 lines for Tawan): กล่อง Gunsmith ในหน้า Squad & gear (ด้านขวาตอนเลือกปืนของทหาร) เปลี่ยนจากรูป vector เป็นรูปปืนจริงของ Tawan แล้ว ชุดแต่งที่ติดอยู่ (กล้อง เก็บเสียง กริป ไฟ เลเซอร์ แม็ก) ขึ้นบนปืนตามขนาดจริง และกดจุดบนปืนเพื่อเลือกช่องแต่งได้เหมือนเดิม

## What changed
- `GunsmithBench` draws `MountedGunPhoto` (gun photo + fitted attachment cut-outs) instead of the `GunSvg` vector, with clickable mount-point markers placed at each slot's anchor from `src/config/gunMounts.json`. Active slot = amber marker, filled slot = solid marker.
- Falls back to `GunSvg` only when the gun has no photo or the photo fails to load.
- `tintClass` exported from `src/art/tacticalSvg.tsx` so the bench follows BHOT / NVG tint like the cards.
## Why
- Tawan: the gun preview on the soldier page was still a vector; use the real gun images and show fitted parts such as scopes.
## Files
- src/components/GunsmithBench.tsx — photo + anchor hotspots
- src/art/tacticalSvg.tsx — export tintClass
- docs/ARCHITECTURE.md — bench row
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome 1440×900 (temporary dev hook, not committed): M4 with LPVO + VFG + SOCOM, MP5 with EXPS3 + PEQ-15, Glock with T2 + M600 in the Squad & gear inspector; parts sit on the photo, clicking the optic marker selects OPTIC.
## Open issues / next steps
- Markers are square because the global style forces border-radius 0.
