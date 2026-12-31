import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { glbLoader, loadOptionalGlb, pairWithOriginal } from '../glbWorld';
import { bakedPair } from '../glbSoldier';

// ============================================================================
// MISSION 0's PEOPLE — our own sculpts (CAST: Dao, Thana, Sgt. Sak, the police) and, for the crowd, "Characters_PSX" FBX models (Mixamo rig) driven by the
// Quaternius "Universal Animation Library" clips (UE-mannequin rig, UAL1_Standard.glb).
// The two rigs have different bone axes and the FBX models face +X while UAL faces +Z, so the
// clips are baked onto each model once at load: every frame the source bone's WORLD rotation change
// from its T-pose is applied to the matching target bone's world rest rotation, then converted back
// to the target's local space. Hips height follows the source pelvis, scaled to the model's legs.
// ============================================================================

export type PsxClipName = 'sprint' | 'jog' | 'walk' | 'idle' | 'death' | 'roll' | 'crouch' | 'throw';

export interface PsxHumanHandle {
  root: THREE.Group;
  setAnim: (anim: PsxClipName, speedScale?: number) => void;
  /** 0..1: hunched forward with both hands over the head (layered on top of the clip, eased) */
  setCower: (amount: number) => void;
  /** -1..1: head and shoulders turned back over the left (+) / right (-) shoulder while running (layered on the clip, eased) */
  setLookBack: (amount: number) => void;
  /** 0..1: both arms out in front at shoulder height, a two-handed pistol grip (layered on the clip) */
  setAim: (amount: number) => void;
  /** world position of the right hand after the last update (for a held pistol); false until loaded */
  getHand: (out: THREE.Vector3) => boolean;
  /** world position of the right palm (for something held in it) */
  getPalm: (out: THREE.Vector3) => boolean;
  getLeftHand: (out: THREE.Vector3) => boolean;
  /** puts a pistol (glbWeapons HANDGUN) into the closed right hand; false on a model without a sculpted grip */
  holdGun: (gun: THREE.Object3D) => boolean;
  /** seconds into the `throw` clip (its time is set from outside, frame by frame) */
  setThrowTime: (clipTime: number) => void;
  /** play the current one-shot clip (death / roll) backwards from where it is: lying -> standing up */
  reverse: (speed: number) => void;
  /** seconds of a baked clip (0 until loaded) */
  clipSeconds: (anim: PsxClipName) => number;
  update: (dt: number) => void;
  dispose: () => void;
}

interface UalLibrary {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  tPose: THREE.AnimationClip | null;
  clips: Partial<Record<PsxClipName, THREE.AnimationClip>>;
  /** source bone name for a Mixamo bone key (see mixamoKey) */
  boneFor: (key: string) => string | undefined;
  /** puts the rig in its rest pose, where Skeleton.pose() can't (an armature with its own rotation and scale) */
  toRest?: () => void;
}

interface CharacterTemplate {
  template: THREE.Group;
  clips: Partial<Record<PsxClipName, THREE.AnimationClip>>;
  stdMat: THREE.MeshStandardMaterial;
  /** our own sculpt (tools/soldiers): its material carries a baked heat picture */
  baked: boolean;
}

/**
 * The sculpted people (tools/soldiers/people.py): file in models/src, and the PSX model that stands in without it.
 * The police keep the PSX names because the Blender layout places them by those. `hand`: size of the hands.
 */
const CAST: Record<string, { glb: string; psx: string; throws?: boolean; hand?: number }> = {
  dao: { glb: 'dao.glb', psx: 'Character_Female_08' },
  thana: { glb: 'thana.glb', psx: 'Character_03', hand: 1 },
  // Mission 0: only Sgt. Sak throws, so only he gets the grenade throw baked
  sak: { glb: 'sak.glb', psx: 'Character_17_Police', hand: 1, throws: true },
  Character_17_Police: { glb: 'cop_m.glb', psx: 'Character_17_Police', hand: 1 },
  Character_17_Female_Police: { glb: 'cop_f.glb', psx: 'Character_17_Female_Police', hand: 0.86 },
};
export const CAST_NAMES = Object.keys(CAST);
/** warmer than the squad's armour (BODY): they wear plain clothes and must stand out on Mission 0's hot, crowded streets */
const CAST_HEAT = { temp: 0.9, mid: 0.86, amp: 0.8 };

