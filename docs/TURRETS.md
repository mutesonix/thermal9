# Engineer turrets

| Turret | Model | What it is |
|---|---|---|
| `SENTRY` | `public/models/src/turrets/sentry.glb` | M240 on a braced stand, ammunition box and feed chute, sight, sandbags |
| `CANNON` | `turrets/cannon.glb` | Mk44 30 mm in a small armoured turret on a ribbed drum, smoke launchers, bustle rack |
| `ROCKET` | `turrets/rocket.glb` | two 19-tube Hydra pods on a jacked-up carriage |

Drawn by `src/render/turrets.ts`. Each file has three nodes: `base` stands still, `head` turns to the target, `gun` recoils and
heats up while firing. Numbers (price, damage, range, `muzzle`) are in `src/config/fob.ts`.

## Rules
- The wall with its sandbags is about 1.65 m high. The bore sits at 2.05 m so the gun shows and fires over it.
- Bases stay within 0.85 m of the centre towards the wall (`TURRET_Z`). Soldiers step aside to `TURRET_CLEAR`.
- Move a muzzle in the model → change `muzzle` in `fob.ts`: rounds, flash and smoke start there.

## Rebuilding
Shapes are written in `tools/turrets/turrets.py` (metres, +Y up, gun towards +Z); helpers and paints in `kit.py`.

```sh
pip install bpy
python tools/turrets/build_turrets.py build/turrets sentry --fast   # shape check, about 25 s
python tools/turrets/build_turrets.py build/turrets                 # all, painted and baked, about 5 min each
sh tools/turrets/compress.sh build/turrets                          # into public/models/src/turrets
bun run check:turrets                                               # hits, muzzle height, room for the squad
```

The build also leaves a `.blend` per turret to open in Blender. A hand-edited model works too: keep the node names, export GLB.
