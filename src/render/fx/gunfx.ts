import * as THREE from 'three';

// ============================================================================
// GUN FX: muzzle flash + tracers, modelled on real footage
//  • Muzzle flash (A2 "birdcage"): 1–2 frame event. A white-hot core, a short forward
//    jet of glowing gas, and 4–6 narrow petals spraying sideways from the flash-hider
//    slots. Random roll + size every frame so no two shots match.
//  • Tracer (M196 / 9 mm tracer): the pyrotechnic compound burns as a tiny bright point;
//    on camera it is a long thin motion-blurred streak — hot white head, glowing body
//    that cools and thins toward the tail. Slight per-round brightness flicker.
// Both are additive, so they read white-hot on FLIR and bloom on NVG.
// ============================================================================

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d')! };
}

/** Front view of the flash: core + birdcage petals */
function starTexture() {
  const { c, g } = canvas(256);
  const cx = 128;
  g.clearRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'lighter';
  // petals (5 slots of an A2-style flash hider + one ragged extra)
  const petals = [0, 72, 144, 216, 288, 330];
  petals.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const len = i === 5 ? 70 : 112;
    g.save();
    g.translate(cx, cx);
    g.rotate(a);
    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, 'rgba(255,250,235,0.95)');
    grad.addColorStop(0.35, 'rgba(255,214,150,0.7)');
    grad.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, -9);
    g.quadraticCurveTo(len * 0.5, -5, len, 0);
    g.quadraticCurveTo(len * 0.5, 5, 0, 9);
    g.closePath();
    g.fill();
    g.restore();
  });
  // white-hot core + warm bloom
  let grad = g.createRadialGradient(cx, cx, 0, cx, cx, 46);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,240,210,0.9)');
  grad.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  grad = g.createRadialGradient(cx, cx, 0, cx, cx, 128);
  grad.addColorStop(0, 'rgba(255,190,120,0.25)');
  grad.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Side view: forward gas jet (u along the barrel axis, 0 = muzzle) */
function jetTexture() {
  const { c, g } = canvas(256);
  g.clearRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'lighter';
  // main plume: bright at the muzzle, a "Mach disk" bulge, then turbulent fade
  for (let i = 0; i < 26; i++) {
    const x = 6 + i * 9;
    const r = 18 + Math.sin(i * 0.55) * 10 + (i > 6 ? 14 : 0) * Math.exp(-(i - 9) * (i - 9) * 0.05);
    const a = Math.max(0, 0.55 - i * 0.02);
    const grad = g.createRadialGradient(x, 128, 0, x, 128, r);
    grad.addColorStop(0, `rgba(255,248,230,${a})`);
    grad.addColorStop(0.5, `rgba(255,200,130,${a * 0.6})`);
    grad.addColorStop(1, 'rgba(255,120,50,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, 128 + Math.sin(i * 1.7) * 3, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let STAR: THREE.Texture | null = null;
let JET: THREE.Texture | null = null;

/** Muzzle flash attached at the barrel tip; local +Z = shot direction. */
export function createMuzzleFlashGroup(): THREE.Group {
  STAR ??= starTexture();
  JET ??= jetTexture();
  const grp = new THREE.Group();
  const add = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false } as const;

  // Face-on burst (sprite always faces the drone camera)
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: STAR, color: 0xffffff, ...add }));
  star.scale.set(0.75, 0.75, 1);
  star.position.set(0, 0, 0.06);
  star.name = 'flashStar';
  grp.add(star);

  // Forward jet: two crossed cards along the barrel axis
  const jetGeo = new THREE.PlaneGeometry(1.0, 0.42);
  jetGeo.translate(0.5, 0, 0); // u = 0 at the muzzle
  jetGeo.rotateY(-Math.PI / 2); // +X -> +Z
  const jetMat = new THREE.MeshBasicMaterial({ map: JET, side: THREE.DoubleSide, ...add });
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(jetGeo, jetMat);
    m.rotation.z = (i * Math.PI) / 2;
    grp.add(m);
  }
  grp.visible = false;
  return grp;
}

