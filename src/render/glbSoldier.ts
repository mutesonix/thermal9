import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadOptionalGlb } from './glbWorld';
import { loadGuns } from './glbWeapons';
import type { SoldierClassId } from '../config/balance';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';
import { throwClipTime, throwGunShift } from '../game/throwTiming';
import { cutBody, type Gib } from './fx/gore';

// ============================================================================
// Skinned soldiers: our own sculpted model (tools/soldiers, docs/SOLDIER_MODELS.md) on the skeleton and rifle
// clips of Tawan's Mixamo "Basic Shooter Pack". public/models/src/soldier.glb holds a body in uniform and plate
// carrier plus separate headgear and packs; KIT says which class wears what. The weapon is placed every frame
// between the two hands so it follows every clip. Falls back to the procedural rig if the GLB is missing.
// ============================================================================

export type SoldierClip =
  | 'idle'
  | 'fire'
  | 'reload'
  | 'hit'
  | 'grenade'
  | 'walk'
  | 'run'
  | 'walkBack'
  | 'runBack'
  | 'strafeL'
  | 'strafeR'
  | 'turnL'
  | 'turnR';

const HEIGHT = 1.8;
const ONE_SHOT = new Set<SoldierClip>(['hit', 'grenade']);
const LOCO = new Set<SoldierClip>(['walk', 'run', 'walkBack', 'runBack', 'strafeL', 'strafeR']);
const TURN = new Set<SoldierClip>(['turnL', 'turnR']);
/** heading of each leg clip relative to the hips (travel = leg yaw + this) */
const LEG_HEADING: Partial<Record<SoldierClip, number>> = {
  walk: 0,
  run: 0,
  walkBack: Math.PI,
  runBack: Math.PI,
  strafeL: Math.PI / 2,
  strafeR: -Math.PI / 2,
};
/** bones driven by the upper-body layer (spine up: torso, arms, head); the rest is the lower layer */
const UPPER_BONE = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
/** feet stay planted until the aim is this far off the hips, then the soldier steps round */
const TURN_START = 1.05;
const TURN_STOP = 0.12;
/** a throw needs the whole body behind it: the feet step round for much less */
const TURN_START_THROW = 0.3;
/** how fast the hips swing round when stepping in place (rad/s) */
const TURN_SPEED = 4.2;
/** the spine can twist this far off the hips before the hips have to follow */
const MAX_TWIST = 1.75;

/** one animation layer (upper or lower body): its own clip actions, current clip and hold timer */
interface Layer {
  actions: Map<SoldierClip, THREE.AnimationAction>;
  cur: SoldierClip;
  hold: number;
}

/** in the left hand bone's frame: right-hand grip point (m), barrel direction, gun's up */
interface ThrowGrip {
  grip: THREE.Vector3;
  dir: THREE.Vector3;
  up: THREE.Vector3;
}

export interface SoldierBody {
  /** whose kit he wears: a promotion to another class needs a new body */
  cls: SoldierClassId;
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  /** legs + hips: follow the direction of travel */
  lo: Layer;
  /** spine, arms, head: aim, fire, reload, throw, flinch, independent of the legs */
  up: Layer;
  rHand: THREE.Object3D;
  lHand: THREE.Object3D;
  /** Spine, Spine1, Spine2: the twist that turns the chest onto the aim is spread over these */
  spine: THREE.Object3D[];
  /** Spine2 forward axis in its own local frame (bind pose) */
  chestFwd: THREE.Vector3;
  /** chest heading of every clip on its own (shared, measured at load) */
  offsets: Map<SoldierClip, number>;
  /** chest heading the current upper clip has on its own, relative to the body (smoothed between clips) */
  chestOff: number;
  /** chest heading through the throw, sampled evenly over the clip: it winds up and whips round, not a fixed offset */
  throwChest: number[];
  /** how the left hand holds the gun while the right one throws (measured at the start of the clip) */
  throwGrip: ThrowGrip | null;
  /** yaw of the hips / feet in world space; the aim yaw comes from the game */
  legYaw: number;
  turning: boolean;
  /** state timers */
  fireT: number;
  hitT: number;
  lastHp: number;
  lastX: number;
  lastZ: number;
  vx: number;
  vz: number;
}

