# Mission 0 round 6: feet on the ground (shadows), placement clean-up, sandbags visible, police miss

**สรุป (ไทย):** แก้คนทุกคนที่ลอยจากพื้นราว 1 ม. (เงาเลยไปตกห่างจากตัว) ย้ายเสาไฟ รถบรรทุก และถังขยะที่ทับรถ เสาไฟฟ้าและเสารางรถไฟฟ้าจะไม่ตั้งทับรถหรือของอีก แก้กระสอบทรายที่ไม่ขึ้นเพราะถูกตัดออกว่าอยู่นอกจอ และให้ตำรวจยิงโดนประมาณครึ่งหนึ่ง

- Agent: claude · Branch: `claude/project-thread-jbpjrp` (PR #48)

## Changes
- `psxHumanRig.ts` `bakeClips`: every baked clip now offsets the hips so the lowest point the feet reach in the clip is the rest-pose floor. Before, the pelvis reference left all Characters_PSX people about 1 m above the road. You can't see that from the drone's height, but the sun shadows fell 1–1.5 m away from them (Tawan: "people look like they float"). Measured foot height in game is now 0.08–0.11 m; kneeling police have their hips at 0.52 m. This affects every Characters_PSX human, not only Mission 0.
- Placement (`mission0.ts`): the car-park lamp that stood inside the burning hatchback moves to the lot edge. The corner truck moves clear of the street light and traffic light. The dumpster moves into an empty bay and the bin moves out of a parked car. A placement check found nothing else overlapping. `mission0Dressing.ts` drops any utility pole that would stand in a car or next to a street light or bin, and slides rail piers off parked cars. `layout.glb` re-exported.
- FOB sandbags: the instanced bags were culled forever, because their bounds were computed while every bag sat at the origin. Culling is now off, and the bags are a little warmer so they read against the asphalt.
- Police accuracy in Mission 0 is 50 % (Thana stays at 90 %).
- The figure that looked upside down by the right police car was the cop's death pose hanging in the air. With feet on the ground it lies on the road.

## Verified
- Headless shots with shadows forced on (temporary dev flag, removed): shadows meet the feet; the lamp is out of the car; the sandbag mesh draws (count rises to 23).
- `npx tsx scripts/check-mission0.ts` OK, `bun run m0:check` clean, `bun run lint` + `bun run build` OK.
