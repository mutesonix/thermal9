import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { heatPair, splitShards } from './heavyInfected';
import type { DebrisField, ShardShape } from './fx/debris';
import { cutBody, tearApart, type Gib, type Tear } from './fx/gore';
import { Ragdoll } from './fx/ragdoll';
import type { FallenBodies } from './fallen';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Cell, SiteMask } from './siteMask';
import { WAVE_CONFIG } from '../config/balance';
import type { EnemyEntity } from '../game/types';
import type { Alley } from '../game/nav';
import { footpathSurface, roadSurface } from './procedural/cityKit';
import { fobModelPair, loadFobModels } from './fob/fobModels';
import { canvasDetail } from './procedural/fobTextures';
import { instanceStreetPieces, type StreetKit, type StreetPlacement } from './procedural/streetKit';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';

// ============================================================================
// GLB WORLD ASSETS (MODELING GUIDE §4 Option B)
// Drop-in files live in /public/models/src/*.glb. Every loader fails soft:
// a missing file keeps the procedural build, so the game never breaks.
//   zombies.glb  -> skinned walking infected (SHAM / RUN)
//   city.glb     -> street layout under/around the 130 m corridor
//   vehicles.glb -> abandoned traffic jam + live evacuation traffic
//   forest.glb   -> tree lines & undergrowth beyond the flanks
// ============================================================================

const MODEL_BASE = '/models/src/';

/**
 * Shared ground occupancy for this map. Order of stamping: kill-zone/FOB (here) -> city
 * roads & sidewalks (loadCityLayout) -> buildings (loadBuildings) -> vegetation reads it.
 */
export const site = new SiteMask();
{
  const hw = WAVE_CONFIG.CORRIDOR_HALF_W;
  site.markBox(-(hw + 11), hw + 11, -175, 24, Cell.Verge); // shoulders / sidewalks strip: no buildings
  site.markBox(-(hw + 0.5), hw + 0.5, -175, 24, Cell.Path); // zombie lanes
  site.markBox(-(hw + 12), hw + 12, -3, 22, Cell.Path); // FOB yard
}
/**
 * Round 28: the side alleys between the flank buildings that the horde pours out of. Scans the site
 * mask (buildings stamped) per flank for z runs where the strip from the kerb out to ~55 m has no
 * building at all, and keeps those lanes clear of trees (marked Path) so nothing grows across them.
 */
export function findAlleys(): Alley[] {
  const hw = WAVE_CONFIG.CORRIDOR_HALF_W;
  const out: Alley[] = [];
  for (const side of [-1, 1] as const) {
    let runStart: number | null = null;
    const flush = (zEnd: number) => {
      if (runStart === null) return;
      const len = zEnd - runStart;
      if (len >= 3.5) {
        // a wide open block becomes several lanes, ~14 m apart
        const lanes = Math.max(1, Math.floor(len / 14));
        for (let k = 0; k < lanes; k++) {
          const zc = runStart! + (len * (k + 0.5)) / lanes;
          const halfW = Math.min(3.2, len / lanes / 2 - 0.6);
          if (halfW < 1.2) continue;
          out.push({ side, z: zc, halfW, outerX: hw + 42 });
        }
      }
    };
    for (let z = -128; z <= -28; z += 1) {
      let open = true;
      for (let d = hw + 1.5; d <= hw + 42 && open; d += 1) if (site.get(side * d, z + 0.5) === Cell.Building) open = false;
      if (open && runStart === null) runStart = z;
      else if (!open && runStart !== null) {
        flush(z);
        runStart = null;
      }
    }
    if (runStart !== null) flush(-27);
  }
  for (const a of out) site.markBox(a.side * (hw + 1), a.side * (hw + 46), a.z - a.halfW, a.z + a.halfW, Cell.Path);
  return out;
}

// GLBs are shipped meshopt-compressed with WebP textures (scripts/compress-models.ps1); originals in /models_original
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** the shared meshopt-aware GLTF loader, for models outside /models/src (e.g. /models/mission0) */
export const glbLoader = loader;

/**
 * Does the file start like a model (binary glTF / FBX)? A server may answer an unknown path with index.html (200), which
 * would crash the loaders. Never decide by content-type: the Windows app (Tauri) sends every .glb and .fbx as text/html.
 */
const MODEL_MAGIC = ['glTF', 'Kaydara'];
const isModelFile = (head: Uint8Array) => MODEL_MAGIC.some((m) => [...m].every((c, i) => head[i] === c.charCodeAt(0)));

export async function loadOptionalGlb(file: string): Promise<GLTF | null> {
  const url = MODEL_BASE + file;
  try {
    const res = await fetch(url);
    const data = res.ok ? await res.arrayBuffer() : null;
    if (!data || !isModelFile(new Uint8Array(data, 0, Math.min(16, data.byteLength)))) {
      console.info(`[GLB] ${file} not found, keeping procedural fallback`);
      return null;
    }
    const gltf = await loader.parseAsync(data, THREE.LoaderUtils.extractUrlBase(url));
    console.info(`[GLB] loaded ${file}`);
    return gltf;
  } catch (err) {
    console.warn(`[GLB] failed to load ${file}, keeping procedural fallback`, err);
    return null;
  }
}

/** Pair a thermal shader with the asset's own textured material so NVG mode shows real surface detail. */
const detailCache = new Map<THREE.ShaderMaterial, Map<THREE.Material, THREE.ShaderMaterial>>();

/**
 * Pair a thermal shader with the asset's own textured material so NVG mode shows real surface detail.
 * With detailAmp > 0 the thermal shader also reads the asset's colour texture, so WHOT/BHOT show the
 * model's real surface (road wear, lane paint, clothing, body panels) instead of a flat temperature.
 */
export function pairWithOriginal(thermalPair: DualMaterialPair, original: THREE.Material, detailAmp = 0): DualMaterialPair {
  const std = original as THREE.MeshStandardMaterial;
  const nvg = std.isMeshStandardMaterial ? std : new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.85 });
  nvg.envMapIntensity = 0.35;
  // Blended leaves/cards → alpha test: no sorting or stacked overdraw in NVG (the sensor is 640x512 anyway)
  if (nvg.transparent && nvg.map && nvg.opacity >= 0.99) {
    nvg.transparent = false;
    nvg.alphaTest = 0.45;
    nvg.depthWrite = true;
  }
  // Oblique drone view: anisotropic filtering keeps road / facade textures sharp at grazing angles
  for (const t of [std.map, std.normalMap, std.roughnessMap]) if (t) t.anisotropy = 4;

  let thermal = thermalPair.thermal;
  if (detailAmp > 0 && std.map) {
    let perBase = detailCache.get(thermalPair.thermal);
    if (!perBase) detailCache.set(thermalPair.thermal, (perBase = new Map()));
    let cached = perBase.get(original);
    if (!cached) {
      cached = thermalPair.thermal.clone();
      // clone() deep-copies every uniform. Share the base material's uniform objects instead (except the
      // per-texture detail ones), otherwise the clone never sees the shared fog/rain haze (THERMAL_HAZE),
      // the sun direction or temperature changes: that is why some GLB models showed straight through fog.
      for (const key of Object.keys(cached.uniforms)) {
        if (key.startsWith('uDetail')) continue;
        cached.uniforms[key] = thermalPair.thermal.uniforms[key];
      }
      cached.uniforms.uDetailMap.value = std.map;
      cached.uniforms.uDetailAmp.value = detailAmp;
      perBase.set(original, cached);
    }
    thermal = cached;
  }
  return { thermal, nvg, setTemperature: thermalPair.setTemperature };
}

function firstMaterial(m: THREE.Mesh): THREE.Material {
  return Array.isArray(m.material) ? m.material[0] : m.material;
}

/** Wrap an object so its world transform (incl. parent FBX axis/scale nodes) is baked into a clean root, then normalise. */
function bakeToRoot(src: THREE.Object3D, clone: (o: THREE.Object3D) => THREE.Object3D = (o) => o.clone(true)) {
  src.updateWorldMatrix(true, true);
  const copy = clone(src);
  const frame = new THREE.Group();
  src.matrixWorld.decompose(frame.position, frame.quaternion, frame.scale);
  frame.add(copy);
  copy.position.set(0, 0, 0);
  copy.quaternion.identity();
  copy.scale.set(1, 1, 1);
  const root = new THREE.Group();
  root.add(frame);
  return { root, frame, copy };
}

const aimA = new THREE.Vector3();
const aimB = new THREE.Vector3();
const aimC = new THREE.Vector3();
const aimS = new THREE.Vector3();
const aimUp = new THREE.Vector3(0, 1, 0);
const aimP = new THREE.Quaternion();
const aimQ = new THREE.Quaternion();

// ----------------------------------------------------------------------------
// 1. SKINNED ZOMBIE HORDE
// ----------------------------------------------------------------------------
interface ZombieVariant {
  template: THREE.Group;
  clip: THREE.AnimationClip | null;
  material: string;
  /** cut at the joints, for the ones a blast tears apart */
  gibs: Gib[];
}

interface ZombieInstance {
  root: THREE.Group;
  body: THREE.Group;
  mixer: THREE.AnimationMixer;
  lastX: number;
  lastZ: number;
  yaw: number;
  /** pool this body goes back to */
  pool: string;
  gear: { item: GearItem; mesh: THREE.Mesh }[];
  arm?: { upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D };
  /** cold infected: how far this body has warmed up on the thermal camera (0 = the road's temperature, 1 = like the rest) */
  heat?: number;
  heatStep?: number;
  variant: ZombieVariant;
  /** walking speed over the ground (m/s), carried into the fall */
  vx: number;
  vz: number;
}

const GLB_ZOMBIE_TYPES = new Set(['SHAM', 'RUN']);
const ZOMBIE_HEIGHT = 1.78;
/** the same bodies stand up straight at about this height (they are normalised in a hunched walking pose) */
const ZOMBIE_UPRIGHT = 1.95;