/** where the pistol sits in the right hand bone of a sculpt (its axes are the T-pose's: arm along -X, palm down) */
const GRIP_POS = new THREE.Vector3(0.006, -0.028, 0.03);
const GRIP_ROT = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)),
);
/** weapons.glb is stored divided by this (tools/soldiers/weapons.py SCALE) */
const GUN_SCALE = 0.6;

const TARGET_HEIGHT = 1.72;
/**
 * How fast the planted foot passes under the body in the baked run clips at playback rate 1, in m/s, on a
 * TARGET_HEIGHT model (measured). Play a run at (ground speed / this) or the feet skate over the road.
 */
export const PSX_GAIT_SPEED = { jog: 6, sprint: 9 } as const;
/** how far both feet may leave the floor in a run's flight phase (m on a TARGET_HEIGHT model) */
const MAX_FLIGHT = 0.08;
const BAKE_FPS = 30;
const USE_TPOSE_CLIP = false;

const MIXAMO_TO_UAL: Record<string, string> = {
  hips: 'pelvis',
  spine: 'spine_01',
  spine1: 'spine_02',
  spine2: 'spine_03',
  neck: 'neck_01',
  head: 'Head',
  leftshoulder: 'clavicle_l',
  leftarm: 'upperarm_l',
  leftforearm: 'lowerarm_l',
  lefthand: 'hand_l',
  rightshoulder: 'clavicle_r',
  rightarm: 'upperarm_r',
  rightforearm: 'lowerarm_r',
  righthand: 'hand_r',
  leftupleg: 'thigh_l',
  leftleg: 'calf_l',
  leftfoot: 'foot_l',
  lefttoebase: 'ball_l',
  rightupleg: 'thigh_r',
  rightleg: 'calf_r',
  rightfoot: 'foot_r',
  righttoebase: 'ball_r',
};

/** the child each bone points at (its "direction" for rest-pose alignment) */
const CHAIN_CHILD: Record<string, string> = {
  hips: 'spine',
  spine: 'spine1',
  spine1: 'spine2',
  spine2: 'neck',
  neck: 'head',
  leftshoulder: 'leftarm',
  leftarm: 'leftforearm',
  leftforearm: 'lefthand',
  rightshoulder: 'rightarm',
  rightarm: 'rightforearm',
  rightforearm: 'righthand',
  leftupleg: 'leftleg',
  leftleg: 'leftfoot',
  leftfoot: 'lefttoebase',
  rightupleg: 'rightleg',
  rightleg: 'rightfoot',
  rightfoot: 'righttoebase',
};

const UAL_CLIPS: Record<Exclude<PsxClipName, 'throw'>, RegExp[]> = {
  sprint: [/^Sprint_Loop$/i, /Sprint/i],
  jog: [/^Jog_Fwd_Loop$/i, /Jog/i],
  walk: [/^Walk_Loop$/i, /Walk/i],
  idle: [/^Idle_Loop$/i, /Idle/i],
  death: [/^Death01$/i, /Death/i],
  // a forward dive-roll: a fleeing civilian trips and tumbles
  roll: [/^Roll$/i],
  // kneeling behind cover (Mission 0's police at their cars)
  crouch: [/^Crouch_Idle_Loop$/i, /Crouch_Idle/i],
};

const mixamoKey = (name: string) => name.replace(/^mixamorig\d*[:_]?/i, '').toLowerCase();

/** the hand bone sits at the wrist: the palm is just short of the knuckles (or, on a hand without fingers, along the forearm's line) */
export function palmOf(hand: THREE.Object3D, out: THREE.Vector3) {
  const wrist = hand.getWorldPosition(new THREE.Vector3());
  const knuckle = hand.children.find((c) => /(Middle|Index)1$/i.test(c.name));
  if (knuckle) return knuckle.getWorldPosition(out).sub(wrist).multiplyScalar(0.9).add(wrist);
  const elbow = hand.parent!.getWorldPosition(out);
  return out.subVectors(wrist, elbow).normalize().multiplyScalar(0.09).add(wrist);
}

function findSkinned(root: THREE.Object3D): THREE.SkinnedMesh | null {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if (!found && (o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh;
  });
  return found;
}

function findBone(root: THREE.Object3D, test: (name: string) => boolean): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  root.traverse((o) => {
    if (!found && (o as THREE.Bone).isBone && test(o.name)) found = o as THREE.Bone;
  });
  return found;
}

let ualPromise: Promise<UalLibrary | null> | null = null;
const templatePromises = new Map<string, Promise<CharacterTemplate | null>>();

