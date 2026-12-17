# FOB Anchor base building (campaign)
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/fob-base-build · #15
- สรุป (Thai, 1–2 lines for Tawan): ฐาน FOB ในแคมเปญสร้างห้องได้แบบ XCOM ขุดหินใต้ฐาน (ตาราง 4×3) แล้วสร้างห้องด้วย Salvage ของทีม มีระบบไฟฟ้า งานเสร็จตามจำนวนตา (ออกรบ 1 ครั้ง = 1 ตา) ทำพร้อมกันได้ 2 งาน และห้องชนิดเดียวกันวางติดกันได้โบนัส

## What changed
- New `src/game/fobBase.ts`: 4×3 rock grid (2 cells open at start), dig cost 30/60/90 by depth (1 turn), rooms Generator (+3 power), Workshop (+2 parts per op), Motor pool (+40 salvage per turn), Comms uplink (+20% campaign XP, 1LT), Quarters (+1 squad slot, CPT), Engineering bay (FOB wall +1, max +2, MAJ); same-kind neighbours give an adjacency bonus; core power 3; 2 jobs at once; demolish refunds 50% (cancel a build = full refund); a generator can't be torn down while its power is in use.
- `campaign.ts`: `CampaignState.base`; jobs advance and motor-pool supply pays out at the end of each turn (finishOp); comms XP multiplier; quarters add to `campaignSquadBonus`; helpers `campaignBase`, `campaignSalvage`, `spendCampaignSalvage`, `campaignBaseEffects`.
- `engine.startCampaignOp`: workshop parts and engineering-bay wall level at op start.
- `src/components/BaseBuilder.tsx` (new) under the command level in the campaign base (FrontEnd): salvage / power / jobs, effect chips, cell grid with job progress, action panel (dig, build list with costs, power, turns, rank gates, cancel, demolish). The old locked placeholder rooms are gone.
- `scripts/check-campaign.ts`: random build/dig/demolish runs never overdraw power; every room can be built next to a generator.
## Why
- Tawan's point 7: XCOM-style base building on the FOB (structure only, THERMAL's own rooms).
## Files
- src/game/fobBase.ts (new), src/components/BaseBuilder.tsx (new), src/game/campaign.ts, src/game/engine.ts, src/components/FrontEnd.tsx, scripts/check-campaign.ts, docs/ARCHITECTURE.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- npx tsx scripts/check-campaign.ts 300: cities OK, 300/300 play-throughs won, FOB base power + reachability OK
- Headless Chrome: campaign base → build Generator + Workshop, a turn passes, rooms finish, effects and power update; dig blocked on unreachable rock.
## Open issues / next steps
- Salvage comes from the squad roster, so building starts after the first op. Balance numbers are first guesses.
