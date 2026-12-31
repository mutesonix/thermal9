// HARBOUR WATER (Tawan, 2026-12-24: foam, and water that moves in a rhythm). A flat sheet; swell, chop, foam and
// the surge along the quay are all worked out in the shader from the distance to whatever stands in the water.
import * as THREE from 'three';
import { WATER_RINGS_GLSL } from '../fx/waterRings';
import { WATER_RINGS } from '../fx/windField';
import { THERMAL_FLASH, THERMAL_HAZE, type DualMaterialPair, type MaterialRegistry } from '../thermalShaders';

/** something the water breaks on: centre, half size, yaw; `bow` tapers its +z end like a hull */
export interface Shore {
  x: number;
  z: number;
  hx: number;
  hz: number;
  yaw?: number;
  bow?: boolean;
}
const MAX = 12;
/** how bright the water and its foam are; gives half the first version's brightness on the thermal screen (Tawan) */
const BRIGHT = 0.58;
const BRIGHT_NVG = 0.5;
/** the heat the sensor picture shows as black (AGC in ThermalPostShader) */
const BLACK = 0.106;

const WATER = /* glsl */ `
  uniform float uSea;
  uniform vec4 uShore[${MAX}];
  uniform vec3 uShoreTurn[${MAX}]; // cos, sin, bow
  ${WATER_RINGS_GLSL}

  float seaHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float seaNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), f.x), mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  /** metres to the nearest thing that stands in the water */
  float seaShore(vec2 p) {
    float d = 1e3;
    for (int i = 0; i < ${MAX}; i++) {
      vec4 b = uShore[i];
      if (b.z <= 0.0) continue;
      vec3 t = uShoreTurn[i];
      vec2 q = p - b.xy;
      q = vec2(q.x * t.x - q.y * t.y, q.x * t.y + q.y * t.x);
      float half_ = b.z * (1.0 - t.z * 0.97 * smoothstep(0.38, 0.85, q.y / b.w));
      vec2 e = abs(q) - vec2(half_, b.w);
      d = min(d, length(max(e, 0.0)) + min(max(e.x, e.y), 0.0));
    }
    return d;
  }
  float seaHeight(vec2 p) {
    // long swell coming in from the open side, bent by the wind, with two layers of chop running across each other
    vec2 w = p + 2.2 * vec2(seaNoise(p * 0.09 + uSea * 0.05), seaNoise(p * 0.09 + 31.0 - uSea * 0.04));
    float swell = sin(dot(w, vec2(0.50, 0.24)) + uSea * 0.95) * 0.5 + sin(dot(w, vec2(0.33, -0.46)) + uSea * 0.72 + 1.7) * 0.32;
    float chop = seaNoise(p * vec2(0.85, 1.25) + vec2(uSea * 0.55, uSea * 0.22)) + seaNoise(p * vec2(1.7, 1.2) + vec2(uSea * 0.35, -uSea * 0.6)) * 0.6 - 0.8;
    return swell * 0.75 + chop * 0.62;
  }
  /** x: foam 0..1, y: height, zw: slope */
  vec4 seaAt(vec2 p) {
    float h = seaHeight(p);
    vec2 slope = vec2(seaHeight(p + vec2(0.22, 0.0)) - h, seaHeight(p + vec2(0.0, 0.22)) - h) / 0.22;
    vec4 wave = waterRings(p); // a blast or a hit
    h += wave.x * 0.9;
    slope += wave.yz * 1.3;
    float d = seaShore(p);
    // foam is a net of bubbles: the thin lines between drifting cells
    vec2 fp = p + 0.35 * slope + vec2(uSea * 0.10, uSea * 0.05);
    float a = seaNoise(fp * 1.5) * 0.6 + seaNoise(fp * 3.4 + 7.0) * 0.4;
    float net = 1.0 - smoothstep(0.02, 0.11, abs(a - 0.5));
    net = max(net, 0.8 * (1.0 - smoothstep(0.03, 0.14, abs(seaNoise(fp * 4.3 + 19.0) - 0.5))));
    // the surge: it climbs the wall and runs back every six seconds or so, not everywhere at once
    float beat = sin(uSea * 1.05 + seaNoise(p * 0.13) * 5.0);
    float reach = 1.0 + 0.65 * beat;
    float edge = (1.0 - smoothstep(reach * 0.35, reach, d + (a - 0.5) * 1.3));
    edge *= mix(0.3 + 0.7 * net, 1.0, 1.0 - smoothstep(0.0, 0.45, d)); // solid at the wall, lace further out
    // what it leaves behind: broken lines drifting back out
    float run = 0.5 + 0.5 * sin(d * 1.7 - uSea * 1.05 + a * 3.5);
    float wash = smoothstep(0.62, 0.95, run) * exp(-max(d, 0.0) * 0.2) * net;
    // whitecaps where the swell stands highest
    float cap = smoothstep(0.35, 0.8, h) * net * smoothstep(0.42, 0.62, seaNoise(p * 0.21 + uSea * 0.07));
    float churn = smoothstep(0.15, 0.7, wave.x) * (0.4 + 0.6 * net) + clamp(wave.w * 1.3, 0.0, 1.0) * mix(net, 1.0, 0.4 * wave.w);
    return vec4(clamp(edge + wash * 0.85 + cap * 0.7 + churn, 0.0, 1.0), h, slope);
  }
`;

