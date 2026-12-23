"""Hard-surface modelling helpers for Blender (bpy). Everything is written in the game's axes:
metres, +Y up, the gun points at +Z (so +X is the gun's LEFT side). Parts are bevelled, sorted by node and paint,
then joined, unwrapped and baked to one colour texture per turret."""
import math
import random

import bpy  # first: it brings bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector

PI = math.pi


def to_blender(v):
    return Vector((v[0], -v[2], v[1]))


# paint -> (colour, roughness, metal, how much bare edge shows, bare colour)
PAINTS = {
    'olive': ((0.115, 0.125, 0.078), 0.72, 0.1, 0.85, (0.34, 0.33, 0.30)),
    'olive2': ((0.085, 0.095, 0.06), 0.75, 0.1, 0.8, (0.32, 0.31, 0.28)),
    'steel': ((0.20, 0.20, 0.19), 0.5, 0.75, 0.7, (0.46, 0.45, 0.43)),
    'dark': ((0.035, 0.037, 0.038), 0.55, 0.45, 0.7, (0.24, 0.24, 0.24)),
    'gun': ((0.05, 0.052, 0.055), 0.42, 0.8, 0.9, (0.30, 0.30, 0.31)),
    'rubber': ((0.018, 0.018, 0.018), 0.9, 0.0, 0.2, (0.06, 0.06, 0.06)),
    'bag': ((0.33, 0.27, 0.175), 0.97, 0.0, 0.0, (0.4, 0.34, 0.24)),
    'glass': ((0.012, 0.02, 0.028), 0.08, 0.3, 0.0, (0, 0, 0)),
    'brass': ((0.50, 0.34, 0.12), 0.35, 0.9, 0.3, (0.7, 0.55, 0.25)),
    'white': ((0.55, 0.55, 0.51), 0.7, 0.0, 0.4, (0.2, 0.2, 0.18)),
    'yellow': ((0.48, 0.33, 0.03), 0.6, 0.0, 0.5, (0.2, 0.2, 0.18)),
    'red': ((0.32, 0.04, 0.025), 0.6, 0.0, 0.3, (0.2, 0.2, 0.18)),
    'wood': ((0.24, 0.16, 0.085), 0.9, 0.0, 0.3, (0.35, 0.26, 0.16)),
}