function loadUalLibrary(): Promise<UalLibrary | null> {
  ualPromise ??= new Promise((resolve) => {
    glbLoader.load(
      '/models/mission0/chars/UAL1_Standard.glb',
      (gltf) => {
        const pick = (res: RegExp[]) => {
          for (const re of res) {
            const c = gltf.animations.find((a) => re.test(a.name));
            if (c) return c;
          }
          return undefined;
        };
        const clips: Partial<Record<PsxClipName, THREE.AnimationClip>> = {};
        for (const k of Object.keys(UAL_CLIPS) as (keyof typeof UAL_CLIPS)[]) {
          const c = pick(UAL_CLIPS[k]);
          if (c) clips[k] = c;
        }
        resolve({ scene: gltf.scene, mixer: new THREE.AnimationMixer(gltf.scene), tPose: pick([/^A_TPose$/i, /TPose/i]) ?? null, clips, boneFor: (key) => MIXAMO_TO_UAL[key] });
      },
      undefined,
      () => resolve(null),
    );
  });
  return ualPromise;
}

let throwPromise: Promise<UalLibrary | null> | null = null;

/** The UAL has no throw: take the squad soldier's motion-captured one (a Mixamo rig, like the PSX models) */
function loadThrowLibrary(): Promise<UalLibrary | null> {
  throwPromise ??= loadOptionalGlb('soldier.glb').then((gltf) => {
    const clip = gltf?.animations.find((a) => a.name === 'grenade');
    if (!gltf || !clip) return null;
    const names = new Map<string, string>();
    gltf.scene.traverse((o) => {
      if ((o as THREE.Bone).isBone) names.set(mixamoKey(o.name), o.name);
    });
    return {
      toRest: restPose(gltf.scene),
      scene: gltf.scene,
      mixer: new THREE.AnimationMixer(gltf.scene),
      tPose: null,
      clips: { throw: clip },
      boneFor: (key) => (key in MIXAMO_TO_UAL ? names.get(key) : undefined),
    };
  });
  return throwPromise;
}

/** the file's own node transforms are the bind pose: remembers them and puts them back */
function restPose(root: THREE.Object3D) {
  const rest: [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3][] = [];
  root.traverse((o) => rest.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
  return () => {
    for (const [o, p, q, s] of rest) {
      o.position.copy(p);
      o.quaternion.copy(q);
      o.scale.copy(s);
    }
  };
}

/** pose the UAL source rig with `clip` at time `t` (null = T-pose) */
function poseSource(ual: UalLibrary, clip: THREE.AnimationClip | null, t: number) {
  ual.mixer.stopAllAction();
  if (!clip) {
    // bind pose of the mannequin = its T-pose
    if (ual.toRest) ual.toRest();
    else ual.scene.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh) sk.skeleton.pose();
    });
  }
  const c = clip ?? (USE_TPOSE_CLIP ? ual.tPose : null);
  if (c) {
    const a = ual.mixer.clipAction(c);
    a.reset().play();
    ual.mixer.setTime(t);
  }
  ual.scene.updateMatrixWorld(true);
}

/** yaw (about +Y) of the character's facing, measured from its shoulder line (left minus right) */
function facingYaw(left: THREE.Object3D, right: THREE.Object3D) {
  const l = left.getWorldPosition(new THREE.Vector3());
  const r = right.getWorldPosition(new THREE.Vector3());
  // a +Z-facing character has its left shoulder at +X; facing = shoulder line rotated -90° about Y
  return Math.atan2(l.x - r.x, l.z - r.z) - Math.PI / 2;
}

/**
 * Bake the UAL clips onto the Mixamo-rigged `wrapper` (its first child is the FBX root). Turns the
 * wrapper so the model faces +Z like the source rig, and returns clips keyed on the target bone names.
 * `toRest`: how to put the model back in its bind pose (a compressed GLB can't use Skeleton.pose()).
 */
