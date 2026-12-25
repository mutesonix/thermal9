"""Figure kit: layered SDF sculpture -> skinned low-poly mesh with a baked heat picture and a daylight picture.

Axes and metres as in the game: +Y up, the figure faces +Z in a T-pose, its left hand is +X.
A Layer is one material (cloth, skin, vest ...). Shading is worked out per texel, so stitching and webbing stay sharp.
"""
import io, json, os, struct, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'infected'))
import numpy as np
import bpy
from PIL import Image
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree
from sculpt import F, V, Grid, Prim, blob, box, both, fbm, limb, noise, rot, smax, smin, step, tube

FAST = '--fast' in sys.argv


def ell(c, r):
    return lambda p: np.linalg.norm((p - V(*c)) / V(*r), axis=-1)


def region(lo, hi, rnd=.01, bone=''):
    lo, hi = np.array(lo, float), np.array(hi, float)
    return box(bone, (lo + hi) / 2, (hi - lo) / 2, min(rnd, float((hi - lo).min()) * .45), 0)


def path(bone, pts, r, k=.004):
    """a cord through several points"""
    return [limb(bone, a, b, r, r, k) for a, b in zip(pts[:-1], pts[1:])]


class Layer:
    """prims: the shape. cut: shapes taken away. band: (field name, t0, t1) keeps only a skin of that thickness over another
    layer's surface, inside the prims. shade(ctx) -> heat, albedo. bones: rigid bone name, or a function p -> {bone: weight}."""

    def __init__(self, name, prims, shade, cut=(), band=None, disp=None, bones=None, extra=(), k=.004):
        self.name, self.prims, self.shade, self.cut, self.band = name, prims, shade, cut, band
        self.disp, self.bones, self.extra, self.k = disp, bones, extra, k


class Ctx:
    """what a shade function may look at, per texel: p, n, k (+1 edge .. -1 crease), a (1 open .. 0 buried)"""


def build(part, g, base=None):
    """part: list of Layers -> (field, material id volume, layer fields by name)"""
    D = np.full(g.n, .12, F)
    M = np.zeros(g.n, np.uint8)
    fields = {}
    src = dict(base or {})
    for i, l in enumerate(part):
        S = g.union(l.prims)
        if l.band:
            of, t0, t1 = l.band
            S = smax(smax(src[of] - t1, t0 - src[of], .003), S, .006)
        if l.extra:
            S = smin(S, g.union(l.extra), l.k)
        if l.cut:
            S = smax(S, -g.union(l.cut), .004)
        if l.disp:
            near = np.abs(S) < .035
            idx = np.nonzero(near)
            P = np.stack([g.ax[a][idx[a]] for a in range(3)], -1)
            S[near] -= l.disp(P).astype(F)
        fields[l.name] = src[l.name] = S
        M[S < D] = i
        D = np.minimum(D, S)
    return D, M, fields


