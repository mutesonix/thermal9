# Mid-mission events: one question on the way

- Date: 2026-12-30
- Agent: claude
- Branch/PR: claude/project-thread-l6qk9s, #111

## สรุป
ราว 6 ใน 10 ภารกิจมีเหตุการณ์ระหว่างทาง 1 ครั้ง ทีมหยุด เกมรอให้ผู้เล่นเลือกว่าจะเข้าไปยุ่งหรือไปต่อ มี 6 แบบ: คนเคาะกระจก รถพยาบาล ทหารหน่วยอื่นบาดเจ็บ พลเรือนถูกกัด ป้อมตำรวจ และสัญญาณวิทยุของหมอพิม

## What changed
- `events.ts`: six events, their text and numbers, a seeded roll (a reload brings the same one) and where each stands on the map. They go round before any repeats. None on the first mission of a campaign district or Endless run, the Hive recon and the optional missions.
- Rescue and Demolition 80%, Intel 45% (it already stops at every find). Endless: the matching ops.
- The team halts, new contacts wait until the street is quiet (8 s at most), then the whole sim waits for the answer. A flood / fire clock stands still while the team is halted.
- Someone knocking: hold 25 s for Salvage or a recruit. Ambulance: 2 medkits, the alarm brings a pack. Wounded soldier: costs a medkit, fights along until the end (marked `guest`: no XP, not on the squad, not counted as our loss). Bitten civilian: walks along 14 s, then tells where they come from (7% fewer infected on the district's days left; Endless: Salvage) or turns among the team; never kills by itself. Police box: magazines and 2 grenades, and the Riots inside wake up. Dr. Pim's radio: hold 20 s for a short call; three calls, each only after the intel files it leans on. Calls do not count as intel.
- The result screen has a line on how it went; Sak has something to say when the knocking was passed by.
- Each has its own thing on the map (`render/eventProps.ts`), placed on the side of the street the drone can see. Its block carries `event: true`: solid for the nav grid, skipped by the map builders.
- Existing headless scripts set `engine.autoEvent`; without it a sim waits at the question forever.

## Why
Set 3 of the mission variety plan Tawan approved: testers found missions repetitive.

## Files
`src/game/{events,engine,campaign,sideops,arena,types}.ts`, `src/components/{EventPanel,SideOps,SearchMarks,Reports}.tsx`, `src/App.tsx`, `src/art/opGlyphs.tsx`, `src/render/{eventProps,DroneRenderer}.ts`, `scripts/check-events.ts` and `autoEvent` in six older scripts

## Tested
- `bun run check:events`: rolls (68% of eligible ops), every event on every op with both answers, saves, old saves, what each hands over. Then win rates on days 4, 6, 9 and 13 with a squad nobody helps (8 to 12 fights each, so rough): no event 88 to 100%, getting involved 63 to 100%, never unwinnable. Hardest: police box and knocking on Rescue, days 9 and 13. No more infected at once than without an event (`CROWD`).
- First numbers were too hard (police box 25 to 63% from day 6), so its Riots are fewer and weaker and the ambulance's pack comes instead of the next contacts, not on top.
- `sim:campaign`, 2 campaigns: every operation won. check:sideops, check:conditions rules, check:search, check:medic, check:playtest, check:districts, lint, build.
- Browser (software rendering) at 1366x768 and 844x390. Not tried on a real phone.
