# THERMAL-9 — MODELING GUIDE (read before touching any 3D asset)

Units: 1 unit = 1 metre. Y up. Characters face +Z, origin at the centre between the feet on the ground.
Every asset must match the blueprint dimensions below within ±10%. Assert this in code (log bounding box on build).

---

## 1. Workflow rules (mandatory)

1. **Work on ONE asset per request.** Never rebuild several assets in one pass.
2. **Model Lab page `?lab=1`** shows the asset being edited, isolated, in 4 views side by side:
   (a) drone view at the in-game camera distance and FOV, (b) 3/4 view close-up, (c) exact side orthographic, (d) exact top orthographic.
   Plus: a 1.8 m reference figure (plain capsule), a 1 m grid, a bounding-box readout (W×H×D in metres) compared to the blueprint,
   a toggle between the thermal shader and a plain grey Lambert material, and a turntable toggle.
3. You cannot see the render. The user will screenshot the Model Lab and send it back with feedback. Treat that screenshot as
   ground truth and fix exactly what it shows.
4. When the user attaches a reference photo, match its **silhouette and proportions** first, details second.
5. Silhouette > detail. At the game camera an operator is ~30 px tall: proportions, posture and animation are what read.

## 2. Construction techniques (use these, not stacked boxes)

| Use | Technique |
|---|---|
| Cars, trucks, barriers, shields, gun bodies | **Side-profile extrusion**: draw the exact side silhouette as a `THREE.Shape` (from the blueprint points), `ExtrudeGeometry` to the width with `bevelEnabled`, bevel 0.03–0.08. Then add a narrower cabin/greenhouse extrusion. |
| Wheels, helmets, heads, torsos, poles, barrels | `LatheGeometry` from a profile point list, or `CapsuleGeometry` / `CylinderGeometry` with enough segments |
| Zombies, trees, rocks, sandbags | Base primitive + **vertex noise displacement** (simplex, low freq) for organic irregularity; no perfect spheres |
| Many identical props | `InstancedMesh`; per-instance random scale ±8%, rotation, and temperature |
| Detail parts | Merge rigid sub-parts with `BufferGeometryUtils.mergeGeometries`; store temperature per vertex (a `temp` attribute) instead of many materials |
| Grounding | Every object gets a soft contact patch on the ground (thermal: slightly cooler patch under parked vehicles = "thermal shadow"); no floating objects |

**Forbidden:** bare unbevelled `BoxGeometry` for anything organic or vehicle bodies · perfect-black flat discs as decals (oil stains/potholes must be irregular soft-alpha shapes with only a small temperature difference) · uniform colour/temperature over a whole object.

## 3. Blueprints

### 3.1 Operator (base human, 1.80 m)
| Part | Shape | Size (m) | Position (centre, y) |
|---|---|---|---|
| Boot ×2 | rounded box | 0.11 W × 0.10 H × 0.28 D | y 0.05, x ±0.11, z +0.04 |
| Shin ×2 | capsule | r 0.055, len 0.40 | y 0.10 → 0.50 |
| Knee pad ×2 | rounded box | 0.09 × 0.10 × 0.04 | y 0.50, front |
| Thigh ×2 | capsule, tapering | r 0.075 → 0.062, len 0.42 | y 0.50 → 0.92 |
| Pelvis | lathe | 0.34 W × 0.18 H × 0.22 D | y 0.95 |
| Belt + 2 pouches | torus-ish band + boxes | band r 0.17 | y 1.00 |
| Torso | lathe (wider at chest) | 0.36 W × 0.50 H × 0.24 D | y 1.02 → 1.50 |
| Plate carrier front / back | extruded rounded plate | 0.30 × 0.36 × 0.05 | chest front z +0.13 / back z −0.13 |
| Mag pouches ×3 | rounded box | 0.07 × 0.12 × 0.05 | on front plate, lower half |
| Assault pack | rounded box, noise | 0.30 × 0.40 × 0.16 | back, y 1.25 |
| Neck | cylinder | r 0.06, len 0.08 | y 1.52 → 1.60 |
| Head | sphere scaled (0.9, 1.1, 1.0) | r 0.105 | y 1.70 |
| Helmet (FAST) | lathe, cut high at ears | r 0.125 | y 1.74, + side rails, NVG shroud front |
| Shoulder joints | — | x ±0.21 | y 1.45 |
| Upper arm / forearm / hand | capsules | r 0.05 len 0.30 / r 0.045 len 0.27 / 0.08 | arms bent to hold weapon at y ≈ 1.35 |

