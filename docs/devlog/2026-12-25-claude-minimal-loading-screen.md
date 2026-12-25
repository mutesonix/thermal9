# Minimal loading screen
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-hato5l · #PRNUM
- สรุป: หน้าโหลดใหม่เหลือแค่โลโก้กับตัวเลข โลโก้ค่อยๆ ร้อนเป็นสีขาวตามที่โหลดไปแล้ว

## What changed
- The logo is the progress bar: it starts cold grey and turns white from left to right. One small number under it.
- Removed: hologram city, radar, six progress rows, tips, coordinates, link status, version.
- Kept: after 45 s without progress the player can still go in anyway.
- What is loaded, and in what order, is unchanged.
- The PC smoke test read the version off this screen; it now reads the hidden `data-build` attribute there.
## Why
- Tawan: redesign the loading screen, keep it minimal, don't tell the player everything.
## Files
- src/components/LoadingScreen.tsx, src/styles/loading.css, scripts/pc-smoke-test.ts, docs/ARCHITECTURE.md
## Tested
- bun run lint ✔ · bun run build ✔ · dev build in headless Chromium: 0 to 100, then into the game, no page errors.
- Screens at 1920x1080, 844x390 and 390x844, with the "go in anyway" button shown and pressed.
## Open issues / next steps
- The PC smoke test change has not run on Windows; it runs with the next PC release.
