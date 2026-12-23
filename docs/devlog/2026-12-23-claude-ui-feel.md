# UI animation and button feel

- Date: 2026-12-23
- Agent: claude
- Branch/PR: claude/project-thread-0p0qhk, #PRNUM (on top of #74)

## สรุป
ทุกปุ่มในเกมกดแล้วยุบ เด้งกลับ ทิ้งรอยความร้อนที่ค่อยๆ เย็นลง และมีเสียงโลหะจริงจากเสียงรีโหลดปืน หน้าจอเปิดเหมือนกล้องความร้อนเพิ่งติด แถบเลือกเมนูเลื่อนตาม ตัวเลขเงินวิ่ง

## What changed
- `src/uiFeel.ts`: one document listener gives every button press, click, buy and "locked" feedback. No per-button code; `data-feel="back | buy | go | tab | tap | none"` overrides the guess.
- Effects are drawn in a fixed layer over the page, so a button that vanishes on click still finishes its effect.
- `src/components/motion.tsx`: `GlideMark` (picked mark slides between tabs), `Roll` (numbers count, spent / gained amount floats out).
- `src/styles/feel.css`: frames power on, headings wipe in, amber button glints, upgrade pips fill.
- Sounds: 8 short clicks cut from the gun reload recordings (`public/assets/sounds/ui/`), no synth beeps.
- Full screens no longer fade in from transparent: the battlefield used to show through for a moment between two menus.
- Buying a Command upgrade now plays the upgrade chime.

## Why
Tawan, 2026-12-23: make the UI animation cool and the buttons feel good to press.

## Tested
- `bun run lint`, `bun run build`.
- Headless Chrome at 1440x860 (mouse) and 844x390 (touch): pressed real buttons in the endless tacpad, Command upgrades, armory (4 pages, buying) and the battle HUD; checked the sound, vibration and effect of each kind, that locked buttons knock, that Enter works, that no button stays shrunk and no effect is left behind, and `prefers-reduced-motion`.

## Open issues
- Levels were set by measurement, not by ear. Not tried on a real phone.
- iPhone browsers have no web vibration, so the buzz is Android only.
- Campaign screens and the spec-ops board use the same parts but were not clicked through in this pass.
