import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { OpIcon, type OpIconName } from '../art/opGlyphs';
import { frameDue } from '../frameCap';
import { buildArena, navPath, pointAlong, rng, routeLength, type ArenaLayout, type Pt } from '../game/arena';
import { SEARCH_RULES } from '../game/search';
import { SIDE_OP_ARENA, isAlley, type SideOpId } from '../game/sideops';
import { createGlassMaterial, createGridPlane, createHoloPass, syncGlassFog } from '../render/holoMap';
import { gpuIdle, pinPrograms, withEverythingVisible } from '../render/warmup';
import { claimMapRenderer, mapRendererBusy, releaseMapRenderer } from './CityMap3D';

/**
 * The mission as a moving plan: the op's real map (same seed the engine will fight on) in the tacmap's
 * hologram look, with what is going to happen drawn over it: the team walking its route, the civilian in the
 * middle, infected coming out of the real entrances, the Juggernaut, the pickup. Amber = us, red = infected.
 * Drag to turn, wheel to zoom. Uses the city map's WebGL context (one map screen at a time).
 */
const AMBER = '#d4a24c';
const RED = '#e0564f';
const SOLID_H = 7;

export interface OpPin {
  key: string;
  at: 'start' | 'end' | 'hub' | 'jug' | number; // number = share of the route (0..1)
  icon: OpIconName;
  label: string;
  tone: 'amber' | 'red' | 'white';
}

/** how far along its route the team is expected to get (an alley goes on past the last find) */
export function opReach(id: SideOpId, routeLen: number) {
  return isAlley(id) ? Math.min(routeLen, id === 'home' ? SEARCH_RULES.HOME_LENGTH : SEARCH_RULES.LENGTH) : routeLen;
}

