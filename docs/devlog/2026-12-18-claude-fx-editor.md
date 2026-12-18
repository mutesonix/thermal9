# FX Editor (explosion / fire / smoke) + shared presets file
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-w70x8p · PR (see STATUS)
- สรุป: แยกโปรแกรม FX Editor ออกจากเกม (fx-editor.html / START_FX_EDITOR.bat) ปรับระเบิด ไฟ ควันด้วยแถบเลื่อน ดูผลสดในฉากเกมจริง กดเซฟแล้วเขียน public/fx/presets.json ไฟล์เดียวที่เกมโหลด ค่าเริ่มต้นหน้าตาเหมือนเดิมทุกอย่าง

## What changed
- New `src/render/fx/fxPresets.ts`: explosion (4 types), fire (3 kinds), smoke settings as data; loads `/fx/presets.json`, then a per-browser override; live updates via BroadcastChannel / storage event.
- `DroneRenderer` explosion, blast clouds, fires, gun smoke and `SmokeTrailSystem` read the presets (multipliers, 1 = old look).
- New standalone page `fx-editor.html` (`src/fxeditor/`): sliders, colour pickers, sensor switch, auto-repeat, preview in the game's own renderer.
- Vite: second build input + dev-only `/__fx/save` endpoint that writes `public/fx/presets.json`.
- `START_FX_EDITOR.bat`, `docs/FX_EDITOR.md`, ARCHITECTURE rows.
## Why
- Tawan wants to tune FX directly, separately from the game, with saves that the game uses (and Claude can tune the same file).
## Files
- src/render/fx/fxPresets.ts, public/fx/presets.json — presets + loader
- src/render/DroneRenderer.ts, src/render/fx/smokeTrails.ts, src/main.tsx — read presets
- fx-editor.html, src/fxeditor/* — the editor
- vite.config.ts, START_FX_EDITOR.bat, docs/FX_EDITOR.md, docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run lint ✔ · bun run build ✔ (dist has fx-editor.html + fx/presets.json)
- Headless Chromium on the dev server: editor loads the game scene, HE size 2.2 + red smoke previewed live; "use in this browser" switched an open game tab live; "save to game file" wrote public/fx/presets.json and a fresh game tab loaded it; fire tab in NVG and WHOT.
## Open issues / next steps
- Fire / smoke colours on FLIR are greys only (FLIR look is set by the thermal shader).
- Mission 0 set-piece fires use the same fire presets (molotov / napalm / spread by kind).
- Could be packaged as its own desktop window in the Tauri build later.
