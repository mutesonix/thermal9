# Shared rules for multiple AI agents
- Date: 2026-12-17
- Agent: claude
- Branch / PR: agent-rules · #4
- สรุป: ตั้งกฎกลางให้ AI ทุกตัว (Claude, ChatGPT/Codex, Google neon, astra) ทำงานบน branch ของตัวเอง เปิด PR และบันทึก md ทุกครั้งที่แก้

## What changed
- Added `AGENTS.md` (single source of rules) and thin `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md` that point to it.
- Added `docs/ARCHITECTURE.md`, `docs/STATUS.md`, `docs/devlog/`.
## Why
- Several agents now work on the repo at once; `main` auto-deploys, so work must go through PRs and be recorded.
- One devlog file per change avoids merge conflicts between agents.
## Files
- AGENTS.md, CLAUDE.md, GEMINI.md, .github/copilot-instructions.md, docs/ARCHITECTURE.md, docs/STATUS.md, docs/devlog/*
## Tested
- Docs only; no game code changed. Added `"previews": {}` to wrangler.jsonc so the Cloudflare PR preview build passes (same fix as PRs #1–#3).
## Open issues / next steps
- If neon or astra read a different instruction file name, add a one-line pointer file for it.
