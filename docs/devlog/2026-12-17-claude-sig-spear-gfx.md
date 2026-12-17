# SIG MCX Spear thermal product shot
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/sig-spear-gfx · (PR number below)
- สรุป (Thai, 1–2 lines for Tawan): ใส่รูปปืน SIG MCX Spear (XM7) ที่ Tawan ส่งมา ตัดพื้นหลังด้วย scripts/cutout-guns.py แล้ว ตอนนี้การ์ดปืน SPEAR ใช้รูปจริงแทนภาพวาดเส้น

## What changed
- Added `public/assets/weapons/SPEAR.webp` (900×300 transparent, same pipeline as the other 18 guns).
- Added `'SPEAR'` to `WEAPON_PHOTOS` so `WeaponCardSvg` shows the photo.
## Why
- Tawan: the SIG rifle had no graphic (fell back to the SVG illustrator).
## Files
- public/assets/weapons/SPEAR.webp — new
- src/art/tacticalSvg.tsx — WEAPON_PHOTOS += SPEAR
## Tested
- bun run build ✔ · bun run lint: only the pre-existing `src/game/audio.ts` TS2531 errors (untouched, also on gemini/aaa-hud-ux)
- Compared the cut-out next to M4.webp on black: clean edge, no table/grass left.
## Open issues / next steps
- Source jpg kept on TAKUMI at addmodel/guns_src/SPEAR.jpg (not in git, like the others).
- Next from the same plan: soldier-first Squad & gear + icons, post-wave debrief, mount-point Gunsmith.
