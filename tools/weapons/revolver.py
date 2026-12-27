"""Sgt. Sak's revolver as a thermal product shot, like the other guns in public/assets/weapons (900 x 300, cut out).

    python tools/weapons/revolver.py            # needs: pip install bpy pillow numpy
    -> public/assets/weapons/SAK357.webp

Built in centimetres in the XZ plane: muzzle to +X, bore at z = 3.3. The look (steel lighter on its edges, darker in
its hollows, a worn wooden grip) comes from the material, there are no lights to speak of.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/weapons/SAK357.webp'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, base, edge, grain=0.0, wood=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission')
    l.new(em.outputs[0], out.inputs[0])
    ao = n.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 1.6
    bevel = n.new('ShaderNodeBevel')  # rounded normals: where they lean away from the flat there is an edge
    bevel.samples = 8
    bevel.inputs[0].default_value = 0.1
    geo = n.new('ShaderNodeNewGeometry')
    dot = n.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    l.new(bevel.outputs[0], dot.inputs[0])
    l.new(geo.outputs['True Normal'], dot.inputs[1])
    face = n.new('ShaderNodeLayerWeight')
    face.inputs[0].default_value = 0.42

    def math_(op, a, b):
        x = n.new('ShaderNodeMath')
        x.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                x.inputs[i].default_value = v
            else:
                l.new(v, x.inputs[i])
        return x.outputs[0]

    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 0.9 if wood else 1.6
    tex.inputs['Detail'].default_value = 8
    co = n.new('ShaderNodeTexCoord')
    mp = n.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (3.2, 1, 0.5) if wood else (1, 1, 1)
    mp.inputs['Rotation'].default_value = (0, 0.3 if wood else 0, 0)
    l.new(co.outputs['Object'], mp.inputs[0])
    l.new(mp.outputs[0], tex.inputs[0])
    rim = math_('MULTIPLY', math_('SUBTRACT', 1, dot.outputs['Value']), 5)
    shade = math_('ADD', base, math_('MULTIPLY', math_('MINIMUM', rim, 1), edge))
    shade = math_('ADD', shade, math_('MULTIPLY', face.outputs['Facing'], 0.10))
    up = n.new('ShaderNodeSeparateXYZ')  # rounded things are lighter on top
    l.new(bevel.outputs[0], up.inputs[0])
    shade = math_('ADD', shade, math_('MULTIPLY', up.outputs['Z'], 0.34))
    shade = math_('ADD', shade, math_('MULTIPLY', math_('SUBTRACT', tex.outputs[0], 0.5), grain))
    shade = math_('MULTIPLY', shade, math_('POWER', ao.outputs['AO'], 1.5))
    l.new(shade, em.inputs[0])
    return m


STEEL = material('steel', 0.36, 0.5, 0.30)
DARK = material('dark', 0.14, 0.45, 0.15)
WOOD = material('wood', 0.27, 0.42, 0.55, wood=True)


def add(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def plate(pts, depth, mat, round_=0.12, holes=(), smooth=True):
    """a flat outline (x, z) given thickness along Y; `holes` are outlines cut out of it"""
    c = bpy.data.curves.new('plate', 'CURVE')
    c.dimensions = '2D'
    c.fill_mode = 'BOTH'
    c.extrude = depth / 2 - round_
    c.bevel_depth = round_
    c.bevel_resolution = 3
    c.offset = -round_
    c.resolution_u = 16
    for loop in (pts, *holes):
        s = c.splines.new('BEZIER' if smooth else 'POLY')
        P = s.bezier_points if smooth else s.points
        P.add(len(loop) - 1)
        for p, q in zip(P, loop):
            if smooth:
                p.co = (q[0], q[1], 0)
                kind = 'VECTOR' if len(q) > 2 else 'AUTO'
                p.handle_left_type = p.handle_right_type = kind
            else:
                p.co = (q[0], q[1], 0, 1)
        s.use_cyclic_u = True
    o = bpy.data.objects.new('plate', c)
    o.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.view_layer.objects.active
    o.select_set(False)
    return add(o, mat)


def tube(x0, x1, z, r, mat, y=0.0, r2=None, bevel=0.08):
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r, radius2=r if r2 is None else r2, depth=x1 - x0, location=((x0 + x1) / 2, y, z), rotation=(0, math.pi / 2, 0))
    o = bpy.context.object
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bevel
        b.segments = 3
        b.limit_method = 'ANGLE'
    bpy.ops.object.shade_auto_smooth(angle=0.6) if hasattr(bpy.ops.object, 'shade_auto_smooth') else bpy.ops.object.shade_smooth()
    return add(o, mat)


def cut(o, tools):
    for t in tools:
        m = o.modifiers.new('cut', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.solver = 'EXACT'
        m.object = t
        t.hide_render = True
    # flutes come before the bevel
    for i in range(len(tools)):
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_move_to_index(modifier=o.modifiers[-1].name, index=0)


V = 1  # a corner (straight handles)
# ---- barrel with its rib, ejector shroud and ramp sight
tube(4.7, 15.2, 3.3, 0.78, STEEL)
plate([(4.6, 3.6, V), (15.0, 3.6, V), (15.0, 4.32, V), (4.6, 4.32, V)], 0.7, STEEL, 0.06)
plate([(4.6, 1.75, V), (11.6, 1.75, V), (12.4, 2.25, V), (12.6, 2.9, V), (4.6, 2.9, V)], 0.95, STEEL, 0.12)
tube(5.6, 11.4, 2.05, 0.3, STEEL, y=-0.36, bevel=0.05)
plate([(12.3, 4.25, V), (14.5, 5.15, V), (14.8, 5.15, V), (14.8, 4.25, V)], 0.34, DARK, 0.04)
for i in range(16):  # the matt line on top of the rib
    plate([(5.1 + i * 0.42, 4.3, V), (5.3 + i * 0.42, 4.3, V), (5.3 + i * 0.42, 4.4, V), (5.1 + i * 0.42, 4.4, V)], 0.6, DARK, 0.02)
# ---- frame: one outline with the cylinder's window in it
plate(
    [(4.9, 4.55, V), (4.9, 1.3, V), (3.9, 0.85), (2.2, 0.75), (0.7, 0.55), (-0.9, -0.1), (-2.4, -1.7), (-3.6, -3.4), (-4.7, -2.7), (-3.5, 0.0), (-3.2, 1.4), (-2.6, 2.25), (-1.3, 3.1), (-0.95, 4.55, V)],
    1.5, STEEL, 0.13, holes=[[(0.15, 4.0, V), (4.35, 4.0, V), (4.35, 1.42, V), (0.15, 1.42, V)]],
)
plate([(-0.9, 4.5, V), (0.9, 4.5, V), (0.9, 4.78, V), (-0.3, 4.78, V), (-0.3, 5.1, V), (-0.8, 5.1, V)], 0.7, DARK, 0.04)  # rear sight
for x, z in ((-1.55, 1.05), (0.9, 0.95), (3.4, 1.08)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.2, depth=1.62, location=(x, 0, z), rotation=(math.pi / 2, 0, 0))
    add(bpy.context.object, DARK)
plate([(-2.55, 1.75, V), (-1.05, 1.75, V), (-0.95, 2.35, V), (-2.3, 2.3, V)], 1.72, DARK, 0.08)  # cylinder release
# ---- cylinder
cyl = tube(0.3, 4.2, 2.72, 1.86, STEEL, bevel=0.1)
flutes = []
for i in range(6):
    a = math.radians(30 + 60 * i + 14)
    flutes.append(tube(1.55, 5.2, 2.72 + math.sin(a) * 2.18, 0.62, DARK, y=math.cos(a) * 2.18, bevel=0))
    n = math.radians(60 * i + 14)
    flutes.append(tube(0.55, 0.98, 2.72 + math.sin(n) * 1.92, 0.2, DARK, y=math.cos(n) * 1.92, bevel=0))
cut(cyl, flutes)
# ---- hammer, trigger, guard
plate([(-1.4, 2.6), (-1.75, 3.6), (-2.6, 4.35), (-3.3, 4.55), (-3.25, 4.95), (-2.2, 4.95), (-1.3, 4.3), (-0.85, 3.4), (-0.7, 2.6)], 0.55, DARK, 0.08)
plate([(0.35, 0.7), (0.65, -0.3), (0.55, -1.15), (0.85, -1.55), (1.1, -1.2), (1.15, -0.2), (1.25, 0.8)], 0.5, DARK, 0.08)
guard = [(-0.9, 0.2), (-0.8, -1.3), (0.4, -2.05), (2.0, -1.95), (3.1, -0.9), (3.5, 0.95), (3.05, 0.95), (2.7, -0.7), (1.85, -1.6), (0.5, -1.7), (-0.35, -1.1), (-0.35, 0.3)]
plate(guard, 0.85, STEEL, 0.12)
# ---- the wooden grip, its screw and medallion
plate([(-1.35, -0.05), (-0.75, -1.4), (-1.55, -2.3), (-2.1, -3.7), (-2.35, -5.4), (-2.7, -6.7), (-4.2, -7.0), (-5.9, -6.4), (-6.0, -5.6), (-5.0, -4.0), (-4.25, -2.2), (-3.75, 0.1), (-3.1, 0.95), (-2.2, 0.6)], 2.7, WOOD, 0.42)
for x, z, r in ((-2.75, -0.35, 0.36), (-3.9, -4.2, 0.24)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=2.86, location=(x, 0, z), rotation=(math.pi / 2, 0, 0))
    o = add(bpy.context.object, STEEL)
    b = o.modifiers.new('b', 'BEVEL')
    b.width = 0.06

# ---- straight from the side, no perspective
W, H = 900, 300
cam = bpy.data.cameras.new('cam')
cam.type = 'ORTHO'
cam.ortho_scale = 13.9 * W / H
co = bpy.data.objects.new('cam', cam)
co.location = (4.6, -40, -0.95)
co.rotation_euler = (math.pi / 2, 0, 0)
scene.collection.objects.link(co)
scene.camera = co
scene.render.engine = 'CYCLES'
scene.cycles.samples = 40
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = W * 2, H * 2
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
tmp = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp') / 'sak357.png'
scene.render.filepath = str(tmp)
bpy.ops.render.render(write_still=True)
im = Image.open(tmp).convert('RGBA').resize((W, H), Image.LANCZOS)
px = np.asarray(im).copy()
rgb = px[..., :3].astype(np.float32)
rgb = (rgb - 118) * 1.4 + 132  # the contrast of the other shots
rgb += np.random.default_rng(3).normal(0, 5, rgb.shape[:2])[..., None]  # sensor grain, as on the other shots
px[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
Image.fromarray(px).save(OUT, quality=90, method=6)
print('wrote', OUT, im.getbbox())
