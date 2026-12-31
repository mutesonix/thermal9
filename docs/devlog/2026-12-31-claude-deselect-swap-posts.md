# Let go of a soldier, and let two soldiers trade places
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-yo4m5d · #PRNUM
- สรุป: เลิกเลือกทหารได้แล้ว (แตะการ์ดซ้ำ ปุ่ม "เลิกเลือก" หรือ ESC) เกมไม่เลือกใครให้เอง และมีปุ่ม "สลับที่" ให้ทหารสองคนเดินไปแลกจุดยืนกัน

## What changed
- **Nobody picked** is a real state (`NOBODY`). The game starts, loads and recruits without picking anyone, and if the picked
  soldier falls or stays home nobody else is picked instead. The track box, the dossier and the phone's UNIT tab go away with it.
- **Letting go**: tap the card again, the "เลิกเลือก" button on it, or ESC (the next ESC opens the pause menu).
- **Trading places**: "สลับที่" on the picked card, then tap the other soldier. On the FOB wall they walk behind the others and
  hold fire on the way, in the break or mid-fight. In a narrow district a soldier on the wall can trade with one resting (break only).
  On a side op they trade spots in the formation. The M2 stays in the middle of the wall. Cards that can't be chosen are faded.
- The order is saved with the squad and survives side ops (the squad used to be sorted by id after each one).
- **Bug fixed on the way**: a recruit hired after someone had died could get the id of a living or fallen soldier, so two cards
  lit up at once or the recruit was struck off with the dead.

## Why
Tawan: one soldier always seemed to be selected, and there was no way to change who stands where.

## Files
`src/game/engine.ts`, `game/types.ts`, `src/App.tsx`, `components/hud/SquadDock.tsx`, `components/guideSteps.ts`, `art/uiIcons.tsx`,
`scripts/check-squad-posts.ts` (new).

## Tested
- `bun run check:posts` (new), check:sideops (movement in full, balance with fewer runs), check:playtest, check:districts, lint, build
- Clicked through in headless Chrome at PC and phone (landscape, touch) size; walk looked at in the 3D scene
## Open issues / next steps
- Not tried on a real phone. The button guide was changed to cope with nobody being picked but not played through.
