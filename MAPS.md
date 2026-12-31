# THERMAL-9 — procedural fortifications & map layouts

Fortification props are generated in code (no model files):
`src/render/procedural/fortifications.ts`

| kind | what | size |
|---|---|---|
| `hesco` | wire-mesh gabion filled with sand (bulging faces, mounded top); drawn with the Blender model of `tools/fob` once loaded, like the sandbag | 1.06 × 1.37 × 1.06 m |
| `jersey` | F-shape concrete barrier with forklift slots | 3.0 × 0.81 m |
| `tyre` | truck tyre with tread blocks, stackable | Ø 0.98 m |
| `sandbag` | filled bag, pinched ends, settled bottom | 0.62 × 0.15 × 0.36 m |

Each kind has 3 seeded variants; all pieces are GPU-instanced and get thermal + NVG materials.

## Adding a map

A map is a seed plus a list of features in `src/render/procedural/maps.ts`:

```ts
export const MAP_BRIDGE: MapLayout = {
  id: 'bridge', name: 'OBJ BRIDGE', seed: 1234,
  features: [
    { kind: 'hescoWall', from: [-14, 0], to: [14, 0], layers: 1, topSandbags: true },
    { kind: 'barrierLine', from: [-14, -2], to: [-14, -120], disorder: 0.4 },
    { kind: 'outpost', at: [-20, 5], yaw: 0.2 },
    { kind: 'tyreStacks', at: [8, 10], count: 3, maxHeight: 4 },
    { kind: 'sandbagPile', at: [5, 12], size: 4 },
    { kind: 'sandbagWall', from: [-4, 5], to: [4, 5], courses: 3 },
    { kind: 'scatter', area: { x0: -12, x1: 12, z0: -120, z1: -10 }, count: 20, kinds: ['tyre', 'sandbag'] },
  ],
};
```

Then add it to `MAP_PRESETS` and pass it to `buildMapFortifications(...)` in `DroneRenderer`.
Same seed → same map; change the seed for a fresh variation of the same plan.
`disorder` / `gapChance` control how battle-damaged lines look.

## GLB assets

Drop-in models live in `public/models/src/` (zombies, city, vehicles, forest, street_props, a10, buildings/).
New source models go in `addmodel/` first; see `src/render/glbWorld.ts` for how each is placed.
FOB Humvees (`humvee.glb`): windows, doors and grille are only in the texture, so keep their thermal detail strong in `loadHumvees` or they read as boxes.
`tools/specgloss-to-metalrough.mjs` fixes packs that use the old spec/gloss material extension.

## Procedural downtown (side ops, round 30)

`src/game/cityGen.ts` rolls a new street grid every time an Escort (`street`) or Hunt (`plaza`) op starts.
From the seed it picks avenue / cross-street widths (2 or 4 lanes), block sizes, lots (two rows per block,
8–18 m frontages), building heights (taller towards the middle), facade style per building, car parks / ruins,
barricaded street ends, a checkpoint on the escort route, wrecks, planters, bollards and loose cones.
Everything sits on a 6 m lattice so the kit's street tiles and 2 m × 3 m facade modules line up.

- Escort: down the 4-lane main avenue, sometimes a jog one block over, to a pickup pad past the last cross street.
- Hunt: hold the middle junction of a 3 × 3 grid; contacts come from every barricaded street end.
- `ArenaLayout.nav` is a junction graph: contacts take `navPath()` round the blocks instead of sticking on corners.
- Same seed → same map. Layout, lots, barricades, route and dressing each draw from their own seeded stream, so changing the dressing rules never moves the streets.
- Preview any seed with `?citylab=1&seed=123` (orbit camera, WHOT/NVG toggle).
- `bun run check:maps` sweeps 300 seeds per op: determinism, route on the streets, every spawn reaches its mouth, no building on a street, whole street tiles, plus min/median/max of route length and spawn walk (escort route ~160 m, hunt spawn walks ≤ ~100 m).

Models: `public/models/src/citykit.glb` (Quaternius Downtown City MegaKit, CC0) and `roadblocks.glb`
(Cones & Barriers pack), built by `node tools/build-citykit.mjs <MegaKit "glTF (Godot)" folder> <"Cones & Barriers" folder>`.
Textures are kept at full 2048 resolution. Rendering is in `src/render/procedural/cityKit.ts` (instanced; if the
files are missing the old box renderer draws the same layout). To add a facade style, add an entry to `STYLES`
and its pieces to `CITY_PIECES` in the build script.