/** keeps only the tracks of bones that `keep` accepts (a body-part mask for one clip) */
function maskClip(clip: THREE.AnimationClip, suffix: string, keep: (bone: string) => boolean) {
  const tracks = clip.tracks.filter((t) => keep(t.name.slice(0, t.name.lastIndexOf('.'))));
  return new THREE.AnimationClip(`${clip.name}_${suffix}`, clip.duration, tracks);
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function findBone(root: THREE.Object3D, suffix: string): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!hit && (o as THREE.Bone).isBone && o.name.replace(/^mixamorig:?/i, '') === suffix) hit = o;
  });
  return hit;
}

/** which kit meshes of soldier.glb each class wears over the body (just the helmet unless it says otherwise) */
const KIT: Partial<Record<SoldierClassId, string[]>> = {
  MARKSMAN: ['boonie'],
  GUNNER: ['helmet', 'pack'],
  ENGINEER: ['helmet', 'pack'],
  DEMO: ['helmet', 'pack'],
  MEDIC: ['helmet', 'medbag'],
};
const KIT_MESH = /^(helmet|boonie|pack|medbag)$/;
/**
 * How the baked heat picture becomes a temperature: `mid` in the picture reads as `temp`, `amp` spreads the rest.
 * PLAIN takes it as it is (guns). BODY keeps faces and hands hot and pulls cloth and gear down, because at drone
 * height the sensor's gain washes a whole warm body out to one white shape.
 */
export const PLAIN = { temp: 0.5, mid: 0.5, amp: 1 };
export const BODY = { temp: 0.84, mid: 0.86, amp: 1.2 };

/**
 * Sensor pair for a model from tools/soldiers: its colour texture is what a camera sees (NVG, CCTV) and its
 * emissive slot carries the baked heat picture, which the thermal shader reads as the temperature.
 */
export function bakedPair(reg: MaterialRegistry, original: THREE.Material, read = BODY): DualMaterialPair {
  const src = original as THREE.MeshStandardMaterial;
  const heat = src.emissiveMap;
  for (const t of [src.map, src.normalMap, heat]) if (t) t.anisotropy = 4;
  const pair = reg.createDualMaterial({ temp: read.temp, nvgColor: 0xffffff, noiseAmp: 0.02, solar: 0.09 });
  pair.thermal.uniforms.uDetailMap.value = heat;
  pair.thermal.uniforms.uDetailAmp.value = read.amp;
  pair.thermal.uniforms.uDetailMid.value = read.mid;
  pair.nvg.dispose();
  pair.nvg = src.clone();
  pair.nvg.emissiveMap = null;
  pair.nvg.emissive.set(0x000000);
  pair.nvg.envMapIntensity = 0.35;
  return pair;
}

export class GlbSoldierKit {
  ready = false;
  private template: THREE.Group | null = null;
  private clips = new Map<SoldierClip, THREE.AnimationClip>();
  private chestOffset = new Map<SoldierClip, number>();
  private chestFwd = new THREE.Vector3(0, 0, 1);
  private throwChest: number[] = [];
  private throwGrip: ThrowGrip | null = null;
  /** one material for the whole squad */
  private pair: DualMaterialPair | null = null;
  private original: THREE.Material | null = null;
  private cut: Gib[] | null = null;

  /** the body and every piece of kit, cut at the joints */
  public gibs(): Gib[] {
    return (this.cut ??= this.template ? cutBody(this.template) : []);
  }
  public get look(): DualMaterialPair | null {
    return this.pair;
  }
  /** the same look, able to cool on its own: for one who died */
  public ownLook(reg: MaterialRegistry): DualMaterialPair | null {
    return this.original && bakedPair(reg, this.original);
  }

