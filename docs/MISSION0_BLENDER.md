# แก้ฉาก Mission 0 ใน Blender

เกมอ่านแมพ Mission 0 จากไฟล์ **`public/models/mission0/layout.glb`** เกมใช้แค่ **ชื่อ ตำแหน่ง การหมุน และขนาดกล่อง** ของแต่ละ object ส่วนกล่องสีๆ ในไฟล์เป็นแค่ตัวแทนให้เห็นใน Blender เกมไม่ได้เอาไปวาด

- ถ้าในไฟล์มี object ประเภทไหน (เช่น `CAR_`) อยู่อย่างน้อย 1 ชิ้น ประเภทนั้นทั้งหมดจะมาจากไฟล์ ถ้าไม่มีเลย เกมจะใช้ของเดิมในโค้ด
- ถ้าตั้งชื่อผิด เกมจะ **ไม่พัง**: ชิ้นนั้นถูกข้ามไป และจะขึ้นกล่องคำเตือนสีส้มที่มุมซ้ายล่างตอนเข้า Mission 0 (เฉพาะตอนรัน dev) ข้อความเดียวกันจะขึ้นใน console ด้วย

## ขั้นตอน

1. Blender: **File › Import › glTF 2.0** แล้วเลือก `public/models/mission0/layout.glb`
2. ย้าย หมุน copy (Shift+D) ลบ หรือเปลี่ยนชื่อ object ได้ตามตารางข้างล่าง
   - **ห้าม Apply Transform (Ctrl+A)** กับรถ คน เสาไฟ จุดเกิด พลุ และ ASSET_ เพราะเกมอ่านตำแหน่งจากจุด origin ของ object ถ้า apply ไปแล้ว ทุกชิ้นจะไปกองอยู่ที่ศูนย์กลาง (ส่วนตึก PROP_ NAV_ COL_ จะ apply ก็ได้ เพราะเกมอ่านจากกล่อง)
3. **File › Export › glTF 2.0** โดยตั้งค่าดังนี้
   - Format: **glTF Binary (.glb)**
   - Include: เลือกทั้งหมด ไม่ต้องติ๊ก *Selected Objects*
   - Transform: ติ๊ก **+Y Up** ไว้ (เป็นค่าเริ่มต้นอยู่แล้ว)
   - เซฟทับที่ `public/models/mission0/layout.glb`
4. ตรวจไฟล์ด้วย `bun run m0:check` คำสั่งนี้บอกคำเตือนทั้งหมดและบอกว่าแมพต่างจากเดิมตรงไหน
5. Refresh หน้าเกม (`?mission0=1` เข้า Mission 0 ตรงๆ)
6. ทดสอบว่ายังเล่นจบได้: `npx tsx scripts/check-mission0.ts` (จำลองเล่นทั้งด่านบนไฟล์นี้)

ถ้าอยากกลับไปใช้แมพเดิมในโค้ด ให้รัน `bun run m0:export` (เขียนไฟล์ใหม่จากโค้ด) หรือลบ `layout.glb` ทิ้งก็ได้

## ทิศทาง

- จุด origin ของ Blender อยู่กลางถนนใหญ่ (x = 0)
- ทีมวิ่งไปทาง **+Y** ของ Blender เริ่มจากลานจอดรถโรงพยาบาล (Y ≈ −26) ไปสี่แยกตำรวจ (Y ≈ +24) แล้วไปจุดลง ฮ. (Y ≈ +42)
- ด้านหน้าของรถ คน และเสาไฟ = แกน **−Y ของ object** (ตอน import จะเห็นเป็นก้อนเล็กๆ ยื่นออกมา) หมุนเฉพาะรอบแกน Z
- เส้นสีเหลือง `REF_team_route` คือทางที่ทีมเดิน ห้ามวางรถขวางเส้นนี้

## ชื่อ object

Blender เติม `.001` `.002` ท้ายชื่อตอน copy ได้เลย เกมตัดส่วนนี้ทิ้งเอง ส่วน `+` ใช้คั่นตัวเลือกเสริม

