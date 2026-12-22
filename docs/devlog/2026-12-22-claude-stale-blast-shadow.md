# Black shadow wedges on the ground removed
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-cqv2hb
- สรุป: เงาดำเป็นแฉกบนพื้นคือเงาของแสงระเบิดที่ค้างอยู่ แก้แล้วในภาพความร้อน (WHOT/BHOT) ทุกแมพ เหลือเฉพาะเงาจากดวงอาทิตย์

## What changed
- Thermal materials now read the sun's shadow map only (`sunShadow()` in the shader) instead of three's `getShadowMask()`.
## Why
- `getShadowMask()` also multiplies in point-light shadows, whatever the light's brightness. The explosion light stays in the scene at intensity 0 with its last shadow map frozen, so WHOT/BHOT kept that blast's shadows on the ground.
- Since the loading-screen warm-up (#52) sets off test explosions at (0, -25) in NVG, every main-map game started with them. A night-vision blast left the same thing on side-op maps.
## Files
- src/render/thermalShaders.ts
- docs/ARCHITECTURE.md
## Tested
- Real frames through the full thermal pipeline with shadows forced on (software GPU), same view before and after: main map after the full warm-up; Escort, Hunt and Salvage after a night-vision blast. Wedges gone, sun shadows still there.
- NVG blast still lights the ground. bun run lint, bun run build.
## Open issues / next steps
- Not checked on a real GPU, nor in Mission 0 / compound frames (same shader).
- Ground that was wrongly shaded is now its intended grey, so WHOT maps look a little brighter.
