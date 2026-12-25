import * as THREE from 'three';
import { createMuzzleFlashGroup } from './fx/gunfx';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ENEMIES, type EnemyTypeId, type WeaponCategory } from '../config/balance';
import type { EnemyEntity, WeaponInstance } from '../game/types';
import { addGun } from './glbWeapons';
import type { DualMaterialPair, MaterialRegistry } from './thermalShaders';

// ============================================================================
// PROCEDURAL V3 ARTICULATED MODELS (Tactical Stances, Multi-Joint Zombies,
// Multi-Fin Muzzle Flash & Collapsed Corpses) + GLB HOOK
// ============================================================================

export function createBeveledPlate(width: number, height: number, depth: number, bevel = 0.03): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(bevel, hw * 0.4, hh * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel * 0.8,
    bevelSize: bevel * 0.8,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function createFastHelmetGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.23),
    new THREE.Vector2(0.11, 0.22),
    new THREE.Vector2(0.18, 0.16),
    new THREE.Vector2(0.21, 0.05),
    new THREE.Vector2(0.195, -0.02),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

/** Multi-fin star/cone muzzle blast + side compensator gas plumes */
/** Superseded by fx/gunfx.ts (textured birdcage flash); kept for reference / Model Lab */
export function createMuzzleFlashGroupLegacy(): THREE.Group {
  const grp = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffefc8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Forward tapered blast cone
  const coneGeo = new THREE.ConeGeometry(0.16, 0.72, 6, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, 0.36);
  const cone = new THREE.Mesh(coneGeo, flameMat);
  grp.add(cone);

  // Crossed star fins (3 intersecting planes)
  const finGeo = new THREE.PlaneGeometry(0.42, 0.62);
  finGeo.rotateX(Math.PI / 2);
  finGeo.translate(0, 0, 0.26);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(finGeo, coreMat);
    fin.rotation.z = (i * Math.PI) / 3;
    grp.add(fin);
  }

  // Side compensator gas vents
  const sideGeo = new THREE.ConeGeometry(0.075, 0.34, 5, 1, true);
  const leftVent = new THREE.Mesh(sideGeo, flameMat);
  leftVent.rotation.z = Math.PI / 2;
  leftVent.position.set(-0.18, 0, 0.05);
  grp.add(leftVent);

  const rightVent = new THREE.Mesh(sideGeo, flameMat);
  rightVent.rotation.z = -Math.PI / 2;
  rightVent.position.set(0.18, 0, 0.05);
  grp.add(rightVent);

  grp.visible = false;
  return grp;
}

export interface OperatorRig {
  root: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  weaponPivot: THREE.Group;
  weaponGroup: THREE.Group | null;
  barrelPair: DualMaterialPair | null;
  flashGroup: THREE.Group;
  tripodGroup: THREE.Group;
  currentWeaponSig: string;
  currentYaw: number;
  muzzleZ: number;
  /** skinned Mixamo soldier (glbSoldier.ts); undefined = procedural rig */
  skin?: import('./glbSoldier').SoldierBody;
}

/** Rig shell for the skinned soldier: the body comes from GlbSoldierKit.create, the weapon floats between the hands */
export function createSkinnedOperatorShell(mats: SharedModelMaterials, reg: MaterialRegistry): OperatorRig {
  const root = new THREE.Group();
  const weaponPivot = new THREE.Group();
  root.add(weaponPivot);
  const flashGroup = createMuzzleFlashGroup();
  weaponPivot.add(flashGroup);
  const tripodGroup = new THREE.Group();
  tripodGroup.visible = false;
  const legGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.45, 6);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const leg = addBoundMesh(tripodGroup, legGeo, mats.weaponBody, reg);
    leg.position.set(Math.sin(ang) * 0.42, 0.65, Math.cos(ang) * 0.42 + 0.72);
    leg.rotation.z = -Math.sin(ang) * 0.42;
    leg.rotation.x = Math.cos(ang) * 0.42;
  }
  root.add(tripodGroup);
  return {
    root,
    upperBody: new THREE.Group(),
    headGroup: new THREE.Group(),
    weaponPivot,
    weaponGroup: null,
    barrelPair: null,
    flashGroup,
    tripodGroup,
    currentWeaponSig: '',
    currentYaw: Math.PI,
    muzzleZ: 1.4,
  };
}

export interface SharedModelMaterials {
  soldierSkin: DualMaterialPair; // temp 0.95 (face/neck/hands)
  soldierTorso: DualMaterialPair; // temp 0.64
  soldierGear: DualMaterialPair; // temp 0.44 (plate carrier, helmet, pack, pants)
  soldierDarkGear: DualMaterialPair; // temp 0.34 (boots, kneepads, headset, NVG)
  weaponBody: DualMaterialPair; // temp 0.30
  zombieSkin: DualMaterialPair; // temp 0.56
  zombieClothes: DualMaterialPair; // temp 0.42
  zombiePants: DualMaterialPair; // temp 0.38
  zombieArmor: DualMaterialPair; // temp 0.33
  acidSac: DualMaterialPair; // temp 0.94 (thermal weak point, restrained NVG glow)
  bossCore: DualMaterialPair; // temp 1.00
  corpseCooling: DualMaterialPair;
}

export function createSharedModelMaterials(reg: MaterialRegistry): SharedModelMaterials {
  return {
    soldierSkin: reg.createDualMaterial({ temp: 0.95, nvgColor: 0x98ad98, roughness: 0.72, noiseAmp: 0.03 }),
    soldierTorso: reg.createDualMaterial({ temp: 0.64, nvgColor: 0x4b5a4e, roughness: 0.86, noiseAmp: 0.05 }),
    soldierGear: reg.createDualMaterial({ temp: 0.45, nvgColor: 0x344036, roughness: 0.88, metalness: 0.14, noiseAmp: 0.05 }),
    soldierDarkGear: reg.createDualMaterial({ temp: 0.34, nvgColor: 0x1e2420, roughness: 0.72, metalness: 0.35, noiseAmp: 0.03 }),
    weaponBody: reg.createDualMaterial({ temp: 0.30, nvgColor: 0x1a201c, roughness: 0.36, metalness: 0.82, noiseAmp: 0.02 }),
    zombieSkin: reg.createDualMaterial({ temp: 0.57, nvgColor: 0x6a7a6c, roughness: 0.82, noiseAmp: 0.06 }),
    zombieClothes: reg.createDualMaterial({ temp: 0.43, nvgColor: 0x353f37, roughness: 0.93, noiseAmp: 0.07 }),
    zombiePants: reg.createDualMaterial({ temp: 0.38, nvgColor: 0x262e28, roughness: 0.94, noiseAmp: 0.06 }),
    zombieArmor: reg.createDualMaterial({ temp: 0.33, nvgColor: 0x1e2520, roughness: 0.42, metalness: 0.68, noiseAmp: 0.04 }),
    acidSac: reg.createDualMaterial({
      temp: 0.94,
      nvgColor: 0x6ca370,
      nvgEmissive: 0x2d7a34,
      nvgEmissiveIntensity: 0.42,
      roughness: 0.35,
      noiseAmp: 0.04,
    }),
    bossCore: reg.createDualMaterial({
      temp: 1.0,
      nvgColor: 0x8ad68a,
      nvgEmissive: 0x45b84b,
      nvgEmissiveIntensity: 0.65,
      roughness: 0.28,
      noiseAmp: 0.05,
    }),
    corpseCooling: reg.createDualMaterial({ temp: 0.48, nvgColor: 0x354037, roughness: 0.9 }),
  };
}

function addBoundMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  pair: DualMaterialPair,
  reg: MaterialRegistry,
  castShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, pair.thermal);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  reg.bind(m, pair);
  parent.add(m);
  return m;
}

