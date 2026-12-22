# Fullscreen / windowed setting
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-nefgx7 · #49
- สรุป: เพิ่มตั้งค่าหน้าจอใน Settings เลือก FULLSCREEN / WINDOWED ได้ ในแอป PC เลือกขนาดหน้าต่างได้ด้วยและจำค่าไว้เปิดครั้งหน้า กด F11 หรือ Alt+Enter สลับได้ทุกหน้า

## What changed
- New Display row in both settings panels (hub / FOB and the in-game menu): FULLSCREEN, WINDOWED.
- PC app only: Window row with the 16:9 sizes that fit the monitor, plus MAX. Mode, size and maximized state are restored at boot.
- F11 and Alt+Enter toggle fullscreen on every screen, cutscenes included.
- Browser: Fullscreen API. In Chrome / Edge, Esc still opens the pause menu (hold Esc to leave fullscreen); in Firefox / Safari, Esc leaves fullscreen.
## Why
- Tawan asked for fullscreen / windowed options.
## Files
- src/display.ts — state, saved choice, Tauri + browser handling, shortcuts
- src/components/DisplaySettings.tsx — the rows; used in FrontEnd.tsx and MainMenu.tsx
- src-tauri/capabilities/default.json — window permissions
## Tested
- bun run lint ✔ · bun run build ✔
- Chromium: buttons, F11, Alt+Enter
- Debug Tauri build on Linux (Xvfb): presets, MAX, fullscreen and back, restore after relaunch
## Open issues / next steps
- Not yet tried on Windows: needs a new release build, because the window permissions are compiled into the app.
