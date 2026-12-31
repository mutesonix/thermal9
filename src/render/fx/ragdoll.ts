// BODIES THAT FALL (Tawan, 2026-12-29: whoever dies falls down, nobody blows up). A small ragdoll for every body on a
// Mixamo skeleton: soldiers and infected. The joints become points held together by the length of the bones; the
// shot pushes them, gravity and the road do the rest. Then the bones are turned to follow the points.
import * as THREE from 'three';

const STEP = 1 / 120;
const PASSES = 7;
const GRAVITY = 9.81;

/** joint, how high above the road it can lie (m) */
const JOINTS = [
  ['Hips', 0.13],
  ['Spine2', 0.14],
  ['Neck', 0.11],
  ['HeadTop_End', 0.09],
  ['LeftArm', 0.1],
  ['RightArm', 0.1],
  ['LeftForeArm', 0.05],
  ['RightForeArm', 0.05],
  ['LeftHand', 0.04],
  ['RightHand', 0.04],
  ['LeftUpLeg', 0.11],
  ['RightUpLeg', 0.11],
  ['LeftLeg', 0.07],
  ['RightLeg', 0.07],
  ['LeftFoot', 0.06],
  ['RightFoot', 0.06],
  ['LeftToeBase', 0.03],
  ['RightToeBase', 0.03],
] as const;
type Joint = (typeof JOINTS)[number][0];
const N = Object.fromEntries(JOINTS.map(([n], i) => [n, i])) as Record<Joint, number>;

/** a, b, stiffness, shortest / longest share of the length at death (1, 1 = a bone) */
const LINKS: [Joint, Joint, number, number, number][] = [
  // hips and rib cage: two stiff blocks
  ['Hips', 'LeftUpLeg', 1, 1, 1], ['Hips', 'RightUpLeg', 1, 1, 1], ['LeftUpLeg', 'RightUpLeg', 1, 1, 1],
  ['Spine2', 'Neck', 1, 1, 1], ['Spine2', 'LeftArm', 1, 1, 1], ['Spine2', 'RightArm', 1, 1, 1],
  ['Neck', 'LeftArm', 1, 1, 1], ['Neck', 'RightArm', 1, 1, 1], ['LeftArm', 'RightArm', 1, 1, 1],
  // the spine between them bends and twists a little
  ['Hips', 'Spine2', 1, 0.97, 1.02], ['Hips', 'Neck', 0.6, 0.86, 1.04],
  ['LeftUpLeg', 'Spine2', 0.5, 0.88, 1.1], ['RightUpLeg', 'Spine2', 0.5, 0.88, 1.1],
  ['LeftUpLeg', 'RightArm', 0.4, 0.84, 1.1], ['RightUpLeg', 'LeftArm', 0.4, 0.84, 1.1],
  // head
  ['Neck', 'HeadTop_End', 1, 1, 1], ['HeadTop_End', 'Spine2', 0.4, 0.8, 1.05], ['HeadTop_End', 'LeftArm', 0.3, 0.72, 1.4], ['HeadTop_End', 'RightArm', 0.3, 0.72, 1.4],
  // limbs
  ['LeftArm', 'LeftForeArm', 1, 1, 1], ['LeftForeArm', 'LeftHand', 1, 1, 1],
  ['RightArm', 'RightForeArm', 1, 1, 1], ['RightForeArm', 'RightHand', 1, 1, 1],
  ['LeftUpLeg', 'LeftLeg', 1, 1, 1], ['LeftLeg', 'LeftFoot', 1, 1, 1], ['LeftFoot', 'LeftToeBase', 1, 1, 1], ['LeftLeg', 'LeftToeBase', 0.5, 0.86, 1.12],
  ['RightUpLeg', 'RightLeg', 1, 1, 1], ['RightLeg', 'RightFoot', 1, 1, 1], ['RightFoot', 'RightToeBase', 1, 1, 1], ['RightLeg', 'RightToeBase', 0.5, 0.86, 1.12],
];
/** never closer than this (m): limbs do not pass through each other or fold flat */
const APART: [Joint, Joint, number][] = [
  ['LeftLeg', 'RightLeg', 0.17], ['LeftFoot', 'RightFoot', 0.16], ['LeftArm', 'LeftHand', 0.24], ['RightArm', 'RightHand', 0.24],
  ['LeftUpLeg', 'LeftFoot', 0.36], ['RightUpLeg', 'RightFoot', 0.36], ['LeftHand', 'Spine2', 0.24], ['RightHand', 'Spine2', 0.24],
  ['LeftHand', 'Hips', 0.22], ['RightHand', 'Hips', 0.22], ['LeftForeArm', 'Hips', 0.2], ['RightForeArm', 'Hips', 0.2],
  ['LeftLeg', 'Spine2', 0.34], ['RightLeg', 'Spine2', 0.34], ['LeftHand', 'RightHand', 0.12],
];

