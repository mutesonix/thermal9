# Miniboss (Juggernaut) easier
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-82owno · #28
- สรุป: ลดเลือด miniboss Juggernaut 18000 → 10000, เกราะ 70 → 60 และเลือดเพิ่มตาม wave ช้าลง ทีมต้นเกมฆ่าได้ราว 1 นาทีแทน 2 นาทีกว่า

## What changed
- `ENEMIES.JUG`: hp 18000 → 10000, armor 70 → 60 (desc updated).
- `WAVE_CONFIG.juggernautHpMult`: +60% → +40% per 10 waves after wave 5.

## Why
- Tawan: minibosses too hard. Estimated squad TTK (combat.ts sustained DPS, Mk I guns, 20 m):
  | squad | before w5 / w15 | after w5 / w15 |
  |---|---|---|
  | early (2×G19, M4, MP5) | 133 s / 213 s | 63 s / ~88 s |
  | mid (M4, AK74, SR25, RPK) | 58 s / 93 s | 28 s / ~40 s |
  | late (SPEAR, M82, PKM, H416) | 34 s / 54 s | 18 s / ~25 s |
- Lower armor helps low-pen starter guns most (M4 pen 40 now does 80% instead of 70%).
- Covers every Juggernaut: wave 5/15/25 minibosses, campaign "mini" nest bosses and the Hunt side op.

## Files
- src/config/balance.ts — JUG stats + juggernautHpMult
- docs/STATUS.md — row

## Tested
- bun run lint ✔ · bun run build ✔ · TTK estimate script (above)

## Open issues / next steps
- Major boss (Tyrant 56000 HP) untouched; tune it the same way if it also feels too hard.
