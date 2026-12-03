# OVERWATCH // THERMAL-9 — Project Context & Complete Source Code

> **คำแนะนำการใช้งานกับ Google AI Studio:**  
> สามารถคัดลอกเนื้อหาทั้งหมดในไฟล์นี้ไปวางในช่อง **System Instructions** หรือข้อความแรกใน **Google AI Studio** เพื่อให้ AI เข้าใจบริบท ระบบเกม สถาปัตยกรรม 3 มิติ และโค้ดทั้งหมดทันทีสำหรับพัฒนาต่อ

---

## 1. PROJECT OVERVIEW & DESIGN RULES (บริบทและกฎการออกแบบโปรเจกต์)

* **ชื่อโปรเจกต์:** OVERWATCH // THERMAL-9 (3D C2 MilSim Zombie Base Defense)
* **แนวเกม:** 3D Overhead Drone Tower Defense + Roguelike + XCOM Squad Progression
* **Tech Stack:** Single-file HTML5 + TailwindCSS (CDN) + Three.js (`r128`) + Procedural Web Audio API + Google Fonts (`Bai Jamjuree` & `JetBrains Mono`)
* **กฎการออกแบบ UI & กราฟิก (Strict Constraints):**
  1. **UI C2/ATAK Tactical Map:** ใช้โทนสี Monochrome Dark Slate (`#090b0a`, `#0e1210`, `#131815`) ตัดกับสี Amber (`#c99a45`) และ Crimson (`#b84444`) เท่านั้น ห้ามใช้สีฉูดฉาด และ **ห้ามใช้ขอบมน (`border-radius: 0px !important`)**
  2. **โครงสร้างหน้าจอ 5 โซนไม่ทับซ้อน:** แบ่งด้วย CSS Grid (`Top C2 Bar`, `Left Squad Roster`, `Center 3D Viewport`, `Right Unit & XCOM Inspector`, `Bottom Command Deck`)
  3. **ฟอนต์:** ใช้ `'Bai Jamjuree'` สำหรับภาษาไทย และ `'JetBrains Mono'` สำหรับตัวเลข/ข้อมูลยุทธวิธี
  4. **3D Drone View & Sensor Optics:** มุมกล้องโดรนมองลงมายังถนนไฮเวย์ตรงกลาง (`Kill-Zone Corridor` กว้าง `[-13.5, +13.5]` บนแกน X เพื่อไม่ให้ซอมบี้เดินหลบมุมอับ) รองรับ 3 โหมดเซ็นเซอร์: `[1] WHOT` (White-Hot FLIR), `[2] BHOT` (Black-Hot FLIR), `[3] NVG` (Gen-3 Phosphor Green)
  5. **ระบบยศและสายรบแบบ XCOM:** ทหารเริ่มต้นยศ `PVT` (Rank 1) ยิงพลาดบ่อย เมื่อเลื่อนเป็น `PFC` (Rank 2) จะเลือกสายอาชีพได้ 4 สาย (`Rifleman`, `Marksman`, `Machine Gunner`, `Breacher`) ซึ่งส่งผลต่อความถนัดปืน (`RPM`, `Range`, `Precision`, `MOA Spread`) และยศสูงขึ้นจะปลดล็อก Perk ประจำตัว
  6. **ฟิสิกส์กระสุน & เอฟเฟกต์สมจริง:** กระสุนมีวิถี 3D และมีโอกาสยิงพลาด (`MISS` ตกกระทบพื้นเกิดฝุ่น/ประกายไฟ), ปลอกกระสุนดีดออกด้านขวาพร้อมเสียงกระทบพื้น, ซองกระสุนตกพื้นตอนรีโหลด และเลือดความร้อนบนพื้นที่จะค่อย ๆ เย็นตัวลง

---

## 2. COMPLETE SOURCE CODE (`index.html`)

