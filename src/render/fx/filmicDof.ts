import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

/**
 * Filmic depth of field for the drone camera.
 *
 * Works like a real lens: blur grows with the distance from the focus and with the zoom, so a long lens has a shallower field.
 *  - Bright, hot points open up into round bokeh discs instead of fading to grey.
 *  - Things in front of the focus spill over what is behind them; a sharp subject never leaks into a blurred background.
 *  - A band of distances stays perfectly sharp (the caller sets it), so the aim point and the defence line read clearly.
 *
 * It reads the depth the scene pass already drew (`SceneDepthPass`). three's BokehPass draws the whole scene a second
 * time to get it.
 */

/** RenderPass that keeps the depth of the frame it drew. The composer's render targets need a `depthTexture`. */
export class SceneDepthPass extends RenderPass {
  public sceneDepth: THREE.DepthTexture | null = null;

  render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean
  ) {
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    // the composer swaps its two buffers, so this is not the same texture every frame
    this.sceneDepth = readBuffer.depthTexture;
  }
}

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** 1. Signed circle of confusion per pixel, as a radius in screen heights (- = in front of the focus, + = behind) */
const COC_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D tDepth;
  uniform float uNear;
  uniform float uFar;
  uniform float uSharpNear;
  uniform float uSharpFar;
  uniform float uLens;
  uniform float uMaxNear;
  uniform float uMaxFar;
  varying vec2 vUv;
  void main() {
    float z = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, uNear, uFar);
    float edge = clamp(z, uSharpNear, uSharpFar);
    float c = uLens * (z - edge) / z;
    gl_FragColor = vec4(clamp(c, -uMaxNear, uMaxFar), 0.0, 0.0, 1.0);
  }
`;

/** Highlights are opened up before the blur and closed again after it: that is what makes hot points into discs */
const HIGHLIGHT = /* glsl */ `
  const float HL = 0.78;
  vec3 openHl(vec3 c) { return c / (1.0 - HL * min(max(c.r, max(c.g, c.b)), 1.0)); }
  vec3 closeHl(vec3 c) { return c / (1.0 + HL * max(c.r, max(c.g, c.b))); }
`;

/** 2. Half-size colour + CoC. The four pixels are weighted so a sharp one does not smear into a blurred one */
const PREFILTER_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tCoc;
  uniform vec2 uTexel;
  varying vec2 vUv;
  ${HIGHLIGHT}
  void main() {
    vec3 sum = vec3(0.0);
    float wSum = 0.0;
    float cNear = 0.0;
    float cFar = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i == 0 || i == 2 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5) * uTexel;
      float c = texture2D(tCoc, vUv + o).r;
      float w = abs(c) + 1e-4;
      sum += openHl(texture2D(tDiffuse, vUv + o).rgb) * w;
      wSum += w;
      cNear = min(cNear, c);
      cFar = max(cFar, c);
    }
    gl_FragColor = vec4(sum / wSum, -cNear > cFar ? cNear : cFar);
  }
`;

/** 3. Gather over a golden-angle disc, far and near kept apart, then lay both over the sharp picture */
const GATHER_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tCoc;
  uniform sampler2D tHalf;
  uniform float uAspect;
  uniform float uPixel;
  uniform float uMaxR;
  varying vec2 vUv;
  ${HIGHLIGHT}
  void main() {
    vec4 sharp = texture2D(tDiffuse, vUv);
    float coc = texture2D(tCoc, vUv).r;
    vec3 far = vec3(0.0);
    vec3 near = vec3(0.0);
    float farW = 0.0;
    float nearW = 0.0;
    for (int i = 0; i < TAPS; i++) {
      float fi = float(i) + 0.5;
      float d = sqrt(fi / float(TAPS)) * uMaxR;
      float a = fi * 2.39996323;
      // discs are round on screen: the sensor image is stretched to the window, so x is scaled by its aspect
      vec4 s = texture2D(tHalf, vUv + vec2(cos(a) / uAspect, sin(a)) * d);
      // far: only what is itself out of focus may reach here, and never further than this pixel's own blur
      float wf = clamp((max(min(coc, s.a), 0.0) - d) / uPixel + 1.0, 0.0, 1.0);
      // near: anything whose own disc is big enough to cover this pixel
      float wn = clamp((-s.a - d) / uPixel + 1.0, 0.0, 1.0) * step(uPixel * 0.25, -s.a);
      // a wider disc spreads the same light thinner
      wn *= (uMaxR * uMaxR) / max(s.a * s.a, uPixel * uPixel);
      far += s.rgb * wf;
      farW += wf;
      near += s.rgb * wn;
      nearW += wn;
    }
    vec3 base = openHl(sharp.rgb);
    float farMix = smoothstep(uPixel * 0.35, uPixel * 1.6, coc) * step(1e-4, farW);
    vec3 col = mix(base, far / max(farW, 1e-4), farMix);
    float nearMix = max(clamp(nearW / float(TAPS), 0.0, 1.0), smoothstep(uPixel * 0.35, uPixel * 1.6, -coc));
    nearMix *= step(1e-4, nearW);
    col = mix(col, near / max(nearW, 1e-4), nearMix);
    // untouched pixels keep their exact value
    float touched = max(farMix, nearMix);
    gl_FragColor = vec4(mix(sharp.rgb, closeHl(col), step(1e-3, touched)), sharp.a);
  }
