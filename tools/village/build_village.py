"""Builds the Thai neighbourhood of the narrow-alley district with Blender's Python module.

    pip install bpy
    python tools/village/build_village.py <out dir> [house names ... | props | set names (districts.py) ...] [--fast]
    or, with an installed Blender: blender -b -P tools/village/build_village.py -- <out dir> ...

Writes one <house>.glb per house and props.glb (one node per prop), each with a baked colour texture, plus the
editable .blend files with procedural paint and a studio picture. --fast skips the bake, to check shapes."""
import math
import os
import sys

import bpy  # first: it brings bmesh and mathutils
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from districts import SETS  # noqa: E402
from houses import HOUSES, PROPS  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]  # after blender -b -P <this> --
args = [a for a in args if not a.startswith('--')]
FAST = '--fast' in sys.argv
OUT = os.path.abspath(args[0])
NAMES = args[1:] or [*HOUSES, 'props', *SETS]
SIZE = 2048
os.makedirs(OUT, exist_ok=True)

# paint -> (dark, light, pattern, pattern size (m along, m up), how rusty / dirty 0..1). Greys matter most: the
# thermal picture is drawn from the brightness of this paint.
RUST = (0.07, 0.032, 0.017)
PAINT = {
    'tin': ((0.10, 0.095, 0.088), (0.25, 0.245, 0.23), 'ridges', None, 0.55),
    'tin_new': ((0.21, 0.215, 0.21), (0.34, 0.34, 0.33), 'ridges', None, 0.2),
    'tin_rust': ((0.055, 0.032, 0.02), (0.14, 0.08, 0.045), 'ridges', None, 0.7),
    'tin_dark': ((0.045, 0.05, 0.048), (0.10, 0.105, 0.10), 'ridges', None, 0.4),
    'tin_wall': ((0.11, 0.105, 0.095), (0.24, 0.23, 0.215), 'slats_x', (0.3, 9), 0.6),
    'planks': ((0.17, 0.125, 0.085), (0.46, 0.35, 0.24), 'planks', (2.4, 0.27), 0.25),
    'planks_gray': ((0.19, 0.17, 0.14), (0.47, 0.42, 0.35), 'planks', (2.2, 0.26), 0.25),
    'planks_light': ((0.20, 0.15, 0.10), (0.46, 0.36, 0.25), 'planks_x', (0.22, 3.0), 0.2),
    'wood': ((0.14, 0.10, 0.065), (0.32, 0.235, 0.155), 'streak', None, 0.15),
    'wood_dark': ((0.07, 0.052, 0.036), (0.17, 0.125, 0.085), 'streak', None, 0.1),
    'plaster': ((0.20, 0.195, 0.175), (0.36, 0.35, 0.32), 'plaster', None, 0.75),
    'plaster_old': ((0.14, 0.14, 0.125), (0.31, 0.30, 0.275), 'plaster', None, 1.0),
    'concrete': ((0.15, 0.148, 0.14), (0.27, 0.265, 0.25), 'plaster', None, 0.7),
    'roof_slab': ((0.07, 0.07, 0.065), (0.17, 0.168, 0.158), 'plaster', None, 0.9),
    'blocks': ((0.18, 0.176, 0.165), (0.38, 0.372, 0.35), 'blocks', (0.42, 0.21), 0.8),
    'shutter': ((0.14, 0.15, 0.155), (0.24, 0.25, 0.255), 'slats', (9, 0.17), 0.45),
    'tile': ((0.16, 0.05, 0.03), (0.30, 0.11, 0.06), 'blocks', (0.08, 0.06), 0.1),
    'canvas': ((0.10, 0.12, 0.13), (0.44, 0.43, 0.40), 'stripes', (0.42, 9), 0.35),
    'canvas_b': ((0.09, 0.105, 0.10), (0.20, 0.215, 0.20), 'plaster', None, 0.4),
    'cloth_a': ((0.33, 0.32, 0.31), (0.52, 0.5, 0.48), 'flat', None, 0),
    'cloth_b': ((0.16, 0.10, 0.085), (0.28, 0.17, 0.14), 'flat', None, 0),
    'cloth_c': ((0.07, 0.085, 0.13), (0.14, 0.17, 0.25), 'flat', None, 0),
    'sign': ((0.22, 0.21, 0.19), (0.42, 0.40, 0.36), 'plaster', None, 0.5),
    'sign_ink': ((0.05, 0.04, 0.04), (0.12, 0.05, 0.04), 'flat', None, 0),
    'metal': ((0.09, 0.09, 0.088), (0.20, 0.198, 0.19), 'flat', None, 0.35),
    'steel': ((0.24, 0.245, 0.245), (0.40, 0.40, 0.39), 'flat', None, 0.1),
    'steel_tank': ((0.20, 0.205, 0.205), (0.33, 0.33, 0.325), 'streak', None, 0.25),
    'white': ((0.30, 0.30, 0.285), (0.46, 0.455, 0.43), 'flat', None, 0.3),
    'plastic': ((0.10, 0.11, 0.14), (0.30, 0.20, 0.16), 'flat', None, 0.05),
    'paint_a': ((0.18, 0.20, 0.26), (0.36, 0.38, 0.44), 'flat', None, 0.05),
    'clay': ((0.09, 0.05, 0.032), (0.19, 0.11, 0.07), 'flat', None, 0.15),
    'leaf': ((0.045, 0.07, 0.03), (0.13, 0.18, 0.085), 'flat', None, 0),
    'dirt': ((0.075, 0.065, 0.05), (0.15, 0.13, 0.10), 'plaster', None, 0.2),
    'rubber': ((0.015, 0.015, 0.015), (0.04, 0.04, 0.04), 'flat', None, 0),
    'dark': ((0.012, 0.012, 0.012), (0.03, 0.03, 0.03), 'flat', None, 0),
    'glass': ((0.018, 0.022, 0.026), (0.06, 0.07, 0.08), 'flat', None, 0),
    # districts.py
    'yellow': ((0.24, 0.17, 0.035), (0.40, 0.29, 0.06), 'flat', None, 0.35),
    'red': ((0.17, 0.03, 0.022), (0.27, 0.05, 0.035), 'flat', None, 0.2),
    'olive': ((0.07, 0.078, 0.05), (0.14, 0.15, 0.10), 'flat', None, 0.45),
    'bag': ((0.17, 0.14, 0.095), (0.32, 0.27, 0.19), 'flat', None, 0.2),
    'cont': ((0.10, 0.085, 0.075), (0.24, 0.20, 0.175), 'streak', None, 0.35),
    'cont_b': ((0.05, 0.07, 0.085), (0.11, 0.15, 0.18), 'streak', None, 0.35),
    'cont_c': ((0.24, 0.235, 0.22), (0.38, 0.375, 0.355), 'streak', None, 0.35),
    'hull': ((0.035, 0.045, 0.055), (0.08, 0.095, 0.11), 'streak', None, 0.55),
    'flesh': ((0.14, 0.055, 0.045), (0.36, 0.17, 0.13), 'plaster', None, 0.3),
    'brass': ((0.3, 0.2, 0.07), (0.45, 0.32, 0.12), 'flat', None, 0),
}