```html
<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>OVERWATCH // THERMAL-9 — 3D C2 MilSim Defense</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bai+Jamjuree:wght@400;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-void: #090b0a;
      --bg-panel: #0e1210;
      --bg-card: #131815;
      --bg-elevated: #19201c;
      --border-hair: #262e29;
      --border-strong: #3a463f;
      --text-main: #d8deda;
      --text-muted: #849189;
      --text-dim: #546159;
      --accent-amber: #c99a45;
      --accent-amber-bg: rgba(201, 154, 69, 0.14);
      --accent-crimson: #b84444;
      --accent-crimson-bg: rgba(184, 68, 68, 0.16);
      --accent-phosphor: #6da37a;
    }

    body.optic-nvg {
      --bg-void: #040905;
      --bg-panel: #071009;
      --bg-card: #0b170e;
      --bg-elevated: #102114;
      --border-hair: #1b3622;
      --border-strong: #2d5938;
      --text-main: #b7d9bf;
      --text-muted: #6f9c79;
      --text-dim: #406348;
      --accent-amber: #9bc462;
      --accent-amber-bg: rgba(155, 196, 98, 0.14);
    }

    * {
      box-sizing: border-box;
      border-radius: 0px !important;
      user-select: none;
      -webkit-user-select: none;
    }

    body {
      margin: 0;
      padding: 0;
      background-color: var(--bg-void);
      color: var(--text-main);
      font-family: 'Bai Jamjuree', sans-serif;
      overflow: hidden;
      width: 100vw;
      height: 100vh;
      display: grid;
      grid-template-rows: auto 1fr auto;
      grid-template-columns: 230px 1fr 265px;
      grid-template-areas:
        "topbar topbar topbar"
        "leftbar maparea rightbar"
        "bottombar bottombar bottombar";
    }

    @media (max-width: 1024px) {
      body {
        grid-template-columns: 195px 1fr 220px;
      }
    }

    @media (max-width: 768px) {
      body {
        grid-template-rows: auto 1fr auto auto;
        grid-template-columns: 1fr 1fr;
        grid-template-areas:
          "topbar topbar"
          "maparea maparea"
          "leftbar rightbar"
          "bottombar bottombar";
      }
    }

    .font-mono-tech {
      font-family: 'JetBrains Mono', monospace;
    }

    .c2-surface {
      background-color: var(--bg-panel);
      border-color: var(--border-hair);
    }

    .c2-card {
      background-color: var(--bg-card);
      border: 1px solid var(--border-hair);
    }

    .c2-btn {
      background-color: var(--bg-card);
      border: 1px solid var(--border-hair);
      color: var(--text-main);
      transition: background-color 0.1s ease, border-color 0.1s ease, color 0.1s ease;
    }
    .c2-btn:hover:not(:disabled) {
      background-color: var(--bg-elevated);
      border-color: var(--accent-amber);
    }
    .c2-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    .c2-btn-amber {
      background-color: var(--accent-amber-bg);
      border: 1px solid var(--accent-amber);
      color: var(--accent-amber);
    }
    .c2-btn-amber:hover:not(:disabled) {
      background-color: rgba(201, 154, 69, 0.25);
    }

    .sensor-overlay {
      pointer-events: none;
      background:
        radial-gradient(circle at center, transparent 58%, rgba(0, 0, 0, 0.55) 100%),
        repeating-linear-gradient(
          0deg,
          rgba(0, 0, 0, 0.14) 0px,
          rgba(0, 0, 0, 0.14) 1px,
          transparent 1px,
          transparent 3px
        );
    }

    ::-webkit-scrollbar { width: 4px; height: 4px; }
    ::-webkit-scrollbar-track { background: var(--bg-void); }
    ::-webkit-scrollbar-thumb { background: var(--border-strong); }
    ::-webkit-scrollbar-thumb:hover { background: var(--accent-amber); }

    @keyframes pulseDot {
      0%, 49% { opacity: 1; }
      50%, 100% { opacity: 0.2; }
    }
    .rec-dot { animation: pulseDot 1.2s infinite; }

    .tier-standard { color: #849189; border-color: #2f3833; }
    .tier-milspec  { color: #b5c2ba; border-color: #48574e; }
    .tier-custom   { color: #d8deda; border-color: #697a70; }
    .tier-tier1    { color: #c99a45; border-color: #8c6a2d; }
    .tier-proto    { color: #e3b968; border-color: #c99a45; }
  </style>
</head>
<body class="optic-whot">

  <!-- 1. TOP C2 TELEMETRY BAR -->
  <header style="grid-area: topbar;" class="c2-surface border-b px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20">
    <div class="flex items-center gap-3 text-xs font-mono-tech">
      <div class="flex items-center gap-1.5 px-2 py-0.5 c2-card">
        <span class="w-1.5 h-1.5 rec-dot inline-block" style="background-color: var(--accent-crimson);"></span>
        <span class="font-bold tracking-wider">MQ-9 // ISR-04</span>
      </div>
      <div class="hidden xl:flex items-center gap-3 text-[11px]" style="color: var(--text-muted);">
        <span>MGRS: <strong id="hudMgrs" style="color: var(--text-main);">47Q 7284 1904</strong></span>
        <span>ALT: 1,420M</span>
        <span>SECTOR: CORRIDOR-B</span>
      </div>
    </div>

    <div class="flex items-center gap-3 sm:gap-4 text-xs">
      <div class="px-2 py-0.5 c2-card">
        <span class="text-[9px] uppercase font-mono-tech block" style="color: var(--text-muted);">WAVE // ระลอก</span>
        <span class="font-bold font-mono-tech" id="hudWave">01 <span style="color: var(--text-muted);">(PREP)</span></span>
      </div>

      <div class="min-w-[125px] sm:min-w-[160px]">
        <div class="flex justify-between text-[10px] font-mono-tech mb-0.5">
          <span style="color: var(--text-muted);">FOB PERIMETER</span>
          <span id="hudHpText">1000/1000</span>
        </div>
        <div class="w-full h-2 bg-black border" style="border-color: var(--border-hair);">
          <div id="hudHpBar" class="h-full transition-all duration-150" style="width: 100%; background-color: var(--text-main);"></div>
        </div>
      </div>

      <div class="flex items-center gap-2 font-mono-tech">
        <div class="px-2 py-0.5 c2-card">
          <span class="text-[9px] block" style="color: var(--text-muted);">SALVAGE</span>
          <span class="font-bold" style="color: var(--accent-amber);" id="hudScrap">280</span>
        </div>
        <div class="px-2 py-0.5 c2-card">
          <span class="text-[9px] block" style="color: var(--text-muted);">PARTS</span>
          <span class="font-bold" id="hudParts">3</span>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-1 text-[11px] font-mono-tech">
      <button id="btnOpticWhot" onclick="setOptic('whot')" class="px-2 py-1 c2-btn-amber font-bold" title="White-Hot FLIR (1)">WHOT</button>
      <button id="btnOpticBhot" onclick="setOptic('bhot')" class="px-2 py-1 c2-btn" title="Black-Hot FLIR (2)">BHOT</button>
      <button id="btnOpticNvg" onclick="setOptic('nvg')" class="px-2 py-1 c2-btn" title="Gen-3 Night Vision (3)">NVG</button>
      <div class="h-4 w-px mx-0.5" style="background-color: var(--border-hair);"></div>
      <button id="btnSpeed" onclick="toggleGameSpeed()" class="px-2 py-1 c2-btn font-bold" title="Speed (Space)">1x</button>
      <button id="btnMute" onclick="toggleMute()" class="px-2 py-1 c2-btn">SFX:ON</button>
      <button onclick="openBriefing()" class="px-2 py-1 c2-btn" title="Tactical Manual">?</button>
    </div>
  </header>

  <!-- 2. LEFT PANEL: SQUAD ROSTER -->
  <aside style="grid-area: leftbar;" class="c2-surface border-r flex flex-col overflow-hidden z-20">
    <div class="px-2.5 py-1.5 border-b flex items-center justify-between" style="border-color: var(--border-hair); background-color: var(--bg-void);">
      <span class="text-[11px] font-mono-tech font-bold tracking-wider" style="color: var(--text-muted);">SQUAD ROSTER // กำลังพล</span>
      <span id="squadCountBadge" class="text-[10px] font-mono-tech px-1.5 c2-card">3/6</span>
    </div>
    <div id="operatorSidebar" class="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5"></div>
    <div class="p-2 border-t" style="border-color: var(--border-hair); background-color: var(--bg-void);">
      <button id="btnSidebarRecruit" onclick="unlockOperatorSlot()" class="c2-btn w-full py-1.5 px-2 text-[11px] font-mono-tech font-bold">
        + RECRUIT PVT (180)
      </button>
    </div>
  </aside>

  <!-- 3. CENTER 3D DRONE VIEWPORT -->
  <main id="mapViewport" style="grid-area: maparea;" class="relative w-full h-full overflow-hidden bg-black">
    <div id="threeContainer" class="w-full h-full cursor-crosshair"></div>
    <div class="sensor-overlay absolute inset-0"></div>

    <div class="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
      <div class="w-12 h-12 border border-current relative flex items-center justify-center">
        <div class="w-1 h-1 bg-current"></div>
      </div>
    </div>

    <div id="bossHud" class="hidden absolute top-2.5 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-lg c2-card px-3 py-1.5" style="border-color: var(--accent-crimson);">
      <div class="flex justify-between items-center text-[11px] font-mono-tech mb-1">
        <span class="font-bold tracking-wider flex items-center gap-1.5" style="color: var(--accent-crimson);">
          <span class="inline-block w-1.5 h-1.5 rec-dot" style="background-color: var(--accent-crimson);"></span>
          <span id="bossName">HVT THREAT</span>
        </span>
        <span id="bossHpText" class="font-bold">5000 / 5000</span>
      </div>
      <div class="w-full h-1.5 bg-black border" style="border-color: var(--border-hair);">
        <div id="bossHpBar" class="h-full transition-all duration-100" style="width: 100%; background-color: var(--accent-crimson);"></div>
      </div>
    </div>

    <div id="radioToast" class="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-200 opacity-0 max-w-[92%]">
      <div class="c2-card px-3 py-1 text-xs font-mono-tech whitespace-nowrap overflow-hidden text-ellipsis" style="border-color: var(--accent-amber); color: var(--accent-amber);">
        <span id="radioText">[TOC]: Sector clear.</span>
      </div>
    </div>
  </main>

  <!-- 4. RIGHT PANEL: UNIT INSPECTOR & XCOM PROMOTION -->
  <aside style="grid-area: rightbar;" class="c2-surface border-l flex flex-col overflow-hidden z-20">
    <div class="px-2.5 py-1.5 border-b flex items-center justify-between" style="border-color: var(--border-hair); background-color: var(--bg-void);">
      <span class="text-[11px] font-mono-tech font-bold tracking-wider" style="color: var(--text-muted);">UNIT & PROMOTION // หน่วยรบ</span>
      <span class="text-[10px] font-mono-tech" style="color: var(--text-dim);">XCOM-C2</span>
    </div>
    <div id="selectedUnitInspector" class="flex-1 overflow-y-auto p-2.5 text-xs flex flex-col gap-2"></div>
  </aside>

  <!-- 5. BOTTOM TACTICAL COMMAND DECK -->
  <footer style="grid-area: bottombar;" class="c2-surface border-t px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20">
    <div class="flex items-center gap-1.5 font-mono-tech text-[11px]">
      <button id="btnSupportMortar" onclick="armSupport('mortar')" class="c2-btn px-2.5 py-1 text-left">
        <span class="font-bold block">[Q] 60mm MORTAR</span>
        <span class="text-[10px]" style="color: var(--text-muted);" id="cdMortar">READY // HE</span>
      </button>
      <button id="btnSupportA10" onclick="armSupport('a10')" class="c2-btn px-2.5 py-1 text-left">
        <span class="font-bold block">[E] A-10 STRAFE</span>
        <span class="text-[10px]" style="color: var(--text-muted);" id="cdA10">READY // 30mm</span>
      </button>
      <button id="btnSupportFlare" onclick="triggerOverwatchBoost()" class="c2-btn px-2.5 py-1 text-left">
        <span class="font-bold block">[R] FIRE DISCIPLINE</span>
        <span class="text-[10px]" style="color: var(--text-muted);" id="cdFlare">READY // +RPM/ACC</span>
      </button>
    </div>

    <div class="flex items-center gap-2">
      <button onclick="openArmory()" class="c2-btn px-3 py-1.5 text-xs font-bold tracking-wider flex items-center gap-2">
        <span>[TAB] ARMORY & GEAR</span>
        <span id="invBadge" class="px-1.5 py-0.2 text-[11px] font-mono-tech c2-btn-amber">0</span>
      </button>

      <button id="btnRepairBase" onclick="repairBase()" class="c2-btn px-2.5 py-1 text-[11px] font-mono-tech hidden sm:block text-left">
        <span class="font-bold block">REPAIR FOB (+250)</span>
        <span class="text-[10px]" style="color: var(--text-muted);">60 SALVAGE</span>
      </button>

      <button id="btnStartWave" onclick="startNextWave()" class="px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold tracking-wider c2-btn-amber cursor-pointer">
        DEPLOY WAVE 01 ▶
      </button>
    </div>
  </footer>

  <!-- MODAL 1: XCOM CLASS SPECIALIZATION & PERK PROMOTION -->
  <div id="promotionModal" class="hidden fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
    <div class="c2-surface border w-full max-w-3xl p-4 sm:p-5" style="border-color: var(--accent-amber);">
      <div class="flex items-center justify-between border-b pb-2.5 mb-3" style="border-color: var(--border-hair);">
        <div>
          <div class="text-[10px] font-mono-tech tracking-widest" style="color: var(--accent-amber);">FIELD PROMOTION // เลื่อนยศและเลือกสายรบ</div>
          <h2 id="promoModalTitle" class="text-base sm:text-lg font-bold">ALPHA-1 // PROMOTED TO PFC</h2>
        </div>
        <button onclick="closePromotionModal()" class="c2-btn px-2.5 py-1 text-xs font-mono-tech">CLOSE</button>
      </div>
      <p id="promoModalDesc" class="text-xs mb-3" style="color: var(--text-muted);">เลือกสายอาชีพทหาร (Class Specialization) หรือความสามารถพิเศษประจำตัว (Perk) อย่างถาวร</p>
      <div id="promoOptionsGrid" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
    </div>
  </div>

  <!-- MODAL 2: ARMORY & GUNSMITH -->
  <div id="armoryModal" class="hidden fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-2 sm:p-4">
    <div class="c2-surface border w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden" style="border-color: var(--border-strong);">
      <div class="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2" style="border-color: var(--border-hair); background-color: var(--bg-void);">
        <div>
          <h2 class="text-sm sm:text-base font-bold tracking-wider">
            <span style="color: var(--accent-amber);">// C2 ARMORY & GUNSMITH</span> — คลังแสงและปรับแต่งอาวุธ
          </h2>
          <p class="text-[11px]" style="color: var(--text-muted);">จัดอาวุธให้ตรงสายอาชีพทหารเพื่อลดแรงดีดและป้องกันการยิงพลาด (MOA Dispersion)</p>
        </div>
        <div class="flex items-center gap-2 font-mono-tech text-xs">
          <div class="px-2.5 py-1 c2-card">SALVAGE: <strong id="armoryScrap" style="color: var(--accent-amber);">280</strong></div>
          <div class="px-2.5 py-1 c2-card">PARTS: <strong id="armoryParts">3</strong></div>
          <button onclick="closeArmory()" class="c2-btn px-3 py-1 font-bold">[ESC] CLOSE</button>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- COL 1: Squad -->
        <div class="lg:col-span-4 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <h3 class="text-[11px] font-mono-tech uppercase font-bold" style="color: var(--text-muted);">1. SQUAD OPERATORS // กำลังพล</h3>
            <button id="btnUnlockSlot" onclick="unlockOperatorSlot()" class="text-[10px] font-mono-tech px-2 py-0.5 c2-btn-amber">+ RECRUIT PVT</button>
          </div>
          <div id="armoryOperatorsList" class="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1"></div>
          <div class="mt-auto p-2.5 c2-card">
            <div class="text-[11px] font-mono-tech font-bold mb-1.5" style="color: var(--accent-amber);">FOB FORTIFICATIONS // เสริมแนวป้องกัน</div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button onclick="upgradeWall()" class="c2-btn p-2 text-left">
                <div class="font-bold">HESCO WALL LV.<span id="wallLvl">1</span></div>
                <div class="text-[10px]" style="color: var(--text-muted);">+250 Max HP & Wire</div>
                <div class="text-[11px] font-mono-tech mt-0.5" style="color: var(--accent-amber);" id="wallCost">120 SALVAGE</div>
              </button>
              <button onclick="repairBase()" class="c2-btn p-2 text-left">
                <div class="font-bold">REPAIR BARRICADE</div>
                <div class="text-[10px]" style="color: var(--text-muted);">Restore +250 HP</div>
                <div class="text-[11px] font-mono-tech mt-0.5" style="color: var(--accent-amber);">60 SALVAGE</div>
              </button>
            </div>
          </div>
        </div>

        <!-- COL 2: Inventory -->
        <div class="lg:col-span-5 flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-[11px] font-mono-tech uppercase font-bold" style="color: var(--text-muted);">2. ARMORY STORAGE // คลังอาวุธ</h3>
            <div class="flex gap-1 text-[10px] font-mono-tech">
              <button onclick="setInvFilter('ALL')" class="inv-filter-btn px-2 py-0.5 c2-btn-amber" data-filter="ALL">ALL</button>
              <button onclick="setInvFilter('WEAPONS')" class="inv-filter-btn px-2 py-0.5 c2-btn" data-filter="WEAPONS">GUNS</button>
              <button onclick="setInvFilter('MODS')" class="inv-filter-btn px-2 py-0.5 c2-btn" data-filter="MODS">MODS</button>
            </div>
          </div>
          <div id="armoryInventoryGrid" class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[360px] overflow-y-auto pr-1"></div>
          <div class="mt-auto p-2.5 c2-card flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-xs font-bold">REQUISITION CRATE // เบิกอาวุธสุ่ม</div>
              <div class="text-[11px]" style="color: var(--text-muted);">สุ่มปืนจริง 6 หมวดหมู่ หรือชุดแต่งปืน</div>
            </div>
            <button onclick="buySupplyCrate()" class="c2-btn-amber px-3 py-1.5 text-xs font-mono-tech font-bold">REQUISITION (110)</button>
          </div>
        </div>

        <!-- COL 3: Gunsmith -->
        <div class="lg:col-span-3 flex flex-col gap-2 c2-card p-2.5">
          <h3 class="text-[11px] font-mono-tech uppercase font-bold" style="color: var(--accent-amber);">3. GUNSMITH BENCH // ช่างปืน</h3>
          <div id="gunsmithDetail" class="flex-1 flex flex-col justify-between text-xs"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- MODAL 3: BOSS ROGUELIKE 3-CHOICE DROP -->
  <div id="draftModal" class="hidden fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
    <div class="c2-surface border w-full max-w-4xl p-4 sm:p-6" style="border-color: var(--accent-amber);">
      <div class="text-center mb-4">
        <div class="inline-block px-3 py-0.5 c2-btn-amber font-mono-tech text-xs tracking-widest mb-1">
          HVT ELIMINATED // JSOC SUPPLY AIRDROP
        </div>
        <h2 class="text-lg sm:text-xl font-bold tracking-wide" id="draftTitle">TACTICAL SUPPLY CACHE</h2>
        <p class="text-xs mt-1" style="color: var(--text-muted);">เลือกยุทโธปกรณ์หรือหลักนิยมทางทหาร 1 รายการ</p>
      </div>
      <div id="draftCardsContainer" class="grid grid-cols-1 md:grid-cols-3 gap-3"></div>
    </div>
  </div>

  <!-- MODAL 4: BRIEFING -->
  <div id="briefingModal" class="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
    <div class="c2-surface border w-full max-w-2xl p-5" style="border-color: var(--border-strong);">
      <div class="flex items-center justify-between border-b pb-2.5 mb-3" style="border-color: var(--border-hair);">
        <div>
          <div class="text-[11px] font-mono-tech" style="color: var(--accent-amber);">JSOC // 3D THERMAL DRONE OVERWATCH</div>
          <h1 class="text-lg sm:text-xl font-bold tracking-wider">OVERWATCH // THERMAL-9</h1>
        </div>
        <span class="px-2 py-0.5 c2-card font-mono-tech text-xs">3D MILSIM</span>
      </div>

      <div class="space-y-2.5 text-xs sm:text-sm leading-relaxed max-h-[62vh] overflow-y-auto pr-1" style="color: var(--text-main);">
        <p><strong>ภารกิจ:</strong> บัญชาการผ่านกล้องโดรน 3 มิติ ป้องกันแนวบังเกอร์ FOB จากฝูงซอมบี้ที่บุกเข้ามาตามเส้นทางไฮเวย์ Kill-Zone</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div class="p-2.5 c2-card">
            <div class="font-bold mb-1" style="color: var(--accent-amber);">🎖️ ระบบยศ & สายรบแบบ XCOM</div>
            <ul class="space-y-1" style="color: var(--text-muted);">
              <li>• ทหารเริ่มต้นที่ยศ <strong>PVT (พลทหาร)</strong> ยิงพลาดบ่อย</li>
              <li>• เมื่อเลื่อนยศเป็น <strong>PFC (Rank 2)</strong> จะปลดล็อกให้เลือกสายอาชีพ: <strong>Rifleman, Marksman, Machine Gunner, Breacher</strong></li>
              <li>• ยศสูงขึ้นจะปลดล็อก <strong>Perk ประจำตัวทหาร</strong> และเพิ่มความแม่นยำ</li>
            </ul>
          </div>
          <div class="p-2.5 c2-card">
            <div class="font-bold mb-1" style="color: var(--accent-amber);">🎯 ระบบฟิสิกส์กระสุน & กล้อง</div>
            <ul class="space-y-1" style="color: var(--text-muted);">
              <li>• <strong>คลิกซ้ายค้างบนพื้น:</strong> ชี้เป้าเลเซอร์ IR สั่งระดมยิงจุดนั้น</li>
              <li>• <strong>[1] WHOT / [2] BHOT / [3] NVG:</strong> สลับเซ็นเซอร์ความร้อนและกล้องมองกลางคืน</li>
              <li>• กระสุนทุกนัดมีวิถี 3D, ปลอกกระสุนดีดออก, แม็กกาซีนตกพื้น และคราบเลือดความร้อน</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap justify-end gap-2.5">
        <button onclick="closeBriefing(false)" class="c2-btn px-4 py-2 font-bold tracking-wider text-xs cursor-pointer">ENTER C2 MAP (PREP)</button>
        <button onclick="closeBriefing(true)" class="c2-btn-amber px-5 py-2 font-bold tracking-wider text-xs cursor-pointer">DEPLOY // START WAVE 01 ▶</button>
      </div>
    </div>
  </div>

  <!-- MODAL 5: GAME OVER -->
  <div id="gameOverModal" class="hidden fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
    <div class="c2-surface border w-full max-w-md p-5 text-center" style="border-color: var(--accent-crimson);">
      <div class="text-xs font-mono-tech tracking-widest mb-1" style="color: var(--accent-crimson);">SIGNAL LOST // FOB OVERRUN</div>
      <h2 class="text-xl font-bold mb-2">PERIMETER BREACHED</h2>
      <div class="c2-card p-3 mb-4 font-mono-tech text-xs space-y-1.5">
        <div class="flex justify-between"><span>WAVES SURVIVED:</span><strong id="goWave" style="color: var(--accent-amber);">0</strong></div>
        <div class="flex justify-between"><span>CONFIRMED KILLS:</span><strong id="goKills">0</strong></div>
        <div class="flex justify-between"><span>BOSSES ELIMINATED:</span><strong id="goBosses">0</strong></div>
      </div>
      <button onclick="resetGame()" class="w-full py-2.5 c2-btn-amber font-bold tracking-wider text-xs cursor-pointer">REDEPLOY NEW SQUAD</button>
    </div>
  </div>

<script>
// ============================================================================
// 1. PROCEDURAL WEB AUDIO ENGINE
// ============================================================================
const SoundEngine = {
  ctx: null,
  muted: false,
  lastShotTime: 0,
  shotNoiseBuffer: null,
  boomNoiseBuffer: null,

  init() {
    try {
      if (!this.ctx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        this.ctx = new AudioContext();
        this.buildNoiseBuffers();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (e) { this.ctx = null; }
  },

  buildNoiseBuffers() {
    if (!this.ctx) return;
    try {
      const sr = this.ctx.sampleRate;
      const shotLen = Math.floor(sr * 0.09);
      this.shotNoiseBuffer = this.ctx.createBuffer(1, shotLen, sr);
      const sData = this.shotNoiseBuffer.getChannelData(0);
      for (let i = 0; i < shotLen; i++) sData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (shotLen * 0.32));

      const boomLen = Math.floor(sr * 0.55);
      this.boomNoiseBuffer = this.ctx.createBuffer(1, boomLen, sr);
      const bData = this.boomNoiseBuffer.getChannelData(0);
      for (let i = 0; i < boomLen; i++) bData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (boomLen * 0.28));
    } catch (e) {}
  },

  playGunshot(category, suppressed = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotTime < 0.032) return;
    this.lastShotTime = now;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      let freq = 160, vol = suppressed ? 0.04 : 0.09, filterFreq = suppressed ? 850 : 2700;
      if (category === 'SNIPER') { freq = 88; vol = suppressed ? 0.08 : 0.18; filterFreq = suppressed ? 1050 : 3500; }
      else if (category === 'LMG') { freq = 122; vol = 0.11; filterFreq = 2500; }
      else if (category === 'SHOTGUN') { freq = 104; vol = 0.15; filterFreq = 2100; }
      else if (category === 'SMG' || category === 'HANDGUN') { freq = 210; vol = suppressed ? 0.035 : 0.075; }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.frequency.exponentialRampToValueAtTime(170, now + 0.075);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.07);

      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      if (this.shotNoiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.shotNoiseBuffer;
        noise.connect(filter);
        noise.start(now);
      }

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    } catch (e) {}
  },

  playCasingClink() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3800 + Math.random() * 900, now);
      gain.gain.setValueAtTime(0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    } catch (e) {}
  },

  playExplosion(heavy = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.boomNoiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const duration = heavy ? 0.55 : 0.38;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.boomNoiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(heavy ? 600 : 850, now);
      filter.frequency.exponentialRampToValueAtTime(42, now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(heavy ? 0.26 : 0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);
    } catch (e) {}
  },

  playClick(pitch = 720) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.04);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch (e) {}
  },

  playAlarm() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.linearRampToValueAtTime(580, now + 0.20);
      osc.frequency.linearRampToValueAtTime(420, now + 0.42);
      gain.gain.setValueAtTime(0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    } catch (e) {}
  }
};

function toggleMute() {
  SoundEngine.init();
  SoundEngine.muted = !SoundEngine.muted;
  const btn = document.getElementById('btnMute');
  btn.textContent = SoundEngine.muted ? 'SFX:OFF' : 'SFX:ON';
  btn.style.color = SoundEngine.muted ? 'var(--accent-crimson)' : '';
}

// ============================================================================
// 2. XCOM-STYLE SOLDIER RANKS, CLASSES & PERSONAL PERKS
// ============================================================================
const SOLDIER_RANKS = [
  { level: 1, code: 'PVT', title: 'พลทหาร (Recruit)',   rpmBonus: 0.00, rangeBonus: 0.00, precBonus: 0.00, xpReq: 90 },
  { level: 2, code: 'PFC', title: 'พลทหารชั้นหนึ่ง',    rpmBonus: 0.05, rangeBonus: 0.05, precBonus: 0.07, xpReq: 220 },
  { level: 3, code: 'CPL', title: 'สิบโท',             rpmBonus: 0.10, rangeBonus: 0.09, precBonus: 0.13, xpReq: 420 },
  { level: 4, code: 'SGT', title: 'สิบเอก',            rpmBonus: 0.16, rangeBonus: 0.14, precBonus: 0.19, xpReq: 700 },
  { level: 5, code: 'SSG', title: 'จ่าสิบเอก',         rpmBonus: 0.22, rangeBonus: 0.19, precBonus: 0.25, xpReq: 1080 },
  { level: 6, code: 'LT',  title: 'ร้อยโท',            rpmBonus: 0.28, rangeBonus: 0.24, precBonus: 0.31, xpReq: 1600 },
  { level: 7, code: 'CPT', title: 'ร้อยเอก',           rpmBonus: 0.35, rangeBonus: 0.30, precBonus: 0.37, xpReq: 999999 }
];

const SOLDIER_CLASSES = {
  RECRUIT: {
    id: 'RECRUIT', shortTag: 'RCT', thaiName: 'ทหารใหม่ (ยังไม่แยกสาย)',
    preferred: ['HANDGUN'], neutral: ['SMG', 'AR'], unfamiliar: ['SHOTGUN', 'SNIPER', 'LMG'],
    desc: 'กำลังพลพื้นฐาน รอเลื่อนยศ PFC เพื่อเลือกสายอาชีพ'
  },
  RIFLEMAN: {
    id: 'RIFLEMAN', shortTag: 'RFL', thaiName: 'พลปืนเล็กจู่โจม',
    preferred: ['AR', 'SMG'], neutral: ['HANDGUN', 'SHOTGUN'], unfamiliar: ['SNIPER', 'LMG'],
    desc: 'ชำนาญ AR & SMG (+18% RPM, +16% Precision) | ถือ Sniper/LMG ส่ายหนัก'
  },
  MARKSMAN: {
    id: 'MARKSMAN', shortTag: 'MRK', thaiName: 'พลซุ่มยิง / ชี้เป้า',
    preferred: ['SNIPER', 'AR'], neutral: ['HANDGUN'], unfamiliar: ['LMG', 'SHOTGUN', 'SMG'],
    desc: 'ชำนาญ DMR/Sniper & AR (+25% Range, +28% Precision, +15% Crit)'
  },
  GUNNER: {
    id: 'GUNNER', shortTag: 'MG', thaiName: 'พลปืนกลหนัก/เบา',
    preferred: ['LMG', 'SHOTGUN'], neutral: ['AR', 'HANDGUN'], unfamiliar: ['SNIPER', 'SMG'],
    desc: 'ชำนาญ LMG/HMG & Shotgun (+25% RPM, คุมรีคอยล์สูง)'
  },
  BREACHER: {
    id: 'BREACHER', shortTag: 'CQB', thaiName: 'หน่วยจู่โจมระยะประชิด',
    preferred: ['SHOTGUN', 'SMG', 'HANDGUN'], neutral: ['AR'], unfamiliar: ['SNIPER', 'LMG'],
    desc: 'ชำนาญ Shotgun, SMG & Pistol (+22% RPM, +18% Armor Pen, +18% Precision)'
  }
};

const SOLDIER_PERK_POOL = [
  { id: 'deadeye',     name: 'DEADEYE // ตาเหยี่ยว',       desc: '+14% Precision และ +12% โอกาสยิงเข้าจุดตาย (Crit)', apply: (op) => { op.bonusPrec += 0.14; op.bonusCrit += 0.12; } },
  { id: 'rapidfire',   name: 'TRIGGER DISCIPLINE // เหนี่ยวไกไว', desc: '+20% อัตราการยิง (RPM) และลดแรงดีดกระจาย -20%', apply: (op) => { op.bonusRpm += 0.20; op.bonusSpread *= 0.80; } },
  { id: 'ap_training', name: 'VULNERABILITY SCAN // เจาะจุดอ่อน', desc: '+18% เจาะเกราะ (Armor Pen) และ +15% Damage', apply: (op) => { op.bonusPen += 0.18; op.bonusDmg += 0.15; } },
  { id: 'fast_hands',  name: 'SLEIGHT OF HAND // รีโหลดสายฟ้า', desc: 'ลดเวลาเปลี่ยนซองกระสุน -30% และเพิ่มระยะยิง +15%', apply: (op) => { op.bonusReload *= 0.70; op.bonusRange += 0.15; } }
];

function evaluateClassWeaponMatch(classId, weaponCategory) {
  const cls = SOLDIER_CLASSES[classId] || SOLDIER_CLASSES.RECRUIT;
  if (cls.preferred.includes(weaponCategory)) {
    return {
      status: 'OPTIMAL',
      label: 'MATCHED // ชำนาญ',
      rpmMod: 1.18,
      rangeMod: classId === 'MARKSMAN' ? 1.25 : 1.10,
      precMod: classId === 'MARKSMAN' ? 0.28 : 0.16,
      spreadMult: 0.62,
      penBonus: classId === 'BREACHER' ? 0.18 : 0.05,
      critBonus: classId === 'MARKSMAN' ? 0.15 : 0.04
    };
  }
  if (cls.neutral.includes(weaponCategory)) {
    return {
      status: 'STANDARD',
      label: 'QUALIFIED // มาตรฐาน',
      rpmMod: 1.0, rangeMod: 1.0, precMod: 0.0, spreadMult: 1.0, penBonus: 0, critBonus: 0
    };
  }
  return {
    status: 'PENALTY',
    label: 'UNFAMILIAR // ไม่ถนัด',
    rpmMod: 0.76,
    rangeMod: 0.85,
    precMod: -0.28,
    spreadMult: 2.4,
    penBonus: -0.05,
    critBonus: -0.05
  };
}

// ============================================================================
// 3. REALISTIC FIREARM & ATTACHMENT DATABASE
// ============================================================================
const WEAPON_DB = [
  { id: 'g19', name: 'Glock 19 Gen5 MOS', category: 'HANDGUN', caliber: '9x19mm', rarity: 'standard', dmg: 26, rpm: 390, range: 26, mag: 15, reload: 1.15, pen: 0.15, pellets: 1, baseAcc: 0.76, spread: 0.045, desc: 'ปืนพกกึ่งอัตโนมัติมาตรฐาน คล่องตัว รีโหลดไว' },
  { id: 'm9a4', name: 'Beretta M9A4 Tactical', category: 'HANDGUN', caliber: '9x19mm +P', rarity: 'milspec', dmg: 32, rpm: 430, range: 28, mag: 18, reload: 1.25, pen: 0.22, pellets: 1, baseAcc: 0.81, spread: 0.038, desc: 'ปืนพกประจำการรางติดศูนย์เล็ง แม่นยำสูง' },
  { id: 'mp5a5', name: 'HK MP5A5', category: 'SMG', caliber: '9x19mm NATO', rarity: 'milspec', dmg: 28, rpm: 800, range: 32, mag: 30, reload: 1.55, pen: 0.24, pellets: 1, baseAcc: 0.81, spread: 0.04, desc: 'ปืนกลมือ Roller-Delayed คุมแรงรีคอยล์ดีเยี่ยม' },
  { id: 'vector45', name: 'KRISS Vector .45 ACP', category: 'SMG', caliber: '.45 ACP', rarity: 'custom', dmg: 36, rpm: 1120, range: 30, mag: 25, reload: 1.65, pen: 0.30, pellets: 1, baseAcc: 0.76, spread: 0.058, desc: 'อัตราการยิง 1,120 นัด/นาที หยุดยั้งเป้าหมายระยะประชิด' },
  { id: 'm4a1', name: 'Colt M4A1 Block II', category: 'AR', caliber: '5.56x45mm', rarity: 'milspec', dmg: 44, rpm: 720, range: 44, mag: 30, reload: 1.85, pen: 0.45, pellets: 1, baseAcc: 0.84, spread: 0.028, desc: 'ไรเฟิลจู่โจมหลักของหน่วยปฏิบัติการพิเศษ สมดุลทุกด้าน' },
  { id: 'ak74m', name: 'AK-74M Zenitco', category: 'AR', caliber: '5.45x39mm', rarity: 'custom', dmg: 50, rpm: 650, range: 45, mag: 30, reload: 1.95, pen: 0.52, pellets: 1, baseAcc: 0.80, spread: 0.034, desc: 'AK แต่งชุดราง Zenitco อำนาจหยุดยั้งสูง' },
  { id: 'hk416d', name: 'HK416D DEVGRU', category: 'AR', caliber: '5.56mm M855A1', rarity: 'tier1', dmg: 55, rpm: 780, range: 48, mag: 30, reload: 1.70, pen: 0.62, pellets: 1, baseAcc: 0.88, spread: 0.020, desc: 'ลูกสูบแก๊สช่วงสั้น เจาะเกราะซอมบี้ SWAT ได้ดีเยี่ยม' },
  { id: 'mcxspear', name: 'SIG MCX Spear (XM7)', category: 'AR', caliber: '6.8x51mm Fury', rarity: 'proto', dmg: 76, rpm: 640, range: 52, mag: 20, reload: 2.05, pen: 0.78, pellets: 1, baseAcc: 0.89, spread: 0.018, desc: 'ไรเฟิลยุคใหม่กระสุนแรงดันสูง 6.8mm เจาะเกราะหนัก' },
  { id: 'm870', name: 'Remington M870 MCS', category: 'SHOTGUN', caliber: '12G 00 Buck', rarity: 'milspec', dmg: 26, rpm: 110, range: 27, mag: 8, reload: 2.15, pen: 0.25, pellets: 7, baseAcc: 0.79, spread: 0.14, desc: 'ลูกซองปั๊มแอคชั่น ยิงกระจาย 7 เม็ดหน้าแนวลวดหนาม' },
  { id: 'benellim4', name: 'Benelli M4 Super 90', category: 'SHOTGUN', caliber: '12G Magnum', rarity: 'tier1', dmg: 31, rpm: 245, range: 30, mag: 8, reload: 2.05, pen: 0.36, pellets: 8, baseAcc: 0.82, spread: 0.12, desc: 'ลูกซองกึ่งอัตโนมัติระบบแก๊ส ยิงรัวทำลายล้างสูง' },
  { id: 'sr25', name: 'KAC SR-25 ECC', category: 'SNIPER', caliber: '7.62x51mm', rarity: 'custom', dmg: 145, rpm: 185, range: 60, mag: 20, reload: 2.25, pen: 0.76, pellets: 1, baseAcc: 0.92, spread: 0.008, desc: 'ไรเฟิลซุ่มยิงกึ่งอัตโนมัติ (DMR) เจาะเกราะระยะไกล' },
  { id: 'm82a1', name: 'Barrett M82A1 .50 BMG', category: 'SNIPER', caliber: '.50 BMG APIT', rarity: 'proto', dmg: 390, rpm: 82, range: 72, mag: 10, reload: 3.0, pen: 0.98, pellets: 1, baseAcc: 0.95, spread: 0.004, desc: 'ไรเฟิลต่อต้านยุทโธปกรณ์ .50 BMG สังหารบอสรุนแรง' },
  { id: 'm249', name: 'FN M249 SAW Para', category: 'LMG', caliber: '5.56mm Belt', rarity: 'custom', dmg: 40, rpm: 820, range: 45, mag: 100, reload: 3.5, pen: 0.48, pellets: 1, baseAcc: 0.72, spread: 0.068, desc: 'ปืนกลเบาบรรจุสายกระสุน 100 นัด ยิงกดดันฝูงซอมบี้' },
  { id: 'pkm', name: 'PKM Pecheneg 7.62', category: 'LMG', caliber: '7.62x54mmR', rarity: 'tier1', dmg: 62, rpm: 680, range: 48, mag: 100, reload: 3.8, pen: 0.68, pellets: 1, baseAcc: 0.74, spread: 0.06, desc: 'ปืนกลกระสุนหนัก 7.62mm พลังทำลายและเจาะเกราะสูง' },
  { id: 'm2hb', name: 'Browning M2HB .50 Cal', category: 'LMG', caliber: '.50 BMG M33', rarity: 'proto', dmg: 105, rpm: 500, range: 55, mag: 120, reload: 4.3, pen: 0.90, pellets: 1, baseAcc: 0.77, spread: 0.052, desc: 'ปืนกลหนัก .50 Cal ฉีกกระชากทั้งฝูงซอมบี้และเกราะเหล็ก' }
];

const ATTACHMENT_DB = [
  { id: 'mod_lpvo', name: 'Vortex Razor LPVO 1-10x', statText: '+20% Range & +14% Precision', effect: { rangeMult: 1.20, precBonus: 0.14, spreadMult: 0.72 } },
  { id: 'mod_ap', name: 'Tungsten AP Core Rounds', statText: '+28% Armor Pen & +15% DMG', effect: { penBonus: 0.28, dmgMult: 1.15 } },
  { id: 'mod_extmag', name: 'SureFire 60-Rd Drum/Ext', statText: '+45% Mag Capacity', effect: { magMult: 1.45 } },
  { id: 'mod_suppressor', name: 'SureFire SOCOM RC2', statText: '+10% DMG & -25% Spread', effect: { dmgMult: 1.10, spreadMult: 0.75, precBonus: 0.08, suppressed: true } },
  { id: 'mod_trigger', name: 'Geissele Match Trigger', statText: '+20% Fire Rate (RPM)', effect: { rpmMult: 1.20 } },
  { id: 'mod_peq15', name: 'AN/PEQ-15 IR Laser', statText: '-20% Reload & +12% Precision', effect: { reloadMult: 0.80, precBonus: 0.12, spreadMult: 0.80 } }
];

const GLOBAL_PERK_POOL = [
  { id: 'perk_doubletap', name: 'DOCTRINE: RAPID CYCLING', desc: 'พลยิงทุกนายมีอัตราการยิง (RPM) เพิ่มขึ้น +18% ถาวร', apply: () => { GameState.bonuses.rpm += 0.18; } },
  { id: 'perk_tungsten', name: 'AMMO: M995 BLACK TIP', desc: 'กระสุนเจาะเกราะทังสเตนทั้งกองร้อย (+20% Armor Pen)', apply: () => { GameState.bonuses.pen += 0.20; } },
  { id: 'perk_ballistics', name: 'OPTICS: BALLISTIC COMPUTER', desc: 'เพิ่มความแม่นยำ (Precision) ให้ทหารทุกนาย +15% ถาวร', apply: () => { GameState.bonuses.prec += 0.15; } },
  { id: 'perk_fastmag', name: 'DRILL: TACTICAL RELOAD', desc: 'ลดเวลาบรรจุกระสุน (Reload Time) ลง -25% ทั้งฐาน', apply: () => { GameState.bonuses.reload -= 0.25; } },
  { id: 'perk_salvage', name: 'LOGISTICS: FIELD SCAVENGER', desc: 'ได้รับ Salvage จากการสังหารซอมบี้เพิ่มขึ้น +30%', apply: () => { GameState.bonuses.scrap += 0.30; } },
  { id: 'perk_fortify', name: 'ENGINEER: REINFORCED HESCO', desc: 'เพิ่ม Max HP ของฐาน +450 และฟื้นฟูฐานเต็ม 100%', apply: () => { GameState.baseMaxHp += 450; GameState.baseHp = GameState.baseMaxHp; } }
];

// ============================================================================
// 4. GAME STATE
// ============================================================================
const GameState = {
  optic: 'whot',
  gameSpeed: 1,
  wave: 1,
  phase: 'PREP',
  pausedByModal: false,
  scrap: 280,
  gunParts: 3,
  baseHp: 1000,
  baseMaxHp: 1000,
  wallLevel: 1,
  kills: 0,
  bossesKilled: 0,

  bonuses: { dmg: 0, rpm: 0, pen: 0, reload: 0, scrap: 0, prec: 0 },
  cooldowns: { mortar: 0, a10: 0, flare: 0 },
  overclockTimer: 0,
  armedSupport: null,

  laserActive: false,
  laserWorldX: 0,
  laserWorldZ: 0,

  operators: [],
  selectedOperatorId: 0,
  maxOperatorSlots: 6,

  inventory: [],
  selectedInvUid: null,
  invFilter: 'ALL',

  zombies: [],
  bullets: [],
  casings: [],
  droppedMags: [],
  bloodParticles: [],
  bloodDecals: [],
  explosions: [],
  corpses: [],

  spawnQueue: [],
  spawnTimer: 0,
  cameraShake: 0
};

let uidCounter = 1;
function createWeaponInstance(baseId, mk = 1) {
  const base = WEAPON_DB.find(w => w.id === baseId) || WEAPON_DB[0];
  return {
    uid: 'W_' + (uidCounter++),
    kind: 'WEAPON',
    baseId: base.id,
    name: base.name,
    category: base.category,
    caliber: base.caliber,
    rarity: base.rarity,
    mk,
    mod: null,
    desc: base.desc
  };
}

function createModInstance(modId) {
  const base = ATTACHMENT_DB.find(m => m.id === modId) || ATTACHMENT_DB[0];
  return {
    uid: 'M_' + (uidCounter++),
    kind: 'MOD',
    baseId: base.id,
    name: base.name,
    statText: base.statText,
    effect: { ...base.effect }
  };
}

function getRankData(level) {
  return SOLDIER_RANKS[Math.min(SOLDIER_RANKS.length - 1, Math.max(0, level - 1))];
}

function getEffectiveCombatStats(wInst, op = null) {
  const base = WEAPON_DB.find(w => w.id === wInst.baseId) || WEAPON_DB[0];
  const mkMult = 1 + (wInst.mk - 1) * 0.35;
  const mod = wInst.mod ? wInst.mod.effect : {};

  const rank = op ? getRankData(op.level) : SOLDIER_RANKS[0];
  const match = op ? evaluateClassWeaponMatch(op.unitClass, base.category) : {
    status: 'STANDARD', label: 'UNASSIGNED', rpmMod: 1, rangeMod: 1, precMod: 0, spreadMult: 1, penBonus: 0, critBonus: 0
  };

  const opDmg = op ? op.bonusDmg : 0;
  const opRpm = op ? op.bonusRpm : 0;
  const opRange = op ? op.bonusRange : 0;
  const opPrec = op ? op.bonusPrec : 0;
  const opPen = op ? op.bonusPen : 0;
  const opCrit = op ? op.bonusCrit : 0;
  const opReload = op ? op.bonusReload : 1;
  const opSpread = op ? op.bonusSpread : 1;

  const dmg = Math.round(base.dmg * mkMult * (mod.dmgMult || 1) * (1 + GameState.bonuses.dmg + opDmg));
  const rpm = Math.round(base.rpm * (1 + (wInst.mk - 1) * 0.08 + rank.rpmBonus + GameState.bonuses.rpm + opRpm) * (mod.rpmMult || 1) * match.rpmMod);
  const range = Math.round(base.range * (1 + rank.rangeBonus + opRange) * (mod.rangeMult || 1) * match.rangeMod);
  const mag = Math.round(base.mag * (mod.magMult || 1));
  const reload = Math.max(0.45, +(base.reload * (mod.reloadMult || 1) * opReload * Math.max(0.4, 1 + GameState.bonuses.reload)).toFixed(2));
  const pen = Math.max(0.05, Math.min(1.0, +(base.pen + (wInst.mk - 1) * 0.06 + (mod.penBonus || 0) + match.penBonus + GameState.bonuses.pen + opPen).toFixed(2)));

  const rawPrecision = base.baseAcc + (wInst.mk - 1) * 0.03 + rank.precBonus + match.precMod + (mod.precBonus || 0) + GameState.bonuses.prec + opPrec;
  const precision = Math.max(0.20, Math.min(0.99, +rawPrecision.toFixed(2)));

  const rankSpreadFactor = Math.max(0.45, 1 - (op ? (op.level - 1) * 0.09 : 0));
  const spread = Math.max(0.003, +(base.spread * (mod.spreadMult || 1) * match.spreadMult * rankSpreadFactor * opSpread).toFixed(4));

  const crit = Math.max(0.02, 0.08 + match.critBonus + opCrit);
  const suppressed = !!mod.suppressed;

  return {
    ...base, dmg, rpm, range, mag, reload, pen, precision, spread, crit, suppressed,
    mk: wInst.mk, mod: wInst.mod, match, rank
  };
}

// ============================================================================
// 5. THREE.JS 3D SCENE, LIGHTING, FLIR/NVG MATERIALS & ENVIRONMENT
// ============================================================================
const threeContainer = document.getElementById('threeContainer');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 1, 220);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
threeContainer.appendChild(renderer.domElement);

const CAM_BASE_POS = new THREE.Vector3(0, 44, 34);
const CAM_LOOK_AT = new THREE.Vector3(0, 0, -6);
camera.position.copy(CAM_BASE_POS);
camera.lookAt(CAM_LOOK_AT);

const hemiLight = new THREE.HemisphereLight(0xd8deda, 0x1a201d, 0.75);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
dirLight.position.set(18, 42, 22);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 110;
const dShadow = 36;
dirLight.shadow.camera.left = -dShadow;
dirLight.shadow.camera.right = dShadow;
dirLight.shadow.camera.top = dShadow;
dirLight.shadow.camera.bottom = -dShadow;
scene.add(dirLight);

const SharedMats = {
  groundOuter: new THREE.MeshStandardMaterial({ color: 0x121514, roughness: 0.95 }),
  asphaltRoad: new THREE.MeshStandardMaterial({ color: 0x1d2220, roughness: 0.9 }),
  concrete:    new THREE.MeshStandardMaterial({ color: 0x3b423f, roughness: 0.85 }),
  sandbag:     new THREE.MeshStandardMaterial({ color: 0x4b524d, roughness: 0.9 }),
  wreckMetal:  new THREE.MeshStandardMaterial({ color: 0x262c29, roughness: 0.65, metalness: 0.4 }),
  soldierHot:  new THREE.MeshStandardMaterial({ color: 0xe6ece8, emissive: 0x6b7570, emissiveIntensity: 0.55, roughness: 0.4 }),
  soldierGear: new THREE.MeshStandardMaterial({ color: 0x7c8781, emissive: 0x2a302d, emissiveIntensity: 0.35, roughness: 0.6 }),
  weaponMetal: new THREE.MeshStandardMaterial({ color: 0x2b332f, roughness: 0.35, metalness: 0.7 }),
  zombieHot:   new THREE.MeshStandardMaterial({ color: 0xf4f7f5, emissive: 0x9aa69f, emissiveIntensity: 0.75, roughness: 0.45 }),
  zombieArmor: new THREE.MeshStandardMaterial({ color: 0x454f4a, emissive: 0x141816, emissiveIntensity: 0.2, roughness: 0.4, metalness: 0.5 }),
  tracer:      new THREE.MeshBasicMaterial({ color: 0xffffff }),
  casing:      new THREE.MeshBasicMaterial({ color: 0xe3b968 }),
  bloodHot:    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }),
  bloodCool:   new THREE.MeshBasicMaterial({ color: 0x454d49, transparent: true, opacity: 0.78 }),
  wire:        new THREE.MeshBasicMaterial({ color: 0x6e7a73, wireframe: true })
};

const CORRIDOR_HALF_W = 13.5;
const BARRICADE_Z = 16.5;

function buildEnvironment3D() {
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), SharedMats.groundOuter);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_HALF_W * 2, 110), SharedMats.asphaltRoad);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -25);
  road.receiveShadow = true;
  scene.add(road);

  const gridHelper = new THREE.GridHelper(90, 18, 0x3b4740, 0x222925);
  gridHelper.position.set(0, 0.02, -15);
  scene.add(gridHelper);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0x4b5750 });
  for (let z = -65; z < BARRICADE_Z - 2; z += 5.5) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 2.6), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.015, z);
    scene.add(dash);
  }

  const barrierGeo = new THREE.BoxGeometry(1.1, 1.4, 4.2);
  for (let z = -55; z <= BARRICADE_Z; z += 4.5) {
    const leftB = new THREE.Mesh(barrierGeo, SharedMats.concrete);
    leftB.position.set(-CORRIDOR_HALF_W - 0.6, 0.7, z);
    leftB.castShadow = true;
    leftB.receiveShadow = true;
    scene.add(leftB);

    const rightB = new THREE.Mesh(barrierGeo, SharedMats.concrete);
    rightB.position.set(CORRIDOR_HALF_W + 0.6, 0.7, z);
    rightB.castShadow = true;
    rightB.receiveShadow = true;
    scene.add(rightB);
  }

  const buildWreck = (x, z, rotY) => {
    const grp = new THREE.Group();
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 4.8), SharedMats.wreckMetal);
    chassis.position.y = 0.65;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    grp.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 2.4), SharedMats.wreckMetal);
    cabin.position.set(0, 1.5, -0.2);
    cabin.castShadow = true;
    grp.add(cabin);

    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    scene.add(grp);
  };
  buildWreck(-7.5, -14, 0.28);
  buildWreck(7.8, -28, -0.35);

  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(CORRIDOR_HALF_W * 2 + 4, 1.65, 1.3), SharedMats.concrete);
  mainWall.position.set(0, 0.82, BARRICADE_Z);
  mainWall.castShadow = true;
  mainWall.receiveShadow = true;
  scene.add(mainWall);

  const bagGeo = new THREE.BoxGeometry(1.1, 0.36, 0.55);
  for (let x = -CORRIDOR_HALF_W; x <= CORRIDOR_HALF_W; x += 1.2) {
    const bag = new THREE.Mesh(bagGeo, SharedMats.sandbag);
    bag.position.set(x, 1.82, BARRICADE_Z - 0.15);
    bag.castShadow = true;
    scene.add(bag);
  }

  const wireGeo = new THREE.CylinderGeometry(0.55, 0.55, CORRIDOR_HALF_W * 2, 10, 14, true);
  const wireMesh = new THREE.Mesh(wireGeo, SharedMats.wire);
  wireMesh.rotation.z = Math.PI / 2;
  wireMesh.position.set(0, 0.55, BARRICADE_Z - 1.5);
  scene.add(wireMesh);
}

const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(1.05, 1.32, 24),
  new THREE.MeshBasicMaterial({ color: 0xc99a45, side: THREE.DoubleSide })
);
selectionRing.rotation.x = -Math.PI / 2;
selectionRing.position.y = 0.06;
scene.add(selectionRing);

const rangeArcMesh = new THREE.Mesh(
  new THREE.RingGeometry(25.8, 26.1, 48, 1, Math.PI * 0.1, Math.PI * 0.8),
  new THREE.MeshBasicMaterial({ color: 0xc99a45, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
);
rangeArcMesh.rotation.x = -Math.PI / 2;
rangeArcMesh.position.y = 0.05;
scene.add(rangeArcMesh);

const laserTargetRing = new THREE.Mesh(
  new THREE.RingGeometry(1.2, 1.55, 24),
  new THREE.MeshBasicMaterial({ color: 0xc99a45, side: THREE.DoubleSide })
);
laserTargetRing.rotation.x = -Math.PI / 2;
laserTargetRing.position.y = 0.08;
laserTargetRing.visible = false;
scene.add(laserTargetRing);

const laserLinesGroup = new THREE.Group();
scene.add(laserLinesGroup);

function updateOpticMaterials(mode) {
  if (mode === 'whot') {
    scene.background = new THREE.Color(0x090b0a);
    scene.fog = new THREE.FogExp2(0x090b0a, 0.009);
    hemiLight.color.setHex(0xd8deda);
    hemiLight.groundColor.setHex(0x161a18);
    dirLight.color.setHex(0xffffff);
    dirLight.intensity = 0.85;

    SharedMats.groundOuter.color.setHex(0x101312);
    SharedMats.asphaltRoad.color.setHex(0x1c211f);
    SharedMats.concrete.color.setHex(0x3a423e);
    SharedMats.soldierHot.color.setHex(0xedf2ef);
    SharedMats.soldierHot.emissive.setHex(0x7a857f);
    SharedMats.soldierHot.emissiveIntensity = 0.6;
    SharedMats.zombieHot.color.setHex(0xffffff);
    SharedMats.zombieHot.emissive.setHex(0xa8b5ae);
    SharedMats.zombieHot.emissiveIntensity = 0.85;
    SharedMats.zombieArmor.color.setHex(0x47524c);
    SharedMats.tracer.color.setHex(0xffffff);
    SharedMats.bloodHot.color.setHex(0xffffff);
    SharedMats.bloodCool.color.setHex(0x49524d);
  } else if (mode === 'bhot') {
    scene.background = new THREE.Color(0xb6bfba);
    scene.fog = new THREE.FogExp2(0xb6bfba, 0.008);
    hemiLight.color.setHex(0xeef2f0);
    hemiLight.groundColor.setHex(0x88948d);
    dirLight.color.setHex(0xffffff);
    dirLight.intensity = 0.9;

    SharedMats.groundOuter.color.setHex(0x9ba6a0);
    SharedMats.asphaltRoad.color.setHex(0xadb8b2);
    SharedMats.concrete.color.setHex(0x77827c);
    SharedMats.soldierHot.color.setHex(0x141716);
    SharedMats.soldierHot.emissive.setHex(0x000000);
    SharedMats.soldierHot.emissiveIntensity = 0;
    SharedMats.zombieHot.color.setHex(0x0d0f0e);
    SharedMats.zombieHot.emissive.setHex(0x000000);
    SharedMats.zombieHot.emissiveIntensity = 0;
    SharedMats.zombieArmor.color.setHex(0x3c4540);
    SharedMats.tracer.color.setHex(0x111413);
    SharedMats.bloodHot.color.setHex(0x121413);
    SharedMats.bloodCool.color.setHex(0x7c8781);
  } else {
    scene.background = new THREE.Color(0x030a05);
    scene.fog = new THREE.FogExp2(0x030a05, 0.01);
    hemiLight.color.setHex(0x7cb889);
    hemiLight.groundColor.setHex(0x0b2111);
    dirLight.color.setHex(0xa3e0b0);
    dirLight.intensity = 0.9;

    SharedMats.groundOuter.color.setHex(0x07170b);
    SharedMats.asphaltRoad.color.setHex(0x0d2613);
    SharedMats.concrete.color.setHex(0x1f4a29);
    SharedMats.soldierHot.color.setHex(0x98d9a6);
    SharedMats.soldierHot.emissive.setHex(0x2a6938);
    SharedMats.soldierHot.emissiveIntensity = 0.45;
    SharedMats.zombieHot.color.setHex(0xb5f0c2);
    SharedMats.zombieHot.emissive.setHex(0x3a874b);
    SharedMats.zombieHot.emissiveIntensity = 0.55;
    SharedMats.zombieArmor.color.setHex(0x1a3d22);
    SharedMats.tracer.color.setHex(0xd4ffe0);
    SharedMats.bloodHot.color.setHex(0x88cc97);
    SharedMats.bloodCool.color.setHex(0x17381f);
  }
}

// ============================================================================
// 6. ARTICULATED 3D SOLDIER & WEAPON MESH BUILDER
// ============================================================================
function build3DWeaponMesh(category) {
  const gunGrp = new THREE.Group();

  if (category === 'HANDGUN') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.55), SharedMats.weaponMetal);
    slide.position.set(0, 0.08, 0.25);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.16), SharedMats.weaponMetal);
    grip.position.set(0, -0.08, 0.05);
    grip.rotation.x = 0.22;
    gunGrp.add(slide, grip);
    gunGrp.userData.muzzleZ = 0.55;
  } else if (category === 'SMG') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.95), SharedMats.weaponMetal);
    body.position.set(0, 0.05, 0.35);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.16), SharedMats.weaponMetal);
    mag.position.set(0, -0.22, 0.42);
    mag.rotation.x = -0.15;
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.42, 8), SharedMats.weaponMetal);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.07, 0.95);
    gunGrp.add(body, mag, suppressor);
    gunGrp.userData.muzzleZ = 1.18;
  } else if (category === 'SHOTGUN') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.20, 1.35), SharedMats.weaponMetal);
    receiver.position.set(0, 0.05, 0.50);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.75, 8), SharedMats.weaponMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.10, 1.15);
    gunGrp.add(receiver, barrel);
    gunGrp.userData.muzzleZ = 1.55;
  } else if (category === 'SNIPER') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 1.65), SharedMats.weaponMetal);
    chassis.position.set(0, 0.05, 0.65);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.15, 8), SharedMats.weaponMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 1.75);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.65, 8), SharedMats.weaponMetal);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.22, 0.55);
    gunGrp.add(chassis, barrel, scope);
    gunGrp.userData.muzzleZ = 2.35;
  } else if (category === 'LMG') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 1.45), SharedMats.weaponMetal);
    receiver.position.set(0, 0.06, 0.55);
    const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.34), SharedMats.soldierGear);
    boxMag.position.set(-0.14, -0.16, 0.55);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), SharedMats.weaponMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.09, 1.45);
    gunGrp.add(receiver, boxMag, barrel);
    gunGrp.userData.muzzleZ = 1.90;
  } else {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.25), SharedMats.weaponMetal);
    receiver.position.set(0, 0.05, 0.45);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.65, 8), SharedMats.weaponMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 1.25);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.18), SharedMats.weaponMetal);
    mag.position.set(0, -0.20, 0.55);
    mag.rotation.x = 0.2;
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.30), SharedMats.weaponMetal);
    optic.position.set(0, 0.21, 0.42);
    gunGrp.add(receiver, barrel, mag, optic);
    gunGrp.userData.muzzleZ = 1.60;
  }

  return gunGrp;
}

function createSoldier3DModel(weaponCategory) {
  const root = new THREE.Group();

  const legGeo = new THREE.BoxGeometry(0.28, 0.95, 0.30);
  const leftLeg = new THREE.Mesh(legGeo, SharedMats.soldierGear);
  leftLeg.position.set(-0.22, 0.48, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, SharedMats.soldierGear);
  rightLeg.position.set(0.22, 0.48, 0);
  rightLeg.castShadow = true;
  root.add(leftLeg, rightLeg);

  const upperBody = new THREE.Group();
  upperBody.position.y = 0.95;
  root.add(upperBody);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, 0.44), SharedMats.soldierHot);
  torso.position.y = 0.46;
  torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 0.52), SharedMats.soldierGear);
  vest.position.y = 0.50;
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.65, 0.34), SharedMats.soldierGear);
  backpack.position.set(0, 0.52, -0.36);
  upperBody.add(torso, vest, backpack);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), SharedMats.soldierHot);
  head.position.y = 1.12;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), SharedMats.soldierGear);
  helmet.position.y = 1.15;
  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), SharedMats.weaponMetal);
  nvgMount.position.set(0, 1.22, 0.28);
  upperBody.add(head, helmet, nvgMount);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.24, 0.62, 0.20);
  upperBody.add(weaponPivot);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.65), SharedMats.soldierHot);
  rightArm.position.set(0.05, 0, 0.22);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.78), SharedMats.soldierHot);
  leftArm.position.set(-0.36, -0.02, 0.36);
  leftArm.rotation.y = 0.38;
  weaponPivot.add(rightArm, leftArm);

  const weaponMesh = build3DWeaponMesh(weaponCategory);
  weaponPivot.add(weaponMesh);

  const flashMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
  );
  flashMesh.position.set(0, 0.08, (weaponMesh.userData.muzzleZ || 1.4) + 0.15);
  flashMesh.visible = false;
  weaponPivot.add(flashMesh);

  const muzzleLight = new THREE.PointLight(0xfff2cc, 0, 12);
  muzzleLight.position.copy(flashMesh.position);
  weaponPivot.add(muzzleLight);

  root.userData = {
    upperBody,
    weaponPivot,
    weaponMesh,
    flashMesh,
    muzzleLight,
    recoilOffset: 0,
    reloadPitch: 0
  };

  return root;
}

function rebuildOperatorWeaponMesh(op) {
  if (!op.mesh3d) return;
  const pivot = op.mesh3d.userData.weaponPivot;
  if (op.mesh3d.userData.weaponMesh) {
    pivot.remove(op.mesh3d.userData.weaponMesh);
  }
  if (op.weapon) {
    const newGun = build3DWeaponMesh(op.weapon.category);
    pivot.add(newGun);
    op.mesh3d.userData.weaponMesh = newGun;
    const mz = (newGun.userData.muzzleZ || 1.4) + 0.15;
    op.mesh3d.userData.flashMesh.position.z = mz;
    op.mesh3d.userData.muzzleLight.position.z = mz;
  } else {
    op.mesh3d.userData.weaponMesh = null;
  }
}

// ============================================================================
// 7. ARTICULATED 3D ZOMBIE MESH BUILDER
// ============================================================================
function createZombie3DModel(type) {
  const root = new THREE.Group();
  let scale = 1.0;
  if (type === 'RUNNER') scale = 0.94;
  else if (type === 'ARMORED') scale = 1.14;
  else if (type === 'MINIBOSS') scale = 1.85;
  else if (type === 'BOSS') scale = 2.55;

  const legGeo = new THREE.BoxGeometry(0.26, 0.90, 0.28);
  const leftLeg = new THREE.Mesh(legGeo, SharedMats.zombieHot);
  leftLeg.position.set(-0.21, 0.45, 0);
  leftLeg.castShadow = true;

  const rightLeg = new THREE.Mesh(legGeo, SharedMats.zombieHot);
  rightLeg.position.set(0.21, 0.45, 0);
  rightLeg.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.88, 0.40), SharedMats.zombieHot);
  torso.position.set(0, 1.32, 0);
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), SharedMats.zombieHot);
  head.position.set(0, 1.96, 0.06);

  const armGeo = new THREE.BoxGeometry(0.20, 0.20, 0.82);
  const leftArm = new THREE.Mesh(armGeo, SharedMats.zombieHot);
  leftArm.position.set(-0.46, 1.56, 0.35);

  const rightArm = new THREE.Mesh(armGeo, SharedMats.zombieHot);
  rightArm.position.set(0.46, 1.56, 0.35);

  root.add(leftLeg, rightLeg, torso, head, leftArm, rightArm);

  if (type === 'ARMORED' || type === 'MINIBOSS' || type === 'BOSS') {
    const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.52), SharedMats.zombieArmor);
    chestArmor.position.set(0, 1.35, 0);
    const riotHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.30, 8, 8), SharedMats.zombieArmor);
    riotHelmet.position.set(0, 1.98, 0.06);
    root.add(chestArmor, riotHelmet);
  }

  root.scale.setScalar(scale);
  root.userData = { leftLeg, rightLeg, leftArm, rightArm, torso, stridePhase: Math.random() * Math.PI * 2, hitRecoil: 0 };
  return root;
}

// ============================================================================
// 8. OPERATORS INITIALIZATION & POSITIONING
// ============================================================================
function repositionOperators3D() {
  const count = GameState.operators.length;
  const span = Math.min(CORRIDOR_HALF_W * 1.9, 10 + count * 3.2);
  const startX = -span / 2;

  GameState.operators.forEach((op, idx) => {
    const step = span / (count + 1);
    op.x = startX + step * (idx + 1);
    op.z = BARRICADE_Z + 1.35;
    if (op.mesh3d) {
      op.mesh3d.position.set(op.x, 0, op.z);
    }
  });
}

function createOperatorEntity(id, callsign, startWeaponId) {
  const gun = createWeaponInstance(startWeaponId, 1);
  const mesh3d = createSoldier3DModel(gun.category);
  scene.add(mesh3d);

  const op = {
    id,
    callsign,
    unitClass: 'RECRUIT',
    level: 1,
    xp: 0,
    perks: [],
    bonusDmg: 0,
    bonusRpm: 0,
    bonusRange: 0,
    bonusPrec: 0,
    bonusPen: 0,
    bonusCrit: 0,
    bonusReload: 1.0,
    bonusSpread: 1.0,
    x: 0,
    z: BARRICADE_Z + 1.35,
    yaw: Math.PI,
    weapon: gun,
    ammo: 15,
    reloading: 0,
    fireCooldown: 0,
    targetMode: 'CLOSEST',
    muzzleFlash: 0,
    kills: 0,
    shotsFired: 0,
    shotsHit: 0,
    mesh3d
  };
  op.ammo = getEffectiveCombatStats(gun, op).mag;
  return op;
}

function clearDynamic3DObjects() {
  GameState.operators.forEach(op => { if (op.mesh3d) scene.remove(op.mesh3d); });
  GameState.zombies.forEach(z => { if (z.mesh3d) scene.remove(z.mesh3d); });
  GameState.bullets.forEach(b => { if (b.mesh) scene.remove(b.mesh); });
  GameState.casings.forEach(c => { if (c.mesh) scene.remove(c.mesh); });
  GameState.droppedMags.forEach(m => { if (m.mesh) scene.remove(m.mesh); });
  GameState.bloodParticles.forEach(p => { if (p.mesh) scene.remove(p.mesh); });
  GameState.bloodDecals.forEach(d => { if (d.mesh) scene.remove(d.mesh); });
  GameState.explosions.forEach(e => { if (e.mesh) scene.remove(e.mesh); });
  GameState.corpses.forEach(c => { if (c.mesh) scene.remove(c.mesh); });
}

function resetGame() {
  clearDynamic3DObjects();

  GameState.wave = 1;
  GameState.phase = 'PREP';
  GameState.pausedByModal = false;
  GameState.gameSpeed = 1;
  GameState.scrap = 280;
  GameState.gunParts = 3;
  GameState.baseHp = 1000;
  GameState.baseMaxHp = 1000;
  GameState.wallLevel = 1;
  GameState.kills = 0;
  GameState.bossesKilled = 0;
  GameState.bonuses = { dmg: 0, rpm: 0, pen: 0, reload: 0, scrap: 0, prec: 0 };
  GameState.cooldowns = { mortar: 0, a10: 0, flare: 0 };
  GameState.overclockTimer = 0;
  GameState.armedSupport = null;

  GameState.operators = [];
  GameState.zombies = [];
  GameState.bullets = [];
  GameState.casings = [];
  GameState.droppedMags = [];
  GameState.bloodParticles = [];
  GameState.bloodDecals = [];
  GameState.explosions = [];
  GameState.corpses = [];
  GameState.spawnQueue = [];

  GameState.operators.push(createOperatorEntity(0, 'ALPHA-1 // MILLER', 'm4a1'));
  GameState.operators.push(createOperatorEntity(1, 'BRAVO-2 // REYES', 'mp5a5'));
  GameState.operators.push(createOperatorEntity(2, 'CHARLIE-3 // VANCE', 'g19'));
  GameState.selectedOperatorId = 0;
  repositionOperators3D();

  GameState.inventory = [
    createWeaponInstance('sr25', 1),
    createWeaponInstance('m870', 1),
    createModInstance('mod_lpvo')
  ];
  GameState.selectedInvUid = null;

  document.getElementById('btnSpeed').textContent = '1x';
  document.getElementById('gameOverModal').classList.add('hidden');
  document.getElementById('bossHud').classList.add('hidden');
  updateHudUI();
  renderOperatorSidebar(true);
  renderSelectedUnitInspector(true);
}

// ============================================================================
// 9. XCOM PROMOTION & CLASS SPECIALIZATION SYSTEM
// ============================================================================
function awardOperatorXp(op, amount) {
  if (!op || op.level >= SOLDIER_RANKS.length) return;
  op.xp += amount;
  const rank = getRankData(op.level);
  if (op.xp >= rank.xpReq) {
    op.xp -= rank.xpReq;
    op.level++;
    const newRank = getRankData(op.level);
    showRadio(`${op.callsign.split(' ')[0]} PROMOTED TO ${newRank.code}!`);
    openPromotionModal(op);
  }
}

function trainOperator(opId) {
  const op = GameState.operators.find(o => o.id === opId);
  if (!op || op.level >= SOLDIER_RANKS.length) return;
  const cost = 45 + op.level * 35;
  if (GameState.scrap < cost) return;

  GameState.scrap -= cost;
  op.level++;
  op.xp = 0;
  const newRank = getRankData(op.level);
  SoundEngine.playClick(950);
  showRadio(`${op.callsign.split(' ')[0]} PROMOTED TO ${newRank.code}!`);
  updateHudUI();
  renderOperatorSidebar(true);
  renderSelectedUnitInspector(true);
  openPromotionModal(op);
}

function openPromotionModal(op) {
  GameState.pausedByModal = true;
  const modal = document.getElementById('promotionModal');
  const grid = document.getElementById('promoOptionsGrid');
  const rank = getRankData(op.level);

  document.getElementById('promoModalTitle').textContent = `${op.callsign} — PROMOTED TO ${rank.code} (${rank.title})`;
  grid.innerHTML = '';

  if (op.unitClass === 'RECRUIT') {
    document.getElementById('promoModalDesc').textContent = 'เลือกสายอาชีพทหาร (XCOM Class Specialization) เพื่อปลดล็อกความชำนาญอาวุธประจำตัว:';
    ['RIFLEMAN', 'MARKSMAN', 'GUNNER', 'BREACHER'].forEach(clsKey => {
      const cls = SOLDIER_CLASSES[clsKey];
      const card = document.createElement('button');
      card.className = 'c2-btn p-3 text-left flex flex-col justify-between';
      card.innerHTML = `
        <div>
          <div class="text-[10px] font-mono-tech" style="color: var(--accent-amber);">SPECIALIZATION // ${cls.shortTag}</div>
          <div class="text-sm font-bold mt-0.5">${cls.thaiName}</div>
          <div class="text-[11px] font-mono-tech mt-1" style="color: var(--text-main);">ถนัดอาวุธ: ${cls.preferred.join(' / ')}</div>
          <p class="text-[11px] mt-1.5" style="color: var(--text-muted);">${cls.desc}</p>
        </div>
        <div class="mt-2.5 text-[10px] font-mono-tech font-bold" style="color: var(--accent-amber);">SELECT CLASS ▶</div>
      `;
      card.onclick = () => {
        op.unitClass = clsKey;
        SoundEngine.playClick(980);
        showRadio(`${op.callsign.split(' ')[0]} ASSIGNED AS ${cls.thaiName}`);
        closePromotionModal();
      };
      grid.appendChild(card);
    });
  } else {
    document.getElementById('promoModalDesc').textContent = 'เลือกความสามารถพิเศษประจำตัวทหาร (Soldier Tactical Perk) 1 รายการ:';
    const available = SOLDIER_PERK_POOL.filter(p => !op.perks.includes(p.id));
    const pool = available.length >= 2 ? available : SOLDIER_PERK_POOL;
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);

    shuffled.forEach(perk => {
      const card = document.createElement('button');
      card.className = 'c2-btn p-3 text-left flex flex-col justify-between';
      card.innerHTML = `
        <div>
          <div class="text-[10px] font-mono-tech" style="color: var(--accent-amber);">SOLDIER PERK // RANK ${rank.code}</div>
          <div class="text-sm font-bold mt-0.5">${perk.name}</div>
          <p class="text-xs mt-1.5" style="color: var(--text-muted);">${perk.desc}</p>
        </div>
        <div class="mt-3 text-[10px] font-mono-tech font-bold" style="color: var(--accent-amber);">UNLOCK PERK ▶</div>
      `;
      card.onclick = () => {
        perk.apply(op);
        if (!op.perks.includes(perk.id)) op.perks.push(perk.id);
        SoundEngine.playClick(980);
        showRadio(`${op.callsign.split(' ')[0]} UNLOCKED: ${perk.name}`);
        closePromotionModal();
      };
      grid.appendChild(card);
    });
  }

  modal.classList.remove('hidden');
}

function closePromotionModal() {
  document.getElementById('promotionModal').classList.add('hidden');
  GameState.pausedByModal = false;
  renderOperatorSidebar(true);
  renderSelectedUnitInspector(true);
}

// ============================================================================
// 10. WAVE SPAWNER & ZOMBIE COMBAT LOOP
// ============================================================================
function startNextWave() {
  if (GameState.phase !== 'PREP') return;
  document.getElementById('briefingModal').classList.add('hidden');
  SoundEngine.init();
  SoundEngine.playAlarm();

  GameState.phase = 'COMBAT';
  const w = GameState.wave;
  const queue = [];
  const isBossWave = (w % 10 === 0);
  const isMiniBossWave = (w % 5 === 0 && !isBossWave);

  const baseCount = 12 + Math.floor(w * 4.2);
  for (let i = 0; i < baseCount; i++) {
    const roll = Math.random();
    if (w >= 2 && roll < 0.28) queue.push('RUNNER');
    else if (w >= 3 && roll < 0.46) queue.push('ARMORED');
    else if (w >= 4 && roll < 0.58) queue.push('SPITTER');
    else queue.push('SHAMBLER');
  }

  if (isMiniBossWave) {
    queue.push('MINIBOSS');
    showRadio(`ALERT: SEISMIC CONTACT — JUGGERNAUT BREACHER INBOUND!`);
  } else if (isBossWave) {
    queue.push('BOSS');
    showRadio(`CRITICAL ALERT: APEX THREAT — OMEGA SIEGE TYRANT!`);
  } else {
    showRadio(`WAVE ${String(w).padStart(2, '0')} ENGAGED IN CORRIDOR-B.`);
  }

  GameState.spawnQueue = queue;
  GameState.spawnTimer = 0.25;
  updateHudUI();
}

function spawnZombie(type) {
  const spawnX = (Math.random() - 0.5) * (CORRIDOR_HALF_W * 1.75);
  const spawnZ = -48 - Math.random() * 5;
  const w = GameState.wave;
  const scaleHp = 1 + (w - 1) * 0.22;

  const mesh3d = createZombie3DModel(type);
  mesh3d.position.set(spawnX, 0, spawnZ);
  scene.add(mesh3d);

  let z = {
    id: Math.random(),
    type,
    x: spawnX,
    z: spawnZ,
    laneX: spawnX,
    wobblePhase: Math.random() * Math.PI * 2,
    radius: 0.72,
    hp: 75 * scaleHp,
    maxHp: 75 * scaleHp,
    speed: 2.3 + Math.random() * 0.6,
    armor: 0.05,
    dmg: 14,
    attackCd: 0,
    scrapReward: 10,
    xpReward: 20,
    isBoss: false,
    isMiniBoss: false,
    name: 'Infected Shambler',
    mesh3d
  };

  if (type === 'RUNNER') {
    z.name = 'Feral Runner';
    z.radius = 0.65;
    z.hp = 52 * scaleHp; z.maxHp = z.hp;
    z.speed = 4.6 + Math.random() * 0.7;
    z.dmg = 12; z.scrapReward = 12; z.xpReward = 24;
  } else if (type === 'ARMORED') {
    z.name = 'SWAT Riot Infected';
    z.radius = 0.85;
    z.hp = 165 * scaleHp; z.maxHp = z.hp;
    z.speed = 1.75; z.armor = 0.65;
    z.dmg = 22; z.scrapReward = 18; z.xpReward = 38;
  } else if (type === 'SPITTER') {
    z.name = 'Acidic Bio-Spitter';
    z.radius = 0.75;
    z.hp = 85 * scaleHp; z.maxHp = z.hp;
    z.speed = 2.7; z.armor = 0.15;
    z.dmg = 18; z.scrapReward = 15; z.xpReward = 30;
  } else if (type === 'MINIBOSS') {
    z.name = 'MINI-BOSS // JUGGERNAUT BREACHER';
    z.isMiniBoss = true; z.radius = 1.45;
    z.hp = 1450 * (1 + (w / 5 - 1) * 0.65); z.maxHp = z.hp;
    z.speed = 1.5; z.armor = 0.55;
    z.dmg = 55; z.scrapReward = 110; z.xpReward = 190;
    z.x = 0; z.laneX = 0; mesh3d.position.x = 0;
  } else if (type === 'BOSS') {
    z.name = 'APEX BOSS // OMEGA SIEGE TYRANT';
    z.isBoss = true; z.radius = 2.0;
    z.hp = 4200 * (1 + (w / 10 - 1) * 0.85); z.maxHp = z.hp;
    z.speed = 1.25; z.armor = 0.68;
    z.dmg = 110; z.scrapReward = 240; z.xpReward = 420;
    z.x = 0; z.laneX = 0; mesh3d.position.x = 0;
  }

  GameState.zombies.push(z);
}

// ============================================================================
// 11. 3D BALLISTICS, BRASS CASINGS, MAGAZINES & THERMAL BLOOD
// ============================================================================
const SharedGeos = {
  tracer: new THREE.BoxGeometry(0.06, 0.06, 1.35),
  casing: new THREE.CylinderGeometry(0.025, 0.025, 0.14, 5),
  mag:    new THREE.BoxGeometry(0.11, 0.34, 0.16),
  blood:  new THREE.BoxGeometry(0.10, 0.10, 0.10),
  decal:  new THREE.CircleGeometry(0.42, 8)
};

function spawnBrassCasing(worldPos, yaw) {
  if (GameState.casings.length > 90) {
    const old = GameState.casings.shift();
    scene.remove(old.mesh);
  }
  const mesh = new THREE.Mesh(SharedGeos.casing, SharedMats.casing);
  mesh.position.copy(worldPos);
  scene.add(mesh);

  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  GameState.casings.push({
    mesh,
    vx: rightX * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6,
    vy: 2.6 + Math.random() * 1.2,
    vz: rightZ * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6,
    rx: Math.random() * 18,
    rz: Math.random() * 18,
    life: 2.4,
    bounced: false
  });
}

function spawnDroppedMagazine(op) {
  if (GameState.droppedMags.length > 35) {
    const old = GameState.droppedMags.shift();
    scene.remove(old.mesh);
  }
  const mesh = new THREE.Mesh(SharedGeos.mag, SharedMats.weaponMetal);
  mesh.position.set(op.x + 0.15, 1.25, op.z - 0.25);
  scene.add(mesh);

  GameState.droppedMags.push({
    mesh,
    vx: (Math.random() - 0.5) * 0.8,
    vy: 0.4,
    vz: (Math.random() - 0.5) * 0.8,
    life: 6.0
  });
}

function spawnBloodSplatter3D(x, y, z, dirX, dirZ, isCrit) {
  const count = isCrit ? 9 : 5;
  for (let i = 0; i < count; i++) {
    if (GameState.bloodParticles.length > 140) {
      const old = GameState.bloodParticles.shift();
      scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(SharedGeos.blood, SharedMats.bloodHot);
    mesh.position.set(x, y, z);
    scene.add(mesh);

    GameState.bloodParticles.push({
      mesh,
      vx: dirX * (2.5 + Math.random() * 4.5) + (Math.random() - 0.5) * 3.0,
      vy: 1.5 + Math.random() * 3.2,
      vz: dirZ * (2.5 + Math.random() * 4.5) + (Math.random() - 0.5) * 3.0,
      life: 0.65
    });
  }

  if (GameState.bloodDecals.length > 85) {
    const old = GameState.bloodDecals.shift();
    scene.remove(old.mesh);
  }
  const decalMat = SharedMats.bloodHot.clone();
  const decal = new THREE.Mesh(SharedGeos.decal, decalMat);
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(x + (Math.random() - 0.5) * 0.6, 0.025, z + (Math.random() - 0.5) * 0.6);
  const s = (isCrit ? 1.5 : 0.9) + Math.random() * 0.7;
  decal.scale.set(s, s, 1);
  scene.add(decal);

  GameState.bloodDecals.push({
    mesh: decal,
    mat: decalMat,
    age: 0,
    maxAge: 10.0
  });
}

function fireOperatorWeapon3D(op, stats, baseYaw, target, bonusPrec) {
  op.muzzleFlash = 0.045;
  if (op.mesh3d) {
    op.mesh3d.userData.recoilOffset = 0.28;
    op.mesh3d.userData.flashMesh.visible = true;
    op.mesh3d.userData.muzzleLight.intensity = stats.suppressed ? 0.8 : 2.8;
  }

  SoundEngine.playGunshot(stats.category, stats.suppressed);

  const sinY = Math.sin(baseYaw);
  const cosY = Math.cos(baseYaw);
  const muzzleWorld = new THREE.Vector3(
    op.x + sinY * 1.45,
    1.55,
    op.z + cosY * 1.45
  );

  spawnBrassCasing(new THREE.Vector3(op.x + sinY * 0.7, 1.58, op.z + cosY * 0.7), baseYaw);

  const distToTarget = Math.hypot(target.x - op.x, target.z - op.z);
  const rangeFalloff = Math.max(0, (distToTarget / stats.range) * 0.14);
  const effectiveHitChance = Math.max(0.18, Math.min(0.98, stats.precision + bonusPrec - rangeFalloff));

  for (let p = 0; p < stats.pellets; p++) {
    op.shotsFired++;
    const isAccurate = Math.random() < effectiveHitChance;
    let yaw = baseYaw;
    let isIntentionalMiss = false;
    let missDist = stats.range;

    if (isAccurate) {
      yaw += (Math.random() - 0.5) * stats.spread;
    } else {
      const side = Math.random() < 0.5 ? -1 : 1;
      const minMissAngle = Math.atan2(target.radius + 0.65, Math.max(4, distToTarget));
      const extraBloom = stats.spread * (1.3 + Math.random() * 1.9);
      yaw += side * (minMissAngle + extraBloom);
      isIntentionalMiss = true;
      missDist = Math.min(stats.range, distToTarget + (Math.random() - 0.3) * 6.5);
    }

    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    const speed = 95;

    const tracerMesh = new THREE.Mesh(SharedGeos.tracer, SharedMats.tracer);
    tracerMesh.position.copy(muzzleWorld);
    tracerMesh.rotation.y = yaw;
    if (stats.caliber.includes('.50')) tracerMesh.scale.set(1.8, 1.8, 1.5);
    scene.add(tracerMesh);

    GameState.bullets.push({
      mesh: tracerMesh,
      x: muzzleWorld.x,
      y: muzzleWorld.y,
      z: muzzleWorld.z,
      vx: dirX * speed,
      vy: isIntentionalMiss ? -2.2 : -0.3,
      vz: dirZ * speed,
      dirX,
      dirZ,
      speed,
      traveled: 0,
      maxRange: stats.range,
      missDist,
      isIntentionalMiss,
      dmg: stats.dmg,
      pen: stats.pen,
      crit: stats.crit,
      owner: op
    });
  }
}

function applyDamageToZombie3D(z, dmg, ownerOp, isCrit, dirX = 0, dirZ = -1) {
  z.hp -= dmg;
  if (z.mesh3d) z.mesh3d.userData.hitRecoil = 0.25;
  spawnBloodSplatter3D(z.x, 1.35, z.z, dirX, dirZ, isCrit);

  if (z.hp <= 0) {
    const idx = GameState.zombies.indexOf(z);
    if (idx !== -1) {
      GameState.zombies.splice(idx, 1);
      GameState.kills++;
      if (ownerOp) {
        ownerOp.kills++;
        awardOperatorXp(ownerOp, z.xpReward);
      }

      const scrapGain = Math.round(z.scrapReward * (1 + GameState.bonuses.scrap));
      GameState.scrap += scrapGain;

      if (z.mesh3d) {
        z.mesh3d.rotation.x = -Math.PI / 2;
        z.mesh3d.position.y = 0.22;
        GameState.corpses.push({ mesh: z.mesh3d, life: 5.5 });
      }

      if (z.isBoss || z.isMiniBoss) {
        GameState.bossesKilled++;
        GameState.gunParts += z.isBoss ? 3 : 1;
        GameState.cameraShake = 0.75;
        SoundEngine.playExplosion(true);
        spawnExplosion3D(z.x, z.z, 5.5);
        setTimeout(() => openBossSupplyDraft(z.isBoss), 350);
      }
    }
  }
}

// ============================================================================
// 12. TACTICAL SUPPORT & 3D RAYCAST LASER DESIGNATOR
// ============================================================================
function armSupport(type) {
  if (GameState.cooldowns[type] > 0) return;
  GameState.armedSupport = GameState.armedSupport === type ? null : type;
  SoundEngine.playClick(820);
  if (GameState.armedSupport) showRadio(`DESIGNATE TARGET FOR ${type.toUpperCase()} STRIKE!`);
}

function triggerOverwatchBoost() {
  if (GameState.cooldowns.flare > 0) return;
  GameState.cooldowns.flare = 28;
  GameState.overclockTimer = 8;
  SoundEngine.playClick(1020);
  showRadio(`FIRE DISCIPLINE ACTIVE! +35% RPM & +25% PRECISION (8S)`);
}

function spawnExplosion3D(x, z, radius) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.4, radius, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.12, z);
  scene.add(ring);
  GameState.explosions.push({ mesh: ring, life: 0.42, maxLife: 0.42 });
}

function executeSupportStrike3D(type, x, z) {
  if (type === 'mortar') {
    GameState.cooldowns.mortar = 16;
    GameState.cameraShake = 0.55;
    SoundEngine.playExplosion(false);
    spawnExplosion3D(x, z, 6.2);
    damageArea3D(x, z, 6.2, 280 + GameState.wave * 35, 0.75);
    showRadio(`SPLASH! 60MM MORTAR IMPACT.`);
  } else if (type === 'a10') {
    GameState.cooldowns.a10 = 30;
    GameState.cameraShake = 0.85;
    SoundEngine.playExplosion(true);
    for (let sx = -CORRIDOR_HALF_W + 1.5; sx <= CORRIDOR_HALF_W - 1.5; sx += 3.2) {
      const sz = z + (Math.random() - 0.5) * 2.0;
      spawnExplosion3D(sx, sz, 4.5);
      damageArea3D(sx, sz, 4.5, 350 + GameState.wave * 45, 0.90);
    }
    showRadio(`BRRRRRRT! A-10 30MM STRAFE ACROSS CORRIDOR.`);
  }
  GameState.armedSupport = null;
}

function damageArea3D(x, z, radius, rawDmg, pen) {
  for (let i = GameState.zombies.length - 1; i >= 0; i--) {
    const zb = GameState.zombies[i];
    const d = Math.hypot(zb.x - x, zb.z - z);
    if (d <= radius + zb.radius) {
      const effArmor = Math.max(0, zb.armor * (1 - pen));
      applyDamageToZombie3D(zb, rawDmg * (1 - effArmor), null, false);
    }
  }
}

const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint3D = new THREE.Vector3();

function updateMouse3D(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouseNDC, camera);
  if (raycaster.ray.intersectPlane(groundPlane, hitPoint3D)) {
    GameState.laserWorldX = Math.max(-CORRIDOR_HALF_W, Math.min(CORRIDOR_HALF_W, hitPoint3D.x));
    GameState.laserWorldZ = Math.max(-50, Math.min(BARRICADE_Z - 1, hitPoint3D.z));

    const easting = Math.floor(7280 + GameState.laserWorldX * 4);
    const northing = Math.floor(1900 - GameState.laserWorldZ * 4);
    const mgrsEl = document.getElementById('hudMgrs');
    if (mgrsEl) mgrsEl.textContent = `47Q ${easting} ${northing}`;
  }
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  updateMouse3D(e);
  if (GameState.armedSupport) {
    executeSupportStrike3D(GameState.armedSupport, GameState.laserWorldX, GameState.laserWorldZ);
    return;
  }
  GameState.laserActive = true;
});

renderer.domElement.addEventListener('pointermove', (e) => {
  updateMouse3D(e);
});

window.addEventListener('pointerup', () => {
  GameState.laserActive = false;
});

// ============================================================================
// 13. MAIN 3D SIMULATION STEP
// ============================================================================
function updateSimulation(dt, elapsed) {
  if (GameState.phase === 'GAMEOVER' || GameState.pausedByModal) return;

  for (const key of ['mortar', 'a10', 'flare']) {
    if (GameState.cooldowns[key] > 0) GameState.cooldowns[key] = Math.max(0, GameState.cooldowns[key] - dt);
  }
  if (GameState.overclockTimer > 0) GameState.overclockTimer = Math.max(0, GameState.overclockTimer - dt);
  updateCooldownButtons();

  if (GameState.phase === 'COMBAT') {
    if (GameState.spawnQueue.length > 0) {
      GameState.spawnTimer -= dt;
      if (GameState.spawnTimer <= 0) {
        spawnZombie(GameState.spawnQueue.shift());
        GameState.spawnTimer = Math.max(0.30, 1.15 - GameState.wave * 0.045);
      }
    } else if (GameState.zombies.length === 0) {
      onWaveCompleted();
    }
  }

  const overclockRpm = GameState.overclockTimer > 0 ? 1.35 : 1.0;
  const overclockPrec = GameState.overclockTimer > 0 ? 0.25 : 0.0;

  GameState.operators.forEach((op, idx) => {
    if (op.mesh3d) {
      const ud = op.mesh3d.userData;
      ud.upperBody.position.y = 0.95 + Math.sin(elapsed * 2.8 + idx) * 0.025;
      if (ud.recoilOffset > 0) {
        ud.recoilOffset = Math.max(0, ud.recoilOffset - dt * 2.4);
        ud.weaponPivot.position.z = 0.20 - ud.recoilOffset;
      }
      if (op.muzzleFlash > 0) {
        op.muzzleFlash -= dt;
        if (op.muzzleFlash <= 0) {
          ud.flashMesh.visible = false;
          ud.muzzleLight.intensity = 0;
        }
      }
      ud.weaponPivot.rotation.x = op.reloading > 0 ? 0.55 : 0;
    }

    if (!op.weapon) return;
    const stats = getEffectiveCombatStats(op.weapon, op);

    if (op.reloading > 0) {
      op.reloading -= dt;
      if (op.reloading <= 0) {
        op.reloading = 0;
        op.ammo = stats.mag;
      }
      return;
    }

    if (op.fireCooldown > 0) op.fireCooldown -= dt;

    let target = null;
    if (GameState.laserActive) {
      let bestLaserDist = 8.5;
      for (const z of GameState.zombies) {
        const dOp = Math.hypot(z.x - op.x, z.z - op.z);
        if (dOp <= stats.range) {
          const dLaser = Math.hypot(z.x - GameState.laserWorldX, z.z - GameState.laserWorldZ);
          if (dLaser < bestLaserDist) {
            bestLaserDist = dLaser;
            target = z;
          }
        }
      }
    }

    if (!target) {
      let bestScore = -Infinity;
      for (const z of GameState.zombies) {
        const d = Math.hypot(z.x - op.x, z.z - op.z);
        if (d > stats.range) continue;
        let score = 0;
        if (op.targetMode === 'CLOSEST') score = z.z * 2.0 - d * 0.4;
        else if (op.targetMode === 'STRONGEST') score = z.maxHp + z.z;
        else if (op.targetMode === 'FASTEST') score = z.speed * 10 + z.z;
        if (score > bestScore) { bestScore = score; target = z; }
      }
    }

    if (target) {
      const aimYaw = Math.atan2(target.x - op.x, target.z - op.z);
      op.yaw = aimYaw;
      if (op.mesh3d) op.mesh3d.rotation.y = aimYaw;

      if (op.fireCooldown <= 0) {
        fireOperatorWeapon3D(op, stats, aimYaw, target, overclockPrec);
        const rps = (stats.rpm * overclockRpm) / 60;
        op.fireCooldown = 1 / rps;
        op.ammo--;
        if (op.ammo <= 0) {
          op.reloading = stats.reload;
          spawnDroppedMagazine(op);
        }
      }
    }
  });

  for (let i = GameState.bullets.length - 1; i >= 0; i--) {
    const b = GameState.bullets[i];
    b.x += b.vx * dt;
    b.y = Math.max(0.05, b.y + b.vy * dt);
    b.z += b.vz * dt;
    b.traveled += b.speed * dt;
    b.mesh.position.set(b.x, b.y, b.z);

    let hit = false;
    for (let j = GameState.zombies.length - 1; j >= 0; j--) {
      const z = GameState.zombies[j];
      const dist = Math.hypot(z.x - b.x, z.z - b.z);
      if (dist <= z.radius + 0.25) {
        const effArmor = Math.max(0, z.armor * (1 - b.pen));
        const isCrit = Math.random() < b.crit;
        const dmg = b.dmg * (1 - effArmor) * (isCrit ? 1.75 : 1.0);
        if (b.owner) b.owner.shotsHit++;
        applyDamageToZombie3D(z, dmg, b.owner, isCrit, b.dirX, b.dirZ);
        hit = true;
        break;
      }
    }

    if (hit || b.traveled >= b.missDist || b.traveled >= b.maxRange || b.z < -58 || Math.abs(b.x) > CORRIDOR_HALF_W + 2) {
      if (!hit && b.isIntentionalMiss) {
        spawnExplosion3D(b.x, b.z, 0.55);
      }
      scene.remove(b.mesh);
      GameState.bullets.splice(i, 1);
    }
  }

  for (let i = GameState.casings.length - 1; i >= 0; i--) {
    const c = GameState.casings[i];
    c.life -= dt;
    if (c.mesh.position.y > 0.04) {
      c.vy -= 14.5 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.z += c.rz * dt;
      if (c.mesh.position.y <= 0.04) {
        c.mesh.position.y = 0.04;
        if (!c.bounced) {
          c.bounced = true;
          c.vy = 1.1;
          c.vx *= 0.4;
          c.vz *= 0.4;
          SoundEngine.playCasingClink();
        }
      }
    }
    if (c.life <= 0) {
      scene.remove(c.mesh);
      GameState.casings.splice(i, 1);
    }
  }

  for (let i = GameState.droppedMags.length - 1; i >= 0; i--) {
    const m = GameState.droppedMags[i];
    m.life -= dt;
    if (m.mesh.position.y > 0.08) {
      m.vy -= 14.0 * dt;
      m.mesh.position.x += m.vx * dt;
      m.mesh.position.y = Math.max(0.08, m.mesh.position.y + m.vy * dt);
      m.mesh.position.z += m.vz * dt;
      m.mesh.rotation.x += 5 * dt;
    }
    if (m.life <= 0) {
      scene.remove(m.mesh);
      GameState.droppedMags.splice(i, 1);
    }
  }

  for (let i = GameState.bloodParticles.length - 1; i >= 0; i--) {
    const bp = GameState.bloodParticles[i];
    bp.life -= dt;
    bp.vy -= 12 * dt;
    bp.mesh.position.x += bp.vx * dt;
    bp.mesh.position.y = Math.max(0.03, bp.mesh.position.y + bp.vy * dt);
    bp.mesh.position.z += bp.vz * dt;
    if (bp.life <= 0) {
      scene.remove(bp.mesh);
      GameState.bloodParticles.splice(i, 1);
    }
  }

  for (let i = GameState.bloodDecals.length - 1; i >= 0; i--) {
    const bd = GameState.bloodDecals[i];
    bd.age += dt;
    const t = Math.min(1, bd.age / bd.maxAge);
    bd.mat.color.lerpColors(SharedMats.bloodHot.color, SharedMats.bloodCool.color, t);
    bd.mat.opacity = 0.85 * (1 - t * 0.7);
    if (bd.age >= bd.maxAge) {
      scene.remove(bd.mesh);
      bd.mat.dispose();
      GameState.bloodDecals.splice(i, 1);
    }
  }

  const stopZ = BARRICADE_Z - 1.3;
  const wireSlow = Math.min(0.45, (GameState.wallLevel - 1) * 0.08);

  for (let i = GameState.zombies.length - 1; i >= 0; i--) {
    const z = GameState.zombies[i];
    if (z.z < stopZ - z.radius) {
      const nearWire = (stopZ - z.z) < 4.5;
      const moveSpd = z.speed * (nearWire ? (1 - wireSlow) : 1);
      z.z += moveSpd * dt;

      z.wobblePhase += dt * 1.9;
      const desiredX = z.laneX + Math.sin(z.wobblePhase) * 0.85;
      z.x = Math.max(-CORRIDOR_HALF_W + z.radius + 0.5, Math.min(CORRIDOR_HALF_W - z.radius - 0.5, desiredX));

      if (z.mesh3d) {
        z.mesh3d.position.set(z.x, 0, z.z);
        const ud = z.mesh3d.userData;
        ud.stridePhase += dt * moveSpd * 3.4;
        ud.leftLeg.rotation.x = Math.sin(ud.stridePhase) * 0.55;
        ud.rightLeg.rotation.x = -Math.sin(ud.stridePhase) * 0.55;
        ud.leftArm.rotation.x = -0.35 + Math.cos(ud.stridePhase) * 0.18;
        ud.rightArm.rotation.x = -0.35 - Math.cos(ud.stridePhase) * 0.18;
        if (ud.hitRecoil > 0) {
          ud.hitRecoil = Math.max(0, ud.hitRecoil - dt * 2.0);
          ud.torso.rotation.x = -ud.hitRecoil;
        }
      }
    } else {
      z.attackCd -= dt;
      if (z.attackCd <= 0) {
        z.attackCd = 1.1;
        GameState.baseHp -= z.dmg;
        GameState.cameraShake = 0.25;
        if (GameState.baseHp <= 0) {
          GameState.baseHp = 0;
          triggerGameOver();
          return;
        }
      }
    }
  }

  for (let i = GameState.explosions.length - 1; i >= 0; i--) {
    const ex = GameState.explosions[i];
    ex.life -= dt;
    const s = 1 + (1 - ex.life / ex.maxLife) * 0.4;
    ex.mesh.scale.set(s, s, 1);
    ex.mesh.material.opacity = Math.max(0, ex.life / ex.maxLife);
    if (ex.life <= 0) {
      scene.remove(ex.mesh);
      ex.mesh.material.dispose();
      GameState.explosions.splice(i, 1);
    }
  }

  for (let i = GameState.corpses.length - 1; i >= 0; i--) {
    GameState.corpses[i].life -= dt;
    if (GameState.corpses[i].life <= 0) {
      scene.remove(GameState.corpses[i].mesh);
      GameState.corpses.splice(i, 1);
    }
  }

  const selOp = GameState.operators.find(o => o.id === GameState.selectedOperatorId) || GameState.operators[0];
  if (selOp) {
    selectionRing.position.set(selOp.x, 0.06, selOp.z);
    rangeArcMesh.position.set(selOp.x, 0.05, selOp.z);
    if (selOp.weapon) {
      const r = getEffectiveCombatStats(selOp.weapon, selOp).range;
      const scaleR = r / 26;
      rangeArcMesh.scale.set(scaleR, scaleR, 1);
    }
  }

  while (laserLinesGroup.children.length > 0) {
    const ch = laserLinesGroup.children[0];
    ch.geometry.dispose();
    laserLinesGroup.remove(ch);
  }

  if (GameState.armedSupport || GameState.laserActive) {
    laserTargetRing.visible = true;
    laserTargetRing.position.set(GameState.laserWorldX, 0.08, GameState.laserWorldZ);
    const ringScale = GameState.armedSupport === 'mortar' ? 4.2 : GameState.armedSupport === 'a10' ? 3.2 : 1.0;
    laserTargetRing.scale.set(ringScale, ringScale, 1);

    if (GameState.laserActive && !GameState.armedSupport) {
      const lineMat = new THREE.LineBasicMaterial({ color: 0xc99a45, transparent: true, opacity: 0.45 });
      GameState.operators.forEach(op => {
        if (!op.weapon) return;
        const pts = [new THREE.Vector3(op.x, 1.4, op.z), new THREE.Vector3(GameState.laserWorldX, 0.2, GameState.laserWorldZ)];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        laserLinesGroup.add(new THREE.Line(geo, lineMat));
      });
    }
  } else {
    laserTargetRing.visible = false;
  }

  if (GameState.cameraShake > 0) GameState.cameraShake = Math.max(0, GameState.cameraShake - dt * 1.8);
  const shakeX = (Math.random() - 0.5) * GameState.cameraShake * 1.6;
  const shakeZ = (Math.random() - 0.5) * GameState.cameraShake * 1.6;
  camera.position.set(
    CAM_BASE_POS.x + Math.sin(elapsed * 0.7) * 0.45 + shakeX,
    CAM_BASE_POS.y + Math.cos(elapsed * 0.9) * 0.25,
    CAM_BASE_POS.z + shakeZ
  );
  camera.lookAt(CAM_LOOK_AT);

  updateHudUI();
  renderOperatorSidebar(false);
  renderSelectedUnitInspector(false);
}

// ============================================================================
// 14. HUD, ROSTER & INSPECTOR UI RENDERERS
// ============================================================================
function setOptic(mode) {
  GameState.optic = mode;
  document.body.classList.remove('optic-whot', 'optic-bhot', 'optic-nvg');
  document.body.classList.add('optic-' + mode);

  ['whot', 'bhot', 'nvg'].forEach(m => {
    const btn = document.getElementById('btnOptic' + m.charAt(0).toUpperCase() + m.slice(1));
    if (!btn) return;
    btn.className = m === mode ? 'px-2 py-1 c2-btn-amber font-bold' : 'px-2 py-1 c2-btn';
  });

  updateOpticMaterials(mode);
  SoundEngine.playClick(900);
  showRadio(`SENSOR MODE: ${mode.toUpperCase()}`);
}

function toggleGameSpeed() {
  GameState.gameSpeed = GameState.gameSpeed === 1 ? 2 : 1;
  const btn = document.getElementById('btnSpeed');
  btn.textContent = GameState.gameSpeed + 'x';
  btn.className = GameState.gameSpeed === 2 ? 'px-2 py-1 c2-btn-amber font-bold' : 'px-2 py-1 c2-btn font-bold';
  SoundEngine.playClick(820);
}

let toastTimer = null;
function showRadio(msg) {
  const el = document.getElementById('radioToast');
  const txt = document.getElementById('radioText');
  if (!el || !txt) return;
  txt.textContent = `[TOC]: ${msg}`;
  el.classList.remove('opacity-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('opacity-0'), 2600);
}

function openBriefing() { document.getElementById('briefingModal').classList.remove('hidden'); }
function closeBriefing(autoStart = false) {
  document.getElementById('briefingModal').classList.add('hidden');
  SoundEngine.init();
  if (autoStart && GameState.phase === 'PREP') startNextWave();
}

function updateHudUI() {
  const waveEl = document.getElementById('hudWave');
  const statusStr = GameState.phase === 'COMBAT'
    ? `<span style="color: var(--accent-crimson);">(ACTIVE)</span>`
    : `<span style="color: var(--text-muted);">(PREP)</span>`;
  waveEl.innerHTML = `${String(GameState.wave).padStart(2, '0')} ${statusStr}`;

  document.getElementById('hudHpText').textContent = `${Math.max(0, Math.ceil(GameState.baseHp))}/${GameState.baseMaxHp}`;
  const hpPct = Math.max(0, Math.min(100, (GameState.baseHp / GameState.baseMaxHp) * 100));
  const hpBar = document.getElementById('hudHpBar');
  hpBar.style.width = hpPct + '%';
  hpBar.style.backgroundColor = hpPct <= 30 ? 'var(--accent-crimson)' : hpPct <= 60 ? 'var(--accent-amber)' : 'var(--text-main)';

  document.getElementById('hudScrap').textContent = GameState.scrap;
  document.getElementById('hudParts').textContent = GameState.gunParts;
  document.getElementById('invBadge').textContent = GameState.inventory.length;
  document.getElementById('squadCountBadge').textContent = `${GameState.operators.length}/${GameState.maxOperatorSlots}`;

  const recBtn = document.getElementById('btnSidebarRecruit');
  if (recBtn) {
    if (GameState.operators.length >= GameState.maxOperatorSlots) {
      recBtn.textContent = 'SQUAD FULL (6/6)';
      recBtn.disabled = true;
    } else {
      const cost = 180 + (GameState.operators.length - 3) * 140;
      recBtn.textContent = `+ RECRUIT PVT (${cost})`;
      recBtn.disabled = GameState.scrap < cost;
    }
  }

  const startBtn = document.getElementById('btnStartWave');
  if (GameState.phase === 'PREP') {
    startBtn.disabled = false;
    const isBoss = GameState.wave % 10 === 0;
    const isMini = GameState.wave % 5 === 0 && !isBoss;
    startBtn.textContent = isBoss ? `⚠ BOSS WAVE ${String(GameState.wave).padStart(2, '0')} ▶`
                         : isMini ? `⚠ MINI-BOSS WAVE ${String(GameState.wave).padStart(2, '0')} ▶`
                         : `DEPLOY WAVE ${String(GameState.wave).padStart(2, '0')} ▶`;
  } else {
    startBtn.disabled = true;
    startBtn.textContent = `HOSTILES: ${GameState.zombies.length + GameState.spawnQueue.length}`;
  }

  const boss = GameState.zombies.find(z => z.isBoss || z.isMiniBoss);
  const bossHud = document.getElementById('bossHud');
  if (boss) {
    bossHud.classList.remove('hidden');
    document.getElementById('bossName').textContent = boss.name;
    document.getElementById('bossHpText').textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
    document.getElementById('bossHpBar').style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
  } else {
    bossHud.classList.add('hidden');
  }
}

let lastSidebarRender = 0;
function renderOperatorSidebar(force = false) {
  const now = performance.now();
  if (!force && now - lastSidebarRender < 140) return;
  lastSidebarRender = now;

  const container = document.getElementById('operatorSidebar');
  if (!container) return;
  container.innerHTML = '';

  GameState.operators.forEach(op => {
    const isSelected = op.id === GameState.selectedOperatorId;
    const rank = getRankData(op.level);
    const cls = SOLDIER_CLASSES[op.unitClass];

    const card = document.createElement('div');
    card.onclick = () => {
      GameState.selectedOperatorId = op.id;
      SoundEngine.playClick(760);
      renderOperatorSidebar(true);
      renderSelectedUnitInspector(true);
    };

    card.className = 'p-2 border cursor-pointer transition text-xs flex flex-col gap-1';
    card.style.backgroundColor = isSelected ? 'var(--bg-elevated)' : 'var(--bg-card)';
    card.style.borderColor = isSelected ? 'var(--accent-amber)' : 'var(--border-hair)';

    if (!op.weapon) {
      card.innerHTML = `
        <div class="flex justify-between items-center font-mono-tech">
          <span class="font-bold"><span style="color: var(--accent-amber);">${rank.code}</span> ${op.callsign.split(' ')[0]}</span>
          <span class="text-[10px] px-1 c2-card">${cls.shortTag}</span>
        </div>
        <div class="text-[11px]" style="color: var(--accent-crimson);">UNARMED</div>
      `;
    } else {
      const stats = getEffectiveCombatStats(op.weapon, op);
      const ammoPct = op.reloading > 0 ? ((1 - op.reloading / stats.reload) * 100) : ((op.ammo / stats.mag) * 100);
      card.innerHTML = `
        <div class="flex justify-between items-center font-mono-tech">
          <span class="font-bold truncate"><span style="color: var(--accent-amber);">${rank.code}</span> ${op.callsign.split(' ')[0]}</span>
          <span class="text-[10px] px-1 c2-card">${cls.shortTag} LV.${op.level}</span>
        </div>
        <div class="text-[11px] truncate font-semibold" style="color: var(--text-muted);">${stats.name}</div>
        <div class="w-full h-1 bg-black border" style="border-color: var(--border-hair);">
          <div class="h-full" style="width: ${Math.max(0, Math.min(100, ammoPct))}%; background-color: ${op.reloading > 0 ? 'var(--accent-amber)' : 'var(--text-main)'};"></div>
        </div>
        <div class="flex justify-between text-[10px] font-mono-tech" style="color: var(--text-dim);">
          <span>${op.reloading > 0 ? 'RELOAD' : `${op.ammo}/${stats.mag}`}</span>
          <span>ACC:${Math.round(stats.precision * 100)}%</span>
        </div>
      `;
    }
    container.appendChild(card);
  });
}

let lastInspectorRender = 0;
function renderSelectedUnitInspector(force = false) {
  const now = performance.now();
  if (!force && now - lastInspectorRender < 160) return;
  lastInspectorRender = now;

  const box = document.getElementById('selectedUnitInspector');
  if (!box) return;

  const op = GameState.operators.find(o => o.id === GameState.selectedOperatorId) || GameState.operators[0];
  if (!op) return;

  const rank = getRankData(op.level);
  const cls = SOLDIER_CLASSES[op.unitClass];
  const trainCost = 45 + op.level * 35;
  const canPromote = op.level < SOLDIER_RANKS.length;
  const hitRate = op.shotsFired > 0 ? Math.round((op.shotsHit / op.shotsFired) * 100) : 100;

  let weaponBlock = `<div class="p-2 c2-card text-[11px]" style="color: var(--accent-crimson);">ไม่ได้ติดตั้งอาวุธ</div>`;
  if (op.weapon) {
    const st = getEffectiveCombatStats(op.weapon, op);
    const matchStyle = st.match.status === 'PENALTY'
      ? `color: var(--accent-crimson); border-color: var(--accent-crimson);`
      : st.match.status === 'OPTIMAL'
      ? `color: var(--accent-amber); border-color: var(--accent-amber);`
      : `color: var(--text-muted); border-color: var(--border-hair);`;

    weaponBlock = `
      <div class="p-2 c2-card space-y-1.5">
        <div class="text-[10px] font-mono-tech" style="color: var(--text-muted);">${st.category} // ${st.caliber}</div>
        <div class="font-bold text-xs">${st.name} <span style="color: var(--accent-amber);">Mk.${toRoman(st.mk)}</span></div>
        <div class="px-1.5 py-0.5 border text-[10px] font-mono-tech font-bold" style="${matchStyle}">${st.match.label}</div>
        <div class="grid grid-cols-2 gap-1 text-[10px] font-mono-tech pt-1 border-t" style="border-color: var(--border-hair);">
          <div>RPM: <strong>${st.rpm}</strong></div>
          <div>RANGE: <strong>${st.range}m</strong></div>
          <div>ACC: <strong style="color: ${st.precision < 0.55 ? 'var(--accent-crimson)' : 'var(--text-main)'};">${Math.round(st.precision * 100)}%</strong></div>
          <div>PEN: <strong>${Math.round(st.pen * 100)}%</strong></div>
          <div>DMG: <strong>${st.dmg}${st.pellets > 1 ? 'x'+st.pellets : ''}</strong></div>
          <div>HIT%: <strong>${hitRate}%</strong></div>
        </div>
      </div>
    `;
  }

  const perkListHtml = op.perks.length > 0
    ? op.perks.map(pid => {
        const pObj = SOLDIER_PERK_POOL.find(x => x.id === pid);
        return pObj ? `<div class="text-[10px] font-mono-tech px-1.5 py-0.5 c2-card" style="color: var(--accent-amber);">★ ${pObj.name}</div>` : '';
      }).join('')
    : `<div class="text-[10px] font-mono-tech" style="color: var(--text-dim);">ยังไม่มี Perk ประจำตัว (เลื่อนยศเพื่อปลดล็อก)</div>`;

  box.innerHTML = `
    <div class="p-2 c2-card">
      <div class="flex justify-between items-center font-mono-tech">
        <span class="text-[10px] font-bold" style="color: var(--accent-amber);">RANK: ${rank.code}</span>
        <span class="text-[10px] px-1 c2-surface border">LV.${op.level}/7</span>
      </div>
      <div class="font-bold text-sm mt-0.5">${op.callsign}</div>
      <div class="text-[11px]" style="color: var(--text-muted);">${cls.thaiName}</div>
      <div class="mt-1.5 w-full h-1 bg-black border" style="border-color: var(--border-hair);">
        <div class="h-full" style="width: ${canPromote ? Math.min(100, (op.xp / rank.xpReq) * 100) : 100}%; background-color: var(--accent-amber);"></div>
      </div>
      <div class="flex justify-between text-[10px] font-mono-tech mt-0.5" style="color: var(--text-dim);">
        <span>XP: ${op.xp}/${canPromote ? rank.xpReq : 'MAX'}</span>
        <span>KILLS: ${op.kills}</span>
      </div>
    </div>

    <button onclick="trainOperator(${op.id})" ${!canPromote || GameState.scrap < trainCost ? 'disabled' : ''} class="c2-btn-amber w-full py-1.5 px-2 text-left">
      <div class="flex justify-between items-center text-[11px] font-mono-tech font-bold">
        <span>${canPromote ? '▲ FIELD PROMOTION' : '★ MAX RANK'}</span>
        <span>${canPromote ? trainCost + ' SCRAP' : ''}</span>
      </div>
      <div class="text-[10px]" style="color: var(--text-muted);">${op.level === 1 ? 'เลื่อนเป็น PFC เพื่อเลือกสายอาชีพ XCOM' : 'เลื่อนยศและปลดล็อก Perk ประจำตัว'}</div>
    </button>

    ${weaponBlock}

    <div class="space-y-1">
      <div class="text-[10px] font-mono-tech" style="color: var(--text-muted);">SOLDIER PERKS // ความสามารถประจำตัว</div>
      ${perkListHtml}
    </div>

    <div class="p-2 c2-card space-y-1 mt-auto">
      <div class="text-[10px] font-mono-tech" style="color: var(--text-muted);">TARGET PRIORITY</div>
      <div class="grid grid-cols-3 gap-1 text-[10px] font-mono-tech">
        ${['CLOSEST', 'STRONGEST', 'FASTEST'].map(m => `
          <button onclick="setOperatorPriority(${op.id}, '${m}')" class="py-1 ${op.targetMode === m ? 'c2-btn-amber font-bold' : 'c2-btn'}">
            ${m.slice(0, 5)}
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function setOperatorPriority(opId, mode) {
  const op = GameState.operators.find(o => o.id === opId);
  if (!op) return;
  op.targetMode = mode;
  SoundEngine.playClick(640);
  renderSelectedUnitInspector(true);
}

function toRoman(num) { return num === 1 ? 'I' : num === 2 ? 'II' : num === 3 ? 'III' : 'IV'; }

function onWaveCompleted() {
  GameState.phase = 'PREP';
  const waveBonus = 65 + GameState.wave * 15;
  GameState.scrap += waveBonus;
  if (GameState.wave % 2 === 0) GameState.gunParts += 1;

  GameState.operators.forEach(op => {
    awardOperatorXp(op, 35);
    if (op.weapon) {
      op.reloading = 0;
      op.ammo = getEffectiveCombatStats(op.weapon, op).mag;
    }
  });

  showRadio(`WAVE ${String(GameState.wave).padStart(2, '0')} CLEARED! +${waveBonus} SALVAGE.`);
  GameState.wave++;
  updateHudUI();
  renderOperatorSidebar(true);
  renderSelectedUnitInspector(true);
}

function updateCooldownButtons() {
  const m = GameState.cooldowns.mortar;
  document.getElementById('cdMortar').textContent = m > 0 ? `CD: ${m.toFixed(1)}s` : 'READY // HE';
  document.getElementById('btnSupportMortar').disabled = m > 0;

  const a = GameState.cooldowns.a10;
  document.getElementById('cdA10').textContent = a > 0 ? `CD: ${a.toFixed(1)}s` : 'READY // 30mm';
  document.getElementById('btnSupportA10').disabled = a > 0;

  const f = GameState.cooldowns.flare;
  document.getElementById('cdFlare').textContent = GameState.overclockTimer > 0
    ? `ACTIVE: ${GameState.overclockTimer.toFixed(1)}s`
    : (f > 0 ? `CD: ${f.toFixed(1)}s` : 'READY // +RPM/ACC');
  document.getElementById('btnSupportFlare').disabled = f > 0;
}

function triggerGameOver() {
  GameState.phase = 'GAMEOVER';
  document.getElementById('goWave').textContent = GameState.wave;
  document.getElementById('goKills').textContent = GameState.kills;
  document.getElementById('goBosses').textContent = GameState.bossesKilled;
  document.getElementById('gameOverModal').classList.remove('hidden');
}

// ============================================================================
// 15. ARMORY, GUNSMITH & BOSS SUPPLY DRAFT
// ============================================================================
function openArmory() {
  SoundEngine.playClick(740);
  GameState.pausedByModal = true;
  document.getElementById('armoryModal').classList.remove('hidden');
  renderArmory();
}

function closeArmory() {
  SoundEngine.playClick(600);
  GameState.pausedByModal = false;
  document.getElementById('armoryModal').classList.add('hidden');
  updateHudUI();
  renderOperatorSidebar(true);
  renderSelectedUnitInspector(true);
}

function setInvFilter(filter) {
  GameState.invFilter = filter;
  document.querySelectorAll('.inv-filter-btn').forEach(btn => {
    btn.className = `inv-filter-btn px-2 py-0.5 ${btn.dataset.filter === filter ? 'c2-btn-amber font-bold' : 'c2-btn'}`;
  });
  renderArmory();
}

function renderArmory() {
  document.getElementById('armoryScrap').textContent = GameState.scrap;
  document.getElementById('armoryParts').textContent = GameState.gunParts;
  document.getElementById('wallLvl').textContent = GameState.wallLevel;
  document.getElementById('wallCost').textContent = `${120 * GameState.wallLevel} SALVAGE`;

  const unlockBtn = document.getElementById('btnUnlockSlot');
  if (GameState.operators.length >= GameState.maxOperatorSlots) {
    unlockBtn.textContent = 'SQUAD FULL (6/6)';
    unlockBtn.disabled = true;
  } else {
    const cost = 180 + (GameState.operators.length - 3) * 140;
    unlockBtn.textContent = `+ RECRUIT PVT (${cost})`;
    unlockBtn.disabled = GameState.scrap < cost;
  }

  const opList = document.getElementById('armoryOperatorsList');
  opList.innerHTML = '';
  GameState.operators.forEach((op, idx) => {
    const rank = getRankData(op.level);
    const cls = SOLDIER_CLASSES[op.unitClass];
    const div = document.createElement('div');
    div.className = 'p-2.5 c2-card flex flex-col gap-1';

    let weaponLine = `<div class="text-[11px]" style="color: var(--accent-crimson);">EMPTY SLOT — เลือกปืนในคลังเพื่อติดตั้ง</div>`;
    if (op.weapon) {
      const st = getEffectiveCombatStats(op.weapon, op);
      weaponLine = `
        <div class="flex justify-between items-center text-xs">
          <span class="font-bold">${st.name} <span style="color: var(--accent-amber);">Mk.${toRoman(st.mk)}</span></span>
          <button onclick="unequipOperatorWeapon(${idx})" class="text-[10px] px-1.5 py-0.5 c2-btn">UNEQUIP</button>
        </div>
        <div class="flex justify-between text-[10px] font-mono-tech" style="color: var(--text-muted);">
          <span>${st.match.label}</span>
          <span>ACC:${Math.round(st.precision*100)}% | RPM:${st.rpm}</span>
        </div>
      `;
    }

    div.innerHTML = `
      <div class="flex justify-between items-center text-xs">
        <span class="font-bold"><span style="color: var(--accent-amber);" class="font-mono-tech">[${rank.code}]</span> ${op.callsign}</span>
        <span class="text-[10px] font-mono-tech px-1.5 c2-surface border">${cls.thaiName}</span>
      </div>
      ${weaponLine}
    `;
    opList.appendChild(div);
  });

  const grid = document.getElementById('armoryInventoryGrid');
  grid.innerHTML = '';
  const items = GameState.inventory.filter(item => {
    if (GameState.invFilter === 'WEAPONS') return item.kind === 'WEAPON';
    if (GameState.invFilter === 'MODS') return item.kind === 'MOD';
    return true;
  });

  if (items.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-8 text-xs font-mono-tech" style="color: var(--text-dim);">คลังแสงว่างเปล่า</div>`;
  } else {
    items.forEach(item => {
      const selected = item.uid === GameState.selectedInvUid;
      const card = document.createElement('div');
      card.onclick = () => {
        GameState.selectedInvUid = item.uid;
        SoundEngine.playClick(700);
        renderArmory();
      };

      if (item.kind === 'WEAPON') {
        const st = getEffectiveCombatStats(item, null);
        card.className = `p-2 border cursor-pointer transition flex flex-col justify-between ${selected ? 'c2-btn-amber' : `c2-card tier-${st.rarity}`}`;
        card.innerHTML = `
          <div>
            <div class="flex justify-between items-center text-[10px] font-mono-tech" style="color: var(--text-muted);">
              <span>${st.category}</span>
              <span class="font-bold" style="color: var(--accent-amber);">Mk.${toRoman(st.mk)}</span>
            </div>
            <div class="text-xs font-bold leading-tight mt-0.5">${st.name}</div>
            <div class="text-[10px] font-mono-tech mt-0.5" style="color: var(--text-dim);">${st.caliber}</div>
          </div>
          <div class="mt-2 pt-1 border-t flex justify-between text-[10px] font-mono-tech" style="border-color: var(--border-hair);">
            <span>DMG:${st.dmg}${st.pellets > 1 ? 'x'+st.pellets : ''}</span>
            <span>ACC:${Math.round(st.precision*100)}%</span>
          </div>
        `;
      } else {
        card.className = `p-2 border cursor-pointer transition flex flex-col justify-between ${selected ? 'c2-btn-amber' : 'c2-card'}`;
        card.innerHTML = `
          <div>
            <div class="text-[10px] font-mono-tech" style="color: var(--text-muted);">ATTACHMENT</div>
            <div class="text-xs font-bold leading-tight mt-0.5">${item.name}</div>
          </div>
          <div class="mt-2 pt-1 border-t text-[10px] font-mono-tech" style="border-color: var(--border-hair); color: var(--accent-amber);">${item.statText}</div>
        `;
      }
      grid.appendChild(card);
    });
  }

  renderGunsmithBench();
}

