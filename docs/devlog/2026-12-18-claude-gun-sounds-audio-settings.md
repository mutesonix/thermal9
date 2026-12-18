# Real gun sounds, audio balance, SFX / Soundtrack volume
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-i0npwe · #22 (stacked on #20 soundtrack)
- สรุป (Thai, 1–2 lines for Tawan): เปลี่ยนเสียงปืนเป็นเสียงจริงจากแพ็ก Snake's Authentic Gun Sounds แยกตามขนาดกระสุนและปืนแต่ละกระบอก + เสียงรีโหลดจริง 6 แบบ, ปรับความดังทุกเสียงให้สมดุล และเพิ่มแถบเลื่อน Master / SFX / Soundtrack ในหน้า Settings

## What changed
- 17 single-shot samples (4 calibres) + 6 reloads in `public/assets/sounds/guns/`; old gun_ar / rifle / sniper / pistol / reload files removed.
- `playGunshot(category, suppressed, heavy, weaponId)` and `playReload(category, weaponId, duration)` pick pool, pitch, level and echo per weapon (table in docs/AUDIO.md).
- Loudness matching of every one-shot at decode + new mix levels.
- `sfxBus` / `musicBus` under master; `SoundEngine.setVolume/getVolumes`, saved in localStorage.
- `VolumeSliders` in both settings panels (hub modal and in-game menu). Releasing the SFX slider plays a test shot.
- Bug fix: `playSample` called `stop()` before `start()` when `maxDur` was set, which threw, so the reload sound never played.
- Removed the dead synth bodies of playClick / playAlarm / playNucShutter / playCasingClink (they broke `bun run lint`).
## Why
- Tawan asked for the real gun sounds, a balanced mix, and separate SFX / soundtrack settings.
## Files
- src/game/audio.ts, src/game/engine.ts (2 call sites), src/components/VolumeSliders.tsx, FrontEnd.tsx, MainMenu.tsx, src/index.css
- public/assets/sounds/guns/*, docs/AUDIO.md, docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run lint ✔ · bun run build ✔
- Headless Chromium: all 21 sample pools decode, levels measured at master (docs/AUDIO.md), SFX slider at 50% = -15 dB, 0% = silent, settings saved to localStorage, screenshot of the settings modal.
## Open issues / next steps
- Not listened to by ear here: per-weapon pitch / levels are a first pass, easy to tweak in `CATEGORY_VOICE` / `WEAPON_VOICE`.
- The pack has no shotgun or launcher reports; those keep the old samples.
- Check the pack's licence allows use in a sold game.
