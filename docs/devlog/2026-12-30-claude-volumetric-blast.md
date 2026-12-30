# Volumetric blast with physics (big HE only)

- **Date:** 2026-12-30
- **Agent:** claude
- **Branch / PR:** `claude/project-thread-i5trqi` / #PRNUM

## สรุป

ระเบิดลูกใหญ่ (HE รัศมี 4.5 ม. ขึ้นไป เช่น จรวด 84 มม. ถังน้ำมัน ปืนครกลูก HE) เป็น volume จริงแล้ว ลูกไฟ ควัน และฝุ่นมาจากการจำลองของไหล
เศษถนนกระเด็น เด้ง แล้วค้างบนพื้น ผู้ติดเชื้อที่ตายจากแรงระเบิดถูกเหวี่ยงทั้งตัว ระเบิดแบบอื่นยังใช้ควันแบบเดิม

## What changed

- `tools/blast-sim/sim.py`: a small gas solver of our own (Python + numba): expanding hot gas, buoyancy, dust torn off the road. It writes 30
  moments and the speed of the gas between them to `public/fx/blast-he.vol` (10.7 MB, about 40 MB on the graphics card).
- `fx/volumeBlast.ts`: plays the moments back, carries the gas along its own speed in between, and raymarches it at sensor size. Fire lights the
  smoke from inside, smoke shades itself and the ground, and it stops at the depth of the scene. A coarse grid drifts with `windField`, so breeze,
  rotor and later blasts bend the cloud.
- `fx/blastRubble.ts`: 26 rigid pieces per blast in the existing `DebrisField`.
- `Ragdoll.fling`: whoever dies within 0.25 s of any explosion flies off as a whole body. Those the engine marks `gib` are still torn apart.
- Bodies and pieces thrown by a blast stop at walls and wrecks (`solidAt`, the engine's nav grid).
- FX Editor: one new slider, `air.volume` (0 = the older clouds).

No game rules, damage or numbers changed.

## Why

Tawan asked for volumetric explosions with physics, trying one big blast first.

## Files

`src/render/fx/{volumeBlast,blastRubble,ragdoll,debris,windField,fxPresets}.ts`, `src/render/{DroneRenderer,glbWorld}.ts`, `src/fxeditor/fields.ts`,
`public/fx/{blast-he.vol,presets.json}`, `tools/blast-sim/sim.py`, docs.

## Tested

- `bun run lint`, `bun run build`.
- FX Editor scene, WHOT and CCTV, new against old. FOB fight: a rocket through `detonateRound` killed 13, of whom 5 were thrown and 6 torn apart.
  In a separate run with 14 bodies thrown by hand-made events, no body and none of the 26 pieces ended inside a wall. Mission 0: one blast, WHOT.
- No shader is compiled by a blast that the older clouds did not compile as well.
- Median frame time, RTX 3070, 1320x768, two runs. One blast: up to 1 ms more on WHOT, -0.6 to +2.7 ms on CCTV (within the noise). Four at once:
  2 to 5 ms more on both.

## Open issues

- Not tried on a weak graphics card, on NVG (same path as CCTV) or BHOT. Phones and software GL keep the older clouds.
- One simulation for all blasts, turned at random. Other explosion types can follow if Tawan likes this one.
- A body shot by a rifle in the same quarter second beside a blast is thrown too.