def mesh_obj(name, v, f):
    m = bpy.data.meshes.new(name)
    v = v[:, [0, 2, 1]] * V(1, -1, 1)
    m.vertices.add(len(v))
    m.vertices.foreach_set('co', v.astype(F).ravel())
    m.loops.add(len(f) * 3)
    m.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    m.polygons.add(len(f))
    m.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * 3)
    m.update()
    m.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def only(*os_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_:
        o.select_set(True)
    bpy.context.view_layer.objects.active = os_[-1]


def ao(g, D, p, n):
    o, w = 0, 0
    for h, a in ((.008, .8), (.02, .9), (.05, .7), (.10, .5)):
        o = o + a * np.clip((h - g.sample(D, p + n * h)) / h, 0, 1)
        w += a
    return 1 - np.clip(o / w * 1.3, 0, 1)


def curv(g, D, p, h):
    e = np.eye(3, dtype=F)
    l = sum(g.sample(D, p + h * s * d) for d in e for s in (1, -1)) - 6 * g.sample(D, p)
    return np.clip(l / h * .8, -1, 1)


def figure(parts, lo, hi, vox, weigh, tex):
    """parts: [(mesh name, [Layer], triangles[, lo, hi])] -> geometry per part + heat, albedo and normal pictures (one atlas)"""
    if FAST:
        vox, tex = vox * 1.7, tex // 2
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 1
    base, his, los, vols = {}, [], [], []
    for name, layers, tris, *own in parts:
        g = Grid(*(own or (lo, hi)), vox)
        base = {} if own else base
        D, M, fl = build(layers, g, base)
        base.update(fl)
        v, f = g.mesh(D)
        print(name, 'sculpted', len(f), flush=True)
        his.append(mesh_obj(name + '_hi', v, f))
        lo_ = mesh_obj(name, v, f)
        d = lo_.modifiers.new('d', 'DECIMATE')
        d.ratio = tris / len(f)
        only(lo_)
        bpy.ops.object.modifier_apply(modifier='d')
        los.append(lo_)
        vols.append((g, D, M, layers))
    only(*los)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=.0025, area_weight=.4)
    bpy.ops.object.mode_set(mode='OBJECT')

    def emitter():
        m = bpy.data.materials.new('pos')
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        geo, add = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeVectorMath')
        add.inputs[1].default_value = (3, 3, 3)
        em, out = nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(geo.outputs['Position'], add.inputs[0])
        nt.links.new(add.outputs[0], em.inputs[0])
        nt.links.new(em.outputs[0], out.inputs[0])
        return m

    src = emitter()
    heat, alb, nrm = (np.zeros((tex, tex, c), F) for c in (1, 1, 3))
    nrm[...] = (.5, .5, 1)
    have = np.zeros((tex, tex), bool)
    for h, l, (g, D, M, layers) in zip(his, los, vols):
        dst = bpy.data.materials.new('dst')
        dst.use_nodes = True
        node = dst.node_tree.nodes.new('ShaderNodeTexImage')
        dst.node_tree.nodes.active = node
        h.data.materials.append(src)
        l.data.materials.append(dst)
        for o in his + los:
            o.hide_render = o not in (h, l)
        got = {}
        for kind in ('EMIT', 'NORMAL'):
            im = bpy.data.images.new(kind, tex, tex, alpha=True, float_buffer=True, is_data=True)
            im.generated_color = (0, 0, 0, 0)
            node.image = im
            only(h, l)
            bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.03, margin=0, use_clear=True)
            a = np.empty(tex * tex * 4, F)
            im.pixels.foreach_get(a)
            got[kind] = a.reshape(tex, tex, 4)[::-1]
        P = got['EMIT']
        ok = P[..., :3].min(-1) > .5
        p = (P[ok][:, :3] - 3)[:, [0, 2, 1]] * V(1, 1, -1)
        c = Ctx()
        n = g.normals(D, p)
        mat = M[tuple(np.clip(np.round((p - n * vox * .7 - g.lo) / vox).astype(int), 0, g.n - 1).T)]
        k1, k2, a_ = curv(g, D, p, vox * 1.6), curv(g, D, p, vox * 4), ao(g, D, p, n)
        H, A = np.zeros(len(p), F), np.zeros(len(p), F)
        for i, ly in enumerate(layers):
            m = mat == i
            if not m.any():
                continue
            c.p, c.n, c.k, c.kk, c.a = p[m], n[m], k1[m], k2[m], a_[m]
            H[m], A[m] = ly.shade(c)
        heat[ok, 0], alb[ok, 0] = np.clip(H, .02, 1), np.clip(A, .01, 1)
        nrm[ok] = got['NORMAL'][ok][:, :3]
        have |= ok
    # bleed the islands outwards so mip levels don't pick up the empty background
    ij = distance_transform_edt(~have, return_distances=False, return_indices=True)
    heat, alb, nrm = (x[ij[0], ij[1]] for x in (heat, alb, nrm))
    geo = []
    for l, (g, D, M, layers) in zip(los, vols):
        name, m = l.name, l.data
        m.calc_loop_triangles()
        nl = len(m.loops)
        vi, uv, nr = np.empty(nl, np.int32), np.empty(nl * 2, F), np.empty(nl * 3, F)
        m.loops.foreach_get('vertex_index', vi)
        m.uv_layers.active.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2) * V(1, -1) + V(0, 1)
        m.corner_normals.foreach_get('vector', nr)
        nr = nr.reshape(-1, 3)[:, [0, 2, 1]] * V(1, 1, -1)
        co = np.empty(len(m.vertices) * 3, F)
        m.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)[:, [0, 2, 1]] * V(1, 1, -1)
        tri = np.empty(len(m.loop_triangles) * 3, np.int32)
        m.loop_triangles.foreach_get('loops', tri)
        n = g.normals(D, co)
        mat = M[tuple(np.clip(np.round((co - n * vox * .7 - g.lo) / vox).astype(int), 0, g.n - 1).T)]
        wj, ww = weigh(layers, mat, co) if weigh else (np.zeros((len(co), 4), np.uint8), np.zeros((len(co), 4), F))
        key = np.concatenate([vi[:, None], np.round(uv * 8192).astype(int)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        k = vi[first]
        geo.append((name, dict(pos=co[k], nrm=nr[first], uv=uv[first], idx=inv.ravel()[tri].astype(np.uint32), wj=wj[k], ww=ww[k])))
    u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
    enc = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-6) ** (1 / 2.4) - .055)
    pic = lambda x: Image.fromarray(u8(enc(x[..., 0]))).convert('RGB')
    return geo, pic(heat), pic(alb), Image.fromarray(u8(nrm))


