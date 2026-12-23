// Builds public/models/src/fobkit.glb: the heavy barriers the FOB upgrades put up on the battlefield
// (src/render/fob/fobStructures.ts), cut out of Gerhald's "Military Barriers Props Pack" (Sketchfab).
// The pack is one big diorama, so single pieces are found as connected parts, turned square, scaled to metres
// (the diorama is about 3.4x life size) and stood on y = 0. Base colour only, 1024 px WebP, meshopt geometry.
//
// Usage: node tools/build-fobkit.mjs <"01- Military.Barriers.Props.Pack" folder>
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error('usage: node tools/build-fobkit.mjs <Military Barriers Props Pack folder>');
  process.exit(1);
}
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public/models/src/fobkit.glb');

/** piece name, source mesh, its nth part by triangle count, finished height (m), base colour file */
const PIECES = [
  { name: 'twall', mesh: 'RoadBlock02_MI_TWall_0', nth: 0, height: 3.6, tex: '_TWall_BC_', square: true },
  { name: 'hedgehog', mesh: 'RoadBlock02_MI_AntiTank_0', nth: 0, height: 1.35, tex: '_AntiTank_BC_' },
  { name: 'hedgehog_b', mesh: 'RoadBlock02_MI_AntiTank_0', nth: 2, height: 1.35, tex: '_AntiTank_BC_' },
  { name: 'tetrapod', mesh: 'RoadBlock02_MI_Tetrapods_0', nth: 0, height: 1.7, tex: '_Tetra_BC_' },
];

const files = fs.readdirSync(dir);
const src = JSON.parse(fs.readFileSync(path.join(dir, files.find((f) => f.endsWith('.gltf'))), 'utf8'));
const buffers = src.buffers.map((b) => Buffer.from(b.uri.split(',')[1], 'base64'));
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = src.accessors[i];
  const v = src.bufferViews[a.bufferView];
  const n = SIZE[a.type];
  const bytes = a.componentType === 5123 ? 2 : 4;
  const stride = v.byteStride || n * bytes;
  const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const buf = buffers[v.buffer];
  const get = a.componentType === 5126 ? 'readFloatLE' : a.componentType === 5123 ? 'readUInt16LE' : 'readUInt32LE';
  const out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = buf[get](start + k * stride + c * bytes);
  return out;
}
/** triangle list of a primitive (the pack stores strips) */
function triangles(prim) {
  const I = read(prim.indices);
  if ((prim.mode ?? 4) === 4) return I;
  const out = [];
  for (let k = 0; k + 2 < I.length; k++) {
    const [a, b, c] = k % 2 ? [I[k + 1], I[k], I[k + 2]] : [I[k], I[k + 1], I[k + 2]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return out;
}
/** connected parts of a mesh, biggest first: arrays of triangle vertex indices */
function parts(P, I) {
  const ids = new Map();
  const vert = new Int32Array(P.length / 3);
  for (let i = 0; i < vert.length; i++) {
    const key = `${Math.round(P[i * 3])},${Math.round(P[i * 3 + 1])},${Math.round(P[i * 3 + 2])}`;
    if (!ids.has(key)) ids.set(key, ids.size);
    vert[i] = ids.get(key);
  }
  const up = Int32Array.from({ length: ids.size }, (_, i) => i);
  const root = (x) => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  for (let t = 0; t < I.length; t += 3) {
    const r = root(vert[I[t]]);
    up[root(vert[I[t + 1]])] = r;
    up[root(vert[I[t + 2]])] = r;
  }
  const by = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const r = root(vert[I[t]]);
    (by.get(r) ?? by.set(r, []).get(r)).push(I[t], I[t + 1], I[t + 2]);
  }
  return [...by.values()].sort((a, b) => b.length - a.length);
}

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('fobkit');
const mats = new Map();
for (const p of PIECES) {
  const prim = src.meshes.find((m) => m.name === p.mesh).primitives[0];
  const P = read(prim.attributes.POSITION);
  const N = read(prim.attributes.NORMAL);
  const U = read(prim.attributes.TEXCOORD_0);
  const tris = parts(P, triangles(prim))[p.nth];
  // stand the piece square: the yaw with the smallest footprint, panel across x and foot along z
  let yaw = 0;
  if (p.square) {
    let best = Infinity;
    for (let d = 0; d < 180; d += 0.5) {
      const c = Math.cos((d * Math.PI) / 180);
      const s = Math.sin((d * Math.PI) / 180);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const i of tris) {
        const x = P[i * 3] * c + P[i * 3 + 2] * s;
        const z = -P[i * 3] * s + P[i * 3 + 2] * c;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      const area = (x1 - x0) * (z1 - z0);
      if (area < best - 1e-6) (best = area), (yaw = (d * Math.PI) / 180);
    }
  }
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pos = new Float32Array(tris.length * 3);
  const nor = new Float32Array(tris.length * 3);
  const uv = new Float32Array(tris.length * 2);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  tris.forEach((i, k) => {
    const q = [P[i * 3] * c + P[i * 3 + 2] * s, P[i * 3 + 1], -P[i * 3] * s + P[i * 3 + 2] * c];
    q.forEach((v, a) => ((lo[a] = Math.min(lo[a], v)), (hi[a] = Math.max(hi[a], v))));
    pos.set(q, k * 3);
    nor.set([N[i * 3] * c + N[i * 3 + 2] * s, N[i * 3 + 1], -N[i * 3] * s + N[i * 3 + 2] * c], k * 3);
    uv.set([U[i * 2], U[i * 2 + 1]], k * 2);
  });
  const k = p.height / (hi[1] - lo[1]);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (pos[i] - (lo[0] + hi[0]) / 2) * k;
    pos[i + 1] = (pos[i + 1] - lo[1]) * k;
    pos[i + 2] = (pos[i + 2] - (lo[2] + hi[2]) / 2) * k;
  }
  if (!mats.has(p.tex)) {
    const img = await sharp(path.join(dir, files.find((f) => f.includes(p.tex)))).resize(1024, 1024).webp({ quality: 86 }).toBuffer();
    const tex = doc.createTexture(p.tex.replaceAll('_', '')).setImage(img).setMimeType('image/webp');
    mats.set(p.tex, doc.createMaterial(p.tex.replaceAll('_', '')).setBaseColorTexture(tex).setRoughnessFactor(0.92).setMetallicFactor(0));
  }
  const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buffer);
  const out = doc.createPrimitive().setAttribute('POSITION', acc(pos, 'VEC3')).setAttribute('NORMAL', acc(nor, 'VEC3')).setAttribute('TEXCOORD_0', acc(uv, 'VEC2')).setMaterial(mats.get(p.tex));
  scene.addChild(doc.createNode(p.name).setMesh(doc.createMesh(p.name).addPrimitive(out)));
  console.log(p.name, tris.length / 3, 'triangles', hi.map((h, a) => ((h - lo[a]) * k).toFixed(2)).join(' x '), 'm');
}
await MeshoptEncoder.ready;
await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(OUT, doc);
console.log(OUT, Math.round(fs.statSync(OUT).size / 1024), 'KB');
