"""Builds the squad soldier and the people of Mission 0: sculpt -> low-poly + baked pictures -> skinned GLB.

  python tools/soldiers/build_soldiers.py <out dir> <soldier with clips.glb> [soldier dao thana sak cop_m cop_f weapons] [--fast]
Needs: pip install bpy scikit-image scipy pillow (or Blender's own python). How to compress the result: docs/SOLDIER_MODELS.md.
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import *

ARGS = [a for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]) if not a.startswith('--')]
OUT, RIG = ARGS[:2]
WANT = ARGS[2:] or ['soldier', 'dao', 'thana', 'sak', 'cop_m', 'cop_f', 'weapons']


def world(j):
    """bind pose of every node, metres"""
    par = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}
    W = {}

    def w(i):
        if i not in W:
            x = j['nodes'][i]
            X, Y, Z, w_ = x.get('rotation', [0, 0, 0, 1])
            R = np.array([[1 - 2 * (Y * Y + Z * Z), 2 * (X * Y - Z * w_), 2 * (X * Z + Y * w_)], [2 * (X * Y + Z * w_), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z - X * w_)], [2 * (X * Z - Y * w_), 2 * (Y * Z + X * w_), 1 - 2 * (X * X + Y * Y)]])
            M = np.eye(4)
            M[:3, :3] = R * np.array(x.get('scale', [1, 1, 1]))
            M[:3, 3] = x.get('translation', [0, 0, 0])
            W[i] = (w(par[i]) if i in par else np.eye(4)) @ M
        return W[i]
    return [w(i) for i in range(len(j['nodes']))]


def build_soldier():
    import soldier as S
    G = Glb.load(RIG)
    j = G.j
    short = lambda i: j['nodes'][i]['name'].split(':')[-1]
    W = world(j)
    pos = {short(i): W[i][:3, 3].astype(F) for i in range(len(W))}
    bones = [short(i) for i in j['skins'][0]['joints']]
    # the mannequin's own meshes go, its skeleton, skin and clips stay
    gone = [i for i, x in enumerate(j['nodes']) if 'mesh' in x]
    top = next(i for i, x in enumerate(j['nodes']) if gone[0] in x.get('children', []))
    j['nodes'][top]['children'] = [c for c in j['nodes'][top]['children'] if c not in gone]
    for i in gone:
        j['nodes'][i] = dict(name=f'unused{i}')
    parts = S.soldier(pos)
    geo, *im = figure(parts, (-.95, -.02, -.36), (.95, 1.96, .24), .0036, weigher(segment_weights(S.segments(pos), bones, 34), bones), 2048)
    G.meshes(geo, G.material('soldier', *im), 0, j['nodes'][top]['children'])
    return G, im


def build_person(name):
    """anyone on Dao-style bones: a fresh skeleton, no clips"""
    from people import CAST
    sculpt, BONES, segs, box_ = CAST[name]
    G = Glb()
    pos = {n: V(*h) for n, _, h in BONES}
    root = G.node(name=name, children=[])
    G.j['scenes'][0]['nodes'].append(root)
    ids = {}
    for n, par, h in BONES:
        t = pos[n] - (pos[par] if par else 0)
        ids[n] = G.node(name='mixamorig' + n, translation=[float(q) for q in t])
        (G.j['nodes'][ids[par]].setdefault('children', []) if par else G.j['nodes'][root]['children']).append(ids[n])
    bones = [n for n, _, _ in BONES]
    ibm = np.stack([np.eye(4, dtype=F) for _ in bones])
    for i, n in enumerate(bones):
        ibm[i][3, :3] = -pos[n]
    G.j['skins'].append(dict(joints=[ids[n] for n in bones], inverseBindMatrices=G.acc(ibm.reshape(-1, 16), 'MAT4')))
    geo, *im = figure(sculpt(pos), *box_, .0034, weigher(segment_weights(segs(pos), bones, 34), bones), 2048)
    G.meshes(geo, G.material(name, *im), 0, G.j['nodes'][root]['children'])
    return G, im


def build_weapons():
    import weapons as W
    G = Glb()
    geo, *im = figure(W.weapons(), None, None, .0021, None, 2048)
    for _, q in geo:
        q['pos'] = q['pos'] / W.SCALE
    G.meshes(geo, G.material('weapons', *im), None, G.j['scenes'][0]['nodes'])
    return G, im


os.makedirs(OUT, exist_ok=True)
for w in WANT:
    t0 = time.time()
    G, im = dict(soldier=build_soldier, weapons=build_weapons)[w]() if w in ('soldier', 'weapons') else build_person(w)
    G.save(os.path.join(OUT, w + '.glb'))
    for n, i in zip(('heat', 'albedo', 'normal'), im):
        i.save(os.path.join(OUT, f'{w}_{n}.png'))
    print(w, 'done', round(time.time() - t0, 1), 's', flush=True)
