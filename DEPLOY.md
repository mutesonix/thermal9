# Deploying THERMAL-9 (GitHub → Cloudflare Pages)

Every push to `main` on GitHub rebuilds and republishes the game on Cloudflare Pages.

## Update the live game
```
git add -A
git commit -m "what changed"
git push
```
Cloudflare picks the push up and the new version is live in about a minute. Players who
already opened the game get the update the next time they open it with a connection
(the offline cache is replaced by the new build).

## Cloudflare Pages settings (one-time)
Dashboard → Workers & Pages → Create → Pages → Connect to Git → pick `mutesonix/thermal9`.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | `bun install && bun run build` |
| Build output directory | `dist` |
| Environment variable | `VITE_CONFIG_NATIVE_IGNORE_WARNING` = `true` (optional, hides a warning) |

## New 3D models
Compress them before committing (GitHub/Cloudflare reject files over 25 MB):
```
powershell -File scripts\compress-models.ps1 path\to\model.glb
```
Originals stay in `models_original/` (not in git).
