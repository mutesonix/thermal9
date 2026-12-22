// Mission 0 street dressing: the detail that makes the junction read as a worn Bangkok street from the
// drone (Tawan's 2026-12-22 target frame). It is all procedural, so it costs no assets:
//   - crack / pothole / oil-stain decals on the roads and footpaths
//   - utility poles with sagging, tangled power lines along and across the streets
//   - a sandbag ring round the heli LZ
//   - rooftop clutter (water tanks on legs, antennas, dishes) and shop signs / awnings on the street faces
//   - an elevated rail line curving over the west arm of the cross street
// Decals use canvas textures for now; docs/MISSION0_TEXTURE_PROMPTS.md lists the generated set that replaces them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_X, type Block } from '../../game/arena';
import { M0, buildMission0Arena } from '../../game/mission0';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';

const X = ARENA_X;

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

export interface Mission0Dressing {
  dispose: () => void;
}

export function createMission0Dressing(reg: MaterialRegistry, root: THREE.Object3D): Mission0Dressing {
  const group = new THREE.Group();
  group.name = 'Mission0Dressing';
  root.add(group);
  const meshes: THREE.Mesh[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const texes: THREE.Texture[] = [];
  const R = rng(0x5eed42);
  const dummy = new THREE.Object3D();
  const arena = buildMission0Arena();

  const inst = (geo: THREE.BufferGeometry, pair: DualMaterialPair, n: number, shadows = false) => {
    geos.push(geo);
    const m = new THREE.InstancedMesh(geo, pair.thermal, Math.max(1, n));
    m.count = n;
    m.castShadow = shadows;
    m.receiveShadow = true;
    reg.bind(m, pair);
    meshes.push(m);
    group.add(m);
    return m;
  };
  const single = (geo: THREE.BufferGeometry, pair: DualMaterialPair, shadows = true) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, pair.thermal);
    m.castShadow = shadows;
    m.receiveShadow = true;
    reg.bind(m, pair);
    meshes.push(m);
    group.add(m);
    return m;
  };
  const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz, 'YXZ');
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
  };

  // ------------------------------------------------------------------ decals: cracks, potholes, stains
  const decalKinds = [crackTexture(1, 'web'), crackTexture(2, 'branch'), crackTexture(3, 'pothole'), crackTexture(4, 'stain'), crackTexture(5, 'branch')];
  texes.push(...decalKinds);
  const streets = arena.roads?.streets ?? [];
  const onRoad: { x: number; z: number; a: number }[] = [];
  for (const st of streets) {
    const len = st.s1 - st.s0;
    const n = Math.round(len / 5.5);
    for (let i = 0; i < n; i++) {
      const s = st.s0 + R() * len;
      const across = (R() - 0.5) * 2 * (st.a + 2.6);
      onRoad.push(st.axis === 'z' ? { x: st.c + across, z: s, a: st.a } : { x: s, z: st.c + across, a: st.a });
    }
  }
  const lot = M0.lot;
  for (let i = 0; i < 14; i++) onRoad.push({ x: lot.x0 + R() * (lot.x1 - lot.x0), z: lot.z0 + R() * (lot.z1 - lot.z0), a: 0 });
  for (let i = 0; i < 16; i++) onRoad.push({ x: X + (R() - 0.5) * 24, z: M0.junctionZ + (R() - 0.5) * 22, a: 0 });
  decalKinds.forEach((tex, k) => {
    const pair = reg.createDualMaterial({ temp: k === 3 ? 0.1 : 0.12, nvgColor: 0x050505, transparent: true, opacity: k === 3 ? 0.7 : 0.85, alphaMap: tex, polygonOffset: true });
    const list = onRoad.filter((_, i) => i % decalKinds.length === k);
    const m = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pair, list.length);
    m.renderOrder = 1;
    list.forEach((p, i) => {
      const sz = k === 2 ? 0.9 + R() * 1.1 : k === 3 ? 1.4 + R() * 1.8 : 2.2 + R() * 3.2;
      put(m, i, p.x, 0.035 + k * 0.002, p.z, R() * Math.PI * 2, sz, 1, sz * (0.7 + R() * 0.6));
    });
  });

  // ------------------------------------------------------------------ utility poles + power lines
  const polePair = reg.createDualMaterial({ temp: 0.24, nvgColor: 0x47463f, noiseScale: 1.2, noiseAmp: 0.05 });
  const wirePair = reg.createDualMaterial({ temp: 0.3, nvgColor: 0x0c0c0c });
  const boxPair = reg.createDualMaterial({ temp: 0.48, nvgColor: 0x3d403a, roughness: 0.6, metalness: 0.4 });
  const J = M0.junctionZ;
  const poles: THREE.Vector3[] = [];
  // both kerbs of the avenue (outside the street lights), both kerbs of the cross street
  for (const side of [-1, 1]) {
    for (let z = 34; z > -62; z -= 13) {
      if (Math.abs(z - J) < 9.5) continue;
      if (z > 12) continue; // the car park at the start
      poles.push(new THREE.Vector3(X + side * 9.4, 0, z + (side > 0 ? 4 : 0)));
    }
    for (let x = 14; x < 46; x += 12) poles.push(new THREE.Vector3(X + side * x, 0, J + 9.4), new THREE.Vector3(X + side * (x + 5), 0, J - 9.4));
  }
  const POLE_H = 9;
  const poleMesh = inst(new THREE.CylinderGeometry(0.11, 0.16, POLE_H, 7).translate(0, POLE_H / 2, 0), polePair, poles.length, true);
  const armMesh = inst(new THREE.BoxGeometry(1.8, 0.1, 0.1), polePair, poles.length);
  const trafoN = Math.ceil(poles.length / 3);
  const trafoMesh = inst(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 8), boxPair, trafoN, true);
  poles.forEach((p, i) => {
    const yaw = Math.abs(p.x - X) > 9.6 ? Math.PI / 2 : 0;
    put(poleMesh, i, p.x, 0, p.z, 0, 1, 1, 1, (R() - 0.5) * 0.05, (R() - 0.5) * 0.05);
    put(armMesh, i, p.x, POLE_H - 0.6, p.z, yaw, 1, 1, 1);
    if (i % 3 === 0) put(trafoMesh, i / 3, p.x + 0.35, POLE_H - 2.2, p.z + 0.2, 0, 1, 1, 1);
  });
  // wires: a sagging catenary between neighbouring poles (3-5 strands, a few extra slack ones), and some
  // straight across the street; merged into one mesh
  const wires: THREE.BufferGeometry[] = [];
  const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      pts.push(new THREE.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)));
    }
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 3, false));
  };
  const linkTo = (a: THREE.Vector3, b: THREE.Vector3, strands: number) => {
    for (let s = 0; s < strands; s++) {
      const ha = POLE_H - 0.7 - s * 0.28 + (R() - 0.5) * 0.1;
      const hb = POLE_H - 0.7 - s * 0.28 + (R() - 0.5) * 0.1;
      const off = (s - strands / 2) * 0.22;
      wire(new THREE.Vector3(a.x + off, ha, a.z + off * 0.3), new THREE.Vector3(b.x + off, hb, b.z + off * 0.3), 0.5 + R() * 1.4, 0.035 + R() * 0.02);
    }
  };
  for (let i = 0; i < poles.length; i++) {
    for (let j = i + 1; j < poles.length; j++) {
      const d = poles[i].distanceTo(poles[j]);
      const sameKerb = Math.abs(poles[i].x - poles[j].x) < 0.5 || Math.abs(poles[i].z - poles[j].z) < 0.5;
      if (sameKerb && d < 15) linkTo(poles[i], poles[j], 3 + Math.floor(R() * 3));
      else if (!sameKerb && d < 21 && R() < 0.45) linkTo(poles[i], poles[j], 1 + Math.floor(R() * 2)); // across the street
    }
  }
  if (wires.length) {
    const merged = mergeGeometries(wires.map((g) => g.toNonIndexed()));
    for (const g of wires) g.dispose();
    if (merged) single(merged, wirePair, false);
  }

  // ------------------------------------------------------------------ sandbag ring round the LZ (open to the north)
  const bagPair = reg.createDualMaterial({ temp: 0.27, nvgColor: 0x5a5447, noiseScale: 3, noiseAmp: 0.07 });
  const lz = { x: X + 3.6, z: M0.padZ };
  const bags: [number, number, number, number][] = [];
  for (let layer = 0; layer < 2; layer++) {
    for (let a = 0.7 + layer * 0.037; a < Math.PI * 2 - 0.7; a += 0.074) {
      if (R() < 0.08) continue; // gaps where bags burst
      const r = 10.6 + (R() - 0.5) * 0.3;
      bags.push([lz.x + Math.sin(a) * r, layer * 0.26 + 0.15, lz.z + Math.cos(a) * r, a + Math.PI / 2 + (R() - 0.5) * 0.2]);
    }
  }
  const bagMesh = inst(new THREE.SphereGeometry(0.5, 10, 6), bagPair, bags.length, true);
  bags.forEach(([x, y, z, ry], i) => put(bagMesh, i, x, y, z, ry, 1.0, 0.34, 0.62));

  // ------------------------------------------------------------------ rooftops + street faces
  const tankPair = reg.createDualMaterial({ temp: 0.26, nvgColor: 0x6a6c66, noiseScale: 1.5, noiseAmp: 0.04 });
  const signPair = reg.createDualMaterial({ temp: 0.33, nvgColor: 0x2e322d, noiseScale: 2, noiseAmp: 0.08, solar: 0.06 });
  const awningPair = reg.createDualMaterial({ temp: 0.21, nvgColor: 0x3a3b35, noiseScale: 2.4, noiseAmp: 0.06 });
  const blds = arena.blocks.filter((b): b is Block => b.kind === 'bldg');
  const tanks: [number, number, number][] = [];
  const legs: [number, number, number][] = [];
  const masts: [number, number, number, number][] = [];
  const dishes: [number, number, number, number][] = [];
  const signs: [number, number, number, number, number, number][] = [];
  const awnings: [number, number, number, number, number][] = [];
  for (const b of blds) {
    const area = b.w * b.d;
    for (let i = 0; i < Math.min(4, Math.ceil(area / 260)); i++) {
      const x = b.x + (R() - 0.5) * (b.w - 4);
      const z = b.z + (R() - 0.5) * (b.d - 4);
      tanks.push([x, b.h + 1.35, z]);
      for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) legs.push([x + lx, b.h + 0.4, z + lz]);
    }
    for (let i = 0; i < Math.min(5, Math.ceil(area / 200)); i++) masts.push([b.x + (R() - 0.5) * (b.w - 2), b.h, b.z + (R() - 0.5) * (b.d - 2), 2 + R() * 4]);
    for (let i = 0; i < Math.min(3, Math.ceil(area / 300)); i++) dishes.push([b.x + (R() - 0.5) * (b.w - 3), b.h + 0.7, b.z + (R() - 0.5) * (b.d - 3), R() * Math.PI * 2]);
    // shop signs and awnings on every face that looks onto a street (faces bits: 1 +x, 2 -x, 4 +z, 8 -z)
    const faces = b.faces ?? 15;
    const faceList: [number, number, number, number, number][] = [];
    if (faces & 1) faceList.push([b.x + b.w / 2, b.z, 0, 1, b.d]);
    if (faces & 2) faceList.push([b.x - b.w / 2, b.z, 0, -1, b.d]);
    if (faces & 4) faceList.push([b.x, b.z + b.d / 2, 1, 0, b.w]);
    if (faces & 8) faceList.push([b.x, b.z - b.d / 2, -1, 0, b.w]);
    for (const [fx, fz, nz, nx, span] of faceList) {
      const along = nx !== 0 ? [0, 1] : [1, 0];
      const yaw = Math.atan2(nx, nz);
      for (let s = -span / 2 + 2.5; s < span / 2 - 2; s += 4 + R() * 3) {
        const cx = fx + along[0] * s + nx * 0.25;
        const cz = fz + along[1] * s + nz * 0.25;
        if (R() < 0.75) signs.push([cx, 3.6 + R() * 0.9, cz, yaw, 2.2 + R() * 1.8, 0.7 + R() * 0.6]);
        if (R() < 0.55) awnings.push([cx + nx * 0.6, 2.75, cz + nz * 0.6, yaw, 2.6 + R() * 1.4]);
        // a few blade signs sticking out over the footpath
        if (R() < 0.25) signs.push([cx + nx * 0.6, 5 + R() * 2.5, cz + nz * 0.6, yaw + Math.PI / 2, 1.1, 1.8 + R()]);
      }
    }
  }
  const tankMesh = inst(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10), tankPair, tanks.length, true);
  tanks.forEach(([x, y, z], i) => put(tankMesh, i, x, y, z, 0, 1, 1, 1));
  const legMesh = inst(new THREE.BoxGeometry(0.08, 0.8, 0.08), polePair, legs.length);
  legs.forEach(([x, y, z], i) => put(legMesh, i, x, y, z, 0, 1, 1, 1));
  const mastMesh = inst(new THREE.CylinderGeometry(0.03, 0.05, 1, 4).translate(0, 0.5, 0), polePair, masts.length);
  masts.forEach(([x, y, z, h], i) => put(mastMesh, i, x, y, z, 0, 1, h, 1));
  const dishMesh = inst(new THREE.SphereGeometry(0.45, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.35), tankPair, dishes.length);
  dishes.forEach(([x, y, z, ry], i) => put(dishMesh, i, x, y, z, ry, 1, 1, 1, 1.1));
  const signMesh = inst(new THREE.BoxGeometry(1, 1, 0.12), signPair, signs.length, true);
  signs.forEach(([x, y, z, ry, w, h], i) => put(signMesh, i, x, y, z, ry, w, h, 1));
  const awningMesh = inst(new THREE.BoxGeometry(1, 0.06, 1.3), awningPair, awnings.length, true);
  awnings.forEach(([x, y, z, ry, w], i) => put(awningMesh, i, x, y, z, ry, w, 1, 1, -0.28));

  // ------------------------------------------------------------------ elevated rail
  // runs north-south over the west-side roofs and across the west arm of the cross street: the drone looks
  // north-east, so it shows on the right of the fight without covering it, and the Huey comes in from the
  // south-east, well clear of it
  const railPair = reg.createDualMaterial({ temp: 0.21, nvgColor: 0x50534c, noiseScale: 0.9, noiseAmp: 0.05, solar: 0.05 });
  const trackPair = reg.createDualMaterial({ temp: 0.18, nvgColor: 0x2a2c28, roughness: 0.5, metalness: 0.6 });
  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(X - 46, 0, 95),
    new THREE.Vector3(X - 36, 0, 50),
    new THREE.Vector3(X - 30, 0, 18),
    new THREE.Vector3(X - 20, 0, -8),
    new THREE.Vector3(X - 18, 0, -40),
    new THREE.Vector3(X - 20, 0, -75),
    new THREE.Vector3(X - 30, 0, -125),
  ]);
  const DECK_Y = 16;
  const deckSegs = 80;
  const deck = inst(new THREE.BoxGeometry(1, 1, 1), railPair, deckSegs, true);
  const parapet = inst(new THREE.BoxGeometry(1, 1, 1), railPair, deckSegs * 2);
  const track = inst(new THREE.BoxGeometry(1, 1, 1), trackPair, deckSegs * 2);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  for (let i = 0; i < deckSegs; i++) {
    railCurve.getPointAt(i / deckSegs, tmpA);
    railCurve.getPointAt((i + 1) / deckSegs, tmpB);
    const mid = tmpA.clone().add(tmpB).multiplyScalar(0.5);
    const len = tmpA.distanceTo(tmpB) + 0.08;
    const yaw = Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z);
    put(deck, i, mid.x, DECK_Y, mid.z, yaw, 8.5, 1.3, len);
    const sx = Math.cos(yaw);
    const sz = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      const k = i * 2 + (side > 0 ? 1 : 0);
      put(parapet, k, mid.x + sx * side * 4.1, DECK_Y + 1.1, mid.z + sz * side * 4.1, yaw, 0.25, 1.0, len);
      put(track, k, mid.x + sx * side * 1.7, DECK_Y + 0.75, mid.z + sz * side * 1.7, yaw, 1.6, 0.2, len);
    }
  }
  // expansion joints, the U-girder lip under the deck edge, and overhead-line masts every few segments
  const jointN = Math.floor(deckSegs / 4);
  const joint = inst(new THREE.BoxGeometry(8.7, 0.08, 0.25), trackPair, jointN);
  const lip = inst(new THREE.BoxGeometry(1, 1, 1), railPair, deckSegs * 2);
  const mastN = Math.floor(deckSegs / 5);
  const ocsMast = inst(new THREE.BoxGeometry(0.22, 5, 0.22).translate(0, 2.5, 0), polePair, mastN * 2);
  const ocsArm = inst(new THREE.BoxGeometry(4.6, 0.14, 0.14), polePair, mastN);
  for (let i = 0; i < deckSegs; i++) {
    const t = (i + 0.5) / deckSegs;
    railCurve.getPointAt(t, tmpA);
    railCurve.getTangentAt(t, tmpB);
    const yaw = Math.atan2(tmpB.x, tmpB.z);
    const sx = Math.cos(yaw);
    const sz = -Math.sin(yaw);
    const len = railCurve.getLength() / deckSegs + 0.08;
    for (const side of [-1, 1]) put(lip, i * 2 + (side > 0 ? 1 : 0), tmpA.x + sx * side * 4.05, DECK_Y - 1.15, tmpA.z + sz * side * 4.05, yaw, 0.4, 1.2, len);
    if (i % 4 === 0) put(joint, i / 4, tmpA.x, DECK_Y + 0.66, tmpA.z, yaw, 1, 1, 1);
    if (i % 5 === 0 && i / 5 < mastN) {
      const k = i / 5;
      for (const side of [-1, 1]) put(ocsMast, k * 2 + (side > 0 ? 1 : 0), tmpA.x + sx * side * 3.6, DECK_Y + 0.65, tmpA.z + sz * side * 3.6, yaw, 1, 1, 1);
      put(ocsArm, k, tmpA.x, DECK_Y + 5.3, tmpA.z, yaw, 1, 1, 1);
    }
  }
  // the contact wires over both tracks
  for (const off of [-1.7, 1.7]) {
    const pts = railCurve.getSpacedPoints(60);
    const shifted: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      railCurve.getTangentAt(i / (pts.length - 1), tmpB);
      const yaw = Math.atan2(tmpB.x, tmpB.z);
      shifted.push(new THREE.Vector3(pts[i].x + Math.cos(yaw) * off, DECK_Y + 5.0, pts[i].z - Math.sin(yaw) * off));
    }
    single(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shifted), 120, 0.03, 3, false), wirePair, false);
  }
  const pierSpots: [number, number, number][] = [];
  const pierStep = railCurve.getLength() / 22;
  for (let d = pierStep / 2; d < railCurve.getLength(); d += pierStep) {
    const t = d / railCurve.getLength();
    railCurve.getPointAt(t, tmpA);
    railCurve.getTangentAt(t, tmpB);
    // piers on the kerbs only, never in a carriageway
    if (Math.abs(tmpA.z - J) < M0.crA + 1 && Math.abs(tmpA.x - X) > 8) tmpA.z = J + (M0.crA + 2.2);
    pierSpots.push([tmpA.x, tmpA.z, Math.atan2(tmpB.x, tmpB.z)]);
  }
  const pier = inst(new THREE.BoxGeometry(1.7, DECK_Y - 0.6, 1.7).translate(0, (DECK_Y - 0.6) / 2, 0), railPair, pierSpots.length, true);
  const cap = inst(new THREE.BoxGeometry(7.4, 1.1, 1.9), railPair, pierSpots.length, true);
  pierSpots.forEach(([x, z, yaw], i) => {
    put(pier, i, x, 0, z, yaw, 1, 1, 1);
    put(cap, i, x, DECK_Y - 1.1, z, yaw + Math.PI / 2, 1, 1, 1);
  });

  return {
    dispose() {
      for (const m of meshes) reg.unbind(m);
      for (const g of geos) g.dispose();
      for (const t of texes) t.dispose();
      group.removeFromParent();
    },
  };
}

