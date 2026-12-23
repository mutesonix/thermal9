# Real models for the engineer's turrets
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-aajvoy · #78
- สรุป: ปั้นป้อมปืนของ Engineer ใหม่ทั้ง 3 แบบด้วย Blender แทนกล่องชั่วคราว ปืนสูงพ้นกำแพง มีแรงถีบ ไฟปากกระบอก และลำกล้องร้อนตอนยิง

## What changed
- Blender-made M240 Sentry, Mk44 30 mm and Hydra pods with a baked paint texture replace the box shapes.
- Bores sit at 2.05 m, over the wall (about 1.65 m); before, the guns were hidden behind the sandbags.
- Recoil, muzzle flash, barrel heat. Rounds start at the real muzzle; the rocket pods take turns.
- Turrets stand 0.55 m further back (z 1.45, old saves are moved) so the bases clear the wall. Soldiers step aside instead of standing inside one.
- The loading warm-up now covers all three types.
## Why
- Tawan asked for real models, made in Blender.
## Files
- `src/render/turrets.ts` (new), `DroneRenderer.ts`, `engine.ts`, `config/fob.ts`, `types.ts`
- `tools/turrets/`, `public/models/src/turrets/`, `scripts/check-turrets.ts`, `docs/TURRETS.md`
## Tested
- `bun run lint`, `bun run build`, `bun run check:turrets`: pass.
- Rendered in the game's own renderer: close up, at the wall and from the play camera, thermal and night vision.
## Open issues / next steps
- Frame rate on a real GPU is not measured (38,000 to 53,000 triangles a turret, at most 4 on the field).
- Damage, price and range are unchanged.