/** where the shot leaves the sculpted guns (glbWeapons.ts); the same places as on the box guns */
const GUN_MUZZLE_Z: Record<string, number> = { AR: 1.44, SMG: 0.9, SHOTGUN: 1.4, SNIPER: 2.06, LMG: 1.78, M2: 1.78 * 1.35, LAUNCHER: 1.02, HANDGUN: 0.5 };

export function buildWeaponMeshV2(
  category: WeaponCategory,
  weaponInst: WeaponInstance,
  mats: SharedModelMaterials,
  reg: MaterialRegistry
): { group: THREE.Group; barrelPair: DualMaterialPair; muzzleZ: number } {
  const grp = new THREE.Group();
  const boxBarrel = reg.createDualMaterial({
    temp: 0.30,
    nvgColor: 0x242a26,
    roughness: 0.30,
    metalness: 0.88,
    noiseAmp: 0.02,
  });

  const hasSuppressor = weaponInst.attachments.includes('socom_rc2');
  const hasOptic = weaponInst.attachments.includes('lpvo') || weaponInst.attachments.includes('xm157');
  const hasDrum = weaponInst.attachments.includes('surefire_60');
  const hasPeq = weaponInst.attachments.includes('peq15');
  let muzzleZ = 1.25;

  const model = category === 'LMG' && weaponInst.baseId === 'M2' ? 'M2' : category;
  const sculpted = addGun(model, grp, reg, 0.30);
  const barrelPair = sculpted ?? boxBarrel;
  if (sculpted) {
    muzzleZ = GUN_MUZZLE_Z[model] ?? GUN_MUZZLE_Z.AR;
    if (hasDrum && category === 'AR') {
      const drum = addBoundMesh(grp, new THREE.CylinderGeometry(0.11, 0.11, 0.12, 20), mats.weaponBody, reg);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, -0.15, 0.42);
    }
  } else if (category === 'HANDGUN') {
    const slide = addBoundMesh(grp, createBeveledPlate(0.075, 0.105, 0.38, 0.014), mats.weaponBody, reg);
    slide.position.set(0, 0.05, 0.24);
    const grip = addBoundMesh(grp, createBeveledPlate(0.068, 0.22, 0.11, 0.014), mats.soldierDarkGear, reg);
    grip.position.set(0, -0.07, 0.10);
    grip.rotation.x = 0.24;
    const barrel = addBoundMesh(grp, new THREE.CylinderGeometry(0.022, 0.022, 0.30, 8), barrelPair, reg);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, 0.32);
    muzzleZ = 0.50;
  } else if (category === 'SMG') {
    const stock = addBoundMesh(grp, createBeveledPlate(0.075, 0.14, 0.34, 0.018), mats.soldierDarkGear, reg);
    stock.position.set(0, 0.02, -0.10);
    const rec = addBoundMesh(grp, createBeveledPlate(0.105, 0.155, 0.54, 0.02), mats.weaponBody, reg);
    rec.position.set(0, 0.05, 0.28);
    const mag = addBoundMesh(grp, new THREE.CylinderGeometry(0.034, 0.03, 0.38, 7), mats.weaponBody, reg);
    mag.position.set(0, -0.18, 0.38);
    mag.rotation.x = -0.18;
    const barrel = addBoundMesh(grp, new THREE.CylinderGeometry(0.028, 0.03, 0.36, 8), barrelPair, reg);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, 0.68);
    muzzleZ = 0.90;
  } else if (category === 'SHOTGUN') {
    const stock = addBoundMesh(grp, createBeveledPlate(0.085, 0.15, 0.42, 0.02), mats.soldierDarkGear, reg);
    stock.position.set(0, 0.01, -0.10);
    const rec = addBoundMesh(grp, createBeveledPlate(0.105, 0.14, 0.60, 0.02), mats.weaponBody, reg);
    rec.position.set(0, 0.05, 0.34);
    const pump = addBoundMesh(grp, new THREE.CylinderGeometry(0.048, 0.048, 0.38, 8), mats.soldierGear, reg);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.01, 0.78);
    const barrel = addBoundMesh(grp, new THREE.CylinderGeometry(0.036, 0.038, 0.80, 8), barrelPair, reg);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.09, 0.96);
    muzzleZ = 1.40;
  } else if (category === 'LAUNCHER') {
    // fat tube (recoilless / grenade launcher) carried on the shoulder line
    const tube = addBoundMesh(grp, new THREE.CylinderGeometry(0.075, 0.075, 1.0, 10), mats.weaponBody, reg);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.08, 0.42);
    const grip = addBoundMesh(grp, createBeveledPlate(0.06, 0.18, 0.09, 0.012), mats.soldierDarkGear, reg);
    grip.position.set(0, -0.06, 0.30);
    const muzzle = addBoundMesh(grp, new THREE.CylinderGeometry(0.085, 0.08, 0.1, 10), barrelPair, reg);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.08, 0.95);
    muzzleZ = 1.02;
  } else if (category === 'SNIPER') {
    const stock = addBoundMesh(grp, createBeveledPlate(0.095, 0.16, 0.50, 0.02), mats.soldierDarkGear, reg);
    stock.position.set(0, 0.02, -0.12);
    const rec = addBoundMesh(grp, createBeveledPlate(0.115, 0.16, 0.80, 0.02), mats.weaponBody, reg);
    rec.position.set(0, 0.05, 0.44);
    const barrel = addBoundMesh(grp, new THREE.CylinderGeometry(0.030, 0.042, 1.18, 8), barrelPair, reg);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 1.34);
    const brake = addBoundMesh(grp, createBeveledPlate(0.11, 0.09, 0.18, 0.015), barrelPair, reg);
    brake.position.set(0, 0.08, 1.94);
    const scope = addBoundMesh(grp, new THREE.CylinderGeometry(0.054, 0.046, 0.58, 10), mats.weaponBody, reg);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.20, 0.46);
    muzzleZ = 2.06;
  } else if (category === 'LMG') {
    const isM2 = weaponInst.baseId === 'M2';
    const scale = isM2 ? 1.35 : 1.0;
    const rec = addBoundMesh(grp, createBeveledPlate(0.16 * scale, 0.20 * scale, 0.86 * scale, 0.025), mats.weaponBody, reg);
    rec.position.set(0, 0.06, 0.45);
    const boxMag = addBoundMesh(grp, createBeveledPlate(0.24 * scale, 0.26 * scale, 0.28 * scale, 0.02), mats.soldierGear, reg);
    boxMag.position.set(-0.16 * scale, -0.08, 0.48);
    const barrel = addBoundMesh(grp, new THREE.CylinderGeometry(0.042 * scale, 0.048 * scale, 0.96 * scale, 8), barrelPair, reg);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 1.26 * scale);
    muzzleZ = 1.78 * scale;
  } else {
    // AR
    const stock = addBoundMesh(grp, createBeveledPlate(0.085, 0.16, 0.36, 0.02), mats.soldierDarkGear, reg);
    stock.position.set(0, 0.02, -0.10);
    const rec = addBoundMesh(grp, createBeveledPlate(0.10, 0.15, 0.62, 0.02), mats.weaponBody, reg);
    rec.position.set(0, 0.05, 0.34);
    const guard = addBoundMesh(grp, new THREE.CylinderGeometry(0.046, 0.050, 0.44, 8), mats.soldierGear, reg);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(0, 0.06, 0.80);
    const barrel = addBoundMesh(grp, new THREE.CylinderGeometry(0.026, 0.030, 0.56, 8), barrelPair, reg);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.07, 1.12);
    if (hasDrum) {
      const drum = addBoundMesh(grp, new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), mats.weaponBody, reg);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, -0.15, 0.42);
    } else {
      const mag = addBoundMesh(grp, createBeveledPlate(0.058, 0.28, 0.12, 0.015), mats.weaponBody, reg);
      mag.position.set(0, -0.16, 0.44);
      mag.rotation.x = 0.22;
    }
    muzzleZ = 1.44;
  }

  if (hasSuppressor) {
    const can = addBoundMesh(grp, new THREE.CylinderGeometry(0.044, 0.044, 0.36, 10), barrelPair, reg);
    can.rotation.x = Math.PI / 2;
    can.position.set(0, 0.07, muzzleZ + 0.16);
    muzzleZ += 0.36;
  }

  if (hasOptic && category !== 'SNIPER') {
    const scope = addBoundMesh(grp, new THREE.CylinderGeometry(0.044, 0.040, 0.36, 8), mats.weaponBody, reg);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.18, 0.38);
  }

  if (hasPeq) {
    const peq = addBoundMesh(grp, createBeveledPlate(0.09, 0.05, 0.14, 0.01), mats.soldierDarkGear, reg);
    peq.position.set(0.06, 0.11, 0.85);
  }

  return { group: grp, barrelPair, muzzleZ };
}

