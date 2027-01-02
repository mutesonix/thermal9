import * as THREE from 'three';
import { swayFlag } from '../fx/sway';
import type { MaterialRegistry } from '../thermalShaders';

/** [x, z, mast height]: beside the command tent, and at the back of the yard */
const SPOTS: [number, number, number][] = [
  [2.6, 8.4, 6.4],
  [-7.6, 15.2, 5.6],
];
const W = 1.9;
const H = 1.15;

/** the unit's own flag (no state colours): dark field, pale bar and a 9 */
function flagTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 156;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a2a2a';
  g.fillRect(0, 0, 256, 156);
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 0, 256, 22);
  g.fillRect(0, 134, 256, 22);
  g.font = 'bold 104px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('9', 128, 82);
  return new THREE.CanvasTexture(c);
}

/** two flags over the yard: the first thing that shows which way the wind blows and how hard */
export function buildFobFlags(reg: MaterialRegistry): THREE.Group {
  const group = new THREE.Group();
  group.name = 'FobFlags';
  const steel = reg.createDualMaterial({ temp: 0.3, nvgColor: 0x6a6f68, metalness: 0.4, noiseAmp: 0.02 });
  const cloth = reg.createDualMaterial({ temp: 0.34, nvgColor: 0xa8aaa0, roughness: 1, noiseAmp: 0.02, side: THREE.DoubleSide });
  const tex = flagTexture();
  cloth.thermal.uniforms.uDetailMap.value = tex;
  cloth.thermal.uniforms.uDetailAmp.value = 0.5;
  cloth.nvg.map = tex;
  const add = (geo: THREE.BufferGeometry, pair: typeof steel, x: number, y: number, z: number, yaw = 0) => {
    const m = new THREE.Mesh(geo, pair.thermal);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    reg.bind(m, pair);
    group.add(m);
  };
  const flag = swayFlag(new THREE.PlaneGeometry(W, H, 18, 6).translate(W / 2, 0, 0), 0, W, 0.14);
  // flies downwind (windField blows towards +x, -z)
  const yaw = Math.atan2(0.39, 0.92);
  for (const [x, z, h] of SPOTS) {
    add(new THREE.CylinderGeometry(0.035, 0.055, h, 8).translate(0, h / 2, 0), steel, x, 0, z);
    add(new THREE.SphereGeometry(0.08, 10, 8), steel, x, h, z);
    add(flag, cloth, x + 0.04, h - H / 2 - 0.12, z, yaw);
  }
  return group;
}