/** something worn on a scanned body: a part from infected/parts.glb, hung on a bone */
interface GearItem {
  part: string;
  bone: RegExp;
  /** anchor in the bind pose: from this joint, metres left (+x) / up / forward */
  at: [number, number, number];
  scale?: number | [number, number, number];
  /** carried upright in front of the body instead of hanging on the bone */
  held?: boolean;
  /** falls off (or shatters, when the part has shards) when its bearer dies */
  drops?: boolean;
}
interface SpecialLook {
  /** material of the body to use, one of zombies.glb's four */
  body: RegExp;
  scale: number;
  runner?: boolean;
  gear: GearItem[];
  /** left arm holds the shield */
  shield?: boolean;
}
const RIOT_GEAR: GearItem[] = [
  { part: 'helmet', bone: /^Head_?\d*$/, at: [0, 0.075, 0.015], drops: true },
  { part: 'vest', bone: /^Spine1/, at: [0, 0.13, 0.0], scale: [1, 0.92, 1.02] },
  { part: 'shield', bone: /^Spine2/, at: [0, 0, 0], held: true, drops: true },
];
/** special infected drawn with a scanned body and worn parts (round: large infected redesign) */
const SPECIAL_LOOKS: Record<string, SpecialLook> = {
  RIOT: { body: /body_M/i, scale: 1.1, gear: RIOT_GEAR, shield: true },
  RRUN: { body: /body_M/i, scale: 1.0, runner: true, gear: RIOT_GEAR, shield: true },
  BOMB: { body: /yaku/i, scale: 1.16, gear: [{ part: 'belly', bone: /^Spine_?\d*$/, at: [0, 0.02, 0.1], scale: [1.26, 1.14, 1.24] }] },
  BROOD: { body: /prisoner/i, scale: 1.18, gear: [{ part: 'womb', bone: /^Spine_?\d*$/, at: [0, 0.01, 0.13], scale: 1.2 }] },
  SPIT: { body: /clown/i, scale: 1.06, gear: [{ part: 'sacs', bone: /^Spine2/, at: [0, 0.16, -0.02], scale: 1.1 }] },
  SPAWN: { body: /prisoner/i, scale: 0.62, runner: true, gear: [] },
};
/** specials are drawn as real bodies before the crowd's own budget is spent */
const SPECIAL_CAP = 70;
/** thermal look of a cold infected, from unseen to as warm as any other */
const COLD_TEMPS = [0.17, 0.28, 0.4, 0.5, 0.6];
/** a body cools down on the road in this many small steps */
const CORPSE_STEPS = 12;
const CORPSE_LIFE = 34;

export class GlbZombieHorde {
  public group = new THREE.Group();
  public ready = false;
  private variants: ZombieVariant[] = [];
  private active = new Map<number, ZombieInstance>();
  private free: Record<string, ZombieInstance[]> = {};
  private parts = new Map<string, { mesh: THREE.Mesh; pair: DualMaterialPair; shards: ShardShape[]; shardPair: DualMaterialPair | null }>();
  private reg: MaterialRegistry;
  private fleshPair: DualMaterialPair;
  private coldPairs: DualMaterialPair[];
  private corpsePairs: DualMaterialPair[];
  private handled = new Set<number>();

  constructor(reg: MaterialRegistry) {
    this.reg = reg;
    this.group.name = 'GlbZombieHorde';
    // Infected run cooler than living operators (MODELING_GUIDE 3.3: temp 0.5)
    this.fleshPair = reg.createDualMaterial({ temp: 0.6, nvgColor: 0x4a4f46, noiseScale: 3.2, noiseAmp: 0.08, solar: 0.02 });
    this.coldPairs = COLD_TEMPS.map((temp, i) => reg.createDualMaterial({ temp, nvgColor: 0x4a4f46, noiseScale: 3.2, noiseAmp: 0.02 + i * 0.015, solar: 0.02 }));
    this.corpsePairs = Array.from({ length: CORPSE_STEPS + 1 }, (_, i) => reg.createDualMaterial({ temp: 0.27 + (0.33 * i) / CORPSE_STEPS, nvgColor: 0x4a4f46, noiseScale: 3.2, noiseAmp: 0.08, solar: 0.02 }));
  }

