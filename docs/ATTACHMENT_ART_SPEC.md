# THERMAL 9 · ภาพของแต่งปืน (attachment) สำหรับระบบ Gunsmith

ภาพทุกชิ้นจะถูกวางลงบนรูปปืนอัตโนมัติ ด้วยจุดยึด (mount point) ของปืนแต่ละกระบอก ของแต่งชิ้นเดียวจึงใช้ได้กับทุกปืนที่มีช่องนั้น
ขอให้ทุกภาพทำตามกติกาเดียวกัน ระบบจะได้วางตำแหน่งและขนาดให้ถูกเอง

## กติกาเดียวกันทุกภาพ
1. **มุมข้างตรง 90°** แบบเดียวกับรูปปืน ระดับสายตา ไม่มีมุมก้มเงย ไม่มีเพอร์สเปกทีฟ (เหมือนภาพ orthographic)
2. **ด้านหน้า/ปากกระบอก หันไปทางขวา** เสมอ
3. **โทน thermal white-hot** ขาว-เทาแบบรูปปืน พื้นหลังดำหรือเทาเข้มก่อนตัด ไม่มีสี ไม่มีเงาตกกระทบ
4. **ตัดพื้นหลังออกเป็น PNG โปร่งใส** ตัดชิดขอบชิ้นงาน เหลือขอบใสไม่เกิน 4 px
5. **สเกลเดียวกันทุกชิ้น: 3 px ต่อ 1 มม.** ของจริง (ตารางด้านล่างคำนวณให้แล้ว คลาดได้ ±10%)
6. **ฐานยึดต้องแนบขอบภาพ** ตามตาราง: กล้อง/เลเซอร์/ไฟ ฐานรางอยู่ขอบล่าง · ด้ามจับหน้า ฐานอยู่ขอบบน · แม็ก ปากแม็กอยู่ขอบบน · ปลายกระบอก ด้านที่ขันเข้ากับลำกล้องอยู่ขอบซ้าย
7. ตั้งชื่อไฟล์ตาม id เช่น `socom_rc2.png` แล้ววางไว้ที่ `D:\THERMAL\addmodel\attachments_src\`

## ชิ้นที่ติดบนตัวปืน (14 ชิ้น)
| ช่อง | id (ชื่อไฟล์) | ของจริง | ยาวประมาณ | ขนาดภาพ (กว้าง px) | ฐานยึดอยู่ขอบ |
|---|---|---|---|---|---|
| Optic | `t2_reddot` | Aimpoint T-2 + mount สูง | 70 มม. | ~210 | ล่าง |
| Optic | `eotech_exps3` | EOTech EXPS3 | 100 มม. | ~300 | ล่าง |
| Optic | `g33_combo` | EXPS3 + แว่นขยาย G33 ต่อกันด้านหลัง (G33 อยู่ซ้าย) | 230 มม. | ~690 | ล่าง |
| Optic | `lpvo` | Vortex Razor 1-6 บน mount | 260 มม. | ~780 | ล่าง |
| Optic | `xm157` | XM157 fire control (กล่องใหญ่) | 210 มม. | ~630 | ล่าง |
| Muzzle | `a2_comp` | A2 birdcage | 57 มม. | ~170 | ซ้าย |
| Muzzle | `warcomp` | SureFire WarComp | 60 มม. | ~180 | ซ้าย |
| Muzzle | `socom_rc2` | SOCOM RC2 suppressor | 160 มม. | ~480 | ซ้าย |
| Muzzle | `hyperion` | CGS Hyperion suppressor | 180 มม. | ~540 | ซ้าย |
| Rail | `peq15` | AN/PEQ-15 กล่องเลเซอร์ | 110 มม. | ~330 | ล่าง |
| Rail | `m600` | SureFire M600 ไฟฉาย + mount | 140 มม. | ~420 | ล่าง |
| Underbarrel | `vfg` | BCM vertical grip | สูง 100 มม. | สูง ~300 | บน |
| Magazine | `pmag40` | PMAG 40 (โค้ง) | สูง 250 มม. | สูง ~750 | บน |
| Magazine | `surefire_60` | SureFire 60-rd (quad stack) | สูง 210 มม. | สูง ~630 | บน |

## ชิ้นที่อยู่ข้างในปืน (5 ชิ้น · ใช้เป็นรูปการ์ดเท่านั้น ไม่ติดบนปืน)
ภาพสี่เหลี่ยมจัตุรัส **512×512** ชิ้นงานอยู่กลางภาพ มุมเอียง 3/4 ได้ โทน thermal เหมือนกัน พื้นโปร่งใส
`polish_trig`, `geissele` (ชุดไกปืน) · `m855`, `tungsten_ap`, `mk318` (กระสุน 3-5 นัดวางเรียง หรือกล่องกระสุน)

## Prompt ตั้งต้นสำหรับ Nano Banana
> Product photo of a [ITEM, e.g. "SOCOM RC2 rifle suppressor"], perfect side profile at 90 degrees, orthographic, eye level, front end pointing right, thermal imaging white-hot look: glowing white and light grey metal on a pure black background, no colour, no cast shadow, sharp edges, centred, full object visible, high detail.

ส่งเป็นชุดเล็กก่อนก็ได้ครับ (เช่น ช่อง Muzzle 4 ชิ้น) ผมจะลองวางบนปืนให้ดูก่อน ถ้าต้องปรับกติกาจะได้รู้เร็ว

## แปลงไฟล์เข้าเกม (ผมทำเอง)
ถ้ารูปมีโลโก้ยี่ห้อ หรือแม็กวางนอน: `python -I scripts/prep-attachment-src.py` ก่อน (ลบโลโก้ ตั้งแม็ก) แล้ว `python -I scripts/cutout-attachments.py` อ่าน `addmodel/attachments_src/<id>.png|jpg` → ตัดขอบ, ปรับขนาดเป็น 3 px/มม. พอดี → `public/assets/attachments/<id>.webp` และเขียนรายชื่อลง `src/config/attachmentArt.json` ชิ้นที่มีรูปจะขึ้นบนปืนเองทันที ไม่ต้องแก้โค้ด (พื้นดำล้วนก็ได้ สคริปต์ทำพื้นใสให้)
