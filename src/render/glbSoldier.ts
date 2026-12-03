import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadOptionalGlb } from './glbWorld';
import { createBeveledPlate, createFastHelmetGeo, type SharedModelMaterials } from './models';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';

// ============================================================================
// Skinned soldiers (Tawan's Mixamo "Basic Shooter Pack": X Bot + rifle clips).
// public/models/src/soldier.glb is built by scripts/build-soldier-glb.py. The mannequin body gets
// procedural kit (helmet, plate carrier, pack) on its bones; the weapon is placed every frame between
// the two hands so it follows every clip. Falls back to the procedural rig if the GLB is missing.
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
  | 'strafeR';

const HEIGHT = 1.8;
const ONE_SHOT = new Set<SoldierClip>(['hit', 'grenade']);
const LOCO = new Set<SoldierClip>(['walk', 'run', 'walkBack', 'runBack', 'strafeL', 'strafeR']);

export interface SoldierBody {
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<SoldierClip, THREE.AnimationAction>;
  cur: SoldierClip;
  rHand: THREE.Object3D;
  lHand: THREE.Object3D;
  /** state timers */
  fireT: number;
  hitT: number;
  hold: number;
  lastHp: number;
  lastX: number;
  lastZ: number;
  vx: number;
  vz: number;
}

function findBone(root: THREE.Object3D, suffix: string): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!hit && (o as THREE.Bone).isBone && o.name.replace(/^mixamorig:?/i, '') === suffix) hit = o;
  });
  return hit;
}

/**
 * Child of `bone` with world scale 1 (the Mixamo skeleton lives in centimetres) whose axes match the
 * character's (+Y up, +Z forward) in the bind pose, so kit can be placed in plain body coordinates.
 * Call before any clip has posed the skeleton.
 */
function holderOn(bone: THREE.Object3D, top: THREE.Object3D) {
  top.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  const bq = new THREE.Quaternion();
  const tq = new THREE.Quaternion();
  bone.getWorldScale(ws);
  bone.getWorldQuaternion(bq);
  top.getWorldQuaternion(tq);
  const h = new THREE.Group();
  h.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
  h.quaternion.copy(bq.invert().multiply(tq));
  bone.add(h);
  return h;
}

export class GlbSoldierKit {
  ready = false;
  private template: THREE.Group | null = null;
  private clips = new Map<SoldierClip, THREE.AnimationClip>();

  async load() {
    const gltf = await loadOptionalGlb('soldier.glb');
    if (!gltf) return;
    gltf.scene.updateMatrixWorld(true);
    for (const clip of gltf.animations) {
      // in place: the squad's movement comes from the game, so drop the hips' horizontal travel.
      // The hips' parent (armature) is rotated Z-up -> Y-up, so "horizontal" has to be worked out in the
      // parent's local frame; stripping local X/Z only left the forward travel in, and soldiers walked
      // ahead then snapped back every loop (Tawan, v0.20.0).
      for (const tr of clip.tracks) {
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
    const probe = SkeletonUtils.clone(scene);
    const idle = this.clips.get('idle');
    if (idle) {
      const mx = new THREE.AnimationMixer(probe);
      mx.clipAction(idle).play();
      mx.update(0.01);
    }
    probe.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(probe, true);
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
    console.info(`[GLB] soldier clips: ${[...this.clips.keys()].join(', ')}`);
  }

  /** Builds one soldier into `root` (already a rig root): body + kit, returns the animation state */
  create(root: THREE.Group, mats: SharedModelMaterials, reg: MaterialRegistry): SoldierBody | null {
    if (!this.template) return null;
    const body = SkeletonUtils.clone(this.template);
    root.add(body);
    const bind = (m: THREE.Mesh, pair: DualMaterialPair) => {
      m.material = pair.thermal;
      m.castShadow = true;
      m.receiveShadow = true;
      reg.bind(m, pair);
    };
    body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      bind(m, /joint/i.test(m.name) ? mats.soldierGear : mats.soldierTorso);
    });

    const mixer = new THREE.AnimationMixer(body);
    const actions = new Map<SoldierClip, THREE.AnimationAction>();
    for (const [name, clip] of this.clips) {
      const a = mixer.clipAction(clip);
      if (ONE_SHOT.has(name)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      actions.set(name, a);
    }
    const head = findBone(body, 'Head');
    const spine = findBone(body, 'Spine2');
    const rHand = findBone(body, 'RightHand') ?? body;
    const lHand = findBone(body, 'LeftHand') ?? body;
    root.updateMatrixWorld(true);

    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, pair: DualMaterialPair) => {
      const m = new THREE.Mesh(geo, pair.thermal);
      bind(m, pair);
      parent.add(m);
      return m;
    };
    if (head) {
      const h = holderOn(head, root);
      const helmet = add(h, createFastHelmetGeo(), mats.soldierGear);
      helmet.position.set(0, 0.06, -0.005);
      helmet.scale.setScalar(0.86);
      const cup = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8);
      for (const x of [-0.095, 0.095]) {
        const c = add(h, cup, mats.soldierDarkGear);
        c.rotation.z = Math.PI / 2;
        c.position.set(x, 0.08, 0.0);
      }
      const nvg = add(h, createBeveledPlate(0.09, 0.06, 0.07, 0.012), mats.soldierDarkGear);
      nvg.position.set(0, 0.17, 0.12);
    }
    if (spine) {
      const h = holderOn(spine, root);
      const front = add(h, createBeveledPlate(0.32, 0.34, 0.08, 0.025), mats.soldierGear);
      front.position.set(0, 0.0, 0.1);
      const back = add(h, createBeveledPlate(0.32, 0.34, 0.08, 0.025), mats.soldierGear);
      back.position.set(0, 0.0, -0.1);
      for (const px of [-0.1, 0, 0.1]) {
        const p = add(h, createBeveledPlate(0.075, 0.14, 0.07, 0.012), mats.soldierDarkGear);
        p.position.set(px, -0.12, 0.14);
      }
      const pack = add(h, createBeveledPlate(0.25, 0.3, 0.12, 0.03), mats.soldierGear);
      pack.position.set(0, 0.0, -0.18);
      const ant = add(h, new THREE.CylinderGeometry(0.007, 0.01, 0.5, 5), mats.weaponBody);
      ant.position.set(-0.1, 0.26, -0.19);
    }

