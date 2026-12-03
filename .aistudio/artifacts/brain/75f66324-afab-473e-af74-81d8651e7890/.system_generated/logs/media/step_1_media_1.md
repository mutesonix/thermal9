# OVERWATCH // THERMAL-9 — SPEC v2 (Balance + Art/Lighting + Nano Banana)

> ภาคต่อของ Game Design Doc v1 — ใช้คู่กันกับเอกสารเดิม
> Target platform: **Google AI Studio (Build mode)** — TypeScript, current three.js (ไม่ใช่ r128), `@google/genai`
> ตัวเลขทุกตัวในหมวด Balance ผ่านการรัน simulation (TTK / wave pressure / economy) แล้ว — ดูตาราง §B10 สำหรับค่าเป้าหมายตอน playtest

---

## PART A — ปัญหาที่เจอใน v1 (ทำไมต้องแก้)

| # | ปัญหา | ผลในเกม | แก้ใน v2 |
|---|---|---|---|
| A1 | โบนัส Precision ของยศ (+37%) × สายอาชีพ (+16%) **คูณกัน** บน % ความแม่น | ACC ทะลุ 100% (84 × 1.37 × 1.16 ≈ 133%) → ยศสูงยิงไม่พลาด เกมแตก | ใช้ **บวกเป็น percentage point** + cap 95% |
| A2 | PVT ใช้ M4 ได้ ACC 84% ตั้งแต่เริ่ม | ขัดกับ concept "พลทหารยิงพลาดสูง" | Base ACC ปืนลดลงเหลือ 42–68 แล้วให้ยศ/สายเติมขึ้น |
| A3 | ยิงด้วย RPM เต็ม (720 RPM × 44 dmg) ตลอด | DPS ระเบิด ซอมบี้ละลายใน 0.25 วิ | ทหารยิงแบบ **Controlled Burst** ตามจริง; `[R] Fire Discipline` = ปลดเป็น rapid fire ชั่วคราว |
| A4 | Shotgun อยู่ทั้งสาย Machine Gunner และ Breacher | สองสายทับกัน | MG = LMG/HMG อย่างเดียว, Shotgun เป็นของ Breacher |
| A5 | Range bonus สูงสุด +55% ใน corridor ที่ "ไม่มีจุดบอด" | stat ไร้ค่า หรือ Sniper คลุมทั้งแมป | ลด range bonus, ทำ corridor ยาว 130 ม. ให้ range = เวลาที่ได้ยิง |
| A6 | Field Promotion 80 scrap แต่ Recruit 180 | เลื่อนยศถูกกว่าจ้างคน → XP ไร้ความหมาย | ราคาเลื่อนยศไต่ระดับ + ต้องมี XP ≥ 50% ของยศถัดไป |
| A7 | Repair FOB +250 HP แค่ 60 salvage กดได้ตลอด | Spam ซ่อม = ไม่มีวันแพ้ | ราคาไต่ตาม wave, ซ่อมได้เฉพาะช่วงพักระหว่าง wave, สูงสุด 2 ครั้ง/wave |
| A8 | Merge Mk.I→III ต้องใช้ปืนซ้ำ แต่ไม่มีแหล่งได้ปืนซ้ำ | ระบบ Merge ไม่เคยถูกใช้ | ซื้อปืนซ้ำได้ที่ Armory |
| A9 | Barrett / M2HB ไม่มีเงื่อนไขปลดล็อก | ซื้อได้ตั้งแต่ต้น = ข้าม progression | ปลดล็อกตาม wave + ราคาสูง |
| A10 | Attachment เป็น +stat ล้วน ไม่มีข้อเสีย | เลือกอะไรก็เหมือนกัน | ทุกชิ้นมี trade-off / synergy กับกลไกอื่น |
| A11 | UI แสดงทั้ง `ACC 84%` และ `HIT% 100%` | ผู้เล่นงง | แสดงค่าเดียว: **HIT%** (โอกาสเข้าเป้าจริง ณ ระยะปัจจุบัน) |

---

## PART B — BALANCE

### B1. สูตรการต่อสู้ (Combat Formulas) — ต้องอยู่ใน `config/balance.ts` ทั้งหมด ห้าม hardcode

