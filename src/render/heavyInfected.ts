import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { EnemyEntity } from '../game/types';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';
import { loadOptionalGlb } from './glbWorld';
import type { DebrisField, ShardShape } from './fx/debris';

// ============================================================================
// LARGE INFECTED: Omega Siege Tyrant, Juggernaut Breacher, Plated
// Models come from tools/infected (sculpted, baked, skinned). All bones rest unrotated in the creature's own axes
// (+Y up, faces +Z, left hand +X), so the poses below are plain rotations. The walk is computed, not a clip: feet
// are planted with two-bone IK and travel exactly as far as the body does.
// Armour is one skinned mesh made of plates; a plate that breaks is cut out of it and its shards go to DebrisField.
// ============================================================================

export type HeavyKind = 'TYR' | 'JUG' | 'ARMR';

interface Spec {
  file: string;
  scale: number;
  /** metres walked per step, creature scale 1 */
  step: number;
  /** share of the walk cycle a foot stands on the ground */
  stance: number;
  lift: number;
  lean: number;
  sway: number;
  armSwing: number;
  /** pelvis sits this much lower than in the bind pose, so the knees stay bent */
  crouch: number;
  /** half the depth of the trunk: how high the pelvis lies when it is down */
  thick: number;
  /** share of the plates that comes off on the way from full to no health */
  shed: number;
  /** how much a hit rocks it */
  flinch: number;
  /** seconds to go down */
  fall: number;
}

const SPECS: Record<HeavyKind, Spec> = {
  TYR: { file: 'tyrant.glb', scale: 2.65, step: 0.66, stance: 0.62, lift: 0.13, lean: 0.16, sway: 0.07, armSwing: 0.34, crouch: 0.055, thick: 0.3, shed: 0.55, flinch: 0.3, fall: 2.3 },
  JUG: { file: 'juggernaut.glb', scale: 1.6, step: 0.62, stance: 0.6, lift: 0.1, lean: 0.1, sway: 0.055, armSwing: 0.32, crouch: 0.04, thick: 0.27, shed: 0.7, flinch: 0.5, fall: 1.7 },
  ARMR: { file: 'plated.glb', scale: 1.14, step: 0.56, stance: 0.6, lift: 0.08, lean: 0.12, sway: 0.045, armSwing: 0.36, crouch: 0.035, thick: 0.19, shed: 0.75, flinch: 0.9, fall: 1.15 },
};
export const HEAVY_KINDS = Object.keys(SPECS) as HeavyKind[];

/** stridePhase runs at this many radians per metre walked (engine.ts) */
const PHASE_PER_M = 3.2;
/** the thermal shader adds (texture - mid) to the base temperature: with temp = mid the texture is the heat */
const HEAT_MID = 0.45;
const CORPSE_CAP = 14;
const CORPSE_TIME = 34;

interface Plate {
  bone: string;
  centre: THREE.Vector3;
  start: number;
  count: number;
  shards: ShardShape[];
}

interface Template {
  spec: Spec;
  root: THREE.Object3D;
  /** armour indices sorted by plate */
  index: Uint16Array | Uint32Array;
  plates: Plate[];
  shardPair: DualMaterialPair;
}

type Side = '_L' | '_R';
const SIDES: Side[] = ['_L', '_R'];

/** which plate or shard a vertex belongs to (written as (id + 0.5) / 1024 by the model builder) */
function pieceOf(geo: THREE.BufferGeometry) {
  const a = geo.getAttribute('_piece') as THREE.BufferAttribute;
  return (i: number) => Math.floor(a.getX(i) * 1024);
}

