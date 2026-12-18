# THERMAL 9 · Nano Banana 3 prompts: ห้องในฐาน FOB + Infected Index (24 ภาพ)

วิธีใช้
- ก๊อปข้อความในกล่อง `>` ไปวางใน Nano Banana 3 ได้เลย ทุก prompt ใส่สไตล์ไว้ครบในตัวแล้ว
- เลือกความละเอียดสูงสุด (2K/4K) แล้วย่อทีหลัง
- ทำภาพแรกของแต่ละกลุ่มก่อน (`room_operations` และ `z1_shambler`) แล้วแนบเป็น style reference ให้ภาพที่เหลือ พร้อมพิมพ์เพิ่มว่า "match the look of the attached image" ทั้งชุดจะได้ดูเป็นชุดเดียวกัน
- ตั้งชื่อไฟล์ตาม id ในหัวข้อ (เช่น `room_operations.png`) แล้วส่งกลับมาในแชท
- **ห้องในฐาน:** 16:9 แนวนอน 1920x1080 · ในเกมมีชื่อห้องวางทับมุมซ้ายล่าง จึงให้มุมซ้ายล่างมืดและโล่ง
- **ช่องขุด (tile):** 1:1 1024x1024 ต่อกันได้ไร้รอยต่อ
- **Infected:** 1:1 1024x1024 พื้นดำล้วน (Nano Banana ทำพื้นใสจริงไม่ได้ ตัดพื้นดำออกเป็น PNG ใสทีหลัง หรือส่งพื้นดำมาก็ได้ ในหน้าเกมพื้นเป็นสีดำอยู่แล้ว)
- ห้ามมีตัวหนังสือ โลโก้ หรือ HUD ในภาพ (เกมใส่เอง)

---

## A. ห้องในฐาน FOB (16:9)

### room_operations
> A 16:9 widescreen interior view of a military forward operating base operations room at night, during a zombie outbreak in Bangkok. A large illuminated map table in the centre covered with a city map, pins and route markers, a wall of radar and drone-feed monitors behind it, field radios, folding chairs and coffee cups. Rendered in white-hot thermal imaging: monochrome grayscale on near-black, warm screens and electronics glow bright white, walls and furniture in cool dark grays. Subtle sensor noise, faint scanlines and a soft vignette, composed like a cinematic game background, eye-level wide shot. Keep the lower-left corner dark and uncluttered. No people, no text, no on-screen interface, no logos.

### room_command
> A 16:9 widescreen interior view of the base commander's office inside a sandbagged military bunker at night. A heavy desk with stacked order folders and a field telephone, a flag on a stand behind it, a framed display of medals and unit patches on the wall, a rank board and a filing cabinet. Rendered in white-hot thermal imaging: monochrome grayscale on near-black, a desk lamp and a space heater glow warm white, everything else in cool dark grays. Subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, calm and authoritative. Keep the lower-left corner dark and uncluttered. No people, no readable text, no on-screen interface, no logos.

### room_barracks
> A 16:9 widescreen interior view of military barracks in a forward operating base at night. Rows of steel bunk beds with rumpled blankets, a locked rifle rack with carbines, footlockers, plate carriers and helmets hanging on hooks, boots under the beds. Rendered in white-hot thermal imaging: monochrome grayscale on near-black, a small heater and a recently used mattress glow faintly warm, metal and walls stay cool dark gray. Subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot. Keep the lower-left corner dark and uncluttered. No people, no text, no on-screen interface, no logos.

### room_intel
> A 16:9 widescreen interior view of a makeshift field biology lab inside a military base at night. Sealed glass containment cabinets holding infected tissue samples in jars, a biosafety hood, a microscope, analysis monitors showing cell scans and heat graphs, hazard bins and a steel autopsy table under a sheet. Rendered in white-hot thermal imaging: monochrome grayscale on near-black, the infected samples glow eerily bright white like they are still alive, monitors glow, the rest in cool dark grays. Subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, clinical and unsettling. Keep the lower-left corner dark and uncluttered. No people, no readable text, no on-screen interface, no logos.

