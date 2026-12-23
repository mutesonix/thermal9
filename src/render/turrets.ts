import * as THREE from 'three';
import type { TurretId } from '../config/fob';
import type { TurretEntity } from '../game/types';
import { createMuzzleFlashGroup, jitterMuzzleFlash } from './fx/gunfx';
import { loadOptionalGlb, pairWithOriginal } from './glbWorld';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';

/**
 * The engineer's turrets. Models: public/models/src/turrets/*.glb, made in Blender by tools/turrets.
 * Each file has the nodes `base` (stands still), `head` (turns to the target) and `gun` (child of head, recoils).
 * Without the files the old box shapes are drawn.
 */
interface Look {
  file: string;
  /** how far the gun jumps back (m) and how fast it runs forward again */
  kick: number;
  settle: number;
  /** gun temperature: at rest, and added while firing */
  cold: number;
  heat: number;
  /** seconds a flash stays lit after a shot */
  flash: number;
  flashScale: number;
}
const LOOKS: Record<TurretId, Look> = {
  SENTRY: { file: 'turrets/sentry.glb', kick: 0.035, settle: 22, cold: 0.4, heat: 0.45, flash: 0.045, flashScale: 0.8 },
  CANNON: { file: 'turrets/cannon.glb', kick: 0.26, settle: 8, cold: 0.4, heat: 0.42, flash: 0.07, flashScale: 1.1 },
  // the pods themselves stay cool: only the tubes' breath warms them
  ROCKET: { file: 'turrets/rocket.glb', kick: 0.05, settle: 9, cold: 0.4, heat: 0.05, flash: 0.09, flashScale: 0.75 },
};
/** how strongly the painted texture shows in the thermal picture, and its middle grey */
const DETAIL = 0.6;
const DETAIL_MID = 0.13;

export interface TurretRig {
  type: TurretId;
  root: THREE.Group;
  head: THREE.Object3D;
  gun: THREE.Object3D;
  gunRestZ: number;
  gunPair: DualMaterialPair;
  flash: THREE.Group;
}

export class TurretField {
  private templates: Partial<Record<TurretId, THREE.Group>> = {};
  private bodyPair: DualMaterialPair;
  private rigs = new Map<number, TurretRig>();
  /** dismantled turrets wait here for the next one of their type */
  private spare: TurretRig[] = [];

  constructor(
    private scene: THREE.Scene,
    private reg: MaterialRegistry,
    private muzzleOf: (type: TurretId) => { y: number; fwd: number; side: number }
  ) {
    this.bodyPair = reg.createDualMaterial({ temp: 0.35, nvgColor: 0x4a524a, roughness: 0.6, metalness: 0.4, noiseAmp: 0.03 });
  }

  public async load() {
    await Promise.all(
      (Object.keys(LOOKS) as TurretId[]).map(async (type) => {
        const gltf = await loadOptionalGlb(LOOKS[type].file);
        if (!gltf) return;
        if (['base', 'head', 'gun'].some((n) => !gltf.scene.getObjectByName(n))) {
          console.warn(`[GLB] ${LOOKS[type].file} is not a turret model`);
          return;
        }
        gltf.scene.traverse((o) => {
          const std = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          // clean paint blooms under the drone's IR light in night vision
          if (std?.isMeshStandardMaterial) std.color.setScalar(0.42);
        });
        this.templates[type] = gltf.scene;
      })
    );
    // a loaded save may have put box turrets up before the models arrived
    for (const rig of this.rigs.values()) this.free(rig);
    this.rigs.clear();
  }

