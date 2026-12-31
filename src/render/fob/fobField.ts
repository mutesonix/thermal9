import * as THREE from 'three';
import type { FobState, StructId } from '../../game/fobState';
import { pairWithOriginal } from '../glbWorld';
import { canvasDetail } from '../procedural/fobTextures';
import { makeRng, type FortKind } from '../procedural/fortifications';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';
import { fobModelPair } from './fobModels';
import { Draft, mergeParts, type FobAssets, type FobMat, type FobPart } from './fobParts';
import { FOB_STRUCTURES, FOB_STRUCTURE, focusOf, partsOf, patrolDrone, scaffold } from './fobStructures';

/** seconds a bought structure takes to rise out of its dust */
const RISE = 1.7;
/** seconds the drone looks at each new structure; the next one waits for its turn */
export const SHOW_TIME = 3.4;
/** the drone gets there first */
const ARRIVE = 0.6;
/** more changes than this at once = a different squad or save was loaded: swap without a show */
const MAX_AT_ONCE = 4;

// ------------------------------------------------------------------------------------------------ surfaces
function surface(draw: (g: CanvasRenderingContext2D, s: number, r: ReturnType<typeof makeRng>) => void, seed: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  draw(g, 512, makeRng(seed));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** painted or bare metal: chips, runs of rust, dust caught low down */
const metalTex = () =>
  surface((g, s, r) => {
    g.fillStyle = '#a9a9a6';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(${r.pick(['60,54,48', '210,208,200', '90,80,70'])},${r.range(0.03, 0.2)})`;
      g.fillRect(r.next() * s, r.next() * s, r.range(1, 7), r.range(1, 3));
    }
    for (let i = 0; i < 70; i++) {
      const x = r.next() * s;
      const y = r.next() * s;
      const l = r.range(20, 130);
      const q = g.createLinearGradient(0, y, 0, y + l);
      q.addColorStop(0, 'rgba(66,50,38,0.4)');
      q.addColorStop(1, 'rgba(66,50,38,0)');
      g.fillStyle = q;
      g.fillRect(x, y, r.range(1, 5), l);
    }
    const q = g.createLinearGradient(0, s * 0.7, 0, s);
    q.addColorStop(0, 'rgba(120,108,88,0)');
    q.addColorStop(1, 'rgba(120,108,88,0.5)');
    g.fillStyle = q;
    g.fillRect(0, 0, s, s);
  }, 71);
const woodTex = () =>
  surface((g, s, r) => {
    g.fillStyle = '#9a8f7c';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(${r.pick(['58,46,32', '190,176,150'])},${r.range(0.08, 0.35)})`;
      g.lineWidth = r.range(0.6, 3);
      const y = r.next() * s;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + r.jitter(9), s * 0.7, y + r.jitter(9), s, y);
      g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = 'rgba(48,36,24,0.55)';
      g.beginPath();
      g.ellipse(r.next() * s, r.next() * s, r.range(5, 11), r.range(3, 6), 0, 0, 7);
      g.fill();
    }
  }, 72);
