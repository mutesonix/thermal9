# UI animation on every screen

- Date: 2026-12-23
- Agent: claude
- Branch/PR: claude/project-thread-0p0qhk, #75 (on top of #74)

## สรุป
UI ทุกส่วนของเกมขยับแล้ว ไม่ใช่แค่เมนู: ป้ายเริ่มวันและบอสมา ขอบจอแดงตอนฐานโดนตี สกิลวาบเมื่อพร้อมใช้ แผนที่แคมเปญ กระดานภารกิจ บทสนทนา เลื่อนยศ และหน้าสรุปที่ตัวเลขวิ่งขึ้น

## What changed
- Battle HUD: `BattleBanner` (day / side op / boss), red picture edge and shaking FOB cell on damage, lost health stays lit behind the bar (`HudBar ghost`), cards flash on damage, heal and level-up, skills flare when off cooldown, armed skill breathes, radio line, loot, buffs, boss bar and popover have entrances.
- Campaign map: side panels slide in, alerts snap open and pulse, district card swaps its text when another district is picked, target box closes in, battle log rows.
- Spec-ops board: title, steps, infected, rewards and pins replay for each mission; team badges and amber deploy button.
- Results: verdict stamp, figures count up, kill bars fill, loot and report lines arrive one by one. Promotion the same.
- Dialogue: cinema bars close in, box opens, the portrait and name slide in when the speaker changes, choices rise. Comms list and messages.
- Mission 0 HUD, armory, gunsmith (gun clicks when a part goes on), base building, infected index, how to play, save slots, credits.
- Fixed on the way: hovering "บันทึกการรบ", "เมนู", "Command upgrades" and "เล่นต่อ" on the campaign map made the text vanish (inline background beat the white hover); the slot tabs in the gunsmith were cut in half on a phone held sideways.

## Why
Tawan, 2026-12-23: "Animation ที่หมายถึงคือทุกส่วนในเกมเลยนะครับ". Read as all UI, not the soldiers or the infected.

## Tested
- `bun run lint`, `bun run build`.
- Headless Chrome at 1440x860 (mouse) and 844x390 (touch), real presses: campaign map, spec-ops board and starting an op, day start, FOB damage, cooldown, armed skill, boss, armory, gunsmith, system popover, infected index, how to play, pause menu, campaign tacpad (base building, squad, comms with an empty inbox). Day report, airdrop, promotion, side-op result and game over were opened by setting the state. Dialogue with Mission 0 (PC) and the ending scene (phone). No page errors, no button left shrunk, nothing left behind. Battle and results again with `prefers-reduced-motion`.

## Open issues
- Not tried on a real phone or a real GPU, so battle frame rate with the new effects is not measured.
- Not opened: comms with messages in it, save slots in the pause menu, credits, campaign defeat report, Hive boss radio.
