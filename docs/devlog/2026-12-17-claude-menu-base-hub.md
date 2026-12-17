# Front end on its own screens + FOB base before every fight
- Date: 2026-12-17
- Agent: claude
- Branch / PR: claude/menu-base-hub · #11
- สรุป (Thai, 1–2 lines for Tawan): เมนูหลักแยกออกมาเป็นหน้าของตัวเอง ไม่ทับหน้าเกมแล้ว ลำดับคือ เลือกเซฟ → Hub (Campaign / Endless / ข้อมูล / วิธีเล่น / อินโทร / ตั้งค่า) → ฐาน FOB แบบผังตัดห้อง → ห้อง Operations ถึงจะเข้าแผนที่/สนามรบ

## What changed
- New `src/components/FrontEnd.tsx` with three views: SLOTS (SaveSlots picker), HUB (two big mode cards + 4 small), BASE (FOB cut-away: Operations, Command upgrades, Barracks, Intel lab, Training are live; Infirmary, Workshop, Comms, Generator, Motor pool are shown as unbuilt rooms for plan item 7). Breadcrumb top bar with slot name, districts, rank, medals. ESC steps back.
- `App.tsx`: title mode renders `FrontEnd` (pause in-game still uses `MainMenu`). Leaving a fight via the pause menu, a city-map back, or game-over "upgrades" returns to the matching base.
- Boot: menus open once sound + fonts are ready; the 3D world keeps loading behind (Operations waits for it, shown as "กำลังเตรียมสนามรบ…").
- `DroneRenderer.suspended`: skips drawing while the front end or city map covers the battlefield (only after the world is loaded).
## Why
- Tawan: main menu separate from the game; after Campaign/Endless land in a base first like the classic base-between-missions loop (structure only, THERMAL's own art and names).
## Files
- src/components/FrontEnd.tsx (new), src/App.tsx, src/render/DroneRenderer.ts, docs/ARCHITECTURE.md
## Tested
- bun run build ✔ · bun run lint: only the pre-existing src/game/audio.ts errors
- Headless Chrome: title → slots → hub → Campaign base → Operations → city map; Endless base → Operations → briefing → pause → exit lands back in the Endless base.
## Open issues / next steps
- Barracks only lists the campaign roster; editing gear still happens in the Armory during PREP. Room building, power and adjacency come with plan item 7.
