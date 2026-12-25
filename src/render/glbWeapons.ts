import * as THREE from 'three';
import { loadOptionalGlb } from './glbWorld';
import { bakedPair, PLAIN } from './glbSoldier';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';

// The squad's guns (tools/soldiers/weapons.py): one mesh per weapon category plus the M2, each with a `_barrel` mesh of
// its own that heats up. Drawn in the units of buildWeaponMeshV2, which keeps its box guns for when the file is missing.

const guns = new Map<string, THREE.Mesh>();
/** the cold parts look the same on every gun: one material per renderer */
const cold = new WeakMap<MaterialRegistry, DualMaterialPair>();

export async function loadGuns() {
  if (guns.size) return;
  const gltf = await loadOptionalGlb('weapons.glb');
  gltf?.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) guns.set(o.name, o as THREE.Mesh);
  });
}

/** Adds the gun to `parent` and returns its barrel's material, or null when there is no such model */
export function addGun(name: string, parent: THREE.Object3D, reg: MaterialRegistry, barrelTemp: number): DualMaterialPair | null {
  const body = guns.get(name);
  const barrel = guns.get(`${name}_barrel`);
  if (!body || !barrel) return null;
  let shared = cold.get(reg);
  if (!shared) cold.set(reg, (shared = bakedPair(reg, body.material as THREE.Material, PLAIN)));
  const hot = bakedPair(reg, barrel.material as THREE.Material, PLAIN);
  hot.setTemperature(barrelTemp);
  for (const [src, pair] of [[body, shared], [barrel, hot]] as const) {
    const m = src.clone();
    m.castShadow = true;
    m.receiveShadow = true;
    reg.bind(m, pair);
    parent.add(m);
  }
  return hot;
}