export function createOperatorRigV2(
  mats: SharedModelMaterials,
  reg: MaterialRegistry
): OperatorRig {
  const root = new THREE.Group();

  // Tactical combat firing stance: staggered feet, slight knee bend, braced weight
  const thighGeo = new THREE.CapsuleGeometry(0.105, 0.34, 5, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.085, 0.34, 5, 8);
  const kneePadGeo = createBeveledPlate(0.14, 0.14, 0.08, 0.025);
  const bootGeo = createBeveledPlate(0.16, 0.13, 0.30, 0.025);

  // Left leg (braced forward)
  const lThigh = addBoundMesh(root, thighGeo, mats.soldierGear, reg);
  lThigh.position.set(-0.18, 0.68, 0.10);
  lThigh.rotation.x = -0.22;
  const lKnee = addBoundMesh(root, kneePadGeo, mats.soldierDarkGear, reg);
  lKnee.position.set(-0.18, 0.49, 0.24);
  const lShin = addBoundMesh(root, shinGeo, mats.soldierGear, reg);
  lShin.position.set(-0.18, 0.28, 0.12);
  lShin.rotation.x = 0.16;
  const lBoot = addBoundMesh(root, bootGeo, mats.soldierDarkGear, reg);
  lBoot.position.set(-0.18, 0.07, 0.16);

  // Right leg (planted back & angled outward for recoil stability)
  const rThigh = addBoundMesh(root, thighGeo, mats.soldierGear, reg);
  rThigh.position.set(0.19, 0.67, -0.09);
  rThigh.rotation.x = 0.22;
  rThigh.rotation.y = 0.25;
  const rKnee = addBoundMesh(root, kneePadGeo, mats.soldierDarkGear, reg);
  rKnee.position.set(0.20, 0.48, -0.10);
  const rShin = addBoundMesh(root, shinGeo, mats.soldierGear, reg);
  rShin.position.set(0.21, 0.28, -0.20);
  rShin.rotation.x = 0.12;
  const rBoot = addBoundMesh(root, bootGeo, mats.soldierDarkGear, reg);
  rBoot.position.set(0.22, 0.07, -0.18);
  rBoot.rotation.y = 0.32;

  // Pelvis & tactical battle belt + side dump pouch
  const hips = addBoundMesh(root, new THREE.CylinderGeometry(0.22, 0.20, 0.20, 10), mats.soldierGear, reg);
  hips.position.set(0, 0.93, 0);
  const belt = addBoundMesh(root, new THREE.CylinderGeometry(0.235, 0.235, 0.07, 10), mats.soldierDarkGear, reg);
  belt.position.set(0, 0.96, 0);
  const holster = addBoundMesh(root, createBeveledPlate(0.08, 0.18, 0.13, 0.02), mats.soldierDarkGear, reg);
  holster.position.set(0.25, 0.80, 0.03);

  // Upper body pivot (tilts slightly forward into rifle stock)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.00, 0);
  upperBody.rotation.x = 0.08;
  root.add(upperBody);

  // Torso (warm under plate carrier)
  const torso = addBoundMesh(upperBody, new THREE.CapsuleGeometry(0.205, 0.34, 5, 10), mats.soldierTorso, reg);
  torso.position.set(0, 0.28, 0);
  torso.scale.set(1.18, 1.0, 0.84);

  // Shoulders / deltoid pads
  const shoulderGeo = new THREE.SphereGeometry(0.115, 8, 8);
  const lShoulder = addBoundMesh(upperBody, shoulderGeo, mats.soldierTorso, reg);
  lShoulder.position.set(-0.27, 0.44, 0.02);
  const rShoulder = addBoundMesh(upperBody, shoulderGeo, mats.soldierTorso, reg);
  rShoulder.position.set(0.27, 0.44, 0.0);

  // Front & back plate carrier + 3 distinct AR mag pouches + hydration pack + radio antenna
  const frontPlate = addBoundMesh(upperBody, createBeveledPlate(0.36, 0.38, 0.11, 0.03), mats.soldierGear, reg);
  frontPlate.position.set(0, 0.32, 0.15);
  const backPlate = addBoundMesh(upperBody, createBeveledPlate(0.35, 0.38, 0.09, 0.03), mats.soldierGear, reg);
  backPlate.position.set(0, 0.32, -0.14);
  for (const px of [-0.11, 0, 0.11]) {
    const pouch = addBoundMesh(upperBody, createBeveledPlate(0.085, 0.16, 0.08, 0.015), mats.soldierDarkGear, reg);
    pouch.position.set(px, 0.18, 0.22);
  }
  const pack = addBoundMesh(upperBody, createBeveledPlate(0.31, 0.38, 0.18, 0.04), mats.soldierGear, reg);
  pack.position.set(0, 0.31, -0.25);
  const antenna = addBoundMesh(upperBody, new THREE.CylinderGeometry(0.008, 0.012, 0.62, 5), mats.weaponBody, reg, false);
  antenna.position.set(-0.14, 0.66, -0.22);
  antenna.rotation.x = -0.18;

  // Head group (neck, head, FAST helmet, ear-pro headset, dual-tube NVG goggles)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.02);
  upperBody.add(headGroup);

  const neck = addBoundMesh(headGroup, new THREE.CylinderGeometry(0.068, 0.078, 0.10, 8), mats.soldierSkin, reg);
  neck.position.set(0, 0.01, 0);
  const head = addBoundMesh(headGroup, new THREE.SphereGeometry(0.145, 10, 10), mats.soldierSkin, reg);
  head.position.set(0, 0.14, 0.01);
  head.scale.set(0.92, 1.08, 0.98);
  const helmet = addBoundMesh(headGroup, createFastHelmetGeo(), mats.soldierGear, reg);
  helmet.position.set(0, 0.10, 0.0);
  // Ear-pro headset cups
  const cupGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.045, 8);
  const lCup = addBoundMesh(headGroup, cupGeo, mats.soldierDarkGear, reg, false);
  lCup.rotation.z = Math.PI / 2;
  lCup.position.set(-0.16, 0.13, 0.0);
  const rCup = addBoundMesh(headGroup, cupGeo, mats.soldierDarkGear, reg, false);
  rCup.rotation.z = Math.PI / 2;
  rCup.position.set(0.16, 0.13, 0.0);
  // Dual-tube PVS-31 NVG mount
  const nvgMount = addBoundMesh(headGroup, createBeveledPlate(0.10, 0.07, 0.08, 0.015), mats.soldierDarkGear, reg, false);
  nvgMount.position.set(0, 0.24, 0.19);
  const tubeGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.11, 8);
  for (const tx of [-0.038, 0.038]) {
    const tube = addBoundMesh(headGroup, tubeGeo, mats.weaponBody, reg, false);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(tx, 0.21, 0.24);
  }

  // Weapon pivot & articulated two-handed shooting grip
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.17, 0.40, 0.18);
  upperBody.add(weaponPivot);

  const upperArmGeo = new THREE.CapsuleGeometry(0.068, 0.24, 4, 8);
  const foreArmGeo = new THREE.CapsuleGeometry(0.058, 0.24, 4, 8);

  // Trigger arm (right)
  const rUpper = addBoundMesh(weaponPivot, upperArmGeo, mats.soldierTorso, reg);
  rUpper.rotation.set(Math.PI / 2.4, 0, -0.25);
  rUpper.position.set(0.09, -0.04, -0.05);
  const rFore = addBoundMesh(weaponPivot, foreArmGeo, mats.soldierTorso, reg);
  rFore.rotation.set(Math.PI / 2, 0, 0.18);
  rFore.position.set(0.04, -0.05, 0.11);
  const rHand = addBoundMesh(weaponPivot, new THREE.SphereGeometry(0.058, 8, 8), mats.soldierSkin, reg);
  rHand.position.set(0.01, -0.03, 0.22);

  // Support arm (left, reaching forward to handguard)
  const lUpper = addBoundMesh(weaponPivot, upperArmGeo, mats.soldierTorso, reg);
  lUpper.rotation.set(Math.PI / 2.3, 0, 0.42);
  lUpper.position.set(-0.34, -0.04, 0.05);
  const lFore = addBoundMesh(weaponPivot, foreArmGeo, mats.soldierTorso, reg);
  lFore.rotation.set(Math.PI / 2, 0, -0.52);
  lFore.position.set(-0.18, -0.04, 0.34);
  const lHand = addBoundMesh(weaponPivot, new THREE.SphereGeometry(0.058, 8, 8), mats.soldierSkin, reg);
  lHand.position.set(-0.04, -0.02, 0.50);

  // Multi-fin star muzzle flash
  const flashGroup = createMuzzleFlashGroup();
  weaponPivot.add(flashGroup);

  // Heavy tripod for Browning M2HB emplacement
  const tripodGroup = new THREE.Group();
  tripodGroup.visible = false;
  const legGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.45, 6);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const leg = addBoundMesh(tripodGroup, legGeo, mats.weaponBody, reg);
    leg.position.set(Math.sin(ang) * 0.42, 0.65, Math.cos(ang) * 0.42 + 0.72);
    leg.rotation.z = -Math.sin(ang) * 0.42;
    leg.rotation.x = Math.cos(ang) * 0.42;
  }
  root.add(tripodGroup);

  return {
    root,
    upperBody,
    headGroup,
    weaponPivot,
    weaponGroup: null,
    barrelPair: null,
    flashGroup,
    tripodGroup,
    currentWeaponSig: '',
    currentYaw: Math.PI,
    muzzleZ: 1.4,
  };
}

