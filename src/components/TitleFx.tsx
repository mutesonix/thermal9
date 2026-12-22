import { useEffect, useRef } from 'react';
import { frameDue } from '../frameCap';

/**
 * Turbulent smoke drifting across the held last frame of the intro (domain-warped fbm in a fragment
 * shader, loops forever). Plain WebGL, rendered at half resolution.
 */
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `
precision mediump float;
uniform vec2 res;
uniform float t;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++){ v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}
void main(){
  vec2 uv = gl_FragCoord.xy / res;
  vec2 p = vec2(uv.x * res.x / res.y * 0.6, uv.y * 1.4) * 2.2;
  float tt = t * 0.07;
  // turbulence: warp the field by itself, drifting right and slightly up
  vec2 q = vec2(fbm(p + vec2(-tt, 0.0)), fbm(p + vec2(5.2, 1.3) + vec2(-tt * 0.7, tt * 0.2)));
  vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + vec2(-tt * 1.3, 0.0)), fbm(p + 2.0 * q + vec2(8.3, 2.8) + vec2(-tt * 0.9, tt * 0.3)));
  float s = fbm(p + 1.8 * r);
  // heavier smoke low in the frame and over the skyline band, thin in the middle (logo stays clear)
  float band = smoothstep(0.75, 0.0, uv.y) * 0.85 + smoothstep(0.55, 0.95, uv.y) * 0.75 + 0.18;
  float dens = smoothstep(0.34, 0.85, s) * band;
  float a = clamp(dens * 0.95, 0.0, 0.8);
  vec3 col = vec3(0.70, 0.71, 0.72) * (0.6 + 0.7 * s);
  gl_FragColor = vec4(col * a, a);
}`;

export function TitleFx() {
  const cvs = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = cvs.current;
    if (!c) return;
    const gl = c.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'res');
    const uT = gl.getUniformLocation(prog, 't');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const SCALE = 0.5; // smoke is soft: half resolution is plenty
    const resize = () => {
      c.width = Math.max(2, Math.round(c.clientWidth * SCALE));
      c.height = Math.max(2, Math.round(c.clientHeight * SCALE));
      gl.viewport(0, 0, c.width, c.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!frameDue(now)) return;
      gl.uniform2f(uRes, c.width, c.height);
      gl.uniform1f(uT, reduce ? 0 : (now - t0) / 1000);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return (
    <>
      <canvas ref={cvs} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden />
    </>
  );
}
