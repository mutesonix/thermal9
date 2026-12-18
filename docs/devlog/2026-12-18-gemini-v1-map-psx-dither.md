# V1 · Campaign Map Thermal Tone + Raw PSX Ordered Dither
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/v1-map-psx-dither · #32
- สรุป (Thai, 1–2 lines for Tawan): ปรับแผนที่เมือง 3D (`CityMap3D.tsx`) ให้เรนเดอร์ผ่านฟิลเตอร์ raw PSX (ความละเอียดต่ำ 420p + NearestFilter + 4×4 Bayer ordered dither + scanline) พร้อมปรับโทนสีตามกล้องในเกม (WHOT / BHOT / NVG / CCTV) โดยแยกเส้นเขตและลูกศรโจมตีออกมาเรนเดอร์คมชัดด้านบน

## What changed
- Created reusable `src/render/psxDither.ts` (`createPsxDitherPass`):
  - Renders the 3D world into a low-resolution render target (420px tall, `THREE.NearestFilter`), applies 4×4 Bayer ordered dithering + optic-matched palette quantisation (`whot`, `bhot`, `nvg`, `cctv`) + horizontal FLIR scanlines/micro-noise, and renders optional crisp overlay scenes afterwards at native resolution.
- Updated `src/components/CityMap3D.tsx` to route city ground, buildings, and ambient life (`cityMapLife.ts`) through `createPsxDitherPass`, while placing district borders and attack route arrows in a separate native-res `overlayScene` so labels/routes stay sharp. Added `?psx=0` toggle for before/after comparison.
- Updated `src/components/CampaignScreen.tsx` to pass `optic={snap.optic}` into `CityMap3D` and added `?map=1` preview hook in `src/App.tsx`.
- Updated `docs/ARCHITECTURE.md` and `docs/STATUS.md`.

## Why
- Aligns the 3D campaign map visually with the drone's thermal FLIR camera and sets up a reusable `psxDither.ts` pass for battle/menus later.

## Files
- src/render/psxDither.ts — reusable low-res PSX Bayer dither & optic grading pass
- src/components/CityMap3D.tsx — apply PSX thermal pass to world scene, keep crisp overlayScene
- src/components/CampaignScreen.tsx — pass active `optic` to `CityMap3D`
- src/App.tsx — `?map=1` preview hook
- docs/ARCHITECTURE.md, docs/STATUS.md — updated documentation

## Tested
- `bun run lint` ✔ · `bun run build` ✔ (after final shader & mobile HUD tweaks)
- Browser visual check (`?map=1` vs `?map=1&psx=0`) at `1440×900` and phone portrait `390×844` ✔: zero console/WebGL errors, dark city blocks/roads/river/smoke thermal glow & Bayer 4×4 dither clear with linear→sRGB gamma lift, district pins/borders/routes remain sharp (`overlayScene` rendered post-dither). Note: automated `page.evaluate` FPS sampling is blocked by the browser tool sandbox, though reducing scene fill to the 420p render target keeps GPU fragment load well below native resolution.

## Open issues / next steps
- Next Antigravity tasks: S6 (Boss story) and S7 (Ending).