```
hitChance   = clamp( weapon.acc + rank.acc + class.acc(if proficient) + mk.acc
                     + attachments.acc + designatorBonus
                     - offClassPenalty - rangePenalty - debuffs , 5, 95 ) / 100
rangePenalty = 0 ถ้าอยู่ใน effectiveRange; เกินแล้ว -1.5pp ต่อทุก 1 ม. ; ยิงไม่ได้ถ้าเกิน 1.25 × range
armorFactor = max(0.15, 1 - max(0, enemy.armor - pen) / 100)     // armor/pen เป็นสเกล 0–100
crit        = (5 + class.crit) %, critMult = 2.5   // crit = headshot
damage/hit  = weapon.dmg × (1 + mk.dmg%) × armorFactor × (crit ? 2.5 : 1)   // shotgun: ต่อ pellet
fireRate    = controlled: burst / (burst × 60/RPM + pause)  |  rapid: RPM/60
RPM จริง    = weapon.rpm × (1 + sum(RPM bonuses)/100)   // sum RPM bonus cap +60%
reloadTime  = weapon.reload × (1 + sum(reload modifiers)/100)
```
**กฎ stacking:** โบนัสในหมวดเดียวกัน **บวกกัน** แล้วค่อยคูณข้ามหมวด — ห้ามคูณ % ซ้อนในหมวดเดียว
**Caps:** HIT 5–95% · RPM bonus ≤ +60% · PEN ≤ 100 · Crit ≤ 50% · Range bonus ≤ +40%

### B2. ยศทหาร (แทนตาราง §4 เดิม)

| Rank | ยศ | XP สะสม | RPM | ACC (pp) | Range | Field Promotion (salvage) |
|---|---|---:|---:|---:|---:|---:|
| LV.1 | PVT | 0 | +0% | +0 | +0% | — |
| LV.2 | PFC | 90 | +3% | +5 | +3% | 80 |
| LV.3 | CPL | 240 | +6% | +9 | +6% | 140 |
| LV.4 | SGT | 480 | +9% | +13 | +9% | 220 |
| LV.5 | SSG | 840 | +12% | +16 | +12% | 320 |
| LV.6 | LT | 1350 | +15% | +19 | +15% | 450 |
| LV.7 | CPT | 2050 | +18% | +22 | +18% | 600 |

- XP: ผู้ยิงนัดสังหารได้ XP ของศัตรูเต็ม + ทุกนายได้ 30% ของ XP รวมทั้ง wave (ไม่ให้คนถือปืนพกค้างยศ)
- Field Promotion ใช้ได้เมื่อ XP ≥ 50% ของช่วงยศถัดไป (เป็นตัวเร่ง ไม่ใช่ทางลัด)

### B3. สายอาชีพ (เลือกที่ PFC) — โบนัสใช้เฉพาะปืนที่ถนัด

| สาย | ถนัด | RPM | ACC | อื่น ๆ |
|---|---|---:|---:|---|
| Rifleman | AR, SMG | +10% | +6 | Reload −15% |
| Marksman | DMR/Sniper, AR | — | +10 | Range +15%, Crit +15% |
| Machine Gunner | LMG/HMG | +15% | +8 | Reload −20%, กระสุนกด Runner ช้าลง 15% (suppression) |
| Breacher | Shotgun, SMG, Handgun | +12% | +6 | PEN +20, Reload −10% |

**Off-class penalty** (หลังแยกสายแล้วถือปืนนอกสาย): ACC −15pp, Reload +25% — PVT ที่ยังไม่แยกสายไม่โดน
(ตัวอย่างจาก sim: Barrett ในมือ Rifleman SGT ได้ DPS 140 vs Marksman SGT 250 ต่อบอส)

**Perks (CPL+):** สุ่ม 3 ให้เลือก 1 ทุกครั้งที่ถึง CPL / SSG / CPT (สูงสุด 3 perk) — ค่าทุกตัวไม่เกิน +8pp ACC / +10% stat เดียว
- Deadeye: crit +8% · Trigger Discipline: pause ระหว่าง burst −25% · Vulnerability Scan: เป้าที่ตัวเองยิงโดน รับดาเมจจากทุกคน +8% 3 วิ · Sleight of Hand: reload −20%

### B4. ปืน (ค่าทั้งหมด — แทนรายชื่อ §5 เดิม)

