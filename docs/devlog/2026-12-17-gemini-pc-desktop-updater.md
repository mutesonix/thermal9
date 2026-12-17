# Tauri v2 Windows PC Build + 1-Click In-App Auto-Updater
- Date: 2026-12-17
- Agent: gemini
- Branch / PR: gemini/pc-desktop-updater · #17
- สรุป (Thai, 1–2 lines for Tawan): วางโครงสร้าง compile ตัวเกมลง Windows PC (.exe) ด้วย Tauri v2 พร้อมระบบปุ่ม Update ในเกมอัตโนมัติผ่าน GitHub Releases และ Workflow build อัตโนมัติ โดยไม่แตะไฟล์ UI ที่ Claude กำลังทำอยู่

## What changed
- Installed `@tauri-apps/api`, `@tauri-apps/plugin-updater`, and `@tauri-apps/plugin-process`.
- Added `src/updater.ts`: unified updater client (`isTauriDesktop()`, `checkForAppUpdate()`, `installAppUpdate()`, `useAppUpdater()`) supporting Tauri signed GitHub Release updates with download progress + `relaunch()`, plus Web/PWA `/version.json` fallback.
- Added `src/components/UpdateButton.tsx` and mounted `<DesktopUpdateWidget />` in `src/main.tsx` (renders only inside Tauri Desktop so web UI is untouched; also exports `<UpdateButton />` for MainMenu/Settings integration).
- Updated `src/pwa.ts` (skip service worker inside Tauri) and `src/account.ts` (boot directly into Local Save inside Tauri Desktop for PC testers).
- Scaffolded `src-tauri/` (`Cargo.toml`, `build.rs`, `src/lib.rs`, `src/main.rs`, `capabilities/default.json`, `tauri.conf.json`) and generated app icons (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`) from `public/brand/thermal9-mark.svg`.
- Added `.github/workflows/release-pc.yml` (`windows-latest` NSIS + `latest.json` builder on `v*` tags / manual dispatch) and `docs/DESKTOP_RELEASE.md`.

## Why
- Lets Tawan distribute a standalone Windows `.exe` for PC testers with 1-click in-app patching and local saves, without installing Rust locally or conflicting with Claude's active UI PR.

## Files
- `src/updater.ts`, `src/components/UpdateButton.tsx`, `src/main.tsx` — updater state & desktop update widget
- `src/pwa.ts`, `src/account.ts` — desktop runtime detection (skip SW & login gate in Tauri)
- `src-tauri/*` — Tauri v2 Windows configuration, capabilities, Rust entrypoint, and icons
- `.github/workflows/release-pc.yml`, `docs/DESKTOP_RELEASE.md`, `.gitignore`, `docs/ARCHITECTURE.md`, `docs/STATUS.md`

## Tested
- `bun run lint` (0 errors in touched/new files; pre-existing `src/game/audio.ts` TS2531 null checks untouched)
- `bun run build` ✔ (clean Vite production build)

## Open issues / next steps
- One-time setup by Tawan: generate Ed25519 updater key (`bunx @tauri-apps/cli signer generate`) and add `TAURI_SIGNING_PRIVATE_KEY` secret + `TAURI_SIGNING_PUBLIC_KEY` variable in GitHub repo settings (steps in `docs/DESKTOP_RELEASE.md`).
