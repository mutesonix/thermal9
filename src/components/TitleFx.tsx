import { useEffect, useRef, useState } from 'react';

/**
 * Title-card weather over the held last frame of the intro: turbulent smoke drifting across the city
 * (domain-warped fbm in a fragment shader, loops forever) and lightning (a sky flash that lights the smoke
 * from above, plus a forked bolt drawn for a few frames). Plain WebGL, rendered at reduced resolution.
 */
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `
precision mediump float;
uniform vec2 res;
uniform float t;
uniform float flash;
uniform vec2 boltAt;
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
  float tt = t * 0.045;
  // turbulence: warp the field by itself, drifting right and slightly up
  vec2 q = vec2(fbm(p + vec2(-tt, 0.0)), fbm(p + vec2(5.2, 1.3) + vec2(-tt * 0.7, tt * 0.2)));
  vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + vec2(-tt * 1.3, 0.0)), fbm(p + 2.0 * q + vec2(8.3, 2.8) + vec2(-tt * 0.9, tt * 0.3)));
  float s = fbm(p + 1.8 * r);
  // heavier smoke low in the frame and over the skyline band, thin in the middle (logo stays clear)
  float band = smoothstep(0.75, 0.0, uv.y) * 0.85 + smoothstep(0.55, 0.95, uv.y) * 0.75 + 0.18;
  float dens = smoothstep(0.42, 0.95, s) * band;
  float a = clamp(dens * 0.55, 0.0, 0.7);
  vec3 col = vec3(0.62, 0.63, 0.64) * (0.55 + 0.6 * s);
  // lightning lights the smoke from above, strongest near the strike
  float near = exp(-3.0 * length((uv - boltAt) * vec2(res.x / res.y, 1.0)));
  float lit = flash * (0.35 + 0.65 * uv.y) * (0.6 + 1.4 * near);
  col += vec3(0.85, 0.9, 1.0) * lit * (0.6 + s);
  a = clamp(a + lit * 0.35 * dens + flash * 0.10 * uv.y, 0.0, 0.9);
  gl_FragColor = vec4(col * a, a);
}`;

type Bolt = { d: string; branches: string[] };

function makeBolt(x0: number, rnd: () => number): Bolt {
  // jagged main channel from the top edge down into the skyline, with a few forks
  let x = x0;
  let y = 0;
  const pts: [number, number][] = [[x, y]];
  const end = 0.2 + rnd() * 0.12;
  while (y < end) {
    y += 0.012 + rnd() * 0.022;
    x += (rnd() - 0.5) * 0.035;
    pts.push([x, y]);
  }
  const toD = (ps: [number, number][]) => ps.map(([px, py], i) => `${i ? 'L' : 'M'}${(px * 1000).toFixed(1)} ${(py * 1000).toFixed(1)}`).join('');
  const branches: string[] = [];
  for (let k = 0; k < 3; k++) {
    const from = pts[2 + Math.floor(rnd() * (pts.length - 4))];
    if (!from) continue;
    let [bx, by] = from;
    const dir = rnd() < 0.5 ? -1 : 1;
    const bp: [number, number][] = [[bx, by]];
    const n = 3 + Math.floor(rnd() * 5);
    for (let i = 0; i < n; i++) {
      by += 0.01 + rnd() * 0.018;
      bx += dir * (0.006 + rnd() * 0.02);
      bp.push([bx, by]);
    }
    branches.push(toD(bp));
  }
  return { d: toD(pts), branches };
}

export function TitleFx() {
  const cvs = useRef<HTMLCanvasElement>(null);
  const flashEl = useRef<HTMLDivElement>(null);
  const boltEl = useRef<HTMLDivElement>(null);
  const [bolt, setBolt] = useState<Bolt | null>(null);
  const [boltX, setBoltX] = useState(0.5);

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
    const uFlash = gl.getUniformLocation(prog, 'flash');
    const uBolt = gl.getUniformLocation(prog, 'boltAt');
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
    const rnd = Math.random;
    // lightning schedule: a strike = 2-3 quick flickers, then a dark gap of 4-10 s
    let flash = 0;
    let strike: { at: number; pulses: number[]; x: number } | null = null;
    let nextStrike = performance.now() + 1500 + rnd() * 2500;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!reduce && now >= nextStrike && !strike) {
        const x = 0.12 + rnd() * 0.76;
        const n = 2 + Math.floor(rnd() * 2);
        const pulses: number[] = [];
        let tt = 0;
        for (let i = 0; i < n; i++) {
          pulses.push(tt);
          tt += 60 + rnd() * 140;
        }
        strike = { at: now, pulses, x };
        setBoltX(x);
        setBolt(makeBolt(x, rnd));
        nextStrike = now + 4000 + rnd() * 6000;
      }
      let target = 0;
      if (strike) {
        const dt = now - strike.at;
        for (const p of strike.pulses) {
          const k = dt - p;
          if (k >= 0) target = Math.max(target, Math.exp(-k / 70) * (p === 0 ? 1 : 0.75));
        }
        if (dt > strike.pulses[strike.pulses.length - 1] + 500) strike = null;
      }
      flash = Math.max(target, flash * 0.86);
      if (boltEl.current) boltEl.current.style.opacity = (flash > 0.22 ? Math.min(1, flash * 1.3) : 0).toFixed(3);
      if (flashEl.current) {
        flashEl.current.style.opacity = (flash * 0.45).toFixed(3);
      }
      gl.uniform2f(uRes, c.width, c.height);
      gl.uniform1f(uT, reduce ? 0 : (now - t0) / 1000);
      gl.uniform1f(uFlash, flash);
      gl.uniform2f(uBolt, strike?.x ?? 0.5, 0.85);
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
      {/* sky flash and the bolt; opacity driven per frame */}
      <div ref={flashEl} className="absolute inset-0 pointer-events-none" style={{ opacity: 0, background: `radial-gradient(ellipse at ${boltX * 100}% 0%, rgba(215,228,255,0.9) 0%, rgba(160,180,220,0.35) 35%, transparent 70%)`, mixBlendMode: 'screen' }} aria-hidden />
      <div ref={boltEl} className="absolute inset-0 pointer-events-none" style={{ opacity: 0 }} aria-hidden>
        {bolt && (
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" style={{ filter: 'drop-shadow(0 0 4px #e6eeff) drop-shadow(0 0 16px #9fb8ff)' }}>
            <path d={bolt.d} fill="none" stroke="#fff" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            {bolt.branches.map((b, i) => (
              <path key={i} d={b} fill="none" stroke="#e8f0ff" strokeWidth="1.3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            ))}
          </svg>
        )}
      </div>
    </>
  );
}
