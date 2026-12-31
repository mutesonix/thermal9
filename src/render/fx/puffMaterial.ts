// The material of one smoke puff: the wispy sprite, stirred by curl noise, eaten away by fbm as it ages, and lit
// from inside by the fires and blasts near it.
import * as THREE from 'three';
import { AIR_LIGHT_COLOR, AIR_LIGHT_POS, AIR_SCATTER_GLSL } from './airLight';
import { NOISE_GLSL } from './noiseGlsl';

export class PuffMaterial extends THREE.SpriteMaterial {
  /** x: 0..1 of its life, y: seconds alive, z: seed */
  readonly puff = new THREE.Vector3(0, 0, Math.random() * 40);

  constructor(p: THREE.SpriteMaterialParameters) {
    super(p);
  }

  onBeforeCompile(s: THREE.WebGLProgramParametersWithUniforms) {
    s.uniforms.uPuff = { value: this.puff };
    s.uniforms.uAirPos = AIR_LIGHT_POS;
    s.uniforms.uAirColor = AIR_LIGHT_COLOR;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPuffAt;\nvarying vec2 vPuffOut;')
      .replace('mvPosition.xy += rotatedPosition;', 'mvPosition.xy += rotatedPosition;\nvPuffAt = mvPosition.xyz;\nvPuffOut = rotatedPosition / max(scale, vec2(1e-4)) * 2.0;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPuffAt;\nvarying vec2 vPuffOut;\nuniform vec3 uPuff;\n${NOISE_GLSL}\n${AIR_SCATTER_GLSL}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 pp = vec3((vMapUv - 0.5) * 2.4 + uPuff.z, uPuff.z * 1.7 + uPuff.y * 0.22);
        vec3 roll = wfCurl(pp);
        vec4 puffTex = texture2D(map, clamp(vMapUv + roll.xy * (0.05 + 0.11 * uPuff.x), 0.0, 1.0));
        // old smoke does not just fade: holes open in it and it falls apart into shreds
        float body = wfFbm(pp * 1.7 + roll * 0.8);
        float gone = uPuff.x * 0.62;
        puffTex.a *= smoothstep(gone - 0.12, gone + 0.2, body + 0.12);
        diffuseColor *= puffTex;
        diffuseColor.rgb *= 0.78 + 0.5 * body;
        float r2 = min(1.0, dot(vPuffOut, vPuffOut));
        vec3 puffN = vec3(vPuffOut, sqrt(1.0 - r2) + 0.15);
        puffN = normalize(puffN + roll * 0.7);
        diffuseColor.rgb += airScatter(vPuffAt, puffN, normalize(-vPuffAt), viewMatrix, 0.35 + body * 0.8) * (0.24 + diffuseColor.rgb);`
      );
  }

  customProgramCacheKey() {
    return 'smoke-puff';
  }
}
