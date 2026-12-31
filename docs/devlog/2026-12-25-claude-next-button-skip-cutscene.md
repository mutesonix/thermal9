# Bigger "next" button and a skip for the cutscene after Mission 0
- Date: 2026-12-25
- Agent: claude
- Branch / PR: claude/project-thread-k2pz7p
- สรุป: ปุ่ม "ต่อไป" ในการสอนและบทสนทนาใหญ่ขึ้น เป็นสีเหลืองทั้งปุ่ม มีแสงกะพริบ และกด Enter / Space ได้ ส่วนคัตซีนหลัง Mission 0 กดข้ามได้ทุกช่วงด้วยปุ่มมุมขวาบนหรือ Esc

## What changed
- New `NextButton`: large amber button with a moving arrow and its key. Used by the button guide, story dialogue and the two "go on" buttons in Mission 0.
- Guide: Enter presses it. In cards that are only read, the arrow at the lit block stands still, and a tap outside the button flashes the button.
- Dialogue: outlined "แสดงทั้งหมด" while the line is typed out, solid "ต่อไป" when it can move on, "จบบทสนทนา" on the last line.
- Mission 0 ending: "ข้ามคัตซีน" button and Esc work in the crash, black-out, narration and intro clips. It fades to black and goes to the FOB, with the same save state as watching to the end.
## Why
- Tawan, 2026-12-25: the tutorial's next button should be easier to see, and the cutscene after Mission 0 should be skippable.
## Files
- `src/components/{NextButton,Guide,StoryScene,Mission0Hud}.tsx`, `src/index.css`
## Tested
- `bun run lint`, `bun run build`.
- Headless Chrome, 1440x860 and 844x390 touch: guide steps in the FOB, the first Mission 0 dialogue, and skipping. On PC: crash, narration and intro clips with Esc; crash, black-out and intro clips with the button. On the phone size: crash, black-out and intro clips with the button. The test jumped straight to the cutscene.
## Open issues / next steps
- Not tried on a real phone.
