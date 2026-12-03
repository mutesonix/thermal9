# Deploying THERMAL-9 (GitHub â†’ Cloudflare Pages)

Every push to `main` on GitHub rebuilds and republishes the game on Cloudflare.

## Update the live game
```
git add -A
git commit -m "what changed"
git push
```
Cloudflare picks the push up and the new version is live in about a minute. Players who
already opened the game get the update the next time they open it with a connection
(the offline cache is replaced by the new build).

## Cloudflare settings (one-time)
Dashboard → Workers & Pages → Create → Import a repository → `mutesonix/thermal9`.

| Setting | Value |
| --- | --- |
| Build command | `bun install && bun run build` |
| Deploy command | `npx wrangler deploy` (uses `wrangler.jsonc`: serves `dist/`) |
| Preview command | `npx wrangler preview` (only used for non-main branches) |
## New 3D models
Compress them before committing (GitHub/Cloudflare reject files over 25 MB):
```
powershell -File scripts\compress-models.ps1 path\to\model.glb
```
Originals stay in `models_original/` (not in git).
