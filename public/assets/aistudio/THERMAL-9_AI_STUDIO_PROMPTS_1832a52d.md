# THERMAL-9 — ชุด Prompt สำหรับ Google AI Studio (Build mode)

**วิธีใช้**
1. (ใน Gemini เดิม) ส่ง **Prompt 0** เพื่อให้มันสรุป handoff ก่อนย้าย → ได้ไฟล์โค้ดเกม + ข้อความ handoff
2. เปิด AI Studio → Build → แนบ 3 อย่าง: โค้ดเกมเดิม, `overwatch_thermal_9_game_design_technical_documentation.md` (v1), `THERMAL-9_SPEC_v2_balance_art.md` (v2)
3. ส่ง Prompt 1 → 4 **ทีละอัน** เล่นเทสต์ให้ผ่านก่อนค่อยส่งอันถัดไป (ถ้ายัดรวมทีเดียว โมเดลจะทำครึ่ง ๆ กลาง ๆ ทุกเรื่อง)
4. ถ้าเฟสไหนพัง ให้ส่ง "Revert the last change to <ไฟล์> and redo only <ข้อ>" แทนการสั่งใหม่ทั้งก้อน

---

## Prompt 0 — Handoff (ส่งใน Gemini Canvas เดิม)

```
I'm moving this project to Google AI Studio Build mode. Prepare a handoff:
1. Output the complete, current, working source of the game as a single file (no omissions, no "..." placeholders).
2. Then write a HANDOFF.md containing: architecture overview (main loop, entity/update systems, render setup, UI panels and how they bind to state),
   every global/state object and what it stores, every magic number currently used for combat/economy/waves (with its location),
   the procedural model builder functions and their part hierarchy, known bugs and unfinished features, and the controls map.
Be exhaustive and literal — the next developer has never seen this code.
```

---

## Prompt 1 — Port + Balance (AI Studio)

```
You are continuing development of OVERWATCH // THERMAL-9. Attached: the current single-file game (from Gemini Canvas), HANDOFF.md,
the v1 design doc, and SPEC v2 (THERMAL-9_SPEC_v2_balance_art.md). SPEC v2 is the source of truth whenever it conflicts with v1 or the existing code.

PHASE 1 of 4 — PORT + BALANCE ONLY. Do not change visuals, models, or lighting yet (that is Phase 2/3).

A. Port to a clean TypeScript project structure:
   - Use a current three.js release via the project's import map (NOT r128). Import addons from 'three/addons/...'.
   - Modules: src/config/balance.ts, src/game/{combat,waves,economy,squad,enemies,supports,airdrop}.ts,
     src/render/ (keep the current rendering code here, unchanged in look), src/ui/ (HUD panels), src/main.ts.
   - Keep every existing feature, hotkey (LMB designator, 1/2/3, Q/E/R, TAB, SPACE, ESC), HUD layout and the Thai labels.
   - Fixed-timestep simulation (e.g. 30 Hz) decoupled from render frame rate; 2x speed = 2 sim steps per tick.

B. Implement SPEC v2 PART B exactly:
   - ALL numbers live in src/config/balance.ts as typed data (weapons, ranks, classes, attachments, enemies, wave formulas,
     supports, economy, doctrines, caps). No combat number may be hard-coded anywhere else.
   - Combat math per §B1: additive percentage points for accuracy, caps, armorFactor with 0.15 floor, crit 2.5x,
     controlled-burst fire rate (burst/pause) and rapid fire only during [R] Fire Discipline.
   - Ranks §B2 (XP curve, 30% shared wave XP, field promotion gate at 50% XP + scaling cost).
   - Classes §B3 incl. off-class penalty, MG no longer proficient with shotguns, perks 3-choice at CPL/SSG/CPT.
   - Weapons §B4 with unlock wave and cost; duplicates purchasable for merging; M2HB is a single bunker emplacement.
   - Mk merge + attachment slots + attachment trade-offs §B5 (Spitter ignores suppressed shooters; PEQ-15 bonus vs designated target).
   - Enemies §B6 incl. Riot frontal armor, Spitter acid debuff, Juggernaut charge, Tyrant summons + armor break.
   - Waves §B7 (count, spawn window, mix, boss cadence, corridor 130 m, spawn at 125 m). Economy + supports §B8.
     Repair only between waves, max 2 per wave, cost 80 + 10*wave. Airdrop weights + doctrine rules §B9.
   - UI: replace the separate ACC / HIT% readouts with ONE "HIT%" = real hit chance vs current target at current range.

C. Add a debug overlay toggled with F3: per soldier effective DPS vs each enemy type, current HIT%, squad DPS vs wave
   required DPS ("pressure ratio"), and a "Run balance self-test" button that computes single-target TTK for the matchups in
   §B10 and prints them next to the target values from the spec (flag any that differ by more than 15%).

When done: list every file you created/changed and anything in the spec you could not implement.
```

---

## Prompt 2 — Camera + Thermal/NVG Rendering + Environment