/** split a merged shard mesh into one centred geometry per shard; list position = shard id (a tiny shard lost to decimation leaves a hole) */
export function splitShards(mesh: THREE.Mesh): ShardShape[] {
  const src = mesh.geometry;
  const id = pieceOf(src);
  const idx = src.index!;
  const lists: number[][] = [];
  for (let i = 0; i < idx.count; i++) (lists[id(idx.getX(i))] ??= []).push(idx.getX(i));
  mesh.updateWorldMatrix(true, false);
  const out: ShardShape[] = [];
  lists.forEach((list, k) => {
    const map = new Map<number, number>();
    const index = list.map((v) => {
      let n = map.get(v);
      if (n === undefined) map.set(v, (n = map.size));
      return n;
    });
    const verts = [...map.keys()];
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      const a = src.getAttribute(name);
      const data = new Float32Array(verts.length * size);
      verts.forEach((v, i) => {
        for (let c = 0; c < size; c++) data[i * size + c] = a.getComponent(v, c);
      });
      geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    geometry.setIndex(index);
    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();
    const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
    const half = geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    geometry.translate(-centre.x, -centre.y, -centre.z);
    out[k] = { geometry, centre, half };
  });
  return out;
}

/** sensor pair for a baked model: the colour texture is its heat, cracks and vents glow in night vision */
export function heatPair(reg: MaterialRegistry, original: THREE.Material): DualMaterialPair {
  const src = original as THREE.MeshStandardMaterial;
  if (src.map) src.map.anisotropy = 4;
  const pair = reg.createDualMaterial({ temp: HEAT_MID, nvgColor: 0xffffff, noiseAmp: 0, solar: 0.07 });
  pair.thermal.uniforms.uDetailMap.value = src.map;
  pair.thermal.uniforms.uDetailAmp.value = 1;
  pair.thermal.uniforms.uDetailMid.value = HEAT_MID;
  pair.nvg.dispose();
  pair.nvg = src.clone();
  pair.nvg.color.set(0xa9b5a6);
  pair.nvg.envMapIntensity = 0.35;
  return pair;
}

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const dir = new THREE.Vector3();
const pole = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const e1 = new THREE.Euler();
const m1 = new THREE.Matrix4();
const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** one leg's fixed measurements, from the bind pose */
interface Leg {
  hip: THREE.Vector3;
  ankle: THREE.Vector3;
  thigh: number;
  shin: number;
  thighDir: THREE.Vector3;
  shinDir: THREE.Vector3;
}

export class HeavyRig {
  public readonly root = new THREE.Group();
  public readonly pair: DualMaterialPair;
  public yaw = 0;
  public ventTimer = 0;
  private bones: Record<string, THREE.Bone> = {};
  private rest: Record<string, THREE.Vector3> = {};
  private legs = {} as Record<Side, Leg>;
  private pelvisQ = new THREE.Quaternion();
  private armor!: THREE.SkinnedMesh;
  private standing: number[] = [];
  private lastHit = new THREE.Vector3(0, 0, -1);
  private planted: Record<Side, boolean> = { _L: true, _R: true };
  /** 0 walking .. 1 attacking, eased */
  private attack = 0;
  private charge = 0;
  private down = 0;
  private side = 1;

