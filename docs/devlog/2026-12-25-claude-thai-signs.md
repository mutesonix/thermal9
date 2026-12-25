# 2026-12-25: Thai signs from Tawan's texture sheets (claude)

Branch `claude/project-thread-tforlh`.

Tawan sent three sheets of Thai signs (hoardings, shop signs, names of buildings, pylons, cloth banners) to be modelled and
used in the whole game.

- `tools/village/signs_atlas.py` cuts the pictures out of the sheets, repairs, darkens and weathers them, and packs them into
  one 2048 atlas (`signs_atlas.png`, `signs_atlas.json`). The sheets themselves are not in the repo.
- `tools/village/signs.py` models 57 signs on that atlas: 11 hoardings on legs and a roadside column, light boxes, signs that
  stick out over the pavement, solid rooftop letters traced from the picture, pylons, sagging cloth banners, a mall entrance
  arch, advertising screens, small street signs. Output `public/models/src/districts/signs.glb` (0.8 MB).
- `src/render/procedural/signs.ts`: `putBuilding()` hangs signs on every shophouse, office and factory, and each `billboard`
  is now one of the eleven. Both have their own dice, seeded by position, so buildings look as they did before.
- Each FOB avenue has a few signs of its own where the default camera sees them.

Changed or left out because the game will be sold: the Siam Cola picture had a real Coca-Cola logo and bottle (cropped away,
only the words are used); three banks whose name or logo is close to a real one (`sg_krungsiam` is modelled but not placed); phone numbers; lines of garbled Thai.

Mission 0 on `main` does not use the district kit, so it has no new signs yet. PR #96 builds its streets from the kit: with a
trial merge of both, the signs show up there without further code. The mall names in `mission0Mall.ts` are still
canvas drawings and could become `S.put('sg_...')`.

Tested: PR #100 lists what was run.