// ============================================================================
// ARTICULATED MULTI-STAGE ZOMBIE DEATH RIG (3 realistic collapse styles!)
// ============================================================================
export interface ArticulatedDeathRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  lHip: THREE.Group;
  rHip: THREE.Group;
  lKnee: THREE.Group;
  rKnee: THREE.Group;
  lShoulder: THREE.Group;
  rShoulder: THREE.Group;
  lElbow: THREE.Group;
  rElbow: THREE.Group;
  style: 0 | 1 | 2; // 0 = drop to knees -> faceplant, 1 = knocked backward crumple, 2 = limp side fold
  elapsed: number;
  duration: number;
  slideDirX: number;
  slideDirZ: number;
  done: boolean;
}

export function createArticulatedDeathRigV2(
  scale: number,
  pair: DualMaterialPair,
  reg: MaterialRegistry,
  dirX: number,
  dirZ: number,
  isCrit = false
): ArticulatedDeathRig {
  const root = new THREE.Group();
  const makePart = (geo: THREE.BufferGeometry, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, pair.thermal);
    m.position.set(x, y, z);
    reg.bind(m, pair);
    parent.add(m);
    return m;
  };

  // Joint-pivoted limb geometries so every bend stays 100% connected
  const thighGeo = new THREE.CapsuleGeometry(0.082, 0.27, 4, 6);
  thighGeo.translate(0, -0.21, 0);
  const shinGeo = new THREE.CapsuleGeometry(0.068, 0.28, 4, 6);
  shinGeo.translate(0, -0.21, 0);
  const upperArmGeo = new THREE.CapsuleGeometry(0.062, 0.22, 4, 6);
  upperArmGeo.translate(0, -0.17, 0);
  const foreArmGeo = new THREE.CapsuleGeometry(0.052, 0.24, 4, 6);
  foreArmGeo.translate(0, -0.17, 0);
  const torsoGeo = new THREE.CapsuleGeometry(0.195, 0.34, 4, 7);
  torsoGeo.translate(0, 0.26, 0);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.90, 0);
  makePart(new THREE.CylinderGeometry(0.16, 0.145, 0.16, 8), pelvis);
  root.add(pelvis);

  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  makePart(torsoGeo, torso);
  pelvis.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.56, 0.02);
  makePart(new THREE.SphereGeometry(0.135, 8, 8), head, 0, 0.12, 0);
  torso.add(head);

  const lHip = new THREE.Group();
  lHip.position.set(-0.12, -0.04, 0);
  makePart(thighGeo, lHip);
  pelvis.add(lHip);
  const lKnee = new THREE.Group();
  lKnee.position.set(0, -0.42, 0);
  makePart(shinGeo, lKnee);
  lHip.add(lKnee);

  const rHip = new THREE.Group();
  rHip.position.set(0.12, -0.04, 0);
  makePart(thighGeo, rHip);
  pelvis.add(rHip);
  const rKnee = new THREE.Group();
  rKnee.position.set(0, -0.42, 0);
  makePart(shinGeo, rKnee);
  rHip.add(rKnee);

  const lShoulder = new THREE.Group();
  lShoulder.position.set(-0.24, 0.48, 0);
  makePart(upperArmGeo, lShoulder);
  torso.add(lShoulder);
  const lElbow = new THREE.Group();
  lElbow.position.set(0, -0.32, 0);
  makePart(foreArmGeo, lElbow);
  lShoulder.add(lElbow);

  const rShoulder = new THREE.Group();
  rShoulder.position.set(0.24, 0.48, 0);
  makePart(upperArmGeo, rShoulder);
  torso.add(rShoulder);
  const rElbow = new THREE.Group();
  rElbow.position.set(0, -0.32, 0);
  makePart(foreArmGeo, rElbow);
  rShoulder.add(rElbow);

  root.scale.setScalar(scale);

  // Pick one of 3 natural collapse styles (crits favor instant backward or knee-fold drop)
  const styleRoll = isCrit ? (Math.random() < 0.55 ? 1 : 0) : (Math.floor(Math.random() * 3) as 0 | 1 | 2);
  const style = styleRoll as 0 | 1 | 2;

  return {
    root,
    pelvis,
    torso,
    head,
    lHip,
    rHip,
    lKnee,
    rKnee,
    lShoulder,
    rShoulder,
    lElbow,
    rElbow,
    style,
    elapsed: 0,
    duration: style === 0 ? 0.68 : style === 1 ? 0.56 : 0.62,
    slideDirX: dirX,
    slideDirZ: dirZ,
    done: false,
  };
}

