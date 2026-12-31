"""Simulates a blast (--kind he, grenade, cluster, thermo) as hot, expanding gas and writes it as a sequence of volumes for the game.

    python -m venv v && v/Scripts/pip install numba scipy pillow
    v/Scripts/python sim.py --kind he --cells 144 --out ../../public/fx/blast-he.vol     (about 10 min; --cells 64 = a quick look, 1 min; the shipped file: --cells 144)

The gas: velocity on a staggered grid, MacCormack advection, an exact pressure solve (sine / cosine transforms), buoyancy,
vorticity confinement. The burning charge makes new gas (divergence), so it really pushes the air away; the ground is
solid, the sides and the top are open. Dust is torn off the road wherever the air runs fast along it.
No wind in here: the game bends the cloud with its own wind (src/render/fx/volumeBlast.ts).

File: gzip of  u32 length of the header, JSON header, then for every frame the cloud (RGBA8: smoke, heat, light from the
sky, dust) and its motion (RGBA8, coarse grid).
"""
import argparse, gzip, json, math, os, struct, time
import numpy as np
from numba import njit, prange
from scipy.fft import dct, dst, idst
from PIL import Image

F = np.float32
SIZE = 19.2          # width of the domain (m), for a blast radius of 6 m
HEIGHT = 1.25        # height / width
TIMES = [0.02, 0.05, 0.08, 0.11, 0.15, 0.19, 0.24, 0.30, 0.37, 0.45, 0.54, 0.64, 0.76, 0.9, 1.06, 1.25, 1.47, 1.72, 2.0,
         2.35, 2.75, 3.2, 3.7, 4.3, 5.0, 5.8, 6.7, 7.7, 8.8, 10.0]
OUT = (72, 64, 72)   # x, y, z of the stored cloud
MOVE = (14, 16, 14)

# All of them for a blast radius of 6 m; the game scales them (and lets small ones run faster).
#   size: width of the domain   r0: radius of the charge   push: how much gas it makes   cool: how fast it stops glowing
#   lift, warm: buoyancy and how fast that fades   dust: how much the road gives   reach: how far out   jets, jet: fingers thrown out
KINDS = {
    'he': dict(size=19.2, r0=1.1, push=3.9, cool=2.2, lift=13.5, warm=.55, dust=22, reach=5.2, jets=13, jet=420),
    # a pop and a burst of dirt: little fire, gone at once
    'grenade': dict(size=16., r0=.8, push=3.6, cool=11., lift=7.5, warm=.8, dust=40, reach=4.6, jets=11, jet=520, out=(48, 48, 48), move=(12, 12, 12), until=7.),
    # bomblets that go off one after the other all over the place; their smoke grows together into a low bank
    'cluster': dict(size=23., r0=.62, push=3.7, cool=5.5, lift=5.5, warm=.8, dust=30, reach=8.5, jets=0, jet=0, out=(72, 48, 72), move=(16, 12, 16), until=9., pops=10),
    # fuel burning in the air: a slow, huge ball that rolls over the road and climbs into a mushroom
    'thermo': dict(size=27., r0=1.5, push=3.6, cool=.6, lift=11.5, warm=.42, dust=24, reach=7., jets=15, jet=330, burn=.13, lumps=2.4, out=(64, 60, 64)),
}


@njit(inline='always')
def tri(a, z, y, x):
    nz, ny, nx = a.shape
    x = min(max(x, 0.0), nx - 1.001); y = min(max(y, 0.0), ny - 1.001); z = min(max(z, 0.0), nz - 1.001)
    i = int(x); j = int(y); k = int(z)
    fx = x - i; fy = y - j; fz = z - k
    c00 = a[k, j, i] * (1 - fx) + a[k, j, i + 1] * fx
    c10 = a[k, j + 1, i] * (1 - fx) + a[k, j + 1, i + 1] * fx
    c01 = a[k + 1, j, i] * (1 - fx) + a[k + 1, j, i + 1] * fx
    c11 = a[k + 1, j + 1, i] * (1 - fx) + a[k + 1, j + 1, i + 1] * fx
    return (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz


@njit(inline='always')
def vel(u, v, w, z, y, x):
    """velocity at a point in cell units (cell centres at .5)"""
    return tri(w, z, y - .5, x - .5), tri(v, z - .5, y, x - .5), tri(u, z - .5, y - .5, x)


@njit(parallel=True, fastmath=True)
def back(a, u, v, w, s, oz, oy, ox):
    """semi-Lagrangian step; s = dt / h, o = where the samples of `a` sit in a cell"""
    out = np.empty_like(a)
    nz, ny, nx = a.shape
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx):
                z = k + oz; y = j + oy; x = i + ox
                a1, b1, c1 = vel(u, v, w, z, y, x)
                a2, b2, c2 = vel(u, v, w, z - .5 * s * a1, y - .5 * s * b1, x - .5 * s * c1)
                out[k, j, i] = tri(a, z - s * a2 - oz, y - s * b2 - oy, x - s * c2 - ox)
    return out


