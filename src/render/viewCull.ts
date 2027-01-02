import * as THREE from 'three';
import { SUN_OFFSET } from './thermalShaders';

// ============================================================================
// DRAW ONLY WHAT THE CAMERA SEES. three.js culls whole meshes, but a map is built from InstancedMesh: "every tree" is
// one mesh, so one tree in the picture used to draw all of them, in every pass. Here each single copy is tested, and
// so is each infected (their meshes opt out of three's own test, which cannot follow a skeleton).
//
// Kept: what is in the picture, and what is outside it but throws a shadow into it (sun, or a blast nearby).
// Nothing on screen may change; docs/ARCHITECTURE.md says how that is checked.
//
// Only drawing sees the short list. begin() puts it in, end() puts the full one back, so nav baking, bullet cover and
// whoever else reads `instanceMatrix` / `count` never notices. A mesh that sets frustumCulled = false is left alone.
// ============================================================================

/** nothing worth drawing lies below this */
const FLOOR = -6;
/** metres added round the picture: wind, soft shadow edges, and room for the camera to drift before the next sort */
const MARGIN = 3;
/** metres from a bone to the furthest skin or gear round it, for a creature of scale 1 */
const FLESH = 1.3;

const SUN = SUN_OFFSET.clone().normalize();

interface Copies {
  mesh: THREE.InstancedMesh;
  /** every copy, as its owner wrote it */
  full: THREE.InstancedBufferAttribute;
  /** the ones to draw, packed to the front */
  drawn: THREE.InstancedBufferAttribute;
  /** x, y, z, radius per copy, in the world */
  balls: Float32Array;
  /** which copies `drawn` holds */
  picked: Int32Array;
  n: number;
  count: number;
  version: number;
  world: THREE.Matrix4;
  sorted: number;
}

export interface CullOptions {
  /** does the sun throw shadows at this quality? */
  sun: boolean;
  /** a blast that is throwing shadows right now */
  blast: { x: number; y: number; z: number; reach: number } | null;
  /** groups whose children are one skinned creature each */
  creatures: readonly THREE.Object3D[];
}

export class ViewCuller {
  /** off: draw everything, as before (for comparing pictures and frame times) */
  public enabled = true;

  private known = new WeakMap<THREE.InstancedMesh, Copies>();
  private live: Copies[] = [];
  private hidden: THREE.Object3D[] = [];
  private skeletons = new WeakMap<THREE.Object3D, THREE.Skeleton | null>();
  private open = false;
  private autoWorld = true;
  private scene: THREE.Scene | null = null;

  /** the picture plus MARGIN, as it was when the copies were last sorted */
  private planes = Array.from({ length: 6 }, () => new THREE.Plane());
  private frustum = new THREE.Frustum(...this.planes);
  private viewProj = new THREE.Matrix4();
  private sortId = 0;
  private sun = false;
  private blast: CullOptions['blast'] = null;

  /** call right before drawing; always pair it with end() */
  public begin(scene: THREE.Scene, camera: THREE.PerspectiveCamera, opts: CullOptions) {
    if (!this.enabled || this.open) return;
    this.open = true;
    this.scene = scene;
    camera.updateMatrixWorld();
    // once here instead of once in every pass
    scene.updateMatrixWorld();
    this.autoWorld = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;

    this.aim(camera, opts);
    for (const o of scene.children) if (!opts.creatures.includes(o)) this.visit(o);
    for (const group of opts.creatures) if (group.visible) for (const c of group.children) this.creature(c);
  }

  public end() {
    if (!this.open) return;
    this.open = false;
    this.scene!.matrixWorldAutoUpdate = this.autoWorld;
    for (const c of this.live) {
      c.mesh.instanceMatrix = c.full;
      c.mesh.count = c.count;
    }
    for (const o of this.hidden) o.visible = true;
    this.live.length = this.hidden.length = 0;
  }