| ID | Weapon | Class | DMG | RPM | Burst / Pause | Mag | Reload | ACC | PEN | Range m | Cost | Unlock |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| G19 | Glock 19 Gen5 MOS | Handgun | 24 | 420 | 2 / 0.35s | 15 | 1.6s | 62 | 10 | 25 | starter | W1 |
| M9A4 | Beretta M9A4 | Handgun | 27 | 380 | 2 / 0.35s | 18 | 1.7s | 64 | 12 | 27 | 120 | W1 |
| MP5 | HK MP5A5 | SMG | 22 | 800 | 3 / 0.30s | 30 | 2.2s | 60 | 15 | 30 | starter | W1 |
| VEC | KRISS Vector .45 | SMG | 26 | 1100 | 4 / 0.35s | 25 | 2.0s | 54 | 12 | 24 | 380 | W4 |
| M4 | Colt M4A1 Block II | AR | 44 | 720 | 3 / 0.45s | 30 | 2.4s | 58 | 40 | 45 | starter | W1 |
| AK74 | AK-74M Zenitco | AR | 46 | 650 | 3 / 0.45s | 30 | 2.6s | 55 | 45 | 45 | 300 | W2 |
| H416 | HK416D DEVGRU | AR | 46 | 780 | 3 / 0.42s | 30 | 2.3s | 62 | 42 | 48 | 650 | W6 |
| SPEAR | SIG MCX Spear XM7 | AR | 68 | 600 | 2 / 0.45s | 20 | 2.7s | 60 | 65 | 60 | 1100 | W11 |
| M870 | Remington M870 MCS | Shotgun | 16×8 | 70 | pump | 7 | 3.5s | 58 | 8 | 16 | 220 | W2 |
| BEN | Benelli M4 Super 90 | Shotgun | 15×8 | 220 | 1 / 0.10s | 7 | 3.2s | 56 | 8 | 17 | 600 | W6 |
| SR25 | KAC SR-25 ECC | DMR/Sniper | 110 | 180 | 1 / 0.35s | 20 | 2.8s | 68 | 60 | 75 | 550 | W3 |
| M82 | Barrett M82A1 .50 | DMR/Sniper | 420 | 60 | 1 / 0.60s | 10 | 3.8s | 64 | 95 | 110 | 1400 | W9 |
| M249 | FN M249 SAW Para | LMG/HMG | 40 | 800 | 6 / 0.55s | 100 | 6.0s | 48 | 38 | 50 | 700 | W4 |
| PKM | PKM Pecheneg 7.62 | LMG/HMG | 54 | 650 | 5 / 0.55s | 100 | 6.5s | 46 | 55 | 55 | 1000 | W7 |
| M2 | Browning M2HB .50 | LMG/HMG | 130 | 500 | 5 / 0.70s | 100 | 9.0s | 42 | 90 | 80 | 2200 | W12 |

- **M2HB** เป็นปืนติดฐาน (emplacement) มีได้ 1 กระบอก ต้องเป็น Machine Gunner ยศ SGT+ และอยู่ช่องกลางบังเกอร์
- Starter: M4, MP5, G19 (ทหาร 3 นายแรก) — ซื้อรุ่นซ้ำได้ที่ราคา 120

### B5. Mk (Merge) & Attachments

- Merge: Mk.I + Mk.I → Mk.II · Mk.II + Mk.II → Mk.III
- Mk.II: DMG +12%, ACC +3 · Mk.III: DMG +25%, ACC +6
- ช่อง attachment: Mk.I = 1, Mk.II = 2, Mk.III = 3 — ติดตั้งด้วย **PARTS**

| Attachment | PARTS | ผล | ข้อเสีย / Synergy |
|---|---:|---|---|
| Vortex LPVO | 3 | ACC +8, Range +15% | AR/DMR เท่านั้น; pause ระหว่าง burst +10% |
| Tungsten AP Rounds | 4 | PEN +25 | DMG −8%; ใช้กับ Shotgun ไม่ได้ |
| SureFire 60-Rd Mag | 3 | Mag ×2 | AR เท่านั้น; Reload +35%, ACC −3 |
| SOCOM RC2 Suppressor | 3 | ACC +3, ไม่มี muzzle flash ในภาพ thermal | DMG −5%; **Spitter จะไม่เล็งคนที่ติด suppressor** |
| Geissele Trigger | 2 | RPM +10% (Handgun/DMR: +20%) | — |
| AN/PEQ-15 IR Laser | 2 | ACC +12 ต่อเป้าที่ IR Designator ชี้ | **เห็นลำแสงเลเซอร์เฉพาะโหมด NVG** |

### B6. ศัตรู

