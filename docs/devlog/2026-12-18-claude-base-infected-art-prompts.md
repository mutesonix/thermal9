# Nano Banana 3 prompts for FOB room art and Infected Index portraits
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-jkh60g
- สรุป (Thai, 1–2 lines for Tawan): เพิ่ม prompt Nano Banana 3 สำหรับภาพห้องในฐาน FOB 13 ภาพ (รวมช่องหิน/ช่องว่าง) และภาพผู้ติดเชื้อ 11 ตัวในหน้า Infected Index

## What changed
- docs/BASE_INFECTED_ART_PROMPTS.md: 24 ready-to-paste prompts with file ids, aspect ratios and framing rules.
## Why
- Tawan will generate art for the FOB base page and the Infected Index page.
## Files
- docs/BASE_INFECTED_ART_PROMPTS.md
## Tested
- Docs only; infected looks follow src/config/balance.ts and the modeling guide.
## Open issues / next steps
- Wire the images into the FOB page and ZombieIndex once Tawan sends them.
