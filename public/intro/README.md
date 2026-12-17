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

Title card: `title-loop.mp4` (shot5 played forward then backward, 10 s, seamless loop) sits behind the logo
(`/brand/thermal9-logo-white.svg`) and waits for any key/click. Credits, claims and copyright: src/game/credits.ts.
Rebuild the loop after replacing shot5:
`ffmpeg -i shot5.mp4 -filter_complex "[0:v]split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[v]" -map "[v]" -an -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart title-loop.mp4`