@njit(parallel=True, fastmath=True)
def correct(a, f, b, u, v, w, s, oz, oy, ox):
    """MacCormack: add back half the error, but never beyond what was there"""
    out = np.empty_like(a)
    nz, ny, nx = a.shape
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx):
                z = k + oz; y = j + oy; x = i + ox
                a1, b1, c1 = vel(u, v, w, z, y, x)
                a2, b2, c2 = vel(u, v, w, z - .5 * s * a1, y - .5 * s * b1, x - .5 * s * c1)
                kk = int(min(max(z - s * a2 - oz, 0), nz - 2)); jj = int(min(max(y - s * b2 - oy, 0), ny - 2)); ii = int(min(max(x - s * c2 - ox, 0), nx - 2))
                lo = 1e9; hi = -1e9
                for q in range(8):
                    t = a[kk + (q & 1), jj + ((q >> 1) & 1), ii + (q >> 2)]
                    lo = min(lo, t); hi = max(hi, t)
                out[k, j, i] = min(max(f[k, j, i] + .5 * (a[k, j, i] - b[k, j, i]), lo), hi)
    return out


def advect(a, u, v, w, s, oz=.5, oy=.5, ox=.5):
    f = back(a, u, v, w, s, oz, oy, ox)
    b = back(f, u, v, w, -s, oz, oy, ox)
    return correct(a, f, b, u, v, w, s, oz, oy, ox)


@njit(parallel=True, fastmath=True)
def confine(u, v, w, eps, h, dt):
    """vorticity confinement: gives back the small eddies the grid smears out"""
    nz, ny, nx = u.shape[0], u.shape[1], v.shape[2]
    cu = np.zeros((3, nz, ny, nx), F); m = np.zeros((nz, ny, nx), F)
    U = np.empty((nz, ny, nx), F); V = np.empty((nz, ny, nx), F); W = np.empty((nz, ny, nx), F)
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx):
                U[k, j, i] = .5 * (u[k, j, i] + u[k, j, i + 1]); V[k, j, i] = .5 * (v[k, j, i] + v[k, j + 1, i]); W[k, j, i] = .5 * (w[k, j, i] + w[k + 1, j, i])
    for k in prange(1, nz - 1):
        for j in range(1, ny - 1):
            for i in range(1, nx - 1):
                a = (W[k, j + 1, i] - W[k, j - 1, i]) - (V[k + 1, j, i] - V[k - 1, j, i])
                b = (U[k + 1, j, i] - U[k - 1, j, i]) - (W[k, j, i + 1] - W[k, j, i - 1])
                c = (V[k, j, i + 1] - V[k, j, i - 1]) - (U[k, j + 1, i] - U[k, j - 1, i])
                cu[0, k, j, i] = a; cu[1, k, j, i] = b; cu[2, k, j, i] = c
                m[k, j, i] = math.sqrt(a * a + b * b + c * c)
    f = np.zeros((3, nz, ny, nx), F)
    g = eps * dt / h * .5
    for k in prange(2, nz - 2):
        for j in range(2, ny - 2):
            for i in range(2, nx - 2):
                x = m[k, j, i + 1] - m[k, j, i - 1]; y = m[k, j + 1, i] - m[k, j - 1, i]; z = m[k + 1, j, i] - m[k - 1, j, i]
                l = math.sqrt(x * x + y * y + z * z) + 1e-5
                x /= l; y /= l; z /= l
                a = cu[0, k, j, i]; b = cu[1, k, j, i]; c = cu[2, k, j, i]
                f[0, k, j, i] = (y * c - z * b) * g; f[1, k, j, i] = (z * a - x * c) * g; f[2, k, j, i] = (x * b - y * a) * g
    for k in prange(1, nz):
        for j in range(1, ny):
            for i in range(1, nx):
                u[k, j, i] += h * .5 * (f[0, k, j, i] + f[0, k, j, i - 1])
                v[k, j, i] += h * .5 * (f[1, k, j, i] + f[1, k, j - 1, i])
                w[k, j, i] += h * .5 * (f[2, k, j, i] + f[2, k - 1, j, i])


