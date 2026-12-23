# Loading screen: radar sweep stays inside the ring
- Date: 2026-12-23
- Agent: claude
- Branch / PR: claude/project-thread-e4rd35 · #PRNUM
- สรุป: เส้นสแกนบนหน้าโหลดไม่หลุดออกนอกวงแล้ว

## What changed
- The sweep is cut to a circle with `clip-path` instead of `border-radius`.
## Why
- `index.css` sets `border-radius: 0 !important` on everything, so the sweep was really a rotating square whose corners passed the ring.
## Files
- src/styles/loading.css
## Tested
- bun run lint ✔ · bun run build ✔ · browser at 1673x908, 1000x900 and 844x390: the sweep and the outer ring have the same bounds
