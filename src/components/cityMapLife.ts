import * as THREE from 'three';
import type { City } from '../game/campaign';
import { GH, GW, MAP_H, MAP_W, type CityPlan } from '../game/citymap';

/**
 * Ambient life on the campaign tacmap (CityMap3D): what makes the city read as a live operation instead of a
 * static plan.
 *  - Convoys: friendly patrols drive the arterials between districts we hold (cyan, with fading trails);
 *    infected packs roam the arterials between hostile districts (red).
 *  - Overwatch drone: orbits the selected district, trail behind it.
 *  - Heat signatures: infected wander inside hostile / fogged districts (random walk kept inside the district).
 *  - Hazards: fire districts burn (flicker + rising smoke); flood districts ripple.
 *  - FOB lights: window lights twinkle on rooftops in districts we hold; sonar rings pulse from the LZ.
 *  - LOD: small details (heat dots, windows, smoke) fade in as the camera zooms in, so the far view stays clean.
 * Everything is a handful of Points / LineSegments buffers updated in place: no per-frame allocation.
 */
export type Side = 'friend' | 'contested' | 'enemy' | 'fog';

const CELL_W = MAP_W / GW;
const CELL_H = MAP_H / GH;
const TRAIL = 18; // samples per trail
const MAX_MOVERS = 64;
const FRIEND_RGB = new THREE.Color('#8fd2ff');
const HOSTILE_RGB = new THREE.Color('#ff5a48');
const DRONE_RGB = new THREE.Color('#ffd27a');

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

/** soft round sprite for point particles */
function dotTexture(soft: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(soft, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Path {
  pts: [number, number][];
  cum: number[];
  len: number;
}
const mkPath = (pts: [number, number][]): Path => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] || 1 };
};
const along = (p: Path, d: number, out: THREE.Vector3, y: number) => {
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i] < d) i++;
  const a = p.pts[i - 1];
  const b = p.pts[i];
  const seg = p.cum[i] - p.cum[i - 1] || 1;
  const k = Math.min(1, Math.max(0, (d - p.cum[i - 1]) / seg));
  out.set(a[0] + (b[0] - a[0]) * k - MAP_W / 2, y, a[1] + (b[1] - a[1]) * k - MAP_H / 2);
};

interface Mover {
  path: Path | null;
  d: number;
  speed: number;
  dir: 1 | -1;
  y: number;
  color: THREE.Color;
  trail: Float32Array; // TRAIL × xyz ring buffer
  head: number;
  filled: number;
  /** orbit drone: centre + radius instead of a path */
  orbit?: { x: number; z: number; r: number; w: number };
}

