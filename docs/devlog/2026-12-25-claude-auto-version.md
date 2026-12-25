# Version number goes up by itself
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-0jyjtt
- สรุป: เลขเวอร์ชันขึ้นเองทุกครั้งที่ merge อัปเดตเข้า main (0.34.1, 0.34.2, …) เว็บกับตัว PC ใช้เลขเดียวกัน ไม่ต้องแก้ไฟล์

## What changed
- The version is `version` in package.json plus the number of merges to `main` since the commit in `versionFrom`.
- The Windows build uses the same number as the web game for the same commit, or the next free one if that is taken.
- The tester welcome that a player has hidden stays hidden until the middle number changes (0.34 -> 0.35), not after every update.
## Why
- The game said v0.34.0 after every update. Counting merges needs no file edit, so open PRs never conflict over it.
## Files
- scripts/app-version.ts (new), vite.config.ts, scripts/pc-release-prepare.ts, .github/workflows/release-pc.yml, src/components/TestNotes.tsx
## Tested
- bun run lint ✔ · bun run build ✔ · fresh one-commit clone (as on build machines): 0.34.0 on main, 0.34.1 one commit later, also through pc-release-prepare.ts ✔
## Open issues / next steps
- None
