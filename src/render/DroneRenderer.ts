import * as THREE from 'three';
import { scanCover } from './coverScan';
import { HeavyInfected } from './heavyInfected';
import { DebrisField } from './fx/debris';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { WAVE_CONFIG, WEAPON_BY_ID, type FovMode, type OpticMode, type QualityMode } from '../config/balance';
import { SoundEngine } from '../game/audio';
import { computeEffectiveWeaponStats } from '../game/combat';
import { FLARE_BURN, FLARE_RISE, flareRadius, type GameEngine } from '../game/engine';
import { FloodWater } from './fx/floodWater';
import { SightVeil } from './fx/sightVeil';
import { FlameSystem } from './fx/flames';
import { FireFlipbook } from './fx/fireFlipbook';
import { FilmicDofPass, SceneDepthPass } from './fx/filmicDof';
import { depthOfFieldOn, onDepthOfField } from '../lens';
import { SIDE_OP_RULES, isAlley } from '../game/sideops';
import { MISSION0_CRASH, MISSION0_MODELS } from '../game/mission0';
import type { ThermalEvent } from '../game/types';
import type { Alley } from '../game/nav';
import { buildEnvironment3D, type EnvironmentHandles } from './environment';
import { buildMapFortifications, MAP_HIGHWAY_FOB } from './procedural/maps';
import { fobFortKit, loadFobAssets } from './fob/fobAssets';
import { fobModelPair, loadFobModels } from './fob/fobModels';
import { FobField, SHOW_TIME, type FobEvent } from './fob/fobField';
import { fobState, type FobState } from '../game/fobState';
import { buildSceneDressing, type DressingHandles } from './procedural/dressing';
import {
  GlbAircraft,
  GlbVehicles,
  GlbZombieHorde,
  findAlleys,
  loadBuildings,
  loadCityLayout,
  loadForest,
  loadFobProps,
  loadHumvees,
  loadStreetProps,
  site,
} from './glbWorld';
import { buildGrass } from './procedural/vegetation';
import { createImpactFlashMaterial, jitterMuzzleFlash, TracerSystem } from './fx/gunfx';
import { FireballSystem, type BallOpts } from './fireball';
import { SmokeTrailSystem } from './fx/smokeTrails';
import { VenomStreamSystem } from './fx/venomStream';
import { FX, hex } from './fx/fxPresets';
import { buildArenaMeshes, buildCivilianRig, type ArenaMeshes } from './procedural/arenaMesh';
import { createMission0Decor, type Mission0Decor } from './procedural/mission0Decor';
import { rotorWash } from './fx/rotorWash';
import { airLight } from './fx/airLight';
import { AirPass, BlastFronts } from './fx/airPass';
import { WetPass, wetness } from './fx/wetPass';
import { BlastRubble } from './fx/blastRubble';
import { VolumeBlasts, VolumePass } from './fx/volumeBlast';
import { PuffMaterial } from './fx/puffMaterial';
import { windField } from './fx/windField';
import { createWispySmokeTextures } from './fx/wispSmoke';
import { ThrownNades } from './fx/thrownNades';
import { THROW_TOTAL, throwClipTime, throwGunShift } from '../game/throwTiming';
import { CAST_NAMES, palmOf, preloadPsxHuman, spawnPsxHuman, type PsxHumanHandle } from './procedural/psxHumanRig';
import { MAP_THEMES, buildArena, type ArenaKind, type ArenaLayout } from '../game/arena';
import { buildFobDressing, type StreetDressing } from './procedural/streetDressing';
import { buildFobYard } from './procedural/fobTextures';
import { getStreetKit, loadStreetKit } from './procedural/streetKit';
import { buildDistrictAvenue } from './procedural/districtAvenue';
import { getDistrictKit, loadDistrictKit } from './procedural/districtKit';
import { DrumField, type NarrowStreet } from './procedural/districtScene';
import type { DecorPuff } from './procedural/streetAtmosphere';
import { loadMission0Layout, mission0LayoutVersion } from '../game/mission0Layout';
import { collectMaterials, gpuIdle, loadersIdle, materialSwatches, nextPaint, pinPrograms, withEverythingVisible } from './warmup';
import { getCityKit, loadCityKit } from './procedural/cityKit';
import { loadVillageKit } from './procedural/villageKit';
import { Cell } from './siteMask';
import {
  buildWeaponMeshV2,
  createArticulatedDeathRigV2,
  createBossRigV2,
  createOperatorRigV2,
  createSkinnedOperatorShell,
  createSharedModelMaterials,
  GlbModelRegistry,
  updateArticulatedDeathRig,
  ZombieHordeInstancedRenderer,
  type ArticulatedDeathRig,
  type BossRig,
  type OperatorRig,
  type SharedModelMaterials,
} from './models';
import { ViewCuller } from './viewCull';
import { IS_PHONE, LITE_RENDER } from '../game/device';
import { EventProps } from './eventProps';
import { Rainfall } from './fx/rainfall';
import { buildFobFlags } from './fob/fobFlags';
import { GlbSoldierKit, driveSoldier } from './glbSoldier';
import { addGun } from './glbWeapons';
import { FallenBodies } from './fallen';
import { BloodField } from './fx/blood';
import { tearApart, type Tear } from './fx/gore';
import { Ragdoll } from './fx/ragdoll';
import { MaterialRegistry, NvgPostShader, SUN_OFFSET, THERMAL_FLASH, THERMAL_HAZE, ThermalPostShader, type DualMaterialPair } from './thermalShaders';
import { frameDue } from '../frameCap';
import { TurretField } from './turrets';
import { TURRETS, TURRET_ORDER } from '../config/fob';

/**
 * GTAO renders the whole scene into its own depth/normal buffer with an override material, so smoke
 * sprites, fireballs, flashes and other see-through effects became solid quads there and cast black
 * occlusion boxes around every shot (Tawan, v0.20.0). Only opaque, depth-writing geometry may occlude.
 */
function aoSkipTransparent(pass: GTAOPass) {
  const p = pass as unknown as {
    scene: THREE.Scene;
    _visibilityCache: THREE.Object3D[];
    _overrideVisibility: () => void;
    _renderOverride: (renderer: THREE.WebGLRenderer, ...rest: unknown[]) => void;
  };
  // it draws the scene again for its normals, and three.js would redraw every shadow map with it: this frame's are done
  const draw = p._renderOverride;
  p._renderOverride = function (renderer, ...rest) {
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    draw.call(this, renderer, ...rest);
    renderer.shadowMap.autoUpdate = auto;
  };
  p._overrideVisibility = function () {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const any = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isLine2?: boolean; isSprite?: boolean };
      let skip = !!(any.isPoints || any.isLine || any.isLine2 || any.isSprite);
      if (!skip && any.material) {
        const mats = Array.isArray(any.material) ? any.material : [any.material];
        skip = mats.some((m) => m.transparent || !m.depthWrite || m.blending === THREE.AdditiveBlending);
      }
      if (skip) {
        o.visible = false;
        cache.push(o);
      }
    });
  };
}

interface CoolingDecal {
  obj: THREE.Object3D;
  meshes: THREE.Mesh[];
  pair: DualMaterialPair;
  age: number;
  maxAge: number;
  startTemp: number;
  endTemp: number;
  deathRig?: ArticulatedDeathRig;
}

interface KineticParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  rx: number;
  rz: number;
  life: number;
  maxLife: number;
  alignToVelocity?: boolean;
  bounced?: boolean;
  isCasing?: boolean;
  fadeOut?: boolean;
  baseScale?: number;
  /** cluster sparks: seconds until the next smoke-trail puff (undefined = no trail) */
  trail?: number;
}

interface SmokePuff {
  /** a camera-facing sprite, or for `flat` dust a sheet lying on the road */
  sprite: THREE.Sprite | THREE.Mesh;
  mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial;
  flat?: boolean;
  aspect?: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  life: number;
  maxLife: number;
  baseOpacity: number;
  /** sprite spin, rad/s */
  spin?: number;
  /** steady wind push, m/s² (smoke that leans off and drifts as it climbs) */
  windX?: number;
  windZ?: number;
  /** m/s it keeps climbing on its own warmth, until it has cooled */
  rise: number;
}

/** extra options for a smoke puff */
interface PuffOpts {
  map?: THREE.Texture;
  rot?: number;
  spin?: number;
  windX?: number;
  windZ?: number;
  /** a sheet on the ground instead of a billboard: rotor dust that races out along the road (round 9: from the
   *  drone, billboards of any texture read as balls floating over the LZ) */
  flat?: boolean;
  /** sheet stretch along its own x (streaks pointing the way it blows) */
  aspect?: number;
}

// colours of the light that scatters in smoke (fx/airLight.ts)
const GLOW_BLAST = [1, 0.6, 0.26] as const;
const GLOW_FIRE = [1, 0.43, 0.13] as const;
const GLOW_FLARE = [1, 0.16, 0.08] as const;
const GLOW_MUZZLE = [1, 0.78, 0.45] as const;