```
PHASE 2 of 4 — RENDERING. Implement SPEC v2 PART C sections C1–C4. Do not change gameplay numbers or the model geometry yet.

1. Camera (C1): narrow-FOV long-lens drone look (FOV 14–18°, pulled back, 55–65° downward oblique), slow ±3° orbit,
   low-frequency gimbal jitter, WFOV/NFOV digital zoom on Z. Remove strong camera shake; big explosions instead trigger
   an AGC whiteout/bloom-out on the sensor image.

2. Thermal pipeline (C2) for WHOT/BHOT:
   - Every mesh gets a temperature value (0–1) per the table in C2; use a shared thermal ShaderMaterial (uniform temperature,
     small solar-loading term from a fixed sun direction, per-surface procedural noise). Support per-part temperatures on characters.
   - Dynamic temperatures: barrel heat rises per shot and decays exponentially; blood, corpses, mortar craters and footprints cool
     over the times in the table.
   - EffectComposer chain: render at 640×512 → upscale + slight blur (MTF) → AGC (auto level/gain from a downsampled frame every 0.25 s,
     with smooth adaptation) → palette LUT (WHOT / BHOT) → hot-object halo → temporal noise 2–3% + fixed-pattern column noise ~1%
     → light vignette. Every 60–90 s do a 0.2 s NUC freeze with "NUC" shown in the HUD.

3. NVG (C3): real lighting only in this mode — dim moonlight DirectionalLight with PCFSoft shadows (2048), very low ambient,
   drone IR illuminator SpotLight following the camera, pooled short-lived PointLights for muzzle flashes/explosions (max 6).
   Post: luminance → P43 green phosphor ramp (#031a07 → #9dff8a), scintillation noise 5–8%, large-radius bloom halos,
   autogain washout on bright events. AN/PEQ-15 laser beams visible only in this mode.

4. Environment (C4): replace the empty void around the highway with shoulders, drainage ditches, patchy grass fields, instanced
   tree lines, power poles with sagging wires, dead street lights, assorted abandoned civilian cars, burned military wrecks,
   debris, potholes/cracks/oil-stain decals, and a dressed FOB (HESCO, sandbags, concertina wire, parked MRAP with warm engine,
   hot generator, tent). Keep the kill-zone corridor readable and keep every soldier's line of fire clear.
   Corpses and craters persist and cool (cap the count; fade the oldest).

Performance budget: 60 fps at 1080p on a mid-range GPU with 150 enemies. Use InstancedMesh for repeated props.
Add a quality toggle (HIGH / LOW) that disables shadows and halves the internal render target.
```

---

## Prompt 3 — Models + Animation

```
PHASE 3 of 4 — MODELS. Implement SPEC v2 C5 Option A (procedural v2) and the Option B GLB hook. Keep the thermal per-part
temperatures from Phase 2 working on every new part.

Rules:
- No bare BoxGeometry body parts. Use CapsuleGeometry, LatheGeometry, beveled/rounded shapes. Human proportions ≈ 7.5 heads.
- Operators: separate thigh/shin/boot, hips + belt, torso with front/back plate carrier and pouches, backpack, neck, head with
  FAST helmet + NVG mount, upper arm/forearm/hand holding the weapon with both hands. Weapon models per category with
  recognisable silhouettes (stock, receiver, handguard, mag, optic, suppressor if attached).
- Zombies per type as described in C5: hunched posture, tilted head, asymmetric arms, dragging leg; Riot with shield and visor;
  Spitter with swollen glowing acid sac; Juggernaut layered armor with glowing vents (weak point); Tyrant 3–4x human height with
  glowing core (weak point).
- Animation: walk cycles with weight shift and hip sway, zombie limp/twitch variation (randomised phase and speed per instance),
  operator idle breathing + aim sway, recoil, reload (crouch + mag drop), hit flinch, death fall (ragdoll-like, procedural).
- Performance: ordinary zombies via InstancedMesh per body part (or merged geometry) with per-instance animation via
  instance matrices; target 150 on screen at 60 fps.

GLB hook (Option B): src/render/models/registry.ts — for each unit type, try loading /models/<type>.glb with GLTFLoader,
clone with SkeletonUtils.clone, drive with AnimationMixer using clips named Idle/Walk/Run/Attack/Death/Fire/Reload when present,
apply the thermal material per mesh by name (Head, Hands, Body, Gear, Weapon). If the file is missing or fails, silently use the
procedural model. Document the expected GLB naming in a README section.
```

---

## Prompt 4 — Nano Banana Graphics

```
PHASE 4 of 4 — GENERATED 2D ART. Implement SPEC v2 PART D exactly.

- src/services/imageGen.ts using @google/genai: ai.models.generateContent with model IMAGE_MODEL (constant, default
  'gemini-3.1-flash-image'; alternatives 'gemini-3-pro-image' and 'gemini-3.1-flash-lite-image'),
  config responseModalities ['IMAGE'], read the image from the inlineData part. Request the smallest available output size.
- Downscale with canvas to JPEG (portrait 256×256, weapon 512×256). Cache in IndexedDB keyed by hash(model + prompt).
- Single-flight queue (1 concurrent request), 30 s timeout; on any error or refusal fall back immediately to a procedural
  SVG silhouette. The game must never block or wait on image generation.
- ASSET_MODE 'static' | 'live' (default 'static'). Static loads /assets/*.jpg + manifest.json.
- Asset Forge page at ?forge=1: generates all static assets (24 portrait pool, 15 weapon cards, 6 enemy/boss intel cards,
  ~12 airdrop/doctrine cards) from the D3 templates, shows a grid with per-image regenerate, and exports a zip with manifest.json.
- Live mode: generate a portrait on recruit; on promotion to CPL and LT run an image EDIT (send the current portrait + the D3
  promotion prompt) so the face stays the same person.
- Always generate grayscale; in the UI tint per optic mode (WHOT amber/white, BHOT inverted, NVG green) with CSS filter/canvas,
  plus scanline + grain overlay so the art matches the HUD.
- Where they appear: Squad Roster cards (small portrait), Unit & Promotion panel (large portrait), Armory & Gunsmith (weapon card),
  airdrop choice cards, boss intro banner.
- Show a small cost counter in Asset Forge (images generated this session).
```
