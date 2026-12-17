# 3 profile save slots per player (+ manual save in campaign)
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/save-slots · #10
- สรุป (Thai, 1–2 lines for Tawan): มีเซฟ 3 slot ต่อคน แต่ละ slot เป็นเส้นทางการเล่นแยกกัน (แคมเปญ ทีม อัปเกรด Vault Endless) · สลับ/ตั้งชื่อ/ลบ (พิมพ์ DELETE) ที่เมนู Save slots · กดเซฟเองได้แล้วในแคมเปญด้วย นอกจาก autosave

## What changed
- New `src/game/slots.ts`: the live `thermal9.*` progress keys are the active slot; other slots are parked as one JSON blob each (`thermal9.slot.<n>`), active index in `thermal9.slot.active`. `switchSlot` parks/unparks then reloads (clears engine/campaign/meta caches). Old progress = slot 1, no migration step. Per-device keys (intro seen, owner, cloud stamp) are not slot-scoped.
- Cloud: parked slots are ordinary `thermal9.*` keys, so `account.ts` syncs all 3 with **no Worker / D1 change** (900 KB cap still applies to the whole blob).
- New `SaveSlots` component (cards: districts held, commander rank, medals, Endless state, squad, last played; switch, rename, typed-DELETE). Main menu (title mode) gets a "Save slots" section.
- `engine.saveGame('manual')` now works in campaign ops too: writes the op checkpoint (resume via "เล่นต่อ" on the city map). `canSave` allows campaign, still blocks side ops / open modals.
## Why
- Tawan: 3 save slots per user; prefers being able to save manually.
## Files
- src/game/slots.ts (new), src/components/SaveSlots.tsx (new), src/components/MainMenu.tsx, src/game/engine.ts, docs/ARCHITECTURE.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome: start campaign on slot 1 → switch to empty slot 3 (campaign gone) → switch back to slot 1 (campaign back); keys verified in localStorage.
## Open issues / next steps
- The new main menu (plan d) will open on the slot picker first.