function bakeClips(wrapper: THREE.Group, ual: UalLibrary, toRest?: () => void): Partial<Record<PsxClipName, THREE.AnimationClip>> {
  const skinned = findSkinned(wrapper);
  if (!skinned) return {};
  const pose = toRest ?? (() => skinned.skeleton.pose());
  pose();

  // --- match facing: the UAL mannequin looks down +Z
  poseSource(ual, null, 0);
  const sL = findBone(ual.scene, (n) => n === ual.boneFor('leftarm'));
  const sR = findBone(ual.scene, (n) => n === ual.boneFor('rightarm'));
  const tL = findBone(wrapper, (n) => mixamoKey(n) === 'leftarm');
  const tR = findBone(wrapper, (n) => mixamoKey(n) === 'rightarm');
  if (!sL || !sR || !tL || !tR) return {};
  wrapper.updateMatrixWorld(true);
  wrapper.rotation.y += facingYaw(sL, sR) - facingYaw(tL, tR);
  wrapper.updateMatrixWorld(true);

  // --- rest data
  const bones = skinned.skeleton.bones;
  const boneSet = new Set<THREE.Object3D>(bones);
  const ordered: THREE.Bone[] = [];
  // parents before children
  const visit = (o: THREE.Object3D) => {
    if (boneSet.has(o)) ordered.push(o as THREE.Bone);
    for (const c of o.children) visit(c);
  };
  visit(wrapper);

  const srcByName = new Map<string, THREE.Object3D>();
  ual.scene.traverse((o) => {
    if ((o as THREE.Bone).isBone) srcByName.set(o.name, o);
  });
  const srcRestInv = new Map<THREE.Bone, THREE.Quaternion>();
  const tgtRestWorld = new Map<THREE.Bone, THREE.Quaternion>();
  const restLocal = new Map<THREE.Bone, THREE.Quaternion>();
  const src = new Map<THREE.Bone, THREE.Object3D>();
  for (const b of ordered) {
    restLocal.set(b, b.quaternion.clone());
    tgtRestWorld.set(b, b.getWorldQuaternion(new THREE.Quaternion()));
    const s = srcByName.get(ual.boneFor(mixamoKey(b.name)) ?? '');
    if (s) {
      src.set(b, s);
      srcRestInv.set(b, s.getWorldQuaternion(new THREE.Quaternion()).invert());
    }
  }
  // rest poses differ (Mixamo models stand in an A-pose, UAL in a T-pose): turn each target bone's rest so it
  // points the same way as its source bone before applying the deltas, otherwise arms hang out sideways
  for (const b of ordered) {
    const s = src.get(b);
    const want = CHAIN_CHILD[mixamoKey(b.name)];
    const c = b.children.find((ch) => mixamoKey(ch.name) === want && src.has(ch as THREE.Bone)) as THREE.Bone | undefined;
    if (!s || !c) continue;
    const tDir = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3()));
    const sDir = src.get(c)!.getWorldPosition(new THREE.Vector3()).sub(s.getWorldPosition(new THREE.Vector3()));
    if (tDir.lengthSq() < 1e-10 || sDir.lengthSq() < 1e-10) continue;
    const align = new THREE.Quaternion().setFromUnitVectors(tDir.normalize(), sDir.normalize());
    tgtRestWorld.set(b, align.multiply(tgtRestWorld.get(b)!));
  }
  const hips = ordered.find((b) => mixamoKey(b.name) === 'hips') ?? ordered[0];
  const srcPelvis = src.get(hips) ?? null;
  const box = new THREE.Box3().setFromObject(wrapper, true);
  const tgtHipsRest = hips.getWorldPosition(new THREE.Vector3());
  const srcPelvisRest = srcPelvis ? srcPelvis.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  const srcBox = new THREE.Box3().setFromObject(ual.scene, true);
  const ratio = (tgtHipsRest.y - box.min.y) / Math.max(1e-4, srcPelvisRest.y - srcBox.min.y);
  const hipsParentInv = new THREE.Matrix4().copy(hips.parent!.matrixWorld).invert();
  const parentWorldStatic = new Map<THREE.Bone, THREE.Quaternion>();
  for (const b of ordered) {
    if (!boneSet.has(b.parent!)) parentWorldStatic.set(b, b.parent!.getWorldQuaternion(new THREE.Quaternion()));
  }

  const feet = ['leftfoot', 'rightfoot', 'lefttoebase', 'righttoebase']
    .map((k) => ordered.find((b) => mixamoKey(b.name) === k))
    .filter((b): b is THREE.Bone => !!b);
  wrapper.updateMatrixWorld(true);
  const restFootY = feet.length ? Math.min(...feet.map((b) => b.getWorldPosition(new THREE.Vector3()).y)) : 0;
  const out: Partial<Record<PsxClipName, THREE.AnimationClip>> = {};
  const world = new Map<THREE.Bone, THREE.Quaternion>();
  const qa = new THREE.Quaternion();
  const pa = new THREE.Vector3();
  for (const key of Object.keys(ual.clips) as PsxClipName[]) {
    const clip = ual.clips[key]!;
    const frames = Math.max(2, Math.round(clip.duration * BAKE_FPS) + 1);
    const times = new Float32Array(frames);
    const qv = new Map<THREE.Bone, Float32Array>();
    for (const b of ordered) qv.set(b, new Float32Array(frames * 4));
    const hv = new Float32Array(frames * 3);
    const hipsWorld: THREE.Vector3[] = new Array(frames);
    let lowest = Infinity;
    const lowestAt = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const t = Math.min(clip.duration, (f / (frames - 1)) * clip.duration);
      times[f] = t;
      poseSource(ual, clip, key === 'death' || key === 'roll' || key === 'throw' ? Math.min(t, clip.duration - 1e-3) : t % clip.duration);
      for (const b of ordered) {
        const parentW = parentWorldStatic.get(b) ?? world.get(b.parent as THREE.Bone)!;
        let w: THREE.Quaternion;
        const s = src.get(b);
        if (s) {
          // world delta of the source bone, applied to the target bone's world rest rotation
          w = s.getWorldQuaternion(qa).clone().multiply(srcRestInv.get(b)!).multiply(tgtRestWorld.get(b)!);
        } else {
          w = parentW.clone().multiply(restLocal.get(b)!);
        }
        world.set(b, w);
        const local = parentW.clone().invert().multiply(w);
        local.toArray(qv.get(b)!, f * 4);
      }
      // hips: in-place bob / sway of the source pelvis, scaled to this model's leg length
      const hp = tgtHipsRest.clone();
      if (srcPelvis) hp.add(srcPelvis.getWorldPosition(pa).sub(srcPelvisRest).multiplyScalar(ratio));
      hipsWorld[f] = hp;
      // pose the target with this frame to see where its feet end up
      for (const b of ordered) b.quaternion.fromArray(qv.get(b)!, f * 4);
      hips.position.copy(hp.clone().applyMatrix4(hipsParentInv));
      wrapper.updateMatrixWorld(true);
      let low = Infinity;
      for (const ft of feet) low = Math.min(low, ft.getWorldPosition(pa).y);
      lowestAt[f] = low;
      lowest = Math.min(lowest, low);
    }
    // keep the feet on the ground: the lowest the feet get in the clip is where the floor is (the rest pose
    // reference alone left every model floating about a metre up, so their shadows fell well away from them)
    // Run cycles have a flight phase where both feet leave the road: from the drone that reads as a hop
    // (Tawan, round 7), so locomotion clips are held to the floor all the way round, with a flight of
    // a few centimetres at most (smoothFloor).
    const pinned = key === 'sprint' || key === 'jog' || key === 'walk';
    const floor = pinned ? smoothFloor(lowestAt, (MAX_FLIGHT / TARGET_HEIGHT) * (box.max.y - box.min.y)) : null;
    for (let f = 0; f < frames; f++) {
      const dy = !feet.length ? 0 : (floor ? floor[f] : lowest) - restFootY;
      hipsWorld[f].y -= dy;
      hipsWorld[f].applyMatrix4(hipsParentInv).toArray(hv, f * 3);
    }
    pose();
    for (const b of ordered) b.quaternion.copy(restLocal.get(b)!);
    const tracks: THREE.KeyframeTrack[] = [];
    for (const b of ordered) tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, qv.get(b)!));
    tracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, times, hv));
    out[key] = new THREE.AnimationClip(`psx_${key}`, clip.duration, tracks);
  }
  ual.mixer.stopAllAction();
  pose();
  return out;
}

