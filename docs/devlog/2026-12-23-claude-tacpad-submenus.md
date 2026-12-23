# Every remaining submenu in the tacpad look

- Date: 2026-12-23
- Agent: claude
- Branch/PR: claude/project-thread-0t2div, PRNUM

## สรุป
เปลี่ยนเมนูย่อยที่ยังเป็นแบบเก่าทั้งหมดให้เป็นหน้าจอ tacpad ชุดเดียวกับแผนที่และ HUD ใช้ภาพและไอคอนนำ ข้อความไทยสั้นลง ไม่มีแท็บซ้อนแท็บ และจัดหน้าสำหรับมือถือแนวนอนโดยเฉพาะ

## What changed
- New kit `Tac.tsx`; every screen below is built from it.
- Armory: one rail of six pages instead of tabs in tabs. Gun shop: pick who carries it, see green/red bars against the gun they hold, buy straight into their hands. Supplies are tiles with stock and price.
- Gunsmith: Thai stats and slot names. The compact bench (`GunsmithBench`) is gone, the full one opens from every gun.
- Promotion: pick a card, then confirm (the class choice is permanent, before it took one click). Shows the guns of the class as pictures.
- Day report, airdrop (pick, then confirm), briefing, game over, campaign report, side-op result.
- Pause menu, settings (one list for both places), save slots, how to play (rewritten: tiles, about half the text), infected index (faces to pick from, what to use in green, what not to in red), comms inbox, permanent gun vault (throwing a gun away now asks twice), FOB squad tab.
- ESC in a screen opened from another one closes only the top one.
- Thumbnails of suppressed guns no longer run out of their box.
- `short:` Tailwind variant for a phone held sideways.

## Why
Tawan, 2026-12-23: restyle the FOB command page and every submenu not done yet, easy to understand.

## Files
`src/components/` (Tac, ArmoryModal, armory/, LoadoutBoard, FobPanels, GunsmithScreen, Promotion, Reports, DebugOverlay, Settings, MainMenu, SaveSlots, Tutorial, ZombieIndex, CommsInbox, CommandUpgrades, FobTacpad, SideOps), `src/art/uiIcons.tsx`, `src/art/mountedGun.tsx`, `src/index.css`. Removed: Modals, GunsmithBench, DisplaySettings, VolumeSliders. `engine.ts`: only shorter "cannot mount" texts, no rule changes.

## Tested
- `bun run lint`, `bun run build`.
- Headless Chrome, 25 scripted checks by pressing the real buttons: buy gun (to a soldier, to storage), buy part, mount, unmount, unequip, merge, equip, heal, buy supply, FOB upgrade, class, perk, airdrop, day report, side-op result, save, quality setting, ESC order.
- Looked at screenshots at 1440x860, 820x1180 and 844x390.

## Open issues
- Not tried on a real phone or tablet, or by dragging guns with a finger.
- Contains #69, #70, #72 and #73, and resolves the conflict between #70 and #73. Merge those first, or merge this one alone.
- Several weapon part effects are still half English (HIT, Reload): they come from the data in `balance.ts`.