  async load() {
    const [gltf] = await Promise.all([loadOptionalGlb('soldier.glb'), loadGuns()]);
    if (!gltf) return;
    gltf.scene.updateMatrixWorld(true);
    for (const clip of gltf.animations) {
      // in place: the squad's movement comes from the game, so drop the hips' horizontal travel.
      // The hips' parent (armature) is rotated Z-up -> Y-up, so "horizontal" has to be worked out in the
      // parent's local frame; stripping local X/Z only left the forward travel in, and soldiers walked
      // ahead then snapped back every loop (Tawan, v0.20.0).
      // The throw keeps its step: it ends where it began, and the planted foot would slide without it.
      for (const tr of clip.name === 'grenade' ? [] : clip.tracks) {
        if (/Hips\.position$/.test(tr.name)) {
          const nodeName = tr.name.slice(0, tr.name.lastIndexOf('.'));
          const hips = gltf.scene.getObjectByName(nodeName);
          const up = new THREE.Vector3(0, 1, 0);
          if (hips?.parent) {
            const inv = new THREE.Matrix3().setFromMatrix4(hips.parent.matrixWorld).invert();
            up.applyMatrix3(inv).normalize();
          }
          const v = tr.values;
          const p0 = new THREE.Vector3(v[0], v[1], v[2]);
          const base = p0.clone().addScaledVector(up, -p0.dot(up)); // first key's horizontal part
          const p = new THREE.Vector3();
          for (let i = 0; i < v.length; i += 3) {
            p.set(v[i], v[i + 1], v[i + 2]);
            const h = p.dot(up);
            v[i] = base.x + up.x * h;
            v[i + 1] = base.y + up.y * h;
            v[i + 2] = base.z + up.z * h;
          }
        }
      }
      // turn-in-place clips: keep the stepping feet, drop the hips' yaw. The game turns the body itself
      // (at whatever rate the aim needs), so the clip must not add its own 45-90 deg on top.
      if (TURN.has(clip.name as SoldierClip)) {
        for (const tr of clip.tracks) {
          if (!/Hips\.quaternion$/.test(tr.name)) continue;
          const nodeName = tr.name.slice(0, tr.name.lastIndexOf('.'));
          const hips = gltf.scene.getObjectByName(nodeName);
          const up = new THREE.Vector3(0, 1, 0);
          if (hips?.parent) {
            const pq = hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
            up.applyQuaternion(pq).normalize();
          }
          const v = tr.values;
          const q0inv = new THREE.Quaternion(v[0], v[1], v[2], v[3]).invert();
          const q = new THREE.Quaternion();
          const d = new THREE.Quaternion();
          const tw = new THREE.Quaternion();
          for (let i = 0; i < v.length; i += 4) {
            q.set(v[i], v[i + 1], v[i + 2], v[i + 3]);
            d.multiplyQuaternions(q, q0inv); // rotation since the first key, in the parent frame
            const p = d.x * up.x + d.y * up.y + d.z * up.z;
            tw.set(up.x * p, up.y * p, up.z * p, d.w).normalize(); // its twist about "up"
            q.premultiply(tw.invert());
            v[i] = q.x;
            v[i + 1] = q.y;
            v[i + 2] = q.z;
            v[i + 3] = q.w;
          }
        }
      }
      this.clips.set(clip.name as SoldierClip, clip);
    }
    const scene = gltf.scene;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.frustumCulled = false;
        m.castShadow = true;
      }
    });
    // pose the idle frame, then scale to ~1.8 m with the feet on the ground
    // measure on a posed copy: the template itself stays in the bind pose (kit is fitted to it in create())
    // chest forward axis in Spine2's local frame, from the bind pose (character faces +Z)
    const chest = findBone(scene, 'Spine2');
    if (chest) {
      const q = chest.getWorldQuaternion(new THREE.Quaternion());
      const rq = scene.getWorldQuaternion(new THREE.Quaternion());
      this.chestFwd.set(0, 0, 1).applyQuaternion(rq).applyQuaternion(q.invert());
    }
    const probe = SkeletonUtils.clone(scene);
    // where each clip points the chest on its own (the aiming idle stands bladed, the rifle still points
    // ahead): the twist layer turns the chest to aim + this, so the rifle lines up with the aim
    const probeChest = findBone(probe, 'Spine2');
    if (probeChest) {
      const mx = new THREE.AnimationMixer(probe);
      const q = new THREE.Quaternion();
      const f = new THREE.Vector3();
      for (const [name, clip] of this.clips) {
        const a = mx.clipAction(clip);
        a.play();
        let sx = 0;
        let sz = 0;
        for (let i = 0; i < 8; i++) {
          mx.setTime((clip.duration * i) / 8);
          probe.updateMatrixWorld(true);
          f.copy(this.chestFwd).applyQuaternion(probeChest.getWorldQuaternion(q));
          sx += f.x;
          sz += f.z;
        }
        this.chestOffset.set(name, Math.atan2(sx, sz));
        if (name === 'grenade') {
          const N = 64;
          for (let i = 0; i <= N; i++) {
            mx.setTime((clip.duration * i * 0.999) / N);
            probe.updateMatrixWorld(true);
            f.copy(this.chestFwd).applyQuaternion(probeChest.getWorldQuaternion(q));
            this.throwChest.push(Math.atan2(f.x, f.z));
          }
        }
        a.stop();
      }
      mx.stopAllAction();
      mx.uncacheRoot(probe);
    }
    const idle = this.clips.get('idle');
    const toss = this.clips.get('grenade');
    const pr = findBone(probe, 'RightHand');
    const pl = findBone(probe, 'LeftHand');
    if (toss && pr && pl) {
      const mx = new THREE.AnimationMixer(probe);
      mx.clipAction(toss).play();
      mx.setTime(0.01);
      probe.updateMatrixWorld(true);
      const l = pl.getWorldPosition(new THREE.Vector3());
      const grip = pr.getWorldPosition(new THREE.Vector3()).sub(l);
      const inv = pl.getWorldQuaternion(new THREE.Quaternion()).invert();
      const dir = grip.clone().negate().normalize().multiplyScalar(0.65).add(new THREE.Vector3(0, 0, 0.35)).normalize();
      this.throwGrip = { grip: grip.applyQuaternion(inv), dir: dir.applyQuaternion(inv), up: new THREE.Vector3(0, 1, 0).applyQuaternion(inv) };
      mx.stopAllAction();
      mx.uncacheRoot(probe);
    }
    if (idle) {
      const mx = new THREE.AnimationMixer(probe);
      mx.clipAction(idle).play();
      mx.update(0.01);
    }
    probe.updateMatrixWorld(true);
    // the man himself: headgear and the pack's antenna don't count as height
    const box = new THREE.Box3().setFromObject(probe.getObjectByName('body') ?? probe, true);
    const size = box.getSize(new THREE.Vector3());
    const s = HEIGHT / Math.max(0.001, size.y);
    const centre = box.getCenter(new THREE.Vector3());
    const scaled = new THREE.Group();
    scaled.scale.setScalar(s);
    scene.position.set(-centre.x, -box.min.y, -centre.z);
    scaled.add(scene);
    this.template = new THREE.Group();
    this.template.add(scaled);
    this.ready = this.clips.has('idle');
    console.info(
      `[GLB] soldier clips: ${[...this.clips.keys()].map((k) => `${k}(${Math.round(((this.chestOffset.get(k) ?? 0) * 180) / Math.PI)}°)`).join(', ')}`
    );
  }

  /** Builds one soldier into `root` (already a rig root): body + kit, returns the animation state */
  create(root: THREE.Group, reg: MaterialRegistry, cls: SoldierClassId): SoldierBody | null {
    if (!this.template) return null;
    const body = SkeletonUtils.clone(this.template);
    root.add(body);
    const wears = KIT[cls] ?? ['helmet'];
    const spare: THREE.Object3D[] = [];
    body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (KIT_MESH.test(m.name) && !wears.includes(m.name)) {
        spare.push(m);
        return;
      }
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      this.original ??= m.material as THREE.Material;
      this.pair ??= bakedPair(reg, this.original);
      reg.bind(m, this.pair);
    });
    for (const m of spare) m.removeFromParent();

    // two layers on one mixer: each clip is split into an upper (spine up) and a lower (hips + legs) half,
    // so the legs can walk one way while the torso aims, fires or reloads another
    const mixer = new THREE.AnimationMixer(body);
    const mkLayer = (suffix: string, keep: (bone: string) => boolean): Layer => {
      const actions = new Map<SoldierClip, THREE.AnimationAction>();
      for (const [name, clip] of this.clips) {
        const a = mixer.clipAction(maskClip(clip, suffix, keep));
        if (ONE_SHOT.has(name)) {
          a.setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
        }
        actions.set(name, a);
      }
      return { actions, cur: 'idle', hold: 0 };
    };
    const up = mkLayer('up', (b) => UPPER_BONE.test(b));
    const lo = mkLayer('lo', (b) => !UPPER_BONE.test(b));
    const rHand = findBone(body, 'RightHand') ?? body;
    const lHand = findBone(body, 'LeftHand') ?? body;
    root.updateMatrixWorld(true);

    up.actions.get('idle')!.play();
    lo.actions.get('idle')!.play();
    mixer.setTime(Math.random() * 2);
    const spineBones = ['Spine', 'Spine1', 'Spine2'].map((n) => findBone(body, n)).filter((b): b is THREE.Object3D => !!b);
    return {
      cls,
      body,
      mixer,
      lo,
      up,
      rHand,
      lHand,
      spine: spineBones,
      chestFwd: this.chestFwd.clone(),
      offsets: this.chestOffset,
      chestOff: this.chestOffset.get('idle') ?? 0,
      throwChest: this.throwChest,
      throwGrip: this.throwGrip,
      legYaw: NaN,
      turning: false,
      fireT: 0,
      hitT: 0,
      lastHp: -1,
      lastX: NaN,
      lastZ: NaN,
      vx: 0,
      vz: 0,
    };
  }
}