### room_training
> A 16:9 widescreen view down a military shooting range at a forward operating base at night. Firing lanes divided by sandbag walls, a shooting bench with spent brass and ammo cans in the foreground, steel silhouette targets and paper targets at the far end, a berm behind them. Rendered in white-hot thermal imaging: monochrome grayscale on near-black, the steel targets glow warm white from recent hits, the ground and sandbags in cool dark grays. Subtle sensor noise, faint scanlines, soft vignette, low eye-level shot looking downrange. Keep the lower-left corner dark and uncluttered. No people, no text, no on-screen interface, no logos.

### ห้องใต้ดินที่สร้างได้ (ใช้ประโยคท้ายเดียวกัน)
ทุกภาพในหัวข้อนี้ต่อท้ายด้วยประโยคนี้ (ใส่ไว้ให้แล้ว): *underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.*

### room_generator
> A 16:9 widescreen interior of an underground generator room beneath a military base: two large diesel generators with exhaust pipes running up through the ceiling, fuel drums, thick cables along the walls and a breaker panel. The running generator engines and exhaust glow hot white. Underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.

### room_workshop
> A 16:9 widescreen interior of an underground armorer's workshop: a long workbench with a rifle stripped into parts, a vise, a drill press, pegboard walls of tools, crates of scrap metal and salvaged parts. A hot soldering iron and a cooling welded part glow white. Underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.

### room_motorpool
> A 16:9 widescreen interior of an underground motor pool garage: an armored military humvee on a lift, a second vehicle with its hood open, tire stacks, jerry cans, a chain hoist and oil stains on the concrete floor. The humvee engine block and exhaust glow warm white. Underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.

### room_comms
> A 16:9 widescreen interior of an underground communications room: racks of radio equipment, a satellite uplink terminal, headsets on a desk, cable bundles running to the ceiling, a wall of small blinking receivers. The equipment racks glow warm white with heat. Underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.

### room_quarters
> A 16:9 widescreen interior of underground living quarters: a small mess area with a folding table and benches, a field kitchen stove with a pot, a few cots with personal belongings, photos pinned to the wall and a water tank. The stove and pot glow hot white. Underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.

### room_engineering
> A 16:9 widescreen interior of an underground engineering room: a drafting table with base blueprints, ventilation fans and ducts, water pumps and pipes with valves, a pneumatic drill and shoring timbers for digging new tunnels. The pump motors and fans glow warm white. Underground bunker room carved into rock, concrete and steel supports, rendered in white-hot thermal imaging, monochrome grayscale on near-black, subtle sensor noise, faint scanlines, soft vignette, eye-level wide shot, lower-left corner dark and uncluttered, no people, no text, no interface, no logos.

### tile_rock
> A square 1:1 seamless tileable texture of solid undug rock and packed earth seen straight on, like a cross-section wall of an underground base that has not been excavated yet. Rough fractured stone, small pebbles and faint mineral cracks, even lighting, no strong shadows, no perspective. Rendered in white-hot thermal imaging: very dark cool grays on near-black with only subtle texture, so text can sit on top. The left, right, top and bottom edges must tile perfectly with no visible seams. No text, no objects, no logos.

### tile_empty
> A square 1:1 seamless tileable texture of a freshly excavated empty bunker cell seen straight on: a flat smoothed concrete back wall with faint formwork lines and a few anchor bolts, ready for a room to be built. Even lighting, no strong shadows, no perspective. Rendered in white-hot thermal imaging: dark cool grays on near-black, slightly lighter than undug rock, with subtle texture so text can sit on top. The left, right, top and bottom edges must tile perfectly with no visible seams. No text, no objects, no logos.

---

## B. Infected Index (1:1 ภาพครึ่งตัว หันหน้า พื้นดำล้วน)

ทุกภาพจบด้วยประโยคเดียวกัน (ใส่ไว้ให้แล้ว) เพื่อให้กรอบภาพ ขนาด และโทนตรงกันทั้งชุด

