"""Builds the large infected: sculpt -> low-poly + baked texture -> skinned GLB.

  python tools/infected/build_infected.py <out dir> [tyrant juggernaut plated parts] [--fast]
Needs: pip install bpy scikit-image scipy pillow. Then compress (see docs/INFECTED_MODELS.md).
"""
import sys, os, json, struct, io, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from PIL import Image
from sculpt import *
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.ndimage import label, find_objects, binary_dilation, shift
import creatures as C

FAST = '--fast' in sys.argv
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
OUT = ARGS[0]
WANT = ARGS[1:] or ['tyrant', 'juggernaut', 'plated', 'parts']


def ao(g, D, p, n, s=1.0):
    o, w = 0, 0
    for h, a in ((.012, .9), (.03, .8), (.07, .7), (.13, .45)):
        h *= s
        o = o + a * np.clip((h - g.sample(D, p + n * h)) / h, 0, 1)
        w += a
    return 1 - np.clip(o / w * 1.35, 0, 1)


def curv(g, D, p, n, h=.012):
    """+1 raised edge .. -1 crease"""
    e = np.eye(3, dtype=F)
    l = sum(g.sample(D, p + h * s * d) for d in e for s in (1, -1)) - 6 * g.sample(D, p)
    return np.clip(l / h * .8, -1, 1)


def flesh(g, D, p, n, c, hot=0.0):
    """grey value of bare infected skin: pale raised muscle, dark creases, veins"""
    k = curv(g, D, p, n)
    a = ao(g, D, p, n)
    d, _ = cells(p, .085, 4, .5)
    vein = np.exp(-(d / .003) ** 2) * step(.48, .64, fbm(p + 4, 5, 2))
    v = .40 + hot + .16 * k + .16 * (fbm(p, 9) - .5) + .10 * (fbm(p, 45, 2) - .5) + .17 * vein + .05 * n[:, 1]
    return v * (.38 + .62 * a)


def metal(g, D, p, n, base=.17):
    k = curv(g, D, p, n, .008)
    a = ao(g, D, p, n)
    wear = step(.12, .5, k) * step(.35, .6, fbm(p, 14, 3))
    scr = step(.70, .76, noise(p * V(3, 1, 3) + 9, 26)) * step(.5, .65, fbm(p + 7, 6, 2))
    v = base + .07 * (fbm(p, 6) - .5) * 2 + .16 * wear + .08 * scr + .06 * n[:, 1] - .05 * step(.1, .6, -k)
    return np.maximum(v, .05) * (.45 + .55 * a)


def hide(g, D, p, n, scales, base=.25):
    """horn and thick skin: growth rings and worn tips on the scales, wrinkled leather between them"""
    best, id_ = np.full(len(p), 9, F), np.zeros(len(p), int)
    x, y = np.zeros(len(p), F), np.zeros(len(p), F)
    for i, q in enumerate(scales):
        c, R, w, L, *_ = q.scale
        d = q.fn(p)
        m = d < best
        l = (p[m] - c) @ R
        best[m], id_[m], x[m], y[m] = d[m], i, l[:, 0] / w, l[:, 1] / L
    on = step(.012, .003, best)
    tone = np.random.default_rng(len(scales)).random(max(1, len(scales)))[id_]
    k, a = curv(g, D, p, n, .010), ao(g, D, p, n)
    r = np.sqrt(x * x + (y + .75) ** 2 * .55)
    rings = np.sin(r * 34 + 5 * fbm(p, 14, 2))
    grain = noise(p * V(1, 1, 1) + tone[:, None] * 9, 70) - .5
    horn = base + .13 * (tone - .5) + .035 * rings + .17 * step(.35, 1.0, np.maximum(y, np.abs(x) * .9)) - .06 * step(.1, -.8, y) + .16 * np.maximum(k, 0) + .12 * (fbm(p, 16, 3) - .5) + .05 * grain
    horn = horn - .10 * step(.74, .78, noise(p + 3, 24)) * step(.5, .62, fbm(p + 8, 7, 2))  # chips and gouges
    d1, _ = cells(p, .020, 4, .5)
    d2, _ = cells(p, .075, 9, .6)
    leather = base + .06 - .10 * np.exp(-(d1 / .0022) ** 2) - .08 * np.exp(-(d2 / .004) ** 2) + .10 * (fbm(p, 12) - .5) + .10 * k
    v = leather * (1 - on) + horn * on + .05 * n[:, 1]
    bump = (1 - on) * (.005 * step(0, .012, d2) + .0015 * step(0, .005, d1) - .003)  # pebbled like a rhino
    return np.clip(np.maximum(v, .05) * (.20 + .80 * a), 0, 1), p + n * bump[:, None]


