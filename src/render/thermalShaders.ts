import * as THREE from 'three';
import type { OpticMode } from '../config/balance';

export interface DualMaterialPair {
  thermal: THREE.ShaderMaterial;
  nvg: THREE.MeshStandardMaterial;
  setTemperature: (temp: number) => void;
  setOpacity?: (opacity: number) => void;
}

const THERMAL_VERT = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  #include <shadowmap_pars_vertex>
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    // Skinned GLB support (zombie walk cycles): deform before thermal shading
    vec3 objectNormal = vec3(normal);
    vec3 transformed = vec3(position);
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    vec4 localPos = vec4(transformed, 1.0);
    vec3 localNormal = objectNormal;

    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
      localNormal = mat3(instanceMatrix) * localNormal;
    #endif

    vec4 worldPos = modelMatrix * localPos;
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;

    // Sun shadow-map coordinates (thermal "solar shadows": shaded ground hasn't been heated)
    vec4 worldPosition = worldPos;
    vec3 transformedNormal = (viewMatrix * vec4(vWorldNormal, 0.0)).xyz;
    #include <shadowmap_vertex>
  }
`;

const THERMAL_FRAG = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  uniform float uShadowCool;
  uniform float uTemp;
  uniform float uNoiseScale;
  uniform float uNoiseAmp;
  uniform float uSolar;
  uniform float uOpacity;
  uniform vec3 uSunDir;
  uniform sampler2D uAlphaMap;
  uniform float uHasAlphaMap;
  uniform float uAlphaCut;
  uniform sampler2D uDetailMap;
  uniform float uDetailAmp;
  uniform float uDetailMid;
  uniform vec2 uDetailRepeat;
  uniform float uDetailWorld; // > 0: project the detail map in world space, metres per repeat (kit pieces with odd UVs)
  uniform float uDetailBreak; // 0..1: hide the repeat of a world-projected surface (second, turned layer + big stains)
  uniform float uRim; // bodies: the outline runs hotter than the middle, so a figure reads against any background
  uniform float uTopCool; // roofs (upward faces above head height) run this much colder than the walls below them
  uniform vec3 uHaze; // x: exp2 density, y: haze temperature, z: rain contrast flattening
  uniform vec4 uFlash[4]; // round 19: muzzle flashes / blasts heating up nearby surfaces (xyz, strength)

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Sun shadow only. Not three's getShadowMask(): that also multiplies in every point light's shadow, whatever
  // its brightness, so the idle explosion light left its last shadow map burnt into the ground of every map.
  float sunShadow() {
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      if (receiveShadow) {
        DirectionalLightShadow sun = directionalLightShadows[0];
        return getShadow(directionalShadowMap[0], sun.shadowMapSize, sun.shadowIntensity, sun.shadowBias, sun.shadowRadius, vDirectionalShadowCoord[0]);
      }
    #endif
    return 1.0;
  }

  void main() {
    float alpha = uOpacity;
    if (uHasAlphaMap > 0.5) {
      float mask = texture2D(uAlphaMap, vUv).a;
      alpha *= mask;
      if (alpha < uAlphaCut) discard;
    }

    float n1 = valueNoise(vWorldPos.xz * uNoiseScale + vWorldPos.y * 0.5);
    float n2 = valueNoise(vWorldPos.xz * (uNoiseScale * 2.7) + 13.7);
    float surfaceNoise = (n1 * 0.65 + n2 * 0.35 - 0.5) * uNoiseAmp;

    // Subtle solar loading & view grazing emissivity difference
    float sunLoad = max(0.0, dot(normalize(vWorldNormal), normalize(uSunDir))) * uSolar;
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float rim = (1.0 - max(0.0, dot(normalize(vWorldNormal), viewDir))) * 0.06;

    // GLB surface detail: albedo luminance -> emissivity variation (paint, cracks, clothing, panels)
    float detail = 0.0;
    if (uDetailAmp > 0.0) {
      vec2 duv = vUv * uDetailRepeat;
      vec2 plane = vWorldPos.xz;
      bool level = true;
      if (uDetailWorld > 0.0) {
        vec3 an = abs(normalize(vWorldNormal));
        level = an.y > 0.6;
        plane = level ? vWorldPos.xz : (an.x > an.z ? vWorldPos.zy : vWorldPos.xy);
        duv = plane / uDetailWorld;
      }
      vec3 albedo = texture2D(uDetailMap, duv).rgb;
      if (uDetailBreak > 0.0 && uDetailWorld > 0.0) {
        // the same surface again, turned (level ground only: walls keep their drips upright) and at another
        // scale; soft patches of the one and the other leave no grid for the eye to find
        vec2 duv2 = (level ? mat2(0.788, 0.616, -0.616, 0.788) * duv : duv) * 0.71 + vec2(0.37, 0.61);
        float pick = smoothstep(0.38, 0.62, valueNoise(plane * 0.19 + 5.3) * 0.7 + valueNoise(plane * 0.61) * 0.3);
        albedo = mix(albedo, texture2D(uDetailMap, duv2).rgb, pick * uDetailBreak);
      }
      detail = (dot(albedo, vec3(0.299, 0.587, 0.114)) - uDetailMid) * uDetailAmp;
      // stains and damp far larger than one repeat
      detail += (valueNoise(plane * 0.083 + 21.7) * 0.6 + valueNoise(plane * 0.31 + 3.9) * 0.4 - 0.55) * 0.13 * uDetailBreak;
    }
    if (uTopCool > 0.0) detail -= uTopCool * smoothstep(0.6, 0.85, abs(vWorldNormal.y)) * smoothstep(2.4, 3.0, vWorldPos.y);

    // Solar shadow: surfaces the sun can't reach run cooler (crisp "thermal shadows" behind
    // walls, vehicles, trees and people, exactly as on daytime FLIR footage)
    float lit = sunShadow();
    float shadowCool = (1.0 - lit) * uShadowCool;
    // Lambert-style form shading from the sun so 3D volumes read (lit faces warm, far faces cool)
    float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
    float form = (max(ndl, 0.0) * lit - 0.25) * uSolar * 2.0;

    // flash lighting: a gun or blast briefly lights the walls, ground and bodies around it
    float flash = 0.0;
    vec3 nrm = normalize(vWorldNormal);
    for (int i = 0; i < 4; i++) {
      vec4 f = uFlash[i];
      if (f.w <= 0.0) continue;
      vec3 L = f.xyz - vWorldPos;
      float d2 = dot(L, L);
      float facing = max(dot(nrm, L * inversesqrt(max(d2, 1e-4))), 0.0) * 0.75 + 0.25;
      flash += f.w * facing / (1.0 + d2 * 0.35);
    }
    // cheap contact darkening: the bottom half-metre of walls / props sits in ambient shadow
    float contact = (1.0 - smoothstep(0.0, 0.6, vWorldPos.y)) * (1.0 - abs(nrm.y)) * 0.05;

    float heat = clamp(uTemp + flash - contact + surfaceNoise * (uDetailAmp > 0.0 ? 0.5 : 1.0) + sunLoad * lit + form - shadowCool - rim * 0.35 + detail, 0.02, 1.0);
    if (uRim > 0.0) {
      // cool bodies (infected) only gain the outline; hot ones would clip to a flat white, so their middle drops a little
      float edge = pow(1.0 - abs(dot(nrm, viewDir)), 2.0);
      heat = clamp(heat + uRim * (edge - 0.45 * smoothstep(0.6, 0.85, heat)), 0.02, 1.0);
    }
    // Special nights: ground fog swallows heat signatures with distance; rain flattens contrast
    float hz = 1.0 - exp(-pow(uHaze.x * max(0.0, -vWorldPos.z - 8.0), 2.0)); // range out from the wire
    heat = mix(heat, uHaze.y, clamp(hz, 0.0, 1.0));
    heat = mix(heat, 0.3, uHaze.z);
    gl_FragColor = vec4(vec3(heat), alpha);
  }
`;

