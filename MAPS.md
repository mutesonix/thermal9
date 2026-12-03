# THERMAL-9 — procedural fortifications & map layouts

Fortification props are generated in code (no model files):
`src/render/procedural/fortifications.ts`

| kind | what | size |
|---|---|---|
| `hesco` | wire-mesh gabion filled with sand (bulging faces, mounded top) | 1.06 × 1.37 × 1.06 m |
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
`tools/specgloss-to-metalrough.mjs` fixes packs that use the old spec/gloss material extension.
