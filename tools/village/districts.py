"""What makes one Thai district look unlike the next: facade modules (4 m x 3 m, any building is assembled from them),
vehicles, and each district's landmarks. See vkit.py for the axes. SETS: file name -> {piece name: builder}; the pieces
of a set share one texture. Long things run along x unless noted; vehicles and the ship point at +z."""
import math
import os

import bpy  # first: it brings bmesh and mathutils
from mathutils import Vector

from houses import wheel
from vkit import House

PI = math.pi
FONTS = [os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts', f) for f in ('leelawdb.ttf', 'LeelaUIb.ttf', 'tahomabd.ttf')]


def text(k, s, h, x=0.0, y=0.0, z=0.0, paint='sign_ink', deep=0.0, width=None):
    """real lettering, centred on x, `h` = size of the type; looks along +z"""
    path = next((f for f in FONTS if os.path.exists(f)), None)
    cu = bpy.data.curves.new('t', 'FONT')
    if path:
        cu.font = bpy.data.fonts.load(path, check_existing=True)
    cu.body, cu.size, cu.align_x, cu.resolution_u, cu.extrude = s, h, 'CENTER', 2, deep / 2
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = o.to_mesh()
    xs = [v.co.x for v in me.vertices] or [0]
    f = min(1.0, width / max(0.01, max(xs) - min(xs))) if width else 1.0
    k.quads(paint, [(x + v.co.x * f, y + v.co.y * f, z + v.co.z) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], var=0.5)
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)


def truss(k, paint, p, q, w, r=0.06, h=None, n=None):
    """square lattice beam from p to q"""
    p, q, h = Vector(p), Vector(q), h or w
    d = q - p
    L = d.length
    d.normalize()
    u = Vector((0, 1, 0)).cross(d)
    u = u.normalized() if u.length > 0.01 else Vector((1, 0, 0))
    v = d.cross(u)
    n = n or max(2, round(L / w))
    at = lambda i, a, b: p + d * (L * i / n) + u * (a * w / 2) + v * (b * h / 2)
    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for a, b in corners:
        k.bar(paint, r, at(0, a, b), at(n, a, b), 4)
    for i in range(n):
        for c in range(4):
            a, b = corners[c], corners[(c + 1) % 4]
            if i % 2:
                a, b = b, a
            k.bar(paint, r * 0.6, at(i, *a), at(i + 1, *b), 4)


def stairs(k, paint, p, q, w=0.9):
    """flight of steps with a hand rail from p up to q"""
    p, q = Vector(p), Vector(q)
    n = max(2, round((q.y - p.y) / 0.22))
    side = Vector((q.z - p.z, 0, p.x - q.x)).normalized() * (w / 2)
    yaw = math.atan2(q.x - p.x, q.z - p.z)
    for i in range(n):
        c = p.lerp(q, (i + 0.5) / n)
        with k.at(c.x, c.y, c.z, yaw):
            k.box(paint, w, 0.05, 0.3)
    for s in (-1, 1):
        k.bar(paint, 0.05, p + side * s, q + side * s, 4)
        k.bar(paint, 0.025, p + side * s + Vector((0, 0.95, 0)), q + side * s + Vector((0, 0.95, 0)), 4)


# ====================================================================== facade modules, 4 x 3 m, wall on z = 0
def _pilasters(k, h=3.0, paint='concrete'):
    for s in (-1, 1):
        k.box(paint, 0.16, h, 0.24, s * 1.92, 0, 0.04)


def m_shop_ground(name, seed, words, up, awning, door=False):
    k = House(name, seed)
    k.wall('plaster', 4, 3, [(-1.75, 0, 1.75, 2.45)], 0.2)
    if door:
        k.folding(0, 3.5, 2.45, 0.4)
    else:
        k.shutter(0, 3.5, 2.45, up)
    _pilasters(k)
    k.box('sign', 3.5, 0.5, 0.1, 0, 2.48, 0.2)
    text(k, words, 0.44, 0, 2.6, 0.262, width=3.2)
    if awning:
        k.awning(3.7, 1.15, 2.42, 0, 0.35, awning, valance=0.18)
    return k


def m_shop_floor(name, seed, kind):
    """an upper floor of a shophouse: a = steel cage, b = low wall and laundry, c = no balcony, hooded windows"""
    k = House(name, seed)
    if kind == 'c':
        holes = [(-1.6, 0.85, -0.2, 2.25), (0.35, 0.85, 1.6, 2.25)]
        k.wall('plaster_old', 4, 3, holes, 0.2)
        for a, b, c, d in holes:
            k.window(a, b, c - a, d - b, 'glass', hood=True, grille=True)
        k.ac(1.0, 0.1, 0, 0.9)
        k.downpipe(1.75, 0, 3)
    else:
        k.wall('plaster', 4, 3, [(-1.6, 0.75, 0.2, 2.3), (0.5, 0.05, 1.45, 2.3)], 0.2)
        k.window(-1.6, 0.75, 1.8, 1.55, 'glass')
        k.box('planks_light', 0.95, 2.25, 0.05, 0.97, 0.05, -0.1)
        k.box('concrete', 3.92, 0.14, 1.05, 0, -0.1, 0.5)
        if kind == 'a':
            with k.at(0, 0, 0.98):
                k.rail(3.86, 2.35, 'metal', 0.17)
            for s in (-1, 1):
                with k.at(s * 1.93, 0, 0.5, PI / 2):
                    k.rail(0.95, 2.35, 'metal', 0.2)
            k.slope(3.95, 0.75, 2.75, 2.4, 0.45, patch=0.4)
        else:
            k.box('plaster_old', 3.9, 0.85, 0.09, 0, 0.03, 0.98)
            k.box('concrete', 3.94, 0.06, 0.16, 0, 0.88, 0.98)
            k.cloth_line(3.1, 1.95, 0.62)
            k.pot(-1.5, 0.75, 0.8)
        k.ac(-1.2, 0.05, 0.22)
    _pilasters(k)
    k.box('concrete', 4, 0.12, 0.2, 0, 2.94, 0.06)
    return k


def m_side():
    """a gable wall nobody ever painted again"""
    k = House('side', 71)
    k.wall('plaster_old', 4, 3, [(-0.5, 1.0, 0.4, 2.0)], 0.15)
    k.window(-0.5, 1.0, 0.9, 1.0, 'glass', grille=True)
    k.downpipe(1.3, 0, 3)
    k.ac(-1.35, 1.0, 0, 0.9)
    return k


def m_tin_wall(name, seed, kind):
    """factory wall: a = sheet with a strip window, b = blocks below, sheet above, d = roller door"""
    k = House(name, seed)
    if kind == 'd':
        k.wall('tin_wall', 4, 3, [(-1.7, 0, 1.7, 2.7)], 0.2)
        k.shutter(0, 3.4, 2.7, 0.0)
        for s in (-1, 1):
            k.box('yellow', 0.12, 1.1, 0.12, s * 1.85, 0, 0.24)
        k.box('sign', 0.8, 0.8, 0.05, 1.0, 1.4, 0.0)
    elif kind == 'b':
        k.wall('blocks', 4, 1.2, (), 0.15)
        with k.at(0, 1.2, 0.03):
            k.wall('tin_wall', 4, 1.8, (), 0.1)
        k.box('metal', 4, 0.1, 0.12, 0, 1.16, 0.05)
    else:
        k.wall('tin_wall', 4, 3, [(-1.9, 1.9, 1.9, 2.6)], 0.12)
        k.box('glass', 3.8, 0.7, 0.03, 0, 1.9, -0.08)
        for i in range(5):
            k.box('metal', 0.06, 0.7, 0.08, -1.9 + i * 0.95, 1.9, -0.03)
    k.box('metal', 0.14, 3, 0.16, -2, 0, 0.05)
    k.box('metal', 4, 0.1, 0.1, 0, 2.92, 0.05)
    return k


def m_white(name, seed, kind):
    """hospital: a = ribbon window under a sun shade, b = open corridor with a rail, g = glass lobby"""
    k = House(name, seed)
    if kind == 'g':
        k.wall('white', 4, 3, [(-1.8, 0.05, 1.8, 2.6)], 0.25)
        k.box('glass', 3.6, 2.55, 0.03, 0, 0.05, -0.15)
        for i in range(5):
            k.box('steel', 0.07, 2.55, 0.08, -1.8 + i * 0.9, 0.05, -0.11)
        k.box('steel', 3.6, 0.07, 0.08, 0, 2.1, -0.11)
    elif kind == 'b':
        k.wall('white', 4, 3, [(-1.95, 0.05, 1.95, 2.6)], 1.4)
        k.box('white', 3.9, 2.6, 0.04, 0, 0, -1.5)
        for x in (-1.0, 1.0):
            k.box('planks_light', 0.9, 2.05, 0.05, x, 0.05, -1.45)
        k.box('white', 4, 0.95, 0.12, 0, 0.05, -0.02)
        k.box('steel', 4, 0.06, 0.06, 0, 1.08, 0)
    else:
        k.wall('white', 4, 3, [(-1.85, 0.95, 1.85, 2.35)], 0.18)
        k.box('glass', 3.7, 1.4, 0.03, 0, 0.95, -0.12)
        for i in range(5):
            k.box('steel', 0.06, 1.4, 0.07, -1.85 + i * 0.925, 0.95, -0.08)
        k.box('white', 4, 0.1, 0.75, 0, 2.42, 0.37)
        k.ac(-1.2, 0.12, 0, 0.9)
    k.box('white', 0.22, 3, 0.3, -2, 0, 0.1)
    k.box('white', 4, 0.16, 0.2, 0, 2.9, 0.06)
    return k


def m_glass(name, seed, shop=False):
    """downtown office floor: curtain wall between concrete fins"""
    k = House(name, seed)
    k.box('glass', 3.9, 3, 0.03, 0, 0, -0.05)
    for i in range(5):
        k.box('steel', 0.07, 3, 0.1, -2 + i, 0, 0)
    for y in (0, 1.0, 2.1):
        k.box('steel', 4, 0.07, 0.09, 0, y, 0)
    k.box('concrete', 4, 0.5, 0.35, 0, 2.5, 0.1)
    k.box('concrete', 0.35, 3, 0.45, -2, 0, 0.12)
    if shop:
        k.box('sign', 3.4, 0.6, 0.15, 0.1, 2.2, 0.35)
        text(k, 'ธนาคาร', 0.5, 0.1, 2.35, 0.43, width=3)
    return k


def m_bunker(name, seed, door=False):
    """blast-proof concrete panels"""
    k = House(name, seed)
    if door:
        k.wall('concrete', 4, 3, [(-1.0, 0, 1.0, 2.4)], 0.5)
        k.box('metal', 2, 2.4, 0.08, 0, 0, -0.35)
        for y in (0.4, 1.2, 2.0):
            k.box('steel', 1.9, 0.1, 0.06, 0, y, -0.28)
    else:
        k.wall('concrete', 4, 3, [(-1.1, 1.6, 1.1, 2.0)], 0.4)
        k.box('dark', 2.2, 0.4, 0.03, 0, 1.6, -0.35)
        k.box('concrete', 2.7, 0.16, 0.4, 0, 2.05, 0.15)
    for x in (-2, 0):
        k.box('dark', 0.05, 3 if x else 1.5, 0.02, x, 0, 0.005)
    for s in (-1.4, 1.4):
        k.box('plaster_old', 0.5, 3, 0.35, s, 0, 0.15, taper=(1, 0.3))
    return k


# ---------------------------------------------------------------------- roofs: 4 x 4 m units lying on y = 0
def r_slope(name, seed, paint, patch, sky=False):
    """corrugated slope, 4 m wide, ridge at z = 0, eaves at z = 4 (tilted by the game)"""
    k = House(name, seed)
    k.tin(4, 4, paint, patch=patch, wear=1.0 if patch > 0.2 else 0.4)
    if sky:
        with k.at(0.9, 0.07, 1.0):
            k.box('steel', 0.8, 0.03, 2.4, 0, 0, 1.0)
    k.box('wood_dark', 4, 0.1, 0.08, 0, -0.1, 3.95)
    return k