class Pressure:
    def __init__(self, nz, ny, nx, h):
        lam = lambda n, o: 2 - 2 * np.cos((np.arange(n) + o) * np.pi / n)
        self.d = ((lam(nz, 1)[:, None, None] + lam(ny, .5)[None, :, None] + lam(nx, 1)[None, None, :]) / (h * h)).astype(F)
        self.h = h

    def solve(self, u, v, w, div):
        """make the flow spread by exactly `div` (1/s)"""
        h = self.h
        r = (u[:, :, 1:] - u[:, :, :-1] + v[:, 1:] - v[:, :-1] + w[1:] - w[:-1]) / h - div
        r = dst(dst(-r, 2, axis=2, norm='ortho', workers=-1), 2, axis=0, norm='ortho', workers=-1)
        r = dct(r, 4, axis=1, norm='ortho', workers=-1) / self.d
        r = dct(r, 4, axis=1, norm='ortho', workers=-1)
        p = idst(idst(r, 2, axis=2, norm='ortho', workers=-1), 2, axis=0, norm='ortho', workers=-1).astype(F)
        u[:, :, 1:-1] -= (p[:, :, 1:] - p[:, :, :-1]) / h
        u[:, :, 0] -= 2 * p[:, :, 0] / h; u[:, :, -1] += 2 * p[:, :, -1] / h
        w[1:-1] -= (p[1:] - p[:-1]) / h
        w[0] -= 2 * p[0] / h; w[-1] += 2 * p[-1] / h
        v[:, 1:-1] -= (p[:, 1:] - p[:, :-1]) / h
        v[:, 0] = 0; v[:, -1] += 2 * p[:, -1] / h


@njit(parallel=True, fastmath=True)
def shade(sigma, h, dirs):
    """light from the open sky that still reaches each cell"""
    nz, ny, nx = sigma.shape
    out = np.zeros_like(sigma)
    for q in range(len(dirs)):
        dx, dz = dirs[q]
        tau = np.zeros((nz, nx), F)
        step = h * math.sqrt(1 + dx * dx + dz * dz)
        for j in range(ny - 1, -1, -1):
            nt = np.empty((nz, nx), F)
            for k in prange(nz):
                for i in range(nx):
                    x = min(max(i + dx, 0.), nx - 1.001); z = min(max(k + dz, 0.), nz - 1.001)
                    a = int(x); b = int(z); fx = x - a; fz = z - b
                    t = (tau[b, a] * (1 - fx) + tau[b, a + 1] * fx) * (1 - fz) + (tau[b + 1, a] * (1 - fx) + tau[b + 1, a + 1] * fx) * fz
                    nt[k, i] = t + sigma[k, j, i] * step
                    out[k, j, i] += math.exp(-t - .5 * sigma[k, j, i] * step) / len(dirs)
            tau = nt
    return out


@njit(parallel=True, fastmath=True)
def resample(a, lo, hi, n):
    """box (cell units) to n = x, y, z samples, averaging when it shrinks"""
    nx, ny, nz = n
    out = np.zeros((nz, ny, nx), F)
    sx = (hi[0] - lo[0]) / nx; sy = (hi[1] - lo[1]) / ny; sz = (hi[2] - lo[2]) / nz
    m = max(1, int(math.ceil(max(sx, sy, sz))))
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx):
                s = 0.
                for c in range(m):
                    for b in range(m):
                        for d in range(m):
                            s += tri(a, lo[2] + (k + (c + .5) / m) * sz - .5, lo[1] + (j + (b + .5) / m) * sy - .5, lo[0] + (i + (d + .5) / m) * sx - .5)
                out[k, j, i] = s / m ** 3
    return out


def noise(shape, scale, rng, octaves=3):
    """smooth noise around 0, about -1..1"""
    out = np.zeros(shape, F); amp = 1.
    for _ in range(octaves):
        n = [max(2, int(s / scale) + 3) for s in shape]
        g = rng.normal(size=n).astype(F)
        ax = [np.linspace(0, m - 1.01, s) for m, s in zip(n, shape)]
        for d in range(3):
            i = ax[d].astype(int); f = ax[d] - i; f = (f * f * (3 - 2 * f)).astype(F)
            sh = [1, 1, 1]; sh[d] = -1
            g = np.take(g, i, d) * (1 - f.reshape(sh)) + np.take(g, i + 1, d) * f.reshape(sh)
        out += g * amp; amp *= .55; scale *= .5
    return out


