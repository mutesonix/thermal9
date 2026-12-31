import * as THREE from 'three';

// ============================================================================
// RIGID DEBRIS: broken armour. Every shard is a real rigid body: box inertia, eight contact points,
// impulses with friction and restitution against the ground, so it tumbles, rings, slides and comes to
// rest on a face. No physics library: only shard against ground is needed.
// ============================================================================

const GRAVITY = 9.81;
const STEP = 1 / 120;
const FRICTION = 0.62;
const RESTITUTION = 0.28;
/** seconds a shard lies on the ground before it is cleared away, and how long that takes */
const REST_TIME = 26;
const FADE_TIME = 3;
/** where flat ground is: decals lie at 0.03 */
const GROUND = 0.012;

/** one broken piece of a plate, geometry centred on its own middle */
export interface ShardShape {
  geometry: THREE.BufferGeometry;
  /** middle of the piece in the creature's bind pose */
  centre: THREE.Vector3;
  /** half size of its bounding box */
  half: THREE.Vector3;
}

interface Body {
  mesh: THREE.Mesh;
  half: THREE.Vector3;
  pos: THREE.Vector3;
  rot: THREE.Quaternion;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  /** inverse inertia / mass along the body's own axes */
  invI: THREE.Vector3;
  still: number;
  asleep: boolean;
  age: number;
  scale: number;
  /** told every frame it moves, and whether it hit the ground */
  onMove?: (pos: THREE.Vector3, vel: THREE.Vector3, dt: number, hit: boolean) => void;
  struck: boolean;
}

const r = new THREE.Vector3();
const n = new THREE.Vector3();
const vp = new THREE.Vector3();
const t1 = new THREE.Vector3();
const t2 = new THREE.Vector3();
const J = new THREE.Vector3();
const rxd = new THREE.Vector3();
const iv = new THREE.Vector3();
const qi = new THREE.Quaternion();
const dq = new THREE.Quaternion();
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const scl = new THREE.Vector3();

/** out = I^-1 * v, for a body-axis diagonal inertia */
function applyInvInertia(b: Body, v: THREE.Vector3, out: THREE.Vector3) {
  qi.copy(b.rot).conjugate();
  return out.copy(v).applyQuaternion(qi).multiply(b.invI).applyQuaternion(b.rot);
}

export class DebrisField {
  public readonly group = new THREE.Group();
  private bodies: Body[] = [];
  private acc = 0;
  /** walls and wrecks pieces bounce off (none = open road) */
  public solid: ((x: number, z: number) => boolean) | null = null;

  constructor(
    private bind: (m: THREE.Mesh) => void,
    private unbind: (m: THREE.Mesh) => void,
    private cap: number,
    /** a shard hits the ground hard: x, z, speed */
    private onImpact?: (x: number, z: number, speed: number) => void
  ) {
    this.group.name = 'ArmourDebris';
  }

  public get count() {
    return this.bodies.length;
  }

  /**
   * Throw a shard. `frame` takes bind-pose coordinates to the world (the bone it was attached to), `material` is
   * swapped by `bind` for the current sensor.
   */
  public add(shape: ShardShape, mesh: THREE.Mesh, frame: THREE.Matrix4, vel: THREE.Vector3, spin: THREE.Vector3, onMove?: Body['onMove']) {
    if (this.bodies.length >= this.cap) this.removeAt(this.oldest());
    frame.decompose(pos, quat, scl);
    const s = scl.x;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // thin plates still need some height to roll over
    const half = shape.half.clone().multiplyScalar(s).max(new THREE.Vector3(0.012, 0.012, 0.012));
    const { x, y, z } = half;
    const b: Body = {
      mesh,
      half,
      pos: shape.centre.clone().applyMatrix4(frame),
      rot: quat.clone(),
      vel: vel.clone(),
      spin: spin.clone(),
      invI: new THREE.Vector3(3 / (y * y + z * z), 3 / (x * x + z * z), 3 / (x * x + y * y)),
      still: 0,
      asleep: false,
      age: 0,
      scale: s,
      onMove,
      struck: false,
    };
    mesh.position.copy(b.pos);
    mesh.quaternion.copy(b.rot);
    mesh.scale.setScalar(s);
    this.bind(mesh);
    this.group.add(mesh);
    this.bodies.push(b);
  }

  /** a blast on the field throws shards that already lie around */
  public blast(x: number, y: number, z: number, radius: number) {
    const R = radius * 1.4;
    for (const b of this.bodies) {
      n.set(b.pos.x - x, b.pos.y - y + 0.5, b.pos.z - z);
      const d = n.length();
      if (d > R) continue;
      const k = (1 - d / R) * 9;
      b.vel.addScaledVector(n.divideScalar(Math.max(d, 0.2)), k);
      b.spin.add(t1.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(k * 3));
      b.asleep = false;
      b.still = 0;
    }
  }