const _r = new THREE.Vector3();
const _l = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

export interface SoldierDrive {
  x: number;
  z: number;
  yaw: number;
  reloading: boolean;
  fired: boolean;
  hp: number | undefined;
  handgun: boolean;
  recoil: number;
  lowered: boolean;
  /** seconds into a grenade throw, or null */
  throwT: number | null;
}

/** cross-fades a layer to `want` (keeps the current clip for a short beat unless `force`) */
function setLayer(l: Layer, want: SoldierClip, dt: number, force: boolean) {
  l.hold -= dt;
  if (!l.actions.has(want)) want = 'idle';
  if (want === l.cur || (l.hold > 0 && !force)) return;
  l.hold = want === 'fire' ? 0.12 : 0.3;
  const from = l.actions.get(l.cur);
  const to = l.actions.get(want)!;
  to.reset();
  to.play();
  if (from) to.crossFadeFrom(from, want === 'fire' ? 0.08 : TURN.has(want) || TURN.has(l.cur) ? 0.18 : 0.22, false);
  l.cur = want;
}

const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _tq = new THREE.Quaternion();

/**
 * Picks the clips from what the operator is doing, advances the mixer and seats the weapon in the hands.
 * Split body: the hips / legs (`root` rotation + lower layer) follow the direction of travel and only step
 * round when the aim gets too far off them; the spine twists the chest onto the aim and the upper layer
 * plays aim / fire / reload / throw / flinch on top of whatever the legs are doing.
 */
