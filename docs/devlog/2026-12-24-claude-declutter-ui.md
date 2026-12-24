# Command list on the left, less busy screens
- Date: 2026-12-24
- Agent: claude
- Branch / PR: claude/project-thread-rdakp4 · #90 (on top of #84 and #86)
- สรุป: หน้า Command ย้ายรายการอัปเกรดมาซ้ายเหมือนหน้าอื่น และตัดของซ้ำหรือของที่ยังกดไม่ได้ออกจากหน้าฐาน คลังแสง และสนามรบ

## What changed
- Command upgrades: rebuilt on the Tac kit. Back button, branch rail and list on the left, hologram on the right. The vault is a rail item. On a phone held sideways the list now sits beside the hologram (it was pushed off screen).
- Armory, base page: upgrade list on the left, hologram on the right. Upgrade rows show only the next level's effect; the picked row shows the rest.
- Armory, squad page: "take off" only on the picked gun, modding only in its panel, the dismantle bin only while a gun is dragged.
- Battlefield: soldier dossier starts closed; A-10 and napalm tiles appear on the day they unlock; the disabled DISTRICT OPS tile is gone (next mission day is in the forecast); recruit button hides when the barracks are full; forecast skips an empty district rule.
- Drone overlay: aircraft/target coordinates and the depression scale removed; crosshair, brackets, heading and clock stay. Mouse help is Thai and shows only in the break.
- FOB tacpad: no coordinates, LINK or repeated map header; tasks lost their tag line and MAP button (tap lights the district, the amber button opens it); Comms card only with new messages; three log lines; base and squad pages use the full width.
- Button guide: the tasking step can lead back to the map page.

## Why
- Alpha testers: "UX/UI is a bit overwhelming", and the Command panel jumps to the right while other screens keep it on the left.

## Tested
- bun run lint, bun run build, check:playtest, check:districts.
- Headless Chrome at 1440x860, 820x1180 and 844x390 (touch): buy, vault, ESC, task to district, dossier, gun drag to the bin, take gun off, strikes unlocking, guide from the base page.

## Open issues / next steps
- Not tried on a real phone or by the testers.
- Side-op HUD and result screens were not changed.