  public update(dt: number) {
    if (!this.bodies.length) return;
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      for (const b of this.bodies) if (!b.asleep) this.step(b);
    }
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      b.age += dt;
      const fade = (b.age - REST_TIME) / FADE_TIME;
      if (fade >= 1) {
        this.removeAt(i);
        continue;
      }
      if (b.asleep && fade <= 0) continue;
      if (b.onMove && fade <= 0) {
        b.onMove(b.pos, b.vel, dt, b.struck);
        b.struck = false;
      }
      b.mesh.position.copy(b.pos);
      b.mesh.quaternion.copy(b.rot);
      if (fade > 0) b.mesh.position.y -= fade * fade * (b.half.length() + 0.05); // sinks out of sight
    }
  }

  public clear() {
    for (let i = this.bodies.length - 1; i >= 0; i--) this.removeAt(i);
  }

  private oldest() {
    let k = 0;
    for (let i = 1; i < this.bodies.length; i++) if (this.bodies[i].age > this.bodies[k].age) k = i;
    return k;
  }

  private removeAt(i: number) {
    const b = this.bodies[i];
    this.unbind(b.mesh);
    this.group.remove(b.mesh);
    this.bodies.splice(i, 1);
  }

  private step(b: Body) {
    b.vel.y -= GRAVITY * STEP;
    b.vel.multiplyScalar(1 - 0.12 * STEP);
    b.spin.multiplyScalar(1 - 0.35 * STEP);

    let deepest = 0;
    let hit = 0;
    // two passes: a face landing flat has to agree between its four corners
    if (b.pos.y - b.half.length() < GROUND) {
      for (let pass = 0; pass < 2; pass++) {
        for (let c = 0; c < 8; c++) {
          r.set(c & 1 ? b.half.x : -b.half.x, c & 2 ? b.half.y : -b.half.y, c & 4 ? b.half.z : -b.half.z).applyQuaternion(b.rot);
          const depth = GROUND - (b.pos.y + r.y);
          if (depth <= 0) continue;
          deepest = Math.max(deepest, depth);
          vp.crossVectors(b.spin, r).add(b.vel);
          // normal impulse (mass 1): j = -(1+e) v.n / (1 + n . ((I^-1 (r x n)) x r))
          n.set(0, 1, 0);
          const kn = this.effective(b, n);
          const vn = vp.y;
          if (vn < 0) {
            const e = vn < -0.7 ? RESTITUTION : 0;
            const jn = (-(1 + e) * vn) / kn;
            hit = Math.max(hit, -vn);
            // Coulomb friction against the sliding direction
            t2.set(vp.x, 0, vp.z);
            const slide = t2.length();
            J.set(0, jn, 0);
            if (slide > 1e-4) {
              t2.divideScalar(slide);
              const jt = Math.min(FRICTION * jn, slide / this.effective(b, t2));
              J.addScaledVector(t2, -jt);
            }
            b.vel.add(J);
            t1.crossVectors(r, J);
            b.spin.add(applyInvInertia(b, t1, t2));
          }
        }
      }
      b.pos.y += deepest * 0.35;
    }
    if (hit > 1.2) b.struck = true;
    if (hit > 2.4) this.onImpact?.(b.pos.x, b.pos.z, hit);

    if (this.solid && b.pos.y < 2.8 && b.vel.x * b.vel.x + b.vel.z * b.vel.z > 0.2) {
      const nx = b.pos.x + b.vel.x * STEP;
      const nz = b.pos.z + b.vel.z * STEP;
      if (this.solid(nx, nz) && !this.solid(b.pos.x, b.pos.z)) {
        const across = this.solid(nx, b.pos.z);
        const along = this.solid(b.pos.x, nz);
        if (across || !along) b.vel.x *= -0.35;
        if (along || !across) b.vel.z *= -0.35;
        b.spin.multiplyScalar(0.7);
      }
    }
    b.pos.addScaledVector(b.vel, STEP);
    const w = b.spin.length();
    if (w > 1e-5) {
      dq.setFromAxisAngle(t1.copy(b.spin).divideScalar(w), w * STEP);
      b.rot.premultiply(dq).normalize();
    }
    // asleep after a moment of lying still
    if (deepest > 0 && b.vel.lengthSq() < 0.02 && w < 0.5) {
      b.still += STEP;
      b.vel.multiplyScalar(0.96);
      b.spin.multiplyScalar(0.94);
      if (b.still > 0.35) {
        b.asleep = true;
        b.mesh.position.copy(b.pos);
        b.mesh.quaternion.copy(b.rot);
      }
    } else b.still = Math.max(0, b.still - STEP);
  }

  /** 1 / (mass the ground feels at the corner `r` when it pushes along `dir`) */
  private effective(b: Body, dir: THREE.Vector3) {
    rxd.crossVectors(r, dir);
    return 1 + applyInvInertia(b, rxd, iv).cross(r).dot(dir);
  }
}
