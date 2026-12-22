# Filmic depth of field
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-owaqn7 (on top of #63)
- สรุป: เพิ่มภาพชัดตื้นแบบเลนส์ถ่ายหนัง ของใกล้กล้องกับฉากไกลเบลอเป็นโบเก้ แต่แนวกำแพง ทีม และจุดที่ชี้เป้ายังคม เปิด/ปิดได้ในหน้าตั้งค่า และวาดฉากน้อยลงกว่าเอฟเฟกต์เดิม

## What changed
- New lens blur replaces three's BokehPass, whose blur was about 2 px and hardly showed. Bright points open into round discs, near objects spill over what is behind them, and sharp subjects do not leak into the blur.
- The wall, the squad and the ground in front of the wall are always fully sharp. Far blur is capped lower than near blur, because infected come from there.
- Holding the IR mark pulls the marked spot into focus while the squad stays sharp.
- Night vision has the effect too (it was off there because of its cost).
- The sensor's 8x8 compression blocks fade out in blurred areas, where they chopped up the smooth blur.
- Settings: DEPTH OF FIELD · FILMIC / OFF, saved on the device. RENDER LOW still has none.
## Why
- Tawan asked for filmic depth of field.
## Files
- src/render/fx/filmicDof.ts: the effect. src/lens.ts: the setting
- src/render/DroneRenderer.ts: passes, focus range. src/render/thermalShaders.ts: compression blocks
- src/components/DisplaySettings.tsx: the settings row (its rows now also show where fullscreen is unsupported)
## Tested
- bun run lint and bun run build pass
- Headless stills, effect off and on: FOB map, Mission 0 start, Hunt, Black Site, Escort in night vision, FOB with the IR mark held
- One FOB frame with 27 infected: 3282 draw calls with the old effect, 2132 with the new one, 2129 with it off (Mission 0 start: 3623 old, 2404 new)
- The setting switches the effect on and off live, is saved, and applies again after a reload
## Open issues / next steps
- Not seen in motion or measured on a real GPU (none in the cloud)
