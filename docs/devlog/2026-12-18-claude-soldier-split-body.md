# Soldier split upper / lower body animation
- Date: 2026-12-18
- Agent: claude
- Branch / PR: claude/project-thread-ovmr3y · PR #18
- สรุป: ทหารแยกท่อนบน/ล่างแล้ว ขาเดินตามทิศที่เคลื่อนที่ ลำตัวบิดหันปืนไปที่เป้าเอง ยิง/รีโหลด/ปาระเบิดได้ระหว่างเดิน ยืนนิ่งเท้าไม่หมุนตามจนกว่าเป้าจะเบี่ยงเกิน ~60° แล้วค่อยก้าวหมุนตัว

## What changed
- Every Mixamo clip is split into two masked clips on the same mixer: upper (Spine*, Neck, Head, Shoulders, Arms, Hands) and lower (Hips + legs). Each half has its own current clip, hold timer and cross-fades.
- Lower body: picks walk/run/back/strafe from travel vs aim (same bands as before), then the hips (rig root) line up with the travel for that clip, so a diagonal walk is "legs at 40°, torso twisted back onto the target" instead of the whole body snapping round.
- Upper body: fire / reload / grenade / hit play on top of whatever the legs do (before, moving always overrode them). While walking and not busy, the arms play the walk cycle's upper half in sync with the legs.
- Spine twist: after the mixer, the chest's actual heading is measured and a world-up yaw is spread over Spine/Spine1/Spine2 so the chest points at aim + the clip's own chest offset (measured per clip at load: the aiming idle stands bladed ~40°). Max twist 100°; past that the hips are dragged along.
- Standing: feet stay planted while the torso swings; once the aim is >60° off the hips the soldier steps round at 4.2 rad/s with the `turnL`/`turnR` clips (already in soldier.glb, their hips yaw is stripped so the game drives the rotation).
- Standing still + busy (reload, throw, fire, flinch): the legs play the same clip, so knees/crouch of the clip are kept.
- Emplacement tripod is counter-rotated to stay under the gun now that the root follows the legs.

## Why
- Tawan: soldiers turned their whole body together with walking; upper and lower body should be separate so they can walk and turn to shoot, and other stances should be checked.

## Files
- src/render/glbSoldier.ts — two-layer masked clips, leg yaw, spine twist, turn-in-place, chest offsets
- src/render/DroneRenderer.ts — tripod counter-rotation
- docs/ARCHITECTURE.md — glbSoldier row

## Tested
- bun run build ✔ · bun run lint: only the 21 existing `src/game/audio.ts` null errors that are also on main (none from this change)
- Headless three.js test scene with the real soldier.glb + driveSoldier, 2 s of simulated movement each: diagonal walk aiming ahead, walk forward aiming 70° left while firing (strafe legs, chest on target), stand + aim 50° (feet planted, torso twisted), stand + aim 120° (steps round, ends at 116°), walk + reload, walk back + fire. Rifle followed the aim in all of them.
- Not yet played through a full wave in the browser (menu automation in headless didn't reach the battlefield).

## Open issues / next steps
- No crouch / prone / sprint clips in the Basic Shooter Pack. For real cover stances (crouch-reload, crouch-fire, crouch-walk) add Mixamo "rifle crouch idle / crouch walk / crouch fire" FBX to scripts/build-soldier-glb.py; the layer system will take them as-is.
- `jump` clip is in the GLB but unused.