def r_ridge():
    k = House('r_ridge', 5)
    for s in (0, PI):
        with k.at(yaw=s, pitch=0.35):
            k.box('tin_new', 4.04, 0.03, 0.36, 0, 0.05, 0.17)
    return k


def r_end(name, paint):
    """gable end, 12 m wide and 3 m high, stretched to fit"""
    k = House(name, 6)
    k.tri_wall(paint, 12, 3)
    k.box('dark', 1.6, 0.9, 0.04, 0, 0.7, 0.01)
    for i in range(5):
        k.box('metal', 1.6, 0.06, 0.08, 0, 0.72 + i * 0.18, 0.04)
    return k


def r_shed():
    """the lean-to every flat roof in town has grown, with washing under it"""
    k = House('r_shed', 7)
    with k.at(0, 0, 0):
        k.slope(3.8, 3.9, 2.75, 2.2, -1.95, patch=0.4)
        for x in (-1.75, 1.75):
            for z, h in ((-1.8, 2.65), (1.8, 2.2)):
                k.box('metal', 0.07, h, 0.07, x, 0, z)
        k.box('blocks', 3.7, 2.4, 0.12, 0, 0, -1.85)
        k.box('tin_wall', 0.06, 2.2, 1.9, -1.8, 0, -0.9)
        k.cloth_line(3.2, 1.95, 1.4)
    return k


def r_tanks():
    k = House('r_tanks', 8)
    k.tank(-0.8, 0, 0, 0.6, 1.5, 0.9)
    k.tank(0.75, 0, 0.1, 0.55, 1.35, 0.9)
    k.bar('metal', 0.04, (-0.8, 0.15, 0.9), (1.8, 0.15, 0.9), 5)
    k.antenna(1.6, 0, -0.8, 3.0)
    k.dish(-1.7, 0, 0.6)
    return k


def r_stair():
    k = House('r_stair', 9)
    k.box('plaster_old', 2.6, 2.4, 3.2)
    k.box('concrete', 3.0, 0.14, 3.6, 0, 2.4, 0)
    k.box('planks_light', 0.9, 2.0, 0.05, 0.3, 0, 1.61)
    k.antenna(-1.0, 2.5, -1.0, 2.4)
    k.dish(0.9, 2.5, 0.5)
    return k


def r_vent():
    """turbine ventilator, the round thing on every factory roof"""
    k = House('r_vent', 10)
    k.cyl('steel', 0.3, -0.3, 0.45, 'y', n=12)
    k.lathe('steel', [(0.28, 0.45), (0.46, 0.6), (0.5, 0.8), (0.42, 1.0), (0.1, 1.1)], 14)
    for i in range(14):
        a = i / 14 * 2 * PI
        k.bar('dark', 0.014, (math.cos(a) * 0.45, 0.55, math.sin(a) * 0.45), (math.cos(a + 0.3) * 0.44, 1.0, math.sin(a + 0.3) * 0.44), 4)
    return k


def billboard():
    """roof or roadside hoarding: panel on a truss, lamps along its foot"""
    k = House('billboard', 12)
    k.box('sign', 8, 3.8, 0.16, 0, 1.6, 0)
    k.box('metal', 8.2, 0.1, 0.24, 0, 1.55, 0)
    k.box('metal', 8.2, 0.1, 0.24, 0, 5.4, 0)
    text(k, 'ข้าวหอมมะลิ', 1.15, -0.6, 3.6, 0.1, width=5.6)
    text(k, 'ลด 50%', 0.9, 1.7, 2.1, 0.1, 'red')
    k.lathe('white', [(0.95, 0), (0.95, 0.02)], 20, 'z', -2.7, 2.7, 0.085)
    for x in (-3.4, -1.1, 1.1, 3.4):
        k.bar('metal', 0.07, (x, 0, 0), (x, 5.4, -0.15), 5)
        k.bar('metal', 0.05, (x, 0, -1.9), (x, 4.6, -0.15), 5)
        k.bar('metal', 0.03, (x, 1.6, 0.1), (x, 1.5, 0.9), 4)
        k.box('white', 0.4, 0.12, 0.25, x, 1.45, 0.95)
    return k


# ====================================================================== vehicles, front to +z
def _lamps(k, x, y, z, back=None):
    for s in (-1, 1):
        k.box('white', 0.3, 0.16, 0.04, s * x, y, z)
        if back:
            k.box('red', 0.14, 0.26, 0.04, s * x, y, back)


def tuktuk():
    k = House('tuktuk', 21)
    wheel(k, 0, 0.25, 1.05, 0.25, 0.12)
    for s in (-1, 1):
        wheel(k, s * 0.52, 0.27, -0.85, 0.27, 0.15, False)
    # nose, floor, body tub
    k.prism('paint_a', [(1.38, 0.42), (1.42, 0.6), (1.22, 1.0), (0.98, 1.06), (0.9, 0.36), (1.2, 0.36)], 0.56, top_in=-0.06)
    k.box('metal', 0.9, 0.08, 1.9, 0, 0.32, 0.1)
    k.prism('paint_a', [(-1.4, 0.4), (-0.2, 0.34), (-0.2, 0.62), (-0.42, 0.95), (-1.4, 1.0)], 1.24)
    k.box('steel', 1.27, 0.07, 1.2, 0, 0.6, -0.82)
    k.box('dark', 1.05, 0.3, 0.75, 0, 0.8, -0.72)
    k.box('dark', 1.05, 0.5, 0.14, 0, 0.95, -1.15)
    k.box('dark', 0.5, 0.35, 0.4, 0, 0.4, 0.32)
    # canopy on a chromed frame
    for s in (-1, 1):
        k.bar('steel', 0.025, (s * 0.35, 1.0, 1.0), (s * 0.52, 1.72, 0.72), 6)
        k.bar('steel', 0.025, (s * 0.58, 0.6, -0.15), (s * 0.58, 1.72, -0.1), 6)
        k.bar('steel', 0.025, (s * 0.58, 0.95, -1.35), (s * 0.58, 1.72, -1.3), 6)
        k.bar('steel', 0.02, (s * 0.6, 0.98, -0.2), (s * 0.6, 0.98, -1.3), 5)
    k.prism('canvas_b', [(-1.45, 1.7), (0.85, 1.7), (0.95, 1.76), (0.5, 1.88), (-1.1, 1.9), (-1.48, 1.8)], 1.32, top_in=0.12)
    k.box('sign', 0.7, 0.16, 0.05, 0, 1.75, 0.95)
    with k.at(0, 1.05, 0.98, pitch=-0.38):
        k.box('glass', 0.82, 0.62, 0.02)
    k.bar('metal', 0.018, (-0.32, 1.1, 0.75), (0.32, 1.1, 0.75), 5)
    _lamps(k, 0.28, 0.72, 1.36, -1.42)
    return k