  constructor(
    public readonly kind: HeavyKind,
    private tpl: Template,
    private reg: MaterialRegistry
  ) {
    const body = SkeletonUtils.clone(tpl.root);
    this.root.add(body);
    this.root.scale.setScalar(tpl.spec.scale);
    let pair: DualMaterialPair | null = null;
    body.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone;
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      pair ??= heatPair(reg, m.material as THREE.Material);
      reg.bind(m, pair);
      if (/armor/.test(m.name)) {
        // own index list: broken plates are cut out of it, the vertices stay shared
        const g = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, a);
        g.setIndex(new THREE.BufferAttribute(tpl.index.slice(), 1));
        m.geometry = g;
        this.armor = m;
      }
    });
    this.pair = pair!;
    for (const [k, b] of Object.entries(this.bones)) {
      const p = b.position.clone();
      for (let a = b.parent; a && (a as THREE.Bone).isBone; a = a.parent) p.add(a.position);
      this.rest[k] = p;
    }
    for (const s of SIDES) {
      const hip = this.rest['thigh' + s];
      const knee = this.rest['shin' + s];
      const ankle = this.rest['foot' + s];
      this.legs[s] = {
        hip: hip.clone().sub(this.rest.pelvis),
        ankle,
        thigh: hip.distanceTo(knee),
        shin: knee.distanceTo(ankle),
        thighDir: knee.clone().sub(hip).normalize(),
        shinDir: ankle.clone().sub(knee).normalize(),
      };
    }
    this.reset();
  }

  /** whole and standing again (rigs are pooled) */
  public reset() {
    const idx = this.armor.geometry.index!;
    (idx.array as Uint32Array).set(this.tpl.index);
    idx.clearUpdateRanges();
    idx.needsUpdate = true;
    this.standing = this.tpl.plates.map((_, i) => i);
    this.attack = this.charge = this.down = 0;
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.lastHit.set(0, 0, -1);
    this.setHeat(1);
    this.root.visible = true;
  }

  public hitFrom(x: number, z: number) {
    if (x * x + z * z > 0.01) this.lastHit.set(x, 0, z).normalize();
  }

  /** 1 = alive and hot, 0 = long dead */
  private setHeat(k: number) {
    this.pair.thermal.uniforms.uTemp.value = lerp(0.27, HEAT_MID, k);
    this.pair.thermal.uniforms.uDetailAmp.value = lerp(0.42, 1, k);
    this.pair.nvg.emissiveIntensity = k;
  }

  // ---------------------------------------------------------------- walking and fighting
  public pose(e: EnemyEntity, dt: number, onStep?: (x: number, z: number) => void) {
    const S = this.tpl.spec;
    this.yaw = e.faceYaw ?? 0;
    this.root.position.set(e.x, 0, e.z);
    this.root.rotation.set(0, this.yaw, 0);
    const attacking = e.attacking ?? e.z >= -3.6;
    const ease = 1 - Math.exp(-dt * 5);
    this.attack += ((attacking ? 1 : 0) - this.attack) * ease;
    this.charge += ((e.chargeTimer > 0 ? 1 : 0) - this.charge) * ease;
    const A = this.attack;
    const C = this.charge;
    const flinch = Math.min(0.3, e.hitFlinch) * S.flinch;

    // walk phase: one step carries the body exactly `step` metres, whatever its size
    const ph = (e.stridePhase * Math.PI) / (PHASE_PER_M * S.step * S.scale);
    const sn = Math.sin(ph);
    const cs = Math.cos(ph);
    const w = 1 - A;

    // attack: rear up, hang, then bring both fists down; one side leads
    const at = (((e.stridePhase * 0.5) / Math.PI) % 1 + 1) % 1;
    const wind = smoothstep(at, 0, 0.5) * (1 - smoothstep(at, 0.56, 0.68));
    const slam = smoothstep(at, 0.56, 0.68) * (1 - smoothstep(at, 0.78, 1));

    const bob = Math.cos(ph * 2) * 0.018;
    const p = v1.copy(this.rest.pelvis);
    p.x += sn * S.sway * w;
    p.y += -S.crouch - C * 0.04 + bob * w - A * (0.03 - wind * 0.04 + slam * 0.09);
    p.z += A * (slam * 0.1 - wind * 0.05);
    this.bones.pelvis.position.copy(p);
    this.turn('pelvis', S.lean * 0.4 + A * (slam * 0.18 - wind * 0.08), -cs * 0.13 * w, -sn * 0.05 * w);
    this.pelvisQ.copy(this.bones.pelvis.quaternion);

    for (const s of SIDES) {
      const m = s === '_L' ? 1 : -1;
      const L = this.legs[s];
      // left foot stands while sn > 0 (weight over it)
      const c = (((ph / (Math.PI * 2) + (m > 0 ? 0 : 0.5) + (S.stance - 0.5) / 2) % 1) + 1) % 1;
      const reach = S.stance * S.step;
      let z: number;
      let y = 0;
      let pitch = 0;
      if (c < S.stance) {
        z = reach - (2 * reach * c) / S.stance;
        pitch = smoothstep(c / S.stance, 0.72, 1) * 0.55 - (1 - smoothstep(c / S.stance, 0, 0.12)) * 0.2;
        y = Math.max(0, pitch) * 0.12;
      } else {
        const u = (c - S.stance) / (1 - S.stance);
        z = -reach + 2 * reach * (u * u * (3 - 2 * u));
        y = Math.sin(u * Math.PI) * S.lift * (1 + C * 0.5) + (1 - u) * 0.066;
        pitch = lerp(0.55, -0.2, smoothstep(u, 0.1, 0.9));
      }
      const down = c < S.stance;
      if (down && !this.planted[s] && w > 0.5) onStep?.(e.x, e.z);
      this.planted[s] = down;
      // braced stance while it hammers the wire
      const target = v2.copy(L.ankle);
      target.z += lerp(z, m * this.side * 0.2, A);
      target.y += y * w;
      target.x += m * A * 0.05;
      this.leg(s, target, pitch * w);
    }

    const breathe = Math.sin(e.stridePhase * 0.35) * 0.02;
    this.turn('spine', S.lean * 0.5 + C * 0.14 - flinch * 0.7 + A * (slam * 0.28 - wind * 0.2), cs * 0.12 * w, sn * 0.05 * w);
    this.turn('chest', S.lean * 0.5 + C * 0.12 + breathe - flinch * 0.8 + A * (slam * 0.32 - wind * 0.24), cs * 0.16 * w + A * wind * this.side * 0.2, sn * 0.045 * w);
    // the head stays on the target while the trunk rolls under it
    this.turn('head', -S.lean * 0.9 - C * 0.22 - flinch * 0.5 + A * (wind * 0.25 - slam * 0.35) + Math.sin(ph * 2) * 0.03, -cs * 0.14 * w, -sn * 0.07 * w);

    for (const s of SIDES) {
      const m = s === '_L' ? 1 : -1;
      // arms swing against the legs; pinned back in a charge
      const swing = cs * m * S.armSwing * w;
      const lead = m === this.side ? 1 : 0.8;
      const raise = A * (0.35 + wind * 2.05 * lead + slam * 0.75);
      this.turn('arm' + s, swing * (1 - C * 0.5) + C * 0.5 - 0.1 - raise, 0, m * (0.05 + C * 0.1 + flinch * 0.5 - A * wind * 0.25));
      this.turn('fore' + s, -0.32 - Math.max(0, -swing) * 0.7 - C * 0.35 - A * (0.25 + wind * 0.75 - slam * 0.35), 0, 0);
      this.turn('hand' + s, -0.12 - A * wind * 0.3 + Math.sin(ph + m) * 0.06, 0, 0);
    }
  }

  // ---------------------------------------------------------------- death
  public startFall() {
    this.down = 0;
    this.attack = this.charge = 0;
  }

  /** drops to its knees, then forward onto its chest; true on the frame the body hits the ground */
  public fall(age: number, dt: number): boolean {
    const S = this.tpl.spec;
    const before = this.down;
    this.down = Math.min(1, this.down + dt / S.fall);
    const u = this.down;
    const kneel = smoothstep(u, 0, 0.42);
    // topples like a tree: slow, then fast, then a small settle
    const t = clamp((u - 0.36) / 0.5, 0, 1);
    const tip = t * t * (1.6 * t - 0.6 * t * t);
    const bounce = u > 0.86 ? Math.sin(((u - 0.86) / 0.14) * Math.PI) * 0.03 : 0;
    const a = tip * 1.5;

    const L = this.legs._L;
    const kneeY = lerp(this.rest.shin_L.y, S.thick * 0.42, kneel);
    const thighAngle = lerp(-0.5 * Math.sin(kneel * Math.PI) * 0.6, 0, kneel) + a;
    const p = this.bones.pelvis.position;
    p.set(this.side * tip * 0.05, kneeY + Math.cos(thighAngle) * L.thigh + bounce, this.rest.pelvis.z + Math.sin(a) * L.thigh + kneel * 0.08);
    p.y = Math.max(p.y, S.thick + bounce);
    this.turn('pelvis', 0.12 * kneel + a * 0.96, 0, this.side * tip * 0.07);
    this.pelvisQ.copy(this.bones.pelvis.quaternion);
    for (const s of SIDES) {
      const m = s === '_L' ? 1 : -1;
      this.world('thigh' + s, thighAngle - tip * 0.08 * (1 + m * this.side * 0.5), 0, m * 0.1 * tip, this.pelvisQ);
      this.world('shin' + s, lerp(0, 1.5, kneel) + tip * 0.06, 0, m * 0.08 * tip, this.bones['thigh' + s].userData.world as THREE.Quaternion);
      this.world('foot' + s, lerp(0, 2.5, kneel), 0, 0, this.bones['shin' + s].userData.world as THREE.Quaternion);
      const up = m === this.side ? 1 : 0;
      this.turn('arm' + s, -0.5 * kneel * (1 - tip) - tip * 0.15, 0, m * tip * (0.55 + up * 0.75));
      this.turn('fore' + s, -0.45 * kneel + tip * 0.35, 0, m * tip * up * 0.7);
      this.turn('hand' + s, -0.25 * (1 - tip), 0, 0);
    }
    this.turn('spine', 0.16 * kneel * (1 - tip) + tip * 0.03, 0, 0);
    this.turn('chest', 0.24 * kneel * (1 - tip) - tip * 0.02, this.side * tip * 0.08, 0);
    this.turn('head', 0.3 * kneel * (1 - tip) - tip * 0.3, this.side * tip * 0.75, 0);
    this.setHeat(Math.exp(-age / 9));
    const sink = age - (CORPSE_TIME - 4);
    this.root.position.y = sink > 0 ? -(sink / 4) * (sink / 4) * S.thick * S.scale * 2.6 : 0;
    return before < 0.79 && u >= 0.79;
  }

  // ---------------------------------------------------------------- armour
  /** how many plates should be off by now, and break the difference */
  public wear(e: EnemyEntity, field: DebrisField, onBreak?: (p: THREE.Vector3) => void) {
    const S = this.tpl.spec;
    const total = this.tpl.plates.length;
    const lost = 1 - clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
    const off = e.armorBroken ? total : Math.floor(lost * S.shed * total);
    const n = off - (total - this.standing.length);
    if (n <= 0) return;
    this.root.updateMatrixWorld(true);
    // the more goes at once, the harder it was hit
    const force = clamp(0.8 + n * 0.12, 0.8, 1.9);
    for (let i = 0; i < n && this.standing.length; i++) this.breakPlate(this.pick(e.armorBroken), field, force, onBreak);
  }

  /** the killing blow takes a good part of what is left with it */
  public burst(field: DebrisField, share: number, onBreak?: (p: THREE.Vector3) => void) {
    this.root.updateMatrixWorld(true);
    const n = Math.round(this.standing.length * share);
    for (let i = 0; i < n && this.standing.length; i++) this.breakPlate(this.pick(share >= 1), field, 1.3, onBreak);
  }

  /** the plate that faces the shot (boots and belt hold on longest) */
  private pick(any: boolean): number {
    let best = 0;
    let score = -Infinity;
    this.standing.forEach((k, i) => {
      const P = this.tpl.plates[k];
      this.frame(P.bone);
      v1.copy(P.centre).applyMatrix4(m1).sub(this.root.position);
      const low = /foot|pelvis/.test(P.bone) ? 3 : P.bone === 'head' ? 0.8 : 0;
      const s = (-(v1.x * this.lastHit.x + v1.z * this.lastHit.z) / this.tpl.spec.scale) * 2 + Math.random() * 1.2 - (any ? 0 : low);
      if (s > score) {
        score = s;
        best = i;
      }
    });
    return best;
  }

  /** m1 = bind pose -> world for things fixed to a bone */
  private frame(bone: string) {
    const o = this.rest[bone]; // bones rest unrotated, so bind pose -> bone is a plain shift
    return m1.makeTranslation(-o.x, -o.y, -o.z).premultiply(this.bones[bone].matrixWorld);
  }

  private breakPlate(slot: number, field: DebrisField, force: number, onBreak?: (p: THREE.Vector3) => void) {
    const k = this.standing.splice(slot, 1)[0];
    const P = this.tpl.plates[k];
    const idx = this.armor.geometry.index!;
    (idx.array as Uint32Array).fill(0, P.start, P.start + P.count);
    idx.addUpdateRange(P.start, P.count);
    idx.needsUpdate = true;

    const f = this.frame(P.bone).clone();
    const size = Math.sqrt(this.tpl.spec.scale);
    const at = P.centre.clone().applyMatrix4(f);
    // away from the body's axis, carried along by the shot
    const out = new THREE.Vector3(at.x - this.root.position.x, 0, at.z - this.root.position.z);
    if (out.lengthSq() < 1e-4) out.copy(this.lastHit).negate();
    out.normalize();
    const base = out.multiplyScalar((0.8 + Math.random() * 1.0) * force * size).addScaledVector(this.lastHit, (0.4 + Math.random() * 0.9) * force);
    base.y += (0.9 + Math.random() * 1.4) * force * size;
    const whirl = v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(7 * force).clone();
    for (const s of P.shards) {
      const c = s.centre.clone().applyMatrix4(f).sub(at);
      // the plate was turning as it let go (w x r), then the pieces fly apart from its middle
      const vel = new THREE.Vector3().crossVectors(whirl, c).add(base).addScaledVector(c, 4 * force);
      vel.x += (Math.random() - 0.5) * 1.1;
      vel.y += (Math.random() - 0.3) * 1.0;
      vel.z += (Math.random() - 0.5) * 1.1;
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16 * force).add(whirl);
      const mesh = new THREE.Mesh(s.geometry);
      mesh.userData.pair = this.tpl.shardPair;
      field.add(s, mesh, f, vel, spin);
    }
    onBreak?.(at);
  }

  /** world position of the two thruster stacks (Juggernaut) */
  public vents(out: [THREE.Vector3, THREE.Vector3]) {
    out[0].set(0.29, 1.97, -0.46);
    out[1].set(-0.29, 1.97, -0.46);
    this.frame('chest');
    out[0].applyMatrix4(m1);
    out[1].applyMatrix4(m1);
  }

  // ---------------------------------------------------------------- bones
  /** rotation in the parent's (unrotated-rest) axes: x pitches forward, y turns, z rolls */
  private turn(bone: string, x: number, y: number, z: number) {
    this.bones[bone].quaternion.setFromEuler(e1.set(x, y, z, 'YXZ'));
  }

  /** rotation in the creature's axes, given the parent's rotation there */
  private world(bone: string, x: number, y: number, z: number, parent: THREE.Quaternion) {
    const b = this.bones[bone];
    const w = ((b.userData.world as THREE.Quaternion) ??= new THREE.Quaternion());
    w.setFromEuler(e1.set(x, y, z, 'YXZ'));
    b.quaternion.copy(parent).invert().multiply(w);
  }

  /** put the ankle on `target` (creature space): two-bone IK with the knee pointing forward and slightly out */
  private leg(s: Side, target: THREE.Vector3, pitch: number) {
    const L = this.legs[s];
    const hip = v3.copy(L.hip).applyQuaternion(this.pelvisQ).add(this.bones.pelvis.position);
    dir.copy(target).sub(hip);
    const d = clamp(dir.length(), 0.2, (L.thigh + L.shin) * 0.997);
    dir.normalize();
    const a = (L.thigh * L.thigh - L.shin * L.shin + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, L.thigh * L.thigh - a * a));
    pole.set(s === '_L' ? 0.28 : -0.28, 0, 1);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    // hip -> knee
    const knee = v1.copy(dir).multiplyScalar(a).addScaledVector(pole, h);
    const T = this.bones['thigh' + s];
    const wt = ((T.userData.world as THREE.Quaternion) ??= new THREE.Quaternion());
    wt.setFromUnitVectors(L.thighDir, dir.copy(knee).normalize());
    T.quaternion.copy(this.pelvisQ).invert().multiply(wt);
    const K = this.bones['shin' + s];
    const wk = ((K.userData.world as THREE.Quaternion) ??= new THREE.Quaternion());
    wk.setFromUnitVectors(L.shinDir, dir.copy(target).sub(hip).sub(knee).normalize());
    K.quaternion.copy(wt).invert().multiply(wk);
    this.bones['foot' + s].quaternion.copy(wk).invert().multiply(q1.setFromEuler(e1.set(pitch, 0, 0)));
  }
}