## Street dressing (all maps except Mission 0)

`src/render/procedural/streetDressing.ts` puts Mission 0's cars, litter, wires, signs, rooftops, fog and smoke on the
side-op maps and the FOB avenue. Rules for adding a prop:

- Side ops have no collision for dressing. Nothing taller than a kerb may stand further than `WALL_GAP` (0.32 m) from a wall;
  everything else is flat, overhead or on a roof. Vehicles only replace the layout's own `car` blocks and are scaled to fit
  inside them, so the walking grid stays true.
- On the FOB map props are part of the walking grid (`FobStreetDressing` is baked by `bakeWorldNav()`), and must stay out
  of the alleys the infected come from (`inAlley`).
- Road marks must be darker than the road (temp 0.135). Lighter ones read as chalk.
- Keep repeated props under about 15k triangles.
- Small detail goes in `streetDetail.ts`. On the ground it must stay flat or lower than a kerb.
- Roofs stay darker than walls (Tawan). A surface that repeats across a whole roof or road needs `breakUp` in `worldDetail()` / `skin()`.

## Narrow alley: the old neighbourhood (FOB avenue, `narrow` districts)

`buildNarrowStreet()` in `src/render/procedural/districtScene.ts` lines both sides of the avenue with Thai houses, stalls,
motorbikes, power poles and cables, from the models in `public/models/src/village/` (loaded by `villageKit.ts`).
While the district lasts, `clearAvenue()` hides the avenue's own wrecks, barriers, lamps and wires on that strip and puts them back after.

- The lane stays `NARROW.ROAD_HALF_W` (6.75 m) either way. Props stand between 5.6 and 6.65 m and are in the walking grid.
- Between two alley mouths the whole strip is solid in the walking grid, so nobody walks behind the houses. What no house
  fills gets a fence. The mouths stay open.
- The drone's usual seat looks over the +x roofs: keep that side one storey high, or the lane disappears behind it.
- Same district seed, same street.

Models are written in `tools/village/houses.py` (metres, +Y up, street front on z = 0 towards +Z), helpers in `vkit.py`,
paints in `build_village.py`. The thermal picture uses the brightness of the paint, so contrast matters and hue does not.
The corrugation is wider than life (0.32 m): at the drone's distance real ridges blur into a flat sheet.

```sh
pip install bpy
python tools/village/build_village.py build/village wood2a --fast   # shape check, about 15 s
python tools/village/build_village.py build/village                 # all, painted and baked, 1 to 2 min each
sh tools/village/compress.sh build/village                          # into public/models/src/village
```

A new house also needs its plot size in `HOUSE_PLOT`. A new prop goes in `PropId` and in `PROPS` in `districtScene.ts`.

## Districts: one look per kind of district

`districtKit.ts` holds what a Thai district is made of: `THEMES` (building styles, vehicles, fence, ground), `putBuilding()`
(any footprint out of 4 x 3 m facade modules, with a tin gable or a cluttered flat roof) and `Stage` (place pieces by name).

- **FOB avenue** (`districtAvenue.ts`): one function per archetype. Keyed on the archetype, not on the forced rule.
  Keep the lane passable and the alley mouths open, call `block()` for every obstacle in the lane, and keep things on the
  +x side low (about 2 m at x = 15, 8 m at x = 20, 13 m at x = 24): the drone looks over them. Leave either no gap or a
  walkable one between a parked car and what stands behind it, or infected get caught there.
- **Side ops** (`districtArena.ts`): draws the blocks and streets of a layout in `ArenaLayout.theme`. It must never put
  anything solid outside the layout's own blocks, because the walking grid does not know about it.
- **Signs** (`signs.ts`): `putBuilding()` hangs them by itself, `Stage.put('billboard')` picks one of eleven hoardings, and
  `Stage.put('sg_...')` places any other (names: `tools/village/signs.py`). No real brands on a sign.
- Mission 0 has no theme. Without the models both fall back to the old look.

Models: `tools/village/districts.py`, one function per piece, grouped in `SETS`. The front looks towards +Z.

```sh
blender -b -P tools/village/build_village.py -- build/districts harbor --fast   # shape check of one set
blender -b -P tools/village/build_village.py -- build/districts harbor          # painted and baked
blender -b -P tools/village/signs.py -- build/districts                         # the signs, from signs_atlas.png
sh tools/village/compress.sh build/districts                                    # into public/models/src/districts
```
