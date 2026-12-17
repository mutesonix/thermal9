# Intro media slots

The game intro (src/components/IntroSequence.tsx) plays 5 shots. For each shot, put ONE file here:

| slot  | caption (Thai)                       | suggested picture                                  |
|-------|--------------------------------------|----------------------------------------------------|
| shot1 | วันที่ 9 การระบาดถึงใจกลางเมือง       | city skyline at night, power out, fires            |
| shot2 | ผู้รอดชีวิตยังติดอยู่ข้างใน           | flashlight in a window, hospital/harbour           |
| shot3 | ฝูงผู้ติดเชื้อมีรังอยู่กลางเมือง      | horde in thermal (white-hot), a glowing hive       |
| shot4 | MQ-9 ISR-04 ขึ้นบินเหนือเมือง        | drone take-off / drone over the city               |
| shot5 | Operation Reclaim                    | soldiers at a FOB, title card background           |

Names: `shot1.mp4` (preferred, muted, about 5 s, 1920x1080) or `shot1.webp` / `shot1.jpg`.
A missing file shows a drawn placeholder, so slots can be filled one at a time.
Captions and timing are in INTRO_SHOTS at the top of IntroSequence.tsx.
