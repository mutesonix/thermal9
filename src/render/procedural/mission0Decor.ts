import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { ARENA_X } from '../../game/arena';
import {
  mission0BurningSpots,
  mission0Manholes,
  mission0Vehicles,
  pushOutOfMission0Obstacles,
  type Mission0Stage,
} from '../../game/mission0';
import type { MaterialRegistry } from '../thermalShaders';
import { pairWithOriginal } from '../glbWorld';
import { spawnPsxHuman, type PsxHumanHandle } from './psxHumanRig';

export interface Mission0Decor {
  update: (
    dt: number,
    elapsed: number,
    stage: Mission0Stage | null,
    extraction: { x: number; z: number } | null,
    spawnSteam: (x: number, z: number, kind?: 'steam' | 'fire') => void,
  ) => void;
  dispose: () => void;
}

interface PanicCivilian {
  human: PsxHumanHandle;
  x: number;
  z: number;
  laneOffset: number;
  northFork: number;
  speed: number;
  yaw: number;
}

interface PaperParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  phase: number;
  scale: number;
}

const CIV_CAST: readonly { fbx: string; tex: string; clip: 'sprint' | 'jog' }[] = [
  { fbx: 'Character_23_Female_Doctor.fbx', tex: 'Character_23_Female_Doctor.png', clip: 'sprint' },
  { fbx: 'Character_01.fbx', tex: 'Character_01.png', clip: 'sprint' },
  { fbx: 'Character_Female_05.fbx', tex: 'Character_Female_05.png', clip: 'jog' },
  { fbx: 'Character_04.fbx', tex: 'Character_04.png', clip: 'sprint' },
  { fbx: 'Character_09.fbx', tex: 'Character_09.png', clip: 'jog' },
  { fbx: 'Character_Female_02.fbx', tex: 'Character_Female_02.png', clip: 'sprint' },
];

/**
 * Normalize a vehicle GLB so its longest horizontal axis lies along local Z,
 * centered in X/Z with bottom resting cleanly at y = 0.
 */
function buildNormalizedVehicleProto(scene: THREE.Object3D): { proto: THREE.Group; sizeZ: number } {
  const holder = new THREE.Group();
  const model = scene.clone(true);
  holder.add(model);
  holder.updateMatrixWorld(true);

  const box1 = new THREE.Box3().setFromObject(holder, true);
  const s1 = box1.getSize(new THREE.Vector3());
  if (s1.x > s1.z * 1.15) {
    model.rotation.y = Math.PI / 2;
    holder.updateMatrixWorld(true);
  }

  const box2 = new THREE.Box3().setFromObject(holder, true);
  const s2 = box2.getSize(new THREE.Vector3());
  const c2 = box2.getCenter(new THREE.Vector3());
  model.position.set(-c2.x, -box2.min.y, -c2.z);

  const proto = new THREE.Group();
  proto.add(holder);
  return { proto, sizeZ: Math.max(0.01, s2.z) };
}

/**
 * Rich cinematic urban dressing for Mission 0:
 * - Diverse v2 GLB vehicles (Toyota Crown Police, Hiace Ambulance, March, Prius, Mazda2, RAV4, Esquire, GLS, Isuzu Elf)
 * - Clean sidewalk placement for streetlights, traffic lights, graffiti bus stop, dumpsters, overflowing bins
 * - Realistic lighting: hospital fluorescent, warm sodium streetlights, flickering burning wrecks, red/blue police strobes
 * - 10 rigged animated PSX civilians fleeing South -> North without clipping through vehicles
 * - 64 wind-blown fluttering papers, continuous manhole steam, burning wreck smoke, rigged Bell Huey
 */
