# AAA UI/UX Overhaul — Full-Bleed FLIR HUD & Floating C2 Docks
- Date: 2026-12-17
- Agent: gemini
- Branch / PR: gemini/aaa-hud-ux · #5
- สรุป (Thai, 1–2 lines for Tawan): ยกระดับ UI/UX ในเกมเป็น Full-Bleed 3D HUD พร้อม Floating Docks, แถบคำสั่งแบบปรับตามเฟส (PREP/COMBAT), Drawer ข้อมูลทหารพับเก็บอัตโนมัติตอนสู้ และปรับโฉม Gunsmith Bench โดยยังคงสไตล์ FLIR Monochrome + Tactical Amber เฉพาะจุดสำคัญ

## What changed
- Switched the main viewport in `src/App.tsx` and `src/styles/aaa-hud.css` from boxed 5-zone `zoom: 0.88` panels to a crisp full-bleed `100vw × 100dvh` 3D sensor viewport with translucent floating docks.
- Extracted modular HUD components under `src/components/hud/`:
  - `TopTelemetryBar.tsx`: mission status (`WAVE`, `PREP`/`COMBAT`, night hazards), FOB integrity, Salvage/Parts/Mags, optic switcher (`WHOT/BHOT/NVG/CCTV`), zoom/speed, and a `⚙ SYS` popover holding Audio, Quality, Gimbal Orbit/Reset, Intel, Manual, and Debug (`F3`/`F9`).
  - `SquadDock.tsx`: slimmer operator cards preserving `data-op-card` leader lines, ammo/reload bars, and actionable `▲ PROMO`, `! ผิดสาย`, `WIA`, `ACID`, and `UNARMED` badges.
  - `UnitInspectorDrawer.tsx`: collapsible right-side Unit Dossier (`[I]`) that auto-collapses when transitioning `PREP → COMBAT` and surfaces a slim reopen pill with a promotion alert indicator.
  - `CommandDeck.tsx`: phase-aware bottom command bar with vertical cooldown curtains on fire supports/squad orders, smart ordnance rack (hides empty grenade slots until stocked), inline `[ESC] CANCEL` when armed, and contextual `REPAIR` / `SIDE OPS` / `DEPLOY WAVE` actions.
- Layered `src/components/FlirHud.tsx` decorative gunship symbology at atmospheric opacity (`0.42`/`0.56`) with safe-zone offsets and crisp Tactical Amber armed-support banners, and adjusted `src/components/LootFeed.tsx`.
- Upgraded `src/components/GunsmithBench.tsx` with visual Mk slot pips, occupied mount indicators, and semantic color-coded stat/trade-off readouts.

## Why
- The previous C2 layout duplicated telemetry across the top bar and FLIR overlay, squeezed the 3D kill-zone with permanent sidebars, and mixed legacy `c2-*` styling with `tp-*` technical-poster panels.
- Isolating styles in `src/styles/aaa-hud.css` and new HUD modules avoids merge conflicts with open PRs `#1` and `#2`.

## Files
- `src/styles/aaa-hud.css`, `src/main.tsx` — semantic signal tokens (`--signal-amber`, `--signal-ok`, `--signal-danger`), full-bleed layout, dock/curtain/drawer styles
- `src/components/hud/{hudHelpers,TopTelemetryBar,SquadDock,UnitInspectorDrawer,CommandDeck}.tsx` — modular floating C2 HUD
- `src/components/FlirHud.tsx`, `src/components/LootFeed.tsx` — atmospheric FLIR layering & HUD safe-zones
- `src/components/GunsmithBench.tsx` — Mk slot pips and semantic attachment stat hierarchy
- `src/App.tsx` — full-bleed HUD wiring, `[I]` inspector toggle, `PREP → COMBAT` auto-collapse, `[ESC]` armed-strike cancel
- `docs/ARCHITECTURE.md`, `docs/STATUS.md` — documented new HUD modules and branch status

## Tested
- `bun run lint` (0 errors in touched files; pre-existing `src/game/audio.ts` TS2531 null checks on `main` untouched)
- `bun run build` ✔
- Browser visual QA on desktop (`1440×900`) and compact/mobile (`844×390`) viewports ✔

## Open issues / next steps
- Phase 2 (after PR `#2` `campaign-reclaim` merges): unify `ArmoryModal`, `AirdropModal`, `PromotionModal`, and `CampaignScreen` with the same semantic signal hierarchy and 3-tab Armory flow.
