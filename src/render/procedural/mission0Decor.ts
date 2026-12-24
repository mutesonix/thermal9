import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ARENA_X } from '../../game/arena';
import {
  M0,
  MISSION0_CRASH,
  mission0Assets,
  mission0Flares,
  mission0Furniture,
  mission0Manholes,
  mission0SandbagBlocks,
  mission0Vehicles,
  pushOutOfMission0Obstacles,
  type Mission0Stage,
  type Mission0VehicleSpec,
} from '../../game/mission0';
import { getMission0Layout } from '../../game/mission0Layout';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { glbLoader, loadOptionalGlb, pairWithOriginal } from '../glbWorld';
import { surfaceTexture } from './cityKit';
import { createMission0Dressing } from './mission0Dressing';
import { rotorWash } from '../fx/rotorWash';
import { spawnPsxHuman, type PsxClipName, type PsxHumanHandle } from './psxHumanRig';

// ============================================================================
// MISSION 0 DRESSING — everything the hand-made tutorial map shows on top of the city kit:
//   vehicles (Tawan's add_20261218_v2 models + the traffic pack), street lights, traffic lights,
//   junk (crates / pallets / boxes / bins), litter, parking paint, the river, fleeing civilians
//   (rigged Characters_PSX + UAL clips), manhole steam, smoke columns, the Bell Huey and the Hive's
//   tentacles in the extraction cutscene (timeline: MISSION0_CRASH in game/mission0.ts).
// ============================================================================

export interface Mission0DecorFrame {
  dt: number;
  elapsed: number;
  stage: Mission0Stage | null;
  crashT: number | null;
  extraction: { x: number; z: number } | null;
  spawnPuff: (x: number, y: number, z: number, kind: 'steam' | 'dust' | 'plume' | 'tower' | 'flare') => void;
  /** the drone camera: civilians are only removed once they are out of its view */
  camera?: THREE.Camera;
}

/** where Dao is drawn while the cutscene owns her (seated in the Huey, then dragged off by a tentacle) */
export interface DaoOverride {
  x: number;
  y: number;
  z: number;
  yaw: number;
  visible: boolean;
  anim: PsxClipName;
}

export interface Mission0Decor {
  update: (f: Mission0DecorFrame) => void;
  daoOverride: () => DaoOverride | null;
  /** the Huey is sitting on the road at the LZ */
  heliDown: () => boolean;
  dispose: () => void;
}

const X = ARENA_X;

/** which way each model's nose points in its own file (yaw that turns it to +z) */
export const MODEL_FRONT_YAW: Record<string, number> = {
  '2005_nissan_march.glb': 0,
  '2015_mazda2.glb': 0,
  '2016_toyota_crown_police.glb': 0,
  '2017_toyota_rav4.glb': 0,
  '2005_toyota_hiace.glb': -Math.PI / 2,
  '2006_isuzu_elf.glb': -Math.PI / 2,
  '2010_toyota_prius.glb': -Math.PI / 2,
  '2022_toyota_esquire.glb': -Math.PI / 2,
  '2027_mercedes-benz_gls_facelift_low_poly.glb': -Math.PI / 2,
  'toyota_hiace_ambulance.glb': -Math.PI / 2,
  'daf_trailer.glb': Math.PI,
  'toyota_aeroace.glb': -Math.PI / 2,
};

const CIV_CAST: readonly string[] = [
  'Character_01',
  'Character_Female_05',
  'Character_25_Doctor',
  'Character_04',
  'Character_29_Female',
  'Character_23_Female_Doctor',
  'Character_12',
  'Character_Female_02',
  'Character_09',
  'Character_27_Female_HM',
  'Character_30',
  'Character_Female_11',
  'Character_07',
  'Character_23_Firefighter',
];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Wrap a model so its footprint is centred on the origin, it stands on y = 0 and its longest
 * horizontal side runs along z (when `alongZ`). Returns the wrapper and the size after that.
 */
function normalized(obj: THREE.Object3D, yaw = 0): { group: THREE.Group; size: THREE.Vector3 } {
  const inner = new THREE.Group();
  inner.add(obj);
  inner.rotation.y = yaw;
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner, true);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  const group = new THREE.Group();
  group.add(inner);
  return { group, size: box.getSize(new THREE.Vector3()) };
}

/** horizontal direction from a prop's base (its lowest vertices) to the middle of its footprint: a lamp's arm */
export function armDirection(obj: THREE.Object3D): THREE.Vector2 {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const v = new THREE.Vector3();
  let bx = 0;
  let bz = 0;
  let n = 0;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (v.y < box.min.y + 0.35) {
        bx += v.x;
        bz += v.z;
        n++;
      }
    }
  });
  const c = box.getCenter(new THREE.Vector3());
  if (!n) return new THREE.Vector2(1, 0);
  const d = new THREE.Vector2(c.x - bx / n, c.z - bz / n);
  return d.lengthSq() > 1e-6 ? d.normalize() : new THREE.Vector2(1, 0);
}

