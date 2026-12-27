# Rare guns, Sgt. Sak's revolver, and searching the alleys
- Date: 2026-12-27
- Agent: claude
- Branch / PR: claude/project-thread-htr13b / #109
- สรุป: ปืนส่วนใหญ่มีกระบอกเดียวต่อแคมเปญ ร้านขายแค่ปืนประจำการ ที่เหลือมาจากรถเสบียง บอสประจำเขต และภารกิจกลับบ้านจ่า (ลูกโม่ของจ่าศักดิ์) รีโหลดช้าลงตอนยศต่ำ ปืนไม่ยิงเกินระยะตัวเอง ภารกิจในซอยหยุดเมื่อเจอของแล้วให้เลือกว่าจะค้นไหม และมีเนื้อเรื่องว่าทำไมปืนถึงขาด

## What changed
- **Guns** (`src/game/guns.ts`): six issue guns in the shop, four rare ones on a supply truck that comes after a captured
  district (shows two, sells one), ten named ones that belong to a district and are never in the shop. A named gun survives
  its holder and remembers them. One-of-a-kind guns are upgraded with Parts (8, then 16), as there is no second one to merge.
- **Attachments** drop far less; every one can be broken up for Parts.
- **Reloads** are 20% slower for a private and get 4 points better per rank, back to normal at LT. No gun fires past its own range.
- **SAK357**: .357 revolver, 6 rounds, the last one hits three times harder, Sak reloads it 25% faster.
- **Searching** (`src/game/search.ts`): in Intel's alley and the two new optional missions the team stops at each find and the
  fight waits. The player picks who opens it or walks on. It can call a pack or bite whoever opens a cupboard; noise adds up.
  Pulling out keeps half. With limited ammo, magazines found go to the team at once.
- **Optional missions**: Scavenge once in every district, Going Home in the market. Never needed to deploy.
- **Screens**: gun reveal, wall of named guns, supply truck, search panel, marks over the finds.
- **Story**: three day scenes about the central store, four about Sak's house (two of them for when Sak is dead).

## Why
Tawan: guns were too easy to get, so getting one meant nothing. The plan (sets 1 and 2) was approved on 2026-12-27.

## Files
New: `src/game/guns.ts`, `src/game/search.ts`, `src/components/GunReveal.tsx`, `SupplyTruck.tsx`, `SearchPanel.tsx`,
`SearchMarks.tsx`, `armory/GunWall.tsx`, `src/styles/guns.css`, `scripts/check-search.ts`, `tools/weapons/revolver.py`,
`public/assets/weapons/SAK357.webp`, `public/assets/sounds/ui/sting_gun.mp3`. Changed: `engine.ts`, `campaign.ts`,
`sideops.ts`, `story.ts`, `storyScript.ts`, `balance.ts`, `sim-campaign.ts` and the screens that show them.

## Tested
- `bun run lint`, `bun run build`, `check:search` (new), `check:sideops`, `check:conditions`, `check:districts`, `check:playtest`,
  `check:medic`, `check:turrets`, `check:throw`, `check:cover`, `check-campaign`, story and Mission 0 checks: pass. The cover
  check now uses a rifle, because a pistol stops at its own 25 m.
- `check:nav` fails, with the same numbers as on main without this change; not touched here.
- 12 whole campaigns with the bot: every district won, the Hive 34 of 36 tries (32 of 36 before this change), about 46
  attachments per campaign (145 before).
- In the browser: reveal, wall, truck, board, search panel, holding the house, result and scenes, PC and phone size.

## Open issues / next steps
- Not played by hand. The bot wins districts and the Hive more often than a person will.
- The other districts' named guns lie with the boss for now; their own missions are set 3, soldier fatigue is set 4 (neither approved).
- SPEAR comes from the boss of a tier 3+ district until its scene is made.
- On the battlefield the revolver uses the handgun model.
- PR #88 (paused) edits `storyScript.ts` too; this one only adds scenes.