| ID | ชื่อ | HP | Armor | Speed m/s | FOB DPS | Salvage | XP | เริ่ม wave | กลไก |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| SHAM | Shambler | 220 | 0 | 1.3 | 6 | 8 | 4 | 1 | — |
| RUN | Feral Runner | 150 | 0 | 4.0 | 5 | 9 | 5 | 3 | วิ่งซิกแซก, hit −10pp |
| RIOT | SWAT Riot Infected | 520 | 55 (หน้า) / 0 (หลัง) | 1.1 | 10 | 22 | 14 | 4 | โล่ด้านหน้า; ระเบิด/A-10 โดนจากบน = armor 25 |
| SPIT | Acidic Bio-Spitter | 300 | 10 | 1.5 | 18/spit ทุก 3 วิ (ระยะ 28 ม.) | 18 | 12 | 6 | ยิงกรดใส่ทหารที่ยิงเยอะสุดและไม่ติด suppressor → ACC −20pp, RPM −30% 5 วิ |
| JUG | Juggernaut Breacher | 18,000 | 70 | 0.8 | 60 | 300 | 150 | 5 | HP < 50% → พุ่งชาร์จ ×2 speed 4 วิ |
| TYR | Omega Siege Tyrant | 56,000 | 75 | 0.6 | 120 | 800 | 400 | 10 | เรียก Shambler 6 ตัวทุก 20 วิ; HP < 40% → armor เหลือ 55 (เกราะแตก) |

- HP ศัตรูปกติคูณ `hpMult(w) = 1 + 0.09(w−1) + 0.004(w−1)²`
- Boss HP: JUG × `(1 + 0.6 × floor((w−5)/10))`, จำนวน JUG = `1 + floor((w−5)/20)` · TYR × `(1 + 0.4 × (w/10 − 1))`
- Parts drop: RIOT 25% → 1, SPIT 30% → 1, JUG 4, TYR 10, จบ wave +1

### B7. Wave

```
count(w)    = round(12 + 4w + 0.15w²)        // wave boss: ลูกน้อง × 0.7
spawnWindow = 20 + 1.0w  วินาที
mix         : SHAM base 1.0 | RUN 0.25 (w≥3) | RIOT min(0.25, 0.06+0.015w) (w≥4) | SPIT min(0.15, 0.04+0.01w) (w≥6)
Boss        : w%10==5 → JUG ; w%10==0 → TYR
Corridor    : ยาว 130 ม., spawn ที่ 125 ม. จากแนวลวดหนาม, ทหารยืนที่ 0 ม.
Clear bonus : 60 + 20w salvage
```

### B8. Supports & Economy

| Support | ค่า |
|---|---|
| `[Q]` 60mm Mortar | 3 นัด, รัศมี 6 ม. (ขอบ 50%), 180 dmg/นัด, PEN 30, flight 2.5 วิ, CD 35 วิ |
| `[E]` A-10 Strafe | แนว 40×6 ม., 30 นัด × 60 dmg, PEN 90, delay 3 วิ, CD 90 วิ |
| `[R]` Fire Discipline | 8 วิ ยิง rapid (RPM เต็มไม่มี pause) แต่ ACC −8; CD 40 วิ |
| IR Designator (LMB ค้าง) | ทหารที่ถึงระยะเปลี่ยนเป้าไปที่ศัตรูในรัศมี 6 ม. รอบจุด; ACC +5 (PEQ-15 +12) |

| Economy | ค่า |
|---|---|
| Salvage เริ่ม | 280 |
| Recruit | 180 + 60 × (จำนวนทหาร − 3), สูงสุด 6 นาย |
| Repair FOB +250 HP | 80 + 10 × wave, เฉพาะช่วงพัก, ≤ 2 ครั้ง/wave |
| FOB max HP | 1000 |

**ความตั้งใจของ economy:** รายได้ถึง wave 10 ≈ 65–70% ของสิ่งที่ "อยากซื้อทั้งหมด" → ผู้เล่นต้องเลือก (จ้างเพิ่ม vs เลื่อนยศ vs ปืนใหม่ vs merge) ไม่ใช่ซื้อครบ

### B9. Airdrop (หลังฆ่าบอส เลือก 1 ใน 3)

น้ำหนัก: Tier-1/Prototype gear 40 · Combat Doctrine 35 · Attachment ระดับสูง 25 — ห้ามเสนอ doctrine ที่มีแล้ว, doctrine สูงสุด 5

