# 2026-12-22 · claude · Thana's tone

**สรุป (ไทย):** ธนาติดตลกเกินไป (Tawan) เลยแก้บทของธนาให้พูดน้อย แห้ง จริงจัง ไม่เล่นมุกหรือรับมุก ความขำเบาๆ เหลือไว้ที่จ่าศักดิ์ และธนาเรียกศักดิ์ว่า "จ่า"

## What changed
- `src/game/storyScript.ts`: 11 Thana lines and 1 Sak reply rewritten (Mission 0 intersection and wave 2, Major mail, General mail, residential and market captures, day_01, 05, 07, 10, 12). Scene ids, triggers and line counts unchanged.
- Writing-rule header: Thana is never jokey; Thana → Sak ผม/จ่า.

## Checks
- `bun run lint`, `bun run build`, `npx tsx scripts/check-story.ts`.
