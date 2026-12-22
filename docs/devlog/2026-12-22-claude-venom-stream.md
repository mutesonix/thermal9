# Venom streams for the Bio-Spitter
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-m2o75u
- สรุป: ตัวพ่นพิษพ่นเป็นสายพิษของเหลวออกจากปาก แตกเป็นเส้นและหยดระหว่างทาง แทนลูกกลมเดิม ดาเมจและจังหวะโดนเท่าเดิม

## What changed
- Each spit is a jet that pours from the mouth for 0.42 s: a thick cord and two thinner strands that waver, tear and shed drops on the way.
- Where it lands, drops splash up for as long as the jet keeps pouring. The vapor and the ground stain are kept.
- The arc is flatter and depends on distance (it was a fixed 5.2 m lob).
- Damage, debuff, targeting and time to hit are unchanged: the front of the jet lands when the engine applies the hit.
- `AcidGlobEntity` lost x/y/z, which only the old ball used.
## Why
- Tawan: the poison was a "silly sphere" and should be a strand of venom.
## Files
- src/render/fx/venomStream.ts: the effect
- src/render/DroneRenderer.ts, src/game/engine.ts, src/game/types.ts
## Tested
- bun run lint and bun run build pass
- Headless stills on the FOB field with three real spitters attacking: WHOT, BHOT and NVG, from mouth to landing
## Open issues / next steps
- Not seen in motion on a real GPU, and not looked at inside a side op (same code path)