function renderGunsmithBench() {
  const bench = document.getElementById('gunsmithDetail');
  const item = GameState.inventory.find(i => i.uid === GameState.selectedInvUid);
  if (!item) {
    bench.innerHTML = `<div class="text-center my-auto py-8 font-mono-tech" style="color: var(--text-dim);">คลิกเลือกปืนหรืออุปกรณ์ในคลัง<br/>เพื่อดูค่าความถนัดและติดตั้ง</div>`;
    return;
  }

  if (item.kind === 'WEAPON') {
    const st = getEffectiveCombatStats(item, null);
    const duplicate = GameState.inventory.find(other =>
      other.uid !== item.uid && other.kind === 'WEAPON' && other.baseId === item.baseId && other.mk === item.mk
    );

    const equipButtons = GameState.operators.map((op, idx) => {
      const preview = getEffectiveCombatStats(item, op);
      const stColor = preview.match.status === 'PENALTY' ? 'var(--accent-crimson)' : preview.match.status === 'OPTIMAL' ? 'var(--accent-amber)' : 'var(--text-muted)';
      return `
        <button onclick="equipWeaponToOperator('${item.uid}', ${idx})" class="c2-btn px-2 py-1.5 text-[11px] font-mono-tech text-left">
          <div class="flex justify-between font-bold">
            <span>→ ${op.callsign.split(' ')[0]} (${SOLDIER_CLASSES[op.unitClass].shortTag})</span>
            <span style="color: ${stColor};">${preview.match.status}</span>
          </div>
          <div class="text-[10px]" style="color: var(--text-muted);">ACC: ${Math.round(preview.precision * 100)}% | RPM: ${preview.rpm}</div>
        </button>
      `;
    }).join('');

    bench.innerHTML = `
      <div class="space-y-2">
        <div>
          <span class="text-[10px] font-mono-tech px-1.5 py-0.5 c2-surface border">${st.category} // ${st.caliber}</span>
          <h4 class="text-sm font-bold mt-1">${st.name} <span style="color: var(--accent-amber);">Mk.${toRoman(st.mk)}</span></h4>
          <p class="text-[11px] mt-1" style="color: var(--text-muted);">${st.desc}</p>
        </div>
        <div class="grid grid-cols-2 gap-1 c2-surface p-2 border font-mono-tech text-[10px]">
          <div>DMG: <strong>${st.dmg}${st.pellets > 1 ? 'x'+st.pellets : ''}</strong></div>
          <div>RPM: <strong>${st.rpm}</strong></div>
          <div>PEN: <strong>${Math.round(st.pen * 100)}%</strong></div>
          <div>ACC: <strong>${Math.round(st.precision * 100)}%</strong></div>
        </div>
        <div class="space-y-1">
          <div class="text-[10px] font-mono-tech font-bold" style="color: var(--text-muted);">EQUIP TO OPERATOR:</div>
          <div class="grid grid-cols-1 gap-1 max-h-36 overflow-y-auto">${equipButtons}</div>
        </div>
      </div>
      <div class="pt-2 mt-2 border-t space-y-1.5 font-mono-tech" style="border-color: var(--border-hair);">
        <button onclick="mergeWeapon('${item.uid}')" ${!duplicate || item.mk >= 3 ? 'disabled' : ''} class="w-full py-1.5 c2-btn-amber font-bold text-xs">
          ${item.mk >= 3 ? 'MAX TIER (Mk.III)' : duplicate ? `MERGE DUPLICATE → Mk.${toRoman(item.mk + 1)}` : 'NEED DUPLICATE TO MERGE'}
        </button>
        <button onclick="scrapItem('${item.uid}')" class="w-full py-1 c2-btn text-[11px]">DISMANTLE (+45 SALVAGE)</button>
      </div>
    `;
  } else {
    const attachTargets = GameState.operators.filter(op => op.weapon).map(op => `
      <button onclick="attachModToOperatorWeapon('${item.uid}', ${op.id})" class="c2-btn px-2 py-1.5 text-[11px] font-mono-tech text-left">
        MOUNT ON ${op.callsign.split(' ')[0]}'s ${op.weapon.name}
      </button>
    `).join('');

    const invWeapons = GameState.inventory.filter(w => w.kind === 'WEAPON').map(w => `
      <button onclick="attachModToInvWeapon('${item.uid}', '${w.uid}')" class="c2-btn px-2 py-1.5 text-[11px] font-mono-tech text-left">
        MOUNT ON [INV] ${w.name} Mk.${toRoman(w.mk)}
      </button>
    `).join('');

    bench.innerHTML = `
      <div class="space-y-2.5">
        <div>
          <span class="text-[10px] font-mono-tech px-1.5 py-0.5 c2-surface border">ATTACHMENT</span>
          <h4 class="text-sm font-bold mt-1">${item.name}</h4>
          <div class="text-xs font-mono-tech mt-1" style="color: var(--accent-amber);">${item.statText}</div>
        </div>
        <div class="space-y-1">
          <div class="text-[10px] font-mono-tech font-bold" style="color: var(--text-muted);">MOUNT TO WEAPON:</div>
          <div class="flex flex-col gap-1 max-h-48 overflow-y-auto">${attachTargets}${invWeapons}</div>
        </div>
      </div>
      <button onclick="scrapItem('${item.uid}')" class="w-full py-1.5 mt-3 c2-btn text-[11px] font-mono-tech">SALVAGE MOD (+40 SALVAGE)</button>
    `;
  }
}