### z1_shambler
> A square 1:1 bust portrait, from the waist up, facing the camera, of a slow shambling infected civilian from a Bangkok outbreak: torn office shirt, spine hunched forward, head tilted to one side, one shoulder sagging lower, arms hanging limp, sunken eyes and slack jaw. The body is only lukewarm, a dull mid gray, cooler than a living person. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z2_feral_runner
> A square 1:1 bust portrait, from the waist up, facing the camera, of a feral running infected: lean wiry body in a ripped tank top, crouched low and lunging forward, mouth wide open screaming, veins standing out, arms pulled back as if sprinting. The body runs hot from exertion, bright warm gray with a white-hot chest and face. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z3_swat_riot
> A square 1:1 bust portrait, from the waist up, facing the camera, of an infected SWAT riot police officer: cracked riot helmet with a scratched visor, heavy body armor and shoulder pads, a large ballistic riot shield held in front of the lower body. The shield and armor read cold and dark, only the face behind the visor and the exposed neck glow warm. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z4_bloater_bomber
> A square 1:1 bust portrait, from the waist up, facing the camera, of a bloated infected bomber: a hugely swollen distended torso with stretched cracked skin and pulsing boil-like sacs about to burst, tiny head sunk into the shoulders, scraps of clothing torn open by the swelling. The swollen body glows intensely white-hot, the hottest thing in the frame, as if it could explode. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z5_acid_spitter
> A square 1:1 bust portrait, from the waist up, facing the camera, of an acidic bio-spitter infected: a swollen glowing acid sac bulging on the upper back and neck, a distended throat, jaw unhinged and dripping, a rounded bloated belly. The acid sac and throat glow brilliant white-hot and pulsing, the rest of the body mid gray. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z6_plated
> A square 1:1 bust portrait, from the waist up, facing the camera, of a heavily plated infected: a big broad body covered in layered scavenged steel plates, bolted armor and a dented helmet fused into the flesh, only slits of the face visible. The metal plates read cold and dark gray, warm flesh glows through the gaps between plates. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z7_brood_mother
> A square 1:1 bust portrait, from the waist up, facing the camera, of a brood mother infected: a heavily pregnant infected woman with a huge swollen belly in which the shapes of three small bodies can be seen pressing outward, torn dress, hunched protective posture, hollow eyes. The belly glows hot white with the small shapes inside slightly brighter, the rest of her mid gray. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim but not gory, no text, no interface, no logos.

### z7s_brood_spawn
> A square 1:1 bust portrait, from the waist up, facing the camera, of a small brood spawn infected: a small, thin, feral humanoid creature with oversized head, wide white eyes and a gaping mouth, crouched and ready to sprint, skin wet and glistening, clearly a monster rather than a real child. The body glows very hot white, fresh and feverish. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### z8_riot_runner
> A square 1:1 bust portrait, from the waist up, facing the camera, of an infected riot runner: a lean infected police officer in light riot armor and an open-face helmet, a riot shield strapped to the forearm and raised in front, leaning forward mid-sprint with a screaming mouth. The shield and armor read cold dark gray, the face and arms run hot and bright. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, no text, no interface, no logos.

### mb_juggernaut_breacher
> A square 1:1 bust portrait, from the waist up, facing the camera, of a juggernaut breacher mini-boss infected: a massive hulking figure much larger than a man, wearing a fused bomb-disposal suit with thick layered armor plates and a cracked blast visor, enormous shoulders with two exhaust-like vents on top. The two shoulder vents glow blinding white-hot as its weak points, the armor reads cold and dark. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, imposing and powerful, no text, no interface, no logos.

### bx_omega_siege_tyrant
> A square 1:1 bust portrait, from the waist up, facing the camera, of the Omega Siege Tyrant, a colossal apex boss infected six metres tall: gorilla-like proportions with enormous arms, a hunched mountain of muscle and bony armor plates, a small head low between huge shoulders, and an exposed pulsing core in the centre of its chest. The chest core glows blinding white-hot as its weak point, cracks of heat spread from it across the armored hide. Framed slightly from below to show its size. White-hot military thermal imaging, monochrome grayscale, hotter parts brighter, isolated on a pure flat black background, centred with the head in the upper third, subtle sensor noise, realistic and grim, terrifying, no text, no interface, no logos.