def run(a, K):
    n = a.cells; h = SIZE / n
    nz, ny, nx = n, int(n * HEIGHT), n
    rng = np.random.default_rng(a.seed)
    u = np.zeros((nz, ny, nx + 1), F); v = np.zeros((nz, ny + 1, nx), F); w = np.zeros((nz + 1, ny, nx), F)
    Z, Y, X = np.meshgrid((np.arange(nz) + .5) * h - SIZE / 2, (np.arange(ny) + .5) * h, (np.arange(nx) + .5) * h - SIZE / 2, indexing='ij')
    X = X.astype(F); Y = Y.astype(F); Z = Z.astype(F)
    lump = noise(X.shape, .8 / h, rng) * K.get('lumps', 1.)
    rough = np.clip(1 + .75 * noise(X.shape, .55 / h, rng), .1, 2.2)
    fuel = np.zeros_like(X); heat = np.zeros_like(X); soot = np.zeros_like(X); dust = np.zeros_like(X)
    warm = np.zeros_like(X)    # what lifts the cloud: it stays warm long after it stopped glowing
    # when, where and how big: the charge, or every bomblet
    fires = [(0., 0., 0., K['r0'])]
    for i in range(1, K.get('pops', 1)):
        az = i * 2.4 + rng.uniform(-.4, .4); d = 6.6 * math.sqrt((i + rng.uniform(-.3, .3)) / K['pops'])
        fires.append((.1 + .085 * i + rng.uniform(-.03, .03), math.cos(az) * d, math.sin(az) * d, K['r0'] * rng.uniform(.8, 1.2)))
    fires.sort(); lit = 0; last = 0.
    # the charge does not go off evenly: fingers of dirt and gas are thrown out ahead of the ball
    jets = []
    for i in range(K['jets']):
        az = (i + rng.uniform(-.35, .35)) / K['jets'] * 2 * np.pi; el = rng.uniform(.45, 1.25)
        jets.append((np.cos(az) * np.cos(el), np.sin(el), np.sin(az) * np.cos(el), rng.uniform(.6, 1.25)))
    grit = np.clip(.8 + 1.1 * noise((nz, 1, nx), 1.1 / h, rng, 3), .0, 3)
    kick = [noise((nz, 1, nx), .8 / h, rng, 2)[:, 0] for _ in range(4)]
    P = Pressure(nz, ny, nx, h)
    dirs = np.array([(0, 0), (.7, 0), (-.7, 0), (0, .7), (0, -.7), (1.1, 1.1), (-1.1, 1.1), (1.1, -1.1), (-1.1, -1.1)], F)
    # calm air at the open sides, or it starts to blow in by itself
    rim = lambda m: np.minimum(1, np.minimum(np.arange(m), np.arange(m)[::-1]) / (.09 * n)).astype(F)
    calm = lambda q, dt, axes: [np.multiply(q, np.exp(-dt * 14 * (1 - (rim(q.shape[ax]) if ax != 1 else np.minimum(1, np.arange(q.shape[1])[::-1] / (.12 * n)).astype(F))) ** 2).reshape([-1 if d == ax else 1 for d in range(3)]).astype(F), out=q) for ax in axes]
    frames = []; t = 0.; at = 0; t0 = time.time(); steps = 0
    while at < len(TIMES):
        while lit < len(fires) and fires[lit][0] <= t + 1e-6:
            _, cx, cz, r0 = fires[lit]; lit += 1; last = t
            ball = np.clip((r0 + .2 * r0 * lump - np.sqrt((X - cx) ** 2 + (Y - .35) ** 2 + (Z - cz) ** 2)) / .25, 0, 1)
            fuel += ball * rough; heat = np.maximum(heat, ball * 1.15); soot = np.maximum(soot, ball); warm = np.maximum(warm, ball)
        since = t - last
        top = max(np.abs(u).max(), np.abs(v).max(), np.abs(w).max(), 14.)
        dt = min(.04, 3. * h / top, .012 if since < .25 else 1)
        hit = t + dt >= TIMES[at] - 1e-6
        if hit: dt = TIMES[at] - t
        # new gas from the burning charge
        burn = 1 - math.exp(-dt / K.get('burn', .055))
        div = fuel * burn / dt * a.push
        fuel = fuel * (1 - burn)
        if t < .1:
            for jx, jy, jz, p in jets:
                along = X * jx + Y * jy + Z * jz
                off = np.sqrt(np.maximum(X * X + Y * Y + Z * Z - along * along, 0))
                k = np.clip(1 - off / (.12 + .13 * along), 0, 1) * (along > .2) * (along < 2.2)
                g = (k * dt * K['jet'] * p).astype(F)
                u[:, :, 1:] += g * jx; v[:, 1:] += g * jy; w[1:] += g * jz
                dust = np.maximum(dust, k * .9 * min(1, t / .05))
        # buoyancy, and the weight of what the gas carries
        lift = K['lift'] * warm - 1.0 * dust
        v[:, 1:-1] += dt * .5 * (lift[:, 1:] + lift[:, :-1])
        confine(u, v, w, 1.1 + 2.5 * math.exp(-t / .5), h, dt)
        P.solve(u, v, w, div)
        s = dt / h
        # the road tears at the air that runs along it and gives its dust to it
        speed = np.sqrt((.5 * (u[:, 0, 1:] + u[:, 0, :-1])) ** 2 + (.5 * (w[1:, 0] + w[:-1, 0])) ** 2)
        reach = np.clip(1.5 - np.sqrt(X[:, 0] ** 2 + Z[:, 0] ** 2) / K['reach'], 0, 1)
        up = np.clip((speed - 1.2) / 4, 0, 1.4) * grit[:, 0] * reach * dt * K['dust'] * math.exp(-since / 1.0)
        for j in range(max(1, int(round(.45 / h)))): dust[:, j] = np.minimum(1.4, dust[:, j] + up / (1 + j * h * 3))
        for q in (u, v, w): calm(q, dt, (0, 1, 2)); np.clip(q, -40, 40, out=q)
        # rough ground trips the fast air into rolls: the dust comes up in billows, not as a sheet
        j = int(.5 / h) + 1
        trip = np.clip(speed - 1, 0, 9) * reach * 9 * dt * math.exp(-since / .9)
        q = min(3.99, t / .22) % 4; a0 = kick[int(q)]; a1 = kick[(int(q) + 1) % 4]; g = a0 * (1 - q % 1) + a1 * (q % 1)
        for y in range(1, 2 * j): v[:, y] += (trip * g * math.sin(math.pi * y / (2 * j))).astype(F)
        k = math.exp(-dt * 1.6)
        u[:, 0] *= k; w[:, 0] *= k
        heat, soot, dust, fuel, warm = (advect(q, u, v, w, s) for q in (heat, soot, dust, fuel, warm))
        u, v, w = advect(u, u, v, w, s, .5, .5, 0.), advect(v, u, v, w, s, .5, 0., .5), advect(w, u, v, w, s, 0., .5, .5)
        # it glows its heat away: the hotter the faster
        heat = np.maximum(heat, 0)
        heat = heat / np.cbrt(1 + 3 * a.cool * dt * heat ** 3) * math.exp(-dt * .22)
        warm = np.maximum(warm * math.exp(-dt * K['warm']), 0)
        soot = np.maximum(soot * math.exp(-dt * .11), 0); dust = np.maximum(dust * math.exp(-dt * .17), 0)
        t += dt; steps += 1
        if hit:
            frames.append(store(u, v, w, heat, soot, dust, h, dirs, t))
            print(f'{at:2d} t={t:5.2f} steps={steps} umax={top:5.1f} box={frames[-1]["box"]} {time.time() - t0:.0f}s', flush=True)
            at += 1
    return frames


