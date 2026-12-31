import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { OpticMode } from '../config/balance';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { HAZARDS, generateCity, gunLeft, zoneBlock, type CampaignState, type City } from '../game/campaign';
import { GH, GW, MAP_H, MAP_W, buildCityPlan, type CityPlan } from '../game/citymap';
import { createOutskirts } from './cityMapOutskirts';
import { createPsxDitherPass } from '../render/psxDither';
import { GLASS_MIN_H, createGlassMaterial, createGridPlane, createHoloPass, syncGlassFog } from '../render/holoMap';
import { gpuIdle, nextPaint, pinPrograms, withEverythingVisible } from '../render/warmup';
import { IS_TOUCH } from '../game/device';
import { createCityLife, type Side } from './cityMapLife';
import { frameDue } from '../frameCap';

/**
 * The campaign tacmap as a real city: a tilted 3D plan generated from the campaign seed (src/game/citymap.ts).
 * Ground texture = streets, blocks, river, parks; overlay texture = district control, borders, front line and
 * the attack route; extruded buildings tinted by who holds the district; HTML pins float above each district.
 * Drag to pan, wheel / pinch to zoom, click a district or its pin to select it.
 * Look (Tawan, 2026-12-22): monochrome hologram, glass towers, thin white lines, labels on the ground,
 * tilt-shift focus + grain (src/render/holoMap.ts). ?psx=1 restores the older PSX dither look.
 */
const FRIEND = '#f2f2ef';
const HOSTILE = '#c4554f';
const ROUTE = '#ffffff';
const TEX_W = 2048;
const TEX_H = Math.round((TEX_W * MAP_H) / MAP_W);
const K = TEX_W / MAP_W;
const PITCH = (54 * Math.PI) / 180;


export function CityMap3D({
  city,
  camp,
  sel,
  optic = 'whot',
  preview = false,
  onSelect,
  onFail,
}: {
  city: City;
  camp: CampaignState;
  sel: number | null;
  optic?: OpticMode;
  /** menu backdrop: no pins or input, and `camp` may be any slot's campaign, not only the live one */
  preview?: boolean;
  onSelect: (id: number) => void;
  onFail: () => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const pinRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stemRefs = useRef<(SVGLineElement | null)[]>([]);
  const live = useRef({ sel, optic, onSelect });
  live.current = { sel, optic, onSelect };
  const api = useRef<{ paint: (sides: Side[], sel: number | null) => void; setOptic: (m: OpticMode) => void } | null>(null);

  const sides: Side[] = city.zones.map((z) => {
    const s = camp.zones[z.id].status;
    if (s === 'contested') return 'contested';
    if (s === 'player') return 'friend';
    if (preview) return z.neighbors.some((n) => camp.zones[n].status !== 'enemy') ? 'enemy' : 'fog';
    return zoneBlock(z.id) ? 'fog' : 'enemy';
  });
  const sig = sides.join(',') + '|' + sel;

  // ------------------------------------------------------------------ scene (kept per city, see mapView)
  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const view = mapView(city);
    if (!view) {
      onFail();
      return;
    }
    view.attach({ el, live, pins: pinRefs, stems: stemRefs });
    api.current = view;
    return () => {
      view.detach(el);
      api.current = null;
    };
  }, [city.seed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.current?.paint(sides, sel);
  }, [sig, city.seed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.current?.setOptic(optic);
  }, [optic, city.seed]);

  return (
    <div className={`absolute inset-0 ${preview ? 'pointer-events-none' : ''}`}>
      <div ref={mount} className="absolute inset-0" role="img" aria-label="แผนที่เมือง" />
      {/* soft vignette so the HUD corners stay readable */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(5,6,6,0.85) 100%)' }} />
      {/* faint tactical-display scanlines */}
      <div
        className="absolute inset-0 pointer-events-none mix-blend-overlay"
        style={{ opacity: 0.22, background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.07) 0px, rgba(255,255,255,0.07) 1px, transparent 1px, transparent 3px)' }}
      />
      <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        {!preview && city.zones.map((z) => (
          <line
            key={z.id}
            ref={(n) => {
              stemRefs.current[z.id] = n;
            }}
            stroke={sides[z.id] === 'friend' ? FRIEND : sides[z.id] === 'fog' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.5)'}
            strokeOpacity={sel === z.id ? 0.95 : 0.6}
            strokeWidth={sel === z.id ? 1.5 : 1}
          />
        ))}
      </svg>
      {!preview && city.zones.map((z) => (
        <Pin
          key={z.id}
          ref={(n) => {
            pinRefs.current[z.id] = n;
          }}
          name={z.name}
          side={sides[z.id]}
          lz={z.id === city.lzId}
          hive={z.id === city.hiveId}
          tier={z.tier}
          note={sides[z.id] === 'contested' ? `ถูกตีกลับ · เหลือ ${camp.zones[z.id].deadline} ตา` : z.hazard && sides[z.id] !== 'friend' ? HAZARDS[z.hazard].th : ''}
          gun={sides[z.id] === 'enemy' ? gunLeft(city, camp, z.id) : null}
          optic={optic}
          on={sel === z.id}
          onClick={() => onSelect(z.id)}
        />
      ))}
    </div>
  );
}

