# Campaign map: monochrome hologram look
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/citymap-holo-1797909358 · #43
- สรุป: แผนที่เมือง (หน้า FOB + แผนที่เต็ม) เปลี่ยนเป็นโทนขาวดำแบบภาพอ้างอิงของ Tawan: ตึกสูงเป็นแก้วโปร่งขอบเรือง ตึกเตี้ยเป็นบล็อกเทา พื้นดำมีกริดบาง เส้นขาวบาง วงระยะ ป้ายชื่อนอนบนพื้น ชัดตื้นแบบ tilt-shift และเกรนฟิล์ม

## What changed
- New `src/render/holoMap.ts`: glass tower shader (edges, vertical light streaks, floor lines, additive), shader grid on the ground, post pass (mono grade, tilt-shift focused on the picked district, soft glow, vignette, grain; BHOT inverts).
- CityMap3D: towers ≥ 10 units are glass, the rest solid grey; district control reads as brightness; overlay lines white (front line bright, hostile borders dashed), range rings around the FOB and the target, ringed-square target marker, bearing line, district names + grid codes painted flat on the ground. Pins are small mono markers (only counterattack text and the Hive dot keep red).
- Outskirts get the same look (glass towers, mono). `?psx=1` brings back the old PSX dither look.
- Tacpad legend switched to greys.
## Why
- Tawan sent a reference (black/white holographic city, glass towers, thin lines, flat labels, shallow focus + grain) and asked for the map in that tone and style.
## Files
- src/render/holoMap.ts (new), src/components/CityMap3D.tsx, src/components/cityMapOutskirts.ts, src/components/FobTacpad.tsx
## Tested
- bun run lint ✔ · bun run build ✔ · screenshots of the full tacmap and the FOB tacpad (swiftshader).