function equipWeaponToOperator(weaponUid, opIdx) {
  const invIdx = GameState.inventory.findIndex(i => i.uid === weaponUid);
  if (invIdx === -1) return;
  const [weapon] = GameState.inventory.splice(invIdx, 1);
  const op = GameState.operators[opIdx];
  if (op.weapon) GameState.inventory.push(op.weapon);
  op.weapon = weapon;
  op.reloading = 0;
  op.ammo = getEffectiveCombatStats(weapon, op).mag;
  rebuildOperatorWeaponMesh(op);
  GameState.selectedInvUid = null;
  GameState.selectedOperatorId = op.id;
  SoundEngine.playClick(860);
  renderArmory();
}

function unequipOperatorWeapon(opIdx) {
  const op = GameState.operators[opIdx];
  if (!op || !op.weapon) return;
  GameState.inventory.push(op.weapon);
  op.weapon = null;
  rebuildOperatorWeaponMesh(op);
  SoundEngine.playClick(550);
  renderArmory();
}

function mergeWeapon(weaponUid) {
  const target = GameState.inventory.find(i => i.uid === weaponUid);
  if (!target || target.mk >= 3) return;
  const dupIdx = GameState.inventory.findIndex(other =>
    other.uid !== target.uid && other.kind === 'WEAPON' && other.baseId === target.baseId && other.mk === target.mk
  );
  if (dupIdx === -1) return;
  GameState.inventory.splice(dupIdx, 1);
  target.mk += 1;
  SoundEngine.playClick(1050);
  renderArmory();
}