export function createCityLife(scene: THREE.Scene, plan: CityPlan, city: City, track: <T extends { dispose: () => void }>(o: T) => T) {
  const R = rng(city.seed ^ 0x51f3);
  const softDot = track(dotTexture(0.35));
  const puff = track(dotTexture(0.12));
  const zoneCount = plan.seeds.length;

  // cells per district (for heat dots / hazard spots), and a lookup to keep walkers inside their district
  const cells: number[][] = Array.from({ length: zoneCount }, () => []);
  for (let c = 0; c < plan.owner.length; c++) {
    const z = plan.owner[c];
    if (z >= 0 && !plan.water[c]) cells[z].push(c);
  }
  const ownerAt = (x: number, y: number) => {
    const i = Math.floor(x / CELL_W);
    const j = Math.floor(y / CELL_H);
    if (i < 0 || j < 0 || i >= GW || j >= GH) return -1;
    return plan.owner[j * GW + i];
  };
  const randomIn = (z: number): [number, number] => {
    const list = cells[z];
    if (!list.length) return plan.seeds[z];
    const c = list[Math.floor(R() * list.length)];
    return [((c % GW) + R()) * CELL_W, (Math.floor(c / GW) + R()) * CELL_H];
  };

  // ---------------------------------------------------------------- convoys + drone (heads + trails)
  const movers: Mover[] = [];
  const headGeo = track(new THREE.BufferGeometry());
  const headPos = new Float32Array(MAX_MOVERS * 3);
  const headCol = new Float32Array(MAX_MOVERS * 3);
  headGeo.setAttribute('position', new THREE.BufferAttribute(headPos, 3));
  headGeo.setAttribute('color', new THREE.BufferAttribute(headCol, 3));
  const headMat = track(
    new THREE.PointsMaterial({ size: 9, map: softDot, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true })
  );
  const heads = new THREE.Points(headGeo, headMat);
  heads.frustumCulled = false;
  scene.add(heads);

  const trailGeo = track(new THREE.BufferGeometry());
  const trailPos = new Float32Array(MAX_MOVERS * (TRAIL - 1) * 2 * 3);
  const trailCol = new Float32Array(trailPos.length);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trailMat = track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const trails = new THREE.LineSegments(trailGeo, trailMat);
  trails.frustumCulled = false;
  scene.add(trails);

  const newMover = (m: Omit<Mover, 'trail' | 'head' | 'filled'>): Mover => ({ ...m, trail: new Float32Array(TRAIL * 3), head: 0, filled: 0 });

  // ---------------------------------------------------------------- heat signatures
  const MAX_HEAT = 420;
  const heatPos = new Float32Array(MAX_HEAT * 3);
  const heatCol = new Float32Array(MAX_HEAT * 3);
  const heatVel = new Float32Array(MAX_HEAT * 2);
  const heatZone = new Int16Array(MAX_HEAT);
  let heatN = 0;
  const heatGeo = track(new THREE.BufferGeometry());
  heatGeo.setAttribute('position', new THREE.BufferAttribute(heatPos, 3));
  heatGeo.setAttribute('color', new THREE.BufferAttribute(heatCol, 3));
  const heatMat = track(
    new THREE.PointsMaterial({ size: 6, map: softDot, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const heat = new THREE.Points(heatGeo, heatMat);
  heat.frustumCulled = false;
  scene.add(heat);

  // ---------------------------------------------------------------- hazards: fire flicker + smoke, flood ripples
  const MAX_SMOKE = 220;
  const smokePos = new Float32Array(MAX_SMOKE * 3);
  const smokeLife = new Float32Array(MAX_SMOKE);
  const smokeSrc = new Float32Array(MAX_SMOKE * 2);
  let smokeN = 0;
  const smokeGeo = track(new THREE.BufferGeometry());
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = track(new THREE.PointsMaterial({ size: 110, map: puff, color: '#6b6563', transparent: true, opacity: 0.32, depthWrite: false }));
  const smoke = new THREE.Points(smokeGeo, smokeMat);
  smoke.frustumCulled = false;
  scene.add(smoke);

  const firePos = new Float32Array(24 * 3);
  let fireN = 0;
  const fireGeo = track(new THREE.BufferGeometry());
  fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
  const fireMat = track(
    new THREE.PointsMaterial({ size: 26, map: softDot, color: '#ff7a2f', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const fire = new THREE.Points(fireGeo, fireMat);
  fire.frustumCulled = false;
  scene.add(fire);

  const rippleGeo = track(new THREE.RingGeometry(0.9, 1, 40));
  const ripples: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  const clearRipples = () => {
    for (const r of ripples) {
      scene.remove(r.mesh);
      r.mat.dispose();
    }
    ripples.length = 0;
  };

  // ---------------------------------------------------------------- FOB lights: rooftop windows in held districts
  const winPos = [new Float32Array(600 * 3), new Float32Array(600 * 3)];
  const winN = [0, 0];
  const winGeo = winPos.map((p) => {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  });
  const winMat = [0, 1].map(() =>
    track(new THREE.PointsMaterial({ size: 7, map: softDot, color: '#ffe2a8', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }))
  );
  const wins = winGeo.map((g, i) => {
    const p = new THREE.Points(g, winMat[i]);
    p.frustumCulled = false;
    scene.add(p);
    return p;
  });

  // sonar rings from the LZ
  const [lx, ly] = plan.seeds[city.lzId];
  const sonar = [0, 1, 2].map(() => {
    const mat = track(new THREE.MeshBasicMaterial({ color: '#8fd2ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const m = new THREE.Mesh(rippleGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(lx - MAP_W / 2, 1.2, ly - MAP_H / 2);
    scene.add(m);
    return { m, mat };
  });

  // ---------------------------------------------------------------- rebuild on campaign change
  let sides: Side[] = [];
  let drone: Mover | null = null;

  const setSides = (s: Side[], sel: number | null) => {
    sides = s;
    const held = (z: number) => s[z] === 'friend';
    const hostile = (z: number) => s[z] === 'enemy' || s[z] === 'fog';

    // convoys
    movers.length = 0;
    for (const [key, pts] of plan.arterials) {
      if (movers.length >= MAX_MOVERS - 2 || pts.length < 2) continue;
      const [a, b] = key.split('-').map(Number);
      const friendly = held(a) || held(b); // patrols run every road out of ground we hold
      const enemy = hostile(a) && hostile(b);
      if (!friendly && !(enemy && R() < 0.55)) continue;
      const path = mkPath(pts);
      movers.push(
        newMover({ path, d: R() * path.len, speed: friendly ? 26 + R() * 14 : 14 + R() * 8, dir: R() < 0.5 ? 1 : -1, y: 3, color: friendly ? FRIEND_RGB : HOSTILE_RGB })
      );
    }
    // overwatch drone on the selected district
    drone = null;
    if (sel !== null) {
      const [sx, sy] = plan.seeds[sel];
      drone = newMover({ path: null, d: 0, speed: 0, dir: 1, y: 70, color: DRONE_RGB, orbit: { x: sx - MAP_W / 2, z: sy - MAP_H / 2, r: 95, w: 0.55 } });
      movers.push(drone);
    }

    // heat signatures
    heatN = 0;
    for (let z = 0; z < zoneCount && heatN < MAX_HEAT; z++) {
      if (held(z)) continue;
      const tier = city.zones[z]?.tier ?? 1;
      const n = Math.min(MAX_HEAT - heatN, z === city.hiveId ? 70 : s[z] === 'contested' ? 26 : 12 + tier * 5);
      const dim = s[z] === 'fog' ? 0.45 : 1;
      for (let k = 0; k < n; k++) {
        const [x, y] = randomIn(z);
        const i = heatN++;
        heatPos[i * 3] = x - MAP_W / 2;
        heatPos[i * 3 + 1] = 2;
        heatPos[i * 3 + 2] = y - MAP_H / 2;
        const a = R() * Math.PI * 2;
        heatVel[i * 2] = Math.cos(a);
        heatVel[i * 2 + 1] = Math.sin(a);
        heatZone[i] = z;
        const warm = 0.7 + R() * 0.3;
        heatCol[i * 3] = 1 * warm * dim;
        heatCol[i * 3 + 1] = (0.2 + R() * 0.2) * warm * dim;
        heatCol[i * 3 + 2] = 0.12 * warm * dim;
      }
    }
    heatGeo.setDrawRange(0, heatN);
    (heatGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

    // hazards (only where we don't hold the district yet)
    smokeN = 0;
    fireN = 0;
    clearRipples();
    for (let z = 0; z < zoneCount; z++) {
      const hz = city.zones[z]?.hazard;
      if (!hz || held(z)) continue;
      if (hz === 'fire') {
        for (let p = 0; p < 3 && fireN < 24; p++) {
          const [x, y] = randomIn(z);
          firePos[fireN * 3] = x - MAP_W / 2;
          firePos[fireN * 3 + 1] = 16;
          firePos[fireN * 3 + 2] = y - MAP_H / 2;
          for (let k = 0; k < 22 && smokeN < MAX_SMOKE; k++) {
            smokeSrc[smokeN * 2] = x - MAP_W / 2;
            smokeSrc[smokeN * 2 + 1] = y - MAP_H / 2;
            smokeLife[smokeN] = R();
            smokeN++;
          }
          fireN++;
        }
      } else if (hz === 'flood') {
        for (let p = 0; p < 3; p++) {
          const [x, y] = randomIn(z);
          const mat = new THREE.MeshBasicMaterial({ color: '#5fc8ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
          const mesh = new THREE.Mesh(rippleGeo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(x - MAP_W / 2, 1, y - MAP_H / 2);
          scene.add(mesh);
          ripples.push({ mesh, mat, phase: R() });
        }
      }
    }
    fireGeo.setDrawRange(0, fireN);
    (fireGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    smokeGeo.setDrawRange(0, smokeN);

    // windows on rooftops we hold
    winN[0] = winN[1] = 0;
    for (const b of plan.buildings) {
      if (!held(b.zone)) continue;
      const lights = b.h > 40 ? 3 : b.h > 14 ? 2 : 1;
      for (let k = 0; k < lights; k++) {
        const g = R() < 0.5 ? 0 : 1;
        if (winN[g] >= 600) continue;
        const i = winN[g]++;
        const ox = (R() - 0.5) * b.w * 0.7;
        const oz = (R() - 0.5) * b.d * 0.7;
        const c = Math.cos(-b.rot);
        const sn = Math.sin(-b.rot);
        winPos[g][i * 3] = b.x - MAP_W / 2 + ox * c - oz * sn;
        winPos[g][i * 3 + 1] = b.h + 0.8;
        winPos[g][i * 3 + 2] = b.y - MAP_H / 2 + ox * sn + oz * c;
      }
    }
    winGeo.forEach((g, i) => {
      g.setDrawRange(0, winN[i]);
      (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    });
  };

  // ---------------------------------------------------------------- per frame
  const v = new THREE.Vector3();
  /** detail: 0 = zoomed all the way out, 1 = closest zoom */
  const update = (t: number, dt: number, detail: number, animate: boolean) => {
    const dts = animate ? Math.min(dt, 0.05) : 0;

    // movers
    let hp = 0;
    let tp = 0;
    for (const m of movers) {
      if (m.orbit) {
        const a = t * m.orbit.w;
        v.set(m.orbit.x + Math.cos(a) * m.orbit.r, m.y, m.orbit.z + Math.sin(a) * m.orbit.r);
      } else if (m.path) {
        m.d += m.speed * m.dir * dts;
        if (m.d > m.path.len) (m.d = m.path.len), (m.dir = -1);
        if (m.d < 0) (m.d = 0), (m.dir = 1);
        along(m.path, m.d, v, m.y);
      }
      // trail sample (every frame; the buffer length sets the trail length)
      m.trail[m.head * 3] = v.x;
      m.trail[m.head * 3 + 1] = v.y;
      m.trail[m.head * 3 + 2] = v.z;
      m.head = (m.head + 1) % TRAIL;
      m.filled = Math.min(TRAIL, m.filled + (dts > 0 || m.filled === 0 ? 1 : 0));
      headPos[hp * 3] = v.x;
      headPos[hp * 3 + 1] = v.y;
      headPos[hp * 3 + 2] = v.z;
      headCol[hp * 3] = m.color.r;
      headCol[hp * 3 + 1] = m.color.g;
      headCol[hp * 3 + 2] = m.color.b;
      hp++;
      for (let k = 0; k < m.filled - 1; k++) {
        const i0 = (m.head - 1 - k + TRAIL * 2) % TRAIL;
        const i1 = (m.head - 2 - k + TRAIL * 2) % TRAIL;
        const f0 = 1 - k / (TRAIL - 1);
        const f1 = 1 - (k + 1) / (TRAIL - 1);
        for (let c = 0; c < 3; c++) {
          trailPos[tp * 3 + c] = m.trail[i0 * 3 + c];
          trailPos[(tp + 1) * 3 + c] = m.trail[i1 * 3 + c];
        }
        trailCol[tp * 3] = m.color.r * f0;
        trailCol[tp * 3 + 1] = m.color.g * f0;
        trailCol[tp * 3 + 2] = m.color.b * f0;
        trailCol[(tp + 1) * 3] = m.color.r * f1;
        trailCol[(tp + 1) * 3 + 1] = m.color.g * f1;
        trailCol[(tp + 1) * 3 + 2] = m.color.b * f1;
        tp += 2;
      }
    }
    headGeo.setDrawRange(0, hp);
    trailGeo.setDrawRange(0, tp);
    (headGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (headGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    (trailGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (trailGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    headMat.size = 24 + detail * 12;

    // heat: slow random walk, bounce off the district edge
    if (dts > 0) {
      for (let i = 0; i < heatN; i++) {
        let vx = heatVel[i * 2];
        let vz = heatVel[i * 2 + 1];
        const a = (Math.random() - 0.5) * 0.6;
        const c = Math.cos(a);
        const s = Math.sin(a);
        [vx, vz] = [vx * c - vz * s, vx * s + vz * c];
        const sp = sides[heatZone[i]] === 'contested' ? 16 : 7;
        const nx = heatPos[i * 3] + vx * sp * dts;
        const nz = heatPos[i * 3 + 2] + vz * sp * dts;
        if (ownerAt(nx + MAP_W / 2, nz + MAP_H / 2) === heatZone[i]) {
          heatPos[i * 3] = nx;
          heatPos[i * 3 + 2] = nz;
        } else {
          vx = -vx;
          vz = -vz;
        }
        heatVel[i * 2] = vx;
        heatVel[i * 2 + 1] = vz;
      }
      (heatGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    // LOD: at far zoom heat reads as a faint haze, up close as individual signatures
    heatMat.size = 14 + detail * 10;
    heatMat.opacity = 0.6 + detail * 0.4;

    // fire + smoke
    fireMat.opacity = 0.55 + 0.25 * Math.sin(t * 13.1) * Math.sin(t * 7.3);
    fireMat.size = 64 + 14 * Math.sin(t * 9.7);
    if (smokeN) {
      for (let i = 0; i < smokeN; i++) {
        smokeLife[i] += dts * 0.12;
        if (smokeLife[i] > 1) smokeLife[i] -= 1;
        const L = smokeLife[i];
        const drift = L * 60;
        smokePos[i * 3] = smokeSrc[i * 2] + drift * 0.8 + Math.sin(i * 12.9 + t * 0.4) * 8 * L;
        smokePos[i * 3 + 1] = 8 + L * 150;
        smokePos[i * 3 + 2] = smokeSrc[i * 2 + 1] - drift * 0.3 + Math.cos(i * 7.7) * 8 * L;
      }
      (smokeGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    smokeMat.opacity = 0.22 + detail * 0.16;

    // flood ripples + LZ sonar
    for (const r of ripples) {
      const p = (t * 0.35 + r.phase) % 1;
      r.mesh.scale.setScalar(8 + p * 46);
      r.mat.opacity = (1 - p) * 0.55;
    }
    sonar.forEach((s, i) => {
      const p = (t * 0.22 + i / 3) % 1;
      s.m.scale.setScalar(30 + p * 260);
      s.mat.opacity = (1 - p) * (1 - p) * 0.35;
    });

    // windows twinkle in two groups; hidden at far zoom
    const winVis = Math.min(1, 0.35 + detail);
    winMat[0].opacity = winVis * (0.55 + 0.35 * Math.sin(t * 1.7));
    winMat[1].opacity = winVis * (0.55 + 0.35 * Math.sin(t * 1.3 + 2));
    wins.forEach((w) => (w.visible = winVis > 0.02));
  };

  const dispose = () => {
    clearRipples();
    for (const o of [heads, trails, heat, smoke, fire, ...wins, ...sonar.map((s) => s.m)]) scene.remove(o);
  };

  return { setSides, update, dispose };
}
