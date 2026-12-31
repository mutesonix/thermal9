import * as THREE from 'three';
import type { BloodField } from './fx/blood';
import type { Ragdoll } from './fx/ragdoll';

// ============================================================================
// THE FALLEN: bodies of soldiers and infected from the shot that killed them until they are cleared away. Each one
// falls as a ragdoll (fx/ragdoll.ts), bleeds, gets a pool under it, cools down and finally sinks out of sight.
// ============================================================================

export interface FallenBody {
  root: THREE.Object3D;
  doll: Ragdoll;
  /** 1 = a grown man */
  size: number;
  /** seconds on the road */
  life: number;
  /** 1 = as warm as in life, falling toward 0 */
  cool?: (heat: number) => void;
  /** give the body back to its pool */
  release: () => void;
}
interface Lying extends FallenBody {
  age: number;
  pooled: boolean;
}

const SINK = 3;

export class FallenBodies {
  private bodies: Lying[] = [];

  constructor(
    private blood: BloodField,
    private cap: number
  ) {}

  public add(b: FallenBody, dx: number, dz: number) {
    this.bodies.push({ ...b, age: 0, pooled: false });
    // over the limit the oldest starts to go
    const over = this.bodies.length - this.cap;
    for (let i = 0; i < over; i++) this.bodies[i].age = Math.max(this.bodies[i].age, this.bodies[i].life - SINK);
    if (this.bodies.length > this.cap * 1.5) this.drop(0);
    const { doll, size } = b;
    let done = false;
    const release = b.release;
    this.bodies[this.bodies.length - 1].release = () => {
      done = true;
      release();
    };
    this.blood.bleed((out) => !done && !!out.copy(doll.joint('Spine2')), new THREE.Vector3(dx * 0.8, 0.5, dz * 0.8), 1.7, 26 * size);
  }

  public update(dt: number) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.drop(i);
        continue;
      }
      b.doll.update(dt);
      if (!b.pooled && b.age > 0.85) {
        b.pooled = true;
        const chest = b.doll.joint('Spine2');
        const hips = b.doll.joint('Hips');
        this.blood.pool(chest.x * 0.8 + hips.x * 0.2, chest.z * 0.8 + hips.z * 0.2, 2.1 * b.size);
      }
      b.cool?.(Math.exp(-b.age / 15));
      const sink = (b.age - (b.life - SINK)) / SINK;
      b.root.position.y = sink > 0 ? -sink * sink * 0.5 * b.size : 0;
    }
  }

  /** a blast throws the bodies that already lie there */
  public blast(x: number, z: number, radius: number) {
    for (const b of this.bodies) b.doll.blast(x, z, radius);
  }

  public clear() {
    while (this.bodies.length) this.drop(0);
  }

  private drop(i: number) {
    const [b] = this.bodies.splice(i, 1);
    b.root.position.y = 0;
    b.doll.restore();
    b.release();
  }
}