def join(parts):
    vs, fs, off = [], [], 0
    keys = parts[0].keys() - {'v', 'f'}
    for q in parts:
        vs.append(q['v'])
        fs.append(q['f'] + off)
        off += len(q['v'])
    return dict(v=np.concatenate(vs), f=np.concatenate(fs), **{k: np.concatenate([q[k] for q in parts]) for k in keys})


# ---------------------------------------------------------------------------------------------- plates and shards
def split(g, S, small=60):
    """connected solids of a field -> [(slices, field that holds only that solid)]"""
    lab, n = label(S < 0)
    out = []
    for i, sl in enumerate(find_objects(lab), 1):
        if (lab[sl] == i).sum() < small:
            continue
        sl = tuple(slice(max(0, x.start - 2), min(m, x.stop + 2)) for x, m in zip(sl, g.n))
        q, l = S[sl], lab[sl]
        out.append((sl, np.where((l == i) | ((l == 0) & binary_dilation(l == i, iterations=2)), q, np.maximum(np.abs(q), g.vox))))
    return out


def sub(g, sl, Q):
    v, f, _, _ = marching_cubes(np.pad(Q, 1, constant_values=g.vox), 0.0, gradient_direction='descent')
    return ((v - 1 + [s.start for s in sl]) * g.vox + g.lo).astype(F), f


def fracture(g, sl, Q, n, seed, scales=()):
    """break one solid into n closed pieces: between its scales, or a warped Voronoi split when it has none"""
    r = np.random.default_rng(seed)
    P = g.pts(sl)
    if len(scales) > 1:
        C_ = np.array([q.scale[0] for q in scales])
        n = min(n, len(scales))
        s = [int(r.integers(len(C_)))]
        while len(s) < n:
            s.append(int(np.min([np.linalg.norm(C_ - C_[i], axis=1) for i in s], 0).argmax()))
        own = np.argmin([np.linalg.norm(C_ - C_[i], axis=1) for i in s], 0)
        w = (fbm(P.reshape(-1, 3), 22, 2) - .5).reshape(P.shape[:3]) * .03
        d = np.stack([np.min([q.fn(P) for q, o in zip(scales, own) if o == i], 0) + w * (1 if i % 2 else -1) for i in range(n)])
        return pieces(g, sl, Q, d)
    ins = P[Q < 0]
    c = [ins[r.integers(len(ins))]]
    while len(c) < n:  # spread the seeds, with some luck in it so sizes differ
        t = ins[r.integers(len(ins), size=12)]
        d = np.min([np.linalg.norm(t - q, axis=1) for q in c], 0)
        c.append(t[np.argmax(d * r.uniform(.45, 1, 12))])
    w = np.stack([fbm(P.reshape(-1, 3) + k, 11, 3) - .5 for k in (1, 6, 12)], -1).reshape(P.shape) * .085
    return pieces(g, sl, Q, np.stack([np.linalg.norm(P + w - q, axis=-1) for q in c]))


def pieces(g, sl, Q, d):
    o = np.sort(d, 0)
    out = []
    for i in range(len(d)):
        e = np.where(d[i] == o[0], o[0] - o[1], d[i] - o[0]) * .5
        S = np.maximum(Q, e)
        if (S < 0).sum() > 25:
            out.append((S, *sub(g, sl, S)))
    return out


