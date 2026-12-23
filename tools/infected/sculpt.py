"""Small SDF sculpting kit used by build_infected.py.

Everything is authored in the game's axes and metres: +Y up, the creature faces +Z, its left hand is +X.
A Part is a list of primitives blended together; each primitive belongs to a bone, so skin weights come
from the same shapes that make the body.
"""
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

F = np.float32
V = lambda *a: np.array(a, F)


def rot(rx=0, ry=0, rz=0):
    """Rotation matrix from degrees, applied X then Y then Z."""
    a, b, c = np.radians([rx, ry, rz])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return (Z @ Y @ X).astype(F)


MX = np.diag([-1, 1, 1]).astype(F)


class Prim:
    root = None  # where a spike grows from

    def __init__(self, fn, lo, hi, bone, k):
        self.fn, self.lo, self.hi, self.bone, self.k = fn, np.asarray(lo, F), np.asarray(hi, F), bone, k

    def mirror(self):
        fn = self.fn
        b = self.bone
        b = b[:-2] + '_R' if b.endswith('_L') else b
        o = Prim(lambda p: fn(p * V(-1, 1, 1)), [-self.hi[0], *self.lo[1:]], [-self.lo[0], *self.hi[1:]], b, self.k)
        if self.root is not None:
            o.root = self.root * V(-1, 1, 1)
        return o


def limb(bone, a, b, ra, rb, k=0.05, flat=None):
    """Tapered capsule from a to b."""
    a, b = V(*a), V(*b)
    ba = b - a
    L2 = float(ba @ ba)

    def fn(p):
        t = np.clip((p - a) @ ba / L2, 0, 1)
        q = p - a - t[..., None] * ba
        return np.sqrt(np.einsum('...i,...i', q, q)) - (ra + (rb - ra) * t)

    r = max(ra, rb)
    return Prim(fn, np.minimum(a, b) - r, np.maximum(a, b) + r, bone, k)


def blob(bone, c, r, k=0.05, R=None):
    """Ellipsoid."""
    c, r = V(*c), V(*r)
    R = np.eye(3, dtype=F) if R is None else R

    def fn(p):
        q = (p - c) @ R
        k0 = np.linalg.norm(q / r, axis=-1)
        k1 = np.linalg.norm(q / (r * r), axis=-1)
        return np.where(k1 < 1e-6, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-6))

    m = float(r.max())
    return Prim(fn, c - m, c + m, bone, k)


def box(bone, c, h, rnd=0.02, k=0.01, R=None):
    """Rounded box, half sizes h."""
    c, h = V(*c), V(*h)
    R = np.eye(3, dtype=F) if R is None else R

    def fn(p):
        q = np.abs((p - c) @ R) - h + rnd
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - rnd

    m = float(np.linalg.norm(h))
    return Prim(fn, c - m, c + m, bone, k)


def tube(bone, a, b, r, k=0.01, hole=0.0, rnd=0.008):
    """Flat-ended cylinder from a to b, optionally bored out from the b end."""
    a, b = V(*a), V(*b)
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L

    def fn(p):
        q = p - a
        y = q @ d
        x = np.linalg.norm(q - y[..., None] * d, axis=-1)
        e = np.stack([x - r, np.abs(y - L / 2) - L / 2], -1) + rnd
        o = np.linalg.norm(np.maximum(e, 0), axis=-1) + np.minimum(e.max(-1), 0) - rnd
        if hole:
            o = np.maximum(o, -np.maximum(x - hole, L * 0.35 - y))
        return o

    return Prim(fn, np.minimum(a, b) - r, np.maximum(a, b) + r, bone, k)


def spike(bone, a, d, L, r, k=0.02, bend=(0, 0, 0)):
    """Curved horn: a few shrinking capsules."""
    a, d, bend = V(*a), V(*d), V(*bend)
    d = d / np.linalg.norm(d)
    pts = [a + d * L * t + bend * L * t * t for t in np.linspace(0, 1, 6)]
    rs = [r * (1 - t) ** 0.8 + 0.004 for t in np.linspace(0, 1, 6)]
    segs = [limb(bone, pts[i], pts[i + 1], rs[i], rs[i + 1]) for i in range(5)]

    def fn(p):
        o = segs[0].fn(p)
        for s in segs[1:]:
            o = np.minimum(o, s.fn(p))
        return o

    P = np.array(pts)
    o = Prim(fn, P.min(0) - r, P.max(0) + r, bone, k)
    o.root = pts[0]
    return o