/** `rim` of living bodies (soldiers, civilians, infected, bosses). Dead and unseen cold bodies have none. */
export const BODY_RIM = 0.3;

/** Shared by every thermal material (same uniform object), driven by the renderer per special night */
export const THERMAL_HAZE = { value: new THREE.Vector3(0, 0.3, 0) };

/** Shared flash-light slots (round 19): xyz world position, w strength; written by the renderer per frame */
export const THERMAL_FLASH = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -100, 0, 0)) };

/** Must match DroneRenderer's sun/moon light offset (35, 90, 30) so shading agrees with cast shadows */
export const SUN_OFFSET = new THREE.Vector3(35, 90, 30);
const SUN_DIR = SUN_OFFSET.clone().normalize();
const DUMMY_ALPHA_TEX = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
DUMMY_ALPHA_TEX.needsUpdate = true;

export class MaterialRegistry {
  private entries: { mesh: THREE.Mesh; pair: DualMaterialPair }[] = [];
  private currentMode: OpticMode = 'whot';

  public createDualMaterial(opts: {
    temp: number;
    nvgColor: number;
    nvgEmissive?: number;
    nvgEmissiveIntensity?: number;
    roughness?: number;
    metalness?: number;
    noiseScale?: number;
    noiseAmp?: number;
    solar?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    polygonOffset?: boolean;
    alphaMap?: THREE.Texture;
    /** Cutout mode (foliage cards): discard below this alpha and keep depth writes on */
    alphaCutoff?: number;
    /** Living bodies: how much hotter the outline reads than the middle (thermal modes) */
    rim?: number;
  }): DualMaterialPair {
    const cutout = opts.alphaCutoff !== undefined;
    const thermal = new THREE.ShaderMaterial({
      lights: true, // only for the sun shadow map; thermal emission ignores light colour
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
        uShadowCool: { value: opts.transparent || opts.alphaMap ? 0.0 : 0.055 },
        uTemp: { value: opts.temp },
        uNoiseScale: { value: opts.noiseScale ?? 0.55 },
        uNoiseAmp: { value: opts.noiseAmp ?? 0.06 },
        uSolar: { value: opts.solar ?? 0.07 },
        uOpacity: { value: opts.opacity ?? 1.0 },
        uSunDir: { value: SUN_DIR },
        uAlphaMap: { value: opts.alphaMap ?? DUMMY_ALPHA_TEX },
        uHasAlphaMap: { value: opts.alphaMap ? 1.0 : 0.0 },
        uAlphaCut: { value: opts.alphaCutoff ?? 0.02 },
        uDetailMap: { value: DUMMY_ALPHA_TEX },
        uDetailAmp: { value: 0.0 },
        uDetailMid: { value: 0.45 },
        uDetailRepeat: { value: new THREE.Vector2(1, 1) },
        uDetailWorld: { value: 0.0 },
        uDetailBreak: { value: 0.0 },
        uTopCool: { value: 0.0 },
        uRim: { value: opts.rim ?? 0.0 },
        uHaze: THERMAL_HAZE,
        uFlash: THERMAL_FLASH,
      },
      vertexShader: THERMAL_VERT,
      fragmentShader: THERMAL_FRAG,
      transparent: cutout ? false : !!opts.transparent || !!opts.alphaMap,
      depthWrite: cutout ? true : !(opts.transparent || opts.alphaMap),
      side: opts.side ?? THREE.FrontSide,
      polygonOffset: !!opts.polygonOffset,
      polygonOffsetFactor: opts.polygonOffset ? -1 : 0,
      polygonOffsetUnits: opts.polygonOffset ? -1 : 0,
    });