function attachModToOperatorWeapon(modUid, opId) {
  const modIdx = GameState.inventory.findIndex(i => i.uid === modUid);
  const op = GameState.operators.find(o => o.id === opId);
  if (modIdx === -1 || !op || !op.weapon) return;
  const [mod] = GameState.inventory.splice(modIdx, 1);
  if (op.weapon.mod) GameState.inventory.push(op.weapon.mod);
  op.weapon.mod = mod;
  op.ammo = getEffectiveCombatStats(op.weapon, op).mag;
  GameState.selectedInvUid = null;
  SoundEngine.playClick(950);
  renderArmory();
}

function attachModToInvWeapon(modUid, weaponUid) {
  const modIdx = GameState.inventory.findIndex(i => i.uid === modUid);
  const w = GameState.inventory.find(i => i.uid === weaponUid);
  if (modIdx === -1 || !w) return;
  const [mod] = GameState.inventory.splice(modIdx, 1);
  if (w.mod) GameState.inventory.push(w.mod);
  w.mod = mod;
  GameState.selectedInvUid = weaponUid;
  SoundEngine.playClick(950);
  renderArmory();
}

function scrapItem(uid) {
  const idx = GameState.inventory.findIndex(i => i.uid === uid);
  if (idx === -1) return;
  const [item] = GameState.inventory.splice(idx, 1);
  if (item.kind === 'WEAPON') { GameState.scrap += 45 * item.mk; GameState.gunParts += 1; }
  else GameState.scrap += 40;
  GameState.selectedInvUid = null;
  SoundEngine.playClick(480);
  renderArmory();
  updateHudUI();
}

