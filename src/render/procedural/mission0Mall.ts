// MISSION 0 AS A THAI SHOPPING DISTRICT (Tawan, 2026-12-24, round 9: "ปรับ map ให้เป็นไทย เหมือนอันอื่น แต่ให้ดูเป็น
// คนห้าง" — Thai like the other districts, but a shopping-mall area). The blocks stay where mission0.ts puts them
// (nothing here changes a footprint, so the walking grid and the fight are as before); what stands on them comes out
// of the district kit (districtKit.ts) instead of the American downtown kit:
//   - the hospital where it starts, shophouse rows along the river, office towers down the avenue
//   - a department store on the block the fight looks at (north-east corner of the junction), with its name across
//     the front in Thai, a glass ground floor, an entrance canopy, cladding fins and an LED screen, and a second one
//     across the junction by the LZ, the one the crash is framed against
// The elevated rail, power lines and street clutter stay in mission0Dressing.ts.
import * as THREE from 'three';
import type { ArenaLayout, Block } from '../../game/arena';
import { putBuilding, Stage, type Look, type Style } from './districtKit';
import type { DressingBuilder } from './streetDressing';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** what each of Mission 0's blocks becomes, by its seed (mission0.ts); anything else (Blender-added blocks) is a shophouse */
const ROLE: Record<number, Style | 'mall'> = {
  1101: 'hospital',
  1102: 'hospital',
  1201: 'shop',
  1202: 'shop',
  1301: 'office',
  1302: 'mall',
  1303: 'mall',
  1401: 'office',
  1501: 'office',
  1502: 'shop',
  1503: 'office',
};

/** the store's names: made up, no real chain */
const NAMES = [
  ['ห้างสรรพสินค้า', 'นครหลวง พลาซ่า'],
  ['ศูนย์การค้า', 'ศรีเมือง สแควร์'],
];

/** a sign painted on a canvas: white letters are the hot part of a lit sign in the thermal picture */
function signTexture(lines: string[], wide: number, led = false) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round(1024 / wide);
  const draw = () => {
    const g = c.getContext('2d')!;
    g.fillStyle = led ? '#0a0a0a' : '#262626';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (led) {
      // a screen mid-advert: a big line of Thai, a price strip and the pixel grid of the panel
      g.font = `bold ${Math.round(c.height * 0.3)}px "MiSans Thai", sans-serif`;
      g.fillText(lines[0], c.width / 2, c.height * 0.36);
      g.fillRect(c.width * 0.12, c.height * 0.62, c.width * 0.76, c.height * 0.2);
      g.fillStyle = '#0a0a0a';
      g.font = `bold ${Math.round(c.height * 0.15)}px "MiSans Thai", sans-serif`;
      g.fillText(lines[1], c.width / 2, c.height * 0.72);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      for (let x = 0; x < c.width; x += 8) g.fillRect(x, 0, 2, c.height);
      for (let y = 0; y < c.height; y += 8) g.fillRect(0, y, c.width, 2);
    } else {
      g.font = `bold ${Math.round(c.height * (lines.length > 1 ? 0.42 : 0.62))}px "MiSans Thai", sans-serif`;
      g.fillText(lines[0], c.width / 2, c.height * (lines.length > 1 ? 0.33 : 0.52));
      if (lines[1]) {
        g.font = `${Math.round(c.height * 0.3)}px "MiSans Thai", sans-serif`;
        g.fillText(lines[1], c.width / 2, c.height * 0.76);
      }
    }
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  draw();
  // the Thai face may still be on its way when the map is built
  document.fonts?.ready.then(draw);
  return tex;
}

/** a flat sign with its own picture (UV-mapped detail, not the world-projected surfaces) */
function signPair(B: DressingBuilder, key: string, tex: THREE.Texture, temp: number, amp: number) {
  const pair = B.pair(key, { temp, nvgColor: 0xffffff, noiseAmp: 0.01, solar: 0 });
  const u = pair.thermal.uniforms;
  u.uDetailMap.value = tex;
  u.uDetailAmp.value = amp;
  u.uDetailMid.value = 0.5;
  u.uDetailWorld.value = 0;
  pair.nvg.map = tex;
  pair.nvg.emissive = new THREE.Color(0x444444);
  pair.nvg.emissiveMap = tex;
  pair.nvg.needsUpdate = true;
  return pair;
}