export function createMission0Decor(reg: MaterialRegistry, scene: THREE.Scene): Mission0Decor {
  const X = ARENA_X;
  const root = new THREE.Group();
  root.name = 'Mission0Decor';
  scene.add(root);

  const boundMeshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];
  const mixers: THREE.AnimationMixer[] = [];
  let alive = true;

  const bindObject = (obj: THREE.Object3D, temp = 0.28, detail = 0.35, nvgColor = 0x3b423c) => {
    const pair = reg.createDualMaterial({ temp, nvgColor, noiseScale: 0.4, noiseAmp: 0.04, solar: 0.04 });
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const orig = Array.isArray(m.material) ? m.material[0] : m.material;
      reg.bind(m, orig ? pairWithOriginal(pair, orig, detail) : pair);
      boundMeshes.push(m);
    });
  };

  // ---- 1. River strip (แม่น้ำกาง) along the east side
  const riverGeo = new THREE.PlaneGeometry(24, 96);
  geometries.push(riverGeo);
  const riverPair = reg.createDualMaterial({ temp: 0.08, nvgColor: 0x0b161c, noiseScale: 0.6, noiseAmp: 0.03, solar: 0.01 });
  const river = new THREE.Mesh(riverGeo, riverPair.thermal);
  river.rotation.x = -Math.PI / 2;
  river.position.set(X + 20, -0.06, -4);
  reg.bind(river, riverPair);
  boundMeshes.push(river);
  root.add(river);

  // ---- 2. Realistic Cinematic Lighting Rig (balanced so night feed doesn't clip into bloom glare)
  const nightAmb = new THREE.HemisphereLight(0x556c84, 0x12161c, 0.85);
  root.add(nightAmb);

  // Hospital cool-white fluorescent entrance spill
  const hospitalLight = new THREE.PointLight(0xd9f0ff, 18, 28, 1.8);
  hospitalLight.position.set(X - 11, 5.5, 22);
  root.add(hospitalLight);

  // Warm sodium amber streetlights along sidewalks / parapet
  const sodiumCoords: [number, number][] = [
    [X + 8.3, 18],
    [X - 8.4, 16],
    [X - 8.4, 4],
    [X + 8.3, -4],
    [X - 8.4, -16],
    [X + 8.3, -29],
  ];
  const lampBulbs: THREE.PointLight[] = [];
  for (const [lx, lz] of sodiumCoords) {
    const l = new THREE.PointLight(0xff9e3c, 15, 26, 1.85);
    l.position.set(lx, 6.2, lz);
    root.add(l);
    lampBulbs.push(l);
  }

  // Alternating Red & Blue Police Cruiser Strobe Lights at the intersection roadblock
  const strobeRed = new THREE.PointLight(0xff2828, 28, 26, 1.65);
  strobeRed.position.set(X - 5.4, 2.2, -24.2);
  const strobeBlue = new THREE.PointLight(0x287bff, 28, 26, 1.65);
  strobeBlue.position.set(X + 5.4, 2.2, -24.5);
  root.add(strobeRed, strobeBlue);

  // Flickering orange firelights over burning vehicles & flaming roadside debris
  const burningSpots = mission0BurningSpots();
  const fireLights: THREE.PointLight[] = burningSpots.map((spot) => {
    const l = new THREE.PointLight(0xff5a18, 24, 20, 1.75);
    l.position.set(spot.x, 1.8, spot.z);
    root.add(l);
    return l;
  });

  // ---- 3. 10 Rigged Animated PSX Fleeing Civilians (strictly South -> North)
  const civThermalPair = reg.createDualMaterial({
    temp: 0.88,
    nvgColor: 0xc2b9ae,
    noiseScale: 0.8,
    noiseAmp: 0.03,
    solar: 0.02,
  });

  const laneSlots = [-1.9, 1.6, -0.4, 2.1, -1.4, 0.5, -2.1, 1.9, -0.8, 1.1];
  const civilians: PanicCivilian[] = Array.from({ length: 10 }, (_, idx) => {
    const cast = CIV_CAST[idx % CIV_CAST.length];
    const startZ = 28 - idx * 6.4;
    const laneOffset = laneSlots[idx % laneSlots.length];
    const startPos = pushOutOfMission0Obstacles(X + laneOffset, startZ, 0.45);
    const speed = 3.1 + (idx % 4) * 0.42;
    const clip = speed > 3.6 ? 'sprint' : cast.clip;
    const human = spawnPsxHuman(cast.fbx, cast.tex, reg, civThermalPair, clip, idx * 0.37);
    human.root.position.set(startPos.x, 0, startPos.z);
    human.root.rotation.y = Math.PI;
    root.add(human.root);
    return {
      human,
      x: startPos.x,
      z: startPos.z,
      laneOffset,
      northFork: idx % 2 === 0 ? -2.4 : 2.8,
      speed,
      yaw: Math.PI,
    };
  });

  // ---- 4. Wind-blown fluttering papers (64 instanced sheets across the street & car park)
  const PAPER_COUNT = 64;
  const paperGeo = new THREE.PlaneGeometry(0.38, 0.5);
  geometries.push(paperGeo);
  const paperPair = reg.createDualMaterial({ temp: 0.62, nvgColor: 0xe8eaec, side: THREE.DoubleSide });
  const paperMesh = new THREE.InstancedMesh(paperGeo, paperPair.thermal, PAPER_COUNT);
  paperMesh.frustumCulled = false;
  reg.bind(paperMesh, paperPair);
  boundMeshes.push(paperMesh);
  root.add(paperMesh);

  const papers: PaperParticle[] = Array.from({ length: PAPER_COUNT }, (_, i) => ({
    x: X + ((i * 73) % 28) - 14,
    y: 0.15 + ((i * 19) % 28) * 0.1,
    z: 28 - ((i * 41) % 66),
    vx: 0.8 + ((i * 17) % 10) * 0.18,
    vz: -1.1 - ((i * 29) % 10) * 0.22,
    rx: (i * 0.7) % Math.PI,
    ry: (i * 1.3) % Math.PI,
    rz: (i * 0.5) % Math.PI,
    phase: i * 0.9,
    scale: 0.75 + (i % 5) * 0.12,
  }));
  const dummy = new THREE.Object3D();

  // ---- 5. Rigged Bell Huey Evacuation Helicopter (+ lightweight rotor fallback until FBX loads)
  const heliRoot = new THREE.Group();
  heliRoot.position.set(X, 28, -76);
  heliRoot.visible = false;
  root.add(heliRoot);

  const heliSearchLight = new THREE.PointLight(0xfff4d8, 45, 38, 1.5);
  heliSearchLight.position.set(0, -1.2, 2.5);
  heliRoot.add(heliSearchLight);

  const heliProxy = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(2.2, 1.8, 6.2);
  const rotorGeo = new THREE.BoxGeometry(9.5, 0.08, 0.35);
  geometries.push(bodyGeo, rotorGeo);
  const heliBodyPair = reg.createDualMaterial({ temp: 0.78, nvgColor: 0x3f4739 });
  const proxyBody = new THREE.Mesh(bodyGeo, heliBodyPair.thermal);
  const proxyRotor = new THREE.Mesh(rotorGeo, heliBodyPair.thermal);
  proxyRotor.position.y = 1.25;
  reg.bind(proxyBody, heliBodyPair);
  reg.bind(proxyRotor, heliBodyPair);
  boundMeshes.push(proxyBody, proxyRotor);
  heliProxy.add(proxyBody, proxyRotor);
  heliRoot.add(heliProxy);

  const hueyRotors: THREE.Object3D[] = [proxyRotor];

  // ---- 6. Load diverse v2 GLB Vehicles from shared layout
  const gltfLoader = new GLTFLoader();
  const vehicles = mission0Vehicles();
  const uniqueCarFiles = [...new Set(vehicles.map((v) => v.file))];
  for (const file of uniqueCarFiles) {
    gltfLoader.load(
      `/models/mission0/cars/${file}`,
      (gltf) => {
        if (!alive) return;
        const { proto, sizeZ } = buildNormalizedVehicleProto(gltf.scene);
        for (const v of vehicles) {
          if (v.file !== file) continue;
          const wrapper = new THREE.Group();
          const car = proto.clone(true);
          car.scale.setScalar(v.length / sizeZ);
          wrapper.add(car);
          wrapper.position.set(v.x, 0, v.z);
          wrapper.rotation.y = v.rot;
          bindObject(wrapper, v.burning ? 0.62 : 0.34, 0.35, 0x454a4d);
          root.add(wrapper);
        }
      },
      undefined,
      () => {
        /* ignore offline / headless test load errors */
      },
    );
  }

  // ---- 7. Load urban buildings & clean sidewalk-aligned street furniture
  const glbPlacements: { file: string; x: number; z: number; ry: number; scale: number; temp: number }[] = [
    // Urban framing buildings
    { file: 'flat_Lshape_large_alt.glb', x: X - 18, z: 22, ry: Math.PI / 2, scale: 1.5, temp: 0.24 },
    { file: 'flat_square_brick.glb', x: X + 19, z: 23, ry: -Math.PI / 2, scale: 1.4, temp: 0.24 },
    { file: 'flat_square_concrete.glb', x: X - 14.5, z: -2, ry: Math.PI / 2, scale: 1.45, temp: 0.23 },
    { file: 'flat_Lshape_large_alt.glb', x: X - 22, z: -34, ry: Math.PI / 2, scale: 1.55, temp: 0.25 },
    { file: 'flat_square_brick.glb', x: X + 22, z: -34, ry: -Math.PI / 2, scale: 1.55, temp: 0.25 },
    // Street lamps placed strictly on sidewalks / outside river parapet (zero road clipping)
    { file: 'street_light.glb', x: X - 8.4, z: 16, ry: Math.PI / 2, scale: 1.15, temp: 0.35 },
    { file: 'street_light.glb', x: X - 8.4, z: 4, ry: Math.PI / 2, scale: 1.15, temp: 0.35 },
    { file: 'street_light.glb', x: X - 8.4, z: -16, ry: Math.PI / 2, scale: 1.15, temp: 0.35 },
    { file: 'street_light.glb', x: X + 8.3, z: 18, ry: -Math.PI / 2, scale: 1.15, temp: 0.35 },
    { file: 'street_light.glb', x: X + 8.3, z: -4, ry: -Math.PI / 2, scale: 1.15, temp: 0.35 },
    { file: 'street_light.glb', x: X + 8.3, z: -29, ry: -Math.PI / 2, scale: 1.15, temp: 0.35 },
    // Intersection traffic lights at safe corners + sidewalk bus stop + hospital dumpster + curb bins
    { file: 'traffic_light_L.glb', x: X - 9.0, z: -25.8, ry: 0, scale: 1.15, temp: 0.38 },
    { file: 'traffic_light_L.glb', x: X + 9.0, z: -16.8, ry: Math.PI, scale: 1.15, temp: 0.38 },
    { file: 'busstop_graffiti.glb', x: X - 8.6, z: 0.5, ry: Math.PI / 2, scale: 1.05, temp: 0.26 },
    { file: 'dumpster_full_lid_open.glb', x: X - 12.8, z: 14.5, ry: 0.15, scale: 1.08, temp: 0.27 },
    { file: 'metaltrashcan_beaten_overflowing.glb', x: X - 7.4, z: 9.5, ry: 0.4, scale: 1.1, temp: 0.29 },
    { file: 'metaltrashcan_beaten_overflowing.glb', x: X + 7.0, z: -14.0, ry: -0.5, scale: 1.1, temp: 0.29 },
  ];

  const uniquePropFiles = [...new Set(glbPlacements.map((p) => p.file))];
  for (const file of uniquePropFiles) {
    gltfLoader.load(
      `/models/mission0/${file}`,
      (gltf) => {
        if (!alive) return;
        const box = new THREE.Box3().setFromObject(gltf.scene, true);
        const yOff = -box.min.y;
        for (const p of glbPlacements) {
          if (p.file !== file) continue;
          const clone = gltf.scene.clone(true);
          clone.position.set(p.x, yOff * p.scale, p.z);
          clone.rotation.y = p.ry;
          clone.scale.setScalar(p.scale);
          bindObject(clone, p.temp, 0.32);
          root.add(clone);
        }
      },
      undefined,
      () => {
        /* ignore offline / test-runner asset probe failures */
      },
    );
  }

  // ---- 8. Load Bell Huey FBX + texture
  const fbxLoader = new FBXLoader();
  const texLoader = new THREE.TextureLoader();
  fbxLoader.load(
    '/models/mission0/bell-huey.fbx',
    (fbx) => {
      if (!alive) return;
      const box = new THREE.Box3().setFromObject(fbx);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scale = 11.5 / maxDim;
      fbx.scale.setScalar(scale);

      const tex = texLoader.load('/models/mission0/HueyTXTR3.png');
      tex.colorSpace = THREE.SRGBColorSpace;
      extraTextures.push(tex);

      const hotHueyPair = reg.createDualMaterial({ temp: 0.82, nvgColor: 0x3b4436, noiseScale: 0.5, noiseAmp: 0.03 });
      fbx.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          const std = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.25 });
          extraMaterials.push(std);
          reg.bind(m, pairWithOriginal(hotHueyPair, std, 0.3));
          boundMeshes.push(m);
        }
        if (/rotor|blade|prop/i.test(child.name)) hueyRotors.push(child);
      });

      if (fbx.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(fbx);
        const action = mixer.clipAction(fbx.animations[0]);
        action.play();
        mixers.push(mixer);
      }

      heliProxy.visible = false;
      heliRoot.add(fbx);
    },
    undefined,
    () => {
      /* keep proxy Huey if FBX missing */
    },
  );

  let steamAcc = 0;
  let fireSmokeAcc = 0;
  let manholeIdx = 0;
  let heliFlyProgress = 0;
  const manholes = mission0Manholes();

  return {
    update(dt, elapsed, stage, extraction, spawnSteam) {
      // 1. Alternating police cruiser red/blue strobes, sodium flicker & fire glow
      const pulse = Math.sin(elapsed * 14);
      strobeRed.intensity = pulse > 0 ? 32 : 1.5;
      strobeBlue.intensity = pulse < 0 ? 32 : 1.5;
      lampBulbs.forEach((b, i) => {
        b.intensity = 15 + Math.sin(elapsed * 1.9 + i * 2.1) * 1.2;
      });
      fireLights.forEach((l, i) => {
        l.intensity = 22 + Math.sin(elapsed * 13 + i * 2.7) * 7 + Math.cos(elapsed * 23 + i * 1.9) * 4;
      });

      // 2. Rigged fleeing panic civilians — ALL running South (+z) -> North (-z) without clipping
      for (let idx = 0; idx < civilians.length; idx++) {
        const c = civilians[idx];
        const targetX = c.z < -14 ? X + c.northFork : X + c.laneOffset;
        const steerX = THREE.MathUtils.clamp((targetX - c.x) * 1.2, -1.35, 1.35);
        const dz = -c.speed;
        const mag = Math.hypot(steerX, dz);
        let nx = c.x + (steerX / mag) * c.speed * dt;
        let nz = c.z + (dz / mag) * c.speed * dt;

        // Avoid obstacles smoothly ahead & enforce strict OBB push-out
        const probe = pushOutOfMission0Obstacles(nx, nz - 0.5, 0.55);
        if (Math.abs(probe.x - nx) > 0.05) nx += Math.sign(probe.x - nx) * dt * 2.6;
        const safe = pushOutOfMission0Obstacles(nx, nz, 0.45);
        const moveDx = safe.x - c.x;
        const moveDz = safe.z - c.z;
        c.x = safe.x;
        c.z = safe.z;

        if (c.z < -43) {
          const respawn = pushOutOfMission0Obstacles(X + c.laneOffset, 29 + (idx % 3) * 1.2, 0.45);
          c.x = respawn.x;
          c.z = respawn.z;
          c.yaw = Math.PI;
        } else if (Math.hypot(moveDx, moveDz) > 0.002) {
          const targetYaw = Math.atan2(moveDx, moveDz);
          let diff = targetYaw - c.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          c.yaw += diff * Math.min(1, dt * 8);
        }

        c.human.root.position.set(c.x, 0, c.z);
        c.human.root.rotation.y = c.yaw;
        c.human.update(dt);
      }

      // 3. Wind-blown fluttering papers
      const gust = 1 + Math.sin(elapsed * 0.9) * 0.45;
      for (let i = 0; i < PAPER_COUNT; i++) {
        const p = papers[i];
        p.x += p.vx * gust * dt;
        p.z += p.vz * gust * dt;
        p.y += Math.sin(elapsed * 3.1 + p.phase) * 0.45 * dt;
        if (p.y < 0.12) p.y = 0.18 + Math.abs(Math.sin(p.phase)) * 0.4;
        if (p.y > 3.2) p.y = 2.6;
        p.rx += dt * (2.6 + (i % 3));
        p.ry += dt * (1.8 + (i % 4) * 0.5);
        p.rz += dt * 2.1;
        if (p.x > X + 16) p.x = X - 16;
        if (p.z < -42) p.z = 30;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        paperMesh.setMatrixAt(i, dummy.matrix);
      }
      paperMesh.instanceMatrix.needsUpdate = true;

      // 4. Continuous visible manhole steam vents (2 vents per tick) & burning car smoke plumes
      steamAcc += dt;
      if (steamAcc >= 0.14) {
        steamAcc = 0;
        for (let k = 0; k < 2; k++) {
          const m = manholes[manholeIdx % manholes.length];
          manholeIdx++;
          spawnSteam(m.x + (Math.random() - 0.5) * 0.25, m.z + (Math.random() - 0.5) * 0.25, 'steam');
        }
      }
      fireSmokeAcc += dt;
      if (fireSmokeAcc >= 0.18) {
        fireSmokeAcc = 0;
        for (const spot of burningSpots) {
          spawnSteam(spot.x + (Math.random() - 0.5) * 0.8, spot.z + (Math.random() - 0.5) * 0.8, 'fire');
        }
      }

      // 5. Rigged Bell Huey Evacuation Helicopter descent on Wave 3 horde / Heli extract
      const showHeli = stage === 'wave3_miniboss' || stage === 'heli_extract' || stage === 'done';
      heliRoot.visible = showHeli;
      if (showHeli && extraction) {
        const targetFactor = stage === 'heli_extract' || stage === 'done' ? 1 : 0.48;
        heliFlyProgress = THREE.MathUtils.damp(heliFlyProgress, targetFactor, 1.3, dt);
        const hx = THREE.MathUtils.lerp(X + 18, extraction.x, heliFlyProgress);
        const hy = THREE.MathUtils.lerp(24, 3.2, heliFlyProgress) + Math.sin(elapsed * 2.4) * 0.22;
        const hz = THREE.MathUtils.lerp(-78, extraction.z, heliFlyProgress);
        heliRoot.position.set(hx, hy, hz);
        heliRoot.rotation.set(
          stage === 'heli_extract' ? 0.04 : 0.16,
          Math.sin(elapsed * 0.5) * 0.12,
          Math.cos(elapsed * 1.3) * 0.04,
        );
        for (const r of hueyRotors) r.rotation.y += dt * 28;
        for (const m of mixers) m.update(dt);
      }
    },

    dispose() {
      alive = false;
      for (const c of civilians) c.human.dispose();
      for (const m of boundMeshes) reg.unbind(m);
      for (const g of geometries) g.dispose();
      for (const m of extraMaterials) m.dispose();
      for (const t of extraTextures) t.dispose();
      root.removeFromParent();
    },
  };
}
