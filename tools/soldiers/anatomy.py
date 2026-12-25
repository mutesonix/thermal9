"""Human parts shared by the soldier and Dao: head, hands, and how skin, cloth and gear look."""
from figure import *

L = lambda a, b, ra, rb=None, k=.02: limb('', a, b, ra, ra if rb is None else rb, k)
B = lambda c, r, k=.02, R=None: blob('', c, r, k, R)
X = lambda c, h, rnd=.006, k=.003, R=None: box('', c, h, min(rnd, min(h) * .95), k, R)
T = lambda a, b, r, k=.003, **q: tube('', a, b, r, k, **q)


def head(o, s=1.0, soft=0.0):
    """o: head joint. soft 0 = a man's face, 1 = a woman's. Returns (shape, eye sockets, eyeballs)."""
    P = lambda x, y, z: (o[0] + x * s, o[1] + y * s, o[2] + z * s)
    r = lambda *a: tuple(q * s for q in a)
    j = 1 - .24 * soft
    shape = [
        B(P(0, .137, .008), r(.074, .085, .096)), B(P(0, .085, .050), r(.059 * (1 - .06 * soft), .082, .060 - .002 * soft)),
        B(P(0, .032, .066), r(.040 * j, .026, .036)),
        *both(L(P(.052 * j, .058, .020), P(.020 * j, .018, .086), .017 * s * j, .015 * s * j), B(P(.040, .084 + .003 * soft, .083 - .006 * soft), r(.021, .015 + .003 * soft, .018))),
        *both(L(P(.044, .127, .090 - .006 * soft), P(.013, .125, .108 - .010 * soft), .0105 * s * (1 - .30 * soft), k=.014 + .012 * soft)),
        L(P(0, .116, .106), P(0, .080, .128 - .005 * soft), .0075 * s * (1 - .2 * soft), .0105 * s * (1 - .25 * soft), .012), *both(B(P(.011 - .002 * soft, .078, .114 - .003 * soft), r(.008 - .002 * soft, .007 - .001 * soft, .010), .008)),
        B(P(0, .053, .107 - .003 * soft), r(.023 - .003 * soft, .0052 + .0012 * soft, .009), .006), B(P(0, .044, .105 - .003 * soft), r(.019 - .003 * soft, .0062 + .0012 * soft, .009), .006),
        B(P(0, .021, .099), r(.017 * j, .014, .013), .014),
        *both(B(P(.078 - .004 * soft, .094, .008), r(.008 - .001 * soft, .031 - .004 * soft, .018 - .003 * soft), .006, rot(12, -18 + 8 * soft, 0))),
    ]
    if soft:
        shape += both(B(P(.031, .060, .064), r(.029 * soft, .032, .034), .02))
    sockets = both(B(P(.0305, .109, .117), r(.0185, .0095 + .0012 * soft, .016), .008))
    eyes = both(B(P(.0305, .108, .0945), r(.0125, .0115, .0125), .002))
    return shape, sockets, eyes


def face_shade(o, s=1.0, hot=.84, hair=None, lips=0.0, stubble=0.0):
    """hair: function p -> 0..1 where the scalp is covered"""
    def f(c):
        q = (c.p - V(*o)) / s
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        front = step(.05, .085, z)
        eye = np.exp(-((x - .0305) / .013) ** 2 - ((y - .108) / .0062) ** 2) * front
        iris = step(.0062 + .0012 * lips, .0045 + .0012 * lips, np.hypot(x - .0305, y - .108)) * front
        lash = np.exp(-((y - .1165 + 9 * (x - .031) ** 2) / .0022) ** 2) * step(.018, .015, np.abs(x - .0315)) * front
        brow = np.exp(-((y - .1285 - .003 * lips + (5 + 6 * lips) * (x - .028 - .006 * lips) ** 2) / (.0036 - .0012 * lips)) ** 2) * step(.021, .015, np.abs(x - .031)) * front
        nose = np.exp(-(x / .013) ** 2 - ((y - .083) / .020) ** 2) * front
        mouth = np.exp(-((y - .0487 - 6 * lips * x ** 2) / .0016) ** 2) * step(.024 - .003 * lips, .019 - .003 * lips, x) * front
        lip = step(.0115, .008, np.abs(y - .0487)) * step(.024, .018, x) * front
        beard = step(.075, .055, y) * step(.02, .06, z) * (1 - lip)
        H = hot + .08 * eye - .17 * nose - .16 * brow - .20 * mouth - .06 * lip + .05 * (fbm(c.p, 30, 2) - .5) - .03 * stubble * beard + .05 * step(.03, -.06, y)
        A = .42 + .06 * c.n[:, 1] + .04 * (fbm(c.p, 26, 2) - .5) - .28 * brow - .3 * lash - .2 * mouth - (.10 + .08 * lips) * lip + .15 * eye - .4 * iris - .10 * stubble * beard
        if hair is not None:
            m = hair(q) * step(.45, .62, fbm(c.p, 160, 2) * .5 + hair(q) * .6)
            H, A = H * (1 - m) + (.62 + .1 * noise(c.p * V(1, .3, 1), 190)) * m, A * (1 - m) + .05 * m
        d = .45 + .55 * c.a
        return H * (.55 + .45 * c.a) + .14 * c.k + .10 * c.kk, A * d + .08 * c.k
    return f


