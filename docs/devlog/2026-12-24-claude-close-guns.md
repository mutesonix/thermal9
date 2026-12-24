# SMGs and shotguns hit as hard as the other guns

- **Date:** 2026-12-24
- **Agent:** claude
- **Branch / PR:** claude/project-thread-l6qk9s / #TBD

## สรุป
SMG และลูกซองแรงขึ้น เจาะเกราะได้มากขึ้น และยิงได้ไกลขึ้น จนใช้เฝ้าฐานได้จริง ปืนอื่นไม่ถูกลดพลังเลย
SMG แรงเท่า AR ในระยะใกล้แต่ยิงได้ไม่ไกลเท่า ลูกซองแรงกว่าในระยะประชิดแต่ระยะสั้นที่สุด

## What changed (`src/config/balance.ts`)

| Gun | Damage | Penetration | Range (m) |
|---|---|---|---|
| MP5 | 22 → 38 | 15 → 30 | 30 → 36 |
| Vector | 26 → 44 | 12 → 30 | 24 → 33 |
| M870 (per pellet) | 16 → 34 | 8 → 22 | 16 → 24 |
| Benelli M4 (per pellet) | 15 → 27 | 8 → 26 | 17 → 26 |

Fire rate, magazines, prices, weaknesses and every other gun are as before. The MP5 row of the time-to-kill self-test
has the new figures.

## Why
Testers said close-range guns feel left out, and squads of them lost every simulated fight on the wall from day 9.
Tawan chose to raise them and nerf nothing.

## Tested
Simulated without a player's help. FOB wall, five soldiers with the same gun, kit and level, 8 fights, days won / FOB HP left:

| Squad | Day 9 before | Day 9 after | Day 12 before | Day 12 after |
|---|---|---|---|---|
| Vector | 0% / 0% | 100% / 88% | 0% | 0% |
| MP5 | 0% / 0% | 88% / 73% | 0% | 0% |
| Benelli | 0% / 0% | 75% / 65% | 0% | 0% |
| M870 | 0% / 0% | 75% / 57% | 0% | 13% |
| HK416, XM7 on day 12 (unchanged) | 100% / 91% | same | 0% | same |
| LMG (unchanged) | 100% / 97% | same | 63% | same |
| Mixed with a Benelli | 100% / 94% | 100% / 100% | 50% | 75% |

Narrow alley, three soldiers, 24 fights, with the district's +50% up close left as it is:

| Squad | Day 9 before | Day 9 after | Day 12 before | Day 12 after |
|---|---|---|---|---|
| Vector | 29% | 63% | 4% | 42% |
| Benelli | 38% | 38% | 17% | 50% |
| M870 | 42% | 58% | 8% | 38% |
| HK416, XM7 on day 12 (unchanged) | 54% | same | 29% | same |
| LMG (unchanged) | 58% | same | 38% | same |

- Lowering the alley bonus to +25% gave nearly the same results, so it stays.
- Side ops, three of the same gun, 12 runs each: Intel is won 100% with Vectors (83% and 67% before, days 9 and 13) and
  with Benellis (as before); Rescue 75% and 50% with Vectors (50% and 25% before), 92% and 58% with Benellis (92% and 50% before).
- `bun run lint`, `bun run build`, check:districts, check:playtest, check:medic.
- `check:sideops` was not finished: a time limit stopped it before its verdict. Its teams carry no SMG or shotgun.

## Open issues
- Not played by a person. With 8 to 24 fights a cell, differences under about 20 points mean little.
- Intel was already easy; these guns make it a little easier still.