class Armour:
    """Collects plates (intact, one bone each) and the pieces every plate breaks into."""

    def __init__(self, g, bones, shade):
        self.g, self.idx, self.shade = g, {b: i for i, b in enumerate(bones)}, shade
        self.plates, self.shards, self.info, self.sinfo = [], [], [], []

    def add(self, S, prims, size=.0011, lo=3, hi=9, k=None, scales=()):
        for sl, Q in split(self.g, S):
            v, f = sub(self.g, sl, Q)
            if not len(f):
                continue
            c = v.mean(0)
            d = np.stack([q.fn(v) for q in prims], 1)
            names = [q.bone for q in prims]
            votes = np.bincount([self.idx[names[i]] for i in d.argmin(1)])
            bone = int(votes.argmax())
            pid = len(self.info)
            lum, glow, v2 = self.shade(v, S, pid)
            W = np.zeros((len(v), 4), F)
            W[:, 0] = 1
            J = np.zeros((len(v), 4), np.uint8)
            J[:, 0] = bone
            self.plates.append(dict(v=v2, f=f, lum=lum, glow=glow, wj=J, ww=W, piece=np.full(len(v), pid)))
            vol = (Q < 0).sum() * self.g.vox ** 3
            n = k or int(np.clip(2 + vol / size, lo, hi))
            self.info.append(dict(bone=[b for b, i in self.idx.items() if i == bone][0], c=[round(float(x), 4) for x in c]))
            for T, v, f in fracture(self.g, sl, Q, n, pid * 31 + 5, [q for q in scales if self.g.sample(S, q.scale[0][None])[0] < .01 and q.fn(v).min() < .004]) if n > 1 else []:
                lum, glow, v2 = self.shade(v, S, pid)
                inside = step(-self.g.vox * .4, -self.g.vox * 1.3, self.g.sample(S, v))
                raw = self.raw + .22 * (fbm(v, 60, 2) - .5)
                lum = lum * (1 - inside) + raw * inside
                sid = len(self.sinfo)
                self.shards.append(dict(v=v2, f=f, lum=np.clip(lum, 0, 1), glow=glow * (1 - inside), wj=J[:1].repeat(len(v), 0), ww=W[:1].repeat(len(v), 0), piece=np.full(len(v), sid)))
                self.sinfo.append(pid)

    raw = .40  # fresh break