def scute(bone, c, R, w, L, t, keel=0.0):
    """One horny scale lying on the skin. R columns: across, along (free tip at +Y), out of the skin. w, L: half sizes."""
    c, R = V(*c), np.asarray(R, F)

    def fn(p):
        q = (p - c) @ R
        x, y, z = np.abs(q[..., 0]), q[..., 1] / L, q[..., 2]
        half = w * np.sqrt(np.clip(1 - np.minimum(y, 0) ** 2, 0, 1)) * (1 - np.clip(y, 0, 1.2) ** 3.6)
        edge = np.maximum((x - half) * .8, (np.abs(y) - 1) * L * .7)
        ridge = keel * np.clip(1 - x / (w * .32), 0, 1) * np.clip(1.1 - np.abs(y - .1), 0, 1)
        dome = t * (1 - .55 * (x / w) ** 2) + ridge
        return smax(edge, np.maximum((z - dome) * .85, -z - t), .012)

    m = max(w, L) * 1.1 + t + keel
    o = Prim(fn, c - m, c + m, bone, 0)
    o.scale = (c, R, w, L, t, keel)
    return o


def grow_scales(g, D, v, n, region, flow, w, L, t, keel=0.0, seed=1, lift=6.0):
    """Cover the skin inside `region` with rows of overlapping scales whose tips point along `flow`."""
    if not w:  # bare thick hide
        return []
    r = np.random.default_rng(seed)
    flow = V(*flow) / np.linalg.norm(flow)
    side = np.cross(V(0, 0, 1) if abs(flow[2]) < .8 else V(0, 1, 0), flow)
    ok = np.min([q.fn(v) for q in region], 0) < 0
    v, n = v[ok], n[ok]
    ok = g.sample(D, v + n * .05) > .03  # not down in a crease
    v, n = v[ok], n[ok]
    if not len(v):
        return []
    c = v.mean(0)
    # walk round the limb: rows across the flow, half a scale of offset every second row
    row = (v @ flow) / (L * .98)
    k = np.round(row)
    q = v - c
    ang = np.arctan2(q @ np.cross(flow, side), q @ side)
    near = np.abs(row - k) < .16
    out = []
    pts = np.zeros((0, 3), F)

    def put(i):
        nonlocal pts
        m = np.linalg.norm(v - v[i], axis=1) < w * .8
        z = n[m].mean(0)
        z = z / np.linalg.norm(z)
        y = flow - z * (flow @ z)
        if np.linalg.norm(y) < .2:  # facing along the flow: fan out from the middle
            y = v[i] - c - z * ((v[i] - c) @ z)
        y = y / max(np.linalg.norm(y), 1e-6)
        x = np.cross(y, z)
        # tip lifted off the skin so the next row tucks under it
        B = np.stack([x, y, z], 1).astype(F) @ rot(lift + r.uniform(-3, 5), r.uniform(-4, 4), r.uniform(-7, 7))
        s = r.uniform(.88, 1.12)
        out.append(scute(region[0].bone, v[i] + z * t * .5, B, w * s, L * s * 1.05, t, keel * s))
        pts = np.concatenate([pts, v[i:i + 1]])

    for a in np.unique(k):
        ids = np.flatnonzero(near & (k == a))
        ids = ids[np.argsort(ang[ids])]
        skip = (a % 2) * w * .85
        start = None
        for i in ids:
            start = v[i] if start is None else start
            if np.linalg.norm(v[i] - start) < skip:
                continue
            skip = 0
            if not len(pts) or np.linalg.norm(pts - v[i], axis=1).min() > min(w * 1.42, L * .95):
                put(i)
    for i in r.permutation(len(v))[:4000]:  # bald spots
        if not len(pts) or np.linalg.norm(pts - v[i], axis=1).min() > max(w, L) * 1.25:
            put(i)
    return out