  /** warm a cold body up a step at a time once it has been seen */
  private warm(inst: ZombieInstance, seen: boolean, dt: number) {
    inst.heat = seen ? Math.min(1, (inst.heat ?? 0) + dt / 0.7) : 0;
    const step = Math.round(inst.heat * (COLD_TEMPS.length - 1));
    if (step === inst.heatStep) return;
    inst.heatStep = step;
    inst.body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.reg.rebind(m, pairWithOriginal(this.coldPairs[step], m.userData.original as THREE.Material, 0.06 + step * 0.08));
    });
  }

  public async load() {
    const gltf = await loadOptionalGlb('zombies.glb');
    if (!gltf) return;
    const clip = gltf.animations[0] ?? null;
    gltf.scene.updateMatrixWorld(true);

    // Each "Zombie Walk*" node is one complete character (own skeleton + skin)
    const roots: THREE.Object3D[] = [];
    gltf.scene.traverse((o) => {
      if (/^Zombie_?Walk/i.test(o.name) && !/Skeleton/i.test(o.name) && o.parent && !/^Zombie_?Walk/i.test(o.parent.name)) {
        let hasSkin = false;
        o.traverse((c) => {
          if ((c as THREE.SkinnedMesh).isSkinnedMesh) hasSkin = true;
        });
        if (hasSkin) roots.push(o);
      }
    });

    for (const charRoot of roots) {
      const names = new Set<string>();
      charRoot.traverse((o) => names.add(o.name));
      const tracks = clip
        ? clip.tracks.filter((t) => names.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName))
        : [];
      const variantClip = tracks.length ? new THREE.AnimationClip(`walk_${charRoot.name}`, clip!.duration, tracks) : null;

      const { root, frame, copy } = bakeToRoot(charRoot, (o) => SkeletonUtils.clone(o));
      // Swap materials for thermal/NVG pairs (pairs are re-bound per clone later)
      copy.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.frustumCulled = false;
        }
      });

      // Normalise: feet on ground, centred, ~1.78 m tall. Pose a frame first so bbox uses the animated skeleton.
      if (variantClip) {
        const mixer = new THREE.AnimationMixer(copy);
        mixer.clipAction(variantClip).play();
        mixer.update(0.01);
      }
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root, true);
      const size = box.getSize(new THREE.Vector3());
      const s = ZOMBIE_HEIGHT / Math.max(0.01, size.y);
      const centre = box.getCenter(new THREE.Vector3());
      frame.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z));
      const scaled = new THREE.Group();
      scaled.scale.setScalar(s);
      scaled.add(root);
      const template = new THREE.Group();
      template.add(scaled);
      let material = '';
      template.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isSkinnedMesh && !/glass|hair/i.test(firstMaterial(m).name)) material = firstMaterial(m).name;
      });
      this.variants.push({ template, clip: variantClip, material, gibs: cutBody(template) });
    }

    const partsGlb = await loadOptionalGlb('infected/parts.glb');
    partsGlb?.scene.updateMatrixWorld(true);
    partsGlb?.scene.children.forEach((g) => {
      const mesh = g.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
      if (!mesh || /_shards$/.test(g.name)) return;
      const broken = partsGlb.scene.getObjectByName(`${g.name}_shards`)?.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      this.parts.set(g.name, {
        mesh: new THREE.Mesh(geometry),
        pair: heatPair(this.reg, firstMaterial(mesh)),
        shards: broken ? splitShards(broken).filter(Boolean) : [], // a tiny shard can be lost to decimation
        shardPair: broken ? heatPair(this.reg, firstMaterial(broken)) : null,
      });
    });

    this.ready = this.variants.length > 0;
    console.info(`[GLB] zombie variants: ${this.variants.length}`);
  }

  private acquire(id: number, special?: string): ZombieInstance {
    const look = special ? SPECIAL_LOOKS[special] : undefined;
    const vIdx = look ? Math.max(0, this.variants.findIndex((v) => look.body.test(v.material))) : id % this.variants.length;
    const variant = this.variants[vIdx];
    // cold ones share the ordinary bodies but not their heat, so they keep a pool of their own
    const key = special ? (look ? special : `${special}${vIdx}`) : String(vIdx);
    let inst = this.free[key]?.pop();
    if (!inst) {
      const body = SkeletonUtils.clone(variant.template) as THREE.Group;
      const root = new THREE.Group();
      root.add(body);
      // Clones share the template's original textured materials -> reuse them for NVG
      body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.frustumCulled = false;
          m.castShadow = true;
          m.userData.original = firstMaterial(m);
          this.reg.bind(m, pairWithOriginal(this.fleshPair, firstMaterial(m), 0.38));
        }
      });
      const mixer = new THREE.AnimationMixer(body);
      if (variant.clip) {
        const action = mixer.clipAction(variant.clip);
        action.play();
      }
      inst = { root, body, mixer, lastX: 0, lastZ: 0, yaw: 0, pool: key, gear: [], variant, vx: 0, vz: 0 };
      if (look) this.dress(inst, look);
      this.group.add(root);
    }
    // De-sync the walk cycle per zombie
    inst.mixer.setTime(((id * 0.618) % 1) * 3);
    inst.root.visible = true;
    inst.vx = inst.vz = 0;
    for (const g of inst.gear) g.mesh.visible = true;
    return inst;
  }

  /** hang the worn parts on the body's bones, measured in its bind pose (each scan has its own proportions) */
  private dress(inst: ZombieInstance, look: SpecialLook) {
    let skin: THREE.SkinnedMesh | undefined;
    inst.body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && (!skin || m.skeleton.bones.length > skin.skeleton.bones.length)) skin = m;
    });
    if (!skin) return;
    const { bones, boneInverses } = skin.skeleton;
    const find = (re: RegExp) => bones.findIndex((b) => re.test(b.name));
    const bind = (i: number) => boneInverses[i].clone().invert();
    const joint = (re: RegExp) => new THREE.Vector3().setFromMatrixPosition(bind(find(re)));
    const up = joint(/^HeadTop/).sub(joint(/^Hips/)).normalize();
    const left = joint(/^LeftArm/).sub(joint(/^RightArm/));
    left.addScaledVector(up, -left.dot(up)).normalize();
    const front = new THREE.Vector3().crossVectors(left, up);
    const metre = joint(/^HeadTop/).sub(joint(/^LeftToe_?End/)).dot(up) / ZOMBIE_UPRIGHT;
    const axes = new THREE.Matrix4().makeBasis(left, up, front);
    for (const item of look.gear) {
      const part = this.parts.get(item.part);
      const i = find(item.bone);
      if (!part || i < 0) continue;
      const mesh = part.mesh.clone();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (item.held) {
        this.reg.bind(mesh, part.pair);
        inst.root.add(mesh);
        inst.gear.push({ item, mesh });
        continue;
      }
      const s = new THREE.Vector3(1, 1, 1);
      if (Array.isArray(item.scale)) s.set(...item.scale);
      else s.setScalar(item.scale ?? 1);
      const place = new THREE.Matrix4().compose(
        joint(item.bone).add(new THREE.Vector3(...item.at).multiplyScalar(metre).applyMatrix4(axes)),
        new THREE.Quaternion().setFromRotationMatrix(axes),
        s.multiplyScalar(metre)
      );
      place.premultiply(boneInverses[i]).decompose(mesh.position, mesh.quaternion, mesh.scale);
      this.reg.bind(mesh, part.pair);
      bones[i].add(mesh);
      inst.gear.push({ item, mesh });
    }
    if (look.shield) inst.arm = { upper: bones[find(/^LeftArm/)], fore: bones[find(/^LeftForeArm/)], hand: bones[find(/^LeftHand_?\d*$/)] };
  }

  /** swing one bone so that its child lies along `d` (creature axes), over the walk clip */
  private point(bone: THREE.Object3D, child: THREE.Object3D, yaw: number, x: number, y: number, z: number) {
    bone.updateWorldMatrix(true, false);
    const from = aimA.copy(child.position).applyMatrix4(bone.matrixWorld).sub(aimB.setFromMatrixPosition(bone.matrixWorld)).normalize();
    const to = aimB.set(x, y, z).normalize().applyAxisAngle(aimUp, yaw);
    bone.parent!.matrixWorld.decompose(aimC, aimP, aimS);
    aimQ.setFromUnitVectors(from, to);
    // world turn, brought into the parent's axes
    bone.quaternion.premultiply(aimP.clone().invert().multiply(aimQ).multiply(aimP));
  }

  private relook(inst: ZombieInstance, base: DualMaterialPair, detail: number) {
    inst.body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.userData.original) this.reg.rebind(m, pairWithOriginal(base, m.userData.original as THREE.Material, detail));
    });
  }

  /** one of them died: it falls where it stood, or `tear` throws the pieces. False when it is not drawn here */
  public die(id: number | undefined, dx: number, dz: number, blow: number, lift: number, fallen: FallenBodies, tear?: Omit<Tear, 'look'>): boolean {
    const inst = id === undefined ? undefined : this.active.get(id);
    if (!inst) return false;
    inst.root.updateMatrixWorld(true);
    if (tear && inst.variant.gibs.length) {
      const looks = new Map<string, THREE.Material>();
      inst.body.traverse((o) => {
        if (o.userData.original) looks.set(o.name, o.userData.original as THREE.Material);
      });
      tearApart(inst.body, inst.variant.gibs, {
        ...tear,
        look: (mesh) => {
          const original = looks.get(mesh);
          return original && pairWithOriginal(this.fleshPair, original, 0.38);
        },
      });
      this.active.delete(id!);
      this.release(inst);
      return true;
    }
    const doll = Ragdoll.from(inst.body);
    if (!doll) return false;
    this.active.delete(id!);
    doll.push(inst.vx, inst.vz, dx, dz, blow, lift);
    let step = -1;
    const cold = inst.pool.startsWith('COLD');
    fallen.add(
      {
        root: inst.root,
        doll,
        size: inst.root.scale.x,
        life: CORPSE_LIFE,
        cool: (heat) => {
          const s = Math.round(heat * CORPSE_STEPS);
          if (s === step || (cold && s > CORPSE_STEPS / 2)) return;
          step = s;
          this.relook(inst, this.corpsePairs[s], 0.2 + 0.18 * heat);
        },
        release: () => {
          if (!cold) this.relook(inst, this.fleshPair, 0.38);
          inst.heatStep = undefined;
          this.release(inst);
        },
      },
      dx,
      dz
    );
    return true;
  }

  /** a bearer died: its shield shatters and its helmet rolls away */
  public dropGear(id: number | undefined, dx: number, dz: number, field: DebrisField) {
    const inst = id === undefined ? undefined : this.active.get(id);
    if (!inst) return;
    inst.root.updateMatrixWorld(true);
    for (const { item, mesh } of inst.gear) {
      const part = this.parts.get(item.part);
      if (!item.drops || !part?.shardPair) continue;
      mesh.visible = false;
      const k = 0.7 + Math.random() * 0.8;
      const base = new THREE.Vector3(dx * 1.6 * k + (Math.random() - 0.5), 1.2 + Math.random() * 1.4, dz * 1.6 * k + (Math.random() - 0.5));
      const at = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
      for (const s of part.shards) {
        const m = new THREE.Mesh(s.geometry);
        m.userData.pair = part.shardPair;
        const vel = s.centre.clone().applyMatrix4(mesh.matrixWorld).sub(at).multiplyScalar(3.2).add(base);
        const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(13);
        field.add(s, m, mesh.matrixWorld, vel, spin);
      }
    }
  }

  /** Build the pool of bodies up front: cloning a skinned character mid-wave costs a frame */
  public fillPool(count: number, specials = 0) {
    if (!this.ready) return;
    const made: ZombieInstance[] = [];
    for (let i = 0; i < count; i++) made.push(this.acquire(i));
    for (const type of Object.keys(SPECIAL_LOOKS)) for (let i = 0; i < specials; i++) made.push(this.acquire(i, type));
    for (const inst of made) this.release(inst);
  }

  private release(inst: ZombieInstance) {
    inst.root.visible = false;
    (this.free[inst.pool] ??= []).push(inst);
  }

  /** Draws the special infected and up to `cap` ordinary ones as skinned GLBs; returns their ids so the instanced horde skips them. */
  public sync(enemies: readonly EnemyEntity[], dt: number, cap: number): Set<number> {
    this.handled.clear();
    if (!this.ready) return this.handled;

    let crowd = 0;
    let special = 0;
    for (const e of enemies) {
      const look = this.parts.size ? SPECIAL_LOOKS[e.type] : undefined;
      const cold = e.type === 'COLD';
      if (e.isBoss || e.isMiniBoss || (!look && !cold && !GLB_ZOMBIE_TYPES.has(e.type))) continue;
      if (look || cold ? special >= SPECIAL_CAP : crowd >= cap) continue;
      if (look || cold) special++;
      else crowd++;
      this.handled.add(e.id);
      let inst = this.active.get(e.id);
      if (!inst) {
        inst = this.acquire(e.id, look || cold ? e.type : undefined);
        inst.heat = 0;
        inst.lastX = e.x;
        inst.lastZ = e.z - 0.1;
        this.active.set(e.id, inst);
      }

      // Face the direction of travel (smoothed), default +Z toward the FOB
      const dx = e.x - inst.lastX;
      const dz = e.z - inst.lastZ;
      if (e.faceYaw !== undefined || dx * dx + dz * dz > 1e-5) {
        // round 28: the engine's heading (crowd shoving would otherwise twist them sideways)
        const targetYaw = e.faceYaw ?? Math.atan2(dx, dz);
        let diff = targetYaw - inst.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        inst.yaw += diff * Math.min(1, dt * 6);
      }
      if (dt > 0 && Math.hypot(dx, dz) < 1) {
        const k = Math.min(1, dt * 8);
        inst.vx += (dx / dt - inst.vx) * k;
        inst.vz += (dz / dt - inst.vz) * k;
      }
      inst.lastX = e.x;
      inst.lastZ = e.z;

      if (cold) this.warm(inst, !!e.revealed, dt);

      const isRunner = look ? !!look.runner : e.type === 'RUN';
      const seed = (e.id * 1664525 + 1013904223) % 1000;
      const scale = (look ? look.scale : isRunner ? 0.95 : 1.0) * (0.93 + (seed % 15) * 0.01);
      inst.root.position.set(e.x, 0, e.z);
      inst.root.rotation.set(0, inst.yaw, 0);
      inst.root.scale.setScalar(scale);
      // Runners lunge forward; hits stagger the torso back
      // Runners sprint hunched forward; the lean follows the turn a little so arcs read as momentum
      const turnLean = THREE.MathUtils.clamp((e.vx ?? 0) * 0.08, -0.12, 0.12);
      inst.body.rotation.set((isRunner ? 0.42 : 0.05) - e.hitFlinch * 1.4, 0, isRunner ? -turnLean : 0);

      // Cadence locked to ground speed (clip strides ~1.25 m/s at rate 1) so feet don't skate
      const atBarricade = e.attacking ?? e.z >= -3.6;
      const rate = atBarricade ? 0.55 : THREE.MathUtils.clamp((e.speedNow ?? e.baseSpeed) / 1.25, 0.6, 3.4);
      inst.mixer.update(dt * rate);
      if (inst.arm) {
        // shield in front, knocked back by hits; upper arm forward, forearm across the chest to the grip
        const g = inst.gear.find((q) => q.item.held);
        const sway = Math.sin(e.stridePhase);
        g?.mesh.position.set(0.08 + sway * 0.03, 0.86 + Math.abs(sway) * 0.03, (isRunner ? 0.92 : 0.68) - e.hitFlinch * 0.6);
        g?.mesh.rotation.set((isRunner ? 0.2 : -0.04) - e.hitFlinch * 0.8, 0.16 + sway * 0.06, sway * 0.04);
        this.point(inst.arm.upper, inst.arm.fore, inst.yaw, 0.2, -0.6, 0.75);
        this.point(inst.arm.fore, inst.arm.hand, inst.yaw, -0.25, -0.15, 0.95);
      }
      for (const g of inst.gear) {
        if (g.item.part === 'belly' || g.item.part === 'sacs') {
          // gas building up under the skin
          const p = 1 + Math.sin(e.stridePhase * (g.item.part === 'belly' ? 1.6 : 1.1)) * 0.035;
          const b = (g.mesh.userData.base ??= g.mesh.scale.clone()) as THREE.Vector3;
          g.mesh.scale.copy(b).multiplyScalar(p);
        }
      }
    }

    for (const [id, inst] of this.active) {
      if (!this.handled.has(id)) {
        this.active.delete(id);
        this.release(inst);
      }
    }
    return this.handled;
  }
}

