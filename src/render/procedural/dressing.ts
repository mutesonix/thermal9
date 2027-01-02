import * as THREE from 'three';
import { WAVE_CONFIG } from '../../config/balance';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { swayWire } from '../fx/sway';
import { makeRng } from './fortifications';

// ============================================================================
// SCENE DRESSING for the locked overwatch shot (FOB wall -> ~70 m down the avenue).
// Everything here is procedural and cheap (instanced / few draw calls), concentrated where the
// camera actually looks:
//   • road surface story: tyre skid marks, crack networks, potholes w/ cold water, oil, manholes
//   • burn barrels (hot cores = bright FLIR beacons) + their smoke emitters
//   • street lights + sagging power lines over the road
//   • rubble / brick / glass litter piles along the kerbs, spent-brass carpets behind the wall
// ============================================================================

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d')! };
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
}

/** White-on-transparent masks: colour comes from the material (no dark filtering fringes) */
function skidMask() {
  const { c, g } = canvas(256);
  const r = makeRng(71);
  for (const ox of [-34, 34]) {
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(255,255,255,${r.range(0.05, 0.22)})`;
      g.lineWidth = r.range(1, 4);
      g.beginPath();
      const x = 128 + ox + r.jitter(10);
      g.moveTo(x, 0);
      g.bezierCurveTo(x + r.jitter(18), 90, x + r.jitter(22), 170, x + r.jitter(14), 256);
      g.stroke();
    }
  }
  return tex(c);
}

function crackMask() {
  const { c, g } = canvas(256);
  const r = makeRng(72);
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    if (depth > 5 || len < 6) return;
    let px = x, py = y;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(px, py);
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      a += r.jitter(0.5);
      px += Math.cos(a) * (len / steps);
      py += Math.sin(a) * (len / steps);
      g.lineTo(px, py);
    }
    g.stroke();
    if (r.chance(0.8)) branch(px, py, a + r.jitter(1.2), len * 0.7, w * 0.7, depth + 1);
    if (r.chance(0.5)) branch(px, py, a - r.jitter(1.2), len * 0.6, w * 0.6, depth + 1);
  };
  for (let i = 0; i < 3; i++) branch(r.range(40, 216), r.range(40, 216), r.next() * 6.28, 110, 3.2, 0);
  return tex(c);
}

function blobMask(seed: number, soft = 0.6) {
  const { c, g } = canvas(128);
  const r = makeRng(seed);
  for (let i = 0; i < 7; i++) {
    const x = 64 + r.jitter(22), y = 64 + r.jitter(22), rad = r.range(18, 38);
    const grad = g.createRadialGradient(x, y, rad * (1 - soft), x, y, rad);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c);
}

function manholeMask() {
  const { c, g } = canvas(128);
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = 3;
  for (let r0 = 14; r0 < 56; r0 += 12) {
    g.beginPath();
    g.arc(64, 64, r0, 0, Math.PI * 2);
    g.stroke();
  }
  return tex(c);
}

interface DecalSpec {
  mask: THREE.Texture;
  temp: number;
  nvg: number;
  opacity: number;
  size: [number, number];
  y: number;
}

export interface DressingHandles {
  group: THREE.Group;
  /** world positions that should emit smoke (burn barrels) */
  smokeSources: THREE.Vector3[];
  /** the burn barrels standing at them; hidden where a district builds over the street */
  barrels: THREE.Mesh[];
  /** the modelled barrel, once it has loaded */
  dressBarrels: (geometry: THREE.BufferGeometry, pair: DualMaterialPair) => void;
}

export function buildSceneDressing(scene: THREE.Scene, reg: MaterialRegistry, seed = 3141): DressingHandles {
  const rng = makeRng(seed);
  const halfW = WAVE_CONFIG.CORRIDOR_HALF_W;
  const group = new THREE.Group();
  group.name = 'SceneDressing';
  const dummy = new THREE.Object3D();

  // ---------------------------------------------------------------- road surface story
  const decals: { spec: DecalSpec; placements: [number, number, number, number][] }[] = [];
  const add = (spec: DecalSpec, placements: [number, number, number, number][]) => decals.push({ spec, placements });

  // every mark sits darker than the road (temp 0.135, cityKit): lighter ones read as chalk drawings
  // skid marks: long curving pairs where vehicles braked / swerved
  const skids: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) skids.push([rng.range(-halfW + 2, halfW - 2), rng.range(-75, -6), rng.jitter(0.5), rng.range(0.8, 1.4)]);
  add({ mask: skidMask(), temp: 0.05, nvg: 0x0e100e, opacity: 0.8, size: [2.0, 9], y: 0.012 }, skids);

  // crack networks
  const cracks: [number, number, number, number][] = [];
  for (let i = 0; i < 26; i++) cracks.push([rng.range(-halfW + 0.5, halfW - 0.5), rng.range(-90, -3), rng.next() * 6.28, rng.range(1.5, 3.2)]);
  add({ mask: crackMask(), temp: 0.02, nvg: 0x090a09, opacity: 0.9, size: [3, 3], y: 0.014 }, cracks);

  // potholes with standing water: water is the coldest thing on a FLIR road
  const holes: [number, number, number, number][] = [];
  for (let i = 0; i < 12; i++) holes.push([rng.range(-halfW + 1, halfW - 1), rng.range(-80, -4), rng.next() * 6.28, rng.range(0.7, 1.8)]);
  add({ mask: blobMask(73, 0.35), temp: 0.05, nvg: 0x2c3a32, opacity: 0.95, size: [1.6, 1.2], y: 0.016 }, holes);

  // oil / fuel stains under where wrecks leaked
  const oil: [number, number, number, number][] = [];
  for (let i = 0; i < 10; i++) oil.push([rng.range(-halfW + 1, halfW - 1), rng.range(-90, -6), rng.next() * 6.28, rng.range(1, 2.4)]);
  add({ mask: blobMask(74, 0.8), temp: 0.06, nvg: 0x070807, opacity: 0.7, size: [1.8, 1.4], y: 0.011 }, oil);

  // manhole covers (metal: cooler, crisp ring pattern)
  const manholes: [number, number, number, number][] = [];
  for (const z of [-12, -31, -52, -74]) manholes.push([rng.range(-4, 4), z + rng.jitter(2), rng.next() * 6.28, 1]);
  add({ mask: manholeMask(), temp: 0.17, nvg: 0x3a3e3a, opacity: 1, size: [0.9, 0.9], y: 0.017 }, manholes);

  const plane = new THREE.PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);
  for (const { spec, placements } of decals) {
    const pair = reg.createDualMaterial({
      temp: spec.temp,
      nvgColor: spec.nvg,
      alphaMap: spec.mask,
      transparent: true,
      opacity: spec.opacity,
      polygonOffset: true,
      noiseAmp: 0.02,
    });
    pair.nvg.alphaMap = spec.mask; // white mask -> green channel
    const im = new THREE.InstancedMesh(plane, pair.thermal, placements.length);
    placements.forEach(([x, z, rot, s], i) => {
      dummy.position.set(x, spec.y, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(spec.size[0] * s, 1, spec.size[1] * s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.receiveShadow = true;
    im.renderOrder = 1;
    reg.bind(im, pair);
    group.add(im);
  }

  // ---------------------------------------------------------------- burn barrels
  const steel = reg.createDualMaterial({ temp: 0.55, nvgColor: 0x2d2a26, metalness: 0.6, noiseAmp: 0.05, side: THREE.DoubleSide });
  const embers = reg.createDualMaterial({ temp: 1.0, nvgColor: 0xffd08a, nvgEmissive: 0xff9a3c, nvgEmissiveIntensity: 2.2 });
  const barrelGeo = new THREE.CylinderGeometry(0.29, 0.3, 0.88, 14, 3, true);
  barrelGeo.translate(0, 0.44, 0);
  // dented lip
  const bp = barrelGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i);
    const a = Math.atan2(bp.getZ(i), bp.getX(i));
    const k = 1 + (y > 0.8 ? Math.sin(a * 3) * 0.04 : 0) + Math.sin(y * 9) * 0.008;
    bp.setX(i, bp.getX(i) * k);
    bp.setZ(i, bp.getZ(i) * k);
  }
  barrelGeo.computeVertexNormals();
  const fireGeo = new THREE.IcosahedronGeometry(0.27, 1);
  fireGeo.scale(1, 0.5, 1);
  const smokeSources: THREE.Vector3[] = [];
  const drums: THREE.Mesh[] = [];
  const glows: THREE.Mesh[] = [];
  const barrels: [number, number][] = [
    [-7.5, 7.6], // FOB warming barrel
    [9.5, 15.5],
    [-halfW - 3.2, -24], // squatters' fires out on the street
    [halfW + 2.6, -47],
    [-3.5, -66],
  ];
  for (const [x, z] of barrels) {
    const b = new THREE.Mesh(barrelGeo, steel.thermal);
    b.position.set(x, 0, z);
    b.castShadow = true;
    b.receiveShadow = true;
    reg.bind(b, steel);
    group.add(b);
    drums.push(b);
    const f = new THREE.Mesh(fireGeo, embers.thermal);
    f.position.set(x, 0.74, z);
    reg.bind(f, embers);
    group.add(f);
    glows.push(f);
    smokeSources.push(new THREE.Vector3(x, 1.1, z));
  }
  // firelight for NVG
  for (const [x, z] of barrels.slice(0, 2)) {
    const l = new THREE.PointLight(0xffb070, 3.5, 9, 1.8);
    l.position.set(x, 1.4, z);
    group.add(l);
  }

  // ---------------------------------------------------------------- street lights + power lines
  const poleMat = reg.createDualMaterial({ temp: 0.24, nvgColor: 0x3a3e3a, metalness: 0.6 });
  const wireMat = reg.createDualMaterial({ temp: 0.05, nvgColor: 0x050505 });
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 8.5, 8);
  poleGeo.translate(0, 4.25, 0);
  const armGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6);
  armGeo.rotateZ(Math.PI / 2);
  const headGeo = new THREE.BoxGeometry(0.7, 0.14, 0.3);
  const poles: THREE.Vector3[] = [];
  for (const z of [-8, -30, -52, -74]) {
    for (const side of [-1, 1]) {
      const x = side * (halfW + 1.4);
      const leaning = rng.chance(0.25);
      const pole = new THREE.Group();
      const p = new THREE.Mesh(poleGeo, poleMat.thermal);
      const arm = new THREE.Mesh(armGeo, poleMat.thermal);
      arm.position.set(-side * 1.2, 8.3, 0);
      const head = new THREE.Mesh(headGeo, poleMat.thermal);
      head.position.set(-side * 2.4, 8.2, 0);
      for (const m of [p, arm, head]) {
        m.castShadow = true;
        reg.bind(m, poleMat);
        pole.add(m);
      }
      pole.position.set(x, 0, z + side * 3);
      if (leaning) pole.rotation.z = side * rng.range(0.08, 0.2);
      group.add(pole);
      poles.push(new THREE.Vector3(x, 7.6, z + side * 3));
    }
  }
  // sagging cables across the avenue and along each kerb
  const cable = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const geo = swayWire(new THREE.TubeGeometry(curve, 20, 0.022, 4, false), sag * 0.5);
    const m = new THREE.Mesh(geo, wireMat.thermal);
    m.castShadow = true;
    reg.bind(m, wireMat);
    group.add(m);
  };
  for (let i = 0; i + 1 < poles.length; i += 2) cable(poles[i], poles[i + 1], 1.6); // across
  for (let i = 0; i + 2 < poles.length; i++) cable(poles[i], poles[i + 2], 1.1); // along each side

  // ---------------------------------------------------------------- rubble & spent brass
  const rubbleMat = reg.createDualMaterial({ temp: 0.29, nvgColor: 0x55534c, noiseAmp: 0.05 });
  const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const rubble = new THREE.InstancedMesh(rubbleGeo, rubbleMat.thermal, 420);
  let n = 0;
  const pile = (cx: number, cz: number, count: number, spread: number, size: number) => {
    for (let i = 0; i < count && n < 420; i++) {
      const a = rng.next() * 6.28, d = Math.pow(rng.next(), 0.7) * spread;
      dummy.position.set(cx + Math.cos(a) * d, 0.02, cz + Math.sin(a) * d);
      dummy.rotation.set(rng.next() * 3, rng.next() * 3, rng.next() * 3);
      const s = size * rng.range(0.4, 1.2) * (1 - d / (spread * 1.3));
      dummy.scale.set(s * rng.range(0.8, 1.6), s * rng.range(0.4, 0.9), s);
      dummy.updateMatrix();
      rubble.setMatrixAt(n++, dummy.matrix);
    }
  };
  for (let i = 0; i < 14; i++) {
    const side = rng.chance(0.5) ? -1 : 1;
    pile(side * rng.range(halfW - 1.5, halfW + 3), rng.range(-85, -5), 22, rng.range(0.8, 1.8), 0.14);
  }
  rubble.count = n;
  rubble.instanceMatrix.needsUpdate = true;
  rubble.castShadow = true;
  rubble.receiveShadow = true;
  reg.bind(rubble, rubbleMat);
  group.add(rubble);

  // brass carpet behind the firing line: hot when fresh, many tiny glints on FLIR
  const brassMat = reg.createDualMaterial({ temp: 0.48, nvgColor: 0xb59a5a, metalness: 0.8 });
  const brassGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.045, 5);
  brassGeo.rotateZ(Math.PI / 2);
  const brass = new THREE.InstancedMesh(brassGeo, brassMat.thermal, 900);
  for (let i = 0; i < 900; i++) {
    dummy.position.set(rng.range(-halfW + 1, halfW - 1), 0.008, WAVE_CONFIG.OPERATOR_Z + rng.range(-0.2, 2.6));
    dummy.rotation.set(0, rng.next() * 6.28, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    brass.setMatrixAt(i, dummy.matrix);
  }
  brass.instanceMatrix.needsUpdate = true;
  reg.bind(brass, brassMat);
  group.add(brass);

  scene.add(group);
  const dressBarrels: DressingHandles['dressBarrels'] = (geometry, pair) => {
    drums.forEach((m, i) => {
      m.geometry = geometry;
      m.rotation.y = i * 2.1;
      reg.rebind(m, pair);
      reg.unbind(glows[i]);
      glows[i].removeFromParent(); // the model has embers of its own
    });
  };
  return { group, smokeSources, barrels: drums, dressBarrels };
}
