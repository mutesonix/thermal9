# Thana's name without "(THERMAL)"
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-bdi5he
- สรุป: ลบ (THERMAL) หลังชื่อธนาในบทสนทนา เหลือแค่ "ธนา"

## What changed
- The dialogue speaker name is `ธนา` instead of `ธนา (THERMAL)`.
## Why
- Tawan asked for it to be removed everywhere.
## Files
- src/game/story.ts — speaker name
- `THANA (THERMAL)` stays in src/game/names.ts and scripts/check-mission0.ts: it only recognises old saves and is never shown.
## Tested
- bun run lint ✔ · bun run build ✔
