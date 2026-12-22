# Mission 0 round 8: thinner power lines, darker road, wispy smoke instead of round puffs

**สรุป (ไทย):** ทำสายไฟให้เล็กลงเหลือราวครึ่งหนึ่ง ปรับพื้นถนนให้เข้มขึ้น และเปลี่ยนควัน flare กับควันทุกแบบใน Mission 0 จากก้อนกลมๆ เป็นควันขาดเป็นริ้ว ซึ่งหมุนและเอียงไปตามลม texture ควันชุดนี้แมพอื่นเอาไปใช้ได้

- Agent: claude · Branch: `claude/project-thread-jbpjrp`

## Changes
- `mission0Dressing.ts`: wire radius 0.022–0.034 m (round 7 was 0.05–0.075; Tawan: too thick). Wires are black now (temp 0.05, NVG 0x050505; Tawan: "สายไฟสีดำ").
- `cityKit.ts`: asphalt base temp 0.19 → 0.135 and a darker NVG colour (Tawan: the road read too light). This is the shared city-kit asphalt, so side-op streets get the same darker road, in line with bringing every map to the Mission 0 look.
- New `src/render/fx/wispSmoke.ts`: four procedural torn smoke sprites. Each is fractal noise cut by a lopsided soft union of lobes, faded well inside the square so no edge shows.
- `DroneRenderer.spawnSmokePuff` takes optional `{ map, rot, spin, windX, windZ }`. Puffs can spin and drift on a steady wind.
- Road-flare smoke is now a thin jet that widens to 3.4–4.8 m over 4–5 s, spinning and leaning off on the breeze.
- In Mission 0 every puff without its own map (rotor dust, gun smoke, steam, plumes) uses a random wisp with a random rotation, so no round balls are left. Other maps can opt in by passing `map`.

## Verified
- `bun run lint`, `bun run build`, `npx tsx scripts/check-mission0.ts`, `bun run m0:check`.
- Headless shots of the LZ during the extract: the wisps are irregular and show no square edges, and the round dust balls are gone.
