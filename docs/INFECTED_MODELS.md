# Large infected: models, armour, debris

| Enemy | Drawn by | Model |
|---|---|---|
| Omega Siege Tyrant (`TYR`), Juggernaut (`JUG`), Plated (`ARMR`) | `src/render/heavyInfected.ts` | `infected/tyrant.glb`, `juggernaut.glb`, `plated.glb` |
| Riot (`RIOT`, `RRUN`), Bloater (`BOMB`), Brood Mother (`BROOD`), Spitter (`SPIT`), Brood Spawn (`SPAWN`) | `GlbZombieHorde` in `src/render/glbWorld.ts` (`SPECIAL_LOOKS`) | a scanned body from `zombies.glb` wearing parts from `infected/parts.glb` |

The old capsule bodies in `models.ts` only draw when a model file is missing or past 70 specials on screen.

## Rebuilding a model

Shapes are in `tools/infected/creatures.py` (metres, +Y up, facing +Z), the sculpting kit in `sculpt.py`.

```sh
pip install bpy scikit-image scipy pillow
python tools/infected/build_infected.py build/infected juggernaut --fast   # quick look (about 20 s)
python tools/infected/build_infected.py build/infected                     # all, full quality (about 5 min)
sh tools/infected/compress.sh build/infected                               # into public/models/src/infected
```

Each file holds a skinned `body`, a skinned `armor` mesh, and a `shards` mesh. The vertex attribute `_PIECE` = (id + 0.5) / 1024
says which plate or shard a vertex belongs to; the root's extras list the plates (bone, centre) and which plate each shard came from.
The colour texture is the heat picture: the thermal shader shows it as is.

Armour is part of the animal, never sci-fi kit (Tawan's call; Riot shields and helmets are the exception). `pad()` / `pair()` in
`creatures.py` describe one breakable patch: where it sits, which way the scale tips point, scale size. `grow_scales` lays the rows,
`hide` colours horn and leather, and a patch breaks between its scales.

## Movement

No clips. Bones rest unrotated, so poses are plain rotations. Feet are placed with two-bone IK and a step is as long as the
ground covered, so nothing skates. `SPECS` holds step length, lean, sway, how many plates come off, and fall time per creature.

## Breaking armour

- Plates come off as health drops (`shed`), facing the shot first. The Tyrant loses all that is left when `armorBroken` is set. A kill throws most of the rest.
- This is only the look: armour values in `balance.ts` are unchanged.
- `src/render/fx/debris.ts` simulates every shard as a rigid body: box inertia, corner contacts, restitution, friction, sleep. Shards collide with the ground, not with each other or with cars. Explosions throw shards that already lie around. They are cleared after about 29 s; the cap is 220 (70 on phones / software GL).
