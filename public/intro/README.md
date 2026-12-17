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

Title card: shot5 plays once, then holds on `shot5-last.jpg` (its last frame) with animated smoke and lightning
(src/components/TitleFx.tsx) behind the logo, waiting for any key/click. Credits, claims and copyright: src/game/credits.ts.
After replacing shot5, refresh the held frame:
`ffmpeg -sseof -0.2 -i shot5.mp4 -frames:v 1 -q:v 2 shot5-last.jpg`