/** what the screen showing the map lends to it */
interface MapHost {
  el: HTMLDivElement;
  live: RefObject<{ sel: number | null; optic: OpticMode; onSelect: (id: number) => void }>;
  pins: RefObject<(HTMLDivElement | null)[]>;
  stems: RefObject<(SVGLineElement | null)[]>;
}
interface MapView {
  paint: (sides: Side[], sel: number | null) => void;
  setOptic: (m: OpticMode) => void;
  attach: (host: MapHost) => void;
  detach: (el?: HTMLDivElement) => void;
  warm: () => Promise<void>;
  dispose: () => void;
}

// One WebGL context for every city map (menu backdrop, FOB tacpad, full tacmap), and finished scenes kept per
// city. They used to be rebuilt, shaders included, each time a screen with a map opened.
let sharedGl: THREE.WebGLRenderer | null = null;
let shown: { detach: (el?: HTMLDivElement) => void } | null = null;
/** Another map screen (OpMap) borrows the shared context: whoever is showing lets go of the canvas first */
export function claimMapRenderer(owner: { detach: (el?: HTMLDivElement) => void }): THREE.WebGLRenderer | null {
  try {
    sharedGl ??= createMapRenderer();
  } catch {
    return null;
  }
  if (shown !== owner) shown?.detach();
  shown = owner;
  return sharedGl;
}
/** a map is on screen right now (warm-up must not take the canvas from it) */
export const mapRendererBusy = () => shown !== null;
export function releaseMapRenderer(owner: { detach: (el?: HTMLDivElement) => void }) {
  if (shown === owner) shown = null;
}
const views = new Map<number, MapView>();
/** three save slots + an empty slot's city + the next new campaign; touch devices have less memory */
const MAX_VIEWS = IS_TOUCH ? 2 : 5;

/** The scene of this city, built on first use; null when the device has no WebGL for it */
function mapView(city: City): MapView | null {
  let view = views.get(city.seed);
  if (!view) {
    try {
      sharedGl ??= createMapRenderer();
    } catch {
      return null;
    }
    view = createMapView(sharedGl, city);
  }
  // most recently used last
  views.delete(city.seed);
  views.set(city.seed, view);
  for (const [seed, old] of views) {
    if (views.size <= MAX_VIEWS) break;
    if (old === view || old === shown) continue;
    old.dispose();
    views.delete(seed);
  }
  return view;
}

/** Loading screen: build and draw these cities' maps once, so every map screen opens at full speed */
export async function warmCityMaps(seeds: readonly number[], onEach: (done: number, total: number) => void) {
  const list = [...new Set(seeds)].slice(0, MAX_VIEWS);
  for (let i = 0; i < list.length; i++) {
    onEach(i, list.length);
    await nextPaint();
    const t0 = performance.now();
    try {
      await mapView(generateCity(list[i]))?.warm();
    } catch (e) {
      console.warn('[warmup] city map skipped', e);
    }
    console.info(`[warmup] city map ${i + 1}/${list.length}: ${Math.round(performance.now() - t0)} ms`);
  }
  onEach(list.length, list.length);
}

function createMapRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor('#030303');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  return renderer;
}

