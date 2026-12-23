# Large infected redesigned, armour that breaks apart
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-3onupl · #71
- สรุป: ปั้นบอส มินิบอส และตัวพิเศษใหม่ทั้งหมดแทนตัวแคปซูล เกราะแตกเป็นชิ้นตามเลือดที่ลด เศษกระเด็น กลิ้ง และกองบนพื้นด้วยฟิสิกส์

## What changed
- New sculpted, skinned models for Tyrant, Juggernaut and Plated, following their Intel portraits.
- Riot, Riot Runner, Bloater, Brood Mother, Spitter and Brood Spawn use the scanned zombies with worn parts.
- Computed walk with planted feet, overhead slam, charge pose, and a fall to the knees and onto the chest. The three big ones leave their own corpse.
- Armour breaks plate by plate into pre-cut shards with rigid-body physics. Riot shields and helmets shatter on death.
- Juggernaut exhaust smoke; dust and a slight shake under the Tyrant's steps.
- `corpse` events carry `enemyId`.
## Why
- Tawan: the large ones looked like Roblox figures and did not fit the game; armour should break into pieces with realistic physics.
## Files
- `src/render/heavyInfected.ts`, `src/render/fx/debris.ts` (new), `glbWorld.ts`, `DroneRenderer.ts`, `engine.ts`, `types.ts`
- `tools/infected/`, `public/models/src/infected/` (5 MB), `docs/INFECTED_MODELS.md`
## Tested
- `bun run lint`, `bun run build`, `check:nav`, `check:sideops balance`: pass.
- In the browser, one of each type damaged to death through the engine: plates drop with health, corpses and shards appear, no errors.
- Juggernaut shards after 4 s (measured before the final, larger shard cut): 57 of 62 asleep, lowest point of every shard within 1 mm of the ground plane. 0.1 ms CPU per frame.
## Open issues / next steps
- Frame rate on a real GPU is not measured.
- Ordinary infected and the specials still leave the old capsule corpse.