function buySupplyCrate() {
  if (GameState.scrap < 110) return;
  GameState.scrap -= 110;
  SoundEngine.playClick(880);
  if (Math.random() < 0.72) {
    const pool = WEAPON_DB.filter(w => w.rarity !== 'proto' || GameState.wave >= 5);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const wInst = createWeaponInstance(pick.id, 1);
    GameState.inventory.push(wInst);
    GameState.selectedInvUid = wInst.uid;
  } else {
    const pickMod = ATTACHMENT_DB[Math.floor(Math.random() * ATTACHMENT_DB.length)];
    const mInst = createModInstance(pickMod.id);
    GameState.inventory.push(mInst);
    GameState.selectedInvUid = mInst.uid;
  }
  renderArmory();
  updateHudUI();
}

function unlockOperatorSlot() {
  if (GameState.operators.length >= GameState.maxOperatorSlots) return;
  const cost = 180 + (GameState.operators.length - 3) * 140;
  if (GameState.scrap < cost) return;
  GameState.scrap -= cost;

  const names = ['DELTA-4 // CHEN', 'ECHO-5 // KOWALSKI', 'FOXTROT-6 // FROST'];
  const idx = GameState.operators.length;
  const op = createOperatorEntity(idx, names[idx - 3] || `UNIT-${idx + 1}`, 'g19');
  GameState.operators.push(op);
  GameState.selectedOperatorId = op.id;
  repositionOperators3D();
  SoundEngine.playClick(950);
  if (!document.getElementById('armoryModal').classList.contains('hidden')) renderArmory();
  updateHudUI();
  renderOperatorSidebar(true);
  renderSelectedUnitInspector(true);
}

