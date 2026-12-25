# PC download button on the loading screen
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-hato5l · #PRNUM
- สรุป: หน้าโหลดมีปุ่มดาวน์โหลดเกมสำหรับ Windows พร้อมคำอธิบายเกมสั้นๆ กับเลขเวอร์ชันตัวเล็กด้านล่าง

## What changed
- Bottom of the loading screen: a "ดาวน์โหลดเกมสำหรับ Windows" button, one line on what the game is, test stage + version.
- The button always gives the newest published installer. `GET /api/pc-build` in the Worker reads the same `latest.json`
  as the in-game updater (cached 5 minutes); no edit is needed for a new release.
- No button in the PC app, on phones and tablets, or while no release is published.
## Why
- Tawan asked for the button, small text about the game, and the version.
## Files
- worker/index.ts, src/components/LoadingScreen.tsx, src/styles/loading.css, docs/ARCHITECTURE.md
## Tested
- bun run lint ✔ · bun run build ✔
- Headless Chromium with a stand-in release at 1920x1080 and 1280x640: the button downloads and the page keeps loading.
  At 844x390 and 390x844 (touch): no button. The "go in anyway" state fits at all four sizes.
- Worker route: the real feed gives 404 (nothing published yet), so no button; a stand-in feed gives the right link.
## Open issues / next steps
- Not tried with a real published release: there was none yet. The link relies on the installer name `THERMAL-9_<version>_x64-setup.exe`.
