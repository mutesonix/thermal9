# FOB hub as the hero's tacpad
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-zhqly8 · #37
- สรุป: หน้า FOB เปลี่ยนเป็นแท็บเล็ตยุทธวิธี (tacpad) ของธนา มีแผนที่เมืองสดตรงกลาง, mail เป็นไอคอนพร้อมตัวเลขข้อความใหม่, รายการภารกิจเรียงตามความสำคัญ, sitrep และแถบทรัพยากร/ยศ

## What changed
- New `FobTacpad.tsx` replaces the old room-card BaseView in `FrontEnd.tsx` for both campaign and endless.
- Layout: status bar (back to hub, rank, Bangkok 2038 clock + grid, mail icon with unread badge, settings) · left app rail (Map, Base, Squad, Comms, Command, Intel, Training; bottom tab row on phones) · main pane · right column (Tasking, Comms, Sitrep) · readouts (districts, turn, salvage, power, medals, rank XP bar).
- Map tab: the real campaign city (CityMap3D) as a live preview; pick a district (or a task) and "เปิด TACMAP" opens the full map on that district (`CampaignScreen focusZone`).
- Tasking order: Mission 0 → op in progress → counterattacks (with turns left) → districts you can capture (hazard + sub-missions) → Hive (lock reason).
- Base tab = skyline + excavation grid (unchanged components). Squad tab = roster cards. Mission 0 / incoming-comms banners removed (now in Tasking / mail icon).
- Dev: `?fob=1` (campaign) and `?fob=endless` open straight on the tacpad. New icons: mail, map, signal, task, back.
## Why
- Tawan: the FOB menu should make sense as the tacmap UI the hero uses, with a map to open, mail as an icon and missions to view.
## Files
- src/components/FobTacpad.tsx (new), src/components/FrontEnd.tsx, src/components/CampaignScreen.tsx, src/App.tsx, src/art/uiIcons.tsx, src/index.css
## Tested
- bun run lint ✔ · bun run build ✔ · Playwright screenshots at 1440×860, 1280×720, 844×390 (phone landscape), fresh and mid-campaign saves, endless; task → open tacmap lands on that district.
## Open issues / next steps
- Squad tab is read-only (gear is still changed at the FOB during a wave break).