// ============================================================================
// PROCEDURAL CANVAS ALPHA TEXTURES (Organic Blood, Smoke, Craters, Footprints)
// ============================================================================
function createSplatterTexture(seed: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Directional organic central pool + jagged exit streaks + micro droplets
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  const cx = 64;
  const cy = 54;
  for (let i = 0; i <= 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const stretch = Math.sin(ang) > 0 ? 1.45 : 0.85;
    const rad = (16 + rnd() * 14) * stretch;
    const px = cx + Math.cos(ang) * rad * 0.85;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Exit-spray streaks shooting along +Y (which maps to bullet exit dir)
  for (let i = 0; i < 11; i++) {
    const spread = (rnd() - 0.5) * 1.1;
    const dist = 16 + rnd() * 42;
    const sx = cx + Math.sin(spread) * dist * 0.72;
    const sy = cy + Math.cos(spread) * dist;
    const rx = 2.0 + rnd() * 4.5;
    const ry = rx * (1.5 + rnd() * 2.1);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-spread);
    ctx.fillStyle = `rgba(255,255,255,${0.55 + rnd() * 0.42})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Fine mist droplets
  for (let i = 0; i < 18; i++) {
    const px = cx + (rnd() - 0.5) * 86;
    const py = cy + (rnd() - 0.3) * 92;
    const r = 1.2 + rnd() * 2.6;
    ctx.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.5})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function createCraterTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  // Jagged radial blast rays
  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + (i % 3) * 0.12;
    const len = 36 + (i % 4) * 7;
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(ang) * 10, 64 + Math.sin(ang) * 10);
    ctx.lineTo(64 + Math.cos(ang) * len, 64 + Math.sin(ang) * len);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

function createFootprintTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 24);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.32)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(32, 32, 14, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

/** Afterimage persistence (0 = off, higher = longer smear). Subtle, like compressed drone footage. */
const MOTION_TRAIL_DAMP = 0.62;
const _tmpVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _projVec = new THREE.Vector3();
const _viewDir = new THREE.Vector3();

// Default tactical gimbal framing: shows ALL soldiers + FOB barricades at bottom & 68m of highway kill-zone!
// Locked sensor framing (Tawan's chosen shot): oblique ~34° look over the FOB wall down the
// avenue, heading ~327°T, WFOV ~24°. Only orbit (yaw) and a narrow zoom band are user-controlled.
const DEFAULT_TARGET_X = 1.5;
const DEFAULT_TARGET_Z = -14;
const DEFAULT_YAW_RAD = 0.57;
const DEFAULT_PITCH_DEG = 34;
/** Depth of field: fully sharp within this share of the focus distance, both ways */
const SHARP_BAND = 0.17;
/** Side ops look down steeply: the street is nearly flat to the lens, so a tighter band only softens the rooftops */
const SHARP_BAND_SIDE_OP = 0.09;
/** side ops look down steeply into the alleys */
const SIDE_OP_PITCH_DEG = 68;
/** back alleys (Tawan, for Intel; every op that is played in one since): the lane is only 6 m wide, so the lens goes in this much tighter than on the other side ops */
const ALLEY_FOV_MULT = 0.6;
const DEFAULT_ZOOM_MULT = 0.7;
const ZOOM_MIN = 0.58;
const ZOOM_MAX = 0.84;

export class DroneRenderer {
  private container: HTMLElement;
  private engine: GameEngine;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private reg = new MaterialRegistry();
  private modelMats: SharedModelMaterials;
  public glbRegistry = new GlbModelRegistry();

  // Composers & Passes
  private thermalRT: THREE.WebGLRenderTarget;
  private thermalComposer: EffectComposer;
  private thermalPostPass: ShaderPass;
  private thermalDof: FilmicDofPass;
  private offDofSetting: () => void;
  private thermalAo: GTAOPass | null = null;
  private nvgAo: GTAOPass | null = null;
  private dressing: DressingHandles;
  private fortGroup: THREE.Group;
  private nvgDof: FilmicDofPass;
  private nvgComposer: EffectComposer;
  private nvgBloomPass: UnrealBloomPass;
  private nvgPostPass: ShaderPass;

  // NVG real lighting rig + pooled muzzle/explosion lights
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private irSpotLight: THREE.SpotLight;
  private irSpotTarget: THREE.Object3D;
  private muzzleLightPool: { light: THREE.PointLight; life: number }[] = [];

  // Entities & Visuals
  private operatorRigs = new Map<number, OperatorRig>();
  private bossRigs = new Map<number, BossRig>();
  private zombieHorde: ZombieHordeInstancedRenderer;
  private glbZombies: GlbZombieHorde;
  /** Tyrant / Juggernaut / Plated, and the armour that breaks off them */
  private heavies: HeavyInfected;
  private debris: DebrisField;
  private soldierKit = new GlbSoldierKit();
  private glbVehicles: GlbVehicles;
  private glbAircraft: GlbAircraft;
  private envHandles: EnvironmentHandles;
  private lastRealDt = 0.016;

  // Tactical ground overlays
  private selectionRing: THREE.Mesh;
  private rangeArcMesh: THREE.Mesh;
  private laserTargetRing: THREE.Mesh;
  private peqLaserGroup = new THREE.Group();
  private strikeMarkersGroup = new THREE.Group();

  // Dynamic visual pools
  private tracerPool: THREE.Group[] = [];
  private tracers = new TracerSystem(512);
  // Ground-impact debris (shared): low-poly rock chips / soil clods + a tiny additive impact flash
  private debrisGeo = new THREE.IcosahedronGeometry(1, 0);
  private chipMat = new THREE.MeshBasicMaterial({ color: 0x5a5a58 });
  private clodMat = new THREE.MeshBasicMaterial({ color: 0x2e2820 });
  private impactFlashMat = createImpactFlashMaterial();
  private tracerScratch: { x: number; y: number; z: number; dx: number; dy: number; dz: number; len: number; width: number }[] = [];
  private particles: KineticParticle[] = [];
  private smokePuffs: SmokePuff[] = [];
  private washTmp = new THREE.Vector3();
  private decals: CoolingDecal[] = [];
  private blastFronts!: BlastFronts;
  private thermalAir!: AirPass;
  private nvgAir!: AirPass;
  private volumes = new VolumeBlasts();
  private volumePasses: VolumePass[] = [];
  private wetPasses: WetPass[] = [];
  private rubble!: BlastRubble;
  /** blasts of this moment: whoever dies in one is thrown by it */
  private throwing: { x: number; z: number; r: number; until: number }[] = [];

  // Procedural textures
  /** torn, uneven puffs for smoke that should curl and drift (fx/wispSmoke.ts) */
  private wispTex: THREE.CanvasTexture[];
  private flatPuffGeo = new THREE.PlaneGeometry(1, 1);
  private acidSplatTex: THREE.CanvasTexture;
  private blood: BloodField;
  private fallen: FallenBodies;
  /** raw flesh at the torn ends of a body */
  private fleshPair: DualMaterialPair;
  /** bodies torn apart this frame: a barrage would otherwise fill the street with pieces at once */
  private torn = 0;
  private craterTex: THREE.CanvasTexture;
  private footprintTex: THREE.CanvasTexture;

  // Shared geometries & materials
  private tracerCoreGeo: THREE.ConeGeometry;
  private tracerHaloGeo: THREE.ConeGeometry;
  private tracerCoreMat: THREE.MeshBasicMaterial;
  private tracerHaloMat: THREE.MeshBasicMaterial;
  private casingGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.078, 6); // round 19: 40% smaller
  private casingMat = new THREE.MeshBasicMaterial({ color: 0xffd896 });
  private magGeo = new THREE.BoxGeometry(0.09, 0.30, 0.14);
  private magMat = new THREE.MeshBasicMaterial({ color: 0x3b443e });
  private sparkGeo: THREE.ConeGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private bloodDropGeo: THREE.ConeGeometry;
  private bloodDropMat: THREE.MeshBasicMaterial;
  private venomDropMat = new THREE.MeshBasicMaterial({ color: 0x9fe88f, transparent: true, opacity: 0.9 });
  private decalPlaneGeo = new THREE.PlaneGeometry(1.0, 1.0);

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private mouseNDC = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hitPoint = new THREE.Vector3();

  // Interactive Stabilized Drone Gimbal State
  private targetX = DEFAULT_TARGET_X;
  private targetZ = DEFAULT_TARGET_Z;
  private goalTargetX = DEFAULT_TARGET_X;
  private goalTargetZ = DEFAULT_TARGET_Z;
  private yawRad = DEFAULT_YAW_RAD;
  private goalYawRad = DEFAULT_YAW_RAD;
  private pitchDeg = DEFAULT_PITCH_DEG;
  private goalPitchDeg = DEFAULT_PITCH_DEG;
  private zoomMult = DEFAULT_ZOOM_MULT;
  private goalZoomMult = DEFAULT_ZOOM_MULT;

  private dragMode: 'none' | 'pan' | 'orbit' = 'none';
  private dragLastX = 0;
  private dragLastY = 0;
  private heldKeys = new Set<string>();
  private wreckSmokeTimer = 0;

  // Camera & Sensor state
  private currentOptic: OpticMode = 'whot';
  /** the mode the player picked ('cctv' renders through the NVG path with its own post) */
  private opticSel: OpticMode = 'whot';
  private currentFovMode: FovMode = 'WFOV';
  private currentQuality: QualityMode = 'HIGH';
  private currentFov = 34;
  private agcTimer = 0;
  private agcLevel = 0.28;
  private agcGain = 1.42;
  private nucCountdown = 72;
  private nucFreezeTimer = 0;

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;
  private peqLaserMat = new THREE.LineBasicMaterial({ color: 0xb8ffaa, transparent: true, opacity: 0.72 });

  // Bound event listeners
  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onContextLostBound: (e: Event) => void;

  /**
   * `assets`: resolves when the model files are downloaded; the world is built after that, and the owner then
   * calls warmUp() behind its loading screen. Without it (FX editor) the renderer loads and warms on its own.
   */
  constructor(container: HTMLElement, engine: GameEngine, private assets?: Promise<void>) {
    this.container = container;
    this.engine = engine;
    this.warming = !!assets;
    this.isSoftwareGl = detectSoftwareWebGL();

    // Procedural alpha-masked textures for organic splatters, billowing smoke & blast craters
    this.wispTex = createWispySmokeTextures();
    this.acidSplatTex = createSplatterTexture(11);
    this.craterTex = createCraterTexture();
    this.footprintTex = createFootprintTexture();

    // Razor-slim ballistic tracer needle (+Z forward, unit length 1.0 scaled per shot by b.tracerLen & b.tracerWidth)
    this.tracerCoreGeo = new THREE.ConeGeometry(0.012, 1.0, 5, 1, false);
    this.tracerCoreGeo.rotateX(Math.PI / 2);
    this.tracerHaloGeo = new THREE.ConeGeometry(0.028, 1.18, 5, 1, true);
    this.tracerHaloGeo.rotateX(Math.PI / 2);
    this.tracerCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tracerHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffe4aa,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Velocity-aligned ricochet spark needle (+Y aligned so quaternion sets direction)
    this.sparkGeo = new THREE.ConeGeometry(0.028, 0.58, 4);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Velocity-aligned drop of acid (blood has its own field: fx/blood.ts)
    this.bloodDropGeo = new THREE.ConeGeometry(0.038, 0.36, 5);
    this.bloodDropMat = new THREE.MeshBasicMaterial({
      color: 0xe6e6e6,
      transparent: true,
      opacity: 0.88,
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x181818);
    this.scene.fog = new THREE.FogExp2(0x1b1b1b, 0.0026);

    this.rain = new Rainfall(this.isSoftwareGl || IS_PHONE);
    this.scene.add(this.rain.group);

    const rect = container.getBoundingClientRect();
    const aspect = Math.max(1, rect.width) / Math.max(1, rect.height);
    this.camera = new THREE.PerspectiveCamera(34, aspect, 4, 380);
    this.camera.position.set(0, 62, 32);
    this.camera.lookAt(DEFAULT_TARGET_X, 0, DEFAULT_TARGET_Z);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !LITE_RENDER,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Phones/tablets: the scene itself renders at 640x512 anyway, so a high DPR only costs fill-rate on the final upscale
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, IS_PHONE ? 1 : LITE_RENDER ? 1.25 : 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Mandatory studio environment reflection map for NVG metallic surfaces
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // NVG Lighting Rig
    // Lower ambient, stronger key light: hard moon shadows give NVG its depth
    this.hemiLight = new THREE.HemisphereLight(0x46634d, 0x0b160d, 0.24);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xa3c9ac, 1.15);
    this.moonLight.position.copy(SUN_OFFSET);
    this.scene.add(this.moonLight.target);
    this.moonLight.castShadow = !this.isSoftwareGl;
    // 2048 is ~6 cm/texel over the 124 m frustum: already finer than a 640x512 sensor pixel
    this.moonLight.shadow.mapSize.width = 2048;
    this.moonLight.shadow.mapSize.height = 2048;
    this.moonLight.shadow.camera.near = 20;
    this.moonLight.shadow.camera.far = 260;
    // Shadow frustum follows the gimbal look point (see updateCameraAndSensors)
    const d = 62;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.03;
    this.scene.add(this.moonLight);

    this.irSpotTarget = new THREE.Object3D();
    this.irSpotTarget.position.set(0, 0, -24);
    this.scene.add(this.irSpotTarget);

    this.irSpotLight = new THREE.SpotLight(0xa3ffb0, 52, 220, Math.PI / 6.2, 0.58, 1.0);
    this.irSpotLight.position.set(0, 82, 42);
    this.irSpotLight.target = this.irSpotTarget;
    this.scene.add(this.irSpotLight);

    // Each pooled light is evaluated by every lit NVG fragment, even at intensity 0: keep the pool small
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffd7a0, 0, 45, 0.75);
      this.scene.add(pl);
      this.muzzleLightPool.push({ light: pl, life: 0 });
    }
    // Explosion flash: one shadow-casting light shared by whichever blast is freshest, so walls, cars and
    // bodies throw real shadows away from the fireball. Phones / low quality keep it unshadowed.
    this.blastLight = new THREE.PointLight(0xe6ffd8, 0, 48, 1.6);
    this.blastLight.castShadow = !this.isSoftwareGl && !LITE_RENDER && !IS_PHONE;
    this.blastLight.shadow.mapSize.set(512, 512);
    this.blastLight.shadow.camera.near = 0.5;
    this.blastLight.shadow.camera.far = 48;
    this.blastLight.shadow.bias = -0.004;
    this.blastLight.shadow.autoUpdate = false;
    this.scene.add(this.blastLight);
    // round 23b (Tawan's sketch): two narrow, low-mounted lamps on the wall, aimed far down the road, so
    // their light lands as long headlight-like tongues stretching away from the FOB
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uStrength: { value: 0 } },
      vertexShader: 'attribute float aFade; varying float vF; void main(){ vF = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uStrength; varying float vF; void main(){ float a = pow(vF, 1.6) * uStrength; gl_FragColor = vec4(vec3(1.0, 0.92, 0.78) * a, a); }',
    });
    this.fobBeam = beamMat;
    const ANGLE = 0.26;
    // [lamp x, aim x, aim z]: splayed diagonally across the front, short throw (flares stay worth using)
    // (Tawan's sketch: lamps on the two front corners, beams crossing inward into the kill-zone)
    for (const [lx, lz, tx, tz] of [[-14, -4, 0, -16], [11, -2, -4, -15]] as const) {
      const flood = new THREE.SpotLight(0xffe7c2, 0, 26, ANGLE, 0.45, 1.1);
      flood.position.set(lx, 2.8, lz);
      flood.target.position.set(tx, 0, tz);
      this.scene.add(flood, flood.target);
      this.fobFloods.push(flood);
      // the lamp head and a faint dusty beam so the light reads even before it hits anything
      const lampPos = flood.position.clone();
      const dir = flood.target.position.clone().sub(lampPos);
      const len = Math.min(dir.length(), 22);
      dir.normalize();
      const beamGeo = new THREE.ConeGeometry(Math.tan(ANGLE) * len, len, 20, 1, true);
      beamGeo.translate(0, -len / 2, 0); // apex at the lamp
      const uv = beamGeo.attributes.uv as THREE.BufferAttribute;
      const alpha = new Float32Array(uv.count);
      for (let i = 0; i < uv.count; i++) alpha[i] = uv.getY(i); // 1 at apex, 0 at the far end
      beamGeo.setAttribute('aFade', new THREE.BufferAttribute(alpha, 1));
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.copy(lampPos);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      beam.renderOrder = 9;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff4dc }));
      lamp.position.copy(lampPos);
      lamp.lookAt(flood.target.position);
      this.scene.add(beam, lamp);
      this.floodRigs.push({ flood, beam, lamp, home: [tx, tz] });
    }
    // round 23: red hand flares. Lights live in the scene for good (intensity only) like every other light
    {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.18, 'rgba(255,170,150,0.95)');
      grad.addColorStop(0.45, 'rgba(255,40,20,0.45)');
      grad.addColorStop(1, 'rgba(255,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      for (let i = 0; i < 2; i++) {
        const light = new THREE.PointLight(0xff2a14, 0, 34, 1.05);
        light.position.set(0, -50, 0);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
        sprite.visible = false;
        sprite.renderOrder = 11;
        this.scene.add(light, sprite);
        this.flarePool.push({ light, sprite, id: 0, puff: 0 });
      }
    }
    this.fireballs = new FireballSystem(this.scene);
    this.blastFronts = new BlastFronts(this.scene);
    this.smokeTrails = new SmokeTrailSystem(this.scene);
    this.venom = new VenomStreamSystem(this.scene);
    this.thrown = new ThrownNades(this.scene, this.reg);
    // round 26: molotov / napalm flames + three always-present fire lights (intensity only)
    this.flames = new FlameSystem(this.scene);
    // round 27: Tawan's filmed fire, baked into looping 32-frame atlases (public/assets/fx)
    this.firePool = new FireFlipbook(this.scene, '/assets/fx/fire_pool.jpg', 48);
    this.fireBig = new FireFlipbook(this.scene, '/assets/fx/fire_big.jpg', 40);
    this.fireSmall = new FireFlipbook(this.scene, '/assets/fx/fire_small.jpg', 64);
    this.fireEmbers = new FireFlipbook(this.scene, '/assets/fx/fire_embers.jpg', 24);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xff7a2c, 0, 20, 1.1);
      l.position.set(0, -50, 0);
      this.scene.add(l);
      this.fireLights.push(l);
    }

    // Build shared materials, 130m highway environment, and instanced zombie horde
    this.modelMats = createSharedModelMaterials(this.reg);
    this.envHandles = buildEnvironment3D(this.scene, this.reg);
    // Procedural fortification kit + seeded map layout (HESCO, jersey, tyres, sandbags)
    buildFobYard(this.scene, this.reg);
    this.fortGroup = buildMapFortifications(this.scene, this.reg, MAP_HIGHWAY_FOB, fobFortKit());
    this.dressing = buildSceneDressing(this.scene, this.reg);
    this.envHandles.fobWall.forEach((m) => (m.visible = false));
    this.envHandles.jerseyBarriers.visible = false;
    this.zombieHorde = new ZombieHordeInstancedRenderer(this.modelMats, this.reg);
    this.scene.add(this.zombieHorde.group);

    // GLB drop-in assets (zombies / city / vehicles / forest); each falls back silently
    this.glbZombies = new GlbZombieHorde(this.reg);
    this.scene.add(this.glbZombies.group);
    const small = this.isSoftwareGl || IS_PHONE;
    this.blood = new BloodField(small ? { air: 260, drops: 160, marks: 60 } : { air: 1100, drops: 620, marks: 200 }, (x, y, z, vx, vy, vz, size, alpha) =>
      this.spawnSmokePuff(x, y, z, vx, vy, vz, size * 0.3, size * 1.15, 0.5 + size * 0.22, this.currentOptic === 'nvg' ? 0x4a1512 : 0xf4f4f4, alpha)
    );
    this.scene.add(this.blood.group);
    this.fallen = new FallenBodies(this.blood, small ? 10 : 36);
    this.fleshPair = this.reg.createDualMaterial({ temp: 0.93, nvgColor: 0x7a120d, roughness: 0.62, noiseScale: 14, noiseAmp: 0.3, side: THREE.DoubleSide });
    this.debris = new DebrisField(
      (m) => m.traverse((o) => this.reg.bind(o as THREE.Mesh, o.userData.pair as DualMaterialPair)),
      (m) => m.traverse((o) => this.reg.unbind(o as THREE.Mesh)),
      small ? 70 : 320,
      (x, z, speed) => {
        if (speed > 4 && Math.random() < 0.25) this.dust(x, z, 0.25);
      }
    );
    this.scene.add(this.debris.group);
    this.debris.solid = this.solidAt;
    this.rubble = new BlastRubble(this.reg, this.debris);
    this.turretField = new TurretField(this.scene, this.reg, (type) => TURRETS[type].muzzle);
    this.heavies = new HeavyInfected(this.reg, this.debris, {
      step: (kind, x, z) => {
        if (kind === 'ARMR') return;
        this.dust(x, z, kind === 'TYR' ? 0.9 : 0.45);
        if (kind === 'TYR') this.shakeMag = Math.max(this.shakeMag, 0.12);
      },
      crack: (kind, p) => {
        const nvg = this.currentOptic === 'nvg';
        const k = kind === 'TYR' ? 1.5 : 0.8;
        for (let i = 0; i < 2; i++)
          this.spawnSmokePuff(p.x, p.y, p.z, (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 1.6, 0.25 * k, 1.1 * k, 0.7, nvg ? 0x5a6158 : 0xb4b4b4, 0.34);
      },
      thud: (kind, x, z) => {
        const k = kind === 'TYR' ? 2.2 : kind === 'JUG' ? 1.3 : 0.5;
        for (let i = 0; i < 6; i++) this.dust(x + (Math.random() - 0.5) * k * 2, z + (Math.random() - 0.2) * k * 2, k);
        if (kind !== 'ARMR') this.shakeMag = Math.max(this.shakeMag, kind === 'TYR' ? 0.7 : 0.35);
      },
      breath: (p, charging) => {
        const nvg = this.currentOptic === 'nvg';
        this.spawnSmokePuff(p.x, p.y, p.z, (Math.random() - 0.5) * 0.4, 0.5, charging ? 1.4 : 0.6, 0.14, charging ? 0.9 : 0.6, charging ? 0.7 : 0.9, nvg ? 0x6f8a6d : 0xe8e8e8, charging ? 0.38 : 0.2);
      },
    });
    this.scene.add(this.heavies.group);
    this.glbVehicles = new GlbVehicles(this.reg);
    this.glbAircraft = new GlbAircraft(this.reg);
    this.scene.add(this.glbAircraft.group);
    this.worldReady = this.loadGlbWorld().catch((e) => console.warn('[GLB] world load failed', e));

    // Tactical ground rings
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.18, 28),
      new THREE.MeshBasicMaterial({ color: 0xeef1ef, side: THREE.DoubleSide })
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.06;
    this.scene.add(this.selectionRing);

    this.rangeArcMesh = new THREE.Mesh(
      new THREE.RingGeometry(24.75, 25.1, 64, 1, Math.PI * 0.08, Math.PI * 0.84),
      new THREE.MeshBasicMaterial({ color: 0xeef1ef, transparent: true, opacity: 0.36, side: THREE.DoubleSide })
    );
    this.rangeArcMesh.rotation.x = -Math.PI / 2;
    this.rangeArcMesh.position.y = 0.05;
    this.scene.add(this.rangeArcMesh);

    this.laserTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.72, 28),
      new THREE.MeshBasicMaterial({ color: 0xeef1ef, side: THREE.DoubleSide })
    );
    this.laserTargetRing.rotation.x = -Math.PI / 2;
    this.laserTargetRing.position.y = 0.08;
    this.laserTargetRing.visible = false;
    this.scene.add(this.laserTargetRing);

    this.scene.add(this.tracers.mesh);
    this.scene.add(this.peqLaserGroup);
    this.scene.add(this.strikeMarkersGroup);

    // Post-processing pipelines (keep on-top sensor effects crisp!)
    this.thermalRT = new THREE.WebGLRenderTarget(640, 512, {
      samples: this.isSoftwareGl || IS_PHONE ? 0 : LITE_RENDER ? 2 : 4, // MSAA: clean silhouettes instead of stair-stepped edges
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: new THREE.DepthTexture(640, 512, THREE.UnsignedIntType), // read by the depth of field
    });
    this.thermalComposer = new EffectComposer(this.renderer, this.thermalRT);
    const thermalScene = new SceneDepthPass(this.scene, this.camera);
    this.thermalComposer.addPass(thermalScene);
    // round 19: ground-truth ambient occlusion (contact shading in corners, under cars, along walls); HIGH only
    if (!this.isSoftwareGl && !IS_PHONE) {
      this.thermalAo = new GTAOPass(this.scene, this.camera, 640, 512);
      this.thermalAo.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 2.0, scale: 1.0, samples: 12 });
      this.thermalAo.blendIntensity = 0.75;
      aoSkipTransparent(this.thermalAo);
      this.thermalComposer.addPass(this.thermalAo);
    }
    const thermalWet = new WetPass(thermalScene, this.camera, true, LITE_RENDER || IS_PHONE);
    this.wetPasses.push(thermalWet);
    this.thermalComposer.addPass(thermalWet);
    if (!this.isSoftwareGl && !IS_PHONE) {
      const pass = new VolumePass(this.volumes, thermalScene, this.camera, true, 640, 512);
      this.volumePasses.push(pass);
      this.thermalComposer.addPass(pass);
    }
    // Filmic depth of field: the look point is sharp, the near wall edge and the far avenue melt into bokeh
    this.thermalDof = new FilmicDofPass(thermalScene, this.camera, 640, 512);
    this.thermalComposer.addPass(this.thermalDof);
    this.thermalAir = new AirPass(this.camera, LITE_RENDER || IS_PHONE);
    this.thermalComposer.addPass(this.thermalAir);
    // Drone-video persistence: hot movers leave a faint, fast-fading smear (applied to the heat image,
    // before the palette / grain pass, so the sensor noise itself stays crisp)
    this.thermalComposer.addPass(new AfterimagePass(MOTION_TRAIL_DAMP));
    this.thermalPostPass = new ShaderPass(ThermalPostShader);
    this.thermalPostPass.uniforms.tCoc.value = this.thermalDof.cocTexture;
    this.thermalComposer.addPass(this.thermalPostPass);

    // NVG renders at the same low 640x512 sensor resolution as FLIR (soft intensified-tube look, cheap)
    const nvgRT = new THREE.WebGLRenderTarget(640, 512, {
      samples: this.isSoftwareGl || IS_PHONE ? 0 : 2,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: new THREE.DepthTexture(640, 512, THREE.UnsignedIntType),
    });
    this.nvgComposer = new EffectComposer(this.renderer, nvgRT);
    const nvgScene = new SceneDepthPass(this.scene, this.camera);
    this.nvgComposer.addPass(nvgScene);
    if (!this.isSoftwareGl && !IS_PHONE) {
      this.nvgAo = new GTAOPass(this.scene, this.camera, 640, 512);
      this.nvgAo.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 2.0, scale: 1.0, samples: 12 });
      this.nvgAo.blendIntensity = 0.9;
      aoSkipTransparent(this.nvgAo);
      this.nvgComposer.addPass(this.nvgAo);
    }
    const nvgWet = new WetPass(nvgScene, this.camera, false, LITE_RENDER || IS_PHONE);
    this.wetPasses.push(nvgWet);
    this.nvgComposer.addPass(nvgWet);
    if (!this.isSoftwareGl && !IS_PHONE) {
      const pass = new VolumePass(this.volumes, nvgScene, this.camera, false, 640, 512);
      this.volumePasses.push(pass);
      this.nvgComposer.addPass(pass);
    }
    this.nvgDof = new FilmicDofPass(nvgScene, this.camera, 640, 512);
    this.nvgComposer.addPass(this.nvgDof);
    this.nvgAir = new AirPass(this.camera, LITE_RENDER || IS_PHONE);
    this.nvgComposer.addPass(this.nvgAir);
    this.nvgBloomPass = new UnrealBloomPass(
      new THREE.Vector2(320, 256),
      0.62,
      0.55,
      0.66
    );
    this.nvgComposer.addPass(this.nvgBloomPass);
    this.nvgComposer.addPass(new AfterimagePass(MOTION_TRAIL_DAMP));
    this.nvgPostPass = new ShaderPass(NvgPostShader);
    this.nvgComposer.addPass(this.nvgPostPass);

    this.offDofSetting = onDepthOfField(() => this.applyQualityState(this.currentQuality));
    this.applyQualityState(this.engine.quality); // also applies the saved depth of field choice

    // Bind events (including RMB Pan, Shift+RMB / MMB Orbit, Wheel Zoom, WASD Pan)
    this.onResizeBound = () => this.handleResize();
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.heldKeys.delete(e.code);
    this.onContextLostBound = (e) => e.preventDefault();

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none'; // the page must not scroll/zoom under finger gestures
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onResizeBound);
    dom.addEventListener('pointercancel', this.onPointerUpBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointermove', this.onPointerMoveBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    dom.addEventListener('webglcontextlost', this.onContextLostBound);

    this.applyOpticState(this.engine.optic);
    this.handleResize();
    // Pre-link the NVG (lit) shader set once the GLB world is in, so the first switch to NVG doesn't hitch
    if (!this.assets) void this.worldReady.then(() => this.prewarmOptic(this.currentOptic === 'nvg' ? 'whot' : 'nvg'));

    if (!this.isSoftwareGl && !this.assets) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  /** Mission 0's street detail along the FOB avenue */
  private fobStreet: StreetDressing | null = null;
  private alleys: Alley[] = [];

  /**
   * Round 28: bake the scenery the horde must walk around (wrecks, street props, lamp posts, barriers,
   * building shells) into ground footprints for the engine's nav grid, and knock a breach into the
   * jersey-barrier line at every alley mouth so contacts pouring out of the alleys never walk through it.
   */
  private bakeWorldNav() {
    const hw = WAVE_CONFIG.CORRIDOR_HALF_W;
    const quads: number[][] = [];
    const box = new THREE.Box3();
    const m = new THREE.Matrix4();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const v = new THREE.Vector3();
    const inGap = (x: number, z: number) =>
      Math.abs(x) > hw - 0.6 && Math.abs(x) < hw + 2.2 && this.alleys.some((a) => Math.sign(x) === a.side && Math.abs(z - a.z) < a.halfW + 2.0);
    this.scene.updateMatrixWorld(true);
    for (const top of this.scene.children) {
      const name = top.name || '';
      const fort = name.startsWith('Fortifications');
      if (!(fort || /^(GlbVehicles|GlbStreetProps|SceneDressing|FobStreetDressing|GlbBuildings)$/.test(name))) continue;
      if (!top.visible) continue;
      top.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (!p.visible) return;
        const geo = mesh.geometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        const gb = geo.boundingBox!;
        const stamp = (world: THREE.Matrix4) => {
          box.copy(gb).applyMatrix4(world);
          const h = box.max.y - box.min.y;
          if (h < 0.5 || box.min.y > 1.2 || box.max.y < 0.2) return; // flat decals, overhead arms, buried
          if (box.max.x - box.min.x > 70 || box.max.z - box.min.z > 70) return; // ground sheets
          if (box.max.z > -3) return; // the FOB wire / yard: contacts stop there anyway
          const q: number[] = [];
          for (const [cx, cz] of [
            [gb.min.x, gb.min.z],
            [gb.max.x, gb.min.z],
            [gb.max.x, gb.max.z],
            [gb.min.x, gb.max.z],
          ]) {
            v.set(cx, gb.min.y, cz).applyMatrix4(world);
            q.push(v.x, v.z);
          }
          quads.push(q);
        };
        const inst = mesh as THREE.InstancedMesh;
        if (inst.isInstancedMesh) {
          let dirty = false;
          for (let i = 0; i < inst.count; i++) {
            inst.getMatrixAt(i, m);
            m.premultiply(inst.matrixWorld);
            if (fort) {
              v.setFromMatrixPosition(m);
              if (inGap(v.x, v.z)) {
                inst.setMatrixAt(i, zero);
                dirty = true;
                continue;
              }
            }
            stamp(m);
          }
          if (dirty) {
            inst.instanceMatrix.needsUpdate = true;
            inst.computeBoundingSphere();
          }
        } else {
          if (fort) {
            v.setFromMatrixPosition(mesh.matrixWorld);
            if (inGap(v.x, v.z)) {
              mesh.visible = false;
              return;
            }
          }
          stamp(mesh.matrixWorld);
        }
      });
    }
    if (this.narrowStreet) quads.push(...this.narrowStreet.quads);
    this.engine.setWorldNav(quads, this.alleys);
    // and what stops a round on its way there
    const scenery = this.scene.children.filter((o) => o.visible && /^(Fortifications.*|GlbVehicles|GlbStreetProps|SceneDressing|FobStreetDressing|GlbBuildings)$/.test(o.name));
    if (this.narrowStreet) {
      this.narrowStreet.group.updateMatrixWorld(true);
      scenery.push(this.narrowStreet.group);
    }
    scanCover(this.engine.cover, scenery);
  }

  // ---- the avenue of the district the FOB stands in (procedural/districtAvenue.ts)
  private narrowStreet: NarrowStreet | null = null;
  private narrowKey = '';
  private drumField: DrumField | null = null;
  /** the GLB avenue stands and its nav grid is baked */
  private avenueReady = false;

  private syncDistrict() {
    const e = this.engine;
    if (!this.avenueReady) return;
    const op = e.campaign;
    // it stays up (hidden) while a team is out on a side op
    const theme = op && op.archetype !== 'lz' ? op.archetype : null;
    const narrow = op?.rule === 'narrow';
    const key = theme ? `${theme}:${op!.zoneId}:${op!.mapSeed}:${narrow}` : '';
    if (key !== this.narrowKey) {
      this.narrowKey = key;
      const had = !!this.narrowStreet;
      this.narrowStreet?.dispose();
      this.narrowStreet = theme ? buildDistrictAvenue(theme, narrow, op!.mapSeed, this.alleys, this.reg, this.scene, (x, z) => site.get(x, z) !== Cell.Building) : null;
      if (this.narrowStreet) this.scene.add(this.narrowStreet.group);
      if (had || this.narrowStreet) this.bakeWorldNav();
      // the left lamp would burn out the wall of the first house: point it along the front of the FOB instead
      this.aimFlood(0, this.narrowStreet && narrow ? [4, -7.5] : null);
    }
    if (this.narrowStreet) {
      this.narrowStreet.group.visible = !e.sideOp;
      if (!e.sideOp) this.narrowStreet.tick?.(this.elapsed);
    }
    if (e.drums.length && !this.drumField) {
      this.drumField = new DrumField(this.reg);
      this.scene.add(this.drumField.group);
    }
    this.drumField?.sync(e.sideOp && e.sideOp.id !== 'drums' ? [] : e.drums);
  }

  private async loadGlbWorld() {
    if (this.assets) await this.assets;
    // Each asset fails soft on its own so one bad file never blocks the others
    const soft = <T,>(p: Promise<T>, what: string) => {
      this.loadTotal++;
      this.emitLoad();
      return p
        .catch((err) => {
          console.warn(`[GLB] ${what} skipped`, err);
          return null;
        })
        .finally(() => {
          this.loadDone++;
          this.loadLabel = what;
          this.emitLoad();
        });
    };
    // round 30: city kit for the procedural side-op maps, loaded in the background (not on the loading screen)
    void loadStreetKit().catch((err) => console.warn('[GLB] street kit skipped', err));
    void loadCityKit().catch((err) => console.warn('[GLB] city kit skipped', err));
    // Ground layout is order-dependent (site mask): city roads -> buildings -> vegetation
    const groundChain = (async () => {
      const city = await soft(loadCityLayout(this.scene, this.reg), 'city');
      const buildings = await soft(loadBuildings(this.scene, this.reg), 'buildings');
      // round 28: alleys between the buildings, kept clear of trees (forest reads the site mask next)
      if (buildings) this.alleys = findAlleys();
      // Mobile: the 40 MB forest pack and dense grass are the main memory/thermal hogs on iPhone Safari
      const [forest] = await Promise.all([
        IS_PHONE ? Promise.resolve(null) : soft(loadForest(this.scene, this.reg), 'forest'),
        soft(Promise.resolve().then(() => buildGrass(this.scene, this.reg, site, { count: this.isSoftwareGl || IS_PHONE ? 5000 : LITE_RENDER ? 12000 : 26000 })), 'grass'),
      ]);
      return { city, buildings, forest };
    })();
    const [, , , , ground, props] = await Promise.all([
      soft(this.glbZombies.load(), 'zombies'),
      soft(this.soldierKit.load(), 'soldier'),
      soft(this.glbVehicles.load(), 'vehicles'),
      soft(this.glbAircraft.load(), 'a10'),
      groundChain,
      LITE_RENDER ? Promise.resolve(null) : soft(loadStreetProps(this.scene, this.reg), 'street props'),
      soft(loadHumvees(this.scene, this.reg), 'humvee').then((h) => {
        if (h) this.envHandles.mrap.visible = false;
        return h;
      }),
      soft(loadFobProps(this.scene, this.reg), 'fob props').then((p) => {
        if (p?.tents) this.envHandles.tent.forEach((m) => (m.visible = false));
        this.scene.add(buildFobFlags(this.reg));
        return p;
      }),
      soft(this.heavies.load(), 'large infected'),
      soft(this.turretField.load(), 'turrets'),
      !this.isSoftwareGl && !IS_PHONE ? soft((async () => {
            for (const k of ['he', 'grenade', 'cluster', 'thermo'] as const) await this.volumes.load(k, `/fx/blast-${k}.vol`, this.renderer);
          })(), 'blast volumes') : Promise.resolve(null),
      soft(
        loadVillageKit().then((k) => {
          // built when a narrow district starts: have its textures on the GPU before that
          for (const piece of [...(k?.houses.values() ?? []), ...(k?.props.values() ?? [])])
            for (const { material } of piece.parts) {
              const map = (material as THREE.MeshStandardMaterial).map;
              if (map) this.renderer.initTexture(map);
            }
          return k;
        }),
        'village'
      ),
      soft(
        loadDistrictKit().then((k) => {
          for (const piece of k?.values() ?? [])
            for (const { material } of piece.parts) {
              const map = (material as THREE.MeshStandardMaterial).map;
              if (map && !IS_PHONE) this.renderer.initTexture(map);
            }
          return k;
        }),
        'districts'
      ),
    ]);
    const { city, forest } = ground;
    if (this.disposed) return;
    const fobAssets = await loadFobAssets().catch((err) => (console.warn('[GLB] FOB structures skipped', err), null));
    if (this.disposed) return;
    if (fobAssets) {
      this.fobField = new FobField(this.reg, fobAssets);
      this.scene.add(this.fobField.group);
      this.syncFobUpgrades(0);
    }
    const fobModels = await loadFobModels();
    if (this.disposed) return;
    // same layout again, now with the modelled gabions and sandbags in the kit
    this.fortGroup.traverse((o) => this.reg.unbind(o as THREE.Mesh));
    this.fortGroup.removeFromParent();
    this.fortGroup = buildMapFortifications(this.scene, this.reg, MAP_HIGHWAY_FOB, fobFortKit());
    const [barrel] = fobModels.barrel;
    if (barrel) this.dressing.dressBarrels(barrel.parts[0].geometry, fobModelPair(this.reg, 'barrel', barrel));
    const kit = await loadStreetKit().catch(() => null);
    if (this.disposed) return;
    this.glbVehicles.populate(this.scene, kit, this.alleys);
    if (kit) {
      this.fobStreet = buildFobDressing(this.reg, kit, {
        halfW: WAVE_CONFIG.CORRIDOR_HALF_W,
        buildings: ground.buildings,
        alleys: this.alleys,
        free: (x, z, r) => site.get(x, z) !== Cell.Building && site.get(x + r, z) !== Cell.Building && site.get(x - r, z) !== Cell.Building && !this.glbVehicles.near(x, z, r + 0.6),
      });
      this.scene.add(this.fobStreet.group);
    }
    if (this.glbVehicles.ready) {
      // GLB wrecks take the procedural sedans' / trucks' spots (see GlbVehicles.populate)
      this.envHandles.proceduralVehicles.forEach((v) => (v.visible = false));
    }
    if (city) {
      // The GLB avenue IS the kill-zone road now: drop the flat procedural asphalt, shoulders & paint
      this.envHandles.corridorSurfaces.forEach((m) => (m.visible = false));
    }
    void props;
    this.bakeWorldNav();
    this.avenueReady = true;
    if (forest) {
      this.envHandles.proceduralTrees.forEach((m) => (m.visible = false));
    }
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__thermal = { scene: this.scene, camera: this.camera, renderer: this.renderer, r: this };
    }
    // Pre-compile every new material now instead of hitching mid-wave (with a loading screen, warmUp() does it)
    if (!this.isSoftwareGl && !this.assets) {
      try {
        await this.renderer.compileAsync(this.scene, this.camera);
      } catch {
        /* optional */
      }
    }
  }

  /** Resolves when every GLB pack has loaded (or failed soft) and shaders are compiled */
  public worldReady: Promise<void> = Promise.resolve();
  private loadTotal = 0;
  private loadDone = 0;
  private loadLabel = '';
  private loadListeners = new Set<(p: { done: number; total: number; label: string }) => void>();
  public onLoadProgress(fn: (p: { done: number; total: number; label: string }) => void) {
    this.loadListeners.add(fn);
    fn({ done: this.loadDone, total: this.loadTotal, label: this.loadLabel });
    return () => this.loadListeners.delete(fn);
  }
  private emitLoad() {
    const p = { done: this.loadDone, total: this.loadTotal, label: this.loadLabel };
    this.loadListeners.forEach((fn) => fn(p));
  }

  // Public Gimbal Controls (callable from HUD buttons & hotkeys)
  public nudgeOrbit(deltaDeg: number) {
    const rad = deltaDeg * (Math.PI / 180);
    this.goalYawRad = THREE.MathUtils.clamp(this.goalYawRad + rad, -0.74, 0.74);
  }

  public nudgePitch(deltaDeg: number) {
    this.goalPitchDeg = THREE.MathUtils.clamp(this.goalPitchDeg + deltaDeg, 34, 70);
  }

  public nudgePan(dx: number, dz: number) {
    this.goalTargetX = THREE.MathUtils.clamp(this.goalTargetX + dx, -22, 22);
    this.goalTargetZ = THREE.MathUtils.clamp(this.goalTargetZ + dz, -85, 6);
  }

  public resetCamera() {
    this.goalTargetX = DEFAULT_TARGET_X;
    this.goalTargetZ = DEFAULT_TARGET_Z;
    this.goalYawRad = DEFAULT_YAW_RAD;
    this.goalPitchDeg = DEFAULT_PITCH_DEG;
    this.goalZoomMult = DEFAULT_ZOOM_MULT;
  }

  // ---------------------------------------------------------------- warm-up behind the loading screen
  /** true while a loading screen covers the canvas: no frames are drawn behind it, all power goes to loading */
  private warming = false;
  /** the player chose not to wait (dead connection): draw now and drop the warm-up steps that are left */
  public skipWarmUp() {
    this.warming = false;
    this.warmSkipped = true;
  }
  private warmSkipped = false;
  /** Mission 0's scene, built and uploaded during loading, waiting for the mission to start */
  private warmMission0: { view: NonNullable<DroneRenderer['arenaView']>; objects: THREE.Object3D[]; layout: number } | null = null;

  /**
   * Build and draw once, off screen, everything a fight can show: the FOB field, all infected / boss / turret
   * bodies, every effect material, Mission 0 and one side-op map of each kind, in both sensor pipelines.
   * After this no shader has to link and no big texture has to upload while the player is in control.
   */
  public async warmUp(characters: readonly string[], onStep: (done: number, total: number) => void) {
    const scene = this.scene;
    const sideOps: ArenaKind[] = ['alley', 'street', 'plaza', 'compound'];
    const total = 5 + sideOps.length;
    let done = 0;
    // each step fails soft: a warm-up problem may cost a hitch later, never the game
    const step = async (what: string, fn: () => void | Promise<void>) => {
      if (this.disposed || this.warmSkipped) return;
      onStep(done, total);
      await nextPaint();
      const t0 = performance.now();
      try {
        await fn();
      } catch (e) {
        console.warn(`[warmup] ${what} skipped`, e);
      }
      console.info(`[warmup] ${what}: ${Math.round(performance.now() - t0)} ms, ${this.renderer.info.programs?.length ?? 0} programs`);
      onStep(++done, total);
    };
    /** build something into the scene and return the objects it added */
    const added = <T,>(build: () => T): [T, THREE.Object3D[]] => {
      const before = new Set(scene.children);
      const out = build();
      return [out, scene.children.filter((o) => !before.has(o))];
    };
    const optics: OpticMode[] = ['whot', 'nvg'];

    const nDecals = this.decals.length;
    const bench = new THREE.Group();
    let dropSwatches = () => {};
    try {
      await step('characters', async () => {
        await Promise.all([loadMission0Layout(), loadCityKit(), loadStreetKit(), loadDistrictKit(), ...[...new Set([...characters, ...CAST_NAMES])].map(preloadPsxHuman)]);
      });
      await step('mission 0 scene', async () => {
        // phones: too little memory to hold a second scene
        if (IS_PHONE) return;
        const idle = loadersIdle();
        const [view, objects] = added(() => this.buildArenaView(buildArena('mission0', 0), true));
        await idle;
        for (const o of objects) scene.remove(o);
        this.warmMission0 = { view, objects, layout: mission0LayoutVersion() };
      });
      await step('fob field', async () => {
        this.syncOperators(0);
        this.glbZombies.fillPool(this.isSoftwareGl || IS_PHONE ? 40 : 126, this.isSoftwareGl || IS_PHONE ? 2 : 8);
        this.heavies.fillPool(this.isSoftwareGl || IS_PHONE ? { TYR: 1, JUG: 1, ARMR: 2 } : { TYR: 1, JUG: 3, ARMR: 10 });
        for (const m of this.heavies.swatches()) bench.add(m);
        // things the game only builds when they first appear
        for (const type of ['TYR', 'JUG'] as const) bench.add(createBossRigV2(type, this.modelMats, this.reg).root);
        for (const type of TURRET_ORDER) {
          const rig = this.turretField.build(type);
          rig.flash.visible = true;
          bench.add(rig.root);
        }
        this.rain.show(1);
        this.spawnCoolingDecal(0, -20, 1, 0.7, 0.2, 30, this.craterTex, 0, 0x14130f);
        this.spawnCoolingCorpse(0, -20, 1, 0, 1, false);
        const swatches = materialSwatches([...collectMaterials(this), ...(this.fobField?.materials ?? []), new PuffMaterial({ map: this.wispTex[0], transparent: true, depthWrite: false })]);
        dropSwatches = swatches.dispose;
        bench.add(swatches.group);
        scene.add(bench);
        // real explosions: their shock rings, debris and smoke ribbons are only built when one goes off
        for (const o of optics) {
          this.applyOpticState(o);
          for (const variant of ['grenade', 'he', 'cluster', 'thermo'] as const)
            this.spawnExplosionFx({ type: 'explosion', x: 0, y: 0.3, z: -25, radius: 5, heavy: true, variant }, o === 'nvg');
          this.blood.burst(0, 1, -25, 0, 1, 1);
          for (let i = 0; i < 3; i++) this.syncParticlesAndDecals(0.03);
          await this.warmFrame(o);
        }
        // let them burn out (at 20 fps of game time) so nothing is left on the field
        for (let i = 0; i < 400; i++) this.syncParticlesAndDecals(0.05);
        this.blastFronts.clear();
        this.volumes.clear();
        this.throwing.length = 0;
        this.debris.clear();
        this.blood.clear();
        windField.clear();
        airLight.clear();
      });
      // the rest is drawn together with the field: infected and effects need their shaders under those lights too
      await step('mission 0 shaders', async () => {
        const m0 = this.warmMission0;
        if (!m0) return;
        scene.add(...m0.objects);
        try {
          await this.warmFrame('whot');
        } finally {
          for (const o of m0.objects) scene.remove(o);
        }
      });
      for (const kind of sideOps) {
        await step(`side op ${kind}`, async () => {
          const arena = buildArena(kind, 1);
          arena.theme = MAP_THEMES[sideOps.indexOf(kind) % MAP_THEMES.length];
          const [view, objects] = added(() => this.buildArenaView(arena, true));
          try {
            for (const o of optics) await this.warmFrame(o, objects);
          } finally {
            view.meshes.dispose();
            view.civ?.dispose();
            for (const o of objects) scene.remove(o);
          }
        });
      }
      await step('clean up', () => undefined);
    } finally {
      dropSwatches();
      bench.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) this.reg.unbind(o as THREE.Mesh);
      });
      scene.remove(bench);
      while (this.decals.length > nDecals) this.removeOldestDecal();
      this.applyOpticState(this.engine.optic);
      this.warming = false;
    }
  }

  /** One real frame through a sensor's whole post chain (the loading screen covers it), nothing hidden or culled */
  private async warmFrame(mode: OpticMode, only?: readonly THREE.Object3D[]) {
    if (this.isSoftwareGl || this.disposed) return;
    const r = this.renderer;
    const comp = mode === 'nvg' ? this.nvgComposer : this.thermalComposer;
    this.applyOpticState(mode);
    this.thermalAir.enabled = this.nvgAir.enabled = true; // off when nothing burns, but it has to link now
    for (const p of this.wetPasses) p.enabled = true; // off when it is dry
    for (const p of this.volumePasses) {
      p.warm = true;
      p.update();
    }
    await withEverythingVisible(this.scene, async () => {
      // link in parallel first (the page stays alive), against the buffer the real frames are drawn into
      const prev = r.getRenderTarget();
      r.setRenderTarget(comp.readBuffer);
      const linked = r.compileAsync(this.scene, this.camera);
      r.setRenderTarget(prev);
      await linked;
      // then the real draw: catches what compile() cannot know (shadow and AO variants) and uploads textures
      comp.render(0);
    }, only);
    for (const p of this.volumePasses) {
      p.warm = false;
      p.update();
    }
    pinPrograms(r);
    await gpuIdle(r);
  }

  private prewarmOptic(mode: OpticMode) {
    if (this.isSoftwareGl || this.disposed) return;
    const keep = this.currentOptic;
    try {
      this.applyOpticState(mode);
      // compile() keys programs on a slightly different light/shadow state than a real frame, so draw
      // one real off-screen frame into the composer's own buffer instead (exact same program keys).
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget((mode === 'nvg' ? this.nvgComposer : this.thermalComposer).readBuffer);
      const n0 = this.renderer.info.programs?.length ?? 0;
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(prev);
      // ...and run that composer's post chain once off-screen so its passes (bloom, trail, tube) link too
      const comp = mode === 'nvg' ? this.nvgComposer : this.thermalComposer;
      comp.renderToScreen = false;
      comp.render(0);
      comp.renderToScreen = true;
      console.info(`[GL] prewarmed ${mode}: +${(this.renderer.info.programs?.length ?? 0) - n0} programs`);
      this.renderer.setRenderTarget(prev);
    } finally {
      this.applyOpticState(keep);
    }
  }

  private applyOpticState(sel: OpticMode) {
    this.opticSel = sel;
    const cctv = sel === 'cctv';
    const mode: OpticMode = cctv ? 'nvg' : sel;
    this.currentOptic = mode;
    this.reg.setMode(mode);
    this.nvgPostPass.uniforms.uCctv.value = cctv ? 1 : 0;
    const isNvg = mode === 'nvg';
    this.thermalPostPass.uniforms.uInvert.value = mode === 'bhot' ? 1.0 : 0.0;

    // Tune droplet / tracer color contrast for FLIR vs NVG
    this.bloodDropMat.color.setHex(isNvg ? 0x202b22 : 0xf2f2f2);

    if (isNvg) {
      this.scene.background = new THREE.Color(0x030804);
      this.scene.fog = new THREE.FogExp2(0x030804, 0.0038);
      this.moonLight.visible = true;
      this.hemiLight.visible = true;
      this.irSpotLight.visible = true;
      // CCTV has no IR illuminator (intensity, not visibility: toggling a light recompiles every program)
      this.irSpotLight.intensity = cctv ? 0 : 52;
      for (const fl of this.fobFloods) fl.intensity = cctv ? 1400 : 500;
      this.fobBeam.uniforms.uStrength.value = cctv ? 0.16 : 0.08;
    } else {
      this.fobBeam.uniforms.uStrength.value = 0; // FLIR doesn't see visible light
      this.scene.background = new THREE.Color(0x1a1a1a);
      this.scene.fog = new THREE.FogExp2(0x1c1c1c, 0.0025);
      // The sun light stays on in FLIR: thermal materials ignore its colour but read its shadow map
      this.moonLight.visible = true;
      this.hemiLight.visible = false;
      this.irSpotLight.visible = false;
    }
    this.applyNight();
  }

  // ---------------------------------------------------------------- special nights
  private currentNight: 'CLEAR' | 'FOG' | 'RAIN' | 'BLACKOUT' | 'JAMMED' = 'CLEAR';
  private rain!: Rainfall;

  private applyNight() {
    const night = this.engine.night;
    this.currentNight = night;
    const isNvg = this.currentOptic === 'nvg';
    const fog = this.scene.fog as THREE.FogExp2 | null;
    if (fog) {
      // Ground fog chokes the sensor to ~40 m; rain washes contrast out over distance
      const base = isNvg ? 0.0038 : 0.0025;
      fog.density = night === 'FOG' ? (isNvg ? 0.034 : 0.026) : night === 'RAIN' ? (isNvg ? 0.011 : 0.0085) : base;
      if (night === 'FOG') fog.color.setHex(isNvg ? 0x16241a : 0x4a4a4a);
      if (night === 'RAIN') fog.color.setHex(isNvg ? 0x0c140e : 0x2e2e2e);
      if (this.scene.background instanceof THREE.Color && night !== 'CLEAR') this.scene.background.copy(fog.color);
    }
    // FLIR materials ignore scene.fog: drive the shared thermal haze uniform instead
    THERMAL_HAZE.value.set(night === 'FOG' ? 0.032 : night === 'RAIN' ? 0.012 : 0, night === 'FOG' ? 0.46 : 0.28, night === 'RAIN' ? 0.28 : 0);
  }

  /** rain and wind follow the night and the storm event; eased, so a storm never snaps on */
  private updateWeather(dt: number) {
    const e = this.engine;
    const paused = e.pausedByModal;
    const night = e.night === 'RAIN' ? 1 : 0;
    const gale = e.stormLevel();
    const to = Math.max(gale, night * 0.55);
    windField.storm = to > windField.storm ? Math.min(to, windField.storm + dt * 0.4) : Math.max(to, windField.storm - dt * 0.25);
    const wet = Math.max(gale, night * 0.6);
    this.rain.update(paused ? 0 : dt, wet, this.currentOptic === 'nvg', { x: this.targetX, z: this.targetZ });
    if (!paused) wetness.update(dt, wet);
    const team = e.operators;
    if (gale > 0 && team.length) {
      const mid = (k: 'x' | 'z') => team.reduce((sum, o) => sum + o[k], 0) / team.length;
      wetness.seen.set(mid('x'), mid('z'), e.weatherMods().sensorRange);
    } else wetness.seen.set(0, 0, 1e4);
    SoundEngine.setWeather(paused ? wet * 0.35 : wet, paused ? 0 : windField.storm);
  }

  private applyQualityState(q: QualityMode) {
    this.currentQuality = q;
    const high = q === 'HIGH' && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = high;
    this.moonLight.castShadow = high;
    this.nvgBloomPass.enabled = high;
    if (this.thermalAo) this.thermalAo.enabled = high;
    if (this.nvgAo) this.nvgAo.enabled = high;
    this.thermalDof.enabled = this.nvgDof.enabled = high && depthOfFieldOn();
    this.thermalPostPass.uniforms.uDof.value = this.thermalDof.enabled ? 1 : 0;

    // Both presets keep the 640x512 uncooled-sensor look (soft, compressed downlink feel);
    // HIGH adds real-time shadows, bloom and depth of field on top.
    const tw = 640;
    const th = 512;
    this.thermalRT.setSize(tw, th);
    this.thermalPostPass.uniforms.uResolution.value.set(tw, th);
  }

  public handleResize() {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    // NVG composer stays at its fixed 640x512 sensor resolution and is upscaled to the canvas
    this.nvgPostPass.uniforms.uResolution.value.set(640, 512);
  }

  private screenToGround(e: PointerEvent): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    return this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint) !== null;
  }

  // ---------------------------------------------------------------- touch gestures
  // 1 finger  : tap / hold / drag = IR designator & strike placement (same as left mouse)
  // 2 fingers : pinch = zoom, drag = pan the gimbal, twist = orbit
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; midX: number; midY: number; ang: number } | null = null;

  private pinchState() {
    const [a, b] = [...this.touches.values()];
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      ang: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  private handleTouchDown(e: PointerEvent): boolean {
    if (e.pointerType !== 'touch') return false;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size === 2) {
      // Second finger: cancel the designator press and start a camera gesture
      this.engine.onPointerUp();
      this.pinch = this.pinchState();
      return true;
    }
    return this.touches.size > 2;
  }

  private handleTouchMove(e: PointerEvent): boolean {
    if (e.pointerType !== 'touch' || !this.touches.has(e.pointerId)) return false;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size < 2 || !this.pinch) return false;
    const now = this.pinchState();
    const prev = this.pinch;
    this.pinch = now;
    if (prev.dist > 10 && now.dist > 10) {
      this.goalZoomMult = THREE.MathUtils.clamp(this.goalZoomMult * (prev.dist / now.dist), 0.55, 1.38);
    }
    const dx = now.midX - prev.midX;
    const dy = now.midY - prev.midY;
    const panScale = 0.085 * this.goalZoomMult;
    const cosY = Math.cos(this.yawRad);
    const sinY = Math.sin(this.yawRad);
    this.goalTargetX = THREE.MathUtils.clamp(this.goalTargetX + (-dx * cosY - dy * sinY) * panScale, -22, 22);
    this.goalTargetZ = THREE.MathUtils.clamp(this.goalTargetZ + (dx * sinY - dy * cosY) * panScale, -85, 6);
    let dAng = now.ang - prev.ang;
    dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    this.goalYawRad = THREE.MathUtils.clamp(this.goalYawRad - dAng, -0.74, 0.74);
    return true;
  }

  private handleTouchUp(e: PointerEvent): boolean {
    if (e.pointerType !== 'touch') return false;
    const wasGesture = this.touches.size >= 2 || this.pinch !== null;
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
    // Lifting the 2nd finger must not fire a designator release for the 1st
    return wasGesture;
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.handleTouchDown(e)) return;
    // Middle-click OR Shift+Right-click OR Alt+Left-click => Orbit/Tilt Gimbal
    if (e.button === 1 || (e.button === 2 && e.shiftKey) || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      this.dragMode = 'orbit';
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      return;
    }
    // Right-click drag => Pan Gimbal across FOB & Highway
    if (e.button === 2) {
      e.preventDefault();
      this.dragMode = 'pan';
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      return;
    }
    // Left-click => IR Laser Designator or Call Strike
    if (e.button === 0 && this.screenToGround(e)) {
      this.engine.onPointerDown(this.hitPoint.x, this.hitPoint.z);
    }
  }

  private handlePointerMove(e: PointerEvent) {
    if (this.handleTouchMove(e)) return;
    if (this.dragMode === 'pan') {
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      const panScale = 0.085 * this.goalZoomMult;
      const cosY = Math.cos(this.yawRad);
      const sinY = Math.sin(this.yawRad);
      // Drag moves ground naturally relative to current camera yaw
      const worldDx = (-dx * cosY - dy * sinY) * panScale;
      const worldDz = (dx * sinY - dy * cosY) * panScale;
      this.goalTargetX = THREE.MathUtils.clamp(this.goalTargetX + worldDx, -22, 22);
      this.goalTargetZ = THREE.MathUtils.clamp(this.goalTargetZ + worldDz, -85, 6);
      return;
    }
    if (this.dragMode === 'orbit') {
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.goalYawRad = THREE.MathUtils.clamp(this.goalYawRad - dx * 0.0055, -0.74, 0.74);
      this.goalPitchDeg = THREE.MathUtils.clamp(this.goalPitchDeg + dy * 0.16, 34, 70);
      return;
    }

    if (this.screenToGround(e)) {
      this.engine.setLaserCoords(this.hitPoint.x, this.hitPoint.z);
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (this.handleTouchUp(e)) return;
    if (this.dragMode !== 'none') {
      this.dragMode = 'none';
    }
    if (e.button === 0) {
      this.engine.onPointerUp();
    }
  }

  private handleWheel(e: WheelEvent) {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.08 : 0.92;
    this.goalZoomMult = THREE.MathUtils.clamp(this.goalZoomMult * factor, 0.55, 1.38);
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (this.engine.pausedByModal) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'BracketLeft', 'BracketRight'].includes(e.code)) {
      this.heldKeys.add(e.code);
    } else if (e.code === 'KeyC') {
      this.resetCamera();
    }
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame((ts) => {
        if (frameDue(ts)) this.tick();
        else this.scheduleNextFrame();
      });
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  /** true while a full-screen front-end page (menus, base, city map) covers the battlefield: skip drawing */
  public suspended = false;

  private tick() {
    if (this.disposed) return;
    if (this.suspended || this.warming) {
      this.lastTime = performance.now();
      this.frameId = window.setTimeout(() => this.tick(), 200) as unknown as number;
      return;
    }
    const now = performance.now();
    const realDt = Math.min(0.06, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += realDt;
    this.lastRealDt = realDt;

    // Step 30Hz simulation
    this.engine.advanceFrame(realDt);

    // Sync optic/quality/fov modes
    if (this.opticSel !== this.engine.optic || this.currentNight !== this.engine.night) {
      this.applyOpticState(this.engine.optic);
    }
    this.updateWeather(realDt);
    if (this.currentQuality !== this.engine.quality) {
      this.applyQualityState(this.engine.quality);
    }
    this.currentFovMode = this.engine.fovMode;

    // Periodic NUC thermal calibration freeze (every 65-90s for 0.18s in WHOT/BHOT)
    if (this.currentOptic !== 'nvg' && this.engine.phase === 'COMBAT') {
      if (this.nucFreezeTimer > 0) {
        this.nucFreezeTimer -= realDt;
        if (this.nucFreezeTimer <= 0) {
          this.engine.nucActive = false;
          this.engine.notifyUI(true);
        }
        this.scheduleNextFrame();
        return;
      }
      this.nucCountdown -= realDt;
      if (this.nucCountdown <= 0) {
        this.nucFreezeTimer = 0.18;
        this.nucCountdown = 68 + Math.random() * 25;
        this.engine.nucActive = true;
        SoundEngine.playNucShutter();
        this.engine.notifyUI(true);
        this.scheduleNextFrame();
        return;
      }
    } else if (this.engine.nucActive) {
      this.engine.nucActive = false;
      this.engine.notifyUI(true);
    }

    // Subtle rising smoke plume from the burned military truck wreck at (10.6, -42)
    this.wreckSmokeTimer -= realDt;
    if (this.wreckSmokeTimer <= 0 && !this.engine.pausedByModal) {
      this.wreckSmokeTimer = 0.42;
      this.spawnSmokePuff(
        10.6 + (Math.random() - 0.5) * 0.6,
        1.45,
        -42.6 + (Math.random() - 0.5) * 0.6,
        0.4 + Math.random() * 0.25,
        1.15 + Math.random() * 0.4,
        -0.25,
        0.9,
        3.2,
        2.4,
        this.currentOptic === 'nvg' ? 0x1c2a1e : 0xb0b0b0,
        0.24
      );
      // burn barrels: thin, warm, wavering smoke threads
      for (const [i, p] of this.dressing.smokeSources.entries()) {
        if (this.dressing.barrels[i].visible && Math.random() < 0.55) {
          this.spawnSmokePuff(
            p.x + (Math.random() - 0.5) * 0.2,
            p.y,
            p.z + (Math.random() - 0.5) * 0.2,
            0.25 + Math.random() * 0.2,
            0.9 + Math.random() * 0.4,
            -0.15,
            0.35,
            1.9,
            2.2,
            this.currentOptic === 'nvg' ? 0x1c2a1e : 0xa8a8a8,
            0.2
          );
        }
      }
    }

    this.processThermalEvents();
    this.syncOperators(realDt);
    this.syncFieldObjects();
    this.syncFobUpgrades(realDt);
    this.syncArena(realDt);
    this.syncDistrict();
    this.syncEnemies();
    this.syncProjectiles();
    this.syncVenom(realDt);
    this.syncParticlesAndDecals(realDt);
    this.syncTacticalOverlays(realDt);
    this.updateCameraAndSensors(realDt);
    (this.currentOptic === 'nvg' ? this.nvgAir : this.thermalAir).update(this.elapsed, this.blastFronts.live, this.currentOptic !== 'nvg');
    for (const p of this.volumePasses) p.update();
    for (const p of this.wetPasses) p.update(this.elapsed);

    this.draw();
    this.scheduleNextFrame();
  }

  /** draws only what the camera sees, see viewCull.ts */
  private readonly viewCull = new ViewCuller();
  private draw() {
    const blast = this.blastLight;
    this.viewCull.begin(this.scene, this.camera, {
      sun: this.renderer.shadowMap.enabled && this.moonLight.castShadow,
      blast: blast?.castShadow && blast.shadow.autoUpdate ? { ...blast.position, reach: blast.shadow.camera.far } : null,
      creatures: [this.glbZombies.group, this.heavies.group],
    });
    try {
      if (this.isSoftwareGl) {
        this.renderer.render(this.scene, this.camera);
      } else if (this.currentOptic === 'nvg') {
        this.nvgComposer.render();
      } else {
        this.thermalComposer.render();
      }
    } finally {
      this.viewCull.end();
    }
  }

  private processThermalEvents() {
    this.torn = 0;
    while (this.engine.thermalEvents.length > 0) {
      const ev = this.engine.thermalEvents.shift()!;
      this.handleThermalEvent(ev);
    }
  }

  /**
   * Bullet strike on the ground, surface-aware (site mask: road/sidewalk = hard, everything else = soil).
   *  Hard (asphalt/concrete): 1-frame impact flash, a few low fast ricochet sparks, grey chips skipping
   *    forward, a flat dust fan blown along the shot line + slow lingering haze, small hot pockmark.
   *  Soft (soil/grass): no flash, a vertical fountain of dark dirt clods, a tall brown dust column
   *    that mushrooms out, a cooler scuffed divot.
   * Heavy calibres scale everything up.
   */
  private spawnGroundImpact(ev: ThermalEvent, isNvg: boolean) {
    const dx = ev.dirX ?? 0;
    const dz = ev.dirZ ?? -1;
    const heavy = !!ev.heavy;
    windField.ring(ev.x, ev.z, heavy ? 0.16 : 0.07); // a small ring if there is water here
    const k = heavy ? 1.6 : 1;
    const hard = site.get(ev.x, ev.z) >= Cell.Path;
    const budget = () => this.particles.length < 260;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);

    if (hard) {
      // impact flash: tiny additive star, lives ~2 frames
      const flash = new THREE.Sprite(this.impactFlashMat);
      flash.position.set(ev.x, 0.12, ev.z);
      const fs = rnd(0.35, 0.55) * k;
      flash.scale.set(fs, fs, 1);
      this.scene.add(flash);
      this.particles.push({ mesh: flash as unknown as THREE.Mesh, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 1, rx: 0, rz: 0, life: 0.045, maxLife: 0.045, alignToVelocity: false });

      // ricochet sparks: few, fast, low, mostly continuing along the shot
      for (let i = 0; i < (heavy ? 5 : 3) && budget(); i++) {
        const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
        m.position.set(ev.x, 0.06, ev.z);
        const s = 0.55 * k * rnd(0.7, 1.2);
        m.scale.set(s, s * rnd(1.4, 2.4), s);
        this.scene.add(m);
        const v = rnd(9, 16);
        this.particles.push({
          mesh: m,
          vx: dx * v + rnd(-2.5, 2.5),
          vy: rnd(0.8, 3.0),
          vz: dz * v + rnd(-2.5, 2.5),
          gravity: 14,
          drag: 0.95,
          rx: 0,
          rz: 0,
          life: rnd(0.08, 0.2),
          maxLife: 0.2,
          alignToVelocity: true,
        });
      }
      // asphalt / concrete chips skipping forward
      for (let i = 0; i < (heavy ? 7 : 4) && budget(); i++) {
        const m = new THREE.Mesh(this.debrisGeo, this.chipMat);
        m.position.set(ev.x, 0.05, ev.z);
        m.scale.setScalar(rnd(0.025, 0.05) * k);
        this.scene.add(m);
        const v = rnd(3, 7);
        this.particles.push({
          mesh: m,
          vx: dx * v * 0.6 + rnd(-2, 2),
          vy: rnd(1.5, 3.5),
          vz: dz * v * 0.6 + rnd(-2, 2),
          gravity: 16,
          drag: 0.97,
          rx: rnd(-14, 14),
          rz: rnd(-14, 14),
          life: rnd(0.45, 0.8),
          maxLife: 0.8,
          alignToVelocity: false,
        });
      }
      // flat dust fan along the shot line + a slow haze that hangs
      this.spawnSmokePuff(ev.x, 0.1, ev.z, dx * 2.2, 0.35, dz * 2.2, 0.18 * k, 1.1 * k, 0.32, isNvg ? 0x5a5650 : 0xcfcfcf, 0.42);
      this.spawnSmokePuff(ev.x, 0.18, ev.z, dx * 0.5 + rnd(-0.3, 0.3), 0.25, dz * 0.5 + rnd(-0.3, 0.3), 0.35 * k, 1.7 * k, rnd(1.1, 1.6), isNvg ? 0x4c4842 : 0xbdbdbd, 0.18);
      // small hot pockmark that cools
      this.spawnCoolingDecal(ev.x, ev.z, (heavy ? 0.42 : 0.24), 0.78, 0.28, 8.0, this.craterTex, Math.random() * Math.PI * 2, 0x161a17);
      if (heavy) this.spawnMuzzlePointLight(ev.x, 0.4, ev.z, 10, 0.04);
    } else {
      // dirt fountain: clods thrown mostly straight up, slight lean along the shot
      for (let i = 0; i < (heavy ? 14 : 8) && budget(); i++) {
        const m = new THREE.Mesh(this.debrisGeo, this.clodMat);
        m.position.set(ev.x + rnd(-0.05, 0.05), 0.04, ev.z + rnd(-0.05, 0.05));
        m.scale.setScalar(rnd(0.035, 0.08) * k);
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          vx: dx * rnd(0.4, 1.2) + rnd(-1.1, 1.1),
          vy: rnd(3.2, 6.5) * (heavy ? 1.25 : 1),
          vz: dz * rnd(0.4, 1.2) + rnd(-1.1, 1.1),
          gravity: 15,
          drag: 0.985,
          rx: rnd(-10, 10),
          rz: rnd(-10, 10),
          life: rnd(0.6, 1.0),
          maxLife: 1.0,
          alignToVelocity: false,
        });
      }
      // brown dust column that rises then mushrooms out and drifts
      this.spawnSmokePuff(ev.x, 0.15, ev.z, dx * 0.3, 2.6 * k, dz * 0.3, 0.2 * k, 1.0 * k, 0.55, isNvg ? 0x4e463a : 0x9a8c74, 0.5);
      this.spawnSmokePuff(ev.x, 0.4, ev.z, rnd(-0.4, 0.4), 1.2, rnd(-0.4, 0.4), 0.45 * k, 2.1 * k, rnd(1.2, 1.8), isNvg ? 0x463f34 : 0x8a7e68, 0.24);
      // cooler scuffed divot (fresh soil is colder than the sun-warmed surface)
      this.spawnCoolingDecal(ev.x, ev.z, (heavy ? 0.6 : 0.35), 0.12, 0.16, 12.0, this.craterTex, Math.random() * Math.PI * 2, 0x14130f);
    }
  }

  // ---- explosions (round 16): four looks, debris, ground dust, smoke-trailed sparks, shadow-casting flash
  private blastDebrisGeo = new THREE.BoxGeometry(0.16, 0.1, 0.12);
  private debrisMatThermal = new THREE.MeshBasicMaterial({ color: 0x6a6a6a });
  private debrisMatNvg = new THREE.MeshStandardMaterial({ color: 0x1d241e, roughness: 0.9 });
  private blastLight: THREE.PointLight | null = null;
  private fobFloods: THREE.SpotLight[] = [];
  private floodRigs: { flood: THREE.SpotLight; beam: THREE.Mesh; lamp: THREE.Mesh; home: [number, number] }[] = [];
  /** turn a wall lamp to another spot on the ground (null = back to its own) */
  private aimFlood(i: number, spot: [number, number] | null) {
    const rig = this.floodRigs[i];
    if (!rig) return;
    const [x, z] = spot ?? rig.home;
    rig.flood.target.position.set(x, 0, z);
    rig.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), rig.flood.target.position.clone().sub(rig.flood.position).normalize());
    rig.lamp.lookAt(rig.flood.target.position);
  }
  private fobBeam!: THREE.ShaderMaterial;
  private flarePool: { light: THREE.PointLight; sprite: THREE.Sprite; id: number; puff: number }[] = [];

  /** burning red hand flares: sputtering red light on CCTV / NVG, a white-hot point on FLIR */
  private syncFlares(dt: number) {
    const flares = this.engine.flares;
    const isNvg = this.currentOptic === 'nvg';
    const cctv = this.opticSel === 'cctv';
    this.flarePool.forEach((slot, i) => {
      const f = flares[i];
      if (!f) {
        slot.light.intensity = 0;
        slot.sprite.visible = false;
        slot.id = 0;
        return;
      }
      if (slot.id !== f.id) {
        slot.id = f.id;
        slot.puff = 0;
      }
      // round 25: para flare. A dim climbing star with a smoke trail, then it pops at the apex and
      // hangs, sinking slowly: the higher it is, the wider (and softer) the pool of red light below
      const t = FLARE_BURN - f.life;
      const climbing = t < FLARE_RISE;
      const pop = climbing ? 0 : Math.min(1, (t - FLARE_RISE) / 0.4);
      const gutter = Math.min(1, f.life / 3);
      const flick = 0.8 + Math.random() * 0.28 + Math.sin(this.elapsed * 19 + i) * 0.06;
      const k = (climbing ? 0.08 : pop) * gutter * flick;
      const reach = flareRadius(f.y);
      slot.light.position.set(f.x, f.y, f.z);
      slot.light.distance = f.y + reach * 1.6;
      slot.light.intensity = isNvg ? (cctv ? 380 : 160) * Math.pow(1 + f.y * 0.2, 1.05) * k : 0;
      airLight.steady(f.x, f.y, f.z, 9, 0.7 * k, GLOW_FLARE);
      slot.sprite.visible = true;
      slot.sprite.position.set(f.x, f.y, f.z);
      const s = climbing ? 1.4 : (isNvg ? 3.2 : 2.2) * (0.85 + 0.25 * flick) * Math.max(0.35, pop * gutter);
      slot.sprite.scale.set(s, s, 1);
      // FLIR: the burning star is the hottest thing in the sky and warms the field under it
      if (!isNvg && !climbing && Math.random() < dt * 20) this.pushThermalFlash(f.x, f.y, f.z, 0.5 * k, 0.12);
      slot.puff -= dt;
      if (slot.puff <= 0) {
        // dense trail behind the climbing star, then a thin drifting wisp under the canopy
        slot.puff = climbing ? 0.03 : 0.22;
        this.spawnSmokePuff(f.x, f.y, f.z, (Math.random() - 0.5) * 0.3, climbing ? 0.1 : 0.35, (Math.random() - 0.5) * 0.3,
          climbing ? 0.35 : 0.5, climbing ? 1.6 : 2.4, climbing ? 2.2 : 3.4,
          isNvg ? (cctv ? 0x8a4a44 : 0x6a7f6c) : 0xcfcfcf, (climbing ? 0.3 : 0.16) * gutter);
      }
    });
  }
  private laserAim = new Map<number, { x: number; z: number; vx: number; vz: number; seed: number }>();
  private flames!: FlameSystem;
  private firePool!: FireFlipbook;
  private fireBig!: FireFlipbook;
  private fireSmall!: FireFlipbook;
  private fireEmbers!: FireFlipbook;
  private fireLights: THREE.PointLight[] = [];
  private fireFx = new Map<number, { acc: number; smoke: number; heat: number }>();

  /** round 26: burning ground, burning infected and molotovs in flight */
  private syncFires(dt: number) {
    const isNvg = this.currentOptic === 'nvg';
    const cctv = this.opticSel === 'cctv';
    const fires = this.engine.fires;
    const live = new Set<number>();
    for (const b of [this.firePool, this.fireBig, this.fireSmall, this.fireEmbers]) b.begin();
    for (const f of fires) {
      live.add(f.id);
      let fx = this.fireFx.get(f.id);
      if (!fx) {
        fx = { acc: 0, smoke: 0, heat: 0 };
        this.fireFx.set(f.id, fx);
        // ignition: a soft whoomph of light and a scorched, fuel-stained patch that stays warm
        this.spawnMuzzlePointLight(f.x, 1.6, f.z, f.kind === 'spread' ? 20 : 70, 0.25);
        this.spawnCoolingDecal(f.x, f.z, f.r * 0.95, 0.95, 0.3, f.max + 25, this.craterTex, Math.random() * Math.PI * 2, 0x0f0c09);
      }
      const fade = Math.min(1, f.life / 2.5) * Math.min(1, (f.max - f.life) / 0.3 + 0.3);
      const FP = FX.fire[f.kind]; // FX presets (FX Editor): 1 = shipped look
      // round 27: filmed fire loops (Tawan's clips) standing across the burning patch. Each billboard
      // gets a stable spot / phase / speed / mirror from the fire id so the pool doesn't shimmer around
      const hash = (k: number) => {
        const s = Math.sin(f.id * 127.1 + k * 311.7) * 43758.5453;
        return s - Math.floor(s);
      };
      const book = f.kind === 'napalm' ? this.fireBig : f.kind === 'spread' ? this.fireSmall : this.firePool;
      const count = f.kind === 'napalm' ? 3 : f.kind === 'spread' ? 1 : 4;
      const grow = Math.min(1, (f.max - f.life) / 0.6); // flames climb up out of the splash
      for (let k = 0; k < count; k++) {
        const a = hash(k) * Math.PI * 2;
        const d = k === 0 ? 0 : f.r * (0.35 + 0.35 * hash(k + 7));
        const s = (f.kind === 'napalm' ? 2.1 : f.kind === 'spread' ? 1.3 : 1.75) * f.r * (k === 0 ? 1 : 0.72) * (0.85 + 0.3 * hash(k + 3));
        const w = s * FP.flameWidth * (hash(k + 11) < 0.5 ? -1 : 1);
        const h = s * FP.flameHeight * (0.35 + 0.65 * grow) * (0.55 + 0.45 * Math.min(1, f.life / 3));
        this.fireBookAdd(book, f.x + Math.cos(a) * d * (f.y ? 0.5 : 1), (f.y ?? 0) + 0.02, f.z + Math.sin(a) * d * (f.y ? 0.5 : 1), w, h, hash(k + 19), (9 + 3 * hash(k + 23)) * FP.speed, Math.min(2, fade * FP.brightness));
      }
      // glowing embers spread across the ground, strongest as the flames die back
      if (f.kind !== 'spread') {
        const embers = Math.max(0.25, 1 - f.life / 4) * Math.min(1, (f.max - f.life) / 1.2);
        this.fireBookAdd(this.fireEmbers, f.x, (f.y ?? 0) + 0.02, f.z, f.r * 2.4, f.r * 1.2, hash(31), 8 * FP.speed, embers * 0.9 * FP.embers);
      }
      // oily black smoke rolling off the top
      fx.smoke -= dt;
      if (fx.smoke <= 0 && FP.smokeRate > 0) {
        fx.smoke = (f.kind === 'spread' ? 0.5 : 0.22) / FP.smokeRate;
        const a = Math.random() * Math.PI * 2;
        const d = f.r * Math.random() * 0.6;
        const col = hex(isNvg ? FP.smokeColor : FP.smokeColorThermal);
        const sz = FP.smokeSize;
        const op = Math.min(1, fade * FP.smokeOpacity);
        // standing fires (burning wrecks / rooftops): a tall, thick column that rolls away on the wind
        if (f.y !== undefined) this.spawnSmokePuff(f.x + Math.cos(a) * d, f.y + 1.4, f.z + Math.sin(a) * d, 0.55 + (Math.random() - 0.5) * 0.3, (2.3 + Math.random() * 0.8) * FP.smokeRise, -0.25 + (Math.random() - 0.5) * 0.3,
          f.r * 0.6 * sz, f.r * 3.4 * sz, 6.5 * FP.smokeLife, new THREE.Color(col).multiplyScalar(isNvg ? 0.78 : 0.8).getHex(), 0.55 * op);
        else this.spawnSmokePuff(f.x + Math.cos(a) * d, 1.6, f.z + Math.sin(a) * d, 0.35 + (Math.random() - 0.5) * 0.3, (1.6 + Math.random()) * FP.smokeRise, (Math.random() - 0.5) * 0.3,
          f.r * 0.25 * sz, f.r * 0.9 * sz, 3.2 * FP.smokeLife, col, 0.5 * op);
      }
      // FLIR: the ground under the fire glows white-hot
      fx.heat -= dt;
      if (!isNvg && fx.heat <= 0) {
        fx.heat = 0.1;
        this.pushThermalFlash(f.x, 0.8, f.z, 0.45 * fade, 0.16);
      }
    }
    for (const id of this.fireFx.keys()) if (!live.has(id)) this.fireFx.delete(id);

    // fire lights: the three biggest fires light their surroundings with a nervous orange flicker
    const ranked = [...fires].sort((a, b) => b.r * Math.min(1, b.life / 2.5) - a.r * Math.min(1, a.life / 2.5));
    for (const f of ranked.slice(0, 3)) {
      const flick = 0.85 + Math.random() * 0.12 + Math.sin(this.elapsed * 11 + f.id) * 0.06;
      airLight.steady(f.x, (f.y ?? 0) + 1.2, f.z, f.r * 2.6 + 5, 0.95 * Math.min(1, f.life / 2.5) * flick * FX.fire[f.kind].light, GLOW_FIRE);
    }
    this.fireLights.forEach((l, i) => {
      const f = ranked[i];
      if (!f || !isNvg) {
        l.intensity = 0;
        return;
      }
      const fade = Math.min(1, f.life / 2.5);
      const flick = 0.75 + Math.random() * 0.35 + Math.sin(this.elapsed * 17 + i * 3) * 0.08;
      l.position.set(f.x, 1.4, f.z);
      l.distance = f.r * 5 + 6;
      l.intensity = (cctv ? 260 : 120) * (f.r / 4) * fade * flick * FX.fire[f.kind].light;
    });

    // infected on fire: a filmed flame clinging to the body, shrinking as the afterburn runs out
    for (const e of this.engine.enemies) {
      if (!e.burnTimer || e.burnTimer <= 0) continue;
      const k = Math.min(1, e.burnTimer / 1.2);
      const s = (e.isBoss ? 3.4 : e.isMiniBoss ? 2.4 : 1.7) * (0.6 + 0.4 * k);
      this.fireBookAdd(this.fireSmall, e.x, 0.05, e.z, (e.id % 2 ? 1 : -1) * s * 0.8, s, (e.id * 0.137) % 1, 11, 0.85 * k);
    }

    // burn barrels: a low flame licking over the rim
    if (!this.engine.sideOp)
      this.dressing.smokeSources.forEach((p, i) => {
        if (this.dressing.barrels[i].visible) this.fireBookAdd(this.fireSmall, p.x, 0.72, p.z, i % 2 ? 0.95 : -0.95, 1.3 + 0.15 * Math.sin(this.elapsed * 5 + i * 2), i * 0.31, 10, 1);
      });

    // molotov: the burning rag, in the hand and tumbling along its arc
    for (const n of this.engine.pendingNades) {
      if (n.type !== 'molotov') continue;
      const at = this.thrown.bottleMouth(n.id, this.nadeTmp);
      // the rag is lit in the hand: a small flame, bigger once the bottle flies
      if (at && Math.random() < dt * 45) this.flames.emit(at.x, at.y, at.z, n.hold > 0 ? 0.16 : 0.35, 0.22);
    }

    this.flames.update(dt, isNvg ? (cctv ? 'color' : 'nvg') : 'thermal');
    const mode = isNvg ? (cctv ? 0 : 1) : 2;
    for (const b of [this.firePool, this.fireBig, this.fireSmall, this.fireEmbers]) b.end(this.elapsed, mode, cctv ? 1.15 : isNvg ? 1.0 : 0.9);
  }

  private fireBookAdd(b: FireFlipbook, x: number, y: number, z: number, w: number, h: number, phase: number, rate: number, alpha: number) {
    b.add(x, y, z, w, h, phase, rate, alpha);
  }

  private blastLife = 0;
  private blastMax = 0;
  private blastPeak = 0;
  private shakeMag = 0;
  private fireballs!: FireballSystem;
  private smokeTrails!: SmokeTrailSystem;
  private venom!: VenomStreamSystem;
  private cameraSnap = false;
  private readonly droneViewProj = new THREE.Matrix4();
  private opWalkPhase = new Map<number, number>();
  private tracerFrames = new Map<number, number>();

  // round 19: FLIR flash lighting (thermal shader uFlash slots): guns and blasts light up their surroundings
  private flashSlots = [0, 1, 2, 3].map(() => ({ x: 0, y: -100, z: 0, peak: 0, life: 0, max: 1 }));
  private pushThermalFlash(x: number, y: number, z: number, peak: number, life: number) {
    let s = this.flashSlots.find((f) => f.life <= 0);
    if (!s) s = this.flashSlots.reduce((a, b) => (a.peak * (a.life / a.max) < b.peak * (b.life / b.max) ? a : b));
    Object.assign(s, { x, y, z, peak, life, max: life });
  }
  private updateThermalFlash(dt: number) {
    this.flashSlots.forEach((s, i) => {
      s.life = Math.max(0, s.life - dt);
      const k = s.life / s.max;
      THERMAL_FLASH.value[i].set(s.x, s.y, s.z, s.life > 0 ? s.peak * k * k * (0.85 + Math.random() * 0.3) : 0);
    });
  }

  private spawnBlastLight(x: number, z: number, intensity: number, life: number) {
    this.pushThermalFlash(x, 2.2, z, Math.min(1.9, intensity / 120), life * 1.6);
    if (this.currentOptic !== 'nvg') return; // FLIR materials don't take point lights; the fireball carries it there
    if (!this.blastLight) return;
    if (this.blastLife > 0 && intensity < this.blastPeak * (this.blastLife / this.blastMax)) return;
    this.blastLight.position.set(x, 2.2, z);
    this.blastPeak = intensity * (this.opticSel === 'cctv' ? 3 : 1.7);
    this.blastLife = this.blastMax = life;
  }

  private updateBlastLight(dt: number) {
    if (!this.blastLight) return;
    // The light stays in the scene permanently (adding/removing or hiding a light recompiles every NVG
    // program); when idle it sits at intensity 0 and its six-face shadow pass is frozen via autoUpdate.
    if (this.blastLife <= 0 || this.currentOptic !== 'nvg') {
      this.blastLight.intensity = 0;
      this.blastLight.shadow.autoUpdate = false;
      return;
    }
    this.blastLife = Math.max(0, this.blastLife - dt);
    const t = this.blastLife / this.blastMax;
    this.blastLight.shadow.autoUpdate = true;
    // fast flash, then a flickering afterglow from the burning cloud
    this.blastLight.intensity = this.blastPeak * t * t * (0.85 + Math.random() * 0.3);
  }

  private spawnExplosionFx(ev: ThermalEvent, isNvg: boolean) {
    const baseRadius = ev.radius ?? 5.0;
    this.debris.blast(ev.x, 0, ev.z, baseRadius);
    this.fallen.blast(ev.x, ev.z, baseRadius);
    const heavy = !!ev.heavy;
    const variant = ev.variant ?? (baseRadius < 4.5 ? 'grenade' : heavy ? (Math.random() < 0.5 ? 'cluster' : 'he') : Math.random() < 0.3 ? 'cluster' : 'he');
    // FX presets (public/fx/presets.json, tuned in the FX Editor): multipliers, 1 = shipped look
    const P = FX.explosion[variant];
    const radius = baseRadius * P.size;
    const n = (c: number, m: number) => Math.max(0, Math.round(c * m));
    const lite = this.currentQuality !== 'HIGH';
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const k = variant === 'thermo' ? 1.5 : variant === 'grenade' ? 0.7 : 1;
    const hot = isNvg ? 0xffc870 : 0xffffff;
    const warm = isNvg ? 0x8a5a38 : 0xd8d8d8;
    const smoke = isNvg ? 0x2e2b28 : 0x8e8e8e;
    const dust = isNvg ? new THREE.Color(hex(P.dustColor)).multiplyScalar(0.79).getHex() : 0x9a8c74;

    // 1. flash: shadow-casting NVG light + the old pooled light for the near-field pop
    this.shakeMag = Math.max(this.shakeMag, (heavy ? 1.45 : 0.65) * P.shake);
    if (P.flash > 0) {
      this.spawnBlastLight(ev.x, ev.z, (heavy ? 260 : 170) * k * P.flash, variant === 'thermo' ? 0.9 : 0.45);
      this.spawnMuzzlePointLight(ev.x, 2.8, ev.z, Math.max(60, (heavy ? 115 : 75) * P.flash), 0.2);
    }

    // the air: a pressure front that shoves smoke, fire, fog and paper, bends the picture and rings the water
    const punch = variant === 'thermo' ? 1.35 : variant === 'grenade' ? 0.65 : heavy ? 1.1 : 0.9;
    // some go off well above the road (a hit high on a building): light, sparks and pieces start up there, the road stays clean
    const aloft = ev.y >= 3;
    const base = aloft ? ev.y : 0;
    const push = windField.blast(ev.x, base + 0.5, ev.z, radius, punch);
    if (!aloft) this.throwing.push({ x: ev.x, z: ev.z, r: baseRadius, until: this.elapsed + 0.25 });
    // a real volume (fx/volumeBlast.ts); the clouds below stand in when it cannot be drawn. Up in the air there is no dust
    // a small charge throws up more road for its size, and that hangs about longer than its short life in the simulation
    const body = variant === 'grenade' ? 1.6 : 1;
    const volumetric =
      !lite &&
      FX.air.volume > 0 &&
      this.volumes.add(variant, ev.x, base, ev.z, radius * P.fireballSize * (variant === 'grenade' ? 1.4 : 1), { own: push, smoke: P.smokeOpacity * body, dust: aloft ? 0 : P.dust * P.smokeOpacity * body, heat: P.fireballHeat, linger: P.smokeLife * body });
    if (P.shockwave > 0 && !aloft) this.blastFronts.add(ev.x, ev.z, radius * P.shockwave, punch * P.shockwave);
    // the flash lights the smoke from inside, then the burning cloud glows on for a moment
    if (P.flash > 0) {
      airLight.flash(ev.x, base + 2.2, ev.z, radius * 4.5, 0.4 * k * P.flash, variant === 'thermo' ? 0.9 : 0.4, GLOW_BLAST);
      airLight.flash(ev.x, base + 1.6, ev.z, radius * 3.6, 1.3 * k * P.flash, variant === 'thermo' ? 4.5 : variant === 'grenade' ? 1 : 3, GLOW_FIRE, true);
    }

    // 2. volumetric fireball + smoke column + ground skirt (noise-displaced spheres that cool into smoke)
    if (!volumetric) this.spawnBlastClouds(ev.x, ev.z, radius, variant, isNvg, lite, P);

    // 3. a few soft sprite puffs on top for haze between the lumps
    const lobes = volumetric ? 0 : variant === 'grenade' ? 1 : lite ? 2 : 3;
    for (let i = 0; i < lobes; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = rnd(0.2, 0.6) * radius * 0.35;
      this.spawnSmokePuff(
        ev.x + Math.cos(a) * r,
        rnd(0.6, 1.6) * k,
        ev.z + Math.sin(a) * r,
        Math.cos(a) * rnd(0.6, 2.0),
        rnd(1.6, 3.6),
        Math.sin(a) * rnd(0.6, 2.0),
        radius * rnd(0.22, 0.34) * k,
        radius * rnd(0.6, 0.9) * k,
        rnd(0.3, 0.55) * (variant === 'thermo' ? 2 : 1),
        i % 2 ? hot : warm,
        Math.min(1, 0.85 * P.smokeOpacity)
      );
    }

    // 4. fine ground dust haze riding out under the solid skirt
    const skirt = volumetric ? 0 : n(variant === 'grenade' ? 3 : lite ? 4 : 8, P.dust);
    for (let i = 0; i < skirt; i++) {
      const a = (i / skirt) * Math.PI * 2 + rnd(-0.2, 0.2);
      const spd = rnd(3.5, 7.5) * k;
      this.spawnSmokePuff(
        ev.x + Math.cos(a) * radius * 0.25,
        0.35,
        ev.z + Math.sin(a) * radius * 0.25,
        Math.cos(a) * spd,
        rnd(0.1, 0.45),
        Math.sin(a) * spd,
        radius * 0.3,
        radius * rnd(0.8, 1.2) * k,
        rnd(3.0, 4.5) * P.smokeLife,
        dust,
        Math.min(1, 0.5 * P.smokeOpacity)
      );
    }
    void smoke;

    // 5. debris: dark chunks and clods that tumble out and land
    // a volumetric blast throws rigid pieces of road instead: they tumble, bounce, roll out and stay
    const rigid = volumetric && !aloft;
    const lumps = { grenade: { count: 5, big: 0.4, spread: 0.12 }, he: { count: 26, big: 1, spread: 0.22 }, cluster: { count: 22, big: 0.5, spread: 0.95 }, thermo: { count: 20, big: 0.9, spread: 0.3 } }[variant];
    if (rigid)
      this.rubble.throw(ev.x, ev.z, radius, n(lumps.count, P.debris), P.debrisSpeed, lumps, (p, vel, dt) => {
        if (vel.lengthSq() > 9 && Math.random() < dt * 26) this.spawnSmokePuff(p.x, p.y, p.z, vel.x * 0.06, 0.2, vel.z * 0.06, 0.16, 0.75, 1.1, dust, 0.3);
      });
    const chunks = rigid ? 0 : n(variant === 'grenade' ? 6 : lite ? 8 : 16, P.debris);
    for (let i = 0; i < chunks && this.particles.length < 260; i++) {
      const m = new THREE.Mesh(this.blastDebrisGeo, isNvg ? this.debrisMatNvg : this.debrisMatThermal);
      const s = rnd(1.0, 3.4) * (variant === 'thermo' ? 1.3 : variant === 'grenade' ? 0.7 : 1);
      m.scale.set(s, s * rnd(0.6, 1.2), s);
      const smoky = i % 4 === 0 && variant !== 'grenade';
      m.position.set(ev.x, base + 0.4, ev.z);
      m.castShadow = !lite;
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = rnd(3, 11) * P.debrisSpeed;
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: rnd(4, 13) * P.debrisSpeed,
        vz: Math.sin(a) * spd,
        gravity: 16,
        drag: 0.985,
        rx: rnd(-12, 12),
        rz: rnd(-12, 12),
        life: rnd(1.6, 3.2),
        maxLife: 3.2,
        alignToVelocity: false,
        trail: smoky ? 0 : undefined,
      });
    }

    // 5b. round 19: lots of small chunks (gravel, splinters, bits of casing) per blast type
    const small = n(variant === 'grenade' ? 16 : variant === 'cluster' ? 40 : variant === 'thermo' ? 28 : 32, (lite ? 0.5 : 1) * P.debris);
    for (let i = 0; i < small && this.particles.length < 420; i++) {
      const m = new THREE.Mesh(this.blastDebrisGeo, isNvg ? this.debrisMatNvg : this.debrisMatThermal);
      const s = rnd(0.25, 0.8);
      m.scale.set(s, s * rnd(0.5, 1.3), s);
      // cluster: chunks come from each bomblet pop across the area, not just the centre
      const off = variant === 'cluster' ? rnd(0, radius * 0.8) : rnd(0, radius * 0.15);
      const oa = Math.random() * Math.PI * 2;
      m.position.set(ev.x + Math.cos(oa) * off, base + 0.3, ev.z + Math.sin(oa) * off);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = rnd(4, 16) * (variant === 'grenade' ? 0.8 : 1) * P.debrisSpeed;
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: rnd(3, variant === 'thermo' ? 9 : 15) * P.debrisSpeed,
        vz: Math.sin(a) * spd,
        gravity: 18,
        drag: 0.98,
        rx: rnd(-20, 20),
        rz: rnd(-20, 20),
        life: rnd(1.2, 2.6),
        maxLife: 2.6,
        alignToVelocity: false,
      });
    }

    // 6. sparks: a short hot spray for grenades / HE; long smoke-trailed bomblets for cluster & thermobaric
    // (round 17: small glowing hot points that arc out and lay long soft smoke ribbons, no white spikes)
    const crown = variant === 'cluster' || variant === 'thermo';
    const frags = n(crown ? (lite ? 9 : 16) : variant === 'grenade' ? (lite ? 3 : 5) : lite ? 6 : 10, P.sparks);
    // most fly out to one side in a fan (the blast vents along the easiest path), a few go anywhere
    const fan = Math.random() * Math.PI * 2;
    for (let i = 0; i < frags; i++) {
      const a = i < frags * 0.7 ? fan + rnd(-0.7, 0.7) : Math.random() * Math.PI * 2;
      const up = crown ? rnd(9, 16) : rnd(6, 12);
      const out = crown ? rnd(9, 18) : rnd(7, 15);
      this.smokeTrails.spawn(ev.x, base + 0.8, ev.z, Math.cos(a) * out, up, Math.sin(a) * out, crown ? rnd(1.0, 1.7) : rnd(0.6, 1.2), {
        nvg: isNvg,
        cap: lite ? 24 : 48,
        width: crown ? 0.3 : 0.22,
        smokeLife: (crown ? rnd(2.6, 3.6) : rnd(1.8, 2.6)) * P.sparkTrail,
      });
    }

    // 7. scorch (thermobaric: a long-burning heat pool that cools over a minute)
    if (P.scorch > 0 && !aloft) this.spawnCoolingDecal(ev.x, ev.z, radius * (variant === 'grenade' ? 0.35 : 0.45) * P.scorch, 0.7, 0.2, 30, this.craterTex, Math.random() * Math.PI * 2, 0x14130f);
    if (variant === 'thermo' && P.scorch > 0 && !aloft) {
      this.spawnCoolingDecal(ev.x, ev.z, radius * 0.55 * P.scorch, 0.95, 0.3, 45, this.craterTex, Math.random() * Math.PI * 2, 0x24301f);
    }
  }

  private spawnBlastClouds(x: number, z: number, R: number, variant: 'grenade' | 'he' | 'cluster' | 'thermo', nvg: boolean, lite: boolean, P = FX.explosion[variant]) {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    // round 26: visible-light sensors get real flame colours (blackbody) and sooty smoke, not a green tint
    const fire = nvg ? { hot: 0xfff2d0, warm: 0xff8a20, smoke: hex(P.smokeColor), body: true } : { hot: 0xffffff, warm: 0xd2d2d2, smoke: hex(P.smokeColorThermal) };
    const dust = nvg ? { hot: 0xfff2d0, warm: 0xff8a20, smoke: hex(P.dustColor), body: true } : { hot: 0xffffff, warm: 0xd2d2d2, smoke: 0x8a857c };
    const cap = lite ? 70 : 150;
    // round 19: smoke hangs around ~70% longer (the hot phase is set by heat, not life, so the flash stays snappy)
    // FX presets: ball size, core heat, smoke life and opacity; dust scales the ground ring counts
    const add = (o: BallOpts, pal = fire) =>
      this.fireballs.spawn(
        { ...o, r0: o.r0 * P.fireballSize, r1: o.r1 * P.fireballSize, heat: o.heat * P.fireballHeat, life: o.life * 1.7 * P.smokeLife, opacity: Math.min(1, o.opacity * P.smokeOpacity) },
        pal,
        cap
      );
    const ring = (count: number, spd: [number, number], r1: number, heat: number, life: number, pal = dust, delay = 0) => {
      // wide, thin and overlapping, thrown to uneven distances: one bank, not a ring of balls
      const n = Math.max(0, Math.round(count * 1.4 * P.dust));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.5, 0.5);
        const v = rnd(spd[0], spd[1]) * rnd(0.35, 1);
        add({ x: x + Math.cos(a) * R * 0.15, y: 0.35, z: z + Math.sin(a) * R * 0.15, vx: Math.cos(a) * v, vy: rnd(0.2, 0.8), vz: Math.sin(a) * v,
          r0: R * 0.1, r1: r1 * rnd(0.9, 1.55), grow: rnd(0.35, 0.6), spread: 0.35, heat, life: life * rnd(0.75, 1.3), opacity: 0.8, sy: rnd(0.45, 0.72), delay, low: true }, pal);
      }
    };
    const column = (n: number, r1: number, vy: [number, number], life: number, heat: number) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const off = rnd(0, R * 0.12);
        add({ x: x + Math.cos(a) * off, y: 0.8 + i * 0.4, z: z + Math.sin(a) * off, vx: Math.cos(a) * rnd(0.3, 1.2), vy: rnd(vy[0], vy[1]), vz: Math.sin(a) * rnd(0.3, 1.2),
          r0: R * 0.1, r1: r1 * rnd(0.8, 1.2), grow: 0.5, spread: 0.35, heat: heat * rnd(0.6, 1), life: life * rnd(0.85, 1.25), opacity: 0.85, sy: 1.2, buoy: 1.4, delay: i * rnd(0.05, 0.14) });
      }
    };

    if (variant === 'grenade') {
      // small, quick and mostly dirt: a short hot pop that is gone in a quarter second
      add({ x, y: 0.6, z, vx: 0, vy: 1.6, vz: 0, r0: 0.25, r1: R * 0.34, grow: 0.09, spread: 0.2, heat: 0.28, life: 2.6, opacity: 0.95, buoy: 1.5 });
      ring(lite ? 3 : 5, [3, 6], R * 0.3, 0, 3.6);
      column(lite ? 1 : 2, R * 0.32, [2, 3.5], 4.5, 0);
      return;
    }
    if (variant === 'cluster') {
      // a ripple of separate pops across the area, then their smoke merges into a low bank
      add({ x, y: 0.7, z, vx: 0, vy: 2, vz: 0, r0: 0.3, r1: R * 0.3, grow: 0.1, spread: 0.2, heat: 0.35, life: 3.5, opacity: 0.95, buoy: 2 });
      const pops = lite ? 5 : 8;
      for (let i = 0; i < pops; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = rnd(0.3, 1.0) * R * 0.9;
        const px = x + Math.cos(a) * d;
        const pz = z + Math.sin(a) * d;
        const delay = 0.12 + i * rnd(0.06, 0.11);
        add({ x: px, y: 0.5, z: pz, vx: 0, vy: 1.4, vz: 0, r0: 0.2, r1: R * rnd(0.16, 0.22), grow: 0.08, spread: 0.25, heat: 0.3, life: rnd(3, 4.5), opacity: 0.95, buoy: 1.2, delay });
        if (i % 2 === 0) add({ x: px, y: 0.4, z: pz, vx: rnd(-1, 1), vy: 0.4, vz: rnd(-1, 1), r0: 0.2, r1: R * 0.24, grow: 0.4, spread: 0.3, heat: 0, life: 5, opacity: 0.7, sy: 0.55, delay: delay + 0.05, low: true }, dust);
      }
      column(lite ? 1 : 2, R * 0.3, [2, 4], 6, 0.2);
      return;
    }
    if (variant === 'thermo') {
      // huge slow fireball that rolls along the ground and climbs into a mushroom
      add({ x, y: 1.0, z, vx: 0, vy: 3.5, vz: 0, r0: 0.6, r1: R * 0.62, grow: 0.22, spread: 0.4, heat: 1.6, life: 8, opacity: 0.97, buoy: 3.5 });
      ring(lite ? 5 : 9, [8, 12], R * 0.3, 1.0, 5, fire);
      ring(lite ? 3 : 6, [5, 9], R * 0.32, 0, 7, dust, 0.15);
      column(lite ? 3 : 5, R * 0.42, [5, 8], 9, 0.6);
      return;
    }
    // HE: lumpy white core + lobes punching out, dirt skirt rolling along the ground, smoke column
    add({ x, y: 0.9, z, vx: 0, vy: 3, vz: 0, r0: 0.4, r1: R * 0.44, grow: 0.13, spread: 0.3, heat: 0.75, life: 5.5, opacity: 0.97, buoy: 2.6 });
    const lobes = lite ? 3 : 5;
    for (let i = 0; i < lobes; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = rnd(2.5, 6);
      add({ x: x + Math.cos(a) * R * 0.12, y: rnd(0.8, 1.8), z: z + Math.sin(a) * R * 0.12, vx: Math.cos(a) * out, vy: rnd(2, 5), vz: Math.sin(a) * out,
        r0: 0.3, r1: R * rnd(0.22, 0.32), grow: 0.16, spread: 0.3, heat: rnd(0.4, 0.7), life: rnd(4, 6), opacity: 0.95, buoy: 2 });
    }
    ring(lite ? 4 : 7, [6, 9.5], R * 0.3, 0, 4.8);
    column(lite ? 2 : 4, R * 0.34, [4, 7], 7.5, 0.35);
  }

  private spawnMuzzlePointLight(x: number, y: number, z: number, intensity: number, life: number) {
    if (intensity < 60) airLight.flash(x, y, z, 6, 0.5, Math.max(0.05, life), GLOW_MUZZLE);
    if (intensity < 60) this.pushThermalFlash(x, y + 0.4, z, Math.min(0.55, intensity / 40), Math.max(0.06, life));
    if (this.currentOptic !== 'nvg') return;
    let slot = this.muzzleLightPool.find((p) => p.life <= 0);
    if (!slot) slot = this.muzzleLightPool[0];
    slot.light.position.set(x, y, z);
    // round 20 (Tawan): a real muzzle flash lights the street for a frame or two; on a dark CCTV feed it
    // should blow the picture out around the shooter, so gun lights are far stronger there
    const gain = intensity < 60 ? (this.opticSel === 'cctv' ? 9 : 4) : this.opticSel === 'cctv' ? 1.8 : 1.2;
    slot.light.intensity = intensity * gain * (0.8 + Math.random() * 0.4);
    slot.life = Math.max(life, 0.055);
  }

  private spawnSmokePuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startScale: number,
    endScale: number,
    maxLife: number,
    colorHex: number,
    baseOpacity: number,
    opts?: PuffOpts
  ) {
    // the burning streets of Mission 0 and the side ops need room for their smoke columns
    const cap = (this.currentQuality === 'HIGH' ? 200 : 70) * (this.engine.sideOp ? 2 : 1);
    if (this.smokePuffs.length >= cap) {
      const old = this.smokePuffs.shift()!;
      this.scene.remove(old.sprite);
      old.mat.dispose();
    }
    // no round puffs on any map: smoke is a torn wisp unless the caller brings its own sprite
    if (!opts?.map) {
      opts = { ...opts, map: this.wispTex[Math.floor(Math.random() * this.wispTex.length)], rot: Math.random() * Math.PI * 2, spin: opts?.spin ?? (Math.random() - 0.5) * 0.6 };
    }
    let sprite: THREE.Sprite | THREE.Mesh;
    let mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial;
    if (opts.flat) {
      mat = new THREE.MeshBasicMaterial({ map: opts.map, color: colorHex, transparent: true, opacity: baseOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      sprite = new THREE.Mesh(this.flatPuffGeo, mat);
      sprite.rotation.set(-Math.PI / 2, 0, opts.rot ?? 0);
      sprite.scale.set(startScale * (opts.aspect ?? 1), startScale, 1);
    } else {
      mat = new PuffMaterial({ map: opts.map, color: colorHex, transparent: true, opacity: baseOpacity, depthWrite: false, rotation: opts?.rot ?? 0 });
      sprite = new THREE.Sprite(mat);
      sprite.scale.set(startScale, startScale, 1);
    }
    sprite.position.set(x, y, z);
    sprite.renderOrder = 3; // over the marks on the road
    this.scene.add(sprite);
    this.smokePuffs.push({
      sprite,
      mat,
      flat: opts.flat,
      aspect: opts.aspect,
      vx,
      vy,
      vz,
      startScale,
      endScale,
      life: maxLife,
      maxLife,
      baseOpacity,
      spin: opts?.spin,
      windX: opts?.windX,
      windZ: opts?.windZ,
      rise: Math.max(0, Math.min(1.6, vy * 0.4)),
    });
  }

  /** smoke a dressed map asks for: drain steam, rotor dust, flare and wreck plumes, columns over burning blocks */
  private readonly spawnDecorPuff = (mx: number, my: number, mz: number, kind: DecorPuff) => {
    const nvg = this.currentOptic === 'nvg';
    if (kind === 'dust') {
      // rotor wash: low, wide, fast-spreading grit
      // a sheet of grit on the road, streaked the way the wash blows it (rotorWash moves it out from the hub)
      const out = rotorWash.active ? rotorWash.sample(mx, 0.3, mz, this.washTmp) : null;
      const dir = out && Math.hypot(out.x, out.z) > 0.1 ? Math.atan2(out.z, out.x) : Math.random() * Math.PI * 2;
      this.spawnSmokePuff(mx, 0.08, mz, Math.cos(dir) * 2.6, 0, Math.sin(dir) * 2.6, 1.2, 5.5, 1.6, nvg ? 0x4a4a40 : 0x9a9a98, 0.3, {
        map: this.wispTex[Math.floor(Math.random() * this.wispTex.length)],
        flat: true,
        rot: -dir,
        aspect: 1.9,
        spin: (Math.random() - 0.5) * 0.3,
      });
    } else if (kind === 'tower') {
      // the city burning: tall, slow columns leaning off with the wind
      this.spawnSmokePuff(mx, my, mz, 0.7 + (Math.random() - 0.5) * 0.3, 2.4 + Math.random() * 0.8, -0.35, 2.6, 11, 9.5, nvg ? 0x161412 : 0x7c7c7c, 0.42);
    } else if (kind === 'flare') {
      // road-flare smoke: a thin dense jet off the stick that curls, widens and leans off on the breeze
      // as it climbs (Tawan, round 8)
      this.spawnSmokePuff(mx, my, mz, (Math.random() - 0.5) * 0.25, 0.55 + Math.random() * 0.35, (Math.random() - 0.5) * 0.25, 0.22, 3.4 + Math.random() * 1.4, 4.2 + Math.random() * 1.2, nvg ? 0x7a4a44 : 0xd8d8d8, 0.36, {
        spin: (Math.random() - 0.5) * 0.7,
        windX: 0.32,
        windZ: -0.1,
      });
    } else if (kind === 'plume') {
      this.spawnSmokePuff(mx, my, mz, 0.5 + (Math.random() - 0.5) * 0.3, 2.2 + Math.random() * 0.6, -0.25, 1.2, 6.5, 7.0, nvg ? 0x1a1816 : 0x8c8c8c, 0.5);
    } else {
      this.spawnSmokePuff(mx, my, mz, 0.26 + (Math.random() - 0.5) * 0.22, 1.35 + Math.random() * 0.35, -0.2 + (Math.random() - 0.5) * 0.18, 0.36, 1.65, 3.0, nvg ? 0x9aa29a : 0xe8ecf0, 0.44);
    }
  };

  private handleThermalEvent(ev: ThermalEvent) {
    const isNvg = this.currentOptic === 'nvg';

    if (ev.type === 'a10_pass') {
      this.glbAircraft.startPass(ev.x, ev.z);
      return;
    }

    if (ev.type === 'muzzle') {
      const yaw = ev.yaw ?? Math.PI;
      const sx = Math.sin(yaw);
      const sz = Math.cos(yaw);
      if (!ev.suppressed) {
        // Short, moderate light pulse: the textured flash carries the look, the light only kisses the ground
        // a little ahead of the muzzle and up, so the shooter isn't burnt white and the light spreads over the street
        this.spawnMuzzlePointLight(ev.x + sx * 0.7, ev.y + 0.5, ev.z + sz * 0.7, ev.heavy ? 22 : 12, 0.04);
      }
      // Realistic warm gunsmoke gas plume drifting from muzzle
      const puffScale = ev.heavy ? 0.95 : ev.suppressed ? 0.42 : 0.65;
      this.spawnSmokePuff(
        ev.x + sx * 0.25,
        ev.y + 0.04,
        ev.z + sz * 0.25,
        sx * (ev.suppressed ? 1.2 : 2.6) + (Math.random() - 0.5) * 0.5,
        0.55 + Math.random() * 0.4,
        sz * (ev.suppressed ? 1.2 : 2.6) + (Math.random() - 0.5) * 0.5,
        puffScale * 0.45,
        puffScale * 1.9,
        ev.heavy ? 0.72 : 0.48,
        isNvg ? 0x5e5a54 : 0xd8d8d8,
        (ev.suppressed ? 0.22 : 0.36) * FX.smoke.gunSmoke
      );
    } else if (ev.type === 'casing') {
      if (this.particles.length > 180) return;
      const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
      mesh.position.set(ev.x, ev.y, ev.z);
      this.scene.add(mesh);
      // Ejection port is on the RIGHT side: brass flies right and slightly rearward of the shooter
      const yaw = ev.yaw ?? Math.PI;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = -Math.cos(yaw);
      const rz = Math.sin(yaw);
      const sp = 2.1 + Math.random() * 1.4;
      this.particles.push({
        mesh,
        vx: rx * sp - fx * 0.6,
        vy: 2.4 + Math.random() * 1.1,
        vz: rz * sp - fz * 0.6,
        gravity: 14,
        drag: 0.99,
        rx: Math.random() * 18,
        rz: Math.random() * 18,
        life: 1.7,
        maxLife: 1.7,
        isCasing: true,
      });
    } else if (ev.type === 'mag_drop') {
      const mesh = new THREE.Mesh(this.magGeo, this.magMat);
      mesh.position.set(ev.x + 0.12, ev.y, ev.z - 0.15);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 0.7,
        vy: 0.4,
        vz: (Math.random() - 0.5) * 0.7,
        gravity: 14,
        drag: 0.98,
        rx: 5,
        rz: 2,
        life: 5.0,
        maxLife: 5.0,
      });
    } else if (ev.type === 'blood') {
      this.heavies.hit(ev.x, ev.z, ev.dirX ?? 0, ev.dirZ ?? 0);
      this.blood.hit(ev.x, ev.y, ev.z, ev.dirX ?? 0, ev.dirZ ?? -1, ev.power ?? (ev.isCrit ? 0.8 : 0.3));
    } else if (ev.type === 'miss_spark') {
      this.spawnGroundImpact(ev, isNvg);
    } else if (ev.type === 'footprint') {
      this.spawnCoolingDecal(ev.x, ev.z, 0.52, 0.45, 0.33, 6.0, this.footprintTex, 0, 0x1f2620);
    } else if (ev.type === 'crater') {
      this.spawnCoolingDecal(
        ev.x,
        ev.z,
        (ev.radius ?? 2.0) * 1.85,
        0.95,
        0.24,
        40.0,
        this.craterTex,
        Math.random() * Math.PI * 2,
        0x101411
      );
    } else if (ev.type === 'corpse') {
      const l = Math.hypot(ev.dirX ?? 0, ev.dirZ ?? 0);
      const dx = l ? ev.dirX! / l : 0;
      const dz = l ? ev.dirZ! / l : 0;
      if (ev.operatorId !== undefined) return this.fellOperator(ev, dx, dz);
      this.glbZombies.dropGear(ev.enemyId, dx, dz, this.debris);
      if (this.heavies.die(ev.enemyId, dx, dz)) {
        // it takes a while to come down: the pool waits for it
        const big = ev.enemyType === 'TYR' ? 2.4 : ev.enemyType === 'JUG' ? 1.5 : 1.05;
        for (let i = 0; i < 3; i++) this.blood.hit(ev.x, 1.25 * big, ev.z, dx + (Math.random() - 0.5) * 1.6, dz + (Math.random() - 0.5) * 1.6, 1);
        if (big > 1.2) this.blood.burst(ev.x, 1.3 * big, ev.z, dx, dz, 0.75 * big);
        this.blood.pool(ev.x, ev.z + 0.9 * big, 2.5 * big, 1.7);
        return;
      }
      const gib = !!ev.gib && this.torn < 6;
      const thrown = gib ? null : this.thrownBy(ev.x, ev.z);
      if (thrown) {
        if (this.glbZombies.die(ev.enemyId, thrown.dx, thrown.dz, 1.8 + 5 * thrown.k, 1.7 + 3.7 * thrown.k, this.fallen, undefined, this.solidAt)) return;
      } else if (this.glbZombies.die(ev.enemyId, dx, dz, ev.gib ? 6.5 : ev.isCrit ? 3.6 : 2.3, ev.gib ? 3.4 : 0, this.fallen, gib ? this.tear(ev, dx, dz) : undefined)) return;
      const scale = ev.enemyType === 'TYR' ? 2.35 : ev.enemyType === 'JUG' ? 1.52 : 1.0;
      this.spawnCoolingCorpse(ev.x, ev.z, scale, dx, dz, !!ev.isCrit);
    } else if (ev.type === 'explosion') {
      this.spawnExplosionFx(ev, isNvg);
    } else if (ev.type === 'acid_splash') {
      // Front of the jet lands: burst of drops, toxic vapor + organic splatter decal
      this.spawnVenomDrops(ev.x, ev.y + 0.6, ev.z, 0, 0, 12);
      for (let i = 0; i < 4; i++) {
        this.spawnSmokePuff(
          ev.x + (Math.random() - 0.5) * 0.9,
          0.35,
          ev.z + (Math.random() - 0.5) * 0.9,
          (Math.random() - 0.5) * 1.4,
          1.1 + Math.random() * 0.9,
          (Math.random() - 0.5) * 1.4,
          0.45,
          1.75,
          0.85,
          isNvg ? 0x8eff84 : 0xffffff,
          0.52
        );
      }
      this.spawnCoolingDecal(
        ev.x,
        ev.z,
        1.8,
        0.92,
        0.35,
        14.0,
        this.acidSplatTex,
        Math.random() * Math.PI * 2,
        0x366939
      );
    }
  }

  private spawnCoolingDecal(
    x: number,
    z: number,
    scale: number,
    startTemp: number,
    endTemp: number,
    maxAge: number,
    alphaMap: THREE.Texture,
    rotY: number,
    nvgColor: number
  ) {
    const cap = this.currentQuality === 'HIGH' ? 115 : 48;
    if (this.decals.length >= cap) {
      this.removeOldestDecal();
    }
    const pair = this.reg.createDualMaterial({
      temp: startTemp,
      nvgColor,
      roughness: 0.72,
      transparent: true,
      opacity: 0.88,
      polygonOffset: true,
      alphaMap,
    });
    const mesh = new THREE.Mesh(this.decalPlaneGeo, pair.thermal);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -rotY;
    mesh.position.set(x, 0.032, z);
    mesh.scale.set(scale, scale, 1);
    this.reg.bind(mesh, pair);
    this.scene.add(mesh);
    this.decals.push({ obj: mesh, meshes: [mesh], pair, age: 0, maxAge, startTemp, endTemp });
  }

  private spawnCoolingCorpse(x: number, z: number, scale: number, dirX: number, dirZ: number, isCrit: boolean) {
    const cap = this.currentQuality === 'HIGH' ? 115 : 48;
    if (this.decals.length >= cap) {
      this.removeOldestDecal();
    }
    const pair = this.reg.createDualMaterial({
      temp: 0.56,
      nvgColor: 0x2d362f,
      roughness: 0.92,
      transparent: true,
      opacity: 0.96,
    });
    const deathRig = createArticulatedDeathRigV2(scale, pair, this.reg, dirX, dirZ, isCrit);
    // Face +Z toward FOB (same orientation zombie was walking) with slight random twist on death
    deathRig.root.position.set(x, 0, z);
    deathRig.root.rotation.y = (Math.random() - 0.5) * 0.45;
    this.scene.add(deathRig.root);

    const meshes: THREE.Mesh[] = [];
    deathRig.root.traverse((ch) => {
      if (ch instanceof THREE.Mesh) meshes.push(ch);
    });
    this.decals.push({
      obj: deathRig.root,
      meshes,
      pair,
      age: 0,
      maxAge: 36,
      startTemp: 0.56,
      endTemp: 0.25,
      deathRig,
    });

    this.blood.pool(x + dirX * 0.35, z + dirZ * 0.35, 2 * scale, 0.5);
  }

  /** walls, houses and wrecks, for whatever a blast throws */
  private readonly solidAt = (x: number, z: number) => {
    const nav = this.engine.nav;
    if (nav.active) return nav.blocked(x, z);
    return z > -3.4 || site.get(x, z) === Cell.Building;
  };

  /** died in a blast of this moment: which way it throws the body, k = 1 right beside it */
  private thrownBy(x: number, z: number) {
    this.throwing = this.throwing.filter((b) => b.until > this.elapsed);
    let best: { dx: number; dz: number; k: number } | null = null;
    for (const b of this.throwing) {
      const d = Math.hypot(x - b.x, z - b.z);
      const k = (1 - d / (b.r * 1.6)) * Math.min(1, b.r / 5);
      if (k <= 0.05 || (best && best.k >= k)) continue;
      best = { dx: (x - b.x) / (d + 0.1), dz: (z - b.z) / (d + 0.1), k };
    }
    return best;
  }

  /** a body comes apart at ev.x, ev.z: blood everywhere, and how its pieces fly */
  private tear(ev: ThermalEvent, dx: number, dz: number): Omit<Tear, 'look'> {
    this.torn++;
    this.blood.burst(ev.x, 1.05, ev.z, dx, dz, 1);
    this.blood.pool(ev.x, ev.z, 2.2, 0.3);
    return {
      field: this.debris,
      flesh: this.fleshPair,
      dx,
      dz,
      force: 4.6,
      wet: (p, vel, dt, hit) => {
        const speed = vel.length();
        // it trails blood through the air and leaves a mark wherever it lands
        if (speed > 1.2 && Math.random() < dt * 34) this.blood.drop(p.x, p.y, p.z, vel.x * 0.55, vel.y * 0.55, vel.z * 0.55, 0.05 + Math.random() * 0.06);
        if (hit && speed > 0.7) this.blood.smear(p.x, p.z, vel.x, vel.z, 0.13 + Math.random() * 0.12);
      },
    };
  }

  /** one of ours is dead: he falls with his kit on, the gun drops out of his hands */
  private fellOperator(ev: ThermalEvent, dx: number, dz: number) {
    const id = ev.operatorId!;
    const rig = this.operatorRigs.get(id);
    const doll = rig?.skin ? Ragdoll.from(rig.skin.body) : null;
    if (!rig?.skin || !doll) {
      this.spawnCoolingCorpse(ev.x, ev.z, 1, dx, dz, true);
      return;
    }
    this.operatorRigs.delete(id); // no longer one of the living: the body belongs to the fallen now
    const { skin } = rig;
    rig.flashGroup.visible = rig.tripodGroup.visible = false;
    rig.root.updateMatrixWorld(true);
    if (rig.weaponGroup) {
      this.dropGun(rig.weaponGroup, dx, dz);
      rig.weaponGroup.visible = false;
    }
    const gone = () => {
      this.scene.remove(rig.root);
      rig.root.traverse((o) => this.reg.unbind(o as THREE.Mesh));
    };
    const look = this.soldierKit.look;
    if (ev.gib && look) {
      tearApart(skin.body, this.soldierKit.gibs(), { ...this.tear(ev, dx, dz), look: () => look });
      gone();
      return;
    }
    const own = this.soldierKit.ownLook(this.reg);
    if (own) skin.body.traverse((o) => (o as THREE.Mesh).isMesh && this.reg.rebind(o as THREE.Mesh, own));
    doll.push(skin.vx, skin.vz, dx, dz, 2.9);
    this.fallen.add(
      {
        root: rig.root,
        doll,
        size: 1,
        life: 90,
        cool: (heat) => own?.setTemperature(0.6 + 0.24 * heat),
        release: () => {
          gone();
          own?.thermal.dispose();
          own?.nvg.dispose();
        },
      },
      dx,
      dz
    );
  }

  /** a gun on its own: it tumbles like any other rigid piece */
  private dropGun(gun: THREE.Group, dx: number, dz: number) {
    const frame = gun.matrixWorld.clone();
    const inv = frame.clone().invert();
    const piece = new THREE.Mesh(new THREE.BufferGeometry());
    piece.userData.pair = this.fleshPair; // an empty holder: nothing of it is drawn
    const box = new THREE.Box3();
    const parts: THREE.Mesh[] = [];
    gun.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.visible) parts.push(m);
    });
    for (const m of parts) {
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)));
    }
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    for (const m of parts) {
      const pair = this.reg.pairOf(m);
      if (!pair) continue;
      const c = new THREE.Mesh(m.geometry);
      inv.clone().multiply(m.matrixWorld).decompose(c.position, c.quaternion, c.scale);
      c.position.sub(centre);
      c.userData.pair = pair;
      c.castShadow = true;
      piece.add(c);
    }
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    this.debris.add({ geometry: piece.geometry, centre, half }, piece, frame, new THREE.Vector3(dx * 1.3 + (Math.random() - 0.5), 1.1, dz * 1.3 + (Math.random() - 0.5)), new THREE.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7));
  }

  /** a low puff of road dust */
  private dust(x: number, z: number, size: number) {
    const nvg = this.currentOptic === 'nvg';
    this.spawnSmokePuff(x, 0.12, z, (Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.25, (Math.random() - 0.5) * 0.9, 0.3 * size, 1.5 * size, 1.0, nvg ? 0x4a5048 : 0x8c8c8c, 0.26);
  }

  private removeOldestDecal() {
    const oldest = this.decals.shift();
    if (!oldest) return;
    for (const m of oldest.meshes) {
      this.reg.unbind(m);
    }
    this.scene.remove(oldest.obj);
    oldest.pair.thermal.dispose();
    oldest.pair.nvg.dispose();
  }

  private psxOpRigs = new Map<
    number,
    {
      h: PsxHumanHandle;
      yaw: number;
      gun: THREE.Group;
      flash: THREE.Mesh;
      px: number;
      pz: number;
      /** smoothed ground velocity (m/s) measured from the drawn positions */
      vx: number;
      vz: number;
      moving: boolean;
      backwards: boolean;
      /** seconds since the clip last changed (no flicker between idle / walk / jog) */
      hold: number;
      anim: string;
    }
  >();

  private thrown!: ThrownNades;
  private readonly nadeTmp = new THREE.Vector3();

  private readonly gunEuler = new THREE.Euler();
  private readonly gunQuat = new THREE.Quaternion();

  private syncOperators(dt: number) {
    // Mission 0's people and the FOB squad use the same ids (0, 1, 2...): track them apart, or the old
    // bodies stay standing at the wall once a squad member takes over their id
    const soldierIds = new Set<number>();
    const psxIds = new Set<number>();

    for (const op of this.engine.renderOperators()) {
      (op.psxModel ? psxIds : soldierIds).add(op.id);
      if (op.psxModel) {
        // Mission 0's squad: Thana, Sgt. Sak and the traffic police (idle at their cars, a death fall when one is taken)
        let p = this.psxOpRigs.get(op.id);
        if (!p) {
          const pair = this.reg.createDualMaterial({ temp: 0.86, nvgColor: 0xc8bcb0, noiseScale: 0.8, noiseAmp: 0.03, solar: 0.02 });
          // a pistol held in the right hand (everyone in Mission 0 carries a handgun) + its muzzle flash
          const gun = new THREE.Group();
          const sculpted = !!addGun('HANDGUN', gun, this.reg, 0.5);
          if (!sculpted) {
            const gunPair = this.reg.createDualMaterial({ temp: 0.5, nvgColor: 0x1c1d1f, roughness: 0.5, metalness: 0.6 });
            const slide = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.19), gunPair.thermal);
            slide.position.z = 0.06;
            this.reg.bind(slide, gunPair);
            const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.045), gunPair.thermal);
            grip.position.set(0, -0.055, 0);
            grip.rotation.x = 0.25;
            this.reg.bind(grip, gunPair);
            gun.add(slide, grip);
          }
          const flashPair = this.reg.createDualMaterial({ temp: 1.0, nvgColor: 0xffe2a0, nvgEmissive: 0xffc060, nvgEmissiveIntensity: 4 });
          const flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), flashPair.thermal);
          flash.position.set(0, sculpted ? 0.06 : 0, sculpted ? 0.5 : 0.2);
          flash.visible = false;
          this.reg.bind(flash, flashPair);
          gun.add(flash);
          this.scene.add(gun);
          p = {
            h: spawnPsxHuman(op.psxModel, this.reg, pair, 'idle', op.id * 0.37, (part) => part !== 'cap' || op.id % 3 !== 1),
            yaw: op.yaw,
            gun,
            flash,
            px: op.x,
            pz: op.z,
            vx: 0,
            vz: 0,
            moving: false,
            backwards: false,
            hold: 1,
            anim: 'idle',
          };
          // every model is normalised to one height: give people their own (Thana, ex-army, stands tall)
          p.h.root.scale.setScalar(op.psxModel === MISSION0_MODELS.thana ? 1.1 : /female/i.test(op.psxModel) ? 0.95 : 1.0 + (op.id % 3) * 0.02);
          this.scene.add(p.h.root);
          this.psxOpRigs.set(op.id, p);
        }
        const alive = (op.hp ?? 1) > 0;
        // smooth everything the sim hands over frame by frame: its positions jitter (push-outs, formation
        // slots) and its yaw snaps between targets, which read as twitchy, robotic men
        const sdt = Math.max(1e-3, dt);
        const kv = 1 - Math.exp(-7 * sdt);
        const jump = Math.hypot(op.x - p.px, op.z - p.pz) > 3; // teleport (spawn / join): don't count as running
        p.vx += ((jump ? 0 : (op.x - p.px) / sdt) - p.vx) * kv;
        p.vz += ((jump ? 0 : (op.z - p.pz) / sdt) - p.vz) * kv;
        p.px = op.x;
        p.pz = op.z;
        const sp = Math.hypot(p.vx, p.vz);
        p.hold += dt;
        if (!p.moving && sp > 0.75) p.moving = true;
        else if (p.moving && sp < 0.3) p.moving = false;
        // face the target; while running for the Huey face the run
        let wantYaw = op.yaw;
        if (p.moving && op.currentTargetId === null && sp > 2.2) wantYaw = Math.atan2(p.vx, p.vz);
        let dy = wantYaw - p.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        if (alive) p.yaw += THREE.MathUtils.clamp(dy * (1 - Math.exp(-6 * dt)), -4.5 * dt, 4.5 * dt);
        // Mission 0's ending: the police (and Thana) climb into the Huey at the LZ and are aboard for the cutscene
        const m0Stage = this.engine.getMission0Stage();
        const ex = this.engine.sideOp?.arena.extraction;
        const heliDown = !!this.arenaView?.decor?.heliDown();
        const aboard = m0Stage === 'done' || (m0Stage === 'heli_extract' && heliDown && !!ex && !!op.m0Post && Math.hypot(op.x - ex.x, op.z - ex.z) < 2.2);
        p.h.root.visible = !aboard;
        if (aboard) {
          p.gun.visible = false;
          continue;
        }
        p.h.root.position.set(op.x, 0, op.z);
        p.h.root.rotation.y = p.yaw;
        const fwd = p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw);
        const back = p.backwards ? fwd < 0.15 * sp : fwd < -0.45 * sp;
        // Sgt. Sak's grenade: pistol to the left hand, the whole body behind the throw
        const throwT = op.throwing ? THROW_TOTAL - op.throwing + this.engine.stepLead : null;
        let want: string;
        let rate = 1;
        if (!alive) want = 'death';
        else if (throwT !== null) {
          want = 'throw';
          rate = 0;
        } else if (!p.moving) want = op.m0Post && this.engine.operators.includes(op) && op.id % 2 === 0 ? 'crouch' : 'idle';
        else if (back) {
          want = 'walk';
          rate = -THREE.MathUtils.clamp(sp / 1.3, 0.7, 1.6);
        } else if (sp > 2.8) {
          want = 'sprint';
          rate = THREE.MathUtils.clamp(sp / 5.2, 0.8, 1.15);
        } else if (sp > 1.6) {
          want = 'jog';
          rate = THREE.MathUtils.clamp(sp / 2.6, 0.75, 1.2);
        } else {
          want = 'walk';
          rate = THREE.MathUtils.clamp(sp / 1.3, 0.7, 1.4);
        }
        if (want !== p.anim && (p.hold > 0.35 || want === 'death' || want === 'throw')) {
          p.anim = want;
          p.hold = 0;
          p.backwards = back;
        }
        if (p.anim === want) p.h.setAnim(want as 'idle', rate);
        if (throwT !== null) p.h.setThrowTime(throwClipTime(throwT));
        const mv = p.moving ? sp : 0;
        const backwards = p.backwards;
        // guns up when there is something to shoot or the team is on the move; lowered while waiting
        const ready = alive && (op.currentTargetId !== null || mv > 0.4 || !op.m0Post || this.engine.operators.includes(op));
        p.h.setAim(ready && throwT === null && !(mv > 2.6 && !backwards) ? 1 : 0);
        p.h.update(dt);
        const hand = new THREE.Vector3();
        p.gun.visible = alive && p.h.getHand(hand);
        if (p.gun.visible) {
          const shift = throwT === null ? 0 : throwGunShift(throwT);
          const left = new THREE.Vector3();
          if (shift > 0 && p.h.getLeftHand(left)) hand.lerp(left, shift);
          // a sculpted hand holds the pistol by its grip; a PSX hand has it floating at the wrist
          const held = shift < 1 && p.h.holdGun(p.gun);
          if (!held || shift > 0) {
            p.gun.position.copy(hand);
            const free = this.gunEuler.set(THREE.MathUtils.lerp(ready ? 0 : 0.9, 0.5, shift), p.yaw, 0, 'YXZ');
            if (held) p.gun.quaternion.slerp(this.gunQuat.setFromEuler(free), shift);
            else p.gun.rotation.copy(free);
          }
          p.flash.visible = op.muzzleFlash > 0;
          if (p.flash.visible) p.flash.scale.setScalar(0.7 + Math.random() * 0.8);
        }
        continue;
      }
      let rig = this.operatorRigs.get(op.id);
      // the skinned soldier arrives after boot: swap procedural rigs once it is loaded
      // (and a soldier promoted into another class changes kit)
      if (rig && this.soldierKit.ready && rig.skin?.cls !== op.unitClass) {
        this.scene.remove(rig.root);
        rig.root.traverse((o) => this.reg.unbind(o as THREE.Mesh));
        this.operatorRigs.delete(op.id);
        rig = undefined;
      }
      if (!rig) {
        if (this.soldierKit.ready) {
          rig = createSkinnedOperatorShell(this.modelMats, this.reg);
          rig.skin = this.soldierKit.create(rig.root, this.reg, op.unitClass) ?? undefined;
        } else rig = createOperatorRigV2(this.modelMats, this.reg);
        rig.currentYaw = op.yaw;
        this.scene.add(rig.root);
        this.operatorRigs.set(op.id, rig);
      }

      // side ops: walking / bounding soldiers bob and lean into the move
      const mv = op.moveSpeed ?? 0;
      let ph = this.opWalkPhase.get(op.id) ?? 0;
      if (mv > 0.15) ph += dt * mv * 4.2;
      this.opWalkPhase.set(op.id, ph);
      const gait = Math.min(1, mv / 2.5);
      rig.root.rotation.order = 'YXZ';
      if (rig.skin) rig.root.position.set(op.x, 0, op.z);
      else {
        rig.root.position.set(op.x, mv > 0.15 ? Math.abs(Math.sin(ph)) * 0.07 * (0.5 + gait) : 0, op.z);
        rig.root.rotation.x = mv > 0.15 ? 0.04 + gait * 0.14 : 0;
        rig.root.rotation.z = mv > 0.15 ? Math.sin(ph) * 0.05 : 0;
      }

      // Smooth damped target tracking rotation (no robotic instant snapping!)
      let yawDiff = op.yaw - rig.currentYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      rig.currentYaw += yawDiff * (1 - Math.exp(-(rig.skin ? 9 : 14) * dt));
      rig.root.rotation.y = rig.currentYaw;

      // Rebuild weapon mesh if weapon or attachments changed
      const sig = op.weapon ? `${op.weapon.uid}:${op.weapon.attachments.join(',')}` : 'NONE';
      if (sig !== rig.currentWeaponSig) {
        if (rig.weaponGroup) {
          rig.weaponPivot.remove(rig.weaponGroup);
          rig.weaponGroup = null;
          rig.barrelPair = null;
        }
        rig.currentWeaponSig = sig;
        if (op.weapon) {
          const def = WEAPON_BY_ID[op.weapon.baseId];
          const built = buildWeaponMeshV2(def?.category ?? 'AR', op.weapon, this.modelMats, this.reg);
          rig.weaponPivot.add(built.group);
          rig.weaponGroup = built.group;
          rig.barrelPair = built.barrelPair;
          rig.muzzleZ = built.muzzleZ;
          rig.flashGroup.position.set(0, 0.08, built.muzzleZ + 0.04);
          rig.tripodGroup.visible = !!def?.isEmplacement;
        } else {
          rig.tripodGroup.visible = false;
        }
      }

      // Dynamic barrel heat
      if (rig.barrelPair) {
        rig.barrelPair.setTemperature(0.30 + op.barrelHeat * 0.70);
      }

      const isReloading = op.reloading > 0;
      if (rig.skin) {
        const cat = op.weapon ? WEAPON_BY_ID[op.weapon.baseId]?.category : undefined;
        driveSoldier(rig.skin, rig.root, rig.weaponPivot, {
          x: op.x,
          z: op.z,
          yaw: rig.currentYaw,
          // hands busy with a dressing read like the reload at drone height
          reloading: isReloading || (!!op.treating && op.treating.left < op.treating.total),
          fired: op.muzzleFlash > 0,
          hp: op.hp,
          handgun: cat === 'HANDGUN',
          recoil: op.recoilOffset,
          lowered: !!op.noFire,
          throwT: op.throwing ? THROW_TOTAL - op.throwing + this.engine.stepLead : null,
        }, dt);
        // the root now turns with the legs; keep an emplacement's tripod under the gun (aim)
        rig.tripodGroup.rotation.y = rig.currentYaw - rig.root.rotation.y;
      } else {
      // Tactical breathing, recoil shoulder kick, crouch-reload & idle sector scan
      const breath = Math.sin(this.elapsed * 2.3 + op.id * 1.4) * 0.018;
      const targetY = isReloading ? 0.76 : 1.0 + breath;
      rig.upperBody.position.y = THREE.MathUtils.damp(rig.upperBody.position.y, targetY, 11, dt);
      // Shoulder kickback into torso & slight upward muzzle climb on recoil
      rig.upperBody.rotation.x = THREE.MathUtils.damp(
        rig.upperBody.rotation.x,
        isReloading ? 0.24 : 0.08 - op.recoilOffset * 0.55,
        14,
        dt
      );
      rig.weaponPivot.position.z = 0.18 - op.recoilOffset * 0.9;
      rig.weaponPivot.rotation.x = THREE.MathUtils.damp(
        rig.weaponPivot.rotation.x,
        isReloading || op.noFire ? 0.58 : -op.recoilOffset * 0.65,
        14,
        dt
      );
      rig.weaponPivot.rotation.y = Math.sin(this.elapsed * 1.4 + op.id) * 0.022;
      // Subtle sector scan with head when idle
      const headScan = op.currentTargetId === null ? Math.sin(this.elapsed * 0.85 + op.id * 2.1) * 0.26 : 0;
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, headScan, 6, dt);
      }

      // Multi-fin star muzzle flash with per-frame random roll & scale
      const suppressed = op.weapon?.attachments.includes('socom_rc2') ?? false;
      const showFlash = op.muzzleFlash > 0 && !suppressed;
      rig.flashGroup.visible = showFlash;
      if (showFlash) {
        const heavy = !!op.weapon && ['LMG', 'SNIPER'].includes(WEAPON_BY_ID[op.weapon.baseId]?.category ?? '');
        jitterMuzzleFlash(rig.flashGroup, heavy);
        // on the wide CCTV picture the real flash (orange petals + gas jet) has to be big enough to read
        if (this.opticSel === 'cctv') rig.flashGroup.scale.multiplyScalar(1.7);
      }
    }

    this.thrown.sync(this.engine.pendingNades, dt, this.engine.stepLead, (n, out) => {
      // Mission 0's people and the squad share ids, and only one of the two is on the field
      const psx = this.psxOpRigs.get(n.throwerId ?? -1);
      if (psx) return psx.h.getPalm(out);
      const skin = this.operatorRigs.get(n.throwerId ?? -1)?.skin;
      if (!skin) return false;
      palmOf(skin.rHand, out);
      return true;
    });

    for (const [id, rig] of this.operatorRigs.entries()) {
      if (!soldierIds.has(id)) {
        this.scene.remove(rig.root);
        this.operatorRigs.delete(id);
      }
    }
    for (const [id, p] of this.psxOpRigs.entries()) {
      if (!psxIds.has(id)) {
        p.h.dispose();
        p.gun.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) this.reg.unbind(o as THREE.Mesh);
        });
        p.gun.removeFromParent();
        this.psxOpRigs.delete(id);
      }
    }
  }

  // ---- round 16: engineer turrets and planted mines -----------------------------------------------
  private turretField: TurretField;
  private mineMeshes = new Map<number, THREE.Mesh>();
  private fieldMats: { mine: DualMaterialPair; mineGeo: THREE.CylinderGeometry } | null = null;

  private fieldMaterials() {
    if (!this.fieldMats) {
      this.fieldMats = {
        mine: this.reg.createDualMaterial({ temp: 0.52, nvgColor: 0x3d4438, roughness: 0.8 }),
        mineGeo: new THREE.CylinderGeometry(0.32, 0.36, 0.12, 12),
      };
    }
    return this.fieldMats;
  }

  private syncFieldObjects() {
    this.turretField.sync(this.engine.turrets);

    const mines = this.engine.mines;
    const seenM = new Set<number>();
    if (mines.length) {
      const m = this.fieldMaterials();
      // a faint arming-light pulse so the field reads in FLIR without giving the position away too much
      m.mine.setTemperature(0.5 + 0.12 * (0.5 + 0.5 * Math.sin(this.elapsed * 3)));
      for (const mine of mines) {
        seenM.add(mine.id);
        let mesh = this.mineMeshes.get(mine.id);
        if (!mesh) {
          mesh = new THREE.Mesh(m.mineGeo, m.mine.thermal);
          mesh.castShadow = true;
          this.reg.bind(mesh, m.mine);
          this.scene.add(mesh);
          this.mineMeshes.set(mine.id, mesh);
        }
        const s = mine.tier === 3 ? 1.5 : mine.tier === 2 ? 1.2 : 0.9;
        mesh.scale.set(s, 1, s);
        mesh.position.set(mine.x, 0.06, mine.z);
      }
    }
    for (const [id, mesh] of this.mineMeshes) {
      if (seenM.has(id)) continue;
      this.reg.unbind(mesh);
      this.scene.remove(mesh);
      this.mineMeshes.delete(id);
    }
  }

  // ---- bought upgrades stand on the FOB (what goes up where: fob/fobStructures.ts) --------------------------
  private fobField: FobField | null = null;
  /** structures built since the armory was opened, waiting to be shown */
  private fobShow: FobEvent[] = [];
  /** the player is looking over the base (B), or the drone is showing a new structure for `t` more seconds */
  private baseLook: { x: number; z: number; pitch: number; zoom: number; t: number } | null = null;

  private readonly fobDust = (x: number, y: number, z: number) => {
    this.spawnSmokePuff(x, y, z, (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 1.6, 0.7, 3.2, 1.9, this.currentOptic === 'nvg' ? 0x4a4a40 : 0x9a9a98, 0.34);
  };

  private baseEase = 0;
  private fobStateNow: FobState | null = null;
  private fobStateAge = 0;
  private fobRun = -1;

  private syncFobUpgrades(dt: number) {
    const f = this.fobField;
    if (!f) return;
    const e = this.engine;
    f.group.visible = !e.sideOp; // side ops are fought 2 km away
    if (e.sideOp) return;
    // bought behind the armory window: hold the build until the player can see it
    const newRun = this.fobRun !== e.runSerial;
    if (e.pausedByModal && f.built && !newRun) return;
    this.fobStateAge -= dt;
    if (!this.fobStateNow || newRun || this.fobStateAge <= 0) {
      this.fobStateAge = 0.2;
      this.fobStateNow = fobState(e, !!e.campaign);
    }
    if (newRun) {
      // another run's base: it simply stands there, only what is bought during the run gets shown
      this.fobRun = e.runSerial;
      this.fobShow.length = 0;
      this.baseLook = null;
      f.clear();
    }
    f.update(this.fobStateNow, dt, this.elapsed, this.fobDust);
    this.fobShow.push(...f.takeEvents());
    if (e.phase === 'COMBAT') this.fobShow.length = 0;
    if (this.fobShow.length && (!this.baseLook || this.baseLook.t <= 0)) {
      const s = this.fobShow.shift()!;
      this.baseLook = { x: s.x, z: s.z - 1, pitch: 40, zoom: 0.42 + Math.min(0.3, s.h * 0.03), t: SHOW_TIME };
    }
  }

  /** Look over the FOB yard / back to the kill zone. Off by itself when a wave starts. */
  public toggleBaseView(on: boolean) {
    this.baseLook = on ? { x: 0, z: 11, pitch: 46, zoom: 0.95, t: Infinity } : null;
  }
  // ---- round 17: side ops are fought on their own procedural map, far off the FOB map ----------------
  private arenaView: {
    seed: number;
    kind: string;
    theme: string | undefined;
    meshes: ArenaMeshes;
    civ:
      | { kind: 'psx'; handle: PsxHumanHandle; dispose: () => void }
      | { kind: 'box'; rig: ReturnType<typeof buildCivilianRig>; dispose: () => void }
      | null;
    decor: Mission0Decor | null;
    /** น้ำท่วม condition: the water over the streets */
    water: FloodWater | null;
    /** ไฟดับ / หมอกหนา condition: what the team can't see */
    veil: SightVeil | null;
    /** which model kits it was built with (a kit that arrives late rebuilds the map) */
    kit: string;
  } | null = null;
  private eventProps: EventProps | null = null;
  private extractionSmoke = 0;

  private buildArenaView(arena: ArenaLayout, withCiv: boolean): NonNullable<DroneRenderer['arenaView']> {
    // what an event is about is on the map for whoever walks round it, but drawn by EventProps
    const meshes = buildArenaMeshes(arena.blocks.some((b) => b.event) ? { ...arena, blocks: arena.blocks.filter((b) => !b.event) } : arena, this.reg, getCityKit(), getStreetKit());
    this.scene.add(meshes.group);
    let civ: NonNullable<DroneRenderer['arenaView']>['civ'] = null;
    if (withCiv) {
      if (arena.kind === 'mission0') {
        const daoPair = this.reg.createDualMaterial({ temp: 0.9, nvgColor: 0xd0c2b4, noiseScale: 0.8, noiseAmp: 0.03, solar: 0.02 });
        const handle = spawnPsxHuman('dao', this.reg, daoPair, 'idle', 0);
        handle.root.scale.setScalar(0.84); // well under Thana (1.1): round 9, Tawan still read her as the bigger one
        this.scene.add(handle.root);
        civ = { kind: 'psx', handle, dispose: () => handle.dispose() };
      } else {
        const rig = buildCivilianRig(this.reg);
        this.scene.add(rig.root);
        civ = { kind: 'box', rig, dispose: () => rig.dispose() };
      }
    }
    const decor = arena.kind === 'mission0' ? createMission0Decor(this.reg, this.scene) : null;
    const water = this.engine.hasCondition('flood') ? new FloodWater(arena.bounds) : null;
    if (water) this.scene.add(water.mesh);
    const fog = this.engine.hasCondition('fog');
    const storm = this.engine.sideOp?.event?.id === 'storm';
    const veil = fog || storm || this.engine.hasCondition('dark') ? new SightVeil(fog || storm, storm) : null;
    if (veil) this.scene.add(veil.mesh);
    return { seed: arena.seed, kind: arena.kind, theme: arena.theme, meshes, civ, decor, water, veil, kit: kitsIn() };
  }

  private syncArena(dt: number) {
    const s = this.engine.sideOp;
    const seed = s ? s.arena.seed : -1;
    const kind = s ? s.arena.kind : '';
    // the city kit finished loading after the op started: rebuild the map with it
    const kitLate = !!this.arenaView && this.arenaView.kit !== kitsIn();
    if (this.arenaView && (this.arenaView.seed !== seed || this.arenaView.kind !== kind || this.arenaView.theme !== s?.arena.theme || kitLate)) {
      this.arenaView.meshes.dispose();
      this.arenaView.civ?.dispose();
      this.arenaView.decor?.dispose();
      for (const fx of [this.arenaView.water, this.arenaView.veil]) {
        if (!fx) continue;
        this.scene.remove(fx.mesh);
        fx.dispose();
      }
      this.arenaView = null;
      this.cameraSnap = true;
    }
    const ev = s?.event ?? null;
    // (rebuilt with the map when a kit arrives late: the ambulance comes out of one)
    if (this.eventProps && (this.eventProps.ev !== ev || !this.arenaView)) {
      this.eventProps.dispose();
      this.eventProps = null;
    }
    if (this.fobStreet) this.fobStreet.group.visible = !s; // a side op is fought 2 km away
    if (!s) {
      this.fobStreet?.update({ dt: this.engine.pausedByModal ? 0 : dt, elapsed: this.elapsed, x: this.targetX, z: this.targetZ, spawnPuff: this.spawnDecorPuff });
      return;
    }
    if (!this.arenaView) {
      const warm = this.warmMission0;
      if (kind === 'mission0' && warm && warm.layout === mission0LayoutVersion()) {
        // built behind the loading screen: just put it on stage
        this.warmMission0 = null;
        this.scene.add(...warm.objects);
        this.arenaView = warm.view;
        this.arenaView.seed = seed;
      } else this.arenaView = this.buildArenaView(s.arena, !!s.civ);
      this.cameraSnap = true;
    }
    const decor = this.arenaView.decor;
    if (decor) {
      this.engine.setMission0HeliDown(decor.heliDown());
      decor.update({
        dt,
        elapsed: this.elapsed,
        stage: this.engine.getMission0Stage(),
        crashT: this.engine.getMission0CrashT(),
        camera: this.camera,
        extraction: s.arena.extraction,
        spawnPuff: this.spawnDecorPuff,
      });
    }
    if (ev && ev.id !== 'storm') {
      this.eventProps ??= new EventProps(ev, this.reg, this.scene);
      this.eventProps.update(ev, this.engine.pausedByModal ? 0 : dt);
    }
    this.arenaView.meshes.dressing?.update({ dt: this.engine.pausedByModal ? 0 : dt, elapsed: this.elapsed, x: this.targetX, z: this.targetZ, spawnPuff: this.spawnDecorPuff });
    this.arenaView.water?.update(this.engine.pausedByModal ? 0 : dt, this.currentOptic === 'nvg', { x: this.targetX, z: this.targetZ }, this.waders());
    this.arenaView.veil?.update(this.engine.pausedByModal ? 0 : dt, this.currentOptic === 'nvg', { x: this.targetX, z: this.targetZ }, this.engine.operators, this.engine.weatherMods().sensorRange, this.engine.litPatches(), ev?.id === 'storm' ? this.engine.stormLevel() : 1);
    const civView = this.arenaView.civ;
    if (civView && s.civ) {
      if (civView.kind === 'psx') {
        // Mission 0 cutscene: Dao sits in the Huey's door, then the tentacle has her
        const o = decor?.daoOverride();
        if (o) {
          civView.handle.root.visible = o.visible;
          civView.handle.root.position.set(o.x, o.y, o.z);
          civView.handle.root.rotation.y = o.yaw;
          civView.handle.setAnim(o.anim, 1);
          civView.handle.setCower(0);
        } else {
          civView.handle.root.visible = true;
          civView.handle.root.position.set(s.civ.x, 0, s.civ.z);
          civView.handle.root.rotation.y = s.civ.yaw;
          // Dao runs scared: a hunched jog with both hands over her head, cowering when the team stops
          civView.handle.setAnim(s.civ.speed > 0.35 ? 'jog' : 'idle', s.civ.speed > 0.35 ? THREE.MathUtils.clamp(s.civ.speed / 2.2, 0.75, 1.15) : 1);
          civView.handle.setCower(1);
        }
        civView.handle.update(dt);
      } else {
        const civRig = civView.rig;
        civRig.root.position.set(s.civ.x, 0, s.civ.z);
        civRig.root.rotation.y = s.civ.yaw;
        const walk = Math.min(1, s.civ.speed / 1.2);
        const ph = s.civ.stride;
        civRig.lLeg.rotation.x = Math.sin(ph) * 0.55 * walk;
        civRig.rLeg.rotation.x = -Math.sin(ph) * 0.55 * walk;
        // crouched, hands held in close to the chest: a scared civilian, not a soldier
        civRig.body.rotation.x = 0.22;
        civRig.lArm.rotation.set(-1.1 + Math.sin(ph) * 0.1 * walk, 0, 0.35);
        civRig.rArm.rotation.set(-1.1 - Math.sin(ph) * 0.1 * walk, 0, -0.35);
        civRig.root.position.y = Math.abs(Math.sin(ph)) * 0.05 * walk;
      }
    }
    // coloured marker smoke drifting off the pickup point
    const ex = s.arena.extraction;
    if (ex && s.id === 'convoy') {
      this.extractionSmoke -= dt;
      if (this.extractionSmoke <= 0) {
        this.extractionSmoke = 0.35;
        const nvg = this.currentOptic === 'nvg';
        this.spawnSmokePuff(ex.x + 3, 0.4, ex.z - 3, 0.5, 1.4, -0.2, 0.4, 3.2, 4.5, nvg ? 0x9a958c : 0xe6e6e6, 0.45);
      }
    }
  }

  /** everybody standing in the flood */
  private *waders() {
    for (const o of this.engine.operators) yield { x: o.x, z: o.z, speed: o.moveSpeed ?? 0, yaw: o.yaw };
    const civ = this.engine.sideOp?.civ;
    if (civ) yield { x: civ.x, z: civ.z, speed: civ.speed, yaw: civ.yaw };
    const by = this.engine.sideOp?.event?.follow;
    if (by && !by.gone) yield { x: by.x, z: by.z, speed: by.speed, yaw: by.yaw };
    for (const e of this.engine.enemies) yield { x: e.x, z: e.z, speed: e.speedNow ?? 0, yaw: e.faceYaw ?? 0 };
  }

  private syncEnemies() {
    const animDt = this.engine.pausedByModal ? 0 : this.lastRealDt * this.engine.gameSpeed;
    const glbCap = this.currentQuality === 'LOW' || this.isSoftwareGl ? 30 : 90;
    const glbIds = this.glbZombies.sync(this.engine.enemies, animDt, glbCap);
    this.heavies.sync(this.engine.enemies, animDt, glbIds);
    this.debris.update(animDt);
    this.fallen.update(animDt);
    this.blood.update(animDt, this.currentOptic === 'nvg');
    this.zombieHorde.sync(this.engine.enemies, glbIds);
    this.glbAircraft.update(this.lastRealDt);

    const activeBossIds = new Set<number>();
    for (const e of this.engine.enemies) {
      if ((!e.isBoss && !e.isMiniBoss) || glbIds.has(e.id)) continue; // the capsule bodies are only a fallback for a missing model
      activeBossIds.add(e.id);
      let rig = this.bossRigs.get(e.id);
      if (!rig) {
        rig = createBossRigV2(e.type === 'TYR' ? 'TYR' : 'JUG', this.modelMats, this.reg);
        this.scene.add(rig.root);
        this.bossRigs.set(e.id, rig);
      }
      rig.root.position.set(e.x, 0, e.z);
      rig.root.rotation.y = e.faceYaw ?? 0;
      const stride = e.stridePhase;
      rig.leftLeg.rotation.x = Math.sin(stride) * 0.45;
      rig.rightLeg.rotation.x = -Math.sin(stride) * 0.45;
      rig.leftArm.rotation.x = Math.cos(stride) * 0.35;
      rig.rightArm.rotation.x = -Math.cos(stride) * 0.35;
      rig.torso.rotation.x = (e.chargeTimer > 0 ? 0.34 : 0.14) - e.hitFlinch * 0.55;
      rig.torso.rotation.z = Math.sin(stride) * 0.08;

      if (e.armorBroken) {
        rig.armorMeshes.forEach((m) => (m.visible = false));
      }
    }

    for (const [id, rig] of this.bossRigs.entries()) {
      if (!activeBossIds.has(id)) {
        this.scene.remove(rig.root);
        this.bossRigs.delete(id);
      }
    }
  }

  private createTracerBundle(): THREE.Group {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(this.tracerCoreGeo, this.tracerCoreMat);
    const halo = new THREE.Mesh(this.tracerHaloGeo, this.tracerHaloMat);
    grp.add(core, halo);
    return grp;
  }

  private rocketPuff = new Map<number, number>();
  private syncProjectiles() {
    // Motion-blurred tracer streaks: length ≈ distance travelled during a ~1/40 s camera exposure,
    // never shorter than the round's authored tracer length; width from the calibre.
    // Round 17: like real sensor footage, each round only shows as a long thin streak for 1-3 frames,
    // somewhere along its flight (rocket / grenade rounds stay visible the whole way)
    const projs = this.engine.projectiles;
    const rounds = this.tracerScratch;
    rounds.length = 0;
    const seen = this.tracerFrames;
    const alive = new Set<number>();
    for (const b of projs) {
      alive.add(b.id);
      const v = Math.hypot(b.vx, b.vy, b.vz) || b.speed;
      const slow = !!b.splash;
      // round 19: the Carl Gustaf round is a rocket: hot motor glow + a grey smoke trail laid along its path
      if (slow && (b.splash ?? 0) >= 5.5 && !this.engine.pausedByModal) {
        const last = this.rocketPuff.get(b.id) ?? 0;
        if (b.traveled - last > 0.7) {
          this.rocketPuff.set(b.id, b.traveled);
          const nvg = this.currentOptic === 'nvg';
          const sp = (Math.random() - 0.5) * 0.5;
          this.spawnSmokePuff(b.x - (b.vx / v) * 0.6, b.y, b.z - (b.vz / v) * 0.6, sp, 0.25 + Math.random() * 0.3, -sp, 0.35, 2.2 + Math.random() * 0.8, 2.6 + Math.random(), nvg ? 0x58544e : 0xb4b4b4, 0.55);
          this.pushThermalFlash(b.x, b.y, b.z, 0.35, 0.05);
        }
      }
      if (!slow) {
        const h = ((b.id * 2654435761) >>> 0) / 4294967296;
        const windowStart = h * 0.45 * Math.min(b.missDist, b.maxRange, 18);
        if (b.traveled < windowStart) continue;
        const shown = seen.get(b.id) ?? 0;
        const maxFrames = 1 + (b.id % 3);
        if (shown >= maxFrames) continue;
        if (!this.engine.pausedByModal) seen.set(b.id, shown + 1);
      }
      // round 19: longer streaks (Tawan) — up to 28 m
      const want = slow ? Math.max(b.tracerLen * 2.2, v * 0.045) : Math.max(11, v * 0.16);
      rounds.push({
        x: b.x,
        y: b.y,
        z: b.z,
        dx: b.vx || b.dirX,
        dy: b.vy,
        dz: b.vz || b.dirZ,
        len: Math.max(0.8, Math.min(slow ? 14 : 28, want, b.traveled + 0.6)),
        width: (slow ? 0.18 : 0.128) * b.tracerWidth * (b.isHeavyCaliber ? 1.35 : 1),
      });
    }
    if (seen.size > 600) for (const id of seen.keys()) if (!alive.has(id)) seen.delete(id);
    if (this.rocketPuff.size > 40) for (const id of this.rocketPuff.keys()) if (!alive.has(id)) this.rocketPuff.delete(id);
    this.tracers.update(this.camera, this.elapsed, rounds);
  }

  /** Spitter jets: a puff of mist at the mouth, the stream itself, and drops kicked up where it lands */
  private syncVenom(realDt: number) {
    const isNvg = this.currentOptic === 'nvg';
    const dt = this.engine.pausedByModal ? 0 : Math.min(0.1, realDt) * this.engine.gameSpeed;
    const mist = isNvg ? 0x8eff84 : 0xffffff;
    this.venom.update(
      dt,
      this.engine.acidGlobs,
      isNvg,
      (x, y, z, dx, dz) => this.spawnSmokePuff(x + dx * 0.2, y, z + dz * 0.2, dx * 2.4, 0.3, dz * 2.4, 0.2, 0.85, 0.4, mist, 0.4),
      (x, y, z, dx, dz) => {
        if (Math.random() > dt * 60) return;
        this.spawnVenomDrops(x, y, z, dx, dz, 1);
        if (Math.random() < 0.15) this.spawnSmokePuff(x, y, z, dx * 0.8, 0.7, dz * 0.8, 0.3, 1.1, 0.5, mist, 0.3);
      }
    );
  }

  private spawnVenomDrops(x: number, y: number, z: number, dx: number, dz: number, count: number) {
    for (let i = 0; i < count && this.particles.length <= 210; i++) {
      const m = new THREE.Mesh(this.bloodDropGeo, this.currentOptic === 'nvg' ? this.venomDropMat : this.bloodDropMat);
      m.position.set(x, y, z);
      m.scale.setScalar(0.7 + Math.random() * 0.8);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        // carries on along the jet, sprayed sideways
        vx: dx * (0.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 4.5,
        vy: 1.2 + Math.random() * 3.2,
        vz: dz * (0.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 4.5,
        gravity: 14,
        drag: 0.96,
        rx: 0,
        rz: 0,
        life: 0.3 + Math.random() * 0.3,
        maxLife: 0.6,
        alignToVelocity: true,
      });
    }
  }

  private syncParticlesAndDecals(dt: number) {
    windField.update(dt);
    this.volumes.update(dt);
    if (this.volumes.live.length) {
      const nvg = this.currentOptic === 'nvg';
      for (const [kind, { look }] of this.volumes.recordings) {
        const P = FX.explosion[kind];
        // on FLIR the grey is a temperature, not a colour: take the number as it is
        if (nvg) {
          look.smoke.set(P.smokeColor);
          look.dust.set(P.dustColor);
        } else {
          look.smoke.set(P.smokeColorThermal).convertLinearToSRGB();
          look.dust.copy(look.smoke).multiplyScalar(0.72);
        }
      }
    }
    airLight.begin(dt);
    this.updateBlastLight(dt);
    this.syncFlares(dt);
    this.syncFires(dt);
    airLight.end(this.currentOptic !== 'nvg');
    this.blastFronts.update(dt, this.currentOptic === 'nvg' ? 0xd8cfc0 : 0xffffff);
    this.fireballs.update(dt);
    this.smokeTrails.update(dt, this.camera, this.currentOptic === 'nvg');
    this.updateThermalFlash(dt);
    // 1. Kinetic particles (sparks, blood droplets, ejected brass, dropped mags)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.mesh.position.y > 0.04 || p.vy > 0) {
        p.vy -= p.gravity * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vz *= Math.pow(p.drag, dt * 60);
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;

        // cluster bomblets lay a grey smoke trail behind them
        if (p.trail !== undefined) {
          p.trail -= dt;
          if (p.trail <= 0) {
            p.trail = this.currentQuality === 'HIGH' ? 0.06 : 0.11;
            const pos = p.mesh.position;
            this.spawnSmokePuff(pos.x, pos.y, pos.z, 0, 0.25, 0, 0.35, 1.1, 1.3, this.currentOptic === 'nvg' ? 0x34423a : 0xb0b0b0, 0.4);
          }
        }

        if (p.alignToVelocity) {
          _tmpVec.set(p.vx, p.vy, p.vz);
          if (_tmpVec.lengthSq() > 0.01) {
            _tmpVec.normalize();
            p.mesh.quaternion.setFromUnitVectors(_upAxis, _tmpVec);
          }
        } else {
          p.mesh.rotation.x += p.rx * dt;
          p.mesh.rotation.z += p.rz * dt;
        }

        if (p.mesh.position.y <= 0.04) {
          p.mesh.position.y = 0.04;
          if (p.isCasing && !p.bounced) {
            p.bounced = true;
            p.vy = 0.7 + Math.random() * 0.8;
            p.vx *= 0.42;
            p.vz *= 0.42;
            // round 19: 30% of the brass kicks off at a random angle when it hits the ground
            if (Math.random() < 0.3) {
              const a = Math.random() * Math.PI * 2;
              const s = 0.6 + Math.random() * 1.4;
              p.vx = Math.sin(a) * s;
              p.vz = Math.cos(a) * s;
              p.rx = (Math.random() - 0.5) * 40;
              p.rz = (Math.random() - 0.5) * 40;
            }
            SoundEngine.playCasingClink();
          } else {
            p.vx *= 0.2;
            p.vy = 0;
            p.vz *= 0.2;
          }
        }
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // 2. Soft billboard smoke / gunsmoke / dust / blood mist / fire puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life / s.maxLife);
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.position.z += s.vz * dt;
      // drag pulls smoke toward the speed of the air round it (fx/windField.ts): breeze, eddies, rotor, blasts
      const at = s.sprite.position;
      const w = windField.sample(at.x, at.y, at.z, this.washTmp);
      const drag = 1 - Math.pow(0.95, dt * 60);
      s.vx += (w.x - s.vx) * drag;
      s.vy += (w.y + s.rise * (1 - t) - s.vy) * (1 - Math.pow(0.97, dt * 60));
      s.vz += (w.z - s.vz) * drag;
      if (at.y < 0.15 && !s.flat) at.y = 0.15;
      if (s.flat) at.y = THREE.MathUtils.clamp(at.y, 0.08, 0.6);
      if (s.windX) s.vx += s.windX * dt;
      if (s.windZ) s.vz += s.windZ * dt;
      if (s.spin) {
        // it turns while it is young and swirling, then only drifts
        const turn = s.spin * (1 - t) * (1 - t) * dt;
        if (s.flat) s.sprite.rotation.z += turn;
        else (s.mat as THREE.SpriteMaterial).rotation += turn;
      }
      if (s.mat instanceof PuffMaterial) {
        s.mat.puff.x = t;
        s.mat.puff.y = s.maxLife - s.life;
      }
      const curScale = THREE.MathUtils.lerp(s.startScale, s.endScale, Math.pow(t, 0.72));
      // it breathes a little, each puff in its own time
      const breath = s.mat instanceof PuffMaterial ? 1 + 0.13 * t * Math.sin(s.mat.puff.y * 1.7 + s.mat.puff.z) : 1;
      s.sprite.scale.set(curScale * (s.aspect ?? 1) * breath, curScale / breath, 1);
      s.mat.opacity = s.baseOpacity * (1 - t * t);
      if (s.life <= 0) {
        this.scene.remove(s.sprite);
        s.mat.dispose();
        this.smokePuffs.splice(i, 1);
      }
    }

    // 3. Exponentially cooling splatters, craters, footprints & articulated death rigs
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.age += dt;
      if (d.deathRig && !d.deathRig.done) {
        updateArticulatedDeathRig(d.deathRig, dt);
      }
      const t = Math.min(1, d.age / d.maxAge);
      const temp = d.endTemp + (d.startTemp - d.endTemp) * Math.exp(-3.2 * t);
      d.pair.setTemperature(temp);
      if (t > 0.82 && d.pair.setOpacity) {
        d.pair.setOpacity(Math.max(0, 1 - (t - 0.82) / 0.18));
      }
      if (d.age >= d.maxAge) {
        for (const m of d.meshes) {
          this.reg.unbind(m);
        }
        this.scene.remove(d.obj);
        d.pair.thermal.dispose();
        d.pair.nvg.dispose();
        this.decals.splice(i, 1);
      }
    }

    // 4. Decay pooled NVG lights
    for (const slot of this.muzzleLightPool) {
      if (slot.life > 0) {
        slot.life -= dt;
        if (slot.life <= 0) slot.light.intensity = 0;
      }
    }
  }

  private syncTacticalOverlays(dt: number) {
    // Selection is drawn as HUD symbology (leader line + track box, see SelectionTracker);
    // the old ground ring and range arc are gone from the map.
    this.selectionRing.visible = false;
    this.rangeArcMesh.visible = false;

    while (this.peqLaserGroup.children.length > 0) {
      const ch = this.peqLaserGroup.children[0] as THREE.Line;
      ch.geometry.dispose(); // material is the shared peqLaserMat
      this.peqLaserGroup.remove(ch);
    }

    if (this.currentOptic === 'nvg') {
      for (const op of this.engine.operators) {
        if (!op.weapon || !op.weapon.attachments.includes('peq15')) continue;
        const target = op.currentTargetId ? this.engine.enemies.find((e) => e.id === op.currentTargetId) : null;
        const tx = this.engine.laserActive ? this.engine.laserWorldX : target ? target.x : op.x + Math.sin(op.yaw) * 35;
        const tz = this.engine.laserActive ? this.engine.laserWorldZ : target ? target.z : op.z + Math.cos(op.yaw) * 35;
        // round 26 (Tawan): a person holds the laser, not an aimbot. The dot lags behind a target
        // switch (bigger jumps take longer to settle, with a little overshoot), and it never sits
        // still: slow breathing drift plus a fine pulse tremor, bigger the farther the target is.
        let s = this.laserAim.get(op.id);
        if (!s) {
          s = { x: tx, z: tz, vx: 0, vz: 0, seed: Math.random() * 100 };
          this.laserAim.set(op.id, s);
        }
        const gap = Math.hypot(tx - s.x, tz - s.z);
        const stiff = gap > 6 ? 26 : 42; // spring: ~0.35-0.5 s to swing onto a new target
        const damp = 2 * Math.sqrt(stiff) * 0.78; // a touch under-damped: small overshoot, then settles
        const sdt = Math.min(dt, 0.05);
        s.vx += ((tx - s.x) * stiff - s.vx * damp) * sdt;
        s.vz += ((tz - s.z) * stiff - s.vz * damp) * sdt;
        s.x += s.vx * sdt;
        s.z += s.vz * sdt;
        const range = Math.hypot(s.x - op.x, s.z - op.z);
        const amp = 0.06 + range * 0.012;
        const tt = this.elapsed + s.seed;
        const breath = Math.sin(tt * 1.5); // ~14 breaths a minute
        const swayX = (Math.sin(tt * 0.9) * 0.8 + breath * 0.4 + Math.sin(tt * 11.3) * 0.12 + Math.sin(tt * 17.1) * 0.07) * amp;
        const swayZ = (breath * 0.9 + Math.cos(tt * 0.7) * 0.5 + Math.sin(tt * 13.7) * 0.12) * amp;
        const pts = [new THREE.Vector3(op.x, 1.45, op.z), new THREE.Vector3(s.x + swayX, 1.0, s.z + swayZ)];
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.peqLaserMat);
        this.peqLaserGroup.add(line);
      }
    }

    // round 26 (Tawan): aim point and incoming fire missions are HUD lock brackets now
    // (components/TargetDesignator.tsx); the old fat ground rings stay hidden
    this.laserTargetRing.visible = false;
  }

  private updateCameraAndSensors(dt: number) {
    // WASD / Arrow keyboard pan & [ / ] orbit rotation
    if (!this.engine.pausedByModal && this.heldKeys.size > 0) {
      const panSpeed = 26 * this.goalZoomMult * dt;
      const cosY = Math.cos(this.yawRad);
      const sinY = Math.sin(this.yawRad);
      let forward = 0;
      let right = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forward += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forward -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) right += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) right -= 1;

      if (forward !== 0 || right !== 0) {
        this.goalTargetX = THREE.MathUtils.clamp(
          this.goalTargetX + (right * cosY - forward * sinY) * panSpeed,
          -22,
          22
        );
        this.goalTargetZ = THREE.MathUtils.clamp(
          this.goalTargetZ + (-forward * cosY - right * sinY) * panSpeed,
          -85,
          6
        );
      }
      if (this.heldKeys.has('BracketLeft')) {
        this.goalYawRad = THREE.MathUtils.clamp(this.goalYawRad - 1.15 * dt, -0.74, 0.74);
      }
      if (this.heldKeys.has('BracketRight')) {
        this.goalYawRad = THREE.MathUtils.clamp(this.goalYawRad + 1.15 * dt, -0.74, 0.74);
      }
    }

    // Locked framing: look point and depression angle are fixed, zoom only within a narrow band,
    // orbit (yaw) stays free as before
    const so = this.engine.sideOp;
    if (so && this.engine.operators.length) {
      // side ops: the drone rides high over the team on its own map, looking a little ahead of them
      let cx = 0;
      let cz = 0;
      for (const op of this.engine.operators) {
        cx += op.x;
        cz += op.z;
      }
      cx /= this.engine.operators.length;
      cz /= this.engine.operators.length;
      const routeOp = so.arena.routeLen > 0;
      const isM0 = so.arena.kind === 'mission0';
      this.goalTargetX = cx;
      this.goalTargetZ = cz - (isM0 ? 4 : routeOp ? 5 : 2);
      if (isM0) {
        // Mission 0 (Tawan): the drone sits ahead of the team looking back up the street, so Dao runs at the
        // camera with Thana backing up behind her, and what he is shooting at fills the top of the frame
        const lead = this.engine.operators[0];
        const civ = so.civ;
        const mx = civ ? (lead.x + civ.x) / 2 : lead.x;
        const mz = civ ? (lead.z + civ.z) / 2 : lead.z;
        this.goalTargetX = mx;
        // running for the Huey: look ahead at the LZ instead
        this.goalTargetZ = this.engine.getMission0Stage() === 'heli_extract' ? mz - 6 : mz + 4.5;
      }
      const crashT = isM0 ? this.engine.getMission0CrashT() : null;
      if (crashT !== null && so.arena.extraction) {
        // heli crash cutscene: frame the LZ and the wreck site, not the squad
        this.goalTargetX = so.arena.extraction.x + MISSION0_CRASH.wreck.dx * 0.4;
        this.goalTargetZ = so.arena.extraction.z - 1.5;
        // the whole cutscene shakes (rotor judder, then the crash)
        if (crashT < MISSION0_CRASH.beat) this.shakeMag = Math.max(this.shakeMag, crashT > MISSION0_CRASH.grab ? 0.32 : 0.16);
      }
      this.goalPitchDeg = isM0 ? 46 : SIDE_OP_PITCH_DEG;
    } else {
      this.goalTargetX = DEFAULT_TARGET_X;
      this.goalTargetZ = DEFAULT_TARGET_Z;
      this.goalPitchDeg = DEFAULT_PITCH_DEG;
    }
    this.goalZoomMult = THREE.MathUtils.clamp(this.goalZoomMult, ZOOM_MIN, ZOOM_MAX);
    // the drone swings back over the yard: a new structure going up, or the player's base view
    let zoomGoal = this.goalZoomMult;
    let ease = so ? 3 : 9;
    if (this.baseLook && (so || this.engine.phase === 'COMBAT' || this.baseLook.t <= 0)) this.baseLook = null;
    if (this.baseLook) {
      if (!this.engine.pausedByModal) this.baseLook.t -= dt;
      this.goalTargetX = this.baseLook.x;
      this.goalTargetZ = this.baseLook.z;
      this.goalPitchDeg = this.baseLook.pitch;
      zoomGoal = this.baseLook.zoom;
      ease = 3.2;
      this.baseEase = 1.2;
    } else if (!so && this.baseEase > 0) {
      this.baseEase -= dt; // glide home as gently as it came
      ease = 3.2;
    }

    // Smooth exponential damping for stabilized drone gimbal (a map change cuts straight over)
    const cut = this.cameraSnap;
    if (this.cameraSnap) {
      this.cameraSnap = false;
      this.targetX = this.goalTargetX;
      this.targetZ = this.goalTargetZ;
      this.pitchDeg = this.goalPitchDeg;
    }
    this.targetX = THREE.MathUtils.damp(this.targetX, this.goalTargetX, ease, dt);
    this.targetZ = THREE.MathUtils.damp(this.targetZ, this.goalTargetZ, ease, dt);
    this.yawRad = THREE.MathUtils.damp(this.yawRad, this.goalYawRad, 9, dt);
    this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, this.goalPitchDeg, 4, dt);
    this.zoomMult = THREE.MathUtils.damp(this.zoomMult, zoomGoal, ease, dt);

    const isM0Cam = so?.arena.kind === 'mission0';
    const baseFov = isM0Cam ? 22.0 : this.currentFovMode === 'NFOV' ? 18.0 : 34.0;
    const closeUp = so && isAlley(so.id) ? ALLEY_FOV_MULT : 1;
    const targetFov = isM0Cam ? 22.0 :
      THREE.MathUtils.clamp(baseFov * this.zoomMult * closeUp, closeUp < 1 ? 10.0 : 12.0, 44.0);
    this.currentFov = cut ? targetFov : THREE.MathUtils.damp(this.currentFov, targetFov, 8, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle organic drone loiter drift (+/-1.8 deg) + micro gimbal vibration + explosion trauma shake
    this.shakeMag *= Math.exp(-5.5 * dt);
    if (this.shakeMag < 0.005) this.shakeMag = 0;
    const shakeX = this.shakeMag > 0 ? Math.sin(this.elapsed * 43) * this.shakeMag * 0.85 : 0;
    const shakeY = this.shakeMag > 0 ? Math.cos(this.elapsed * 37) * this.shakeMag * 0.65 : 0;

    const droneDrift = Math.sin(this.elapsed * 0.14) * (1.8 * (Math.PI / 180));
    const jitterX = Math.sin(this.elapsed * 2.1) * 0.09 + Math.cos(this.elapsed * 3.7) * 0.06;
    const jitterY = Math.cos(this.elapsed * 1.9) * 0.07;
    const totalYaw = (isM0Cam ? Math.PI : 0) + this.yawRad + droneDrift;
    const pitchRad = this.pitchDeg * (Math.PI / 180);
    const m0Crash = isM0Cam && this.engine.getMission0CrashT() !== null;
    const radius = isM0Cam ? (m0Crash ? 84 : 56) : 80;
    const horizDist = Math.cos(pitchRad) * radius;

    const camX = this.targetX + Math.sin(totalYaw) * horizDist + jitterX + shakeX;
    const camY = Math.sin(pitchRad) * radius + jitterY + shakeY;
    const camZ = this.targetZ + Math.cos(totalYaw) * horizDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.targetX + shakeX * 0.5, 0, this.targetZ + shakeY * 0.5);
    if (so) {
      // side ops bring contacts in where the player cannot see them
      this.camera.updateMatrixWorld();
      this.droneViewProj.copy(this.camera.projectionMatrix);
      if (closeUp < 1) {
        // the close-up is a crop of the normal frame: contacts still start outside the normal one, not nearer the team
        const crop = Math.tan(THREE.MathUtils.degToRad(this.currentFov / 2)) / Math.tan(THREE.MathUtils.degToRad(this.currentFov / closeUp / 2));
        this.droneViewProj.elements[0] *= crop;
        this.droneViewProj.elements[5] *= crop;
      }
      this.droneViewProj.multiply(this.camera.matrixWorldInverse);
      this.engine.setDroneView(this.droneViewProj.elements, camX, camY, camZ);
    }

    // Sharp round the look point: on the FOB map that covers the wall and the ground in front of it
    this.camera.getWorldDirection(_viewDir);
    const viewDepth = (x: number, z: number) => _projVec.set(x, 0, z).sub(this.camera.position).dot(_viewDir);
    const focus = viewDepth(this.targetX, this.targetZ);
    const band = so && !isM0Cam ? SHARP_BAND_SIDE_OP : SHARP_BAND;
    let sharpNear = focus * (1 - band);
    let sharpFar = focus * (1 + band);
    // while the player holds the IR mark, the sharp range reaches out to what is being marked; the squad stays in it
    if (this.engine.laserActive) {
      const mark = viewDepth(this.engine.laserWorldX, this.engine.laserWorldZ);
      sharpNear = Math.min(sharpNear, mark * 0.95);
      sharpFar = Math.max(sharpFar, mark * 1.05);
    }
    for (const dof of [this.thermalDof, this.nvgDof]) dof.pullFocus(sharpNear, sharpFar, dt, cut);

    // Keep the sun's shadow map centred on what the sensor is looking at (snapped to texels to avoid shimmer)
    const texel = (62 * 2) / 4096;
    const sx = Math.round(this.targetX / texel) * texel;
    const sz = Math.round((this.targetZ - 12) / texel) * texel;
    this.moonLight.target.position.set(sx, 0, sz);
    this.moonLight.position.set(sx + SUN_OFFSET.x, SUN_OFFSET.y, sz + SUN_OFFSET.z);

    this.irSpotLight.position.set(this.targetX + Math.sin(totalYaw) * 28, 78, this.targetZ + Math.cos(totalYaw) * 32);
    this.irSpotTarget.position.set(
      this.targetX * 0.65 + this.engine.laserWorldX * 0.35,
      0,
      this.targetZ * 0.65 + this.engine.laserWorldZ * 0.35
    );

    // Update Adaptive AGC every 0.25s
    this.agcTimer += dt;
    if (this.agcTimer >= 0.25) {
      this.agcTimer = 0;
      const heatLoad = Math.min(0.14, this.engine.enemies.length * 0.0012 + this.engine.agcWhiteoutPulse * 0.12);
      // High-contrast gunship look: cold ground falls to near-black, bodies & engines clip to white
      const targetLevel = 0.27 + heatLoad;
      const targetGain = 1.95 - heatLoad * 2.2;
      this.agcLevel = THREE.MathUtils.lerp(this.agcLevel, targetLevel, 0.35);
      this.agcGain = THREE.MathUtils.lerp(this.agcGain, targetGain, 0.35);
    }

    this.thermalPostPass.uniforms.uTime.value = this.elapsed;
    this.thermalPostPass.uniforms.uAgcLevel.value = this.agcLevel;
    this.thermalPostPass.uniforms.uAgcGain.value = this.agcGain;
    this.thermalPostPass.uniforms.uWhiteout.value = this.engine.agcWhiteoutPulse;
    this.thermalPostPass.uniforms.uZoomPixel.value = this.currentFovMode === 'NFOV' ? 1.0 : 0.0;

    this.nvgPostPass.uniforms.uTime.value = this.elapsed;
    this.nvgPostPass.uniforms.uWhiteout.value = this.engine.agcWhiteoutPulse;
  }

  /** World point -> CSS pixels relative to the viewport canvas (null if behind the camera) */
  public projectToScreen(x: number, y: number, z: number) {
    _projVec.set(x, y, z).project(this.camera);
    if (_projVec.z > 1) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (_projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-_projVec.y * 0.5 + 0.5) * rect.height,
      rect,
    };
  }

  /** Gimbal / sensor telemetry for the HUD overlay (heading, depression, slant range, look point). */
  public getTelemetry() {
    const yaw = this.yawRad + Math.sin(this.elapsed * 0.14) * (1.8 * (Math.PI / 180));
    // Camera looks from +Z toward -Z (north = -Z): heading 0deg when yaw = 0
    const headingDeg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    const dx = this.camera.position.x - this.targetX;
    const dz = this.camera.position.z - this.targetZ;
    const slant = Math.hypot(dx, this.camera.position.y, dz);
    return {
      headingDeg,
      pitchDeg: this.pitchDeg,
      fov: this.currentFov,
      slantM: slant,
      altM: this.camera.position.y,
      lookX: this.targetX,
      lookZ: this.targetZ,
      laserX: this.engine.laserWorldX,
      laserZ: this.engine.laserWorldZ,
    };
  }

  public dispose() {
    this.disposed = true;
    this.offDofSetting();
    this.thermalDof.dispose();
    this.nvgDof.dispose();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('orientationchange', this.onResizeBound);
    dom.removeEventListener('pointercancel', this.onPointerUpBound);
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    dom.removeEventListener('pointermove', this.onPointerMoveBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    dom.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);
    for (const t of this.wispTex) t.dispose();
    for (const p of [this.thermalAir, this.nvgAir]) p.dispose();
    this.blastFronts.dispose();
    for (const p of this.volumePasses) p.dispose();
    for (const p of this.wetPasses) p.dispose();
    this.volumes.dispose();
    this.rubble.dispose();
    windField.clear();
    airLight.clear();
    this.acidSplatTex.dispose();
    this.blood.dispose();
    this.craterTex.dispose();
    this.footprintTex.dispose();
    this.reg.disposeAll();
    this.thermalRT.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}

/** the model kits that are loaded: the side-op maps are rebuilt when this changes */
const kitsIn = () => `${getCityKit() ? 'city' : ''}|${getStreetKit() ? 'street' : ''}|${getDistrictKit() ? 'district' : ''}`;

function detectSoftwareWebGL(): boolean {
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
}