`;

/** Blur radius in screen heights = LENS / tan(fov / 2) * (z - edge of the sharp band) / z. Bigger = shallower field */
const LENS = 0.0085;
/** Largest blur (screen heights). Far is held lower: that is where the infected come from, and they must stay readable */
const MAX_NEAR = 0.016;
const MAX_FAR = 0.0065;
/** How fast the focus is pulled to a new range (1/s) */
const PULL_RATE = 4;

export class FilmicDofPass extends Pass {
  private readonly cocRT: THREE.WebGLRenderTarget;
  private readonly halfRT: THREE.WebGLRenderTarget;
  private readonly cocMat: THREE.ShaderMaterial;
  private readonly prefilterMat: THREE.ShaderMaterial;
  private readonly gatherMat: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private near = 0;
  private far = 0;

  constructor(private readonly source: SceneDepthPass, private readonly camera: THREE.PerspectiveCamera, width: number, height: number) {
    super();
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.cocRT = new THREE.WebGLRenderTarget(width, height, {
      ...opts,
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.halfRT = new THREE.WebGLRenderTarget(width >> 1, height >> 1, opts);
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines?: Record<string, number>) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.cocMat = mat(COC_FRAG, {
      tDepth: { value: null },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uSharpNear: { value: 0 },
      uSharpFar: { value: 0 },
      uLens: { value: 0 },
      uMaxNear: { value: MAX_NEAR },
      uMaxFar: { value: MAX_FAR },
    });
    this.prefilterMat = mat(PREFILTER_FRAG, {
      tDiffuse: { value: null },
      tCoc: { value: this.cocRT.texture },
      uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
    });
    this.gatherMat = mat(
      GATHER_FRAG,
      {
        tDiffuse: { value: null },
        tCoc: { value: this.cocRT.texture },
        tHalf: { value: this.halfRT.texture },
        uAspect: { value: 1 },
        uPixel: { value: 1 / height },
        uMaxR: { value: Math.max(MAX_NEAR, MAX_FAR) },
      },
      { TAPS: 72 }
    );
  }

  /** The picture's CoC (signed, screen heights): lets the sensor pass treat blurred areas differently */
  public get cocTexture(): THREE.Texture {
    return this.cocRT.texture;
  }

  /** Pull the sharp range towards near..far (metres along the view axis); `cut` = the camera jumped, so no pull */
  public pullFocus(near: number, far: number, dt: number, cut = false) {
    const snap = cut || this.far === 0;
    this.near = snap ? near : THREE.MathUtils.damp(this.near, near, PULL_RATE, dt);
    this.far = snap ? far : THREE.MathUtils.damp(this.far, far, PULL_RATE, dt);
  }

  public setSize(width: number, height: number) {
    this.cocRT.setSize(width, height);
    this.halfRT.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
    this.prefilterMat.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.gatherMat.uniforms.uPixel.value = 1 / height;
  }

  public render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const coc = this.cocMat.uniforms;
    coc.tDepth.value = this.source.sceneDepth;
    coc.uNear.value = this.camera.near;
    coc.uFar.value = this.camera.far;
    coc.uSharpNear.value = this.near;
    coc.uSharpFar.value = this.far;
    coc.uLens.value = LENS / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    this.draw(renderer, this.cocMat, this.cocRT);

    this.prefilterMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.draw(renderer, this.prefilterMat, this.halfRT);

    // depth is not read here, so it does not matter that writeBuffer may be the one the scene was drawn into
    this.gatherMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.gatherMat.uniforms.uAspect.value = this.camera.aspect;
    this.draw(renderer, this.gatherMat, this.renderToScreen ? null : writeBuffer);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  public dispose() {
    this.cocRT.dispose();
    this.halfRT.dispose();
    this.cocMat.dispose();
    this.prefilterMat.dispose();
    this.gatherMat.dispose();
    this.quad.dispose();
  }
}
