# Battle HUD in the tacpad look, with health, names and buffs
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-j4n9pl · #69
- สรุป: HUD ในสนามรบเป็นกรอบเดียวแบบ tacpad · การ์ดทหารบอกชื่อ เลือด กระสุน และบัฟ/ดีบัฟพร้อมเวลาที่เหลือ · มีแถบเลือดกับชื่อใต้ตัวทหารทุกคนในสนาม

## What changed
- Top strip, bottom strip and side panels share one hairline frame (`.hud-*` in `aaa-hud.css`). Bigger text, icons on every support call.
- Squad card: name, rank, class, health bar + figure, weapon, magazine, effect chips with seconds left. Whole-squad effects are listed once above the cards.
- Dossier: health, what the soldier is doing, every buff / debuff with its numbers, weapon stats, orders, unlocked skills and perks.
- Name + health plate under every soldier in the field; acid, reload and wounds are marked there.
- Side-op panel and boss bar share one column, so they no longer cover each other. On PC the side-op panel leaves team health to the squad panel.
- A due district mission is one button (DISTRICT OPS) instead of two.
## Why
- Tawan: gameplay UI should match the tacmap, be easier to read and show each soldier's health, buffs and name.
## Files
- src/components/hud/* (new: bits.tsx, soldierName.ts, soldierStatus.ts), SelectionTracker.tsx, FlirHud.tsx, SideOps.tsx (SideOpHud only), App.tsx, art/uiIcons.tsx, styles/aaa-hud.css
## Tested
- bun run lint ✔ · bun run build ✔ · headless Chrome: Endless prep / combat, side op with hurt soldiers, campaign prep with a due mission, boss bar + armed mortar. 1440x810, 1280x720, phone 844x390.
## Open issues / next steps
- Soldiers only lose health on side ops; on the wall the bar is always full unless the soldier is wounded. That is the game rule, not a HUD limit.
- Checked on a software renderer only, not on a real GPU.