// ----------------------------------------------------------------------------
// Shared thermal palettes for static GLB scenery
// ----------------------------------------------------------------------------
function makeWorldPairs(reg: MaterialRegistry) {
  return {
    asphalt: reg.createDualMaterial({ temp: 0.33, nvgColor: 0x232724, noiseScale: 0.22, noiseAmp: 0.05, solar: 0.06, side: THREE.DoubleSide }),
    sidewalk: reg.createDualMaterial({ temp: 0.27, nvgColor: 0x454a45, noiseScale: 0.4, noiseAmp: 0.04, side: THREE.DoubleSide }),
    paint: reg.createDualMaterial({ temp: 0.25, nvgColor: 0x6b706a, side: THREE.DoubleSide }),
    grass: reg.createDualMaterial({ temp: 0.235, nvgColor: 0x1e2b1d, noiseScale: 0.08, noiseAmp: 0.09, solar: 0.04, side: THREE.DoubleSide }),
    wear: reg.createDualMaterial({ temp: 0.31, nvgColor: 0x1d211e, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  };
}

// ----------------------------------------------------------------------------
// 2. CITY STREET LAYOUT
// ----------------------------------------------------------------------------
export interface CityPlacement {
  /** World position of the layout's chosen anchor (road centre) */
  x: number;
  z: number;
  rotY: number;
  /** Layout-local anchor (metres, after centring) that lands under the corridor */
  anchorX: number;
  anchorZ: number;
}

/**
 * The street layout is ~444 x 594 m with ~17 m of hills. It is flattened to the game's ground plane and
 * rotated so its long straight avenue (≈27 m wide, same as the kill-zone) runs under the 130 m corridor,
 * with the FOB sitting on the avenue's southern cross street and side streets branching off both flanks.
 * Anchor = point on that avenue's centreline (layout-local, after centring) that lands at (x, z).
 */
export const CITY_PLACEMENT: CityPlacement = { x: 0, z: 8, rotY: -0.1378, anchorX: -25.6, anchorZ: 71 };

/** Stacked just under the corridor asphalt (y = 0) and above the fallback grass terrain (y = -0.18). */
const CITY_LAYER_Y: [RegExp, number][] = [
  [/GRASS/, -0.13],
  [/ROAD_(GENERIC|NEW|WORNED)|ASPHALT/, -0.105],
  [/WEAR/, -0.1],
  [/BIKE/, -0.095],
  [/CROSSING|MARKING/, -0.09],
  [/SIDEWALK/, -0.075],
];

/** turn every triangle of a flattened sheet to face up, so its normals and one-sided materials agree */
function faceUp(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    const up = (pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a)) - (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a));
    if (up < 0) [idx[i + 1], idx[i + 2]] = [c, b];
  }
  geo.setIndex(idx);
}

export async function loadCityLayout(scene: THREE.Scene, reg: MaterialRegistry): Promise<THREE.Group | null> {
  const gltf = await loadOptionalGlb('city.glb');
  if (!gltf) return null;
  const pairs = makeWorldPairs(reg);
  gltf.scene.updateMatrixWorld(true);

  // Bake every mesh into world space and flatten it onto its layer height
  const flat = new THREE.Group();
  gltf.scene.traverse((o) => {
    const src = o as THREE.Mesh;
    if (!src.isMesh) return;
    const n = src.name.toUpperCase();
    const layerY = CITY_LAYER_Y.find(([re]) => re.test(n))?.[1] ?? -0.105;
    const geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, layerY);
    faceUp(geo);
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const pair = n.includes('GRASS')
      ? pairs.grass
      : n.includes('WEAR')
      ? pairs.wear
      : n.includes('MARKING') || n.includes('CROSSING') || n.includes('BIKE')
      ? pairs.paint
      : n.includes('SIDEWALK')
      ? pairs.sidewalk
      : pairs.asphalt;
    const m = new THREE.Mesh(geo, pair.thermal);
    m.name = src.name;
    m.receiveShadow = true;
    // Flattened normals point down or up depending on winding; render both faces
    const original = firstMaterial(src);
    original.side = THREE.DoubleSide;
    // the same asphalt and paving as Mission 0 and the side ops; paint, grass and wear keep their own
    reg.bind(m, pair === pairs.asphalt ? roadSurface(reg, original) : pair === pairs.sidewalk ? footpathSurface(reg, original) : pairWithOriginal(pair, original, 0.4));
    flat.add(m);
  });

  const box = new THREE.Box3().setFromObject(flat);
  const centre = box.getCenter(new THREE.Vector3());
  flat.position.set(-centre.x - CITY_PLACEMENT.anchorX, 0, -centre.z - CITY_PLACEMENT.anchorZ);

  const city = new THREE.Group();
  city.name = 'GlbCityLayout';
  city.add(flat);
  city.position.set(CITY_PLACEMENT.x, 0, CITY_PLACEMENT.z);
  city.rotation.y = CITY_PLACEMENT.rotY;
  scene.add(city);

  // Keep the kill-zone clean asphalt: cut sidewalk / grass / bike-lane triangles that fall inside the corridor
  city.updateMatrixWorld(true);
  const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  flat.children.forEach((child) => {
    const m = child as THREE.Mesh;
    if (!/SIDEWALK|GRASS|BIKE/i.test(m.name)) return;
    const geo = m.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const idx = geo.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    const keep: number[] = [];
    for (let i = 0; i < triCount; i++) {
      const ia = idx ? idx.getX(i * 3) : i * 3;
      const ib = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const ic = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(m.matrixWorld);
      const cx = (a.x + b.x + c.x) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      const inside = Math.abs(cx) < halfW - 0.3 && cz < 1 && cz > -160;
      if (!inside) keep.push(ia, ib, ic);
    }
    geo.setIndex(keep);
  });

  // Every road / sidewalk / crossing of the street layout is a pathway nothing may be built on
  flat.children.forEach((child) => {
    const m = child as THREE.Mesh;
    if (!/GRASS/i.test(m.name)) site.markMesh(m, Cell.Path);
  });

  const size = box.getSize(new THREE.Vector3());
  console.info(`[GLB] city layout ${size.x.toFixed(0)} x ${size.z.toFixed(0)} m (flattened)`);
  return city;
}

// ----------------------------------------------------------------------------
// 3. VEHICLES: abandoned jam + live evacuation traffic
// ----------------------------------------------------------------------------
const VEHICLE_KEYS: { key: RegExp; id: string }[] = [
  { key: /ambulance/i, id: 'ambulance' },
  { key: /citybus/i, id: 'citybus' },
  { key: /schoolbus|BodyBus/i, id: 'schoolbus' },
  { key: /cubara/i, id: 'cubara' },
  { key: /garbage/i, id: 'garbage' },
  { key: /liga/i, id: 'liga' },
  { key: /police/i, id: 'police' },
  { key: /post_?van/i, id: 'postvan' },
  { key: /servicetruck|RdServ/i, id: 'service' },
  { key: /lexus|SedanBody/i, id: 'sedan' },
  { key: /terra/i, id: 'terra' },
];

interface VehicleTemplate {
  id: string;
  group: THREE.Group; // normalised: ground y=0, centred, long axis along Z
  length: number;
  width: number;
}

const KIT_WRECKS: Record<string, string> = {
  sedan: '2010_toyota_prius.glb',
  garbage: '2006_isuzu_elf.glb',
  police: '2016_toyota_crown_police.glb',
  service: '2005_toyota_hiace.glb',
  liga: '2005_nissan_march.glb',
  cubara: '2017_toyota_rav4.glb',
  ambulance: 'toyota_hiace_ambulance.glb',
  terra: '2022_toyota_esquire.glb',
  postvan: '2015_mazda2.glb',
  citybus: 'toyota_aeroace.glb',
  schoolbus: 'toyota_aeroace.glb',
};

export class GlbVehicles {
  public group = new THREE.Group();
  public ready = false;
  private templates: VehicleTemplate[] = [];
  private spots: StreetPlacement[] = [];
  private reg: MaterialRegistry;

  constructor(reg: MaterialRegistry) {
    this.reg = reg;
    this.group.name = 'GlbVehicles';
  }

