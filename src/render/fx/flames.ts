import * as THREE from 'three';
import { windField } from './windField';

/**
 * Round 26 (Tawan): open flames for molotov pools, napalm strips and burning infected.
 * A fixed pool of additive sprites (allocated once, never added/removed at runtime). Each tongue of
 * flame is born yellow-white at the base, cools through orange to a dull red as it rises and
 * shrinks away: the blackbody ramp of a real hydrocarbon fire. On FLIR it is simply white-hot.
 */
const POOL = 220;

interface Tongue {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

// blackbody-ish ramp, t = 0 hottest .. 1 coolest
const RAMP = [
  new THREE.Color(1.0, 0.93, 0.72),
  new THREE.Color(1.0, 0.72, 0.28),
  new THREE.Color(1.0, 0.42, 0.08),
  new THREE.Color(0.75, 0.16, 0.02),
  new THREE.Color(0.3, 0.05, 0.0),
];
const tmp = new THREE.Color();
const air = new THREE.Vector3();
function ramp(t: number, out: THREE.Color) {
  const x = Math.min(0.999, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.floor(x);
  return out.copy(RAMP[i]).lerp(RAMP[i + 1], x - i);
}

export class FlameSystem {
  private pool: Tongue[] = [];
  private next = 0;
  private tex: THREE.Texture;

  constructor(scene: THREE.Scene) {
    // a soft teardrop: bright rounded base, ragged tapering tip
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 92, 2, 32, 80, 52);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(32, 4);
    g.bezierCurveTo(48, 40, 62, 70, 58, 98);
    g.bezierCurveTo(54, 122, 10, 122, 6, 98);
    g.bezierCurveTo(2, 70, 16, 40, 32, 4);
    g.fill();
    this.tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < POOL; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.tex,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.center.set(0.5, 0.15); // anchored near the base so tongues stand on the ground
      sprite.visible = false;
      sprite.renderOrder = 7;
      sprite.frustumCulled = false;
      scene.add(sprite);
      this.pool.push({ sprite, mat, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 });
    }
  }

  emit(x: number, y: number, z: number, size: number, life = 0.55 + Math.random() * 0.35) {
    const t = this.pool[this.next];
    this.next = (this.next + 1) % POOL;
    t.sprite.position.set(x, y, z);
    t.life = t.max = life;
    t.vx = (Math.random() - 0.5) * 0.5;
    t.vy = 1.4 + Math.random() * 1.4;
    t.vz = (Math.random() - 0.5) * 0.5;
    t.size = size * (0.75 + Math.random() * 0.5);
    t.sprite.visible = true;
  }

  /** mode: 'color' (CCTV / day), 'nvg' (intensifier: still drawn in colour, the post makes it mono), 'thermal' */
  update(dt: number, mode: 'color' | 'nvg' | 'thermal') {
    for (const t of this.pool) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.sprite.visible = false;
        t.mat.opacity = 0;
        continue;
      }
      const u = 1 - t.life / t.max; // 0 born .. 1 gone
      t.vy += 1.2 * dt; // hot gas accelerates upward
      // a flame is light: it goes with the air almost at once
      const at = t.sprite.position;
      windField.sample(at.x, at.y, at.z, air);
      const k = Math.min(1, 4 * dt);
      t.vx += (air.x - t.vx) * k;
      t.vz += (air.z - t.vz) * k;
      t.vy += air.y * k * 0.6;
      t.sprite.position.x += t.vx * dt;
      t.sprite.position.y += t.vy * dt;
      t.sprite.position.z += t.vz * dt;
      // grows fast, then necks off and licks away
      const grow = Math.min(1, u * 5) * (1 - u * 0.65);
      const w = t.size * (0.55 + 0.25 * Math.sin(u * 9 + t.size * 7)) * grow;
      t.sprite.scale.set(w, t.size * 1.6 * grow, 1);
      if (mode === 'thermal') t.mat.color.setScalar(0.95 * (1 - u * 0.6));
      else t.mat.color.copy(ramp(u * 1.15, tmp));
      t.mat.opacity = (mode === 'thermal' ? 0.6 : 1.0) * (1 - u) ** 0.6;
    }
  }
}
