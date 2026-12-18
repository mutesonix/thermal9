# FOB skyline art prompts
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-8xp7y0 · #24
- สรุป (Thai, 1–2 lines for Tawan): เพิ่ม prompt Nano Banana 3 สำหรับสกายไลน์ FOB 14 ภาพ (พื้นหลัง + ชิ้นสิ่งก่อสร้างแยกชิ้น) ให้ Tawan เจน แล้วจะประกอบในเกมให้เปลี่ยนตามห้องที่สร้าง

## What changed
- docs/FOB_SKYLINE_ART_PROMPTS.md: 1 wide backdrop + 13 layer sprites on black, a slot table saying which room/upgrade shows which sprite.
## Why
- Tawan wants the skyline strip above the FOB rooms to change visibly as the base is upgraded (XCOM-style), with art they generate.
## Files
- docs/FOB_SKYLINE_ART_PROMPTS.md, docs/STATUS.md
## Tested
- Docs only; no code changed.
## Open issues / next steps
- When the images arrive: add them under public/, build a FobSkyline component that stacks them with mix-blend-mode: screen from campaignBase() room counts and jobs, and replace the static SVG in FrontEnd.tsx.
