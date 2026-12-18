# Story implementation plan (Claude + Antigravity split)
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-8wht5s · #21
- สรุป (Thai, 1–2 lines for Tawan): เพิ่มแผนใส่เนื้อเรื่องเข้าเกม docs/STORY_PLAN.md แบ่งเป็น 8 งาน งานโค้ดส่วนใหญ่ให้ Antigravity ทำตามบรีฟ Claude เขียนบทภาษาไทยและรีวิว

## What changed
- docs/STORY_PLAN.md: V1 brief (campaign map thermal + PSX dither look). Task order, owners, fixed story facts, self-contained briefs (S1–S7) with hook points and done-criteria.
## Why
- Tawan wants the story in the game and the bulk of the coding handed to Antigravity while Claude usage is low.
## Files
- docs/STORY_PLAN.md, docs/STATUS.md
## Tested
- Docs only; no code changed.
## Open issues / next steps
- S1 (story data model) first; then S2 scripts (Claude) and S3–S7 (Antigravity).