Rifle hold: stock in right shoulder pocket, left hand on handguard, muzzle forward-down 5°.
Temperatures: face/hands 0.95, neck 0.9, legs 0.7, torso under plates 0.5, plates/helmet/pack 0.4, boots 0.35.

### 3.2 Weapons (overall length, side-profile extrusion, width 0.05–0.07)
G19 0.19 · M9A4 0.22 · MP5A5 0.70 · Vector 0.62 · M4A1 0.84 · AK-74M 0.94 · HK416 0.90 · MCX Spear 0.98 · M870 0.95 · Benelli M4 1.01 · SR-25 1.03 · M82A1 1.45 · M249 Para 0.89 · PKM 1.19 · M2HB 1.65 (on tripod, height 0.55).
Each profile must show: stock, grip, receiver, magazine (correct angle: AK curved, M249 box), handguard, barrel, optic if attached.

### 3.3 Infected (deltas from the operator skeleton)
| Type | Changes |
|---|---|
| Shambler | no gear; spine pitched forward 20°, head rolled 15–25° (random), one shoulder 0.06 lower, arms hang forward, one leg drags; torn clothing = noisy displaced shell; temp 0.5 (cooler than operators) |
| Feral Runner | 0.92 scale thinner limbs, spine pitched 35°, arms back while running, long stride |
| SWAT Riot | operator-like armour + full-face helmet visor; ballistic shield 0.55 W × 0.95 H × 0.04 (extruded, viewport slot) held front-left |
| Bio-Spitter | belly sphere r 0.25 at y 1.05 front (noise displaced); acid sac r 0.15 on upper back/neck, temp 0.95, pulsing |
| Juggernaut | 1.4× scale, bomb-suit bulk, layered plates, two shoulder vents (temp 1.0, weak point) |
| Omega Tyrant | 6.0 m tall, gorilla proportions (arms reach the ground), knuckle walk, exposed chest core r 0.6 (temp 1.0) |

### 3.4 Vehicles (side profile points are mandatory)
| Vehicle | L × W × H | Wheel r / wheelbase | Notes |
|---|---|---|---|
| Sedan | 4.70 × 1.82 × 1.45 | 0.32 / 2.80 | body sill line 0.65 H; greenhouse starts 1.4 from front, ends 1.0 from rear; roof 1.25 W |
| Pickup | 5.30 × 1.90 × 1.80 | 0.38 / 3.20 | open bed 1.6 long |
| Humvee | 4.60 × 2.20 × 1.80 | 0.45 / 3.30 | flat hood, boxy cab, wide stance |
| MRAP (M-ATV) | 6.20 × 2.50 × 2.70 | 0.55 / 3.80 | V-hull underside, armoured glass slits |
| Burned wreck variant | same | rims only, no tyres | no glass, roof slightly sagged, darker, temp 0.18 |
Engine temp: abandoned 0.2, MRAP at FOB 0.6 at hood, wheels/tyres 0.3.

### 3.5 Props
Jersey barrier 3.0 L × 0.81 H, base 0.61 W, top 0.15 W (true F-shape profile) · HESCO MIL1 1.06 × 1.06 × 1.37 (wire mesh look + fill) · Sandbag 0.60 × 0.35 × 0.12 (noise displaced) · Concertina wire coil Ø 0.9 · Power pole 10 m, r 0.14, crossarm 2.4 m, sagging catenary wires · Street light 9 m · Tree: trunk r 0.15–0.3, crown = 3–6 displaced icospheres, height 6–14 m.

## 4. Option B — GLB assets (preferred when available)
Load `/models/<type>.glb` with GLTFLoader + SkeletonUtils.clone + AnimationMixer; map thermal temperature by mesh name
(Head, Hands, Body, Gear, Weapon, Engine, Wheels). Fall back to the procedural build if the file is missing.
