import * as THREE from 'three';
import { WAVE_CONFIG } from '../config/balance';
import { buildSedanV3 } from './assets/sedan';
import { groundTexture } from './procedural/vegetation';
import type { MaterialRegistry } from './thermalShaders';

/** Procedural irregular soft-alpha road grime / oil stain texture (no flat black discs!) */
function createIrregularStainTexture(seed: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  let s = seed * 48271 + 17;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };

  // Overlapping soft feathered blobs forming an irregular organic road stain
  for (let i = 0; i < 9; i++) {
    const cx = 64 + (rnd() - 0.5) * 44;
    const cy = 64 + (rnd() - 0.5) * 44;
    const rx = 14 + rnd() * 26;
    const ry = 10 + rnd() * 22;
    const rot = rnd() * Math.PI;
    const alpha = 0.16 + rnd() * 0.22;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return new THREE.CanvasTexture(c);
}

// ============================================================================
// 130M HIGHWAY KILL-ZONE + DRESSED FOB + ROADSIDE ENVIRONMENT (SPEC v2 §C4)
// ============================================================================
export interface EnvironmentHandles {
  terrain: THREE.Mesh;
  proceduralTrees: THREE.Object3D[];
  /** Flat asphalt, shoulders, ditches, paint & stains of the kill-zone (replaced by the GLB street layout) */
  corridorSurfaces: THREE.Object3D[];
  /** Procedural sedans + truck wrecks (replaced by GLB vehicles) */
  proceduralVehicles: THREE.Object3D[];
  /** Instanced jersey barriers flanking the corridor (replaced by GLB concrete barriers) */
  jerseyBarriers: THREE.Object3D;
  /** Box HESCO + capsule sandbags of the FOB wall (replaced by the procedural fortification kit) */
  fobWall: THREE.Object3D[];
  /** Procedural box MRAP parked in the FOB (replaced by GLB humvees) */
  mrap: THREE.Object3D;
  /** Procedural box command tent (replaced by the GLB army tent) */
  tent: THREE.Object3D[];
}

