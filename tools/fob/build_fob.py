"""Builds the FOB's own props with Blender's Python module: gabions, sandbags, squad tents, the burn barrel.

    pip install bpy
    python tools/fob/build_fob.py <out dir> [gabions bags tents barrel] [--fast]
    sh tools/fob/compress.sh <out dir>          # into public/models/src/fob

Game axes: metres, +Y up. Each set becomes one <set>.glb (one node per variant) with a baked colour texture:
paint x ambient occlusion. Gabions and tents are painted with Tawan's pictures (public/assets/textures/fob).
The drone sees about 17 pixels per metre, so folds, sags and ropes are modelled deeper and thicker than life.
--fast skips the bake, to check shapes."""
import math
import os
import random
import sys

import bpy  # first: it brings mathutils
import numpy as np
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
PICTURES = os.path.join(HERE, '..', '..', 'public', 'assets', 'textures', 'fob')
args = [a for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]) if not a.startswith('--')]
FAST = '--fast' in sys.argv
OUT = os.path.abspath(args[0])
os.makedirs(OUT, exist_ok=True)
PI = math.pi
sin, cos = math.sin, math.cos


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def n3(x, y, z=0.0):
    return noise.noise(Vector((x, y, z)))


# paint -> colour, or a picture; `tint` per point darkens or lightens it
PAINT = {
    'barrier': 'barrier_wall', 'canvas': 'tent_canvas',
    'liner': (0.30, 0.25, 0.17), 'dirt': (0.10, 0.082, 0.058), 'burlap': (0.30, 0.255, 0.165),
    'steel': (0.16, 0.158, 0.15), 'rust': (0.12, 0.062, 0.036), 'char': (0.022, 0.02, 0.019), 'ember': (1.0, 0.82, 0.5),
    'wood': (0.26, 0.19, 0.12), 'rope': (0.36, 0.32, 0.24), 'dark': (0.02, 0.02, 0.02), 'brick': (0.17, 0.09, 0.06),
}
SMOOTH_NOISE = {'liner': 26, 'dirt': 17, 'burlap': 22, 'steel': 12, 'rust': 9, 'wood': 14, 'brick': 20}