def hand(wrist, joints, r=.0105, palm=.017, k=.006):
    """joints: finger name -> points from the knuckle to the tip"""
    w = V(*wrist)
    kn = [V(*joints[f][0]) for f in ('Index', 'Middle', 'Ring', 'Pinky')]
    out = [L(w + (q - w) * .12, q, palm * .95, palm * .72, .014) for q in kn]
    for f, pts in joints.items():
        t = r * {'Thumb': 1.16, 'Middle': 1.02, 'Pinky': .84}.get(f, 1)
        if f == 'Thumb':
            out.append(L(w + (V(*pts[0]) - w) * .3, pts[0], palm * .9, t * 1.25, .012))
        out += [L(a, b, t * (1 - .08 * i), t * (1 - .08 * (i + 1)), k if i else .010) for i, (a, b) in enumerate(zip(pts[:-1], pts[1:]))]
    return out


def sole(a, b, wa, wb, h):
    """a left shoe's footprint from heel a to ball b (x, z), h thick"""
    a, b = V(*a), V(*b)

    def fn(p):
        q = p[..., [0, 2]]
        t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        w = wa + (wb - wa) * t - .16 * wa * np.exp(-((t - .42) / .2) ** 2)
        return smax(np.linalg.norm(q - a - t[..., None] * (b - a), axis=-1) - w, np.abs(p[..., 1] - h / 2) - h / 2, .006)

    return Prim(fn, (a[0] - .06, 0, a[1] - .06), (b[0] + .06, h + .004, b[1] + .06), '', .002)


def slab(pts, z=0.0):
    """everything in front of z inside a polygon drawn in the front view, mirrored to both sides"""
    P = np.array(pts, F)

    def fn(p):
        q = np.stack([np.abs(p[..., 0]), p[..., 1]], -1)
        d, s = np.full(q.shape[:-1], 9.0, F), np.ones(q.shape[:-1], F)
        for a, b in zip(P, np.roll(P, -1, 0)):
            e, w = b - a, q - a
            t = np.clip((w @ e) / (e @ e), 0, 1)
            d = np.minimum(d, np.linalg.norm(w - t[..., None] * e, axis=-1))
            c = np.stack([q[..., 1] >= a[1], q[..., 1] < b[1], e[0] * w[..., 1] > e[1] * w[..., 0]])
            s = np.where(c.all(0) | ~c.any(0), -s, s)
        return np.maximum(s * d, z - p[..., 2])

    hi = P.max(0) + .02
    return Prim(fn, (-hi[0], P[:, 1].min() - .02, z), (hi[0], hi[1], z + .25), '', .002)


def folds(p, along, size, amp, seed=0.0, stretch=.35):
    """cloth creases: ridged noise, long across `along` (unit vector) and short along it"""
    a = V(*along)
    t = (p @ a)[:, None] * a
    q = (p - t) * stretch + t
    n = fbm(q + seed, 1 / size, 3) - .5
    m = fbm(q * 1.9 + seed + 4, 1 / size, 2) - .5
    return amp * ((.13 - np.abs(n)) * 5 + (.12 - np.abs(m)) * 2.2)


def cloth(heat, alb, weave=.03, body=None, edge=1.0):
    """body: function p -> extra heat where the cloth lies on the skin"""
    def f(c):
        w = noise(c.p + 1, 420) - .5
        H = heat + edge * (.34 * c.kk + .12 * c.k) + weave * w + .07 * (fbm(c.p, 9) - .5) + .03 * c.n[:, 1]
        if body is not None:
            H = H + body(c.p)
        A = alb * (1 + 1.0 * c.kk + .3 * c.k + .5 * w + .5 * (fbm(c.p + 5, 7) - .5))
        return H * (.42 + .58 * c.a), A * (.35 + .65 * c.a)
    return f


def gear(heat, alb, web=0.0, pitch=.025, mark=None):
    """nylon and hard kit; web > 0: rows of webbing with a stitch every 38 mm"""
    def f(c):
        w = noise(c.p + 2, 380) - .5
        H = heat + .22 * np.maximum(c.k, 0) + .12 * np.minimum(c.k, 0) + .10 * c.kk + .03 * w + .06 * (fbm(c.p, 10) - .5)
        A = alb * (1 + .8 * c.k + .4 * c.kk + .4 * w + .4 * (fbm(c.p + 3, 9) - .5))
        if web:
            y = np.abs(((c.p[:, 1] / pitch) % 1) - .5)
            u = np.where(np.abs(c.n[:, 0]) > .7, c.p[:, 2], c.p[:, 0])
            s = np.abs(((u / .038) % 1) - .5)
            row = step(.30, .26, y)
            line = np.exp(-((y - .29) / .04) ** 2)
            st = np.exp(-((s - 0) / .045) ** 2) * row
            side = step(.75, .5, np.abs(c.n[:, 1]))
            H = H + side * web * (.10 * row - .16 * line - .09 * st)
            A = A * (1 + side * web * (.35 * row - .7 * line - .4 * st))
        if mark is not None:
            H, A = mark(c, H, A)
        return H * (.5 + .5 * c.a), A * (.35 + .65 * c.a)
    return f
