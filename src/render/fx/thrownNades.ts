import * as THREE from 'three';
import type { GrenadeType, ThrownNade } from '../../game/engine';
import { THROW_GRAB, THROW_RELEASE } from '../../game/throwTiming';
import type { DualMaterialPair, MaterialRegistry } from '../thermalShaders';

// ============================================================================
// THROWN GRENADES: the grenade itself, from the vest to the bang.
// In the hand it follows the thrower's palm (whatever the animation does); from the frame the hand opens it
// flies a real ballistic arc from there, sheds its safety lever, hits the road, bounces once and rolls to the
// spot where the engine sets it off (timer 0).
// ============================================================================

/** drawn larger than life: a 6 cm grenade is one pixel from the drone */
const SCALE = 1.6;
const REST_Y = 0.05 * SCALE;
/** lands this far short of the target and rolls the rest (m) */
const ROLL = 0.9;
const G = 9.81;
const LEVER_LIFE = 0.7;

interface Flying {
  mesh: THREE.Group;
  lever: THREE.Mesh | null;
  leverV: THREE.Vector3;
  leverAge: number;
  from: THREE.Vector3;
  released: boolean;
  spin: THREE.Vector3;
}

export class ThrownNades {
  private live = new Map<number, Flying>();
  private body: DualMaterialPair;
  private metal: DualMaterialPair;
  private glass: DualMaterialPair;
  private geo = {
    frag: new THREE.SphereGeometry(0.034, 12, 9),
    can: new THREE.CylinderGeometry(0.024, 0.024, 0.115, 10),
    cap: new THREE.CylinderGeometry(0.011, 0.014, 0.03, 8),
    lever: new THREE.BoxGeometry(0.012, 0.075, 0.005),
    bottle: new THREE.CylinderGeometry(0.036, 0.036, 0.15, 10),
    neck: new THREE.CylinderGeometry(0.013, 0.02, 0.09, 8),
  };

  constructor(private scene: THREE.Scene, private reg: MaterialRegistry) {
    // carried on the body: warmer than the street, cooler than a face
    this.body = reg.createDualMaterial({ temp: 0.72, nvgColor: 0x4c5538, roughness: 0.7 });
    this.metal = reg.createDualMaterial({ temp: 0.6, nvgColor: 0x8a8c86, roughness: 0.4, metalness: 0.7 });
    this.glass = reg.createDualMaterial({ temp: 0.66, nvgColor: 0x5a4326, roughness: 0.25 });
  }

  private part(parent: THREE.Object3D, geo: THREE.BufferGeometry, pair: DualMaterialPair) {
    const m = new THREE.Mesh(geo, pair.thermal);
    m.castShadow = true;
    this.reg.bind(m, pair);
    parent.add(m);
    return m;
  }

  private build(type: GrenadeType): Flying {
    const mesh = new THREE.Group();
    mesh.scale.setScalar(SCALE);
    let lever: THREE.Mesh | null = null;
    if (type === 'molotov') {
      this.part(mesh, this.geo.bottle, this.glass);
      this.part(mesh, this.geo.neck, this.glass).position.y = 0.115;
    } else {
      const frag = type === 'frag';
      const top = frag ? 0.042 : 0.068;
      const b = this.part(mesh, frag ? this.geo.frag : this.geo.can, this.body);
      if (frag) b.scale.y = 1.1;
      this.part(mesh, this.geo.cap, this.metal).position.y = top;
      lever = this.part(mesh, this.geo.lever, this.metal);
      lever.position.set(frag ? 0.036 : 0.028, top - 0.028, 0);
    }
    this.scene.add(mesh);
    const r = () => Math.random() * 2 - 1;
    return { mesh, lever, leverV: new THREE.Vector3(r() * 0.8, 2.2, r() * 0.8), leverAge: 0, from: new THREE.Vector3(), released: false, spin: new THREE.Vector3(9 + r() * 3, r() * 3, r() * 4) };
  }

  private remove(f: Flying) {
    for (const root of [f.mesh, f.lever]) {
      root?.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) this.reg.unbind(o as THREE.Mesh);
      });
      root?.removeFromParent();
    }
  }

  /** the mouth of a bottle in the hand or in the air, where the rag burns (null: not out yet) */
  bottleMouth(id: number, out: THREE.Vector3): THREE.Vector3 | null {
    const f = this.live.get(id);
    return f?.mesh.visible ? out.set(0, 0.16 * SCALE, 0).applyQuaternion(f.mesh.quaternion).add(f.mesh.position) : null;
  }

  /** `lead`: game time since the last simulation step. `palm` writes the world position of the thrower's right palm; false when he has no animated body */
  sync(nades: readonly ThrownNade[], dt: number, lead: number, palm: (n: ThrownNade, out: THREE.Vector3) => boolean) {
    for (const [id, f] of this.live) {
      if (nades.some((n) => n.id === id)) continue;
      this.remove(f);
      this.live.delete(id);
    }
    for (const n of nades) {
      let f = this.live.get(n.id);
      if (!f) this.live.set(n.id, (f = this.build(n.type)));
      const p = f.mesh.position;
      if (!f.released) {
        if (!palm(n, f.from)) f.from.set(n.sx, 1.7, n.sz);
        p.copy(f.from);
      }
      if (n.hold > 0) {
        f.mesh.visible = THROW_RELEASE - n.hold >= THROW_GRAB;
        continue;
      }
      f.mesh.visible = true;
      if (!f.released) {
        f.released = true;
        if (f.lever) this.scene.attach(f.lever);
      }
      this.fly(n, f, p, dt, lead);
      this.dropLever(f, dt);
    }
  }

  private fly(n: ThrownNade, f: Flying, p: THREE.Vector3, dt: number, lead: number) {
    const t = Math.min(n.fuse, n.fuse - n.timer + lead);
    const dx = n.x - f.from.x;
    const dz = n.z - f.from.z;
    const d = Math.hypot(dx, dz) || 1;
    const rolls = n.fuse > n.flight + 0.01;
    const roll = rolls ? Math.min(ROLL, d * 0.4) : 0;
    const land = (d - roll) / d;
    if (t < n.flight) {
      const T = n.flight;
      const u = (t / T) * land;
      const vy = (REST_Y - f.from.y) / T + (G * T) / 2;
      p.set(f.from.x + dx * u, f.from.y + vy * t - (G * t * t) / 2, f.from.z + dz * u);
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      return;
    }
    // on the road: one low bounce, then it rolls out and stops
    const u = Math.min(1, (t - n.flight) / Math.max(0.01, n.fuse - n.flight));
    const k = land + (1 - land) * (1 - (1 - u) * (1 - u));
    const hop = u < 0.6 ? 0.22 * 4 * (u / 0.6) * (1 - u / 0.6) : 0;
    p.set(f.from.x + dx * k, REST_Y + hop, f.from.z + dz * k);
    f.mesh.rotation.x += f.spin.x * (1 - u) * 1.4 * dt;
  }

  /** the safety lever springs off as the hand opens and drops at the thrower's feet */
  private dropLever(f: Flying, dt: number) {
    if (!f.lever) return;
    f.leverAge += dt;
    f.leverV.y -= G * dt;
    f.lever.position.addScaledVector(f.leverV, dt);
    f.lever.rotation.x += 14 * dt;
    f.lever.rotation.z += 9 * dt;
    if (f.leverAge > LEVER_LIFE || f.lever.position.y < 0.01) {
      this.reg.unbind(f.lever);
      f.lever.removeFromParent();
      f.lever = null;
    }
  }
}
