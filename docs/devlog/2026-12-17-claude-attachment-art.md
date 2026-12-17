# Tawan's attachment art fitted onto the guns
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/attachment-art · #14
- สรุป (Thai, 1–2 lines for Tawan): ใส่รูปชุดแต่ง 14 ชิ้นที่ Tawan เจนมาเข้าเกมแล้ว ติดบนปืนตามจุดยึดและขนาดจริง ลบโลโก้/ชื่อยี่ห้อออก (SureFire, SOCOM, PMAG/Magpul, EOTech) จับแม็กให้ตั้งตรงโค้งไปข้างหน้า และตัดฐานสูงของ T2 ออกให้นั่งต่ำบนราง ปืนที่รูปเอียง (M249, RPK, PKM, M82, M79) จับให้ตรงทุกกระบอกแล้ว ชุดแต่งไม่ต้องหมุน

## What changed
- `public/assets/attachments/*.webp` (14 parts, 332 KB total) + `src/config/attachmentArt.json` (now lists all 14, so they draw on guns and cards).
- `scripts/prep-attachment-src.py`: raw render → clean source (paints out brand marks, stands the two magazines up and mirrors them so they curve forward, cuts the T2 riser). Then `scripts/cutout-attachments.py` as before.
- `src/art/mountedGun.tsx`: magazines sit 45 mm up inside the magwell so they cover the photo's own mag.
- Tilted gun photos levelled (Tawan: straighten the guns, don't rotate the parts): `scripts/level-guns.py` turned M249 -8.5°, RPK -6°, PKM -5.2°, M82 -3°, M79 -3° level, refit them on the canvas and moved their CAL mount points in `scripts/gun-mounts.py`; gunMounts.json rebuilt.
## Why
- Tawan sent the art (point 4 pipeline). Logos removed because the game will be sold.
## Files
- public/assets/attachments/, src/config/attachmentArt.json, src/config/gunMounts.json, src/art/mountedGun.tsx, scripts/gun-mounts.py, scripts/level-guns.py, scripts/prep-attachment-src.py, public/assets/weapons/{M249,RPK,PKM,M82,M79}.webp, docs/ATTACHMENT_ART_SPEC.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Composite check of 8 guns with full kits (same placement math as the game) + in-game Gunsmith on the MP5 (T2, A2, M600, VFG), part cards show the art.
## Open issues / next steps
- Card-only parts (polish_trig, geissele, m855, tungsten_ap, mk318) still use icons until their art comes.
- Mags drawn over the photo's own mag: a longer mag hides it, a shorter one may leave its tip showing.