def _pickup(name, seed, kind):
    """1 t pickup, the car of the country: 'rack' = slatted cage full of sacks, 'song' = roofed benches (songthaew)"""
    k = House(name, seed)
    for z in (1.55, -1.45):
        for s in (-1, 1):
            wheel(k, s * 0.78, 0.36, z, 0.36, 0.24, False)
            k.pipe('steel', 0.2, 0.05, -0.02, 0.02, 'x', s * 0.9, 0.36, z, 10)
    k.box('dark', 1.5, 0.3, 4.6, 0, 0.3, 0)
    k.prism('paint_a', [(2.55, 0.45), (2.6, 0.7), (2.5, 0.98), (1.35, 1.1), (-0.35, 1.12), (-0.35, 0.42), (1.05, 0.42), (1.15, 0.72), (1.9, 0.72), (2.0, 0.42)], 1.78, top_in=0.05)
    k.prism('paint_a', [(1.35, 1.08), (0.62, 1.66), (-0.05, 1.7), (-0.35, 1.6), (-0.35, 1.08)], 1.66, top_in=0.14)
    for s in (-1, 1):
        with k.at(s * 0.79, 1.12, 0.4, roll=s * 0.2):
            k.prism('glass', [(0.75, 0.02), (0.2, 0.42), (-0.6, 0.44), (-0.62, 0.02)], 0.02)
        k.box('dark', 0.12, 0.16, 0.2, s * 0.98, 1.05, 1.05)
    with k.at(0, 1.13, 1.33, pitch=-0.9):
        k.box('glass', 1.4, 0.82, 0.02)
    k.box('metal', 1.7, 0.22, 0.14, 0, 0.42, 2.58)
    k.box('dark', 1.0, 0.18, 0.04, 0, 0.72, 2.57)
    _lamps(k, 0.7, 0.74, 2.56)
    # bed
    k.box('metal', 1.7, 0.06, 2.2, 0, 0.7, -1.5)
    for s in (-1, 1):
        k.box('paint_a', 0.07, 0.62, 2.2, s * 0.86, 0.5, -1.5)
    k.box('paint_a', 1.78, 0.6, 0.07, 0, 0.5, -2.6)
    _lamps(k, 0.8, 0.8, -2.65)
    k.box('white', 0.5, 0.14, 0.02, 0, 0.55, -2.65)
    if kind == 'rack':
        for x in (-0.84, 0.84):
            for i in range(5):
                k.box('metal', 0.05, 1.15, 0.05, x, 1.1, -0.45 - i * 0.53)
            for y in (1.35, 1.65, 1.95, 2.2):
                k.box('metal', 0.03, 0.08, 2.2, x, y, -1.5)
        for z in (-0.45, -2.57):
            for y in (1.35, 1.65, 1.95, 2.2):
                k.box('metal', 1.7, 0.08, 0.03, 0, y, z)
        for i in range(9):
            with k.at(-0.45 + (i % 2) * 0.85, 0.78 + (i // 6) * 0.3, -0.75 - (i % 3) * 0.7, k.rng.uniform(-0.2, 0.2)):
                k.lathe('bag', [(0.12, -0.42), (0.24, -0.3), (0.27, 0), (0.24, 0.3), (0.12, 0.42)], 8, 'x', 0, 0.2, 0)
    elif kind == 'song':
        for x in (-0.84, 0.84):
            for z in (-0.45, -1.5, -2.55):
                k.box('steel', 0.05, 1.2, 0.05, x, 1.1, z)
            k.box('dark', 0.35, 0.1, 2.1, x * 0.75, 1.0, -1.5)
            k.box('steel', 0.03, 0.05, 2.2, x, 1.6, -1.5)
        k.prism('paint_a', [(0.75, 2.24), (0.85, 2.3), (0.7, 2.42), (-2.6, 2.42), (-2.75, 2.24)], 1.8, top_in=0.1)
        k.box('sign', 1.5, 0.22, 0.05, 0, 2.42, 0.6)
        for x in (-0.5, 0, 0.5):
            k.box('metal', 0.04, 0.1, 2.6, x, 2.42, -1.1)
        k.box('metal', 1.3, 0.05, 0.35, 0, 0.4, -2.85)
    return k


def sixwheeler():
    """the painted six-wheel lorry: high slatted body, loaded with sacks under a tarpaulin"""
    k = House('truck6', 25)
    for z, xs in ((2.5, (0.95,)), (-1.7, (0.72, 1.0))):
        for x in xs:
            for s in (-1, 1):
                wheel(k, s * x, 0.48, z, 0.48, 0.25, False)
    k.box('dark', 1.0, 0.3, 7.0, 0, 0.6, -0.2)
    k.prism('paint_a', [(3.55, 0.6), (3.6, 1.35), (3.35, 2.4), (3.1, 2.55), (2.0, 2.55), (1.95, 0.6)], 2.15, top_in=0.08)
    with k.at(0, 1.45, 3.56, pitch=-0.22):
        k.box('glass', 1.8, 0.85, 0.02)
    for s in (-1, 1):
        k.box('glass', 0.02, 0.65, 0.8, s * 1.05, 1.5, 2.75)
        k.box('dark', 0.12, 0.35, 0.2, s * 1.25, 1.6, 3.4)
    k.box('steel', 2.2, 0.3, 0.15, 0, 0.5, 3.62)
    _lamps(k, 0.8, 0.95, 3.6)
    k.box('sign', 1.7, 0.35, 0.1, 0, 2.56, 3.0)
    k.box('wood', 2.35, 0.14, 5.4, 0, 1.05, -0.95)
    for s in (-1, 1):
        for i in range(8):
            k.box('metal', 0.07, 1.75, 0.07, s * 1.16, 1.15, 1.65 - i * 0.74)
        for y in (1.3, 1.65, 2.0, 2.35, 2.75):
            k.box('planks_light', 0.05, 0.2, 5.4, s * 1.15, y, -0.95)
    for z in (1.72, -3.62):
        for y in (1.3, 1.65, 2.0, 2.35, 2.75):
            k.box('planks_light', 2.3, 0.2, 0.05, 0, y, z)
    k.prism('canvas_b', [(1.6, 2.7), (1.3, 3.1), (0.2, 3.2), (-1.0, 3.05), (-2.4, 3.2), (-3.3, 3.0), (-3.6, 2.7)], 2.2, top_in=0.35)
    return k


def forklift():
    k = House('forklift', 26)
    for z, r in ((0.55, 0.34), (-0.75, 0.27)):
        for s in (-1, 1):
            wheel(k, s * 0.5, r, z, r, 0.22, False)
    k.prism('yellow', [(0.8, 0.35), (0.75, 0.7), (0.1, 0.72), (-0.2, 1.1), (-1.15, 1.1), (-1.25, 0.4)], 1.1)
    k.box('dark', 0.5, 0.45, 0.5, 0, 0.95, -0.35)
    for x in (-0.48, 0.48):
        k.bar('metal', 0.035, (x, 0.7, 0.62), (x, 2.1, 0.35), 5)
        k.bar('metal', 0.035, (x, 1.1, -0.95), (x, 2.1, -0.75), 5)
        k.box('metal', 0.1, 2.3, 0.14, x * 0.75, 0.1, 0.95)
        k.box('steel', 0.12, 0.05, 1.1, x * 0.6, 0.12, 1.55)
    for i in range(5):
        k.box('metal', 1.0, 0.04, 0.06, 0, 2.1, 0.35 - i * 0.27)
    k.box('metal', 0.9, 0.5, 0.05, 0, 0.3, 1.04)
    k.box('wood', 1.1, 0.12, 1.0, 0, 0.18, 1.6)
    k.box('canvas_b', 1.0, 0.8, 0.9, 0, 0.3, 1.6)
    return k


def apc():
    """eight-wheeled armoured carrier, burnt out"""
    k = House('apc', 27)
    for z in (2.35, 1.0, -0.75, -2.1):
        for s in (-1, 1):
            if z == 1.0 and s == 1:
                continue
            wheel(k, s * 1.15, 0.52, z, 0.52, 0.36, False)
    k.prism('olive', [(3.7, 1.15), (2.9, 1.75), (-3.3, 1.95), (-3.5, 1.2), (-3.0, 0.65), (2.9, 0.6)], 2.5, top_in=0.28)
    k.box('olive', 2.7, 0.08, 5.4, 0, 1.2, -0.1)
    with k.at(0.1, 1.85, 0.5, 0.7):
        k.lathe('olive', [(0.85, 0), (0.8, 0.3), (0.5, 0.55), (0.1, 0.6)], 10)
        k.cyl('metal', 0.06, 0.6, 2.8, 'z', 0, 0.3, 0, 8)
        k.box('metal', 0.3, 0.25, 0.5, 0.55, 0.35, 0.3)
    for x, z in ((-0.6, 2.2), (0.6, 2.2), (-0.55, -1.2), (0.55, -1.2)):
        with k.at(x, 1.85, z, 0, -0.9 if z < 0 and x > 0 else 0.0):
            k.box('metal', 0.6, 0.07, 0.6, 0, 0.0, 0)
    for s in (-1, 1):
        k.box('metal', 0.06, 0.3, 1.8, s * 1.3, 1.35, -1.6)
        k.box('white', 0.2, 0.15, 0.1, s * 0.85, 1.3, 3.45)
    k.box('white', 0.9, 0.35, 0.02, 0, 1.4, -3.45)
    return k


# ====================================================================== market
def tent():
    """3 x 3 m market tent over a table of goods"""
    k = House('tent', 31)
    for x in (-1.4, 1.4):
        for z in (-1.4, 1.4):
            k.box('metal', 0.05, 2.25, 0.05, x, 0, z)
    a, y = 1.6, 2.2
    P = [(-a, y, a), (a, y, a), (a, y, -a), (-a, y, -a), (0, 3.05, 0)]
    for i in range(4):
        j = (i + 1) % 4
        paint = 'canvas' if i % 2 else 'cloth_a'
        k.quads(paint, [P[i], P[j], P[4]], [(0, 1, 2)], [(0, 0), (3.2, 0), (1.6, 1.8)], var=0.4)
        q = [P[i], P[j], (P[j][0], y - 0.28, P[j][2]), (P[i][0], y - 0.28, P[i][2])]
        k.quads(paint, q, [(0, 3, 2, 1)], [(0, 0), (3.2, 0), (3.2, -0.3), (0, -0.3)], var=0.3)
    for z in (0.75, -0.8):
        k.box('wood', 2.5, 0.06, 0.8, 0, 0.75, z)
        for x in (-1.1, 1.1):
            k.box('metal', 0.04, 0.75, 0.6, x, 0, z)
        for i in range(5):
            with k.at(-0.98 + i * 0.49, 0.81, z, pitch=0.12):
                k.box('plastic' if i % 2 else 'wood', 0.44, 0.14, 0.62)
                for j in range(7):
                    k.lathe(('clay', 'leaf', 'cloth_b')[i % 3], [(0.02, 0), (0.07, 0.03), (0.06, 0.1), (0.02, 0.13)], 6, 'y', k.rng.uniform(-0.15, 0.15), 0.1, k.rng.uniform(-0.24, 0.24))
    return k


def tarp():
    """6 m of stalls under one patched tarpaulin on bamboo"""
    k = House('tarp', 32)
    for x in (-2.9, 0, 2.9):
        k.bar('wood', 0.045, (x, 0, 1.4), (x, 2.35, 1.4), 6)
        k.bar('wood', 0.045, (x, 0, -1.4), (x, 2.8, -1.4), 6)
    for i, x in enumerate((-2.0, 0.05, 2.1)):
        with k.at(x, 0, -1.55):
            k.awning(2.2, 3.2, 2.85, 0, 0.5, ('canvas_b', 'canvas', 'cloth_a')[i], valance=0.12)
    for i, x in enumerate((-2.0, 0.0, 2.0)):
        k.box('planks', 1.8, 0.7, 0.9, x, 0, 0.3)
        for j in range(4):
            k.box('plastic' if (i + j) % 2 else 'white', 0.4, 0.16, 0.7, x - 0.66 + j * 0.44, 0.7, 0.3)
    k.bar('metal', 0.012, (-2.9, 2.0, 0.9), (2.9, 2.0, 0.9), 4)
    for i in range(9):
        k.cloth(('cloth_a', 'cloth_b', 'cloth_c')[i % 3], -2.8 + i * 0.62, -2.3 + i * 0.62, 2.0, 0.7, 0.9)
    return k


def palm():
    k = House('palm', 33)
    R = k.rng
    pts = [(0, 0, 0), (0.1, 2.2, 0.05), (0.35, 4.4, 0.1), (0.75, 6.6, 0.1)]
    k.cable('wood', 0.15, pts, 8, 3)
    top = Vector(pts[-1])
    for i in range(15):
        a = i * 2.4
        l, up = R.uniform(2.1, 2.9), R.uniform(0.1, 1.1)
        c, s = math.cos(a), math.sin(a)
        mid = lambda t: top + Vector((c * l * t, up * math.sin(t * 2.2) - 1.5 * t * t, s * l * t))
        side = Vector((-s, 0, c))
        P, F = [], []
        for j in range(6):
            t = j / 5
            w = 0.36 * math.sin(PI * min(1, 0.12 + t * 0.9))
            m = mid(t)
            P += [m, m + side * w - Vector((0, w * 0.6, 0)), m - side * w - Vector((0, w * 0.6, 0))]
        for j in range(5):
            b = j * 3
            for q in ((b, b + 1, b + 4, b + 3), (b, b + 3, b + 5, b + 2)):
                F += [q, q[::-1]]
        k.quads('leaf', [tuple(p) for p in P], F)
    for i in range(4):
        k.lathe('leaf', [(0.05, 0), (0.14, 0.08), (0.13, 0.22), (0.04, 0.3)], 7, 'y', top.x + math.cos(i * 1.6) * 0.25, top.y - 0.4, top.z + math.sin(i * 1.6) * 0.25)
    return k


def tree():
    """a street tree with a flat rain-tree crown"""
    k = House('tree', 34)
    R = k.rng
    k.cable('wood_dark', 0.19, [(0, 0, 0), (0.05, 1.4, 0), (-0.1, 2.6, 0.1)], 7, 3)
    tips = []
    for i in range(7):
        a = i * 0.9 + R.uniform(-0.2, 0.2)
        r = R.uniform(1.3, 2.4)
        t = (math.cos(a) * r, R.uniform(3.7, 4.7), math.sin(a) * r)
        k.cable('wood_dark', 0.07, [(-0.1, 2.5, 0.1), (t[0] * 0.5, 3.3, t[2] * 0.5), t], 5, 3)
        tips.append(t)
    for t in tips + [(0, 5.0, 0)]:
        for i in range(48):
            c = Vector((t[0] + R.gauss(0, 0.62), t[1] + R.gauss(0.1, 0.3), t[2] + R.gauss(0, 0.62)))
            u = Vector((R.uniform(-1, 1), R.uniform(-0.45, 0.45), R.uniform(-1, 1))).normalized() * R.uniform(0.22, 0.42)
            w = u.cross(Vector((R.uniform(-0.4, 0.4), 1, R.uniform(-0.4, 0.4)))).normalized() * 0.2
            q = [tuple(p) for p in (c - u, c + w, c + u, c - w)]
            k.quads('leaf', q, [(0, 1, 2, 3), (3, 2, 1, 0)])
    return k


# ====================================================================== industrial estate
def oil_tank():
    k = House('oiltank', 41)
    r, h = 3.6, 5.6
    k.lathe('concrete', [(r + 0.35, 0), (r + 0.35, 0.18)], 32)
    prof = [(r, 0.18)]
    for i in range(1, 4):
        prof += [(r, h * i / 4 - 0.03), (r + 0.05, h * i / 4), (r, h * i / 4 + 0.03)]
    prof += [(r, h), (r + 0.08, h + 0.05), (r + 0.04, h + 0.1), (r * 0.5, h + 0.5), (0.3, h + 0.72)]
    k.lathe('steel_tank', prof, 32)
    k.cyl('metal', 0.3, h + 0.6, h + 1.0, 'y', n=10)
    n = 24
    for i in range(n):
        a = 0.2 + i * 0.075
        with k.at(math.cos(a) * (r + 0.42), 0.3 + i * h / n, -math.sin(a) * (r + 0.42), a):
            k.box('metal', 0.75, 0.05, 0.3)
            k.box('metal', 0.03, 1.0, 0.03, 0.36, 0, 0)
    for i in range(28):
        a = i / 28 * 2 * PI
        b = (i + 1) / 28 * 2 * PI
        p, q = [(math.cos(t) * (r - 0.05), h + 1.0, math.sin(t) * (r - 0.05)) for t in (a, b)]
        k.bar('metal', 0.025, p, q, 4)
        k.bar('metal', 0.02, (p[0], h, p[2]), p, 4)
    k.box('sign_ink', 0.02, 1.1, 2.6, r + 0.02, 2.6, 0)
    k.cyl('metal', 0.16, r - 0.2, r + 1.6, 'x', 0, 0.6, 1.0, 8)
    k.pipe('red', 0.3, 0.24, r + 0.9, r + 0.96, 'x', 0, 0.6, 1.0, 10)
    return k


def chimney():
    k = House('chimney', 42)
    k.lathe('concrete', [(1.7, 0), (1.6, 3), (1.15, 14), (0.95, 24), (1.05, 24.2), (1.05, 25), (0.8, 25), (0.8, 23.5)], 20)
    for y0, y1, r in ((17, 18.8, 1.1), (20.6, 22.4, 1.05)):
        k.lathe('red', [(r + 0.02, y0), (r - 0.03, y1)], 20, caps=False)
    for y, r in ((12, 1.23), (20, 1.04)):
        k.pipe('metal', r + 0.9, r, y, y + 0.08, 'y', n=16)
        for i in range(16):
            a, b = i / 8 * PI, (i + 1) / 8 * PI
            p, q = [(math.cos(t) * (r + 0.85), y + 1.0, math.sin(t) * (r + 0.85)) for t in (a, b)]
            k.bar('metal', 0.03, p, q, 4)
            k.bar('metal', 0.025, (p[0], y, p[2]), p, 4)
    k.bar('metal', 0.04, (1.75, 0, 0.2), (1.1, 24, 0.2), 4)
    k.bar('metal', 0.04, (1.75, 0, -0.2), (1.1, 24, -0.2), 4)
    return k


def process_tower():
    """distillation columns in a steel frame, wrapped in pipes"""
    k = House('process', 43)
    for x, z, r, h in ((-1.5, 0, 0.95, 15), (1.3, 0.6, 0.7, 11.5), (1.2, -1.6, 0.5, 9)):
        k.lathe('steel_tank', [(r + 0.15, 0), (r, 0.8), (r, h - 0.8), (r * 0.7, h - 0.2), (0.1, h)], 16, 'y', x, 0, z)
        for i in range(1, 5):
            k.pipe('metal', r + 0.06, r - 0.02, h * i / 5, h * i / 5 + 0.14, 'y', x, 0, z, 16)
    for x in (-3, 3):
        for z in (-3, 3):
            k.box('metal', 0.22, 10.5, 0.22, x, 0, z)
    for y in (3.4, 7, 10.4):
        for z in (-3, 3):
            k.box('metal', 6.2, 0.2, 0.16, 0, y, z)
            with k.at(0, y + 0.2, z):
                k.rail(6, 1.0, 'metal', 0.6)
        for x in (-3, 3):
            k.box('metal', 0.16, 0.2, 6.2, x, y, 0)
            with k.at(x, y + 0.2, 0, PI / 2):
                k.rail(6, 1.0, 'metal', 0.6)
        k.box('dark', 6, 0.05, 1.2, 0, y + 0.18, 2.4)
        k.box('dark', 1.2, 0.05, 6, -2.4 if y < 5 else 2.4, y + 0.18, 0)
    for a, b in (((-3, 0, 3), (3, 3.4, 3)), ((3, 3.4, 3), (-3, 7, 3)), ((3, 0, -3), (3, 3.4, 3)), ((3, 7, -3), (3, 3.4, 3))):
        k.bar('metal', 0.06, a, b, 4)
    stairs(k, 'metal', (-2.2, 0, 3.7), (2.4, 3.5, 3.7))
    stairs(k, 'metal', (2.4, 3.5, 4.5), (-2.2, 7.1, 4.5))
    k.cable('steel', 0.14, [(-1.5, 15, 0), (-0.4, 15.4, 0.3), (0.2, 12, 0.6), (0.2, 6, 0.8), (1.3, 4, 1.4)], 7, 4)
    k.cable('steel', 0.1, [(1.3, 11.5, 0.6), (2.2, 11.6, 0), (2.4, 8, -0.6), (1.2, 7, -1.6)], 6, 4)
    for z, r in ((1.6, 0.16), (2.1, 0.11), (-2.2, 0.18)):
        k.cyl('steel', r, -4.4, 3.4, 'x', 0, 1.1, z, 8)
    return k


def pipe_rack():
    """8 m of pipe bridge along x, clear of the ground"""
    k = House('piperack', 44)
    for x in (-3.8, 0.2):
        for z in (-1.3, 1.3):
            k.box('metal', 0.2, 4.4, 0.2, x, 0, z)
            k.box('concrete', 0.5, 0.3, 0.5, x, 0, z)
        for y in (3.0, 4.2):
            k.box('metal', 0.18, 0.2, 2.9, x, y, 0)
        k.bar('metal', 0.05, (x, 0.3, -1.3), (x, 3.0, 1.3), 4)
    for z in (-1.3, 1.3):
        k.box('metal', 8, 0.18, 0.14, 0, 4.2, z)
    for z, r, y, p in ((-1.0, 0.2, 3.4, 'steel'), (-0.45, 0.14, 3.34, 'yellow'), (0.0, 0.17, 3.37, 'steel_tank'), (0.55, 0.26, 3.46, 'steel'), (1.05, 0.12, 3.32, 'red'), (-0.8, 0.3, 4.7, 'steel_tank'), (0.0, 0.16, 4.56, 'steel'), (0.6, 0.2, 4.6, 'steel')):
        k.cyl(p, r, -4, 4, 'x', 0, y, z, 9)
        for x in (-2.0, 2.4):
            k.cyl('metal', r + 0.05, x, x + 0.1, 'x', 0, y, z, 9)
    return k


def silo():
    k = House('silo', 45)
    for i, x in enumerate((-2.0, 2.0)):
        for a in range(6):
            t = a / 6 * 2 * PI
            k.box('metal', 0.18, 2.6, 0.18, x + math.cos(t) * 1.6, 0, math.sin(t) * 1.6)
        k.lathe('steel_tank', [(0.25, 1.0), (1.75, 2.6)] + [(1.75 if j % 2 else 1.7, 2.6 + j * 0.55) for j in range(1, 14)] + [(1.75, 10.0), (0.3, 10.9)], 20, 'y', x)
    k.box('metal', 5.5, 0.12, 0.9, 0, 11.0, 0)
    with k.at(0, 11.1, 0.42):
        k.rail(5.5, 1.0, 'metal', 0.5)
    truss(k, 'metal', (4.4, 0, 0), (4.4, 11.6, 0), 0.9, 0.05)
    k.bar('steel', 0.22, (4.4, 11.4, 0), (-2.0, 11.4, 0), 8)
    return k


def mesh_fence():
    """3 m of chain link on concrete posts, barbed wire leaning out (+z)"""
    k = House('meshfence', 46)
    k.box('concrete', 3.02, 0.35, 0.16)
    k.box('concrete', 0.14, 2.3, 0.14, -1.45, 0, 0)
    k.bar('concrete', 0.05, (-1.45, 2.25, 0), (-1.45, 2.65, 0.35), 4)
    for y in (0.4, 1.3, 2.2):
        k.box('metal', 3.0, 0.045, 0.04, 0, y, 0)
    for i in range(3):
        k.bar('metal', 0.014, (-1.5, 2.35 + i * 0.13, 0.08 + i * 0.12), (1.5, 2.35 + i * 0.13, 0.08 + i * 0.12), 3)
    step = 0.27
    for i in range(-7, 12):
        for s in (-1, 1):
            x0 = -1.5 + i * step
            a, b = 0.0, 1.85
            xa, xb = (x0, x0 + b) if s > 0 else (x0 + b, x0)
            lo, hi = max(-1.5, min(xa, xb)), min(1.5, max(xa, xb))
            if hi - lo < 0.05:
                continue
            f = lambda x: 0.38 + (x - xa) / (xb - xa) * b
            k.bar('steel', 0.011, (lo, f(lo), 0), (hi, f(hi), 0), 3)
    return k


def container():
    """20 ft box, long side along z: doors at +z"""
    k = House('container', 47)
    W, H, L = 2.42, 2.58, 6.04
    for s in (-1, 1):
        for a in (-1, 1):
            k.box('metal', 0.16, H, 0.16, s * (W / 2 - 0.08), 0, a * (L / 2 - 0.08))
        for y in (0, H - 0.14):
            k.box('metal', 0.12, 0.14, L, s * (W / 2 - 0.06), y, 0)
    for y in (0, H - 0.12):
        for a in (-1, 1):
            k.box('metal', W, 0.12, 0.12, 0, y, a * (L / 2 - 0.06))
    n = 40
    for s in (-1, 1):
        pts, pat = [], []
        for i in range(n + 1):
            x = s * (W / 2 - (0.03 if i % 4 < 2 else 0.1))
            z = -L / 2 + 0.12 + i * (L - 0.24) / n
            for y in (0.12, H - 0.12):
                pts.append((x, y, z))
                pat.append((z, y))
        k.quads('cont', pts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) if s < 0 else (2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], pat, var=0.5)
    pts, pat = [], []
    for i in range(n + 1):
        z = -L / 2 + 0.1 + i * (L - 0.2) / n
        for x in (-W / 2 + 0.1, W / 2 - 0.1):
            pts.append((x, H - (0.03 if i % 4 < 2 else 0.08), z))
            pat.append((z, x))
    k.quads('cont', pts, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], pat, var=0.4)
    k.box('cont', W - 0.2, H - 0.2, 0.05, 0, 0.1, -L / 2 + 0.08)
    k.box('cont', W - 0.2, H - 0.2, 0.05, 0, 0.1, L / 2 - 0.08)
    for x in (-0.8, -0.35, 0.35, 0.8):
        k.cyl('steel', 0.025, 0.12, H - 0.12, 'y', x, 0, L / 2 - 0.02, 6)
    k.box('dark', 0.03, H - 0.25, 0.02, 0, 0.12, L / 2 - 0.05)
    k.box('white', 0.5, 0.3, 0.01, 0.6, 1.9, L / 2 - 0.05)
    return k


