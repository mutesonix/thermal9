# Every explosion as a volume with physics

- **Date:** 2026-12-30
- **Agent:** claude
- **Branch / PR:** `claude/project-thread-i5trqi` / #113 (follows `2026-12-30-claude-volumetric-blast.md`)

## สรุป

ระเบิดทุกแบบเป็น volume จริงแล้ว: ระเบิดมือ/40 มม. (เล็ก เร็ว ฝุ่นดินเป็นหลัก) cluster (ปะทุไล่กันหลายจุดแล้วควันรวมเป็นแนวเตี้ย)
และ thermobaric (ลูกไฟใหญ่ เผานาน ลอยเป็นดอกเห็ด) เศษถนนและแรงเหวี่ยงตามขนาดลูก ลูกที่ระเบิดกลางอากาศมีแสง ประกาย และเศษออกจากจุดที่ระเบิดจริง

## What changed

- `tools/blast-sim/sim.py --kind he|grenade|cluster|thermo`: one simulation per kind. New files in `public/fx`: `blast-grenade.vol` (2.9 MB),
  `blast-cluster.vol` (6.7 MB), `blast-thermo.vol` (7.4 MB); about 70 MB more on the graphics card. `blast-he.vol` is unchanged.
- `fx/volumeBlast.ts`: holds one recording per kind, scales it to the blast radius (small ones run faster), can start above the ground, and keeps up
  to 16 clouds. When full, the smallest and oldest makes room; a small new blast is drawn the older way if all are fresh.
- `fx/blastRubble.ts`: number, size and spread of the pieces depend on the kind.
- Blasts 3 m or more above the ground (scripted ones in Mission 0): cloud, light, sparks and pieces start at that height; no dust, scorch, ground
  shock ring or thrown bodies.
- The presets of each kind (size, smoke, dust, heat, smoke life) act on its volume in the FX Editor.

No game rules, damage or numbers changed.

## Why

Tawan asked for the remaining explosions in the style of the big HE blast.

## Files

`src/render/fx/{volumeBlast,blastRubble,fxPresets}.ts`, `src/render/DroneRenderer.ts`, `public/fx/blast-{grenade,cluster,thermo}.vol`,
`tools/blast-sim/sim.py`, docs.

## Tested

- `bun run lint`, `bun run build`.
- FX Editor scene, WHOT and CCTV, each kind; one HE blast at 9 m. No GL errors.
- FOB: 16 rounds in two seconds through `detonateRound` plus one thermobaric. 25 killed, 6 bodies thrown, no shader compiled, and all 17 blasts
  drawn as volumes. Mission 0: one HE blast; the airburst was only tried in the FX Editor scene.
- Median frame time in the first second, RTX 3070, 1320x768, one run, older clouds against volumes. WHOT: grenade 14.8 / 14.8 ms, cluster
  16.4 / 16.5, thermo 15.8 / 19.6, 10 grenades 20.5 / 22.4, 16 mixed 23.5 / 30.1. CCTV: 28.5 / 31.7, 31.6 / 27.3, 41.3 / 44.2, 34.2 / 39.1,
  35.7 / 43.6. In seconds 1 to 3 the 16 mixed ones cost about 10 ms more on both.

## Open issues

- Not tried on a weak graphics card, on NVG or BHOT. Phones, software GL and lower quality keep the older clouds.
- A cluster round flashes once at the start; its later pops glow in the cloud but do not light the street.
