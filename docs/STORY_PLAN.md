# STORY PLAN: putting the THERMAL story into the game

Story design (Thai, the source of truth for plot): https://claude.ai/artifact/1eLy963sfTzGMVFMw6xTru
Follow AGENTS.md for every task (own branch `<agent>/<topic>`, PR only, devlog, docs, `bun run lint` + `bun run build`).

สรุป (Thai): แบ่งงานใส่เนื้อเรื่องเข้าเกม 8 งาน (+ งาน V1 ปรับหน้าแผนที่ให้เป็นโทน thermal แบบ PSX dither) งานเขียนโค้ดหนักๆ ให้ Antigravity (Gemini) ทำ 6 งาน ส่วน Claude เขียนบทพูดภาษาไทยทั้งหมด 1 งาน และรีวิว 1 งาน ทำตามลำดับในตาราง งาน S1 ต้องเสร็จก่อน งานอื่นถึงจะทำคู่กันได้

## Order and owners

| # | Task | Owner | Needs | Size |
|---|---|---|---|---|
| S1 | Story data model + trigger engine | Antigravity | — | M |
| S2 | All Thai scripts (dialogue, intel files, endings) | Claude | S1 schema | M (writing) |
| S3 | Cutscene / dialogue UI | Antigravity | S1 | M |
| S4 | Campaign triggers + Intel archive room | Antigravity | S1, S3 | M |
| S5 | Mission 0 (tutorial level) | Antigravity | S1, S3 | L |
| S6 | Boss story: nest-boss tags + Hive final boss phases | Antigravity | S1 | L |
| S7 | Ending: podium choice + epilogue + credits | Antigravity | S3, S4 | M |
| S8 | Story-fit review of S3–S7 PRs | Claude | each PR | S |
| V1 | Campaign map look: in-game thermal tone + raw PSX dither | Antigravity | — (independent) | M |

Antigravity can start S3–S7 with placeholder lines; S2 drops the real text into the same data file later.

## Fixed story facts (do not change without Tawan)

- Hero Thana (callsign THERMAL), ex-colonel, soldier only. Wife Dao. Unborn child "Nam" = Hive core.
- Handler Dir. Pakorn (state, lies at every rank-up). Leaker Dr. Pim (callsign SOURCE, speaks in intel files).
- Sergeant Sak: Thana's ex-soldier, now a cop at the Mission 0 intersection, becomes the first squad member (permadeath applies).
- After Mission 0 Thana is the commander: he talks over the radio and is never a squad member who can be deployed, promoted or killed (Tawan, 2026-12-22).
- 23 miscarried fetuses from project "ต้นน้ำ" (Headwater). Nest bosses = siblings tagged ต้นน้ำ-01..23; Nam = ต้นน้ำ-17.
- All real-world names are fictional: river "แม่น้ำกาง", agency "ศบฟ.", unnamed PM. Credits carry a fiction disclaimer.
- Why guns are scarce (2026-12-27): ศบฟ. orders every gun in the city into a central store. Told in day scenes `depot_1_order`
  (day 2), `depot_2_driver` (day 6, CPT: the supply truck sells what fell off the books) and `depot_3_ledger` (day 9, MAJ: the store is full and stamped "งดจ่ายหน่วยธนา").
- Sak's house is in the market district: his wife and child got on a boat on day one and left his revolver behind (`home_ask`, `home_after`, and `_alone` versions when Sak is dead). Trigger `{kind:'home'}` in `prepScene`.
- Each district gun has a conversation before and after its mission (`gun_<id>_ask`, `gun_<id>_after`, `_alone` when Sak is dead; trigger `{kind:'gun'}`). They hint at who armed whom and when, never at what intel or a promotion reveals.
- SPEAR is bait: ศบฟ. hands it over at LTC (`spear_gift`, after `rank_4_ltc`) so that Thana carries the beacon to the core.
- At most one conversation a break: `CampaignState.talkDay` keeps small talk for the next one.
- Music: intro/ending = Neon Elegy (`elegy`), boss = existing boss tracks (`SoundEngine.playMusic`).

## Briefs for Antigravity

### S1 · Story data model + trigger engine
- New `src/game/story.ts` (pure data + rules, no React).
- Types: `StoryScene { id; trigger: StoryTrigger; bg?: string /* image or video in public/story/ */; music?: MusicKey; lines: { speaker: 'thana'|'dao'|'pakorn'|'pim'|'sak'|'nam'|'news'|'narrator'; th: string }[]; choices?: { id; th }[] }`.
- `StoryTrigger` = `{ kind: 'mission0', beat: string } | { kind: 'rank', index: number } | { kind: 'intel', count: number } | { kind: 'firstCapture', archetype: Archetype } | { kind: 'hive', phase: 'pre'|'recon'|'boss'|'end' }`.
- Scenes live in `src/game/storyScript.ts` (S2 fills it; start with 1–2 placeholder lines per scene id listed in the story doc).
- Seen flags persist inside the campaign save (`CampaignState.storySeen: string[]`, migrate old saves to `[]`); also `intelFound: number`.
- API: `pendingScenes(): StoryScene[]`, `markSeen(id)`, `scenesFor(trigger)`.
- Done when: unit-style check script `scripts/check-story.ts` (run with `npx tsx`) verifies every trigger in the doc has a scene and no id repeats.