# ====================================================================== port
def rtg():
    """rubber-tyred gantry: rides along z, spans 15 m in x"""
    k = House('rtg', 51)
    X, Z, H = 7.6, 3.1, 13.0
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box('yellow', 0.7, H - 1.2, 0.6, sx * X, 1.2, sz * Z, taper=(0.8, 0.9))
            for d in (-0.75, 0.75):
                wheel(k, sx * X, 0.6, sz * Z + d, 0.6, 0.45, False)
        k.box('yellow', 0.8, 0.6, 9.0, sx * X, 1.0, 0)
        k.box('yellow', 0.6, 0.6, 6.6, sx * X, H - 0.7, 0)
        k.bar('yellow', 0.14, (sx * X, 1.6, -Z), (sx * X, 7.0, Z), 6)
    k.box('steel', 1.6, 2.0, 2.6, -X - 1.2, 1.6, 0)
    for sz in (-1, 1):
        k.box('yellow', 17.0, 1.1, 0.6, 0, H, sz * Z)
        with k.at(0, H + 1.1, sz * (Z + 0.25)):
            k.rail(17, 1.0, 'metal', 0.7)
    k.box('dark', 4.0, 0.8, 7.0, 1.6, H + 1.1, 0)
    k.box('steel', 2.4, 1.3, 3.0, 1.6, H + 1.9, 0)
    k.box('white', 1.5, 1.9, 1.5, 3.4, H - 2.4, 1.6)
    k.box('glass', 1.52, 0.9, 1.3, 3.4, H - 2.2, 1.6)
    for a in (-1, 1):
        for b in (-2.6, 2.6):
            k.bar('dark', 0.035, (1.6 + a * 0.8, H + 1.0, b * 0.7), (1.6 + a * 0.9, 7.9, b), 4)
    k.box('yellow', 2.4, 0.4, 6.0, 1.6, 7.5, 0)
    stairs(k, 'metal', (X + 0.9, 1.2, -3.2), (X + 0.9, 7.0, 2.6), 0.7)
    stairs(k, 'metal', (X + 1.6, 7.0, 2.6), (X + 1.6, H + 1, -3.2), 0.7)
    return k


