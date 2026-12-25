"""Cuts the pictures of the Thai signs out of Tawan's three sheets, repairs them, and packs them into one atlas.

    python tools/village/signs_atlas.py <dir with a.jpg b.jpg c.jpg>

Writes signs_atlas.png and signs_atlas.json beside this file; signs.py models the signs from those two. The sheets are
not in the repo: one of them shows a real soft drink's bottle and logo, which must never get into the game. Needs
numpy, scipy and Pillow."""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
K = 2688 / 2576  # the boxes below were read off a picture 2576 wide
SIZE = 2048
SCALE = 0.78  # a sign is seldom more than 200 pixels wide on screen
R = np.random.default_rng(7)

# name: (sheet, x0, y0, x1, y1)
PICS = {
    # billboards
    'sky': ('a', 81, 1075, 640, 1329), 'thaitea': ('a', 703, 1075, 1204, 1329), 'siamnet': ('a', 1266, 1075, 1764, 1329),
    'skyville': ('b', 1771, 79, 2113, 257), 'net5g': ('b', 1772, 530, 2113, 684), 'noodles': ('b', 2178, 530, 2520, 684),
    'metro': ('c', 104, 488, 667, 754), 'siamtea': ('c', 764, 490, 1317, 797), 'smart5g': ('c', 1413, 590, 1896, 806),
    'thanakit': ('c', 1980, 586, 2473, 810), 'cola': ('b', 2180, 82, 2413, 216),
    # names of buildings
    'plaza': ('a', 76, 92, 522, 334), 'grand': ('a', 1063, 111, 1513, 316), 'galleria': ('a', 1556, 108, 2012, 322),
    'pratunam': ('a', 2058, 141, 2498, 276), 'avenue': ('b', 58, 76, 634, 232), 'center': ('b', 689, 71, 1249, 196),
    'terrace': ('b', 53, 422, 638, 538), 'commerce': ('b', 700, 520, 1238, 678), 'ratchada': ('b', 62, 768, 630, 984),
    'metropol': ('b', 98, 1084, 592, 1284), 'roongruang': ('c', 1954, 349, 2468, 482), 'krungsiam': ('a', 2058, 1056, 2496, 1180),
    'cinema': ('b', 2172, 760, 2526, 880), 'hotel': ('c', 1444, 1233, 1926, 1360),
    # shops
    'gold': ('b', 1307, 547, 1693, 689), 'kitchen': ('b', 1309, 912, 1536, 981), 'maethong': ('c', 2019, 1040, 2470, 1163),
    'dental': ('c', 1448, 1041, 1923, 1151), 'pharmacy': ('b', 1770, 764, 2115, 876), 'massage': ('a', 1809, 415, 2012, 508),
    'cafe': ('a', 2066, 415, 2270, 510), 'goldshop': ('a', 2326, 415, 2498, 508), 'yaowarat': ('c', 944, 1048, 1362, 1300),
    # signs that stick out
    'p_dental': ('b', 726, 991, 846, 1096), 'p_law': ('b', 726, 1114, 846, 1210), 'p_tutor': ('b', 726, 1231, 846, 1335),
    'p_law2': ('b', 1138, 1128, 1256, 1236), 'p_tutor2': ('b', 1138, 1262, 1256, 1375), 'p_gold': ('b', 1331, 1018, 1464, 1108),
    # standing signs
    't_metropolis': ('a', 118, 441, 308, 886), 't_silom': ('a', 443, 470, 580, 884), 't_square': ('c', 105, 948, 333, 1284),
    # cloth, screens, the arch, the street
    'sale': ('a', 2056, 1236, 2498, 1370), 'festival': ('c', 2022, 1246, 2468, 1348), 'teabanner': ('b', 1770, 320, 2115, 458),
    'noodleflag': ('a', 1820, 1070, 2001, 1374), 'screen1': ('b', 1776, 1077, 1903, 1303), 'screen2': ('b', 2186, 1077, 2317, 1303),
    'arch': ('c', 414, 1012, 842, 1146), 'parking': ('a', 2028, 818, 2084, 889), 'taxi': ('a', 2028, 932, 2084, 993),
}
# letters without a panel: traced (loops, below) and stood up as solid letters
CUT = {'l_tower': ('c', 108, 116, 1086, 322), 'l_plaza': ('c', 1950, 100, 2462, 246), 'l_metro': ('a', 585, 86, 1000, 312), 'l_city': ('a', 1272, 582, 1866, 700)}


def fill(im, box, edge='x', grow=2):
    """paints over a piece of a picture, from the colours on both sides of it"""
    x0, y0, x1, y1 = [int(v) for v in box]
    a = im.astype(float)
    n = grow + 3
    if edge == 'x':
        p, q = a[y0:y1, x0 - n:x0].mean(1), a[y0:y1, x1:x1 + n].mean(1)
        p, q = ndi.uniform_filter1d(p, 9, 0), ndi.uniform_filter1d(q, 9, 0)
        t = np.linspace(0, 1, x1 - x0)[None, :, None]
        a[y0:y1, x0:x1] = p[:, None] * (1 - t) + q[:, None] * t
    else:
        p, q = a[y0 - n:y0, x0:x1].mean(0), a[y1:y1 + n, x0:x1].mean(0)
        p, q = ndi.uniform_filter1d(p, 15, 0), ndi.uniform_filter1d(q, 15, 0)
        t = np.linspace(0, 1, y1 - y0)[:, None, None]
        a[y0:y1, x0:x1] = p[None] * (1 - t) + q[None] * t
    a[y0:y1, x0:x1] += R.normal(0, 1.6, (y1 - y0, x1 - x0, 1))
    return a.clip(0, 255).astype(np.uint8)


