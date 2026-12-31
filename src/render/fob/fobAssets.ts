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

export function loadFobAssets(): Promise<FobAssets> {
  loading ??= (async () => {
    const [kit, models, street] = await Promise.all([loadOptionalGlb('fobkit.glb'), loadFobModels(), loadStreetKit().catch(() => null)]);
    dressFortKit(fobFortKit(), models, fortReg);
    const get = (n: string) => (kit ? pieceNamed(kit.scene, n) : null);
    return {
      fort: fobFortKit(),
      tents: models.tents,
      twall: get('twall'),
      hedgehogs: [get('hedgehog'), get('hedgehog_b')].filter((p): p is StreetPiece => !!p),
      tetrapod: get('tetrapod'),
      truck: street?.byFile.get('2006_isuzu_elf.glb') ?? null,
    };
  })();
  return loading;
}