def store(u, v, w, heat, soot, dust, h, dirs, t):
    nz, ny, nx = heat.shape
    seen = soot + dust > .02
    lo, hi = [], []
    for ax, m in ((2, nx), (1, ny), (0, nz)):
        idx = np.where(seen.any(axis=tuple(q for q in range(3) if q != ax)))[0]
        lo.append(max(0, idx[0] - 2)); hi.append(min(m, idx[-1] + 3))
    lo[1] = 0
    sky = shade((soot * 1.5 + dust * .9).astype(F), h, dirs)
    L = np.array(lo, np.float64); H = np.array(hi, np.float64)
    q = lambda a, k: np.clip(resample(a.astype(F), L, H, OUT) * k * 255 + .5, 0, 255).astype(np.uint8)
    cloud = np.stack([q(soot, .8), q(heat, .8), q(sky, 1.), q(dust, .7)], -1)
    uc = .5 * (u[:, :, 1:] + u[:, :, :-1]); vc = .5 * (v[:, 1:] + v[:, :-1]); wc = .5 * (w[1:] + w[:-1])
    mv = np.stack([resample(c.astype(F), L, H, MOVE) for c in (uc, vc, wc)], -1)
    top = max(.5, float(np.abs(mv).max()))
    move = np.full(mv.shape[:3] + (4,), 255, np.uint8)
    move[..., :3] = np.clip(mv / top * 127 + 128, 1, 255).astype(np.uint8)
    box = [round(float(c), 3) for c in (lo[0] * h - SIZE / 2, 0, lo[2] * h - SIZE / 2, hi[0] * h - SIZE / 2, hi[1] * h, hi[2] * h - SIZE / 2)]
    return dict(t=round(float(t), 3), box=box, top=round(top, 3), cloud=cloud, move=move)