    const nvg = new THREE.MeshStandardMaterial({
      color: opts.nvgColor,
      emissive: opts.nvgEmissive ?? 0x000000,
      emissiveIntensity: opts.nvgEmissiveIntensity ?? 0,
      roughness: opts.roughness ?? 0.78,
      metalness: opts.metalness ?? 0.12,
      // Foliage cards are alpha-tested like the FLIR pass: blended canopy layers were the NVG overdraw hog
      transparent: cutout ? false : !!opts.transparent || !!opts.alphaMap,
      alphaTest: cutout ? opts.alphaCutoff : 0,
      opacity: opts.opacity ?? 1.0,
      alphaMap: opts.alphaMap ?? null,
      depthWrite: cutout ? true : !(opts.transparent || opts.alphaMap),
      side: opts.side ?? THREE.FrontSide,
      polygonOffset: !!opts.polygonOffset,
      polygonOffsetFactor: opts.polygonOffset ? -1 : 0,
      polygonOffsetUnits: opts.polygonOffset ? -1 : 0,
    });

    return {
      thermal,
      nvg,
      setTemperature(t: number) {
        thermal.uniforms.uTemp.value = t;
      },
      setOpacity(o: number) {
        thermal.uniforms.uOpacity.value = o;
        nvg.opacity = o;
      },
    };
  }

  public bind(mesh: THREE.Mesh, pair: DualMaterialPair) {
    mesh.material = this.currentMode === 'nvg' ? pair.nvg : pair.thermal;
    this.entries.push({ mesh, pair });
  }

  /** give a bound mesh another look */
  public rebind(mesh: THREE.Mesh, pair: DualMaterialPair) {
    const entry = this.entries.find((e) => e.mesh === mesh);
    if (!entry) return this.bind(mesh, pair);
    entry.pair = pair;
    const useNvg = this.currentMode === 'nvg' || this.currentMode === 'cctv';
    mesh.material = useNvg ? pair.nvg : pair.thermal;
  }

  public unbind(mesh: THREE.Mesh) {
    const idx = this.entries.findIndex((e) => e.mesh === mesh);
    if (idx !== -1) this.entries.splice(idx, 1);
  }

  public setMode(mode: OpticMode) {
    this.currentMode = mode;
    const useNvg = mode === 'nvg' || mode === 'cctv';
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      entry.mesh.material = useNvg ? entry.pair.nvg : entry.pair.thermal;
    }
  }

  public getMode(): OpticMode {
    return this.currentMode;
  }

  public disposeAll() {
    const disposed = new Set<THREE.Material>();
    for (const e of this.entries) {
      if (!disposed.has(e.pair.thermal)) {
        e.pair.thermal.dispose();
        disposed.add(e.pair.thermal);
      }
      if (!disposed.has(e.pair.nvg)) {
        e.pair.nvg.dispose();
        disposed.add(e.pair.nvg);
      }
    }
    this.entries = [];
  }
}

