# OVERWATCH // THERMAL-9 — Full v2 Architecture, Balance & FLIR/NVG Upgrade

Port the existing **OVERWATCH // THERMAL-9** 3D drone defense prototype into a clean, modular React + TypeScript + modern Three.js application, applying the complete SPEC v2 combat rebalance, authentic FLIR/NVG drone camera and post-processing pipeline, detailed 130 m highway environment, procedural v2 articulated models (with GLB hook), and optic-tinted procedural SVG dossier artwork in one cohesive build.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The decisions below reflect your Phase 1 answers and govern the entire implementation. Review before proceeding.

- **Confirmed Decision 1 — Full Single-Pass Delivery**: All 4 phases (TypeScript port & SPEC v2 balance, FLIR/NVG optics & 130 m environment, procedural v2 articulated models & GLB hook, and 2D tactical artwork) will be implemented together in one pass.
- **Confirmed Decision 2 — Zero-API Procedural Tactical SVG Art**: All 2D dossier portraits (with progressive battle-hardened detail upon CPL/LT promotion), 15 weapon side-profile cards, enemy/boss intel cards, and airdrop doctrine emblems will be generated procedurally as crisp grayscale tactical SVGs tinted to the active sensor mode (WHOT / BHOT / NVG) with zero Gemini Image API calls.
- **Confirmed Decision 3 — High-Fidelity Optics Default with `LOW` Toggle**: The game launches in `HIGH` fidelity (640×512 thermal render target, AGC whiteout, MTF blur, thermal halos, noise, NUC calibration freeze, NVG shadows & P43 phosphor bloom) with an instant `HIGH / LOW` quality switch in the top C2 bar and automatic software-WebGL protection.

---

## 1. Overview & Core Concept

- **What It Does**: A 3D overhead MQ-9 drone Command-and-Control (C2) zombie base defense game blending tactical XCOM squad progression, roguelike boss airdrops, realistic firearm ballistics/attachments, and authentic thermal/night-vision sensor simulation along a 130-meter fortified highway kill-zone.
- **Target Audience**: Players who enjoy tactical MilSim tower defense, squad weapon-class synergy, realistic gunsmithing trade-offs, and authentic FLIR/NVG drone imagery.
- **Key Value**: Transforms the prototype into a mathematically balanced, visually authentic drone footage simulation where weapon selection, class specialization, suppressor/IR-laser synergies, and fire discipline genuinely determine survival through waves 1–20+.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Mission Briefing → Prep Phase**: Opens into the 5-zone C2 tactical interface with an interactive Mission Briefing modal (or straight into Prep to inspect the 3 starting PVT operators armed with M4A1, MP5A5, and Glock 19).
2. **Active Drone Overwatch Combat**: Deploy waves into the 130 m highway corridor. Hold left-click anywhere in the kill-zone to paint targets with the IR Designator (`+5pp HIT%`, or `+12pp` with AN/PEQ-15, whose laser beams appear exclusively in NVG mode). Toggle sensors (`1` WHOT, `2` BHOT, `3` NVG), zoom (`Z` WFOV/NFOV), speed (`Space` 1x/2x), and call fire support (`Q` 60mm Mortar salvo with 2.5 s flight time, `E` A-10 30mm strafe with 3 s delay, `R` Fire Discipline rapid fire).
3. **XCOM Promotion & Specialization**: Operators earn full kill XP plus 30% shared wave XP. At LV.2 (`PFC`), players permanently specialize each soldier into Rifleman, Marksman, Machine Gunner, or Breacher. At `CPL`, `SSG`, and `CPT`, players choose 1 of 3 soldier perks. Paid Field Promotion is gated at ≥50% progress toward the next rank.
4. **C2 Armory & Gunsmith (`TAB`)**: Purchase wave-unlocked firearms and duplicates to merge `Mk.I → Mk.II → Mk.III`, mount `PARTS`-purchased attachments with real trade-offs (1/2/3 slots by Mk), recruit up to 6 operators, deploy the center-bunker `M2HB .50` emplacement (MG SGT+), and repair the FOB between waves (max 2 repairs/wave).
5. **Boss Airdrop & Balance Inspector (`F3`)**: Defeating Wave 5+ Juggernauts and Wave 10+ Omega Siege Tyrants triggers a weighted 3-choice airdrop (Prototype/Tier-1 gear including XM157 Fire Control, Combat Doctrines, or high-tier Attachments). Pressing `F3` opens a live Balance & TTK Telemetry overlay with a one-click SPEC v2 §B10 self-test runner.