  public async load() {
    const gltf = await loadOptionalGlb('vehicles.glb');
    if (!gltf) return;
    gltf.scene.updateMatrixWorld(true);

    const buckets = new Map<string, THREE.Mesh[]>();
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const hit = VEHICLE_KEYS.find((k) => k.key.test(m.name) || k.key.test(m.parent?.name ?? ''));
      if (!hit) return;
      if (!buckets.has(hit.id)) buckets.set(hit.id, []);
      buckets.get(hit.id)!.push(m);
    });

    for (const [id, meshes] of buckets) {
      const g = new THREE.Group();
      for (const src of meshes) {
        const m = new THREE.Mesh(src.geometry, src.material);
        m.name = src.name;
        src.matrixWorld.decompose(m.position, m.quaternion, m.scale);
        g.add(m);
      }
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      const inner = new THREE.Group();
      inner.add(g);
      g.position.set(-centre.x, -box.min.y, -centre.z);
      // Long axis along Z
      if (size.x > size.z) inner.rotation.y = Math.PI / 2;
      const outer = new THREE.Group();
      outer.add(inner);
      this.templates.push({ id, group: outer, length: Math.max(size.x, size.z), width: Math.min(size.x, size.z) });
    }
    this.ready = this.templates.length > 0;
    console.info(
      `[GLB] vehicles: ${this.templates.map((t) => `${t.id}(${t.length.toFixed(1)}m)`).join(', ')}`
    );
  }

  private instantiate(t: VehicleTemplate, burned: boolean, pairs: ReturnType<GlbVehicles['makePairs']>) {
    const obj = t.group.clone(true);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const n = m.name;
      const pair = /optics/i.test(n) ? pairs.glass : /^Graphic/i.test(n) ? pairs.tyre : burned ? pairs.bodyBurned : pairs.bodyCold;
      let original = firstMaterial(m);
      if (burned) {
        // Burned-out shell: blackened copy of the paint for NVG, very cold in thermal (MODELING_GUIDE 3.4: 0.18)
        const key = original.uuid;
        let black = pairs.burnedNvg.get(key);
        if (!black) {
          black = (original as THREE.MeshStandardMaterial).clone();
          black.color = new THREE.Color(0x2a2724);
          black.roughness = 1;
          pairs.burnedNvg.set(key, black);
        }
        original = black;
      } else if (t.id === 'ambulance' && !/optics/i.test(n)) {
        // round 21 (Tawan): the white ambulance livery glowed far brighter than everything around it;
        // dirty it down so it sits in the scene (NVG / CCTV albedo and FLIR paint detail)
        const key = 'amb' + original.uuid;
        let dim = pairs.burnedNvg.get(key);
        if (!dim) {
          dim = (original as THREE.MeshStandardMaterial).clone();
          dim.color = new THREE.Color(0x6d6a64);
          dim.roughness = 1;
          dim.metalness = 0.1;
          pairs.burnedNvg.set(key, dim);
        }
        original = dim;
      }
      const amp = burned ? 0.16 : t.id === 'ambulance' ? 0.1 : 0.34;
      this.reg.bind(m, pairWithOriginal(pair, original, amp));
    });
    return obj;
  }

  /** a vehicle stands within `r` metres of the point */
  public near(x: number, z: number, r: number) {
    return this.spots.some((p) => Math.hypot(p.x - x, p.z - z) < Math.max(p.piece.size.x, p.piece.size.z) / 2 + r);
  }

  /** the Mission 0 model that stands in for one of the old wrecks */
  private fromKit(kit: StreetKit, id: string, x: number, z: number, yaw: number, burned: boolean): StreetPlacement {
    const file = KIT_WRECKS[id];
    const piece = kit.byFile.get(file) ?? kit.vehicles.car[0] ?? [...kit.byFile.values()][0];
    return { piece, x, z, yaw, tiltZ: burned ? 0.04 : 0, y: burned ? -0.05 : 0, temp: burned ? 0.17 : 0.27, nvg: burned ? 0x1c1a18 : 0x454a4d };
  }

  private makePairs() {
    const r = this.reg;
    return {
      bodyCold: r.createDualMaterial({ temp: 0.2, nvgColor: 0x2a302c, metalness: 0.5, noiseAmp: 0.04 }),
      bodyBurned: r.createDualMaterial({ temp: 0.15, nvgColor: 0x1a1a18, noiseAmp: 0.07, noiseScale: 1.4 }),
      glass: r.createDualMaterial({ temp: 0.17, nvgColor: 0x111713, metalness: 0.85 }),
      tyre: r.createDualMaterial({ temp: 0.24, nvgColor: 0x151816 }),
      burnedNvg: new Map<string, THREE.MeshStandardMaterial>(),
    };
  }

  /**
   * Post-apocalyptic scenery only: every vehicle is abandoned, crashed or burned out. Nothing drives.
   * Positions: the old procedural wreck spots inside the kill-zone (cover the infected stumble past),
   * a pile-up on the shoulders, and a jam across the side streets.
   */
  public populate(scene: THREE.Scene, kit: StreetKit | null = null, alleys: readonly Alley[] = []) {
    if (!this.ready && !kit) return;
    const pairs = this.makePairs();
    const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
    const byId = (id: string) => this.templates.find((t) => t.id === id) ?? this.templates[0];
    // [model, x, z, yaw, burned]
    const wrecks: [string, number, number, number, boolean][] = [
      // Inside the kill-zone (replaces the procedural sedans / military trucks)
      ['sedan', -10.4, -22, 0.32, false],
      ['garbage', 10.6, -42, -0.45, true], // smoking wreck (smoke plume is emitted at this spot)
      ['police', -10.8, -74, -0.22, false],
      ['service', 10.5, -104, 0.38, false],
      ['liga', -6.5, -128, 1.35, true],
      ['cubara', 4.2, -90, 2.7, false],
      // Pile-up on the shoulders
      ['ambulance', -(halfW + 3.4), -34, 0.12, false],
      ['terra', halfW + 3.0, -58, -0.25, true],
      ['postvan', -(halfW + 3.2), -88, 3.0, false],
      ['citybus', halfW + 4.2, -122, 0.08, false],
      ['sedan', halfW + 3.3, -16, 2.6, true],
      ['schoolbus', -(halfW + 4.4), -140, -0.1, true],
      // Jam on the side streets / rear of the FOB
      ['police', -(halfW + 12), 2, 1.45, false],
      ['liga', -(halfW + 18), 4.5, 1.7, false],
      ['terra', halfW + 13, -6, -1.4, false],
      ['cubara', halfW + 20, -3, -1.65, true],
      ['garbage', -(halfW + 15), -84, 1.5, false],
      ['service', halfW + 16, -96, -1.6, true],
    ];
    if (kit) {
      // Mission 0's cars (Tawan, 2026-12-22), in the same places, plus more of the jam along both shoulders
      const list: StreetPlacement[] = wrecks.map(([id, x, z, yaw, burned]) => this.fromKit(kit, id, x, z, yaw, burned));
      let s = 90210;
      const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
      const extra = ['sedan', 'cubara', 'service', 'liga', 'terra', 'postvan', 'police'];
      let n = 0;
      for (const side of [-1, 1])
        for (let z = -9 - rnd() * 8; z > -138; z -= 8 + rnd() * 9) {
          const x = side * (halfW + 4.2 + rnd() * 2.4);
          if (alleys.some((a) => a.side === side && Math.abs(z - a.z) < a.halfW + 4)) continue;
          if (list.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue;
          list.push(this.fromKit(kit, extra[n++ % extra.length], x, z, (rnd() - 0.5) * 0.5 + (rnd() < 0.5 ? Math.PI : 0), rnd() < 0.2));
        }
      this.spots = list;
      const base = new Map<string, DualMaterialPair>();
      const pairOf = (temp: number, nvg: number) => {
        const key = `${temp}|${nvg}`;
        if (!base.has(key)) base.set(key, this.reg.createDualMaterial({ temp, nvgColor: nvg, noiseScale: 0.4, noiseAmp: 0.04, solar: 0.04 }));
        return base.get(key)!;
      };
      for (const m of instanceStreetPieces(this.reg, list, pairOf)) this.group.add(m);
      this.ready = true;
      scene.add(this.group);
      return;
    }
    for (const [id, x, z, yaw, burned] of wrecks) {
      const obj = this.instantiate(byId(id), burned, pairs);
      obj.position.set(x, 0, z);
      obj.rotation.y = yaw;
      // Crashed cars sit a little nose-down / tilted
      obj.rotation.z = burned ? 0.025 : 0;
      this.group.add(obj);
    }
    scene.add(this.group);
  }
}

// ----------------------------------------------------------------------------
// 4. FOREST PACK (instanced scatter beyond the flanks)
// ----------------------------------------------------------------------------
interface PropPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  rel: THREE.Matrix4;
}
interface PropTemplate {
  name: string;
  parts: PropPart[];
  height: number;
  footprint: number;
  sizeX: number;
  sizeZ: number;
}

/**
 * Split a pack into individual props (children of the first node that has several children).
 * Each prop is re-based so its footprint centre sits at the origin and its lowest point at y = 0.
 */
function extractPropTemplates(root: THREE.Object3D): PropTemplate[] {
  root.updateMatrixWorld(true);
  let holder: THREE.Object3D = root;
  while (holder.children.length === 1 && !(holder.children[0] as THREE.Mesh).isMesh) holder = holder.children[0];

  const templates: PropTemplate[] = [];
  const rebase = new THREE.Matrix4();
  for (const prop of holder.children) {
    const parts: PropPart[] = [];
    const box = new THREE.Box3().setFromObject(prop);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    rebase.makeTranslation(-centre.x, -box.min.y, -centre.z);
    prop.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
      parts.push({ geometry: m.geometry, material: firstMaterial(m), rel: rebase.clone().multiply(m.matrixWorld) });
    });
    if (parts.length) {
      templates.push({ name: prop.name, parts, height: size.y, footprint: Math.max(size.x, size.z), sizeX: size.x, sizeZ: size.z });
    }
  }
  return templates;
}

/** One InstancedMesh per (prop part) across all placements of that prop. */
function buildInstanced(
  placements: Map<PropTemplate, THREE.Matrix4[]>,
  thermalFor: (mat: THREE.Material, t: PropTemplate) => DualMaterialPair,
  reg: MaterialRegistry,
  name: string
) {
  const group = new THREE.Group();
  group.name = name;
  const pairCache = new Map<string, DualMaterialPair>();
  const tmp = new THREE.Matrix4();
  for (const [t, mats] of placements) {
    if (!mats.length) continue;
    for (const part of t.parts) {
      const key = part.material.uuid + '|' + t.name;
      let pair = pairCache.get(key);
      if (!pair) pairCache.set(key, (pair = thermalFor(part.material, t)));
      const im = new THREE.InstancedMesh(part.geometry, pair.thermal, mats.length);
      mats.forEach((pm, i) => im.setMatrixAt(i, tmp.multiplyMatrices(pm, part.rel)));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      // Leaf cards: cast dappled shadows through the alpha cut-out, not solid quads
      const std = part.material as THREE.MeshStandardMaterial;
      if (std.alphaTest > 0 && std.map) {
        im.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: std.map,
          alphaTest: std.alphaTest,
        });
      }
      im.computeBoundingSphere();
      reg.bind(im, pair);
      group.add(im);
    }
  }
  return group;
}

function placeMatrix(x: number, z: number, yaw: number, scale: number, tiltX = 0, tiltZ = 0, y = 0) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(scale, scale, scale));
}

export async function loadForest(scene: THREE.Scene, reg: MaterialRegistry): Promise<THREE.Group | null> {
  const gltf = await loadOptionalGlb('forest.glb');
  if (!gltf) return null;
  const templates = extractPropTemplates(gltf.scene);
  if (!templates.length) return null;

  const heights = templates.map((t) => t.height).sort((a, b) => a - b);
  const tallest = heights[heights.length - 1];
  const tall = templates.filter((t) => t.height > tallest * 0.45);
  const small = templates.filter((t) => t.height <= tallest * 0.45);
  const medianTall = tall.map((t) => t.height).sort((a, b) => a - b)[Math.floor(tall.length / 2)] || tallest;
  // Metre-authored packs keep their size; cm/dm packs are rescaled so the median tree is ~11 m
  const unit = medianTall >= 5 && medianTall <= 30 ? 1 : 11 / medianTall;

  const foliage = reg.createDualMaterial({ temp: 0.16, nvgColor: 0x1b2b1c, noiseScale: 0.4, noiseAmp: 0.06 });
  const bark = reg.createDualMaterial({ temp: 0.19, nvgColor: 0x2b2923 });
  const rock = reg.createDualMaterial({ temp: 0.22, nvgColor: 0x3a3d38, noiseScale: 0.6, noiseAmp: 0.05 });
  const thermalFor = (mat: THREE.Material): DualMaterialPair => {
    const std = mat as THREE.MeshStandardMaterial;
    const n = (mat.name || '').toLowerCase();
    const cut = std.alphaTest > 0 || std.transparent;
    if (cut && std.map) {
      const p = reg.createDualMaterial({ temp: 0.16, nvgColor: 0x1b2b1c, alphaMap: std.map, alphaCutoff: 0.45, side: THREE.DoubleSide, noiseAmp: 0.06 });
      return pairWithOriginal(p, mat, 0.22);
    }
    if (/rock|stone|cliff|boulder/.test(n)) return pairWithOriginal(rock, mat, 0.3);
    if (/bark|trunk|wood|log|stump|branch/.test(n)) return pairWithOriginal(bark, mat, 0.25);
    return pairWithOriginal(foliage, mat, 0.22);
  };

  // Scatter: deterministic placements beyond the sidewalks / shoulders (overgrown city outskirts)
  const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
  const innerEdge = halfW + 13;
  let s = 1337;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const placements = new Map<PropTemplate, THREE.Matrix4[]>();
  // Never on roads, sidewalks or inside buildings (site mask is complete once city + buildings ran)
  const inBuilding = (x: number, z: number) =>
    !site.isPlantable(x, z) || !site.isPlantable(x + 2, z) || !site.isPlantable(x - 2, z) || !site.isPlantable(x, z + 2) || !site.isPlantable(x, z - 2);
  const place = (pool: PropTemplate[], count: number, minX: number, maxX: number, scaleJit: number) => {
    if (!pool.length) return;
    for (let i = 0; i < count; i++) {
      const t = pool[Math.floor(rnd() * pool.length)];
      const side = rnd() < 0.5 ? -1 : 1;
      const x = side * (minX + rnd() * (maxX - minX));
      const z = 20 - rnd() * 185;
      if (inBuilding(x, z)) continue;
      const sc = unit * (1 - scaleJit / 2 + rnd() * scaleJit);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, -0.05, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2),
        new THREE.Vector3(sc, sc, sc)
      );
      if (!placements.has(t)) placements.set(t, []);
      placements.get(t)!.push(m);
    }
  };
  place(tall, 170, innerEdge + 3, innerEdge + 70, 0.35);
  place(small, 170, innerEdge - 2, innerEdge + 60, 0.45);
  // Overgrowth breaking through the shoulders right next to the kill-zone
  place(small, 34, halfW + 4, halfW + 9, 0.3);

  const forest = buildInstanced(placements, (mat) => thermalFor(mat), reg, 'GlbForest');
  scene.add(forest);
  console.info(`[GLB] forest: ${templates.length} prop types (${tall.length} tall), unit x${unit.toFixed(3)}`);
  return forest;
}