/**
 * How much to lower each frame of a looping run so that it stays on the road without jerking. `low` is the lowest
 * foot of every frame (last frame = first). The smoothest curve is searched for that never pushes a foot into the
 * floor (<= low) and never leaves both feet more than `flight` above it (>= low - flight): lowering every frame by
 * exactly `low` dropped the hips up to 10 cm in one frame each time a foot landed.
 */
function smoothFloor(low: Float32Array, flight: number): Float32Array {
  const n = low.length - 1;
  let cur = low.slice(0, n);
  for (let pass = 0; pass < 200; pass++) {
    const next = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const avg = (cur[(i + n - 1) % n] + 2 * cur[i] + cur[(i + 1) % n]) / 4;
      next[i] = Math.min(low[i], Math.max(low[i] - flight, avg));
    }
    cur = next;
  }
  const out = new Float32Array(n + 1);
  out.set(cur);
  out[n] = cur[0];
  return out;
}

/** stands the model on the floor at TARGET_HEIGHT */
function fitTemplate(wrapper: THREE.Group) {
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrapper, true);
  const size = box.getSize(new THREE.Vector3());
  const scale = TARGET_HEIGHT / Math.max(0.01, size.y);
  const center = box.getCenter(new THREE.Vector3());
  const template = new THREE.Group();
  const scaler = new THREE.Group();
  scaler.scale.setScalar(scale);
  scaler.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  scaler.add(wrapper);
  template.add(scaler);
  return template;
}

