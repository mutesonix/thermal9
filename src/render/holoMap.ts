import * as THREE from 'three';

/**
 * Holographic monochrome look for the campaign city map (Tawan's reference, 2026-12-22):
 * black ground with a faint thin grid, tall towers as translucent glass with glowing edges and vertical
 * light streaks, dense low blocks as solid grey, fine white lines, and a camera feel of shallow depth of
 * field (tilt-shift) with film grain. Replaces the PSX dither pass on the map (?psx=1 brings it back).
 */

/** buildings at least this tall (map units) are drawn as glass */
export const GLASS_MIN_H = 10;

// ------------------------------------------------------------------------------------------------ glass towers
const GLASS_VERT = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vNormalL;
  varying float vDist;
  varying float vSeed;
  varying vec3 vTint;
  void main() {
    vLocal = position;
    vNormalL = normal;
    vec3 sx = vec3(instanceMatrix[0].xyz);
    vec3 sy = vec3(instanceMatrix[1].xyz);
    vec3 sz = vec3(instanceMatrix[2].xyz);
    vSize = vec3(length(sx), length(sy), length(sz));
    vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    #ifdef USE_INSTANCING_COLOR
      vTint = instanceColor;
    #else
      vTint = vec3(1.0);
    #endif
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec4 mv = viewMatrix * wp;
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const GLASS_FRAG = /* glsl */ `
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vNormalL;
  varying float vDist;
  varying float vSeed;
  varying vec3 vTint;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    // local box: x,z in [-0.5,0.5], y in [0,1] → distances (map units) to each pair of faces
    vec3 p = vec3(vLocal.x + 0.5, vLocal.y, vLocal.z + 0.5) * vSize;
    vec3 d = min(p, vSize - p);
    // on a face one distance is ~0; the edge distance is the middle of the three
    float lo = min(d.x, min(d.y, d.z));
    float hi = max(d.x, max(d.y, d.z));
    float mid = d.x + d.y + d.z - lo - hi;
    float aa = max(fwidth(mid) * 1.4, 0.05);
    float edge = 1.0 - smoothstep(0.0, aa, mid);

    float top = step(0.5, vNormalL.y);
    float h01 = clamp(vLocal.y, 0.0, 1.0);
    // vertical light streaks on the walls (lit window columns), brighter near the top
    float u = abs(vNormalL.x) > 0.5 ? p.z : p.x;
    float col = floor(u / 1.8);
    float on = step(0.62, hash(col * 7.13 + vSeed * 91.0));
    float streak = on * (1.0 - smoothstep(0.0, 0.45, abs(fract(u / 1.8) - 0.5))) * (0.35 + 0.65 * hash(col + vSeed * 13.0));
    float floors = (1.0 - smoothstep(0.0, 0.08, abs(fract(p.y / 3.6) - 0.5) - 0.42)) * 0.25;
    float wall = (1.0 - top) * (0.05 + 0.10 * h01 + streak * (0.25 + 0.45 * h01) + floors * 0.15);
    float roof = top * 0.22;
    float glow = edge * (0.55 + 0.45 * h01) + wall + roof;

    float fog = 1.0 - smoothstep(uFogNear, uFogFar, vDist);
    gl_FragColor = vec4(vTint * glow * fog, 1.0);
  }
`;

export function createGlassMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uFogNear: { value: 2000 }, uFogFar: { value: 5000 }, uTime: { value: 0 } },
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** keep the glass fading with the same range as the scene fog */
export function syncGlassFog(mats: THREE.ShaderMaterial[], fog: THREE.Fog, t: number) {
  for (const m of mats) {
    m.uniforms.uFogNear.value = fog.near;
    m.uniforms.uFogFar.value = fog.far;
    if (m.uniforms.uTime) m.uniforms.uTime.value = t;
  }
}

