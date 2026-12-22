# FOB upgrades stand on the battlefield, and their screens are a hologram of it

- **Date:** 2026-12-22
- **Agent:** claude
- **Branch / PR:** claude/project-thread-smgold / PR_LINK

## สรุป

อัปเกรดฐานทุกอย่างที่ซื้อได้ มีของจริงขึ้นในสนามรบตามระดับ ซื้อแล้วโดรนบินไปดูให้ และหน้าอัปเกรดทั้ง 3 หน้าเป็นโฮโลแกรมฐานแบบ tacmap ที่โชว์ของระดับถัดไปเป็นสีเหลือง

## What changed

- **Battlefield:** 29 structures, built up level by level: wall (merlons, T-walls, second wire, watchtowers, raised sides,
  tank traps; 7 visible levels), ammo bunker, ordnance locker, barracks tents, the six FOB Anchor rooms (with scaffolding
  while a room is being built) and all 19 command upgrades (gun racks, mortar pits, UAV pads and a patrol drone, ...).
- A structure bought in the armory rises out of the ground after the armory closes, and the drone flies over to it.
- A new run or district starts with everything already owned standing (`engine.runSerial`), without a tour.
- Prep phase: `B`, or the "ดูฐาน" button, looks over the whole yard. A wave start always returns to the kill zone.
- **Screens:** Armory → FOB command, Tacpad → Base and Command Upgrades show the same models as a monochrome hologram.
  The chosen upgrade is lit and circled, the next level is an amber ghost. Tawan's skyline art is one tap away on the Base tab.
- The Base tab's excavation grid is monochrome too.
- The white box that stood for the generator is now a detailed generator set.

## Why

Tawan (2026-12-22): keep the upgrade and FOB screens in the tacmap look, and see every upgrade on the battlefield.
"FOB decoration" was read as the Base tab (rooms); there are no purely cosmetic items in the game.

## Files

- `src/game/fobState.ts`: levels of everything, the one input both views draw from
- `src/render/fob/`: `fobStructures.ts` (what and where), `fobParts.ts`, `fobAssets.ts`, `fobField.ts` (battlefield), `fobHolo.ts` (hologram)
- `src/components/FobHolo.tsx`, `FobUpgradeRow.tsx`, `FobUpgradeBoard.tsx`, `CommandUpgrades.tsx`, `BaseBuilder.tsx`, `FobTacpad.tsx`, `ArmoryModal.tsx`
- `tools/build-fobkit.mjs` → `public/models/src/fobkit.glb`: T-wall, hedgehogs and tetrapod cut from "Military Barriers
  Props Pack" by Gerhald (Sketchfab), from Tawan's `addmodel` folder

## Tested

- `bun run lint`, `bun run build`, `scripts/check-campaign.ts` pass.
- Browser (software GPU): bought upgrades in the armory in Endless and saw them rise; campaign district with rooms and one
  under construction; base view closes when the day starts; yard hidden during a side op; WHOT and NVG.
- After the full loading-screen warm-up, putting up every upgrade at once links 0 new shader programs.
- Desktop 1440 wide and mobile 390 wide for all three screens.

## Open issues

- The barrier pack's folder does not say which licence it was downloaded under. Tawan should check before selling the game.
- Frame rate on a real GPU is not measured (the cloud machine has none).
- Structures do not block movement or bullets; they are placed clear of the firing line and the kill zone.
