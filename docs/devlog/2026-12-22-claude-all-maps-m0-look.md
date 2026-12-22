# Every map gets Mission 0's street look

- Date: 2026-12-22
- Agent: claude
- Branch / PR: `claude/project-thread-xugokf` (contains PR #60 and PR #61)

**สรุป (ไทย):** แมพภารกิจย่อยทั้ง 4 แบบและแมพ FOB (แคมเปญกับ Endless) ใช้รถ ถังขยะ เสาไฟ สายไฟ กระดาษ รอยแตกบนถนน ป้ายร้าน ของบนดาดฟ้า หมอก และควันชุดเดียวกับ Mission 0 แล้ว ของที่เพิ่มไม่ขวางทางเดินหรือจุดเกิด

## What changed
- New street kit: Mission 0's vehicles, furniture and crates baked into instanced pieces, shared by all maps.
- Side ops (Salvage, Escort, Hunt, Black Site): M0 vehicles in the layout's own car spots, some burning; power lines, lamps, traffic lights, shop signs and awnings, bins, crates, rooftop tanks / antennas / huts, cracks, stains, paper litter, drifting fog, flying paper, steam, smoke columns. Black Site also gets corrugated containers, a chain-link fence, storage yards and a truck park.
- FOB map: M0 vehicles on the old wreck spots plus a few on the shoulder, power lines, lamps, bus stops, shopfronts, rooftops, M0's road and footpath surface, fog, steam and smoke.
- Power lines are black on every map, as Tawan asked for Mission 0 (PR #61).
- Smoke on every map uses the torn wisps from PR #61. The round smoke sprite is gone.
- The FOB map's old crack / skid / puddle decals were lighter than the road and looked like chalk. They are now darker than it.
- Side-op ground is as dark as Mission 0's road.
- `cityGen.ts` no longer leaves two cars inside each other, or cones and barriers under a car.
- Vehicle paint is dulled for night vision, because white cars under the FOB floodlights bloomed into blobs.

## Why
Tawan asked for the other maps to use the same assets, effects, shadows and level of detail as Mission 0.

## Files
`streetKit.ts`, `streetDressing.ts`, `streetAtmosphere.ts` (new, `src/render/procedural/`), `arenaMesh.ts`, `cityKit.ts`, `dressing.ts`, `mission0Decor.ts` (exports only), `glbWorld.ts`, `DroneRenderer.ts`, `cityGen.ts`, docs.

## Tested
- `bun run lint`, `bun run build`, `scripts/check-citygen.ts` 300 seeds each for street and plaza (0 failures), `check:nav`, `check-mission0`, `m0:check`: pass.
- FOB map: exported the real walking grid from the browser before and after, then ran the same 149-infected wave with 5 random seeds. Everyone arrives in every run, 0 to 2 pinned both before and after.
- Full loading warm-up in headless Chromium, then six side ops in a row: 0 new shaders on entry, geometry and texture counts go back to the starting level after leaving.
- Before / after stills of all maps in white-hot, plus night vision (software renderer, no AO). Draw calls per pass set, before -> after: FOB 1430 -> 1770, Hunt 1820 -> 1100, Escort 890 -> 1020, Salvage 560 -> 620, Black Site 630 -> 720. Triangles: FOB 10.1M -> 12.1M, Hunt 6.1M -> 7.1M, Escort 7.8M -> 9.0M, Salvage 1.6M -> 2.0M, Black Site 2.3M -> 2.8M (Mission 0: 7.0M).

## Open issues
- Frame rate on a real GPU is not measured. The cloud machine has no GPU.
- Side ops on night vision have an over-bright patch round the team. It was there before this change.
- A longer look at every map in motion is still needed; only still frames were checked.
