# Wet look: the ground mirrors, everything else shines

- Date: 2027-01-02
- Agent: claude
- Branch/PR: claude/project-thread-l6qk9s, #120

## สรุป
ตอนฝนตก (คืนฝนที่ FOB และพายุกลางภารกิจ) พื้นมีแอ่งน้ำที่สะท้อนทหาร รถ กำแพง และแสงระเบิด ของอื่นเข้มขึ้นและมีเงาแบบเปียก มีน้ำไหลตามผนัง ฝนหยุดแล้วค่อยๆ แห้ง และแก้ฉากพายุในภารกิจที่มืดเกินไป

## What changed
- `render/fx/wetPass.ts`: one full-screen pass at sensor resolution, right after the scene, in both composers. Place and direction of each pixel come from the depth buffer, so no material in the scene needed a wet version.
  - Puddles on level ground and flat roofs, with a screen-space reflection, sky where the picture ends, and rain rings.
  - Everything else: darker, dull sheen on the road, water running down walls, glints from the lights in `airLight` (fires, blasts, muzzle flashes).
  - Soaks in 5 s, puddles fill in 14 s, dry in 30 s. Off when dry. 28 reflection steps, 14 on phones and light devices.
- Storm veil (`sightVeil.ts`): its colour was nearly black after the sensor's contrast, so a storm mission was black outside the team's surroundings. It is a grey wall of rain now. The shine fades with it, so puddles do not give away what the rain hides.
- Rain streaks are brighter in thermal: the sensor's softening had swallowed them.

## Why
Tawan: the ground should reflect when it rains, and other materials should look wet too.

## Files
`src/render/fx/{wetPass,sightVeil,rainfall}.ts`, `src/render/DroneRenderer.ts`

## Tested
- lint, build. Picture only, so the game-rule checks were not rerun.
- Browser with software rendering, FOB (market, downtown) and a storm mission, thermal and night vision, 960x540 and 844x390, with a blast: no console errors.
- Headless gotcha: software GL skips the composers, so the sensor look and this pass are missing in screenshots. Set `renderer.isSoftwareGl = false` after loading to see the real picture.
- Not tried: a real GPU or phone (frame rate).
