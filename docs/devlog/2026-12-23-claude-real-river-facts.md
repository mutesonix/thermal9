# Real river facts at the end of the game
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-fjo95c
- สรุป: หลังฉากหลังเครดิต มีหน้าเรื่องจริง 4 หน้า บอกผลตรวจสารหนูในแม่น้ำทางเหนือ พร้อมที่มา วันที่ และ QR

## What changed
- New last stage of the ending, after the post-credit scene so no fiction follows it: "the story is fiction, the river problem is real" → latest test round → the year's peak and households affected → QR and link.
- Leaving the credits (ESC) now skips the post-credit scene and goes to these pages, which have their own skip button.
- The background is a drawn thermal river, labelled as a drawing, until there is an own or licensed photo.
- The QR code is drawn from the link in the config (new small dependency: qrcode-generator, MIT).
## Why
- Tawan wants players to become aware of the real problem. No company, agency, person or country is blamed.
## Files
- src/game/realFacts.ts — all figures, sources, QR link and photo slot
- src/components/RealFacts.tsx, src/components/RiverBackdrop.tsx — the pages
- src/components/EndingSequence.tsx, src/App.tsx — new stage, `?ending=facts` preview
- src/feedback.ts — openLink exported
- scripts/check-ending.ts — checks for the new data
## Tested
- lint ✔ · build ✔ · check-ending ✔ · whole ending played through in Chromium · PC, phone landscape and portrait · QR decoded to the right link
## Open issues / next steps
- The department's round 25 and 22 PDFs returned HTTP 500 on 2026-12-23. Round and dates were checked on its own list page; the values come from press reports of those rounds. Compare with the PDFs before release.
- The households figure comes from press reports (19 Dec 2026) that do not name the agency behind it.
- Not tested in the Windows app. Lawyer review before sale.
