import * as THREE from 'three';
import type { FobState, StructId } from '../../game/fobState';
import { frameDue } from '../../frameCap';
import { HUMVEE_SPOTS, TENT_SPOTS, loadOptionalGlb } from '../glbWorld';
import { createGridPlane, createHoloPass } from '../holoMap';
import { MAP_HIGHWAY_FOB, generateLayout } from '../procedural/maps';
import { bakeCentred } from '../procedural/streetKit';
import { gpuIdle, pinPrograms, withEverythingVisible } from '../warmup';
import { fobFortKit, loadFobAssets } from './fobAssets';
import { Draft, mergeParts, type FobAssets, type FobPart } from './fobParts';
import { FOB_STRUCTURE, FOB_STRUCTURES, focusOf, partsOf, scaffold } from './fobStructures';

/**
 * The FOB as a tacmap hologram: the same models that stand on the battlefield, drawn as white glass on a black
 * ground with thin range lines (look: src/render/holoMap.ts). The chosen upgrade is lit up and circled, and
 * what its next level adds stands there as an amber ghost.
 * One WebGL context for every screen that shows it, so only one hologram is on screen at a time.
 */
const VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vP;
  varying vec3 vV;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform float uGlow;   // 0 dim context .. 1 selected
  uniform float uTime;
  uniform float uGhost;  // 1 = next level, see-through
  uniform float uRise;   // metres a scan line has climbed
  varying vec3 vN;
  varying vec3 vP;
  varying vec3 vV;
  void main() {
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec3 v = normalize(vV);
    float rim = pow(1.0 - abs(dot(n, v)), 2.2);
    float key = max(dot(n, normalize(vec3(-0.45, 0.75, 0.5))), 0.0);
    // creases: the normal jumps between neighbouring pixels
    float crease = clamp(length(fwidth(n)) * 0.9, 0.0, 1.0);
    float up = clamp(vP.y / 5.0, 0.0, 1.0);
    float scan = 0.92 + 0.08 * sin(vP.y * 46.0);
    float l = (0.035 + key * 0.17 + rim * 0.34 + crease * 0.34 + up * 0.10) * scan * mix(1.25, 2.3, uGlow);
    float sweep = smoothstep(0.35, 0.0, abs(vP.y - uRise));
    if (uGhost > 0.5) {
      float g = (0.05 + rim * 0.6 + crease * 0.5 + key * 0.10) * (0.72 + 0.28 * sin(uTime * 2.6)) + sweep * 0.35;
      gl_FragColor = vec4(uTint * g, 1.0);
    } else {
      gl_FragColor = vec4(uTint * (l + sweep * 0.35 * uGlow), 1.0);
    }
  }
