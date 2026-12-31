# Deploying THERMAL-9 (GitHub -> Cloudflare)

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

The version number goes up by itself with every merge to `main` (0.34.1, 0.34.2, …): see `scripts/app-version.ts`.

## Cloudflare settings (one-time)
Dashboard → Workers & Pages → Create → Import a repository → `mutesonix/thermal9`.

| Setting | Value |
| --- | --- |
| Build command | `bun install && bun run build` |
| Deploy command | `npx wrangler deploy` (uses `wrangler.jsonc`: serves `dist/`) |
| Preview command | `npx wrangler preview` (only used for non-main branches) |
## Accounts and cloud save (one-time)
The Worker (`worker/index.ts`) serves `/api/*`: sign-in, per-player cloud save and the admin console.
Data lives in the D1 database `thermal9-db`, which `wrangler deploy` creates on the first deploy.

The first accounts are created from a **secret** (never committed). In the Cloudflare dashboard:
Workers & Pages → thermal9 → Settings → Variables and Secrets → Add → type **Secret**:

- Name: `SEED_USERS`
- Value: `admin:<password>:admin,beta1:<password>,beta2:<password>` (comma separated, `:admin` marks an admin)

It is only read while the user table is empty (first sign-in). After that, add / reset / delete
players from the in-game ADMIN console (main menu → ADMIN). Passwords are stored as PBKDF2 hashes.

Local test: put the same line in `.dev.vars` (git-ignored), `bun run build`, then `bunx wrangler dev`.
The sign-in page is off for now (`LOGIN_GATE = false` in `src/account.ts`): players go straight into the game with a
local save. Accounts, cloud save and the admin console still work through the SIGN IN link in the main menu footer.
Set it to `true` to ask for sign-in before the game again.

The Vite dev server (START_THERMAL.bat) has no API, so it skips sign-in and saves locally only.

## New 3D models
Compress them before committing (GitHub/Cloudflare reject files over 25 MB):
```
powershell -File scripts\compress-models.ps1 path\to\model.glb
```
Originals stay in `models_original/` (not in git).