  public build(type: TurretId): TurretRig {
    const look = LOOKS[type];
    const gunPair = this.reg.createDualMaterial({ temp: look.cold, nvgColor: 0x2c312c, roughness: 0.5, metalness: 0.6, noiseAmp: 0.03 });
    const root = new THREE.Group();
    const template = this.templates[type];
    let head: THREE.Object3D;
    let gun: THREE.Object3D;
    if (template) {
      const model = template.clone(true);
      root.add(model);
      head = model.getObjectByName('head')!;
      gun = model.getObjectByName('gun')!;
      const ofGun = new Set<THREE.Object3D>();
      gun.traverse((o) => ofGun.add(o));
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const pair = pairWithOriginal(ofGun.has(o) ? gunPair : this.bodyPair, mesh.material as THREE.Material, DETAIL);
        pair.thermal.uniforms.uDetailMid.value = DETAIL_MID;
        mesh.castShadow = mesh.receiveShadow = true;
        this.reg.bind(mesh, pair);
      });
    } else {
      ({ head, gun } = this.boxes(type, root, gunPair));
    }
    const m = this.muzzleOf(type);
    const flash = createMuzzleFlashGroup();
    flash.visible = false;
    head.updateWorldMatrix(true, false);
    flash.position.copy(head.worldToLocal(new THREE.Vector3(m.side, m.y, m.fwd)));
    head.add(flash);
    return { type, root, head, gun, gunRestZ: gun.position.z, gunPair, flash };
  }

  public sync(turrets: readonly TurretEntity[]) {
    const seen = new Set<number>();
    for (const t of turrets) {
      seen.add(t.id);
      const look = LOOKS[t.type];
      let rig = this.rigs.get(t.id);
      if (!rig) {
        const i = this.spare.findIndex((r) => r.type === t.type);
        rig = i >= 0 ? this.spare.splice(i, 1)[0] : this.build(t.type);
        this.scene.add(rig.root);
        this.rigs.set(t.id, rig);
      }
      rig.root.position.set(t.x, 0, t.z);
      rig.head.rotation.y = t.yaw;
      rig.gun.position.z = rig.gunRestZ - look.kick * Math.exp(-t.flash * look.settle);
      // the barrel glows while it works and cools off between bursts
      rig.gunPair.setTemperature(look.cold + look.heat * Math.exp(-t.flash * 0.6));
      rig.flash.visible = t.flash < look.flash;
      if (rig.flash.visible) {
        const side = this.muzzleOf(t.type).side;
        rig.flash.position.x = side * (t.barrel ?? 1);
        jitterMuzzleFlash(rig.flash, t.type !== 'SENTRY');
        rig.flash.scale.multiplyScalar(look.flashScale);
      }
    }
    for (const [id, rig] of this.rigs) {
      if (seen.has(id)) continue;
      this.scene.remove(rig.root);
      this.spare.push(rig);
      this.rigs.delete(id);
    }
  }

  /** take a rig out for good; its geometry belongs to the model file */
  private free(rig: TurretRig) {
    this.scene.remove(rig.root);
    rig.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) this.reg.unbind(o as THREE.Mesh);
    });
  }

  private boxes(type: TurretId, root: THREE.Group, gunPair: DualMaterialPair) {
    const mk = (geo: THREE.BufferGeometry, pair: DualMaterialPair, x: number, y: number, z: number, parent: THREE.Object3D) => {
      const mesh = new THREE.Mesh(geo, pair.thermal);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.reg.bind(mesh, pair);
      parent.add(mesh);
    };
    const body = this.bodyPair;
    mk(new THREE.CylinderGeometry(0.75, 0.9, 0.35, 10), body, 0, 0.17, 0, root);
    mk(new THREE.CylinderGeometry(0.12, 0.16, 1.7, 8), body, 0, 1.1, 0, root);
    const head = new THREE.Group();
    head.position.y = 2.0;
    root.add(head);
    const gun = new THREE.Group();
    head.add(gun);
    if (type === 'ROCKET') {
      mk(new THREE.BoxGeometry(1.1, 0.75, 1.3), body, 0, 0.05, 0, head);
      for (let i = 0; i < 6; i++) mk(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8).rotateX(Math.PI / 2), gunPair, -0.33 + (i % 3) * 0.33, -0.13 + Math.floor(i / 3) * 0.36, 0.67, gun);
    } else if (type === 'CANNON') {
      mk(new THREE.BoxGeometry(0.85, 0.55, 1.0), body, 0, 0.05, 0, head);
      mk(new THREE.CylinderGeometry(0.07, 0.09, 2.4, 8).rotateX(Math.PI / 2), gunPair, 0, 0.05, 1.7, gun);
    } else {
      mk(new THREE.BoxGeometry(0.45, 0.35, 0.95), body, 0, 0.05, 0, head);
      mk(new THREE.CylinderGeometry(0.04, 0.05, 0.8, 8).rotateX(Math.PI / 2), gunPair, 0, 0.05, 0.85, gun);
    }
    return { head, gun };
  }
}
