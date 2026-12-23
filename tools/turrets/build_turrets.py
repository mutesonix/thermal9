"""Builds the engineer's turrets with Blender's Python module.

    pip install bpy
    python tools/turrets/build_turrets.py <out dir> [sentry|cannon|rocket ...] [--fast]

Writes <name>.glb (base / head / gun nodes, one baked colour texture), <name>.blend (editable, procedural paint)
and <name>.png (a studio render). --fast skips baking and renders small, to check shapes."""
import os
import sys

import bpy  # first: it brings bmesh and mathutils
import bmesh
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import PAINTS, to_blender  # noqa: E402
from turrets import TURRETS  # noqa: E402

args = [a for a in sys.argv[1:] if not a.startswith('--')]
FAST = '--fast' in sys.argv
OUT = os.path.abspath(args[0])
NAMES = args[1:] or list(TURRETS)
SIZE = 2048
os.makedirs(OUT, exist_ok=True)


def paint_material(name):
    """worn paint: chipped edges (bevel trick), blotches, dust from the ground up"""
    col, rough, metal, wear, bare = PAINTS[name]
    m = bpy.data.materials.new('paint_' + name)
    m.use_nodes = True
    t = m.node_tree
    N, L = t.nodes, t.links
    out = N['Material Output'] if 'Material Output' in N else next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    geo = N.new('ShaderNodeNewGeometry')

    def noise(scale, detail=6, rough=0.6):
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        L.new(geo.outputs['Position'], n.inputs['Vector'])
        return n.outputs[0]

    def ramp(src, a, b):
        r = N.new('ShaderNodeMapRange')
        r.inputs['From Min'].default_value = a
        r.inputs['From Max'].default_value = b
        L.new(src, r.inputs['Value'])
        return r.outputs[0]

    def math(op, a, b):
        n = N.new('ShaderNodeMath')
        n.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    def mix(f, a, b):
        n = N.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        L.new(f, n.inputs[0]) if not isinstance(f, float) else setattr(n.inputs[0], 'default_value', f)
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple):
                n.inputs[i].default_value = (*v, 1)
            else:
                L.new(v, n.inputs[i])
        return n.outputs[2]

    dark = tuple(c * 0.55 for c in col)
    light = tuple(min(1, c * 1.45 + 0.01) for c in col)
    c = mix(ramp(noise(5), 0.35, 0.68), dark, light)
    c = mix(math('MULTIPLY', ramp(noise(60, 3), 0.35, 0.7), 0.35), c, tuple(x * 0.6 for x in col))
    if wear > 0:
        bev = N.new('ShaderNodeBevel')
        bev.samples = 8
        bev.inputs['Radius'].default_value = 0.012
        dot = N.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        L.new(bev.outputs[0], dot.inputs[0])
        L.new(geo.outputs['True Normal'], dot.inputs[1])
        edge = ramp(math('SUBTRACT', 1.0, dot.outputs['Value']), 0.01, 0.1)
        chips = math('MULTIPLY', edge, ramp(noise(28), 0.38, 0.6))
        specks = ramp(noise(18, 8, 0.7), 0.69, 0.74)
        c = mix(math('MULTIPLY', math('MAXIMUM', chips, math('MULTIPLY', specks, 0.6)), wear), c, bare)
    if name not in ('glass',):
        sep = N.new('ShaderNodeSeparateXYZ')
        L.new(geo.outputs['Position'], sep.inputs[0])
        low = ramp(sep.outputs['Z'], 0.75, 0.0)
        nz = N.new('ShaderNodeSeparateXYZ')
        L.new(geo.outputs['Normal'], nz.inputs[0])
        up = math('MULTIPLY', ramp(nz.outputs['Z'], 0.3, 1.0), 0.35)
        dust = math('MULTIPLY', math('MAXIMUM', math('MULTIPLY', low, 0.55), up), ramp(noise(9), 0.3, 0.7))
        c = mix(dust, c, (0.25, 0.205, 0.14))
    L.new(c, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


def make_objects(kit, pivot):
    mats = {}
    objs = {}
    for node in ('base', 'head', 'gun'):
        bm = bmesh.new()
        me = bpy.data.meshes.new(node)
        for (n, paint), part in kit.parts.items():
            if n != node:
                continue
            if paint not in mats:
                mats[paint] = bpy.data.materials.get('paint_' + paint) or paint_material(paint)
            if mats[paint].name not in me.materials:
                me.materials.append(mats[paint])
            idx = me.materials.find(mats[paint].name)
            tmp = bpy.data.meshes.new('tmp')
            part.to_mesh(tmp)
            start = len(bm.faces)
            bm.from_mesh(tmp)
            bm.faces.ensure_lookup_table()
            for f in bm.faces[start:]:
                f.material_index = idx
                f.smooth = True
            bpy.data.meshes.remove(tmp)
        org = to_blender((0, 0 if node == 'base' else pivot, 0))
        for v in bm.verts:
            v.co -= org
        bm.to_mesh(me)
        bm.free()
        me.set_sharp_from_angle(angle=0.6)
        o = bpy.data.objects.new(node, me)
        bpy.context.scene.collection.objects.link(o)
        objs[node] = o
        o.location = org if node == 'head' else (0, 0, 0)
    objs['gun'].parent = objs['head']
    return objs


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def bake(objs, name):
    """one atlas over all nodes: painted colour x ambient occlusion"""
    ob = list(objs.values())
    select(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.0012, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    layers = {}
    mats = {s.material for o in ob for s in o.material_slots}
    for kind, samples in (('col', 8), ('ao', 48)):
        img = bpy.data.images.new(f'{name}_{kind}', SIZE, SIZE, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        saved = []
        for m in mats:
            t = m.node_tree
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = img
            t.nodes.active = n
            saved.append((t, n))
            if kind == 'col':  # bake the paint through an emitter: free of lights and metalness
                bsdf = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
                em = t.nodes.new('ShaderNodeEmission')
                t.links.new(bsdf.inputs['Base Color'].links[0].from_socket, em.inputs[0])
                out = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
                t.links.new(em.outputs[0], out.inputs[0])
                saved[-1] += (em, bsdf, out)
        sc.cycles.samples = samples
        select(ob)
        bpy.ops.object.bake(type='EMIT' if kind == 'col' else 'AO', margin=6, use_clear=True)
        for t, n, *rest in saved:
            if rest:
                em, bsdf, out = rest
                t.links.new(bsdf.outputs[0], out.inputs[0])
                t.nodes.remove(em)
            t.nodes.remove(n)
        px = np.empty(SIZE * SIZE * 4, np.float32)
        img.pixels.foreach_get(px)
        layers[kind] = px.reshape(-1, 4)[:, :3].copy()
        bpy.data.images.remove(img)
    rgb = layers['col'] * (0.32 + 0.68 * np.clip(layers['ao'], 0, 1))
    srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.clip(rgb, 1e-6, 1) ** (1 / 2.4) - 0.055)
    img = bpy.data.images.new(name, SIZE, SIZE)
    img.pixels.foreach_set(np.concatenate([srgb, np.ones((len(srgb), 1), srgb.dtype)], 1).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, name + '_col.png')
    img.file_format = 'PNG'
    img.save()
    return img


def baked_copies(objs, img, name):
    m = bpy.data.materials.new('turret_' + name)
    m.use_nodes = True
    t = m.node_tree
    bsdf = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    tex = t.nodes.new('ShaderNodeTexImage')
    tex.image = img
    t.links.new(tex.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.66
    bsdf.inputs['Metallic'].default_value = 0.25
    out = {}
    for n, o in objs.items():
        c = o.copy()
        c.data = o.data.copy()
        c.data.materials.clear()
        c.data.materials.append(m)
        c.data.polygons.foreach_set('material_index', np.zeros(len(c.data.polygons), np.int32))
        bpy.context.scene.collection.objects.link(c)
        out[n] = c
    out['gun'].parent = out['head']
    return out


def studio(name, objs, small):
    sc = bpy.context.scene
    extra = []
    me = bpy.data.meshes.new('floor')
    me.from_pydata([(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [], [(0, 1, 2, 3)])
    fl = bpy.data.objects.new('floor', me)
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    b = next(x for x in fm.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (0.09, 0.09, 0.09, 1)
    b.inputs['Roughness'].default_value = 0.9
    me.materials.append(fm)
    extra.append(fl)
    for loc, power, size in (((4, -4, 5), 420, 2.0), ((-5, -2, 3), 130, 3.0), ((-1, 5, 4.5), 320, 1.5)):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size = power, size
        o = bpy.data.objects.new('l', l)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        extra.append(o)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 60
    cam.location = (4.3, -5.0, 3.1) if name != 'cannon' else (5.0, -6.0, 3.3)
    tgt = Vector((0.1, -0.1 if name != 'cannon' else -0.9, 1.25))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    extra.append(cam)
    for o in extra:
        sc.collection.objects.link(o)
    sc.camera = cam
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = next((n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs[0].default_value = (0.05, 0.055, 0.06, 1)
    sc.render.resolution_x = sc.render.resolution_y = 700 if small else 1200
    sc.cycles.samples = 24 if small else 96
    sc.cycles.use_denoising = True
    sc.view_settings.exposure = 0.6
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)


for name in NAMES:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    kit, pivot, muzzle = TURRETS[name]()
    objs = make_objects(kit, pivot)
    bpy.context.view_layer.update()
    tris = {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in objs.items()}
    print(f'[{name}] pivot {pivot} muzzle {muzzle} tris {tris} = {sum(tris.values())}', flush=True)
    if not FAST:
        img = bake(objs, name)
        game = baked_copies(objs, img, name)
        for o in objs.values():
            o.hide_set(False)
        # names the game looks for
        for n in objs:
            objs[n].name = 'src_' + n
        for n in game:
            game[n].name = n
        select(list(game.values()))
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), use_selection=True, export_apply=False, export_yup=True)
        for o in game.values():
            bpy.data.objects.remove(o)
        for n in objs:
            objs[n].name = n
    studio(name, objs, FAST)
    if not FAST:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend'), compress=True)