export interface HeavyHooks {
  /** a foot of something heavy lands */
  step?: (kind: HeavyKind, x: number, z: number) => void;
  /** a plate lets go */
  crack?: (kind: HeavyKind, at: THREE.Vector3) => void;
  /** the body hits the ground */
  thud?: (kind: HeavyKind, x: number, z: number) => void;
  /** hot exhaust from the Juggernaut's stacks */
  vent?: (at: THREE.Vector3, charging: boolean) => void;
}

export class HeavyInfected {
  public readonly group = new THREE.Group();
  private templates: Partial<Record<HeavyKind, Template>> = {};
  private active = new Map<number, HeavyRig>();
  private free: Partial<Record<HeavyKind, HeavyRig[]>> = {};
  private dead: { rig: HeavyRig; age: number }[] = [];
  private seen = new Set<number>();
  private ventAt: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(
    private reg: MaterialRegistry,
    private debris: DebrisField,
    private hooks: HeavyHooks = {}
  ) {
    this.group.name = 'HeavyInfected';
  }

  public has(type: string): type is HeavyKind {
    return !!this.templates[type as HeavyKind];
  }

  public async load() {
    await Promise.all(
      HEAVY_KINDS.map(async (kind) => {
        const spec = SPECS[kind];
        const gltf = await loadOptionalGlb(`infected/${spec.file}`);
        if (!gltf) return;
        const name = spec.file.replace('.glb', '');
        const root = gltf.scene.getObjectByName(name);
        let armor: THREE.Mesh | null = null;
        let shards: THREE.Mesh | null = null;
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => {
          if (!(o as THREE.Mesh).isMesh) return;
          if (/shards/.test(o.name)) shards = o as THREE.Mesh;
          else if (/armor/.test(o.name)) armor = o as THREE.Mesh;
        });
        const info = root?.userData as { plates?: { bone: string; c: number[] }[]; shardOf?: number[] } | undefined;
        if (!root || !armor || !shards || !info?.plates || !info.shardOf) {
          console.warn(`[GLB] ${spec.file} is not a large-infected model`);
          return;
        }
        // armour triangles grouped by plate, so one can be cut out as a range
        const geo = (armor as THREE.Mesh).geometry;
        const id = pieceOf(geo);
        const src = geo.index!;
        const lists: number[][] = info.plates.map(() => []);
        for (let i = 0; i < src.count; i += 3) lists[id(src.getX(i))].push(src.getX(i), src.getX(i + 1), src.getX(i + 2));
        const shapes = splitShards(shards);
        let start = 0;
        const plates = lists.map((l, i): Plate => {
          const p = { bone: info.plates![i].bone, centre: new THREE.Vector3(...info.plates![i].c), start, count: l.length, shards: shapes.filter((_, k) => info.shardOf![k] === i) };
          start += l.length;
          return p;
        });
        const flat = lists.flat();
        const index = geo.attributes.position.count > 65535 ? new Uint32Array(flat) : new Uint16Array(flat);
        const shardPair = heatPair(this.reg, (shards as THREE.Mesh).material as THREE.Material);
        shardPair.setTemperature(HEAT_MID + 0.05); // still warm from the body under it
        this.templates[kind] = { spec, root, index, plates, shardPair };
        console.info(`[GLB] ${name}: ${plates.length} plates, ${shapes.length} shards`);
      })
    );
  }

  private acquire(kind: HeavyKind): HeavyRig {
    const rig = this.free[kind]?.pop() ?? new HeavyRig(kind, this.templates[kind]!, this.reg);
    rig.reset();
    this.group.add(rig.root);
    return rig;
  }

  private release(rig: HeavyRig) {
    rig.root.visible = false;
    (this.free[rig.kind] ??= []).push(rig);
  }

  /** build bodies up front, so none has to be cloned or uploaded in a fight */
  public fillPool(counts: Record<HeavyKind, number>) {
    for (const kind of HEAVY_KINDS) {
      if (!this.templates[kind]) continue;
      const made = Array.from({ length: counts[kind] }, () => this.acquire(kind));
      made.forEach((r) => this.release(r));
    }
  }

  /** a mesh with every shard material for the warm-up */
  public swatches(): THREE.Mesh[] {
    return Object.values(this.templates).map((t) => {
      const m = new THREE.Mesh(t.plates[0].shards[0]?.geometry ?? new THREE.BoxGeometry(0.1, 0.1, 0.1));
      this.reg.bind(m, t.shardPair);
      return m;
    });
  }

  /** a bullet landed at x, z going along dx, dz */
  public hit(x: number, z: number, dx: number, dz: number) {
    for (const rig of this.active.values()) {
      if (Math.hypot(rig.root.position.x - x, rig.root.position.z - z) < 2.6) rig.hitFrom(dx, dz);
    }
  }

  /** turn a living body into a corpse; false when this enemy is not drawn here */
  public die(id: number | undefined, dx: number, dz: number): boolean {
    const rig = id === undefined ? undefined : this.active.get(id);
    if (!rig) return false;
    this.active.delete(id!);
    rig.hitFrom(dx, dz);
    rig.burst(this.debris, rig.kind === 'TYR' ? 1 : 0.6, (p) => this.hooks.crack?.(rig.kind, p));
    rig.startFall();
    this.dead.push({ rig, age: 0 });
    if (this.dead.length > CORPSE_CAP) this.release(this.dead.shift()!.rig);
    return true;
  }

  public sync(enemies: readonly EnemyEntity[], dt: number, handled: Set<number>) {
    this.seen.clear();
    for (const e of enemies) {
      if (!this.has(e.type)) continue;
      this.seen.add(e.id);
      handled.add(e.id);
      let rig = this.active.get(e.id);
      if (!rig) this.active.set(e.id, (rig = this.acquire(e.type)));
      const r = rig;
      r.pose(e, dt, (x, z) => this.hooks.step?.(r.kind, x, z));
      r.wear(e, this.debris, (p) => this.hooks.crack?.(r.kind, p));
      if (r.kind === 'JUG' && this.hooks.vent && dt > 0) {
        r.ventTimer -= dt;
        if (r.ventTimer <= 0) {
          const charging = e.chargeTimer > 0;
          r.ventTimer = charging ? 0.09 : 0.3;
          r.root.updateMatrixWorld(true);
          r.vents(this.ventAt);
          for (const p of this.ventAt) this.hooks.vent(p, charging);
        }
      }
    }
    for (const [id, rig] of this.active) {
      if (this.seen.has(id)) continue;
      this.active.delete(id); // left the field without dying (new wave, new map)
      this.release(rig);
    }
    for (let i = this.dead.length - 1; i >= 0; i--) {
      const d = this.dead[i];
      d.age += dt;
      if (d.age >= CORPSE_TIME) {
        this.dead.splice(i, 1);
        this.release(d.rig);
      } else if (dt > 0 && d.rig.fall(d.age, dt)) this.hooks.thud?.(d.rig.kind, d.rig.root.position.x, d.rig.root.position.z);
    }
  }

  public clearCorpses() {
    for (const d of this.dead) this.release(d.rig);
    this.dead = [];
  }
}