// ----------------------------------------------------------------------------
// 5. STREET PROPS (barriers, cones, barrels, bins, signs, litter)
// ----------------------------------------------------------------------------
const PROCEDURAL_FLANKS = true;

export async function loadStreetProps(scene: THREE.Scene, reg: MaterialRegistry): Promise<THREE.Group | null> {
  const gltf = await loadOptionalGlb('street_props.glb');
  if (!gltf) return null;
  const templates = extractPropTemplates(gltf.scene);
  if (!templates.length) return null;
  const T = (name: string) => templates.find((t) => t.name.toLowerCase() === name.toLowerCase());
  console.info(`[GLB] street props: ${templates.map((t) => `${t.name}(${t.height.toFixed(1)}m)`).join(', ')}`);

  const concrete = reg.createDualMaterial({ temp: 0.27, nvgColor: 0x454a45, noiseScale: 0.5, noiseAmp: 0.04 });
  const metal = reg.createDualMaterial({ temp: 0.21, nvgColor: 0x2a302c, metalness: 0.6 });
  const plastic = reg.createDualMaterial({ temp: 0.25, nvgColor: 0x3a3a36 });
  const rot = reg.createDualMaterial({ temp: 0.34, nvgColor: 0x2b2a24, noiseAmp: 0.06 }); // rotting rubbish runs warm
  const thermalFor = (mat: THREE.Material, t: PropTemplate) => {
    const n = (t.name + ' ' + mat.name).toLowerCase();
    if (/concrete/.test(n)) return pairWithOriginal(concrete, mat, 0.32);
    if (/trash|bin|cardboard|cube/.test(n)) return pairWithOriginal(rot, mat, 0.3);
    if (/cone|red_barrier|bottle|cup|shard/.test(n)) return pairWithOriginal(plastic, mat, 0.3);
    return pairWithOriginal(metal, mat, 0.3);
  };

  const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
  let s = 4242;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const placements = new Map<PropTemplate, THREE.Matrix4[]>();
  // Pack is authored ~2.2x real size (cone 1.6 m, barrel 2.0 m, sign 6 m) -> real-world scale
  const PROP_UNIT = 0.45;
  const unitScale = new THREE.Matrix4().makeScale(PROP_UNIT, PROP_UNIT, PROP_UNIT);
  const put = (t: PropTemplate | undefined, m: THREE.Matrix4) => {
    if (!t) return;
    if (!placements.has(t)) placements.set(t, []);
    placements.get(t)!.push(m.multiply(unitScale));
  };

  // 1. Concrete barriers lining both flanks of the kill-zone (replace the procedural jersey blocks).
  //    Post-apocalyptic: some knocked askew, some missing, a few shoved out of line.
  // (Flank barrier lines now come from the procedural fortification kit; keep this for maps without one)
  const barrier = PROCEDURAL_FLANKS ? undefined : T('concrete_barrier');
  if (barrier) {
    const len = Math.max(barrier.sizeX, barrier.sizeZ) * PROP_UNIT;
    const alongZ = barrier.sizeX > barrier.sizeZ ? Math.PI / 2 : 0; // rotate long axis onto Z
    for (const side of [-1, 1]) {
      for (let z = -142; z <= 2; z += len + 0.25) {
        const r = rnd();
        if (r < 0.1) continue; // gap
        const shove = r > 0.9 ? 0.6 + rnd() * 0.8 : 0;
        const yaw = alongZ + (rnd() - 0.5) * (r > 0.85 ? 0.7 : 0.08);
        put(barrier, placeMatrix(side * (halfW + 0.55 + shove), z, yaw, 1));
      }
    }
  }

  // 2. Abandoned checkpoint across the far end + side-street roadblocks
  const metalBarriers = ['metal_barrier1', 'metal_barrier_damaged1', 'metal_barrier2', 'metal_barrier_damaged2'].map(T);
  for (let x = -halfW + 2; x < halfW - 1; x += 4.2) {
    const t = metalBarriers[Math.floor(rnd() * metalBarriers.length)];
    put(t, placeMatrix(x, -146 + (rnd() - 0.5) * 2, (rnd() - 0.5) * 0.5, 1, 0, rnd() < 0.25 ? 1.45 : 0));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      put(T('red_barrier'), placeMatrix(side * (halfW + 6 + i * 2.8), -86 + (rnd() - 0.5) * 3, Math.PI / 2 + (rnd() - 0.5) * 0.6, 1));
    }
  }

  // 3. Litter & debris on the asphalt and shoulders (low items only inside the lanes)
  const lowJunk = ['trashbag', 'trashbag2', 'Cardboard_Box', 'Cube001', 'Bottle', 'Bottle2', 'cup1', 'cup2', 'shard', 'shard2', 'shard3', 'shard4'].map(T);
  for (let i = 0; i < 140; i++) {
    const t = lowJunk[Math.floor(rnd() * lowJunk.length)];
    const x = (rnd() * 2 - 1) * (halfW - 1);
    put(t, placeMatrix(x, -140 * rnd() - 4, rnd() * Math.PI * 2, 0.9 + rnd() * 0.3));
  }
  const sideJunk = ['Barrel', 'Bin', 'Cone', 'trashbag', 'trashbag2', 'Cardboard_Box', 'Hydrant', 'pole_1', 'pole_2'].map(T);
  for (let i = 0; i < 110; i++) {
    const t = sideJunk[Math.floor(rnd() * sideJunk.length)];
    const side = rnd() < 0.5 ? -1 : 1;
    const knocked = rnd() < 0.3 && /cone|barrel|bin|pole/i.test(t?.name ?? '');
    put(t, placeMatrix(side * (halfW + 1.6 + rnd() * 9), 14 - rnd() * 160, rnd() * Math.PI * 2, 1, knocked ? Math.PI / 2 : 0, 0, knocked ? 0.35 : 0));
  }

  // 4. Street signs on the sidewalks, several bent over
  const signs = ['warning', 'give_way', 'stop', 'no_waiting'].map(T);
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? -1 : 1;
    const lean = rnd() < 0.45 ? (rnd() - 0.5) * 0.9 : 0;
    put(signs[i % signs.length], placeMatrix(side * (halfW + 2.6 + rnd() * 1.5), 6 - i * 11 - rnd() * 4, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1, lean, 0));
  }

  const group = buildInstanced(placements, thermalFor, reg, 'GlbStreetProps');
  scene.add(group);
  return group;
}

// ----------------------------------------------------------------------------
// 6. CITY BUILDINGS — the FBX street block is split into its individual buildings
//    (its ground slab and card trees are dropped), then each building is placed on
//    its own lot along both sides of the avenue, facing the road.
// ----------------------------------------------------------------------------
/**
 * FBX authoring units -> metres. Sized against the game's references (1.8 m soldier, 4.6 m Humvee,
 * 27 m avenue): the long slab block (248 raw) becomes ~22 m / 7 storeys, ~32 m long.
 */
const BUILDING_UNIT = 0.09;

let buildingsPresent: Promise<boolean> | null = null;
function hasBuildings() {
  buildingsPresent ??= (async () => {
    const res = await fetch(MODEL_BASE + 'buildings/buildings.fbx');
    if (!res.ok) return false;
    return isModelFile(new Uint8Array(await (await res.blob()).slice(0, 16).arrayBuffer()));
  })().catch(() => false);
  return buildingsPresent;
}

interface BuildingTemplate {
  name: string;
  parts: { geometry: THREE.BufferGeometry; material: THREE.MeshPhongMaterial }[];
  sizeX: number;
  sizeZ: number;
  height: number;
}