# ------------------------------------------------------------------------------------------------ colour + layers
def sculpt_creature(c, vox):
    """-> (skinned layers sharing one atlas, shard layer, plate table)"""
    g = Grid(c['lo'], c['hi'], vox)
    bones = [b[0] for b in C.skeleton(c['joints'])]
    idx = {b: i for i, b in enumerate(bones)}
    D = g.union(c['body'])

    def rigid(prims, p):
        d = np.stack([q.fn(p) for q in prims], 1)
        b = np.array([idx[q.bone] for q in prims])[d.argmin(1)]
        W = np.zeros((len(p), len(bones)), F)
        W[np.arange(len(p)), b] = 1
        return top(W)

    if c['name'] == 'tyrant':
        j = c['joints']
        # hollow the chest core a little
        for q, r in c['core'][:1]:
            D = smax(D, -g.union([blob('chest', q, (r * .75, r * .8, r * .55), 0)]), .05)
        hz = np.array(j['headc'])
        D = smax(D, -g.union([blob('head', hz + [0, -.115, .19], (.078, .05, .15), 0, rot(14))]), .015)
        D = np.minimum(D, g.union(c['teeth']))
        v, f = g.mesh(D)
        n = g.normals(D, v)
        d1, r1 = cells(v, c['bigcrack'], 2, .35)
        d2, _ = cells(v, .06, 6, .4)
        near = np.max([np.exp(-(np.linalg.norm(v - V(*q), axis=1) / (r * 2.0)) ** 2) for q, r in c['core']], 0)
        patch = step(.54, .70, fbm(v + 2, 3.2, 2))
        amt = np.clip(near * 1.5 + patch * .5, 0, 1)
        tent = np.min([q.fn(v) for q in c['tent']], 0) < .012
        crack = np.exp(-(d1 / (.0028 + .005 * amt)) ** 2) * amt + .55 * np.exp(-(d2 / .003) ** 2) * np.clip(near * 1.5, 0, 1)
        core = np.max([step(r * .95, r * .35, np.linalg.norm(v - V(*q), axis=1)) for q, r in c['core']], 0)
        eye = np.max([step(.030, .012, np.linalg.norm(v - (hz + V(s * .066, .030, .165)), axis=1)) for s in (1, -1)], 0)
        mouth = step(.10, .05, np.linalg.norm((v - (hz + V(0, -.11, .14))) * V(1, 1.6, .8), axis=1)) * step(.75, .4, ao(g, D, v, n))
        glow = np.clip(crack + core * (.75 + .5 * (fbm(v, 18) - .5)) + eye + mouth * .7, 0, 1)
        lum = flesh(g, D, v, n, c, -.13)
        # hide: cracked stone cells between muscles
        lum = lum * (1 - .35 * np.exp(-(d1 / .006) ** 2)) + (r1 - .5) * .04
        # ridges on the tentacles
        tooth = np.min([q.fn(v) for q in c['teeth']], 0) < .004
        lum = np.where(tooth, .62, np.where(tent, lum * (1 + .3 * np.sin(np.linalg.norm(v - V(0, 1.45, -.2), axis=1) * 130)), lum))
        lum = np.clip(lum + glow * .75 + .05 * amt, 0, 1)
        v2 = v + n * (.010 * step(0, .03, d1) - .008 + .006 * (fbm(v, 26, 2) - .5))[:, None] * (1 - core[:, None])
        wj, ww = weights(c['body'], v, bones)
        body = dict(v=v2, f=f, lum=lum, glow=glow, wj=wj, ww=ww, piece=np.zeros(len(v)))

        A = grow_armour(g, D, v, n, bones, c)
        return [('body', body), ('armor', join(A.plates))], ('shards', join(A.shards)), A

    # Juggernaut and Plated: a hot body with hide and horn growing out of it
    hc = np.array(c['joints']['headc'])
    if c['mouth']:
        D = smax(D, -g.union(c['mouth']), .012)
    D = np.minimum(D, g.union(c['teeth']))
    v, f = g.mesh(D)
    n = g.normals(D, v)
    a = ao(g, D, v, n)
    lum = flesh(g, D, v, n, c, c['skin'])
    d, _ = cells(v, .024, 3, .5)  # leathery grain
    lum = lum * (1 - .20 * np.exp(-(d / .0022) ** 2))
    if c.get('trousers'):
        leg = step(.99, .93, v[:, 1] + .05 * (fbm(v, 7, 2) - .5))
        fold = fbm(v * V(1, .35, 1), 16, 3)
        lum = lum * (1 - leg) + leg * (.24 - .08 * (v[:, 1] < .10) + .22 * (fold - .5)) * (.4 + .6 * a)
    glow = np.zeros(len(v), F)
    for q, r in c['eyes']:
        glow = np.maximum(glow, step(r, r * .4, np.linalg.norm(v - (hc + V(*q)), axis=1)))
    q, r = c['throat']
    glow = np.maximum(glow, .7 * step(1.2, .5, np.linalg.norm((v - (hc + V(*q))) / V(*r), axis=1)) * step(.75, .35, a))
    d, _ = cells(v, .11, 8, .5)
    glow = np.maximum(glow, .5 * np.exp(-(d / .004) ** 2) * step(.54, .68, fbm(v + 3, 4, 2)) * step(.98, 1.05, v[:, 1]))
    tooth = np.min([q.fn(v) for q in c['teeth']], 0) < .004
    lum = np.clip(np.where(tooth, .60, lum + glow * .8), 0, 1)
    wj, ww = weights(c['body'], v, bones)
    body = dict(v=v, f=f, lum=lum, glow=glow, wj=wj, ww=ww, piece=np.zeros(len(v)))
    A = grow_armour(g, D, v, n, bones, c)
    return [('body', body), ('armor', join(A.plates))], ('shards', join(A.shards)), A


def grow_armour(g, D, v, n, bones, c):
    """hide plates: a pad of thick skin with rows of scales on it and the horns that root there"""
    grown = []
    roots = [p['pad'] for p in c['armor']]
    for i, p in enumerate(c['armor']):
        pad = p['pad']
        sc = grow_scales(g, D, v, n, pad, p['flow'], p['w'], p['L'], p['t'], p.get('keel', 0), i * 7 + 3, p.get('lift', 6))
        t0, t1 = p.get('skin', (-.010, .016))
        S = g.shell(D, pad, t0, t1, k=.02)
        if sc:
            S = smin(S, smax(g.union(sc), t0 - D, .006), .008)
        mine = [h for h in c['horns'] if np.argmin([min(q.fn(h.root[None])[0] for q in r) for r in roots]) == i]
        if mine:
            S = smin(S, smax(g.union(mine), t0 - D, .01), .03)
        grown.append((S, pad, sc))
    every = D
    for S, _, _ in grown:
        every = np.minimum(every, S)
    A = Armour(g, bones, None)
    A.raw = .44
    for S, pad, sc in grown:
        def shade(v, S_, pid, sc=sc):
            n = g.normals(S_, v)
            lum, v = hide(g, every, v, n, sc, c.get('tone', .25))
            return lum, np.zeros(len(v), F), v
        A.shade = shade
        A.add(S, pad, size=c['chunk'], lo=3, hi=9, scales=sc)
    return A


