# Draw only what the camera sees

- Date: 2027-01-02
- Agent: claude
- Branch / PR: claude/project-thread-akw5mq · #PRNUM
- สรุป: เกมวาดเฉพาะของที่กล้องเห็น (รวมของนอกภาพที่ทอดเงาเข้ามา) จำนวนสามเหลี่ยมต่อเฟรมลดลงราว 40–90% แล้วแต่ฉาก ภาพเหมือนเดิมทุกพิกเซล ยังไม่ได้วัด FPS บนการ์ดจอจริง

## What changed
- `render/viewCull.ts`: three.js culls whole meshes, but each kind of prop is one `InstancedMesh` spread over the map, so one tree in the picture drew them all. Now every copy is tested, and so is every infected (by its bones, so thrown bodies are followed). Kept: what is in the picture, and what throws a sun or blast shadow into it.
- Sorted again only when the camera leaves a 3 m margin or a blast starts or ends.
- The ambient occlusion pass redrew every shadow map a second time each frame. It no longer does.
- World matrices are updated once per frame instead of once per pass.
- Grass can be culled (`vegetation.ts`).

## Why
Tawan asked whether rendering only what the camera sees could be used to optimise the game.

## Numbers (triangles per frame, all passes, HIGH)
| Scene | Before | After |
|---|---|---|
| FOB avenue, downtown, thermal | 16.8 M | 6.5 M |
| FOB avenue, downtown, night vision | 21.0 M | 5.4 M |
| Camera up the avenue, 70 infected, thermal | 15.0 M | 3.3 M |
| Intel (alley), downtown | 3.3 M | 0.9 M |
| Demolition (plaza), downtown | 9.1 M | 1.4 M |
| Mission 0, thermal | 1.7 M | 0.7 M |

Draw calls on the avenue, thermal: 1,849 before, 816 after. Cost on the CPU: 0.3 ms per frame (0.8 to 1.0 ms with 70 infected), 1.0 to 1.6 ms on a frame that sorts again; part of it is the matrix update that was done anyway.

## Files
`src/render/viewCull.ts`, `src/render/DroneRenderer.ts`, `src/render/procedural/vegetation.ts`

## Tested
- lint, build.
- Same frame drawn with culling off and on, pixels compared, 0 different: FOB avenue in every district but the Hive; side ops in downtown, hospital, market and residential; Mission 0; night vision with rain and blasts; 40 to 70 infected; the camera jumping and creeping.
- The comparison does notice mistakes: with the shadow rule switched off on purpose, pixels differ.
- Not tried: frame rate on a real GPU or phone (the cloud has none).

## Open issues / next steps
- Night vision: car windows use a see-through glass material that makes three.js draw the whole scene once more whenever such a car is in the picture. Cheaper glass would halve that pass, but changes the look slightly.
- `GlbFobProps` is the heaviest thing left in the FOB picture (0.83 M triangles per pass); simpler far versions would help.
