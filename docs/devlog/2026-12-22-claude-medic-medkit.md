# Medkits and the Combat Medic
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-hqo543 · #72 (on top of #69 and #70)
- สรุป: ซื้อ medkit ได้ตั้งแต่วันแรก ใช้ทำแผลในภารกิจหรือรักษาคนบาดเจ็บที่ฐาน · ช่วงหลัง (วันที่ 9) ฝึก Rifleman ยศ SGT เป็น Medic ที่วิ่งไปทำแผลให้เพื่อนเอง

## What changed
- Medkit: 60 salvage, 6 in store, 3 per side op, none to start with. Side op: [X] (worst hurt) or the button on a soldier's card, +50 HP over 1.2 s without shooting. FOB: a wounded soldier is fit again at once. Sold in ARMORY → FOB and on the mission board.
- MEDIC: retrained from a Rifleman, day 9, SGT, 300 salvage. LV4 treats teammates on side ops (4 × 45 HP, no medkits), LV5 one wounded soldier treated free after a side op, LV6 acid wears off twice as fast, LV7 saves the first soldier who would have died in an op.
- Specialist locks in the campaign name the district level instead of a day number that district never reaches.
## Why
- Tawan: add a medic unit, unlocked later; early on players buy medkits themselves.
## Files
- src/config/fob.ts (`MEDKIT`, `MEDIC`, specialist unlocks), src/config/balance.ts (class + skills), src/game/engine.ts (`useMedkit`, `updateFirstAid`, `unlockText`), HUD / armory / mission board, scripts/check-medic.ts
## Tested
- bun run lint ✔ · bun run build ✔ · bun run check:medic ✔ · screens in headless Chrome
- Black Site day 9, 450 simulated runs each: won 64% without first aid, 71% with 3 medkits, 77% with a medic. Treatment used to take 2.5 s and did not help at all, because the soldier stopped shooting for too long.
## Open issues / next steps
- The medic uses the Rifleman portrait and body; there is no medic art yet.
- Soldiers do not lose health on the FOB wall, so first aid matters on side ops and for the wounded.