    actions.get('idle')!.play();
    mixer.setTime(Math.random() * 2);
    return { body, mixer, actions, cur: 'idle', rHand, lHand, fireT: 0, hitT: 0, hold: 0, lastHp: -1, lastX: NaN, lastZ: NaN, vx: 0, vz: 0 };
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
  throwing: boolean;
}

/** Picks the clip from what the operator is doing, advances the mixer and seats the weapon in the hands */
export function driveSoldier(s: SoldierBody, root: THREE.Group, weaponPivot: THREE.Object3D, d: SoldierDrive, dt: number) {
  // velocity from the game position (smoothed)
  if (Number.isNaN(s.lastX)) {
    s.lastX = d.x;
    s.lastZ = d.z;
  }
  const k = 1 - Math.exp(-8 * dt);
  const ivx = dt > 0 ? (d.x - s.lastX) / dt : 0;
  const ivz = dt > 0 ? (d.z - s.lastZ) / dt : 0;
  // big jumps are teleports (map change), not movement
  const teleport = Math.hypot(d.x - s.lastX, d.z - s.lastZ) > 3;
  s.vx += ((teleport ? 0 : ivx) - s.vx) * k;
  s.vz += ((teleport ? 0 : ivz) - s.vz) * k;
  s.lastX = d.x;
  s.lastZ = d.z;
  const speed = Math.hypot(s.vx, s.vz);

  if (d.fired) s.fireT = 0.35;
  s.fireT -= dt;
  if (d.hp !== undefined) {
    if (s.lastHp >= 0 && d.hp < s.lastHp - 0.5) s.hitT = (s.actions.get('hit')?.getClip().duration ?? 0.8) * 0.8;
    s.lastHp = d.hp;
  }
  s.hitT -= dt;

  let want: SoldierClip = 'idle';
  let rate = 1;
  // hysteresis: start walking above 0.35 m/s, keep walking down to 0.15 (no idle/walk flicker)
  const wasMoving = LOCO.has(s.cur);
  const moving = speed > (wasMoving ? 0.15 : 0.35);
  if (d.throwing) want = 'grenade';
  else if (moving) {
    // direction of travel relative to where the soldier faces
    const rel = Math.atan2(s.vx, s.vz) - d.yaw;
    const a = Math.atan2(Math.sin(rel), Math.cos(rel));
    const run = speed > (s.cur === 'run' || s.cur === 'runBack' ? 2.0 : 2.5);
    // widen the band of the current direction a little so a diagonal doesn't flip-flop
    const keep = 0.2;
    const fwdBand = 0.9 + (s.cur === 'walk' || s.cur === 'run' ? keep : 0);
    const backBand = 2.25 - (s.cur === 'walkBack' || s.cur === 'runBack' ? keep : 0);
    if (Math.abs(a) < fwdBand) want = run ? 'run' : 'walk';
    else if (Math.abs(a) > backBand) want = run ? 'runBack' : 'walkBack';
    else want = a > 0 ? 'strafeL' : 'strafeR';
    // stride matches ground speed (Mixamo rifle walk ≈ 1.35 m/s, run ≈ 3.4 m/s at 1.8 m)
    rate = THREE.MathUtils.clamp(speed / (run ? 3.4 : 1.35), 0.55, 1.5);
  } else if (d.reloading) want = 'reload';
  else if (s.hitT > 0) want = 'hit';
  else if (s.fireT > 0) want = 'fire';
  if (!s.actions.has(want)) want = 'idle';

  // a clip plays at least a short beat before another may replace it (throws and hits always cut in)
  s.hold -= dt;
  if (want !== s.cur && s.hold > 0 && want !== 'grenade' && want !== 'hit' && s.cur !== 'grenade') want = s.cur;
  if (s.cur === 'grenade' && d.throwing) want = 'grenade';

  if (want !== s.cur) {
    s.hold = want === 'fire' ? 0.12 : 0.3;
    const from = s.actions.get(s.cur);
    const to = s.actions.get(want)!;
    to.reset();
    to.play();
    if (from) to.crossFadeFrom(from, want === 'fire' ? 0.08 : 0.22, false);
    s.cur = want;
  }
  const act = s.actions.get(s.cur)!;
  act.timeScale = rate;
  s.mixer.update(dt);

  // seat the weapon: grip at the right hand, barrel toward the support hand, biased to the facing
  root.updateMatrixWorld(true);
  s.rHand.getWorldPosition(_r);
  s.lHand.getWorldPosition(_l);
  _fwd.set(Math.sin(d.yaw), 0, Math.cos(d.yaw));
  _dir.subVectors(_l, _r);
  const span = _dir.length();
  const busy = s.cur === 'reload' || s.cur === 'hit' || s.cur === 'grenade';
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
  _inv.copy(root.matrixWorld).invert();
  _m.premultiply(_inv);
  _m.decompose(weaponPivot.position, weaponPivot.quaternion, weaponPivot.scale);
  weaponPivot.scale.setScalar(WEAPON_SCALE);
}
