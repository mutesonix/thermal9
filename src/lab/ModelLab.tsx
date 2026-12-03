import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildSedanV3, SEDAN_BLUEPRINT, type AssetBuildResult } from '../render/assets/sedan';
import { MaterialRegistry } from '../render/thermalShaders';

type LabShading = 'lambert' | 'whot' | 'bhot';

interface ViewportSpec {
  id: 'drone' | 'closeup' | 'side' | 'top';
  label: string;
  subtitle: string;
}

const VIEWPORTS: ViewportSpec[] = [
  { id: 'drone', label: '(a) DRONE VIEW', subtitle: '80m · 50° PITCH · 34° FOV (IN-GAME)' },
  { id: 'closeup', label: '(b) 3/4 CLOSE-UP', subtitle: 'ORBIT / ZOOM · DRAG TO INSPECT' },
  { id: 'side', label: '(c) SIDE ORTHOGRAPHIC', subtitle: 'EXACT +X PROFILE · L × H (1m GRID)' },
  { id: 'top', label: '(d) TOP ORTHOGRAPHIC', subtitle: 'EXACT +Y PLAN · W × L (1m GRID)' },
];

export function ModelLab() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const quadRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);

  const [shading, setShading] = useState<LabShading>('lambert');
  const [turntable, setTurntable] = useState(false);
  const [showRefHuman, setShowRefHuman] = useState(true);
  const [showBboxWire, setShowBboxWire] = useState(true);
  const [buildInfo, setBuildInfo] = useState<{
    width: number;
    height: number;
    length: number;
    withinTolerance: boolean;
  } | null>(null);

  // Refs for mutable state read by the 60fps loop without remounting WebGL
  const shadingRef = useRef<LabShading>(shading);
  const turntableRef = useRef<boolean>(turntable);
  const showRefHumanRef = useRef<boolean>(showRefHuman);
  const showBboxWireRef = useRef<boolean>(showBboxWire);

  shadingRef.current = shading;
  turntableRef.current = turntable;
  showRefHumanRef.current = showRefHuman;
  showBboxWireRef.current = showBboxWire;

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setScissorTest(true);
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16191b);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Studio 3-point lighting for Lambert inspection
    const hemi = new THREE.HemisphereLight(0xdce6f0, 0x262b30, 0.72);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
    keyLight.position.set(10, 16, 12);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x98b4cc, 0.55);
    rimLight.position.set(-10, 8, -10);
    scene.add(rimLight);

    // 1 m Grid (20m x 20m, 1m squares) + ground reference plane
    const gridMajor = new THREE.GridHelper(20, 20, 0x5c6870, 0x2c3338);
    gridMajor.position.y = 0.002;
    scene.add(gridMajor);

    const groundMat = new THREE.MeshLambertMaterial({ color: 0x1e2226 });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = 0;
    scene.add(groundMesh);

    // Axis markers (X=red, Y=green, Z=blue — forward is +Z)
    const axes = new THREE.AxesHelper(3.2);
    axes.position.y = 0.01;
    scene.add(axes);

    // 1.80 m Reference Human Figure (plain capsule standing at x = -1.75, z = 0, origin on ground)
    const refHumanGroup = new THREE.Group();
    const refMat = new THREE.MeshLambertMaterial({ color: 0xb88f46 });
    const refCapsule = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 1.40, 8, 14), refMat);
    refCapsule.position.set(-1.75, 0.90, 0);
    refHumanGroup.add(refCapsule);
    scene.add(refHumanGroup);

    // Build ONLY the Sedan per Blueprint 3.4 & log bounding box
    const reg = new MaterialRegistry();
    const built: AssetBuildResult = buildSedanV3(reg, { includeShadow: true, logBBox: true });
    scene.add(built.group);
    setBuildInfo({
      width: built.bbox.width,
      height: built.bbox.height,
      length: built.bbox.length,
      withinTolerance: built.withinTolerance,
    });

    // Blueprint Bounding Box wireframe overlay (4.70 L x 1.82 W x 1.45 H)
    const bpBoxGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(SEDAN_BLUEPRINT.width, SEDAN_BLUEPRINT.height, SEDAN_BLUEPRINT.length)
    );
    const bpBoxWire = new THREE.LineSegments(
      bpBoxGeo,
      new THREE.LineBasicMaterial({ color: 0xd8a24a, transparent: true, opacity: 0.72 })
    );
    bpBoxWire.position.set(0, SEDAN_BLUEPRINT.height / 2, 0);
    scene.add(bpBoxWire);

    // Cache original thermal materials & create grey Lambert materials for toggle
    const lambertBody = new THREE.MeshLambertMaterial({ color: 0x9aa3a8 });
    const lambertGlass = new THREE.MeshLambertMaterial({ color: 0x3b444b });
    const lambertTire = new THREE.MeshLambertMaterial({ color: 0x2d3134 });
    const lambertRim = new THREE.MeshLambertMaterial({ color: 0xbac2c7 });
    const lambertAccent = new THREE.MeshLambertMaterial({ color: 0x626b70 });
    const bhotMaterials = new Map<THREE.Mesh, THREE.ShaderMaterial>();
    const thermalOriginals = new Map<THREE.Mesh, THREE.Material>();

    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        thermalOriginals.set(obj, obj.material as THREE.Material);
        if (obj.material instanceof THREE.ShaderMaterial) {
          const inv = obj.material.clone();
          inv.fragmentShader = inv.fragmentShader.replace(
            'gl_FragColor = vec4(vec3(heat), alpha);',
            'gl_FragColor = vec4(vec3(1.0 - heat), alpha);'
          );
          bhotMaterials.set(obj, inv);
        }
      }
    });

    let lastAppliedShading: LabShading | null = null;
    const applyShadingMode = (mode: LabShading) => {
      if (mode === lastAppliedShading) return;
      lastAppliedShading = mode;
      scene.background = new THREE.Color(mode === 'bhot' ? 0xd2d6d8 : mode === 'whot' ? 0x141414 : 0x16191b);
      groundMat.color.setHex(mode === 'bhot' ? 0xb4b8ba : mode === 'whot' ? 0x2c2c2c : 0x1e2226);

      built.group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (mode === 'lambert') {
          if (obj.name === 'Ground_ThermalShadow') {
            obj.visible = false;
            return;
          }
          obj.visible = true;
          const n = obj.name.toLowerCase();
          if (n.includes('glass')) obj.material = lambertGlass;
          else if (n.includes('tire')) obj.material = lambertTire;
          else if (n.includes('rim')) obj.material = lambertRim;
          else if (n.includes('trim') || n.includes('underbody')) obj.material = lambertAccent;
          else obj.material = lambertBody;
        } else if (mode === 'whot') {
          obj.visible = true;
          const orig = thermalOriginals.get(obj);
          if (orig) obj.material = orig;
        } else {
          obj.visible = true;
          const inv = bhotMaterials.get(obj);
          if (inv) obj.material = inv;
        }
      });
    };

    // 4 Cameras:
    // (a) Drone View at exact in-game distance (80m), pitch (50 deg), FOV (34 deg)
    const camDrone = new THREE.PerspectiveCamera(34, 1, 2, 320);
    const pitchRad = (50 * Math.PI) / 180;
    const droneDist = 80;
    camDrone.position.set(0, Math.sin(pitchRad) * droneDist, Math.cos(pitchRad) * droneDist);
    camDrone.lookAt(0, 0.7, 0);

    // (b) 3/4 Close-Up interactive OrbitControls
    const camClose = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    camClose.position.set(4.8, 2.35, 4.9);
    const controls = new OrbitControls(camClose, renderer.domElement);
    controls.target.set(0, 0.72, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    // (c) Exact Side Orthographic (+X looking toward -X so +Z front points left or right cleanly)
    const camSide = new THREE.OrthographicCamera(-3.6, 3.6, 2.4, -0.6, 0.1, 60);
    camSide.position.set(12, 0.9, 0);
    camSide.lookAt(0, 0.9, 0);

    // (d) Exact Top Orthographic (+Y looking straight down -Y)
    const camTop = new THREE.OrthographicCamera(-3.4, 3.4, 3.4, -3.4, 0.1, 60);
    camTop.position.set(0, 14, 0);
    camTop.up.set(0, 0, -1); // +Z points down-screen (front facing downward/forward consistently)
    camTop.lookAt(0, 0, 0);

    const handleResize = () => {
      const rect = host.getBoundingClientRect();
      renderer.setSize(Math.max(320, rect.width), Math.max(240, rect.height), false);
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const renderSubView = (el: HTMLDivElement | null, cam: THREE.Camera, isOrthoSide = false, isOrthoTop = false) => {
      if (!el) return;
      const hostRect = host.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const left = Math.floor(r.left - hostRect.left);
      const bottom = Math.floor(hostRect.bottom - r.bottom);
      const w = Math.max(1, Math.floor(r.width));
      const h = Math.max(1, Math.floor(r.height));
      const aspect = w / h;

      if (cam instanceof THREE.PerspectiveCamera) {
        if (Math.abs(cam.aspect - aspect) > 0.002) {
          cam.aspect = aspect;
          cam.updateProjectionMatrix();
        }
      } else if (cam instanceof THREE.OrthographicCamera) {
        if (isOrthoSide) {
          const halfH = 1.65;
          const halfW = halfH * aspect;
          cam.left = -halfW;
          cam.right = halfW;
          cam.top = halfH;
          cam.bottom = -halfH;
          cam.position.set(12, 1.05, 0);
          cam.lookAt(0, 1.05, 0);
          cam.updateProjectionMatrix();
        } else if (isOrthoTop) {
          const halfH = 3.1;
          const halfW = halfH * aspect;
          cam.left = -halfW;
          cam.right = halfW;
          cam.top = halfH;
          cam.bottom = -halfH;
          cam.updateProjectionMatrix();
        }
      }

      renderer.setViewport(left, bottom, w, h);
      renderer.setScissor(left, bottom, w, h);
      renderer.render(scene, cam);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      applyShadingMode(shadingRef.current);
      refHumanGroup.visible = showRefHumanRef.current;
      bpBoxWire.visible = showBboxWireRef.current;

      if (turntableRef.current) {
        built.group.rotation.y += dt * 0.55;
      } else if (Math.abs(built.group.rotation.y) > 0.001) {
        built.group.rotation.y = 0;
      }

      controls.update();

      // Render all 4 synchronized viewports
      renderSubView(quadRefs.current[0], camDrone);
      renderSubView(quadRefs.current[1], camClose);
      renderSubView(quadRefs.current[2], camSide, true, false);
      renderSubView(quadRefs.current[3], camTop, false, true);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      bhotMaterials.forEach((m) => m.dispose());
      lambertBody.dispose();
      lambertGlass.dispose();
      lambertTire.dispose();
      lambertRim.dispose();
      lambertAccent.dispose();
      groundMat.dispose();
      refMat.dispose();
      reg.disposeAll();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="w-screen h-screen bg-[#0c0e10] text-[#dce2e6] flex flex-col overflow-hidden select-none">
      {/* Model Lab Top Toolbar */}
      <header className="border-b border-[#2b3136] bg-[#121619] px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-3 font-mono-tech text-xs">
          <span className="px-2 py-0.5 border border-[#c99a45] text-[#c99a45] font-bold">
            THERMAL-9 // MODEL LAB
          </span>
          <span className="font-bold">{SEDAN_BLUEPRINT.name}</span>
          <a
            href={window.location.pathname}
            className="c2-btn px-2 py-0.5 text-[11px] no-underline"
          >
            ← RETURN TO GAME
          </a>
        </div>

        {/* Bounding-box readout vs Blueprint 3.4 */}
        {buildInfo && (
          <div className="flex items-center gap-2 font-mono-tech text-[11px] px-2.5 py-1 border border-[#2b3136] bg-[#0b0d0f]">
            <span className="text-[#8a949c]">BBOX (W×H×L):</span>
            <span className="font-bold">
              {buildInfo.width.toFixed(2)} × {buildInfo.height.toFixed(2)} × {buildInfo.length.toFixed(2)} m
            </span>
            <span className="text-[#6d777f]">|</span>
            <span className="text-[#8a949c]">BP:</span>
            <span>
              {SEDAN_BLUEPRINT.width.toFixed(2)} × {SEDAN_BLUEPRINT.height.toFixed(2)} × {SEDAN_BLUEPRINT.length.toFixed(2)} m
            </span>
            <span
              className="px-1.5 py-0.2 font-bold border"
              style={{
                borderColor: buildInfo.withinTolerance ? '#5fb878' : '#c94545',
                color: buildInfo.withinTolerance ? '#5fb878' : '#c94545',
              }}
            >
              {buildInfo.withinTolerance ? 'PASS ±10%' : 'FAIL'}
            </span>
          </div>
        )}

        {/* Controls: Shading, Turntable, Reference 1.8m Figure, Blueprint Box */}
        <div className="flex items-center gap-1.5 font-mono-tech text-[11px]">
          <button
            onClick={() => setShading('lambert')}
            className={`px-2 py-1 ${shading === 'lambert' ? 'c2-btn-amber font-bold' : 'c2-btn'}`}
          >
            GREY LAMBERT
          </button>
          <button
            onClick={() => setShading('whot')}
            className={`px-2 py-1 ${shading === 'whot' ? 'c2-btn-amber font-bold' : 'c2-btn'}`}
          >
            THERMAL WHOT
          </button>
          <button
            onClick={() => setShading('bhot')}
            className={`px-2 py-1 ${shading === 'bhot' ? 'c2-btn-amber font-bold' : 'c2-btn'}`}
          >
            THERMAL BHOT
          </button>
          <button
            onClick={() => setTurntable((v) => !v)}
            className={`px-2 py-1 ${turntable ? 'c2-btn-amber font-bold' : 'c2-btn'}`}
          >
            TURNTABLE: {turntable ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowRefHuman((v) => !v)}
            className={`px-2 py-1 ${showRefHuman ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            1.8M REF: {showRefHuman ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowBboxWire((v) => !v)}
            className={`px-2 py-1 ${showBboxWire ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            BP BOX
          </button>
        </div>
      </header>

      {/* 4-View Scissor Canvas Host */}
      <div ref={canvasHostRef} className="relative flex-1 w-full h-full">
        <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 pointer-events-none z-10">
          {VIEWPORTS.map((vp, idx) => (
            <div
              key={vp.id}
              ref={(el) => {
                quadRefs.current[idx] = el;
              }}
              className="relative border border-[#2a3036]"
            >
              <div className="absolute top-2 left-2.5 bg-[#0b0d0f]/85 border border-[#2c3338] px-2 py-0.5 font-mono-tech text-[10px]">
                <span className="font-bold text-[#c99a45]">{vp.label}</span>
                <span className="ml-2 text-[#8a949c]">{vp.subtitle}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
