import * as THREE from 'three';
import { loadOptionalGlb } from '../glbWorld';
import { FortificationKit } from '../procedural/fortifications';
import { bakeCentred, loadStreetKit, type StreetPiece } from '../procedural/streetKit';
import { MaterialRegistry } from '../thermalShaders';
import { dressFortKit, loadFobModels } from './fobModels';
import type { FobAssets } from './fobParts';

/** Models the FOB structures are assembled from, loaded once and shared by the battlefield and the hologram */
let fort: FortificationKit | null = null;
let loading: Promise<FobAssets> | null = null;
const fortReg = new MaterialRegistry();

/** the sandbag / gabion / tyre kit the battlefield's own walls use (its materials belong to no registry) */
export const fobFortKit = () => (fort ??= new FortificationKit(fortReg));

function pieceNamed(root: THREE.Object3D, name: string): StreetPiece | null {
  const o = root.getObjectByName(name);
  if (!o) return null;
  const piece = bakeCentred(o, 0, 0);
  // clean concrete blooms under the drone's IR light in night vision: dull it to weathered
  for (const { material } of piece.parts) (material as THREE.MeshStandardMaterial).color?.multiplyScalar(0.32);
  return piece;
}

async function loadTent(): Promise<StreetPiece | null> {
  const gltf = await loadOptionalGlb('tent.glb');
  if (!gltf) return null;
  gltf.scene.updateMatrixWorld(true);
  const g = new THREE.Group();
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || /prost/i.test(m.name)) return; // "prost" is a stray ground card
    const c = new THREE.Mesh(m.geometry, m.material);
    m.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    g.add(c);
  });
  const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  return bakeCentred(g, 0, (7.2 * size.z) / Math.max(size.x, size.z)); // same size as the command tents (glbWorld)
}

export function loadFobAssets(): Promise<FobAssets> {
  loading ??= (async () => {
    const [kit, models, street] = await Promise.all([loadOptionalGlb('fobkit.glb'), loadFobModels(), loadStreetKit().catch(() => null)]);
    dressFortKit(fobFortKit(), models, fortReg);
    const old = models.tents.length ? null : await loadTent();
    const get = (n: string) => (kit ? pieceNamed(kit.scene, n) : null);
    return {
      fort: fobFortKit(),
      tents: models.tents.length ? models.tents : old ? [old] : [],
      twall: get('twall'),
      hedgehogs: [get('hedgehog'), get('hedgehog_b')].filter((p): p is StreetPiece => !!p),
      tetrapod: get('tetrapod'),
      truck: street?.byFile.get('2006_isuzu_elf.glb') ?? null,
    };
  })();
  return loading;
}
