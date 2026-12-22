# Browser build held to 60 fps
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-22q5f6 · #56
- สรุป: เล่นผ่านเบราว์เซอร์ เกมล็อกที่ 60 fps ทั้งในสนามรบ แผนที่เมือง และหน้าไตเติล ส่วนแอป PC ยังวิ่งตามรีเฟรชเรตของจอเหมือนเดิม

## What changed
- New shared frame cap. All draw loops ask it on each animation frame, so the HUD marks are drawn on the same frames as the picture.
- 60 Hz monitors draw every frame as before. The PC app is not capped. Simulation speed is unchanged.
## Why
- Tawan asked for a 60 fps lock in the browser to stop stutter: on 120 / 144 / 240 Hz monitors the game tried to draw at the full refresh rate.
## Files
- src/frameCap.ts — the cap
- src/render/DroneRenderer.ts, src/components/{CityMap3D,TitleFx,TargetDesignator,SelectionTracker}.tsx — use it
## Tested
- bun run lint ✔ · bun run build ✔
- Cap alone, simulated 30–360 Hz monitors: 60 fps above 60 Hz, no skipped frames on a steady 59.94 / 60 / 60.5 Hz
- Real game in Chromium with a simulated monitor (no GPU, draw calls stubbed): Mission 0 and the city map draw 60 of 144 frames at 144 Hz, Mission 0 60 of 60 at 60 Hz, and 144 of 144 as the PC app
## Open issues / next steps
- Not yet tried on a real high refresh rate monitor.
- 60 does not divide evenly into 75 / 144 / 165 Hz, so frame gaps alternate there (about 14 / 21 ms at 144 Hz). 120 and 240 Hz are even.