/** `sheets`: [x0, x1, z0, z1]. Call `tick` with the running time in seconds */
export function buildWater(reg: MaterialRegistry, sheets: number[][], shores: Shore[], y: number) {
  const uniforms = {
    uSea: { value: 0 },
    uRing: WATER_RINGS,
    uShore: { value: Array.from({ length: MAX }, (_, i) => (shores[i] ? new THREE.Vector4(shores[i].x, shores[i].z, shores[i].hx, shores[i].hz) : new THREE.Vector4())) },
    uShoreTurn: { value: Array.from({ length: MAX }, (_, i) => new THREE.Vector3(Math.cos(shores[i]?.yaw ?? 0), Math.sin(shores[i]?.yaw ?? 0), shores[i]?.bow ? 1 : 0)) },
  };
  const thermal = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTemp: { value: 0.15 }, uHaze: THERMAL_HAZE, uFlash: THERMAL_FLASH },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorldPos = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTemp;
      uniform vec3 uHaze;
      uniform vec4 uFlash[4];
      varying vec3 vWorldPos;
      ${WATER}
      void main() {
        vec4 s = seaAt(vWorldPos.xz);
        vec3 n = normalize(vec3(-s.z * 0.55, 1.0, -s.w * 0.55));
        vec3 v = normalize(cameraPosition - vWorldPos);
        // seen square on, water shows its own warmth; at a slant it mirrors the cold sky
        float facing = max(dot(n, v), 0.0);
        float heat = uTemp + (facing - 0.55) * 0.34 + s.y * 0.035 - 0.1 * pow(1.0 - facing, 5.0); // Schlick's fresnel
        heat = mix(heat, 0.49, s.x * 0.85);
        heat = ${BLACK} + (heat - ${BLACK}) * ${BRIGHT.toFixed(2)};
        for (int i = 0; i < 4; i++) {
          vec4 f = uFlash[i];
          if (f.w <= 0.0) continue;
          vec3 L = f.xyz - vWorldPos;
          float d2 = dot(L, L);
          float glint = pow(max(dot(n, normalize(normalize(L) + v)), 0.0), 40.0);
          heat += f.w * (0.3 + glint * 1.5) / (1.0 + d2 * 0.35);
        }
        heat = clamp(heat, 0.02, 1.0);
        float hz = 1.0 - exp(-pow(uHaze.x * max(0.0, -vWorldPos.z - 8.0), 2.0));
        heat = mix(mix(heat, uHaze.y, clamp(hz, 0.0, 1.0)), 0.3, uHaze.z);
        gl_FragColor = vec4(vec3(heat), 1.0);
      }`,
  });
  // night vision and CCTV: a lit surface with the same waves
  const nvg = new THREE.MeshStandardMaterial({ color: 0x0b1413, roughness: 0.22, metalness: 0.1 });
  nvg.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea;\n${WATER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec4 sea = seaAt(vSea.xz);\ndiffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + sea.y * 0.5), vec3(0.15, 0.165, 0.155), sea.x * 0.85) * ${BRIGHT_NVG.toFixed(2)};`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, sea.x);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vec3(-sea.z * 0.4, 1.0, -sea.w * 0.4)), 0.0)).xyz);');
  };
  nvg.customProgramCacheKey = () => 'harbor-water';
  const pair: DualMaterialPair = { thermal, nvg, setTemperature: (t) => (thermal.uniforms.uTemp.value = t) };

  const meshes = sheets.map(([x0, x1, z0, z1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), thermal);
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.name = 'HarborWater';
    reg.bind(m, pair);
    return m;
  });
  return {
    meshes,
    tick: (t: number) => (uniforms.uSea.value = t),
    dispose() {
      for (const m of meshes) {
        reg.unbind(m);
        m.geometry.dispose();
        m.removeFromParent();
      }
      thermal.dispose();
      nvg.dispose();
    },
  };
}
