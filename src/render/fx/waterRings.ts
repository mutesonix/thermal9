// Rings that blasts and hits send over water (windField.ts keeps the list), for any water shader. Add
// `uRing: WATER_RINGS` to its uniforms.
export const WATER_RINGS_GLSL = /* glsl */ `
  uniform vec4 uRing[12]; // x, z, age, strength
  /** x: height (about -1..1), yz: slope, w: churned-up water behind the first crest, 0..1 */
  vec4 waterRings(vec2 p) {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 12; i++) {
      vec4 r = uRing[i];
      if (r.w <= 0.0) continue;
      vec2 d = p - r.xy;
      float l = length(d) + 1e-3;
      // a bomb makes long fast waves, a bullet short slow ones
      float lam = mix(0.4, 2.4, r.w);
      float run = mix(1.5, 5.2, r.w) * r.z;
      float x = l - run;
      if (x > lam * 1.5) continue;
      float wide = lam * (1.0 + 0.7 * r.z);
      float env = exp(-x * x / (wide * wide)) * exp(-r.z * mix(1.5, 0.5, r.w)) / (1.0 + l * 0.07) * mix(0.55, 1.0, r.w);
      float k = 6.2832 / lam;
      sum.x += sin(k * x) * env;
      sum.yz += d / l * cos(k * x) * env;
      sum.w += (1.0 - smoothstep(-0.3, 0.6, x)) * exp(-l * l / (30.0 * r.w * r.w + 0.05)) * exp(-r.z * 0.6) * r.w;
    }
    return sum;
  }
`;
