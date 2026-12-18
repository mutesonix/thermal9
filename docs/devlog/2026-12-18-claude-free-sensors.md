# All sensor modes free from the start
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-lzpm3o · #30
- สรุป (Thai, 1–2 lines for Tawan): กล้องทุกโหมด (WHOT, BHOT, NVG, CCTV) ใช้ได้ตั้งแต่เริ่มเกม ไม่ต้องซื้อแล้ว และเอาหมวด "กล้อง / เซ็นเซอร์" ออกจาก Command Upgrades

## What changed
- `src/game/meta.ts`: removed the SENSORS branch and its 3 upgrades (`se_nvg`, `se_flir`, `se_bhot`), plus `opticUnlocked()` / `defaultOptic()`.
- `src/game/engine.ts`: drone starts on WHOT; `setOptic` no longer refuses locked modes; Blackout battery drain falls back to NVG; loading a save keeps its optic.
- Settings sensor chips (`MainMenu.tsx`, `FrontEnd.tsx`) and the HUD sensor buttons (`TopTelemetryBar.tsx`) no longer show ⊘ / dimmed locked buttons.
- `CommandUpgrades.tsx`: SENSORS tab removed.
## Why
- Tawan: every camera should be usable without buying it.
## Notes
- Medals already spent on sensor upgrades in old saves are not refunded (the levels just stay unused in the save).
## Tested
- bun run lint ✔ · bun run build ✔
