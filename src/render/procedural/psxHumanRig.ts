import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { pairWithOriginal } from '../glbWorld';

export type PsxClipName = 'sprint' | 'jog' | 'idle';

export interface PsxHumanHandle {
  root: THREE.Group;
  setAnim: (anim: PsxClipName, speedScale?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

interface UalLibrary {
  sourceScene: THREE.Object3D;
  sourceSkinned: THREE.SkinnedMesh;
  sourceWorldQuats: Map<string, THREE.Quaternion>;
  clips: Record<PsxClipName, THREE.AnimationClip | null>;
}

interface CharacterTemplate {
  template: THREE.Group;
  clips: Partial<Record<PsxClipName, THREE.AnimationClip>>;
  stdMat: THREE.MeshStandardMaterial;
  tex: THREE.Texture | null;
}

const TARGET_HEIGHT = 1.72;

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

function normalizeMixamoKey(name: string): string {
  return name.replace(/^mixamorig\d*[:_]?/i, '').toLowerCase();
}

function findFirstSkinnedMesh(root: THREE.Object3D): THREE.SkinnedMesh | null {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((obj) => {
    if (!found && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found = obj as THREE.SkinnedMesh;
    }
  });
  return found;
}

let ualPromise: Promise<UalLibrary | null> | null = null;
const templatePromises = new Map<string, Promise<CharacterTemplate | null>>();

function loadUalLibrary(): Promise<UalLibrary | null> {
  if (ualPromise) return ualPromise;
  const loader = new GLTFLoader();
  ualPromise = new Promise((resolve) => {
    loader.load(
      '/models/mission0/chars/UAL1_Standard.glb',
      (gltf) => {
        const skinned = findFirstSkinnedMesh(gltf.scene);
        if (!skinned) {
          resolve(null);
          return;
        }
        const findClip = (re: RegExp) => gltf.animations.find((c) => re.test(c.name)) ?? null;
        const tPose = findClip(/^A_TPose$/i) ?? findClip(/TPose/i);
        if (tPose) {
          const mx = new THREE.AnimationMixer(gltf.scene);
          mx.clipAction(tPose).play();
          mx.setTime(0);
          mx.stopAllAction();
          mx.uncacheRoot(gltf.scene);
        } else {
          skinned.skeleton.pose();
        }
        gltf.scene.updateMatrixWorld(true);

        const sourceWorldQuats = new Map<string, THREE.Quaternion>();
        for (const bone of skinned.skeleton.bones) {
          const q = new THREE.Quaternion();
          bone.getWorldQuaternion(q);
          sourceWorldQuats.set(bone.name, q);
        }

        resolve({
          sourceScene: gltf.scene,
          sourceSkinned: skinned,
          sourceWorldQuats,
          clips: {
            sprint: findClip(/^Sprint_Loop$/i) ?? findClip(/Sprint/i),
            jog: findClip(/^Jog_Fwd_Loop$/i) ?? findClip(/Jog|Walk_Loop/i),
            idle: findClip(/^Idle_Loop$/i) ?? findClip(/Idle/i),
          },
        });
      },
      undefined,
      () => resolve(null),
    );
  });
  return ualPromise;
}

function retargetUalClips(fbx: THREE.Object3D, ual: UalLibrary): Partial<Record<PsxClipName, THREE.AnimationClip>> {
  const targetSkinned = findFirstSkinnedMesh(fbx);
  if (!targetSkinned) return {};

  targetSkinned.skeleton.pose();
  fbx.updateMatrixWorld(true);

  const names: Record<string, string> = {};
  const localOffsets: Record<string, THREE.Matrix4> = {};
  const qTgt = new THREE.Quaternion();

  for (const bone of targetSkinned.skeleton.bones) {
    const key = normalizeMixamoKey(bone.name);
    const srcName = MIXAMO_TO_UAL[key];
    if (!srcName) continue;
    const qSrc = ual.sourceWorldQuats.get(srcName);
    if (!qSrc) continue;
    names[bone.name] = srcName;
    bone.getWorldQuaternion(qTgt);
    const offsetQ = qSrc.clone().invert().multiply(qTgt);
    localOffsets[bone.name] = new THREE.Matrix4().makeRotationFromQuaternion(offsetQ);
  }

  const out: Partial<Record<PsxClipName, THREE.AnimationClip>> = {};
  for (const key of ['sprint', 'jog', 'idle'] as const) {
    const clip = ual.clips[key];
    if (!clip) continue;
    try {
      const retargetOpts = {
        names,
        localOffsets,
        useTargetMatrix: true,
        preserveBoneMatrix: false,
        preserveBonePositions: true,
        hip: '__none__',
        fps: 30,
      } as SkeletonUtils.RetargetOptions;
      const retargeted = SkeletonUtils.retargetClip(targetSkinned, ual.sourceSkinned, clip, retargetOpts);
      // Convert SkeletonUtils '.bones[Name].prop' tracks into direct bone-node tracks so AnimationMixer works on Group roots
      for (const track of retargeted.tracks) {
        const m = track.name.match(/^\.bones\[([^\]]+)\]\.(.+)$/);
        if (m) track.name = `${m[1]}.${m[2]}`;
      }
      out[key] = retargeted;
    } catch {
      /* leave missing clip empty so caller falls back safely */
    }
  }
  targetSkinned.skeleton.pose();
  fbx.updateMatrixWorld(true);
  return out;
}

function loadCharacterTemplate(fbxFile: string, texFile: string): Promise<CharacterTemplate | null> {
  const cacheKey = `${fbxFile}|${texFile}`;
  const existing = templatePromises.get(cacheKey);
  if (existing) return existing;

  const fbxLoader = new FBXLoader();
  const texLoader = new THREE.TextureLoader();

  const p = Promise.all([
    loadUalLibrary(),
    new Promise<THREE.Group | null>((res) => {
      fbxLoader.load(`/models/mission0/chars/${fbxFile}`, (fbx) => res(fbx), undefined, () => res(null));
    }),
    new Promise<THREE.Texture | null>((res) => {
      texLoader.load(
        `/models/mission0/chars/${texFile}`,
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

    const clips = ual ? retargetUalClips(fbx, ual) : {};
    const stdMat = new THREE.MeshStandardMaterial({
      map: tex ?? undefined,
      color: tex ? 0xffffff : 0xc8c0b8,
      roughness: 0.72,
      metalness: 0.04,
    });

    // Measure height in rest pose / idle frame so scale & feet grounding are accurate
    if (clips.idle) {
      const probeMx = new THREE.AnimationMixer(fbx);
      probeMx.clipAction(clips.idle).play();
      probeMx.setTime(0.05);
      probeMx.stopAllAction();
      probeMx.uncacheRoot(fbx);
    }
    fbx.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(fbx, true);
    const size = box.getSize(new THREE.Vector3());
    const scale = TARGET_HEIGHT / Math.max(0.01, size.y);
    const center = box.getCenter(new THREE.Vector3());

    fbx.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    fbx.scale.setScalar(scale);

    const template = new THREE.Group();
    template.add(fbx);

    return { template, clips, stdMat, tex };
  });

  templatePromises.set(cacheKey, p);
  return p;
}

/**
 * Loads a rigged Characters_psx FBX model with its PSX pixel texture and binds retargeted
 * UAL1_Standard.glb skeletal animations (Sprint_Loop, Jog_Fwd_Loop, Idle_Loop).
 */
export function spawnPsxHuman(
  fbxFile: string,
  texFile: string,
  reg: MaterialRegistry,
  dualPair: DualMaterialPair,
  initialAnim: PsxClipName = 'sprint',
  phaseOffset = 0,
): PsxHumanHandle {
  const root = new THREE.Group();
  const boundMeshes: THREE.Mesh[] = [];
  let disposed = false;
  let mixer: THREE.AnimationMixer | null = null;
  let actions: Partial<Record<PsxClipName, THREE.AnimationAction>> = {};
  let currentAnim: PsxClipName = initialAnim;
  let currentSpeedScale = 1;
  let fallbackClip = false;

  const applyClip = (anim: PsxClipName, speedScale = 1) => {
    currentAnim = anim;
    currentSpeedScale = speedScale;
    if (!mixer) return;
    const nextAction = actions[anim] ?? actions.jog ?? actions.sprint ?? actions.idle;
    if (!nextAction) return;
    for (const [k, act] of Object.entries(actions) as [PsxClipName, THREE.AnimationAction][]) {
      if (act === nextAction) continue;
      if (k !== anim && act.isRunning()) act.fadeOut(0.18);
    }
    nextAction.enabled = true;
    nextAction.timeScale = speedScale;
    if (!nextAction.isRunning()) {
      nextAction.reset().fadeIn(0.18).play();
    }
  };

  void loadCharacterTemplate(fbxFile, texFile).then((tpl) => {
    if (disposed || !tpl) return;
    const instance = SkeletonUtils.clone(tpl.template) as THREE.Group;
    instance.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      reg.bind(m, pairWithOriginal(dualPair, tpl.stdMat, 0.28));
      boundMeshes.push(m);
    });
    root.add(instance);

    mixer = new THREE.AnimationMixer(instance);
    actions = {};
    for (const [k, clip] of Object.entries(tpl.clips) as [PsxClipName, THREE.AnimationClip][]) {
      actions[k] = mixer.clipAction(clip);
    }
    fallbackClip = Object.keys(actions).length === 0;
    applyClip(currentAnim, currentSpeedScale);
    if (phaseOffset > 0 && mixer) mixer.update(phaseOffset);
  });

  let runTime = phaseOffset;
  return {
    root,
    setAnim(anim, speedScale = 1) {
      applyClip(anim, speedScale);
    },
    update(dt) {
      if (disposed) return;
      if (mixer) mixer.update(dt);
      // Slight ground-contact run bounce if speedScale > 0 and clips fell back
      if (fallbackClip && currentAnim !== 'idle') {
        runTime += dt * 9 * currentSpeedScale;
        root.position.y = Math.abs(Math.sin(runTime)) * 0.06;
      }
    },
    dispose() {
      disposed = true;
      if (mixer) {
        mixer.stopAllAction();
        mixer = null;
      }
      for (const m of boundMeshes) reg.unbind(m);
      root.removeFromParent();
    },
  };
}
