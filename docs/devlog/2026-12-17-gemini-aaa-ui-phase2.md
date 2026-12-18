# AAA UI/UX Overhaul (Phase 2) — 3-Pillar Armory, Unified Modals & Campaign HUD Sync
- Date: 2026-12-17
- Agent: gemini
- Branch / PR: gemini/aaa-hud-ux · #5
- สรุป (Thai, 1–2 lines for Tawan): รวมโค้ดจาก PR #1 และ #2 เข้า branch พร้อมปรับคลังแสง Armory เป็น 3 หมวดหลัก (มีแถบ Quick-Equip หลังซื้อปืนทันที), ปรับหน้าต่าง Airdrop / Promotion / CampaignCoach ให้เข้าชุด AAA เดียวกันทั้งเกม

## What changed
- Merged `origin/main` (PR `#1 procedural-city` and PR `#2 campaign-reclaim`) into `gemini/aaa-hud-ux` and wired Campaign district/wave progress, nest boss telegraphing, and Side Ops mission counts into `TopTelemetryBar.tsx` and `CommandDeck.tsx`.
- Overhauled `src/components/ArmoryModal.tsx` from 5 overlapping sections into 3 focused pillars with sub-tabs:
  - `01 Squad & gear`: `Loadout` | `Mod Storage` (eliminating duplicate storage browsing).
  - `02 Quartermaster`: `Weapons` (preserving `engine.weaponUnlocked` + adding a 1-click **Quick-Equip Banner** right after buying a weapon with `ตรงสาย` / `ผิดสาย` class match indicators) | `Attachments` (`BUYABLE (BASIC)` default toggle vs `ALL / LOOT CODEX`).
  - `03 FOB command`: `Logistics & Ordnance` | `Specialists` (eliminating long vertical scrolling).
- Upgraded `AirdropModal` and `PromotionModal` perk cards in `src/components/Modals.tsx` from legacy `c2-*` styling to `aaa-dock-strong` + `tp-item tp-frame` drafting cards with semantic signal rails (`--signal-amber`, `--signal-ok`).
- Styled `src/components/CampaignCoach.tsx` with `.aaa-dock-strong` + `--signal-amber` accent and positioned it cleanly inside the HUD safe zone above `CommandDeck`.

## Why
- Eliminates redundant tabs in Armory, removes friction right after purchasing a new firearm, and unifies modal surfaces with the Phase 1 full-bleed FLIR HUD.

## Files
- `src/App.tsx`, `src/components/hud/{TopTelemetryBar,CommandDeck}.tsx` — Campaign/Intro integration and Campaign HUD telemetry
- `src/components/ArmoryModal.tsx` — 3-pillar layout, sub-tabs, Quick-Equip Banner, Buyable/Loot Codex toggle
- `src/components/Modals.tsx` — `AirdropModal` & `PromotionModal` Technical-Poster + AAA signal polish
- `src/components/CampaignCoach.tsx` — safe-zone positioning & AAA styling

## Tested
- `bun run lint` (0 errors in touched/new files; pre-existing `src/game/audio.ts` TS2531 null checks untouched)
- `bun run build` ✔
- Browser QA on `http://localhost:3011/` (`1440×900`) covering Campaign launch, `TopTelemetryBar`, `CampaignCoach`, 3-pillar `ArmoryModal`, Quick-Equip Banner, and `FOB command` sub-tabs ✔

## Open issues / next steps
- Ready to push `gemini/aaa-hud-ux` and open a PR for Tawan's review.
