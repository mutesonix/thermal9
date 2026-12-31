# Nothing big can be shot through on the FOB maps
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-9u82e4
- สรุป: แมพหลักทุกเขต กระสุนไม่ทะลุตู้คอนเทนเนอร์ รถบรรทุก ขาเครน และอาคารแล้ว ทหารและป้อมปืนจะไม่เล็งตัวที่ถูกบังมิด ส่วนรถเก๋งยังยิงข้ามหลังคาได้ และรั้วลวดตาข่ายยังยิงผ่านได้

## What changed
- The FOB map had no line-of-fire check at all; only side ops had one. Now soldiers and turrets pick targets they can
  see, and every round stops with a spark at the first big thing it meets.
- Cover comes from the models that are drawn, cut at the height of the line of fire and at head height, so every
  district and the old avenue are covered, and so is whatever is added later.
- A spitter that would stand off behind cover, where it could not be shot, comes on until the wall can see it.
- A marked fuel drum behind cover is not shot at until there is a line to it.

## Why
Tawan: on the new main maps some big props, such as containers, could be shot through.

## Files
`src/game/cover.ts`, `src/render/coverScan.ts`, `scripts/check-cover.ts` (new); `src/game/engine.ts`,
`src/render/DroneRenderer.ts`, `src/render/procedural/districtKit.ts`, `streetKit.ts`.

## Tested
- `bun run lint`, `bun run build`, `check:cover` (new), `check:districts`, `check:playtest`, `check:turrets`: pass.
- Whole waves simulated on the scenery dumped from the real page (7 districts and the old avenue, seven long-range guns,
  day 7): 9 to 23% of hits went through something big before, 0 after (1 of 1,054 in the industrial district, within
  the error of the measurement). Same kills, waves end in the same time, nobody left over.
- In the page: an infected behind cover took thousands of damage before and none now, in six districts; the chosen spot
  in the market was not hit either way.
- Scanning a district takes about 0.05 to 0.1 s, once when it loads.

## Open issues / next steps
- Damage to the wall in one wave moves either way with the district (few runs, so mostly chance); not a balance study.
- Mortars, mines and other blasts still reach behind cover.
- Not played by hand.
