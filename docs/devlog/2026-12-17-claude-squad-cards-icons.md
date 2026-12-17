# Soldier-first Squad & gear cards + UI icon set
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/squad-cards-icons · #7
- สรุป (Thai, 1–2 lines for Tawan): หน้า Squad & gear เอาทหารนำแล้ว (รูปหน้า ยศ HP/XP perk สกิล) ปืนเป็นช่อง PRIMARY ของแต่ละคน · ใส่ไอคอนทุกหัวข้อ/แท็บ/ปุ่ม/stat · หน้าซื้อปืนเลือก "ซื้อให้ใคร" ก่อน แล้วซื้อ+ติดให้ทันที

## What changed
- New `src/art/uiIcons.tsx`: original 24×24 line icons (sections, resources, stats, actions, 8 attachment slots + stock, 7 weapon categories) and `<Icon>` / `<IconLabel>`.
- `LoadoutBoard` soldier card: portrait + class badge + WIA tag, rank/callsign, kills, HP bar, XP bar (LV + xp/next), perk chips, class skills; the gun is a compact PRIMARY slot (still the drag source; drop on the card to equip/swap). Added a Gunsmith button.
- `ArmoryModal`: icons on the left rail, section heads, sub-tabs, header stats, filters, stat minis, recruit/close buttons, inspector title.
- Quartermaster › Weapons: "ซื้อให้ใคร · BUY FOR" picker (STORAGE or a soldier). With a soldier picked, each gun card shows ตรงสาย / ผิดสาย / ใช้ได้ for that soldier and the button becomes BUY + EQUIP; with STORAGE the old Quick-Equip banner still appears.
## Why
- Tawan: the squad page should show people and what they carry, not lead with guns; text-only headings were confusing.
## Files
- src/art/uiIcons.tsx — new
- src/components/LoadoutBoard.tsx — soldier-first card
- src/components/ArmoryModal.tsx — icons + buy-for picker
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts TS2531 errors
- Headless Chrome 1440×900: Squad & gear and Quartermaster with BRAVO-2 picked render correctly.
## Open issues / next steps
- Grenade/equipment slot per soldier will come with the Gunsmith / base work; the HUD squad dock still uses the old layout.
