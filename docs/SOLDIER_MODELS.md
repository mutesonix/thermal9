# Soldiers, Dao and their guns

Sculpted in code by `tools/soldiers`: original work, no downloaded meshes or textures, so nothing to license. The soldier's
skeleton and clips are still the Mixamo rifle pack the game already used.

| File in `public/models/src` | What is in it |
|---|---|
| `soldier.glb` | mesh `body` (uniform, plate carrier, face) + kit meshes `helmet`, `boonie`, `pack`, `medbag`, on the Mixamo skeleton with its 14 clips |
| `dao.glb` | Dao after her character sheet, on Mixamo-named bones without clips: `psxHumanRig.ts` bakes the Mission 0 clips onto them |
| `weapons.glb` | one gun per weapon category + `M2`, each with a `<name>_barrel` mesh that heats up |

Who wears what: `KIT` in `src/render/glbSoldier.ts` (marksman boonie; gunner, engineer, demo a pack; medic a medical bag;
everyone else a helmet). A soldier who changes class gets a new body on the next frame.

## Heat

Each GLB has one material. Its base colour is what NVG and CCTV see. Its **emissive slot is the heat picture**, which the
thermal shader reads as the temperature (`bakedPair`). `BODY` in `glbSoldier.ts` sets the contrast between skin, cloth and
gear, `PLAIN` takes the picture as it is (guns).

## Build

Needs Blender (its own Python plus `scikit-image scipy pillow`) and the original rigged soldier with clips
(`models_original/soldier.glb` on Tawan's PC, not in git: **don't overwrite it**, the build reads its skeleton).

```
blender -b --factory-startup -P tools/soldiers/build_soldiers.py -- <out> models_original/soldier.glb soldier dao weapons [--fast]
bun --bun x gltf-transform optimize <out>/soldier.glb public/models/src/soldier.glb --compress meshopt \
  --texture-compress webp --texture-size 2048 --join false --flatten false --instance false --simplify false --palette false
```

Don't use `scripts/compress-models.ps1` for these: it copies its input over `models_original/soldier.glb`.

- `figure.py` sculpt (distance fields), low-poly mesh, baked normals, skin weights, GLB writer
- `anatomy.py` head, hands, folds, how skin, cloth and gear look
- `soldier.py`, `dao.py`, `weapons.py` the models themselves, in metres