/** Tiny additive star used for the 1-2 frame flash of a round striking hard ground */
export function createImpactFlashMaterial() {
  STAR ??= starTexture();
  return new THREE.SpriteMaterial({
    map: STAR,
    color: 0xfff2d8,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

/** Per-frame variation for a firing frame (roll, size, petal sprite spin) */
export function jitterMuzzleFlash(grp: THREE.Group, heavy = false) {
  grp.rotation.z = Math.random() * Math.PI * 2;
  const s = (heavy ? 1.35 : 1) * (0.75 + Math.random() * 0.6);
  grp.scale.set(s, s, s * (0.7 + Math.random() * 0.7));
  const star = grp.getObjectByName('flashStar') as THREE.Sprite | undefined;
  if (star) {
    (star.material as THREE.SpriteMaterial).rotation = Math.random() * Math.PI * 2;
    (star.material as THREE.SpriteMaterial).opacity = 0.75 + Math.random() * 0.25;
  }
}

// ----------------------------------------------------------------------------
// TRACERS — camera-facing, velocity-aligned motion-blur ribbons (one draw call)
// ----------------------------------------------------------------------------
const TRACER_VERT = /* glsl */ `
  attribute float aSeed;
  varying vec2 vLocal;
  varying float vSeed;
  void main() {
    vLocal = vec2(position.x * 2.0, position.z + 0.5); // x: -1..1 across, y: 0 tail .. 1 head
    vSeed = aSeed;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const TRACER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uGain;
  varying vec2 vLocal;
  varying float vSeed;
  void main() {
    float s = vLocal.x;
    float t = clamp(vLocal.y, 0.0, 1.0);
    // body fades and thins toward the tail (the burning compound cools behind the round)
    // a thin even streak: no bright blob at the head (round 17 feedback), the very tip tapers to a point
    float along = mix(0.25, 1.0, pow(t, 1.2)) * (1.0 - smoothstep(0.94, 1.0, t));
    float width = mix(0.45, 1.0, t);
    float core = exp(-s * s / (0.025 * width));
    float halo = exp(-s * s / (0.18 * width)) * 0.25;
    float flicker = 0.85 + 0.15 * sin(uTime * 90.0 + vSeed * 40.0);
    float a = (core + halo) * along * flicker * uGain;
    vec3 col = mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.97, 0.9), clamp(core, 0.0, 1.0));
    gl_FragColor = vec4(col * a, a);
  }
`;

export class TracerSystem {
  readonly mesh: THREE.InstancedMesh;
  private mat: THREE.ShaderMaterial;
  private tmpM = new THREE.Matrix4();
  private dir = new THREE.Vector3();
  private toCam = new THREE.Vector3();
  private bx = new THREE.Vector3();
  private by = new THREE.Vector3();
  private mid = new THREE.Vector3();

  constructor(private capacity = 512) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 6);
    geo.rotateX(-Math.PI / 2); // lies in local XZ, normal +Y; local Z = length
    const seeds = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) seeds[i] = Math.random();
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uGain: { value: 1.7 } },
      vertexShader: TRACER_VERT,
      fragmentShader: TRACER_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  /**
   * @param rounds world head position, velocity direction, streak length & width (metres)
   */
  update(
    camera: THREE.Camera,
    time: number,
    rounds: readonly { x: number; y: number; z: number; dx: number; dy: number; dz: number; len: number; width: number }[]
  ) {
    this.mat.uniforms.uTime.value = time;
    const n = Math.min(rounds.length, this.capacity);
    for (let i = 0; i < n; i++) {
      const r = rounds[i];
      this.dir.set(r.dx, r.dy, r.dz).normalize();
      this.mid.set(r.x, r.y, r.z).addScaledVector(this.dir, -r.len / 2);
      // face the camera around the travel axis
      this.toCam.copy(camera.position).sub(this.mid);
      this.by.copy(this.toCam).addScaledVector(this.dir, -this.toCam.dot(this.dir)).normalize();
      this.bx.crossVectors(this.by, this.dir).normalize();
      this.tmpM.makeBasis(this.bx.multiplyScalar(r.width), this.by, this.dir.clone().multiplyScalar(r.len));
      this.tmpM.setPosition(this.mid);
      this.mesh.setMatrixAt(i, this.tmpM);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