export function updateArticulatedDeathRig(rig: ArticulatedDeathRig, dt: number) {
  if (rig.done) return;
  rig.elapsed = Math.min(rig.duration, rig.elapsed + dt);
  const u = rig.elapsed / rig.duration;
  const easeOut = 1 - Math.pow(1 - u, 3);
  const easeInOut = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;

  if (rig.style === 0) {
    // Style 0: DROP TO KNEES (0..0.38) -> COLLAPSE FACE-DOWN WITH SPLAYED ARMS (0.38..1.0)
    const p1 = Math.min(1, u / 0.38);
    const p2 = Math.max(0, (u - 0.34) / 0.66);
    const e1 = 1 - Math.pow(1 - p1, 2);
    const e2 = 1 - Math.pow(1 - p2, 3);
    const bounce = p2 > 0.85 ? Math.sin(((p2 - 0.85) / 0.15) * Math.PI) * 0.04 : 0;

    rig.pelvis.position.set(0, THREE.MathUtils.lerp(0.90, 0.42, e1) - e2 * 0.28 + bounce, e2 * 0.36);
    rig.pelvis.rotation.set(e1 * 0.28 + e2 * 1.24, 0, e2 * 0.14);
    rig.torso.rotation.set(0.28 + e1 * 0.35 - e2 * 0.55, 0, e2 * -0.10);
    rig.head.rotation.set(-0.25 + e2 * 0.15, e2 * 0.55, e2 * 0.35);

    // Legs buckle into kneeling, then flatten out behind
    rig.lHip.rotation.set(-e1 * 1.15 + e2 * 1.05, 0, 0.18 * e2);
    rig.lKnee.rotation.set(e1 * 2.05 - e2 * 1.45, 0, 0);
    rig.rHip.rotation.set(-e1 * 1.02 + e2 * 0.88, 0, -0.22 * e2);
    rig.rKnee.rotation.set(e1 * 1.92 - e2 * 1.18, 0, 0);

    // Arms try to catch fall then splay flat on road
    rig.lShoulder.rotation.set(-0.6 - e1 * 0.7 - e2 * 1.25, 0, 0.35 + e2 * 0.55);
    rig.lElbow.rotation.set(-0.45 - e2 * 0.45, 0, 0);
    rig.rShoulder.rotation.set(-0.5 - e1 * 0.65 - e2 * 0.85, 0, -0.28 - e2 * 0.72);
    rig.rElbow.rotation.set(-0.55 - e2 * 0.65, 0, 0);
  } else if (rig.style === 1) {
    // Style 1: SHOT-BACKWARD CRUMPLE (impact flings torso & arms back, slams flat on back)
    const impact = Math.min(1, u / 0.45);
    const settle = Math.max(0, (u - 0.40) / 0.60);
    const eImp = 1 - Math.pow(1 - impact, 2);
    const eSet = 1 - Math.pow(1 - settle, 3);
    const bounce = settle > 0.82 ? Math.sin(((settle - 0.82) / 0.18) * Math.PI) * 0.035 : 0;

    rig.pelvis.position.set(0, THREE.MathUtils.lerp(0.90, 0.14, easeOut) + bounce, -easeOut * 0.55);
    rig.pelvis.rotation.set(-easeOut * 1.54, 0, easeInOut * 0.12);
    rig.torso.rotation.set(-eImp * 0.38 + eSet * 0.34, 0, eSet * -0.08);
    rig.head.rotation.set(-eImp * 0.55 + eSet * 0.42, eSet * -0.45, eSet * 0.28);

    // One knee stays slightly bent, other leg sprawls flat
    rig.lHip.rotation.set(eImp * 0.45 - eSet * 0.32, 0, 0.26 * easeOut);
    rig.lKnee.rotation.set(eImp * 0.65 - eSet * 0.45, 0, 0);
    rig.rHip.rotation.set(-eImp * 0.38 - eSet * 0.12, 0, -0.34 * easeOut);
    rig.rKnee.rotation.set(eImp * 1.15 - eSet * 0.35, 0, 0);

    // Arms flung wide overhead/sides as back hits asphalt
    rig.lShoulder.rotation.set(-eImp * 1.4 + eSet * 0.65, 0, 0.65 + eSet * 0.58);
    rig.lElbow.rotation.set(-0.35 - eSet * 0.42, 0, 0);
    rig.rShoulder.rotation.set(-eImp * 1.15 + eSet * 0.52, 0, -0.52 - eSet * 0.48);
    rig.rElbow.rotation.set(-0.48 - eSet * 0.35, 0, 0);

    // Momentum slide along bullet vector
    rig.root.position.x += rig.slideDirX * dt * 1.35 * (1 - easeOut);
    rig.root.position.z += rig.slideDirZ * dt * 1.35 * (1 - easeOut);
  } else {
    // Style 2: LIMP SIDE FOLD (instant collapse twisting sideways onto hip & shoulder)
    const bounce = u > 0.85 ? Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.03 : 0;
    rig.pelvis.position.set(easeOut * 0.22, THREE.MathUtils.lerp(0.90, 0.16, easeOut) + bounce, -easeOut * 0.15);
    rig.pelvis.rotation.set(easeOut * 0.28, easeInOut * 0.42, easeOut * 1.48);
    rig.torso.rotation.set(0.32 * easeOut, easeOut * 0.22, easeOut * 0.12);
    rig.head.rotation.set(0.25 * easeOut, -0.35 * easeOut, 0.38 * easeOut);

    rig.lHip.rotation.set(-0.68 * easeOut, 0, 0.15 * easeOut);
    rig.lKnee.rotation.set(1.22 * easeOut, 0, 0);
    rig.rHip.rotation.set(-0.22 * easeOut, 0, -0.25 * easeOut);
    rig.rKnee.rotation.set(0.55 * easeOut, 0, 0);

    rig.lShoulder.rotation.set(-0.95 * easeOut, 0, 0.42 * easeOut);
    rig.lElbow.rotation.set(-0.78 * easeOut, 0, 0);
    rig.rShoulder.rotation.set(-0.35 * easeOut, 0, -0.82 * easeOut);
    rig.rElbow.rotation.set(-0.62 * easeOut, 0, 0);
  }

  if (rig.elapsed >= rig.duration) {
    rig.done = true;
  }
}

// ============================================================================
// ARTICULATED BOSS RIGS (JUGGERNAUT & OMEGA SIEGE TYRANT)
// ============================================================================
export interface BossRig {
  root: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  torso: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  armorMeshes: THREE.Mesh[];
  corePair: DualMaterialPair;
}