def quay_crane():
    """ship-to-shore crane: rides along z, boom out over the water (+x)"""
    k = House('sts', 52)
    G, Z, H = 9.0, 5.0, 19.0
    P = 'paint_a'
    for x in (0, G):
        for sz in (-1, 1):
            k.box(P, 0.95, H, 0.95, x, 0.9, sz * Z, taper=(0.8, 0.8))
            k.box('dark', 0.8, 0.9, 3.6, x, 0, sz * Z)
        k.box(P, 0.8, 1.0, 2 * Z, x, 5.2, 0)
        k.box(P, 0.8, 0.8, 2 * Z, x, H, 0)
    for sz in (-1, 1):
        k.box(P, G, 0.8, 0.7, G / 2, 5.3, sz * Z)
        k.box(P, G, 0.8, 0.7, G / 2, H, sz * Z)
        k.bar(P, 0.22, (0, 6.0, sz * Z), (G, H, sz * Z), 6)
        # boom, back reach, apex and stays
        k.box(P, 40, 1.2, 0.5, 10, H + 0.8, sz * 1.5)
        k.bar(P, 0.3, (G, H, sz * Z), (G - 1.0, H + 11, sz * 0.7), 6)
        k.bar(P, 0.24, (0, H, sz * Z), (G - 1.0, H + 11, sz * 0.7), 6)
        k.bar(P, 0.12, (G - 1, H + 11, sz * 0.8), (20, H + 2, sz * 1.5), 5)
        k.bar(P, 0.12, (G - 1, H + 11, sz * 0.8), (28.5, H + 2, sz * 1.5), 5)
        k.bar(P, 0.12, (G - 1, H + 11, sz * 0.8), (-8, H + 2, sz * 1.5), 5)
        with k.at(10, H + 2, sz * 1.9):
            k.rail(40, 1.0, 'metal', 1.0)
    for i in range(11):
        k.box(P, 0.35, 0.4, 3.2, -9.5 + i * 3.9, H + 0.9, 0)
    k.box('white', 6, 2.6, 4.2, -5.5, H + 2.0, 0)
    k.box('tin_dark', 6.4, 0.2, 4.6, -5.5, H + 4.6, 0)
    k.box('dark', 3, 0.7, 3.4, 16, H + 0.2, 0)
    k.box('white', 1.6, 2.0, 1.6, 18, H - 1.9, 0.6)
    k.box('glass', 1.62, 0.9, 1.5, 18.03, H - 1.7, 0.6)
    for a in (-1, 1):
        for b in (-1, 1):
            k.bar('dark', 0.04, (16 + a, H + 0.2, b * 1.2), (16 + a, 11.6, b * 2.6), 4)
    k.box('yellow', 2.4, 0.4, 6.0, 16, 11.2, 0)
    stairs(k, 'metal', (-0.9, 0.5, -4), (-0.9, 9.5, 4), 0.8)
    stairs(k, 'metal', (-1.8, 9.5, 4), (-1.8, H, -4), 0.8)
    return k


def ship():
    """coastal container feeder, bow to +z, waterline at y = 0"""
    k = House('ship', 53)
    L, B, D = 29.0, 9.6, 3.3
    st = [(-L / 2, 0.78, 0.55), (-L / 2 + 2, 0.95, 0.85), (-L / 2 + 6, 1, 0.98), (L / 2 - 9, 1, 0.98), (L / 2 - 5, 0.86, 0.68), (L / 2 - 2, 0.5, 0.28), (L / 2, 0.06, 0.02)]
    rise = lambda z: D + (max(0, z - (L / 2 - 9)) / 9) ** 1.5 * 1.9
    for s in (-1, 1):
        P, pat = [], []
        for z, top, bot in st:
            y1 = rise(z)
            zz = z - (1.6 if z > L / 2 - 3 else 0)
            for y, w in ((-0.4, bot), (0.7, bot + (top - bot) * 0.35), (y1, top), (y1 + 0.75, top)):
                P.append((s * B / 2 * w, y, zz + (1.6 if y > 0.8 and z > L / 2 - 3 else 0)))
                pat.append((z, y))
        n = 4
        for lo, paint in ((0, 'red'), (1, 'hull'), (2, 'hull')):
            F = [(i * n + lo, (i + 1) * n + lo, (i + 1) * n + lo + 1, i * n + lo + 1) for i in range(len(st) - 1)]
            k.quads(paint, P, F, pat, var=0.5)  # each side its own points: Blender drops a face on the points of another
            k.quads(paint, P, [f[::-1] for f in F], pat, var=0.5)
    # the stem closes the gap between the two sides
    z, top, bot = st[-1]
    P = [(s * B / 2 * w, y, zz) for y, w, zz in ((-0.4, bot, z - 1.6), (0.7, bot + (top - bot) * 0.35, z - 1.6), (rise(z), top, z), (rise(z) + 0.75, top, z)) for s in (-1, 1)]
    for paint, i in (('red', 0), ('hull', 2), ('hull', 4)):
        k.quads(paint, P, [(i, i + 1, i + 3, i + 2)], var=0.5)
    P = []
    for z, top, _ in st:
        P += [(-B / 2 * top, rise(z), z), (B / 2 * top, rise(z), z)]
    k.quads('roof_slab', P, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(st) - 1)], [(p[0], p[2]) for p in P])
    a = st[0]
    k.quads('hull', [(-B / 2 * a[2], -0.4, a[0]), (B / 2 * a[2], -0.4, a[0]), (B / 2 * a[1], D + 0.75, a[0]), (-B / 2 * a[1], D + 0.75, a[0])], [(1, 0, 3, 2), (0, 1, 2, 3)])
    # house aft
    z0 = -L / 2 + 3.6
    for i, (w, h, d) in enumerate(((8.0, 2.4, 5.0), (7.2, 2.3, 4.4), (8.6, 2.2, 3.4))):
        y = D + i * 2.4
        k.box('white', w, h, d, 0, y, z0)
        k.box('white', w + 0.8, 0.12, d + 0.9, 0, y + h - 0.02, z0)
        with k.at(0, y + h + 0.1, z0 + d / 2 + 0.4):
            k.rail(w + 0.7, 0.9, 'white', 0.4)
        if i == 2:
            k.box('glass', w + 0.03, 0.85, d + 0.03, 0, y + 0.95, z0)
        else:
            for j in range(5):
                k.box('glass', 0.55, 0.55, d + 0.04, -w / 2 + 0.9 + j * (w - 1.8) / 4, y + 1.0, z0)
    k.lathe('hull', [(0.8, 0), (0.75, 2.6), (0.6, 2.7)], 12, 'y', 0, D + 7.2, z0 - 1.0)
    truss(k, 'white', (0, D + 7.2, z0 + 1), (0, D + 10.6, z0 + 1), 0.5, 0.05)
    k.box('white', 2.4, 0.12, 0.2, 0, D + 9.8, z0 + 1)
    # hatches and boxes on deck
    for i in range(3):
        z = -L / 2 + 10.2 + i * 6.3
        w = 7.4 if i < 2 else 5.0
        k.box('metal', w + 0.4, 0.9, 6.0, 0, D, z)
        for j in range(3 if i < 2 else 2):
            for t in range((2, 1, 1)[i] if j != 1 else (2, 2, 1)[i]):
                x = (j - (1 if i < 2 else 0.5)) * 2.5
                k.box(('cont', 'cont_b', 'cont_c')[(i + j + t) % 3], 2.4, 2.5, 5.9, x, D + 0.9 + t * 2.55, z)
                for q in range(9):
                    k.box('dark', 2.42, 0.03, 0.08, x, D + 0.95 + t * 2.55 + 2.48, z - 2.6 + q * 0.65)
    truss(k, 'white', (0, D + 1.6, L / 2 - 4.4), (0, D + 7.4, L / 2 - 4.4), 0.5, 0.05)
    for s in (-1, 1):
        k.cyl('metal', 0.4, -0.5, 0.5, 'x', s * 1.0, rise(L / 2 - 3.2) + 0.5, L / 2 - 3.4, 10)
    return k


def light_mast():
    k = House('lightmast', 54)
    k.box('concrete', 1.6, 0.9, 1.6)
    k.lathe('steel', [(0.3, 0.9), (0.14, 18.6)], 10)
    k.pipe('metal', 1.25, 1.15, 18.2, 18.35, 'y', n=14)
    for i in range(8):
        a = i / 8 * 2 * PI
        k.bar('metal', 0.03, (0, 18.5, 0), (math.cos(a) * 1.2, 18.3, math.sin(a) * 1.2), 4)
        with k.at(math.cos(a) * 1.45, 17.9, math.sin(a) * 1.45, -a + PI / 2, 0.7):
            k.box('white', 0.55, 0.5, 0.2)
    return k


def quay_edge():
    """4 m of quay wall along z; the water is on +x, 1.6 m of it below the coping is seen"""
    k = House('quay', 55)
    k.box('concrete', 1.4, 0.5, 4.02, -0.5, 0, 0)
    k.box('yellow', 0.3, 0.03, 4.0, 0.0, 0.5, 0)
    for z in (-1.3, 0.7):
        k.pipe('rubber', 0.55, 0.25, 0.2, 0.55, 'x', 0, 0.35, z, 14)
        k.bar('metal', 0.03, (0.3, 0.8, z), (-0.2, 0.52, z), 4)
    k.lathe('metal', [(0.28, 0.5), (0.2, 0.6), (0.18, 0.85), (0.32, 0.95), (0.3, 1.08), (0.1, 1.12)], 12, 'y', -0.6, 0, 1.6)
    return k


# ====================================================================== hospital
def _cross(k, s, x, y, z, paint='red', d=0.2):
    k.box(paint, s, s / 3, d, x, y + s / 3, z)
    k.box(paint, s / 3, s, d + 0.012, x, y, z)


def hospital_sign():
    """name board by the gate"""
    k = House('hospsign', 61)
    k.box('concrete', 7.6, 0.3, 1.4)
    k.box('white', 7.0, 2.1, 0.5, 0, 0.3, 0)
    k.box('white', 1.6, 3.1, 0.7, -2.9, 0.3, 0)
    _cross(k, 1.1, -2.9, 1.9, 0.33, d=0.08)
    text(k, 'โรงพยาบาล', 0.95, 0.65, 1.35, 0.27, 'dark', width=4.9)
    text(k, 'ประจำเขต', 0.5, 0.65, 0.65, 0.27, 'dark', width=4)
    return k


def roof_sign():
    """letters on the hospital's parapet"""
    k = House('hosproof', 62)
    _cross(k, 3.2, -7.0, 0.6, 0.0, d=0.4)
    text(k, 'โรงพยาบาล', 2.7, 1.6, 1.0, 0.0, 'dark', 0.3, width=12)
    k.box('metal', 16.5, 0.12, 0.12, 0, 0.5, -0.3)
    k.box('white', 13.2, 3.3, 0.08, 1.6, 0.4, -0.22)
    for i in range(8):
        x = -8 + i * 2.28
        k.bar('metal', 0.05, (x, 0, -0.3), (x, 3.6, -0.3), 4)
        k.bar('metal', 0.04, (x, 0, -1.7), (x, 2.8, -0.3), 4)
    return k


