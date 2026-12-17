import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildArena, type ArenaKind } from '../game/arena';
import { MaterialRegistry } from '../render/thermalShaders';
import { buildArenaMeshes, type ArenaMeshes } from '../render/procedural/arenaMesh';
import { loadCityKit, type CityKit } from '../render/procedural/cityKit';

/**
 * Procedural map preview (open with ?citylab=1). Rolls side-op maps from a seed and shows them in
 * WHOT / NVG with an orbit camera, so new generator rules can be checked without playing an op.
 */
export function CityLab() {
  const host = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<ArenaKind>('street');
  const [seed, setSeed] = useState(() => Number(new URLSearchParams(location.search).get('seed')) || 1234);
  const [optic, setOptic] = useState<'whot' | 'nvg'>('nvg');
  const [kit, setKit] = useState<CityKit | null>(null);
  const [info, setInfo] = useState('');
  const ctx = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; reg: MaterialRegistry; view: ArenaMeshes | null } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d0b);
    const camera = new THREE.PerspectiveCamera(50, el.clientWidth / el.clientHeight, 0.5, 2000);
    const controls = new OrbitControls(camera, renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xc8d4c4, 0x202420, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(35, 90, 30);
    scene.add(sun, sun.target);
    const reg = new MaterialRegistry();
    ctx.current = { renderer, scene, camera, controls, reg, view: null };
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      controls.update();
      sun.target.position.copy(controls.target);
      sun.position.copy(controls.target).add(new THREE.Vector3(35, 90, 30));
      renderer.render(scene, camera);
    };
    loop();
    const onResize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    addEventListener('resize', onResize);
    loadCityKit().then(setKit);
    // hooks for scripted screenshots
    (window as unknown as Record<string, unknown>).__cityLab = {
      look: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
        camera.position.set(x, y, z);
        controls.target.set(tx, ty, tz);
        controls.update();
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', onResize);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.view?.dispose();
    const L = buildArena(kind, seed);
    const t0 = performance.now();
    c.view = buildArenaMeshes(L, c.reg, kit);
    c.scene.add(c.view.group);
    c.reg.setMode(optic);
    const cx = (L.bounds.x0 + L.bounds.x1) / 2;
    const cz = (L.bounds.z0 + L.bounds.z1) / 2;
    c.camera.position.set(cx + 60, 140, cz + 120);
    c.controls.target.set(cx, 0, cz);
    let draws = 0;
    c.view.group.traverse((o) => ((o as THREE.Mesh).isMesh ? draws++ : 0));
    setInfo(`${L.blocks.filter((b) => b.kind === 'bldg').length} buildings · ${L.spawns.length} spawns · route ${L.routeLen.toFixed(0)} m · ${draws} meshes · built in ${(performance.now() - t0).toFixed(0)} ms · kit ${kit ? 'on' : 'off'}`);
    (window as unknown as Record<string, unknown>).__cityLayout = L;
  }, [kind, seed, kit]);

  useEffect(() => ctx.current?.reg.setMode(optic), [optic]);

  const btn = 'px-2 py-1 border border-green-700 text-green-300 text-xs hover:bg-green-900';
  return (
    <div className="fixed inset-0 bg-black">
      <div ref={host} className="absolute inset-0" />
      <div className="absolute top-2 left-2 flex flex-wrap gap-1 font-mono">
        {(['street', 'plaza', 'alley', 'compound'] as ArenaKind[]).map((k) => (
          <button key={k} className={btn + (k === kind ? ' bg-green-900' : '')} onClick={() => setKind(k)}>
            {k}
          </button>
        ))}
        <button className={btn} onClick={() => setSeed((s) => (s * 48271 + 11) % 2147483647)}>
          new seed
        </button>
        <button className={btn} onClick={() => setOptic((o) => (o === 'nvg' ? 'whot' : 'nvg'))}>
          {optic.toUpperCase()}
        </button>
        <span className="text-green-400 text-xs px-2 py-1">seed {seed} · {info}</span>
      </div>
    </div>
  );
}