### S3 · Cutscene / dialogue UI
- New `src/components/StoryScene.tsx`: full-screen letterbox, background still/video, speaker name + portrait (reuse `public/assets/operators` style), Thai text with typewriter, tap/Space = next, hold/Esc = skip scene, choice buttons when `choices` exist.
- Pauses the engine like other modals (`engine.setPausedByModal`) and plays the scene's music.
- Matches the existing minimal big-type UI (see FrontEnd / IntroSequence). Works on phone portrait + landscape.
- Done when: a dev hook `?story=<sceneId>` previews any scene.

### S4 · Campaign triggers + Intel archive
- Hook points in `src/game/campaign.ts`: `settleRanks()` (rank-up → `rank` scenes), `recordMission()` for `intel` success (→ `intelFound++`, `intel` scenes), capture success in the report builder (→ `firstCapture` per archetype).
- Show pending scenes in the FOB base hub before the player can deploy (not mid-combat).
- New base-hub room "Intel / ห้องข่าวกรอง": list of found files, replay any seen scene.
- Done when: `npx tsx scripts/check-campaign.ts` still passes and a full headless play-through fires each rank scene once.

### S5 · Mission 0 (tutorial)
- Plays once at the start of a new campaign slot (skippable when another slot has finished it). Fixed, hand-made map (not seeded): hospital car park → riverside road → police-car intersection.
- Beats and teaching order are in the story doc section "Mission 0". Reuse: Rescue escort follow logic for Dao, existing wave spawner with fixed counts for the 3 waves, FOB sandbag placement, thermal toggle.
- Wave 2 must kill one scripted cop; wave 3 has one mini-boss. Heli extraction = timed trigger zone, then `hive.pre`-style cutscene (S3) with the Hive taking Dao and the crash, then the base hub.
- No permadeath in Mission 0. Sak joins the roster afterwards.
- Done when: completable start-to-end in headless sim and on phone.

### S6 · Boss story
- Nest bosses show tag "ต้นน้ำ-NN" (unique per district, never 17) on the boss bar.
- Hive final boss: 3 phases from the doc (rage / weeping: Dao HP bar, hitting the core hurts her, shoot tendrils instead / silent: scripted Dao help opens a weak point). Losing Dao = mission fail.
- Phase changes trigger `hive.boss` scenes (short, 1–3 lines, no full stop of play if possible).

### S7 · Ending
- After the Hive: `hive.end` scenes, then podium choice ("ยิ้มรับเหรียญ" / "พูดความจริง"); truth outcome depends on `intelFound` (all files vs not). Epilogue scenes, the "ต้นน้ำ-24" post-credit shot, credits with the fiction disclaimer, Neon Elegy.
- Endless unlocks after this (already the rule).

### V1 · Campaign map look (Tawan, 2026-12-18)
- Tawan: the campaign map is too crisp; it should look like the main game's thermal picture, and from now on the look goes toward raw PSX dither.
- Where: `src/components/CityMap3D.tsx` (three.js city tacmap) + its 2D overlays; reuse the in-game thermal colour grading from `src/render/` (follow the current optic: WHOT / BHOT / NVG tint) so the map and battle read as the same camera.
- PSX pass as a post-process on the map renderer: render to a low-res target (about 360–480 px tall), upscale with nearest filtering, 4×4 Bayer ordered dither, colour quantised to a small thermal palette, slight vertex snapping and affine-looking texture wobble only if cheap, plus the existing scanline/noise feel of the FLIR HUD.
- Keep labels, routes and selection readable: draw UI text and route lines after the dither pass (crisp), only the city/world goes through it.
- Make it one reusable pass (e.g. `src/render/psxDither.ts`) so the same look can later go on the battle view and menus.
- Done when: before/after screenshots at 1440×900 and phone portrait in the PR, no FPS drop worse than 10% on the map.

## Claude tasks

- **S2**: write every scene's Thai lines into `src/game/storyScript.ts` against the S1 schema, plus image prompts (Nano Banana 3) for each `bg` in `/mnt/project-files/intro/story-prompts.md`.
- **S8**: read each Antigravity PR for story fit only (names, reveal order, tone), comment once per PR.

## Art Tawan makes

Stills for each cutscene background (prompts from S2), Dao / Pakorn / Pim / Sak portraits, Hive boss concept.

## Evidence

- Evidence (papers and photos that come with a scene) lives in `src/game/evidence.ts`, apart from the dialogue. Photo prompts: `docs/EVIDENCE_ART_PROMPTS.md`; add pictures with `scripts/add-evidence-art.py`. Check: `npx tsx scripts/check-evidence.ts`.
- Government papers (`official` in evidence.ts) carry the seal `public/assets/emblem/state-seal.svg`, drawn for this game. Never use the Garuda or a near copy (Garuda Emblem Act B.E. 2534). Typed papers use Trirong (OFL); Angsana New may not ship in a game.