def sculpt_part(name, c, vox):
    g = Grid(c['lo'], c['hi'], vox)
    D = g.union(c['prims'])
    if c['kind'] == 'metal':
        X = D
        if c.get('open'):  # only the front skin of the solid
            front = np.stack([X[:, :, -1:]] * 1)[0]
            D = smax(X, -shift(X, (0, 0, -c['inner'] / vox), order=1, mode='nearest'), .004)
            D = smax(D, -g.union([box('p', (0, 0, -.6), (2, 2, .48), .0)]), .0)
        else:
            D = smax(X, -(X + c['inner']), .006)
        D = smax(D, -g.union(c['cut']), .010)
        D = np.minimum(D, g.union(c['add']))
        shade = lambda v, S, pid: (np.clip(metal(g, D, v, g.normals(S, v), .19), 0, 1), np.zeros(len(v), F), v)
        A = Armour(g, ['p'], shade)
        A.add(D, c['prims'], k=c['shards'] or 1)
        return join(A.plates), (join(A.shards) if c['shards'] else None), A
    v, f = g.mesh(D)
    n = g.normals(D, v)
    k, a = curv(g, D, v, n, .008), ao(g, D, v, n, .6)
    d, _ = cells(v, .09, 3, .6)
    vein = np.exp(-(d / .0028) ** 2)
    if c['kind'] == 'womb':
        lum = .60 + .24 * k + .14 * (fbm(v, 9) - .5) - .16 * vein * step(.45, .6, fbm(v + 2, 7, 2))
    else:
        lum = .62 + .20 * k + .26 * (fbm(v, 10) - .5) + .18 * vein * step(.45, .6, fbm(v + 2, 7, 2))
    lum = np.clip(lum * (.45 + .55 * a), 0, 1)
    glow = np.clip((lum - .55) * 1.6, 0, 1)
    z = np.zeros((len(v), 4))
    return dict(v=v, f=f, lum=lum, glow=glow, wj=z.astype(np.uint8), ww=(z + [1, 0, 0, 0]).astype(F), piece=z[:, 0]), None, None


