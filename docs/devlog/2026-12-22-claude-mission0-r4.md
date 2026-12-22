# 2026-12-22 · claude · Mission 0 round 4

**สรุป (ไทย):** ชาวบ้านเลี้ยวเข้าถนนขวางที่สี่แยก แล้วค่อยหายเมื่อออกนอกกล้อง (ไม่วาบหายต่อหน้า) มีทั้งผู้หญิงผู้ชายที่สูงต่างกัน และมีคนสะดุดกลิ้งหรือล้มแล้วลุกขึ้น ตำรวจขยับเนียนขึ้น (กรองตำแหน่งกับการหันตัว ไม่สลับท่าไปมา) ธนาสูงกว่าดาว เพิ่มหมอกลอยต่ำตามถนน และหัว HUD เปลี่ยนจาก WAVE 1/3 เป็นชื่อสถานที่

## Changes
- `mission0Decor.ts`: civilians turn onto the cross street (their own side) before the roadblock and are removed only when out of the drone camera's view (`Mission0DecorFrame.camera`); no new ones from the roadblock fight on. Heights: women 0.92–0.97, men 0.99–1.06. Random trips: forward `roll` (UAL `Roll`) or a fall (`death`) then a reversed clip to get up. 40 drifting low fog sheets (instanced, alpha in both A and G so FLIR and NVG see it).
- `psxHumanRig.ts`: `roll` clip, `reverse(speed)`, `clipSeconds()`.
- `DroneRenderer.ts`: PSX operators (Thana + police) use a smoothed measured velocity, idle/move hysteresis, a 0.35 s hold between clips, rate-limited turning, clip speed from real ground speed; Thana 1.06, female police 0.95, Dao 0.93.
- `mission0.ts` / `Mission0Hud.tsx`: `MISSION0_STAGE_PLACE` header (ลานจอดรถโรงพยาบาล / ถนนเลียบแม่น้ำกาง / สี่แยกรถตำรวจ / จุดรับ ฮ.) instead of WAVE n/3; "(Wave n)" dropped from the objectives (Tawan moved wave progress to days; Mission 0 is one continuous escape, so it shows no counter).

## Verify
Screenshots of start / wave 1 (people turning at the corner) / roadblock; `check-mission0` OK; lint + build OK.