def porte_cochere():
    """emergency entrance: 10 x 7 m canopy, building side at z = 0"""
    k = House('portico', 63)
    for x in (-4.3, 4.3):
        for z in (1.0, 6.0):
            k.box('white', 0.6, 3.6, 0.6, x, 0, z)
            k.box('yellow', 0.75, 0.7, 0.75, x, 0, z)
    k.box('white', 10, 0.8, 7.2, 0, 3.6, 3.5)
    k.box('roof_slab', 9.4, 0.06, 6.6, 0, 4.4, 3.5)
    k.box('red', 10.04, 0.3, 7.24, 0, 3.8, 3.5)
    k.box('sign', 5.4, 0.95, 0.12, 0.6, 4.35, 7.1)
    text(k, 'ฉุกเฉิน', 0.8, 0.9, 4.6, 7.17, 'red', width=4)
    _cross(k, 1.0, -3.4, 4.4, 7.1, d=0.12)
    k.box('concrete', 9, 0.14, 3, 0, 0, 1.4)
    for x in (-2.4, 0, 2.4):
        k.box('white', 0.9, 0.06, 0.2, x, 3.55, 3.5)
    # a stretcher left in the lane
    with k.at(1.8, 0, 4.6, 0.5):
        k.box('steel', 0.65, 0.07, 1.9, 0, 0.75, 0)
        k.box('white', 0.6, 0.1, 1.8, 0, 0.82, 0)
        for a in (-0.28, 0.28):
            for b in (-0.75, 0.75):
                k.bar('metal', 0.025, (a, 0.05, b), (a, 0.75, b * 0.6), 4)
    return k


def booth():
    """guard box with a lifting barrier reaching out along +x"""
    k = House('booth', 64)
    k.box('concrete', 2.6, 0.18, 2.6)
    with k.at(0, 0.18, 0):
        k.box('white', 1.9, 1.0, 1.9)
        k.box('glass', 1.8, 1.05, 1.8, 0, 1.0, 0)
        for a in (-1, 1):
            for b in (-1, 1):
                k.box('white', 0.12, 1.1, 0.12, a * 0.89, 1.0, b * 0.89)
        k.box('tile', 2.9, 0.1, 2.9, 0, 2.05, 0)
        k.box('tile', 2.8, 0.75, 2.8, 0, 2.15, 0, taper=(0.1, 0.1))
    k.box('yellow', 0.4, 1.05, 0.4, 1.7, 0, 0.9)
    with k.at(1.7, 1.0, 0.9, roll=0.5):
        for i in range(7):
            k.box('red' if i % 2 else 'white', 0.7, 0.12, 0.08, 0.45 + i * 0.7, 0, 0)
    return k


def walkway():
    """4 m of covered way along x"""
    k = House('walkway', 65)
    for x in (-1.9, 1.9):
        for z in (-1.0, 1.0):
            k.box('white', 0.12, 2.5, 0.12, x, 0, z)
        k.box('white', 0.1, 0.12, 2.6, x, 2.45, 0)
    for s in (0, PI):
        with k.at(yaw=s):
            k.slope(4.05, 1.45, 3.0, 2.55, 0, paint='tin_new', patch=0.06, wear=0.3)
    k.box('concrete', 4.02, 0.1, 2.2)
    return k


def hedge():
    """3 m of clipped hedge in a concrete trough"""
    k = House('hedge', 66)
    R = k.rng
    k.box('concrete', 3.02, 0.35, 0.8)
    k.box('leaf', 2.9, 0.6, 0.55, 0, 0.3, 0)
    for i in range(260):
        f = R.random()
        x = R.uniform(-1.5, 1.5)
        y, z = (R.uniform(0.35, 0.95), R.choice([-1, 1]) * 0.3) if f < 0.55 else (0.93, R.uniform(-0.3, 0.3))
        c = Vector((x, y, z))
        u = Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1))).normalized() * R.uniform(0.08, 0.17)
        w = u.cross(Vector((R.uniform(-1, 1), 1, R.uniform(-1, 1)))).normalized() * 0.08
        k.quads('leaf', [tuple(p) for p in (c - u, c + w, c + u, c - w)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    return k


def flag_circle():
    """the round bed in front of every government building: flagpole, clipped shrubs, whitewashed kerb"""
    k = House('flagcircle', 67)
    R = k.rng
    k.pipe('white', 3.4, 3.1, 0, 0.42, 'y', n=36)
    k.lathe('dirt', [(3.15, 0.1), (3.15, 0.3)], 36)
    k.pipe('concrete', 1.3, 1.1, 0.3, 0.9, 'y', n=20)
    k.lathe('concrete', [(1.15, 0.3), (1.15, 0.8)], 20)
    for i in range(22):
        a = i / 22 * 2 * PI
        k.lathe('leaf', [(0.1, 0.25), (0.42, 0.45), (0.45, 0.75), (0.28, 0.98), (0.05, 1.02)], 7, 'y', math.cos(a) * 2.3, 0, math.sin(a) * 2.3, phase=R.uniform(0, 1))
    k.lathe('steel', [(0.09, 0.8), (0.05, 9.0), (0.1, 9.05), (0.02, 9.2)], 8)
    # the flag hangs in five bands
    for paint, y0, h in (('red', 7.2, 0.27), ('cloth_a', 7.47, 0.27), ('cloth_c', 7.74, 0.54), ('cloth_a', 8.28, 0.27), ('red', 8.55, 0.27)):
        n = 8
        P = [(0.06 + i * 0.27, y0 + h * r - i * 0.045, math.sin(i * 0.95) * 0.16) for r in (0, 1) for i in range(n + 1)]
        F = [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)]
        k.quads(paint, P, F, var=0.5)
        k.quads(paint, P, [f[::-1] for f in F], var=0.5)
    return k


# ====================================================================== downtown
def viaduct():
    """12 m of elevated railway along x on one pier"""
    k = House('viaduct', 71)
    Y = 9.2
    k.box('concrete', 2.0, 7.4, 1.5, 0, 0, 0)
    k.box('concrete', 2.0, 1.8, 3.0, 0, 7.4, 0, taper=(1, 2.1))
    k.box('concrete', 3.4, 0.5, 2.8)
    # box girder
    k.quads('concrete', [(x, y, z) for x in (-6, 6) for y, z in ((Y, -2.2), (Y, 2.2), (Y + 1.2, 4.3), (Y + 1.5, 4.3), (Y + 1.5, -4.3), (Y + 1.2, -4.3))],
            [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)])
    for s in (-1, 1):
        k.box('concrete', 12, 1.1, 0.2, 0, Y + 1.5, s * 4.2)
        k.box('metal', 12, 0.08, 0.28, 0, Y + 2.6, s * 4.2)
        for t in (-0.75, 0.75):
            k.box('plaster_old', 12, 0.16, 0.5, 0, Y + 1.5, s * 1.9 + t)
            k.box('dark', 12, 0.15, 0.08, 0, Y + 1.66, s * 1.9 + t)
        k.box('yellow', 12, 0.12, 0.12, 0, Y + 1.75, s * 0.5)
    k.box('dark', 0.05, 1.5, 8.6, 6, Y, 0)
    return k


def station():
    """24 m of station: platforms over the road, a long roof, stairs down both sides"""
    k = House('station', 72)
    Y = 9.2
    for x in (-6, 6):
        k.box('concrete', 1.8, 7.4, 1.6, x, 0, 0)
        k.box('concrete', 1.8, 1.8, 7.0, x, 7.4, 0, taper=(1, 1.9))
    k.box('concrete', 24, 1.2, 14, 0, Y, 0)
    for s in (-1, 1):
        k.box('white', 24, 1.2, 0.2, 0, Y + 1.2, s * 7)
        k.box('steel', 24, 1.0, 3.0, 0, Y + 1.5, s * 5.3)
        k.box('yellow', 24, 0.03, 0.3, 0, Y + 2.5, s * 4.0)
        for t in (-0.75, 0.75):
            k.box('dark', 24, 0.2, 0.1, 0, Y + 1.2, s * 1.9 + t)
        for i in range(5):
            x = -10 + i * 5
            k.box('steel', 0.3, 4.2, 0.3, x, Y + 2.4, s * 6.2)
            k.bar('steel', 0.12, (x, Y + 6.0, s * 6.2), (x, Y + 6.9, s * 1.5), 6)
        with k.at(0, 0, 0, 0 if s > 0 else PI):
            k.slope(25, 6.0, Y + 7.6, Y + 6.4, 1.6, paint='tin_new', patch=0.05, wear=0.2, sheet=1.6)
            k.box('sign', 5, 0.9, 0.12, 0, Y + 4.6, 7.0)
            text(k, 'สถานีกลาง', 0.7, 0, Y + 4.8, 7.07, width=4.4)
            stairs(k, 'metal', (9.5, 0.1, 8.4), (-2.5, Y + 1.2, 8.4), 1.9)
    return k


def train():
    """a two-car set, 20 m along x, stopped where the power went"""
    k = House('train', 73)
    for x in (-5.1, 5.1):
        k.box('dark', 9.4, 0.5, 2.3, x, 0, 0)
        k.box('white', 9.9, 2.7, 2.8, x, 0.45, 0, taper=(1, 0.9))
        k.box('red', 9.94, 0.35, 2.84, x, 0.75, 0)
        for i in range(8):
            k.box('glass', 0.9, 0.95, 2.76, x - 4.2 + i * 1.2, 1.6, 0)
        for dx in (-2.6, 2.6):
            k.box('steel', 2.2, 0.35, 1.7, x + dx, 3.1, 0)
        for i in range(3):
            k.box('steel', 1.2, 2.0, 2.86, x - 3 + i * 3, 0.55, 0)
    for s in (-1, 1):
        k.box('glass', 0.06, 1.1, 2.1, s * 10.06, 1.6, 0)
        k.box('white', 0.06, 0.25, 0.4, s * 10.07, 0.9, 0.8)
        k.box('white', 0.06, 0.25, 0.4, s * 10.07, 0.9, -0.8)
    k.box('dark', 0.5, 2.4, 2.2, 0, 0.6, 0)
    return k


def footbridge():
    """covered bridge over a 28 m road, stairs along z at both ends"""
    k = House('footbridge', 74)
    Y, X = 5.3, 15.4
    k.box('concrete', 2 * X + 2.4, 0.45, 2.4, 0, Y, 0)
    k.box('yellow', 2 * X, 0.2, 2.46, 0, Y + 0.05, 0)
    for s in (-1, 1):
        k.box('concrete', 0.9, Y, 0.9, s * X, 0, 0)
        with k.at(0, Y + 0.45, s * 1.15):
            k.rail(2 * X + 2.2, 1.1, 'metal', 0.3)
        for i in range(9):
            k.box('metal', 0.09, 2.5, 0.09, -X + i * X / 4, Y + 0.45, s * 1.12)
        with k.at(0, 0, 0, 0 if s > 0 else PI):
            k.slope(2 * X + 2.4, 1.5, Y + 3.5, Y + 2.95, 0, paint='tin_new', patch=0.15, sheet=1.4)
            k.box('sign', 6.5, 0.95, 0.07, -5, Y + 0.45, 1.2)
            text(k, 'กรุณาข้ามสะพานลอย', 0.55, -5, Y + 0.75, 1.25, width=6)
        for d in (-1, 1):
            stairs(k, 'concrete', (s * (X + 0.2), 0, d * 9.2), (s * (X + 0.2), Y + 0.3, d * 1.0), 1.7)
    return k


def median():
    """4 m of planted central reservation along z with a steel fence against jaywalkers"""
    k = House('median', 75)
    R = k.rng
    k.box('white', 1.2, 0.28, 4.02)
    for i in range(4):
        k.box('dark', 1.22, 0.2, 0.5, 0, 0.04, -1.5 + i)
    k.box('dirt', 0.9, 0.06, 4.0, 0, 0.27, 0)
    for i in range(6):
        k.lathe('leaf', [(0.08, 0.28), (0.26, 0.4), (0.25, 0.62), (0.05, 0.78)], 6, 'y', R.uniform(-0.12, 0.12), 0, -1.7 + i * 0.68)
    with k.at(0.42, 0.28, 0, PI / 2):
        k.rail(4, 0.85, 'steel', 0.25)
    return k


