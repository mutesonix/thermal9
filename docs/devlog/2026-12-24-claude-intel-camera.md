# Intel mission: closer camera
- Date: 2026-12-24
- Agent: claude
- Branch / PR: claude/project-thread-xo9rku · #91
- สรุป: ภารกิจเก็บข่าวกรอง กล้องใกล้ขึ้นราว 1.7 เท่า ศัตรูยังเกิดไกลเท่าเดิม ภารกิจอื่นไม่เปลี่ยน

## What changed
- The Intel mission's lens is 0.6x the normal side-op field of view (about 24° to 14°). Wheel zoom and Z still work.
- The engine still gets the normal, wider frame for "can the player see this spot", so contacts do not spawn nearer the team.
- The field of view now cuts with the map instead of easing in after a map change.
## Why
- Tawan: the camera in the Intel spec op should be closer. The lane is 6 m wide and most of the picture was rooftops.
## Files
- src/render/DroneRenderer.ts — `INTEL_FOV_MULT`, `updateCameraAndSensors`
- docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run lint ✔ · bun run build ✔ · headless captures in two districts on top of PR #87: team in frame, 14.3° lens, spawn frame unchanged (still frames only)
## Open issues / next steps
- Not played by a person. The Endless-mode Salvage Run uses the same alley and keeps the old distance.
