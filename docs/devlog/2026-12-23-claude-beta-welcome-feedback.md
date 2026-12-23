# Beta welcome and Feedback button
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-qh70m2 · PRNUM
- สรุป: เปิดเกมโหลดเสร็จแล้วมีหน้าต้อนรับ บอกว่าเกมเป็น Beta และเวอร์ชันอะไร เมนูหลักมีปุ่ม Feedback ส่งอีเมลถึง sunn.studio.cnx@gmail.com

## What changed
- `BetaWelcome`: shown once per launch between the loading screen and the intro. Studio greeting, what the game is, beta note, version + build. A checkbox hides it until the version changes. Launches that skip the intro (slot switch, `?map=1` etc.) skip it too.
- `FeedbackPanel`: opened by FEEDBACK in the menu bar (save slots and main menu) or from the welcome. Type, message, then mail app / Gmail / copy. Version, screen size and browser are added and shown to the player.
- PC app: new `tauri-plugin-opener`, so mail and Gmail links open in Windows and not in the game window.
## Why
- Tawan asked for both. The game has no mail server or domain to send from, so the player's own mail sends it.
- Windows browsers silently drop mail links over 2,048 characters and a Thai letter takes 9, so long messages go through the clipboard.
## Files
- src/components/BetaNotes.tsx, src/feedback.ts (new) · src/App.tsx · src/components/FrontEnd.tsx, FrontMenu.tsx · src-tauri/
## Tested
- bun run lint ✔ · bun run build ✔ · headless Chromium at 1440x810, 844x390 and 390x760: order of screens, ESC, checkbox, Gmail link, mail link, long message
## Open issues / next steps
- Not tested: a real phone, and opening the links from the installed PC app. No real email was sent.