# ====================================================================== the Hive
def twall():
    """four blast walls, 6 m along x, one knocked askew"""
    k = House('twall', 81)
    for i in range(4):
        with k.at(-2.25 + i * 1.5, 0, k.rng.uniform(-0.05, 0.05), k.rng.uniform(-0.04, 0.04), k.rng.uniform(-0.02, 0.02) if i != 2 else 0.09):
            k.box('concrete', 1.44, 0.3, 1.3)
            k.box('concrete', 1.44, 0.45, 0.75, 0, 0.3, 0, taper=(1, 0.5))
            k.box('concrete', 1.44, 2.85, 0.3, 0, 0.7, 0, taper=(1, 0.7))
            for a in (-0.4, 0.4):
                k.box('dark', 0.12, 0.12, 0.34, a, 3.2, 0)
    text(k, 'ห้ามเข้า', 0.8, -0.7, 1.7, 0.2, 'red', width=2.6)
    for i in range(14):
        a = -3 + i * 0.43
        k.pipe('steel', 0.3, 0.285, -0.02, 0.02, 'x', a, 3.85, 0, 10)
    return k


def watchtower():
    k = House('watchtower', 82)
    H = 6.6
    for x in (-1.3, 1.3):
        for z in (-1.3, 1.3):
            k.bar('metal', 0.1, (x * 1.35, 0, z * 1.35), (x, H, z), 5)
    for y0, y1 in ((0, 3.2), (3.2, 6.4)):
        f = lambda y: 1.3 * (1.35 - 0.35 * y / H)
        for s in (-1, 1):
            k.bar('metal', 0.05, (-f(y0), y0, s * f(y0)), (f(y1), y1, s * f(y1)), 4)
            k.bar('metal', 0.05, (s * f(y0), y0, f(y0)), (s * f(y1), y1, -f(y1)), 4)
    k.box('wood_dark', 3.7, 0.18, 3.7, 0, H, 0)
    for a in range(4):
        with k.at(0, H + 0.18, 0, a * PI / 2):
            k.box('metal', 3.6, 1.05, 0.08, 0, 0, 1.76)
            for i in range(6):
                k.bag(-1.5 + i * 0.6, 1.05, 1.72, k.rng.uniform(-0.1, 0.1), 0.62, 0.2, 0.36)
            k.box('wood_dark', 0.12, 2.3, 0.12, 1.75, 0, 1.75)
    with k.at(0, 0, 1.8):
        k.gable(3.6, 3.6, H + 2.45, 0.8, 0.45, 'x', wall='tin_wall', patch=0.3)
    k.lathe('white', [(0.05, 0), (0.26, 0.1), (0.28, 0.35)], 12, 'z', 1.2, H + 1.65, 1.9)
    for s in (-0.2, 0.2):
        k.bar('metal', 0.03, (s, 0, 2.6), (s, H + 0.6, 1.85), 4)
    for i in range(18):
        t = i / 18
        k.bar('metal', 0.02, (-0.2, H * t + 0.2, 2.6 - 0.75 * t), (0.2, H * t + 0.2, 2.6 - 0.75 * t), 4)
    return k


def radar_bunker():
    """concrete dome with a radar dish, entrance at +z"""
    k = House('bunker', 83)
    prof = [(5.6, 0), (5.5, 1.0)] + [(5.4 * math.cos(a * PI / 2 / 8), 1.0 + 3.0 * math.sin(a * PI / 2 / 8)) for a in range(8)] + [(0.3, 4.02)]
    k.lathe('concrete', prof, 32)
    for i in range(12):
        a = i / 12 * 2 * PI
        with k.at(math.sin(a) * 5.45, 0, math.cos(a) * 5.45, a):
            if i:
                k.box('plaster_old', 0.7, 1.6, 0.9, 0, 0, 0, taper=(1, 0.3))
    k.box('concrete', 3.6, 2.9, 3.0, 0, 0, 5.2)
    k.box('dark', 2.2, 2.2, 0.05, 0, 0, 6.72)
    for s in (-1, 1):
        with k.at(s * 1.15, 0, 6.8, s * 1.0):
            k.box('metal', 1.1, 2.2, 0.14, s * 0.5, 0, 0)
        k.box('concrete', 0.6, 2.4, 3.2, s * 2.0, 0, 7.6, taper=(1, 0.7))
    k.cyl('metal', 0.8, 3.9, 4.9, 'y', n=14)
    k.box('metal', 1.6, 0.4, 1.2, 0, 4.9, 0)
    for s in (-1, 1):
        k.box('metal', 0.2, 1.8, 0.6, s * 0.9, 5.2, 0)
    with k.at(0, 6.8, 0.2, 0.6, -0.55):
        r = 3.0
        k.lathe('steel', [(0.1, 0), (r * 0.5, 0.18), (r * 0.8, 0.5), (r, 0.85), (r * 0.99, 0.95), (r * 0.78, 0.6), (r * 0.48, 0.28), (0.1, 0.1)], 26, 'z', caps=False)
        for i in range(12):
            a = i / 12 * 2 * PI
            k.bar('metal', 0.04, (0, 0, -0.35), (math.cos(a) * r * 0.9, math.sin(a) * r * 0.9, 0.64), 4)
        for a in (0.5, 2.6, 4.7):
            k.bar('metal', 0.035, (math.cos(a) * r * 0.8, math.sin(a) * r * 0.8, 0.55), (0, 0, 2.0), 4)
        k.box('dark', 0.35, 0.35, 0.35, 0, -0.17, 2.0)
    return k


def radio_mast():
    k = House('radiomast', 84)
    k.box('concrete', 1.8, 0.6, 1.8)
    truss(k, 'metal', (0, 0.6, 0), (0, 22, 0), 0.95, 0.06)
    k.bar('metal', 0.04, (0, 22, 0), (0, 25, 0), 5)
    for y, a in ((12, 0.4), (15, 2.6), (18.5, 1.2), (20, 4.4)):
        with k.at(0, y, 0, a):
            k.lathe('white', [(0.1, 0.5), (0.8, 0.62), (0.85, 1.0), (0.1, 1.05)], 14, 'z')
    for i in range(3):
        a = i / 3 * 2 * PI + 0.4
        for y in (13, 21):
            k.bar('dark', 0.025, (0, y, 0), (math.cos(a) * 7, 0, math.sin(a) * 7), 3)
        k.box('concrete', 0.8, 0.5, 0.8, math.cos(a) * 7, 0, math.sin(a) * 7)
    return k


def hangar():
    """arched aircraft shelter, 15 m wide, 16 m deep, mouth at z = 0"""
    k = House('hangar', 85)
    R, D, n = 7.5, 16.0, 18
    f = lambda i: (math.cos(PI - i / n * PI) * R, math.sin(i / n * PI) * R * 0.86)
    m = 10
    for j in range(m):
        z0, z1 = -j * D / m, -(j + 1) * D / m
        for i in range(n):
            (xa, ya), (xb, yb) = f(i), f(i + 1)
            paint = 'tin_rust' if k.rng.random() < 0.16 else 'tin_dark' if k.rng.random() < 0.3 else 'tin'
            u = i * 1.2
            for s in ((0, 1, 2, 3), (3, 2, 1, 0)):
                k.quads(paint, [(xa, ya, z0), (xb, yb, z0), (xb, yb, z1), (xa, ya, z1)], [s], [(z0 * 3, u), (z0 * 3, u + 1.2), (z1 * 3, u + 1.2), (z1 * 3, u)])
    for j in range(6):
        for i in range(n):
            k.bar('metal', 0.09, (*[c * 1.012 for c in f(i)], -j * D / 5), (*[c * 1.012 for c in f(i + 1)], -j * D / 5), 4)
    P = [(*f(i), -D) for i in range(n + 1)]
    k.quads('tin_wall', P, [tuple(range(n + 1)), tuple(range(n, -1, -1))])
    for x, w in ((-5.9, 2.6), (5.6, 3.0)):
        k.box('tin_wall', w, 4.4, 0.12, x, 0, 0.1)
    k.box('dark', 14.6, 0.04, D - 0.2, 0, 0.0, -D / 2)
    return k


def growth():
    """what the nest puts up: pods in a web of tendrils, about 5 m across"""
    k = House('growth', 86)
    R = k.rng
    for i in range(9):
        a, d = i * 2.4, 0.35 + i * 0.24
        s = R.uniform(0.6, 1.35) * (1.25 - i * 0.07)
        with k.at(math.cos(a) * d, 0, math.sin(a) * d, a, R.uniform(-0.25, 0.25), R.uniform(-0.25, 0.25), (s, s, s)):
            k.lathe('flesh', [(0.75, -0.1), (0.85, 0.25), (0.72, 0.8), (0.42, 1.35), (0.3, 1.6), (0.36, 1.72), (0.22, 1.7), (0.1, 1.4)], 11, phase=R.uniform(0, 1))
            for j in range(5):
                b = j / 5 * 2 * PI
                k.cable('flesh', 0.05, [(math.cos(b) * 0.85, 0.1, math.sin(b) * 0.85), (math.cos(b + 0.3) * 0.75, 0.8, math.sin(b + 0.3) * 0.75), (math.cos(b + 0.5) * 0.36, 1.6, math.sin(b + 0.5) * 0.36)], 5, 4)
    for i in range(16):
        a = i / 16 * 2 * PI + R.uniform(-0.15, 0.15)
        l = R.uniform(1.9, 3.2)
        b = a + R.uniform(-0.5, 0.5)
        k.cable('flesh', R.uniform(0.06, 0.15), [(math.cos(a) * 0.8, 0.45, math.sin(a) * 0.8), (math.cos(a) * l * 0.55, R.uniform(0.15, 0.6), math.sin(a) * l * 0.55), (math.cos(b) * l * 0.85, 0.06, math.sin(b) * l * 0.85), (math.cos(b + 0.25) * l, 0.02, math.sin(b + 0.25) * l)], 6, 5)
    return k


# ====================================================================== the river (Mission 0's Chao Phraya-style stretch)
def _hull(k, L, B, st, rise, paints, bottom=-0.3):
    """open hull, waterline y = 0, bow to +z. st: (z, top width, bottom width) as fractions of B; rise(z) = sheer
    height. paints: (below the chine, above it). Both faces of each side, like the ship: it is open on top."""
    for s in (-1, 1):
        P, pat = [], []
        for z, top, bot in st:
            for y, w in ((bottom, bot), (0.18, bot + (top - bot) * 0.55), (rise(z), top)):
                P.append((s * B / 2 * w, y, z))
                pat.append((z, y))
        for lo, paint in ((0, paints[0]), (1, paints[1])):
            F = [(i * 3 + lo, (i + 1) * 3 + lo, (i + 1) * 3 + lo + 1, i * 3 + lo + 1) for i in range(len(st) - 1)]
            k.quads(paint, P, F, pat, var=0.5)
            k.quads(paint, P, [f[::-1] for f in F], pat, var=0.5)
    # transom and the bottom boards
    z, top, bot = st[0]
    T = [(-B / 2 * bot, bottom, z), (B / 2 * bot, bottom, z), (B / 2 * top, rise(z), z), (-B / 2 * top, rise(z), z)]
    k.quads(paints[1], T, [(0, 1, 2, 3), (3, 2, 1, 0)], [(p[0], p[1]) for p in T])
    P = []
    for z, _, bot in st[:-1]:
        P += [(-B / 2 * bot * 1.05, bottom + 0.16, z), (B / 2 * bot * 1.05, bottom + 0.16, z)]
    k.quads('planks_light', P, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(st) - 2)], [(p[0], p[2]) for p in P])
    # gunwale capping along the sheer
    for s in (-1, 1):
        for a, b in zip(st[:-1], st[1:]):
            k.bar('wood_dark', 0.045, (s * B / 2 * a[1], rise(a[0]) + 0.03, a[0]), (s * B / 2 * b[1], rise(b[0]) + 0.03, b[0]), 5)


