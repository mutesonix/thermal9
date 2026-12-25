# Sharper thermal picture: grain, detail, body outlines
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-i5trqi · #105
- สรุป: ภาพกล้องความร้อน (WHOT/BHOT) คมขึ้น เห็นรอยแตกบนถนนและรายละเอียดรถ มีเม็ดนอยส์แบบเซนเซอร์จริง และตัวละครมีขอบสว่างอ่านง่ายขึ้น

## What changed
- RENDER HIGH draws the thermal picture at 1280x720 instead of 640x512. LOW and night vision stay at 640x512.
- Detail enhancement replaces the soft blur in the sensor pass. It never goes past the neighbouring pixels, so there are no bright fringes, and it leaves areas the depth of field blurred alone.
- The JPEG-like blocks are weaker (`uJpeg` 1 → 0.4).
- Grain: fine and coarse noise, 24 times a second, strongest in the dark. It keeps its size on 1080p and 4K.
- Blacks and whites roll off instead of clipping, so cold ground keeps a trace of its surface and hot bodies keep their form.
- Living bodies (soldiers, civilians, infected, bosses, the Hive's tentacles) have a hotter outline: `rim` in `createDualMaterial`, strength `BODY_RIM`. Cold unseen infected have none until they warm up.
## Why
- Tawan asked for grain, sharpness and clearer character edges on the thermal camera.
## Files
- src/render/thermalShaders.ts: sensor pass, `rim`
- src/render/DroneRenderer.ts: sensor size per quality, rim on Mission 0's cop and Dao
- src/render/models.ts, glbWorld.ts, heavyInfected.ts, procedural/mission0Decor.ts: rim on bodies
## Tested
- bun run lint, bun run build pass
- RTX 3070, 1920x1080, headless Edge: the same frozen frame with the old and new look, in Mission 0 and on the FOB map with a horde
- Also looked at BHOT, a rain night, NFOV and RENDER LOW, and switched LOW ↔ HIGH live
- Frame time while playing with a horde, old and new in turns: median 27.7 → 27.7 ms, then 22.3 → 22.3 ms. Mean 26.7 → 28.0 and 25.2 → 29.8 ms (other programs were running)
- The shaders are our own code; nothing is copied from LYGIA
## Open issues / next steps
- Not measured on a weaker GPU. If HIGH is too heavy there, lower the 1280x720 in `applyQualityState`
- Boss, tentacle and side-op close-ups were not checked one by one
