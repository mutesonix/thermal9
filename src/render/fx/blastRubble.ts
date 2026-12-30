// What a big blast rips out of the road: lumps of asphalt and concrete and a few glowing splinters of the shell. They are
// rigid bodies of the DebrisField (debris.ts), so they tumble, bounce, slide and stay on the ground, and the next blast
// throws them again.
import * as THREE from 'three';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import type { DebrisField, ShardShape } from './debris';

/** a broken lump: a box with its corners knocked in, no two alike */
function lump(x: number, y: number, z: number, seed: number): ShardShape {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const box = new THREE.BoxGeometry(x, y, z, 2, 1, 2);
  const p = box.attributes.position;
  const moved = new Map<string, THREE.Vector3>();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let to = moved.get(key);
    if (!to) moved.set(key, (to = new THREE.Vector3(v.x * (0.55 + 0.5 * rnd()), v.y * (0.6 + 0.45 * rnd()), v.z * (0.55 + 0.5 * rnd()))));
    p.setXYZ(i, to.x, to.y, to.z);
  }
  const geometry = box.toNonIndexed(); // hard broken faces
  box.dispose();
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -centre.y, -centre.z);
  return { geometry, centre: new THREE.Vector3(), half: geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5) };
}

export class BlastRubble {
  private shapes = [lump(1, 0.42, 0.8, 3), lump(0.8, 0.6, 0.7, 17), lump(1.2, 0.34, 0.6, 41), lump(0.6, 0.5, 0.6, 77), lump(0.9, 0.3, 1, 131)];
  private splinter = lump(1, 0.16, 0.3, 211);
  private stone: DualMaterialPair[];
  private hot: DualMaterialPair;

  constructor(reg: MaterialRegistry, private field: DebrisField) {
    this.stone = [
      reg.createDualMaterial({ temp: 0.34, nvgColor: 0x2b2a28, roughness: 0.95, noiseScale: 6, noiseAmp: 0.12 }),
      reg.createDualMaterial({ temp: 0.44, nvgColor: 0x5a564e, roughness: 0.95, noiseScale: 6, noiseAmp: 0.12 }),
    ];
    this.hot = reg.createDualMaterial({ temp: 0.95, nvgColor: 0x3a2a20, nvgEmissive: 0xff5a14, nvgEmissiveIntensity: 1.4, roughness: 0.6 });
  }

  /** `big`: size of the largest lumps, 1 = a heavy round; `spread`: how far out they start, share of the radius; `follow` is told where each big piece is while it moves (for its dust trail) */
  throw(x: number, z: number, radius: number, count: number, speed: number, o: { big: number; spread: number }, follow: (p: THREE.Vector3, vel: THREE.Vector3, dt: number) => void) {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const frame = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const splinter = i % 6 === 5;
      const shape = splinter ? this.splinter : this.shapes[Math.floor(Math.random() * this.shapes.length)];
      // a few big slabs, many small lumps
      const size = splinter ? rnd(0.12, 0.26) : 0.1 + 0.02 * o.big + 0.62 * o.big * Math.random() ** 2.6;
      const a = Math.random() * Math.PI * 2;
      const off = rnd(0.1, o.spread * radius);
      frame.compose(new THREE.Vector3(x + Math.cos(a) * off, 0.25 + size * 0.5, z + Math.sin(a) * off), q.random(), new THREE.Vector3(size, size, size));
      const mesh = new THREE.Mesh(shape.geometry);
      mesh.userData.pair = splinter ? this.hot : this.stone[i % 2];
      // light pieces fly further
      const v = (splinter ? rnd(8, 17) : rnd(3.5, 9.5) / (0.65 + size)) * Math.sqrt(radius / 6) * speed;
      const up = rnd(0.55, 1.25);
      const vel = new THREE.Vector3(Math.cos(a) * Math.cos(up) * v, Math.sin(up) * v, Math.sin(a) * Math.cos(up) * v);
      const spin = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(5 / (0.25 + size));
      this.field.add(shape, mesh, frame, vel, spin, size > 0.3 ? (p, m, dt) => follow(p, m, dt) : undefined);
    }
  }

  dispose() {
    for (const s of [...this.shapes, this.splinter]) s.geometry.dispose();
  }
}
