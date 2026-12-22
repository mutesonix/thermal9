# Mission 0 visual pass toward the target frame

**สรุป (ไทย):** ยกระดับรายละเอียดฉาก Mission 0 ให้ใกล้ภาพเป้าหมายของ Tawan: หนวด Hive หนาขึ้นมีข้อและหนาม หลุมเรืองแสงพร้อมแผ่นถนนยกตัว รอยแตก/หลุม/คราบบนถนน เสาไฟฟ้าและสายไฟระโยงระยาง กระสอบทรายรอบจุดลง ฮ. แท็งก์น้ำ/เสาอากาศ/จานบนดาดฟ้า ป้ายร้านและกันสาด และรางรถไฟฟ้ายกระดับฝั่งตะวันตก

- Agent: claude · Branch: `claude/project-thread-jbpjrp`
- Ref image: `/mnt/project-files/refs/visual-quality-target.png` (project files)

## What changed
- `mission0Decor.ts` tentacles: ribbed lathe segments, instanced spikes pointing away from the curve, thicker and longer arms, lower temperature with more noise so ribs read instead of blooming white. Craters get a hot glowing throat and 9–12 heaved asphalt slabs with warm edges.
- New `src/render/procedural/mission0Dressing.ts` (created and disposed by the decor):
  - canvas crack / web / pothole / oil-stain decals (alpha in A and RGB for both thermal and NVG) scattered over streets, the car park and the junction
  - utility poles with transformers and sagging multi-strand catenary wires along kerbs and across streets (none in the car park)
  - two-layer sandbag ring round the LZ, open to the north
  - rooftop water tanks on legs, antennas, dishes; shop signs, blade signs and tilted awnings on street faces
  - elevated rail (deck, parapets, tracks, joints, girder lip, piers kept off carriageways, overhead-line masts + contact wires) running north–south over the west roofs; drone looks north-east and the Huey comes from the south-east, so it never covers the fight or the flight path
- `docs/MISSION0_TEXTURE_PROMPTS.md`: 8 Nano Banana prompts for the real texture set that will replace the canvas decals.

## Verified
- Headless shots of start, wave 2 and the crash cutscene; `npx tsx scripts/check-mission0.ts` OK; `bun run lint` + `bun run build` OK.

## Next
- Swap canvas decals for Tawan's generated textures (`addgraphics/textures_v1`); shophouse / tuk-tuk / bus models when provided.
