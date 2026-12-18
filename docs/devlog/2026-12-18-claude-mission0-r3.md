# 2026-12-18 · claude · Mission 0 round 3 polish

**สรุป (ไทย):** ปรับ Mission 0 รอบ 3 ตามคอมเมนต์ของ Tawan: เพิ่มตำรวจเป็น 6 นาย, ธนากับตำรวจไม่มีเป้ทหารและใช้ปืนพกท่าจับสองมือ, ตำรวจยืนนิ่งจนเรามาถึงแล้วค่อยหันมาและเข้าทีม, ชาวบ้านวิ่งบน footpath และหายหมดเมื่อถึงด่านตำรวจ, ยิงเฉพาะระยะใกล้ (11 ม.) นัดเดียวตาย, ฝั่งซ้ายตอนเริ่มเป็นอาคารจอดรถ, ขยายแมพเลยจุดลง ฮ., หลุมรอยแยกตอนจบเป็นหลุมมืดแทนวงขาว, ไม่มีหนวดโผล่ก่อนเวลา

## Changes
- `mission0.ts`: `MISSION0_POSTS.extra` (4 extra cops), `MISSION0_MODELS` (Thana = Character_03, Sak = Character_17_Police); car-park block on the left at start; extra blocks + end tower south of the LZ; bounds z0 -100; avenue/lot walk rects now overlap (touching rects leave an uncrossable seam for `clampToWalk`).
- `engine.ts`: standby cops hold still until Thana is within 13 m, then turn and join; M0 fire range 11 m, hit 0.94, one-shot kills on non-boss enemies; faster heli run (operators face their run direction); enemy look-ahead slide around cars + stuck despawn (>3 s stuck, >22 m away); M0 spit stand-off 6 m.
- `psxHumanRig.ts`: `setAim()` two-handed pistol pose, `getHand()`.
- `DroneRenderer.ts`: psx operator path for Thana and the police (pistol mesh at hand, muzzle flash, walk/back-pedal/sprint/death clips), no backpack.
- `mission0Decor.ts`: civilians on footpath lanes, all hidden from the roadblock on; foreshadow tentacles never rise; dark jagged crater instead of white ring; smoother tentacles (44 segments).

## Verify
`npx tsx scripts/check-mission0.ts` OK, lint + build OK, screenshots of start / roadblock / heli run / crash checked.
