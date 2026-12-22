# Thai font: MiSans Thai
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-xxqrvn · PRNUM
- สรุป: เปลี่ยนฟอนต์ภาษาไทยทั้งเกมจาก Bai Jamjuree เป็น MiSans Thai (Google Sans Flex ไม่มีตัวอักษรไทย) ไฟล์ฟอนต์อยู่ในเกม ใช้แบบออฟไลน์ได้

## What changed
- All Thai text (game UI, monospace labels, FX Editor) uses MiSans Thai. Latin text stays Switzer.
- The font ships in `public/fonts/misans-thai/` (22 KB, variable weight 150-700) instead of coming from Google Fonts.
- Title card credits now say the game uses MiSans, which the font licence requires.
## Why
- Tawan asked for Google Sans Flex, or MiSans Thai if Flex has no Thai. Flex has no Thai letters (checked the font's character map).
## Files
- src/fonts.css, src/index.css, src/fxeditor/*, index.html, fx-editor.html, src/game/credits.ts, public/fonts/misans-thai/
## Tested
- bun run lint ✔ · bun run build ✔ (font is in the offline precache list)
- Dev server in Chromium: title card, save slots, FOB tacpad, campaign map, radio dialogue, FX Editor. Font loads, tone marks and vowels sit correctly, no clipped Thai text found.
## Open issues / next steps
- Switzer (Latin) still loads from the Fontshare CDN, so a first launch with no internet shows a system font for Latin text.