### Visual Identity & Theme
- **Aesthetic Direction**: Strict Military C2 / ATAK Tactical Display paired with authentic uncooled FLIR & Gen-3 NVG drone optics. Every UI element uses sharp `0px` corners (`border-radius: 0px`), hairline borders, and zero ornamental pill chips or distracting animated pulse dots.
- **Color Palette & Mood**:
  - *WHOT / BHOT C2 Shell*: Deep slate void (`#090b0a`), structural panels (`#0e1210`), elevated cards (`#131815` / `#19201c`), crisp monochrome ink (`#d8deda`), muted telemetry (`#849189`), concentrated tactical amber (`#c99a45`) for primary actions/selection, and crimson (`#b84444`) strictly for critical alerts and penalties.
  - *NVG Mode*: Phosphor dark green shell (`#040905`–`#102114`) with P43 phosphor ramp (`#031a07` → `#9dff8a`) in the 3D sensor viewport.
- **Typography & Hierarchy**: `Bai Jamjuree` for Thai tactical labels and briefings, paired with `JetBrains Mono` (`tabular-nums`) for all coordinates, HIT%, RPM, damage, salvage, and wave telemetry.
- **Layout Architecture**: The signature 5-zone non-overlapping CSS Grid (`Top C2 Telemetry Bar`, `Left Squad Roster`, `Center 3D Drone Viewport`, `Right Unit & Promotion Inspector`, `Bottom Tactical Command Deck`) with Thai/English callouts preserved cleanly, plus a single unified `HIT%` stat replacing the confusing dual ACC/HIT display.
- **Interactive Feedback & Motion**: Smooth gimbal camera drift, explosive AGC sensor whiteout/bloom-out recovery (replacing unrealistic drone camera shake), periodic 0.2 s `NUC` thermal calibration freeze with HUD indicator, barrel heat glowing brighter over sustained bursts, and cooling blood/corpse/crater thermal signatures.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Centralized Single-Source Balance Configuration**
  - *Chosen Approach*: All SPEC v2 Part B combat formulas, weapon tables, rank curves, attachment trade-offs, enemy stats, wave equations, economy rules, and §B10 TTK reference benchmarks live in one typed configuration module consumed by both the fixed-timestep 30 Hz simulation and the `F3` balance self-test.
  - *Why*: Eliminates magic numbers, prevents accuracy stacking bugs (strictly additive percentage points clamped to `5–95%`), and lets you verify TTK and wave pressure ratios directly inside the app.
  - *Alternatives Considered*: Keeping formulas inline in combat/UI code — rejected because it caused the v1 stat drift and multiplicative overflow.

- **Decision 2 — Dedicated Thermal & NVG Rendering Pipeline with Quality Guard**
  - *Chosen Approach*: Use modern Three.js `EffectComposer` with a custom thermal `ShaderMaterial` (per-part temperatures, solar loading, surface noise, dynamic barrel heat and cooling decals) rendered at `640×512` into an MTF blur → adaptive AGC → WHOT/BHOT LUT → hot halo → temporal/column noise → vignette chain. In NVG mode, switch cleanly to real moonlight `DirectionalLight` (2048 PCFSoft shadows), drone IR `SpotLight`, pooled muzzle `PointLight`s (≤6), and a P43 phosphor bloom/scintillation pass.
  - *Why*: Authentic FLIR realism at high drone altitude comes primarily from narrow telephoto FOV (16° WFOV / 9° NFOV), heat contrast (warm living operators vs. cooler zombies and glowing weak points), and sensor artifacts rather than high-poly PBR textures.
  - *Alternatives Considered*: Simple CSS color filters over a lit scene — rejected because it cannot render hot gun barrels, cold plate carriers, glowing Spitter sacs, or AGC explosion whiteouts.