| Doctrine | ผล |
|---|---|
| Controlled Pairs | DMG ทั้งหมวด +6% |
| Overwatch Protocol | Range +10%, Marksman crit +5% |
| Combat Reload Drill | Reload −15% |
| Danger Close | Mortar CD −25%, รัศมี +2 ม. |
| Hog Driver | A-10 CD −30 วิ |
| HESCO Reinforcement | FOB max HP +300 และซ่อมเต็มทันที |

Prototype gear ตัวอย่าง: ปืนรุ่นถัดไปที่ Mk.II ฟรี · XM157 Fire Control (attachment: ACC +15, Range +10%, ไม่มีข้อเสีย)

### B10. ค่าเป้าหมายสำหรับ Playtest (จาก simulation)

TTK เดี่ยว (วินาที, ยิงแบบ controlled):

| Matchup | PVT Mk.I | SGT ถนัด Mk.II | CPT ถนัด Mk.III |
|---|---:|---:|---:|
| M4 → Shambler | 2.5 | 1.5 | 1.1 |
| M4 → Riot | 7.0 | 4.2 | 3.2 |
| MP5 → Riot (pen ต่ำ) | 15.2 | 9.0 | 6.9 |
| SR-25 → Riot | 5.3 | 2.7 | 2.4 |
| Glock → Shambler | 5.8 | 3.5 | 2.7 |
| M82 → Juggernaut (W5, คนเดียว) | 123.3 | 62.1 | 50.7 |

Wave pressure (เวลาที่หน่วยต้องใช้ยิง ÷ หน้าต่างเวลาของ wave; build path ปานกลาง ไม่รวม airdrop):

| Wave | 1 | 4 | 7 | 9 | 11 | 13 | 16 | 19 |
|---|---|---|---|---|---|---|---|---|
| Ratio | 0.34 | 0.40 | 0.48 | 0.53 | 0.68 | 0.92 | 1.14 | 1.61 |

- < 0.6 = สบาย/เรียนรู้ · 0.6–0.9 = ตึง · > 1 = FOB เริ่มโดน → wall ตามธรรมชาติราว wave 16–20 ขึ้นกับ airdrop/doctrine
- Boss: JUG W5 ใช้เวลาฆ่า ~41 วิ ขณะที่มันอยู่ใน 55 ม. สุดท้ายก่อนถึงลวด ~69 วิ · TYR W10 ~73 วิ เทียบกับ ~92 วิ → ต้องใช้ Mortar/A-10 + IR designator ถึงจะชนะสบาย (Barrett/M2 ยิงได้ไกลกว่านั้นคือแต้มต่อ)
- ถ้า playtest แล้วเร็ว/ช้ากว่านี้มาก ให้แก้ที่ `count(w)` และ `hpMult(w)` ก่อน อย่าไปแตะปืนทีละกระบอก

---

## PART C — ART DIRECTION: ทำให้ "ดูเหมือนฟุตเทจโดรนจริง"

> **ข้อสังเกตสำคัญ:** จากมุมโดรนสูง ทหาร 1 นายสูงแค่ ~25–40 px บนจอ รายละเอียดโมเดลแทบไม่ถูกมองเห็น
> ความ "จริง" ของฟุตเทจ FLIR มาจาก **(1) เลนส์/มุมกล้อง (2) การจำลองเซ็นเซอร์ความร้อน (3) สภาพแวดล้อมรอบถนน (4) ท่าทาง/การเคลื่อนไหว** — โพลีกอนมาเป็นอันดับท้าย
> ภาพปัจจุบัน: กล้อง FOV กว้าง ถนนบีบเป็นสามเหลี่ยม, ภาพเนียนกริบไร้ noise, ไม่มีเงา, รอบถนนเป็นความว่างเปล่า, สีเป็นแค่ gray-shading ไม่ใช่ thermal

### C1. กล้อง (เปลี่ยนก่อนเรื่องอื่น ได้ผลมากสุด)
- `PerspectiveCamera` **FOV 14–18°** วางไกลขึ้น ให้ภาพเกือบ orthographic แบบเลนส์ซูมโดรน, มุมก้ม 55–65° จากแนวนอน (oblique ไม่ใช่ top-down ตรง)
- Orbit ช้า ±3° รอบจุดเล็ง + gimbal micro-jitter (noise ความถี่ต่ำ แอมพลิจูดเล็ก)
- **เลิกใช้ camera shake แรง ๆ** — โดรนสูง 1.4 กม. ไม่สั่นจากครก; ใช้ sensor whiteout/AGC bloom-out แทน (C2)
- Digital zoom 2 ระดับ (คีย์ `Z`): WFOV / NFOV, มี pixelation เล็กน้อยตอนซูม