const clothTex = () =>
  surface((g, s, r) => {
    g.fillStyle = '#9c9c90';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${r.pick(['62,66,52', '176,172,150', '92,84,66'])},${r.range(0.3, 0.75)})`;
      g.beginPath();
      const x = r.next() * s;
      const y = r.next() * s;
      for (let k = 0; k < 7; k++) g.lineTo(x + Math.cos(k * 0.9) * r.range(14, 52), y + Math.sin(k * 0.9) * r.range(10, 38));
      g.fill();
    }
    g.fillStyle = 'rgba(30,30,24,0.16)';
    for (let i = 0; i < s; i += 5) {
      g.fillRect(i, 0, 2, s);
      g.fillRect(0, i, s, 2);
    }
  }, 73);

/** sheet roofing: ribs across the sheet, a seam every metre, rust from the bolts */
const sheetTex = () =>
  surface((g, s, r) => {
    for (let x = 0; x < s; x++) {
      const v = 150 + Math.sin((x / s) * Math.PI * 2 * 44) * 46;
      g.fillStyle = `rgb(${v},${v},${v - 4})`;
      g.fillRect(x, 0, 1, s);
    }
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k < 4; k++) {
        const v = r.pick([0, 0, 30, 225]);
        g.fillStyle = `rgba(${v},${v},${v},${v ? 0.16 : 0.2})`;
        g.fillRect((k * s) / 4, (i * s) / 5, s / 4, s / 5);
      }
      g.fillStyle = 'rgba(30,28,26,0.6)';
      g.fillRect(0, (i * s) / 5, s, 3);
    }
    for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(30,28,26,0.6)';
      g.fillRect((i * s) / 4, 0, 3, s);
    }
    for (let i = 0; i < 50; i++) {
      g.fillStyle = `rgba(70,48,32,${r.range(0.1, 0.4)})`;
      g.fillRect(r.next() * s, r.next() * s, r.range(3, 26), r.range(4, 60));
    }
  }, 74);
/** scrim net: white = cloth strip, transparent = hole */
const netTex = () =>
  surface((g, s, r) => {
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    for (let i = 0; i <= 32; i++) {
      g.strokeRect((i * s) / 32, -4, s / 32, s + 8);
      g.strokeRect(-4, (i * s) / 32, s + 8, s / 32);
    }
    g.fillStyle = '#fff';
    for (let i = 0; i < 1500; i++) {
      const x = r.next() * s;
      const y = r.next() * s;
      g.beginPath();
      for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos(k * 1.05) * r.range(3, 15), y + Math.sin(k * 1.05) * r.range(3, 11));
      g.fill();
    }
  }, 75);

type Look = Parameters<MaterialRegistry['createDualMaterial']>[0] & { tex?: 'metal' | 'wood' | 'cloth' | 'sheet'; amp?: number };
const LOOK: Record<FobMat, Look> = {
  steel: { temp: 0.24, nvgColor: 0x6a6f6c, roughness: 0.6, metalness: 0.45, tex: 'metal', amp: 0.3 },
  olive: { temp: 0.29, nvgColor: 0x4c5545, roughness: 0.8, metalness: 0.15, tex: 'metal', amp: 0.28 },
  dark: { temp: 0.19, nvgColor: 0x24282a, roughness: 0.6, metalness: 0.4, tex: 'metal', amp: 0.16 },
  canvas: { temp: 0.33, nvgColor: 0x586250, roughness: 1, side: THREE.DoubleSide, tex: 'cloth', amp: 0.26 },
  cloth: { temp: 0.35, nvgColor: 0x6e705c, roughness: 1, side: THREE.DoubleSide, tex: 'cloth', amp: 0.34 },
  wood: { temp: 0.3, nvgColor: 0x7a6d56, roughness: 0.95, tex: 'wood', amp: 0.34 },
  warm: { temp: 0.52, nvgColor: 0x565c50, roughness: 0.7, metalness: 0.25, tex: 'metal', amp: 0.22 },
  hot: { temp: 0.86, nvgColor: 0x4a4642, roughness: 0.7, noiseAmp: 0.03 },
  lamp: { temp: 0.8, nvgColor: 0xbfd0c4, nvgEmissive: 0xa8c8b0, nvgEmissiveIntensity: 0.9, noiseAmp: 0.01 },
  screen: { temp: 0.6, nvgColor: 0x2c4038, nvgEmissive: 0x7fb89a, nvgEmissiveIntensity: 0.5, noiseAmp: 0.01 },
  rubber: { temp: 0.27, nvgColor: 0x1c1c1c, roughness: 0.95 },
  gun: { temp: 0.44, nvgColor: 0x30353a, roughness: 0.5, metalness: 0.5, noiseAmp: 0.05 },
  sheet: { temp: 0.27, nvgColor: 0x737976, roughness: 0.65, metalness: 0.35, side: THREE.DoubleSide, tex: 'sheet', amp: 0.34 },
  net: { temp: 0.34, nvgColor: 0x6a7058, roughness: 1, side: THREE.DoubleSide, tex: 'cloth', amp: 0.4 },
  scrap: { temp: 0.26, nvgColor: 0x625a50, roughness: 0.75, metalness: 0.35, side: THREE.DoubleSide, tex: 'metal', amp: 0.45 },
};

interface Rising {
  group: THREE.Group;
  meshes: THREE.Mesh[];
  t: number;
  h: number;
  x: number;
  z: number;
  dust: number;
}
/** a freshly built structure the camera may want to show */
export interface FobEvent {
  id: StructId;
  level: number;
  x: number;
  z: number;
  h: number;
}

/**
 * The bought upgrades on the battlefield. Everything is merged into one mesh per material; a new purchase
 * rises on its own meshes (so nothing already standing is rebuilt mid-game) and is folded in at the next
 * full rebuild.
 */
export class FobField {
  readonly group = new THREE.Group();
  private readonly pairs = new Map<FobPart['mat'], DualMaterialPair>();
  private readonly bases: Record<'concrete' | 'canvas' | 'vehicle' | 'steel', DualMaterialPair>;
  private meshes: THREE.Mesh[] = [];
  private rising: Rising[] = [];
  private shown = new Map<string, number>();
  private drone: THREE.Group;
  private droneOn = false;
  private events: FobEvent[] = [];

  constructor(private readonly reg: MaterialRegistry, private readonly assets: FobAssets) {
    this.group.name = 'FobUpgrades';
    this.bases = {
      concrete: reg.createDualMaterial({ temp: 0.28, nvgColor: 0x777777, noiseAmp: 0.03 }),
      canvas: reg.createDualMaterial({ temp: 0.34, nvgColor: 0x56604f, noiseAmp: 0.04, side: THREE.DoubleSide }),
      vehicle: reg.createDualMaterial({ temp: 0.33, nvgColor: 0x454a4d }),
      steel: reg.createDualMaterial({ temp: 0.25, nvgColor: 0x555555, noiseAmp: 0.03 }),
    };
    const tex = { metal: metalTex(), wood: woodTex(), cloth: clothTex(), sheet: sheetTex() };
    const holes = netTex();
    holes.colorSpace = THREE.NoColorSpace;
    for (const [k, { tex: t, amp, ...look }] of Object.entries(LOOK) as [FobMat, Look][]) {
      const pair = reg.createDualMaterial(k === 'net' ? { ...look, alphaMap: holes, alphaCutoff: 0.45 } : look);
      if (t) {
        pair.thermal.uniforms.uDetailMap.value = tex[t];
        pair.thermal.uniforms.uDetailAmp.value = amp ?? 0.25;
        pair.nvg.map = tex[t];
      }
      this.pairs.set(k, pair);
    }
    for (const k of ['hesco', 'jersey', 'tyre', 'sandbag'] as FortKind[]) this.pairs.set(k, assets.fort.variants[k][0].parts[0].pair);
    const gabion = assets.fort.variants.hesco[0].parts;
    this.pairs.set('sandfill', (gabion[1] ?? gabion[0]).pair); // the modelled gabion is one piece, fill and all
    const skin = (p: { parts: { material: THREE.Material }[] } | null | undefined, base: DualMaterialPair, amp: number) => {
      for (const q of p?.parts ?? []) if (!this.pairs.has(q.material)) this.pairs.set(q.material, pairWithOriginal(base, q.material, amp));
    };
    skin(assets.twall, this.bases.concrete, 0.4);
    skin(assets.tetrapod, this.bases.concrete, 0.4);
    for (const h of assets.hedgehogs) skin(h, this.bases.steel, 0.4);
    // tent cloth carries the canvas picture, its poles and windows their own (as on the command tents, glbWorld)
    canvasDetail(this.bases.canvas);
    const cloth = (q: { material: THREE.Material }) => !/balki|virezka/i.test(q.material.name);
    for (const t of assets.tents) {
      if (/^fob_tents/.test(t.parts[0].material.name)) this.pairs.set(t.parts[0].material, fobModelPair(reg, 'tents', t));
      skin({ parts: t.parts.filter(cloth) }, this.bases.canvas, 0);
      skin(t, this.bases.steel, 0.3);
    }
    canvasDetail(this.pairs.get('canvas')!);
    skin(assets.truck, this.bases.vehicle, 0.35);
    // the patrol drone flies, so it stays a group of its own
    const d = new Draft(assets);
    patrolDrone(d);
    this.drone = new THREE.Group();
    this.meshOf(d.parts, this.drone);
    this.drone.scale.setScalar(1.5);
    this.drone.visible = false;
    this.group.add(this.drone);
  }

  /** materials, for the shader warm-up */
  get materials(): THREE.Material[] {
    return [...this.pairs.values()].flatMap((p) => [p.thermal, p.nvg]);
  }

  /** something stands on the field already (after that, building waits for the player to watch) */
  get built() {
    return this.shown.size > 0;
  }

  /** structures built since the last call */
  takeEvents(): FobEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** forget what stands here: the next update() puts everything up at once, with nothing rising */
  clear() {
    this.shown.clear();
  }

  update(state: FobState, dt: number, elapsed: number, puff?: (x: number, y: number, z: number) => void) {
    const grown: [StructId, number, number][] = [];
    let rebuild = !this.shown.size;
    for (const s of FOB_STRUCTURES) {
      const lv = Math.min(s.max, Math.max(s.base, state.levels[s.id] ?? 0));
      const was = this.shown.get(s.id) ?? -1;
      const site = Math.min(s.max - lv, state.building[s.id] ?? 0);
      if (lv === was && site === (this.shown.get(`site:${s.id}`) ?? 0)) continue;
      if (lv < was || lv === was) rebuild = true;
      else grown.push([s.id, was, lv]);
      this.shown.set(s.id, lv);
      this.shown.set(`site:${s.id}`, site);
    }
    if (rebuild || grown.length > MAX_AT_ONCE) this.rebuild();
    else grown.forEach(([id, from, to]) => this.raise(id, from, to));

    for (let i = this.rising.length - 1; i >= 0; i--) {
      const r = this.rising[i];
      r.t += dt;
      r.group.visible = r.t > 0;
      if (r.t <= 0) continue;
      const k = Math.min(1, r.t / RISE);
      const e = 1 - (1 - k) ** 3;
      r.group.position.y = -(r.h + 0.4) * (1 - e);
      r.dust -= dt;
      if (puff && r.dust <= 0 && k < 0.8) {
        r.dust = 0.07;
        const a = Math.random() * Math.PI * 2;
        puff(r.x + Math.cos(a) * 1.4, 0.25, r.z + Math.sin(a) * 1.4);
      }
      if (k === 1) {
        r.group.position.y = 0;
        this.meshes.push(...r.meshes);
        this.rising.splice(i, 1);
      }
    }
    this.droneOn = (this.shown.get('cmd:sk_uav') ?? 0) > 0;
    this.drone.visible = this.droneOn;
    if (this.droneOn) {
      // slow figure of eight over the wall, nose into the turn
      const t = elapsed * 0.22;
      const x = Math.sin(t) * 9;
      const z = 3.5 + Math.sin(t * 2) * 2.6;
      this.drone.position.set(x, 6.4 + Math.sin(elapsed * 0.9) * 0.25, z);
      this.drone.rotation.set(0.12, Math.atan2(-Math.cos(t) * 9, -Math.cos(t * 2) * 5.2), 0.1 * Math.sin(t * 2), 'YXZ');
    }
  }

  private meshOf(parts: readonly FobPart[], parent: THREE.Object3D): THREE.Mesh[] {
    const byMat = new Map<FobPart['mat'], FobPart[]>();
    for (const p of parts) (byMat.get(p.mat) ?? byMat.set(p.mat, []).get(p.mat)!).push(p);
    const out: THREE.Mesh[] = [];
    for (const [mat, l] of byMat) {
      const pair = this.pairs.get(mat);
      const g = pair && mergeParts(l);
      if (!g) continue;
      const m = new THREE.Mesh(g, pair.thermal);
      m.castShadow = m.receiveShadow = true;
      this.reg.bind(m, pair);
      parent.add(m);
      out.push(m);
    }
    return out;
  }

  private rebuild() {
    this.drop();
    const parts: FobPart[] = [];
    for (const s of FOB_STRUCTURES) {
      const lv = this.shown.get(s.id) ?? 0;
      const all = partsOf(s, this.assets);
      for (const p of all) if (p.lv <= lv) parts.push(p);
      const d = new Draft(this.assets);
      for (let i = 1; i <= (this.shown.get(`site:${s.id}`) ?? 0); i++) {
        const f = focusOf(all, s, lv + i);
        scaffold(d, f.x, f.z, s.r);
      }
      parts.push(...d.parts);
    }
    this.meshes = this.meshOf(parts, this.group);
  }

  private raise(id: StructId, from: number, to: number) {
    const s = FOB_STRUCTURE.get(id)!;
    const all = partsOf(s, this.assets);
    const parts = all.filter((p) => p.lv > from && p.lv <= to);
    if (!parts.length) return;
    const f = focusOf(all, s, to);
    const group = new THREE.Group();
    group.position.y = -f.h;
    group.visible = false;
    this.group.add(group);
    const queue = this.rising.reduce((t, r) => Math.max(t, SHOW_TIME - r.t), ARRIVE);
    this.rising.push({ group, meshes: this.meshOf(parts, group), t: -queue, h: f.h, x: f.x, z: f.z, dust: 0 });
    this.events.push({ id, level: to, ...f });
  }

  private drop() {
    for (const m of [...this.meshes, ...this.rising.flatMap((r) => r.meshes)]) {
      this.reg.unbind(m);
      m.geometry.dispose();
      m.removeFromParent();
    }
    for (const r of this.rising) r.group.removeFromParent();
    this.meshes = [];
    this.rising = [];
  }

  dispose() {
    this.drop();
    this.drone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      this.reg.unbind(m);
      m.geometry.dispose();
    });
    this.group.removeFromParent();
  }
}