- **Decision 3 — Procedural v2 Articulated Models + Instanced Horde + Silent GLB Hook**
  - *Chosen Approach*: Replace all bare box limbs/torsos with 7.5-head proportioned articulated figures built from `CapsuleGeometry`, `LatheGeometry`, and beveled parts. Render ordinary zombies (Shamblers, Runners, Riot, Spitters) using synchronized per-part `InstancedMesh` batches with per-instance limb animation to maintain 60 fps at 150 enemies, while Bosses and Operators use rich articulated rigs with recoil, crouch-reload, and weapon silhouettes. Include a GLB model registry (`GLTFLoader` + `SkeletonUtils` + `AnimationMixer`) that automatically upgrades any unit if a matching `.glb` file is placed in the public models folder, silently falling back to procedural v2.
  - *Why*: Delivers smooth 60 fps horde combat immediately with zero 404 errors while remaining 100% ready for Mixamo/custom GLB drop-ins.

- **Decision 4 — Procedural Grayscale Tactical SVG Art Engine**
  - *Chosen Approach*: Generate deterministic grayscale SVG portraits (layered helmet/headset/facial traits + progressive scars/grime/scuffs at CPL and LT), side-profile silhouettes for all 15 weapons, enemy/boss intel silhouettes, and doctrine emblems, styled with optic-aware CSS tinting and scanline/grain overlays.
  - *Why*: Matches your preference for zero API calls, instant zero-latency rendering, and cohesive C2 dossier aesthetics across WHOT, BHOT, and NVG modes.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram
```
┌────────────────────────────────────────────────────────────────────────────┐
│                         REACT C2 APPLICATION SHELL                         │
│  ┌──────────────┐  ┌──────────────────────────┐  ┌──────────────────────┐  │
│  │ Left Roster  │  │  Top C2 Telemetry Bar    │  │ Right Unit Inspector │  │
│  │ (SVG Dossier │  │  (Optics, Z, Speed, QLT) │  │ (HIT%, XCOM Promo)   │  │
│  │  + Ammo Bar) │  ├──────────────────────────┤  └──────────────────────┘  │
│  └──────────────┘  │   Center 3D Viewport     │  ┌──────────────────────┐  │
│                    │   (Isolated WebGL Ref +  │  │ Modals & Overlays    │  │
│                    │    HUD Reticle / NUC /   │  │ • Armory & Gunsmith  │  │
│                    │    Boss Bar / Radio)     │  │ • XCOM Promo / Perks │  │
│                    ├──────────────────────────┤  │ • Boss Airdrop Draft │  │
│                    │  Bottom Command Deck     │  │ • Briefing / GameOver│  │
│                    │  (Q/E/R, TAB, Repair, ▶) │  │ • F3 Balance Debug   │  │
│                    └──────────────────────────┘  └──────────────────────┘  │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ Subscriptions / Commands (Zero Canvas Teardown)
┌────────────────────────────────────▼───────────────────────────────────────┐
│                    FIXED-TIMESTEP GAME ENGINE (30 Hz)                      │
│  ┌────────────────────┐    ┌────────────────────────────────────────────┐  │
│  │ Balance Config     │───▶│ Core Systems:                              │  │
│  │ • Weapons (15)     │    │ • Combat & Controlled Burst Ballistics     │  │
│  │ • Ranks & Classes  │    │ • Squad XP, Perks & M2HB Emplacement       │  │
│  │ • Attachments (6)  │    │ • Enemy AI (Riot/Spitter/Jugg/Tyrant)      │  │
│  │ • Enemies & Waves  │    │ • 130m Wave Spawner & Economy / Repair Cap │  │
│  │ • §B10 TTK Targets │    │ • Supports (Mortar/A-10/Discipline/IR)     │  │
│  └────────────────────┘    │ • Weighted Airdrop & Doctrine Engine       │  │
│                            └─────────────────────┬──────────────────────┘  │
└──────────────────────────────────────────────────┼─────────────────────────┘
                                                   │ Snapshot & Thermal Events
┌──────────────────────────────────────────────────▼─────────────────────────┐
│             THREE.JS RENDERING & PROCEDURAL AUDIO SUBSYSTEM                │
│  ┌──────────────────────────┐  ┌────────────────────────────────────────┐  │
│  │ Scene & Model Pipeline   │  │ Dual-Mode Sensor Post-Processing       │  │
│  │ • 16°/9° Drone Camera    │  │ • WHOT/BHOT: 640×512 RT → MTF Blur →   │  │
│  │ • 130m Highway & FOB     │  │   Adaptive AGC → LUT → Halo → Noise →  │  │
│  │ • Instanced Zombie Horde │  │   Vignette + Periodic 0.2s NUC Freeze  │  │
│  │ • Procedural v2 Soldiers │  │ • NVG: Moonlight + 2048 Shadows + IR   │  │
│  │ • Silent GLB Registry    │  │   Spot + Muzzle Pool → P43 Bloom/Noise │  │
│  │ • Cooling Decals/Corpses │  │ • Software-WebGL & LOW Quality Guard   │  │
│  └──────────────────────────┘  └────────────────────────────────────────┘  │
│  ┌──────────────────────────┐  ┌────────────────────────────────────────┐  │
│  │ Procedural Web Audio API │  │ Procedural Grayscale SVG Dossier Engine│  │
│  │ (Caliber/Suppressor/A10) │  │ (Portraits, Weapons, Intel, Doctrines) │  │
│  └──────────────────────────┘  └────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State
- **Simulation State**: Authoritative mutable engine state stepped at fixed `1/30s` intervals (1 step at `1x`, 2 steps at `2x`), containing `wave`, `phase`, `scrap`, `parts`, `baseHp/baseMaxHp`, `repairsThisWave`, `optic` (`whot | bhot | nvg`), `fovMode` (`WFOV | NFOV`), `quality` (`HIGH | LOW`), active `doctrines` (max 5), `operators` (up to 6, each with rank, XP, class, up to 3 perks, weapon instance, barrel heat, burst state, acid debuff timer, emplacement flag), `inventory` (weapons with `mk` 1–3 and 1–3 mounted `attachments`), active `enemies` (with armor, charge/summon/spit timers, vulnerability debuff), `projectiles`, delayed `strikes`, and persistent cooling `thermalDecals` (blood, footprints, craters, corpses).
- **UI Synchronization**: Throttled immutable UI snapshots pushed from the engine to React (~10–15 Hz during combat, immediate on user actions) so React re-renders HUD/modals cleanly while the WebGL canvas remains completely isolated in a persistent `useRef` container.

### Interactive Component & State Mapping
- **3D Viewport Pointer & Keyboard**: Left-click hold activates IR Designator (`laserActive`, updates MGRS coordinates & ground reticle); click while Mortar/A-10 is armed dispatches delayed strike; keys `1/2/3` switch sensor modes and shader pipelines; `Z` toggles WFOV/NFOV zoom; `Q/E/R` arm/trigger supports; `Space` toggles `1x/2x`; `TAB` toggles Armory; `F3` toggles Balance Debug overlay; `ESC` closes active modals.
- **Squad Roster & Unit Inspector**: Selecting an operator highlights their ground selection ring & effective range arc, displays their single real-time `HIT%` against their current target/distance, lets the player set target priority (`CLOSEST / STRONGEST / FASTEST`), and triggers Field Promotion (opening the XCOM Class Specialization or 3-Choice Perk modal when eligible).
- **Armory & Gunsmith Modal**: Supports category filtering, purchasing wave-unlocked firearms (including duplicates for `Mk.I → Mk.II → Mk.III` merging), mounting/swapping `PARTS` attachments with slot validation and trade-off preview, equipping/unequipping operators (enforcing M2HB center-bunker MG SGT+ rules), recruiting PVT slots, upgrading HESCO fortifications, and capped between-wave FOB repairs.
- **Boss Airdrop & F3 Balance Self-Test**: Boss kills pause simulation and present 3 weighted reward cards; clicking claims and resumes. The `F3` overlay dynamically computes per-operator DPS against every enemy archetype, current wave pressure ratio, and executes a headless analytical TTK check comparing all §B10 matchups against SPEC v2 targets (highlighting any >15% variance).