export function createBossRigV2(
  type: 'JUG' | 'TYR',
  mats: SharedModelMaterials,
  reg: MaterialRegistry
): BossRig {
  const root = new THREE.Group();
  const isTyrant = type === 'TYR';
  const s = isTyrant ? 2.65 : 1.52;
  const armorMeshes: THREE.Mesh[] = [];

  const legGeo = new THREE.CapsuleGeometry(0.16, 0.64, 5, 8);
  const bootGeo = createBeveledPlate(0.28, 0.18, 0.42, 0.03);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.28, 0.92, 0);
  const llMesh = addBoundMesh(leftLeg, legGeo, mats.zombiePants, reg);
  llMesh.position.y = -0.44;
  const lBoot = addBoundMesh(leftLeg, bootGeo, mats.zombieArmor, reg);
  lBoot.position.set(0, -0.84, 0.08);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.28, 0.92, 0);
  const rlMesh = addBoundMesh(rightLeg, legGeo, mats.zombiePants, reg);
  rlMesh.position.y = -0.44;
  const rBoot = addBoundMesh(rightLeg, bootGeo, mats.zombieArmor, reg);
  rBoot.position.set(0, -0.84, 0.08);
  root.add(rightLeg);

  const torso = new THREE.Group();
  torso.position.set(0, 0.95, 0);
  root.add(torso);

  const body = addBoundMesh(torso, new THREE.CapsuleGeometry(0.38, 0.52, 6, 10), mats.zombieSkin, reg);
  body.position.set(0, 0.42, 0);
  body.scale.set(1.24, 1.0, 0.94);

  // Layered armor plates
  const chestArmor = addBoundMesh(torso, createBeveledPlate(0.86, 0.68, 0.54, 0.06), mats.zombieArmor, reg);
  chestArmor.position.set(0, 0.45, 0.04);
  armorMeshes.push(chestArmor);

  for (const side of [-1, 1]) {
    const pauldron = addBoundMesh(torso, new THREE.SphereGeometry(0.28, 8, 8), mats.zombieArmor, reg);
    pauldron.position.set(side * 0.58, 0.72, 0);
    armorMeshes.push(pauldron);
  }

  const head = addBoundMesh(torso, new THREE.SphereGeometry(0.22, 10, 10), mats.zombieSkin, reg);
  head.position.set(0, 0.98, 0.14);
  const helm = addBoundMesh(torso, createFastHelmetGeo(), mats.zombieArmor, reg);
  helm.position.set(0, 0.92, 0.14);
  helm.scale.setScalar(1.32);
  armorMeshes.push(helm);

  // Glowing thermal weak point (Juggernaut vents / Tyrant central core)
  const corePair = reg.createDualMaterial({
    temp: 1.0,
    nvgColor: 0x90e090,
    nvgEmissive: 0x45c44b,
    nvgEmissiveIntensity: 0.7,
    roughness: 0.25,
  });

  if (isTyrant) {
    const core = addBoundMesh(torso, new THREE.SphereGeometry(0.26, 10, 10), corePair, reg);
    core.position.set(0, 0.44, 0.28);
    const backCore = addBoundMesh(torso, new THREE.SphereGeometry(0.22, 10, 10), corePair, reg);
    backCore.position.set(0, 0.55, -0.26);
  } else {
    for (const side of [-0.22, 0.22]) {
      const vent = addBoundMesh(torso, new THREE.CapsuleGeometry(0.08, 0.24, 4, 8), corePair, reg);
      vent.position.set(side, 0.56, -0.26);
    }
  }

  const armGeo = new THREE.CapsuleGeometry(0.14, 0.68, 5, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.58, 0.68, 0.08);
  const laMesh = addBoundMesh(leftArm, armGeo, mats.zombieSkin, reg);
  laMesh.position.set(0, -0.28, 0.22);
  laMesh.rotation.x = 0.85;
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.58, 0.68, 0.08);
  const raMesh = addBoundMesh(rightArm, armGeo, mats.zombieSkin, reg);
  raMesh.position.set(0, -0.28, 0.24);
  raMesh.rotation.x = 0.72;
  torso.add(rightArm);

  root.scale.setScalar(s);
  return { root, leftLeg, rightLeg, torso, leftArm, rightArm, armorMeshes, corePair };
}

// ============================================================================
// HIERARCHICAL FK INSTANCED ZOMBIE HORDE RENDERER
// True joint-chained Walk (asymmetric drag-limp), Sprint (aggressive forward crouch,
// high-knee heel-kick & arms driving back), Barricade Slam & Hit-Stagger!
// ============================================================================
const MAX_HORDE = 640; // round 28: DEV horde spam / SWARM waves go to 500+

export class ZombieHordeInstancedRenderer {
  public group = new THREE.Group();

  private pelvisInst: THREE.InstancedMesh;
  private torsoInst: THREE.InstancedMesh;
  private headInst: THREE.InstancedMesh;
  private lThighInst: THREE.InstancedMesh;
  private rThighInst: THREE.InstancedMesh;
  private lShinInst: THREE.InstancedMesh;
  private rShinInst: THREE.InstancedMesh;
  private lArmInst: THREE.InstancedMesh;
  private rArmInst: THREE.InstancedMesh;
  private lForeInst: THREE.InstancedMesh;
  private rForeInst: THREE.InstancedMesh;
  private riotShieldInst: THREE.InstancedMesh;
  private riotHelmInst: THREE.InstancedMesh;
  private acidSacInst: THREE.InstancedMesh;

  // Reusable virtual FK skeleton (zero allocations per frame, 100% locked joints!)
  private skRoot = new THREE.Object3D();
  private skPelvis = new THREE.Object3D();
  private skTorso = new THREE.Object3D();
  private skHead = new THREE.Object3D();
  private skLHip = new THREE.Object3D();
  private skLKnee = new THREE.Object3D();
  private skRHip = new THREE.Object3D();
  private skRKnee = new THREE.Object3D();
  private skLShoulder = new THREE.Object3D();
  private skLElbow = new THREE.Object3D();
  private skRShoulder = new THREE.Object3D();
  private skRElbow = new THREE.Object3D();
  private skShield = new THREE.Object3D();
  private skHelm = new THREE.Object3D();
  private skAcidSac = new THREE.Object3D();

  constructor(mats: SharedModelMaterials, reg: MaterialRegistry) {
    const makeInst = (geo: THREE.BufferGeometry, pair: DualMaterialPair, count: number) => {
      const mesh = new THREE.InstancedMesh(geo, pair.thermal, count);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      reg.bind(mesh, pair);
      this.group.add(mesh);
      return mesh;
    };

    // Pivot EVERY limb geometry at its true anatomical joint!
    const pelvisGeo = new THREE.CylinderGeometry(0.165, 0.15, 0.17, 8);

    const torsoGeo = new THREE.CapsuleGeometry(0.195, 0.34, 4, 8);
    torsoGeo.scale(1.08, 1.0, 0.84);
    torsoGeo.translate(0, 0.26, 0);

    const headGeo = new THREE.SphereGeometry(0.135, 8, 8);
    headGeo.scale(0.92, 1.08, 0.98);
    headGeo.translate(0, 0.12, 0.01);

    const thighGeo = new THREE.CapsuleGeometry(0.080, 0.27, 4, 6);
    thighGeo.translate(0, -0.21, 0);

    const shinGeo = new THREE.CapsuleGeometry(0.064, 0.29, 4, 6);
    shinGeo.translate(0, -0.21, 0);

    const upperArmGeo = new THREE.CapsuleGeometry(0.058, 0.21, 4, 6);
    upperArmGeo.translate(0, -0.16, 0);

    const foreArmGeo = new THREE.CapsuleGeometry(0.048, 0.22, 4, 6);
    foreArmGeo.translate(0, -0.16, 0);

    const shieldGeo = createBeveledPlate(0.62, 1.05, 0.08, 0.025);
    const helmGeo = createFastHelmetGeo();
    helmGeo.scale(1.08, 1.08, 1.08);
    const sacGeo = new THREE.SphereGeometry(0.20, 8, 8);

    this.pelvisInst = makeInst(pelvisGeo, mats.zombiePants, MAX_HORDE);
    this.torsoInst = makeInst(torsoGeo, mats.zombieClothes, MAX_HORDE);
    this.headInst = makeInst(headGeo, mats.zombieSkin, MAX_HORDE);
    this.lThighInst = makeInst(thighGeo, mats.zombiePants, MAX_HORDE);
    this.rThighInst = makeInst(thighGeo, mats.zombiePants, MAX_HORDE);
    this.lShinInst = makeInst(shinGeo, mats.zombiePants, MAX_HORDE);
    this.rShinInst = makeInst(shinGeo, mats.zombiePants, MAX_HORDE);
    this.lArmInst = makeInst(upperArmGeo, mats.zombieClothes, MAX_HORDE);
    this.rArmInst = makeInst(upperArmGeo, mats.zombieClothes, MAX_HORDE);
    this.lForeInst = makeInst(foreArmGeo, mats.zombieSkin, MAX_HORDE);
    this.rForeInst = makeInst(foreArmGeo, mats.zombieSkin, MAX_HORDE);
    this.riotShieldInst = makeInst(shieldGeo, mats.zombieArmor, 160);
    this.riotHelmInst = makeInst(helmGeo, mats.zombieArmor, 220);
    this.acidSacInst = makeInst(sacGeo, mats.acidSac, 48);

    // Wire hierarchical FK joint tree once
    this.skRoot.add(this.skPelvis);
    this.skPelvis.add(this.skTorso, this.skLHip, this.skRHip);
    this.skLHip.position.set(-0.125, -0.04, 0);
    this.skRHip.position.set(0.125, -0.04, 0);
    this.skLHip.add(this.skLKnee);
    this.skRHip.add(this.skRKnee);
    this.skLKnee.position.set(0, -0.42, 0);
    this.skRKnee.position.set(0, -0.42, 0);

    this.skTorso.position.set(0, 0.08, 0);
    this.skTorso.add(this.skHead, this.skLShoulder, this.skRShoulder, this.skAcidSac);
    this.skHead.position.set(0, 0.55, 0.02);
    this.skHead.add(this.skHelm);
    this.skHelm.position.set(0, 0.08, 0);

    this.skLShoulder.position.set(-0.23, 0.46, 0.01);
    this.skRShoulder.position.set(0.23, 0.46, 0.01);
    this.skLShoulder.add(this.skLElbow);
    this.skRShoulder.add(this.skRElbow);
    this.skLElbow.position.set(0, -0.31, 0);
    this.skRElbow.position.set(0, -0.31, 0);

    // Riot shield carried on left forearm
    this.skLElbow.add(this.skShield);
    this.skShield.position.set(-0.04, -0.18, 0.16);
    this.skShield.rotation.set(-0.75, 0.18, 0.06);

    // Spitter acid sac on upper back/neck
    this.skAcidSac.position.set(0, 0.42, -0.16);
  }

