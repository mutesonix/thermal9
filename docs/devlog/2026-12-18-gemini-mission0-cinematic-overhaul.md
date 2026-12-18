# Cinematic Mission 0 Overhaul (Level Design, Bell Huey, Lighting & Thai Dialogue)
- Date: 2026-12-18
- Agent: gemini
- Branch / PR: gemini/mission0-cinematic-overhaul · —
- สรุป (Thai, 1–2 lines for Tawan): ยกระดับด่านเปิด Mission 0 ใหม่ทั้งหมด: ล็อกมุมกล้องแคบลงแบบ Cinematic, เพิ่มรถจอดตายเต็มถนน + ไฟถนน + ไฟไซเรนตำรวจ, ชาวบ้านวิ่งหนี, กระดาษปลิว, ควันท่อระบายน้ำ, ระเบิด + Camera Shake, เพลงบอส, ฝูงใหญ่ตอนจบแทนมินิบอส พร้อม ฮ. Bell Huey มารับ, ล้างความเบลอหน้า Dialogue และใส่บทพูดภาษาไทยครบทั้ง 6 ช่วง

## What changed
- Copied selected lightweight urban `.glb` assets (buildings, streetlights, traffic lights, graffiti bus stop, dumpster, overflowing bins) and the rigged Bell Huey (`bell-huey.fbx` + `HueyTXTR3.png`) from `addmodel/add_20261218/` into `public/models/mission0/`.
- Expanded `src/game/mission0.ts` with 26+ abandoned cars packing the Hospital Car Park, Riverside Road shoulders, and Police-Car Intersection, urban framing blocks, river banks (`แม่น้ำกาง`), steam manhole vents (`mission0Manholes()`), and replaced Wave 3 with a 24-contact Zombie Horde (no miniboss).
- Created `src/render/procedural/mission0Decor.ts` loading the `/models/mission0/*` GLBs + rigged Bell Huey FBX (rotors & descent searchlight), cool hospital fluorescent + warm sodium streetlights + red/blue police strobes, 8 fleeing panic civilians, 48 wind-blown fluttering papers, river water surface, and manhole steam puffs.
- Updated `src/render/DroneRenderer.ts` with tighter Mission 0 camera lock (`pitch 46°`, `fov 22°`, `radius 56`) and explosion trauma camera shake (`shakeMag`).
- Updated `src/game/engine.ts` and `src/App.tsx` for scripted Mission 0 explosions, Bell Huey extraction surge while horde swarms, and boss soundtrack escalation (`boss` / `bossMajor`).
- Updated `src/components/StoryScene.tsx` (removed blur & opaque default wall so live 3D shows crisp behind dialogues until art is added) and wrote full Thai dialogue in `src/game/storyScript.ts` for all 6 Mission 0 beats.

## Why
- Makes the game's opening minutes look and play like a cinematic tactical setpiece using the new urban & Bell Huey 3D assets while keeping future portrait/background replacement seamless.

## Files
- public/models/mission0/* — selected urban `.glb` models and `bell-huey.fbx` + texture
- src/game/mission0.ts, src/render/procedural/mission0Decor.ts — Mission 0 layout, props, lighting, Bell Huey, civilians, papers
- src/render/DroneRenderer.ts, src/game/engine.ts, src/App.tsx — camera lock, shake, explosions, horde pacing, boss music
- src/components/StoryScene.tsx, src/game/storyScript.ts — unblurred overlay + full Mission 0 Thai dialogue
- docs/ARCHITECTURE.md, docs/STATUS.md — updated docs

## Tested
- Pending verification & browser screenshot check

## Open issues / next steps
- Ready to replace dialogue `bg` / portraits with Tawan's art whenever dropped into `public/story/`.