export async function loadBuildings(scene: THREE.Scene, reg: MaterialRegistry): Promise<THREE.Group | null> {
  const base = MODEL_BASE + 'buildings/';
  if (!(await hasBuildings())) return null;
  const manager = new THREE.LoadingManager();
  // The FBX points at the author's own disk (C:\Users\...\*.fbm\x.jpg); serve our copies instead
  manager.setURLModifier((url) => {
    if (!/\.(jpe?g|png|tga)$/i.test(url)) return url;
    const file = decodeURIComponent(url).split(/[\\/]/).pop()!.replace(/\.jpg$/i, '.jpeg');
    return base + 'textures/' + file;
  });
  const fbx = await new FBXLoader(manager).loadAsync(base + 'buildings.fbx');
  fbx.updateMatrixWorld(true);

  // 1. Split: every "Cube*" mesh is one building. Planes are the ground slab / card trees -> dropped.
  const templates: BuildingTemplate[] = [];
  const seen = new Map<string, BuildingTemplate>();
  fbx.traverse((o) => {
    const src = o as THREE.Mesh;
    if (!src.isMesh || !/^Cube/i.test(src.name)) return;
    const geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const c = bb.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -bb.min.y, -c.z);
    geo.scale(BUILDING_UNIT, BUILDING_UNIT, BUILDING_UNIT);
    geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new THREE.Vector3());
    // Identical duplicates (same vertex count + footprint) collapse to one template
    const key = `${geo.attributes.position.count}:${Math.round(size.x)}:${Math.round(size.z)}`;
    if (seen.has(key)) return;
    const mats = (Array.isArray(src.material) ? src.material : [src.material]) as THREE.MeshPhongMaterial[];
    // 2. One part per material group so each facade texture drives its own thermal detail
    const parts: BuildingTemplate['parts'] = [];
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index ? geo.index.count : geo.attributes.position.count, materialIndex: 0 }];
    const byMat = new Map<number, { start: number; count: number }[]>();
    for (const g of groups) {
      const mi = g.materialIndex ?? 0;
      if (!byMat.has(mi)) byMat.set(mi, []);
      byMat.get(mi)!.push({ start: g.start, count: g.count });
    }
    const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
    const pos = nonIndexed.attributes.position as THREE.BufferAttribute;
    for (const [mi, ranges] of byMat) {
      const sub = new THREE.BufferGeometry();
      for (const name of Object.keys(nonIndexed.attributes)) {
        const attr = nonIndexed.attributes[name] as THREE.BufferAttribute;
        const total = ranges.reduce((s, r) => s + r.count, 0);
        const arr = new (attr.array.constructor as Float32ArrayConstructor)(total * attr.itemSize);
        let o2 = 0;
        for (const r of ranges) {
          arr.set(attr.array.subarray(r.start * attr.itemSize, (r.start + r.count) * attr.itemSize), o2);
          o2 += r.count * attr.itemSize;
        }
        sub.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize));
      }
      void pos;
      sub.computeBoundingSphere();
      parts.push({ geometry: sub, material: mats[mi] ?? mats[0] });
    }
    const t: BuildingTemplate = { name: src.name, parts, sizeX: size.x, sizeZ: size.z, height: size.y };
    seen.set(key, t);
    templates.push(t);
  });
  if (!templates.length) return null;
  console.info(
    `[GLB] buildings split: ${templates.map((t) => `${t.name} ${t.sizeX.toFixed(0)}x${t.sizeZ.toFixed(0)}x${t.height.toFixed(0)}m`).join(', ')}`
  );

  // 3. Thermal / NVG materials per facade texture
  const wall = reg.createDualMaterial({ temp: 0.25, nvgColor: 0x3d403b, noiseScale: 0.5, noiseAmp: 0.03, side: THREE.DoubleSide });
  // roofs well below the walls, with stains wider than the facade texture's repeat
  wall.thermal.uniforms.uTopCool.value = 0.1;
  wall.thermal.uniforms.uDetailBreak.value = 0.7;
  const pairCache = new Map<THREE.Material, DualMaterialPair>();
  const pairFor = (src: THREE.MeshPhongMaterial) => {
    let p = pairCache.get(src);
    if (!p) {
      if (src.map) src.map.anisotropy = 8;
      const std = new THREE.MeshStandardMaterial({ map: src.map ?? null, color: 0xb0b0b0, roughness: 0.92, side: THREE.DoubleSide });
      p = pairWithOriginal(wall, std, 0.42);
      pairCache.set(src, p);
    }
    return p;
  };

  // 4. Street fill. Walk each flank from the FOB outward; at each step try to put a building as
  //    close to the road as the site mask allows (never on a road / sidewalk / crossing / verge),
  //    long side parallel to the road, front facing it. Some frontage is left as overgrown lots.
  let s = 777;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const out = new THREE.Group();
  out.name = 'GlbBuildings';
  const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
  const MARGIN = 1.5; // clearance kept around every footprint (alleys, pavement)
  let placed = 0;

  const makeBuilding = (t: BuildingTemplate, alongZ: boolean) => {
    const holder = new THREE.Group();
    for (const part of t.parts) {
      const pair = pairFor(part.material);
      const m = new THREE.Mesh(part.geometry, pair.thermal);
      m.castShadow = true;
      m.receiveShadow = true;
      // Turn the long side to run along the road (Z)
      if (alongZ && t.sizeX > t.sizeZ) m.rotation.y = Math.PI / 2;
      reg.bind(m, pair);
      holder.add(m);
    }
    return holder;
  };

  for (const side of [-1, 1]) {
    let z = 14;
    while (z > -175) {
      if (rnd() < 0.18) {
        z -= 10 + rnd() * 8; // overgrown lot
        continue;
      }
      const t = templates[Math.floor(rnd() * templates.length)];
      const along = Math.max(t.sizeX, t.sizeZ);
      const depth = Math.min(t.sizeX, t.sizeZ);
      const cz = z - along / 2;
      // slide outward from the verge until the footprint (plus margin) is clear of every path
      let ok = false;
      let cx = 0;
      for (let inner = halfW + 11.5; inner < halfW + 40; inner += 1) {
        cx = side * (inner + depth / 2);
        if (site.rectFree(cx, cz, depth / 2 + MARGIN, along / 2 + MARGIN, 0)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        z -= 4; // a side street or crossing is here; step past it
        continue;
      }
      const b = makeBuilding(t, true);
      b.position.set(cx, 0, cz);
      // front faces the road: the model's "front" is local -Z after the turn; mirror per side
      b.rotation.y = side > 0 ? Math.PI : 0;
      out.add(b);
      site.markRect(cx, cz, depth / 2, along / 2, 0, Cell.Building);
      placed++;

      // Second row behind it when the block allows (denser city skyline)
      const t2 = templates[Math.floor(rnd() * templates.length)];
      const along2 = Math.max(t2.sizeX, t2.sizeZ);
      const depth2 = Math.min(t2.sizeX, t2.sizeZ);
      const cx2 = cx + side * (depth / 2 + 6 + depth2 / 2);
      const cz2 = cz + (rnd() - 0.5) * 6;
      if (rnd() < 0.7 && site.rectFree(cx2, cz2, depth2 / 2 + MARGIN, along2 / 2 + MARGIN, 0)) {
        const b2 = makeBuilding(t2, true);
        b2.position.set(cx2, 0, cz2);
        b2.rotation.y = side > 0 ? Math.PI : 0;
        out.add(b2);
        site.markRect(cx2, cz2, depth2 / 2, along2 / 2, 0, Cell.Building);
        placed++;
      }
      z -= along + 4 + rnd() * 5; // alley between buildings
    }
  }
  scene.add(out);
  console.info(`[GLB] buildings placed: ${placed} (clear of all roads / sidewalks)`);
  return out;
}

// ----------------------------------------------------------------------------
// 6c. FOB LIFE: army tents (replace the box tent) + supply crates / pallets / cable reels
// ----------------------------------------------------------------------------
/** [x, z, yaw] — command tent where the old box tent stood, a second tent at the rear */
export const TENT_SPOTS: [number, number, number][] = [
  [5.6, 10.2, -0.12],
  [-4.2, 18.5, 1.45],
];

export async function loadFobProps(scene: THREE.Scene, reg: MaterialRegistry): Promise<{ tents: boolean; crates: boolean }> {
  const out = { tents: false, crates: false };
  const canvasPair = reg.createDualMaterial({ temp: 0.34, nvgColor: 0x56604f, noiseAmp: 0.04, side: THREE.DoubleSide });
  const windowPair = reg.createDualMaterial({ temp: 0.34, nvgColor: 0x56604f, noiseAmp: 0.04, side: THREE.DoubleSide });
  canvasDetail(canvasPair);
  const framePair = reg.createDualMaterial({ temp: 0.26, nvgColor: 0x3b3f38, metalness: 0.4 });
  const woodPair = reg.createDualMaterial({ temp: 0.27, nvgColor: 0x5a5444, noiseAmp: 0.05 });
  const plasticPair = reg.createDualMaterial({ temp: 0.25, nvgColor: 0x444a44 });

  // --- tents: an occupied tent radiates (heaters / bodies inside): canvas warmer than the ground
  const { tents } = await loadFobModels();
  if (tents.length) {
    TENT_SPOTS.forEach(([x, z, yaw], i) => {
      const t = tents[i % tents.length];
      const m = new THREE.Mesh(t.parts[0].geometry);
      m.name = 'FobTent';
      m.position.set(x, 0, z);
      m.rotation.y = yaw;
      m.castShadow = m.receiveShadow = true;
      reg.bind(m, fobModelPair(reg, 'tents', t));
      scene.add(m);
      site.markRect(x, z, 3.4, 3.6, yaw, Cell.Building); // with its ropes
    });
    out.tents = true;
  }
  const tent = out.tents ? null : await loadOptionalGlb('tent.glb');
  if (tent) {
    tent.scene.updateMatrixWorld(true);
    // drop the stray 2x2 ground card (non-ascii node holding mesh "prost")
    const parts: THREE.Mesh[] = [];
    tent.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !/prost/i.test(m.name)) parts.push(m);
    });
    const g = new THREE.Group();
    for (const src of parts) {
      const m = new THREE.Mesh(src.geometry, src.material);
      m.name = src.name;
      src.matrixWorld.decompose(m.position, m.quaternion, m.scale);
      g.add(m);
    }
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const s = 7.2 / Math.max(size.x, size.z); // ~7 m long squad tent
    for (const [x, z, yaw] of TENT_SPOTS) {
      const inst = g.clone(true);
      inst.position.set(-c.x, -box.min.y, -c.z);
      const holder = new THREE.Group();
      holder.add(inst);
      holder.scale.setScalar(s);
      holder.position.set(x, 0, z);
      holder.rotation.y = yaw;
      inst.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const cloth = !/balki|frame|virezka/i.test(m.name);
        const pair = cloth ? canvasPair : /virezka/i.test(m.name) ? windowPair : framePair;
        reg.bind(m, pairWithOriginal(pair, firstMaterial(m), cloth ? 0 : 0.3));
      });
      scene.add(holder);
      site.markRect(x, z, (size.x * s) / 2 + 0.5, (size.z * s) / 2 + 0.5, yaw, Cell.Building);
    }
    out.tents = true;
  }

  // --- crates & pallets
  const crates = await loadOptionalGlb('crates.glb');
  if (crates) {
    const templates = extractPropTemplates(crates.scene);
    const T = (re: RegExp) => templates.find((t) => re.test(t.name));
    const pallet = T(/^Palet_low/i);
    // Unit from a standard 1.2 m EUR pallet
    const unit = pallet ? 1.2 / Math.max(pallet.sizeX, pallet.sizeZ) : 0.3;
    const stack = T(/assembled/i);
    const crate = T(/^Crate_low/i);
    const crateB = T(/Crate_B/i);
    const card = T(/Cardbox/i);
    const reel = T(/Tape/i);
    const placements = new Map<PropTemplate, THREE.Matrix4[]>();
    let seed = 99;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const put = (t: PropTemplate | undefined, x: number, z: number, yaw: number, y = 0) => {
      if (!t) return;
      if (!placements.has(t)) placements.set(t, []);
      placements.get(t)!.push(placeMatrix(x, z, yaw, unit, 0, 0, y));
    };
    // supply dump behind the rear sandbag line, between the tents
    const dump: [PropTemplate | undefined, number, number][] = [
      [stack, -1.6, 9.0], [stack, 0.2, 8.6], [pallet, 1.2, 10.4], [crate, -3.0, 8.2],
      [crateB, 1.4, 12.6], [crateB, 2.2, 12.9], [card, 0.4, 12.4], [reel, -1.8, 12.2],
    ];
    for (const [t, x, z] of dump) put(t, x, z, rnd() * 0.6 - 0.3);
    // ammo crates next to each firing position behind the wall
    for (let x = -11; x <= 11; x += 5.5) put(rnd() < 0.5 ? crate : crateB, x + rnd(), 3.4 + rnd() * 0.4, Math.PI / 2 + rnd() * 0.3);
    // by the humvees & generator
    put(crateB, -8.6, 13.8, 0.4);
    put(card, -8.0, 14.4, 1.1);
    put(reel, 12.4, 9.2, 0.0);
    put(pallet, 12.8, 11.4, 0.2);
    put(crate, 12.6, 11.4, 0.25, 0.14 * 1.2);
    // outposts out on the flanks get a few crates too
    put(crate, -21.5, 8.5, 0.3);
    put(crateB, 22.5, 9.5, -0.4);
    const thermalFor = (mat: THREE.Material, t: PropTemplate) =>
      pairWithOriginal(/palet|crate(?!s_b)/i.test(t.name + mat.name) ? woodPair : /tape|plastic|cord/i.test(mat.name) ? plasticPair : woodPair, mat, 0.3);
    scene.add(buildInstanced(placements, thermalFor, reg, 'GlbFobProps'));
    out.crates = true;
  }
  return out;
}

