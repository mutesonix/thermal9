# Main menu + save slots in the tacmap look, no sign-in page
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-aznfej
- สรุป: หน้าเลือกเซฟและเมนูหลักเปลี่ยนเป็นหน้าตาเดียวกับ tacpad/tacmap มีแผนที่เมือง 3D ของเซฟนั้นอยู่ข้างๆ · ตัดหน้าล็อกอินก่อนเข้าเกมออก (เปิดกลับได้ที่ `LOGIN_GATE` ใน src/account.ts) · เซฟเดิมในบัญชียังอยู่ เข้าได้จากปุ่ม SIGN IN ท้ายเมนู

## What changed
- New `FrontMenu.tsx`: device frame, list on the left, live city map of the selected slot, readouts + rank bar. Arrow keys / 1-3 / Enter work on the slot list (off while the title card or settings cover it).
- Picking another slot reloads straight into that slot's menu (before: title card, then the slot list again).
- `CityMap3D preview`: no pins or input, and it can show a parked slot's campaign.
- `LOGIN_GATE = false`: live session = cloud save as before; no session = guest save on the device. An account whose session ended keeps playing its local copy (never wiped), shown as LOCAL SAVE.
- Guest progress is set aside when someone signs in on that device and comes back after SIGN OUT (before: deleted).
## Why
- Tawan: menus should match the current tacmap; take the login page out for now.
## Files
- src/components/FrontMenu.tsx, useBkkClock.ts (new), FrontEnd.tsx, CityMap3D.tsx, FobTacpad.tsx, AccountScreens.tsx, src/account.ts, src/game/slots.ts, src/App.tsx
## Tested
- bun run lint ✔ · bun run build ✔ · headless Chrome with a mocked /api: first visit, slot select/switch/rename, delete confirmation stays locked until DELETE is typed, sign in, expired session, back out of sign-in, sign out. Desktop and phone portrait. Alone on main and together with #43.
## Open issues / next steps
- The monochrome map comes from #43; before it merges the menu shows the current map colours.
- No live Worker was used in the test. Guest progress is not merged into an account.
- `SaveSlots.tsx` is now only referenced by the pause menu's unused title mode; left in place because #41 edits it.
