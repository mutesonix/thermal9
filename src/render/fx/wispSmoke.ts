import * as THREE from 'three';

/**
 * Wispy smoke sprites: torn, uneven puffs instead of the round soft blob. Each one is fractal value noise
 * cut by a lopsided falloff, so no two overlap the same way and a stream of them reads as smoke that curls
 * and thins out, not a string of balls (Tawan, Mission 0 round 8: "the flare smoke is round lumps").
 * Shared: any map's smoke can use these (DroneRenderer.spawnSmokePuff opts.map).
 */
export function createWispySmokeTextures(count = 6, size = 128): THREE.CanvasTexture[] {
  const out: THREE.CanvasTexture[] = [];
  for (let v = 0; v < count; v++) {
    let seed = 9301 + v * 4271;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const G = 16;
    const grid = Array.from({ length: (G + 1) * (G + 1) }, rnd);
    const at = (i: number, j: number) => grid[(j % G) * (G + 1) + (i % G)];
    const noise = (x: number, y: number) => {
      const i = Math.floor(x), j = Math.floor(y);
      const fx = x - i, fy = y - j;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    const fbm = (x: number, y: number) => {
      let s = 0, amp = 0.5, f = 1;
      for (let o = 0; o < 5; o++) {
        s += noise(x * f + o * 3.1, y * f + o * 1.7) * amp;
        amp *= 0.5;
        f *= 2;
      }
      return s;
    };
    const lobes = Array.from({ length: 4 }, () => ({ x: (rnd() - 0.5) * 0.4, y: (rnd() - 0.5) * 0.4, r: 0.16 + rnd() * 0.12 }));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const ox = v * 7.3, oy = v * 3.9;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size - 0.5, w = y / size - 0.5;
        // soft union of a few lobes gives a lopsided outline
        let keep = 1;
        for (const l of lobes) keep *= 1 - Math.max(0, 1 - Math.hypot(u - l.x, w - l.y) / l.r);
        const body = 1 - keep;
        // domain-warped noise: the warp drags the fbm into curling filaments and torn edges (round 9: the
        // plain fbm still read as a ball from the drone)
        const px = (x / size) * 3 + ox, py = (y / size) * 3 + oy;
        const qx = fbm(px, py), qy = fbm(px + 5.2, py + 1.3);
        const n = fbm(px + 3.2 * qx, py + 3.2 * qy);
        const r = Math.hypot(u, w);
        // only a thin guard at the very edge: the outline comes from the lobes, so it is never a circle
        const win = Math.max(0, Math.min(1, (0.49 - r) / 0.06));
        // a band of the noise, not all of it: strands with holes between them
        const band = Math.max(0, 1 - Math.abs(n - 0.52) / 0.16);
        const t = Math.max(0, Math.min(1, body * 1.6 + (n - 0.5) * 1.4 - 0.15));
        const a = win * win * t * (0.25 + band * 0.9) * (0.4 + 0.6 * body);
        const k = (y * size + x) * 4;
        const shade = 190 + band * 65;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = shade;
        img.data[k + 3] = Math.round(Math.min(1, a) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    out.push(tex);
  }
  return out;
}
