# Gun missions, SPEAR and tired soldiers

- **Date:** 2026-12-30
- **Agent:** Claude
- **Branch / PR:** `claude/project-thread-htr13b` / #PRNUM

## สรุป

ปืนมีชื่อของทุกเขตไม่ได้หล่นจากบอสอีกแล้ว แต่ละกระบอกมีภารกิจของตัวเองหนึ่งครั้งต่อแคมเปญ พร้อมบทพูดก่อนและหลัง
ศบฟ. จ่าย SPEAR ให้ก่อนบุกรัง และทหารที่เพิ่งลงภารกิจจะล้าในภารกิจถัดไป

## What changed

- Six optional missions, one per named gun, open after the district's compulsory ones:

| Gun | Mission | What you do |
|---|---|---|
| M79 | บ้านทหารผ่านศึก | search down the alley (4 finds), hold the house 20 s |
| M32 | รถปราบจลาจล | reach the truck, hold 66 s while 3 crates come off |
| BEN | ตู้ผิดใบกำกับ | five containers, three with medical papers, the gun is in one of those |
| M82 | ปืนบนดาดฟ้า | send one soldier up, the others hold the door 35 s |
| H416 | ประตูชั้นใต้ดิน | fight past armoured infected, hold the door 45 s |
| PKM | ลานถังสารเคมี | clear the yard; press and hold on drums to shoot them |

- A missed gun still comes back once on the supply truck for 2,500 Salvage. Bosses drop no named gun.
- SPEAR: handed over once, between districts, at rank LTC. Old saves past that rank get it on opening the campaign.
- Story: a conversation before and after each gun's mission, a version for when Sak is dead, and `spear_gift`. At most one conversation a break.
- Tired: who went on the last side op starts the next one at 75 HP and reloads 20% slower. Rests by sitting one out. Only with
  6 soldiers or more, never on the wall.

## Why

Tawan (2026-12-30) asked for sets 3 and 4 of the rare-gun plan. A gun you went and got is worth more than one that drops.

## Files

`src/game/gunMissions.ts`, `src/game/tired.ts` (new), `search.ts`, `sideops.ts`, `campaign.ts`, `guns.ts`, `engine.ts`, `story.ts`,
`storyScript.ts`, `SideOpBoard.tsx`, `SearchPanel.tsx`, `CampaignScreen.tsx`, `scripts/check-tired.ts` (new), `check-search.ts`,
`check-story.ts`, `sim-campaign.ts`.

## Tested

- lint, build and every `check` script except `check:nav` and `check:citygen` (`check:nav` already fails on main with the same numbers; citygen not run, city maps untouched).
- Each gun mission with the bot: 79 to 100% won on days 3 to 9, 71 to 100% on day 13, 8 to 38% on day 18 (Basement Door 79%).
- 12 whole campaigns with the bot: every district won, Hive 36/36 (34/36 before), about 51 attachments a campaign (46 before).
- Browser (software rendering), PC and phone: the scene, the board and the first part of all six missions.

## Open issues

- The bot wins the Hive every time now. It says which version is harder, not how a person does; tune after play.
- Gun missions on day 18 are very hard, which only a city with a tier 4 district reaches.
- PR #111 (mid-mission events) touches the same files. Whoever merges second merges main: gun missions get no event, and the
  tired rule must skip the guest soldier.
