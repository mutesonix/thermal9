// Convert a GLB that uses KHR_materials_pbrSpecularGlossiness (dropped by modern three.js)
// into plain metal/rough so diffuse textures + leaf alpha cutouts load correctly.
// Usage: bun tools/specgloss-to-metalrough.mjs in.glb out.glb
import fs from 'fs';

const [inPath, outPath] = process.argv.slice(2);
const buf = fs.readFileSync(inPath);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
const rest = buf.slice(20 + jsonLen); // BIN chunk header + data, untouched

let converted = 0;
for (const m of json.materials || []) {
  const sg = m.extensions?.KHR_materials_pbrSpecularGlossiness;
  if (!sg) continue;
  const pbr = (m.pbrMetallicRoughness ??= {});
  if (sg.diffuseTexture) pbr.baseColorTexture = sg.diffuseTexture;
  if (sg.diffuseFactor) pbr.baseColorFactor = sg.diffuseFactor;
  pbr.metallicFactor = 0;
  pbr.roughnessFactor = Math.min(1, Math.max(0.35, 1 - (sg.glossinessFactor ?? 0.2)));
  delete pbr.metallicRoughnessTexture;
  delete m.extensions.KHR_materials_pbrSpecularGlossiness;
  if (!Object.keys(m.extensions).length) delete m.extensions;
  // Foliage cards ship as BLEND; cutout renders far better from a drone and sorts correctly
  if (m.alphaMode === 'BLEND' && sg.diffuseTexture) {
    m.alphaMode = 'MASK';
    m.alphaCutoff = 0.45;
  }
  converted++;
}
const strip = (arr) => arr?.filter((e) => e !== 'KHR_materials_pbrSpecularGlossiness');
json.extensionsUsed = strip(json.extensionsUsed);
json.extensionsRequired = strip(json.extensionsRequired);
if (!json.extensionsUsed?.length) delete json.extensionsUsed;
if (!json.extensionsRequired?.length) delete json.extensionsRequired;

let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
const pad = (4 - (jsonBuf.length % 4)) % 4;
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad, 0x20)]);
const header = Buffer.alloc(20);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + jsonBuf.length + rest.length, 8);
header.writeUInt32LE(jsonBuf.length, 12);
header.writeUInt32LE(0x4e4f534a, 16);
fs.writeFileSync(outPath, Buffer.concat([header, jsonBuf, rest]));
console.log(`converted ${converted} materials -> ${outPath}`);
