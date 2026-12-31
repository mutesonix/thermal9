# FOB models: gabions, sandbags, squad tents, burn barrel
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-839dfw · #117 (on top of #116)
- สรุป: ปั้นกำแพงบังเกอร์ กระสอบทราย เต็นท์ และถังก่อไฟใหม่ด้วย Blender ใช้ภาพกำแพงกับผ้าใบของ Tawan ถังก่อไฟมีเปลวไฟจริง

## What changed
- 3 gabions (swollen sides, bent rim, liner folded over, torn flaps, earth and stones on top) and 5 sandbags replace the code-made shapes everywhere the fortification kit is used.
- 2 squad tents: sagging roof, creases, ropes and pegs, tied-back door, rolled-up windows, one with a tarpaulin over it. Body 3.5 x 4.1 x 2.6 m; the old one was about 3.3 x 3.3 x 1.8 m, no taller than a soldier. Barracks upgrades use them too.
- Burn barrel: dented drum with air holes, embers, planks, firewood; a flame above the rim. No flame or smoke where a district removes the barrel.
- Yard ground fainter and a little lighter, marks in the yard softer: Tawan found it too dark all over.
- Old `tent.glb` moved out of the game to `tools/fob/old/`, with the code that loaded it: the PC build check fails on a shipped model the game never loads. If the new tents are missing, the code-made box tent stands.
## Why
- Tawan asked which FOB items needed modelling and picked this set. The Humvees are left for later.
## Files
- tools/fob/ (new), public/models/src/fob/ (4 files, 1.4 MB), src/render/fob/fobModels.ts (new)
- src/render/fob/ (fobAssets, fobParts, fobField, fobHolo, fobStructures), glbWorld.ts, DroneRenderer.ts, procedural/dressing.ts
## Tested
- bun run lint ✔ · bun run build ✔ · check:cover, check:districts, check:turrets ✔
- check:nav fails the same way with and without this change (it does not draw anything). check:maps did not finish in 4.5 minutes; it only tests game code this change does not touch.
- Still frames, headless, market district: start of a run, wall / tents / bunker upgraded, thermal and night vision
## Open issues / next steps
- Frame rate on a real GPU not measured: a gabion is now about 2,900 triangles, a tent about 8,000.
- Not played by hand.
