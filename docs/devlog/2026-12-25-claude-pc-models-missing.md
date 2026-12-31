# PC app showed old maps and models: fixed
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-vuytk1
- สรุป (Thai, 1–2 lines for Tawan): เกมบน PC ไม่ยอมใช้ไฟล์โมเดล .glb เลยสักไฟล์ เลยขึ้นแมพและโมเดลสำรองแบบเก่า ตอนนี้แก้แล้ว และ workflow จะไม่ปล่อยเวอร์ชันที่โหลดโมเดลไม่ครบ

## What changed
- `loadOptionalGlb` and the buildings check look at the file's first bytes instead of its content-type.
- The PC start-up check now also requires every model in `public/models/src` to load before a release goes out.
- PRs that touch the model loader or `public/models/src` run the PC check.
## Why
- Tauri serves file types it does not know (.glb, .fbx) as `text/html`. The loader took that as "file missing" and drew the procedural stand-ins. Every PC build so far had this, on every map.
- The start-up check only looked at the version and commit, so it passed.
## Files
- src/render/glbWorld.ts, scripts/pc-smoke-test.ts, .github/workflows/release-pc.yml, docs/DESKTOP_RELEASE.md
## Tested
- bun run lint ✔ · bun run build ✔
- Browser, server with Tauri's content types: before 0 of 41 models loaded, after 41 of 41
- Windows: see the check on the PR
## Open issues / next steps
- Release a new PC build after the merge; v0.34.6 still has the bug.
