# Player sensor limited to WHOT / BHOT, other modes forced by waves
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-754sa9 · #36
- สรุป (Thai, 1–2 lines for Tawan): ผู้เล่นสลับกล้องเองได้แค่ WHOT / BHOT ส่วน NVG และ CCTV จะถูกบังคับใช้ตามบาง wave เท่านั้น (BLACKOUT แบตหมดเป็น NVG และคืนพิเศษใหม่ JAMMED กล้องถูกรบกวนเป็น CCTV ทั้ง wave พร้อมแจกพลุ 3 ลูก) จบ wave แล้วกลับเป็นสีที่ผู้เล่นเลือกไว้

## What changed
- `src/game/engine.ts`: `PLAYER_OPTICS = ['whot','bhot']`; `setOptic` ignores NVG/CCTV and refuses while a mode is forced.
  New `forcedOptic()` + `syncForcedOptic()` (runs every sim step): BLACKOUT with an empty core → NVG, new night
  `JAMMED` (wave 4+, in the special-night pool) → CCTV for the whole wave, flares topped up to 3 and flare
  cooldown cleared. Out of combat the drone returns to `playerOptic`. Saves store `playerOptic`.
- `UISnapshot.playerOptic` added; Settings chips (`MainMenu.tsx`, `FrontEnd.tsx`) show only WHOT/BHOT.
- HUD (`TopTelemetryBar.tsx`): only WHOT/BHOT buttons, plus a "NVG · FORCED" / "CCTV · FORCED" tag while forced; JAM night badge.
- `App.tsx`: keys 3/4 removed. New `engine.previewOptic()` lets tools (FX Editor, #38) show NVG/CCTV regardless of the player rule. `Tutorial.tsx` text updated. Renderer/types accept the `JAMMED` night (no visual fog change).
## Why
- Tawan (2026-12-18): player can only switch WHOT/BHOT; the other modes are forced randomly on some waves, like
  the old Blackout night, possibly forcing flare use. Builds on #30 (all modes free).
## Tested
- bun run lint ✔ · bun run build ✔
## Open issues / next steps
- JAMMED odds are the same as the other special nights (45% special night from wave 3, 1 in 4 is JAMMED from wave 4). Tune if it shows up too often.
