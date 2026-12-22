# THERMAL 9 · Nano Banana 3 prompts: สกายไลน์ FOB ที่โตตามการอัปเกรด (14 ภาพ)

> **สถานะ:** ภาพทั้ง 14 ชิ้นเจนและใส่ในเกมแล้ว (#26, `src/components/FobSkyline.tsx`, `public/assets/base/skyline/`) เก็บ prompt ไว้ใช้เจนชิ้นใหม่ให้เข้าชุดกัน
> ในเกมใช้การตัดพื้นดำเป็น alpha (ไม่ใช่ screen blend ตามที่เขียนไว้ด้านล่าง)

แถบแนวนอนบนหน้า FOB Anchor (ตรงเส้นขาวเหนือห้อง Operations) จะประกอบจาก **ภาพพื้นหลัง 1 ภาพ + ชิ้นสิ่งก่อสร้างแยกชิ้น**
แต่ละห้องที่สร้างในผังใต้ดินจะเพิ่มชิ้นบนผิวดิน ห้องที่กำลังสร้างจะโชว์นั่งร้าน ยศผู้บัญชาการสูงขึ้นธงก็สูงขึ้น (ธงโค้ดวาดเอง)

วิธีใช้
- ก๊อปข้อความในกล่อง `>` ไปวางใน Nano Banana 3 ได้เลย ทุก prompt ใส่สไตล์ไว้ครบแล้ว
- ทำ `sky_base` ก่อน แล้วทำ `sky_hq` ต่อ จากนั้นแนบ `sky_hq` เป็น style reference ให้ชิ้นที่เหลือทุกชิ้น พร้อมพิมพ์ว่า "match the look, camera angle and scale of the attached image" ทุกชิ้นจะได้ขนาดและมุมเดียวกัน
- ตั้งชื่อไฟล์ตาม id ในหัวข้อ (เช่น `sky_generator.png`) แล้วส่งกลับมาในแชท
- **พื้นหลัง:** 21:9 แนวนอนกว้าง (2520x1080 หรือใหญ่สุดที่ได้)
- **ชิ้นสิ่งก่อสร้าง:** 1:1 1024x1024 พื้นดำล้วน ของวางอยู่ชิดขอบล่างพอดี (ฐานแตะขอบล่าง) มองจากด้านข้างตรงๆ ระดับสายตา
  ไม่ต้องตัดพื้นหลัง: ในเกมจะซ้อนแบบ screen blend สีดำจะหายไปเอง ภาพขาวร้อนบนดำซ้อนกันได้เนียน
- ห้ามมีตัวหนังสือ โลโก้ หรือ HUD ในภาพ

## ผังการประกอบ (ซ้าย → ขวา)
| ตำแหน่ง | ชิ้น | โผล่เมื่อ |
|---|---|---|
| ซ้ายสุด | `sky_generator` ×1–3 | สร้าง Generator 1–3 ห้อง |
| ซ้าย | `sky_workshop` ×1–2 | สร้าง Workshop 1–2 ห้อง |
| กลางซ้าย | `sky_comms_1` / `_2` / `_3` | Comms 1 / 2 / 3 ห้องขึ้นไป (เสาสูงขึ้นทีละขั้น) |
| กลาง | `sky_hq` | มีตลอด (ธงสูงตามยศ โค้ดวาด) |
| กลางขวา | `sky_hut` ×1–4 | 1 หลังตั้งแต่แรก + 1 หลังต่อห้อง Quarters |
| ขวา | `sky_humvee`, `sky_truck`, `sky_humvee` | Motor pool 1 / 2 / 3 ห้อง |
| ขวาสุด | `sky_bunker` → `sky_hesco` → `sky_watchtower` | มีตลอด → Engineering 1 → Engineering 2 |
| ทุกช่อง | `sky_scaffold` | ห้องที่กำลังสร้างอยู่ (วางที่ตำแหน่งที่ชิ้นนั้นจะโผล่) |

---

### sky_base
> An ultra-wide 21:9 panoramic side view of flat open ground at night on the edge of a ruined Bangkok during a zombie outbreak, the empty site of a military forward operating base before anything is built. The bottom fifth of the image is a flat, level strip of packed dirt and gravel running straight across the whole width. Far behind it, a low distant skyline of dark abandoned high-rise towers, a few with small fires, power lines and a faint overcast sky. The middle of the image above the ground is mostly empty dark sky so structures can be placed in front of it. Rendered in white-hot thermal imaging: monochrome grayscale on near-black, the distant fires glow white, everything else in cool dark grays, the ground slightly lighter. Subtle sensor noise, faint scanlines, soft vignette, straight-on side elevation at eye level, no perspective tilt. No people, no vehicles, no buildings in the foreground, no text, no logos.

### sky_hq
> A single military command post building for a forward operating base, shown alone in straight-on side elevation at eye level like a 2D game prop: a prefabricated containerised headquarters with a pitched corrugated roof, sandbags along the base, a short radio mast on the roof and an empty flagpole bracket at the roof peak, a door and a small lit window. The object stands on the bottom edge of the frame and fills about 60 percent of the width. Rendered in white-hot thermal imaging: the lit window and a generator vent glow warm white, walls in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_hut
> A single semi-cylindrical Quonset hut barracks of corrugated metal for soldiers, shown alone in straight-on side elevation at eye level like a 2D game prop, the curved end facing the camera with a small door and a vent pipe. The hut stands on the bottom edge of the frame and fills about 55 percent of the width. Rendered in white-hot thermal imaging: the door gap and vent glow faintly warm, the metal shell in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_generator
> A single skid-mounted military diesel generator set with a tall exhaust stack, cable reels and two fuel drums beside it, shown alone in straight-on side elevation at eye level like a 2D game prop. It stands on the bottom edge of the frame and fills about 45 percent of the width. Rendered in white-hot thermal imaging: the running engine housing and exhaust stack glow hot white with a faint heat shimmer above, the drums in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_workshop
> A single field workshop for repairing weapons and gear: a steel-framed shed with a sawtooth roof, a roll-up door half open showing a workbench, a small jib crane with a hook on one side and crates of scrap parts. Shown alone in straight-on side elevation at eye level like a 2D game prop, standing on the bottom edge of the frame and filling about 65 percent of the width. Rendered in white-hot thermal imaging: a welding spot and a hot workbench lamp glow white, the structure in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_comms_1
> A single short military lattice radio mast about three times the height of a soldier, with guy wires, a whip antenna on top and a small equipment box at its base, shown alone in straight-on side elevation at eye level like a 2D game prop. It stands on the bottom edge of the frame centred, the top reaching about 45 percent of the frame height. Rendered in white-hot thermal imaging: the equipment box and a small beacon light glow white, the steel lattice in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_comms_2
> The same military lattice radio mast but taller, about 70 percent of the frame height, now with a small satellite dish and two panel antennas mounted halfway up, guy wires and the equipment box at its base. Shown alone in straight-on side elevation at eye level like a 2D game prop, standing on the bottom edge of the frame centred. Rendered in white-hot thermal imaging: the equipment box, dish feed and a red beacon light glow white, the lattice in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_comms_3
> The same military lattice radio tower at full height, reaching about 95 percent of the frame height, with a large satellite dish, several panel antennas, a microwave relay drum near the top, a blinking beacon at the very top, guy wires and an equipment shelter at its base. Shown alone in straight-on side elevation at eye level like a 2D game prop, standing on the bottom edge of the frame centred. Rendered in white-hot thermal imaging: the shelter, dish electronics and beacon glow white, the lattice in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_humvee
> A single armored military humvee with a roof gun turret, parked, shown alone in a straight side profile at eye level like a 2D game prop, facing right. Its wheels rest on the bottom edge of the frame and it fills about 70 percent of the width. Rendered in white-hot thermal imaging: the engine hood, exhaust and tyres glow warm white from recent driving, the armored body in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_truck
> A single military cargo truck with a canvas-covered rear bed loaded with supply crates, parked, shown alone in a straight side profile at eye level like a 2D game prop, facing right. Its wheels rest on the bottom edge of the frame and it fills about 85 percent of the width. Rendered in white-hot thermal imaging: the engine, exhaust and tyres glow warm white, the body and canvas in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_bunker
> A single low sandbagged military bunker with a firing slit and a small rotating radar dish on top, shown alone in straight-on side elevation at eye level like a 2D game prop. It stands on the bottom edge of the frame and fills about 60 percent of the width, only about 25 percent of the height. Rendered in white-hot thermal imaging: the radar unit and the firing slit glow warm white, sandbags in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_hesco
> A straight row of military HESCO defensive barrier baskets filled with earth, wire mesh and fabric cubes stacked one high with coils of razor wire on top, shown in straight-on side elevation at eye level like a 2D game prop. The row runs the full width of the frame edge to edge so it can be repeated side by side seamlessly, and stands on the bottom edge of the frame, about 25 percent of the frame height. Rendered in white-hot thermal imaging: cool grays with slightly warmer earth inside the mesh, on a solid pure black background. Subtle sensor noise and faint scanlines. Wide 21:9. No ground, no people, no text, no logos.

### sky_watchtower
> A single tall military guard watchtower on four steel legs with a sandbagged cabin, a corrugated roof and a searchlight casting a faint cone to the left, a ladder up one leg. Shown alone in straight-on side elevation at eye level like a 2D game prop, standing on the bottom edge of the frame and reaching about 85 percent of the frame height. Rendered in white-hot thermal imaging: the searchlight glows bright white, the cabin slightly warm, the steel in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.

### sky_scaffold
> A single construction site for a building that is not finished yet: steel scaffolding frames, a half-built wall of plywood and corrugated sheets, a small tower crane arm and a pallet of materials, shown alone in straight-on side elevation at eye level like a 2D game prop. It stands on the bottom edge of the frame and fills about 60 percent of the width. Rendered in white-hot thermal imaging: work lamps glow white, the frame in cool grays, on a solid pure black background. Subtle sensor noise and faint scanlines. Square 1:1. No ground, no people, no text, no logos.