  /** sort again only when the picture has moved out of the margin, or the shadows have changed */
  private aim(camera: THREE.PerspectiveCamera, opts: CullOptions) {
    const a = this.blast;
    const b = opts.blast;
    const same = this.sortId > 0 && this.sun === opts.sun && (a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.z === b.z && a.reach === b.reach));
    if (same && this.stillCovered(camera)) return;
    this.sun = opts.sun;
    this.blast = b && { ...b };
    this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of this.planes) p.constant += MARGIN;
    this.sortId++;
  }

  /** is everything the camera sees above FLOOR still inside the planes of the last sort? Its corners are enough */
  private stillCovered(camera: THREE.PerspectiveCamera) {
    const eye = _eye.setFromMatrixPosition(camera.matrixWorld);
    for (let i = 0; i < 4; i++) {
      const far = _far.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 1).unproject(camera);
      if (far.y < FLOOR && eye.y > FLOOR) far.lerp(eye, (FLOOR - far.y) / (eye.y - far.y));
      // half a metre is kept back, for the wind
      const near = _near.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, -1).unproject(camera);
      for (const p of this.planes) if (p.distanceToPoint(far) < 0.5 || p.distanceToPoint(near) < 0.5) return false;
    }
    return true;
  }

  private sees(x: number, y: number, z: number, r: number) {
    // a shadow runs from the thing to the ground, away from the sun
    const t = this.sun && y > FLOOR ? (y - FLOOR) / SUN.y : 0;
    let inside = true;
    for (const { normal: n, constant } of this.planes) {
      const d = n.x * x + n.y * y + n.z * z + constant;
      if (d < -r && d - t * (n.x * SUN.x + n.y * SUN.y + n.z * SUN.z) < -r) {
        inside = false;
        break;
      }
    }
    if (inside) return true;
    const b = this.blast;
    return !!b && (x - b.x) ** 2 + (y - b.y) ** 2 + (z - b.z) ** 2 < (b.reach + r) ** 2;
  }

  private visit(o: THREE.Object3D) {
    if (!o.visible) return;
    const mesh = o as THREE.InstancedMesh;
    if (mesh.isInstancedMesh && mesh.frustumCulled && mesh.count > 0) this.copies(mesh);
    for (const c of o.children) this.visit(c);
  }

  private copies(mesh: THREE.InstancedMesh) {
    let c = this.known.get(mesh);
    if (!c) {
      if (mesh.instanceColor || mesh.morphTexture || Object.values(mesh.geometry.attributes).some((a) => (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute)) return;
      c = this.add(mesh);
    }
    const { full } = c;
    if (c.version !== full.version || c.count !== mesh.count || !c.world.equals(mesh.matrixWorld)) this.measure(c);
    if (c.sorted !== this.sortId) this.sort(c);
    this.live.push(c);
    if (!c.n) {
      mesh.visible = false;
      this.hidden.push(mesh);
      return;
    }
    mesh.instanceMatrix = c.drawn;
    mesh.count = c.n;
  }

  private add(mesh: THREE.InstancedMesh): Copies {
    const full = mesh.instanceMatrix;
    const size = full.count;
    const drawn = new THREE.InstancedBufferAttribute(new Float32Array(size * 16), 16).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const c: Copies = {
      mesh, full, drawn,
      balls: new Float32Array(size * 4),
      picked: new Int32Array(size).fill(-1),
      n: 0, count: 0, version: -1, world: new THREE.Matrix4(), sorted: -1,
    };
    this.known.set(mesh, c);
    // three.js frees the GPU buffer of whatever instanceMatrix is at that moment: that has to be the one it drew
    mesh.addEventListener('dispose', () => {
      mesh.instanceMatrix = drawn;
      this.known.delete(mesh);
    });
    return c;
  }

  private measure(c: Copies) {
    const { mesh, full, balls } = c;
    c.version = full.version;
    c.count = mesh.count;
    c.world.copy(mesh.matrixWorld);
    c.sorted = -1;
    c.picked.fill(-1);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const ball = mesh.geometry.boundingSphere!;
    for (let i = 0; i < c.count; i++) {
      _m.fromArray(full.array, i * 16).premultiply(c.world);
      _ball.copy(ball).applyMatrix4(_m);
      _ball.center.toArray(balls, i * 4);
      balls[i * 4 + 3] = _ball.radius;
    }
  }

  private sort(c: Copies) {
    const { balls, picked, full, drawn } = c;
    const from = full.array as Float32Array;
    const to = drawn.array as Float32Array;
    let n = 0;
    let changed = false;
    for (let i = 0; i < c.count; i++) {
      const k = i * 4;
      const r = balls[k + 3];
      // scaled to nothing = taken away by its owner
      if (r === 0 || !this.sees(balls[k], balls[k + 1], balls[k + 2], r)) continue;
      if (picked[n] !== i) {
        picked[n] = i;
        changed = true;
        for (let j = 0; j < 16; j++) to[n * 16 + j] = from[i * 16 + j];
      }
      n++;
    }
    c.n = n;
    c.sorted = this.sortId;
    if (!changed) return;
    // a longer list that was never drawn may still be waiting to go up
    const waiting = drawn.updateRanges[0]?.count ?? 0;
    drawn.clearUpdateRanges();
    drawn.addUpdateRange(0, Math.max(waiting, n * 16));
    drawn.needsUpdate = true;
  }

  private creature(root: THREE.Object3D) {
    if (!root.visible) return;
    let sk = this.skeletons.get(root);
    if (sk === undefined) {
      sk = null;
      root.traverse((o) => {
        const s = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh).skeleton : null;
        if (s && (!sk || s.bones.length > sk.bones.length)) sk = s;
      });
      this.skeletons.set(root, sk);
    }
    if (!sk) return;
    // by its bones, not its root: a thrown body can lie metres from where it was hit
    _box.makeEmpty();
    for (const b of sk.bones) _box.expandByPoint(_eye.setFromMatrixPosition(b.matrixWorld));
    _box.getBoundingSphere(_ball);
    if (this.sees(_ball.center.x, _ball.center.y, _ball.center.z, _ball.radius + FLESH * Math.max(1, root.scale.x))) return;
    root.visible = false;
    this.hidden.push(root);
  }
}

const _eye = new THREE.Vector3();
const _far = new THREE.Vector3();
const _near = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _ball = new THREE.Sphere();
const _box = new THREE.Box3();