  public sync(enemies: readonly EnemyEntity[], skipIds?: ReadonlySet<number>) {
    let idx = 0;
    let riotIdx = 0;
    let helmIdx = 0;
    let spitIdx = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.isBoss || e.isMiniBoss) continue;
      if (skipIds && skipIds.has(e.id)) continue; // drawn by the skinned GLB horde
      if (idx >= MAX_HORDE) break;

      // round 19: new types are drawn with an existing body (ENEMIES[].look) at their own scale
      const look = ENEMIES[e.type]?.look ?? e.type;
      const isRunner = look === 'RUN';
      const isRiot = look === 'RIOT';
      const isSpitter = look === 'SPIT';
      const isBomber = look === 'BOMB';
      const isPlated = look === 'ARMR';
      const isAtBarricade = e.attacking ?? e.z >= -3.6;

      // Deterministic per-zombie variation (height, limp side, head roll)
      const seed = (e.id * 1664525 + 1013904223) % 1000;
      const heightVar = 0.93 + (seed % 15) * 0.01;
      const limpSide = seed % 2 === 0 ? 1 : -1;
      const scale = (isRiot ? 1.10 : isPlated ? 1.16 : isBomber ? 1.12 : isRunner ? 0.92 : isSpitter ? 1.04 : 1.0) * heightVar * (ENEMIES[e.type]?.lookScale ?? 1);

      // Gait phase & hit stagger
      const phase = e.stridePhase;
      const sinP = Math.sin(phase);
      const cosP = Math.cos(phase);
      const sin2P = Math.sin(phase * 2);
      const flinch = e.hitFlinch; // 0..0.25 decays smoothly

      // Root grounded at (e.x, 0, e.z), facing +Z toward the FOB
      this.skRoot.position.set(e.x, 0, e.z);
      this.skRoot.rotation.set(0, e.faceYaw ?? 0, 0);
      this.skRoot.scale.setScalar(scale);

      if (isAtBarricade) {
        // === BARRICADE MELEE SLAM ANIMATION ===
        const atk = Math.sin(phase * 1.9);
        const windUp = Math.max(0, -atk); // rears back
        const slam = Math.max(0, atk); // lunges forward

        this.skPelvis.position.set(0, 0.87 - slam * 0.08, slam * 0.14);
        this.skPelvis.rotation.set(0.18 + slam * 0.22, 0, 0);

        this.skTorso.rotation.set(0.22 - windUp * 0.42 + slam * 0.52 - flinch * 1.8, 0, limpSide * 0.06);
        this.skHead.rotation.set(-0.18 + slam * 0.35 - flinch * 1.5, 0, limpSide * 0.22);

        // Braced planted stance
        this.skLHip.rotation.set(-0.28, 0, 0.05);
        this.skLKnee.rotation.set(0.45, 0, 0);
        this.skRHip.rotation.set(0.24, 0, -0.05);
        this.skRKnee.rotation.set(0.32, 0, 0);

        // Both arms wind overhead then slash down onto razor wire / barricade
        const armSwing = -1.65 - windUp * 0.95 + slam * 1.15;
        this.skLShoulder.position.set(-0.23, 0.46, 0.01);
        this.skRShoulder.position.set(0.23, 0.46, 0.01);
        this.skLShoulder.rotation.set(armSwing, 0, 0.16 + flinch * 0.8);
        this.skLElbow.rotation.set(-0.55 - windUp * 0.45, 0, 0);
        this.skRShoulder.rotation.set(armSwing - 0.18, 0, -0.16 - flinch * 0.8);
        this.skRElbow.rotation.set(-0.65 - windUp * 0.45, 0, 0);
      } else if (isRunner) {
        // === FERAL RUNNER SPRINT ANIMATION (Blueprint 3.3: 35 deg crouch, long stride, arms back) ===
        const lHipPitch = -sinP * 0.98; // positive hip flexion lifts thigh forward (-X rotation in +Z forward space!)
        const rHipPitch = sinP * 0.98;
        // Deep heel-kick knee flexion during recovery swing, near-straight on pushoff
        const lKneeBend = 0.18 + Math.max(0, -cosP) * 1.48;
        const rKneeBend = 0.18 + Math.max(0, cosP) * 1.48;
        const flightBounce = Math.abs(sinP) * 0.13;

        this.skPelvis.position.set(sinP * 0.05, 0.82 + flightBounce, 0);
        this.skPelvis.rotation.set(0.24, -sinP * 0.22, sinP * 0.08);

        // Aggressive 35° forward spine pitch + counter-twisting shoulders
        this.skTorso.rotation.set(0.48 - flinch * 2.1, sinP * 0.34, -sinP * 0.09);
        this.skHead.rotation.set(-0.42 - flinch * 1.6, -sinP * 0.18, limpSide * 0.12);

        this.skLHip.rotation.set(lHipPitch, 0, 0.03);
        this.skLKnee.rotation.set(lKneeBend, 0, 0);
        this.skRHip.rotation.set(rHipPitch, 0, -0.03);
        this.skRKnee.rotation.set(rKneeBend, 0, 0);

        // Arms drive sharply BACKWARD & pump vigorously with bent elbows while sprinting
        this.skLShoulder.position.set(-0.22, 0.46, 0.02);
        this.skRShoulder.position.set(0.22, 0.46, 0.02);
        this.skLShoulder.rotation.set(0.55 + sinP * 0.88, 0, 0.24 + flinch * 0.9);
        this.skLElbow.rotation.set(-1.18 - Math.max(0, -sinP) * 0.42, 0, 0);
        this.skRShoulder.rotation.set(0.55 - sinP * 0.88, 0, -0.24 - flinch * 0.9);
        this.skRElbow.rotation.set(-1.18 - Math.max(0, sinP) * 0.42, 0, 0);
      } else {
        // === SHAMBLER / RIOT / SPITTER WALK ANIMATION (Blueprint 3.3: 20 deg hunch, asymmetric drag-limp, dropped shoulder, rolled head) ===
        const isLimpLeft = limpSide < 0;
        const goodPhase = sinP;
        const dragPhase = Math.sin(phase - 0.55); // dragging leg lags awkwardly behind!

        const goodHip = -goodPhase * 0.58;
        const goodKnee = 0.14 + Math.max(0, -cosP) * 0.72;
        const dragHip = -dragPhase * 0.24 + 0.12; // stiff trailing leg barely lifts forward
        const dragKnee = 0.12 + Math.max(0, -Math.cos(phase - 0.55)) * 0.22;

        // Asymmetric pelvic lurch: body drops heavily onto the limping side every stride
        const limpDrop = Math.max(0, isLimpLeft ? -sinP : sinP) * 0.09;
        const lateralLurch = sinP * 0.08 + limpSide * 0.04;

        this.skPelvis.position.set(lateralLurch, 0.88 - limpDrop + Math.abs(sin2P) * 0.02, 0);
        this.skPelvis.rotation.set(0.10, -sinP * 0.16, limpSide * (0.09 + limpDrop * 0.8));

        // 20° forward hunch + sideways shamble sway + sharp knockback flinch on bullet hit
        const baseHunch = isSpitter ? 0.44 : isRiot ? 0.26 : 0.35;
        this.skTorso.rotation.set(baseHunch - flinch * 2.2, sinP * 0.20, limpSide * 0.11 + cosP * 0.07);

        // Creepy 18-25° head roll + subtle lag nod
        this.skHead.rotation.set(-0.18 + sin2P * 0.06 - flinch * 1.8, -sinP * 0.14, limpSide * 0.34 + cosP * 0.06);

        if (isLimpLeft) {
          this.skLHip.rotation.set(dragHip, 0, 0.06);
          this.skLKnee.rotation.set(dragKnee, 0, 0);
          this.skRHip.rotation.set(goodHip, 0, -0.03);
          this.skRKnee.rotation.set(goodKnee, 0, 0);
        } else {
          this.skLHip.rotation.set(goodHip, 0, 0.03);
          this.skLKnee.rotation.set(goodKnee, 0, 0);
          this.skRHip.rotation.set(dragHip, 0, -0.06);
          this.skRKnee.rotation.set(dragKnee, 0, 0);
        }

        // One shoulder 0.06 m lower per Blueprint 3.3; slack arms hanging forward with delayed elbow sway
        this.skLShoulder.position.set(-0.23, isLimpLeft ? 0.40 : 0.46, 0.02);
        this.skRShoulder.position.set(0.23, isLimpLeft ? 0.46 : 0.40, 0.02);

        if (isRiot) {
          // Riot unit braces ballistic shield forward-left
          this.skLShoulder.rotation.set(-0.92 + cosP * 0.08, 0.18, 0.08);
          this.skLElbow.rotation.set(-0.85, 0, 0);
          this.skRShoulder.rotation.set(-0.55 - cosP * 0.22, 0, -0.14 - flinch * 0.7);
          this.skRElbow.rotation.set(-0.42 + sinP * 0.14, 0, 0);
        } else {
          this.skLShoulder.rotation.set(-1.05 + cosP * 0.24 - flinch * 0.6, 0, 0.12 + flinch * 0.9);
          this.skLElbow.rotation.set(-0.35 + sinP * 0.20, 0, 0);
          this.skRShoulder.rotation.set(-0.88 - cosP * 0.26 - flinch * 0.6, 0, -0.14 - flinch * 0.9);
          this.skRElbow.rotation.set(-0.48 - sinP * 0.22, 0, 0);
        }
      }