/** the bone called `name` in a Mixamo skeleton, whatever the exporter hung round it (mixamorigHead, Head_29) */
export function mixamoName(bone: string): string {
  return bone.replace(/^mixamorig:?\d*/, '').replace(/_\d+$/, '');
}

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const s1 = new THREE.Vector3();

/** how a block of the trunk is turned: its up axis and its left side */
function frame(up: THREE.Vector3, left: THREE.Vector3, out: THREE.Quaternion) {
  const y = up.normalize();
  const x = left.addScaledVector(y, -left.dot(y)).normalize();
  return out.setFromRotationMatrix(m1.makeBasis(x, y, v3.crossVectors(x, y)));
}

interface BoneState {
  bone: THREE.Object3D;
  /** index in the list, -1 = hangs on something that does not move */
  parent: number;
  parentQ: THREE.Quaternion;
  world0: THREE.Quaternion;
  world: THREE.Quaternion;
  turn: THREE.Quaternion | null;
}

export class Ragdoll {
  public asleep = false;
  private p: THREE.Vector3[];
  private old: THREE.Vector3[];
  private links: { a: number; b: number; k: number; min: number; max: number }[];
  private apart: { a: number; b: number; d: number }[];
  private bones: BoneState[] = [];
  private turns: Record<string, THREE.Quaternion> = {};
  private dir0: Record<string, THREE.Vector3> = {};
  private hips0 = new THREE.Quaternion();
  private chest0 = new THREE.Quaternion();
  private floor: number[];
  private hipsParent = new THREE.Matrix4();
  private hipsAt = new THREE.Vector3();
  private rest: THREE.Quaternion[];
  private acc = 0;
  private age = 0;
  private still = 0;