class Kit:
    def __init__(self, name, seed=1):
        self.name = name
        self.rng = random.Random(seed)
        self.parts = {}  # (node, paint) -> bmesh
        self.node = 'base'
        self.m = Matrix()  # current placement, game axes
        self.stack = []

    # ------------------------------------------------------------------ placement
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, s=(1, 1, 1)):
        """with kit.at(...): parts inside are placed relative to this spot"""
        kit = self

        class Ctx:
            def __enter__(self):
                kit.stack.append(kit.m.copy())
                kit.m = kit.m @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(roll, 4, 'Z') @ Matrix.Diagonal((*s, 1))

            def __exit__(self, *a):
                kit.m = kit.stack.pop()

        return Ctx()

    def _add(self, bm, paint, bevel=0.0, seg=2, angle=0.6):
        if bevel > 0:
            edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > angle]
            if edges:
                bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, profile=0.6, affect='EDGES', clamp_overlap=True)
        if self.m.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        for v in bm.verts:
            v.co = to_blender(self.m @ v.co)
        dst = self.parts.setdefault((self.node, paint), bmesh.new())
        me = bpy.data.meshes.new('tmp')
        bm.to_mesh(me)
        bm.free()
        dst.from_mesh(me)
        bpy.data.meshes.remove(me)

    # ------------------------------------------------------------------ shapes
    def box(self, paint, w, h, d, x=0, y=0, z=0, bevel=0.008, taper=None, seg=2):
        """w x h x d box standing on y. taper=(top width scale, top depth scale)"""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            tx, tz = taper if (taper and v.co.y > 0) else (1, 1)
            v.co = Vector((v.co.x * w * tx + x, (v.co.y + 0.5) * h + y, v.co.z * d * tz + z))
        self._add(bm, paint, min(bevel, min(w, h, d) * 0.3), seg)

    def prism(self, paint, pts, width, x=0, bevel=0.01, top_in=0.0, y_ref=None):
        """side profile [(z, y)...] pushed out along x; top_in narrows it with height"""
        bm = bmesh.new()
        ys = [p[1] for p in pts]
        y0, y1 = min(ys), max(ys)
        rows = []
        for sgn in (-1, 1):
            rows.append([bm.verts.new((x + sgn * (width / 2 - top_in * ((p[1] - y0) / max(1e-6, y1 - y0))), p[1], p[0])) for p in pts])
        n = len(pts)
        bm.faces.new(rows[0])
        bm.faces.new(rows[1][::-1])
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rows[0][i], rows[1][i], rows[1][j], rows[0][j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._add(bm, paint, bevel, 2, 0.2)

    def lathe(self, paint, prof, n=24, axis='y', x=0, y=0, z=0, bevel=0.0, caps=True, phase=0.0):
        """revolve [(radius, along)...] round an axis: the workhorse for barrels, drums, lenses"""
        bm = bmesh.new()
        rings = []
        for r, a in prof:
            ring = []
            for i in range(n):
                t = i / n * 2 * PI + phase
                c, s = math.cos(t) * r, math.sin(t) * r
                p = {'y': (c, a, -s), 'z': (c, s, a), 'x': (a, c, s)}[axis]
                ring.append(bm.verts.new((p[0] + x, p[1] + y, p[2] + z)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
        if caps:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._add(bm, paint, bevel, 2, 0.6)

    def cyl(self, paint, r, a0, a1, axis='y', x=0, y=0, z=0, n=20, bevel=0.006, r2=None, phase=0.0):
        self.lathe(paint, [(r, a0), (r if r2 is None else r2, a1)], n, axis, x, y, z, min(bevel, r * 0.3), phase=phase)

    def pipe(self, paint, ro, ri, a0, a1, axis='z', x=0, y=0, z=0, n=20):
        """open tube with a real wall"""
        bm = bmesh.new()
        rings = []
        e = (ro - ri) * 0.3
        for r, a in [(ro, a0), (ro, a1 - e), (ro - e, a1), (ri + e, a1), (ri, a1 - e), (ri, a0)]:
            ring = []
            for i in range(n):
                t = i / n * 2 * PI
                c, s = math.cos(t) * r, math.sin(t) * r
                p = {'y': (c, a, -s), 'z': (c, s, a), 'x': (a, c, s)}[axis]
                ring.append(bm.verts.new((p[0] + x, p[1] + y, p[2] + z)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:] + rings[:1]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._add(bm, paint)

    def bar(self, paint, r, p, q, n=10):
        p, q = Vector(p), Vector(q)
        d = q - p
        bm = bmesh.new()
        u = d.orthogonal().normalized()
        w = d.normalized().cross(u)
        rows = [[bm.verts.new(c + (u * math.cos(i / n * 2 * PI) + w * math.sin(i / n * 2 * PI)) * r) for i in range(n)] for c in (p, q)]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rows[0][i], rows[0][j], rows[1][j], rows[1][i]))
        bm.faces.new(rows[0][::-1])
        bm.faces.new(rows[1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._add(bm, paint, r * 0.25, 1)

    def cable(self, paint, r, pts, n=8, steps=10):
        """smooth hose through the points"""
        P = [Vector(p) for p in pts]
        P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
        path = []
        for i in range(1, len(P) - 2):
            for k in range(steps):
                t = k / steps
                a, b, c, d = P[i - 1:i + 3]
                path.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        path.append(P[-2])
        bm = bmesh.new()
        rows = []
        u = (path[1] - path[0]).orthogonal().normalized()
        for i, c in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            u = (u - d * u.dot(d)).normalized()
            w = d.cross(u)
            rows.append([bm.verts.new(c + (u * math.cos(k / n * 2 * PI) + w * math.sin(k / n * 2 * PI)) * r) for k in range(n)])
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(rows[0][::-1])
        bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._add(bm, paint)

    # ------------------------------------------------------------------ details
    def bolt(self, x, y, z, axis='y', r=0.014, h=0.012, paint='steel', d=1):
        a0, a1 = {'y': (y, y + h * d), 'z': (z, z + h * d), 'x': (x, x + h * d)}[axis]
        o = {'y': (x, 0, z), 'z': (x, y, 0), 'x': (0, y, z)}[axis]
        self.cyl(paint, r, a0, a1, axis, *o, n=6, bevel=0.002)

    def bolt_ring(self, r, y, n, size=0.014, paint='steel', phase=0.0):
        for i in range(n):
            t = i / n * 2 * PI + phase
            self.bolt(math.cos(t) * r, y, math.sin(t) * r, 'y', size, size * 0.9, paint)

    def vents(self, x, y, z, w, h, n, axis='z', paint='dark', d=1):
        """slatted grille on a face that looks along axis"""
        for i in range(n):
            yy = y + h * (i + 0.5) / n
            if axis == 'z':
                self.box(paint, w, h / n * 0.5, 0.02, x, yy - h / n * 0.25, z, 0.002)
            else:
                self.box(paint, 0.02, h / n * 0.5, w, x, yy - h / n * 0.25, z, 0.002)

    def bag(self, x, y, z, yaw, L=0.5, H=0.15, W=0.3):
        """filled sandbag: pinched ends, sagging belly, seam"""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=5, use_grid_fill=True)
        s1, s2, s3 = (self.rng.uniform(0, 6) for _ in range(3))
        j = 1 + self.rng.uniform(-0.07, 0.07)
        for v in bm.verts:
            p = v.co.copy()
            q = Vector((abs(p.x) ** 5 + abs(p.y) ** 5 + abs(p.z) ** 5, 0, 0)).x ** 0.2
            r2 = Vector((p.x / math.sqrt(1 + p.y * p.y + p.z * p.z) * 1.2, p.y, p.z))
            n = p.normalized()
            box = p / max(q, 1e-6)
            c = n.lerp(box, 0.72)
            pinch = 1 - 0.38 * abs(c.x) ** 4
            lump = 1 + 0.05 * math.sin(c.x * 5 + s1) * math.cos(c.z * 4 + s2) + 0.025 * math.sin(c.x * 13 + s3)
            v.co = Vector((c.x * L / 2 * j, (c.y * 0.5 * pinch * lump + 0.5) * H, c.z * W / 2 * lump * (1 - 0.12 * abs(c.x) ** 6)))
        with self.at(x, y, z, yaw, self.rng.uniform(-0.04, 0.04), self.rng.uniform(-0.05, 0.05)):
            self._add(bm, 'bag')

    def bag_ring(self, r, y, n, gap=(), squash=1.0, phase=0.0, L=0.5):
        for i in range(n):
            t = (i + phase) / n * 2 * PI
            if any(abs(math.atan2(math.sin(t - g), math.cos(t - g))) < w for g, w in gap):
                continue
            # t = 0 is +z (towards the wall); the ring is flattened there so it clears the wall
            self.bag(math.sin(t) * r, y, math.cos(t) * r * squash, t + self.rng.uniform(-0.08, 0.08), L)

    def ammo_can(self, x, y, z, yaw=0, s=1.0):
        with self.at(x, y, z, yaw, s=(s, s, s)):
            self.box('olive', 0.15, 0.18, 0.29)
            self.box('olive2', 0.165, 0.028, 0.305, 0, 0.178, 0, 0.006)
            self.cable('steel', 0.006, [(0, 0.205, -0.07), (0, 0.235, -0.05), (0, 0.235, 0.05), (0, 0.205, 0.07)], 6, 4)
            self.box('steel', 0.05, 0.07, 0.012, 0, 0.13, 0.152, 0.003)
            self.box('yellow', 0.002, 0.035, 0.16, 0.0758, 0.08, 0, 0.0004)
            self.box('yellow', 0.002, 0.035, 0.16, -0.0758, 0.08, 0, 0.0004)