function createMapView(renderer: THREE.WebGLRenderer, city: City): MapView {
  const plan = buildCityPlan(city);
  let host: MapHost | null = null;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#030303', 1800, 4200);
  // route/border/label overlay: drawn on top of the world, inside the same post pass
  const overlayScene = new THREE.Scene();
  const usePsx = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('psx') === '1';
  const psx = usePsx ? createPsxDitherPass(renderer, { targetHeight: 420 }) : null;
  psx?.setOptic('whot');
  const holo = usePsx ? null : createHoloPass(renderer);
  holo?.setInvert(false);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 9000);
  scene.add(new THREE.AmbientLight('#ffffff', 0.62));
  const sun = new THREE.DirectionalLight('#dfe8ef', 1.05);
  sun.position.set(-0.55, 1, 0.35);
  scene.add(sun);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);

  // outskirts: dark ground with a faint tactical grid, so the city doesn't end at a hard edge
  const gridTex = track(new THREE.CanvasTexture(drawGridTile()));
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.repeat.set(60, 60);
  gridTex.colorSpace = THREE.SRGBColorSpace;
  const outskirts = new THREE.Mesh(track(new THREE.PlaneGeometry(12000, 12000)), track(new THREE.MeshBasicMaterial({ map: gridTex, color: '#777' })));
  outskirts.rotation.x = -Math.PI / 2;
  outskirts.position.y = -0.6;
  scene.add(outskirts);
  // the city carries on past the 9 districts and sinks into fog (cityMapOutskirts.ts)
  const outer = createOutskirts(scene, overlayScene, plan, city.seed, track);
  const outskirtsGlass = outer.glass;
  // thin tactical grid over everything (city and outskirts), 60 map units a cell
  const grid = createGridPlane(12000, 60, track);
  scene.add(grid);

  // city ground
  const baseTex = track(new THREE.CanvasTexture(drawBase(plan, city)));
  baseTex.colorSpace = THREE.SRGBColorSpace;
  baseTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(MAP_W, MAP_H)), track(new THREE.MeshBasicMaterial({ map: baseTex })));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // control overlay (repainted when the campaign changes)
  const overCanvas = document.createElement('canvas');
  overCanvas.width = TEX_W;
  overCanvas.height = TEX_H;
  const overTex = track(new THREE.CanvasTexture(overCanvas));
  overTex.colorSpace = THREE.SRGBColorSpace;
  overTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const over = new THREE.Mesh(track(new THREE.PlaneGeometry(MAP_W, MAP_H)), track(new THREE.MeshBasicMaterial({ map: overTex, transparent: true, depthWrite: false })));
  over.rotation.x = -Math.PI / 2;
  over.position.y = 0.4;
  overlayScene.add(over);

  // buildings: one instanced box, base at y=0, darker at the foot
  const box = track(new THREE.BoxGeometry(1, 1, 1));
  box.translate(0, 0.5, 0);
  const pos = box.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) > 0.5 ? 1 : 0.16;
    cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = t;
  }
  box.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const bMat = track(new THREE.MeshLambertMaterial({ vertexColors: true }));
  // low blocks are solid grey; towers are glass with glowing edges (holoMap.ts). PSX look keeps all solid.
  const glassMat = track(createGlassMaterial());
  const isGlass = (h: number) => !psx && h >= GLASS_MIN_H;
  const slot = plan.buildings.map((b) => isGlass(b.h));
  const nGlass = slot.filter(Boolean).length;
  const blds = new THREE.InstancedMesh(box, bMat, Math.max(1, plan.buildings.length - nGlass));
  const glass = new THREE.InstancedMesh(box, glassMat, Math.max(1, nGlass));
  blds.count = plan.buildings.length - nGlass;
  glass.count = nGlass;
  const idx: number[] = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let nl = 0;
  let ng = 0;
  const grey = new THREE.Color('#555');
  plan.buildings.forEach((b, i) => {
    q.setFromAxisAngle(up, -b.rot);
    m4.compose(new THREE.Vector3(b.x - MAP_W / 2, 0, b.y - MAP_H / 2), q, new THREE.Vector3(b.w, b.h, b.d));
    const mesh = slot[i] ? glass : blds;
    const k = slot[i] ? ng++ : nl++;
    idx[i] = k;
    mesh.setMatrixAt(k, m4);
    mesh.setColorAt(k, grey);
  });
  scene.add(blds);
  glass.renderOrder = 3;
  scene.add(glass);

  // light beams on the FOB and the Hive (the two places the story turns on)
  const beam = (zone: number, color: string, h: number) => {
    const [x, y] = plan.seeds[zone];
    const mat = track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(2.2, 2.2, h, 12, 1, true)), mat);
    m.position.set(x - MAP_W / 2, h / 2, y - MAP_H / 2);
    scene.add(m);
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(26, 30, 48)), track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x - MAP_W / 2, 0.8, y - MAP_H / 2);
    scene.add(ring);
    return { mat, ring };
  };
  const hiveFx = beam(city.hiveId, HOSTILE, 220);
  beam(city.lzId, FRIEND, 140);

  // ambient life: convoys, overwatch drone, heat signatures, fire/smoke, flood ripples, FOB lights (cityMapLife.ts)
  const life = createCityLife(scene, plan, city, track);

  // monochrome: who holds a district reads as brightness (held = bright, no intel = nearly black)
  const tint: Record<Side, THREE.Color> = psx
    ? { friend: new THREE.Color('#9cc6de'), contested: new THREE.Color('#d9906c'), enemy: new THREE.Color('#6d6462'), fog: new THREE.Color('#2b2c2d') }
    : { friend: new THREE.Color('#d4d4d2'), contested: new THREE.Color('#b0b0ae'), enemy: new THREE.Color('#8c8c8a'), fog: new THREE.Color('#3c3c3c') };
  const glassTint: Record<Side, THREE.Color> = {
    friend: new THREE.Color(1, 1, 1),
    contested: new THREE.Color(0.85, 0.85, 0.85),
    enemy: new THREE.Color(0.6, 0.6, 0.6),
    fog: new THREE.Color(0.22, 0.22, 0.22),
  };
  const hiveTint = new THREE.Color(psx ? '#b54a44' : '#5a5a5a');
  const tmp = new THREE.Color();
  const api = {
    paint(s: Side[], selected: number | null) {
      drawOverlay(overCanvas, plan, city, s, selected);
      overTex.needsUpdate = true;
      plan.buildings.forEach((b, i) => {
        const hive = b.zone === city.hiveId && s[b.zone] !== 'friend';
        tmp.copy(slot[i] ? glassTint[s[b.zone]] : hive ? hiveTint : tint[s[b.zone]]);
        if (b.zone === selected) tmp.multiplyScalar(1.3);
        (slot[i] ? glass : blds).setColorAt(idx[i], tmp);
      });
      if (blds.instanceColor) blds.instanceColor.needsUpdate = true;
      if (glass.instanceColor) glass.instanceColor.needsUpdate = true;
      life.setSides(s, selected);
    },
    setOptic(m: OpticMode) {
      psx?.setOptic(m);
      holo?.setInvert(m === 'bhot');
    },
  };

  // ---- camera rig
  const rig = { zoom: 1, pan: new THREE.Vector2(0, 0), target: new THREE.Vector3(), w: 1, h: 1, fit: 2000 };
  const resize = () => {
    // while it is warmed behind the loading screen it has no place on the page yet: use the window's size
    rig.w = host ? host.el.clientWidth || 1 : window.innerWidth;
    rig.h = host ? host.el.clientHeight || 1 : window.innerHeight;
    renderer.setSize(rig.w, rig.h, false);
    psx?.resize(rig.w, rig.h);
    holo?.resize(rig.w, rig.h);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = rig.w / rig.h;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * camera.aspect);
    rig.fit = Math.max((MAP_W * (camera.aspect < 1 ? 0.34 : 0.56)) / Math.tan(hf), (MAP_H * Math.sin(PITCH) * 0.62) / Math.tan(vf));
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);

  // ---- input
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const groundAt = (cx: number, cy: number) => {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  };
  const pointers = new Map<number, { x: number; y: number }>();
  let downAt: { x: number; y: number } | null = null;
  let moved = 0;
  let pinch = 0;
  const onDown = (e: PointerEvent) => {
    renderer.domElement.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downAt = { x: e.clientX, y: e.clientY };
      moved = 0;
    } else downAt = null;
  };
  const onMove = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const before = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      p.x = e.clientX;
      p.y = e.clientY;
      const after = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinch && before > 0) rig.zoom = THREE.MathUtils.clamp(rig.zoom * (before / after), 0.45, 1.35);
      pinch = 1;
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    const s = ((rig.fit * rig.zoom) / rig.h) * 0.9;
    rig.pan.x = THREE.MathUtils.clamp(rig.pan.x - dx * s, -MAP_W * 0.7, MAP_W * 0.7);
    rig.pan.y = THREE.MathUtils.clamp(rig.pan.y - dy * s * 1.3, -MAP_H * 0.7, MAP_H * 0.7);
  };
  const onUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (downAt && moved < 6) {
      const g = groundAt(e.clientX, e.clientY);
      if (g) {
        const i = Math.floor((g.x + MAP_W / 2) / (MAP_W / GW));
        const j = Math.floor((g.z + MAP_H / 2) / (MAP_H / GH));
        if (i >= 0 && j >= 0 && i < GW && j < GH) host?.live.current.onSelect(plan.owner[j * GW + i]);
      }
    }
    downAt = null;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    rig.zoom = THREE.MathUtils.clamp(rig.zoom * Math.exp(e.deltaY * 0.0012), 0.45, 1.35);
  };
  const cvs = renderer.domElement;
  // ---- loop
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const v = new THREE.Vector3();
  const want = new THREE.Vector3();
  let raf = 0;
  let first = true;
  let t0 = performance.now();
  let last = 0;
  const draw = () => {
    const t = (performance.now() - t0) / 1000;
    const dt = t - last;
    last = t;
    const s = host?.live.current.sel ?? null;
    want.set(rig.pan.x, 0, rig.pan.y + 110);
    if (s !== null) {
      const [x, y] = plan.seeds[s];
      want.x += (x - MAP_W / 2) * 0.22;
      want.z += (y - MAP_H / 2) * 0.22;
    }
    if (first) rig.target.copy(want);
    else rig.target.lerp(want, 0.08);
    first = false;
    const dist = rig.fit * rig.zoom;
    const yaw = reduce ? 0 : Math.sin(t * 0.07) * 0.06;
    camera.position.set(rig.target.x + Math.sin(yaw) * Math.cos(PITCH) * dist, Math.sin(PITCH) * dist, rig.target.z + Math.cos(yaw) * Math.cos(PITCH) * dist);
    camera.lookAt(rig.target);
    // keep the fog range relative to the view distance
    (scene.fog as THREE.Fog).near = dist * 0.85;
    (scene.fog as THREE.Fog).far = dist * 2.1;
    if (!reduce) {
      const p = 0.5 + 0.5 * Math.sin(t * 2.2);
      hiveFx.mat.opacity = 0.22 + p * 0.3;
      hiveFx.ring.scale.setScalar(1 + p * 0.25);
    }
    life.update(t, dt, THREE.MathUtils.clamp((1.35 - rig.zoom) / 0.9, 0, 1), !reduce);
    if (psx) {
      psx.render(scene, camera, t, overlayScene);
    } else if (holo) {
      syncGlassFog([glassMat, grid.material, ...outskirtsGlass], scene.fog as THREE.Fog, t);
      // keep the selected district in the sharp band of the tilt-shift
      if (s !== null) {
        const [fx, fy] = plan.seeds[s];
        v.set(fx - MAP_W / 2, 0, fy - MAP_H / 2).project(camera);
        holo.setFocus(THREE.MathUtils.clamp(v.y * 0.5 + 0.5, 0.25, 0.75));
      } else holo.setFocus(0.5);
      holo.render(scene, camera, t, overlayScene);
    } else {
      const prevAuto = renderer.autoClear;
      renderer.autoClear = true;
      renderer.clear();
      renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(overlayScene, camera);
      renderer.autoClear = prevAuto;
    }
    // pins
    for (let i = 0; i < plan.seeds.length; i++) {
      const pin = host?.pins.current[i];
      const stem = host?.stems.current[i];
      if (!pin || !stem) continue;
      const [x, y] = plan.seeds[i];
      v.set(x - MAP_W / 2, 0, y - MAP_H / 2).project(camera);
      const gx = (v.x * 0.5 + 0.5) * rig.w;
      const gy = (-v.y * 0.5 + 0.5) * rig.h;
      v.set(x - MAP_W / 2, i === s ? 110 : 84, y - MAP_H / 2).project(camera);
      const px = (v.x * 0.5 + 0.5) * rig.w;
      const py = (-v.y * 0.5 + 0.5) * rig.h;
      const behind = v.z > 1;
      pin.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      pin.style.visibility = behind ? 'hidden' : 'visible';
      stem.setAttribute('x1', gx.toFixed(1));
      stem.setAttribute('y1', gy.toFixed(1));
      stem.setAttribute('x2', px.toFixed(1));
      stem.setAttribute('y2', py.toFixed(1));
    }
  };
  const frame = (ts: number) => {
    raf = requestAnimationFrame(frame);
    if (frameDue(ts)) draw();
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    cvs.removeEventListener('pointerdown', onDown);
    cvs.removeEventListener('pointermove', onMove);
    cvs.removeEventListener('pointerup', onUp);
    cvs.removeEventListener('pointercancel', onUp);
    cvs.removeEventListener('wheel', onWheel);
    pointers.clear();
    host = null;
  };
  return {
    ...api,
    /** put the map into a screen: same scene, fresh camera */
    attach(h) {
      shown?.detach();
      shown = this;
      host = h;
      h.el.appendChild(cvs);
      rig.zoom = 1;
      rig.pan.set(0, 0);
      first = true;
      downAt = null;
      pinch = 0;
      t0 = performance.now();
      last = 0;
      resize();
      ro.observe(h.el);
      cvs.addEventListener('pointerdown', onDown);
      cvs.addEventListener('pointermove', onMove);
      cvs.addEventListener('pointerup', onUp);
      cvs.addEventListener('pointercancel', onUp);
      cvs.addEventListener('wheel', onWheel, { passive: false });
      draw();
      raf = requestAnimationFrame(frame);
    },
    /** with `el`: only if it is still that screen's (another screen may have taken the map over already) */
    detach(el) {
      if (!host || (el && host.el !== el)) return;
      stop();
      cvs.remove();
      if (shown === this) shown = null;
    },
    async warm() {
      api.paint(
        city.zones.map((z) => (z.id === city.lzId ? 'friend' : z.neighbors.includes(city.lzId) ? 'enemy' : 'fog')),
        city.lzId
      );
      resize();
      await withEverythingVisible(scene, () => withEverythingVisible(overlayScene, draw));
      pinPrograms(renderer);
      await gpuIdle(renderer);
    },
    dispose() {
      this.detach();
      life.dispose();
      psx?.dispose();
      holo?.dispose();
      glass.dispose();
      outer.dispose();
      blds.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ------------------------------------------------------------------------------------------------ pins
function Pin({
  ref,
  name,
  side,
  lz,
  hive,
  tier,
  note,
  gun,
  optic,
  on,
  onClick,
}: {
  ref: (n: HTMLDivElement | null) => void;
  name: string;
  side: Side;
  lz: boolean;
  hive: boolean;
  tier: number;
  note: string;
  /** the named gun lying in this district, as a dark silhouette */
  gun: string | null;
  optic: OpticMode;
  on: boolean;
  onClick: () => void;
}) {
  const ours = side === 'friend' || side === 'contested';
  const col = side === 'friend' ? FRIEND : side === 'fog' ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.75)';
  return (
    <div ref={ref} className="absolute left-0 top-0 will-change-transform" style={{ visibility: 'hidden' }}>
      <button
        onClick={onClick}
        className="absolute flex flex-col items-center -translate-x-1/2 -translate-y-full pb-1 focus-visible:outline focus-visible:outline-2"
        style={{ opacity: side === 'fog' ? 0.55 : 1, fontFamily: 'var(--font-ui)' }}
        aria-label={`${name}, ${side === 'friend' ? 'ฝ่ายเรา' : side === 'contested' ? 'ถูกตีกลับ' : 'ศัตรู'}`}
        aria-pressed={on}
      >
        {/* the district name lies on the ground (overlay); the pin only carries warnings */}
        {note && (
          <span className="font-mono text-[10.5px] tracking-[0.08em] leading-tight whitespace-nowrap px-1" style={{ color: side === 'contested' ? HOSTILE : 'rgba(255,255,255,0.8)', textShadow: '0 1px 3px #000' }}>
            {note}
          </span>
        )}
        {gun && (
          <span className="gun-shade gun-pin">
            <WeaponCardSvg weaponId={gun} optic={optic} className="w-[66px] h-[22px]" />
          </span>
        )}
        <svg width="44" height="40" viewBox="-22 -22 44 40" className="mt-1 overflow-visible">
          {!ours && tier >= 1 && tier <= 4 && Array.from({ length: tier }, (_, k) => <circle key={k} cx={-(tier - 1) * 4 + k * 8} cy={-19} r={2.4} fill={col} />)}
          {ours ? (
            <>
              <rect x={-15} y={-10} width={30} height={20} fill="rgba(3,3,3,0.7)" stroke={col} strokeWidth="1.4" />
              {lz ? (
                <text x={0} y={4.5} textAnchor="middle" fill={col} fontSize="11" fontWeight="600">
                  HQ
                </text>
              ) : (
                <path d="M-15 -10L15 10M15 -10L-15 10" stroke={col} strokeWidth="1" />
              )}
              {side === 'contested' && <rect x={-21} y={-15} width={42} height={30} fill="none" stroke={HOSTILE} strokeWidth="2" className="rc-pulse" />}
            </>
          ) : (
            <>
              <path d="M0 -13L13 0L0 13L-13 0Z" fill="rgba(3,3,3,0.7)" stroke={col} strokeWidth="1.4" />
              {hive ? <circle r={3.5} fill={HOSTILE} /> : <path d="M-6 -6L6 6M6 -6L-6 6" stroke={col} strokeWidth="1" />}
            </>
          )}
          {on && <path className="tac-lock" d="M-22 -14v-6h6M22 -14v-6h-6M-22 14v6h6M22 14v6h-6" fill="none" stroke="#fff" strokeWidth="1.5" />}
        </svg>
      </button>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ textures
function drawGridTile() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#060707';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1;
  g.strokeRect(0.5, 0.5, 128, 128);
  return c;
}

function rotRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, d: number, rot: number) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pts = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  g.moveTo((x + pts[0][0] * c - pts[0][1] * s) * K, (y + pts[0][0] * s + pts[0][1] * c) * K);
  for (let i = 1; i < 4; i++) g.lineTo((x + pts[i][0] * c - pts[i][1] * s) * K, (y + pts[i][0] * s + pts[i][1] * c) * K);
  g.closePath();
}