/** a canvas crack / pothole / stain decal: dark in alpha (and colour) on a clear background */
function crackTexture(seed: number, kind: 'web' | 'branch' | 'pothole' | 'stain'): THREE.Texture {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const r = rng(seed * 7919);
  g.clearRect(0, 0, N, N);
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.fillStyle = 'rgba(255,255,255,1)';
  g.lineCap = 'round';
  const crack = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    let px = x;
    let py = y;
    const steps = Math.max(3, Math.floor(len / 6));
    for (let s = 0; s < steps; s++) {
      ang += (r() - 0.5) * 0.9;
      const nx = px + Math.cos(ang) * (len / steps);
      const ny = py + Math.sin(ang) * (len / steps);
      g.lineWidth = Math.max(0.6, w * (1 - s / steps));
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(nx, ny);
      g.stroke();
      if (depth > 0 && r() < 0.22) crack(nx, ny, ang + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.7), len * 0.45, w * 0.6, depth - 1);
      px = nx;
      py = ny;
    }
  };
  if (kind === 'web') {
    const cx = N / 2;
    const n = 7 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) crack(cx, cx, (i / n) * Math.PI * 2 + r() * 0.4, 70 + r() * 50, 3, 2);
    for (let ring = 1; ring <= 2; ring++) {
      g.lineWidth = 1.2;
      g.beginPath();
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const rr = ring * 26 + r() * 10;
        const x = cx + Math.cos(a) * rr;
        const y = cx + Math.sin(a) * rr;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
  } else if (kind === 'branch') {
    crack(10 + r() * 30, N / 2 + (r() - 0.5) * 60, (r() - 0.5) * 0.5, 230, 3.4, 3);
  } else if (kind === 'pothole') {
    const cx = N / 2;
    g.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const rr = 60 + r() * 34;
      const x = cx + Math.cos(a) * rr;
      const y = cx + Math.sin(a) * rr * 0.8;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    g.globalAlpha = 0.9;
    g.fill();
    g.globalAlpha = 1;
    for (let i = 0; i < 8; i++) crack(cx + (r() - 0.5) * 120, cx + (r() - 0.5) * 100, r() * Math.PI * 2, 40 + r() * 40, 1.6, 1);
  } else {
    for (let i = 0; i < 9; i++) {
      const x = N / 2 + (r() - 0.5) * 120;
      const y = N / 2 + (r() - 0.5) * 120;
      const grd = g.createRadialGradient(x, y, 0, x, y, 30 + r() * 50);
      grd.addColorStop(0, 'rgba(255,255,255,0.55)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, N, N);
    }
  }
  // the thermal shader reads alpha, the NVG material green: keep both
  const img = g.getImageData(0, 0, N, N);
  for (let k = 0; k < img.data.length; k += 4) {
    const a = img.data[k + 3];
    img.data[k] = img.data[k + 1] = img.data[k + 2] = a;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}
