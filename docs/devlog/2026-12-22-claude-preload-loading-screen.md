# Preload everything + new loading screen
- Date: 2026-12-22
- Agent: claude
- Branch / PR: claude/project-thread-e4rd35 · #52
- สรุป: โหลดไฟล์ สร้างฉาก Mission 0 และเตรียม shader ทั้งหมดก่อนเข้าเมนู เพื่อไม่ให้กระตุกตอนเล่น พร้อมหน้าโหลดใหม่แบบเมืองโฮโลแกรม

## What changed
- The menu used to open after sound + fonts only; Mission 0's cars, people and helicopter loaded mid-mission and
  shaders linked on first use. Now the menu waits for all files, the field, Mission 0 and every shader.
- The file list is generated from `public/` at build time, so new assets are included automatically.
- Mission 0 is built during loading and reused by the first start (not on phones: memory).
- 90 infected bodies are cloned up front instead of mid-wave.
- Nothing is drawn behind the loading screen, so loading gets all the power.
- New loading screen in the tacmap look: towers light up from HQ outwards with progress, five real progress rows, tips.
  After 45 s without progress it offers to enter anyway.
- Campaign city maps (menu backdrop, FOB tacpad, full tacmap) share one WebGL context and keep their scenes per city
  (`mapView` in CityMap3D.tsx). `warmCityMaps` builds and draws them during loading: saved slots, the empty-slot backdrop
  and the city the next new campaign will get (`nextCampaignSeed`). Touch devices keep 2 cities, others 5.
- The service worker starts after loading and revalidates files instead of downloading them again.
## Why
- Tawan: load everything before entering the game to stop stutter, with a proper loading screen.
## Files
- src/preload.ts, src/render/warmup.ts, src/render/DroneRenderer.ts (`warmUp`, `buildArenaView`), src/components/LoadingScreen.tsx,
  src/styles/loading.css, src/App.tsx, vite.config.ts, src/pwa.ts, scripts/sw-template.js, public/_headers
## Tested
- bun run lint ✔ · bun run build ✔
- Headless Chromium (software GPU, full post chain forced on): starting Mission 0 requested 0 new files and linked 0 new
  shaders; same 0 shaders for an endless wave, all four explosion types, fires, night vision and a Hunt side op.
- Menu, FOB tacpad and full tacmap opened after loading: 0 new WebGL contexts, 0 shaders linked, same picture as before.
## Open issues / next steps
- Not timed on a real graphics card; `[warmup]` console lines give the numbers.
- A second Mission 0 run in one session rebuilds its scene (files and shaders stay ready).