/** One of our own sculpts from models/src; without the file the closest PSX model stands in */
async function loadSculpt({ glb, psx, throws }: (typeof CAST)[string]): Promise<CharacterTemplate | null> {
  const [ual, gltf, toss] = await Promise.all([loadUalLibrary(), loadOptionalGlb(glb), throws ? loadThrowLibrary() : null]);
  const skinned = gltf && findSkinned(gltf.scene);
  if (!skinned) return loadPsx(psx, toss);
  const wrapper = new THREE.Group();
  wrapper.add(gltf.scene);
  const rest = restPose(gltf.scene);
  const clips = { ...(ual ? bakeClips(wrapper, ual, rest) : {}), ...(toss ? bakeClips(wrapper, toss, rest) : {}) };
  return { template: fitTemplate(wrapper), clips, stdMat: skinned.material as THREE.MeshStandardMaterial, baked: true };
}

/** `name`: someone in CAST, or a Characters_PSX model */
function loadCharacterTemplate(name: string): Promise<CharacterTemplate | null> {
  let p = templatePromises.get(name);
  if (!p) templatePromises.set(name, (p = CAST[name] ? loadSculpt(CAST[name]) : loadPsx(name)));
  return p;
}

function loadPsx(name: string, toss: UalLibrary | null = null): Promise<CharacterTemplate | null> {
  return Promise.all([
    loadUalLibrary(),
    new Promise<THREE.Group | null>((res) => {
      new FBXLoader().load(`/models/mission0/chars/${name}.fbx`, (fbx) => res(fbx), undefined, () => res(null));
    }),
    new Promise<THREE.Texture | null>((res) => {
      new THREE.TextureLoader().load(
        `/models/mission0/chars/${name}.png`,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.magFilter = THREE.NearestFilter;
          res(t);
        },
        undefined,
        () => res(null),
      );
    }),
  ]).then(([ual, fbx, tex]) => {
    if (!fbx) return null;
    // the FBX ships a 1-frame "mixamo.com" take; drop it so it never fights the baked clips
    fbx.animations = [];
    const wrapper = new THREE.Group();
    wrapper.add(fbx);
    const clips = { ...(ual ? bakeClips(wrapper, ual) : {}), ...(toss ? bakeClips(wrapper, toss) : {}) };
    const stdMat = new THREE.MeshStandardMaterial({ map: tex ?? undefined, color: tex ? 0xffffff : 0xc8c0b8, roughness: 0.72, metalness: 0.04 });
    return { template: fitTemplate(wrapper), clips, stdMat, baked: false };
  });
}

/** Load a character and bake its clips ahead of time, so its first spawn does not stall the game */
export const preloadPsxHuman = (name: string) => loadCharacterTemplate(name).then(() => undefined);

/**
 * One of the CAST or a rigged Characters_PSX model with its pixel texture, playing the baked UAL clips.
 * `wears`: which of a sculpt's loose parts are on (the police's `cap`).
 * `root` faces +Z (yaw = atan2(dx, dz) like every other unit in the game).
 */
