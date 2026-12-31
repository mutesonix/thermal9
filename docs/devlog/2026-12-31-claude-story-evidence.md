# Evidence in the story: papers and photos
- Date: 2026-12-31
- Agent: claude
- Branch / PR: claude/project-thread-df5imp · #88
- สรุป (Thai): ถอนบทที่เข้มขึ้นออกทั้งหมด ใช้บทเดิมของเกม แล้วเพิ่มหลักฐานประกอบฉาก เอกสาร 14 ใบอ่านได้เลย และเตรียมช่องให้ภาพอีก 14 ภาพที่ Tawan จะเจน

## What changed
- The more serious script this PR used to carry is gone. Dialogue is the same as on main.
- 28 pieces of evidence on 19 scenes (rank mails, SOURCE files, district captures, central store ledger, Sak's house). A piece comes up over the scene on the line that mentions it, and stays readable under the text in Comms.
- Papers are set in type by the game. Photos are pictures Tawan generates; until a file exists the scene shows nothing for it and Comms shows its note.
- On a phone held sideways there is no room over the dialogue, so evidence is only in Comms there.
## Why
- Tawan: take the seriousness back out, add detail such as intel, and say which items work better as pictures.
## Files
- src/game/evidence.ts, src/config/evidenceArt.json, src/components/EvidenceCard.tsx, StoryScene.tsx, CommsInbox.tsx
- scripts/check-evidence.ts, scripts/add-evidence-art.py, docs/EVIDENCE_ART_PROMPTS.md, docs/STORY_PLAN.md
## Tested
- bun run lint, bun run build, check-story, check-evidence, check-ending
- Every line of all scenes with evidence at 1440x900, 1366x700, 390x844, 360x640, 844x390: nothing cut off. Comms at 1440x900 and 844x390. Photo path tested with a stand-in picture.
- Not played through by hand.
## Open issues / next steps
- 14 photos to generate.