| ชื่อ | คืออะไร | อ่านอะไรจาก object |
|---|---|---|
| `CAR_<รุ่น>` `+fire` `+wreck` `+v<n>` | รถ (`+fire` = ไฟไหม้, `+wreck` = ซากเอียง, `+v2` = คันที่ 2 ใน traffic pack) | ตำแหน่ง + การหมุน (ขนาดมาจากโมเดลจริง) |
| `BLDG_brick` / `BLDG_metal` / `BLDG_paint` `+f<mask>` `+s<seed>` | ตึก (`+f` = ด้านที่มีหน้าต่าง 1:+x 2:−x 4:ด้านหลังทีม 8:ด้านหน้าทีม รวมกันได้ ไม่ใส่ = ทุกด้าน, `+s` = ลายตึก) | กล่อง (กว้าง × ยาว × สูง) หมุนได้ทีละ 90° |
| `PROP_cone` `PROP_jersey` `PROP_barrier` `PROP_bollard` `PROP_planter` `PROP_wall` … `+v<n>` `+tipped` | กรวย แผงกั้น เสากั้น กำแพง (`+tipped` = กรวยล้ม) | กล่อง + การหมุน |
| `FURN_lamp` `FURN_trafficlight` `FURN_busstop` `FURN_dumpster` `FURN_trashcan` | เสาไฟ (มีไฟส่องบางต้น) ไฟจราจร ป้ายรถเมล์ ถังขยะ | ตำแหน่ง + การหมุน |
| `ASSET_<ไฟล์>` `+solid` `+hot` | โมเดล .glb อะไรก็ได้ใน `public/models/mission0/` เช่น `ASSET_dumpster_full_lid_open` หรือ `ASSET_cars/2015_mazda2` (`+solid` = เดินชนได้, `+hot` = ร้อนในกล้อง thermal) | ตำแหน่ง ความสูง การหมุน และ scale (1 = ขนาดจริงของไฟล์) |
| `NAV_<อะไรก็ได้>` | พื้นที่ที่คนและซอมบี้เดินได้ (กล่องเขียวใส) ทุกคนเดินได้เฉพาะในกล่องเหล่านี้ กล่องที่ต่อกันต้อง **ซ้อนกันอย่างน้อย 2 ม.** ไม่งั้นเดินข้ามรอยต่อไม่ได้ | กล่อง ห้ามหมุน |
| `COL_<อะไรก็ได้>` | กำแพงล่องหน กันไม่ให้เดินทะลุ (ไม่วาดในเกม) | กล่อง + การหมุน |
| `SPAWN_W1` / `SPAWN_W2` / `SPAWN_W3` + ลูก `MOUTH` | จุดที่ซอมบี้โผล่ใน wave 1/2/3 (wave 3 ใช้ทั้ง W2 และ W3) ส่วน `MOUTH` ที่เป็นลูก (parent) คือจุดที่ซอมบี้วิ่งไปหาก่อน | ตำแหน่ง |
| `SQUAD_SAK` `SQUAD_COP` `SQUAD_Character_17_Police` `SQUAD_Character_17_Female_Police` | ที่ยืนของจ่าศักดิ์ ตำรวจที่ตายใน wave 2 และตำรวจคนอื่นๆ ที่ด่าน (ใช้ชื่อโมเดลใน Characters_PSX) | ตำแหน่ง |
| `FLARE` | พลุไฟบนถนนรอบจุดลง ฮ. | ตำแหน่ง |
| `FIRE` | กองไฟ เช่นไฟบนดาดฟ้า (รถ `+fire` มีไฟของมันเองอยู่แล้ว) | ตำแหน่ง ความสูง และความกว้าง (= ขนาดไฟ) |
| `REF_…` `GROUP_…` | ตัวช่วยดู (ถนน ทางเท้า ทางเดินทีม จุดลง ฮ.) และโฟลเดอร์จัดกลุ่ม เกมไม่อ่าน | — |

รุ่นรถที่ใช้ได้: `2005_nissan_march` `2005_toyota_hiace` `2006_isuzu_elf` `2010_toyota_prius` `2015_mazda2`
`2016_toyota_crown_police` `2017_toyota_rav4` `2022_toyota_esquire` `2027_mercedes-benz_gls_facelift_low_poly`
`toyota_hiace_ambulance` `daf_trailer` `toyota_aeroace` `pack_car` `pack_van` `pack_truck`

## วางโมเดลของตัวเอง (ASSET_)

1. ใส่ไฟล์ `.glb` ไว้ใน `public/models/mission0/` (ถ้าไฟล์ใหญ่ให้บีบอัดก่อนด้วย `gltf-transform` ตามที่ทำกับรถ)
2. ใน Blender เพิ่ม **Empty** (Add › Empty › Plain Axes) แล้วตั้งชื่อ `ASSET_<ชื่อไฟล์ไม่ต้องมี .glb>`
3. ถ้าอยากเห็นโมเดลจริงใน Blender ให้ import โมเดลเข้ามาแล้วลากเป็นลูกของ Empty นั้น (ลูกของ `ASSET_` เกมไม่อ่าน) แต่ตอนเข้าเกม โมเดลจะถูกวางให้กึ่งกลางฐานอยู่ตรงจุดของ Empty
4. ย้าย หมุนรอบแกน Z หรือ scale ที่ตัว Empty

## สิ่งที่ยังอยู่ในโค้ด (ยังไม่ได้ย้ายมาไฟล์นี้)

แนวถนน city-kit, เส้นทางทีม, จุดลง ฮ., ลังไม้, ฝาท่อไอน้ำ, กระสอบทรายที่วางตอนเตรียมรับมือ และไฟไซเรนบนรถตำรวจ (ไฟพวกนี้อยู่ที่ตำแหน่งเดิมของรถตำรวจ ถ้าย้ายรถตำรวจออกไปไกล ไฟจะไม่ตามไปด้วย)

---
For agents: parser `src/game/mission0Layout.ts` (pure, reads only the GLB JSON chunk; `setMission0Layout` / `loadMission0Layout`), consumers in `src/game/mission0.ts` (`mission0Vehicles`, `mission0Posts`, `mission0Furniture`, `mission0Flares`, `mission0Assets`, `buildMission0Arena`). Once `layout.glb` exists it wins over the hand-made data in `mission0.ts`. After changing the hand-made layout in code, run `bun run m0:export`, or the GLB will keep the old map.