export function spawnPsxHuman(
  name: string,
  reg: MaterialRegistry,
  dualPair: DualMaterialPair,
  initialAnim: PsxClipName = 'sprint',
  phaseOffset = 0,
  wears: (part: string) => boolean = () => true,
): PsxHumanHandle {
  const root = new THREE.Group();
  const boundMeshes: THREE.Mesh[] = [];
  let disposed = false;
  let mixer: THREE.AnimationMixer | null = null;
  let actions: Partial<Record<PsxClipName, THREE.AnimationAction>> = {};
  let currentAnim: PsxClipName = initialAnim;
  let currentSpeed = 1;
  let current: THREE.AnimationAction | null = null;

  const applyClip = (anim: PsxClipName, speedScale = 1) => {
    currentAnim = anim;
    currentSpeed = speedScale;
    if (!mixer) return;
    const next = actions[anim] ?? actions.jog ?? actions.idle ?? null;
    if (!next) return;
    next.timeScale = speedScale;
    if (next === current) return;
    if (anim === 'death' || anim === 'roll') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    next.reset().play();
    if (current) next.crossFadeFrom(current, 0.2, false);
    current = next;
  };

  // ---- cower overlay: spine bent forward, elbows out, hands on top of the head (world-space aims, so it
  // works whatever the bone axes of the model are)
  let cowerWant = 0;
  let cower = 0;
  let lookWant = 0;
  let look = 0;
  let aimWant = 0;
  let aimW = 0;
  /** hands of a sculpt: their bones share one set of axes, so they can be turned to a pose */
  let handSize = 0;
  let rig: {
    spine: THREE.Bone; head: THREE.Bone;
    armL: THREE.Bone; foreL: THREE.Bone; handL: THREE.Bone;
    armR: THREE.Bone; foreR: THREE.Bone; handR: THREE.Bone;
  } | null = null;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const qA = new THREE.Quaternion();
  const qB = new THREE.Quaternion();
  const qId = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const rotateWorld = (bone: THREE.Bone, dq: THREE.Quaternion) => {
    const wq = bone.getWorldQuaternion(qB);
    const nq = dq.clone().multiply(wq);
    const pq = bone.parent ? bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert() : new THREE.Quaternion();
    bone.quaternion.copy(pq.multiply(nq));
    bone.updateMatrixWorld(true);
  };
  const aim = (bone: THREE.Bone, child: THREE.Object3D, target: THREE.Vector3, w: number) => {
    const bp = bone.getWorldPosition(vA);
    const cur = child.getWorldPosition(vB).sub(bp).normalize();
    const want = vC.subVectors(target, bp).normalize();
    qA.setFromUnitVectors(cur, want);
    rotateWorld(bone, qId.identity().slerp(qA, w));
  };
  const m4 = new THREE.Matrix4();
  /** turns a sculpted hand so the arm axis points along `fwd` with the thumb up */
  const pointHand = (hand: THREE.Bone, side: 1 | -1, fwd: THREE.Vector3, w: number) => {
    const x = fwd.clone().multiplyScalar(side);
    const want = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(x, new THREE.Vector3().crossVectors(up, x), up));
    const now = hand.getWorldQuaternion(new THREE.Quaternion());
    rotateWorld(hand, now.clone().slerp(want, w).multiply(now.invert()));
  };
  const applyAim = () => {
    if (!rig || aimW < 0.01) return;
    root.updateMatrixWorld(true);
    const fwd = new THREE.Vector3(0, 0, 1).transformDirection(root.matrixWorld).setY(0).normalize();
    const lat = rig.armL.getWorldPosition(new THREE.Vector3()).sub(rig.armR.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
    const shL = rig.armL.getWorldPosition(new THREE.Vector3());
    const shR = rig.armR.getWorldPosition(new THREE.Vector3());
    const grip = shL.clone().add(shR).multiplyScalar(0.5).addScaledVector(fwd, 0.5).addScaledVector(up, -0.04);
    for (const side of [1, -1] as const) {
      const arm = side > 0 ? rig.armL : rig.armR;
      const fore = side > 0 ? rig.foreL : rig.foreR;
      const hand = side > 0 ? rig.handL : rig.handR;
      const sh = side > 0 ? shL : shR;
      const elbow = sh.clone().addScaledVector(fwd, 0.26).addScaledVector(lat, side * 0.05).addScaledVector(up, -0.1);
      aim(arm, fore, elbow, aimW);
      // the support hand of a sculpt closes over the firing hand from the left
      const wrap = handSize && side > 0;
      aim(fore, hand, grip.clone().addScaledVector(lat, side * (wrap ? 0.055 : handSize ? 0.012 : 0.03)).addScaledVector(up, wrap ? -0.03 : 0).addScaledVector(fwd, wrap ? -0.03 : 0), aimW);
      if (handSize) pointHand(hand, side, wrap ? fwd.clone().addScaledVector(lat, -0.45).normalize() : fwd, aimW);
    }
  };
  const applyLook = () => {
    if (!rig || Math.abs(look) < 0.01) return;
    root.updateMatrixWorld(true);
    // shoulders first, the head goes on from there
    rotateWorld(rig.spine, qA.setFromAxisAngle(up, look * 0.6));
    rotateWorld(rig.head, qA.setFromAxisAngle(up, look * 1.05));
  };
  const applyCower = () => {
    if (!rig || cower < 0.01) return;
    const w = cower;
    root.updateMatrixWorld(true);
    const fwd = vA.set(0, 0, 1).transformDirection(root.matrixWorld).setY(0).normalize().clone();
    // lean the upper body over
    const lean = new THREE.Vector3().copy(up).addScaledVector(fwd, 0.62 * w).normalize();
    qA.setFromUnitVectors(up, lean);
    rotateWorld(rig.spine, qA.clone());
    const headP = rig.head.getWorldPosition(new THREE.Vector3());
    const lat = rig.armL.getWorldPosition(new THREE.Vector3()).sub(rig.armR.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
    const crown = headP.clone().addScaledVector(lean, 0.13).addScaledVector(fwd, 0.02);
    for (const side of [1, -1] as const) {
      const arm = side > 0 ? rig.armL : rig.armR;
      const fore = side > 0 ? rig.foreL : rig.foreR;
      const hand = side > 0 ? rig.handL : rig.handR;
      const sh = arm.getWorldPosition(new THREE.Vector3());
      const elbow = sh.clone().addScaledVector(lat, side * 0.2).addScaledVector(lean, 0.16).addScaledVector(fwd, 0.14);
      aim(arm, fore, elbow, w);
      aim(fore, hand, crown.clone().addScaledVector(lat, side * 0.06), w);
    }
  };

  void loadCharacterTemplate(name).then((tpl) => {
    if (disposed || !tpl) return;
    const instance = SkeletonUtils.clone(tpl.template) as THREE.Group;
    const b = (k: string) => findBone(instance, (n) => mixamoKey(n) === k);
    const parts = {
      spine: b('spine1') ?? b('spine'), head: b('head'),
      armL: b('leftarm'), foreL: b('leftforearm'), handL: b('lefthand'),
      armR: b('rightarm'), foreR: b('rightforearm'), handR: b('righthand'),
    };
    if (Object.values(parts).every(Boolean)) rig = parts as NonNullable<typeof rig>;
    if (tpl.baked) handSize = CAST[name].hand ?? 0;
    const own = tpl.baked ? bakedPair(reg, tpl.stdMat, CAST_HEAT) : null;
    instance.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      if (tpl.baked) m.visible = wears(m.name);
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      reg.bind(m, own ?? pairWithOriginal(dualPair, tpl.stdMat, 0.28));
      boundMeshes.push(m);
    });
    root.add(instance);
    mixer = new THREE.AnimationMixer(instance);
    actions = {};
    for (const [k, clip] of Object.entries(tpl.clips) as [PsxClipName, THREE.AnimationClip][]) actions[k] = mixer.clipAction(clip);
    applyClip(currentAnim, currentSpeed);
    if (phaseOffset > 0) mixer.update(phaseOffset);
  });

  return {
    root,
    setAnim: applyClip,
    setCower(amount) {
      cowerWant = THREE.MathUtils.clamp(amount, 0, 1);
    },
    setLookBack(amount) {
      lookWant = THREE.MathUtils.clamp(amount, -1, 1);
    },
    setAim(amount) {
      aimWant = THREE.MathUtils.clamp(amount, 0, 1);
    },
    getHand(out) {
      if (!rig) return false;
      rig.handR.getWorldPosition(out);
      return true;
    },
    getPalm(out) {
      if (!rig) return false;
      palmOf(rig.handR, out);
      return true;
    },
    getLeftHand(out) {
      if (!rig) return false;
      rig.handL.getWorldPosition(out);
      return true;
    },
    holdGun(gun) {
      if (!rig || !handSize) return false;
      rig.handR.updateWorldMatrix(true, false);
      rig.handR.matrixWorld.decompose(gun.position, gun.quaternion, gun.scale);
      gun.position.copy(GRIP_POS).multiplyScalar(handSize).applyMatrix4(rig.handR.matrixWorld);
      gun.quaternion.multiply(GRIP_ROT);
      gun.scale.multiplyScalar(GUN_SCALE);
      return true;
    },
    setThrowTime(clipTime) {
      if (actions.throw) actions.throw.time = clipTime;
    },
    reverse(speed) {
      if (!current) return;
      current.paused = false;
      current.enabled = true;
      current.timeScale = -Math.abs(speed);
    },
    clipSeconds(anim) {
      return actions[anim]?.getClip().duration ?? 0;
    },
    update(dt) {
      if (disposed || !mixer) return;
      mixer.update(dt);
      cower = THREE.MathUtils.damp(cower, cowerWant, 6, dt);
      aimW = THREE.MathUtils.damp(aimW, aimWant, 8, dt);
      look = THREE.MathUtils.damp(look, lookWant, 7, dt);
      applyLook();
      applyCower();
      applyAim();
    },
    dispose() {
      disposed = true;
      mixer?.stopAllAction();
      mixer = null;
      for (const m of boundMeshes) reg.unbind(m);
      root.removeFromParent();
    },
  };
}
