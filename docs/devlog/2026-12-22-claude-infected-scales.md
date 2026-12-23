# Large infected: scales and hide instead of sci-fi armour
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-3onupl · #71
- สรุป: เปลี่ยนเกราะของ Tyrant, Juggernaut และ Plated เป็นหนังหนากับเกล็ดที่งอกจากตัว เวลาแตกจะหลุดตามแนวเกล็ด ส่วนโล่ปราบจลาจลยังเหมือนเดิม

## What changed
- Juggernaut is now a hunched horned beast covered in overlapping scales; the helmet, plates and thruster stacks are gone. Exhaust smoke became breath.
- Plated is a man whose skin has turned to scales, thicker on the left side.
- Tyrant keeps its body; the stone carapace became scales.
- Patches break between their scales.
- Thai texts for Plated and Juggernaut in `balance.ts` say scales. No numbers changed.
## Why
- Tawan: armour should be hide and scales, not sci-fi. Riot shields may stay.
## Files
- `tools/infected/`, `public/models/src/infected/{tyrant,juggernaut,plated}.glb`, `heavyInfected.ts`, `DroneRenderer.ts`, `balance.ts`, `docs/INFECTED_MODELS.md`
## Tested
- `bun run lint`, `bun run build`: pass. One of each type damaged to death through the engine in the browser: no errors.
## Open issues / next steps
- Intel portraits of the Juggernaut and Plated still show metal armour.
- Frame rate on a real GPU is not measured.
