# PC build workflow rebuilt: publishes, numbers itself, tests the installer
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-vuytk1 · #77
- สรุป (Thai, 1–2 lines for Tawan): ทำ workflow build PC ใหม่ เดิม build ผ่านแต่ค้างเป็น Draft ทุกตัว ปุ่ม Update ในเกมเลยหาไม่เจอ ตอนนี้ตั้งเลขเวอร์ชันเอง ทดสอบติดตั้งและเปิดเกม แล้ว publish ให้เลย

## What changed
- A run on `main` now publishes the release after the installer has been installed and the game started on the build machine.
- The version is picked automatically (next free number). Used numbers and numbers that are not newer than the published one are refused.
- `package.json` is the only place with the version (0.32.0 → 0.34.0); `tauri.conf.json` reads it.
- Newer actions: checkout v7, tauri-action v1. `@tauri-apps/cli` and `Cargo.lock` are now pinned in the repo.
- Pull requests that touch the PC build get a build and start-up check without a release.
## Why
- All four releases (v0.32.1 to v0.33.4) were drafts, so `releases/latest/download/latest.json` was a 404 and no player could update.
- The version was typed by hand with a stale default (v0.32.1), and the website still said 0.32.0.
## Files
- .github/workflows/release-pc.yml, scripts/pc-release-prepare.ts, scripts/pc-smoke-test.ts
- package.json, bun.lock, src-tauri/tauri.conf.json, src-tauri/Cargo.toml, src-tauri/Cargo.lock, .gitignore
- docs/DESKTOP_RELEASE.md, docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run lint ✔ · bun run build ✔ · version rules run locally against the real releases
- See the PR for the Windows runs
## Open issues / next steps
- After merge: run the workflow once on `main` to publish the first version players can update to.
- The installer has no paid code-signing certificate, so SmartScreen still warns on first install.
