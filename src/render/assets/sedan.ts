import * as THREE from 'three';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';

// ============================================================================
// BLUEPRINT 3.4 — SEDAN (Side-Profile Extrusion + Narrower Greenhouse)
// Target dimensions: L = 4.70 m (Z), W = 1.82 m (X), H = 1.45 m (Y)
// Wheel radius = 0.32 m, Wheelbase = 2.80 m (z = +1.40 / -1.40)
// Body sill/beltline = 0.65 m (lower body up to ~0.88m deck/hood)
// Greenhouse: starts 1.40 m from front (z = +0.95), ends 1.00 m from rear (z = -1.35)
// Roof width = 1.25 m
// ============================================================================

export const SEDAN_BLUEPRINT = {
  name: 'Sedan (Blueprint 3.4)',
  length: 4.70,
  width: 1.82,
  height: 1.45,
  wheelRadius: 0.32,
  wheelbase: 2.80,
  tolerancePct: 10,
} as const;

export interface AssetBuildResult {
  group: THREE.Group;
  bodyGroup: THREE.Group; // Measured bounding box (excludes ground thermal shadow patch)
  bbox: { width: number; height: number; length: number };
  withinTolerance: boolean;
  blueprint: typeof SEDAN_BLUEPRINT;
}

/** Creates a LatheGeometry tire + recessed alloy rim (axis along X after rotation) */
function createTireAndRimGeos(radius: number, width: number) {
  const hw = width / 2;
  const rInner = radius * 0.58;
  // Tire cross-section profile (y = axial half-width, x = radial distance from axle)
  const tirePts = [
    new THREE.Vector2(rInner, -hw * 0.92),
    new THREE.Vector2(radius * 0.94, -hw),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(radius * 0.94, hw),
    new THREE.Vector2(rInner, hw * 0.92),
    new THREE.Vector2(rInner, -hw * 0.92),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 20);
  tireGeo.rotateZ(Math.PI / 2);

  // Recessed hubcap / alloy rim dish
  const rimPts = [
    new THREE.Vector2(0.001, -hw * 0.75),
    new THREE.Vector2(rInner * 1.02, -hw * 0.75),
    new THREE.Vector2(rInner * 1.02, hw * 0.78),
    new THREE.Vector2(rInner * 0.65, hw * 0.56),
    new THREE.Vector2(rInner * 0.28, hw * 0.72),
    new THREE.Vector2(0.001, hw * 0.72),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 16);
  rimGeo.rotateZ(Math.PI / 2);

  return { tireGeo, rimGeo };
}

/** Soft-alpha procedural oval contact / thermal shadow texture */
let cachedShadowTex: THREE.CanvasTexture | null = null;
function getVehicleShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 58);
  g.addColorStop(0, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.34)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  cachedShadowTex = new THREE.CanvasTexture(c);
  return cachedShadowTex;
}

/**
 * Helper to extrude a 2D side silhouette (drawn in X=Z_world, Y=Y_world) symmetrically along X_world.
 * Shape X maps to +Z (front of car is +Z = +2.35, rear is -Z = -2.35).
 */