def both(*prims):
    out = []
    for p in prims:
        out += [p, p.mirror()]
    return out


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


class Grid:
    def __init__(self, lo, hi, vox):
        self.lo, self.vox = V(*lo), vox
        self.n = np.ceil((V(*hi) - self.lo) / vox).astype(int) + 1
        self.ax = [self.lo[i] + np.arange(self.n[i], dtype=F) * vox for i in range(3)]

    def pts(self, s):
        return np.stack(np.meshgrid(*[self.ax[i][s[i]] for i in range(3)], indexing='ij'), -1)

    def box(self, lo, hi):
        a = np.clip(np.floor((lo - self.lo) / self.vox).astype(int), 0, self.n - 1)
        b = np.clip(np.ceil((hi - self.lo) / self.vox).astype(int) + 1, 1, self.n)
        return tuple(slice(x, max(y, x + 1)) for x, y in zip(a, b))

    def union(self, prims, margin=0.12):
        D = np.full(self.n, margin, F)
        for p in prims:
            s = self.box(p.lo - margin, p.hi + margin)
            D[s] = smin(D[s], p.fn(self.pts(s)).astype(F), p.k)
        return D

    def sample(self, D, p):
        return map_coordinates(D, ((p - self.lo) / self.vox).T, order=1, mode='nearest')

    def mesh(self, D):
        v, f, _, _ = marching_cubes(D, 0.0, gradient_direction='descent')
        return (v * self.vox + self.lo).astype(F), f

    def normals(self, D, p, e=None):
        e = e or self.vox
        n = np.stack([self.sample(D, p + e * d) - self.sample(D, p - e * d) for d in np.eye(3, dtype=F)], -1)
        return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)

    def shell(self, D, prims, t0, t1, k=0.012):
        """Fitted armour: the band between t0 and t1 above surface D, cut to the union of the given shapes."""
        cut = self.union(prims)
        return smax(smax(D - t1, t0 - D, k), cut, k)


def weights(prims, p, bones, sharp=26.0, keep=4):
    W = np.zeros((len(p), len(bones)), F)
    idx = {b: i for i, b in enumerate(bones)}
    best = np.full_like(W, 9.0)
    for q in prims:
        i = idx[q.bone]
        best[:, i] = np.minimum(best[:, i], q.fn(p))
    d = best - best.min(1, keepdims=True)
    W = np.exp(-sharp * d) * (best < 8)
    return top(W, keep)


def top(W, keep=4):
    j = np.argsort(-W, 1)[:, :keep]
    w = np.take_along_axis(W, j, 1)
    return j.astype(np.uint8), (w / w.sum(1, keepdims=True)).astype(F)


_rng = np.random.default_rng(7)
_N = _rng.random((48, 48, 48)).astype(F)


def noise(p, s):
    return map_coordinates(_N, (p * s).T % 48, order=1, mode='grid-wrap')


def fbm(p, s, o=4):
    out, a, t = 0, 0.5, 0
    for i in range(o):
        out = out + a * noise(p + i * 3.7, s * 2 ** i)
        t += a
        a *= 0.5
    return out / t


def cells(p, size, seed=1, warp=0.25):
    """Voronoi over the surface: (distance to the nearest crack, random value per cell)."""
    r = np.random.default_rng(seed)
    q = p + warp * size * np.stack([fbm(p + k, 2.2 / size, 2) - 0.5 for k in (0, 5, 9)], -1) * 2
    lo, hi = q.min(0) - size, q.max(0) + size
    g = np.stack(np.meshgrid(*[np.arange(a, b, size) for a, b in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3)
    g = g + (r.random(g.shape) - 0.5) * size * 0.95
    d, i = cKDTree(g).query(q, k=2, workers=-1)
    return ((d[:, 1] - d[:, 0]) * 0.5).astype(F), r.random(len(g))[i[:, 0]].astype(F)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
