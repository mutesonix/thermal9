import * as THREE from 'three';
import type { OpticMode } from '../config/balance';

export interface PsxDitherOptions {
  /** Vertical resolution of the low-res PSX render target (default 420, range 360–480). */
  targetHeight?: number;
  /** Colour quantisation steps per ramp / channel (default 14). */
  levels?: number;
  /** Scanline darkness intensity 0..1 (default 0.16). */
  scanline?: number;
  /** Subtle temporal FLIR grain intensity 0..1 (default 0.04). */
  noise?: number;
  /** Dither spread strength (default 0.72). */
  ditherSpread?: number;
}

const OPTIC_INDEX: Record<OpticMode, number> = {
  whot: 0,
  bhot: 1,
  nvg: 2,
  cctv: 3,
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uLowRes;
  uniform float uTime;
  uniform float uOptic;
  uniform float uLevels;
  uniform float uScanline;
  uniform float uNoise;
  uniform float uSpread;
  varying vec2 vUv;

  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  float bayer4x4(vec2 px) {
    int x = int(mod(px.x, 4.0));
    int y = int(mod(px.y, 4.0));
    int idx = x + y * 4;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    // Snap UV cleanly onto the low-res PSX grid
    vec2 gridPx = floor(vUv * uLowRes);
    vec2 snappedUv = (gridPx + 0.5) / uLowRes;
    // WebGLRenderTarget holds linear values; convert to sRGB so dark streets & buildings match main renderer exposure
    vec3 raw = max(texture2D(tDiffuse, snappedUv).rgb, vec3(0.0));
    vec3 src = pow(raw, vec3(1.0 / 2.2));

    float b = bayer4x4(gridPx) - 0.5;
    float lum = dot(src, vec3(0.299, 0.587, 0.114));
    // FLIR AGC tone lift so dark city blocks & river banks read clearly while keeping deep void black
    float agcLum = lum < 0.03 ? lum : clamp(pow(lum, 0.84) * 1.12, 0.0, 1.0);
    float grainMask = smoothstep(0.025, 0.09, lum);
    float grain = (hash12(gridPx + vec2(floor(uTime * 18.0) * 0.13, 0.7)) - 0.5) * uNoise * grainMask;

    // Hot heat-signature mask (Hive glow / fires / bright beacons keep subtle thermal warmth)
    float warmth = max(0.0, src.r - max(src.g, src.b) * 0.82);
    float hotMask = smoothstep(0.06, 0.36, warmth);

    // Dithered & quantised luminance for raw PSX thermal bands
    float levels = max(4.0, uLevels);
    float qLum = clamp(floor((agcLum + grain + (b * uSpread) / levels) * levels + 0.5) / levels, 0.0, 1.0);

    vec3 outCol;
    if (uOptic < 0.5) {
      // WHOT: deep charcoal-slate cold ground -> cool steel -> crisp white-hot silhouettes + warm heat spots
      vec3 cold = vec3(0.02, 0.025, 0.03);
      vec3 mid = vec3(0.42, 0.48, 0.54);
      vec3 hot = vec3(0.95, 0.96, 0.97);
      outCol = qLum < 0.5
        ? mix(cold, mid, qLum / 0.5)
        : mix(mid, hot, (qLum - 0.5) / 0.5);
      outCol = mix(outCol, vec3(0.96, 0.46, 0.24), hotMask * 0.6);
    } else if (uOptic < 1.5) {
      // BHOT: inverted polarity (bright cool ground, ink-black heat)
      float inv = 1.0 - qLum;
      vec3 darkHot = vec3(0.04, 0.045, 0.055);
      vec3 coolSky = vec3(0.84, 0.87, 0.89);
      outCol = mix(darkHot, coolSky, inv);
      outCol = mix(outCol, vec3(0.48, 0.14, 0.10), hotMask * 0.5);
    } else if (uOptic < 2.5) {
      // NVG: P43 phosphor green tube ramp
      vec3 nDark = vec3(0.015, 0.045, 0.025);
      vec3 nMid = vec3(0.18, 0.66, 0.30);
      vec3 nHot = vec3(0.76, 0.98, 0.80);
      outCol = qLum < 0.5
        ? mix(nDark, nMid, qLum / 0.5)
        : mix(nMid, nHot, (qLum - 0.5) / 0.5);
    } else {
      // CCTV: low-bit desaturated street camera keeping warm orange spots
      vec3 quant = clamp(floor((src + vec3((b * uSpread) / levels) + grain) * levels + 0.5) / levels, 0.0, 1.0);
      float ql = dot(quant, vec3(0.299, 0.587, 0.114));
      outCol = mix(vec3(ql * 0.88, ql * 0.92, ql * 0.96), quant, 0.38 + hotMask * 0.45);
    }

    // Subtle FLIR horizontal scanlines anchored to low-res pixel rows
    float scan = 1.0 - (uScanline * grainMask) * step(0.5, fract(gridPx.y * 0.5));
    outCol *= scan;

    gl_FragColor = vec4(outCol, 1.0);
  }
`;

export interface PsxDitherPass {
  resize: (width: number, height: number) => void;
  setOptic: (optic: OpticMode) => void;
  render: (worldScene: THREE.Scene, camera: THREE.Camera, time: number, overlayScene?: THREE.Scene) => void;
  dispose: () => void;
  targetSize: () => { w: number; h: number };
}

/**
 * Reusable raw-PSX low-res ordered-dither & thermal grading pass (V1).
 * Renders the 3D world into a low-res target (NearestFilter), quantises through a 4x4 Bayer matrix
 * tinted to the active optic (WHOT/BHOT/NVG/CCTV), then renders optional HUD/route geometry crisp on top.
 */
export function createPsxDitherPass(renderer: THREE.WebGLRenderer, opts: PsxDitherOptions = {}): PsxDitherPass {
  const targetH = Math.max(240, Math.min(480, Math.round(opts.targetHeight ?? 420)));
  let lowW = Math.round(targetH * (16 / 9));
  let lowH = targetH;

  const rt = new THREE.WebGLRenderTarget(lowW, lowH, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const uniforms = {
    tDiffuse: { value: rt.texture },
    uLowRes: { value: new THREE.Vector2(lowW, lowH) },
    uTime: { value: 0 },
    uOptic: { value: 0 },
    uLevels: { value: opts.levels ?? 14 },
    uScanline: { value: opts.scanline ?? 0.16 },
    uNoise: { value: opts.noise ?? 0.04 },
    uSpread: { value: opts.ditherSpread ?? 0.72 },
  };

  const postMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const postGeo = new THREE.PlaneGeometry(2, 2);
  const postMesh = new THREE.Mesh(postGeo, postMat);
  const postScene = new THREE.Scene();
  postScene.add(postMesh);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    resize(width: number, height: number) {
      const safeW = Math.max(1, width);
      const safeH = Math.max(1, height);
      lowH = Math.min(targetH, Math.max(240, safeH));
      lowW = Math.max(1, Math.round(lowH * (safeW / safeH)));
      rt.setSize(lowW, lowH);
      uniforms.uLowRes.value.set(lowW, lowH);
    },
    setOptic(optic: OpticMode) {
      uniforms.uOptic.value = OPTIC_INDEX[optic] ?? 0;
    },
    render(worldScene: THREE.Scene, camera: THREE.Camera, time: number, overlayScene?: THREE.Scene) {
      uniforms.uTime.value = time;
      const prevAuto = renderer.autoClear;

      // 1. Low-res 3D world into nearest-filtered render target
      renderer.setRenderTarget(rt);
      renderer.autoClear = true;
      renderer.clear();
      renderer.render(worldScene, camera);

      // 2. Bayer 4x4 ordered dither + optic thermal grading to screen
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(postScene, postCam);

      // 3. Crisp vector/route overlays above the dither pass
      if (overlayScene) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(overlayScene, camera);
      }

      renderer.autoClear = prevAuto;
    },
    dispose() {
      rt.dispose();
      postGeo.dispose();
      postMat.dispose();
    },
    targetSize() {
      return { w: lowW, h: lowH };
    },
  };
}