### C2. Thermal sensor pipeline (WHOT / BHOT)
**อุณหภูมิแทนแสง:** ในโหมด thermal ไม่ใช้ lighting ปกติ — ทุก mesh มี `temperature` (0–1) แล้ว shader แปลงเป็นค่าความร้อน

| วัตถุ | temp | หมายเหตุ |
|---|---|---|
| ทหาร: ศีรษะ/หน้า, มือ | 0.95 | ส่วนที่ร้อนสุด |
| ทหาร: ลำตัวใต้ plate carrier, หมวก, เป้ | 0.45–0.6 | อุปกรณ์บังความร้อน → เห็นโครงเกราะเป็นเงา |
| ลำกล้องปืน | 0.3 → 1.0 | **ร้อนขึ้นตามจำนวนนัดที่ยิง แล้วเย็นลงแบบ exponential** |
| ซอมบี้ (ทั่วไป) | 0.45–0.6 | ศพเดินได้ "เย็นกว่าคนเป็น" → อ่านออกทันทีในภาพ |
| ถุงกรด Spitter | 0.95 | จุดเด่นให้ตัดสินใจยิงก่อน |
| แกนกลาง Tyrant / ช่องระบายของ Juggernaut | 1.0 | weak point ที่มองเห็น |
| ยางมะตอย | 0.30–0.36 + noise | เก็บความร้อน, เส้นสีถนนเย็นกว่า (emissivity ต่าง) |
| คอนกรีต / HESCO / กระสอบทราย | 0.22–0.28 | |
| หญ้า / ทุ่ง / ต้นไม้ | 0.12–0.2 | ทำเป็น patch ไม่เท่ากัน |
| ซากรถ (เย็น) / รถที่ยังไฟไหม้ / เครื่องปั่นไฟ FOB | 0.2 / 1.0 / 0.8 | |
| เลือด / ศพ / หลุมครก | 0.9 → ค่าพื้น ใน 20–40 วิ | cooling ตามเดิมแต่ใช้กับศพและหลุมระเบิดด้วย |
| รอยเท้า | 0.45 → พื้น ใน 6 วิ | ทิ้งรอยความร้อนตามทางเดิน |

**Post-processing (เรียงตามลำดับ):**
1. Render scene ลง render target ความละเอียด **640×512** (ความละเอียดเซ็นเซอร์ thermal จริง) แล้วขยายด้วย bilinear + Gaussian เบา ๆ (MTF ของเลนส์)
2. **AGC (Automatic Gain Control):** วัดค่าเฉลี่ย/ส่วนเบี่ยงเบนจาก downsample ทุก 0.25 วิ แล้ว stretch contrast; ไฟใหญ่/ระเบิด → ภาพทั้งเฟรมมืดลงชั่วครู่แล้วค่อยปรับกลับ (นี่คือ "แรงสั่น" แบบใหม่)
3. Palette LUT: WHOT (ดำ→ขาว), BHOT (กลับขั้ว)
4. Halo artifact: วงมืดบาง ๆ รอบวัตถุร้อน (unsharp-mask ของเซ็นเซอร์ uncooled)
5. Noise: temporal gaussian 2–3% + fixed-pattern column noise ~1% (ลายเส้นแนวตั้งจาง ๆ)
6. Vignette เบา, ไม่มี chromatic aberration
7. **NUC freeze:** ทุก 60–90 วิ ภาพค้าง 0.2 วิ พร้อมข้อความ `NUC` มุม HUD (พฤติกรรมของกล้อง thermal จริง)

### C3. NVG mode (Gen-3)
โหมดนี้ใช้ **แสงจริง**:
- Moonlight: `DirectionalLight` ความเข้ม ~0.08 + **เงา PCFSoft 2048** · Ambient/Hemisphere ต่ำมาก
- IR illuminator ของโดรน: `SpotLight` ตามกล้อง, กรวยแคบ, falloff นุ่ม
- Muzzle flash / ระเบิด: `PointLight` สั้น ๆ (≤ 6 ดวงพร้อมกัน, ใช้ pool)
- Post: luminance → phosphor สีเขียว P43 (`#031a07` → `#9dff8a`), noise scintillation 5–8%, bloom รัศมีใหญ่รอบจุดสว่าง (NVG halo), autogain washout เมื่อมีแสงจ้า
- ลำแสง AN/PEQ-15 มองเห็นเป็นเส้นในโหมดนี้เท่านั้น

