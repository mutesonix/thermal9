# Soundtrack: Tawan's 6 tracks wired into the game
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-8wht5s · PR TBD
- สรุป (Thai, 1–2 lines for Tawan): ใส่เพลง 6 เพลงเข้าเกมแล้ว เพลงหลักหน้าเมนูคือ 9th Hope ตามที่สั่ง, Neon Elegy ตอน intro เล่าเรื่อง, Quiet Tension ในฐาน FOB, Tactical Planning หน้าแผนที่แคมเปญ, Ostinato of Dread ตอนมินิบอส/บอสประจำเขตโผล่ และ Wall of Noise ตอนบอสใหญ่

## What changed
- `src/game/audio.ts`: `MUSIC_FILES`, `prefetchMusic()`, `SoundEngine.playMusic(key, vol)` with crossfades. Tracks are fetched whole into blob URLs and played by `<audio>` elements routed through Web Audio (master mute + compressor apply; iOS ignores element volume). A play() refused for lack of a user gesture is retried on the next tap/key.
- Old `menuMusic` sample (ui_mainmenumusic1.mp3) removed.
- `src/App.tsx`: picks the track from intro stage / menu mode / front-end view / active boss. Battlefield ambience still plays in battle; boss music plays over it.
- `UISnapshot.activeBoss.major` (full boss vs mini-boss); a full boss wins over a mini-boss for the boss bar too.
- `IntroSequence` reports `onStage('story' | 'title')`.
## Why
- Tawan sent the soundtrack and asked for 9th Hope as the main theme.
## Files
- public/assets/music/*.mp3 (6 files, ~29 MB, precached by the service worker for offline play)
- src/game/audio.ts, src/App.tsx, src/game/engine.ts, src/game/types.ts, src/components/IntroSequence.tsx
- docs/ARCHITECTURE.md, docs/STATUS.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors (unreachable synth code)
- Headless Chromium on vite preview: all 6 tracks download after boot, a track starts from a blob URL after the first click, no new console errors.
## Open issues / next steps
- Not listened to by ear here (no audio in the container): volumes 0.38 menus / 0.30 boss are a first guess.
- Neon Elegy is also meant for the story ending / credits once those exist.
