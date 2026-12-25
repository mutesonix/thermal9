# New soldiers, Dao and guns
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-g02bkx · #108
- สรุป: ปั้นโมเดลทหารใหม่ให้ดูเป็นคนจริง มีหน้า ชุดสนามมีรอยยับ เสื้อเกราะ กระเป๋าแม็ก และของสวมต่างกันตามคลาส ปืนในมือปั้นใหม่ทุกประเภท และทำโมเดลดาวใหม่ตามแบบตัวละคร ท่าทางเดิมใช้ได้ครบ

## What changed
- Soldiers: a sculpted man in combat uniform and plate carrier instead of the mannequin with box kit. Helmet, boonie, pack
  or medical bag by class; a promotion to another class changes the kit at once.
- Guns: a model for each weapon category and the M2 instead of boxes. Muzzle positions and barrel heat work as before.
- Dao: her own model (low ponytail, star clip, long pale coat, dark Thai shirt) instead of a stock PSX character.
- All three carry a baked heat picture: hot face and hands, warm cloth, cool armour.
- A model created while the CCTV view is on now gets the camera look at once, not the thermal one.

## Why
Tawan: the soldier model looks like Roblox; do Dao's model too.

## Files
- tools/soldiers/ — builds the models (docs/SOLDIER_MODELS.md)
- public/models/src/soldier.glb, dao.glb, weapons.glb
- src/render/glbSoldier.ts, glbWeapons.ts (new), models.ts, DroneRenderer.ts, thermalShaders.ts
- src/render/procedural/psxHumanRig.ts — loads Dao's GLB, falls back to the PSX model

## Tested
- bun run lint, build, check:throw, check:medic, check:playtest, check:cover, check-mission0: all pass
- Real game in headless Edge on the GPU: FOB with six classes and seven guns in WHOT, three of them also in BHOT and NVG, first wave firing; Mission 0
  start with Dao in WHOT and NVG
- Test page: idle, walk, run, reload, throw; Dao idle, jog, cower, death

## Open issues / next steps
- Thana, Sak, the police and the civilians in Mission 0 are still PSX models.
- One gun model per category: an M4 and an AK look the same in the hands.
- Not looked at: CCTV in the game, Sak's throw on screen, the HANDGUN and M2 up close, side ops.
