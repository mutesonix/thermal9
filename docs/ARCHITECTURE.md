# ARCHITECTURE — how THERMAL-9 is put together

Keep this page true. If your PR changes something described here, update it in the same PR.
Last full review: 2026-12-17 (claude, from `main` @ cc57260).

## Stack
React 19 + TypeScript + Vite 8 + Tailwind 4 for UI · three.js 0.187 for rendering ·
Cloudflare Worker + D1 for accounts and cloud save · installable PWA with offline cache.

## Flow
`src/main.tsx` → `src/App.tsx` (screens, menus, game mount) → `GameEngine` (`src/game/engine.ts`)
runs the simulation at a fixed step (`FIXED_DT = 1/30`) → `DroneRenderer` (`src/render/DroneRenderer.ts`)
draws the engine state each frame with thermal (WHOT/BHOT) and NVG shaders and post-processing.

Sensor modes: the player can only pick WHOT or BHOT (`PLAYER_OPTICS`, keys 1–2). NVG and CCTV are forced by
special nights, from `engine.forcedOptic()`: BLACKOUT drains the thermal core and forces NVG when it hits 0,
JAMMED (wave 4+) forces CCTV for the whole wave and tops the squad up to 3 flares. When the wave ends the
drone goes back to `engine.playerOptic`, which is also what the save keeps.

