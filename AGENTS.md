# AGENTS.md — rules for every AI working on THERMAL-9

This file is the single source of truth for Claude, ChatGPT/Codex, Google agents (Gemini, Jules, neon),
astra and any other agent. `CLAUDE.md` and `GEMINI.md` only point here. If rules conflict, this file wins;
Tawan's direct instructions win over this file.

THERMAL-9 is a top-down thermal-drone zombie defence game (React 19 + three.js + Vite, TypeScript),
deployed as a Cloudflare Worker. Owner: Tawan (writes in Thai; answer Tawan in Thai).

## The 5 rules

1. **Never push to `main`.** Every push to `main` deploys to the live game. Work on your own branch and open a PR:
   `<agent>/<short-topic>` e.g. `codex/hunt-balance`, `gemini/fob-ui`, `claude/campaign-save`, `astra/audio-mix`.
   Only Tawan merges.
2. **Sync before you start, and before you push.**
   `git fetch origin && git rebase origin/main` (or merge). Check open PRs first
   (`docs/STATUS.md` + GitHub) so you don't edit the same files another agent is changing.
3. **Write a devlog entry for every change.** One new file per change in `docs/devlog/` (template below).
   New files never merge-conflict, so never edit another agent's entry.
4. **Keep the docs true.** If you change how something works, update `docs/ARCHITECTURE.md` (or the topic doc,
   e.g. `MAPS.md`, `DEPLOY.md`) in the same PR. Update your line in `docs/STATUS.md` when you start and finish.
5. **Check before you push.** `bun run lint` and `bun run build` must pass. Say in the PR what you tested.

Don't edit the version number in `package.json`: it goes up by itself with every merge to `main` (`scripts/app-version.ts`).

## Devlog entry

File: `docs/devlog/YYYY-MM-DD-<agent>-<topic>.md` (date in UTC).

```md
# <title>
- Date: 2026-12-17
- Agent: codex (or claude / gemini / neon / astra …)
- Branch / PR: codex/hunt-balance · #12
- สรุป (Thai, 1–2 lines for Tawan): …

## What changed
- …
## Why
- …
## Files
- src/game/engine.ts — …
## Tested
- bun run lint ✔ · bun run build ✔ · played Hunt wave 1–5 in browser
## Open issues / next steps
- …
```

Keep it short: a reader should understand the change in 30 seconds.

## Commands

Use **bun** (npm install fails in some cloud sandboxes).

| Task | Command |
|---|---|
| Install | `bun install` |
| Dev server (port 3010, no API/sign-in) | `bun run dev` (Windows: `START_THERMAL.bat`) |
| Type check | `bun run lint` |
| Production build | `bun run build` |
| Worker + API locally | `bun run build` then `bunx wrangler dev` (needs `.dev.vars`) |

## Repo map (details in docs/ARCHITECTURE.md)

- `src/game/` — simulation: `engine.ts` (main loop), `combat.ts`, `nav.ts`, `sideops.ts`, `meta.ts`, `types.ts`
- `src/render/` — three.js: `DroneRenderer.ts`, thermal shaders, GLB loading, `procedural/` maps & fortifications, `fx/`
- `src/components/` — React UI (menus, HUD, armory, side ops, FOB panels)
- `src/config/` — balance numbers (`balance.ts`, `fob.ts`)
- `worker/index.ts` — Cloudflare Worker: `/api/*` sign-in, cloud save, admin (D1 `thermal9-db`)
- `public/models/` — GLB assets · `docs/` — game data lists, architecture, devlog

## Don'ts

- Don't commit secrets (`.env*`, `.dev.vars`, `SEED_USERS` values) or files over 25 MB
  (compress GLBs with `scripts/compress-models.ps1`).
- Don't reduce visual quality to "optimize for web" — THERMAL-9 is going to be sold as a game app.
- Don't rewrite or force-push another agent's branch. Don't delete other agents' docs or devlog entries.
- Don't make large unrelated refactors inside a feature PR.
