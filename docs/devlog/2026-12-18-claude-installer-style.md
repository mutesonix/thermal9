# Windows installer styled to THERMAL's thermal look + dev note
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-3tiii3 · #25
- สรุป: installer .exe เป็นธีมมืดแบบ thermal มีโลโก้ THERMAL 9 และหน้า note จาก dev ชวนส่ง feedback มาที่ sunn.studio.cnx@gmail.com

## What changed
- Dark header/Welcome/Finish pages (MUI_BGCOLOR 0A0A0A), sidebar + header bitmaps in the main menu style (grayscale city backdrop `public/intro/shot5-last.jpg`, white wordmark, amber `#d4a24c` label, hairline rules). First version used an orange glow; Tawan said it broke the theme, so it now copies the menu.
- Welcome page = note from the dev (English + one Thai line) with the feedback email.
- Finish page: "LINK ESTABLISHED", reminder that updates come in-game, clickable mailto link to sunn.studio.cnx@gmail.com.
- `MUI_FORCECLASSICCONTROLS` so the Finish checkboxes stay readable on the dark background.
## Why
- Tawan asked for an installer that matches the game's style and a dev note inviting feedback.
## Files
- src-tauri/nsis/hooks.nsh, sidebar.bmp, header.bmp — new
- src-tauri/tauri.conf.json — bundle.windows.nsis (icon, images, hooks)
- docs/DESKTOP_RELEASE.md — section 5, how to edit the installer look
## Tested
- makensis 3.09 compiles a MUI2 test script with these hooks and bitmaps, no warnings.
- Not tested: a full `tauri build` on Windows (no Windows runner used, no release triggered).
## Open issues / next steps
- Next release build will show the new look; check it on Windows once.