# --------------------------------------------------------------------------------------------------- blender side
def bl_mesh(name, q, col=True):
    m = bpy.data.meshes.new(name)
    v = q['v'][:, [0, 2, 1]] * V(1, -1, 1)
    m.vertices.add(len(v))
    m.vertices.foreach_set('co', v.ravel())
    m.loops.add(len(q['f']) * 3)
    m.loops.foreach_set('vertex_index', q['f'].astype(np.int32).ravel())
    m.polygons.add(len(q['f']))
    m.polygons.foreach_set('loop_start', np.arange(len(q['f']), dtype=np.int32) * 3)
    m.update()
    m.polygons.foreach_set('use_smooth', np.ones(len(q['f']), bool))
    if col:
        a = m.color_attributes.new('C', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.stack([q['lum'], q['glow'], q['lum'] * 0, q['lum'] * 0 + 1], 1).astype(F).ravel())
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def only(*os_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_:
        o.select_set(True)
    bpy.context.view_layer.objects.active = os_[-1]


def lowpoly(layers, tris, tex):
    """layers -> per layer dict(pos, nrm, uv, idx, wj, ww) sharing one atlas, plus colour / normal / glow images"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 1 if FAST else 4
    total = sum(len(q['f']) for _, q in layers)
    his, los = [], []
    for n, q in layers:
        hi = bl_mesh(n + '_hi', q)
        lo = bl_mesh(n + '_lo', q, False)
        d = lo.modifiers.new('d', 'DECIMATE')
        d.ratio = max(.002, tris * len(q['f']) / total / len(q['f']))
        d.use_collapse_triangulate = True
        only(lo)
        bpy.ops.object.modifier_apply(modifier='d')
        his.append(hi)
        los.append(lo)
    # one atlas over all layers
    only(*los)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=.003, area_weight=.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    src = bpy.data.materials.new('src')
    src.use_nodes = True
    nt = src.node_tree
    nt.nodes.clear()
    at = nt.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'C'
    em = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(at.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])
    dst = bpy.data.materials.new('dst')
    dst.use_nodes = True
    node = dst.node_tree.nodes.new('ShaderNodeTexImage')
    dst.node_tree.nodes.active = node
    for h, l in zip(his, los):
        h.data.materials.append(src)
        l.data.materials.append(dst)
    imgs = {}
    for kind in ('EMIT', 'NORMAL'):
        im = bpy.data.images.new(kind, tex, tex, float_buffer=True, is_data=True)
        node.image = im
        for i, (h, l) in enumerate(zip(his, los)):
            for o in his + los:
                o.hide_render = o not in (h, l)
            only(h, l)
            bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.02, max_ray_distance=.05, margin=6, use_clear=i == 0)
        a = np.empty(tex * tex * 4, F)
        im.pixels.foreach_get(a)
        imgs[kind] = a.reshape(tex, tex, 4)[::-1]
    geo = []
    for (n, q), l in zip(layers, los):
        m = l.data
        m.calc_loop_triangles()
        nl = len(m.loops)
        vi = np.empty(nl, np.int32)
        m.loops.foreach_get('vertex_index', vi)
        uv = np.empty(nl * 2, F)
        m.uv_layers.active.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2) * V(1, -1) + V(0, 1)
        nr = np.empty(nl * 3, F)
        m.corner_normals.foreach_get('vector', nr)
        nr = nr.reshape(-1, 3)[:, [0, 2, 1]] * V(1, 1, -1)
        co = np.empty(len(m.vertices) * 3, F)
        m.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)[:, [0, 2, 1]] * V(1, 1, -1)
        tri = np.empty(len(m.loop_triangles) * 3, np.int32)
        m.loop_triangles.foreach_get('loops', tri)
        near = cKDTree(q['v']).query(co, workers=-1)[1]
        if n in ('armor', 'shards'):
            # neighbours share their seam, so a single vertex can match the wrong piece: let each solid vote as a whole
            e = np.array([p.vertices for p in m.polygons])
            c = connected_components(coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), shape=(len(co),) * 2), directed=False)[1]
            pc = q['piece'][near].astype(int)
            rep = np.zeros(c.max() + 1, int)
            for i in range(len(rep)):
                w = np.flatnonzero(c == i)
                best = np.bincount(pc[w]).argmax()
                rep[i] = near[w[pc[w] == best][0]]
            near = rep[c]
        key = np.concatenate([vi[:, None], np.round(uv * 8192).astype(int)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        k = vi[first]
        geo.append((n, dict(pos=co[k], nrm=nr[first], uv=uv[first], idx=inv.ravel()[tri].astype(np.uint32), wj=q['wj'][near][k], ww=q['ww'][near][k], piece=q['piece'][near][k])))
    e = imgs['EMIT']
    enc = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-6) ** (1 / 2.4) - .055)
    u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
    grey = Image.fromarray(u8(enc(e[..., 0]))).convert('RGB')
    glow = Image.fromarray(u8(enc(e[..., 1]))).convert('RGB').resize((tex // 2, tex // 2), Image.LANCZOS)
    nrm = Image.fromarray(u8(imgs['NORMAL'][..., :3]))
    return geo, grey, nrm, glow


# --------------------------------------------------------------------------------------------------------- GLB out
class Glb:
    def __init__(self):
        self.b = bytearray()
        self.j = dict(asset=dict(version='2.0', generator='thermal9 build_infected'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      skins=[], accessors=[], bufferViews=[], images=[], textures=[], materials=[], samplers=[dict(magFilter=9729, minFilter=9987)])

    def view(self, data):
        while len(self.b) % 4:
            self.b.append(0)
        self.j['bufferViews'].append(dict(buffer=0, byteOffset=len(self.b), byteLength=len(data)))
        self.b += data
        return len(self.j['bufferViews']) - 1

    def acc(self, a, typ):
        ct = {'float32': 5126, 'uint32': 5125, 'uint8': 5121}[a.dtype.name]
        d = dict(bufferView=self.view(a.tobytes()), componentType=ct, count=a.size if typ == 'SCALAR' else len(a), type=typ)
        if typ == 'VEC3':
            d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        self.j['accessors'].append(d)
        return len(self.j['accessors']) - 1

    def tex(self, im):
        f = io.BytesIO()
        im.save(f, 'PNG')
        self.j['images'].append(dict(bufferView=self.view(f.getvalue()), mimeType='image/png'))
        self.j['textures'].append(dict(source=len(self.j['images']) - 1, sampler=0))
        return dict(index=len(self.j['textures']) - 1)

    def material(self, name, grey, nrm, glow):
        self.j['materials'].append(dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=self.tex(grey), metallicFactor=.05, roughnessFactor=.78),
                                        normalTexture=self.tex(nrm), emissiveTexture=self.tex(glow), emissiveFactor=[.35, .8, .38]))
        return len(self.j['materials']) - 1

    def node(self, **k):
        self.j['nodes'].append(k)
        return len(self.j['nodes']) - 1

    def add(self, name, geo, mat, bones=None, extras=None):
        root = self.node(name=name, children=[], **(dict(extras=extras) if extras else {}))
        self.j['scenes'][0]['nodes'].append(root)
        skin = {}
        if bones:
            ids = {}
            pos = {n: np.array(h, float) for n, _, h in bones}
            for n, par, h in bones:
                t = pos[n] - (pos[par] if par else 0)
                ids[n] = self.node(name=n, translation=t.tolist())
                (self.j['nodes'][ids[par]].setdefault('children', []) if par else self.j['nodes'][root]['children']).append(ids[n])
            ibm = np.stack([np.eye(4, dtype=F) for _ in bones])
            for i, (n, _, _) in enumerate(bones):
                ibm[i][3, :3] = -pos[n]
            self.j['skins'].append(dict(joints=[ids[n] for n, _, _ in bones], inverseBindMatrices=self.acc(ibm.reshape(-1, 16), 'MAT4')))
            skin = dict(skin=len(self.j['skins']) - 1)
        for n, q in geo:
            at = dict(POSITION=self.acc(q['pos'].astype(F), 'VEC3'), NORMAL=self.acc(q['nrm'].astype(F), 'VEC3'), TEXCOORD_0=self.acc(q['uv'].astype(F), 'VEC2'))
            if n in ('armor', 'shards'):  # which plate / shard: (id + 0.5) / 1024 survives 12-bit quantisation
                at['_PIECE'] = self.acc(((q['piece'] + .5) / 1024).astype(F), 'SCALAR')
            if bones and n != 'shards':
                at.update(JOINTS_0=self.acc(q['wj'], 'VEC4'), WEIGHTS_0=self.acc(q['ww'].astype(F), 'VEC4'))
            self.j['meshes'].append(dict(name=n, primitives=[dict(attributes=at, indices=self.acc(q['idx'], 'SCALAR'), material=mat)]))
            self.j['nodes'][root]['children'].append(self.node(name=f'{name}_{n}', mesh=len(self.j['meshes']) - 1, **(skin if n != 'shards' else {})))

    def save(self, path):
        while len(self.b) % 4:
            self.b.append(0)
        self.j['buffers'] = [dict(byteLength=len(self.b))]
        if not self.j['skins']:
            del self.j['skins']
        js = json.dumps(self.j).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(self.b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(self.b), b'BIN\0') + self.b)


os.makedirs(OUT, exist_ok=True)
k = 1.7 if FAST else 1.0
for w in WANT:
    t0 = time.time()
    G = Glb()
    if w == 'parts':
        for n, c in C.parts().items():
            q, sh, A = sculpt_part(n, c, .0045 * k)
            geo, *im = lowpoly([(n, q)], c.get('tris', 3500), 512)
            G.add(n, geo, G.material(n, *im))
            if sh:
                geo, *im = lowpoly([('shards', sh)], 90 * len(A.sinfo), 256)
                G.add(n + '_shards', geo, G.material(n + '_shards', *im))
    else:
        c = getattr(C, w)()
        layers, shards, A = sculpt_creature(c, c['vox'] * k)
        print(w, 'sculpt', round(time.time() - t0, 1), [(n, len(q['f'])) for n, q in layers], len(A.info), 'plates', len(A.sinfo), 'shards', flush=True)
        geo, *im = lowpoly(layers, c['tris'], c['tex'] // (2 if FAST else 1))
        G.add(w, geo, G.material(w, *im), C.skeleton(c['joints']), dict(plates=A.info, shardOf=A.sinfo))
        geo, *im = lowpoly([shards], len(A.sinfo) * (70 if w != 'plated' else 44), 1024 // (2 if FAST else 1))
        G.add(w + '_shards', geo, G.material(w + '_shards', *im))
    G.save(os.path.join(OUT, w + '.glb'))
    print(w, 'done', round(time.time() - t0, 1), 's', flush=True)
