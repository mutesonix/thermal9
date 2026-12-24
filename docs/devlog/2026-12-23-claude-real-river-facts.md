# Real river facts at the end of the game
- Date: 2026-12-23 (text cards 2026-12-24)
- Agent: claude
- Branch / PR: claude/project-thread-fjo95c · #85
- สรุป: หลังฉากหลังเครดิต มีข้อความเรื่องจริงขึ้นบนจอดำทีละใบแบบท้ายหนัง เรื่องสารหนูในแม่น้ำทางเหนือ พร้อมที่มา

## What changed
- New last stage of the ending, after the post-credit scene so no fiction follows it: six text cards that fade in and out on black, then the main menu.
- Tap / Space / Enter moves on sooner, Esc leaves. ESC on the credits now skips the post-credit scene and goes to these cards.
- The first version (pages with a chart, QR code and drawn river) was replaced on 2026-12-24 at Tawan's request.
## Why
- Tawan wants players to become aware of the real problem. No company, agency, person or country is blamed.
## Files
- src/game/realFacts.ts — text, sources, timing and the readings behind them
- src/components/RealFacts.tsx — the cards
- src/components/EndingSequence.tsx, src/App.tsx — new stage, `?ending=facts` preview
- scripts/check-ending.ts — checks the text against the readings
## Tested
- lint, build, check-ending · the ending component on its own in Chromium: cards left to play by themselves to the end (about 48 s), tap and Esc, whole ending played through, PC and phone (landscape, portrait). The full game with this version was not run: software rendering was too slow here
## Open issues / next steps
- The department's round 25 and 22 PDFs returned HTTP 500 on 2026-12-23. Round and dates were checked on its own list page; the values come from press reports of those rounds. Compare with the PDFs before release.
- The households figure comes from press reports (19 Dec 2026) that do not name the agency behind it.
- Not tested in the Windows app. Lawyer review before sale.
