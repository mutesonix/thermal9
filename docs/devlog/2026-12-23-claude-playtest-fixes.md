# Alpha playtest fixes, round 1

- Date: 2026-12-23
- Agent: claude
- Branch/PR: claude/project-thread-cbbxm2, #84

## สรุป
แก้บั๊กและจุดที่เกมไม่อธิบายจากฟีดแบ็กผู้เทสต์ Alpha สองคน: กดข้ามเลือกสายแล้วกลับมาเลือกได้, ทหารไม่ยิงทะลุตึกในภารกิจ, Intel ให้รางวัลจริงทั้งสองช่วง, ทหารไม่ยิงแกนบอส Hive เอง, หน้าสรุปบอกรางวัล, ป้ายปืนซ้ำ และ Mission 0 ให้ลองชี้เป้ากับปาระเบิด

## What changed
- Class / perk picks: worked out from the soldier's level (`nextPick`), so "ไว้ทีหลัง", Esc or a reload no longer loses one. Button on the soldier's card and in the unit panel. Old saves get their lost picks back. The three perks on offer stay the same when put off. The perk screen names the class, its guns and the gun held.
- Side ops: soldiers and spitters need line of sight, rounds stop at buildings, walls, containers and sheds. A spitter that cannot see its target keeps walking.
- Intel played right before the boss day has no day to skip: the boss day gets 20% fewer infected instead; the mission board shows it.
- Hive boss, tendril phase: soldiers and turrets leave the shielded core alone and go for the tendrils. The player's own mark still counts.
- Side-op result lists the district mission's reward or penalty. Salvage is hidden when there is none.
- Alley ops: the bar fills with time survived (full = success); it used to show metres walked under the label "cleared".
- Duplicate guns carry a tag, and a stored duplicate can be merged into a gun a soldier holds. A plain duplicate is used up before a recovered one.
- Mission 0: the fight waits until the player has pointed Thana at a target, and later thrown a grenade. Thana takes a marked target from 22 m (11 m unaided) and the police leave it to him.

## Why
Feedback from testers Naravit and Warunyou; Tawan chose "bugs + what the game does not explain" first, difficulty tuning after the next test round. The 20% for late intel is Claude's choice.

## Files
`src/game/{engine,campaign,combat,mission0,sideops,types}.ts`, `src/App.tsx`, `src/components/` (Promotion, Reports, SideOps, SideOpBoard, LoadoutBoard, Mission0Hud, FlirHud, armory/WeaponPane, hud/SquadDock, hud/UnitInspectorDrawer), `scripts/check-playtest-fixes.ts`, `scripts/check-mission0.ts`

## Tested
- `bun run lint`, `bun run build`, new `bun run check:playtest`, check-mission0 (does both lessons), check-campaign, check-boss-story, check:medic, check:turrets.
- check:sideops in parts: movement on all four maps passes. Win rates for hunt (to day 13) and blacksite match main within a few percent; salvage and convoy were not compared against main.
- Headless Chrome at 1366x768 and 844x390 (touch): Mission 0 lessons done with real mouse, key and touch input; squad card, perk screen, armory and result opened by setting the state; the alley HUD on PC only.

## Open issues
- Not tried on a real phone or GPU.
- Line of sight does not make side ops harder by itself; difficulty, close-range guns, the Hive jump and the Command panel side wait for the next test round.
- In the first lesson the marked infected can stand partly behind a van.