  /** null when the skeleton is not a Mixamo one */
  static from(root: THREE.Object3D): Ragdoll | null {
    root.updateWorldMatrix(true, true);
    const found = new Map<string, THREE.Object3D>();
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone && !found.has(mixamoName(o.name))) found.set(mixamoName(o.name), o);
    });
    return JOINTS.every(([n]) => found.has(n)) && found.has('Head') ? new Ragdoll(found) : null;
  }

  private constructor(found: Map<string, THREE.Object3D>) {
    this.p = JOINTS.map(([n]) => new THREE.Vector3().setFromMatrixPosition(found.get(n)!.matrixWorld));
    this.old = this.p.map((v) => v.clone());
    // small bodies lie lower
    const size = THREE.MathUtils.clamp(this.p[N.Hips].distanceTo(this.p[N.Neck]) / 0.5, 0.5, 1.6);
    this.floor = JOINTS.map(([, r]) => r * size);
    this.links = LINKS.map(([a, b, k, lo, hi]) => {
      const d = this.p[N[a]].distanceTo(this.p[N[b]]);
      return { a: N[a], b: N[b], k, min: d * lo, max: d * hi };
    });
    this.apart = APART.map(([a, b, d]) => ({ a: N[a], b: N[b], d: Math.min(d * size, this.p[N[a]].distanceTo(this.p[N[b]])) }));

    // every bone under the hips, parents first
    const at = new Map<THREE.Object3D, number>();
    const hips = found.get('Hips')!;
    hips.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const world0 = new THREE.Quaternion();
      o.matrixWorld.decompose(v1, world0, s1);
      const parent = o.parent ? at.get(o.parent) ?? -1 : -1;
      const parentQ = new THREE.Quaternion();
      if (parent < 0) o.parent?.matrixWorld.decompose(v1, parentQ, s1);
      at.set(o, this.bones.length);
      const name = mixamoName(o.name);
      const turn = TURNED.has(name) ? (this.turns[name] ??= new THREE.Quaternion()) : null;
      this.bones.push({ bone: o, parent, parentQ, world0, world: world0.clone(), turn });
    });
    this.hipsAt.copy(hips.position);
    this.rest = this.bones.map((s) => s.bone.quaternion.clone());
    if (hips.parent) this.hipsParent.copy(hips.parent.matrixWorld).invert();
    this.block('Hips', 'Spine2', 'LeftUpLeg', 'RightUpLeg', this.hips0);
    this.block('Spine2', 'Neck', 'LeftArm', 'RightArm', this.chest0);
    for (const [bone, , a, b] of LIMBS) this.dir0[bone] = this.p[N[b]].clone().sub(this.p[N[a]]).normalize();
  }

  /** where a joint is now */
  public joint(name: Joint): THREE.Vector3 {
    return this.p[N[name]];
  }

  /** put the skeleton back as it was, for the next one to use this body */
  public restore() {
    this.bones.forEach((s, i) => s.bone.quaternion.copy(this.rest[i]));
    this.bones[0].bone.position.copy(this.hipsAt);
  }

  /** set the body moving: it carries on as it was walking (vx, vz) and takes a blow along dx, dz (m/s at the chest) */
  public push(vx: number, vz: number, dx: number, dz: number, blow: number, lift = 0) {
    this.asleep = false;
    this.still = 0;
    const twist = (Math.random() - 0.5) * 0.9;
    this.p.forEach((p, i) => {
      // the higher the joint the more of the blow it gets; the feet stay where they stand
      const h = THREE.MathUtils.clamp(p.y / 1.4, 0, 1.15);
      const k = blow * h * h;
      const side = (i % 2 ? 1 : -1) * twist * k * 0.5;
      this.old[i].set(p.x - (vx * h + dx * k - dz * side) * STEP, p.y - lift * h * STEP, p.z - (vz * h + dz * k + dx * side) * STEP);
    });
    // one knee gives before the other
    const knee = this.p[Math.random() < 0.5 ? N.LeftLeg : N.RightLeg];
    this.forward(v1);
    this.old[this.p.indexOf(knee)].addScaledVector(v1, -1.6 * STEP);
  }

  /** walls and wrecks a flying body stops at (none = open road) */
  public solid: ((x: number, z: number) => boolean) | null = null;

  /** a blast picks the whole body up: every joint flies along dx, dz (m/s) and up, and it turns over on the way */
  public fling(dx: number, dz: number, speed: number, lift: number) {
    this.asleep = false;
    this.still = this.age = 0;
    const c = this.p[N.Hips];
    // the pressure hits the legs and the belly first: heels over head, now and then the other way
    const roll = (0.5 + Math.random() * 0.6) * speed * 0.45 * (Math.random() < 0.75 ? 1 : -0.6);
    const twist = (Math.random() - 0.5) * speed * 0.5;
    this.p.forEach((p, i) => {
      const along = (p.x - c.x) * dx + (p.z - c.z) * dz;
      const h = p.y - c.y;
      const loose = 0.9 + Math.random() * 0.2; // limbs flail
      const f = (speed - roll * h) * loose;
      const vy = (lift + roll * along) * loose;
      this.old[i].set(p.x - (dx * f - (p.z - c.z) * twist) * STEP, p.y - vy * STEP, p.z - (dz * f + (p.x - c.x) * twist) * STEP);
    });
  }

  /** an explosion near a body that is already down */
  public blast(x: number, z: number, radius: number) {
    const c = this.p[N.Spine2];
    const d = Math.hypot(c.x - x, c.z - z);
    if (d > radius * 1.3) return;
    const k = (1 - d / (radius * 1.3)) * 7;
    for (let i = 0; i < this.p.length; i++) {
      const f = k * (0.6 + Math.random() * 0.8) * STEP;
      this.old[i].x -= ((c.x - x) / (d + 0.3)) * f;
      this.old[i].z -= ((c.z - z) / (d + 0.3)) * f;
      this.old[i].y -= f * 0.7;
    }
    this.asleep = false;
    this.still = this.age = 0;
  }

  public update(dt: number) {
    if (this.asleep) return;
    this.age += dt;
    this.acc = Math.min(this.acc + dt, 0.1);
    let moved = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      moved = this.step();
    }
    this.pose();
    this.still = moved < 0.0011 ? this.still + dt : 0;
    if (this.still > 0.5 || this.age > 7) this.asleep = true;
  }

  private forward(out: THREE.Vector3) {
    v2.subVectors(this.p[N.LeftArm], this.p[N.RightArm]);
    v3.subVectors(this.p[N.Neck], this.p[N.Hips]);
    return out.crossVectors(v2, v3).normalize();
  }

  private step(): number {
    let most = 0;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i];
      const o = this.old[i];
      const low = p.y <= this.floor[i] + 0.004;
      // cloth and flesh on asphalt: it slides a little, then grips
      const grip = low ? 0.86 : 0.9985;
      const dx = (p.x - o.x) * grip;
      const dy = (p.y - o.y) * 0.9985;
      const dz = (p.z - o.z) * grip;
      o.copy(p);
      p.set(p.x + dx, p.y + dy - GRAVITY * STEP * STEP, p.z + dz);
      if (this.solid && p.y < 2.8 && Math.abs(dx) + Math.abs(dz) > 0.004 && this.solid(p.x, p.z) && !this.solid(o.x, o.z)) {
        // it slams into the wall and drops off it
        p.x = o.x;
        p.z = o.z;
        o.x += dx * 0.2;
        o.z += dz * 0.2;
      }
      most = Math.max(most, Math.abs(dx) + Math.abs(dy) + Math.abs(dz));
    }
    this.forward(v1);
    for (let n = 0; n < PASSES; n++) {
      for (const l of this.links) this.hold(l.a, l.b, l.min, l.max, l.k);
      for (const a of this.apart) this.hold(a.a, a.b, a.d, Infinity, 0.5);
      // knees bend backward, elbows forward
      this.hinge(N.LeftUpLeg, N.LeftLeg, N.LeftFoot, 1);
      this.hinge(N.RightUpLeg, N.RightLeg, N.RightFoot, 1);
      this.hinge(N.LeftArm, N.LeftForeArm, N.LeftHand, -1);
      this.hinge(N.RightArm, N.RightForeArm, N.RightHand, -1);
      for (let i = 0; i < this.p.length; i++) if (this.p[i].y < this.floor[i]) this.p[i].y = this.floor[i];
    }
    if (this.solid)
      for (let i = 0; i < this.p.length; i++) {
        // the other joints may have pulled it into the wall
        const p = this.p[i];
        const o = this.old[i];
        if (p.y > 2.8 || !this.solid(p.x, p.z) || this.solid(o.x, o.z)) continue;
        p.x = o.x;
        p.z = o.z;
      }
    return most;
  }

  private hold(a: number, b: number, min: number, max: number, k: number) {
    const A = this.p[a];
    const B = this.p[b];
    v2.subVectors(B, A);
    const d = v2.length() + 1e-6;
    const want = d < min ? min : d > max ? max : d;
    if (want === d) return;
    v2.multiplyScalar(((d - want) / d) * 0.5 * k);
    A.add(v2);
    B.sub(v2);
  }

  /** the middle joint stays on the front (1) or back (-1) side of the line between its ends */
  private hinge(a: number, m: number, b: number, side: number) {
    const M = this.p[m];
    const off = ((M.x - (this.p[a].x + this.p[b].x) / 2) * v1.x + (M.y - (this.p[a].y + this.p[b].y) / 2) * v1.y + (M.z - (this.p[a].z + this.p[b].z) / 2) * v1.z) * side;
    if (off > -0.01) return;
    const k = -(off + 0.01) * 0.3 * side;
    M.addScaledVector(v1, k);
    this.p[a].addScaledVector(v1, -k * 0.5);
    this.p[b].addScaledVector(v1, -k * 0.5);
  }

  private block(low: Joint, high: Joint, left: Joint, right: Joint, out: THREE.Quaternion) {
    return frame(v1.subVectors(this.p[N[high]], this.p[N[low]]), v2.subVectors(this.p[N[left]], this.p[N[right]]), out);
  }

  private pose() {
    const T = this.turns;
    this.block('Hips', 'Spine2', 'LeftUpLeg', 'RightUpLeg', T.Hips).multiply(q1.copy(this.hips0).invert());
    this.block('Spine2', 'Neck', 'LeftArm', 'RightArm', T.Spine2).multiply(q1.copy(this.chest0).invert());
    T.Spine.copy(T.Hips).slerp(T.Spine2, 0.35);
    T.Spine1.copy(T.Hips).slerp(T.Spine2, 0.7);
    for (const [bone, base, a, b] of LIMBS) {
      // turned like the part it hangs on, then swung onto its new direction: no twist appears from nowhere
      v1.copy(this.dir0[bone]).applyQuaternion(T[base]);
      v2.subVectors(this.p[N[b]], this.p[N[a]]).normalize();
      T[bone].setFromUnitVectors(v1, v2).multiply(T[base]);
    }
    T.Neck.copy(T.Spine2).slerp(T.Head, 0.5);
    for (const s of this.bones) {
      const up = s.parent < 0 ? s.parentQ : this.bones[s.parent].world;
      if (s.turn) {
        s.world.copy(s.turn).multiply(s.world0);
        s.bone.quaternion.copy(up).invert().multiply(s.world);
      } else s.world.copy(up).multiply(s.bone.quaternion);
    }
    this.bones[0].bone.position.copy(this.p[N.Hips]).applyMatrix4(this.hipsParent);
  }
}

/** bone, the part it hangs on, the two joints it points along; parents first */
const LIMBS: [string, string, Joint, Joint][] = [
  ['Head', 'Spine2', 'Neck', 'HeadTop_End'],
  ['LeftArm', 'Spine2', 'LeftArm', 'LeftForeArm'],
  ['LeftForeArm', 'LeftArm', 'LeftForeArm', 'LeftHand'],
  ['RightArm', 'Spine2', 'RightArm', 'RightForeArm'],
  ['RightForeArm', 'RightArm', 'RightForeArm', 'RightHand'],
  ['LeftUpLeg', 'Hips', 'LeftUpLeg', 'LeftLeg'],
  ['LeftLeg', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'],
  ['LeftFoot', 'LeftLeg', 'LeftFoot', 'LeftToeBase'],
  ['RightUpLeg', 'Hips', 'RightUpLeg', 'RightLeg'],
  ['RightLeg', 'RightUpLeg', 'RightLeg', 'RightFoot'],
  ['RightFoot', 'RightLeg', 'RightFoot', 'RightToeBase'],
];
const TURNED = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', ...LIMBS.map((l) => l[0])]);
