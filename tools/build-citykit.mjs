// Builds the two kit files used by the procedural city maps (src/render/procedural/cityKit.ts):
//   public/models/src/citykit.glb    <- Quaternius "Downtown City MegaKit" (CC0), modular facades / streets / props
//   public/models/src/roadblocks.glb <- "Cones & Barriers" pack: cones, jersey + type 2/3 barriers, bollards
// Every source piece becomes one top-level node named after its file, sitting at the piece's own origin
// (cityKit.ts places pieces by those names). Textures -> WebP at full 2048 resolution (quality 92), meshopt geometry.
//
// Usage: node tools/build-citykit.mjs <MegaKit "glTF (Godot)" folder> <"Cones & Barriers" folder>
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, textureCompress, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [megaDir, conesDir] = process.argv.slice(2);
if (!megaDir || !conesDir) {
  console.error('usage: node tools/build-citykit.mjs <MegaKit glTF folder> <Cones & Barriers folder>');
  process.exit(1);
}
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public/models/src');

const CITY_PIECES = [
  // brick style
  'Brick_BottomTrim', 'Brick_Plain_3', 'Brick_Window_Trim_Single', 'Brick_Window_Square_Single', 'Brick_Window_Trim',
  'Brick_Inset_Window', 'Brick_Window_CurvedDouble', 'Brick_RedWhite_DoubleWindow', 'Brick_TopTrim',
  'Brick_CornerColumn_Bottom', 'Brick_CornerColumn_Center', 'Brick_CornerColumn_Top', 'Brick_CornerColumn_CapShort',
  'Cornice_Brick_Center', 'DoorFrame_Wooden',
  // metal / glass style
  'Metal_FirstFloor_Window', 'Metal_FirstFloor_Wall', 'DoorFrame_Metal_Single', 'Metal_FullWindow', 'Metal_Window_Half',
  'Metal_Window', 'Metal_Plain_3', 'Metal_Column_Bottom', 'Metal_Column_Center', 'Metal_Column_Top', 'Cornice_Metal_Center',
  // painted trim style
  'Trim_FirstFloor_Window_001', 'Trim_FirstFloor_Wall', 'DoorFrame_Trim', 'Trim_Window', 'Trim_Plain_3',
  'Trim_Column_Bottom', 'Trim_Column_Center', 'Trim_Column_Top', 'Cornice_Trim_Center',
  // roofs + props
  'Roof_4x4', 'Prop_ACUnit', 'Prop_Bollard', 'Prop_Drain', 'Prop_ManholeCover', 'Sidewalk_Planter',
  // streets
  'Street_2Lane', 'Street_4Lane', 'Street_Asphalt_6x6', 'Sidewalk_Corner_Round_3m', 'Sidewalk_Straight_3m',
  'Decal_Crosswalk', 'Decal_Stop', 'Decal_ArrowStraight', 'Decal_DoubleYellow_Straight',
];
const ROADBLOCK_PIECES = [
  'Cones/Traffic_cone_round', 'Cones/Traffic_cone_square_rubber', 'Cones/Construction_cone',
  'Concrete Barriers/Jersey_barrier', 'Concrete Barriers/Jersey_barrier_dirty',
  'Concrete Barriers/Jersey_barrier_broken_center_dirty', 'Concrete Barriers/Jersey_barrier_broken_edge_dirty',
  'Type 3 Barriers/Type_3_barrier_3_planks', 'Type 3 Barriers/Type_3_barrier_broken_planks',
  'Type 2 Barriers/Type_2_barrier_top_bottom', 'Bollards/concrete_retro_bollard', 'Bollards/security_bollard',
  'Bollards/square_bollard_reflectors',
];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

async function build(outName, dir, pieces, ext) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('kit');
  for (const p of pieces) {
    const file = path.join(dir, p + ext);
    if (!fs.existsSync(file)) throw new Error('missing piece ' + file);
    const src = await io.read(file);
    const map = mergeDocuments(doc, src);
    const srcScene = src.getRoot().listScenes()[0];
    const holder = doc.createNode(path.basename(p).replace(/\./g, ''));
    for (const n of srcScene.listChildren()) holder.addChild(map.get(n));
    scene.addChild(holder);
    // drop the scene that came over with the piece
    map.get(srcScene).dispose();
  }
  // MegaKit stores shader masks (wear / dirt) in vertex colours: three.js would tint everything red with them
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) for (const sem of prim.listSemantics()) if (sem.startsWith('COLOR_')) prim.setAttribute(sem, null);
  await doc.transform(
    unpartition(),
    dedup(),
    prune({ keepLeaves: true }),
    // full resolution (2048) is kept on purpose: the game ships as an app, detail beats download size
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 92 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  const out = path.join(OUT, outName);
  await io.write(out, doc);
  console.log(`${outName}: ${pieces.length} pieces, ${(fs.statSync(out).size / 1048576).toFixed(2)} MB`);
}

await MeshoptEncoder.ready;
await build('citykit.glb', megaDir, CITY_PIECES, '.gltf');
await build('roadblocks.glb', conesDir, ROADBLOCK_PIECES, '.glb');