class Shape:
    def __init__(self, name, seed=1):
        self.name, self.R = name, random.Random(seed)
        self.v, self.f, self.uv, self.tint, self.mat, self.paints = [], [], [], [], [], []
        self.m = Matrix()

    def put(self, paint, pts, faces, uv=None, tint=None, flip=False):
        if paint not in self.paints:
            self.paints.append(paint)
        b, k = len(self.v), self.paints.index(paint)
        for i, p in enumerate(pts):
            q = self.m @ Vector(p)
            self.v.append((q.x, -q.z, q.y))
            self.uv.append(uv[i] if uv else (p[0], p[1]))
            self.tint.append(tint[i] if isinstance(tint, list) else (1.0 if tint is None else tint))
        for f in faces:
            self.f.append([b + i for i in (f[::-1] if flip else f)])
            self.mat.append(k)

    def grid(self, paint, nu, nv, fn, flip=False, close=False):
        """fn(u, v) -> (point, uv, tint), u and v 0..1; faces look along dP/du x dP/dv"""
        pts, uv, tint = [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                p, q, t = fn(i / nu, j / nv)
                pts.append(p), uv.append(q), tint.append(t)
        w = nu + 1
        self.put(paint, pts, [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nv) for i in range(nu)], uv, tint, flip)

    def tube(self, paint, path, r, n=6, tint=1.0, caps=True):
        P = [Vector(p) for p in path]
        pts, faces = [], []
        up = None
        for i, c in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            up = d.orthogonal().normalized() if up is None else (up - d * up.dot(d)).normalized()
            w = d.cross(up)
            rr = r(i / (len(P) - 1)) if callable(r) else r
            pts += [c + (up * cos(k / n * 2 * PI) + w * sin(k / n * 2 * PI)) * rr for k in range(n)]
        for a in range(len(P) - 1):
            faces += [(a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k) for k in range(n)]
        if caps:
            faces += [tuple(range(n))[::-1], tuple((len(P) - 1) * n + k for k in range(n))]
        self.put(paint, pts, faces, None, tint)

    def box(self, paint, w, h, d, at=(0, 0, 0), rot=(0, 0, 0), tint=1.0):
        keep = self.m
        self.m = keep @ Matrix.Translation(at) @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[2], 4, 'Z')
        p = [(x * w / 2, y * h / 2, z * d / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        self.put(paint, p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], None, tint)
        self.m = keep

    def clod(self, paint, c, r, tint=1.0):
        """lump of earth or coal"""
        t = (1 + 5 ** 0.5) / 2
        ico = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
        fs = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        self.put(paint, [tuple(c[i] + q[i] / 1.9 * r * self.R.uniform(0.65, 1.15) * (0.7 if i == 1 else 1) for i in range(3)) for q in ico], fs, None, tint)

    def object(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.v, [], self.f)
        uv = me.uv_layers.new(name='pat')
        idx = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', idx)
        uv.data.foreach_set('uv', np.array(self.uv, np.float32)[idx].ravel())
        me.attributes.new('tint', 'FLOAT', 'POINT').data.foreach_set('value', self.tint)
        me.polygons.foreach_set('material_index', self.mat)
        me.polygons.foreach_set('use_smooth', [True] * len(self.f))
        me.update()
        me.set_sharp_from_angle(angle=0.75)
        for p in self.paints:
            me.materials.append(bpy.data.materials.get('f_' + p) or paint_material(p))
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


# ------------------------------------------------------------------------------------------------ gabions
W, H = 1.06, 1.37


def gabion(name, seed, torn):
    """wire basket with a cloth liner: sides swollen by the fill, rim out of shape, liner folded over it, open top.
    Stands in walls (any side may show) and in stacks of two. `torn` = sides (0..3) whose liner hangs loose."""
    s = Shape(name, seed)
    R = s.R
    dents = [(R.uniform(0, 2 * PI), R.uniform(0.02, 0.075)) for _ in range(3)]

    def rim(a):
        """height of the rim round the basket"""
        return H - 0.02 - sum(d * max(0, cos(a - c)) ** 6 for c, d in dents) + 0.02 * n3(cos(a) * 2, sin(a) * 2, seed)

    def side(k, u, v):
        t = u - 0.5
        a = k * PI / 2
        at = a + math.atan2(t, 0.5)
        y = v * rim(at)
        belly = 0.095 * max(0, cos(PI * t)) ** 0.6 * sin(PI * min(1, 0.08 + v * 0.98)) ** 0.8 * (1.15 - 0.55 * v)
        x, z = cos(a), sin(a)
        lump = 0.035 * n3(t * 3.4 + k * 7, v * 3.6, seed) * cos(PI * t)
        lean = 0.02 * n3(k * 3.1, v * 1.2, seed + 5)
        o = W / 2 - 0.02 + belly + lump + lean
        return Vector((x * o - z * t * W * 0.99, y, z * o + x * t * W * 0.99)), belly + lump

    for k in range(4):
        q = (k + seed) % 4

        def fn(u, v, k=k, q=q):
            p, b = side(k, u, v)
            tint = (0.72 + 0.42 * smooth(0, 0.09, b)) * (0.62 + 0.38 * smooth(0, 0.3, v)) * 1.12
            return p, (((q & 1) + 0.008 + (1 - u) * 0.984) / 2, ((q >> 1) + 0.008 + v * 0.984) / 2), tint
        s.grid('barrier', 14, 14, fn, flip=True)
        # corner post and its coil, its top end sticking out
        a = (k + 0.5) * PI / 2
        r = W / 2 * 1.37
        x, z = cos(a) * r, sin(a) * r
        up = R.choice([0.02, 0.05, 0.13])
        s.tube('steel', [(x, 0, z), (x, H * 0.5, z), (x, H - 0.02, z), (x + R.uniform(-0.05, 0.05), H + up, z + R.uniform(-0.05, 0.05))], 0.02, 5, 0.75)
    # liner rolled over the rim: a soft light line that the drone sees from above
    path = []
    for i in range(41):
        k, t = divmod(i / 10, 1)
        p, _ = side(int(k) % 4, t, 1)
        c = Vector((p.x, 0, p.z)) * 0.975
        path.append((c.x, p.y + 0.012, c.z))
    s.tube('liner', path, lambda t: 0.036 + 0.012 * n3(t * 23, seed), 7, 1.1, caps=False)

    # the fill: heaped, slumped away from one side, with stones and clods
    low = R.uniform(0, 2 * PI)

    def fill(u, v):
        x, z = (u - 0.5) * W * 0.97, (v - 0.5) * W * 0.97
        edge = max(abs(u - 0.5), abs(v - 0.5)) * 2
        y = H - 0.055 + 0.075 * (1 - edge ** 2) + 0.045 * n3(x * 3, z * 3, seed) + 0.025 * n3(x * 9, z * 9, seed) - 0.05 * max(0, (x * cos(low) + z * sin(low)) / 0.5)
        return (x, y, z), (x, z), 0.75 + 0.55 * (1 - edge) + 0.8 * n3(x * 6, z * 6, seed + 3)
    s.grid('dirt', 13, 13, fill, flip=True)
    for _ in range(11):
        x, z = R.uniform(-0.42, 0.42), R.uniform(-0.42, 0.42)
        s.clod('dirt', (x, fill(x / W + 0.5, z / W + 0.5)[0][1] + 0.008, z), R.uniform(0.025, 0.062), R.uniform(1.2, 2.4))
    # torn liner hanging out of the wire
    for k in torn:
        u0, w0, l0 = R.uniform(0.2, 0.45), R.uniform(0.22, 0.34), R.uniform(0.28, 0.5)

        def flap(u, v, k=k):
            p, _ = side(k, u0 + w0 * u * (1 - 0.35 * v), 0.97 - l0 * v)
            o = Vector((cos(k * PI / 2), 0, sin(k * PI / 2))) * (0.025 + 0.07 * v + 0.022 * sin(u * 8 + v * 3))
            return p + o + Vector((0, 0.05 * v * n3(u * 5, seed), 0)), (u, v), 1.05 - 0.35 * v + 0.12 * sin(u * 8)
        s.grid('liner', 6, 6, flap)
    return s


# ------------------------------------------------------------------------------------------------ sandbags
def bag(name, seed, tone):
    """filled bag, 0.62 x 0.15 x 0.36: square corners with ears, sewn end, hollows where others lay on it"""
    s = Shape(name, seed)
    R = s.R
    L, B, T = 0.325, 0.187, 0.158
    hollow = [(R.uniform(-0.6, 0.6), R.uniform(-0.5, 0.5), R.uniform(0.012, 0.03)) for _ in range(2)]

    def pt(u, v, top):
        x, z = u * 2 - 1, v * 2 - 1
        ear = (x * x * z * z) ** 2
        full = max(0, (1 - abs(x) ** 3.4) * (1 - abs(z) ** 2.8)) ** 0.5
        px = x * L * (0.93 + 0.09 * ear - 0.03 * z * z) + 0.012 * n3(z * 2, seed)
        pz = z * B * (1 - 0.13 * smooth(0.55, 1, abs(x)) + 0.17 * ear) + 0.014 * n3(x * 1.7, seed + 9)
        if top:
            y = 0.045 + (T - 0.045) * full
            y -= sum(d * math.exp(-((x - a) ** 2 * 5 + (z - b) ** 2 * 3)) for a, b, d in hollow)
            y += full * 0.013 * n3(x * 3, z * 2.4, seed)
            y += 0.009 * sin(z * 10 + seed) * smooth(0.5, 0.85, abs(x)) * (1 - smooth(0.85, 1, abs(x)))
        else:
            y = 0.045 * (1 - full ** 0.7)
        seam = 1 - 0.55 * math.exp(-((abs(x) - 0.84) / 0.035) ** 2)
        t = tone * seam * (0.55 + 0.6 * full) * (1 + 0.55 * n3(x * 2.1, z * 1.6, seed + 4))
        return (px, y, pz), (px, pz), t
    s.grid('burlap', 14, 8, lambda u, v: pt(u, v, True), flip=True)
    s.grid('burlap', 8, 4, lambda u, v: pt(u, v, False))
    return s


# ------------------------------------------------------------------------------------------------ squad tent
def tent(name, seed, tarp):
    """canvas squad tent, 3.5 x 4.1 m, ridge along z, door at -z. Two poles hold the ridge, ropes hold the eaves;
    everything between them hangs."""
    s = Shape(name, seed)
    R = s.R
    z0, z1, half = -1.85, 2.25, 1.75
    ridge, eave = 2.55, 1.5
    ties = 4  # bays between eave ropes
    PIC = 3.2

    def bay(w, n):
        return abs(sin(w * n * PI))

    def roof(sd, t, w):
        """t: 0 ridge, 1 eave; w: 0 front, 1 back"""
        z = z0 - 0.12 + (z1 - z0 + 0.24) * w
        hang = bay(w, ties)
        y = ridge + (eave - ridge) * t
        y -= 0.13 * bay(w, 2) ** 1.4 * (1 - 0.6 * t)  # ridge sags between its poles
        pull = 0.17 * sin(PI * min(1, t * 1.02)) * (0.45 + 0.55 * bay(w, 2))
        y -= pull + 0.1 * hang ** 1.3 * t ** 2
        # creases fan out from every rope
        near = min(abs(w * ties - round(w * ties)), 0.5)
        crease = 0.032 * cos(near * 26) * math.exp(-near * 5) * smooth(0.15, 1, t) + 0.03 * n3(w * 5 + sd, t * 2.2, seed)
        y += crease
        x = sd * (half + 0.16) * t * (1 - 0.035 * hang * t)
        return Vector((x, y, z)), crease, pull

    offs = R.uniform(0, 1)
    for sd in (-1, 1):
        def fn(u, w, sd=sd):
            p, c, pull = roof(sd, u, w)
            L = 2.1 * u
            damp = 1 - 0.28 * smooth(0.1, 0.5, n3(w * 3 + sd * 4, u * 2, seed + 2)) - 0.9 * pull * u
            return p, (p.z / PIC + offs, 0.12 + sd * 0.02 + L / PIC), max(0.45, damp + 7 * c + 0.16 * (1 - smooth(0, 0.08, u)))
        s.grid('canvas', 14, 40, fn, flip=sd > 0)

        def valance(u, w, sd=sd):
            p, _, _ = roof(sd, 1, w)
            f = sin(w * 44 + seed) * 0.022 + 0.02 * n3(w * 20, seed)
            return p + Vector((sd * (0.012 + f * u), -0.21 * u - 0.03 * u * bay(w, 13), 0)), (p.z / PIC + offs, 0.8 + u * 0.07), 0.95 + f * 9 * u - 0.15 * u
        s.grid('canvas', 2, 60, valance, flip=sd > 0)

        def wall(u, w, sd=sd):  # u: 0 eave, 1 ground
            z = z0 + (z1 - z0) * w
            f = 0.03 * sin(w * 31 + 2 * sin(w * 9)) + 0.03 * n3(w * 7, u * 1.5, seed + sd)
            x = half - 0.02 - 0.05 * sin(PI * u) + f * (0.3 + 0.7 * u) + 0.13 * smooth(0.8, 1, u)
            y = max(0.0, (eave - 0.1) * (1 - u) + (0.03 if u < 1 else 0))
            return (sd * x, y, z), (z / PIC + 0.3, u * 0.45 + 0.2), (0.85 + 7 * f) * (1 - 0.35 * smooth(0.55, 1, u))
        s.grid('canvas', 8, 44, wall, flip=sd > 0)
        # windows with their flaps rolled up
        for zc in (-0.75, 0.75):
            s.box('dark', 0.05, 0.42, 0.62, (sd * (half + 0.03), 0.93, zc))
            s.tube('canvas', [(sd * (half + 0.085), 1.2 + 0.012 * sin(i * 2), zc - 0.42 + i * 0.12) for i in range(8)], 0.055, 7, 1.15)
        # ropes and pegs
        for i in range(ties + 1):
            p, _, _ = roof(sd, 1, i / ties)
            e = Vector((sd * (2.62 + R.uniform(-0.1, 0.12)), 0.03, p.z + (i - ties / 2) * 0.12))
            q = [p.lerp(e, k / 4) - Vector((0, 0.05 * sin(PI * k / 4), 0)) for k in range(5)]
            s.tube('rope', q, 0.019, 5, 1.1)
            s.tube('wood', [e + Vector((sd * 0.05, -0.05, 0)), e + Vector((-sd * 0.03, 0.17, 0))], 0.028, 5, 0.9)
    # ridge seam: canvas doubled over the pole
    s.tube('canvas', [roof(1, 0, i / 24)[0] + Vector((0, 0.005, 0)) for i in range(25)], 0.045, 7, 1.25)

    # gable ends
    def gable_top(x, w):
        t = min(1, abs(x) / (half + 0.16))
        return roof(1 if x >= 0 else -1, t, w)[0].y - 0.015
    for end in (0, 1):
        z = z1 if end else z0
        out = 1 if end else -1
        cols = [(-half, half)] if end else [(-half, -0.52), (0.52, half)]
        for a, b in cols:
            def fn(u, v, a=a, b=b):
                x = a + (b - a) * u
                f = 0.03 * sin(x * 9 + seed) + 0.03 * n3(x * 3, v * 2, seed + 7 + end)
                y = gable_top(x, end) * v
                return (x, max(0, y), z + out * (f * (1.1 - v) + 0.12 * (1 - smooth(0, 0.16, v)))), (x / PIC, y / PIC), (0.85 + 7 * f) * (0.65 + 0.35 * smooth(0, 0.35, v))
            s.grid('canvas', max(6, int((b - a) * 9)), 12, fn, flip=not end)
        if not end:
            def over(u, v):
                x = -0.52 + 1.04 * u
                lo = 1.72 + 0.05 * bay(u, 2)
                y = lo + (gable_top(x, 0) - lo) * v
                return (x, y, z - 0.012 * sin(x * 14)), (x / PIC, y / PIC), 0.95
            s.grid('canvas', 8, 4, over, flip=True)
            # door flaps tied back
            for sd in (-1, 1):
                def flap(u, v, sd=sd):
                    y = 1.78 * (1 - v)
                    waist = 1 - 0.62 * math.exp(-((y - 0.95) / 0.35) ** 2)
                    f = 0.05 * sin(u * 15)
                    return (sd * (0.62 - 0.36 * u * waist), y + 0.01, z - 0.06 - f * (0.5 + waist * 0.5)), (u * 0.2, y / PIC), 1.0 + 5 * f
                s.grid('canvas', 12, 10, flap, flip=sd < 0)
                s.tube('rope', [(sd * 0.66, 0.97, z - 0.08), (sd * 0.44, 0.93, z - 0.15), (sd * 0.4, 0.95, z - 0.05)], 0.02, 5)
            # inside: floor, stove glow by the door, back of a cot
            s.put('dark', [(-1.6, 0.012, z0 + 0.05), (1.6, 0.012, z0 + 0.05), (1.6, 0.012, z1 - 0.05), (-1.6, 0.012, z1 - 0.05)], [(3, 2, 1, 0)], None, 2.5)
            s.box('liner', 0.7, 0.08, 1.7, (-0.95, 0.42, 0.1), tint=1.1)
        # end pole through the canvas, its rope
        s.tube('wood', [(0, ridge - 0.15, z), (0, ridge + 0.17, z)], 0.04, 6)
        for sd in (-0.55, 0.55):
            e = Vector((sd, 0.03, z + out * 1.35))
            if not end:
                e.x = sd * 2.6
            p = Vector((0, ridge + 0.08, z))
            s.tube('rope', [p, p.lerp(e, 0.5) - Vector((0, 0.06, 0)), e], 0.019, 5, 1.1)
            s.tube('wood', [e - Vector((0, 0.05, 0)), e + Vector((0, 0.15, -out * 0.04))], 0.028, 5, 0.9)
    if tarp:
        # a patched ground sheet thrown over the leaking half, weighted along its hem
        def sheet(u, w):
            t = (u - 0.42) * 1.5
            ww = 0.42 + 0.5 * w + 0.018 * n3(u * 6, w * 4, seed)
            p, c, _ = roof(1 if t >= 0 else -1, min(0.92, abs(t)), ww)
            f = 0.02 * n3(u * 9, w * 9, seed + 1)
            return p + Vector((0, 0.045 + f, 0)), (w * 0.6, u * 0.8 + 0.3), 0.56 + 9 * f + 0.1 * sin(u * 31) * (w < 0.05 or w > 0.95)
        s.grid('canvas', 22, 16, sheet, flip=True)
        for w in (0.5, 0.85):
            s.tube('rope', [sheet(i / 16, w)[0] + Vector((0, 0.02, 0)) for i in range(17)], 0.02, 5, 1.2)
    return s


# ------------------------------------------------------------------------------------------------ burn barrel
def barrel(name, seed):
    """oil drum with air holes punched round its foot, standing on bricks, burning planks sticking out.
    Brightness is heat here: embers and holes are the only bright paint (see fobModels.ts)."""
    s = Shape(name, seed)
    R = s.R
    r, h, y0 = 0.3, 0.88, 0.09

    def wall(a, y, inner=0.0):
        rib = 0.02 * sum(math.exp(-((y - c) / 0.022) ** 2) for c in (0.3, 0.59)) + 0.016 * smooth(h - 0.03, h - 0.01, y)
        dent = 0.055 * math.exp(-((a - 1.1) ** 2 * 5 + (y - 0.66) ** 2 * 30)) + 0.045 * math.exp(-((a - 4.2) ** 2 * 6 + (y - 0.45) ** 2 * 40))
        lip = 0.03 * smooth(0.6, 0.9, y) * sin(a * 3 + 1)
        q = r + rib - dent + lip * 0.6 - inner
        return Vector((cos(a) * q, y0 + y + 0.025 * smooth(0.75, 0.88, y) * sin(a * 2), sin(a) * q))

    def outside(u, v):
        a, y = u * 2 * PI, v * h
        # scorched black round the holes, hottest where the fire sits
        heat = 1.1 * math.exp(-((y - 0.42) / 0.17) ** 2) * (0.75 + 0.8 * n3(cos(a) * 2, y * 4, sin(a) * 2))
        return wall(a, y), (a * r, y), 0.55 + 2.6 * max(0, heat) + 0.9 * n3(a * 2.2, y * 1.3, seed)
    s.grid('rust', 32, 22, outside, flip=True)
    s.grid('rust', 32, 6, lambda u, v: (wall(u * 2 * PI, h - v * 0.32, 0.016), (u, v), 1.2 + 5 * v), flip=False)
    s.grid('steel', 32, 1, lambda u, v: (wall(u * 2 * PI, h, 0.016 * v) + Vector((0, 0.004, 0)), (u, v), 1.5), flip=True)
    for row, y in enumerate((0.1, 0.2)):
        for i in range(9):
            a = (i + row * 0.5) / 9 * 2 * PI + R.uniform(-0.06, 0.06)
            c = wall(a, y + R.uniform(-0.01, 0.01), -0.006)
            q = R.uniform(0.02, 0.03)
            t = Vector((-sin(a), 0, cos(a)))
            s.put('ember', [c + (t * cos(k / 7 * 2 * PI) + Vector((0, 1.15, 0)) * sin(k / 7 * 2 * PI)) * q for k in range(7)], [tuple(range(7))[::-1]], None, R.uniform(0.5, 1))
    # bed of embers and what is burning on it
    s.grid('ember', 10, 3, lambda u, v: ((cos(u * 2 * PI) * 0.29 * v, y0 + 0.6 + 0.05 * (1 - v) + 0.02 * n3(u * 9, v * 5), sin(u * 2 * PI) * 0.29 * v), (u, v), 0.55 + 0.4 * n3(u * 13, v * 7) + 0.3 * (1 - v)))
    for _ in range(16):
        a, q = R.uniform(0, 2 * PI), 0.24 * R.random() ** 0.5
        s.clod('char' if R.random() < 0.45 else 'ember', (cos(a) * q, y0 + 0.65, sin(a) * q), R.uniform(0.035, 0.06), R.uniform(0.6, 1.2))
    for i in range(6):
        a = i * 1.1 + R.uniform(-0.2, 0.2)
        lean, L = R.uniform(0.3, 0.75), R.uniform(0.34, 0.56)
        d = Vector((cos(a) * sin(lean), cos(lean), sin(a) * sin(lean)))
        c = Vector((cos(a) * 0.05, y0 + 0.58, sin(a) * 0.05))
        w = R.uniform(0.032, 0.05)
        s.tube('char', [c, c + d * L * 0.55], w, 4, 1.4)
        s.tube('wood', [c + d * L * 0.55, c + d * L], w, 4, 0.5)
        s.tube('ember', [c + d * L * 0.4, c + d * L * 0.52], w + 0.006, 4, 0.75)
    for i in range(3):
        a = i * 2.1 + 0.4
        s.box('brick', 0.24, 0.09, 0.115, (cos(a) * 0.2, 0.045, sin(a) * 0.2), (0, a, 0), 0.9)
    # ash scraped out of it, and the next logs
    s.grid('steel', 14, 3, lambda u, v: ((cos(u * 2 * PI) * v * (0.5 + 0.09 * n3(cos(u * 2 * PI) * 2, sin(u * 2 * PI) * 2, seed)), 0.02 * (1 - v) + 0.004, sin(u * 2 * PI) * v * (0.5 + 0.09 * n3(cos(u * 2 * PI) * 2, sin(u * 2 * PI) * 2, seed))), (u, v), 0.8 - 0.5 * v))
    for i, (x, y, z) in enumerate([(0.62, 0.07, 0.05), (0.76, 0.07, 0.07), (0.9, 0.06, 0.02), (0.69, 0.19, 0.04), (0.83, 0.18, 0.08), (0.77, 0.29, 0.03)]):
        j = R.uniform(-0.09, 0.09)
        s.tube('wood', [(x - j, y, z - 0.25), (x + j, y, z + 0.25)], R.uniform(0.055, 0.07), 6, R.uniform(0.25, 0.45))  # cold: dark
    return s


SETS = {
    'gabions': (2048, lambda: [gabion('gabion_a', 3, [0]), gabion('gabion_b', 8, [2]), gabion('gabion_c', 21, [])]),
    'bags': (1024, lambda: [bag(f'bag_{c}', i * 13 + 5, t) for i, (c, t) in enumerate(zip('abcde', (1.0, 0.8, 1.15, 0.92, 1.05)))]),
    'tents': (2048, lambda: [tent('tent_a', 4, False), tent('tent_b', 11, True)]),
    'barrel': (1024, lambda: [barrel('barrel', 6)]),
}


# ------------------------------------------------------------------------------------------------ paint and bake
def paint_material(name):
    m = bpy.data.materials.new('f_' + name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    look = PAINT[name]
    tint = N.new('ShaderNodeAttribute')
    tint.attribute_name = 'tint'
    f = tint.outputs['Fac']
    if isinstance(look, str):
        uv = N.new('ShaderNodeUVMap')
        uv.uv_map = 'pat'
        t = N.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(PICTURES, look + '.webp'), check_existing=True)
        L.new(uv.outputs[0], t.inputs[0])
        col = t.outputs[0]
    else:
        c = N.new('ShaderNodeRGB')
        c.outputs[0].default_value = (*look, 1)
        col = c.outputs[0]
        if name in SMOOTH_NOISE:
            geo = N.new('ShaderNodeNewGeometry')
            n = N.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value = SMOOTH_NOISE[name]
            n.inputs['Detail'].default_value = 5
            n.inputs['Roughness'].default_value = 0.7
            L.new(geo.outputs['Position'], n.inputs['Vector'])
            r = N.new('ShaderNodeMapRange')
            r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.3, 0.7
            r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = 0.6, 1.4
            L.new(n.outputs[0], r.inputs['Value'])
            x = N.new('ShaderNodeMath')
            x.operation = 'MULTIPLY'
            L.new(r.outputs[0], x.inputs[0])
            L.new(f, x.inputs[1])
            f = x.outputs[0]
    k = N.new('ShaderNodeVectorMath')
    k.operation = 'SCALE'
    L.new(col, k.inputs[0])
    L.new(f, k.inputs['Scale'])
    L.new(k.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.95
    return m


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def bake(objs, name, size):
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers.new(name='atlas')
        o.data.uv_layers.active.active_render = True
    select(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.0015, rotate=True, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    mats = {s.material for o in objs for s in o.material_slots}
    layer = {}
    for kind, samples in (('col', 2), ('ao', 14)):
        img = bpy.data.images.new(f'{name}_{kind}', size, size, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        undo = []
        for m in mats:
            t = m.node_tree
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = img
            t.nodes.active = n
            bsdf = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
            out = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
            em = None
            if kind == 'col':  # through an emitter: free of lights
                em = t.nodes.new('ShaderNodeEmission')
                t.links.new(bsdf.inputs['Base Color'].links[0].from_socket, em.inputs[0])
                t.links.new(em.outputs[0], out.inputs[0])
            undo.append((t, n, em, bsdf, out))
        sc.cycles.samples = samples
        select(objs)
        bpy.ops.object.bake(type='EMIT' if kind == 'col' else 'AO', margin=4, use_clear=True)
        for t, n, em, bsdf, out in undo:
            if em:
                t.links.new(bsdf.outputs[0], out.inputs[0])
                t.nodes.remove(em)
            t.nodes.remove(n)
        px = np.empty(size * size * 4, np.float32)
        img.pixels.foreach_get(px)
        layer[kind] = px.reshape(-1, 4)[:, :3].copy()
        bpy.data.images.remove(img)
    glow = np.clip((layer['col'].max(1, keepdims=True) - 0.45) * 5, 0, 1) if name == 'barrel' else 0  # embers do not lie in shade
    rgb = layer['col'] * np.maximum(0.35 + 0.65 * np.clip(layer['ao'], 0, 1), glow)
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    print(f'[{name}] mean brightness of the paint {lum[lum > 0.002].mean():.3f}', flush=True)
    srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.clip(rgb, 1e-6, 1) ** (1 / 2.4) - 0.055)
    img = bpy.data.images.new(name, size, size)
    img.pixels.foreach_set(np.concatenate([srgb, np.ones((len(srgb), 1))], 1).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, name + '_col.png')
    img.file_format = 'PNG'
    img.save()
    return img


def baked_copies(objs, img, name):
    m = bpy.data.materials.new('fob_' + name)
    m.use_nodes = True
    t = m.node_tree
    bsdf = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    tex = t.nodes.new('ShaderNodeTexImage')
    tex.image = img
    t.links.new(tex.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.92
    m.use_backface_culling = False
    out = []
    for o in objs:
        c = o.copy()
        c.data = o.data.copy()
        c.data.materials.clear()
        c.data.materials.append(m)
        c.data.polygons.foreach_set('material_index', np.zeros(len(c.data.polygons), np.int32))
        c.data.uv_layers.remove(c.data.uv_layers['pat'])
        c.data.attributes.remove(c.data.attributes['tint'])
        c.location = (0, 0, 0)
        bpy.context.scene.collection.objects.link(c)
        out.append(c)
    return out


def studio(name, objs):
    """the drone's side of it"""
    sc = bpy.context.scene
    lo = Vector((min(v[i] + o.location[i] for o in objs for v in o.bound_box) for i in range(3)))
    hi = Vector((max(v[i] + o.location[i] for o in objs for v in o.bound_box) for i in range(3)))
    c, r = (lo + hi) / 2, (hi - lo).length / 2
    me = bpy.data.meshes.new('floor')
    me.from_pydata([(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new('floor', me)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.0, 0.05, (0.65, 0.35, 0.3)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 70
    cam.location = c + Vector((0.45, 0.8, 0.72)).normalized() * r * 4.0
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for o in (floor, sun, cam):
        sc.collection.objects.link(o)
    sc.camera = cam
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = next((n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs[0].default_value = (0.5, 0.55, 0.6, 1)
    sc.render.resolution_x, sc.render.resolution_y = 1200, 800
    sc.cycles.samples = 16
    sc.cycles.use_denoising = True
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)


for name in args[1:] or SETS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.engine = 'CYCLES'
    bpy.context.scene.cycles.device = 'CPU'
    size, make = SETS[name]
    objs = [s.object() for s in make()]
    x = 0.0
    for o in objs:  # apart, so that they do not shade each other
        o.location.x = x
        x += o.dimensions.x * 1.25
    bpy.context.view_layer.update()
    for o in objs:
        print(f'[{name}] {o.name} {[round(q, 2) for q in o.dimensions]} {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris', flush=True)
    if '--normals' in sys.argv:
        for o in objs:
            c = Vector((0, 0, o.dimensions.z * 0.4))
            tally = {}
            for p in o.data.polygons:
                t = tally.setdefault(o.data.materials[p.material_index].name, [0, 0])
                t[0 if p.normal.dot(p.center - c) >= 0 else 1] += p.area
            print(o.name, {k: [round(q, 2) for q in v] for k, v in tally.items()})
        continue
    if not FAST:
        img = bake(objs, name, size)
        names = [o.name for o in objs]
        game = baked_copies(objs, img, name)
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
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend'), compress=True)