export function buildEnvironment3D(scene: THREE.Scene, reg: MaterialRegistry): EnvironmentHandles {
  const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
  const roadLen = 175;
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  // 0.235: open ground reads as dark-grey textured soil on the high-contrast AGC (0.15 crushed to pure black)
  const grassMat = reg.createDualMaterial({ temp: 0.235, nvgColor: 0x1e2b1d, roughness: 0.96, noiseScale: 0.08, noiseAmp: 0.09, solar: 0.04 });
  // Open ground: patchy dry grass / bare earth / gravel instead of a flat colour (~4 m per tile)
  {
    const groundTex = groundTexture(85);
    grassMat.thermal.uniforms.uDetailMap.value = groundTex;
    grassMat.thermal.uniforms.uDetailAmp.value = 0.3;
    grassMat.thermal.uniforms.uDetailRepeat.value.set(85, 85);
    grassMat.nvg.map = groundTex;
    grassMat.nvg.color.set(0x6b6e58);
    grassMat.nvg.needsUpdate = true;
  }
  const ditchMat = reg.createDualMaterial({ temp: 0.12, nvgColor: 0x161f16, roughness: 0.98, noiseScale: 0.2, noiseAmp: 0.05 });
  const shoulderMat = reg.createDualMaterial({ temp: 0.23, nvgColor: 0x2f332c, roughness: 0.94, noiseScale: 0.18, noiseAmp: 0.06 });
  const asphaltMat = reg.createDualMaterial({ temp: 0.33, nvgColor: 0x232724, roughness: 0.90, noiseScale: 0.22, noiseAmp: 0.05, solar: 0.06 });
  const paintLineMat = reg.createDualMaterial({ temp: 0.25, nvgColor: 0x6b706a, roughness: 0.85, polygonOffset: true });
  const concreteMat = reg.createDualMaterial({ temp: 0.26, nvgColor: 0x454a45, roughness: 0.88, noiseScale: 0.4, noiseAmp: 0.04 });
  const sandbagMat = reg.createDualMaterial({ temp: 0.28, nvgColor: 0x4d4a3f, roughness: 0.94, noiseScale: 0.6, noiseAmp: 0.04 });
  const coldMetalMat = reg.createDualMaterial({ temp: 0.20, nvgColor: 0x2a302c, roughness: 0.55, metalness: 0.55 });
  const warmEngineMat = reg.createDualMaterial({ temp: 0.78, nvgColor: 0x353e35, roughness: 0.50, metalness: 0.45 });
  const hotGenMat = reg.createDualMaterial({ temp: 0.86, nvgColor: 0x3f473e, roughness: 0.48, metalness: 0.5 });
  const tentMat = reg.createDualMaterial({ temp: 0.31, nvgColor: 0x384236, roughness: 0.92, noiseAmp: 0.05 });
  const woodMat = reg.createDualMaterial({ temp: 0.19, nvgColor: 0x2b2923, roughness: 0.94 });
  const foliageMat = reg.createDualMaterial({ temp: 0.16, nvgColor: 0x1b2b1c, roughness: 0.95, noiseScale: 0.4, noiseAmp: 0.06 });
  const wireMat = reg.createDualMaterial({ temp: 0.28, nvgColor: 0x4b544d, roughness: 0.5, metalness: 0.7 });

  // Everything added while this flag is set is road surface that a GLB street layout replaces
  const corridorSurfaces: THREE.Object3D[] = [];
  let collectSurface = false;
  const add = (geo: THREE.BufferGeometry, mat: typeof grassMat, x: number, y: number, z: number, cast = false) => {
    const m = new THREE.Mesh(geo, mat.thermal);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    reg.bind(m, mat);
    envGroup.add(m);
    if (collectSurface) corridorSurfaces.push(m);
    return m;
  };

  // 1. Vast surrounding terrain (eliminates empty void)
  const terrain = add(new THREE.PlaneGeometry(340, 340), grassMat, 0, -0.18, -65, false);
  terrain.rotation.x = -Math.PI / 2;

  // Dirt shoulders + drainage ditches along both sides of the 130m highway
  collectSurface = true;
  for (const side of [-1, 1]) {
    const shoulder = add(new THREE.PlaneGeometry(5.5, roadLen), shoulderMat, side * (halfW + 3.0), -0.06, -68, false);
    shoulder.rotation.x = -Math.PI / 2;
    const ditch = add(new THREE.PlaneGeometry(4.2, roadLen), ditchMat, side * (halfW + 7.8), -0.12, -68, false);
    ditch.rotation.x = -Math.PI / 2;
  }

  // 2. Main asphalt highway (130m kill-zone extending into fog)
  const road = add(new THREE.PlaneGeometry(halfW * 2, roadLen), asphaltMat, 0, 0, -68, false);
  road.rotation.x = -Math.PI / 2;

  // Lane markings (emissivity contrast on FLIR)
  const dashGeo = new THREE.PlaneGeometry(0.32, 3.2);
  for (let z = -142; z <= -4; z += 7.0) {
    const dash = add(dashGeo, paintLineMat, 0, 0.02, z, false);
    dash.rotation.x = -Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    const edgeLine = add(new THREE.PlaneGeometry(0.24, 148), paintLineMat, side * (halfW - 0.8), 0.02, -74, false);
    edgeLine.rotation.x = -Math.PI / 2;
  }

  // Irregular soft-alpha road stains with only a slight temperature difference vs 0.33 asphalt
  const stainTexA = createIrregularStainTexture(13);
  const stainTexB = createIrregularStainTexture(41);
  const stainMatA = reg.createDualMaterial({
    temp: 0.305,
    nvgColor: 0x1d211e,
    roughness: 0.55,
    transparent: true,
    opacity: 0.44,
    polygonOffset: true,
    alphaMap: stainTexA,
  });
  const stainMatB = reg.createDualMaterial({
    temp: 0.312,
    nvgColor: 0x1e231f,
    roughness: 0.62,
    transparent: true,
    opacity: 0.38,
    polygonOffset: true,
    alphaMap: stainTexB,
  });

  const roadStains: [number, number, number, number, number][] = [
    [-4.2, -18, 3.6, 2.4, 0.4],
    [5.6, -32, 4.4, 2.9, -0.7],
    [-7.1, -55, 3.8, 2.6, 1.1],
    [2.4, -76, 4.8, 3.1, -0.3],
    [-3.1, -94, 3.5, 2.5, 0.8],
    [6.0, -112, 4.2, 2.8, -1.2],
    [-7.8, -28, 3.0, 2.1, 0.2],
    [1.2, -46, 3.4, 2.3, 1.5],
  ];
  roadStains.forEach(([ox, oz, w, h, rot], idx) => {
    const mat = idx % 2 === 0 ? stainMatA : stainMatB;
    const stain = add(new THREE.PlaneGeometry(w, h), mat, ox, 0.024, oz, false);
    stain.rotation.x = -Math.PI / 2;
    stain.rotation.z = rot;
  });
  collectSurface = false;

  // Range marker lines at 25m, 50m, 75m, 100m, 125m
  for (const dist of [25, 50, 75, 100, 125]) {
    const line = add(new THREE.PlaneGeometry(halfW * 1.92, 0.14), paintLineMat, 0, 0.022, -dist, false);
    line.rotation.x = -Math.PI / 2;
  }

  // 3. Jersey barriers flanking the kill-zone corridor
  const barrierGeo = new THREE.BoxGeometry(0.95, 1.25, 4.4);
  const barrierCount = 66;
  const barrierInst = new THREE.InstancedMesh(barrierGeo, concreteMat.thermal, barrierCount);
  barrierInst.castShadow = true;
  barrierInst.receiveShadow = true;
  reg.bind(barrierInst, concreteMat);
  const dummy = new THREE.Object3D();
  let bIdx = 0;
  for (let z = -140; z <= 4; z += 4.6) {
    if (bIdx + 1 >= barrierCount) break;
    dummy.position.set(-halfW - 0.55, 0.62, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barrierInst.setMatrixAt(bIdx++, dummy.matrix);

    dummy.position.set(halfW + 0.55, 0.62, z);
    dummy.updateMatrix();
    barrierInst.setMatrixAt(bIdx++, dummy.matrix);
  }
  barrierInst.count = bIdx;
  barrierInst.instanceMatrix.needsUpdate = true;
  envGroup.add(barrierInst);

  // 4. Instanced roadside tree lines (both flanks, natural perimeter)
  const treePositions: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 110; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (halfW + 13 + ((i * 19) % 42) + Math.sin(i * 3.1) * 3.5);
    const z = 12 - ((i * 17) % 165);
    const s = 0.78 + ((i * 23) % 55) / 100;
    treePositions.push({ x, z, s });
  }
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6), woodMat.thermal, treePositions.length);
  const canopy1Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 4.8, 7), foliageMat.thermal, treePositions.length);
  const canopy2Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 3.6, 7), foliageMat.thermal, treePositions.length);
  [trunkInst, canopy1Inst, canopy2Inst].forEach((im) => {
    im.castShadow = true;
    im.receiveShadow = true;
  });
  reg.bind(trunkInst, woodMat);
  reg.bind(canopy1Inst, foliageMat);
  reg.bind(canopy2Inst, foliageMat);

  treePositions.forEach((t, i) => {
    dummy.position.set(t.x, 1.5 * t.s, t.z);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, 4.1 * t.s, t.z);
    dummy.updateMatrix();
    canopy1Inst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, 6.2 * t.s, t.z);
    dummy.updateMatrix();
    canopy2Inst.setMatrixAt(i, dummy.matrix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopy1Inst.instanceMatrix.needsUpdate = true;
  canopy2Inst.instanceMatrix.needsUpdate = true;
  envGroup.add(trunkInst, canopy1Inst, canopy2Inst);

  // 5. Utility power poles with sagging catenary wires + dark street lights
  const poleZs = [-130, -104, -78, -52, -26, 0];
  const poleX = -halfW - 6.2;
  for (let i = 0; i < poleZs.length; i++) {
    const pz = poleZs[i];
    add(new THREE.CylinderGeometry(0.16, 0.22, 9.5, 6), woodMat, poleX, 4.75, pz, true);
    add(new THREE.BoxGeometry(2.8, 0.16, 0.16), woodMat, poleX, 8.8, pz, false);

    // Street light on opposite side
    const lx = halfW + 4.4;
    add(new THREE.CylinderGeometry(0.10, 0.14, 8.2, 6), coldMetalMat, lx, 4.1, pz, true);
    const arm = add(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6), coldMetalMat, lx - 1.3, 8.1, pz, false);
    arm.rotation.z = Math.PI / 2;

    // Sagging catenary power wires between poles
    if (i < poleZs.length - 1) {
      const nextZ = poleZs[i + 1];
      const midZ = (pz + nextZ) / 2;
      for (const offset of [-1.0, 1.0]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(poleX + offset, 8.8, pz),
          new THREE.Vector3(poleX + offset, 7.6, midZ),
          new THREE.Vector3(poleX + offset, 8.8, nextZ),
        ]);
        const wireGeo = new THREE.TubeGeometry(curve, 10, 0.035, 4, false);
        const wMesh = new THREE.Mesh(wireGeo, wireMat.thermal);
        reg.bind(wMesh, wireMat);
        envGroup.add(wMesh);
      }
    }
  }

  const emberMat = reg.createDualMaterial({
    temp: 0.92,
    nvgColor: 0x3b4d38,
    nvgEmissive: 0x2a6626,
    nvgEmissiveIntensity: 0.36,
    roughness: 0.78,
  });
  const glassMat = reg.createDualMaterial({
    temp: 0.18,
    nvgColor: 0x111713,
    roughness: 0.18,
    metalness: 0.85,
  });
  const rubberMat = reg.createDualMaterial({
    temp: 0.24,
    nvgColor: 0x151816,
    roughness: 0.95,
    metalness: 0.05,
  });

  // 6. Abandoned civilian vehicles & burned military wrecks (multi-part composite silhouettes)
  const proceduralVehicles: THREE.Object3D[] = [];
  const buildVehicleWreck = (x: number, z: number, rotY: number, burning: boolean, isTruck: boolean) => {
    const grp = new THREE.Group();
    const len = isTruck ? 5.8 : 4.3;
    const wid = isTruck ? 2.45 : 1.92;

    const addPart = (geo: THREE.BufferGeometry, pair: typeof coldMetalMat, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, pair.thermal);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      reg.bind(m, pair);
      grp.add(m);
      return m;
    };

    // Chassis lower hull & hood
    addPart(new THREE.BoxGeometry(wid, 0.72, len), coldMetalMat, 0, 0.66, 0);
    // Front & rear bumpers
    addPart(new THREE.BoxGeometry(wid + 0.12, 0.24, 0.26), rubberMat, 0, 0.45, -len * 0.51);
    addPart(new THREE.BoxGeometry(wid + 0.12, 0.24, 0.26), rubberMat, 0, 0.45, len * 0.51);
    // Cabin / crew compartment
    const cabZ = isTruck ? -0.45 : -0.15;
    addPart(new THREE.BoxGeometry(wid * 0.88, 0.78, len * (isTruck ? 0.36 : 0.46)), coldMetalMat, 0, 1.38, cabZ);
    // Sloped windshield
    addPart(new THREE.BoxGeometry(wid * 0.80, 0.56, 0.10), glassMat, 0, 1.34, cabZ - len * (isTruck ? 0.19 : 0.24), 0.38, 0, 0);
    // Cargo bed walls for military truck
    if (isTruck) {
      addPart(new THREE.BoxGeometry(0.14, 0.68, len * 0.52), coldMetalMat, -wid * 0.45, 1.32, len * 0.22);
      addPart(new THREE.BoxGeometry(0.14, 0.68, len * 0.52), coldMetalMat, wid * 0.45, 1.32, len * 0.22);
      addPart(new THREE.BoxGeometry(wid * 0.92, 0.62, 0.14), coldMetalMat, 0, 1.29, len * 0.47);
    }

    // Wheels + axles
    const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.32, 12);
    for (const wz of [-len * 0.32, len * 0.32]) {
      for (const wx of [-wid / 2, wid / 2]) {
        const wh = addPart(wheelGeo, rubberMat, wx, 0.44, wz, 0, 0, Math.PI / 2);
        wh.castShadow = false;
      }
    }

    if (burning) {
      // Recessed charred engine bay + clustered small embers (no giant glowing sphere!)
      addPart(new THREE.BoxGeometry(wid * 0.62, 0.18, 1.05), rubberMat, 0, 1.02, -len * 0.32);
      const coalGeo = new THREE.DodecahedronGeometry(0.24, 0);
      addPart(coalGeo, emberMat, -0.26, 1.08, -len * 0.30, 0.4, 0.2, 0.1);
      addPart(coalGeo, emberMat, 0.22, 1.05, -len * 0.34, 0.2, 0.9, 0.3);
      addPart(new THREE.DodecahedronGeometry(0.19, 0), emberMat, 0.02, 1.12, -len * 0.28, 0.7, 0.5, 0.2);
      // Blown-open hood lid angled back
      addPart(new THREE.BoxGeometry(wid * 0.72, 0.08, 1.1), coldMetalMat, 0, 1.28, -len * 0.14, -0.78, 0.08, 0.04);
    }

    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    envGroup.add(grp);
    proceduralVehicles.push(grp);
  };

  // Rebuilt Blueprint 3.4 Sedans + existing military trucks (ONLY Sedan rebuilt per Step 2)
  const placeSedan = (x: number, z: number, rotY: number) => {
    const built = buildSedanV3(reg, { includeShadow: true, logBBox: false });
    built.group.position.set(x, 0, z);
    built.group.rotation.y = rotY;
    envGroup.add(built.group);
    proceduralVehicles.push(built.group);
  };
  placeSedan(-10.4, -22, 0.32);
  buildVehicleWreck(10.6, -42, -0.45, true, true);
  placeSedan(-10.8, -74, -0.22);
  buildVehicleWreck(10.5, -104, 0.38, false, true);
  placeSedan(-17.8, -58, 1.12);

  // 7. DRESSED FOB PERIMETER (Z = 0 to Z = +16)
  // HESCO bastion wall with staggered weathered sandbags + firing loopholes
  // (fallback only: the procedural fortification kit replaces these at runtime)
  const fobWall: THREE.Object3D[] = [];
  for (let x = -halfW - 1; x <= halfW + 1; x += 2.2) {
    fobWall.push(add(new THREE.BoxGeometry(2.05, 1.15, 1.35), concreteMat, x, 0.575, WAVE_CONFIG.BARRICADE_Z, true));
  }
  const bagGeo = new THREE.CapsuleGeometry(0.16, 0.52, 4, 7);
  for (let x = -halfW; x <= halfW; x += 0.88) {
    const bag1 = add(bagGeo, sandbagMat, x, 1.24, WAVE_CONFIG.BARRICADE_Z - 0.18, true);
    bag1.rotation.z = Math.PI / 2;
    bag1.rotation.y = ((Math.round(x * 7) % 5) - 2) * 0.04;
    const bag2 = add(bagGeo, sandbagMat, x + 0.35, 1.24, WAVE_CONFIG.BARRICADE_Z + 0.18, true);
    bag2.rotation.z = Math.PI / 2;
    fobWall.push(bag1, bag2);
  }
  // Concertina razor wire coils in front of barricade (Z = -2.2)
  const wireCoilGeo = new THREE.TorusGeometry(0.55, 0.035, 5, 14);
  const coilInst = new THREE.InstancedMesh(wireCoilGeo, wireMat.thermal, 56);
  reg.bind(coilInst, wireMat);
  let cIdx = 0;
  for (let x = -halfW + 0.5; x <= halfW - 0.5; x += 0.52) {
    if (cIdx >= 56) break;
    dummy.position.set(x, 0.52, WAVE_CONFIG.WIRE_Z);
    dummy.rotation.set(0.2, 0.45, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    coilInst.setMatrixAt(cIdx++, dummy.matrix);
  }
  coilInst.count = cIdx;
  coilInst.instanceMatrix.needsUpdate = true;
  envGroup.add(coilInst);

  // FOB Rear Props: Detailed Parked MRAP (armored hull, warm hood, wheels, roof turret ring, antenna)
  const mrapGroup = new THREE.Group();
  const addMrap = (geo: THREE.BufferGeometry, pair: typeof coldMetalMat, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, pair.thermal);
    m.position.set(px, py, pz);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    reg.bind(m, pair);
    mrapGroup.add(m);
  };
  addMrap(new THREE.BoxGeometry(2.65, 1.45, 4.6), coldMetalMat, 0, 1.55, 0.55);
  addMrap(new THREE.BoxGeometry(2.25, 0.92, 2.05), warmEngineMat, 0, 1.18, -2.55);
  addMrap(new THREE.BoxGeometry(2.35, 0.62, 0.12), glassMat, 0, 1.82, -1.78, 0.25, 0, 0);
  addMrap(new THREE.CylinderGeometry(0.62, 0.68, 0.34, 12), coldMetalMat, 0, 2.42, 0.35);
  addMrap(new THREE.CylinderGeometry(0.025, 0.035, 2.6, 6), coldMetalMat, -1.15, 3.3, 2.4);
  const mrapWheel = new THREE.CylinderGeometry(0.62, 0.62, 0.42, 12);
  for (const wx of [-1.36, 1.36]) {
    for (const wz of [-2.25, 1.85]) {
      addMrap(mrapWheel, rubberMat, wx, 0.62, wz, 0, 0, Math.PI / 2);
    }
  }
  mrapGroup.position.set(-10.5, 0, 7.6);
  mrapGroup.rotation.y = 0.25;
  envGroup.add(mrapGroup);

  // Hot field generator (temp 0.86) + exhaust pipe + sandbag blast wall
  add(new THREE.BoxGeometry(2.1, 1.35, 1.3), hotGenMat, 11.2, 0.68, 6.8, true);
  add(new THREE.CylinderGeometry(0.11, 0.13, 1.9, 8), hotGenMat, 11.9, 1.65, 6.8, false);

  // Command Tent
  const tentBase = add(new THREE.BoxGeometry(5.6, 2.1, 4.4), tentMat, 5.2, 1.05, 9.6, true);
  tentBase.rotation.y = -0.12;
  const tentRoof = add(new THREE.ConeGeometry(4.2, 1.5, 4), tentMat, 5.2, 2.85, 9.6, true);
  tentRoof.rotation.y = Math.PI / 4 - 0.12;

  return {
    terrain,
    proceduralTrees: [trunkInst, canopy1Inst, canopy2Inst],
    corridorSurfaces,
    proceduralVehicles,
    jerseyBarriers: barrierInst,
    fobWall,
    mrap: mrapGroup,
    tent: [tentBase, tentRoof],
  };
}
