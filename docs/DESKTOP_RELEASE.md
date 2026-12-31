# THERMAL-9 — PC Desktop Build & Auto-Updater Guide

คู่มือสำหรับสร้างไฟล์ติดตั้งเกมบน **Windows PC (`.exe`)** พร้อมระบบ **ปุ่ม Update ในเกม** สำหรับส่งให้ Tester เล่น (ไม่ต้องลง Rust ในเครื่องตัวเอง — ให้ GitHub Actions สร้างให้อัตโนมัติ)

---

## 1. ตั้งค่าครั้งแรกครั้งเดียว (Signing Key สำหรับ Auto-Update)

ระบบ Auto-Updater ของ Tauri v2 บังคับให้ไฟล์อัปเดตต้องมีลายเซ็น Ed25519 เพื่อป้องกันไฟล์ปลอม (ฟรี ไม่มีค่าใช้จ่าย):

1. รันคำสั่งสร้างคู่กุญแจ 1 ครั้ง:
   ```powershell
   bunx @tauri-apps/cli signer generate -w thermal9-updater.key
   ```
   > **ห้าม commit ไฟล์ `*.key` ลง Git** (ถูกใส่ไว้ใน `.gitignore` แล้ว)
2. นำ **Private Key** (เนื้อหาในไฟล์ `thermal9-updater.key`) ไปใส่ใน GitHub Repository:
   * `GitHub → Settings → Secrets and variables → Actions → New repository secret`
   * Name: `TAURI_SIGNING_PRIVATE_KEY`
   * (ถ้าตั้งรหัสผ่านให้กุญแจ ให้เพิ่ม `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ด้วย; ถ้าไม่ตั้ง ให้ปล่อยว่างหรือใส่ `""`)
3. นำ **Public Key** (ที่พิมพ์ออกมาตอนสร้าง) ไปใส่ได้ 2 วิธี:
   * **วิธีที่ 1 (แนะนำ):** ใส่ใน `GitHub → Settings → Secrets and variables → Actions → Variables → New repository variable` ชื่อ `TAURI_SIGNING_PUBLIC_KEY` (Workflow จะยัดเข้าตอน build ให้อัตโนมัติ)
   * **วิธีที่ 2:** วางลงใน `src-tauri/tauri.conf.json` ที่ช่อง `plugins.updater.pubkey`

---

## 2. วิธีออกเวอร์ชันใหม่ให้ Tester

### วิธี A: กดผ่านหน้าเว็บ GitHub (แนะนำ)
1. รวม (merge) งานทั้งหมดเข้า `main` ก่อน เพราะตัวติดตั้งสร้างจากโค้ดล่าสุดใน `main` ตอนที่กด
2. เปิด [Release PC Build (Windows)](https://github.com/mutesonix/thermal9/actions/workflows/release-pc.yml) → **Run workflow** → ปล่อย branch เป็น `main`
3. ช่อง **Version** ปล่อยว่างได้ ระบบใช้เลขเดียวกับเว็บให้เอง (ถ้าจะขึ้นเลขใหญ่ ดูหัวข้อ "เลขเวอร์ชัน" ด้านล่าง)
4. ช่อง **What is new** ใส่ข้อความที่อยากให้ผู้เล่นเห็นในหน้าต่างอัปเดต (ไม่ใส่ก็ได้)
5. กด **Run workflow** ระบบจะ build → ติดตั้งจริงบน Windows → เปิดเกมเช็กว่าเลขเวอร์ชันกับ commit ตรง → **publish ให้เอง**

ถ้ายังไม่อยากส่งให้ผู้เล่น ให้เอาติ๊ก **Send to players now** ออก จะได้เป็น Draft ใน Releases แทน
Draft **ไม่ขึ้นที่ปุ่ม Update ในเกม** จนกว่าจะกด **Publish release** เอง ถ้ารันจาก branch อื่นที่ไม่ใช่ `main` จะได้ Draft เสมอ

### วิธี B: ติด Tag จากเครื่อง (publish ให้เองเหมือนกัน)
```powershell
git fetch origin
git tag v0.35.0 origin/main
git push origin v0.35.0
```

### เลขเวอร์ชัน
- เลขขึ้นเองทุกครั้งที่ merge เข้า `main` (0.34.1, 0.34.2, …) ทั้งเว็บและ PC ใช้เลขเดียวกัน **ไม่ต้องแก้ไฟล์ไหน และ PR ไม่ควรแก้เลขเอง**
- ที่มา: `scripts/app-version.ts` เอา `version` ใน `package.json` บวกจำนวนครั้งที่ merge เข้า `main` หลัง commit ใน `versionFrom` ดูเลขปัจจุบันได้ด้วย `bun scripts/app-version.ts`
- ขึ้นเลขใหญ่ (เช่น 0.35.0): แก้ `version` เป็น `0.35.0` และ `versionFrom` เป็น commit ล่าสุดของ `main` (`git rev-parse origin/main`) ใน PR เดียวกัน พอ merge จะได้ 0.35.1
- ถ้าสร้างตัว PC ซ้ำจาก commit เดิม workflow จะใช้เลขว่างถัดไป เพราะเลขซ้ำไม่ได้
- workflow ไม่ยอมใช้เลขซ้ำ หรือเลขที่ไม่สูงกว่าตัวที่ publish แล้ว เพราะผู้เล่นจะไม่ได้อัปเดต

### ถ้ารันแล้วแดง
- ดูบรรทัด error ในรอบนั้น ถ้าเกมเปิดไม่ขึ้นหรือเลขไม่ตรง จะไม่ถูก publish ผู้เล่นยังอยู่เวอร์ชันเดิม
- ถ้าขึ้นว่า `does not use … models` แปลว่ามีโมเดลใน `public/models/src` ที่เกมบน PC โหลดไม่ได้ (Tauri ส่ง `.glb` / `.fbx` มาเป็น `text/html` ห้ามเช็กไฟล์จาก content-type)
- ภาพหน้าจอเกมที่เปิดบนเครื่อง build อยู่ใน **Artifacts** ของรอบนั้น (`pc-smoke-test.png`)
- PR ที่แตะ `src-tauri/`, `package.json`, `bun.lock` หรือ workflow นี้ จะ build และเปิดเกมทดสอบให้อัตโนมัติ โดยไม่ออก release

---

## 3. ฝั่ง Tester ใช้งานยังไง

1. **ครั้งแรก:** Tester ดาวน์โหลด `THERMAL-9_x.x.x_x64-setup.exe` จาก GitHub Releases ไปติดตั้ง
   *(ครั้งแรก Windows SmartScreen อาจขึ้นเตือน เพราะยังไม่ได้ซื้อใบรับรอง EV Code Signing — กด `More info → Run anyway`)*
2. **การเล่นและเซฟ:** ตัวเกม PC เปิดเล่นได้ทันทีแบบ Offline/Local Save ไม่บังคับล็อกอิน (เซฟเก็บแยกใน AppData ไม่หายเวลาอัปเดต)
3. **เมื่อมีแพตช์ใหม่:**
   * ตัวเกมจะเช็กอัปเดตอัตโนมัติหลังเปิดเกม 6 วินาที (หรือกดปุ่ม `PC v... · ↻ UPDATE` มุมล่างซ้ายได้ตลอดเวลา)
   * เมื่อเจอเวอร์ชันใหม่ จะขึ้นการ์ด **`UPDATE v... ▶`** → กดปุ่มเดียว เกมจะดาวน์โหลด ติดตั้งทับ และรีสตาร์ทเข้าเวอร์ชันใหม่ให้อัตโนมัติ

---

## 4. สำหรับสลับเสียบปุ่ม Update เข้าหน้าเมนูหลัก (หลัง Claude ทำ UI เสร็จ)

สามารถ import `<UpdateButton />` จาก `src/components/UpdateButton.tsx` ไปวางใน `MainMenu.tsx` หรือหน้า `Settings` ได้ทันที (รองรับทั้งโหมด PC และ Web/PWA)

## 5. หน้าตา Installer (NSIS)
- รูปและสีอยู่ใน `src-tauri/nsis/`: `sidebar.bmp` (164×314, หน้า Welcome/Finish), `header.bmp` (150×57, หัวทุกหน้า), `hooks.nsh` (สีพื้นมืด, ข้อความ note จาก dev, ลิงก์ feedback)
- ต่อเข้าที่ `bundle.windows.nsis` ใน `src-tauri/tauri.conf.json`
- แก้ข้อความ note / อีเมล feedback ได้ที่ `hooks.nsh` (ต้องเซฟเป็น UTF-8 มี BOM เพื่อให้ภาษาไทยแสดงถูก, ขึ้นบรรทัดใหม่ใช้ `$\r$\n`)
- BMP ต้องเป็น 24-bit และขนาดตรงเป๊ะ ไม่งั้น NSIS จะยืด/บีบรูป
