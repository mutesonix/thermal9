# 2026-12-22 · claude · Story pronouns (no กู/มึง)

**สรุป (ไทย):** เอา กู/มึง ออกจากบททั้งหมดตามที่ Tawan บอกว่าอ่านแล้วไม่ธรรมชาติ ธนาคุยกับจ่าศักดิ์ด้วย ผม/นาย หรือละสรรพนาม ศักดิ์ยังเรียก "ผู้พัน" เหมือนเดิม

## What changed
- `src/game/storyScript.ts`: 8 lines rewritten (Mission 0 intersection, day_01, day_02, day_03, day_04, hive_pre). Scene ids, triggers and line order unchanged.
- Sak's opening line drops "เชี่ย…วะ".
- Header writing rules now say no กู/มึง and give the Thana ↔ Sak register.

## Checks
- `bun run lint`, `bun run build`, `npx tsx scripts/check-story.ts`.
