# Command upgrades move into the campaign; Endless unlocks after the campaign
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/campaign-upgrades-endless-lock · #9
- สรุป (Thai, 1–2 lines for Tawan): ย้ายปุ่ม Command upgrades ออกจากเมนูหลักไปไว้มุมขวาบนของหน้าแผนที่แคมเปญ · Endless ล็อกไว้จนกว่าจะชนะแคมเปญ (ตอน dev ที่ localhost ยังเปิดให้ทดสอบ)

## What changed
- `campaign.ts`: `campaignCompleted()` — true once any campaign was won (`thermal9.campaignCompleted`, synced to cloud with the other `thermal9.*` keys), set in `finishOp` when the Hive falls.
- `MainMenu`: "Command upgrades" entry removed; "Endless operation" is disabled with "ปลดล็อกเมื่อจบแคมเปญ" until `campaignCompleted()`. Dev builds keep it open, marked DEV UNLOCK. Continue/Load of an existing endless save still works.
- `CampaignScreen`: "★ NN · Command upgrades" button next to the turn counter opens `CommandUpgrades`; ESC closes it.
## Why
- Tawan: upgrades outside the campaign don't make sense; Endless is a post-story mode.
## Files
- src/game/campaign.ts, src/components/MainMenu.tsx, src/components/CampaignScreen.tsx
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome: new campaign → map shows the upgrades button → upgrades screen opens.
## Open issues / next steps
- The game-over "upgrades" shortcut still opens it via the main menu; the base hub (plan d / 7) becomes its real home.
