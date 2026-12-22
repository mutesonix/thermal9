# Texture prompts: cracked and worn surfaces (Mission 0 first, then every map)

The thermal shader can already take a greyscale **detail map** (`uDetailMap`) on any material. Its brightness turns into small heat differences, which show as cracks, stains and wear in FLIR, and it is also used as the colour map in NVG. A first pass is generated in code. Generated textures look much more real.

**Generate in Nano Banana** and drop the files in `D:\THERMAL\addgraphics\textures_v1\` (Claude compresses them to webp and wires them in).

Rules for every image:
- Square, 2048 × 2048 (1024 is fine too).
- Seen **straight on / straight down**, flat light, no shadows, no perspective, no objects on top.
- **Tileable / seamless** (the right edge continues into the left one, and the top into the bottom).
- Colour is fine: the game converts it to grey. No text, no logos.

| File | Prompt |
|---|---|
| `asphalt_cracked.png` | Seamless tileable texture, top-down photo of old Bangkok city asphalt road, network of fine cracks, a few dark tar-sealed crack lines, rough patched squares, oil stains, faded worn surface, flat even lighting, no shadows, no objects, photorealistic, 2048x2048 |
| `asphalt_broken.png` | Seamless tileable texture, top-down photo of badly broken asphalt after an earthquake, deep cracks, chunks lifted, crumbled edges, dust, flat lighting, no shadows, photorealistic |
| `sidewalk_tiles.png` | Seamless tileable texture, top-down photo of a Thai city sidewalk of square concrete paving tiles, cracked and uneven, missing corners, grime in the joints, chewing-gum stains, flat lighting, photorealistic |
| `wall_plaster_grime.png` | Seamless tileable texture, front view of an old Thai shophouse concrete wall with painted plaster, water stains running down, black mould streaks, peeling paint, hairline cracks, flat lighting, photorealistic |
| `concrete_roof.png` | Seamless tileable texture, top-down photo of a flat concrete rooftop in Bangkok, weathered, dark rain stains, moss in cracks, patched areas, flat lighting, photorealistic |
| `metal_rust.png` | Seamless tileable texture, front view of rusty corrugated metal sheet, peeling paint, streaks of rust, dents, flat lighting, photorealistic |
| `tentacle_skin.png` | Seamless tileable texture, close-up of alien organic skin, ridged chitin plates with wet fleshy grooves between them, small bumps and pores, grotesque biological horror, flat lighting, no shadows, photorealistic |
| `crack_decals.png` | Sprite sheet on a pure white background, 2x2 grid of four separate dark crack patterns for game decals: a spiderweb crack, a long branching crack, a pothole with a crumbled edge, a dark oil stain splash; top-down, flat, no shadows, high contrast black on white |

Where each one goes: asphalt on the city-kit roads, the car park and the crater slabs; sidewalk on the kerbs and footpaths; wall on building faces; roof on rooftops; metal on shutters, roofs and the trailer; tentacle_skin on the Hive tentacles; the decal sheet scattered over roads and sidewalks.
