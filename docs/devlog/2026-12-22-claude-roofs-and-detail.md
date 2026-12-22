# Darker roofs without a visible repeat, and much more detail on every map

- Date: 2026-12-22
- Agent: claude
- Branch / PR: `claude/project-thread-xugokf` (second PR, after #63)

**สรุป (ไทย):** หลังคามืดลงและไม่เห็นลายซ้ำเป็นตารางแล้ว และเพิ่มของชิ้นเล็กบนดาดฟ้า ผนัง ถนน และตู้คอนเทนเนอร์ในแมพ FOB กับแมพภารกิจย่อยทั้ง 4 แบบ

## What changed
- Thermal shader: `uDetailBreak` blends a world-projected surface with a turned, rescaled copy of itself in soft patches and adds stains wider than one repeat. Used on roofs, roads and plaster / brick walls. `uTopCool` makes the roofs of the FOB map's buildings colder than their walls.
- City-kit roofs: temp 0.17 to 0.135, larger pattern, lower contrast. This also applies to Mission 0. Window and roof AC units are less bright.
- New `streetDetail.ts`:
  - Roofs: corrugated tin sheds, air handling plant with ducts, skylights, vents, dividing walls, felt seams, tar repairs, ponding, washing lines, junk, planks, hoardings. Narrow roofs get detail too.
  - Walls: condensers, balconies, window cages, drainpipes, cable runs, banners, shutters, grime, rubbish bags. Blank party walls get grime, pipes and vents.
  - Ground: road repairs, skid marks, manholes, puddles, broken slabs, grit, cardboard, dropped cables.
  - Containers: roof ribs, rust, tarps, stencilled numbers, junk on top.
- Awnings, tin covers and stair heads have rust or plaster surfaces.
- FOB roofs: pipe runs no longer hang in the air across stepped roofs.

## Why
Tawan on the PR #63 pictures: the roof texture looks too tiled and should be darker, and the level of detail is still too low.

## Files
`streetDetail.ts` (new), `streetDressing.ts`, `cityKit.ts`, `arenaMesh.ts`, `glbWorld.ts`, `thermalShaders.ts`, docs.

## Tested
- `bun run lint`, `bun run build`, `check-citygen` (300 street, 300 plaza), `check:nav`, `check-mission0`, `m0:check`: pass.
- FOB map: the walking grid exported from the browser before and after, same 149-infected wave with 4 seeds: everyone arrives, 0 to 2 pinned in both.
- Full loading warm-up, then six side ops in a row: 0 new shaders on entry; geometry and texture counts level off after the first few ops.
- Stills of every map in white-hot, and of FOB, Salvage and Escort in night vision. Triangles per frame against main: FOB +1%, Hunt +14%, Escort +18%, Salvage +22%, Black Site +11%. Draw calls: +4 to +13%, Salvage +19 to +37%.

## Open issues
- Frame rate on a real GPU is not measured.
- Mission 0's own roofs and streets only get the darker surface, not the new props.