/** the river between the car park and the store (mission0Decor.ts draws the water): x from the parapet, y on the
 * water, models from tools/village/districts.py's river set. Pieces point their bow at +z; the pier runs out along +x */
const RIVER_X = 2009.6 + 0.6;
const WATER_Y = 0.02;
const RIVER: { name: string; x: number; z: number; yaw: number; temp: number; y?: number; tiltZ?: number }[] = [
  { name: 'pier', x: RIVER_X, z: 3, yaw: 0, temp: 0.22 },
  { name: 'riverbus', x: RIVER_X + 10, z: 3.2, yaw: 0, temp: 0.24 },
  { name: 'longtail_open', x: RIVER_X + 1.5, z: 9, yaw: 0.06, temp: 0.55 }, // on fire (smoke from the decor)
  { name: 'longtail', x: RIVER_X + 3.2, z: -2.2, yaw: Math.PI - 0.05, temp: 0.23 },
  { name: 'longtail', x: RIVER_X + 16.5, z: 1.5, yaw: -0.25, temp: 0.21 },
  { name: 'longtail_open', x: RIVER_X + 21, z: 9, yaw: 0.7, temp: 0.2, y: 0.32, tiltZ: Math.PI }, // capsized
];

const FACES = [
  { bit: 1, nx: 1, nz: 0 },
  { bit: 2, nx: -1, nz: 0 },
  { bit: 4, nx: 0, nz: 1 },
  { bit: 8, nx: 0, nz: -1 },
];

