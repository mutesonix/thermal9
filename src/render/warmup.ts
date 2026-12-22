import * as THREE from 'three';

/**
 * Helpers for DroneRenderer.warmUp(): get every shader, texture and mesh onto the GPU behind the loading
 * screen. three.js links a program and uploads a texture the first time something is actually drawn, which
 * is what used to freeze the picture on the first explosion, boss or mission start.
 */

/** Let the loading screen paint between two heavy steps (a hidden tab gets no animation frames: don't hang there) */
export const nextPaint = () =>
  new Promise<void>((resolve) => {
    const t = window.setTimeout(resolve, 120);
    requestAnimationFrame(() =>
      window.setTimeout(() => {
        window.clearTimeout(t);
        resolve();
      }, 0)
    );
  });

/** Resolves when the GPU has really finished: draws return at once and queue up, so without this the queue would spill into the game */
export function gpuIdle(renderer: THREE.WebGLRenderer, limit = 60_000): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  if (!sync) return Promise.resolve();
  const t0 = performance.now();
  return new Promise((resolve) => {
    const poll = () => {
      if (gl.isContextLost() || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - t0 > limit) {
        gl.deleteSync(sync);
        resolve();
      } else window.setTimeout(poll, 8);
    };
    poll();
  });
}

/**
 * Run `fn` with every mesh / sprite / line in the scene visible and unculled. Lights keep their real on/off
 * state: the number of lit lights is part of each shader's key, so changing it would warm the wrong shaders.
 * With `only`, meshes outside those top-level objects are left out (they were warmed before).
 */
export async function withEverythingVisible(scene: THREE.Scene, fn: () => void | Promise<void>, only?: readonly THREE.Object3D[]) {
  const lit = new Set<THREE.Object3D>();
  scene.traverseVisible((o) => {
    if ((o as THREE.Light).isLight) lit.add(o);
  });
  const saved: [THREE.Object3D, boolean, boolean][] = [];
  scene.traverse((o) => {
    saved.push([o, o.visible, o.frustumCulled]);
    o.visible = (o as THREE.Light).isLight ? lit.has(o) : true;
    o.frustumCulled = false;
  });
  if (only) {
    const holdsLight = new Set<THREE.Object3D>();
    for (const l of lit) l.traverseAncestors((a) => holdsLight.add(a));
    for (const o of scene.children) if (!only.includes(o) && !lit.has(o) && !holdsLight.has(o)) o.visible = false;
  }
  try {
    await fn();
  } finally {
    for (const [o, visible, culled] of saved) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
  }
}

/** Every material held by `owner` or by the effect systems it owns (one level down) */
export function collectMaterials(owner: object): THREE.Material[] {
  const found = new Set<THREE.Material>();
  const scan = (o: object, depth: number) => {
    for (const v of Object.values(o) as unknown[]) {
      if (!v || typeof v !== 'object') continue;
      if ((v as THREE.Material).isMaterial) found.add(v as THREE.Material);
      // not the scene graph, nor post-processing passes (their full-screen shaders never go on a mesh)
      else if (depth > 0 && !(v as THREE.Object3D).isObject3D && !('renderToScreen' in v) && !(v instanceof Node)) scan(v, depth - 1);
    }
  };
  scan(owner, 1);
  return [...found];
}

/** One tiny object per material, of the kind that material is drawn on in the game */
export function materialSwatches(mats: THREE.Material[]): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const box = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  const line = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.1, 0)]);
  for (const m of mats) {
    // instanced effect shaders already sit in the scene on their own geometry; on a plain box they would not compile
    if ((m as THREE.ShaderMaterial).isShaderMaterial && /\battribute\b|instanceMatrix/.test((m as THREE.ShaderMaterial).vertexShader)) continue;
    if ((m as THREE.SpriteMaterial).isSpriteMaterial) group.add(new THREE.Sprite(m as THREE.SpriteMaterial));
    else if ((m as THREE.LineBasicMaterial).isLineBasicMaterial) group.add(new THREE.LineSegments(line, m));
    else group.add(new THREE.Mesh(box, m));
  }
  return {
    group,
    dispose() {
      group.removeFromParent();
      box.dispose();
      line.dispose();
    },
  };
}

/**
 * Keep every program linked so far for the life of the page. three.js deletes a program when the last
 * material using it is disposed (a side-op map, a decal), and the next one would have to link it again.
 */
const pinned = new WeakSet<object>();
export function pinPrograms(renderer: THREE.WebGLRenderer) {
  for (const p of renderer.info.programs ?? []) {
    if (pinned.has(p)) continue;
    pinned.add(p);
    p.usedTimes++;
  }
}

/** Resolves once no three.js loader has been busy for `quiet` ms (or after `limit` ms) */
export function loadersIdle(quiet = 400, limit = 60_000): Promise<void> {
  const m = THREE.DefaultLoadingManager;
  const { itemStart, itemEnd } = m;
  let busy = 0;
  let last = performance.now();
  m.itemStart = (url) => {
    busy++;
    itemStart.call(m, url);
  };
  m.itemEnd = (url) => {
    busy = Math.max(0, busy - 1);
    last = performance.now();
    itemEnd.call(m, url);
  };
  const t0 = performance.now();
  return new Promise((resolve) => {
    const poll = () => {
      const now = performance.now();
      if ((busy > 0 || now - last < quiet) && now - t0 < limit) return void window.setTimeout(poll, 60);
      m.itemStart = itemStart;
      m.itemEnd = itemEnd;
      resolve();
    };
    poll();
  });
}
