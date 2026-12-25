"""Models the Thai signs from the pictures in signs_atlas.png (see signs_atlas.py).

    blender -b -P tools/village/signs.py -- <out dir>

Writes signs.glb, one node per sign, all on the one atlas, and signs.png, a picture of them all. Then compress it with
compress.sh like the other district sets. Axes as in the game: metres, x right, y up, z towards the reader."""
import json
import math
import os
import sys

import bpy  # first: it brings mathutils
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
ATLAS = json.load(open(os.path.join(HERE, 'signs_atlas.json'), encoding='utf8'))
PI = math.pi


class Sign:
    def __init__(self, name):
        self.name, self.v, self.f, self.uv, self.m = name, [], [], [], Matrix()

    def face(self, pts, uvs):
        n = len(self.v)
        self.v += [self.m @ Vector(p) for p in pts]
        self.f.append(list(range(n, n + len(pts))))
        self.uv += uvs

    def paint(self, pts, look):
        """a plain face in one of the swatches"""
        u0, v0, u1, v1 = ATLAS[look]['uv']
        self.face(pts, [(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b) for a, b in ((0.05, 0.05), (0.95, 0.05), (0.95, 0.95), (0.05, 0.95))][:len(pts)])

    def box(self, look, w, h, d, x=0.0, y=0.0, z=0.0, skip=''):
        """centred on x and z, standing on y"""
        a, b, c, e, f, g = x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2
        for k, p in (('f', [(a, c, g), (b, c, g), (b, e, g), (a, e, g)]), ('b', [(b, c, f), (a, c, f), (a, e, f), (b, e, f)]), ('r', [(b, c, g), (b, c, f), (b, e, f), (b, e, g)]),
                     ('l', [(a, c, f), (a, c, g), (a, e, g), (a, e, f)]), ('t', [(a, e, g), (b, e, g), (b, e, f), (a, e, f)]), ('d', [(a, c, f), (b, c, f), (b, c, g), (a, c, g)])):
            if k not in skip:
                self.paint(p, look)

    def bar(self, look, p, q, r=0.05):
        """square bar from p to q"""
        p, q = Vector(p), Vector(q)
        d = (q - p).normalized()
        s = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized() * r
        t = d.cross(s).normalized() * r
        ring = [s + t, t - s, -s - t, s - t]
        for i in range(4):
            a, b = ring[i], ring[(i + 1) % 4]
            self.paint([p + b, p + a, q + a, q + b], look)

    def tube(self, look, r, y0, y1, x=0.0, z=0.0, n=10):
        for i in range(n):
            a, b = 2 * PI * i / n, 2 * PI * (i + 1) / n
            self.paint([(x + r * math.sin(a), y0, z + r * math.cos(a)), (x + r * math.sin(b), y0, z + r * math.cos(b)), (x + r * math.sin(b), y1, z + r * math.cos(b)), (x + r * math.sin(a), y1, z + r * math.cos(a))], look)

    def pic(self, name, w, h, x=0.0, y=0.0, z=0.0, back=False):
        """the picture, upright, facing +z (or -z)"""
        u0, v0, u1, v1 = ATLAS[name]['uv']
        s = -1 if back else 1
        self.face([(x - s * w / 2, y, z), (x + s * w / 2, y, z), (x + s * w / 2, y + h, z), (x - s * w / 2, y + h, z)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    def frame(self, look, w, h, y, z, t=0.1, d=0.08, x=0.0):
        """raised rim round a picture"""
        self.box(look, w + 2 * t, t, d, x, y - t, z)
        self.box(look, w + 2 * t, t, d, x, y + h, z)
        for s in (-1, 1):
            self.box(look, t, h, d, x + s * (w + t) / 2, y, z, 'td')

    def object(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([(p.x, -p.z, p.y) for p in self.v], [], self.f)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', [c for p in self.uv for c in p])
        me.materials.append(MAT)
        me.update()
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def material():
    m = bpy.data.materials.new('signs')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    t = n.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(os.path.join(HERE, 'signs_atlas.png'))
    b = next(q for q in n if q.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = 0.8
    l.new(t.outputs['Color'], b.inputs['Base Color'])
    m.use_backface_culling = True
    return m


def lamps(k, w, y, n):
    for i in range(n):
        x = (i - (n - 1) / 2) * w / n
        k.bar('dark', (x, y, 0.05), (x, y + 0.42, 0.85), 0.025)
        k.box('lamp', 0.42, 0.13, 0.24, x, y + 0.36, 0.95)


def billboard(pic, w=8.4):
    """hoarding on legs: panel, lattice behind, catwalk and lamps; stands on a roof or on the `sg_mast`"""
    k = Sign('sg_bb_' + pic)
    h = min(w / ATLAS[pic]['aspect'], 5.4)
    w = h * ATLAS[pic]['aspect']
    y = 1.3
    k.box('dark', w, h, 0.16, 0, y, 0, 'f')
    k.pic(pic, w, h, 0, y, 0.081)
    k.frame('steel', w, h, y, 0.05, 0.13, 0.2)
    lamps(k, w, y + h + 0.1, 4)
    n = max(2, round(w / 2.4))
    for i in range(n + 1):
        x = -w / 2 + 0.3 + i * (w - 0.6) / n
        k.bar('rust', (x, 0, -0.18), (x, y + h * 0.95, -0.18), 0.06)
        k.bar('rust', (x, 0, -1.5), (x, y + h * 0.7, -0.2), 0.05)
        k.bar('rust', (x, 0, -1.5), (x, 0.05, 0.9), 0.06)
        if i < n:
            x2 = x + (w - 0.6) / n
            for a, b in (((x, y, -0.2), (x2, y + h * 0.9, -0.2)), ((x2, y, -0.2), (x, y + h * 0.9, -0.2)), ((x, 0.1, -0.18), (x2, y, -0.18))):
                k.bar('rust', a, b, 0.035)
    k.box('steel', w + 0.5, 0.07, 0.75, 0, y - 0.35, 0.6)
    for i in range(7):
        k.bar('steel', (-w / 2 - 0.2 + i * (w + 0.4) / 6, y - 0.3, 0.95), (-w / 2 - 0.2 + i * (w + 0.4) / 6, y + 0.35, 0.95), 0.022)
    k.bar('steel', (-w / 2 - 0.2, y + 0.35, 0.95), (w / 2 + 0.2, y + 0.35, 0.95), 0.025)
    return k


def mast():
    """the column under a roadside hoarding: put a sg_bb_ at y = 6"""
    k = Sign('sg_mast')
    k.box('concrete', 1.8, 0.5, 1.8, 0, 0, -0.3)
    k.tube('steel', 0.42, 0.4, 6.0, 0, -0.3, 14)
    k.box('steel', 6.4, 0.35, 0.4, 0, 5.75, -0.3)
    for s in (-1, 1):
        k.bar('steel', (s * 0.3, 4.6, -0.3), (s * 2.4, 5.8, -0.3), 0.1)
        k.box('steel', 0.3, 0.25, 2.4, s * 2.4, 5.8, -0.3)
    return k


def lightbox(pic, w, t=0.09):
    """flat against a wall, its back at z = 0, hung from y = 0 upwards"""
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    k.box('dark', w + 2 * t, h + 2 * t, 0.24, 0, -t, 0.18, 'f')
    k.pic(pic, w, h, 0, 0, 0.3)
    k.frame('steel', w, h, 0, 0.3, t, 0.1)
    for s in (-1, 1):
        for y in (h * 0.2, h * 0.8):
            k.box('rust', 0.12, 0.08, 0.1, s * w * 0.36, y, 0.03)
    return k


def blade(pic, w):
    """sticks out of a wall along +z and is read from both sides; hung from y = 0 upwards"""
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    z0 = 0.4
    k.m = Matrix.Rotation(PI / 2, 4, 'Y')  # drawn along x, then turned: x -> -z
    c = -(z0 + w / 2)
    k.box('steel', w + 0.14, h + 0.14, 0.2, c, -0.07, 0, 'fb')
    for s in (False, True):
        z = -0.1 if s else 0.1
        k.pic(pic, w, h, c, 0, z, s)
        k.frame('steel', w, h, 0, z, 0.07, 0.05, c)
    for y in (h * 0.15, h * 0.85):
        k.bar('rust', (0, y, 0), (-z0, y, 0), 0.035)
    k.box('rust', 0.06, h * 0.95, 0.16, -0.03, h * 0.03, 0)
    return k


def letters(pic, w):
    """solid letters on a roof frame, traced from the picture"""
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    u0, v0, u1, v1 = ATLAS[pic]['uv']
    y0, d = 1.0, 0.32
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions, cu.fill_mode, cu.extrude = '2D', 'BOTH', d / 2
    for q in ATLAS[pic]['loops']:
        s = cu.splines.new('POLY')
        s.points.add(len(q) - 1)
        s.points.foreach_set('co', [c for x, y in q for c in ((x - 0.5) * w, (1 - y) * h, 0, 1)])
        s.use_cyclic_u = True
    o = bpy.data.objects.new('c', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = o.to_mesh()
    for p in me.polygons:
        c = [me.vertices[i].co for i in p.vertices]
        if p.normal.z < -0.5:
            continue  # nobody sees their backs but the pigeons
        k.face([(v.x, v.y + y0, v.z + 0.3) for v in c], [(u0 + (v.x / w + 0.5) * (u1 - u0), v0 + v.y / h * (v1 - v0)) for v in c])
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    k.box('steel', w + 0.6, 0.22, 0.5, 0, y0 - 0.4, 0.1)
    n = max(3, round(w / 2.6))
    for i in range(n + 1):
        x = -w / 2 + i * w / n
        k.bar('dark', (x, 0, 0), (x, y0 + h * 0.92, 0), 0.05)
        k.bar('dark', (x, 0, -1.7), (x, y0 + h * 0.75, -0.03), 0.045)
    for f in (0.22, 0.55, 0.88):
        k.bar('dark', (-w / 2, y0 + h * f, 0), (w / 2, y0 + h * f, 0), 0.04)
    return k


def pylon(pic, w, side='steel', cap=0.35):
    """a building's own sign on the pavement, read from both sides"""
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    y0 = 1.5
    H = y0 + h + cap
    k.box('concrete', w + 1.0, 0.35, 1.3)
    k.box('pale' if side == 'steel' else side, w + 0.1, H - 0.35, 0.5, 0, 0.35, 0)
    for s in (-1, 1):
        k.box(side, 0.24, H - 0.6, 0.66, s * (w / 2 + 0.14), 0.35, 0)
        k.pic(pic, w, h, 0, y0, s * 0.27, s < 0)
        k.frame('steel', w, h, y0, s * 0.27, 0.05, 0.06)
    return k


def screen(pic, w=1.5):
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    k.box('concrete', w + 0.5, 0.18, 0.8)
    k.box('dark', w * 0.7, 0.75, 0.3, 0, 0.18, 0)
    k.box('dark', w + 0.24, h + 0.24, 0.3, 0, 0.9, 0)
    for s in (-1, 1):
        k.pic(pic, w, h, 0, 1.02, s * 0.156, s < 0)
    return k


def cloth(pic, w, sag=0.25, upright=False):
    """vinyl on ropes, both sides; hangs with its top edge at y = 0 and flutters towards +z"""
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    u0, v0, u1, v1 = ATLAS[pic]['uv']
    nx, ny = (4, 10) if upright else (16, 4)

    def at(i, j):
        a, b = i / nx, j / ny
        droop = sag * 4 * a * (1 - a)
        z = 0.12 * math.sin(a * 9 + b * 2.0) * (0.35 + 0.65 * b) + (0.10 * math.sin(b * 7) if upright else 0.16 * b * math.sin(a * 5 + 1))
        return (a - 0.5) * w, -b * h - droop, z

    for i in range(nx):
        for j in range(ny):
            q = [(i, j + 1), (i + 1, j + 1), (i + 1, j), (i, j)]
            uv = [(u0 + (u1 - u0) * a / nx, v1 - (v1 - v0) * b / ny) for a, b in q]
            p = [at(*c) for c in q]
            k.face(p, uv)
            k.face([(x, y, z - 0.015) for x, y, z in p][::-1], uv[::-1])
    r = 0.6 if upright else 2.2
    for s, i in ((-1, 0), (1, nx)):
        for j, dy in ((0, 0.35), (ny, -0.25)):
            x, y, z = at(i, j)
            k.bar('dark', (x, y, z), (x + s * r, y + (dy if not upright else 0), z), 0.018)
    return k


def arch(w=11.0):
    """entrance of a mall: a curved name board over two columns"""
    k = Sign('sg_arch')
    u0, v0, u1, v1 = ATLAS['arch']['uv']
    h = w / ATLAS['arch']['aspect']
    y0, n, bow = 4.6, 14, 1.5
    row = [((i / n - 0.5) * w, bow * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]
    for i in range(n):
        (xa, za), (xb, zb) = row[i], row[i + 1]
        ua, ub = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
        k.face([(xa, y0, za), (xb, y0, zb), (xb, y0 + h, zb), (xa, y0 + h, za)], [(ua, v0), (ub, v0), (ub, v1), (ua, v1)])
        k.paint([(xa, y0 + h, za + 0.1), (xb, y0 + h, zb + 0.1), (xb, y0 + h, -0.6), (xa, y0 + h, -0.6)], 'pale')
        k.paint([(xa, y0, -0.6), (xb, y0, -0.6), (xb, y0, zb), (xa, y0, za)], 'concrete')
        for y in (y0 - 0.12, y0 + h):
            k.bar('lamp', (xa, y + 0.06, za + 0.05), (xb, y + 0.06, zb + 0.05), 0.07)
    k.paint([(w / 2, y0, -0.6), (-w / 2, y0, -0.6), (-w / 2, y0 + h, -0.6), (w / 2, y0 + h, -0.6)], 'dark')
    for s in (-1, 1):
        k.box('concrete', 1.0, y0, 1.0, s * (w / 2 - 0.7), 0, 0)
        k.box('concrete', 1.3, 0.4, 1.3, s * (w / 2 - 0.7), 0, 0)
    return k


def street(pic, w=0.8):
    k = Sign('sg_' + pic)
    h = w / ATLAS[pic]['aspect']
    k.tube('steel', 0.04, 0, 2.3 + h, 0, -0.05, 6)
    k.box('steel', w, h, 0.03, 0, 2.3, 0, 'f')
    k.pic(pic, w, h, 0, 2.3, 0.016)
    return k


bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = material()
SIGNS = [
    *[billboard(p) for p in ('sky', 'thaitea', 'siamnet', 'skyville', 'net5g', 'noodles', 'metro', 'siamtea', 'smart5g', 'thanakit', 'cola')], mast(),
    *[lightbox(p, w, 0.14) for p, w in (('plaza', 7), ('grand', 8), ('galleria', 8), ('pratunam', 9), ('avenue', 10), ('center', 10), ('terrace', 10), ('commerce', 8.5), ('ratchada', 8.5), ('metropol', 7.5), ('roongruang', 8), ('krungsiam', 7), ('cinema', 7), ('hotel', 7))],
    *[lightbox(p, w) for p, w in (('gold', 3.6), ('kitchen', 3.6), ('maethong', 3.7), ('dental', 3.7), ('pharmacy', 3.6), ('massage', 2.6), ('cafe', 2.6), ('goldshop', 2.5), ('yaowarat', 3.2))],
    *[blade(p, 1.25) for p in ('p_dental', 'p_law', 'p_tutor', 'p_law2', 'p_tutor2', 'p_gold')],
    letters('l_tower', 13), letters('l_plaza', 11), letters('l_metro', 8.5), letters('l_city', 13),
    pylon('t_metropolis', 1.9), pylon('t_silom', 1.7, 'dark'), pylon('t_square', 2.3),
    cloth('sale', 6.5), cloth('festival', 7.5, 0.4), cloth('teabanner', 4.5), cloth('noodleflag', 1.5, 0, True),
    screen('screen1'), screen('screen2'), arch(), street('parking'), street('taxi'),
]
objs = [k.object() for k in SIGNS]
for o in objs:
    print(f'{o.name} {[round(x, 2) for x in o.dimensions]} {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris', flush=True)
os.makedirs(OUT, exist_ok=True)
for o in objs:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'signs.glb'), use_selection=True, export_yup=True)

# a picture of them all
x = y = row = 0.0
for o in objs:
    if x + o.dimensions.x > 62:
        x, y, row = 0.0, y - row - 2.0, 0.0
    lo = [min(v[i] for v in o.bound_box) for i in range(3)]
    o.location = (x - lo[0], -lo[1], y - lo[2] - o.dimensions.z)
    if o.name.startswith('sg_p_'):
        o.rotation_euler.z = PI / 2
        o.location.x = x
    x += max(o.dimensions.x, 1.6) + 1.2
    row = max(row, o.dimensions.z)
sc = bpy.context.scene
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type, cam.data.ortho_scale = 'ORTHO', 66
bottom = y - row
cam.location, cam.rotation_euler = (31, -60, bottom / 2 + 7.4), (math.radians(83), 0, 0)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.rotation_euler = 5, (0.8, 0.3, 0)
sc.collection.objects.link(cam)
sc.collection.objects.link(sun)
sc.camera = cam
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.35, 0.37, 0.4, 1)
sc.render.engine, sc.cycles.samples, sc.cycles.device = 'CYCLES', 16, 'CPU'
sc.render.resolution_x, sc.render.resolution_y = 1800, int(1800 * max(1, -bottom + 4) / 66)
sc.render.filepath = os.path.join(OUT, 'signs.png')
bpy.ops.render.render(write_still=True)