// ------------------------------------------------------------------------------------------------ ground grid
/** thin grid lines drawn in a shader (crisp at any distance), additive over the ground, city and outskirts alike */
export function createGridPlane(size: number, cell: number, track: <T extends { dispose: () => void }>(o: T) => T, crosses = 0.45) {
  const mat = track(
    new THREE.ShaderMaterial({
      uniforms: { uCell: { value: cell }, uCross: { value: crosses }, uFogNear: { value: 2000 }, uFogFar: { value: 5000 } },
      vertexShader: /* glsl */ `
        varying vec2 vXZ;
        varying float vDist;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vXZ = wp.xz;
          vec4 mv = viewMatrix * wp;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uCell;
        uniform float uCross;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec2 vXZ;
        varying float vDist;
        float lines(vec2 p, float w) {
          vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
          return 1.0 - min(min(g.x, g.y) / w, 1.0);
        }
        void main() {
          float major = lines(vXZ / uCell, 1.0);
          float minor = lines(vXZ / (uCell / 4.0), 0.8) * 0.3;
          // small crosses at the major intersections
          vec2 c = abs(fract(vXZ / uCell - 0.5) - 0.5) * uCell;
          float cross = (step(c.x, uCell * 0.01) * step(c.y, uCell / 12.0) + step(c.y, uCell * 0.01) * step(c.x, uCell / 12.0)) > 0.0 ? 1.0 : 0.0;
          float fog = 1.0 - smoothstep(uFogNear, uFogFar, vDist);
          float a = max(max(major * 0.16, minor * 0.14), cross * uCross) * fog;
          gl_FragColor = vec4(vec3(a), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(size, size)), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.25;
  mesh.renderOrder = 1;
  return mesh;
}

// ------------------------------------------------------------------------------------------------ post pass
const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const POST_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uFocus;
  uniform float uInvert;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  void main() {
    // tilt-shift: sharp band around the focus line, blur grows above and below
    float off = abs(vUv.y - uFocus);
    float r = smoothstep(0.12, 0.55, off) * 7.0 + smoothstep(0.35, 0.5, length(vUv - 0.5)) * 2.0;
    vec2 px = 1.0 / uRes;
    float base = luma(texture2D(tScene, vUv).rgb);
    float sum = base;
    float wide = 0.0;
    // 12-tap disc, rotated per pixel to hide banding
    float a0 = hash(vUv * uRes) * 6.2831;
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float ang = a0 + fi * 2.39996;
      float rr = sqrt((fi + 0.5) / 12.0);
      vec2 o = vec2(cos(ang), sin(ang)) * rr;
      sum += luma(texture2D(tScene, vUv + o * r * px).rgb);
      wide += luma(texture2D(tScene, vUv + o * 14.0 * px).rgb);
    }
    float l = sum / 13.0;
    // soft glow from bright edges and streaks
    l += max(wide / 12.0 - 0.08, 0.0) * 0.55;
    // grade: deep blacks, gentle shoulder
    l *= 1.35;
    l = l / (1.0 + l * 0.3);
    l = pow(max(l, 0.0), 0.92) * 1.05;
    // vignette + film grain
    float v = smoothstep(0.95, 0.25, length((vUv - 0.5) * vec2(1.1, 1.0)));
    l *= mix(0.7, 1.0, v);
    l += (hash(vUv * uRes + fract(uTime * 7.0) * 100.0) - 0.5) * 0.075;
    l = mix(l, 1.0 - l, uInvert);
    gl_FragColor = vec4(vec3(clamp(l, 0.0, 1.0)), 1.0);
  }
`;

export interface HoloPass {
  resize(w: number, h: number): void;
  setInvert(on: boolean): void;
  setFocus(y01: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera, t: number, overlay?: THREE.Scene): void;
  dispose(): void;
}

export function createHoloPass(renderer: THREE.WebGLRenderer): HoloPass {
  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { samples: 4, depthBuffer: true, type: THREE.HalfFloatType });
  const uniforms = {
    tScene: { value: rt.texture },
    uRes: { value: new THREE.Vector2(size.x, size.y) },
    uTime: { value: 0 },
    uFocus: { value: 0.5 },
    uInvert: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: POST_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false });
  const geo = new THREE.PlaneGeometry(2, 2);
  const post = new THREE.Scene();
  post.add(new THREE.Mesh(geo, mat));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    resize() {
      renderer.getDrawingBufferSize(size);
      rt.setSize(Math.max(1, size.x), Math.max(1, size.y));
      uniforms.uRes.value.set(size.x, size.y);
    },
    setInvert(on) {
      uniforms.uInvert.value = on ? 1 : 0;
    },
    setFocus(y) {
      uniforms.uFocus.value += (y - uniforms.uFocus.value) * 0.08;
    },
    render(scene, camera, t, overlay) {
      uniforms.uTime.value = t;
      const prevAuto = renderer.autoClear;
      renderer.setRenderTarget(rt);
      renderer.autoClear = true;
      renderer.clear();
      renderer.render(scene, camera);
      if (overlay) {
        // map lines and labels lie on the ground in the same frame, so they get the same focus and grain
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(overlay, camera);
      }
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.render(post, cam);
      renderer.autoClear = prevAuto;
    },
    dispose() {
      rt.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