function polyline(g: CanvasRenderingContext2D, pts: [number, number][]) {
  g.beginPath();
  g.moveTo(pts[0][0] * K, pts[0][1] * K);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * K, pts[i][1] * K);
}

function drawBase(plan: CityPlan, city: City) {
  const c = document.createElement('canvas');
  c.width = TEX_W;
  c.height = TEX_H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0c0d0e';
  g.fillRect(0, 0, TEX_W, TEX_H);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // parks: drawn at mask resolution and smoothed up, so edges are soft
  const pk = document.createElement('canvas');
  pk.width = GW;
  pk.height = GH;
  const pg = pk.getContext('2d')!;
  const img = pg.createImageData(GW, GH);
  for (let k = 0; k < GW * GH; k++)
    if (plan.park[k]) {
      img.data[k * 4] = 58;
      img.data[k * 4 + 1] = 62;
      img.data[k * 4 + 2] = 38;
      img.data[k * 4 + 3] = 200;
    }
  pg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(pk, 0, 0, TEX_W, TEX_H);

  // city blocks (the gaps between them read as streets)
  g.fillStyle = '#1a1d1f';
  g.beginPath();
  for (const b of plan.blocks) rotRect(g, b.x, b.y, b.w, b.d, b.rot);
  g.fill();
  // building footprints, slightly lighter (the 3D boxes sit on them)
  g.fillStyle = '#24282a';
  g.beginPath();
  for (const b of plan.buildings) rotRect(g, b.x, b.y, b.w, b.d, b.rot);
  g.fill();

  // river: cyan banks, black water
  polyline(g, plan.river);
  g.strokeStyle = 'rgba(111,214,198,0.85)';
  g.lineWidth = (plan.riverWidth + 4) * K;
  g.stroke();
  g.strokeStyle = '#040607';
  g.lineWidth = plan.riverWidth * K;
  g.stroke();
  g.strokeStyle = 'rgba(111,214,198,0.08)';
  g.lineWidth = 2;
  g.setLineDash([18, 26]);
  g.stroke();
  g.setLineDash([]);

  // arterials (bridges where they cross the river)
  for (const pts of plan.arterials.values()) {
    polyline(g, pts);
    g.strokeStyle = '#0c0d0e';
    g.lineWidth = 11 * K;
    g.stroke();
    g.strokeStyle = '#33393c';
    g.lineWidth = 6 * K;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 1;
    g.stroke();
  }

  // FOB yard (helipad) and the Hive crater
  for (const y of plan.yards) {
    if (y.zone === city.lzId) {
      g.fillStyle = '#15191b';
      g.beginPath();
      g.arc(y.x * K, y.y * K, y.r * K, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(127,182,217,0.5)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(y.x * K, y.y * K, 22 * K, 0, Math.PI * 2);
      g.stroke();
      g.font = `600 ${Math.round(22 * K)}px sans-serif`;
      g.fillStyle = 'rgba(127,182,217,0.6)';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('H', y.x * K, y.y * K + 1);
    } else {
      const rg = g.createRadialGradient(y.x * K, y.y * K, 0, y.x * K, y.y * K, y.r * 2.2 * K);
      rg.addColorStop(0, 'rgba(120,30,28,0.9)');
      rg.addColorStop(0.45, 'rgba(70,20,20,0.6)');
      rg.addColorStop(1, 'rgba(40,10,10,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(y.x * K, y.y * K, y.r * 2.2 * K, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

const RGBA: Record<Side, [number, number, number, number]> = {
  friend: [255, 255, 255, 10],
  contested: [255, 255, 255, 6],
  enemy: [0, 0, 0, 0],
  fog: [0, 0, 0, 120],
};
const UI_FONT = () => (typeof document !== 'undefined' && getComputedStyle(document.body).fontFamily) || 'sans-serif';

function drawOverlay(c: HTMLCanvasElement, plan: CityPlan, city: City, sides: Side[], sel: number | null) {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // control tint
  const t = document.createElement('canvas');
  t.width = GW;
  t.height = GH;
  const tg = t.getContext('2d')!;
  const img = tg.createImageData(GW, GH);
  for (let k = 0; k < GW * GH; k++) {
    const z = plan.owner[k];
    const [r, gr, b, a] = RGBA[sides[z]];
    const boost = z === sel ? 22 : 0;
    img.data[k * 4] = r;
    img.data[k * 4 + 1] = gr;
    img.data[k * 4 + 2] = b;
    img.data[k * 4 + 3] = sides[z] === 'fog' ? a : a + boost;
  }
  tg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(t, 0, 0, c.width, c.height);

  const isOurs = (z: number) => sides[z] === 'friend' || sides[z] === 'contested';
  const stroke = (segs: typeof plan.borders, style: string, width: number, glow = 0) => {
    if (!segs.length) return;
    g.beginPath();
    for (const s of segs) {
      g.moveTo(s.a[0] * K, s.a[1] * K);
      g.lineTo(s.b[0] * K, s.b[1] * K);
    }
    g.strokeStyle = style;
    g.lineWidth = width;
    g.shadowColor = style;
    g.shadowBlur = glow;
    g.stroke();
    g.shadowBlur = 0;
  };
  const front = plan.borders.filter((s) => isOurs(s.z0) !== isOurs(s.z1));
  const friendly = plan.borders.filter((s) => isOurs(s.z0) && isOurs(s.z1));
  const hostile = plan.borders.filter((s) => !isOurs(s.z0) && !isOurs(s.z1));
  g.setLineDash([6, 8]);
  stroke(hostile, 'rgba(255,255,255,0.18)', 1.2);
  g.setLineDash([]);
  stroke(friendly, 'rgba(255,255,255,0.3)', 1.2);
  stroke(front, 'rgba(255,255,255,0.95)', 2.2, 10);
  if (sel !== null) stroke(plan.borders.filter((s) => s.z0 === sel || s.z1 === sel), 'rgba(255,255,255,0.9)', 1.8, 6);

  // range rings around the FOB and the picked district, a ringed square marker on the target
  const ring = (cx: number, cy: number, r: number, a: number, ticks = 0) => {
    g.strokeStyle = `rgba(255,255,255,${a})`;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(cx * K, cy * K, r * K, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < ticks; k++) {
      const an = (k / ticks) * Math.PI * 2;
      const r0 = r * K - (k % 3 === 0 ? 10 : 5);
      g.beginPath();
      g.moveTo(cx * K + Math.cos(an) * r0, cy * K + Math.sin(an) * r0);
      g.lineTo(cx * K + Math.cos(an) * r * K, cy * K + Math.sin(an) * r * K);
      g.stroke();
    }
  };
  const [lx, ly] = plan.seeds[city.lzId];
  ring(lx, ly, 150, 0.35, 36);
  ring(lx, ly, 260, 0.16);
  if (sel !== null) {
    const [sx, sy] = plan.seeds[sel];
    ring(sx, sy, 120, 0.7, 48);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(sx * K, sy * K, 15 * K, 0, Math.PI * 2);
    g.stroke();
    g.strokeRect((sx - 7) * K, (sy - 7) * K, 14 * K, 14 * K);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect((sx - 2.5) * K, (sy - 2.5) * K, 5 * K, 5 * K);
    // leader line from the FOB to the target, kinked like a plotted bearing
    if (sel !== city.lzId) {
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(lx * K, ly * K);
      g.lineTo((lx + (sx - lx) * 0.55) * K, ly * K);
      g.lineTo((sx - 15) * K, sy * K);
      g.stroke();
    }
  }

  // district names lying flat on the ground (with a grid code), like a plotted chart
  const font = UI_FONT();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  for (const z of city.zones) {
    const [zx, zy] = plan.seeds[z.id];
    const side = sides[z.id];
    const a = side === 'fog' ? 0.35 : z.id === sel ? 1 : side === 'friend' ? 0.85 : 0.6;
    const x = (zx + 22) * K;
    const y = (zy - 20) * K;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.font = `300 ${Math.round(30 * K)}px ${font}`;
    g.fillText(z.name.toUpperCase(), x, y);
    g.font = `500 ${Math.round(11 * K)}px ui-monospace, monospace`;
    g.fillStyle = `rgba(255,255,255,${a * 0.7})`;
    const code = `${String.fromCharCode(65 + z.gx)}${z.gy + 1}-${z.tier}`;
    g.fillText(`${code}   ${Math.round(zx)}.${Math.round(zy)}`, x, y - 34 * K);
  }

  // attack route: from the held district next to the target, along the arterial
  if (sel !== null && sides[sel] !== 'friend') {
    const z = city.zones[sel];
    const from = sides[sel] === 'contested' ? z.neighbors.filter((n) => !isOurs(n)) : z.neighbors.filter((n) => isOurs(n));
    for (const n of from) {
      const pts = plan.arterials.get(`${Math.min(n, sel)}-${Math.max(n, sel)}`);
      if (!pts) continue;
      const col = ROUTE;
      polyline(g, pts);
      g.strokeStyle = col;
      g.lineWidth = 2.4;
      g.shadowColor = col;
      g.shadowBlur = 10;
      g.stroke();
      g.shadowBlur = 0;
      // arrowhead at the target end
      const a = pts[pts.length - 8] ?? pts[0];
      const b = pts[pts.length - 3] ?? pts[pts.length - 1];
      const n0 = n === Math.min(n, sel) ? [a, b] : [pts[7] ?? pts[0], pts[2] ?? pts[0]];
      const [p, q] = n0 as [[number, number], [number, number]];
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(q[0] * K + Math.cos(ang) * 16, q[1] * K + Math.sin(ang) * 16);
      g.lineTo(q[0] * K + Math.cos(ang + 2.5) * 14, q[1] * K + Math.sin(ang + 2.5) * 14);
      g.lineTo(q[0] * K + Math.cos(ang - 2.5) * 14, q[1] * K + Math.sin(ang - 2.5) * 14);
      g.closePath();
      g.fill();
    }
  }
}