def longtail(name='longtail', seed=61, canopy=True):
    """เรือหางยาว: narrow plank hull with a swept-up bow hung with garlands, a car engine on a pivot at the stern and
    the long shaft trailing to the propeller"""
    k = House(name, seed)
    L, B = 9.0, 1.45
    st = [(-L / 2, 0.82, 0.45), (-L / 2 + 0.8, 0.95, 0.58), (-1.5, 1, 0.62), (1.2, 0.98, 0.58), (L / 2 - 2.2, 0.72, 0.3), (L / 2 - 0.9, 0.32, 0.08), (L / 2, 0.03, 0.02)]
    rise = lambda z: 0.5 + (max(0.0, z - (L / 2 - 3.2)) / 3.2) ** 2 * 0.95
    _hull(k, L, B, st, rise, ('wood_dark', 'planks'))
    # a painted stripe under the gunwale
    for s in (-1, 1):
        for a, b in zip(st[1:-2], st[2:-1]):
            k.bar('red', 0.03, (s * (B / 2 * a[1] + 0.01), rise(a[0]) - 0.1, a[0]), (s * (B / 2 * b[1] + 0.01), rise(b[0]) - 0.1, b[0]), 4)
    # bow post with cloth garlands
    k.bar('wood', 0.05, (0, rise(L / 2) - 0.05, L / 2 - 0.02), (0, rise(L / 2) + 0.42, L / 2 + 0.12), 6)
    for i, paint in enumerate(('red', 'yellow', 'cloth_a', 'red')):
        with k.at(0, rise(L / 2) + 0.05 + i * 0.09, L / 2 - 0.05 - i * 0.02, roll=k.rng.uniform(-0.3, 0.3)):
            k.box(paint, 0.22, 0.05, 0.06)
    # thwarts, floorboards
    for z in (-2.6, -1.2, 0.3, 1.8):
        k.box('planks_light', B * 0.9, 0.05, 0.28, 0, 0.36, z)
    k.box('planks_light', B * 0.55, 0.03, 5.2, 0, -0.1, -0.3)
    # the engine on its post, the shaft and propeller
    k.cyl('wood_dark', 0.08, 0.2, 0.75, x=0, z=-L / 2 + 0.45, n=8)
    with k.at(0, 0.95, -L / 2 + 0.45, pitch=0.22):
        k.box('metal', 0.42, 0.42, 0.75)
        k.box('dark', 0.36, 0.12, 0.5, 0, 0.27, 0)
        k.box('steel', 0.3, 0.22, 0.16, 0.0, 0.08, 0.45)
        k.cyl('rubber', 0.1, -0.12, 0.12, 'x', 0.27, 0.05, -0.1, n=10)
        k.bar('steel', 0.03, (0, 0.05, 0.38), (0, 0.55, 1.3), 6)  # the tiller
    k.bar('steel', 0.035, (0, 0.82, -L / 2 + 0.1), (0, -0.25, -L / 2 - 3.3), 8)
    with k.at(0, -0.28, -L / 2 - 3.35):
        for a in (0.0, 2.1, 4.2):
            with k.at(roll=a):
                k.box('steel', 0.05, 0.22, 0.04, 0, 0.1, 0)
    if canopy:
        for z in (-2.2, 1.3):
            for s in (-1, 1):
                k.bar('steel', 0.02, (s * 0.62, 0.45, z), (s * 0.6, 1.55, z), 5)
        k.box('canvas', 1.4, 0.03, 3.9, 0, 1.56, -0.45)
    return k


def longtail_open():
    return longtail('longtail_open', 62, canopy=False)


def riverbus():
    """เรือด่วน: long low hull, an open-sided cabin on posts under a flat roof, rows of benches, a flag at the stern"""
    k = House('riverbus', 63)
    L, B = 15.0, 3.3
    st = [(-L / 2, 0.86, 0.6), (-L / 2 + 1.2, 0.98, 0.76), (-2, 1, 0.8), (L / 2 - 4.5, 0.97, 0.72), (L / 2 - 2.2, 0.7, 0.36), (L / 2 - 0.8, 0.3, 0.08), (L / 2, 0.03, 0.02)]
    rise = lambda z: 0.85 + (max(0.0, z - (L / 2 - 4)) / 4) ** 2 * 0.55
    _hull(k, L, B, st, rise, ('hull', 'white'))
    for s in (-1, 1):
        for a, b in zip(st[:-2], st[1:-1]):
            k.bar('red', 0.07, (s * (B / 2 * a[1] + 0.02), rise(a[0]) - 0.25, a[0]), (s * (B / 2 * b[1] + 0.02), rise(b[0]) - 0.25, b[0]), 4)
        # rubbing strake of old tyres along the side
        for z in (-5.2, -2.6, 0.0, 2.6):
            with k.at(s * (B / 2 + 0.06), 0.5, z, PI / 2):
                k.pipe('rubber', 0.3, 0.2, -0.09, 0.09, 'z', n=12)
    zc, lc = -1.2, 9.6
    k.box('planks_light', B * 0.92, 0.06, lc + 1.5, 0, 0.55, zc)
    # cabin: posts, a low wall, the roof with a lip
    for i in range(7):
        z = zc - lc / 2 + i * lc / 6
        for s in (-1, 1):
            k.box('steel', 0.08, 1.75, 0.08, s * (B / 2 - 0.2), 0.58, z)
    for s in (-1, 1):
        k.box('white', 0.05, 0.55, lc, s * (B / 2 - 0.18), 0.6, zc)
    k.box('paint_a', B - 0.02, 0.14, lc + 0.7, 0, 2.2, zc)
    k.box('white', B - 0.2, 0.1, lc + 0.5, 0, 2.34, zc)
    k.box('white', B - 0.6, 0.35, 1.6, 0, 2.45, zc + lc / 2 - 1.2)  # wheelhouse top
    with k.at(0, 1.25, zc + lc / 2 + 0.02):
        k.box('glass', B - 0.5, 0.75, 0.03)
    for i in range(6):
        for s in (-1, 1):
            k.box('plastic', 1.05, 0.08, 0.42, s * 0.7, 1.0, zc - lc / 2 + 1.4 + i * 1.3)
            k.box('plastic', 1.05, 0.45, 0.06, s * 0.7, 1.25, zc - lc / 2 + 1.2 + i * 1.3)
    k.bar('steel', 0.025, (0, 0.9, -L / 2 + 0.3), (0, 2.6, -L / 2 + 0.2), 6)
    k.box('cloth_b', 0.02, 0.4, 0.6, 0, 2.35, -L / 2 - 0.1)
    return k


def pier():
    """ท่าเรือ: a plank deck on piles out from the embankment (x from 0 to 8.5, front to -z), with a Thai sala at the
    end, tyre fenders and a rail on the river sides"""
    k = House('pier', 64)
    W, D = 8.5, 4.2
    k.box('planks_light', W, 0.14, D, W / 2, 0.36, 0)
    for x in [0.4 + i * 1.9 for i in range(5)]:
        for z in (-D / 2 + 0.2, D / 2 - 0.2):
            k.cyl('wood_dark', 0.13, -1.2, 0.36, x=x, z=z, n=8)
    k.box('wood_dark', W, 0.2, 0.16, W / 2, 0.2, -D / 2 + 0.08)
    k.box('wood_dark', W, 0.2, 0.16, W / 2, 0.2, D / 2 - 0.08)
    for z in (-D / 2, D / 2):
        for x in (2.2, 4.6, 7.0):
            with k.at(x, 0.15, z):
                k.pipe('rubber', 0.32, 0.2, -0.1, 0.1, 'z', n=12)
    with k.at(W / 2 + 0.4, 0.43, -D / 2 + 0.05):
        k.rail(W - 1.6, 0.9, 'metal', 0.3)
    # the sala: four posts, a two-tier Thai gable
    sx = W - 1.9
    with k.at(sx, 0, D / 2 - 0.3):
        for x in (-1.5, 1.5):
            for z in (-0.3, -3.3):
                k.box('wood', 0.16, 2.6, 0.16, x, 0.43, z)
        k.box('planks_light', 3.4, 0.08, 3.4, 0, 0.47, -1.8)
        k.gable(3.6, 3.6, 3.0, 1.3, over=0.5, ridge='z', wall='planks_gray', paint='tin')
        for s in (-1, 1):
            k.box('planks', 0.08, 0.4, 3.0, s * 1.5, 0.85, -1.8)  # bench backs
            k.box('planks_light', 0.4, 0.06, 3.0, s * 1.3, 0.9, -1.8)
        k.box('sign', 2.6, 0.6, 0.06, 0, 2.55, -0.18)
    return k


SETS = {
    'modules': {
        'shop_g1': lambda: m_shop_ground('shop_g1', 101, 'ร้านขายยา', 0.0, 'canvas'),
        'shop_g2': lambda: m_shop_ground('shop_g2', 102, 'ข้าวมันไก่', 0.7, 'canvas_b'),
        'shop_g3': lambda: m_shop_ground('shop_g3', 103, 'ซ่อมรถ', 0.0, None),
        'shop_g4': lambda: m_shop_ground('shop_g4', 104, 'ร้านทอง', 0.0, 'canvas', True),
        'shop_a': lambda: m_shop_floor('shop_a', 105, 'a'),
        'shop_b': lambda: m_shop_floor('shop_b', 106, 'b'),
        'shop_c': lambda: m_shop_floor('shop_c', 107, 'c'),
        'side': m_side,
        'wh_a': lambda: m_tin_wall('wh_a', 108, 'a'),
        'wh_b': lambda: m_tin_wall('wh_b', 109, 'b'),
        'wh_d': lambda: m_tin_wall('wh_d', 110, 'd'),
        'hp_a': lambda: m_white('hp_a', 111, 'a'),
        'hp_b': lambda: m_white('hp_b', 112, 'b'),
        'hp_g': lambda: m_white('hp_g', 113, 'g'),
        'of_a': lambda: m_glass('of_a', 114),
        'of_g': lambda: m_glass('of_g', 115, True),
        'bk_a': lambda: m_bunker('bk_a', 116),
        'bk_d': lambda: m_bunker('bk_d', 117, True),
    },
    'roofs': {
        'r_slope': lambda: r_slope('r_slope', 3, 'tin', 0.3),
        'r_slope_new': lambda: r_slope('r_slope_new', 4, 'tin', 0.08, True),
        'r_ridge': r_ridge,
        'r_end_tin': lambda: r_end('r_end_tin', 'tin_wall'),
        'r_end_wood': lambda: r_end('r_end_wood', 'planks_gray'),
        'r_shed': r_shed,
        'r_tanks': r_tanks,
        'r_stair': r_stair,
        'r_vent': r_vent,
        'billboard': billboard,
    },
    'vehicles': {
        'tuktuk': tuktuk,
        'pickup': lambda: _pickup('pickup', 22, 'plain'),
        'pickup_rack': lambda: _pickup('pickup_rack', 23, 'rack'),
        'songthaew': lambda: _pickup('songthaew', 24, 'song'),
        'truck6': sixwheeler,
        'forklift': forklift,
        'apc': apc,
    },
    'market': {'tent': tent, 'tarp': tarp, 'palm': palm, 'tree': tree},
    'industrial': {'oiltank': oil_tank, 'chimney': chimney, 'process': process_tower, 'piperack': pipe_rack, 'silo': silo, 'meshfence': mesh_fence, 'container': container},
    'harbor': {'rtg': rtg, 'sts': quay_crane, 'ship': ship, 'lightmast': light_mast, 'quay': quay_edge},
    'hospital': {'hospsign': hospital_sign, 'hosproof': roof_sign, 'portico': porte_cochere, 'booth': booth, 'walkway': walkway, 'hedge': hedge, 'flagcircle': flag_circle},
    'downtown': {'viaduct': viaduct, 'station': station, 'train': train, 'footbridge': footbridge, 'median': median},
    'river': {'longtail': longtail, 'longtail_open': longtail_open, 'riverbus': riverbus, 'pier': pier},
    'hive': {'twall': twall, 'watchtower': watchtower, 'bunker': radar_bunker, 'radiomast': radio_mast, 'hangar': hangar, 'growth': growth},
}
