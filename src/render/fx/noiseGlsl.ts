// Shared noise for the effect shaders: value noise with its exact slope, fbm and curl noise.
//
// Curl noise here is the cross product of the slopes of two noise fields. That field has no sources or sinks, so
// whatever it carries rolls and folds like air does; it never bunches up or thins out on its own.
// `windField.ts` does the same sums on the CPU, so particles and shaders move alike.
export const NOISE_GLSL = /* glsl */ `
  float wfHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  /** x: value 0..1, yzw: its slope */
  vec4 wfNoiseD(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    vec3 du = 6.0 * f * (1.0 - f);
    float a = wfHash(i);
    float b = wfHash(i + vec3(1.0, 0.0, 0.0));
    float c = wfHash(i + vec3(0.0, 1.0, 0.0));
    float d = wfHash(i + vec3(1.0, 1.0, 0.0));
    float e = wfHash(i + vec3(0.0, 0.0, 1.0));
    float g = wfHash(i + vec3(1.0, 0.0, 1.0));
    float h = wfHash(i + vec3(0.0, 1.0, 1.0));
    float k = wfHash(i + vec3(1.0, 1.0, 1.0));
    float x = b - a;
    float y = c - a;
    float z = e - a;
    float xy = a - b - c + d;
    float yz = a - c - e + h;
    float zx = a - b - e + g;
    float xyz = b + c + e + k - a - d - g - h;
    return vec4(
      a + x * u.x + y * u.y + z * u.z + xy * u.x * u.y + yz * u.y * u.z + zx * u.z * u.x + xyz * u.x * u.y * u.z,
      du * vec3(x + xy * u.y + zx * u.z + xyz * u.y * u.z, y + yz * u.z + xy * u.x + xyz * u.z * u.x, z + zx * u.x + yz * u.y + xyz * u.x * u.y));
  }
  float wfNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(wfHash(i), wfHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(wfHash(i + vec3(0.0, 1.0, 0.0)), wfHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(wfHash(i + vec3(0.0, 0.0, 1.0)), wfHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(wfHash(i + vec3(0.0, 1.0, 1.0)), wfHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z);
  }
  /** three octaves, 0..~0.9 */
  float wfFbm(vec3 p) {
    return 0.5 * wfNoise(p) + 0.27 * wfNoise(p * 2.07 + 3.1) + 0.14 * wfNoise(p * 4.3 + 7.7);
  }
  vec3 wfCurl(vec3 p) {
    return cross(wfNoiseD(p).yzw, wfNoiseD(p + vec3(31.4, -17.2, 9.7)).yzw);
  }
`;