export function createMission0Decor(reg: MaterialRegistry, scene: THREE.Scene): Mission0Decor {
  const root = new THREE.Group();
  root.name = 'Mission0Decor';
  scene.add(root);
  const dressing = createMission0Dressing(reg, root);

  const boundMeshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];
  let alive = true;

  // one thermal pair per temperature step, shared by everything at that temperature
  const pairCache = new Map<string, DualMaterialPair>();
  const pairFor = (temp: number, nvgColor = 0x3b423c, noise = 0.04) => {
    const key = `${temp.toFixed(2)}|${nvgColor}|${noise}`;
    let p = pairCache.get(key);
    if (!p) {
      p = reg.createDualMaterial({ temp, nvgColor, noiseScale: 0.4, noiseAmp: noise, solar: 0.04 });
      pairCache.set(key, p);
    }
    return p;
  };
  const bindObject = (obj: THREE.Object3D, temp: number, detail = 0.35, nvgColor = 0x3b423c, shadows = true) => {
    const pair = pairFor(temp, nvgColor);
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = shadows;
      m.receiveShadow = true;
      const orig = Array.isArray(m.material) ? m.material[0] : m.material;
      reg.bind(m, orig ? pairWithOriginal(pair, orig, detail) : pair);
      boundMeshes.push(m);
    });
  };
  const addMesh = (geo: THREE.BufferGeometry, pair: DualMaterialPair, parent: THREE.Object3D = root) => {
    geometries.push(geo);
    const m = new THREE.Mesh(geo, pair.thermal);
    reg.bind(m, pair);
    boundMeshes.push(m);
    parent.add(m);
    return m;
  };
  const instanced = (geo: THREE.BufferGeometry, pair: DualMaterialPair, count: number, shadows = false) => {
    geometries.push(geo);
    const m = new THREE.InstancedMesh(geo, pair.thermal, count);
    m.castShadow = shadows;
    m.receiveShadow = true;
    reg.bind(m, pair);
    boundMeshes.push(m);
    root.add(m);
    return m;
  };
  const dummy = new THREE.Object3D();
  const R = rng(0x0d0a0);
  let riverBob: { o: THREE.Object3D; y: number; ph: number; roll: number }[] = [];
  const riverFires: THREE.Vector3[] = [];
  let riverSmoke = 0;

  // ------------------------------------------------------------------ river + far bank
  {
    // the river runs from the multi-storey car park (z 13) south past the LZ
    const water = addMesh(new THREE.PlaneGeometry(40, 120).rotateX(-Math.PI / 2), reg.createDualMaterial({ temp: 0.08, nvgColor: 0x0b161c, noiseScale: 0.6, noiseAmp: 0.03, solar: 0.01, roughness: 0.15, metalness: 0.3 }));
    // just above the street ground, which runs under the whole map since the city-kit streets (it hid the river)
    const WY = 0.02;
    water.position.set(M0.riverX + 20.3, WY, -47);
    // embankment drop from the parapet to the water
    const bank = addMesh(new THREE.BoxGeometry(1.2, 0.9, 30), pairFor(0.2, 0x353a34));
    bank.position.set(M0.riverX + 0.85, -0.2, 0);
    // far bank: a dark row of warehouses / flats across the water (silhouettes, a few warm windows)
    const r = rng(77);
    for (let i = 0; i < 9; i++) {
      const w = 7 + r() * 8;
      const h = 6 + r() * 12;
      const b = addMesh(new THREE.BoxGeometry(w, h, 8 + r() * 6), pairFor(0.2 + r() * 0.05, 0x22261f));
      b.position.set(M0.riverX + 44 + r() * 6, h / 2 - 0.3, 54 - i * 11.5 - r() * 3);
      b.castShadow = true;
    }

    // ripples on the water, so it reads as a river and not a slab (Tawan, round 9: "what is this empty patch?")
    {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d')!;
      g.fillStyle = '#808080';
      g.fillRect(0, 0, 256, 256);
      const rr = rng(4242);
      for (let i = 0; i < 220; i++) {
        const v = rr() < 0.5 ? 150 + rr() * 70 : 40 + rr() * 50;
        g.strokeStyle = `rgba(${v},${v},${v},${0.35 + rr() * 0.4})`;
        g.lineWidth = 1 + rr() * 2.5;
        const x = rr() * 256;
        const y = rr() * 256;
        const l = 10 + rr() * 40;
        g.beginPath();
        g.moveTo(x - l / 2, y);
        g.quadraticCurveTo(x, y + (rr() - 0.5) * 6, x + l / 2, y);
        g.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      extraTextures.push(tex);
      const u = (water.material as THREE.ShaderMaterial).uniforms;
      if (u?.uDetailMap) {
        u.uDetailMap.value = tex;
        u.uDetailAmp.value = 0.12;
        u.uDetailMid.value = 0.5;
        u.uDetailWorld.value = 7;
        u.uDetailBreak.value = 1;
      }
    }

    // the stretch of river between the car park and the store: a Chao Phraya-style pier with a sala, a river bus
    // and long-tail boats tied up, one capsized, water hyacinth and rubbish drifting down
    const wood = pairFor(0.19, 0x3e3a30, 0.07);
    const woodDark = pairFor(0.16, 0x2c2a24, 0.07);
    const hull = pairFor(0.17, 0x3a3e3a, 0.05);
    const hullWarm = pairFor(0.24, 0x4a4e48, 0.05);
    const tin = pairFor(0.18, 0x4a4d48, 0.05);
    const px = M0.riverX + 0.6;
    // deck on posts, just under the parapet's top
    const deck = addMesh(new THREE.BoxGeometry(8.4, 0.18, 4), wood);
    deck.position.set(px + 4.2, WY + 0.4, 3);
    deck.receiveShadow = true;
    const boards = instanced(new THREE.BoxGeometry(0.06, 0.03, 4), woodDark, 24);
    for (let i = 0; i < 24; i++) {
      dummy.position.set(px + 0.2 + i * 0.35, WY + 0.505, 3);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boards.setMatrixAt(i, dummy.matrix);
    }
    const posts = instanced(new THREE.CylinderGeometry(0.14, 0.16, 1.6, 6), woodDark, 10, true);
    for (let i = 0; i < 10; i++) {
      dummy.position.set(px + 0.6 + (i % 5) * 1.9, WY - 0.3, i < 5 ? 1.1 : 4.9);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
    }
    // the sala at the end: four posts, a Thai gable of tin, a name board towards the drone
    const salaX = px + 6.4;
    const salaPosts = instanced(new THREE.BoxGeometry(0.16, 2.6, 0.16), wood, 4, true);
    [[-1.5, -1.6], [1.5, -1.6], [-1.5, 1.6], [1.5, 1.6]].forEach(([dx, dz], i) => {
      dummy.position.set(salaX + dx, WY + 1.8, 3 + dz);
      dummy.updateMatrix();
      salaPosts.setMatrixAt(i, dummy.matrix);
    });
    for (const sd of [-1, 1]) {
      const slope = addMesh(new THREE.BoxGeometry(4.2, 0.06, 2.3), tin);
      slope.position.set(salaX, WY + 3.5, 3 + sd * 1.0);
      slope.rotation.x = sd * 0.55;
      slope.castShadow = true;
    }
    const ridge = addMesh(new THREE.BoxGeometry(4.4, 0.12, 0.2), woodDark);
    ridge.position.set(salaX, WY + 4.07, 3);
    {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const draw = () => {
        const g = c.getContext('2d')!;
        g.fillStyle = '#1a1a1a';
        g.fillRect(0, 0, 512, 128);
        g.fillStyle = '#f0f0f0';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = 'bold 64px "MiSans Thai", sans-serif';
        g.fillText('ท่าเรือ นครหลวง', 256, 66);
        tex.needsUpdate = true;
      };
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      extraTextures.push(tex);
      draw();
      document.fonts?.ready.then(() => alive && draw());
      const pair = reg.createDualMaterial({ temp: 0.26, nvgColor: 0xffffff, noiseAmp: 0.01, solar: 0 });
      pair.thermal.uniforms.uDetailMap.value = tex;
      pair.thermal.uniforms.uDetailAmp.value = 0.4;
      pair.thermal.uniforms.uDetailMid.value = 0.5;
      pair.nvg.map = tex;
      pair.nvg.needsUpdate = true;
      const board = addMesh(new THREE.PlaneGeometry(3.4, 0.85), pair);
      board.position.set(salaX, WY + 2.9, 3 - 1.7);
      board.rotation.y = Math.PI;
    }
    // a boat hull: a box pinched to a point at the bow, the bow raised, open on top
    const boatGeo = (len: number, beam: number, depth: number, rise: number) => {
      const g = new THREE.BoxGeometry(beam, depth, len, 2, 1, 12);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const t = p.getZ(i) / len + 0.5; // 0 stern, 1 bow
        const pinch = t > 0.7 ? 1 - ((t - 0.7) / 0.3) ** 1.4 * 0.95 : t < 0.08 ? 0.85 + t * 1.8 : 1;
        const bottom = p.getY(i) < 0;
        p.setX(i, p.getX(i) * pinch * (bottom ? 0.7 : 1));
        p.setY(i, p.getY(i) + (t > 0.6 ? ((t - 0.6) / 0.4) ** 2 * rise : 0));
      }
      g.computeVertexNormals();
      return g;
    };
    const bob: { o: THREE.Object3D; y: number; ph: number; roll: number }[] = [];
    const boat = (x: number, z: number, yaw: number, len: number, warm: boolean, capsized = false, burning = false) => {
      const grp = new THREE.Group();
      const h = addMesh(boatGeo(len, len * 0.16, 0.55, 0.6), burning ? pairFor(0.55, 0x2a2622, 0.12) : warm ? hullWarm : hull, grp);
      h.castShadow = true;
      if (capsized) h.rotation.z = Math.PI * 0.92;
      else {
        // the long-tail: engine on a pivot at the stern, the shaft trailing into the water
        const eng = addMesh(new THREE.BoxGeometry(0.5, 0.45, 0.8), warm ? pairFor(0.42, 0x5a5a52) : pairFor(0.26, 0x4a4a44), grp);
        eng.position.set(0, 0.45, -len / 2 + 0.2);
        const shaft = addMesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 5), woodDark, grp);
        shaft.position.set(0, 0.1, -len / 2 - 1.2);
        shaft.rotation.x = Math.PI / 2 - 0.25;
        for (let k = 0; k < 3; k++) {
          const seat = addMesh(new THREE.BoxGeometry(len * 0.15, 0.05, 0.3), wood, grp);
          seat.position.set(0, 0.2, -len * 0.25 + k * len * 0.2);
        }
      }
      grp.position.set(x, WY + (capsized ? 0.12 : 0.18), z);
      grp.rotation.y = yaw;
      root.add(grp);
      bob.push({ o: grp, y: grp.position.y, ph: x * 1.7 + z, roll: 0 });
      if (burning) riverFires.push(new THREE.Vector3(x, WY + 0.7, z));
    };
    boat(px + 2.2, 7.4, 0.12, 7.5, false);
    boat(px + 4.6, -1.4, -0.08, 8, true);
    boat(px + 10, 10.6, 0.6, 7, false, true);
    // one burning where the drone over the avenue sees it, smoke drifting off it
    boat(px + 3.4, 11, -0.3, 7, true, false, true);
    // the river bus: long, low, a cabin roof on posts, tied up along the pier head
    {
      const grp = new THREE.Group();
      const len = 13;
      const h = addMesh(boatGeo(len, 2.9, 0.9, 0.7), hull, grp);
      h.castShadow = true;
      const roof = addMesh(new THREE.BoxGeometry(2.6, 0.1, len * 0.62), tin, grp);
      roof.position.set(0, 2.05, -0.6);
      roof.castShadow = true;
      const cabin = addMesh(new THREE.BoxGeometry(2.7, 0.55, len * 0.6), pairFor(0.2, 0x40443e), grp);
      cabin.position.set(0, 0.62, -0.6);
      const windows = addMesh(new THREE.BoxGeometry(2.72, 0.5, len * 0.58), pairFor(0.11, 0x101412), grp);
      windows.position.set(0, 1.35, -0.6);
      grp.position.set(salaX + 3.6, WY + 0.3, 3.2);
      root.add(grp);
      bob.push({ o: grp, y: grp.position.y, ph: 0.4, roll: 0 });
    }
    riverBob = bob;
    // water hyacinth rafts and floating rubbish (a little warmer than the water, so they show against it)
    const weedSpots: [number, number, number][] = [];
    const rr = rng(911);
    while (weedSpots.length < 34) {
      const x = M0.riverX + 1.5 + rr() * 38;
      const z = -3.5 + rr() * 16;
      if (x < px + 18 && z > -3 && z < 9.5) continue; // the pier, the boats tied to it
      weedSpots.push([x, z, 0.6 + rr() * 1.6]);
    }
    const weed = instanced(new THREE.IcosahedronGeometry(0.5, 1), pairFor(0.19, 0x2c3a2a, 0.1), weedSpots.length * 4);
    let wn = 0;
    for (const [x, z, s] of weedSpots)
      for (let k = 0; k < 4; k++) {
        dummy.position.set(x + (rr() - 0.5) * s * 1.6, WY + 0.03, z + (rr() - 0.5) * s * 1.6);
        dummy.rotation.set(0, rr() * 3, 0);
        dummy.scale.set(s * (0.8 + rr() * 0.6), 0.1, s * (0.6 + rr() * 0.6));
        dummy.updateMatrix();
        weed.setMatrixAt(wn++, dummy.matrix);
      }
    weed.count = wn;
    const junk = instanced(new THREE.BoxGeometry(1, 1, 1), pairFor(0.21, 0x6a6c66, 0.05), 40);
    for (let i = 0; i < 40; i++) {
      const x = M0.riverX + 1 + rr() * 39;
      const z = -3.8 + rr() * 16.5;
      const s = 0.2 + rr() * 0.5;
      dummy.position.set(x, WY + 0.05, z);
      dummy.rotation.set(rr() * 0.4, rr() * 3, rr() * 0.4);
      dummy.scale.set(s, s * 0.4, s * (0.6 + rr()));
      dummy.updateMatrix();
      junk.setMatrixAt(i, dummy.matrix);
    }
    for (const m of [boards, posts, salaPosts, weed, junk]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }

  // ------------------------------------------------------------------ ground paint + litter
  {
    // parking bay lines in the car park
    const paint = pairFor(0.165, 0x8a8f88, 0.02);
    const lot = M0.lot;
    const lines = instanced(new THREE.BoxGeometry(0.12, 0.012, 4.8), paint, 30);
    let n = 0;
    for (const zc of [32.6, 18.4]) {
      for (let i = 0; i <= 12; i++) {
        const x = lot.x0 + 1.8 - 1.375 + i * 2.75;
        if (x > lot.x1 - 0.2 || n >= 30) break;
        dummy.position.set(x, 0.006, zc);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lines.setMatrixAt(n++, dummy.matrix);
      }
    }
    lines.count = n;
    lines.instanceMatrix.needsUpdate = true;

    // scattered paper (A4 sized, lying flat), plastic, chunks of plaster and glass round the wrecks
    const walk = [
      { x0: lot.x0, x1: lot.x1, z0: lot.z0, z1: lot.z1, n: 70 },
      { x0: X - 9, x1: X + 9, z0: -51, z1: 15, n: 130 },
      { x0: X - 45, x1: X + 45, z0: -33, z1: -15, n: 110 },
    ];
    const paperGeo = new THREE.PlaneGeometry(0.21, 0.297).rotateX(-Math.PI / 2);
    const papers = instanced(paperGeo, reg.createDualMaterial({ temp: 0.23, nvgColor: 0xb8b8b2, side: THREE.DoubleSide, noiseAmp: 0.01 }), 320);
    const chunkGeo = new THREE.BoxGeometry(1, 1, 1);
    const chunks = instanced(chunkGeo, pairFor(0.21, 0x4a4b45), 260);
    let pi = 0;
    let ci = 0;
    for (const w of walk) {
      for (let i = 0; i < w.n; i++) {
        const x = w.x0 + R() * (w.x1 - w.x0);
        const z = w.z0 + R() * (w.z1 - w.z0);
        // paper drifts into the kerbs: bias towards the sidewalk edges
        if (pi < 320 && R() < 0.62) {
          dummy.position.set(x, 0.012 + R() * 0.01, z);
          dummy.rotation.set((R() - 0.5) * 0.25, R() * Math.PI * 2, (R() - 0.5) * 0.25);
          const s = R() < 0.25 ? 0.55 + R() * 0.3 : 0.85 + R() * 0.3; // torn scraps and whole sheets
          dummy.scale.set(s, 1, s);
          dummy.updateMatrix();
          papers.setMatrixAt(pi++, dummy.matrix);
        } else if (ci < 260) {
          const s = 0.05 + R() * 0.14;
          dummy.position.set(x, s * 0.3, z);
          dummy.rotation.set(R() * 0.6, R() * Math.PI * 2, R() * 0.6);
          dummy.scale.set(s * (1 + R()), s * 0.55, s);
          dummy.updateMatrix();
          chunks.setMatrixAt(ci++, dummy.matrix);
        }
      }
    }
    papers.count = pi;
    chunks.count = ci;
    papers.instanceMatrix.needsUpdate = true;
    chunks.instanceMatrix.needsUpdate = true;
  }

  // a few loose sheets the wind keeps lifting (small, low, mostly skidding along the street)
  const FLY = 16;
  const flyMesh = instanced(new THREE.PlaneGeometry(0.21, 0.297), reg.createDualMaterial({ temp: 0.25, nvgColor: 0xc8c8c2, side: THREE.DoubleSide }), FLY);
  flyMesh.frustumCulled = false;
  const flyers = Array.from({ length: FLY }, (_, i) => ({
    x: X + (R() - 0.5) * 16,
    y: 0.05,
    z: 14 - R() * 60,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: R() * 3,
    ry: R() * 3,
    phase: i * 1.7,
  }));

  // ------------------------------------------------------------------ lights (kept few: every light costs every material)
  root.add(new THREE.HemisphereLight(0x556c84, 0x12161c, 0.85));
  const hospitalLight = new THREE.PointLight(0xd9f0ff, 22, 30, 1.8);
  hospitalLight.position.set(X - 8, 5, 34.5);
  root.add(hospitalLight);
  // street furniture: hand-made list or FURN_ objects from the Blender layout (game/mission0.ts)
  const furnitureSpots = mission0Furniture();
  const lampPos = furnitureSpots.filter((f) => f.file === 'street_light.glb');
  const lampLights: THREE.PointLight[] = [];
  // only a few lamps cast light (every light costs every material)
  const LIT = getMission0Layout()?.furniture.length ? new Set(lampPos.map((_, i) => i).filter((i) => i % 3 === 0).slice(0, 8)) : new Set([0, 3, 6, 9, 13, 17]);
  lampPos.forEach((p, i) => {
    if (!LIT.has(i)) return;
    const l = new THREE.PointLight(0xffa04a, 16, 22, 1.8);
    l.position.set(p.x + Math.sin(p.face) * 1.6, 6.0, p.z + Math.cos(p.face) * 1.6);
    root.add(l);
    lampLights.push(l);
  });
  // hot lamp heads in thermal (sodium bulbs run warm): small glowing boxes under each arm
  {
    const heads = instanced(new THREE.BoxGeometry(0.45, 0.16, 0.3), reg.createDualMaterial({ temp: 0.9, nvgColor: 0xffd08a, nvgEmissive: 0xffa040, nvgEmissiveIntensity: 2.2 }), lampPos.length);
    lampPos.forEach((p, i) => {
      dummy.position.set(p.x + Math.sin(p.face) * 1.75, 6.25, p.z + Math.cos(p.face) * 1.75);
      dummy.rotation.set(0, p.face, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);
    });
    heads.instanceMatrix.needsUpdate = true;
  }
  const strobeRed = new THREE.PointLight(0xff2828, 30, 24, 1.65);
  strobeRed.position.set(X - 3.9, 2.0, -16.6);
  const strobeBlue = new THREE.PointLight(0x287bff, 30, 24, 1.65);
  strobeBlue.position.set(X + 4.1, 2.0, -16.9);
  root.add(strobeRed, strobeBlue);

  // ------------------------------------------------------------------ vehicles
  const vehicles = mission0Vehicles();
  const placeVehicle = (proto: THREE.Group, v: Mission0VehicleSpec, sizeZ: number) => {
    // several of the car files are rigged (wheel bones): a plain clone() would keep skinning to the
    // prototype's skeleton and leave the body sunk into the road
    const car = SkeletonUtils.clone(proto) as THREE.Group;
    car.scale.setScalar(v.length / Math.max(0.01, sizeZ));
    const wrapper = new THREE.Group();
    wrapper.add(car);
    wrapper.position.set(v.x, 0, v.z);
    wrapper.rotation.y = v.rot;
    if (v.crashed) {
      // nose down on a blown tyre, a little rolled
      car.rotation.x = 0.06;
      car.rotation.z = 0.09;
      car.position.y = -0.08;
    }
    const temp = v.burning ? 0.66 : R() < 0.25 ? 0.4 : 0.27; // a few engines are still warm
    bindObject(wrapper, temp, 0.35, v.burning ? 0x1c1a18 : 0x454a4d);
    root.add(wrapper);
  };
  const named = [...new Set(vehicles.filter((v) => !v.file.startsWith('pack:')).map((v) => v.file))];
  for (const file of named) {
    glbLoader.load(
      `/models/mission0/cars/${file}`,
      (gltf) => {
        if (!alive) return;
        const { group, size } = normalized(gltf.scene, MODEL_FRONT_YAW[file] ?? 0);
        for (const v of vehicles) if (v.file === file) placeVehicle(group, v, size.z);
      },
      undefined,
      () => undefined,
    );
  }
  // the traffic pack: ~55 vehicles in one file, split into one prototype per vehicle by touching parts
  if (vehicles.some((v) => v.file.startsWith('pack:'))) {
    glbLoader.load(
      '/models/mission0/cars/traffic_pack.glb',
      (gltf) => {
        if (!alive) return;
        const protos = splitPack(gltf);
        for (const v of vehicles) {
          if (!v.file.startsWith('pack:')) continue;
          const list = protos[v.file.slice(5) as 'car' | 'van' | 'truck'];
          const p = list.length ? list[(v.variant ?? 0) % list.length] : null;
          if (p) placeVehicle(p.group, v, p.size.z);
        }
      },
      undefined,
      () => undefined,
    );
  }

  // ------------------------------------------------------------------ street furniture + junk
  const furniture = (file: string, place: { x: number; y?: number; z: number; face: number; s?: number }[], temp: number, alignArm: boolean) => {
    glbLoader.load(
      `/models/mission0/${file}`,
      (gltf) => {
        if (!alive) return;
        // turn the model so its arm (or its open side) points along +z, then centre it on its base
        let yaw = 0;
        if (alignArm) {
          const d = armDirection(gltf.scene);
          yaw = Math.atan2(d.x, d.y);
        }
        const inner = new THREE.Group();
        inner.add(gltf.scene);
        inner.rotation.y = -yaw;
        inner.updateMatrixWorld(true);
        // base centre: for arm props the pole, else the footprint centre
        const box = new THREE.Box3().setFromObject(inner, true);
        const c = box.getCenter(new THREE.Vector3());
        let ox = c.x;
        let oz = c.z;
        if (alignArm) {
          const halfZ = (box.max.z - box.min.z) / 2;
          oz = c.z - halfZ + 0.25; // pole at the -z end, arm towards +z
          ox = c.x;
        }
        inner.position.set(-ox, -box.min.y, -oz);
        const proto = new THREE.Group();
        proto.add(inner);
        for (const p of place) {
          const o = proto.clone(true);
          o.position.set(p.x, p.y ?? 0, p.z);
          o.rotation.y = p.face;
          o.scale.setScalar(p.s ?? 1);
          bindObject(o, temp, 0.32);
          root.add(o);
        }
      },
      undefined,
      () => console.warn(`[mission0 layout] โหลด /models/mission0/${file} ไม่ได้ — ข้ามไป`),
    );
  };
  const FURN_TEMP: Record<string, [number, boolean]> = {
    'street_light.glb': [0.3, true],
    'traffic_light_L.glb': [0.32, true],
    'busstop_graffiti.glb': [0.25, false],
    'dumpster_full_lid_open.glb': [0.27, false],
    'metaltrashcan_beaten_overflowing.glb': [0.29, false],
  };
  for (const [file, [temp, arm]] of Object.entries(FURN_TEMP)) {
    const place = furnitureSpots.filter((f) => f.file === file);
    if (place.length) furniture(file, place, temp, arm);
  }
  // free-placed models from the Blender layout (ASSET_<file>): centred on their footprint, base on the object's height
  {
    const byFile = new Map<string, { x: number; y: number; z: number; face: number; s: number }[]>();
    const hot = new Set<string>();
    for (const a of mission0Assets()) {
      byFile.set(a.file, [...(byFile.get(a.file) ?? []), { x: a.x, y: a.y, z: a.z, face: a.yaw, s: a.scale }]);
      if (a.hot) hot.add(a.file);
    }
    for (const [file, list] of byFile) furniture(file, list, hot.has(file) ? 0.8 : 0.3, false);
  }
  // crates / pallets / cardboard boxes (crates.glb, the same pack the FOB uses)
  void loadOptionalGlb('crates.glb').then((g) => {
    if (!alive || !g) return;
    const pieces = cratePieces(g);
    if (!pieces.length) return;
    const r = rng(0xb0c5);
    const spots: { x: number; z: number; n: number }[] = [
      { x: X - 21.5, z: 1.2, n: 5 }, // alley
      { x: X - 22, z: 32, n: 4 }, // hospital service bay
      { x: X + 7.4, z: 30.5, n: 3 },
      { x: X - 7.5, z: 4.5, n: 3 }, // shop fronts
      { x: X - 7.6, z: -12.5, n: 3 },
      { x: X - 13, z: -16.5, n: 4 },
      { x: X + 12.5, z: -31, n: 4 },
      { x: X - 30, z: -31.5, n: 3 },
      { x: X + 34, z: -16.5, n: 3 },
      { x: X + 7.3, z: -45, n: 3 },
      { x: X - 7.6, z: -38.5, n: 2 },
    ];
    for (const s of spots) {
      for (let i = 0; i < s.n; i++) {
        const p = pieces[Math.floor(r() * pieces.length)];
        const o = p.group.clone(true);
        o.scale.setScalar(p.scale * (0.85 + r() * 0.3));
        o.position.set(s.x + (r() - 0.5) * 2.2, 0, s.z + (r() - 0.5) * 2.2);
        o.rotation.y = r() * Math.PI * 2;
        if (r() < 0.2) {
          o.rotation.z = Math.PI / 2; // knocked over
          o.position.y = 0.2;
        }
        bindObject(o, 0.24, 0.3);
        root.add(o);
      }
    }
  });

  // ------------------------------------------------------------------ fleeing civilians
  interface Civ {
    human: PsxHumanHandle | null;
    cast: string;
    x: number;
    z: number;
    yaw: number;
    speed: number;
    lane: number;
    exitX: number;
    active: boolean;
    delay: number;
    /** women run a touch smaller (and everyone's height varies a little) */
    height: number;
    /** turned off the avenue into the cross street (before the roadblock) */
    turned: boolean;
    crossZ: number;
    /** which way they last stepped round a car (+1 / -1), kept so they don't dither at a bumper */
    dodge: number;
    /** run | roll (tripped, tumbling forward) | fall (knocked flat) | getup */
    state: 'run' | 'roll' | 'fall' | 'getup';
    stateT: number;
  }
  const civPair = reg.createDualMaterial({ temp: 0.88, nvgColor: 0xc2b9ae, noiseScale: 0.8, noiseAmp: 0.03, solar: 0.02 });
  // everyone runs along the footpaths (Tawan), clear of the lamp posts at ±8.3
  const LANES = [-7.4, 7.3, -6.8, 6.9, -7.8, 7.7];
  // a crowd, not a trickle (Tawan): ~46 people pouring out of the hospital and down the avenue
  const CIV_COUNT = 46;
  const civs: Civ[] = Array.from({ length: CIV_COUNT }, (_, i) => ({
    human: null,
    cast: CIV_CAST[i % CIV_CAST.length],
    x: 0,
    z: 0,
    yaw: Math.PI,
    speed: 2.6 + R() * 1.9,
    lane: LANES[i % LANES.length] + (R() - 0.5) * 1.1,
    exitX: R() < 0.5 ? 1 : -1,
    active: false,
    // a steady stream out of the doors from the very first frame
    delay: i * 0.32 + R() * 0.25,
    height: /female/i.test(CIV_CAST[i % CIV_CAST.length]) ? 0.92 + R() * 0.05 : 0.99 + R() * 0.07,
    turned: false,
    dodge: R() < 0.5 ? 1 : -1,
    // the cross street's north footpath, between the kerb (J + 6) and the corner buildings (J + 9)
    crossZ: M0.junctionZ + 7.1 + (R() - 0.5) * 0.7,
    state: 'run' as const,
    stateT: 0,
  }));
  const camVP = new THREE.Matrix4();
  const ndc = new THREE.Vector3();
  // the hospital's front doors (its facade is z = 36.5): everyone comes out through these, nobody pops into view
  // (Tawan, round 5)
  const HOSPITAL_DOORS = [X - 14, X + 3];
  const DOOR_Z = 36.5;
  const startCiv = (c: Civ) => {
    const dx = HOSPITAL_DOORS[Math.floor(R() * HOSPITAL_DOORS.length)];
    c.x = dx + (R() - 0.5) * 1.6;
    c.z = DOOR_Z - 0.35;
    c.yaw = Math.PI;
    c.active = true;
    c.turned = false;
    c.state = 'run';
    c.stateT = 0;
    if (!c.human) {
      c.human = spawnPsxHuman(`${c.cast}.fbx`, `${c.cast}.png`, reg, civPair, 'sprint', R() * 0.6);
      c.human.root.scale.setScalar(c.height);
      root.add(c.human.root);
    }
    c.human.root.visible = true;
    c.human.setAnim(c.speed > 3.6 ? 'sprint' : 'jog', 1);
  };
  // the doorways themselves: lit lobbies (warm in FLIR) behind open glass doors, with a canopy over each
  {
    const lobbyPair = pairFor(0.46, 0x5a4a30);
    const framePair = pairFor(0.24, 0x3a3d38);
    for (const dx of HOSPITAL_DOORS) {
      const lobby = addMesh(new THREE.PlaneGeometry(3.2, 2.7), lobbyPair, root);
      lobby.position.set(dx, 1.35, DOOR_Z - 0.03);
      lobby.rotation.y = Math.PI;
      for (const sx of [-1.7, 1.7]) {
        const post = addMesh(new THREE.BoxGeometry(0.18, 2.9, 0.18), framePair, root);
        post.position.set(dx + sx, 1.45, DOOR_Z - 0.1);
      }
      const head = addMesh(new THREE.BoxGeometry(3.6, 0.22, 0.2), framePair, root);
      head.position.set(dx, 2.85, DOOR_Z - 0.1);
      const canopy = addMesh(new THREE.BoxGeometry(5, 0.18, 2.4), framePair, root);
      canopy.position.set(dx, 3.3, DOOR_Z - 1.2);
    }
  }

  // ------------------------------------------------------------------ Bell Huey
  const heliRoot = new THREE.Group();
  heliRoot.visible = false;
  heliRoot.name = 'm0Heli';
  root.add(heliRoot);
  const heliBody = new THREE.Group(); // pitch / roll / spin live here, heliRoot carries position + heading
  heliRoot.add(heliBody);
  const heliSearch = new THREE.SpotLight(0xfff4d8, 220, 60, 0.4, 0.5, 1.4);
  heliSearch.position.set(0, -0.5, 3);
  heliBody.add(heliSearch);
  heliBody.add(heliSearch.target);
  heliSearch.target.position.set(0, -20, 10);
  let mainRotor: THREE.Object3D | null = null;
  let tailRotor: THREE.Object3D | null = null;
  let rotorDisc: THREE.Mesh | null = null;
  let tailDisc: THREE.Mesh | null = null;
  const blurTex = rotorBlurTexture();
  extraTextures.push(blurTex);
  const rotorDiscPair = reg.createDualMaterial({ temp: 0.42, nvgColor: 0x2b2f2a, transparent: true, opacity: 0, alphaMap: blurTex, side: THREE.DoubleSide });
  const tailDiscPair = reg.createDualMaterial({ temp: 0.42, nvgColor: 0x2b2f2a, transparent: true, opacity: 0, alphaMap: blurTex, side: THREE.DoubleSide });
  // a stand-in until the FBX is in (the rotor disc still spins)
  const proxyPair = reg.createDualMaterial({ temp: 0.78, nvgColor: 0x3f4739 });
  const proxy = new THREE.Group();
  addMesh(new THREE.BoxGeometry(2.4, 2.2, 7), proxyPair, proxy).position.set(0, 1.6, 0.5);
  addMesh(new THREE.BoxGeometry(0.5, 0.6, 6.5), proxyPair, proxy).position.set(0, 2.2, -5.5);
  const proxyRotor = addMesh(new THREE.BoxGeometry(14.6, 0.08, 0.5), proxyPair, proxy);
  proxyRotor.position.set(0, 3.5, 0);
  heliBody.add(proxy);
  mainRotor = proxyRotor;
  new FBXLoader().load(
    '/models/mission0/bell-huey.fbx',
    (fbx) => {
      if (!alive) return;
      // the file is in real metres already (rotor ~14.6 m, nose on +z); its 1.2 s "Take 001" only half-turns
      // the rotors and snaps back, which read as "spins then stops": not used, the rotors are spun here
      fbx.animations = [];
      const tex = new THREE.TextureLoader().load('/models/mission0/HueyTXTR3.png');
      tex.colorSpace = THREE.SRGBColorSpace;
      extraTextures.push(tex);
      const std = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.25 });
      extraMaterials.push(std);
      const hotPair = reg.createDualMaterial({ temp: 0.74, nvgColor: 0x3b4436, noiseScale: 0.5, noiseAmp: 0.03 });
      const rotorPair = reg.createDualMaterial({ temp: 0.45, nvgColor: 0x2b2f2a });
      fbx.updateMatrixWorld(true);
      let top: THREE.Object3D | null = null;
      let tail: THREE.Object3D | null = null;
      fbx.traverse((c) => {
        if (/top_rotor/i.test(c.name)) top = c;
        else if (/back_rotor|tail_rotor/i.test(c.name)) tail = c;
      });
      // spin each rotor about its own hub: re-parent it under a pivot at the centre of its bounds
      const pivotFor = (o: THREE.Object3D) => {
        const parent = o.parent!;
        const centre = new THREE.Box3().setFromObject(o, true).getCenter(new THREE.Vector3());
        const pivot = new THREE.Group();
        parent.add(pivot);
        pivot.position.copy(parent.worldToLocal(centre.clone()));
        pivot.updateMatrixWorld(true);
        pivot.attach(o);
        return pivot;
      };
      const topPivot = top ? pivotFor(top) : null;
      const tailPivot = tail ? pivotFor(tail) : null;
      fbx.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        const isRotor = /rotor/i.test(m.name);
        reg.bind(m, pairWithOriginal(isRotor ? rotorPair : hotPair, std, 0.3));
        boundMeshes.push(m);
      });
      proxy.visible = false;
      heliBody.add(fbx);
      mainRotor = topPivot;
      tailRotor = tailPivot;
      // motion blur: a soft translucent disc over each spinning rotor, fading with rotor speed
      const discFor = (o: THREE.Object3D, axis: 'y' | 'x', pair: DualMaterialPair) => {
        const size = new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3());
        const scale = o.getWorldScale(new THREE.Vector3()).x || 1;
        const r = (axis === 'y' ? Math.max(size.x, size.z) : Math.max(size.y, size.z)) / 2 / scale;
        const geo = new THREE.CircleGeometry(r, 48);
        if (axis === 'y') geo.rotateX(-Math.PI / 2);
        else geo.rotateY(Math.PI / 2);
        geometries.push(geo);
        const m = new THREE.Mesh(geo, pair.thermal);
        m.renderOrder = 3;
        reg.bind(m, pair);
        boundMeshes.push(m);
        o.add(m);
        return m;
      };
      if (topPivot) rotorDisc = discFor(topPivot, 'y', rotorDiscPair);
      if (tailPivot) tailDisc = discFor(tailPivot, 'x', tailDiscPair);
    },
    undefined,
    () => undefined,
  );

  // ------------------------------------------------------------------ the crash: rotor strikes, breaks and flies
  // (Tawan, round 9: the blades went through the road; a real crash has them hit things, bend, snap and fly off).
  // The main rotor is swapped for two bent stubs on the hub the moment a blade tip reaches the ground; the rest of
  // each blade is thrown off as tumbling pieces that bounce off the road and the cars. The tail rotor snaps off on
  // impact. All of it is rebuilt when the cutscene starts again.
  const bladePair = reg.createDualMaterial({ temp: 0.5, nvgColor: 0x2b2f2a });
  const ROTOR_R = 7.3;
  /** a blade piece: a thin tapered slab, bent `bend` metres over its length and twisted a little */
  const bladeGeo = (len: number, bend: number, twist: number, chord = 0.53) => {
    const g = new THREE.BoxGeometry(len, 0.07, chord, 10, 1, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) / len + 0.5; // 0 at the root, 1 at the torn end
      const z = pos.getZ(i);
      pos.setY(i, pos.getY(i) + bend * x * x + z * twist * x);
      pos.setZ(i, z * (1 - 0.15 * x));
    }
    g.translate(len / 2, 0, 0);
    g.computeVertexNormals();
    return g;
  };
  const stubs = new THREE.Group();
  stubs.visible = false;
  addMesh(bladeGeo(2.3, -1.1, 0.35), bladePair, stubs);
  addMesh(bladeGeo(1.5, 0.7, -0.5), bladePair, stubs).rotation.y = Math.PI;
  interface Shard { mesh: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; rest: boolean; hits: number }
  const shards: Shard[] = [
    [3.2, -0.6, 0.4],
    [2.6, 0.9, -0.3],
    [1.8, -0.3, 0.6],
    [1.2, 0.4, 0.2],
  ].map(([len, bend, tw]) => {
    const mesh = addMesh(bladeGeo(len, bend, tw).translate(-len / 2, 0, 0), bladePair);
    mesh.visible = false;
    mesh.castShadow = true;
    return { mesh, v: new THREE.Vector3(), w: new THREE.Vector3(), rest: false, hits: 0 };
  });
  // the tail rotor, torn off whole: two crossed short blades
  const tailShard: Shard = (() => {
    const g = new THREE.Group();
    addMesh(new THREE.BoxGeometry(2.6, 0.05, 0.28), bladePair, g);
    addMesh(new THREE.BoxGeometry(0.28, 0.05, 2.6), bladePair, g);
    g.visible = false;
    root.add(g);
    return { mesh: g, v: new THREE.Vector3(), w: new THREE.Vector3(), rest: false, hits: 0 };
  })();
  let rotorBroken = false;
  let tailBroken = false;
  const wq = new THREE.Quaternion();
  const wv = new THREE.Vector3();
  const upV = new THREE.Vector3();
  const throwShard = (sh: Shard, from: THREE.Vector3, dir: number, speed: number, up: number) => {
    sh.mesh.visible = true;
    sh.mesh.position.copy(from);
    sh.mesh.rotation.set(Math.random() * 0.6, -dir, Math.random() * 0.6);
    sh.v.set(Math.cos(dir) * speed, up, Math.sin(dir) * speed);
    sh.w.set((Math.random() - 0.5) * 10, (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 10), (Math.random() - 0.5) * 8);
    sh.rest = false;
    sh.hits = 0;
  };
  const breakRotor = (puff: (x: number, y: number, z: number) => void) => {
    if (rotorBroken || !mainRotor) return;
    rotorBroken = true;
    syncHeli();
    const hub = mainRotor.getWorldPosition(new THREE.Vector3());
    mainRotor.visible = false;
    // the bent stubs stay on the hub, in the rotor's own frame
    mainRotor.parent!.add(stubs);
    stubs.position.copy(mainRotor.position);
    stubs.quaternion.copy(mainRotor.quaternion);
    stubs.rotation.y += mainRotor.rotation.y;
    stubs.visible = true;
    // the pieces leave on the tangent of the spin, fast, one of them low across the road
    const base = Math.random() * Math.PI * 2;
    shards.forEach((sh, i) => {
      const a = base + i * (Math.PI / 2) + (Math.random() - 0.5) * 0.5;
      const from = tmpA.set(hub.x + Math.cos(a) * ROTOR_R * 0.55, Math.max(0.6, hub.y - 0.6), hub.z + Math.sin(a) * ROTOR_R * 0.55);
      throwShard(sh, from, a + Math.PI / 2, 13 + Math.random() * 11, i === 3 ? 1.5 : 3 + Math.random() * 6);
    });
    // where the tip went into the road: grit and chips
    for (let k = 0; k < 6; k++) puff(hub.x + Math.cos(base + k) * ROTOR_R * 0.8, 0.2, hub.z + Math.sin(base + k) * ROTOR_R * 0.8);
  };
  const breakTail = () => {
    if (tailBroken || !tailRotor) return;
    tailBroken = true;
    syncHeli();
    const at = tailRotor.getWorldPosition(new THREE.Vector3());
    tailRotor.visible = false;
    throwShard(tailShard, at, Math.random() * Math.PI * 2, 6 + Math.random() * 4, 4 + Math.random() * 3);
  };
  const stepShards = (dt: number, puff: (x: number, y: number, z: number) => void) => {
    for (const sh of rotorBroken || tailBroken ? [...shards, tailShard] : []) {
      if (!sh.mesh.visible || sh.rest) continue;
      sh.v.y -= 9.8 * dt;
      sh.v.multiplyScalar(Math.pow(0.995, dt * 60)); // air
      const o = sh.mesh;
      o.position.addScaledVector(sh.v, dt);
      o.rotation.x += sh.w.x * dt;
      o.rotation.y += sh.w.y * dt;
      o.rotation.z += sh.w.z * dt;
      // the cars and props: glance off them
      const q = pushOutOfMission0Obstacles(o.position.x, o.position.z, 0.3);
      if (o.position.y < 1.6 && Math.abs(q.x - o.position.x) + Math.abs(q.z - o.position.z) > 1e-3) {
        const nx = q.x - o.position.x, nz = q.z - o.position.z;
        const nl = Math.hypot(nx, nz) || 1;
        const vn = (sh.v.x * nx + sh.v.z * nz) / nl;
        if (vn < 0) {
          sh.v.x -= (1.5 * vn * nx) / nl;
          sh.v.z -= (1.5 * vn * nz) / nl;
          sh.v.y += 1.5;
          sh.w.multiplyScalar(0.7);
          puff(o.position.x, 0.8, o.position.z);
        }
        o.position.x = q.x;
        o.position.z = q.z;
      }
      if (o.position.y < 0.06) {
        o.position.y = 0.06;
        if (sh.v.y < -2 && sh.hits < 3) {
          sh.hits++;
          puff(o.position.x, 0.15, o.position.z);
        }
        sh.v.y = -sh.v.y * 0.32;
        sh.v.x *= 0.6;
        sh.v.z *= 0.6;
        sh.w.multiplyScalar(0.45);
        if (Math.abs(sh.v.y) < 0.7 && Math.hypot(sh.v.x, sh.v.z) < 0.5) {
          sh.rest = true;
          o.rotation.x = 0;
          o.rotation.z = (Math.random() - 0.5) * 0.2;
        }
      }
    }
  };
  /** this frame's Huey position, before the pieces are placed from it (the root is only moved at the end of the frame) */
  const syncHeli = () => {
    heliRoot.position.copy(heliPos);
    heliRoot.rotation.set(0, heliYaw, 0);
    heliRoot.updateMatrixWorld(true);
  };
  const resetWreckage = () => {
    rotorBroken = false;
    tailBroken = false;
    stubs.visible = false;
    stubs.removeFromParent();
    if (mainRotor) mainRotor.visible = true;
    if (tailRotor) tailRotor.visible = true;
    for (const sh of [...shards, tailShard]) sh.mesh.visible = false;
  };
  /** lowest point the main rotor's disc reaches, from the hub and how far the rotor is tipped over */
  const rotorLow = () => {
    if (!mainRotor) return Infinity;
    mainRotor.getWorldPosition(wv);
    mainRotor.getWorldQuaternion(wq);
    upV.set(0, 1, 0).applyQuaternion(wq);
    const tilt = Math.acos(THREE.MathUtils.clamp(upV.y, -1, 1));
    return wv.y - ROTOR_R * Math.sin(tilt);
  };

  // ------------------------------------------------------------------ the Hive's tentacles
  interface Tentacle {
    base: THREE.Vector3;
    len: number;
    r0: number;
    phase: number;
    grow: number; // 0..1 how far out of the ground
    target: THREE.Vector3 | null;
    crack: THREE.Object3D;
  }
  const SEG = 44;
  const tentPair = reg.createDualMaterial({ temp: 0.6, nvgColor: 0x4a2f2c, noiseScale: 2.4, noiseAmp: 0.22, solar: 0.0, roughness: 0.4 });
  // generated Hive skin: plates and veins as emissivity detail, wrapped twice round each segment
  tentPair.thermal.uniforms.uDetailMap.value = surfaceTexture('tentacle_skin');
  tentPair.thermal.uniforms.uDetailAmp.value = 0.34;
  tentPair.thermal.uniforms.uDetailMid.value = 0.31;
  tentPair.thermal.uniforms.uDetailRepeat.value.set(2, 1);
  tentPair.nvg.map = surfaceTexture('tentacle_skin');
  // one ribbed segment (a fat ring with a ridge round its middle): stacked along the curve they read as a
  // segmented, armoured limb instead of a smooth tube
  const tentGeo = (() => {
    const prof: THREE.Vector2[] = [];
    for (let k = 0; k <= 12; k++) {
      const v = k / 12;
      const y = -1 + v * 2;
      const rib = 0.86 + 0.14 * Math.cos((v - 0.5) * Math.PI * 2) + 0.1 * Math.exp(-((v - 0.5) ** 2) * 60);
      prof.push(new THREE.Vector2(Math.max(0.02, Math.sqrt(Math.max(0, 1 - y * y * 0.55)) * rib), y));
    }
    return new THREE.LatheGeometry(prof, 16);
  })();
  // dorsal hooks along the outside of each curl
  const spikeGeo = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
  const spikePair = reg.createDualMaterial({ temp: 0.5, nvgColor: 0x2c2420, noiseScale: 2, noiseAmp: 0.06, roughness: 0.35 });
  const pad = { x: X, z: M0.padZ };
  const tentBases: [number, number, number, number][] = [
    // around the LZ (cutscene): x, z, length, thickness
    [pad.x - 5.5, pad.z + 2.5, 16, 1.2],
    [pad.x + 9.5, pad.z + 4.0, 18, 1.35],
    [pad.x + 1.5, pad.z - 6.8, 17, 1.25],
    [pad.x - 4.0, pad.z - 5.5, 13, 0.95],
    [pad.x + 6.0, pad.z + 7.5, 12, 0.9],
    // foreshadowing (wave 3): far down the cross street and behind the LZ
    [X - 41, M0.junctionZ - 2, 11, 0.7],
    [X + 42, M0.junctionZ + 3, 12, 0.75],
    [X + 3, -64, 18, 1.0],
  ];
  const tentMesh = instanced(tentGeo, tentPair, tentBases.length * SEG, true);
  tentMesh.frustumCulled = false;
  const spikeMesh = instanced(spikeGeo, spikePair, tentBases.length * SEG, true);
  spikeMesh.frustumCulled = false;
  // the broken road round each tentacle: a dark, jagged crater (cold torn asphalt), a dimly warm hole,
  // hairline cracks running out and a few lumps of road thrown up (no flat bright disc)
  const craterPair = reg.createDualMaterial({ temp: 0.16, nvgColor: 0x0b0a09, noiseScale: 2.2, noiseAmp: 0.05, polygonOffset: true });
  // the throat glows: the Hive runs hot (white in WHOT, like the reference frame)
  const holePair = reg.createDualMaterial({ temp: 0.82, nvgColor: 0x3a1a10, nvgEmissive: 0xff5a1a, nvgEmissiveIntensity: 1.4, noiseScale: 3, noiseAmp: 0.12, polygonOffset: true });
  const slabPair = reg.createDualMaterial({ temp: 0.24, nvgColor: 0x2a2a28, noiseScale: 2.4, noiseAmp: 0.07 });
  const slabEdgePair = pairFor(0.5, 0x1a1210);
  const seamPair = pairFor(0.13, 0x070707);
  const lumpPair = pairFor(0.22, 0x2e2f2b);
  const jagged = (radius: number, n: number, seed: number) => {
    const g = new THREE.CircleGeometry(radius, n).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const jr = rng(seed);
    for (let v = 1; v < pos.count; v++) {
      const k = 0.72 + jr() * 0.45;
      pos.setX(v, pos.getX(v) * k);
      pos.setZ(v, pos.getZ(v) * k);
    }
    // close the fan: the last rim vertex repeats the first one
    pos.setX(pos.count - 1, pos.getX(1));
    pos.setZ(pos.count - 1, pos.getZ(1));
    g.computeVertexNormals();
    return g;
  };
  const tentacles: Tentacle[] = tentBases.map(([bx, bz, len, r0], i) => {
    const crack = new THREE.Group();
    addMesh(jagged(r0 * 2.3, 22, 900 + i), craterPair, crack).position.y = 0.02;
    addMesh(jagged(r0 * 1.1, 14, 950 + i), holePair, crack).position.y = 0.03;
    const cr = rng(970 + i);
    // slabs of asphalt heaved up and tipped outwards round the rim, a warm broken edge under each
    const slabs = 9 + Math.floor(cr() * 4);
    for (let k = 0; k < slabs; k++) {
      const a = (k / slabs) * Math.PI * 2 + cr() * 0.4;
      const w = r0 * (0.9 + cr() * 0.9);
      const dpt = r0 * (0.7 + cr() * 0.7);
      const slab = addMesh(new THREE.BoxGeometry(w, 0.22, dpt), slabPair, crack);
      const rr = r0 * (1.25 + cr() * 0.5);
      slab.position.set(Math.sin(a) * rr, 0.12 + cr() * 0.25, Math.cos(a) * rr);
      slab.rotation.order = 'YXZ';
      slab.rotation.y = a;
      slab.rotation.x = -(0.35 + cr() * 0.6); // tipped up, inner edge raised
      slab.rotation.z = (cr() - 0.5) * 0.5;
      const edge = addMesh(new THREE.BoxGeometry(w * 0.9, 0.08, 0.12), slabEdgePair, crack);
      edge.position.set(Math.sin(a) * (rr - dpt * 0.45), 0.06, Math.cos(a) * (rr - dpt * 0.45));
      edge.rotation.y = a;
    }
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + cr() * 0.6;
      const L = r0 * (1.6 + cr() * 2.2);
      const seam = addMesh(new THREE.BoxGeometry(0.06 + cr() * 0.05, 0.012, L), seamPair, crack);
      seam.position.set(Math.sin(a) * (r0 * 2 + L / 2 - 0.4), 0.025, Math.cos(a) * (r0 * 2 + L / 2 - 0.4));
      seam.rotation.y = a + (cr() - 0.5) * 0.3;
      const lump = addMesh(new THREE.DodecahedronGeometry(0.22 + cr() * 0.2, 0), lumpPair, crack);
      lump.position.set(Math.cos(a + 0.4) * r0 * (1.7 + cr() * 0.6), 0.08, Math.sin(a + 0.4) * r0 * (1.7 + cr() * 0.6));
      lump.scale.set(1.3, 0.55, 1);
      lump.rotation.set(cr() * 2, cr() * 3, cr());
    }
    crack.position.set(bx, 0, bz);
    crack.visible = false;
    root.add(crack);
    return { base: new THREE.Vector3(bx, 0, bz), len, r0, phase: i * 1.37, grow: 0, target: null, crack };
  });
  // road torn up by the burst (Tawan, round 5: physics destruction): chunks of asphalt and kerb thrown out of each
  // LZ crater, tumbling, bouncing and skidding to rest; dust where they land
  const DEB_PER = 34;
  const DEB_N = 5 * DEB_PER;
  const debGeo = new THREE.DodecahedronGeometry(0.5, 0);
  const debMesh = instanced(debGeo, slabPair, DEB_N, true);
  debMesh.frustumCulled = false;
  debMesh.count = 0;
  const debris = Array.from({ length: DEB_N }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    w: new THREE.Vector3(),
    s: new THREE.Vector3(1, 1, 1),
    rest: false,
    landed: false,
  }));
  let debrisFired = false;
  const tmpAxis = new THREE.Vector3();
  const tmpDQ = new THREE.Quaternion();
  const fireDebris = () => {
    const dr = rng(4242);
    for (let ti = 0; ti < 5; ti++) {
      const tb = tentBases[ti];
      for (let k = 0; k < DEB_PER; k++) {
        const d = debris[ti * DEB_PER + k];
        const a = dr() * Math.PI * 2;
        const big = dr() < 0.25;
        d.p.set(tb[0] + Math.sin(a) * tb[3] * 0.8, 0.3, tb[1] + Math.cos(a) * tb[3] * 0.8);
        const out = 2.5 + dr() * (big ? 3 : 7);
        d.v.set(Math.sin(a) * out, (big ? 5 : 7) + dr() * (big ? 5 : 9), Math.cos(a) * out);
        d.q.setFromEuler(new THREE.Euler(dr() * 6, dr() * 6, dr() * 6));
        d.w.set(dr() - 0.5, dr() - 0.5, dr() - 0.5).multiplyScalar(big ? 6 : 16);
        const sz = big ? 0.6 + dr() * 0.5 : 0.12 + dr() * 0.3;
        d.s.set(sz * (1.2 + dr()), sz * 0.45, sz * (0.8 + dr() * 0.6));
        d.rest = false;
        d.landed = false;
      }
    }
    debMesh.count = DEB_N;
  };
  const stepDebris = (dt: number, puff: (x: number, z: number) => void) => {
    for (const d of debris) {
      if (!d.rest) {
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        const floor = d.s.y * 0.5;
        if (d.p.y < floor) {
          d.p.y = floor;
          if (!d.landed && d.v.y < -4) {
            d.landed = true;
            if (Math.random() < 0.35) puff(d.p.x, d.p.z);
          }
          d.v.y = -d.v.y * 0.28;
          d.v.x *= 0.55;
          d.v.z *= 0.55;
          d.w.multiplyScalar(0.5);
          if (Math.abs(d.v.y) < 0.6 && Math.hypot(d.v.x, d.v.z) < 0.4) {
            d.rest = true;
            // lie flat-ish once it stops
            const e = new THREE.Euler().setFromQuaternion(d.q);
            d.q.setFromEuler(new THREE.Euler(e.x * 0.15, e.y, e.z * 0.15));
          }
        }
        const wl = d.w.length();
        if (wl > 1e-3) {
          tmpAxis.copy(d.w).divideScalar(wl);
          tmpDQ.setFromAxisAngle(tmpAxis, wl * dt);
          d.q.premultiply(tmpDQ);
        }
      }
    }
    debris.forEach((d, i) => {
      dummy.position.copy(d.p);
      dummy.quaternion.copy(d.q);
      dummy.scale.copy(d.s);
      dummy.updateMatrix();
      debMesh.setMatrixAt(i, dummy.matrix);
    });
    debMesh.instanceMatrix.needsUpdate = true;
  };

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpQ = new THREE.Quaternion();
  const pts = Array.from({ length: SEG + 1 }, () => new THREE.Vector3());
  const curveMid = new THREE.Vector3();
  const spikeOut = new THREE.Vector3();
  const spikeSide = new THREE.Vector3();
  /** tip position of a tentacle (after its last update) */
  const tips = tentacles.map(() => new THREE.Vector3());

  const updateTentacles = (time: number) => {
    let inst = 0;
    tentacles.forEach((t, ti) => {
      t.crack.visible = t.grow > 0.01;
      if (t.crack.visible) t.crack.scale.setScalar(Math.min(1, t.grow * 3));
      const L = t.len * t.grow;
      if (L < 0.2) {
        for (let k = 0; k < SEG; k++) {
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          spikeMesh.setMatrixAt(inst, dummy.matrix);
          tentMesh.setMatrixAt(inst++, dummy.matrix);
        }
        tips[ti].copy(t.base);
        return;
      }
      // tip: reach for the target (if any), else rear up and sway
      const tip = tmpA;
      if (t.target) {
        tip.copy(t.target).sub(t.base);
        if (tip.length() > L) tip.setLength(L);
        tip.add(t.base);
      } else {
        tip.set(
          t.base.x + Math.sin(time * 0.7 + t.phase) * L * 0.35,
          t.base.y + L * (0.72 + 0.12 * Math.sin(time * 1.1 + t.phase)),
          t.base.z + Math.cos(time * 0.6 + t.phase * 1.3) * L * 0.35,
        );
      }
      tips[ti].copy(tip);
      // quadratic curve: straight up out of the crack, then over to the tip, with a travelling writhe
      const ctrl = tmpB.set(t.base.x, t.base.y + L * 0.55, t.base.z);
      const side = tmpC.subVectors(tip, t.base).cross(tmpUp);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      for (let k = 0; k <= SEG; k++) {
        const s = k / SEG;
        const a = (1 - s) * (1 - s);
        const b = 2 * (1 - s) * s;
        const c = s * s;
        const p = pts[k].set(a * t.base.x + b * ctrl.x + c * tip.x, a * t.base.y + b * ctrl.y + c * tip.y, a * t.base.z + b * ctrl.z + c * tip.z);
        const w = Math.sin(s * 7 - time * 4.2 + t.phase) * 0.55 * s * (t.target ? 0.45 : 1);
        p.addScaledVector(side, w);
        p.y += Math.cos(s * 5 - time * 3.1 + t.phase) * 0.25 * s;
      }
      // centre of the curl: spikes point away from it (the outside of the arch)
      curveMid.set(0, 0, 0);
      for (let k = 0; k <= SEG; k++) curveMid.add(pts[k]);
      curveMid.multiplyScalar(1 / (SEG + 1));
      curveMid.y = Math.max(curveMid.y - L * 0.35, 0);
      for (let k = 0; k < SEG; k++) {
        const p0 = pts[k];
        const p1 = pts[k + 1];
        const dir = tmpC.subVectors(p1, p0);
        const segLen = dir.length();
        dummy.position.addVectors(p0, p1).multiplyScalar(0.5);
        tmpQ.setFromUnitVectors(tmpUp, dir.normalize());
        dummy.quaternion.copy(tmpQ);
        const r = t.r0 * (1 - (k / SEG) * 0.86) * (1 + 0.08 * Math.sin(time * 6 + k * 0.9 + t.phase));
        dummy.scale.set(r, segLen * 0.6, r);
        dummy.updateMatrix();
        tentMesh.setMatrixAt(inst, dummy.matrix);
        // a hook on the outside of the curl every segment, alternating a little either side of the spine
        const along = tmpC; // = dir (normalised above)
        spikeOut.subVectors(dummy.position, curveMid);
        spikeOut.addScaledVector(along, -spikeOut.dot(along));
        if (spikeOut.lengthSq() < 1e-6) spikeOut.set(0, 0, 1).addScaledVector(along, -along.z);
        spikeOut.normalize();
        spikeSide.crossVectors(along, spikeOut).multiplyScalar(k % 2 ? 0.55 : -0.55);
        spikeOut.add(spikeSide).addScaledVector(along, 0.55).normalize();
        const sl = k < 2 || k > SEG - 3 ? 0.001 : r * (1.05 + 0.25 * Math.sin(k * 2.3));
        dummy.position.addScaledVector(spikeOut, r * 0.8);
        tmpQ.setFromUnitVectors(tmpUp, spikeOut);
        dummy.quaternion.copy(tmpQ);
        dummy.scale.set(sl * 0.28, sl, sl * 0.28);
        dummy.updateMatrix();
        spikeMesh.setMatrixAt(inst++, dummy.matrix);
      }
    });
    tentMesh.instanceMatrix.needsUpdate = true;
    spikeMesh.instanceMatrix.needsUpdate = true;
  };
  updateTentacles(0);

  // ------------------------------------------------------------------ the FOB sandbags: they really go up when placed
  // (Tawan, round 5): low walls of bags that drop into place one after another, filling each wall left to right
  const bagSpots: { x: number; y: number; z: number; yaw: number; delay: number }[] = [];
  {
    let n = 0;
    for (const w of mission0SandbagBlocks()) {
      const yaw = w.rot ?? 0;
      const along = Math.max(1, Math.round(w.w / 0.58));
      for (let layer = 0; layer < 2; layer++) {
        const cnt = along - layer;
        for (let i = 0; i < cnt; i++) {
          const off = (i - (cnt - 1) / 2) * (w.w / along);
          bagSpots.push({
            x: w.x + Math.cos(yaw) * off,
            y: 0.15 + layer * 0.27,
            z: w.z - Math.sin(yaw) * off,
            yaw: yaw + (R() - 0.5) * 0.18,
            delay: n++ * 0.045,
          });
        }
      }
    }
  }
  const fobBagPair = pairFor(0.34, 0x6a6452, 0.08);
  const fobBags = instanced(new THREE.SphereGeometry(0.5, 10, 6), fobBagPair, bagSpots.length, true);
  fobBags.count = 0;
  // its bounds were taken while every bag still sat at the origin, so it was culled and never drawn (round 6)
  fobBags.frustumCulled = false;
  let bagsT = -1;
  const stepBags = (dt: number, placed: boolean) => {
    if (!placed) {
      bagsT = -1;
      fobBags.count = 0;
      return;
    }
    if (bagsT < 0) bagsT = 0;
    bagsT += dt;
    let shown = 0;
    for (let i = 0; i < bagSpots.length; i++) {
      const b = bagSpots[i];
      const t = bagsT - b.delay;
      if (t <= 0) break;
      // thrown down from shoulder height: falls, squashes a little, settles
      const fall = Math.min(1, t / 0.28);
      const y = b.y + (1 - fall * fall) * 1.1;
      const squash = fall >= 1 ? 1 + Math.exp(-t * 14) * Math.sin(t * 40) * 0.12 : 1;
      dummy.position.set(b.x, y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(0.6 / squash, 0.3 * squash, 0.4);
      dummy.updateMatrix();
      fobBags.setMatrixAt(i, dummy.matrix);
      shown = i + 1;
    }
    fobBags.count = shown;
    fobBags.instanceMatrix.needsUpdate = true;
  };

  // ------------------------------------------------------------------ LZ: lit road flares instead of a painted H
  const lzX = X;
  const lzZ = M0.padZ;
  const flareGroup = new THREE.Group();
  flareGroup.visible = false;
  root.add(flareGroup);
  const flarePair = reg.createDualMaterial({ temp: 1.0, nvgColor: 0xff6a4a, nvgEmissive: 0xff3a1a, nvgEmissiveIntensity: 3.2 });
  const flareCasePair = pairFor(0.5, 0x6a2018);
  const flarePoolTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  extraTextures.push(flarePoolTex);
  const flarePoolPair = reg.createDualMaterial({ temp: 0.9, nvgColor: 0xff5030, nvgEmissive: 0xff3a1a, nvgEmissiveIntensity: 1.5, transparent: true, opacity: 0.75, alphaMap: flarePoolTex, polygonOffset: true });
  const ringFlares = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const r = 5.2 + (i % 2) * 0.6;
    return { x: lzX + Math.cos(a) * r, z: lzZ + Math.sin(a) * r, yaw: R() * Math.PI * 2 };
  });
  // FLARE_ objects in the Blender layout replace the ring (the R() draws above stay so the rest of the decor doesn't move)
  const flareSpots = mission0Flares() ?? ringFlares;
  const flareCores: THREE.Mesh[] = [];
  for (const f of flareSpots) {
    const stick = addMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateZ(Math.PI / 2), flareCasePair, flareGroup);
    stick.position.set(f.x, 0.04, f.z);
    stick.rotation.y = f.yaw;
    const core = addMesh(new THREE.SphereGeometry(0.14, 8, 6), flarePair, flareGroup);
    core.position.set(f.x + Math.cos(f.yaw) * 0.16, 0.08, f.z - Math.sin(f.yaw) * 0.16);
    flareCores.push(core);
    // the hot pool of light / heat the flare throws on the road round it (round 5: the flares were too small to see)
    const pool = addMesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), flarePoolPair, flareGroup);
    pool.position.set(f.x, 0.05, f.z);
    pool.renderOrder = 3;
  }
  const flareLightA = new THREE.PointLight(0xff3b22, 10, 16, 1.6);
  flareLightA.position.set(flareSpots[0].x, 0.6, flareSpots[0].z);
  const flareLightB = new THREE.PointLight(0xff3b22, 10, 16, 1.6);
  flareLightB.position.set(flareSpots[Math.min(4, flareSpots.length - 1)].x, 0.6, flareSpots[Math.min(4, flareSpots.length - 1)].z);
  // lights stay in the scene (intensity 0 until lit): toggling a light's visibility recompiles every material
  flareLightA.intensity = 0;
  flareLightB.intensity = 0;
  root.add(flareLightA, flareLightB);
  let flareAcc = 0;

  // ------------------------------------------------------------------ rotor wash: loose paper / card round the LZ
  // that the Huey's downwash really throws about (radial push + lift, gravity, drag, skid on the ground)
  const WASH = 90;
  const washGeo = new THREE.PlaneGeometry(0.21, 0.297);
  const washMesh = instanced(washGeo, reg.createDualMaterial({ temp: 0.24, nvgColor: 0xc4c4bc, side: THREE.DoubleSide }), WASH);
  washMesh.frustumCulled = false;
  const wash = Array.from({ length: WASH }, (_, i) => {
    const a = R() * Math.PI * 2;
    const r = 1.5 + Math.sqrt(R()) * 13;
    const card = i % 6 === 0;
    return {
      x: lzX + Math.cos(a) * r,
      y: 0.015,
      z: lzZ + Math.sin(a) * r,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: -Math.PI / 2,
      ry: R() * Math.PI * 2,
      rz: 0,
      wx: 0,
      wy: 0,
      s: card ? 2.4 + R() * 0.8 : 0.7 + R() * 0.4,
      mass: card ? 2.2 : 1,
    };
  });
  const washWind = new THREE.Vector3();
  const washStep = (dt: number) => {
    for (let i = 0; i < WASH; i++) {
      const p = wash[i];
      // the shared rotor-wash field (fx/rotorWash.ts): paper is dragged toward the local wind speed
      rotorWash.sample(p.x, p.y, p.z, washWind);
      const f = Math.min(1, washWind.length() / 12);
      if (f > 0.01) {
        const k = (3.2 / p.mass) * dt;
        p.vx += (washWind.x - p.vx) * k + (Math.random() - 0.5) * 6 * f * dt;
        p.vz += (washWind.z - p.vz) * k + (Math.random() - 0.5) * 6 * f * dt;
        p.vy += (washWind.y * 1.6 + (p.y < 0.05 && f > 0.25 ? 9 : 0)) * (k / 1.2) * (0.6 + Math.random() * 0.8);
        p.wx += (Math.random() - 0.5) * 30 * f * dt;
        p.wy += (Math.random() - 0.5) * 30 * f * dt;
      }
      const air = p.y > 0.03;
      p.vy -= (air ? 4.2 : 9.8) * dt; // paper falls slowly (big drag), not like a stone
      const drag = Math.exp(-(air ? 1.6 : 7) * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.wx *= Math.exp(-1.2 * dt);
      p.wy *= Math.exp(-1.2 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.015) {
        p.y = 0.015;
        p.vy = Math.max(0, p.vy);
        // settle flat again once it stops tumbling
        p.rx = THREE.MathUtils.damp(p.rx, -Math.PI / 2, 4, dt);
        p.rz = THREE.MathUtils.damp(p.rz, 0, 4, dt);
      } else {
        p.rx += p.wx * dt;
        p.rz += p.wy * dt;
        p.ry += (p.vx - p.vz) * 0.2 * dt;
      }
      const q = pushOutOfMission0Obstacles(p.x, p.z, 0.05);
      if (q.x !== p.x || q.z !== p.z) {
        p.vx *= -0.3;
        p.vz *= -0.3;
        p.x = q.x;
        p.z = q.z;
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(p.s, p.s, p.s);
      dummy.updateMatrix();
      washMesh.setMatrixAt(i, dummy.matrix);
    }
    washMesh.instanceMatrix.needsUpdate = true;
  };
  washStep(0);

  // ------------------------------------------------------------------ the city burns: smoke columns all round
  const towers: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + R() * 0.3;
    const r = 38 + R() * 70;
    towers.push({ x: X + Math.cos(a) * r, y: 6 + R() * 16, z: -8 + Math.sin(a) * r * 1.2 });
  }
  let towerAcc = 0;
  let towerIdx = 0;

  // ------------------------------------------------------------------ per-frame state
  let steamAcc = 0;
  let manholeIdx = 0;
  let dustAcc = 0;
  const manholes = mission0Manholes();
  const heliPos = new THREE.Vector3(X + 46, 32, -118);
  let heliYaw = Math.PI;
  const heliVel = new THREE.Vector3();
  /** how high the Huey climbs before the Hive pulls it down */
  const CLIMB = 14;
  let rotorSpeed = 0;
  let wreckSet = false;
  let dao: DaoOverride | null = null;
  // dead centre of the avenue, nose along it: the 14.6 m rotor clears the kerb buildings and the tail clears the
  // parked cars (round 5: it clipped both when it sat 3.6 m off centre)
  const landX = pad.x;
  const landZ = pad.z;
  // ------------------------------------------------------------------ low fog banks drifting through the streets (Tawan)
  // Thermal materials ignore scene.fog, so the mist is real geometry: big soft sheets just above the road,
  // cool grey in FLIR / pale in NVG, sliding slowly downwind and wrapping round the map.
  const fogTex = fogBankTexture();
  extraTextures.push(fogTex);
  const FOG_N = 40;
  const fogPair = reg.createDualMaterial({ temp: 0.36, nvgColor: 0x8a8f8a, transparent: true, opacity: 0.46, alphaMap: fogTex, side: THREE.DoubleSide });
  const fogMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fogPair.thermal, FOG_N);
  reg.bind(fogMesh, fogPair);
  boundMeshes.push(fogMesh);
  geometries.push(fogMesh.geometry);
  fogMesh.frustumCulled = false;
  fogMesh.renderOrder = 2;
  root.add(fogMesh);
  const FOG_X0 = X - 46;
  const FOG_X1 = X + 46;
  const fogBanks = Array.from({ length: FOG_N }, () => ({
    x: FOG_X0 + R() * (FOG_X1 - FOG_X0),
    z: -70 + R() * 112,
    y: 0.5 + R() * 2.6,
    s: 12 + R() * 16,
    sz: 0.6 + R() * 0.5,
    rot: R() * Math.PI * 2,
    spin: (R() - 0.5) * 0.05,
    v: 0.5 + R() * 0.7,
  }));
  const door = new THREE.Vector3();
  let lastNow = performance.now();

  return {
    update(f) {
      const { dt, elapsed, stage, crashT } = f;
      // wall-clock step: rotors / strobes / tentacles keep moving while a dialogue pauses the game
      const now = performance.now();
      const rdt = Math.min(0.06, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      // ---- boats riding the swell
      for (const b of riverBob) {
        b.o.position.y = b.y + Math.sin(elapsed * 0.9 + b.ph) * 0.05;
        b.o.rotation.z = Math.sin(elapsed * 0.7 + b.ph * 1.3) * 0.03;
      }
      riverSmoke += dt;
      if (riverSmoke > 0.12) {
        riverSmoke = 0;
        for (const p of riverFires) f.spawnPuff(p.x + (Math.random() - 0.5) * 2.5, p.y, p.z + (Math.random() - 0.5) * 2.5, 'plume');
      }

      // ---- lights
      const pulse = Math.sin(elapsed * 14);
      strobeRed.intensity = pulse > 0 ? 34 : 1.5;
      strobeBlue.intensity = pulse < 0 ? 34 : 1.5;
      lampLights.forEach((b, i) => {
        b.intensity = 16 + Math.sin(elapsed * 1.9 + i * 2.1) * 1.2 + (i === 2 && Math.sin(elapsed * 23) > 0.6 ? -12 : 0);
      });

      // ---- civilians: everyone runs -z (away from the hospital), the same way the infected come. Before the
      // roadblock they turn off into the cross street (on their own side) and are only taken away once the
      // camera can't see them (Tawan: nobody vanishes in shot). From the roadblock fight on no one new comes out.
      const early = stage === 'hospital_start' || stage === 'riverside_wave1' || stage === null;
      const cam = f.camera;
      if (cam) {
        cam.updateMatrixWorld();
        camVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      }
      const inView = (x: number, z: number) => {
        if (!cam) return true;
        ndc.set(x, 0.9, z).applyMatrix4(camVP);
        return ndc.z < 1 && Math.abs(ndc.x) < 1.12 && Math.abs(ndc.y) < 1.15;
      };
      for (const c of civs) {
        if (!c.active) {
          c.delay -= dt;
          if (early && c.delay <= 0) startCiv(c);
          continue;
        }
        const h = c.human!;
        // trips and falls: now and then someone stumbles into a forward roll, or goes down flat and gets up
        c.stateT += dt;
        let speedK = 1;
        if (c.state === 'run') {
          if (c.z < 30 && c.z > M0.junctionZ + 6 && R() < dt * 0.035) {
            c.state = R() < 0.65 ? 'roll' : 'fall';
            c.stateT = 0;
            h.setAnim(c.state === 'roll' ? 'roll' : 'death', c.state === 'roll' ? 1.15 : 1.5);
          }
        } else if (c.state === 'roll') {
          speedK = 0.75;
          const dur = h.clipSeconds('roll') / 1.15 || 1;
          if (c.stateT > dur * 0.92) {
            c.state = 'run';
            h.setAnim(c.speed > 3.6 ? 'sprint' : 'jog', 1);
          }
        } else if (c.state === 'fall') {
          speedK = Math.max(0, 1 - c.stateT * 2.2);
          if (c.stateT > 1.25) {
            c.state = 'getup';
            c.stateT = 0;
            h.reverse(1.9);
          }
        } else {
          speedK = 0;
          if (c.stateT > (h.clipSeconds('death') / 1.9 || 0.8) * 0.85) {
            c.state = 'run';
            h.setAnim(c.speed > 3.6 ? 'sprint' : 'jog', 1);
          }
        }
        let tx: number;
        let tz: number;
        const side = c.lane >= 0 ? 1 : -1;
        // run on down the footpath until level with the cross street's footpath, then turn: cutting the corner
        // earlier took them straight through the corner buildings
        if (!c.turned && c.z < c.crossZ + 0.5) c.turned = true;
        if (c.z > 16) {
          // out of the car park through the exit lane
          tx = X + THREE.MathUtils.clamp(c.lane, -2.4, 2.4);
          tz = 14;
        } else if (!c.turned) {
          tx = X + c.lane;
          tz = c.z - 6;
        } else {
          tx = c.x + side * 8;
          tz = c.crossZ;
        }
        const dx = tx - c.x;
        const dz = tz - c.z;
        const d = Math.max(0.001, Math.hypot(dx, dz));
        const step = c.speed * speedK * dt;
        // steer round cars: try the straight line, then ever wider angles to the side they last dodged to,
        // then the other side, and run the first heading whose next 1.6 m is clear. The old sideways slide
        // did nothing when a car sat square across their path, so people ran on the spot at a bumper
        // (Tawan, round 7).
        const base = Math.atan2(dx, dz);
        const clear = (a: number) => {
          for (const k of [0.7, 1.6]) {
            const px = c.x + Math.sin(a) * k;
            const pz = c.z + Math.cos(a) * k;
            const q = pushOutOfMission0Obstacles(px, pz, 0.45);
            if (Math.abs(q.x - px) + Math.abs(q.z - pz) > 0.02) return false;
          }
          return true;
        };
        let heading = base;
        if (!clear(base)) {
          heading = NaN;
          for (const da of [0.45, 0.9, 1.35, 1.8]) {
            if (clear(base + c.dodge * da)) { heading = base + c.dodge * da; break; }
            if (clear(base - c.dodge * da)) { heading = base - c.dodge * da; c.dodge = -c.dodge; break; }
          }
          if (Number.isNaN(heading)) heading = base + c.dodge * 1.57;
        }
        const p = pushOutOfMission0Obstacles(c.x + Math.sin(heading) * step, c.z + Math.cos(heading) * step, 0.42);
        const mx = p.x - c.x;
        const mz = p.z - c.z;
        c.x = p.x;
        c.z = p.z;
        if (Math.hypot(mx, mz) > 0.002 && c.state !== 'fall' && c.state !== 'getup') {
          const want = Math.atan2(mx, mz);
          let diff = want - c.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          c.yaw += diff * Math.min(1, dt * 6);
        }
        // gone once out of shot: off down the cross street, or anyone still about after the fight starts
        const off = !inView(c.x, c.z);
        if ((off && (c.turned || !early)) || Math.abs(c.x - X) > 70) {
          c.active = false;
          h.root.visible = false;
          c.delay = 0.2 + R() * 1.6;
          continue;
        }
        h.root.position.set(c.x, 0, c.z);
        h.root.rotation.y = c.yaw;
        h.update(dt);
      }

      // ---- fog banks
      for (let i = 0; i < FOG_N; i++) {
        const b = fogBanks[i];
        b.x += b.v * dt;
        b.z -= b.v * 0.35 * dt;
        if (rotorWash.active) {
          // the downwash shoves the mist banks out from under the rotor
          rotorWash.sample(b.x, 0.3, b.z, washWind);
          b.x += washWind.x * 0.45 * dt;
          b.z += washWind.z * 0.45 * dt;
        }
        b.rot += b.spin * dt;
        if (b.x > FOG_X1) b.x = FOG_X0;
        if (b.z < -70) b.z = 42;
        dummy.position.set(b.x, b.y + Math.sin(elapsed * 0.3 + i) * 0.15, b.z);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.set(b.s, 1, b.s * b.sz);
        dummy.updateMatrix();
        fogMesh.setMatrixAt(i, dummy.matrix);
      }
      fogMesh.instanceMatrix.needsUpdate = true;

      // ---- loose paper in the wind
      const gust = Math.max(0, Math.sin(elapsed * 0.45) * 1.4 + Math.sin(elapsed * 1.3) * 0.5);
      for (let i = 0; i < FLY; i++) {
        const p = flyers[i];
        p.vx += (0.9 * gust - p.vx) * dt * 1.5;
        p.vz += (-0.7 * gust - p.vz) * dt * 1.5;
        if (rotorWash.active) {
          rotorWash.sample(p.x, p.y, p.z, washWind);
          p.vx += (washWind.x - p.vx) * Math.min(1, 2.5 * dt) * 0.6;
          p.vz += (washWind.z - p.vz) * Math.min(1, 2.5 * dt) * 0.6;
          p.vy += washWind.y * 1.2 * dt;
        }
        p.vy += (gust > 0.9 ? 0.5 : -1.2) * dt + Math.sin(elapsed * 3 + p.phase) * 0.4 * dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y = Math.max(0.03, Math.min(1.8, p.y + p.vy * dt));
        if (p.y <= 0.031) p.vy = Math.max(0, p.vy);
        const airborne = p.y > 0.05;
        if (airborne) {
          p.rx += dt * (3 + (i % 3));
          p.ry += dt * 2.1;
        }
        if (p.x > X + 9) p.x = X - 9;
        if (p.z < -50) p.z = 14;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(airborne ? p.rx : -Math.PI / 2, p.ry, airborne ? p.rx * 0.5 : 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flyMesh.setMatrixAt(i, dummy.matrix);
      }
      flyMesh.instanceMatrix.needsUpdate = true;

      // ---- manhole steam
      steamAcc += dt;
      if (steamAcc >= 0.2) {
        steamAcc = 0;
        const m = manholes[manholeIdx++ % manholes.length];
        f.spawnPuff(m.x + (Math.random() - 0.5) * 0.25, 0.12, m.z + (Math.random() - 0.5) * 0.25, 'steam');
      }

      // ---- smoke columns over the burning city
      towerAcc += dt;
      while (towerAcc > 0.11) {
        towerAcc -= 0.11;
        const t0 = towers[towerIdx++ % towers.length];
        f.spawnPuff(t0.x + (Math.random() - 0.5) * 2, t0.y, t0.z + (Math.random() - 0.5) * 2, 'tower');
      }

      stepBags(rdt, stage === 'wave2_defense' || stage === 'wave3_miniboss' || stage === 'heli_extract' || stage === 'done');

      // ---- LZ flares: lit once the Huey is called in
      const lzLit = stage === 'wave3_miniboss' || stage === 'heli_extract' || stage === 'done';
      flareGroup.visible = lzLit;
      if (!lzLit) {
        flareLightA.intensity = 0;
        flareLightB.intensity = 0;
      } else {
        const fl = 0.75 + Math.sin(elapsed * 31) * 0.12 + Math.sin(elapsed * 17.3) * 0.13;
        flareLightA.intensity = 10 * fl;
        flareLightB.intensity = 10 * (1.5 - fl);
        flareCores.forEach((c, i) => c.scale.setScalar(0.8 + Math.abs(Math.sin(elapsed * 23 + i * 1.3)) * 0.5));
        flareAcc += dt;
        if (flareAcc > 0.04) {
          flareAcc = 0;
          const sp = flareSpots[Math.floor(Math.random() * flareSpots.length)];
          f.spawnPuff(sp.x, 0.15, sp.z, 'flare');
        }
      }

      // ---- Bell Huey
      const showHeli = stage === 'wave3_miniboss' || stage === 'heli_extract' || stage === 'done';
      heliRoot.visible = showHeli;
      const hover = new THREE.Vector3(landX, 15, landZ - 10);
      if (showHeli) {
        rotorSpeed = THREE.MathUtils.damp(rotorSpeed, wreckSet ? 0 : 1, wreckSet ? 0.6 : 2, rdt);
        if (mainRotor) mainRotor.rotation.y += rdt * 26 * rotorSpeed;
        if (tailRotor) tailRotor.rotation.x += rdt * 60 * rotorSpeed;
        let targetPos: THREE.Vector3;
        let wantYaw = 0;
        let pitch = 0;
        let roll = 0;
        if (stage === 'wave3_miniboss' || stage === 'heli_extract' || (stage === 'done' && (crashT ?? 0) < MISSION0_CRASH.lift)) {
          // flown, not lerped: steer toward the hover point (wave 3) then the pad, with limited acceleration, so
          // it banks into the approach, flares nose-up to bleed off speed, settles slowly in ground effect,
          // drifts a little and touches down with a small bounce on the skids
          const landing = stage !== 'wave3_miniboss';
          targetPos = landing ? tmpB.set(landX, 0, landZ) : hover;
          const to = tmpA.subVectors(targetPos, heliPos);
          const distH = Math.hypot(to.x, to.z);
          const maxH = landing ? 4.5 : 16;
          const want = distH > 0.01 ? Math.min(maxH, distH * (landing ? 0.6 : 0.42)) : 0;
          const wvx = distH > 0.01 ? (to.x / distH) * want : 0;
          const wvz = distH > 0.01 ? (to.z / distH) * want : 0;
          const h = heliPos.y;
          // vertical: hold altitude on the approach; on the landing, come down quickly high up and gently low down
          const wvy = landing ? (distH > 6 ? Math.max(-1.5, to.y * 0.3) : -THREE.MathUtils.clamp(h * 0.55, 0.35, 4)) : THREE.MathUtils.clamp(to.y * 0.6, -3, 3);
          const ax = THREE.MathUtils.clamp((wvx - heliVel.x) * 1.4, -4.5, 4.5);
          const az = THREE.MathUtils.clamp((wvz - heliVel.z) * 1.4, -4.5, 4.5);
          const ay = THREE.MathUtils.clamp((wvy - heliVel.y) * 1.8, -3, 3);
          heliVel.x += ax * dt;
          heliVel.y += ay * dt;
          heliVel.z += az * dt;
          heliPos.addScaledVector(heliVel, dt);
          // gusts and the pilot's corrections: a slow lateral wander that fades out as the skids near the road
          const wander = Math.min(1, h / 6) * (landing ? 0.35 : 0.8);
          heliPos.x += Math.sin(elapsed * 0.83) * wander * dt;
          heliPos.z += Math.sin(elapsed * 0.61 + 1.3) * wander * 0.6 * dt;
          if (heliPos.y <= 0) {
            heliPos.y = 0;
            if (heliVel.y < -0.4) heliVel.y = -heliVel.y * 0.18; // skids bounce once
            else heliVel.y = Math.max(0, heliVel.y);
            heliVel.x *= Math.exp(-6 * dt);
            heliVel.z *= Math.exp(-6 * dt);
          }
          // face the way it flies on the approach, then line up with the avenue for the landing
          const sp = Math.hypot(heliVel.x, heliVel.z);
          wantYaw = !landing && distH > 22 && sp > 3 ? Math.atan2(heliVel.x, heliVel.z) : 0;
          // body attitude from the acceleration in the heli's own frame: nose down to speed up, flare nose up
          // to slow down, bank into turns
          const fx = Math.sin(heliYaw);
          const fz = Math.cos(heliYaw);
          const aFwd = ax * fx + az * fz;
          const aSide = ax * fz - az * fx;
          const vFwd = heliVel.x * fx + heliVel.z * fz;
          const air = heliPos.y > 0.05 ? 1 : 0;
          pitch = air * THREE.MathUtils.clamp(aFwd * 0.05 + vFwd * 0.008, -0.24, 0.22);
          roll = air * THREE.MathUtils.clamp(-aSide * 0.06, -0.22, 0.22);
          // rotor wash kicks up dust round the LZ
          dustAcc += dt;
          if (dustAcc > 0.08 && heliPos.y < 10) {
            dustAcc = 0;
            const a = Math.random() * Math.PI * 2;
            const r = 3 + Math.random() * 7;
            f.spawnPuff(heliPos.x + Math.cos(a) * r, 0.2, heliPos.z + Math.sin(a) * r, 'dust');
          }
        } else {
          // cutscene: lift, get grabbed, get pulled over, spin, crash
          const t = crashT ?? 0;
          const C = MISSION0_CRASH;
          const wreck = tmpC.set(pad.x + C.wreck.dx, 0.9, pad.z + C.wreck.dz);
          if (t < C.grab) {
            // a hard climb out: for a moment it looks like it will make it (Tawan, round 5: fly higher)
            const k = THREE.MathUtils.smoothstep(t, C.lift, C.grab);
            heliPos.set(landX, k * CLIMB, landZ - k * 3);
            pitch = 0.08 * k;
            roll = Math.sin(t * 7) * 0.05 * k;
            // the first tentacle catches it: a sickening jolt just before the full grab
            if (t > C.grab - 0.5) heliPos.y -= THREE.MathUtils.smoothstep(t, C.grab - 0.5, C.grab) * 0.8;
          } else if (t < C.impact) {
            const k = THREE.MathUtils.smoothstep(t, C.grab, C.impact);
            heliPos.set(
              THREE.MathUtils.lerp(landX, wreck.x, k),
              THREE.MathUtils.lerp(CLIMB - 0.8, wreck.y, k * k) + Math.sin(k * Math.PI) * 1.5,
              THREE.MathUtils.lerp(landZ - 3, wreck.z, k),
            );
            heliBody.rotation.y += rdt * (2 + k * 7) * (1 - 0.0);
            roll = 0.25 + k * 0.9;
            pitch = 0.2 * k;
            // the disc tips into the road before the body gets there: the blades strike and snap
            if (!rotorBroken && rotorLow() < 0.3) breakRotor((x, y, z) => f.spawnPuff(x, y, z, 'dust'));
          } else {
            // the hit: one hard bounce, a short skid on its side, a rock and it lies still
            const st = t - C.impact;
            const skid = 2.4 * (1 - Math.exp(-st * 2.4));
            const dx = wreck.x - landX, dz = wreck.z - (landZ - 3);
            const dl = Math.hypot(dx, dz) || 1;
            const bounce = st < 0.42 ? Math.sin((st / 0.42) * Math.PI) * 0.75 : st < 0.7 ? Math.sin(((st - 0.42) / 0.28) * Math.PI) * 0.18 : 0;
            heliPos.set(wreck.x + (dx / dl) * skid, wreck.y + bounce, wreck.z + (dz / dl) * skid);
            if (!rotorBroken) breakRotor((x, y, z) => f.spawnPuff(x, y, z, 'dust'));
            breakTail();
            heliBody.rotation.y += rdt * 7 * Math.exp(-st * 2.6);
            roll = 1.25 + Math.exp(-st * 2.8) * Math.sin(st * 13) * 0.16;
            pitch = 0.12 + Math.exp(-st * 3) * 0.1;
            if (st < 0.9 && Math.random() < rdt * 30) f.spawnPuff(heliPos.x + (Math.random() - 0.5) * 4, 0.2, heliPos.z + (Math.random() - 0.5) * 4, 'dust');
            wreckSet = true;
          }
          wantYaw = heliYaw;
        }
        let dy = wantYaw - heliYaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        heliYaw += dy * Math.min(1, dt * 1.2);
        heliRoot.position.copy(heliPos);
        heliRoot.position.y += stage === 'wave3_miniboss' || (stage === 'heli_extract' && heliPos.y > 0.5) ? Math.sin(elapsed * 2.2) * 0.2 : 0;
        heliRoot.rotation.set(0, heliYaw, 0);
        heliBody.rotation.x = THREE.MathUtils.damp(heliBody.rotation.x, pitch, 3, rdt);
        heliBody.rotation.z = THREE.MathUtils.damp(heliBody.rotation.z, roll, 3, rdt);
        if (stage !== 'done') heliBody.rotation.y = THREE.MathUtils.damp(heliBody.rotation.y, 0, 2, rdt);
        heliSearch.intensity = wreckSet ? 0 : 220;
        if (rotorDisc) rotorDiscPair.setOpacity?.(0.22 * rotorSpeed);
        if (tailDisc) tailDiscPair.setOpacity?.(0.3 * rotorSpeed);
        rotorWash.set('m0-huey', heliPos.x, heliPos.y + 3.8, heliPos.z, wreckSet ? 0 : rotorSpeed);
        washStep(dt);
      } else {
        rotorWash.clear('m0-huey');
        heliPos.set(X + 46, 32, -118);
        heliVel.set(0, 0, 0);
        heliYaw = Math.PI;
      }

      // ---- tentacles: a few far off from wave 3 on, the LZ ones in the cutscene
      const t = crashT ?? -1;
      const C = MISSION0_CRASH;
      if (t >= C.burst && !debrisFired) {
        debrisFired = true;
        fireDebris();
      } else if (t < 0 && debrisFired) {
        debrisFired = false;
        debMesh.count = 0;
      }
      if (debrisFired) stepDebris(rdt, (x, z) => f.spawnPuff(x, 0.2, z, 'dust'));
      if (stage !== 'done' && (rotorBroken || tailBroken)) resetWreckage();
      stepShards(rdt, (x, y, z) => f.spawnPuff(x, y, z, 'dust'));
      const fore = stage === 'wave3_miniboss' || stage === 'heli_extract' || stage === 'done';
      tentacles.forEach((tn, i) => {
        let want = 0;
        tn.target = null;
        if (i >= 5) want = 0; // no early "foreshadow" tentacles (Tawan): nothing shows before the cutscene
        else if (t >= C.burst) {
          want = 1;
          heliBody.updateMatrixWorld(true);
          if (i === 0 && t >= C.grab - 0.6) {
            // this one takes Dao: reach the left door, then haul her down into the crack
            door.set(-1.3, 1.4, 0.8);
            heliBody.localToWorld(door);
            const drag = THREE.MathUtils.smoothstep(t, C.grab, C.grab + 1.8);
            tn.target = door.clone().lerp(tmpB.set(tn.base.x, 0, tn.base.z), drag);
            want = 1 - 0.75 * THREE.MathUtils.smoothstep(t, C.grab + 1.4, C.grab + 2.6);
          } else if (i === 1 || i === 2) {
            // these wrap the tail boom and pull the Huey over
            const tail = tmpB.set(0, 2.2, i === 1 ? -6.5 : -3.5);
            heliBody.localToWorld(tail);
            if (t >= C.grab - 0.2 && !wreckSet) tn.target = tail.clone();
          }
          if (wreckSet && i > 0) want = 0.55;
        }
        // once the Huey is down and Dao is gone, every tentacle sinks back into the ground
        const retract = t >= C.impact + 0.8;
        if (retract) {
          want = 0;
          tn.target = null;
        }
        const rate = want > tn.grow ? 1.3 : retract ? 1.15 : 0.4;
        tn.grow = THREE.MathUtils.damp(tn.grow, want, rate, rdt);
      });
      updateTentacles(elapsed);

      // ---- Dao in the cutscene: aboard (in the door), then carried off by tentacle 0
      if (stage === 'done' && crashT !== null) {
        heliBody.updateMatrixWorld(true);
        if (crashT < C.grab) {
          door.set(-1.0, 0.9, 0.9);
          heliBody.localToWorld(door);
          dao = { x: door.x, y: door.y, z: door.z, yaw: heliYaw - Math.PI / 2, visible: true, anim: 'idle' };
        } else {
          const tip = tips[0];
          const gone = crashT > C.grab + 2.0;
          dao = { x: tip.x, y: Math.max(0, tip.y - 0.9), z: tip.z, yaw: heliYaw, visible: !gone, anim: 'death' };
        }
      } else dao = null;
    },

    daoOverride: () => dao,
    heliDown: () => heliRoot.visible && heliPos.y < 0.05 && !wreckSet,

    dispose() {
      alive = false;
      for (const c of civs) c.human?.dispose();
      dressing.dispose();
      rotorWash.clear('m0-huey');
      for (const m of boundMeshes) reg.unbind(m);
      for (const g of geometries) g.dispose();
      for (const m of extraMaterials) m.dispose();
      for (const t of extraTextures) t.dispose();
      root.removeFromParent();
    },
  };
}

// ----------------------------------------------------------------------------
// traffic pack: one GLB with ~55 vehicles laid out side by side. Group the meshes whose footprints
// touch into vehicles, sort them into car / van / truck by shape.
// ----------------------------------------------------------------------------
type PackProto = { group: THREE.Group; size: THREE.Vector3 };
export function splitPack(gltf: GLTF): Record<'car' | 'van' | 'truck', PackProto[]> {
  const sceneRoot = gltf.scene;
  sceneRoot.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  sceneRoot.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const boxes = meshes.map((m) => new THREE.Box3().setFromObject(m, true));
  const parent = meshes.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < meshes.length; i++)
    for (let j = i + 1; j < meshes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.z <= b.max.z && a.max.z >= b.min.z) parent[find(i)] = find(j);
    }
  const groups = new Map<number, number[]>();
  meshes.forEach((_, i) => {
    const r = find(i);
    (groups.get(r) ?? groups.set(r, []).get(r)!).push(i);
  });
  const clusters: { idx: number[]; box: THREE.Box3 }[] = [];
  for (const idx of groups.values()) {
    const box = new THREE.Box3();
    for (const i of idx) box.union(boxes[i]);
    clusters.push({ idx, box });
  }
  const lens = clusters.map((c) => {
    const s = c.box.getSize(new THREE.Vector3());
    return Math.max(s.x, s.z);
  });
  const sorted = [...lens].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 1;
  const out: Record<'car' | 'van' | 'truck', PackProto[]> = { car: [], van: [], truck: [] };
  clusters.forEach((c, ci) => {
    const s = c.box.getSize(new THREE.Vector3());
    const L = lens[ci];
    const W = Math.min(s.x, s.z);
    if (L < median * 0.6 || W < 1e-4 || c.idx.length < 2) return; // loose bits, not a vehicle
    const holder = new THREE.Group();
    const centre = c.box.getCenter(new THREE.Vector3());
    for (const i of c.idx) {
      const m = meshes[i].clone();
      m.matrixAutoUpdate = true;
      meshes[i].matrixWorld.decompose(m.position, m.quaternion, m.scale);
      m.position.sub(new THREE.Vector3(centre.x, c.box.min.y, centre.z));
      holder.add(m);
    }
    if (s.x > s.z) holder.rotation.y = Math.PI / 2;
    const group = new THREE.Group();
    group.add(holder);
    group.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(group, true).getSize(new THREE.Vector3());
    const kind = L > median * 1.55 ? 'truck' : s.y / L > 0.36 ? 'van' : 'car';
    out[kind].push({ group, size });
  });
  return out;
}