// ============================================================================
// THERMAL POST-PROCESSING SHADER (C2: SHARPEN + HALO + AGC + GRAIN + LUT)
// ============================================================================
export const ThermalPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(640, 512) },
    tCoc: { value: null as THREE.Texture | null }, // depth of field: how blurred each pixel is (screen heights)
    uDof: { value: 0.0 }, // 1 = depth of field is on
    uJpeg: { value: 0.4 }, // downlink compression artefacts (8x8 blocking + quantisation)
    uSharpen: { value: 1.3 }, // detail enhancement
    uGrain: { value: 1.0 }, // sensor noise
    uTime: { value: 0 },
    uInvert: { value: 0.0 }, // 0 = WHOT, 1 = BHOT
    uAgcLevel: { value: 0.28 },
    uAgcGain: { value: 1.38 },
    uWhiteout: { value: 0.0 },
    uZoomPixel: { value: 0.0 }, // 0 = WFOV, 1 = NFOV slight pixelation
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uInvert;
    uniform float uAgcLevel;
    uniform float uAgcGain;
    uniform float uWhiteout;
    uniform float uZoomPixel;
    uniform float uJpeg;
    uniform float uSharpen;
    uniform float uGrain;
    uniform sampler2D tCoc;
    uniform float uDof;
    varying vec2 vUv;

    // integer hash: no visible pattern and the same result on every GPU (sin() hashes differ between them)
    float hash(uvec3 v) {
      uint h = v.x * 1597334677u ^ v.y * 3812015801u ^ v.z * 2798796413u;
      h = (h ^ (h >> 15)) * 2246822519u;
      h = (h ^ (h >> 13)) * 3266489917u;
      return float(h ^ (h >> 16)) * (1.0 / 4294967295.0);
    }

    // -1..1, most values near 0 like real sensor noise
    float bell(uvec2 cell, uint seed) {
      return hash(uvec3(cell, seed)) + hash(uvec3(cell, seed + 7919u)) - 1.0;
    }

    // Cheap MPEG/JPEG downlink look: in flat areas the 8x8 macroblock collapses toward its mean
    // (blocking), while edges keep detail; values are quantised in coarse steps.
    float jpegBlock(vec2 uv, float val, float soft) {
      vec2 px = uv * uResolution;
      vec2 blk = (floor(px / 8.0) * 8.0 + 4.0) / uResolution;
      vec2 o = 2.5 / uResolution;
      float m = (texture2D(tDiffuse, blk + vec2(-o.x, -o.y)).r + texture2D(tDiffuse, blk + vec2(o.x, -o.y)).r +
                 texture2D(tDiffuse, blk + vec2(-o.x, o.y)).r + texture2D(tDiffuse, blk + vec2(o.x, o.y)).r) * 0.25;
      float flatness = 1.0 - smoothstep(0.015, 0.09, abs(val - m));
      // per-block random quantiser like a varying bitrate
      float q = mix(60.0, 110.0, hash(uvec3(uvec2(px / 8.0), 3u)));
      float blocked = mix(val, m, 0.55 * flatness);
      // the blocks would chop up smooth out-of-focus areas, so they fade out there
      return mix(val, floor(blocked * q + 0.5) / q, uJpeg * (1.0 - soft));
    }

    // Film-like ends instead of a hard clip: cold ground keeps a trace of its surface, white-hot bodies keep their form
    float filmEnds(float x) {
      const float TOE = 0.1;
      const float KNEE = 0.62;
      if (x < TOE) return TOE * exp((x - TOE) / TOE);
      if (x > KNEE) return 1.0 - (1.0 - KNEE) * exp((KNEE - x) / (1.0 - KNEE));
      return x;
    }

    void main() {
      vec2 uv = vUv;
      // Slight digital zoom quantization in NFOV
      if (uZoomPixel > 0.5) {
        vec2 grid = uResolution * 0.72;
        uv = (floor(uv * grid) + 0.5) / grid;
      }

      vec2 texel = 1.0 / uResolution;
      float soft = uDof * smoothstep(0.002, 0.007, abs(texture2D(tCoc, uv).r)); // 1 = out of focus

      // 1. Detail enhancement: edges are steepened, but never past what is next to them, so no bright fringes.
      //    What the lens blurred stays blurred.
      float c = texture2D(tDiffuse, uv).r;
      float n = texture2D(tDiffuse, uv + vec2(0.0, texel.y)).r;
      float s = texture2D(tDiffuse, uv - vec2(0.0, texel.y)).r;
      float e = texture2D(tDiffuse, uv + vec2(texel.x, 0.0)).r;
      float w = texture2D(tDiffuse, uv - vec2(texel.x, 0.0)).r;
      float lo = min(c, min(min(n, s), min(e, w)));
      float hi = max(c, max(max(n, s), max(e, w)));
      float sharp = clamp(c + (c - (n + s + e + w) * 0.25) * uSharpen, lo - 0.02, hi + 0.02);
      sharp = mix(sharp, c, soft);

      // 2. Wider blur sample for uncooled thermal sensor dark-halo artifact (sized on screen, not in sensor pixels)
      const vec2 HALO = vec2(0.0036, 0.0062);
      float haloAvg = (
        texture2D(tDiffuse, uv + HALO).r +
        texture2D(tDiffuse, uv + vec2(-HALO.x, HALO.y)).r +
        texture2D(tDiffuse, uv + vec2(HALO.x, -HALO.y)).r +
        texture2D(tDiffuse, uv - HALO).r
      ) * 0.25;
      float haloEdge = sharp + (sharp - haloAvg) * 0.32;
      haloEdge = jpegBlock(uv, haloEdge, soft);

      // 3. AGC stretch + explosion AGC whiteout/bloom-out recovery
      float agcDip = uWhiteout * 0.24;
      float val = (haloEdge - (uAgcLevel + agcDip)) * uAgcGain + 0.24;
      val = filmEnds(val + uWhiteout * smoothstep(0.62, 1.0, haloEdge) * 0.45);

      // 4. Sensor grain, 24 times a second: a fine grain and a coarser one, strongest in the dark where the gain
      //    lifts the noise floor; plus the fixed column pattern of an uncooled sensor
      float grainPx = max(1.0, floor(1.0 / (900.0 * max(abs(dFdy(vUv.y)), 1e-5)))); // same size on 1080p and 4K
      uvec2 cell = uvec2(gl_FragCoord.xy / grainPx);
      uint tick = uint(mod(uTime * 24.0, 4096.0));
      float grain = bell(cell, tick) * 0.62 + bell(cell / 2u, tick + 101u) * 0.38;
      float colNoise = hash(uvec3(uint(uv.x * uResolution.x), 7u, 13u)) - 0.5;
      val += (grain * mix(0.105, 0.04, smoothstep(0.0, 0.7, val)) + colNoise * 0.018) * uGrain;
      val = clamp(val, 0.0, 1.0);

      // 5. Palette LUT: WHOT vs BHOT
      float mapped = mix(val, 1.0 - val, uInvert);

      // 6. Subtle optical vignette (no chromatic aberration)
      float dist = length(vUv - 0.5);
      float vig = 1.0 - smoothstep(0.34, 0.84, dist);
      float finalLuma = mix(mapped * (0.78 + 0.22 * vig), mapped, 0.25);

      // Neutral grayscale like gunship FLIR recordings
      gl_FragColor = vec4(vec3(finalLuma), 1.0);
    }
  `,
};

// ============================================================================
// GEN-3 NVG POST-PROCESSING SHADER (C3: P43 PHOSPHOR + SCINTILLATION + HALO)
// ============================================================================
export const NvgPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(960, 540) },
    uTime: { value: 0 },
    uWhiteout: { value: 0.0 },
    uCctv: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uWhiteout;
    uniform float uCctv;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      if (uCctv > 0.5) {
        // round 19: cheap street CCTV with no night vision: barely-lit, washed colour, crushed blacks,
        // blocky compression, rolling interlace and heavy sensor noise in the shadows
        vec2 blk = floor(vUv * uResolution / 3.0) * 3.0 / uResolution;
        vec3 c = mix(texture2D(tDiffuse, vUv).rgb, texture2D(tDiffuse, blk).rgb, 0.35);
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        // washed-out colour in the dim scene, but fire (muzzle flash, blasts) keeps its orange-yellow
        float keep = mix(0.35, 1.15, smoothstep(0.3, 0.75, l));
        c = mix(vec3(l), c, keep) * vec3(0.95, 1.0, 1.04);
        c = pow(clamp(c * 0.85 + uWhiteout * 0.3, 0.0, 1.0), vec3(1.15));
        float nz = rand(vUv * uResolution + fract(uTime * 23.1)) - 0.5;
        c += nz * (0.05 + 0.08 * (1.0 - smoothstep(0.0, 0.25, l)));
        // round 20: no auto-iris on a cheap camera: gunfire and blasts bloom and blow the frame out
        vec2 tx = 7.0 / uResolution;
        float hb = dot(texture2D(tDiffuse, vUv + vec2(tx.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(tx.x, 0.0)).rgb
          + texture2D(tDiffuse, vUv + vec2(0.0, tx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, tx.y)).rgb, vec3(0.25 * 0.333));
        c += vec3(1.0, 0.74, 0.42) * smoothstep(0.25, 0.9, hb) * 0.4;
        c *= 0.94 + 0.06 * sin(vUv.y * uResolution.y * 1.6 + uTime * 40.0);
        float vg = smoothstep(0.85, 0.3, length(vUv - 0.5));
        c *= 0.55 + 0.45 * vg;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        return;
      }
      vec3 src = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(src, vec3(0.299, 0.587, 0.114));

      // Wide halo around bright points (muzzle flashes / explosions / IR laser)
      vec2 texel = 1.0 / uResolution;
      vec3 b1 = texture2D(tDiffuse, vUv + vec2(texel.x * 5.0, 0.0)).rgb;
      vec3 b2 = texture2D(tDiffuse, vUv - vec2(texel.x * 5.0, 0.0)).rgb;
      vec3 b3 = texture2D(tDiffuse, vUv + vec2(0.0, texel.y * 5.0)).rgb;
      vec3 b4 = texture2D(tDiffuse, vUv - vec2(0.0, texel.y * 5.0)).rgb;
      float halo = dot((b1 + b2 + b3 + b4) * 0.25, vec3(0.299, 0.587, 0.114));

      // Boost dark moonlight + autogain washout on explosions
      float boosted = pow(clamp(luma * 2.15 + smoothstep(0.45, 1.0, halo) * 0.55, 0.0, 1.0), 0.78);
      boosted = clamp(boosted * (1.0 - uWhiteout * 0.25) + uWhiteout * 0.22, 0.0, 1.0);

      // Gen-3 scintillation noise (5-8%)
      float scint = (rand(vUv * uResolution * 0.8 + fract(uTime * 31.7)) - 0.5) * 0.13;
      boosted = clamp(boosted + scint, 0.0, 1.0);

      // P43 phosphor ramp (#031a07 -> #9dff8a)
      vec3 pDark = vec3(0.012, 0.102, 0.027);
      vec3 pMid = vec3(0.16, 0.62, 0.25);
      vec3 pHot = vec3(0.616, 1.0, 0.541);
      vec3 col = boosted < 0.55
        ? mix(pDark, pMid, boosted / 0.55)
        : mix(pMid, pHot, (boosted - 0.55) / 0.45);

      // Subtle NVG optical tube vignette
      float dist = length(vUv - 0.5);
      float vig = smoothstep(0.78, 0.28, dist);
      col *= (0.48 + 0.52 * vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