export function driveSoldier(s: SoldierBody, root: THREE.Group, weaponPivot: THREE.Object3D, d: SoldierDrive, dt: number) {
  // velocity from the game position (smoothed)
  if (Number.isNaN(s.lastX)) {
    s.lastX = d.x;
    s.lastZ = d.z;
  }
  if (Number.isNaN(s.legYaw)) s.legYaw = d.yaw;
  const k = 1 - Math.exp(-8 * dt);
  const ivx = dt > 0 ? (d.x - s.lastX) / dt : 0;
  const ivz = dt > 0 ? (d.z - s.lastZ) / dt : 0;
  // big jumps are teleports (map change), not movement
  const teleport = Math.hypot(d.x - s.lastX, d.z - s.lastZ) > 3;
  if (teleport) s.legYaw = d.yaw;
  s.vx += ((teleport ? 0 : ivx) - s.vx) * k;
  s.vz += ((teleport ? 0 : ivz) - s.vz) * k;
  s.lastX = d.x;
  s.lastZ = d.z;
  const speed = Math.hypot(s.vx, s.vz);

  if (d.fired) s.fireT = 0.35;
  s.fireT -= dt;
  if (d.hp !== undefined) {
    if (s.lastHp >= 0 && d.hp < s.lastHp - 0.5) s.hitT = (s.up.actions.get('hit')?.getClip().duration ?? 0.8) * 0.8;
    s.lastHp = d.hp;
  }
  s.hitT -= dt;

  // ---- upper body: what the hands are doing ----
  let upWant: SoldierClip | null = null;
  if (d.throwT !== null) upWant = 'grenade';
  else if (d.reloading) upWant = 'reload';
  else if (s.hitT > 0) upWant = 'hit';
  else if (s.fireT > 0) upWant = 'fire';

  // ---- lower body: where the feet are going ----
  let loWant: SoldierClip = 'idle';
  let rate = 1;
  // hysteresis: start walking above 0.35 m/s, keep walking down to 0.15 (no idle/walk flicker)
  const wasMoving = LOCO.has(s.lo.cur);
  const moving = speed > (wasMoving ? 0.15 : 0.35);
  let legTarget = s.legYaw;
  let legRate = 0;
  if (moving) {
    s.turning = false;
    // direction of travel relative to the aim picks the leg clip; the hips then line up with the travel
    // for that clip and the spine makes up the rest, so a diagonal walk keeps the rifle on target
    const travel = Math.atan2(s.vx, s.vz);
    const a = wrap(travel - d.yaw);
    const run = speed > (s.lo.cur === 'run' || s.lo.cur === 'runBack' ? 2.0 : 2.5);
    // widen the band of the current direction a little so a diagonal doesn't flip-flop
    const keep = 0.2;
    const fwdBand = 0.9 + (s.lo.cur === 'walk' || s.lo.cur === 'run' ? keep : 0);
    const backBand = 2.25 - (s.lo.cur === 'walkBack' || s.lo.cur === 'runBack' ? keep : 0);
    if (Math.abs(a) < fwdBand) loWant = run ? 'run' : 'walk';
    else if (Math.abs(a) > backBand) loWant = run ? 'runBack' : 'walkBack';
    else loWant = a > 0 ? 'strafeL' : 'strafeR';
    if (!s.lo.actions.has(loWant)) loWant = 'walk';
    // stride matches ground speed (Mixamo rifle walk ≈ 1.35 m/s, run ≈ 3.4 m/s at 1.8 m)
    rate = THREE.MathUtils.clamp(speed / (run ? 3.4 : 1.35), 0.55, 1.5);
    legTarget = travel - (LEG_HEADING[loWant] ?? 0);
    legRate = 9;
  } else {
    // standing: feet stay planted while the torso swings; past TURN_START they step round to the aim
    const off = wrap(d.yaw - s.legYaw);
    if (!s.turning && Math.abs(off) > (d.throwT !== null ? TURN_START_THROW : TURN_START)) s.turning = true;
    if (s.turning && Math.abs(off) < TURN_STOP) s.turning = false;
    if (s.turning) {
      legTarget = d.yaw;
      loWant = off > 0 ? 'turnL' : 'turnR';
      if (!s.lo.actions.has(loWant)) loWant = 'walk';
      rate = 1.2;
    } else if (upWant) {
      // standing still: let the legs play the same clip as the hands (natural knees for reload/throw/fire)
      loWant = upWant;
    }
  }

  // hips follow their target: smoothly while walking, at a stepping pace when turning on the spot
  if (moving) s.legYaw += wrap(legTarget - s.legYaw) * (1 - Math.exp(-legRate * dt));
  else if (s.turning) {
    const off = wrap(legTarget - s.legYaw);
    s.legYaw += Math.sign(off) * Math.min(Math.abs(off), TURN_SPEED * dt);
  }
  // never let the twist exceed what a spine can do (fast flick of the aim): drag the hips along
  const twist = wrap(d.yaw - s.legYaw);
  if (Math.abs(twist) > MAX_TWIST) s.legYaw = d.yaw - Math.sign(twist) * MAX_TWIST;
  s.legYaw = wrap(s.legYaw);

  // upper layer: busy clip, else the arms of the walk cycle while moving, else the aiming idle
  const upClip: SoldierClip = upWant ?? (moving && !TURN.has(loWant) ? loWant : 'idle');
  // throws and hits always cut in; a throw is never cut short
  setLayer(s.up, upClip, dt, upClip === 'grenade' || upClip === 'hit' || (s.up.cur !== 'grenade' && LOCO.has(upClip) !== LOCO.has(s.up.cur)));
  setLayer(s.lo, loWant, dt, moving !== LOCO.has(s.lo.cur) || TURN.has(loWant) !== TURN.has(s.lo.cur));

  const loAct = s.lo.actions.get(s.lo.cur)!;
  loAct.timeScale = LOCO.has(s.lo.cur) || TURN.has(s.lo.cur) ? rate : 1;
  const upAct = s.up.actions.get(s.up.cur)!;
  upAct.timeScale = LOCO.has(s.up.cur) ? loAct.timeScale : 1;
  // the throw follows the game's clock, so the hand opens exactly when the grenade leaves it
  for (const l of [s.up, s.lo]) {
    if (l.cur !== 'grenade') continue;
    const a = l.actions.get('grenade')!;
    a.timeScale = 0;
    if (d.throwT !== null) a.time = throwClipTime(d.throwT);
  }
  s.mixer.update(dt);
  // arms swing in step with the legs when both halves play the same walk cycle
  if (s.up.cur === s.lo.cur && LOCO.has(s.up.cur)) {
    upAct.time = loAct.time;
    s.mixer.update(0);
  }

  // ---- hips face the legs' way, the spine turns the chest onto the aim ----
  root.rotation.y = s.legYaw;
  root.updateMatrixWorld(true);
  let chestWant = s.offsets.get(s.up.cur) ?? 0;
  let chestRate = 12;
  if (s.up.cur === 'grenade' && s.throwChest.length) {
    const n = s.throwChest.length - 1;
    chestWant = s.throwChest[Math.min(n, Math.round((upAct.time / upAct.getClip().duration) * n))];
    chestRate = 40;
  }
  s.chestOff += wrap(chestWant - s.chestOff) * (1 - Math.exp(-chestRate * dt));
  if (s.spine.length) {
    const chest = s.spine[s.spine.length - 1];
    _fwd.copy(s.chestFwd).applyQuaternion(chest.getWorldQuaternion(_q));
    const now = Math.atan2(_fwd.x, _fwd.z);
    const corr = THREE.MathUtils.clamp(wrap(d.yaw + s.chestOff - now), -MAX_TWIST - 0.4, MAX_TWIST + 0.4);
    const share = 1 / s.spine.length;
    for (const b of s.spine) {
      b.parent!.getWorldQuaternion(_pq);
      _tq.setFromAxisAngle(_up, corr * share);
      // world-space yaw expressed in the bone's parent frame: pq^-1 * tq * pq
      _q.copy(_pq).invert().multiply(_tq).multiply(_pq);
      b.quaternion.premultiply(_q);
      b.updateMatrixWorld(true);
    }
  }

  // seat the weapon: grip at the right hand, barrel toward the support hand, biased to the aim
  s.rHand.getWorldPosition(_r);
  s.lHand.getWorldPosition(_l);
  _fwd.set(Math.sin(d.yaw), 0, Math.cos(d.yaw));
  _dir.subVectors(_l, _r);
  const span = _dir.length();
  const busy = s.up.cur === 'reload' || s.up.cur === 'hit' || s.up.cur === 'grenade';
  let w = d.handgun ? 0.15 : busy ? 0.35 : 0.65;
  if (span < 0.12) w = 0;
  else _dir.divideScalar(span);
  _dir.multiplyScalar(w).addScaledVector(_fwd, 1 - w);
  // the support hand rides high on the handguard: keep the barrel near level so the squad aims at the street
  _dir.y = THREE.MathUtils.clamp(_dir.y, -0.2, 0.08);
  if (d.lowered) _dir.y -= 0.6;
  _dir.normalize();
  _x.crossVectors(_up, _dir).normalize();
  _y.crossVectors(_dir, _x);
  // the procedural guns were sized for the old blocky rig: shrink them to the Mixamo body
  const WEAPON_SCALE = 0.6;
  const grip = (d.handgun ? 0.12 : 0.24) * WEAPON_SCALE;
  if (d.handgun) _r.lerp(_l, 0.5);
  _r.addScaledVector(_dir, -grip - d.recoil * 0.6);
  _m.makeBasis(_x, _y, _dir).setPosition(_r);
  // throwing: the left hand keeps the gun and carries it along while the right hand is busy
  const shift = d.throwT !== null && s.throwGrip ? throwGunShift(d.throwT) : 0;
  if (shift > 0) {
    const g = s.throwGrip!;
    s.lHand.getWorldQuaternion(_q);
    _dir.copy(g.dir).applyQuaternion(_q);
    _y.copy(g.up).applyQuaternion(_q);
    _x.crossVectors(_y, _dir).normalize();
    _y.crossVectors(_dir, _x);
    if (d.handgun) _l.addScaledVector(_dir, -grip);
    else _l.add(_fwd.copy(g.grip).applyQuaternion(_q)).addScaledVector(_dir, -grip);
    _pq.setFromRotationMatrix(_m);
    _tq.setFromRotationMatrix(_inv.makeBasis(_x, _y, _dir));
    _m.compose(_r.lerp(_l, shift), _pq.slerp(_tq, shift), _x.set(1, 1, 1));
  }
  _inv.copy(root.matrixWorld).invert();
  _m.premultiply(_inv);
  _m.decompose(weaponPivot.position, weaponPivot.quaternion, weaponPivot.scale);
  weaponPivot.scale.setScalar(WEAPON_SCALE);
}