// ----------------------------------------------------------------------------
// 6b. FOB HUMVEES (replace the blocky procedural MRAP)
// ----------------------------------------------------------------------------
const HUMVEE_LENGTH = 4.6; // MODELING_GUIDE 3.4: 4.60 x 2.20 x 1.80
export const HUMVEE_SPOTS: [number, number, number][] = [
  [-10.5, 10.2, 0.25], // old MRAP bay, parked behind the rear sandbag line
  [0.5, 14.8, 1.45], // parked across the rear lane behind the command tent
];

export async function loadHumvees(scene: THREE.Scene, reg: MaterialRegistry): Promise<THREE.Group | null> {
  const gltf = await loadOptionalGlb('humvee.glb');
  if (!gltf) return null;
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const lengthAlongZ = size.z >= size.x;
  const s = HUMVEE_LENGTH / Math.max(size.x, size.z);

  // FOB vehicles were driven recently: warmer than the ground, or their shaded side melts into it
  const hull = reg.createDualMaterial({ temp: 0.36, nvgColor: 0x4a4f44, metalness: 0.3, solar: 0.08 });
  const dimmed = new Map<string, THREE.MeshStandardMaterial>();
  const wheel = reg.createDualMaterial({ temp: 0.36, nvgColor: 0x1a1a1a });

  const out = new THREE.Group();
  out.name = 'GlbHumvees';
  for (const [x, z, yaw] of HUMVEE_SPOTS) {
    const inner = gltf.scene.clone(true);
    inner.position.set(-centre.x, -box.min.y, -centre.z);
    const holder = new THREE.Group();
    holder.add(inner);
    if (!lengthAlongZ) holder.rotation.y = Math.PI / 2;
    holder.scale.setScalar(s);
    const placed = new THREE.Group();
    placed.add(holder);
    placed.position.set(x, 0, z);
    placed.rotation.y = yaw;
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      // round 23 (Tawan): the desert-tan paint glowed like the ambulance did; dull it for NVG / CCTV
      const orig = firstMaterial(m) as THREE.MeshStandardMaterial;
      let dim = dimmed.get(orig.uuid);
      if (!dim) {
        dim = orig.clone();
        if (dim.color) dim.color.multiplyScalar(0.42);
        dim.roughness = 1;
        dim.metalness = Math.min(dim.metalness ?? 0, 0.15);
        if ('emissive' in dim && dim.emissive) dim.emissive.setHex(0x000000);
        dimmed.set(orig.uuid, dim);
      }
      // Windows, doors, grille and camouflage exist only in the paint texture: with a weak detail the model
      // reads as a plain box in WHOT / BHOT. The texture is dark, so centre the detail on its own mean.
      const isWheel = /wheel/i.test(m.name);
      const pair = pairWithOriginal(isWheel ? wheel : hull, dim, isWheel ? 0.4 : 0.55);
      (pair.thermal as THREE.ShaderMaterial).uniforms.uDetailMid.value = isWheel ? 0.36 : 0.28;
      reg.bind(m, pair);
    });
    out.add(placed);
  }
  scene.add(out);
  console.info(`[GLB] humvee x${HUMVEE_SPOTS.length} (raw ${size.x.toFixed(0)} x ${size.y.toFixed(0)} x ${size.z.toFixed(0)}, scale ${s.toFixed(4)})`);
  return out;
}

// ----------------------------------------------------------------------------
// 7. A-10 CLOSE AIR SUPPORT FLYOVER (E key strafe)
// ----------------------------------------------------------------------------
export class GlbAircraft {
  public group = new THREE.Group();
  private template: THREE.Group | null = null;
  private pairs: { skin: DualMaterialPair; glass: DualMaterialPair; hot: DualMaterialPair } | null = null;
  private reg: MaterialRegistry;
  private passes: { obj: THREE.Group; t: number; x: number; z: number }[] = [];
  private static readonly LENGTH = 16.3;
  private static readonly DURATION = 3.4;

  constructor(reg: MaterialRegistry) {
    this.reg = reg;
    this.group.name = 'GlbAircraft';
  }

  public async load() {
    const gltf = await loadOptionalGlb('a10.glb');
    if (!gltf) return;
    const skin = this.reg.createDualMaterial({ temp: 0.4, nvgColor: 0x4a5048, metalness: 0.4, solar: 0.08 });
    const glass = this.reg.createDualMaterial({ temp: 0.2, nvgColor: 0x111713, metalness: 0.8 });
    const { root } = bakeToRoot(gltf.scene);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    root.position.sub(centre);
    // Nose direction: the canopy sits forward of the centre
    let canopy: THREE.Object3D | null = null;
    root.traverse((o) => {
      if (!canopy && /canopy/i.test(o.name)) canopy = o;
    });
    const holder = new THREE.Group();
    holder.add(root);
    holder.updateMatrixWorld(true);
    // The A-10's wingspan (17.5 m) is longer than its fuselage (16.3 m), so the longest axis is NOT
    // the nose. Use the canopy offset from the airframe centre as the forward vector instead.
    const nose = new THREE.Vector3(0, 0, 1);
    if (canopy) {
      new THREE.Box3().setFromObject(canopy).getCenter(nose);
      nose.y = 0;
      if (nose.lengthSq() < 1e-6) nose.set(0, 0, 1);
    }
    // Rotate about Y so the forward vector lands on +Z (direction of flight)
    holder.rotation.y = -Math.atan2(nose.x, nose.z);
    const fuselage = Math.min(size.x, size.z); // shorter horizontal extent = nose-to-tail
    const scaled = new THREE.Group();
    scaled.add(holder);
    scaled.scale.setScalar(GlbAircraft.LENGTH / fuselage);

    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      if (/canopy|glass|hud|light/i.test(m.parent?.name ?? '')) m.name = 'GLASS_' + m.name;
    });
    // Twin TF34 engines: hot exhaust blobs behind the wings (very bright on FLIR)
    const hot = this.reg.createDualMaterial({ temp: 1.0, nvgColor: 0x9dff8a, nvgEmissive: 0x9dff8a, nvgEmissiveIntensity: 1.2 });
    const plumeGeo = new THREE.SphereGeometry(0.55, 10, 8);
    plumeGeo.scale(1, 1, 3.2);
    const engines = new THREE.Group();
    for (const sx of [-1.45, 1.45]) {
      const p = new THREE.Mesh(plumeGeo, hot.thermal);
      p.name = 'ENGINE_PLUME';
      p.position.set(sx, 1.4, -6.4);
      engines.add(p);
    }
    const tpl = new THREE.Group();
    tpl.add(scaled, engines);
    this.pairs = { skin, glass, hot };
    this.template = tpl;
    console.info(`[GLB] A-10 ready (${size.x.toFixed(0)} x ${size.z.toFixed(0)} raw)`);
  }

  public startPass(x: number, z: number) {
    if (!this.template) return;
    const obj = this.template.clone(true);
    const { skin, glass, hot } = this.pairs!;
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.name === 'ENGINE_PLUME') this.reg.bind(m, hot);
      else this.reg.bind(m, pairWithOriginal(m.name.startsWith('GLASS_') ? glass : skin, firstMaterial(m), 0.3));
    });
    this.group.add(obj);
    this.passes.push({ obj, t: 0, x, z });
  }

  public update(dt: number) {
    for (let i = this.passes.length - 1; i >= 0; i--) {
      const p = this.passes[i];
      p.t += dt;
      const k = p.t / GlbAircraft.DURATION;
      if (k >= 1) {
        p.obj.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) this.reg.unbind(o as THREE.Mesh);
        });
        this.group.remove(p.obj);
        this.passes.splice(i, 1);
        continue;
      }
      // Friendly-side run-in: the Hog comes in from behind the FOB (+Z), dives along the road toward
      // the horde (-Z) firing down the strip, then pulls up and breaks away over enemy ground.
      // The gun's impacts land ~400 m ahead of the aircraft, so it crosses the strip just after them.
      const zz = p.z + 140 - k * 380;
      const past = p.z + 40 - zz; // > 0 once past the firing point
      const alt = past < 0 ? 38 + (-past) * 0.22 : 38 + past * 0.18; // dive in, then climb out
      const pitch = past < 0 ? -0.2 : 0.22; // nose down during the run, up for the pull-out
      p.obj.position.set(p.x, alt, zz);
      // template nose points +Z; flying toward -Z needs a half turn
      p.obj.rotation.set(-pitch, Math.PI, past > 60 ? Math.min(0.6, (past - 60) * 0.01) : 0, 'YXZ');
    }
  }
}
