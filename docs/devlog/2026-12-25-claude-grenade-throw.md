# A real grenade throw
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-98hb6k · #PRNUM
- สรุป: ทหารโยนระเบิดเต็มท่าแล้ว (หยิบ ดึงสลัก ก้าวเหวี่ยง ปล่อย) ลูกระเบิดอยู่ในมือ ลอยเป็นวิถีโค้ง เด้งแล้วกลิ้งก่อนระเบิด เกมปกติสุ่มทหารหนึ่งคน ส่วน Mission 0 จ่าศักดิ์เป็นคนโยน

## What changed
- The squad's throw clip was cut at 1.6 s, the bottom of the wind-up, so the arm never came over. It now plays through:
  grenade off the vest, pin, step and wind-up, release at 1.12 s, back on the gun at 1.8 s.
- The chest follows the clip while throwing (it was held at a fixed angle), and the gun stays in the left hand.
- The grenade is a visible object: in the palm, ballistic flight, safety lever flying off, one bounce, a short roll.
  Molotovs burn from the hand and break where they land.
- A random free soldier throws (not one already throwing or giving first aid); in side ops he stops to throw.
- Mission 0: Sgt. Sak always throws, also before Thana reaches him. His PSX model gets the same mocap clip.
- If the thrower is lost before the release, the grenade goes back to the stock.

## Why
- Tawan asked for a realistic throw, by one of the soldiers in normal play and by Sak in Mission 0.

## Balance
- The blast comes later: about 2.6 s after the click at 18 m (was 1.4 s for a frag). Damage and radius are unchanged.

## Files
- src/game/throwTiming.ts, src/render/fx/thrownNades.ts, scripts/check-throw.ts — new
- src/game/engine.ts, src/render/glbSoldier.ts, src/render/procedural/psxHumanRig.ts, src/render/DroneRenderer.ts

## Tested
- bun run lint, bun run build, check:throw, check:medic, check:playtest, check-mission0
- Looked at frame by frame in a headless browser: pistol, rifle, frag, molotov, and Sak at the roadblock

## Open issues / next steps
- Not seen on a real GPU or played by hand.
