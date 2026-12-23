import { useEffect, useRef } from 'react';
import { RIVER_PHOTO } from '../game/realFacts';

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

/** a river at night from a drone, white-hot: water holds the day's heat, so it is brighter than the banks */
const FRAG = `
precision highp float;
uniform vec2 res;
uniform float t;
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
float course(float y) { return 0.42 * sin(y * 1.15 + 0.6) + 0.16 * sin(y * 2.7 + 2.0); }
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;
  uv = mat2(0.86, -0.5, 0.5, 0.86) * uv * 2.2;
  vec2 w = uv + vec2(0.0, t * 0.018);
  float slope = (course(w.y + 0.02) - course(w.y - 0.02)) / 0.04;
  float d = (w.x - course(w.y)) / sqrt(1.0 + slope * slope);
  float edge = abs(d) + (fbm(w * 5.0) - 0.5) * 0.09;
  float width = 0.17 + 0.05 * sin(w.y * 1.9);
  float water = smoothstep(width + 0.012, width - 0.012, edge);
  float trees = smoothstep(0.42, 0.7, fbm(w * 13.0));
  float land = 0.05 + 0.12 * fbm(w * 3.0) + 0.09 * trees * smoothstep(width, width + 0.25, edge);
  land += 0.07 * smoothstep(0.09, 0.0, abs(edge - width - 0.03));
  float flow = fbm(vec2(d * 11.0, (w.y - t * 0.05) * 2.4));
  float streak = fbm(vec2(d * 34.0 + flow * 2.0, (w.y - t * 0.07) * 3.2));
  float hot = 0.34 + 0.26 * flow + 0.24 * streak - 0.2 * smoothstep(0.0, width, abs(d));
  float v = mix(land, hot, water);
  v += (hash(gl_FragCoord.xy + fract(t) * 91.0) - 0.5) * 0.05;
  gl_FragColor = vec4(vec3(v), 1.0);
}`;

function DrawnRiver() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false });
    if (!canvas || !gl) return; // the scene stays on black
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'res');
    const uT = gl.getUniformLocation(prog, 't');

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const draw = (ms: number) => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uT, still ? 0 : ms / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) raf = requestAnimationFrame(draw);
    };
    // 640 px tall like a real thermal sensor, so it also costs little
    const resize = () => {
      canvas.height = Math.min(640, window.innerHeight);
      canvas.width = Math.round((canvas.height * window.innerWidth) / window.innerHeight);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (still) draw(0);
    };
    resize();
    window.addEventListener('resize', resize);
    if (!still) raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full" />;
}

export const RIVER_CAPTION = RIVER_PHOTO?.credit ?? 'ภาพวาดจำลอง ไม่ใช่ภาพถ่ายจริง';

/** The river behind the real-world card: a photo in the thermal look when there is one, else a drawing */
export function RiverBackdrop() {
  return RIVER_PHOTO ? (
    <img src={RIVER_PHOTO.src} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: 'grayscale(1) contrast(1.35) brightness(0.8)' }} />
  ) : (
    <DrawnRiver />
  );
}
