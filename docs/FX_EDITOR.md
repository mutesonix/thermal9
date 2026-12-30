# FX Editor — explosion, fire and smoke tuning

A separate tool (not a screen inside the game) for tuning how explosions, fire and smoke look.
It changes numbers only, never code, and the game reads the same numbers.

## Open it
- **On TAKUMI:** double-click `START_FX_EDITOR.bat` → opens http://localhost:3010/fx-editor.html
  (same server as the game, so http://localhost:3010 can stay open next to it).
- **Hosted:** https://thermal9.sunn-studio-cnx.workers.dev/fx-editor.html (no file save there, see below).

## How it works
| Piece | What |
|---|---|
| `public/fx/presets.json` | **The shared preset file.** What every player gets once committed. Claude / other agents edit this file directly too. |
| `src/render/fx/fxPresets.ts` | Types, defaults, loader. Unknown keys / bad values are ignored, missing ones fall back to the shipped look. |
| Override in this browser | localStorage `thermal9.fx.override`. Wins over the file in that browser only. For testing on the hosted site. |
| Live sync | Editor saves are broadcast (BroadcastChannel + storage event): a game tab open in the same browser switches immediately, no reload. |

Numbers are **multipliers: 1.00 = the look the code shipped with**. 0 turns a part off (e.g. shockwave 0 = no ring).
Colours apply to visible-light sensors (NVG / CCTV); "FLIR" colours are the grey shade on WHOT / BHOT.

## Buttons
- **บันทึกลงไฟล์เกม (presets.json)** — dev server only. Writes `public/fx/presets.json` and clears this browser's override. Commit the file (branch + PR) to ship it.
- **ใช้ในเกม (เบราว์เซอร์นี้)** — keep the values in this browser only (works on the hosted site too).
- **ดาวน์โหลด / โหลด JSON** — pass a preset around; a downloaded file can be dropped in as `public/fx/presets.json`.
- **ล้างค่าทดสอบ** — drop this browser's override, back to the file.
- ↺ or double-click a slider — back to 1.00 / default colour.

## What can be tuned
- **Explosion** per type (grenade, HE, cluster, thermobaric): size, fireball size / heat, smoke life / opacity, ground dust,
  debris count / speed, smoke-trailed fragments + trail life, flash light, camera shake, shockwave ring, scorch mark, smoke / dust colours.
- **Fire** per kind (molotov, napalm, spread / burning bodies): flame height / width / brightness / speed, embers, light,
  smoke rate / size / life / opacity / rise, smoke colours.
- **Smoke**: fragment ribbon width / opacity / head size / colours, gun smoke amount.
- **Wind and light** (ลม · แสง): breeze, swirl (curl noise), how hard blasts push the air, glow in smoke, light shafts, and how thick the volumetric blasts are (`volume`, big HE only; 0 = the older clouds).

## Adding a new knob
1. Add the field + default to the interface and `DEFAULT_FX` in `fxPresets.ts` (default must keep today's look).
2. Read `FX.<section>...` where the effect is spawned (`DroneRenderer.ts` or `src/render/fx/*`).
3. Add a row to `src/fxeditor/fields.ts`. Regenerate `public/fx/presets.json` (or add the key by hand).