def paint_material(name):
    dark, light, kind, size, dirt = PAINT[name]
    m = bpy.data.materials.new('v_' + name)
    m.use_nodes = True
    t = m.node_tree
    N, L = t.nodes, t.links
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    geo = N.new('ShaderNodeNewGeometry')
    pat = N.new('ShaderNodeUVMap')
    pat.uv_map = 'pat'
    var = N.new('ShaderNodeAttribute')
    var.attribute_name = 'var'
    var = var.outputs['Fac']

    def math_(op, a, b=0.0):
        n = N.new('ShaderNodeMath')
        n.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    sep = N.new('ShaderNodeSeparateXYZ')
    L.new(pat.outputs[0], sep.inputs[0])

    def coords(sx, sy):
        """the surface's own coordinates, stretched, with another slice of the noise for every part"""
        c = N.new('ShaderNodeCombineXYZ')
        L.new(math_('MULTIPLY', sep.outputs[0], sx), c.inputs[0])
        L.new(math_('MULTIPLY', sep.outputs[1], sy), c.inputs[1])
        L.new(math_('MULTIPLY', var, 91.7), c.inputs[2])
        return c.outputs[0]

    def noise(vec, scale=1.0, detail=5, rough=0.6):
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        L.new(vec, n.inputs['Vector'])
        return n.outputs[0]

    def ramp(src, a, b, lo=0.0, hi=1.0):
        r = N.new('ShaderNodeMapRange')
        for k, v in (('From Min', a), ('From Max', b), ('To Min', lo), ('To Max', hi)):
            r.inputs[k].default_value = v
        L.new(src, r.inputs['Value'])
        return r.outputs[0]

    def mix(f, a, b):
        n = N.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        n.clamp_factor = True
        L.new(f, n.inputs[0])
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple):
                n.inputs[i].default_value = (*v, 1)
            else:
                L.new(v, n.inputs[i])
        return n.outputs[2]

    def scale_by(col, f):
        n = N.new('ShaderNodeVectorMath')
        n.operation = 'SCALE'
        L.new(col, n.inputs[0])
        L.new(f, n.inputs['Scale'])
        return n.outputs[0]

    pos = geo.outputs['Position']
    # tone: part to part, then blotches; long-grained surfaces are streaked along v (rain runs down) or u (boards)
    ridge = None
    if kind == 'ridges':
        ridge = sep.outputs[0]
        ridge = math_('SUBTRACT', 1.0, math_('ABSOLUTE', math_('SUBTRACT', math_('MULTIPLY', math_('FRACT', ridge), 2.0), 1.0)))
    if kind in ('streak', 'ridges'):
        tone = math_('ADD', math_('MULTIPLY', noise(coords(9, 0.7)), 0.7), math_('MULTIPLY', noise(coords(2, 2)), 0.3))
    elif kind in ('planks', 'planks_x'):
        tone = noise(coords(0.9, 16) if kind == 'planks' else coords(16, 0.9), 1.0, 6, 0.7)
    else:
        tone = noise(pos, 2.2)
    tone = ramp(tone, 0.32, 0.68)
    tone = math_('ADD', math_('MULTIPLY', tone, 0.62), math_('MULTIPLY', var, 0.38))
    col = mix(tone, dark, light)

    if kind in ('planks', 'planks_x', 'blocks', 'slats', 'slats_x'):
        b = N.new('ShaderNodeTexBrick')
        w, h = size
        swap = kind == 'planks_x' or kind == 'slats_x'
        c = N.new('ShaderNodeCombineXYZ')
        jitter = math_('MULTIPLY', var, 0.37 if kind.startswith('planks') else 0)
        L.new(math_('ADD', sep.outputs[1 if swap else 0], jitter), c.inputs[0])
        L.new(sep.outputs[0 if swap else 1], c.inputs[1])
        L.new(c.outputs[0], b.inputs['Vector'])
        b.inputs['Scale'].default_value = 1
        b.inputs['Brick Width'].default_value = h if swap else w
        b.inputs['Row Height'].default_value = w if swap else h
        b.inputs['Mortar Size'].default_value = 0.022 if kind.startswith('planks') else 0.03 if kind.startswith('slats') else 0.018
        b.inputs['Mortar Smooth'].default_value = 0.35 if kind.startswith('slats') else 0.1
        b.inputs['Color1'].default_value = (0.55, 0.55, 0.55, 1)
        b.inputs['Color2'].default_value = (1.35, 1.35, 1.35, 1)
        if kind.startswith('slats'):
            b.inputs['Color1'].default_value = b.inputs['Color2'].default_value = (1, 1, 1, 1)
        g = (0.62,) * 3 if kind == 'blocks' else (0.38,) * 3 if kind.startswith('slats') else (0.16,) * 3
        b.inputs['Mortar'].default_value = (*g, 1)
        n = N.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        n.blend_type = 'MULTIPLY'
        n.inputs[0].default_value = 1
        L.new(col, n.inputs[6])
        L.new(b.outputs[0], n.inputs[7])
        col = n.outputs[2]
    if kind == 'stripes':
        s = math_('GREATER_THAN', math_('FRACT', math_('DIVIDE', sep.outputs[0], size[0])), 0.5)
        col = mix(s, tuple(x * 0.9 for x in dark), scale_by(mix(tone, tuple(x * 0.6 for x in light), light), math_('ADD', 0.8, 0.0)))

    if dirt:
        z = N.new('ShaderNodeSeparateXYZ')
        L.new(pos, z.inputs[0])
        if kind in ('streak', 'ridges', 'slats', 'slats_x') or name == 'metal':
            # rust: patches that run down the sheet, worst at its lower edge
            run = math_('ADD', math_('MULTIPLY', noise(coords(7, 0.9), 1, 6, 0.65), 0.6), math_('MULTIPLY', noise(coords(1.4, 1.4), 1, 6, 0.7), 0.4))
            if name in ('wood', 'wood_dark'):
                run = math_('MULTIPLY', run, 0.6)
            col = mix(math_('MULTIPLY', ramp(run, 0.62 - 0.16 * dirt, 0.72 - 0.1 * dirt), 0.85), col, RUST)
        else:
            # mould and rain stains: vertical runs, and a dark wet foot
            wet = math_('ADD', math_('MULTIPLY', noise(coords(3.2, 0.35), 1, 6, 0.65), 0.55), math_('MULTIPLY', noise(pos, 0.8, 6, 0.65), 0.45))
            col = mix(math_('MULTIPLY', ramp(wet, 0.47, 0.66), 0.75 * dirt), col, (0.045, 0.045, 0.038))
            foot = math_('MULTIPLY', ramp(z.outputs[2], 0.7, 0.0), ramp(noise(pos, 3), 0.3, 0.6))
            col = mix(math_('MULTIPLY', foot, 0.6 * dirt), col, (0.05, 0.045, 0.035))
    if ridge:
        col = scale_by(col, ramp(ridge, 0.1, 0.85, 0.36, 1.35))
    L.new(col, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.8
    return m


def make_object(k):
    me = k.mesh()
    for p in k.paints:
        me.materials.append(bpy.data.materials.get('v_' + p) or paint_material(p))
    o = bpy.data.objects.new(k.name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def bake(objs, name):
    """one atlas over all objects: paint x ambient occlusion"""
    for o in objs:
        uv = o.data.uv_layers.new(name='atlas')
        o.data.uv_layers.active = uv
        uv.active_render = True
    select(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.4, island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.0006, rotate=True, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    mats = {s.material for o in objs for s in o.material_slots}
    layers = {}
    for kind, samples in (('col', 2), ('ao', 14)):
        img = bpy.data.images.new(f'{name}_{kind}', SIZE, SIZE, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        undo = []
        for m in mats:
            t = m.node_tree
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = img
            t.nodes.active = n
            em = None
            bsdf = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
            out = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
            if kind == 'col':  # through an emitter: free of lights
                em = t.nodes.new('ShaderNodeEmission')
                t.links.new(bsdf.inputs['Base Color'].links[0].from_socket, em.inputs[0])
                t.links.new(em.outputs[0], out.inputs[0])
            undo.append((t, n, em, bsdf, out))
        sc.cycles.samples = samples
        select(objs)
        # props are built on one spot: only this one may darken itself
        bpy.ops.object.bake(type='EMIT' if kind == 'col' else 'AO', margin=3, use_clear=True)
        for t, n, em, bsdf, out in undo:
            if em:
                t.links.new(bsdf.outputs[0], out.inputs[0])
                t.nodes.remove(em)
            t.nodes.remove(n)
        px = np.empty(SIZE * SIZE * 4, np.float32)
        img.pixels.foreach_get(px)
        layers[kind] = px.reshape(-1, 4)[:, :3].copy()
        bpy.data.images.remove(img)
    rgb = layers['col'] * (0.42 + 0.58 * np.clip(layers['ao'], 0, 1))
    srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.clip(rgb, 1e-6, 1) ** (1 / 2.4) - 0.055)
    img = bpy.data.images.new(name, SIZE, SIZE)
    img.pixels.foreach_set(np.concatenate([srgb, np.ones((len(srgb), 1), srgb.dtype)], 1).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, name + '_col.png')
    img.file_format = 'PNG'
    img.save()
    return img


def baked_copies(objs, img, name):
    m = bpy.data.materials.new('village_' + name)
    m.use_nodes = True
    t = m.node_tree
    bsdf = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    tex = t.nodes.new('ShaderNodeTexImage')
    tex.image = img
    t.links.new(tex.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.85
    out = []
    for o in objs:
        c = o.copy()
        c.data = o.data.copy()
        c.data.materials.clear()
        c.data.materials.append(m)
        c.data.polygons.foreach_set('material_index', np.zeros(len(c.data.polygons), np.int32))
        c.data.uv_layers.remove(c.data.uv_layers['pat'])
        c.data.attributes.remove(c.data.attributes['var'])
        c.location = (0, 0, 0)
        bpy.context.scene.collection.objects.link(c)
        out.append(c)
    return out


def studio(name, objs):
    """drone's view, the way the game looks at it"""
    sc = bpy.context.scene
    lo = Vector((min(v[i] + o.location[i] for o in objs for v in o.bound_box) for i in range(3)))
    hi = Vector((max(v[i] + o.location[i] for o in objs for v in o.bound_box) for i in range(3)))
    c = (lo + hi) / 2
    r = (hi - lo).length / 2
    me = bpy.data.meshes.new('floor')
    me.from_pydata([(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new('floor', me)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3.0, 0.05
    sun.rotation_euler = (0.65, 0.35, 0.3)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 70
    cam.location = c + Vector((0.55, -0.75, 0.62)).normalized() * r * 4.2
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for o in (floor, sun, cam):
        sc.collection.objects.link(o)
    sc.camera = cam
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = next((n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs[0].default_value = (0.5, 0.55, 0.6, 1)
    sc.render.resolution_x, sc.render.resolution_y = 1000, 800
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)


for name in NAMES:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    kits = [f() for f in (PROPS if name == 'props' else SETS.get(name) or {name: HOUSES[name]}).values()]
    objs = [make_object(k) for k in kits]
    x = 0.0
    for o in objs:  # apart, so that they do not shade each other
        lo, hi = min(v[0] for v in o.bound_box), max(v[0] for v in o.bound_box)
        o.location.x = x - lo if name in SETS else x
        x += hi - lo + max(1.5, o.dimensions.z * 0.35) if name in SETS else 3.2
    bpy.context.view_layer.update()
    for o in objs:
        print(f'[{name}] {o.name} {[round(x, 2) for x in o.dimensions]} {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris', flush=True)
    if not FAST:
        img = bake(objs, name)
        game = baked_copies(objs, img, name)
        names = [k.name for k in kits]
        for o in objs:
            o.name = 'src_' + o.name
        for n, o in zip(names, game):
            o.name = n
        select(game)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), use_selection=True, export_yup=True)
        for o in game:
            bpy.data.objects.remove(o)
        for n, o in zip(names, objs):
            o.name = n
    studio(name, objs)
    if not FAST:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend'), compress=True)
