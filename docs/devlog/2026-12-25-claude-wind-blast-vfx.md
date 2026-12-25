# Smoke, fire and blasts follow the wind and the impact

- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-i5trqi · #105
- สรุป: ควัน ไฟ ลูกไฟ และเศษกระดาษไหลตามลมเดียวกันทั้งฉาก (curl noise) แรงระเบิดผลักควันและพัดเปลวไฟให้ล้ม ควันขาดเป็นริ้วด้วย fbm และเรืองแสงจากไฟข้างๆ มีลำแสงรอบไฟ คลื่นกระแทก และน้ำที่มีวงคลื่น ฟอง กับเงาสะท้อน ภาพกล้องเดิมไม่เปลี่ยน

## What changed
- One wind for the whole scene (`windField.ts`): a breeze with gusts, curl noise eddies, rotor downwash, and every blast. A blast shoves the air outward, then the hot middle rises and pulls air back in.
- Smoke puffs, fireballs, flames, burning-fragment trails, fog banks and loose paper all drift toward that wind. Flames lean with it and are laid flat by a blast.
- Fireballs and puffs: curl noise stirs them, fbm tears their outline and opens holes as they age. Before, they faded out as smooth lumps.
- Second round, after Tawan's review: the smoke on the ground read as streaky balls rolling along. It is now one soft bank with the round shading of the old smoke (`low` in `fireball.ts`): its noise belongs to the place, not to each cloud, it thins out where it meets the road, and it no longer spins. Clouds of small blasts that never climb go soft the same way once they are cold.
- Smoke motion: rising clouds turn over like a smoke ring (up the middle, down the sides), grow fast and then slower, stretch a little the way they move, and puffs stop turning as they age.
- Smoke near a fire or a flash is lit by it (`airLight.ts`). Cold smoke no longer shows glowing orange patches on CCTV.
- New screen pass (`airPass.ts`): light shafts round fires and blasts, the picture bends at the pressure front, hot air shimmers. It is off when nothing burns.
- The flat shockwave ring is now a thin dome (fresnel, broken up by fbm).
- Flood and harbour water: rings from blasts and bullets, foam where a blast churned the water, fresnel reflection. Flood water also mirrors fires.
- FX Editor: new tab "ลม · แสง" (wind, swirl, blast push, glow in smoke, light shafts).
## Why
- Tawan asked for curl and fbm noise in explosions, smoke and fire, tied to wind and impact, plus volumetric light scattering, ripples, fresnel and foam.
- The sharper camera picture made earlier on this branch was tried and rejected; it is reverted.
- The shaders are written for this repo. No code from LYGIA (its licence does not allow commercial use).
## Files
- new in src/render/fx/: windField.ts, noiseGlsl.ts, airLight.ts, airPass.ts, puffMaterial.ts, waterRings.ts
- src/render/DroneRenderer.ts, src/render/fireball.ts, src/render/fx/{flames,fireFlipbook,smokeTrails,floodWater,fxPresets}.ts, src/render/procedural/{harborWater,streetAtmosphere,mission0Decor}.ts, src/fxeditor/, public/fx/presets.json
## Tested
- bun run lint ✔ · bun run build ✔
- RTX 3070, before and after pictures from the FX Editor scene: HE on WHOT, CCTV and NVG, thermobaric on CCTV, fires with a blast beside them on WHOT and CCTV
- Real game: the FOB map with infected (no shader compiled during blasts) and Mission 0, WHOT and CCTV
- Water shaders on test sheets in the FX Editor scene, WHOT and CCTV
- Frame cost, old and new in turns: about the same when idle or with three fires; four HE blasts at once cost about 1 ms more. The runs vary by a few ms.
- Second round: original, last round and new side by side on WHOT and CCTV; FOB map and Mission 0 again with HE, cluster, thermobaric and grenade (no shader compiled during blasts). No clear change in frame time against the last round.
## Open issues / next steps
- Not tested: phones, weaker GPUs, RENDER LOW, a real flooded side op, the harbour district itself, BHOT.
- The wind is picture only. It does not move grenades, bullets or people.