function repairBase() {
  if (GameState.scrap < 60 || GameState.baseHp >= GameState.baseMaxHp) return;
  GameState.scrap -= 60;
  GameState.baseHp = Math.min(GameState.baseMaxHp, GameState.baseHp + 250);
  SoundEngine.playClick(760);
  updateHudUI();
  if (!document.getElementById('armoryModal').classList.contains('hidden')) renderArmory();
}

function upgradeWall() {
  const cost = 120 * GameState.wallLevel;
  if (GameState.scrap < cost) return;
  GameState.scrap -= cost;
  GameState.wallLevel++;
  GameState.baseMaxHp += 250;
  GameState.baseHp += 250;
  SoundEngine.playClick(900);
  renderArmory();
  updateHudUI();
}

function openBossSupplyDraft(isMajorBoss) {
  GameState.pausedByModal = true;
  const modal = document.getElementById('draftModal');
  const container = document.getElementById('draftCardsContainer');
  document.getElementById('draftTitle').textContent = isMajorBoss
    ? 'APEX BOSS CACHE // TIER-1 AIRDROP'
    : 'MINI-BOSS CACHE // TACTICAL AIRDROP';
  container.innerHTML = '';

  const choices = [];
  const highGuns = WEAPON_DB.filter(w =>
    isMajorBoss ? (w.rarity === 'tier1' || w.rarity === 'proto') : (w.rarity === 'custom' || w.rarity === 'tier1')
  );
  const gunPick = highGuns[Math.floor(Math.random() * highGuns.length)];
  const gunMk = isMajorBoss ? 2 : 1;
  choices.push({
    tag: `FIREARM // ${gunPick.category}`,
    title: `${gunPick.name} Mk.${toRoman(gunMk)}`,
    sub: gunPick.caliber,
    desc: gunPick.desc,
    onSelect: () => GameState.inventory.push(createWeaponInstance(gunPick.id, gunMk))
  });

  const perkPick = GLOBAL_PERK_POOL[Math.floor(Math.random() * GLOBAL_PERK_POOL.length)];
  choices.push({
    tag: 'DOCTRINE // PASSIVE',
    title: perkPick.name,
    sub: 'SQUAD-WIDE UPGRADE',
    desc: perkPick.desc,
    onSelect: () => perkPick.apply()
  });

  const modPick = ATTACHMENT_DB[Math.floor(Math.random() * ATTACHMENT_DB.length)];
  const bonusScrap = isMajorBoss ? 260 : 140;
  choices.push({
    tag: 'ATTACHMENT + SALVAGE',
    title: modPick.name,
    sub: `${modPick.statText} + ${bonusScrap} SALVAGE`,
    desc: 'รับชุดแต่งปืนระดับปฏิบัติการพิเศษ พร้อมทรัพยากรซ่อมบำรุงฐาน',
    onSelect: () => { GameState.inventory.push(createModInstance(modPick.id)); GameState.scrap += bonusScrap; }
  });

  choices.forEach(c => {
    const card = document.createElement('div');
    card.className = 'p-4 c2-card flex flex-col justify-between hover:border-amber-400 transition cursor-pointer';
    card.innerHTML = `
      <div>
        <div class="text-[10px] font-mono-tech uppercase" style="color: var(--text-muted);">${c.tag}</div>
        <h3 class="text-base font-bold mt-1">${c.title}</h3>
        <div class="text-xs font-mono-tech mt-0.5" style="color: var(--accent-amber);">${c.sub}</div>
        <p class="text-xs mt-3 leading-relaxed" style="color: var(--text-muted);">${c.desc}</p>
      </div>
      <button class="mt-4 w-full py-2 c2-btn-amber font-mono-tech font-bold text-xs tracking-wider">CLAIM REWARD ▶</button>
    `;
    card.onclick = () => {
      SoundEngine.playClick(980);
      c.onSelect();
      GameState.pausedByModal = false;
      modal.classList.add('hidden');
      updateHudUI();
      renderOperatorSidebar(true);
      renderSelectedUnitInspector(true);
    };
    container.appendChild(card);
  });

  modal.classList.remove('hidden');
}