// ----------------------------------------------------------------------------
// crates.glb: pull the separate pieces (pallet stack, pallet, crates, cardboard box) out of the file
// ----------------------------------------------------------------------------
export function cratePieces(g: GLTF): { group: THREE.Group; scale: number }[] {
  const want: [RegExp, number][] = [
    [/^palet_low_assembled$/i, 1.25],
    [/^Palet_low$/i, 1.2],
    [/^Crate_low$/i, 0.75],
    [/^Crate_B_low$/i, 0.6],
    [/^Cardbox_low$/i, 0.55],
    [/^Cardbox_low$/i, 0.5],
  ];
  g.scene.updateMatrixWorld(true);
  const out: { group: THREE.Group; scale: number }[] = [];
  for (const [re, target] of want) {
    let found: THREE.Object3D | null = null;
    g.scene.traverse((o) => {
      if (!found && re.test(o.name)) found = o;
    });
    if (!found) continue;
    const src = found as THREE.Object3D;
    const holder = new THREE.Group();
    const box = new THREE.Box3().setFromObject(src, true);
    const centre = box.getCenter(new THREE.Vector3());
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const c = m.clone();
      m.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      c.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z));
      holder.add(c);
    });
    const size = box.getSize(new THREE.Vector3());
    const group = new THREE.Group();
    group.add(holder);
    out.push({ group, scale: target / Math.max(0.01, Math.max(size.x, size.z)) });
  }
  return out;
}

