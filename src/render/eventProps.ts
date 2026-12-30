import * as THREE from 'three';
import { EVENT_RULES, type EventState } from '../game/events';
import type { MaterialRegistry } from './thermalShaders';
import { buildCivilianRig } from './procedural/arenaMesh';
import { districtPiece } from './procedural/districtKit';
import { DressingBuilder } from './procedural/streetDressing';

/** the sign over a shopfront or a police box, painted once */
function signTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.font = '600 64px "MiSans Thai", "Noto Sans Thai", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 52);
  return new THREE.CanvasTexture(c);
}

type Rig = ReturnType<typeof buildCivilianRig>;

/**
 * What a mid-mission event is about, standing beside the way: the shop somebody is knocking in, the locked ambulance,
 * the police box, Dr. Pim's relay, and whoever walks along with the team afterwards. The wounded soldier himself is
 * drawn with the squad (engine.renderOperators).
 */
export class EventProps {
  private readonly B: DressingBuilder;
  private person: Rig | null = null;
  /** lamps that blink: on the ambulance once its alarm goes, on the relay all the time */
  private readonly lamps: THREE.Mesh[] = [];
  private shutter: THREE.Mesh | null = null;
  private readonly textures: THREE.Texture[] = [];
  private t = 0;

  constructor(readonly ev: EventState, reg: MaterialRegistry, private readonly scene: THREE.Scene) {
    const B = (this.B = new DressingBuilder(reg, `Event:${ev.id}`));
    B.group.position.set(ev.x, 0, ev.z);
    B.group.rotation.y = ev.yaw;
    scene.add(B.group);
    const BOX = new THREE.BoxGeometry(1, 1, 1);
    const wall = B.pair('wall', { temp: 0.3, nvgColor: 0x6a6d66, noiseScale: 0.7, noiseAmp: 0.05 });
    const dark = B.pair('dark', { temp: 0.16, nvgColor: 0x202428, roughness: 0.5, metalness: 0.4 });
    const inside = B.pair('inside', { temp: 0.42, nvgColor: 0x8a8a78, nvgEmissive: 0xffe0a0, nvgEmissiveIntensity: 0.25 });
    const glass = B.pair('glass', { temp: 0.36, nvgColor: 0xa8c0c8, transparent: true, opacity: 0.14, roughness: 0.15 });
    const box = (pair: typeof wall, list: number[][], shadows = true) => B.instances(BOX, pair, list, shadows);
    const sign = (text: string, y: number, z: number, w: number) => {
      const tex = signTexture(text);
      this.textures.push(tex);
      // leaning back, or the drone reads nothing but its top edge
      const lean = -0.75;
      box(dark, [[0, y, z, 0, w, w * 0.19, 0.08, lean]]);
      const m = B.mesh(new THREE.PlaneGeometry(w * 0.96, w * 0.18), B.pair('sign', { temp: 0.95, nvgColor: 0xffffff, nvgEmissive: 0xfff2d0, nvgEmissiveIntensity: 1, alphaMap: tex, polygonOffset: true, solar: 0, noiseAmp: 0 }));
      m.position.set(0, y - Math.sin(lean) * 0.055, z + Math.cos(lean) * 0.055);
      m.rotation.x = lean;
    };
    const lamp = (x: number, y: number, z: number, r: number) => {
      const m = B.mesh(new THREE.SphereGeometry(r, 10, 8), B.pair('lamp', { temp: 1, nvgColor: 0xff5038, nvgEmissive: 0xff3018, nvgEmissiveIntensity: 5, noiseAmp: 0 }));
      m.position.set(x, y, z);
      m.visible = false;
      this.lamps.push(m);
    };

    if (ev.id === 'knock') {
      // a shop with its light still on and half its roof gone (the drone has to see who is in there): glass front, the steel shutter jammed most of the way down beside it
      box(inside, [[0, 1.35, -0.7, 0, 3.4, 2.7, 0.08], [0, 0.04, 0, 0, 3.3, 0.08, 1.4]]);
      box(wall, [[-1.65, 1.35, 0, 0, 0.12, 2.7, 1.5], [1.65, 1.35, 0, 0, 0.12, 2.7, 1.5], [0, 2.75, -0.5, 0, 3.6, 0.14, 0.55], [-1.65, 2.75, 0.25, 0, 0.12, 0.14, 1], [1.65, 2.75, 0.25, 0, 0.12, 0.14, 1], [0, 0.2, 0.7, 0, 3.4, 0.4, 0.1]]);
      box(dark, [[-0.35, 1.45, 0.72, 0, 0.07, 2.5, 0.07], [0.65, 2.52, 0.72, 0, 2, 0.26, 0.1]]);
      const pane = B.mesh(new THREE.BoxGeometry(1.25, 2, 0.03), glass);
      pane.position.set(-0.98, 1.4, 0.7);
      this.shutter = B.mesh(new THREE.BoxGeometry(1.95, 2.1, 0.05), dark);
      this.shutter.position.set(0.65, 1.35, 0.72);
      box(wall, Array.from({ length: 10 }, (_, i) => [0.65, 0.45 + i * 0.2, 0.76, 0, 1.9, 0.03, 0.03]), false);
      box(inside, [[1.1, 0.5, -0.35, 0, 0.9, 1, 0.45]]);
      sign('มินิมาร์ท', 3.05, -0.45, 2.8);
      this.person = this.civ(reg);
    } else if (ev.id === 'ambulance') {
      const piece = districtPiece('toyota_hiace_ambulance.glb');
      if (piece) B.pieces([{ piece, x: 0, z: 0, yaw: Math.PI / 2, temp: 0.3, nvg: 0x8a8e90, scale: Math.min(1, 5.3 / piece.size.z) }]);
      else box(wall, [[0, 1.2, 0, 0, 5.2, 2.0, 1.9]]);
      // four beacons on the roof, set on the model itself (its box is wider and higher than its body)
      const k = piece ? Math.min(1, 5.3 / piece.size.z) : 1;
      const roof = (along: number, across: number) => {
        let y = 0;
        for (const q of piece?.parts ?? []) {
          const v = q.geometry.getAttribute('position');
          for (let i = 0; i < v.count; i++) if (Math.abs(v.getZ(i) * k - along) < 0.5 && Math.abs(v.getX(i) * k - across) < 0.35) y = Math.max(y, v.getY(i) * k);
        }
        return y || 2.2;
      };
      for (const x of [0.9, -0.9]) for (const z of [0.45, -0.45]) lamp(x, roof(x, -z) + 0.04, z, 0.13);
    } else if (ev.id === 'armoury') {
      // ป้อมตำรวจ: a box on the corner with windows all round and a gun cabinet at the back
      box(wall, [[0, 0.5, 0, 0, 2.5, 1, 2.1], [0, 2.55, 0, 0, 2.9, 0.14, 2.5]]);
      box(dark, [-1.2, 1.2].flatMap((x) => [-1, 1].map((z) => [x, 1.75, z, 0, 0.1, 1.5, 0.1])));
      box(inside, [[0, 1.5, -0.95, 0, 2.3, 1, 0.06]]);
      box(dark, [[0.55, 1.45, -0.7, 0, 0.9, 0.95, 0.35], [0.1, 1.05, 1.0, 0, 2.4, 0.08, 0.35]]);
      for (const [x, z, w, yaw] of [[0, 1.02, 2.3, 0], [-1.22, 0, 2, Math.PI / 2], [1.22, 0, 2, Math.PI / 2]]) {
        const pane = B.mesh(new THREE.BoxGeometry(w, 1.4, 0.03), glass);
        pane.position.set(x, 1.75, z);
        pane.rotation.y = yaw;
      }
      sign('ป้อมตำรวจ', 2.9, 0.5, 2.7);
      lamp(0, 2.75, -0.9, 0.12);
    } else if (ev.id === 'radio') {
      const legs = new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6);
      B.instances(legs, dark, [0, 1, 2].map((i) => [Math.sin(i * 2.1) * 0.24, 0.5, Math.cos(i * 2.1) * 0.24, i * 2.1, 1, 1, 1, -0.42]), true);
      box(wall, [[0, 1.12, 0, 0, 0.62, 0.42, 0.34]]);
      box(dark, [[0, 1.12, 0.18, 0, 0.5, 0.3, 0.03], [0.55, 0.22, 0.1, 0.3, 0.5, 0.44, 0.34]]);
      B.instances(new THREE.CylinderGeometry(0.014, 0.022, 2.6, 6), dark, [[0.24, 2.6, -0.1, 0, 1, 1, 1], [-0.24, 2.1, -0.1, 0, 1, 0.6, 1, 0, 0.2]], true);
      lamp(0.24, 3.95, -0.1, 0.13);
      B.group.scale.setScalar(1.45);
      lamp(-0.18, 1.2, 0.21, 0.035);
    } else if (ev.id === 'stray') {
      // his pack and what is left of his cover
      const piece = districtPiece('sandbags') ?? null;
      if (piece) B.pieces([{ piece, x: 0.9, z: 0.1, yaw: 0.3, temp: 0.26 }]);
      box(dark, [[-0.75, 0.2, 0.1, 0.5, 0.42, 0.4, 0.3], [0.8, 0.14, 0.25, -0.2, 0.9, 0.28, 0.4], [0.75, 0.4, 0.22, 0.1, 0.8, 0.24, 0.36]]);
    } else if (ev.id === 'bitten') this.person = this.civ(reg);
  }

  private civ(reg: MaterialRegistry) {
    const rig = buildCivilianRig(reg);
    this.scene.add(rig.root);
    return rig;
  }

  update(ev: EventState, dt: number) {
    this.t += dt;
    const blink = this.t % 1 < 0.5;
    const alarm = ev.id === 'ambulance' && ev.stage === 'done';
    this.lamps.forEach((m, i) => (m.visible = ev.id === 'radio' ? (ev.stage === 'passed' || ev.stage === 'done' ? false : blink) : alarm && (i % 2 === 0) === this.t % 0.5 < 0.25));
    if (this.shutter && ev.id === 'knock') {
      // it gives bit by bit while they work on it
      const up = ev.stage === 'hold' ? 0.25 + 0.55 * (1 - ev.left / Math.max(1, ev.total)) : ev.stage === 'done' ? 1 : 0.12;
      this.shutter.scale.y = 1 - up * 0.85;
      this.shutter.position.y = 2.4 - 1.05 * this.shutter.scale.y;
    }
    const p = this.person;
    if (!p) return;
    const f = ev.follow;
    if (f) {
      p.root.visible = !f.gone;
      p.root.position.set(f.x, 0, f.z);
      p.root.rotation.y = f.yaw;
      const walk = Math.min(1, f.speed / 1.2);
      const ph = f.stride;
      const sway = ev.id === 'bitten' && ev.left > 0 && ev.left < EVENT_RULES.BITTEN_SWAY && ev.luck >= EVENT_RULES.BITTEN_HOLDS ? 1 : 0;
      p.lLeg.rotation.x = Math.sin(ph) * 0.55 * walk;
      p.rLeg.rotation.x = -Math.sin(ph) * (ev.id === 'bitten' ? 0.3 : 0.55) * walk;
      p.body.rotation.set(0.22 + sway * 0.25, 0, sway * Math.sin(this.t * 5) * 0.22);
      // the bitten one holds his arm, the other keeps his head down
      p.lArm.rotation.set(-1.1, 0, ev.id === 'bitten' ? 0.75 : 0.35);
      p.rArm.rotation.set(ev.id === 'bitten' ? -0.5 : -1.1, 0, ev.id === 'bitten' ? -0.15 : -0.35);
      return;
    }
    const at = (x: number, z: number) => p.root.position.set(ev.x + Math.cos(ev.yaw) * x + Math.sin(ev.yaw) * z, 0.06, ev.z - Math.sin(ev.yaw) * x + Math.cos(ev.yaw) * z);
    p.root.rotation.y = ev.yaw;
    if (ev.id === 'knock') {
      // both hands on the glass, one of them knocking until they have gone by
      at(-0.98, 0.36);
      const k = ev.stage === 'passed' ? 0 : Math.max(0, Math.sin(this.t * 11)) * (this.t % 2.4 < 1.3 ? 1 : 0);
      p.body.rotation.set(0.1, 0, 0);
      p.lArm.rotation.set(ev.stage === 'passed' ? -0.2 : -2.1, 0, 0.1);
      p.rArm.rotation.set(ev.stage === 'passed' ? -0.2 : -2.2 + k * 0.4, 0, -0.1);
    } else {
      // waiting by the wall, bent over the arm he was bitten in
      at(0, 0.1);
      p.body.rotation.set(0.3 + Math.sin(this.t * 1.6) * 0.04, 0, 0.06);
      p.lArm.rotation.set(-1.0, 0, 0.75);
      p.rArm.rotation.set(-0.5, 0, -0.15);
    }
  }

  dispose() {
    this.person?.dispose();
    this.B.dispose();
    for (const t of this.textures) t.dispose();
  }
}