def look(frames, path):
    """contact sheet, seen from the side, to judge the shapes without the game"""
    W, H = 240, 300; pick = frames
    cols = 6; sheet = Image.new('RGB', (cols * W, math.ceil(len(pick) / cols) * H))
    for n, f in enumerate(pick):
        c = f['cloud'].astype(np.float32) / 255; b = f['box']
        dz = (b[5] - b[2]) / c.shape[0]
        T = np.ones(c.shape[1:3], np.float32); out = np.zeros(c.shape[1:3] + (3,), np.float32)
        for k in range(c.shape[0]):
            s = c[k]; sig = s[..., 0] / .8 * 1.6 + s[..., 3] / .7 * .9; al = 1 - np.exp(-sig * dz)
            g = np.clip(s[..., 1] / .8 * 1.3 - .3, 0, 1)[..., None]
            fire = np.concatenate([np.clip(g * 3, 0, 1), np.clip(g * 1.9 - .25, 0, 1), np.clip(g * 2 - 1, 0, 1)], -1) * g ** .5 * 2.2
            mixd = (s[..., 3] / (s[..., 3] + s[..., 0] + 1e-4))[..., None]
            col = (np.array([.3, .29, .28]) * (1 - mixd) + np.array([.62, .55, .45]) * mixd) * (.12 + s[..., 2:3]) + fire
            out += (T * al)[..., None] * col; T *= 1 - al
        out += T[..., None] * np.array([.12, .14, .17])
        im = Image.fromarray((np.clip(out[::-1], 0, 1) ** .8 * 255).astype(np.uint8))
        k = W / SIZE
        im = im.resize((max(1, int((b[3] - b[0]) * k)), max(1, int(b[4] * k))), Image.BILINEAR)
        cell = Image.new('RGB', (W, H), (31, 36, 43)); cell.paste(im, (int((b[0] + SIZE / 2) * k), H - im.height))
        sheet.paste(cell, (n % cols * W, n // cols * H))
    sheet.save(path)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--kind', choices=list(KINDS), default='he')
    p.add_argument('--cells', type=int, default=128); p.add_argument('--seed', type=int, default=7)
    p.add_argument('--push', type=float); p.add_argument('--cool', type=float)
    p.add_argument('--out', default='blast.vol'); p.add_argument('--sheet', default='')
    a = p.parse_args()
    K = KINDS[a.kind]; a.push = a.push or K['push']; a.cool = a.cool or K['cool']
    SIZE = K['size']; OUT = K.get('out', OUT); MOVE = K.get('move', MOVE); TIMES = [t for t in TIMES if t <= K.get('until', 99)]
    fr = run(a, K)
    head = json.dumps(dict(size=OUT, move=MOVE, radius=6, span=SIZE, tall=SIZE * HEIGHT, frames=[dict(t=f['t'], box=f['box'], top=f['top']) for f in fr])).encode()
    head += b' ' * (-len(head) % 4)
    raw = struct.pack('<I', len(head)) + head + b''.join(f['cloud'].tobytes() + f['move'].tobytes() for f in fr)
    with open(a.out, 'wb') as o: o.write(gzip.compress(raw, 9, mtime=0))
    print(f'{a.out}: {os.path.getsize(a.out) / 1e6:.1f} MB (raw {len(raw) / 1e6:.0f} MB)')
    if a.sheet: look(fr, a.sheet)
