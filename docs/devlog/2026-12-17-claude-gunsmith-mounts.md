# Gunsmith bench + procedural attachment mount points
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/gunsmith-mounts · PR (see STATUS)
- สรุป (Thai, 1–2 lines for Tawan): หน้า Gunsmith เต็มจอแบบหน้า mod อ้างอิง ปืนใหญ่ตรงกลาง มีป้ายจุดติดตั้งพร้อมเส้นชี้ ค่าสถานะซ้ายพร้อม ▲▼ เวลาเอาเมาส์ชี้ชิ้นส่วน การ์ดชิ้นส่วนด้านล่าง (ติดตั้ง/ถอด/ขาย/ผลิต) และระบบจุดยึดที่วัดไว้บนรูปปืนทั้ง 19 กระบอก รูปชุดแต่งที่ Tawan เจนมาจะไปติดบนปืนเองตามขนาดจริง

## What changed
- `scripts/gun-mounts.py` → `src/config/gunMounts.json`: per-gun mount anchors (canvas fractions + which edge of the part meets the gun) and the photo's real scale (mm per px), hand-calibrated for all 19 gun photos.
- `src/art/mountedGun.tsx`: `MountedGunPhoto` draws the gun photo and fits each part's cut-out at its slot anchor, sized from the part's real mm (`ATTACHMENT_ART`) and the gun's mm/px, so one image fits every gun. Muzzle devices overlap the crown 12 mm; handgun lights hang under the frame.
- `scripts/cutout-attachments.py`: trims Tawan's art, scales it to 3 px/mm, writes `public/assets/attachments/<id>.webp` and `src/config/attachmentArt.json` (read at build time, so new art needs no code change).
- `src/components/GunsmithScreen.tsx` (new): full-screen bench. Left stats (damage, rpm, accuracy, range, pen, crit, mag, reload, burst pause, sustained dps) with deltas while hovering a part; centre gun with callout labels `SLOT [n/1]` and leader lines to the anchors; slot tabs + part cards (mounted → Unequip, storage → Equip/Swap or sell, basic → Build with parts). ESC closes only the bench.
- Opened from the soldier card's Gunsmith button and from the inspector ("Open gunsmith · full bench"). The compact bench stays in the inspector.
- `WeaponCardSvg` uses `MountedGunPhoto` when a mounted part has art, so cards show the fitted parts too.
- `docs/ATTACHMENT_ART_SPEC.md`: what to generate (sizes, angle, edges, prompt) + the convert step.
## Why
- Tawan's point 4: attachment PNGs that snap onto guns procedurally, with a mod screen like the reference.
## Files
- scripts/gun-mounts.py, scripts/cutout-attachments.py, src/config/gunMounts.json, src/config/attachmentArt.json, src/art/mountedGun.tsx, src/art/tacticalSvg.tsx, src/components/GunsmithScreen.tsx, src/components/ArmoryModal.tsx, src/components/LoadoutBoard.tsx, docs/ATTACHMENT_ART_SPEC.md, docs/ARCHITECTURE.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome with temporary placeholder parts (not committed): Glock and MP5 benches, build/equip/swap, hover deltas, ESC back to armory. Red dot sat on the slide/rail and the grip under the handguard at the right scale.
## Open issues / next steps
- No real attachment art yet; parts show the slot icon on cards and don't draw on the gun until Tawan's PNGs land.