### C4. สภาพแวดล้อม (ตอนนี้รอบถนนว่างเปล่า — ตัวทำลายความจริงอันดับ 2)
- พื้นนอกถนน: ไหล่ทางดิน, ร่องระบายน้ำ, ทุ่งหญ้าเป็น patch, แนวต้นไม้ (InstancedMesh)
- เสาไฟฟ้า + สายไฟหย่อน (ในภาพ thermal เห็นเป็นเส้นบาง), เสาไฟถนนดับ
- รถพลเรือนทิ้งไว้หลายแบบ, ซากรถทหารไหม้, เศษซาก, หลุมบ่อ, รอยแตกถนน, คราบน้ำมัน (decal)
- FOB: HESCO barrier, กระสอบทราย, ลวดหนาม concertina, MRAP จอด (เครื่องยนต์อุ่น), เครื่องปั่นไฟ (ร้อน), เต็นท์
- ศพ/หลุมระเบิด **ค้างอยู่และเย็นลง** แทนการหายไป (มี cap จำนวน + fade ตัวเก่าสุด)

### C5. โมเดล 3D

**Option A — Procedural v2 (AI Studio ทำเองได้ทั้งหมด):**
- สัดส่วนคนจริง 7.5 หัว, ใช้ `CapsuleGeometry` / `LatheGeometry` แทนกล่อง, ขอบ bevel (ห้ามมี BoxGeometry เปลือย ๆ เป็นส่วนร่างกาย)
- ทหาร: ขา (ต้นขา/หน้าแข้ง/รองเท้าแยก joint), สะโพก + belt, ลำตัว + plate carrier แผ่นหน้า/หลัง + pouches, เป้, คอ, หัว + หมวก FAST + NVG mount, แขนท่อนบน/ล่าง/มือ จับปืนสองมือ
- ซอมบี้: หลังค่อม, หัวเอียง, แขนห้อยไม่เท่ากัน, ขาลาก — ใช้สัดส่วนต่างกันต่อประเภท; Riot ถือโล่ + หมวกปิดหน้า; Spitter ท้องบวม + ถุงกรดเรืองแสง; Juggernaut ตัวหนาเกราะซ้อน; Tyrant สูง 3–4 เท่าคน
- Animation: walk cycle ที่มี weight shift + สะโพกโยก, ซอมบี้ลากขา/กระตุก, ทหาร idle หายใจ + ส่ายปืนเล็ก ๆ ตอนเล็ง, recoil, reload (ก้ม + ดึงแม็ก)
- Performance: ซอมบี้ทั่วไปใช้ **InstancedMesh ต่อชิ้นส่วน** หรือ merge geometry ต่อตัว; เป้าหมาย 150 ตัวบนจอที่ 60 fps

**Option B — GLB จริง (แนะนำถ้าต้องการความจริงระดับถัดไป):**
- ตัวละคร + animation จาก Mixamo (soldier, zombie walk/run/attack) หรือโมเดลที่สตูดิโอปั้นเอง; export GLB ไว้ใน `/public/models/`
- หรือ pipeline AI: Nano Banana เจน concept turnaround → image-to-3D (Tripo / Hunyuan3D) → Mixamo auto-rig
- โค้ด: `GLTFLoader` + `SkeletonUtils.clone` + `AnimationMixer`, ใส่ shader thermal เดียวกับ Option A
- โค้ดต้องรองรับ fallback เป็น Option A อัตโนมัติถ้าไฟล์ GLB โหลดไม่ได้

---

## PART D — NANO BANANA (กราฟิกในเกม)

### D1. ใช้ทำอะไร
| Asset | จำนวน | โหมด |
|---|---|---|
| รูปติดบัตรทหาร (portrait) | pool 24 หน้า + เจนเพิ่มตอน recruit | static pool / live |
| รูปทหารหลังเลื่อนยศ (CPL, LT) | ≤ 2 ต่อนาย | live (image **edit** จากรูปเดิม รักษาหน้าเดิม) |
| การ์ดปืน (Armory) | 15 | static |
| การ์ด intel บอส / ศัตรู | 6 | static |
| การ์ด airdrop / doctrine | ~12 | static |

