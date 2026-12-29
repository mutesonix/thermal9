# New blood, bodies that fall, and bodies torn apart
- Date: 2026-12-29
- Agent: claude
- Branch / PR: claude/project-thread-6v3rka / (see STATUS.md)
- สรุป: ทำเลือดใหม่ทั้งหมด คนตายไม่ระเบิดแล้ว ล้มลงจริงตามแรงที่โดน หรือตัวแตกเป็นชิ้นถ้าโดนระเบิดหรือโดนตัวใหญ่ บอสตายก็ไม่มีลูกไฟแล้ว และแก้หนวดกับรถที่ทะลุฉาก

## What changed
- **Blood** (`src/render/fx/blood.ts`): sprays, strings, drops, stains and pools. It is thrown the way the hit went, drifts
  with `windField`, starts hot and cools until it is colder than the road. Dark and wet in NVG and CCTV. Two instanced
  draws in all. Burning no longer makes anyone bleed.
- **Falling** (`fx/ragdoll.ts`, `render/fallen.ts`): soldiers and infected go down as a small physics body from the pose they
  died in, bleed, get a pool under them, cool and sink away.
- **Torn apart** (`fx/gore.ts`): a blast that does far more than the body had, a bomber, or a Juggernaut / Tyrant / bloater
  killing a soldier cuts the model at the joints. The pieces are rigid bodies that leave blood where they land.
- **No fireball on death**: a soldier killed on a side op used to go off in a small explosion, and a mini-boss or boss in a
  5.5 m one with a white-out. Both are gone. The heavy ones lose their armour in shards and come down. The boom sound stays.
- **Helicopter crash, Mission 0**: one tentacle stood inside the store by the landing zone and others in cars. All five now come
  up in open road and bend along the house fronts. The wreck ends in the middle of the street, so the tail misses the wall. The
  store's canopy over the landing zone is shallow and has no posts.
- **Industrial district**: a lorry was parked through the guard booth. Vehicles are no longer parked where something solid stands.

## Why
Tawan's notes on the teaser: tentacles through buildings, a box truck through a prop, no exploding people, new and better blood.

## Files
New: `src/render/fx/blood.ts`, `fx/ragdoll.ts`, `fx/gore.ts`, `src/render/fallen.ts`. Changed: `DroneRenderer.ts`, `glbSoldier.ts`,
`glbWorld.ts`, `fx/debris.ts`, `thermalShaders.ts`, `procedural/mission0Decor.ts`, `mission0Mall.ts`, `districtAvenue.ts`,
`game/engine.ts`, `game/mission0.ts`, `game/types.ts`.

## Tested
- `bun run lint`, `bun run build`, `check:districts`, `sideops`, `playtest`, `turrets`, `throw`, `cover`, `medic`, `conditions rules` and
  `check-mission0`: pass. The full `check:conditions` balance run was stopped before the end (over ten minutes long).
- In the browser, stepped by hand: soldier falling and torn, infected, Juggernaut, bosses, all four optics, the crash from
  two angles, every district.
- A 200-strong fight on HIGH: 25.7 ms a frame with blood and bodies, 24.3 ms right after clearing them. With 54 bodies and 230
  pieces after mortars, 31.5 ms (blast effects included).

## Open issues / next steps
- Not played by hand, and LOW quality was not looked at.
- Only soldiers and infected that use the skinned models fall this way.
- Mission 0 is being reworked on `gemini/mission0-cinematic-overhaul`, which edits `mission0Decor.ts` too.
