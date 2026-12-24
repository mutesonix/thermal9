import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, type ArenaLayout, type Block } from '../../game/arena';
import { NARROW, type FuelDrum } from '../../game/districts';
import type { Alley } from '../../game/nav';
import type { MaterialRegistry } from '../thermalShaders';
import { arenaTextures, boxProjectUVs, detailedPair } from './arenaTextures';
import { buildArenaMeshes } from './arenaMesh';
import { addContainers, DressingBuilder } from './streetDressing';
import type { CityKit } from './cityKit';

// What a district's rule puts on the FOB avenue (game/districts.ts): the narrow alley's two walls of shophouses
// and containers, and the industrial estate's fuel drums. Built when the district starts, gone when it ends.

export interface NarrowStreet {
  group: THREE.Group;
  /** footprints for the nav grid: the houses are instanced panels, which it cannot read by itself */
  quads: number[][];
  dispose: () => void;
}

/**
 * Shophouses and containers down both sides of the avenue, leaving NARROW.ROAD_HALF_W either way. Alley mouths stay
 * open, and a wreck already standing there is left as part of the wall.
 */
export function buildNarrowStreet(seed: number, alleys: readonly Alley[], reg: MaterialRegistry, kit: CityKit | null, wreckAt: (x: number, z: number, r: number) => boolean): NarrowStreet {
  const R = rng(seed ^ 0x5a1e);
  const inner = NARROW.ROAD_HALF_W;
  const blocks: Block[] = [];
  const open = (side: number, z0: number, z1: number) => !alleys.some((a) => a.side === side && z1 > a.z - a.halfW - 1 && z0 < a.z + a.halfW + 1);
  for (const side of [-1, 1] as const) {
    let z = -8;
    while (z > -126) {
      const house = z < -20 && R.chance(0.6);
      const d = house ? 8 + 2 * Math.floor(R.range(0, 3)) : 6.1;
      const w = house ? 6 : 2.5;
      const zc = z - d / 2;
      const x = side * (inner + w / 2 + (house ? 0 : R.range(0, 0.25)));
      if (!open(side, zc - d / 2, zc + d / 2)) {
        z -= 1;
        continue;
      }
      if (wreckAt(x, zc, house ? 3.2 : 1.6)) {
        z -= 1.5;
        continue;
      }
      if (house) blocks.push({ kind: 'bldg', x, z: zc, w, d, h: R.chance(0.35) ? 9 : 6, faces: side > 0 ? 2 : 1, style: Math.floor(R.range(0, 3)), seed: Math.floor(R.next() * 1e6) });
      else {
        blocks.push({ kind: 'container', x, z: zc, w, d, h: 2.6, rot: R.range(-0.04, 0.04) });
        // a second row behind closes the view, sometimes a third on top
        blocks.push({ kind: 'container', x: x + side * 2.75, z: zc + R.range(-0.6, 0.6), w, d, h: R.chance(0.45) ? 5.2 : 2.6, rot: R.range(-0.03, 0.03) });
      }
      z -= d + (house ? 0.15 : R.range(0.2, 0.7));
    }
  }
  const none = { x0: 0, x1: 0, z0: 0, z1: 0 };
  const layout: ArenaLayout = { kind: 'street', seed, walk: [], route: [], routeLen: 0, spawns: [], blocks: blocks.filter((b) => b.kind === 'bldg'), bounds: none, strips: [], extraction: null };
  const meshes = buildArenaMeshes(layout, reg, kit);
  meshes.group.name = 'DistrictStreet';
  // the same corrugated containers as the walled compound's yards
  const boxes: number[][][] = [[], [], []];
  for (const b of blocks) if (b.kind === 'container') for (let y = 0; y < b.h - 1; y += 2.6) boxes[Math.floor(R.next() * 3)].push([b.x, y, b.z, (b.rot ?? 0) + (y ? R.range(-0.03, 0.03) : 0), b.w / 2.4, 1, b.d / 6]);
  const yard = new DressingBuilder(reg, 'DistrictContainers');
  addContainers(yard, boxes, () => R.next());
  meshes.group.add(yard.group);
  return {
    group: meshes.group,
    quads: blocks.map((b) => {
      const cos = Math.cos(b.rot ?? 0);
      const sin = Math.sin(b.rot ?? 0);
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => {
        const lx = (u * b.w) / 2;
        const lz = (v * b.d) / 2;
        return [b.x + lx * cos + lz * sin, b.z - lx * sin + lz * cos];
      });
    }),
    dispose: () => {
      yard.dispose();
      meshes.dispose();
    },
  };
}

/** Clusters of fuel drums on a pallet; they stand a little warmer than the road, so they read on thermal */
export class DrumField {
  readonly group = new THREE.Group();
  private steel: THREE.InstancedMesh;
  private wood: THREE.InstancedMesh;
  private readonly d = new THREE.Object3D();

  constructor(reg: MaterialRegistry) {
    const drum = (x: number, z: number, lie = false) => {
      const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.29, 0.29, 0.86, 18)];
      // rolling hoops, rims and the filler cap
      for (const y of [-0.15, 0.15]) parts.push(new THREE.TorusGeometry(0.292, 0.016, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0));
      for (const y of [-0.43, 0.43]) parts.push(new THREE.TorusGeometry(0.285, 0.02, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0));
      parts.push(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8).translate(0.17, 0.445, 0));
      const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
      if (lie) g.rotateZ(Math.PI / 2).translate(x, 0.3, z);
      else g.translate(x, 0.6, z);
      return g;
    };
    const steel = mergeGeometries([drum(-0.33, -0.33), drum(0.33, -0.33), drum(-0.33, 0.33), drum(0.33, 0.33), drum(0.2, 1.15, true)])!;
    const planks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) planks.push(new THREE.BoxGeometry(1.4, 0.03, 0.17).translate(0, 0.145, -0.58 + i * 0.232));
    for (const x of [-0.6, 0, 0.6]) planks.push(new THREE.BoxGeometry(0.1, 0.12, 1.36).translate(x, 0.065, 0));
    const wood = mergeGeometries(planks.map((p) => p.toNonIndexed()))!;
    boxProjectUVs(steel, 1.2);
    boxProjectUVs(wood, 1.2);
    const tx = arenaTextures();
    const steelPair = detailedPair(reg.createDualMaterial({ temp: 0.5, nvgColor: 0x7a3a2c, roughness: 0.55, metalness: 0.4, noiseScale: 1.5, noiseAmp: 0.05, solar: 0.06 }), tx.metal, 0.3, 0.15);
    const woodPair = reg.createDualMaterial({ temp: 0.24, nvgColor: 0x4a4434, roughness: 0.9 });
    this.steel = new THREE.InstancedMesh(steel, steelPair.thermal, 8);
    this.wood = new THREE.InstancedMesh(wood, woodPair.thermal, 8);
    for (const [m, p] of [[this.steel, steelPair], [this.wood, woodPair]] as const) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      reg.bind(m, p);
      this.group.add(m);
    }
    this.group.name = 'FuelDrums';
  }

  sync(drums: readonly FuelDrum[]) {
    const n = Math.min(8, drums.length);
    this.group.visible = n > 0;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      this.d.position.set(drums[i].x, 0, drums[i].z);
      this.d.rotation.set(0, drums[i].yaw, 0);
      this.d.updateMatrix();
      this.steel.setMatrixAt(i, this.d.matrix);
      this.wood.setMatrixAt(i, this.d.matrix);
    }
    for (const m of [this.steel, this.wood]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