### D2. สถาปัตยกรรม
- `services/imageGen.ts` ใช้ `@google/genai` → `ai.models.generateContent({ model: IMAGE_MODEL, contents, config: { responseModalities: ['IMAGE'] } })` อ่านภาพจาก `inlineData` (base64)
- `IMAGE_MODEL = 'gemini-3.1-flash-image'` (Nano Banana 2) — ตั้งเป็น constant เปลี่ยนเป็น `gemini-3-pro-image` (Pro) หรือ `gemini-3.1-flash-lite-image` (ถูกสุด) ได้
- ขอขนาดเล็กสุดที่รองรับ แล้ว downscale ด้วย canvas เป็น JPEG 256×256 (portrait) / 512×256 (ปืน) ก่อนเก็บ
- Cache ใน **IndexedDB** key = hash(prompt + model) — ห้ามเจนซ้ำ
- Queue ทีละ 1 request, timeout 30 วิ, ถ้า error/ถูกปฏิเสธ → fallback เป็น procedural SVG silhouette ทันที (เกมต้องไม่ค้าง)
- **Asset Forge** (หน้า dev ซ่อน, เปิดด้วย `?forge=1`): ปุ่มเจน asset static ทั้งหมด, preview, เจนใหม่ทีละใบ, export เป็น zip/JSON เพื่อ commit ลง `/public/assets/` → เกมจริงโหลดจากไฟล์ ไม่ต้องเรียก API
- `ASSET_MODE = 'static' | 'live'` — ค่า default `static`

### D3. Style lock (ให้ทุกภาพเข้ากับ HUD)
- เจนเป็น **ขาวดำ grayscale** เสมอ แล้วในเกมย้อมสีตามโหมดกล้องด้วย CSS filter / canvas (WHOT ขาว-อำพัน, BHOT กลับขั้ว, NVG เขียว) + scanline + grain overlay
- ห้ามมีตัวหนังสือ, โลโก้, ธงชาติ, ชื่อจริงบนเครื่องแบบ ในภาพ (UI ใส่ชื่อเอง)

**Portrait template:**
```
Military personnel dossier photograph, head and shoulders, 3/4 view, {age}-year-old {ethnicity} {gender} soldier,
{features}, wearing {uniform_detail}, short practical haircut, neutral tired expression,
hard on-camera flash, dark grey seamless backdrop, black and white, high contrast, fine film grain,
photojournalistic realism, no text, no insignia text, no flags, no logos.
```
สุ่ม `{age}` 19–42, `{ethnicity}` หลากหลาย, `{features}` (stubble / scar on chin / freckles / glasses / sunburnt …), `{uniform_detail}` (multicam combat shirt with plate carrier / FAST helmet pushed back / headset around neck …)

**Promotion edit (ส่งรูปเดิมเข้าไปด้วย):**
```
Same person, same face and identity, same framing and lighting. Make them look more battle-hardened:
{edit}. Keep black and white, film grain, no text.
```
`{edit}`: CPL → "dust and grime on face, a small healed cut on the cheek" · LT → "weathered skin, thousand-yard stare, worn helmet scuffs"

**Weapon card template:**
```
Studio product photograph of a {weapon full name} {configuration}, exact side profile facing right,
centered, entire weapon visible, matte black background, soft rim light outlining the silhouette,
black and white, sharp detail, no hands, no text, no watermark.
```

### D4. ข้อควรระวัง
- โมเดลภาพอาจวาดรายละเอียดปืนผิดรุ่น หรือปฏิเสธบาง prompt ที่เป็นอาวุธ → ตรวจทุกใบใน Asset Forge ก่อน export และมี SVG fallback
- ค่าใช้จ่าย Nano Banana 2 ประมาณ 1.5 บาท/ภาพที่ 0.5K และ ~2.2 บาท/ภาพที่ 1K ($0.045 / $0.067 ที่ ~33 บาท/USD) → ชุด static ~35 ภาพ ≈ 50–80 บาท จ่ายครั้งเดียว; โหมด live ต่อเกม 1 รอบอาจเพิ่ม ~20–40 บาท
- ชื่อ/ภาพปืนยี่ห้อจริงใช้ได้สำหรับ prototype ส่วนตัว — ถ้าจะขายเชิงพาณิชย์ต้องเปลี่ยนชื่อหรือขอ license (เกมส่วนใหญ่เปลี่ยนชื่อ)