function extrudeSideProfile(
  pts: [number, number][],
  totalWidth: number,
  bevel: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.05, totalWidth - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 3,
    curveSegments: 8,
  });

  // ExtrudeGeometry extrudes along +Z from shape(X, Y).
  // Center extrusion along local Z, then rotateY(-PI/2) so shape +X becomes +Z (facing +Z!) and extrusion becomes X (width).
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildSedanV3(
  reg: MaterialRegistry,
  opts?: { includeShadow?: boolean; logBBox?: boolean }
): AssetBuildResult {
  const root = new THREE.Group();
  root.name = 'Sedan_Blueprint34';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'Sedan_Body';
  root.add(bodyGroup);

  // Per-part thermal & PBR materials (abandoned engine 0.20, cold body 0.22, dark glass 0.17, tires 0.30)
  const bodyPaintMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.23,
    nvgColor: 0x3b443e,
    roughness: 0.48,
    metalness: 0.52,
    noiseScale: 0.65,
    noiseAmp: 0.04,
    solar: 0.08,
  });
  const hoodMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.20, // abandoned engine hood per blueprint 3.4
    nvgColor: 0x363f39,
    roughness: 0.45,
    metalness: 0.56,
    noiseScale: 0.7,
    noiseAmp: 0.04,
    solar: 0.09,
  });
  const trimMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.26,
    nvgColor: 0x1c211e,
    roughness: 0.82,
    metalness: 0.15,
    noiseAmp: 0.03,
  });
  const glassMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.17,
    nvgColor: 0x0e1410,
    roughness: 0.14,
    metalness: 0.88,
    noiseAmp: 0.015,
    solar: 0.04,
  });
  const tireMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.30, // wheels/tyres 0.3 per blueprint 3.4
    nvgColor: 0x161a17,
    roughness: 0.94,
    metalness: 0.04,
    noiseAmp: 0.04,
  });
  const rimMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.21,
    nvgColor: 0x525c55,
    roughness: 0.34,
    metalness: 0.82,
  });
  const lampMat: DualMaterialPair = reg.createDualMaterial({
    temp: 0.25,
    nvgColor: 0x6b776d,
    roughness: 0.22,
    metalness: 0.35,
  });

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    pair: DualMaterialPair,
    name: string,
    castShadow = true
  ) => {
    const m = new THREE.Mesh(geo, pair.thermal);
    m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    reg.bind(m, pair);
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. LOWER BODY CHASSIS — Side-profile extrusion with wheel-arch cutouts
  // Total length: z = -2.30 to +2.30 (+ bevel 0.05 -> 4.70 m exact!)
  // Body sill line = 0.65 m at bumper/belt transition, hood/trunk deck = 0.86 m
  // =========================================================================
  const lowerProfile: [number, number][] = [
    [-2.27, 0.26], // Rear bottom bumper valance
    [-1.82, 0.24], // Rear wheel-arch aft edge
    [-1.70, 0.52], // Rear wheel-arch top-back
    [-1.50, 0.63], // Rear wheel-arch apex
    [-1.30, 0.63],
    [-1.10, 0.52], // Rear wheel-arch top-front
    [-0.98, 0.22], // Rocker sill behind front arch
    [0.98, 0.22],  // Rocker sill ahead of rear arch
    [1.10, 0.52],  // Front wheel-arch top-back
    [1.30, 0.63],  // Front wheel-arch apex
    [1.50, 0.63],
    [1.70, 0.52],  // Front wheel-arch top-front
    [1.82, 0.23],  // Front splitter / valance
    [2.25, 0.27],  // Front lower bumper lip
    [2.30, 0.48],  // Front bumper nose
    [2.26, 0.65],  // Front sill / headlight line (0.65m)
    [2.12, 0.74],  // Hood nose slope
    [1.10, 0.87],  // Cowl base (base of windshield)
    [-1.32, 0.89], // Rear deck / trunk base
    [-2.16, 0.85], // Trunk trailing edge
    [-2.29, 0.72], // Tail-light ledge
    [-2.30, 0.46], // Rear bumper face
  ];
  const lowerGeo = extrudeSideProfile(lowerProfile, 1.80, 0.045);
  addMesh(bodyGroup, lowerGeo, bodyPaintMat, 'Body_LowerChassis');

  // Sculpted Hood panel (distinct thermal engine zone temp 0.20)
  const hoodProfile: [number, number][] = [
    [1.08, 0.85],
    [2.10, 0.73],
    [2.16, 0.76],
    [1.10, 0.90],
  ];
  const hoodGeo = extrudeSideProfile(hoodProfile, 1.48, 0.025);
  addMesh(bodyGroup, hoodGeo, hoodMat, 'Engine_Hood');

  // =========================================================================
  // 2. GREENHOUSE / CABIN — Narrower extruded upper cabin
  // Starts 1.40 m from front (z = +2.35 - 1.40 = +0.95)
  // Ends 1.00 m from rear (z = -2.35 + 1.00 = -1.35)
  // Roof width = 1.25 m, total height = 1.45 m
  // =========================================================================
  const cabinProfile: [number, number][] = [
    [-1.35, 0.84], // Rear window base (1.0m from rear)
    [-0.78, 1.38], // C-pillar top
    [-0.45, 1.42], // Roof rear crown
    [0.22, 1.42],  // Roof front crown (plus bevel -> 1.45 m exact!)
    [0.42, 1.37],  // Windshield header
    [0.95, 0.84],  // A-pillar base (1.4m from front)
  ];
  // Outer greenhouse pillar shell (width 1.34m at beltline, roof top crown ~1.25m)
  const cabinGeo = extrudeSideProfile(cabinProfile, 1.34, 0.04);
  // Subtle inward taper on upper cabin vertices so roof narrows cleanly to ~1.25m!
  const posAttr = cabinGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y > 0.88) {
      const t = THREE.MathUtils.clamp((y - 0.88) / 0.56, 0, 1);
      const scaleX = THREE.MathUtils.lerp(1.12, 0.93, t); // 1.50m at beltline -> 1.25m at roof!
      posAttr.setX(i, posAttr.getX(i) * scaleX);
    }
  }
  cabinGeo.computeVertexNormals();
  addMesh(bodyGroup, cabinGeo, bodyPaintMat, 'Body_Greenhouse');

  // Recessed side window glazing band (extruded slightly wider than inner recess, narrower than outer pillars)
  const glassSideProfile: [number, number][] = [
    [-1.12, 0.90],
    [-0.74, 1.32],
    [0.34, 1.32],
    [0.74, 0.90],
  ];
  const sideGlassGeo = extrudeSideProfile(glassSideProfile, 1.37, 0.015);
  const sgPos = sideGlassGeo.attributes.position;
  for (let i = 0; i < sgPos.count; i++) {
    const y = sgPos.getY(i);
    if (y > 0.90) {
      const t = THREE.MathUtils.clamp((y - 0.90) / 0.44, 0, 1);
      sgPos.setX(i, sgPos.getX(i) * THREE.MathUtils.lerp(1.10, 0.92, t));
    }
  }
  sideGlassGeo.computeVertexNormals();
  addMesh(bodyGroup, sideGlassGeo, glassMat, 'Glass_SideWindows', false);

  // Front windshield & Rear backlight glass planes flush along A/C-pillar slope
  const windshieldGeo = extrudeSideProfile(
    [
      [0.42, 1.36],
      [0.98, 0.85],
      [0.93, 0.85],
      [0.38, 1.35],
    ],
    1.22,
    0.012
  );
  addMesh(bodyGroup, windshieldGeo, glassMat, 'Glass_Windshield', false);

  const rearGlassGeo = extrudeSideProfile(
    [
      [-1.38, 0.86],
      [-0.79, 1.37],
      [-0.75, 1.36],
      [-1.33, 0.86],
    ],
    1.22,
    0.012
  );
  addMesh(bodyGroup, rearGlassGeo, glassMat, 'Glass_RearWindow', false);

  // B-pillar vertical divider on both sides
  const bPillarGeo = extrudeSideProfile(
    [
      [-0.22, 0.88],
      [-0.12, 0.88],
      [-0.16, 1.36],
      [-0.26, 1.36],
    ],
    1.39,
    0.01
  );
  const bpPos = bPillarGeo.attributes.position;
  for (let i = 0; i < bpPos.count; i++) {
    const y = bpPos.getY(i);
    if (y > 0.88) {
      const t = THREE.MathUtils.clamp((y - 0.88) / 0.48, 0, 1);
      bpPos.setX(i, bpPos.getX(i) * THREE.MathUtils.lerp(1.09, 0.91, t));
    }
  }
  bPillarGeo.computeVertexNormals();
  addMesh(bodyGroup, bPillarGeo, trimMat, 'Trim_BPillar', false);

  // =========================================================================
  // 3. TRIM DETAILS — Bumpers, Front Grille, Headlights, Tail-lights, Mirrors
  // =========================================================================
  // Front & rear dark bumper trim strips
  const frontGrilleGeo = extrudeSideProfile(
    [
      [2.26, 0.48],
      [2.33, 0.48],
      [2.31, 0.62],
      [2.24, 0.62],
    ],
    1.08,
    0.015
  );
  addMesh(bodyGroup, frontGrilleGeo, trimMat, 'Trim_FrontGrille', false);

  // Headlights (left & right corners)
  const lampGeo = extrudeSideProfile(
    [
      [2.18, 0.56],
      [2.31, 0.56],
      [2.28, 0.66],
      [2.16, 0.66],
    ],
    0.34,
    0.012
  );
  for (const side of [-1, 1]) {
    const hl = addMesh(bodyGroup, lampGeo, lampMat, side < 0 ? 'Lamp_HeadLeft' : 'Lamp_HeadRight', false);
    hl.position.x = side * 0.68;
  }

  // Rear tail-light strip
  const tailGeo = extrudeSideProfile(
    [
      [-2.33, 0.63],
      [-2.25, 0.63],
      [-2.25, 0.74],
      [-2.32, 0.74],
    ],
    1.62,
    0.012
  );
  addMesh(bodyGroup, tailGeo, lampMat, 'Lamp_TailStrip', false);

  // Side wing mirrors (aerodynamic beveled pods)
  const mirrorGeo = extrudeSideProfile(
    [
      [0.64, 0.90],
      [0.78, 0.91],
      [0.76, 1.00],
      [0.62, 0.99],
    ],
    0.16,
    0.015
  );
  for (const side of [-1, 1]) {
    const mir = addMesh(bodyGroup, mirrorGeo, bodyPaintMat, side < 0 ? 'Mirror_Left' : 'Mirror_Right', false);
    mir.position.x = side * 0.85;
  }

  // Dark underbody floor pan (so wheel wells never see hollow space)
  const underPanGeo = extrudeSideProfile(
    [
      [-2.05, 0.22],
      [2.05, 0.22],
      [2.05, 0.42],
      [-2.05, 0.42],
    ],
    1.32,
    0.02
  );
  addMesh(bodyGroup, underPanGeo, trimMat, 'Chassis_Underbody', false);

  // =========================================================================
  // 4. WHEELS — LatheGeometry tires + rims (r = 0.32 m, wheelbase = 2.80 m)
  // =========================================================================
  const wheelR = SEDAN_BLUEPRINT.wheelRadius;
  const wheelW = 0.22;
  const { tireGeo, rimGeo } = createTireAndRimGeos(wheelR, wheelW);
  const halfWheelbase = SEDAN_BLUEPRINT.wheelbase / 2; // 1.40 m
  const wheelTrackHalf = 0.78; // outer tire edge at 0.78 + 0.11 = 0.89 m -> 1.78 m total track inside 1.82 m body

  const wheelCoords: [number, number, string][] = [
    [-wheelTrackHalf, halfWheelbase, 'Wheel_FL'],
    [wheelTrackHalf, halfWheelbase, 'Wheel_FR'],
    [-wheelTrackHalf, -halfWheelbase, 'Wheel_RL'],
    [wheelTrackHalf, -halfWheelbase, 'Wheel_RR'],
  ];
  for (const [wx, wz, label] of wheelCoords) {
    const wGrp = new THREE.Group();
    wGrp.name = label;
    wGrp.position.set(wx, wheelR, wz);
    if (wx < 0) wGrp.rotation.y = Math.PI; // dish faces outward on both sides
    addMesh(wGrp, tireGeo, tireMat, `${label}_Tire`, true);
    addMesh(wGrp, rimGeo, rimMat, `${label}_Rim`, false);
    bodyGroup.add(wGrp);
  }

  // =========================================================================
  // 5. BOUNDING-BOX ASSERTION (Blueprint 3.4 tolerance ±10%)
  // =========================================================================
  bodyGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(bodyGroup);
  const size = new THREE.Vector3();
  box.getSize(size);
  // Ensure tires sit flush on y = 0 ground plane
  if (Math.abs(box.min.y) > 0.001) {
    bodyGroup.position.y -= box.min.y;
    bodyGroup.updateMatrixWorld(true);
    box.setFromObject(bodyGroup);
    box.getSize(size);
  }

  const bbox = {
    width: Number(size.x.toFixed(3)),
    height: Number(size.y.toFixed(3)),
    length: Number(size.z.toFixed(3)),
  };

  const errW = Math.abs(bbox.width - SEDAN_BLUEPRINT.width) / SEDAN_BLUEPRINT.width;
  const errH = Math.abs(bbox.height - SEDAN_BLUEPRINT.height) / SEDAN_BLUEPRINT.height;
  const errL = Math.abs(bbox.length - SEDAN_BLUEPRINT.length) / SEDAN_BLUEPRINT.length;
  const withinTolerance = errW <= 0.10 && errH <= 0.10 && errL <= 0.10;

  if (opts?.logBBox !== false) {
    console.log(
      `[ASSET BBOX] ${SEDAN_BLUEPRINT.name}: ` +
        `Actual ${bbox.length}L x ${bbox.width}W x ${bbox.height}H m | ` +
        `Blueprint ${SEDAN_BLUEPRINT.length}L x ${SEDAN_BLUEPRINT.width}W x ${SEDAN_BLUEPRINT.height}H m | ` +
        `Delta (${((bbox.length - SEDAN_BLUEPRINT.length) / SEDAN_BLUEPRINT.length * 100).toFixed(1)}%, ` +
        `${((bbox.width - SEDAN_BLUEPRINT.width) / SEDAN_BLUEPRINT.width * 100).toFixed(1)}%, ` +
        `${((bbox.height - SEDAN_BLUEPRINT.height) / SEDAN_BLUEPRINT.height * 100).toFixed(1)}%) -> ` +
        `${withinTolerance ? 'PASS' : 'FAIL'}`
    );
  }

  // =========================================================================
  // 6. GROUND CONTACT / THERMAL SHADOW PATCH (slightly cooler patch under car)
  // =========================================================================
  if (opts?.includeShadow !== false) {
    const shadowMat = reg.createDualMaterial({
      temp: 0.27, // slightly cooler "thermal shadow" under parked vehicle on 0.33 asphalt
      nvgColor: 0x0d120e,
      roughness: 0.98,
      transparent: true,
      opacity: 0.52,
      polygonOffset: true,
      alphaMap: getVehicleShadowTexture(),
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 5.25), shadowMat.thermal);
    shadowPlane.name = 'Ground_ThermalShadow';
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.015;
    reg.bind(shadowPlane, shadowMat);
    root.add(shadowPlane);
  }

  return { group: root, bodyGroup, bbox, withinTolerance, blueprint: SEDAN_BLUEPRINT };
}