// ============================================================================
// 16. RESIZE, HOTKEYS & RENDER LOOP
// ============================================================================
function onResize() {
  const rect = threeContainer.getBoundingClientRect();
  const w = Math.max(300, rect.width);
  const h = Math.max(260, rect.height);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', onResize);

window.addEventListener('keydown', (e) => {
  if (e.key === '1') setOptic('whot');
  else if (e.key === '2') setOptic('bhot');
  else if (e.key === '3') setOptic('nvg');
  else if (e.key === 'q' || e.key === 'Q') armSupport('mortar');
  else if (e.key === 'e' || e.key === 'E') armSupport('a10');
  else if (e.key === 'r' || e.key === 'R') triggerOverwatchBoost();
  else if (e.key === ' ') { e.preventDefault(); toggleGameSpeed(); }
  else if (e.key === 'Tab') {
    e.preventDefault();
    const modal = document.getElementById('armoryModal');
    if (modal.classList.contains('hidden')) openArmory();
    else closeArmory();
  } else if (e.key === 'Escape') {
    closeArmory();
    closePromotionModal();
  }
});

let lastTime = 0;
function animate(timeMs) {
  const dt = Math.min(0.05, (timeMs - lastTime) / 1000 || 0.016);
  lastTime = timeMs;
  const elapsed = timeMs / 1000;

  for (let s = 0; s < GameState.gameSpeed; s++) {
    updateSimulation(dt, elapsed);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('DOMContentLoaded', () => {
  buildEnvironment3D();
  updateOpticMaterials('whot');
  onResize();
  resetGame();
  requestAnimationFrame(animate);
});
</script>
</body>
</html>
```