def write(im, s, at, size, colour):
    p = Image.fromarray(im)
    f = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', size)
    ImageDraw.Draw(p).text(at, s, colour, f, anchor='mm')
    return np.asarray(p)


def repair(name, im, at):
    """`at` turns sheet coordinates into the picture's"""
    if name == 'pratunam':  # a line of letters that are no words
        x0, y0, x1, y1 = at(2060, 250, 2496, 273)
        im = im.copy()
        im[y0:y1, x0:x1] = np.median(im[y0:y0 + 3, x0:x1].reshape(-1, 3), 0)
        im = write(im, 'CLOTHING  |  WHOLESALE  |  RETAIL  |  FOOD  |  PARKING', ((x0 + x1) // 2, (y0 + y1) // 2), 15, (246, 232, 205))
    elif name == 'metro':  # two lines and a footer of invented script
        im = fill(im, at(132, 660, 364, 708), 'y')
        im = fill(im, at(132, 728, 346, 750), 'x')
    elif name == 'sky':  # a telephone number that could be somebody's
        im = fill(im, at(398, 1280, 628, 1314), 'y')
    elif name == 'cola':  # the rim of the bottle beside the words
        x0, y0, x1, y1 = at(2403, 176, 2413, 216)
        im = im.copy()
        im[y0:, x0:] = im[y0:, x0 - 3:x0].mean(1, keepdims=True).astype(np.uint8)
    elif name == 'teabanner':
        im = fill(im, at(1822, 416, 1966, 450), 'x')
    elif name == 'noodleflag':  # misspelt
        im = fill(im, at(1826, 1126, 1996, 1168), 'x', 0)
    elif name == 't_silom':  # a clock at 19:85: the power is out
        x0, y0, x1, y1 = at(456, 588, 570, 628)
        im = im.copy()
        im[y0:y1, x0:x1] = (14, 13, 13)
    elif name == 't_metropolis':  # too close to a real bank's mark
        x0, y0, x1, y1 = at(122, 556, 304, 602)
        im = im.copy()
        im[y0:y1, x0:x1] = np.median(im[y0:y0 + 6, x0:x1].reshape(-1, 3), 0)
        im = write(im, 'CITY FITNESS', ((x0 + x1) // 2, (y0 + y1) // 2), 21, (232, 232, 240))
    return im


def age(im):
    """rain streaks, dirt in the corners, and paint no brighter than the rest of the town's"""
    h, w = im.shape[:2]
    lin = (im / 255.0) ** 2.2
    streak = ndi.gaussian_filter(R.random((h, w)), (h * 0.22, 1.6), mode='wrap')
    streak = (streak - streak.min()) / np.ptp(streak)
    blot = ndi.gaussian_filter(R.random((h, w)), max(h, w) * 0.05)
    blot = (blot - blot.min()) / np.ptp(blot)
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum.reduce([yy, xx, h - 1 - yy, w - 1 - xx]) / (0.12 * min(h, w))
    dirt = 1 - 0.28 * np.clip(streak * 1.7 - 0.7, 0, 1) - 0.22 * np.clip(blot * 1.6 - 0.8, 0, 1) - 0.25 * np.clip(1 - edge, 0, 1) ** 2
    lin = lin * dirt[..., None] * 0.6
    return ((lin ** (1 / 2.2)) * 255).clip(0, 255).astype(np.uint8)


def swatch(lo, hi, streaks=0.5, rust=0.0):
    n = 96
    a = ndi.gaussian_filter(R.random((n, n)), (9, 1.2), mode='wrap') * streaks * 3 + ndi.gaussian_filter(R.random((n, n)), 2.5, mode='wrap') * 2
    a = (a - a.min()) / np.ptp(a)
    c = np.array(lo)[None, None] * (1 - a[..., None]) + np.array(hi)[None, None] * a[..., None]
    if rust:
        m = ndi.gaussian_filter(R.random((n, n)), 5, mode='wrap')
        m = np.clip(((m - m.min()) / np.ptp(m) - (1 - rust)) * 6, 0, 1)[..., None]
        c = c * (1 - m) + np.array((78, 46, 30)) * m
    return c.clip(0, 255).astype(np.uint8)


SWATCH = {
    'steel': swatch((84, 86, 86), (128, 130, 128), rust=0.35), 'dark': swatch((34, 35, 36), (58, 59, 59), rust=0.2), 'rust': swatch((52, 38, 30), (92, 66, 48)),
    'concrete': swatch((92, 90, 84), (132, 129, 120)), 'lamp': swatch((120, 120, 112), (160, 160, 150), 0.1), 'pale': swatch((120, 121, 116), (156, 156, 150), rust=0.15),
}


def loops(mask):
    """outlines of a mask, one closed list of points each, holes too"""
    m = np.pad(mask, 1)
    edges = {}
    ys, xs = np.nonzero(m)
    for y, x in zip(ys, xs):
        for dy, dx, a, b in ((-1, 0, (x, y), (x + 1, y)), (0, 1, (x + 1, y), (x + 1, y + 1)), (1, 0, (x + 1, y + 1), (x, y + 1)), (0, -1, (x, y + 1), (x, y))):
            if not m[y + dy, x + dx]:
                edges.setdefault(a, []).append(b)
    out = []
    while edges:
        a = start = next(iter(edges))
        loop = []
        while True:
            nxt = edges[a].pop()
            if not edges[a]:
                del edges[a]
            loop.append(a)
            a = nxt
            if a == start or a not in edges:
                break
        p = np.array(loop, float) - 1
        if len(p) < 14:
            continue
        p = ndi.gaussian_filter1d(p, 1.3, axis=0, mode='wrap')
        i = int(np.argmax(np.hypot(*(p - p[0]).T)))
        p = np.vstack([thin(p[:i + 1], 0.55)[:-1], thin(np.vstack([p[i:], p[:1]]), 0.55)[:-1]])
        if len(p) > 3:
            out.append(p)
    return out


def thin(p, tol):
    if len(p) < 3:
        return p
    a, b = p[0], p[-1]
    d = b - a
    n = np.hypot(*d) or 1
    dist = np.abs(d[0] * (p[:, 1] - a[1]) - d[1] * (p[:, 0] - a[0])) / n
    i = int(np.argmax(dist))
    return np.vstack([a, b]) if dist[i] < tol else np.vstack([thin(p[:i + 1], tol)[:-1], thin(p[i:], tol)])


def letters(name, im):
    a = im.astype(float)
    lum, sat = a.max(2), a.max(2) - a.min(2)
    m = {'l_tower': (sat > 48) & (lum > 78), 'l_plaza': lum > 112, 'l_metro': lum > 96, 'l_city': lum > 104}[name]
    m = ndi.binary_opening(ndi.gaussian_filter(m.astype(float), 0.9) > 0.5, iterations=1)
    lab, n = ndi.label(m)
    size = ndi.sum(m, lab, range(1, n + 1))
    m = np.isin(lab, [i + 1 for i, s in enumerate(size) if s > 60])
    return ndi.binary_dilation(m)


def main(src):
    sheets = {k: np.asarray(Image.open(os.path.join(src, k + '.jpg')).convert('RGB')) for k in 'abc'}
    tiles, traced = {}, {}
    for name, (k, *b) in {**PICS, **CUT}.items():
        x0, y0, x1, y1 = [round(v * K) for v in b]
        im = sheets[k][y0:y1, x0:x1]
        im = repair(name, im, lambda a, b_, c, d: [round(v * K) - o for v, o in ((a, x0), (b_, y0), (c, x0), (d, y0))])
        if name in CUT:
            m = letters(name, im)
            traced[name] = [[[round(float(x) / im.shape[1], 5), round(float(y) / im.shape[0], 5)] for x, y in q] for q in loops(m)]
            # the letters' own colour runs on past their edge, so that no background shows at the rim
            near = ndi.distance_transform_edt(~ndi.binary_erosion(m, iterations=2), return_distances=False, return_indices=True)
            im = im[near[0], near[1]]
        im = age(im)
        tiles[name] = Image.fromarray(im).resize((round(im.shape[1] * SCALE), round(im.shape[0] * SCALE)), Image.LANCZOS)
    for name, im in SWATCH.items():
        tiles[name] = Image.fromarray(im)
    atlas, info = Image.new('RGB', (SIZE, SIZE), (70, 70, 70)), {}
    x = y = row = 0
    PAD = 4
    for name, t in sorted(tiles.items(), key=lambda q: -q[1].height):
        if x + t.width + 2 * PAD > SIZE:
            x, y, row = 0, y + row, 0
        # edges run on into the padding: no bleeding in the smaller mip levels
        atlas.paste(Image.fromarray(np.pad(np.asarray(t), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')), (x, y))
        info[name] = {'uv': [(x + PAD) / SIZE, 1 - (y + PAD + t.height) / SIZE, (x + PAD + t.width) / SIZE, 1 - (y + PAD) / SIZE], 'aspect': t.width / t.height}
        if name in traced:
            info[name]['loops'] = traced[name]
        x, row = x + t.width + 2 * PAD, max(row, t.height + 2 * PAD)
    print('used', y + row, 'of', SIZE, {k: sum(map(len, v)) for k, v in traced.items()})
    assert y + row <= SIZE
    atlas.save(os.path.join(HERE, 'signs_atlas.png'), optimize=True)
    with open(os.path.join(HERE, 'signs_atlas.json'), 'w', encoding='utf8', newline='\n') as f:
        json.dump(info, f, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