def segment_weights(segs, bones, sharp):
    """segs: {bone: [(a, b, radius)]} -> function(points) giving smooth weights by distance to each bone's flesh"""
    idx = {b: i for i, b in enumerate(bones)}

    def f(p):
        best = np.full((len(p), len(bones)), 9, F)
        for b, ss in segs.items():
            for a, e, r in ss:
                best[:, idx[b]] = np.minimum(best[:, idx[b]], limb(b, a, e, r, r).fn(p))
        W = np.exp(-sharp * (best - best.min(1, keepdims=True)))
        return W

    return f


def weigher(soft, bones):
    """soft: weights for layers without `bones`. A layer's own bones: name = rigid, function = {bone: weight array}"""
    idx = {b: i for i, b in enumerate(bones)}

    def weigh(layers, mat, p):
        W = soft(p)
        for i, l in enumerate(layers):
            m = mat == i
            if l.bones is None or not m.any():
                continue
            W[m] = 0
            if isinstance(l.bones, str):
                W[m, idx[l.bones]] = 1
            else:
                for b, w in l.bones(p[m]).items():
                    W[m, idx[b]] += w
        j = np.argsort(-W, 1)[:, :4]
        w = np.take_along_axis(W, j, 1)
        w[w < .01] = 0
        return j.astype(np.uint8), (w / w.sum(1, keepdims=True)).astype(F)

    return weigh


class Glb:
    """a small glTF writer; `load` starts from an existing file so its skeleton and clips stay byte for byte"""

    def __init__(self):
        self.b = bytearray()
        self.j = dict(asset=dict(version='2.0', generator='thermal9 build_soldiers'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      skins=[], accessors=[], bufferViews=[], images=[], textures=[], materials=[], samplers=[dict(magFilter=9729, minFilter=9987)])

    @classmethod
    def load(cls, path):
        o = cls()
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        o.j = json.loads(raw[20:20 + n])
        o.b = bytearray(raw[28 + n:])
        o.j.update(images=[], textures=[], materials=[], meshes=[], samplers=[dict(magFilter=9729, minFilter=9987)])
        return o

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

    def material(self, name, heat, alb, nrm):
        """colour = what a daylight or night-vision camera sees; the emissive slot carries the heat picture (glbSoldier.ts moves it)"""
        self.j['materials'].append(dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=self.tex(alb), metallicFactor=0, roughnessFactor=.85),
                                        normalTexture=self.tex(nrm), emissiveTexture=self.tex(heat), emissiveFactor=[1, 1, 1]))
        return len(self.j['materials']) - 1

    def node(self, **k):
        self.j['nodes'].append(k)
        return len(self.j['nodes']) - 1

    def meshes(self, geo, mat, skin, parent):
        for n, q in geo:
            at = dict(POSITION=self.acc(q['pos'].astype(F), 'VEC3'), NORMAL=self.acc(q['nrm'].astype(F), 'VEC3'), TEXCOORD_0=self.acc(q['uv'].astype(F), 'VEC2'))
            if skin is not None:
                at.update(JOINTS_0=self.acc(q['wj'], 'VEC4'), WEIGHTS_0=self.acc(q['ww'].astype(F), 'VEC4'))
            self.j['meshes'].append(dict(name=n, primitives=[dict(attributes=at, indices=self.acc(q['idx'], 'SCALAR'), material=mat)]))
            parent.append(self.node(name=n, mesh=len(self.j['meshes']) - 1, **({} if skin is None else dict(skin=skin))))
            print(n, len(q['idx']) // 3, 'triangles', len(q['pos']), 'vertices')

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
