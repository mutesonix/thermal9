"""Building helpers on top of the turret kit (../turrets/kit.py), for the Thai neighbourhood.

Game axes: metres, +Y up. A house stands on y = 0, its street front on z = 0 looking at +Z, the rest behind it (-Z).
Large surfaces are flat and get their boards, blocks and slats from the painted texture; roofs are real corrugated
sheets, because their ridges are what the drone sees. Every face carries `pat` (metres along / up the surface, the
pattern is drawn in it) and `var` (0..1, one value per part, so no two boards or sheets look the same)."""
import math
import os
import sys

import bpy  # first: it brings bmesh and mathutils
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'turrets'))
from kit import Kit, to_blender  # noqa: E402


class House(Kit):
    def __init__(self, name, seed=1):
        super().__init__(name, seed)
        self.verts, self.faces, self.pat, self.var, self.mat = [], [], [], [], []
        self.paints = []

    # ------------------------------------------------------------------ storage
    def _face_paint(self, paint):
        if paint not in self.paints:
            self.paints.append(paint)
        return self.paints.index(paint)

    def _add(self, bm, paint, bevel=0.0, seg=2, angle=0.6):
        """the turret kit's shapes end here; bevels are smaller than a sensor pixel on a house, so they are left out"""
        bm.normal_update()
        flip = self.m.determinant() < 0
        base = len(self.verts)
        bm.verts.index_update()
        self.verts += [tuple(to_blender(self.m @ v.co)) for v in bm.verts]
        var, idx = self.rng.random(), self._face_paint(paint)
        for f in bm.faces:
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            u, v = ((2, 1), (0, 2), (0, 1))[ax]
            loops = list(f.verts)[::-1] if flip else list(f.verts)
            self.faces.append([base + q.index for q in loops])
            self.pat += [(q.co[u], q.co[v]) for q in loops]
            self.var.append(var)
            self.mat.append(idx)
        bm.free()

    def quads(self, paint, pts, faces, pat=None, var=None):
        """raw faces in the current placement; pat = one (u, v) per point"""
        base, idx = len(self.verts), self._face_paint(paint)
        var = self.rng.random() if var is None else var
        self.verts += [tuple(to_blender(self.m @ Vector(p))) for p in pts]
        flip = self.m.determinant() < 0
        for f in faces:
            f = list(f)[::-1] if flip else list(f)
            self.faces.append([base + i for i in f])
            self.pat += [pat[i] if pat else (pts[i][0], pts[i][1]) for i in f]
            self.var.append(var)
            self.mat.append(idx)

    def mesh(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.verts, [], self.faces)
        uv = me.uv_layers.new(name='pat')
        uv.data.foreach_set('uv', [c for p in self.pat for c in p])
        a = me.attributes.new('var', 'FLOAT', 'FACE')
        a.data.foreach_set('value', self.var)
        me.polygons.foreach_set('material_index', self.mat)
        me.polygons.foreach_set('use_smooth', [False] * len(self.faces))
        me.update()
        return me

    # ------------------------------------------------------------------ walls
    def wall(self, paint, w, h, holes=(), t=0.12, y=0.0, sill=None):
        """upright wall in x (centred) / y, outside at z = 0; holes = (x0, y0, x1, y1). Hole edges get their depth."""
        xs = sorted({-w / 2, w / 2, *[v for q in holes for v in (q[0], q[2])]})
        ys = sorted({0.0, h, *[v for q in holes for v in (q[1], q[3])]})
        inside = lambda cx, cy: any(q[0] < cx < q[2] and q[1] < cy < q[3] for q in holes)
        var = self.rng.random()
        for x0, x1 in zip(xs, xs[1:]):
            for y0, y1 in zip(ys, ys[1:]):
                if inside((x0 + x1) / 2, (y0 + y1) / 2):
                    continue
                self.quads(paint, [(x0, y + y0, 0), (x1, y + y0, 0), (x1, y + y1, 0), (x0, y + y1, 0)], [(0, 1, 2, 3)], var=var)
        for x0, y0, x1, y1 in holes:
            a, b = y + y0, y + y1
            for p in ([(x0, a, -t), (x0, a, 0), (x0, b, 0), (x0, b, -t)], [(x1, a, 0), (x1, a, -t), (x1, b, -t), (x1, b, 0)],
                      [(x0, b, 0), (x1, b, 0), (x1, b, -t), (x0, b, -t)], [(x0, a, -t), (x1, a, -t), (x1, a, 0), (x0, a, 0)]):
                self.quads(paint, p, [(0, 1, 2, 3)], var=var)

    def tri_wall(self, paint, w, h, y=0.0):
        """gable end"""
        self.quads(paint, [(-w / 2, y, 0), (w / 2, y, 0), (0, y + h, 0)], [(0, 1, 2)])

    def side(self, w, d, which):
        """placement of one wall of a w x d box whose front is z = 0: 'front' | 'back' | 'left' | 'right' (seen from the street)"""
        return {'front': self.at(0, 0, 0), 'back': self.at(0, 0, -d, math.pi),
                'right': self.at(w / 2, 0, -d / 2, math.pi / 2), 'left': self.at(-w / 2, 0, -d / 2, -math.pi / 2)}[which]

    # ------------------------------------------------------------------ corrugated sheets
    def tin(self, w, l, paint='tin', sheet=0.86, pitch=0.32, amp=0.05, patch=0.16, wear=1.0):
        """a slope of overlapping corrugated sheets: x across (centred), from z = 0 down to z = l, lying on y = 0.
        `patch` = share of sheets replaced with another paint, wear = how crooked they lie"""
        R = self.rng
        rows = max(1, math.ceil(l / 2.3))
        step = l / rows
        n = max(1, round(w / sheet))
        sw = w / n
        for r in range(rows):
            for i in range(n):
                q = R.random()
                p = paint if q > patch else R.choice(['tin_new', 'tin_rust', 'tin_dark'])
                x0 = -w / 2 + i * sw + R.uniform(-0.02, 0.02) * wear
                z0 = r * step - (0.12 if r else 0)
                z1 = (r + 1) * step + R.uniform(-0.03, 0.09) * wear
                y = 0.02 * (rows - r) + R.uniform(0, 0.012) * wear
                skew = R.uniform(-0.02, 0.02) * wear
                lift = R.uniform(0.02, 0.09) * wear if R.random() < 0.12 else 0
                waves = max(2, round((sw + 0.06) / pitch))  # wider than life: at the drone's 17 px per metre real ones blur away
                k = waves * 4
                pts, pat = [], []
                for zz, up in ((z0, 0), (z1, lift)):
                    for j in range(k + 1):
                        u = j / k * (sw + 0.06)
                        # flat valleys, steep sides, narrow crests
                        c = (0, 0.5, 1, 0.5)[j % 4]
                        pts.append((x0 + u + skew * (zz - z0), y + up + c * amp, zz))
                        pat.append((j / 4, zz))  # u counts ridges: the paint darkens the valleys
                m = k + 1
                fs = [(j, m + j, m + j + 1, j + 1) for j in range(k)]
                b = len(pts)
                pts += [(x0, y - 0.012, z0), (x0 + sw + 0.06, y - 0.012, z0), (x0 + sw + 0.06, y + lift - 0.012, z1), (x0, y + lift - 0.012, z1)]
                pat += [(0, 0), (0, 0), (0, step), (0, step)]
                fs.append((b, b + 1, b + 2, b + 3))
                self.quads(p, pts, fs, pat)

    def slope(self, w, run, y_high, y_low, z_high=0.0, x=0.0, **kw):
        """a lean-to: `w` wide, from (y_high, z_high) down to y_low, `run` metres further towards +z"""
        l = math.hypot(run, y_high - y_low)
        with self.at(x, y_high, z_high, pitch=math.atan2(y_high - y_low, run)):
            self.tin(w, l, **kw)
            self.box('wood_dark', w, 0.07, 0.05, 0, -0.09, l - 0.06)
            for u in (-w / 2 + 0.06, 0, w / 2 - 0.06):
                self.box('wood_dark', 0.06, 0.09, l, u, -0.11, l / 2)

    def gable(self, w, d, y, rise, over=0.6, ridge='x', wall='planks', **kw):
        """gable roof over a w x d box whose front is z = 0 (ridge along x: slopes face the street; along z: gable does)"""
        along, across = (w, d) if ridge == 'x' else (d, w)
        with self.at(0, 0, -d / 2, 0 if ridge == 'x' else math.pi / 2):
            half = across / 2
            drop = rise / half * over
            for s in (0, math.pi):
                with self.at(yaw=s):
                    self.slope(along + 2 * over * 0.8, half + over, y + rise + 0.06, y - drop + 0.06, **kw)
            # ridge cap, a little broken
            n = max(2, round((along + 2 * over * 0.8) / 1.8))
            seg = (along + 2 * over * 0.8) / n
            for i in range(n):
                with self.at(-along / 2 - over * 0.8 + (i + 0.5) * seg, y + rise + 0.12, 0, roll=self.rng.uniform(-0.012, 0.012)):
                    a = math.atan2(rise, half)
                    for sg in (-1, 1):
                        with self.at(0, 0, 0, pitch=sg * a):
                            self.box('tin_new', seg + 0.05, 0.02, 0.24, 0, 0, sg * 0.11)
            for sg in (-1, 1):
                with self.at(sg * along / 2, 0, 0, sg * math.pi / 2):
                    self.tri_wall(wall, across, rise, y)
                    # barge boards under the overhang
                    a = math.atan2(rise, half)
                    for q in (-1, 1):
                        l = math.hypot(half + over, rise + drop)
                        with self.at(q * (half + over) / 2, y + (rise - drop) / 2 - 0.02, over * 0.8 - 0.03, roll=-q * a):
                            self.box('wood_dark', l, 0.16, 0.035, 0, -0.1, 0)

    # ------------------------------------------------------------------ openings
    def window(self, x, y, w, h, kind='wood', hood=False, open_=0.0, grille=False, ac=False):
        """in the plane of a wall, bottom left at (x, y); fills a hole of the same size"""
        cx = x + w / 2
        self.box('dark', w, h, 0.02, cx, y, -0.11)
        f = 0.07
        frame = 'wood_dark' if kind == 'wood' else 'metal'
        for a in (x + f / 2, x + w - f / 2, *([cx] if w > 0.9 else [])):
            self.box(frame, f, h, 0.1, a, y, -0.04)
        for b in (y, y + h - f, y + h * 0.7):
            self.box(frame, w, f, 0.1, cx, b, -0.04)
        n = 2 if w > 0.9 else 1
        lw = (w - f) / n
        for i in range(n):
            px = x + f / 2 + (i + 0.5) * lw
            if kind == 'glass':
                self.box('glass', lw - f, h * 0.68, 0.015, px, y + f, -0.07)
                continue
            # wooden shutters, some standing open against the wall
            if self.rng.random() < open_:
                sx = x - lw / 2 if i == 0 else x + w + lw / 2
                with self.at(sx, y, 0.05, self.rng.uniform(-0.12, 0.12)):
                    self.box('planks_light', lw, h * 0.96, 0.03)
            else:
                for k in range(max(3, int(h * 0.66 / 0.11))):
                    with self.at(px, y + f + (k + 0.5) * 0.11, -0.05, pitch=0.55):
                        self.box('wood', lw - f, 0.1, 0.014, 0, -0.05, 0)
        if grille:
            for i in range(max(3, int(w / 0.14))):
                self.box('metal', 0.014, h, 0.014, x + (i + 0.5) * w / max(3, int(w / 0.14)), y, 0.05)
            for b in (0.15, 0.5, 0.85):
                self.box('metal', w, 0.014, 0.02, cx, y + h * b, 0.05)
        self.box(frame, w + 0.18, 0.06, 0.16, cx, y - 0.05, 0.05)
        if hood:
            self.slope(w + 0.5, 0.65, y + h + 0.5, y + h + 0.13, 0.0, cx, patch=0.3, sheet=1.0)
            for a in (x - 0.15, x + w + 0.15):
                self.bar('wood_dark', 0.02, (a, y + h - 0.15, 0.02), (a, y + h + 0.12, 0.55), 4)

    def shutter(self, x, w, h, up=0.0):
        """steel roller shutter with its box, partly open"""
        self.box('metal', w + 0.1, 0.32, 0.3, x, h - 0.05, 0.08)
        self.box('dark', w, h, 0.02, x, 0, -0.5)
        self.box('shutter', w, h * (1 - up), 0.04, x, h * up, -0.06)
        self.box('metal', w, 0.07, 0.07, x, h * up, -0.05)
        for s in (-1, 1):
            self.box('metal', 0.07, h, 0.12, x + s * w / 2, 0, -0.04)

    def folding(self, x, w, h, gap=0.3):
        """folding wooden shop door, one side slid open"""
        self.box('dark', w, h, 0.02, x, 0, -0.6)
        n = max(3, round(w / 0.42))
        k = int(n * (1 - gap))
        for i in range(k):
            with self.at(x - w / 2 + (i + 0.5) * w / n, 0, -0.06, 0.32 * (-1) ** i):
                self.box('planks_light', w / n, h, 0.035)
        self.box('wood_dark', w + 0.1, 0.12, 0.14, x, h - 0.02, -0.04)

    # ------------------------------------------------------------------ things on houses
    def ac(self, x, y, z=0.0, s=1.0):
        with self.at(x, y, z, s=(s, s, s)):
            self.box('white', 0.82, 0.56, 0.3, 0, 0, 0.24)
            self.pipe('metal', 0.23, 0.2, 0.385, 0.41, 'z', -0.12, 0.28, 0, 14)
            self.cyl('dark', 0.2, 0.38, 0.395, 'z', -0.12, 0.28, 0, 14)
            for i in range(5):
                self.box('metal', 0.4, 0.012, 0.01, -0.12, 0.1 + i * 0.09, 0.41)
            for a in (-0.3, 0.3):
                self.box('metal', 0.04, 0.05, 0.42, a, -0.05, 0.2)
                self.bar('metal', 0.015, (a, -0.35, 0.01), (a, -0.04, 0.38), 4)
            self.cable('dark', 0.018, [(0.42, 0.15, 0.2), (0.55, 0.0, 0.08), (0.55, -0.9, 0.04)], 5, 4)

    def tank(self, x, y, z, r=0.55, h=1.35, legs=0.5):
        with self.at(x, y, z):
            for a in (-1, 1):
                for b in (-1, 1):
                    self.box('metal', 0.06, legs, 0.06, a * r * 0.7, 0, b * r * 0.7)
            self.box('metal', r * 1.9, 0.05, r * 1.9, 0, legs, 0)
            self.lathe('steel_tank', [(r * 0.96, legs + 0.05), (r, legs + 0.12)] + [(r * (1 if i % 2 else 0.965), legs + 0.12 + (h - 0.3) * i / 9) for i in range(1, 10)] + [(r * 0.75, legs + h - 0.03), (0.16, legs + h + 0.05), (0.16, legs + h + 0.1)], 18)

    def antenna(self, x, y, z, h=2.2):
        with self.at(x, y, z, self.rng.uniform(0, 3), self.rng.uniform(-0.05, 0.05), self.rng.uniform(-0.05, 0.05)):
            self.bar('metal', 0.022, (0, 0, 0), (0, h, 0), 5)
            self.bar('metal', 0.014, (-0.6, h - 0.15, 0), (0.7, h - 0.15, 0), 4)
            for i in range(7):
                l = 0.42 - i * 0.03
                self.bar('metal', 0.008, (-0.55 + i * 0.2, h - 0.15, -l), (-0.55 + i * 0.2, h - 0.15, l), 4)

    def dish(self, x, y, z, yaw=0.6):
        with self.at(x, y, z, yaw):
            self.bar('metal', 0.025, (0, 0, 0), (0, 0.6, 0), 6)
            with self.at(0, 0.72, 0.05, pitch=-0.75):
                r = 0.42
                self.lathe('metal', [(0.03, 0.0), (r * 0.5, 0.04), (r * 0.8, 0.11), (r, 0.18), (r * 0.98, 0.2), (r * 0.78, 0.13), (r * 0.48, 0.06), (0.02, 0.02)], 16, 'z', caps=False)
                self.bar('metal', 0.01, (0, -0.3, 0.1), (0, 0, 0.45), 4)
                self.box('white', 0.07, 0.07, 0.1, 0, -0.03, 0.45)

    def meter(self, x, y):
        self.box('metal', 0.3, 0.42, 0.14, x, y, 0.08)
        self.cyl('glass', 0.1, 0.15, 0.17, 'z', x, y + 0.24, 0, 12)
        self.cable('dark', 0.016, [(x, y + 0.42, 0.06), (x + 0.03, y + 1.1, 0.05), (x - 0.2, y + 1.9, 0.05)], 5, 4)

    def downpipe(self, x, y0, y1, z=0.07):
        self.bar('plastic', 0.045, (x, y0, z), (x, y1, z), 7)

    def rail(self, w, h=0.95, paint='metal', step=0.13):
        """balcony rail along x, foot at y = 0"""
        for b in (0.05, h):
            self.box(paint, w, 0.05, 0.05, 0, b - 0.05, 0)
        n = int(w / step)
        for i in range(n + 1):
            self.box(paint, 0.022, h - 0.05, 0.022, -w / 2 + i * w / n, 0.02, 0)

    def cloth_line(self, w, y, z=0.0):
        self.bar('metal', 0.012, (-w / 2, y, z), (w / 2, y, z), 4)
        x = -w / 2 + 0.15
        while x < w / 2 - 0.5:
            cw, ch = self.rng.uniform(0.35, 0.75), self.rng.uniform(0.5, 0.95)
            self.cloth(self.rng.choice(['cloth_a', 'cloth_b', 'cloth_c']), x, x + cw, y, ch, z)
            x += cw + self.rng.uniform(0.04, 0.25)

    def cloth(self, paint, x0, x1, y, h, z):
        n = 8
        ph = self.rng.uniform(0, 6)
        pts, fs = [], []
        for r, a in ((0, 0.01), (1, 0.05)):
            for i in range(n + 1):
                pts.append((x0 + (x1 - x0) * i / n, y - h * r, z + math.sin(i * 1.7 + ph) * a))
        for i in range(n):
            q = (i, i + 1, n + 2 + i, n + 1 + i)
            fs += [q, q[::-1]]
        self.quads(paint, pts, fs)

    def awning(self, w, run, y, x=0.0, drop=0.55, paint='canvas', poles=False, valance=0.22):
        """sagging canvas awning on a pipe frame, from the wall out to +z"""
        nx, nz = max(4, int(w / 0.35)), 5
        pts, pat = [], []
        for j in range(nz + 1):
            for i in range(nx + 1):
                u, t = i / nx, j / nz
                sag = 0.07 * math.sin(u * math.pi * max(1, round(w / 1.4))) ** 2 * math.sin(t * math.pi)
                pts.append((x - w / 2 + u * w, y - drop * t - sag, t * run))
                pat.append((u * w, t * run))
        m = nx + 1
        for i in range(m):
            p = pts[nz * m + i]
            pts.append((p[0], p[1] - valance * (0.75 + 0.25 * (i % 2)), p[2] + 0.02))
            pat.append((pat[nz * m + i][0], run + valance))
        fs = [(j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1) for j in range(nz + 1) for i in range(nx)]
        self.quads(paint, pts, fs, pat)
        self.quads('dark', [(p[0], p[1] - 0.012, p[2] - 0.004) for p in pts], [f[::-1] for f in fs])
        for u in (-w / 2, w / 2):
            self.bar('metal', 0.018, (x + u, y - 0.02, 0), (x + u, y - drop - 0.02, run), 5)
            if poles:
                self.bar('metal', 0.022, (x + u, 0, run - 0.05), (x + u, y - drop, run - 0.05), 6)
            else:
                self.bar('metal', 0.016, (x + u, y - drop - 0.7, 0), (x + u, y - drop - 0.02, run), 5)

    def sign(self, x, y, w, h, z=0.12, paint='sign'):
        self.box(paint, w, h, 0.1, x, y, z)
        # lettering: rows of strokes, unreadable at this distance
        rows = 2 if h > 0.6 else 1
        for r in range(rows):
            hh = h / rows * 0.5
            yy = y + h * (rows - r - 1) / rows + h / rows * 0.25
            a = x - w * 0.42
            while a < x + w * 0.4:
                s = self.rng.uniform(0.35, 0.9) * hh
                self.box('sign_ink', s, hh * self.rng.uniform(0.6, 1), 0.012, a + s / 2, yy, z + 0.055)
                a += s + hh * 0.28

    def pot(self, x, z, s=1.0, y=0.0):
        with self.at(x, y, z, self.rng.uniform(0, 6), s=(s, s, s)):
            self.lathe('clay', [(0.12, 0), (0.17, 0.05), (0.21, 0.3), (0.23, 0.32), (0.2, 0.33), (0.18, 0.28)], 12)
            for i in range(13):
                a, l, b = i * 2.4, self.rng.uniform(0.35, 0.65), self.rng.uniform(0.5, 1.2)
                c, d = math.cos(a), math.sin(a)
                top = Vector((c * l * math.sin(b), 0.3 + l * math.cos(b), d * l * math.sin(b)))
                mid = Vector((c * l * 0.35, 0.3 + l * 0.6, d * l * 0.35))
                w = Vector((-d, 0, c)) * 0.06
                p = [(0, 0.28, 0), mid + w, top, mid - w]
                self.quads('leaf', [tuple(q) for q in p], [(0, 1, 2, 3), (3, 2, 1, 0)])

    def jar(self, x, z, s=1.0):
        """earthenware dragon jar for rain water, with a lid"""
        with self.at(x, 0, z, s=(s, s, s)):
            self.lathe('clay', [(0.22, 0), (0.28, 0.06), (0.42, 0.35), (0.45, 0.55), (0.38, 0.78), (0.3, 0.86), (0.33, 0.92)], 18)
            self.lathe('metal', [(0.36, 0.92), (0.34, 0.95), (0.05, 1.0)], 16)