## Folders
| Path | What |
|---|---|
| `src/game/engine.ts` | Main game state and loop: waves, squad, enemies, grenades, fire zones, save data, night conditions |
| `src/game/combat.ts` | Weapon stats, hit chance, armor, DPS/TTK, balance self-test |
| `src/game/arena.ts`, `nav.ts` | Arena layouts (alley/street/plaza/compound) and walkable areas / pathing. `NavField` = walking distance to a goal round all scenery: infected follow it whenever a car is in the way (main map: to the wire; Mission 0: to the team / Dao). On the Escort / Hunt maps `buildCarNav` gives the parked cars collision and contacts path round them (A*). `bun run check:nav` checks nobody gets stuck |
| Days (player-facing) | One wave is shown to the player as one day ("DAY 05", วันที่ 5). Code, balance, unlocks and saves still use `wave`; UI and radio text print `engine.dayLabel()`, which counts from 1 inside a campaign district. Mission 0 shows no wave or day counter |
| `src/game/sideops.ts` | Side operations (Escort, Hunt …). Endless: optional, one per break. Campaign: the district's missions are compulsory, scheduled by `missionDue` in campaign.ts (after wave 1 + before the boss wave, Hive recon after wave 2); `engine.startNextWave` refuses to deploy while one is due |
| `src/game/meta.ts` | Meta progression: upgrade tree, weapon tiers, vault (saved locally) |
| `src/game/audio.ts` | `SoundEngine` |
| `public/assets/music/` | Soundtrack (6 tracks from Tawan). `SoundEngine.playMusic(key)` streams them through `<audio>` elements via blob URLs; `App.tsx` picks the track: intro story = Neon Elegy, title/slots/mode select = 9th Hope (main theme), FOB base = Quiet Tension, campaign map = Tactical Planning, in battle mini/nest boss = Ostinato of Dread, full boss = Wall of Noise (over the battlefield ambience) |
| `public/assets/sounds/guns/` | Real gunfire + reloads cut from "Snake's Authentic Gun Sounds" (see `docs/AUDIO.md`). `audio.ts` `CATEGORY_VOICE` / `WEAPON_VOICE` pick the pool, pitch, level and echo per weapon id |
| Audio mix | Buses: world SFX + UI + ambience → `sfxBus`, soundtrack → `musicBus`, both → `master` → compressor. Every one-shot is loudness-matched at decode (`REF_RMS`, `PEAK_CAP`), so call-site `vol` values are the mix. Master / SFX / Soundtrack sliders: `components/VolumeSliders.tsx`, saved in localStorage `thermal9.audio.v1` |
| `src/game/device.ts` | Touch / phone / tablet detection |
| `src/config/balance.ts`, `fob.ts` | All tuning numbers: weapons, enemies, classes, ranks, waves, economy, FOB |
| `src/render/` | three.js renderer, thermal shaders (`thermalShaders.ts`; they read the sun's shadow only, never point-light shadows), reusable low-res PSX Bayer dither pass (`psxDither.ts`), GLB loaders (`glbWorld`, `glbSoldier`, `models`) |
| `src/render/glbSoldier.ts` | Skinned Mixamo soldier. Split body: every clip is masked into an upper layer (spine, arms, head: aim/fire/reload/throw/flinch) and a lower layer (hips + legs: idle/walk/run/back/strafe/turn). The rig root turns with the legs (travel direction); a spine twist turns the chest onto the aim (`op.yaw`). Standing, the feet stay planted until the aim is ~60° off, then step round (turnL/turnR clips, hips yaw stripped) |
| `src/render/procedural/` | Code-generated maps, fortifications, vegetation, textures (see `MAPS.md`) |
| `src/render/fx/` | Flames, fire flipbook, gun FX, smoke trails |
| `src/render/fx/filmicDof.ts` + `src/lens.ts` | Filmic depth of field (WHOT, BHOT, CCTV and NVG, RENDER HIGH only). `SceneDepthPass` keeps the depth of the scene pass, so the scene is not drawn twice. `DroneRenderer.updateCameraAndSensors` sets the sharp range (`SHARP_BAND`, tighter in side ops) and widens it to the IR mark while the player holds it; blur strength and caps are `LENS`, `MAX_NEAR`, `MAX_FAR`. `src/lens.ts` = the FILMIC / OFF setting, per device in localStorage `thermal9.dof.v1`, shown by `DisplaySettings` |
| `src/render/fx/fxPresets.ts` + `public/fx/presets.json` | Explosion / fire / smoke tuning as data (multipliers, 1 = shipped look, + colours). `main.tsx` loads the JSON at boot; a localStorage override from the FX Editor wins in that browser; `DroneRenderer.spawnExplosionFx` / `spawnBlastClouds` / `syncFires` and `SmokeTrailSystem` read `FX` each time they spawn. See `docs/FX_EDITOR.md` |
| `fx-editor.html` + `src/fxeditor/` | Standalone FX Editor (not part of the game UI): sliders + live preview in the game's own `DroneRenderer`; saves to `public/fx/presets.json` via the dev-server endpoint `/__fx/save` (vite.config.ts) or to this browser. Launch: `START_FX_EDITOR.bat` |
| `src/components/` | React UI: main menu, HUD (`FlirHud`, `hud/TopTelemetryBar`, `hud/SquadDock`, `hud/UnitInspectorDrawer`, `hud/CommandDeck`), armory, gunsmith, loadout, side ops, FOB, dev panel, accounts |
| `src/fonts.css` + `public/fonts/misans-thai/` | Thai UI font (MiSans Thai variable, shipped locally, imported by `index.css` and the FX Editor). Latin text is Switzer (CDN, `index.html`); both are in `--font-ui`. The MiSans licence requires the credit line in `src/game/credits.ts` |
| `src/styles/aaa-hud.css` | Full-bleed viewport shell, semantic signal tokens, floating C2 docks, cooldown curtains, drawer transitions |
| `src/account.ts` | Client for the Worker API (sign-in, cloud save). `LOGIN_GATE = false` (2026-12-22): no sign-in page before the game; a live session keeps cloud save, everyone else plays from the save on the device (guest, or the account's local copy once its session ends). The page stays behind SIGN IN in the menu footer |
| `src/game/slots.ts` | 3 profile save slots per player: live `thermal9.*` keys = active slot, others parked as `thermal9.slot.<n>` JSON; switching parks/unparks and reloads; synced to cloud with the other keys |
| `src/game/fobBase.ts` + `src/components/BaseBuilder.tsx` | Campaign base building: dig a 4×3 grid, build rooms with squad salvage, power, jobs by turn, adjacency; effects read by campaign.ts and engine.startCampaignOp |
| `src/game/story.ts` + `src/game/storyScript.ts` | Story data model (`StoryScene`, `StoryTrigger`, `StoryDelivery`), scene lookup & `storySeen`/`intelFound` persistence (`pendingScenes`, `markSeen`, `scenesFor`) |
| `src/game/mission0.ts` + `src/render/procedural/mission0Decor.ts` + `src/components/Mission0Hud.tsx` | Hand-made cinematic Mission 0 (`Hospital Car Park → Riverside Road แม่น้ำกาง → Police-Car Intersection → Bell Huey Extract`), `/models/mission0/*` urban GLBs + rigged Bell Huey FBX, panic civilians, papers, manhole steam, sodium/police lights, explosion camera shake, 3 fixed waves, Sgt. Sak recruit, 44 v2 vehicles (`mission0Vehicles()`, skinned GLBs cloned with `SkeletonUtils.clone`), city-kit streets + `roads.lots`, Characters_PSX civilians with UAL clips baked by `psxHumanRig.ts`, live heli crash cutscene (`MISSION0_CRASH`, `engine.getMission0CrashT()`) with instanced Hive tentacles; `Mission0Hud` owns the minimal HUD, the no-input crash cutscene, black-out, narration, bare `IntroSequence` and the `ChapterCard` (BANGKOK 2038) opening; roadblock men wait in `engine.m0Standby` (`renderOperators()`), verified by `npx tsx scripts/check-mission0.ts`. The map can be edited in Blender: `src/game/mission0Layout.ts` reads named objects from `public/models/mission0/layout.glb` (each category in the file replaces the hand-made one; bad names = warnings), `bun run m0:export` / `bun run m0:check`, guide in `docs/MISSION0_BLENDER.md`. Street dressing (crack/pothole/stain decals, utility poles + power lines, LZ sandbag ring, rooftop tanks/antennas/dishes, shop signs + awnings, elevated rail) lives in `src/render/procedural/mission0Dressing.ts`; generated surface textures live in `public/assets/textures/m0/` (world-projected through `uDetailWorld` by `cityKit.ts` `worldDetail()`); the shared helicopter downwash field is `src/render/fx/rotorWash.ts` (smoke, paper and fog read it); torn wispy smoke sprites are `src/render/fx/wispSmoke.ts` (`spawnSmokePuff(..., { map, rot, spin, windX, windZ })`; every puff in Mission 0 uses them, other maps opt in) |
| `src/render/procedural/streetKit.ts` + `streetDressing.ts` + `streetAtmosphere.ts` | Mission 0's look on every other map. `streetKit` bakes Mission 0's cars, vans, trucks, street furniture and crates into instanced pieces (loaded once). `buildArenaDressing()` dresses the four side-op maps (called by `buildArenaMeshes`), `buildFobDressing()` the FOB avenue (built in `loadGlbWorld` before `bakeWorldNav()`, hidden during side ops): road decals, litter, power lines, lamps, shopfronts, rooftops, container yards. `streetAtmosphere` keeps fog banks and flying paper round the look point and feeds smoke columns, wreck plumes and steam to `DroneRenderer.spawnDecorPuff`. All smoke on all maps uses `fx/wispSmoke.ts`. `streetDetail.ts` adds the second layer (roof plant, tin sheds, skylights, tar seams, balconies, condensers, party-wall grime, road repairs, broken slabs, container tops). World-projected surfaces hide their repeat with the shader uniform `uDetailBreak`; `uTopCool` makes roofs darker than their walls |
| `src/game/bossStory.ts` | Unique district nest-boss sibling tags (`ต้นน้ำ-01..23`, never 17) + Hive final boss 3-phase fight state (`rage` → `weeping` tendrils/Dao HP → `silent` weak point), verified by `npx tsx scripts/check-boss-story.ts` |
| `src/game/ending.ts` + `src/components/EndingSequence.tsx` | Campaign ending sequence (`hive_end_podium` choice → `intelFound`-branched epilogue → credits + fiction disclaimer + Neon Elegy → `ต้นน้ำ-24` post-credit). Opens from the after-action screen or, if skipped there, from the podium scene in the tacpad Comms card; the outcome is saved in `CampaignState.endingOutcome`. Preview: `?ending=1&intel=<n>`. Verified by `npx tsx scripts/check-ending.ts` |
| `src/components/StoryScene.tsx` + `src/components/CommsInbox.tsx` | PSX RPG cutscene/radio dialogue overlay (`?story=<sceneId>` preview hook) + FOB Anchor Comms/Intel inbox & archive terminal |
| `public/assets/story/` | Story character portraits, `<speaker>-<mood>.webp` (Tawan's art, 5 characters x 6 expressions). A line picks one with `mood` in `storyScript.ts`; allowed moods are `PORTRAIT_MOODS` in `story.ts`. Cut from the sheets by `scripts/crop-story-portraits.py`, checked by `scripts/check-story.ts` |
| `src/components/FrontEnd.tsx` | Front end as its own screens (never over the battlefield): slot picker → hub → FOB tacpad → city map / deploy. The renderer is suspended while it shows; menus open before the world finishes loading |
| `src/components/FrontMenu.tsx` | Save slots + main menu in the tacpad's look: list on the left, live `CityMap3D preview` of that slot's own city on the right, readouts below. One map stays mounted across both; a slot with no campaign shows a dimmed uncharted city |
| `src/components/FobTacpad.tsx` | FOB hub drawn as the hero's tactical tablet: status bar (clock, mail icon + unread badge, settings), app rail (Map · Base · Squad · Comms · Command · Intel · Training), live CityMap3D preview → full tacmap on the picked district (`CampaignScreen focusZone`), TASKING list by priority, Comms, Sitrep, resource/rank readouts. `?fob=1` / `?fob=endless` open it directly |
| `src/components/cityMapOutskirts.ts` | Visual outskirts around the CityMap3D city: street grid, buildings and river continue 1500 units past the edge, darkened like no-intel districts and faded into fog |
| `src/render/holoMap.ts` | Monochrome hologram look of the city map: glass tower shader, shader ground grid, post pass (mono grade, tilt-shift, glow, grain). `?psx=1` uses the older PSX dither instead |
| `src/components/FobSkyline.tsx` | FOB surface skyline above the base cut-away: `sky_base` + keyed white-hot props (`public/assets/base/skyline/`) placed per built room in `fobBase.ts`, scaffolding for rooms under construction, HQ flag height by commander rank |
| `src/art/mountedGun.tsx` + `src/config/gunMounts.json` | Procedural attachment fitting: per-gun mount anchors + mm/px (scripts/gun-mounts.py); parts' cut-outs (scripts/cutout-attachments.py → public/assets/attachments, listed in src/config/attachmentArt.json) are sized by real mm and placed on the photo |
| `src/components/GunsmithScreen.tsx` | Full-screen Gunsmith: stats with hover deltas, gun with slot callouts, slot tabs + part cards (equip/unequip/sell/build) |
| `src/components/GunsmithBench.tsx` | Compact gunsmith in the armory inspector (Squad & gear): the gun photo with fitted parts (`MountedGunPhoto`) and clickable mount points at the `gunMounts.json` anchors; `GunSvg` only as fallback when a gun has no photo |
| `src/components/cityMapLife.ts` | Ambient life on the campaign tacmap: convoys/drone with trails, heat signatures, fire/smoke, flood ripples, FOB lights, LZ sonar; zoom-based LOD |
| `src/pwa.ts`, `scripts/sw-template.js` | Service worker / offline cache (skipped in Tauri Desktop); registered when the loading screen closes |
| `src/preload.ts`, `src/render/warmup.ts`, `DroneRenderer.warmUp()`, `components/LoadingScreen.tsx` | Loading screen. The menu opens only when (1) every file listed by the `virtual:asset-manifest` plugin (generated from `public/models, assets, brand, intro` in `vite.config.ts`, so new files need no code) is downloaded, (2) the FOB field is built, (3) Mission 0 is built (kept and reused by the first start) and every effect, boss, turret and side-op map kind has been drawn once in both sensor pipelines, which links all shaders, (4) `warmCityMaps` (CityMap3D.tsx) has built the campaign city maps, which share one WebGL context and are kept per city. New lazily built effect or model? Add it to the `fob field` step of `warmUp()`. `[warmup]` console lines show the time per step |
| `src/display.ts`, `src/components/DisplaySettings.tsx` | Fullscreen / windowed. PC app: Tauri window API (borderless fullscreen, size presets that fit the monitor, MAX), saved in localStorage `thermal9.display.v1` and applied at boot. Browser: Fullscreen API (needs a click, so never restored at boot; Esc is kept for the game in Chrome / Edge via Keyboard Lock; row hidden where unsupported, e.g. iPhone). F11 / Alt+Enter toggle everywhere. New window calls need a permission in `src-tauri/capabilities/default.json` |
| `src/frameCap.ts` | Browser build held to 60 fps; the PC app follows the monitor. Any new `requestAnimationFrame` draw loop should skip the frame when `frameDue(ts)` is false |
| `src/updater.ts`, `src/components/UpdateButton.tsx` | Unified auto-updater client & desktop floating update widget (Tauri GitHub Releases + Web `/version.json`) |
| `src-tauri/`, `.github/workflows/release-pc.yml` | Tauri v2 Windows `.exe` wrapper + automated NSIS/updater release workflow (see `docs/DESKTOP_RELEASE.md`) |
| `src/version.ts` | Version label (package.json version + build stamp + commit), injected by `vite.config.ts` |
| `worker/index.ts` | `/api/login`, `/api/logout`, `/api/me`, `/api/save`, `/api/admin/*`, `/api/health`; D1 `thermal9-db` |
| `public/models/` | GLB assets (compress before commit, max 25 MB) |
| `docs/` | Game data lists (`GUN_LIST.md`, `ATTACHMENT_LIST.md`), this page, `STATUS.md`, `devlog/` |

## Deploy
Push to `main` → Cloudflare builds (`bun install && bun run build`) and deploys (`npx wrangler deploy`)
to https://thermal9.sunn-studio-cnx.workers.dev. Other branches get preview builds. Details: `DEPLOY.md`.

## Work in open PRs (not on main yet)
- #1 `procedural-city` — procedural downtown maps for side ops.
- #2 `campaign-reclaim` — OPERATION RECLAIM campaign: `src/game/citymap.ts`, `src/components/CityMap3D.tsx`,
  check script `npx tsx scripts/check-campaign.ts`. Map hook: `engine.campaign {mapSeed, archetype, hazard, tier}`.
- #3 `claude-gamedev-skills` — `.claude/skills/` design guides.
Move these into the tables above once they merge.