`;

const glass = (tint: string, glow: number, ghost = false) =>
  new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Color(tint) }, uGlow: { value: glow }, uTime: { value: 0 }, uGhost: { value: ghost ? 1 : 0 }, uRise: { value: -9 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    transparent: ghost,
    depthWrite: !ghost,
    blending: ghost ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

function ringLine(r: number, seg = 128, from = 0, to = Math.PI * 2) {
  return new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: seg + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / seg;
      return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    })
  );
}

export interface FobHoloHost {
  el: HTMLElement;
  /** pin + stem elements by structure id, placed every frame */
  pins: Map<StructId, { pin: HTMLElement | null; stem: SVGLineElement | null }>;
}

export class FobHoloView {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly ghostScene = new THREE.Scene();
  private readonly holo: ReturnType<typeof createHoloPass>;
  private readonly camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
  private readonly dim = glass('#f2f4f3', 0);
  private readonly lit = glass('#ffffff', 1);
  private readonly ghost = glass('#e8a33d', 1, true);
  private readonly meshes = new Map<StructId, THREE.Mesh>();
  private readonly geos = new Map<string, THREE.BufferGeometry | null>();
  private readonly ghostMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.ghost);
  private readonly focusRing = new THREE.Group();
  private readonly grid = createGridPlane(400, 10, (o) => o, 0.2);
  private assets: FobAssets | null = null;
  private readonly ready: Promise<void>;
  private context: THREE.Mesh | null = null;
  private state: FobState | null = null;
  private focus: StructId | null = null;
  private host: FobHoloHost | null = null;
  private readonly ro = new ResizeObserver(() => this.resize());
  private raf = 0;
  private w = 1;
  private h = 1;
  private t0 = performance.now();
  private last = 0;
  private rise = 99;
  private readonly at = new THREE.Vector3(0, 0, 9);
  private readonly want = new THREE.Vector3(0, 0, 9);
  private dist = 70;
  private wantDist = 70;
  private yaw = 0.5;
  private dragYaw = 0;
  private zoom = 1;
  private grab: { x: number; yaw: number } | null = null;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor('#030303');
    Object.assign(this.renderer.domElement.style, { display: 'block', touchAction: 'pan-y', cursor: 'grab' });
    this.holo = createHoloPass(this.renderer);
    this.grid.position.y = 0.02;
    this.scene.add(this.grid);
    // range circles from the middle of the wall, with bearing ticks
    const line = new THREE.LineBasicMaterial({ color: '#8d9392', transparent: true, opacity: 0.4 });
    for (const r of [12, 24, 36, 60]) {
      const l = new THREE.LineLoop(ringLine(r), line);
      l.position.y = 0.06;
      this.scene.add(l);
    }
    const ticks: THREE.Vector3[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r = i % 6 ? 36.6 : 38;
      ticks.push(new THREE.Vector3(Math.cos(a) * 36, 0.06, Math.sin(a) * 36), new THREE.Vector3(Math.cos(a) * r, 0.06, Math.sin(a) * r));
    }
    // the kill zone: its two edges run out from the wall
    for (const x of [-13.5, 13.5]) ticks.push(new THREE.Vector3(x, 0.06, -1), new THREE.Vector3(x, 0.06, -90));
    this.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks), line));
    // selection: two circles with a gap, drawn over the picture in amber
    const amber = new THREE.LineBasicMaterial({ color: '#e8a33d', transparent: true, opacity: 0.9 });
    this.focusRing.add(new THREE.LineLoop(ringLine(1), amber));
    for (let k = 0; k < 4; k++) this.focusRing.add(new THREE.Line(ringLine(1.12, 24, k * 1.571 + 0.25, k * 1.571 + 1.3), amber));
    this.focusRing.position.y = 0.08;
    this.focusRing.visible = false;
    this.ghostMesh.visible = false;
    this.ghostScene.add(this.focusRing, this.ghostMesh);
    const c = this.renderer.domElement;
    c.addEventListener('pointerdown', (e) => {
      this.grab = { x: e.clientX, yaw: this.dragYaw };
      c.setPointerCapture(e.pointerId);
      c.style.cursor = 'grabbing';
    });
    c.addEventListener('pointermove', (e) => {
      if (this.grab) this.dragYaw = this.grab.yaw - (e.clientX - this.grab.x) * 0.006;
    });
    const up = () => {
      this.grab = null;
      c.style.cursor = 'grab';
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(e.deltaY * 0.0012), 0.5, 1.5);
      },
      { passive: false }
    );
    this.ready = loadFobAssets().then(async (a) => {
      this.assets = a;
      await this.buildContext(a);
      this.apply();
    });
  }

  /** what the FOB has before any upgrade: its walls, two command tents and the Humvees */
  private async buildContext(a: FobAssets) {
    const parts: FobPart[] = [];
    const kit = fobFortKit();
    for (const p of generateLayout(MAP_HIGHWAY_FOB)) {
      const e = p.matrix.elements;
      if (e[14] < -16 || e[14] > 40 || Math.abs(e[12]) > 26) continue;
      for (const q of kit.variants[p.kind][p.variant].parts) parts.push({ geo: q.geometry, mat: 'steel', m: p.matrix, lv: 0 });
    }
    const d = new Draft(a);
    TENT_SPOTS.forEach(([x, z, yaw], i) => d.piece(a.tents[i % a.tents.length], x, z, yaw));
    const car = await loadOptionalGlb('humvee.glb');
    if (car) {
      const size = new THREE.Box3().setFromObject(car.scene).getSize(new THREE.Vector3());
      const piece = bakeCentred(car.scene, size.z >= size.x ? 0 : Math.PI / 2, 4.6);
      for (const [x, z, yaw] of HUMVEE_SPOTS) d.piece(piece, x, z, yaw);
    }
    const g = mergeParts([...parts, ...d.parts]);
    if (!g) return;
    this.context = new THREE.Mesh(g, this.dim);
    this.scene.add(this.context);
  }

  set(state: FobState, focus: StructId | null) {
    const old = this.focus;
    const was = focus ? (this.state?.levels[focus] ?? 0) : 0;
    this.state = state;
    this.focus = focus;
    // bought just now: a scan line climbs the new part
    if (focus && focus === old && (state.levels[focus] ?? 0) > was) this.rise = 0;
    this.apply();
  }

  private geo(id: StructId, from: number, to: number) {
    const key = `${id}:${from}:${to}`;
    if (!this.geos.has(key)) {
      const s = FOB_STRUCTURE.get(id)!;
      this.geos.set(key, mergeParts(partsOf(s, this.assets!).filter((p) => p.lv > from && p.lv <= to)));
    }
    return this.geos.get(key) ?? null;
  }

  private apply() {
    const { assets, state } = this;
    if (!assets || !state) return;
    for (const s of FOB_STRUCTURES) {
      const lv = Math.min(s.max, Math.max(s.base, state.levels[s.id] ?? 0));
      const g = this.geo(s.id, -1, lv);
      let m = this.meshes.get(s.id);
      if (!m) {
        m = new THREE.Mesh(new THREE.BufferGeometry(), this.dim);
        this.meshes.set(s.id, m);
        this.scene.add(m);
      }
      m.visible = !!g;
      if (g) m.geometry = g;
      m.material = s.id === this.focus ? this.lit : this.dim;
      // rooms still going up: scaffolding
      const site = Math.min(s.max - lv, state.building[s.id] ?? 0);
      const old = m.children[0] as THREE.Mesh | undefined;
      if ((old?.userData.site ?? '') !== (site ? `${lv}+${site}` : '')) {
        old?.geometry.dispose();
        old?.removeFromParent();
        if (site) {
          const d = new Draft(assets);
          for (let i = 1; i <= site; i++) {
            const f = focusOf(partsOf(s, assets), s, lv + i);
            scaffold(d, f.x, f.z, s.r);
          }
          const sm = new THREE.Mesh(mergeParts(d.parts)!, this.lit);
          sm.userData.site = `${lv}+${site}`;
          m.add(sm);
          m.visible = true;
          if (!g) m.geometry = new THREE.BufferGeometry();
        }
      }
    }
    const s = this.focus ? FOB_STRUCTURE.get(this.focus) : null;
    if (s) {
      const lv = Math.max(s.base, state.levels[s.id] ?? 0);
      const next = lv < s.max ? this.geo(s.id, lv, lv + 1) : null;
      this.ghostMesh.visible = !!next;
      if (next) this.ghostMesh.geometry = next;
      const f = focusOf(partsOf(s, assets), s, Math.min(s.max, lv + 1));
      // spread-out upgrades (the wall, tent rows) are looked at whole, small ones up close
      const wide = s.r > 9;
      this.want.set(wide ? s.x : f.x, 0, wide ? s.z + 2 : f.z);
      this.wantDist = THREE.MathUtils.clamp(s.r * 5 + s.h * 2.2, 23, 74);
      this.focusRing.visible = true;
      this.focusRing.position.set(wide ? s.x : f.x, 0.08, wide ? s.z : f.z);
      this.focusRing.scale.setScalar(wide ? s.r * 1.12 : Math.max(1.6, Math.min(s.r, 3.4)));
    } else {
      this.ghostMesh.visible = this.focusRing.visible = false;
      this.want.set(0, 0, 10);
      this.wantDist = 74;
    }
  }

  /** loading screen: build every model and link the shaders, so the first screen opens without a hitch */
  async warm(state: FobState) {
    await this.ready;
    this.set(state, 'wall');
    await withEverythingVisible(this.scene, () => withEverythingVisible(this.ghostScene, () => this.draw()));
    pinPrograms(this.renderer);
    await gpuIdle(this.renderer);
  }

  attach(host: FobHoloHost) {
    this.host = host;
    host.el.appendChild(this.renderer.domElement);
    this.resize();
    this.ro.observe(host.el);
    this.dragYaw = 0;
    this.zoom = 1;
    this.at.copy(this.want);
    this.dist = this.wantDist * 1.25;
    cancelAnimationFrame(this.raf);
    const frame = (ts: number) => {
      this.raf = requestAnimationFrame(frame);
      if (frameDue(ts)) this.draw();
    };
    this.raf = requestAnimationFrame(frame);
  }

  detach(el: HTMLElement) {
    if (this.host?.el !== el) return;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.domElement.remove();
    this.host = null;
  }

  private resize() {
    const el = this.host?.el;
    if (!el) return;
    this.w = Math.max(1, el.clientWidth);
    this.h = Math.max(1, el.clientHeight);
    this.renderer.setSize(this.w, this.h);
    this.holo.resize(this.w, this.h);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  private readonly v = new THREE.Vector3();
  private draw() {
    const t = (performance.now() - this.t0) / 1000;
    const dt = Math.min(0.1, t - this.last);
    this.last = t;
    const { damp } = THREE.MathUtils;
    this.at.set(damp(this.at.x, this.want.x, 3.4, dt), 0, damp(this.at.z, this.want.z, 3.4, dt));
    // a narrow panel needs more distance to fit the same width
    const fit = Math.max(1, 1.5 / this.camera.aspect);
    this.dist = damp(this.dist, this.wantDist * fit * this.zoom, 3, dt);
    this.yaw = 0.5 + this.dragYaw + Math.sin(t * 0.12) * 0.12;
    const pitch = 0.68;
    this.camera.position.set(this.at.x + Math.sin(this.yaw) * Math.cos(pitch) * this.dist, Math.sin(pitch) * this.dist, this.at.z + Math.cos(this.yaw) * Math.cos(pitch) * this.dist);
    this.camera.lookAt(this.at.x, 1, this.at.z);
    this.rise += dt * 4;
    for (const m of [this.dim, this.lit, this.ghost]) m.uniforms.uTime.value = t;
    this.lit.uniforms.uRise.value = this.rise;
    this.ghost.uniforms.uRise.value = (t * 1.6) % 7;
    this.grid.material.uniforms.uFogNear.value = this.dist * 1.1;
    this.grid.material.uniforms.uFogFar.value = this.dist * 2.2;
    this.holo.setFocus(0.5);
    this.holo.render(this.scene, this.camera, t);
    // amber goes on after the monochrome grade
    this.renderer.autoClear = false;
    this.renderer.render(this.ghostScene, this.camera);
    this.renderer.autoClear = true;
    this.placePins();
  }

  private placePins() {
    if (!this.host || !this.assets || !this.state) return;
    const { v } = this;
    for (const [id, { pin, stem }] of this.host.pins) {
      const s = FOB_STRUCTURE.get(id);
      if (!pin || !stem || !s) continue;
      const lv = Math.max(s.base, this.state.levels[id] ?? 0);
      const f = focusOf(partsOf(s, this.assets), s, id === this.focus ? lv + 1 : Math.max(1, lv));
      const px = (x: number, y: number, z: number) => {
        v.set(x, y, z).project(this.camera);
        return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h];
      };
      const [gx, gy] = px(f.x, Math.min(f.h, 2), f.z);
      const [tx, ty] = px(f.x, f.h + this.dist * 0.045, f.z);
      const off = v.z > 1 || tx < -40 || tx > this.w + 40 || ty < 12 || ty > this.h;
      pin.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
      pin.style.visibility = stem.style.visibility = off ? 'hidden' : 'visible';
      stem.setAttribute('x1', gx.toFixed(1));
      stem.setAttribute('y1', gy.toFixed(1));
      stem.setAttribute('x2', tx.toFixed(1));
      stem.setAttribute('y2', ty.toFixed(1));
    }
  }
}

let shared: FobHoloView | null | undefined;
/** the one hologram, built on first use; null when the device gives it no WebGL context */
export function fobHoloView(): FobHoloView | null {
  if (shared === undefined) {
    try {
      shared = new FobHoloView();
    } catch {
      shared = null;
    }
  }
  return shared;
}