/** returns the sign pictures, for the caller to free with the map */
export function buildMission0Thai(B: DressingBuilder, L: ArenaLayout): THREE.Texture[] {
  const S = new Stage(B);
  const glass = B.pair('m0:mallglass', { temp: 0.11, nvgColor: 0x101412, roughness: 0.2, metalness: 0.6 });
  const canopy = B.pair('m0:canopy', { temp: 0.2, nvgColor: 0x4a4e48, noiseScale: 0.5, noiseAmp: 0.03 });
  const glassBoxes: number[][] = [];
  const canopyBoxes: number[][] = [];
  const signs: { tex: THREE.Texture; key: string; temp: number; amp: number; at: number[] }[] = [];
  let malls = 0;

  const mall = (block: Block, r: () => number) => {
    // a store is taller than the shophouse row it replaces; the walking grid only knows the footprint, so this is safe
    const k = { ...block, h: Math.max(block.h, 13) };
    const [name, sub] = NAMES[malls % NAMES.length];
    const first = malls++ === 0;
    const faces = (k.faces ?? 15) || 15;
    const body: Look = 'white';
    // the box itself: a department store has almost no windows above the ground floor
    S.box(body, k.x, k.h / 2, k.z, 0, k.w - 0.3, k.h, k.d - 0.3);
    S.box('concrete', k.x, k.h + 0.5, k.z, 0, k.w, 1, k.d);
    S.box('deck', k.x, k.h + 1.02, k.z, 0, k.w - 0.8, 0.06, k.d - 0.8);
    let screen = false;
    for (const f of FACES) {
      if (!(faces & f.bit)) continue;
      const span = f.nx ? k.d : k.w;
      const fx = k.x + (f.nx * k.w) / 2;
      const fz = k.z + (f.nz * k.d) / 2;
      const yaw = Math.atan2(f.nx, f.nz);
      const along = (s: number) => [fx + (f.nx ? 0 : s), fz + (f.nz ? 0 : s)];
      const box = (list: number[][] | Look, s: number, y: number, out: number, w: number, h: number, d: number) => {
        const [x, z] = along(s);
        const at = [x + f.nx * out, y, z + f.nz * out, yaw, w, h, d];
        if (typeof list === 'string') S.box(list, at[0], at[1], at[2], yaw, w, h, d);
        else list.push(at);
      };
      // ground floor: a run of shop windows between concrete piers
      box(glassBoxes, 0, 2.2, -0.05, span - 1, 3.9, 0.3);
      for (let s = -span / 2 + 0.4; s <= span / 2 - 0.3; s += 3.2) box('concrete', s, 2.2, 0.05, 0.45, 4.4, 0.5);
      box('concrete', 0, 4.5, 0.1, span, 0.5, 0.7);
      // the entrance: a deep canopy on posts over the doors
      if (span >= 10) {
        box(canopyBoxes, 0, 4.9, 2.2, Math.min(14, span * 0.45), 0.35, 4.6);
        for (const e of [-1, 1]) box('concrete', e * Math.min(6.6, span * 0.21), 2.4, 4.2, 0.35, 4.8, 0.35);
      }
      // cladding fins up the blank wall above
      for (let s = -span / 2 + 1.2; s < span / 2 - 0.8; s += 2.4) box(r() < 0.5 ? 'concrete' : 'white', s, (k.h + 5) / 2, 0.18, 0.35, k.h - 5, 0.45);
      // the name across the front, lit (one face each, the one towards the fight)
      const sw = Math.min(span * (span < 16 ? 0.86 : 0.72), 24);
      const sh = Math.min(3.4, sw / 4);
      // low, just over the canopy, where the drone over the junction still has it in frame
      const sy = Math.min(k.h - sh / 2 - 1.2, 5.7 + sh / 2);
      if (span >= 10) {
        const [x, z] = along(0);
        signs.push({ tex: signTexture([name, sub], sw / sh), key: `m0:sign${malls}:${f.bit}`, temp: 0.3, amp: 0.55, at: [x + f.nx * 0.5, sy, z + f.nz * 0.5, yaw, sw, sh] });
        box('concrete', 0, sy, 0.3, sw + 0.8, sh + 0.6, 0.35);
      }
      // the LED screen beside the name, on the long front the drone sees first
      const room = span / 2 - sw / 2;
      if (first && !screen && room > 4.5) {
        screen = true;
        const h = Math.min(5, k.h - 5.6);
        const w = Math.min(h * 1.45, room * 2 - 1.6);
        const s = sw / 2 + room / 2 - (f.nx ? 0 : 0.2);
        const [x, z] = along(s);
        signs.push({ tex: signTexture(['ลดกระหน่ำ ปีใหม่', 'SALE 70%  ทุกชั้น'], w / h, true), key: `m0:led${malls}`, temp: 0.46, amp: 0.4, at: [x + f.nx * 0.5, 5.3 + h / 2, z + f.nz * 0.5, yaw, w, h] });
        box('concrete', s, 5.3 + h / 2, 0.3, w + 0.5, h + 0.5, 0.35);
      }
    }
    // plant on the roof of a building this size: chillers, cooling towers, a lift motor room
    for (let i = 0; i < Math.floor((k.w * k.d) / 160); i++) {
      const x = k.x + (r() - 0.5) * (k.w - 5);
      const z = k.z + (r() - 0.5) * (k.d - 5);
      S.put(r() < 0.5 ? 'r_tanks' : 'r_shed', x, z, Math.floor(r() * 4) * (Math.PI / 2), { y: k.h + 1.05, temp: 0.27 });
    }
    S.put('billboard', k.x - k.w * 0.2, k.z, 0.15, { y: k.h + 1.05, temp: 0.34, scale: 1.1 });
  };

  for (const k of L.blocks) {
    if (k.kind !== 'bldg') continue;
    const r = rng(k.seed ?? Math.floor(k.x * 131 + k.z * 977));
    const role = ROLE[k.seed ?? 0] ?? 'shop';
    if (role === 'mall') mall(k, r);
    else {
      putBuilding(S, { x: k.x, z: k.z, w: k.w, d: k.d, h: k.h, yaw: k.rot ?? 0, faces: (k.faces ?? 15) || 15, roof: 'flat' }, role, r);
      // offices and shops downtown carry the odd billboard on the roof
      if (role !== 'hospital' && k.w > 12 && r() < 0.5) S.put('billboard', k.x + (r() - 0.5) * 4, k.z + (r() - 0.5) * 4, r() * 0.6, { y: k.h + 0.1, temp: 0.36, scale: Math.min(1.15, k.w / 9.5) });
    }
  }
  for (const p of RIVER) S.put(p.name, p.x, p.z, p.yaw, { y: WATER_Y + (p.y ?? 0), temp: p.temp, tiltZ: p.tiltZ });
  S.flush();
  B.instances(new THREE.BoxGeometry(1, 1, 1), glass, glassBoxes, true);
  B.instances(new THREE.BoxGeometry(1, 1, 1), canopy, canopyBoxes, true);
  for (const s of signs) {
    const [x, y, z, yaw, w, h] = s.at;
    const m = B.mesh(new THREE.PlaneGeometry(w, h), signPair(B, s.key, s.tex, s.temp, s.amp));
    m.position.set(x, y, z);
    m.rotation.y = yaw;
  }
  return signs.map((s) => s.tex);
}
