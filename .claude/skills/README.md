# Claude Code skills for THERMAL

These skills load automatically when Claude Code works in this repo (it picks the ones that match the task).

Vendored from [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)
at commit `70affc740b0922045f13f673e582c9605b3e7069`, Apache-2.0 (see `LICENSE-awesome-gamedev-agent-skills` and
`NOTICE-awesome-gamedev-agent-skills`). Unmodified copies of the skills that fit a three.js thermal-drone
tower-defense game sold as an app:

| skill | used for |
|---|---|
| procedural-gen | seeded map generators (`src/game/cityGen.ts`), seed sweeps |
| level-design | route / spawn pacing on side-op maps |
| tower-defense | wave pacing and balance curves |
| performance-optimization | frame budget, draw calls, profiling on target devices |
| threejs-gltf-loading, threejs-scene-setup, threejs-materials-lighting | GLB assets, scene and materials |
| shader-programming | thermal / NVG shaders |
| camera-systems, game-feel | drone camera and hit feedback |
| save-systems | cloud save versioning |
| create-game-assets | asset style guide, provenance and licence tracking |
| steam-publish | store release |

To update: copy the folders again from a newer commit and change the commit above. Scripts inside the skills
(Python helpers) are only run when someone asks for them.