      if (isSpitter) {
        const pulse = 1.0 + Math.sin(phase * 1.4) * 0.10;
        this.skAcidSac.scale.setScalar(pulse);
      } else if (isBomber) {
        // Swollen, hot gas-bloated gut carried on the front of the torso
        const pulse = 1.9 + Math.sin(phase * 2.6) * 0.18;
        this.skAcidSac.position.set(0, 0.22, 0.2);
        this.skAcidSac.scale.setScalar(pulse);
      }

      // Update entire joint hierarchy once and stamp world matrices into InstancedMeshes!
      this.skRoot.updateMatrixWorld(true);

      this.pelvisInst.setMatrixAt(idx, this.skPelvis.matrixWorld);
      this.torsoInst.setMatrixAt(idx, this.skTorso.matrixWorld);
      this.headInst.setMatrixAt(idx, this.skHead.matrixWorld);
      this.lThighInst.setMatrixAt(idx, this.skLHip.matrixWorld);
      this.lShinInst.setMatrixAt(idx, this.skLKnee.matrixWorld);
      this.rThighInst.setMatrixAt(idx, this.skRHip.matrixWorld);
      this.rShinInst.setMatrixAt(idx, this.skRKnee.matrixWorld);
      this.lArmInst.setMatrixAt(idx, this.skLShoulder.matrixWorld);
      this.lForeInst.setMatrixAt(idx, this.skLElbow.matrixWorld);
      this.rArmInst.setMatrixAt(idx, this.skRShoulder.matrixWorld);
      this.rForeInst.setMatrixAt(idx, this.skRElbow.matrixWorld);

      if (isRiot && riotIdx < 160) {
        this.riotShieldInst.setMatrixAt(riotIdx, this.skShield.matrixWorld);
        riotIdx++;
      }
      if ((isRiot || isPlated) && helmIdx < 220) {
        this.riotHelmInst.setMatrixAt(helmIdx, this.skHelm.matrixWorld);
        helmIdx++;
      }
      if ((isSpitter || isBomber) && spitIdx < 48) {
        this.acidSacInst.setMatrixAt(spitIdx, this.skAcidSac.matrixWorld);
        spitIdx++;
      }
      this.skAcidSac.position.set(0, 0.42, -0.16);

      idx++;
    }

    const meshes = [
      this.pelvisInst,
      this.torsoInst,
      this.headInst,
      this.lThighInst,
      this.rThighInst,
      this.lShinInst,
      this.rShinInst,
      this.lArmInst,
      this.rArmInst,
      this.lForeInst,
      this.rForeInst,
    ];
    for (const m of meshes) {
      m.count = idx;
      m.instanceMatrix.needsUpdate = true;
    }
    this.riotShieldInst.count = riotIdx;
    this.riotHelmInst.count = helmIdx;
    this.acidSacInst.count = spitIdx;
    this.riotShieldInst.instanceMatrix.needsUpdate = true;
    this.riotHelmInst.instanceMatrix.needsUpdate = true;
    this.acidSacInst.instanceMatrix.needsUpdate = true;
  }
}

// ============================================================================
// OPTIONAL GLB LOADER HOOK (SPEC v2 C5 Option B)
// ============================================================================
export interface GlbTemplate {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

export class GlbModelRegistry {
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private cache = new Map<string, GlbTemplate>();

  public async tryLoad(unitType: string, url: string, mats: SharedModelMaterials, reg: MaterialRegistry): Promise<boolean> {
    try {
      const gltf = await this.loader.loadAsync(url);
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const n = obj.name.toLowerCase();
          const pair = n.includes('head') || n.includes('hand')
            ? mats.soldierSkin
            : n.includes('weapon')
            ? mats.weaponBody
            : n.includes('gear')
            ? mats.soldierGear
            : mats.soldierTorso;
          reg.bind(obj, pair);
        }
      });
      this.cache.set(unitType, { scene: gltf.scene, clips: gltf.animations });
      return true;
    } catch {
      return false;
    }
  }

  public instantiate(unitType: string): { root: THREE.Object3D; mixer: THREE.AnimationMixer; clips: THREE.AnimationClip[] } | null {
    const tpl = this.cache.get(unitType);
    if (!tpl) return null;
    const root = SkeletonUtils.clone(tpl.scene);
    const mixer = new THREE.AnimationMixer(root);
    return { root, mixer, clips: tpl.clips };
  }
}
