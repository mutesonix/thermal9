# Campaign city map feels alive
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/citymap-alive · #13
- สรุป (Thai, 1–2 lines for Tawan): แผนที่แคมเปญมีชีวิตขึ้น มีหน่วยลาดตระเวนวิ่งตามถนนพร้อมหางแสง โดรนบินวนเขตที่เลือก จุดความร้อนซอมบี้เดินในเขตศัตรู เขตไฟไหม้มีเปลวไฟและควันลอย เขตน้ำท่วมมีวงคลื่น ไฟหน้าต่างในเขตเรา วงโซนาร์จากฐาน และรายละเอียดเล็กๆ จะชัดขึ้นเมื่อซูมเข้า

## What changed
- New `src/components/cityMapLife.ts` (`createCityLife`): convoys on arterials out of held districts (cyan) and infected packs between hostile ones (red), each with a fading trail; an overwatch drone orbiting the selected district; heat signatures random-walking inside hostile/fogged districts (more for higher tiers, contested and the Hive); fire flicker + rising smoke in fire districts and ripples in flood districts (until we hold them); twinkling rooftop lights in held districts; sonar rings from the LZ.
- LOD: point sizes / opacity follow the zoom, so the far view stays clean and close-ups get detail.
- `CityMap3D.tsx`: creates the life layer, rebuilds it when control changes, updates it per frame (static under prefers-reduced-motion); faint scanline overlay.
- All buffers are preallocated and updated in place (no per-frame allocation).
## Why
- Tawan's point 5: the campaign map should feel alive (motion trails, LOD, ambient events).
## Files
- src/components/cityMapLife.ts (new), src/components/CityMap3D.tsx, docs/ARCHITECTURE.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome: campaign city map far and zoomed in; convoys, drone, heat, smoke/fire, ripples, sonar and FOB lights visible.
## Open issues / next steps
- Bloom post-processing not added (kept to additive sprites to avoid an extra render pass); can add if Tawan wants more glow.
