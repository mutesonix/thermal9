# Post-wave debrief; promotions wait until the fight is over
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/wave-debrief · #8
- สรุป (Thai, 1–2 lines for Tawan): ทหารเลื่อนขั้นระหว่างยิงจะไม่มีหน้าต่างเด้งแล้ว ขึ้นแค่ ▲ กระพริบที่ชื่อในแถบทีม พอจบ wave มีหน้า After-action debrief สรุป kill/XP/ใครเลื่อนขั้น แล้วค่อยเลือกคลาส/perk ต่อ

## What changed
- `engine.enqueuePromotion` always queues; it opens at once only in PREP outside a side op (e.g. field promotion). In combat / side ops the soldier gets `pendingPromotion = true` (▲ on the squad dock).
- `onWaveCompleted` builds `pendingDebrief` (salvage, parts, shared XP, resupply, Vault drop, FOB %, per-soldier kills/XP/level before→after, WIA, MVP). Level-ups from shared wave XP wait behind it (`waveClearing` flag).
- `closeDebrief()` opens the held promotions; a fallback in `advanceFrame` opens any still-queued promotion once in PREP with nothing else open (covers side ops).
- Debrief pauses the sim, blocks side ops / save / campaign-op end until closed; ESC closes it.
- New `DebriefModal` in `Modals.tsx`, wired in `App.tsx`. `.tp-pulse` for the ▲.
## Why
- Tawan: level-up popups mid-firefight break the mood and make no sense; do it as a brief after the wave.
## Files
- src/game/engine.ts, src/game/types.ts (WaveDebrief), src/components/Modals.tsx, src/App.tsx, src/components/hud/SquadDock.tsx, src/index.css
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome: wave 1 → clear field → debrief shows → CONTINUE returns to PREP wave 02.
- Not yet seen live: a mid-wave level-up (needs real kills); logic reviewed.
## Open issues / next steps
- The promotion queue is not saved (same as before): reloading the wave-clear autosave skips any unchosen perk.
