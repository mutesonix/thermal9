# Interface sounds redesigned

- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-5metyg · #103
- สรุป: เปลี่ยนเสียง UI ทั้งชุด (ปุ่ม แท็บ ยืนยัน ย้อนกลับ ปุ่มล็อก สไลเดอร์ อัปเกรด รางวัล เริ่มวัน แพ้) เป็นเสียงนุ่ม แน่น ทันสมัย แทนเสียงโลหะจากเสียงรีโหลดปืน และเพิ่มเสียงเบาๆ ตอนเมาส์ชี้ปุ่ม

## What changed
- 12 button sounds and 4 stingers, all rendered by `tools/ui-sounds/make.py`. The old UI files are deleted.
- Tabs and sliders have their own sounds instead of a pitched-up tap / press.
- New: a very quiet tick when the mouse reaches a button.
- UI sounds drift ±1% in pitch instead of ±4%, so the tuned stingers stay in tune.
## Why
- Tawan asked for more modern UI sounds. The old clicks also came from a gun pack whose licence is unchecked.
## Files
- tools/ui-sounds/make.py, public/assets/sounds/ui/, src/game/audio.ts, src/uiFeel.ts, docs/AUDIO.md
## Tested
- bun run lint ✔ · bun run build ✔ · dev server in headless Chrome: all 16 files decode; hover, press, tap, tab, go, back, locked and slider each play the right sound; no hover sound inside one button or when a screen changes under a still mouse
## Open issues / next steps
- Levels were matched by measurement, not by ear. Tawan to compare old and new.