// ----------------------------------------------------------------------------
// rotor motion blur: a radial alpha map (clear hub, streaky rings, soft rim)
// ----------------------------------------------------------------------------
/** soft, lumpy mist sheet: a few overlapping blobs fading out to the edges */
export function fogBankTexture(): THREE.Texture {
  const N = 128;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const blobs = Array.from({ length: 7 }, (_, i) => ({ x: 0.5 + Math.cos(i * 2.4) * 0.22 * (i % 3), y: 0.5 + Math.sin(i * 2.4) * 0.2 * (i % 3), r: 0.22 + (i % 4) * 0.05 }));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N;
      const v = (y + 0.5) / N;
      let a = 0;
      for (const b of blobs) a += Math.max(0, 1 - Math.hypot(u - b.x, v - b.y) / b.r) ** 2;
      const edge = 1 - THREE.MathUtils.smoothstep(Math.hypot(u - 0.5, v - 0.5) * 2, 0.55, 1);
      const n = 0.75 + 0.25 * Math.sin(u * 23 + Math.sin(v * 17) * 2) * Math.sin(v * 19 + 1.7);
      const val = Math.round(THREE.MathUtils.clamp(a * edge * n, 0, 1) * 255);
      const k = (y * N + x) * 4;
      // the thermal shader reads the alpha channel, three's NVG material the green one: fill both
      img.data[k] = img.data[k + 1] = img.data[k + 2] = val;
      img.data[k + 3] = val;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

function rotorBlurTexture(): THREE.Texture {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (x + 0.5) / N - 0.5;
      const dy = (y + 0.5) / N - 0.5;
      const r = Math.hypot(dx, dy) * 2;
      const ang = Math.atan2(dy, dx);
      let a = 0;
      if (r < 1) {
        const hub = THREE.MathUtils.smoothstep(r, 0.06, 0.16);
        const rim = 1 - THREE.MathUtils.smoothstep(r, 0.9, 1);
        const rings = 0.75 + 0.25 * Math.sin(r * 46) * Math.sin(r * 13 + 1.3);
        const streak = 0.85 + 0.15 * Math.sin(ang * 2);
        a = hub * rim * rings * streak * (0.55 + 0.45 * r);
      }
      const v = Math.round(THREE.MathUtils.clamp(a, 0, 1) * 255);
      const k = (y * N + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
      img.data[k + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}
