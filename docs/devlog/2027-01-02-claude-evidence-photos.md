# The 14 evidence photos are in the game
- Date: 2027-01-02
- Agent: claude
- Branch / PR: claude/project-thread-df5imp · #PRNUM
- สรุป (Thai): ใส่ภาพหลักฐานที่ Tawan เจนครบ 14 ภาพ ขึ้นในฉากและใน Comms

## What changed
- 14 pictures in `public/assets/evidence/`, listed in `src/config/evidenceArt.json`. Photos are shown 4:3, as generated, so nothing is cropped.
- Retouched before import: "น้ำ" written on the label of cabinet_17 and in the circle of name_notebook; national flag at the edge of press_still cropped away and light scan lines added; white background around the torn village_river print made dark; the figure in hive_thermal turned into a plain white heat shape.
- cabinet_17's note now matches the picture (only one label left). The title card's AI credit covers the story photos.
## Why
- Tawan generated the pictures from docs/EVIDENCE_ART_PROMPTS.md.
## Files
- public/assets/evidence/, src/config/evidenceArt.json, src/components/EvidenceCard.tsx, src/game/evidence.ts, src/game/credits.ts, scripts/add-evidence-art.py, docs/EVIDENCE_ART_PROMPTS.md
## Tested
- bun run lint, bun run build, check-evidence, check-story
- All 14 photos in their scenes at 1440x900, 1366x700, 390x844, 360x640: none cut off or over the dialogue. Comms at 844x390.
- Not played through by hand.
## Open issues / next steps
- mine_aerial shows northern conifers, not Thai forest. The prompt is corrected for a new try.