export function OpMap({ id, seed, pins, team, onFail }: { id: SideOpId; seed: number; pins: OpPin[]; team: number; onFail: () => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const lines = useRef<HTMLCanvasElement>(null);
  const pinRefs = useRef<(HTMLDivElement | null)[]>([]);
  const live = useRef({ pins, team });
  live.current = { pins, team };

  useEffect(() => {
    const view = createOpView(id, seed);
    if (!view || !mount.current || !lines.current) {
      onFail();
      return;
    }
    view.attach(mount.current, lines.current, live, pinRefs);
    return () => view.dispose();
  }, [id, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={mount} className="absolute inset-0 cursor-grab active:cursor-grabbing" role="img" aria-label="แผนที่ภารกิจ" />
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 58%, rgba(5,6,6,0.8) 100%)' }} />
      <canvas ref={lines} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden />
      {pins.map((p, i) => {
        const col = p.tone === 'amber' ? 'var(--signal-amber)' : p.tone === 'red' ? RED : '#f2f2ef';
        return (
          <div
            key={p.key}
            ref={(n) => {
              pinRefs.current[i] = n;
            }}
            className="absolute left-0 top-0 will-change-transform pointer-events-none"
            style={{ visibility: 'hidden' }}
          >
            <div className="tac-drop absolute -translate-x-1/2 -translate-y-full flex flex-col items-center" style={{ ['--i' as string]: 6 }}>
              <div className="flex items-center gap-1.5 pl-1 pr-2 py-0.5 border whitespace-nowrap text-[12px]" style={{ borderColor: col, color: '#f2f2ef', background: 'rgba(5,6,6,0.9)' }}>
                <span style={{ color: col }}>
                  <OpIcon name={p.icon} size={18} />
                </span>
                {p.label}
              </div>
              <div className="w-px h-[22px]" style={{ background: col }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Loading screen: draw one mission map once so its shaders are ready before the board first opens */
export async function warmOpMap() {
  // loading was skipped and a map is already open: leave it alone
  if (mapRendererBusy()) return;
  const view = createOpView('convoy', 1);
  try {
    await view?.warm();
  } finally {
    view?.dispose();
  }
}

type Live = RefObject<{ pins: OpPin[]; team: number }>;

function createOpView(id: SideOpId, seed: number) {
  const owner = { detach: () => stop() };
  const gl = claimMapRenderer(owner);
  if (!gl) return null;
  const renderer = gl;
  const L = buildArena(SIDE_OP_ARENA[id], seed);
  const reach = opReach(id, L.routeLen);
  const hold = L.routeLen === 0;
  const { scene, glass, grid, dispose: disposeScene } = buildScene(L);
  const holo = createHoloPass(renderer);
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 3000);
  const cvs = renderer.domElement;

  // the ways in, as the engine walks them: entrance → streets → the team's space
  const lanes = new Set<string>();
  const ways = L.spawns.map((s) => {
    const p = L.nav ? navPath(L.nav, L.walk, s, s.mouth) : [];
    const path: Pt[] = [{ x: s.x, z: s.z }, ...p, { x: s.mouth.x, z: s.mouth.z }];
    return { path, len: routeLength(path) };
  }).filter((w) => {
    // several entrances feed the same street into a hold point: one line of arrows per street
    const near = pointAlong(w.path, Math.max(0, w.len - 6));
    const key = `${Math.round(near.x)}:${Math.round(near.z)}`;
    return !lanes.has(key) && !!lanes.add(key);
  });
  const centre = hold ? L.route[0] : pointAlong(L.route, L.routeLen / 2);
  const focus: Pt[] = hold ? ways.map((w) => pointAlong(w.path, w.len * 0.35)) : [...L.route, ...ways.map((w) => pointAlong(w.path, w.len * 0.6))];

  const rig = { w: 1, h: 1, fit: 200, zoom: 1, yaw: 0, turn: 0 };
  const PITCH = (hold ? 50 : 46) * (Math.PI / 180);
  const v = new THREE.Vector3();
  const place = (dist: number, yaw: number) => {
    camera.position.set(centre.x + Math.sin(yaw) * Math.cos(PITCH) * dist, Math.sin(PITCH) * dist, centre.z + Math.cos(yaw) * Math.cos(PITCH) * dist);
    camera.lookAt(centre.x, 0, centre.z);
    camera.updateMatrixWorld();
  };
  const resize = (w: number, h: number) => {
    rig.w = Math.max(1, w);
    rig.h = Math.max(1, h);
    renderer.setSize(rig.w, rig.h, false);
    holo.resize(rig.w, rig.h);
    cvs.style.width = cvs.style.height = '100%';
    camera.aspect = rig.w / rig.h;
    camera.updateProjectionMatrix();
    // a long route runs across a wide pane and up a tall one
    rig.yaw = hold ? 0.6 : camera.aspect > 1.15 ? 1.02 : 0.35;
    let lo = 20;
    let hi = 1200;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      place(mid, rig.yaw);
      const inside = focus.every((p) => {
        v.set(p.x, 0, p.z).project(camera);
        return v.z < 1 && Math.abs(v.x) < 0.84 && v.y > -0.8 && v.y < 0.66;
      });
      if (inside) hi = mid;
      else lo = mid;
    }
    rig.fit = hi;
  };

  let host: HTMLDivElement | null = null;
  let over: HTMLCanvasElement | null = null;
  let live: Live | null = null;
  let pinEls: RefObject<(HTMLDivElement | null)[]> | null = null;
  let raf = 0;
  let disposed = false;
  let t0 = performance.now();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const onSize = () => host && resize(host.clientWidth, host.clientHeight);
  const ro = new ResizeObserver(onSize);

  const drag = { on: false, x: 0 };
  const onDown = (e: PointerEvent) => {
    drag.on = true;
    drag.x = e.clientX;
    cvs.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag.on) return;
    rig.turn -= (e.clientX - drag.x) * 0.006;
    drag.x = e.clientX;
  };
  const onUp = () => (drag.on = false);
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    rig.zoom = THREE.MathUtils.clamp(rig.zoom * Math.exp(e.deltaY * 0.0012), 0.45, 1.3);
  };

  const toScreen = (p: Pt, y = 0): [number, number] | null => {
    v.set(p.x, y, p.z).project(camera);
    return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * rig.w, (-v.y * 0.5 + 0.5) * rig.h];
  };

  const drawSymbols = (t: number) => {
    const g = over?.getContext('2d');
    if (!g || !over || !live) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(rig.w * dpr);
    const H = Math.round(rig.h * dpr);
    if (over.width !== W || over.height !== H) {
      over.width = W;
      over.height = H;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, rig.w, rig.h);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const line = (pts: Pt[], color: string, width: number, dash: number[] = [], offset = 0) => {
      g.beginPath();
      let pen = false;
      for (const p of pts) {
        const s = toScreen(p);
        if (!s) {
          pen = false;
          continue;
        }
        if (pen) g.lineTo(s[0], s[1]);
        else g.moveTo(s[0], s[1]);
        pen = true;
      }
      g.setLineDash(dash);
      g.lineDashOffset = offset;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
      g.setLineDash([]);
    };
    const ring = (c: Pt, r: number, color: string, width: number, dash: number[] = []) =>
      line(Array.from({ length: 49 }, (_, k) => ({ x: c.x + Math.cos((k / 48) * Math.PI * 2) * r, z: c.z + Math.sin((k / 48) * Math.PI * 2) * r })), color, width, dash);
    const span = (pts: Pt[], a: number, b: number) => {
      const n = Math.max(2, Math.ceil((b - a) / 3));
      return Array.from({ length: n + 1 }, (_, k) => pointAlong(pts, a + ((b - a) * k) / n));
    };
    /** arrowhead lying on the ground, pointing along a→b */
    const arrow = (a: Pt, b: Pt, size: number, color: string) => {
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      const pts = [
        { x: a.x + dx * size, z: a.z + dz * size },
        { x: a.x - dx * size * 0.7 - dz * size * 0.75, z: a.z - dz * size * 0.7 + dx * size * 0.75 },
        { x: a.x - dx * size * 0.2, z: a.z - dz * size * 0.2 },
        { x: a.x - dx * size * 0.7 + dz * size * 0.75, z: a.z - dz * size * 0.7 - dx * size * 0.75 },
      ].map((p) => toScreen(p));
      if (pts.some((p) => !p)) return;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p![0], p![1]) : g.moveTo(p![0], p![1])));
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };

    // infected: every real way in, with contacts moving down it
    ways.forEach((w, i) => {
      const from = Math.max(0, w.len - 46);
      line(span(w.path, from, w.len), 'rgba(224,86,79,0.35)', 1.5, [3, 6], -t * 14);
      for (let k = 0; k < 3; k++) {
        const u = reduce ? 0.3 + k * 0.3 : (t * 0.16 + k / 3 + i * 0.137) % 1;
        const s = from + (w.len - from) * u;
        g.globalAlpha = Math.min(1, u * 5, (1 - u) * 5);
        arrow(pointAlong(w.path, s), pointAlong(w.path, Math.min(w.len, s + 1) + 0.01), 2.1, RED);
      }
      g.globalAlpha = 1;
    });

    // us
    let teamAt = L.route[0];
    let ahead: Pt = { x: teamAt.x, z: teamAt.z - 1 };
    if (!hold) {
      if (reach < L.routeLen - 1) line(span(L.route, reach, L.routeLen), 'rgba(212,162,76,0.28)', 1.5, [2, 7]);
      line(span(L.route, 0, reach), 'rgba(212,162,76,0.25)', 9);
      line(span(L.route, 0, reach), AMBER, 2.4, [12, 8], -t * 26);
      const loop = 13;
      const u = reduce ? 0.35 : Math.min(1, ((t % loop) / loop) * 1.12);
      teamAt = pointAlong(L.route, reach * u);
      ahead = pointAlong(L.route, Math.min(L.routeLen, reach * u + 1.5));
      const end = pointAlong(L.route, reach);
      ring(end, 5, AMBER, 2);
      ring(end, 5 + ((t * 5) % 7), `rgba(212,162,76,${(0.5 * (1 - ((t * 5) % 7) / 7)).toFixed(3)})`, 1.4);
    } else {
      ring(teamAt, 9, 'rgba(212,162,76,0.9)', 2, [10, 7]);
      ring(teamAt, 22, 'rgba(255,255,255,0.22)', 1);
      ring(teamAt, 3 + ((t * 5) % 9), `rgba(212,162,76,${(0.5 * (1 - ((t * 5) % 9) / 9)).toFixed(3)})`, 1.4);
    }
    // team tokens, one per picked soldier, round the civilian on an escort
    const n = live.current.team;
    const civ = id === 'convoy';
    const ang0 = Math.atan2(ahead.x - teamAt.x, -(ahead.z - teamAt.z));
    for (let k = 0; k < n; k++) {
      const a = ang0 + (k / Math.max(1, n)) * Math.PI * 2;
      const r = n === 1 && !civ ? 0 : 3.4;
      const s = toScreen({ x: teamAt.x + Math.sin(a) * r, z: teamAt.z - Math.cos(a) * r });
      if (!s) continue;
      g.beginPath();
      g.arc(s[0], s[1], 5, 0, Math.PI * 2);
      g.fillStyle = AMBER;
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#0a0a08';
      g.stroke();
    }
    if (civ) {
      const s = toScreen(teamAt);
      if (s) {
        g.beginPath();
        g.moveTo(s[0], s[1] - 7);
        g.lineTo(s[0] + 6, s[1]);
        g.lineTo(s[0], s[1] + 7);
        g.lineTo(s[0] - 6, s[1]);
        g.closePath();
        g.fillStyle = '#fff';
        g.fill();
      }
    }

    // the Juggernaut can come from any entrance on the hold maps: it takes another one each time round
    const JT = 7;
    const w = ways[Math.floor(t / JT) % ways.length];
    const ju = reduce ? 0.6 : (t % JT) / JT;
    const jugAt = pointAlong(w.path, Math.max(0, w.len - 46) + Math.min(46, w.len) * ju);
    if (live.current.pins.some((p) => p.at === 'jug')) ring(jugAt, 3.6, RED, 2.5);

    live.current.pins.forEach((p, i) => {
      const el = pinEls?.current[i];
      if (!el) return;
      const at = p.at === 'start' || p.at === 'hub' ? L.route[0] : p.at === 'end' ? pointAlong(L.route, reach) : p.at === 'jug' ? jugAt : pointAlong(L.route, p.at * reach);
      const s = toScreen(at, 1);
      el.style.visibility = s ? 'visible' : 'hidden';
      if (s) el.style.transform = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px)`;
    });
  };

  const draw = () => {
    const t = (performance.now() - t0) / 1000;
    const dist = rig.fit * rig.zoom;
    place(dist, rig.yaw + rig.turn + (reduce ? 0 : Math.sin(t * 0.16) * 0.09));
    const fog = scene.fog as THREE.Fog;
    fog.near = dist * 0.95;
    fog.far = dist * 2.1;
    syncGlassFog([glass, grid], fog, t);
    holo.setFocus(0.5);
    holo.render(scene, camera, t);
    drawSymbols(t);
  };
  const frame = (ts: number) => {
    raf = requestAnimationFrame(frame);
    if (frameDue(ts)) draw();
  };
  /** let go of the shared canvas (also when another map screen takes it) */
  function stop() {
    if (!host) return;
    cancelAnimationFrame(raf);
    ro.disconnect();
    cvs.removeEventListener('pointerdown', onDown);
    cvs.removeEventListener('pointermove', onMove);
    cvs.removeEventListener('pointerup', onUp);
    cvs.removeEventListener('pointercancel', onUp);
    cvs.removeEventListener('wheel', onWheel);
    cvs.remove();
    host = null;
  }

  return {
    attach(el: HTMLDivElement, canvas: HTMLCanvasElement, l: Live, p: RefObject<(HTMLDivElement | null)[]>) {
      host = el;
      over = canvas;
      live = l;
      pinEls = p;
      el.appendChild(cvs);
      t0 = performance.now();
      onSize();
      ro.observe(el);
      cvs.addEventListener('pointerdown', onDown);
      cvs.addEventListener('pointermove', onMove);
      cvs.addEventListener('pointerup', onUp);
      cvs.addEventListener('pointercancel', onUp);
      cvs.addEventListener('wheel', onWheel, { passive: false });
      draw();
      raf = requestAnimationFrame(frame);
    },
    async warm() {
      resize(window.innerWidth, window.innerHeight);
      await withEverythingVisible(scene, draw);
      pinPrograms(renderer);
      await gpuIdle(renderer);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      releaseMapRenderer(owner);
      holo.dispose();
      disposeScene();
    },
  };
}

// ------------------------------------------------------------------------------------------------ scene
function buildScene(L: ArenaLayout) {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#030303', 100, 400);
  scene.add(new THREE.AmbientLight('#ffffff', 0.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.1);
  sun.position.set(-0.55, 1, 0.35);
  scene.add(sun);

  // extent of the built-up part; the plain city filler starts outside it
  const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  const grow = (x0: number, x1: number, z0: number, z1: number) => {
    box.x0 = Math.min(box.x0, x0);
    box.x1 = Math.max(box.x1, x1);
    box.z0 = Math.min(box.z0, z0);
    box.z1 = Math.max(box.z1, z1);
  };
  for (const b of L.blocks) grow(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  for (const w of L.walk) grow(w.x0, w.x1, w.z0, w.z1);
  const cx = (box.x0 + box.x1) / 2;
  const cz = (box.z0 + box.z1) / 2;

  // ground: near black, the ground you can walk a step lighter with a thin bright edge
  const w = box.x1 - box.x0;
  const d = box.z1 - box.z0;
  const K = Math.min(12, 2048 / Math.max(w, d));
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * K);
  c.height = Math.ceil(d * K);
  const g = c.getContext('2d')!;
  g.fillStyle = '#070808';
  g.fillRect(0, 0, c.width, c.height);
  const rect = (r: { x0: number; x1: number; z0: number; z1: number }) => [(r.x0 - box.x0) * K, (r.z0 - box.z0) * K, (r.x1 - r.x0) * K, (r.z1 - r.z0) * K] as const;
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 3;
  for (const r of L.walk) g.strokeRect(...rect(r));
  g.fillStyle = '#1b1e20';
  for (const r of L.walk) g.fillRect(...rect(r));
  for (const s of L.strips) {
    g.fillStyle = s.kind === 'stripe' ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.06)';
    g.fillRect(...rect(s));
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(w, d)), track(new THREE.MeshBasicMaterial({ map: tex })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  scene.add(ground);
  const grid = createGridPlane(1600, 24, track);
  grid.position.set(cx, 0.1, cz);
  scene.add(grid);

  // boxes: tall buildings glass, low ones and street clutter solid
  const cube = track(new THREE.BoxGeometry(1, 1, 1));
  cube.translate(0, 0.5, 0);
  const pos = cube.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) cols.fill(pos.getY(i) > 0.5 ? 1 : 0.2, i * 3, i * 3 + 3);
  cube.setAttribute('color', new THREE.BufferAttribute(cols, 3));

  type B = { x: number; z: number; w: number; d: number; h: number; y: number; rot: number; tint: number };
  const solids: B[] = [];
  const towers: B[] = [];
  for (const b of L.blocks) {
    if (b.kind === 'pad' || b.kind === 'cone' || b.kind === 'bollard' || b.kind === 'ac' || b.kind === 'stairs') continue;
    const building = b.kind === 'bldg' || b.kind === 'wall' || b.kind === 'shed';
    const item: B = { x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, y: b.y ?? 0, rot: b.rot ?? 0, tint: building ? 0.5 : b.kind === 'container' ? 0.62 : 0.85 };
    if (b.kind === 'bldg' && b.h >= SOLID_H) towers.push({ ...item, tint: 0.62 });
    else solids.push(item);
  }
  const R = rng(L.seed ^ 0x2f6b);
  const CELL = 17;
  for (let x = cx - 260; x < cx + 260; x += CELL)
    for (let z = cz - 260; z < cz + 260; z += CELL) {
      const h = R.chance(0.12) ? R.range(18, 34) : R.range(4, 12);
      const fw = R.range(9, 14);
      const fd = R.range(9, 14);
      if (R.chance(0.14)) continue;
      if (x + CELL / 2 > box.x0 - 4 && x - CELL / 2 < box.x1 + 4 && z + CELL / 2 > box.z0 - 4 && z - CELL / 2 < box.z1 + 4) continue;
      const item: B = { x, z, w: fw, d: fd, h, y: 0, rot: 0, tint: 0.2 };
      if (h >= 18) towers.push(item);
      else solids.push(item);
    }

  const glass = track(createGlassMaterial());
  const solidMat = track(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const mesh = (list: B[], mat: THREE.Material) => {
    const m = track(new THREE.InstancedMesh(cube, mat, Math.max(1, list.length)));
    m.count = list.length;
    list.forEach((b, i) => {
      q.setFromAxisAngle(up, b.rot);
      m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
      m.setMatrixAt(i, m4);
      m.setColorAt(i, col.setScalar(b.tint));
    });
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  mesh(solids, solidMat);
  mesh(towers, glass).renderOrder = 3;

  return { scene, glass, grid: grid.material as THREE.ShaderMaterial, dispose: () => disposables.forEach((o) => o.dispose()) };
}
