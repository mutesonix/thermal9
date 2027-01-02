# A rainstorm in mid-mission, and wind that moves things

- Date: 2027-01-02
- Agent: claude
- Branch/PR: claude/project-thread-l6qk9s, #120

## สรุป
เพิ่มเหตุการณ์กลางภารกิจแบบที่ 7: พายุฝนลมแรง 45 วินาที ผู้ติดเชื้อช้าลง แต่ทีมเราเห็นได้แค่ 26 ม. และทั้งเกมมีลมเบาๆ ตลอด ธง ป้ายผ้า สายไฟ ต้นไม้ กระดาษ และเต็นท์ FOB ขยับตามลม แรงขึ้นตอนฝนตกและตอนพายุ

## What changed
- Event `storm` (`events.ts`): in the same rotation as the other six, so still one event per op at most. Nothing to choose and the team does not stop. 4 s rise, 45 s, 5 s fall. Infected walk 30% and run 40% slower; the team sees 26 m and hits 5 less. Flares still light targets further out. Never together with the blackout or fog conditions.
- A warning panel for 7 s (not on a phone held sideways, where it would cover the fight), a line in the op panel with the seconds left, and a squad status chip.
- `render/fx/sway.ts`: one wind for everything that hangs loose. Geometry carries `aSway` (how far it leans and ripples) and the vertex shader moves it, in thermal and in the lit cameras. No CPU work, no extra draw calls.
- Moves now: power lines, cloth banners, awnings, market tents and tarps, trees, palms and hedges, loose paper, laundry, the FOB's tents and two new unit flags (`fob/fobFlags.ts`, only a "9", no state colours).
- `windField.storm` (0..1) turns the same wind up: smoke, fire, fog and paper follow too.
- `render/fx/rainfall.ts`: rain streaks and splashes on the GPU, slanted by the wind, in place of the old CPU rain.
- `audio.ts`: rain and wind beds and thunder, synthesised; lightning flashes in the storm.
- Rainy nights at the FOB get the wind, rain and sound only. Their rules are unchanged.

## Why
Tawan asked for a storm event that slows the infected and blinds us too, and for wind that makes the scene feel alive without a heavy simulation.

## Files
`src/render/fx/{sway,rainfall,windField,sightVeil}.ts`, `src/render/thermalShaders.ts`, `src/render/DroneRenderer.ts`, `src/render/fob/*`, `src/render/procedural/*`, `src/game/{events,engine,audio}.ts`, `src/components/EventPanel.tsx`, `scripts/check-events.ts`

## Tested
- `check:events rules`: storm met as often as the others (639 of 4350), walker 1.26 to 0.88 m/s, runner 4.07 to 2.88, sight 26 m.
- `ONLY=-,storm check:events balance 10`: 90 to 100% won with the storm, 80 to 100% with no event (10 fights each, so rough).
- check:sideops, check:conditions rules, check:search, `sim:campaign 2` (every op won), lint, build.
- Browser (software rendering): thermal at 1366x768 and 844x390, FOB in night vision; no console errors. Sound levels measured: rain and wind peak at 0.18, a rifle shot at 1.04.
- Not tried: a real GPU or phone (frame rate), and the sound by ear.
