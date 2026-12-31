"""The houses, carts and odds and ends of an old Thai neighbourhood (soi). See vkit.py for the axes.
HOUSES: name -> builder; each gets its own texture. PROPS share one texture."""
import math

from vkit import House

PI = math.pi


def shell(k, w, d, h, paint, y=0.0, holes=None, t=0.12):
    """four walls; holes = {side: [(x0, y0, x1, y1)]}"""
    for s in ('front', 'back', 'left', 'right'):
        with k.side(w, d, s):
            k.wall(paint, w if s in ('front', 'back') else d, h, (holes or {}).get(s, ()), t, y)
    if y == 0:  # what an open door shows
        k.box('dark', w - 0.1, 0.03, d - 0.1, 0, 0, -d / 2)


def windows(k, w, d, side, list_, y=0.0, **kw):
    with k.side(w, d, side):
        for x0, y0, x1, y1 in list_:
            k.window(x0, y + y0, x1 - x0, y1 - y0, **kw)


def wood_two_storey():
    """plaster below, dark boards above, gable to the street, tin hoods over small windows (the picture's hero house)"""
    k = House('wood2a', 11)
    W, D, H1, H2 = 8.2, 8.0, 2.95, 2.75
    lo = {'front': [(-3.6, 0, 0.6, 2.5), (1.5, 0.9, 3.3, 2.2)], 'right': [(-2.6, 1.0, -1.2, 2.2), (1.0, 1.0, 2.6, 2.2)], 'left': [(-1, 1.0, 0.8, 2.2)]}
    up = {'front': [(-3.0, 0.8, -1.5, 2.0), (1.3, 0.8, 2.8, 2.0)], 'right': [(-3.0, 0.8, -1.6, 2.0), (0.8, 0.8, 2.4, 2.0)], 'left': [(-3.0, 0.8, -1.6, 2.0), (0.8, 0.8, 2.4, 2.0)], 'back': [(-1, 0.8, 0.6, 2.0)]}
    shell(k, W, D, H1, 'plaster', 0, lo)
    k.box('wood_dark', W + 0.16, 0.2, D + 0.16, 0, H1 - 0.05, -D / 2)
    shell(k, W, D, H2, 'planks', H1, up)
    windows(k, W, D, 'front', up['front'], H1, hood=True, open_=0.5)
    windows(k, W, D, 'right', up['right'], H1, hood=True, open_=0.4)
    windows(k, W, D, 'left', up['left'], H1, hood=True, open_=0.4)
    windows(k, W, D, 'back', up['back'], H1, open_=0)
    windows(k, W, D, 'front', lo['front'][1:], 0, kind='glass', grille=True)
    for s in ('left', 'right'):
        windows(k, W, D, s, lo[s], 0, kind='glass', grille=True)
    k.folding(-1.5, 4.2, 2.5, 0.35)
    k.gable(W, D, H1 + H2, 2.15, 0.75, 'z')
    # corner posts and a rail of battens over the board ends
    for sx in (-1, 1):
        for z in (0, -D):
            k.box('wood_dark', 0.16, H2, 0.16, sx * W / 2, H1, z)
    # attic vent
    with k.at(0, H1 + H2 + 0.55, 0.02):
        for i in range(6):
            k.box('wood_dark', 1.1 - i * 0.12, 0.05, 0.05, 0, i * 0.12, 0)
    k.slope(W + 0.2, 1.25, H1 - 0.02, H1 - 0.5, 0.02, sheet=0.8, patch=0.35)
    for x in (-3.9, 0.95, 3.9):
        k.bar('wood_dark', 0.05, (x, 0, 1.08), (x, H1 - 0.55, 1.08), 6)
    # a tin lean-to kitchen down one side
    with k.side(W, D, 'left'):
        k.slope(4.4, 1.0, 2.75, 2.35, 0, -1.2, patch=0.4)
    k.antenna(1.6, H1 + H2 + 1.2, -2.2)
    with k.side(W, D, 'right'):
        k.ac(-0.3, H1 + 0.55)
        k.meter(3.3, 1.5)
        k.downpipe(3.85, 0, H1 + H2)
    k.box('concrete', W + 0.3, 0.14, 1.1, 0, 0, 0.5)
    k.pot(2.6, 0.5)
    k.pot(3.2, 0.55, 0.8)
    k.jar(1.2, 0.5, 0.85)
    k.sign(-1.5, H1 + 0.03, 3.2, 0.55, 0.1)
    return k


def wood_gallery():
    """two-storey board house with its ridge along the street and a gallery full of laundry"""
    k = House('wood2b', 23)
    W, D, H1, H2 = 9.2, 8.0, 2.8, 2.6
    lo = {'front': [(-4.2, 0, -1.2, 2.4), (-0.7, 0, 1.5, 2.4), (2.2, 0.8, 4.0, 2.1)], 'right': [(-1, 1, 0.6, 2.1)], 'left': [(-1, 1, 0.6, 2.1)]}
    up = {'front': [(-3.8, 0, -2.8, 2.05), (-2.2, 0.8, -0.6, 2.0), (0.4, 0.8, 2.0, 2.0), (2.7, 0, 3.7, 2.05)], 'right': [(-2.4, 0.8, -1.0, 2.0), (0.6, 0.8, 2.0, 2.0)], 'left': [(-2.4, 0.8, -1.0, 2.0), (0.6, 0.8, 2.0, 2.0)]}
    shell(k, W, D, H1, 'plaster_old', 0, lo)
    shell(k, W, D, H2, 'planks_gray', H1, up)
    k.folding(-2.7, 3.0, 2.4, 0.5)
    k.folding(0.4, 2.2, 2.4, 0.0)
    windows(k, W, D, 'front', lo['front'][2:], 0, open_=0.4)
    windows(k, W, D, 'front', up['front'][1:3], H1, open_=0.6)
    for x0, _, x1, y1 in (up['front'][0], up['front'][3]):
        k.box('planks_light', x1 - x0, y1, 0.04, (x0 + x1) / 2, H1, -0.07)
    for s in ('left', 'right'):
        windows(k, W, D, s, up[s], H1, hood=True, open_=0.5)
        windows(k, W, D, s, lo[s], 0, grille=True, kind='glass')
    # gallery over the pavement
    G = 1.15
    k.box('wood_dark', W, 0.14, G, 0, H1 - 0.1, G / 2)
    for i in range(6):
        x = -W / 2 + 0.1 + i * (W - 0.2) / 5
        k.box('wood_dark', 0.12, H1, 0.12, x, 0, G - 0.08)
        k.box('wood_dark', 0.1, H2 - 0.62, 0.1, x, H1, G - 0.08)
    with k.at(0, H1 + 0.04, G - 0.06):
        k.rail(W - 0.2, 0.9, 'wood', 0.17)
    with k.at(-1.6, 0, 0):
        k.cloth_line(4.6, H1 + 1.95, G - 0.3)
    k.gable(W, D, H1 + H2, 1.9, 0.6, 'x')
    k.slope(W + 0.7, 0.95, H1 + H2 - 0.33, H1 + H2 - 0.62, 0.5, patch=0.3)
    k.dish(3.4, H1 + H2 - 0.45, 1.0)
    k.antenna(-2.6, H1 + H2 + 1.7, -D / 2 + 0.2, 2.6)
    k.awning(2.8, 1.0, H1 - 0.12, -2.7, 0.35)
    with k.side(W, D, 'right'):
        k.meter(2.9, 1.5)
        k.ac(-0.2, 2.6)
    k.box('concrete', W + 0.2, 0.14, 1.3, 0, 0, 0.6)
    k.jar(3.0, 0.55)
    k.jar(3.9, 0.5, 0.8)
    k.pot(-0.9, 0.7, 0.9)
    return k


def _shophouse(name, seed, units, floors, U=4.0, D=9.6):
    k = House(name, seed)
    W = U * units
    H1, H = 3.4, 3.0
    top = H1 + H * (floors - 1)
    R = k.rng
    front = [((i - units / 2) * U + 0.25, 0.0, (i - units / 2 + 1) * U - 0.25, 2.85) for i in range(units)]
    shell(k, W, D, H1, 'plaster', 0, {'front': front, 'back': [(-1, 0, 0, 2.1)]}, 0.2)
    for f in range(1, floors):
        y = H1 + H * (f - 1)
        holes, back = [], []
        for i in range(units):
            c = (i - units / 2 + 0.5) * U
            holes += [(c - 1.55, 0.75, c + 0.25, 2.3), (c + 0.55, 0.05, c + 1.45, 2.3)]
            back += [(c - 1.3, 0.9, c - 0.1, 2.1)]
        sides = [(-3.2, 0.9, -2.0, 2.2), (0.6, 0.9, 1.8, 2.2)]
        shell(k, W, D, H, 'plaster', y, {'front': holes, 'back': back, 'left': sides, 'right': sides}, 0.2)
        windows(k, W, D, 'back', back, y, kind='glass')
        for s in ('left', 'right'):
            windows(k, W, D, s, sides, y, kind='glass', grille=f == 1, hood=f == 1)
            with k.side(W, D, s):
                k.ac(R.uniform(2.6, 3.6), y + 0.5)
                k.ac(R.uniform(-1.2, -0.6), y + R.uniform(0.3, 1.3))
        for i in range(units):
            c = (i - units / 2 + 0.5) * U
            k.window(c - 1.55, y + 0.75, 1.8, 1.55, 'glass')
            k.box('planks_light', 0.9, 2.25, 0.05, c + 1.0, y + 0.05, -0.1)
            # balcony: slab, then a steel cage or a low wall
            k.box('concrete', U - 0.12, 0.14, 1.05, c, y - 0.1, 0.5)
            kind = R.random()
            if kind < 0.5:
                with k.at(c, y, 0.98):
                    k.rail(U - 0.16, 2.3 if R.random() < 0.5 else 1.0, 'metal', 0.16)
            else:
                k.box('plaster_old', U - 0.12, 0.85, 0.09, c, y + 0.03, 0.98)
                k.box('concrete', U - 0.08, 0.06, 0.16, c, y + 0.88, 0.98)
            if R.random() < 0.7:
                with k.at(c, 0, 0):
                    k.cloth_line(U - 0.9, y + 1.95, 0.6)
            if R.random() < 0.8:
                k.ac(c - 1.2 + R.uniform(0, 0.3), y + 0.06, 0.25)
            k.box('concrete', 0.14, H, 1.05, c + U / 2 - (0.07 if i == units - 1 else 0), y, 0.5)
        k.box('concrete', 0.14, H, 1.05, -W / 2 + 0.07, y, 0.5)
    for i in range(units):
        c = (i - units / 2 + 0.5) * U
        k.shutter(c, U - 0.5, 2.85, R.choice([0, 0, 0.35, 0.75]))
        k.sign(c, 2.95, U - 0.7, 0.62, 0.95 if floors > 1 else 0.1)
        if R.random() < 0.7:
            k.awning(U - 0.3, 1.2, 2.8, c, 0.45, R.choice(['canvas', 'canvas_b']))
    # flat roof: parapet, a tin shelter, tanks, the junk of forty years
    k.box('roof_slab', W - 0.1, 0.1, D - 0.1, 0, top - 0.08, -D / 2)
    for s, l in (('front', W), ('back', W), ('left', D), ('right', D)):
        with k.side(W, D, s):
            k.box('plaster_old', l, 0.75, 0.14, 0, top, -0.07)
            k.box('concrete', l + 0.06, 0.07, 0.22, 0, top + 0.75, -0.07)
    for i in range(1, units):
        k.box('plaster_old', 0.14, 0.75, D - 0.3, (i - units / 2) * U, top, -D / 2)
    c = (R.choice(range(units)) - units / 2 + 0.5) * U
    k.slope(U - 0.4, 4.4, top + 2.65, top + 2.15, -D + 0.3, c, patch=0.35)
    for a in (-1, 1):
        for z, h in ((-D + 0.5, 2.55), (-D + 4.4, 2.1)):
            k.box('metal', 0.07, h, 0.07, c + a * (U / 2 - 0.35), top, z)
    k.box('plaster_old', U - 0.6, 2.2, 0.1, c, top, -D + 0.4)
    k.tank(-W / 2 + 1.0, top, -D / 2 + 0.3)
    k.tank(W / 2 - 1.1, top, -2.0, 0.5, 1.2)
    k.antenna(W / 2 - 0.6, top + 0.7, -D + 1.2, 3.0)
    k.antenna(-W / 2 + 0.7, top + 0.7, -1.2, 2.6)
    k.dish(0.6, top + 0.7, -0.2)
    k.box('concrete', W + 0.1, 0.16, 1.15, 0, 0, 0.5)
    with k.side(W, D, 'right'):
        k.downpipe(4.3, 0, top + 0.5)
        k.meter(3.6, 1.6)
        k.meter(3.2, 1.6)
    return k


def shophouse2():
    return _shophouse('shop2', 5, 2, 2)


def shophouse3():
    """the grey block of flats at the end of the soi"""
    return _shophouse('shop3', 8, 3, 3, 3.9, 8.6)


def shophouse1():
    """a single two-storey unit for the narrow plots"""
    return _shophouse('shop1', 21, 1, 2, 4.2, 8.4)


def tin_shop():
    """low shop: one big tin roof sloping to the street, open front, striped canvas"""
    k = House('tin1a', 31)
    W, D, H = 9.0, 8.0, 2.55
    lo = {'front': [(-4.2, 0, 0.4, 2.25), (0.9, 0, 4.1, 2.25)], 'left': [(-1.5, 0.9, 0.3, 2.0)], 'right': [(-2.2, 0.9, -0.6, 2.0), (1.0, 0.9, 2.4, 2.0)]}
    shell(k, W, D, H, 'planks', 0, lo)
    k.folding(-1.9, 4.6, 2.25, 0.6)
    k.shutter(2.5, 3.2, 2.2, 0.3)
    windows(k, W, D, 'left', lo['left'], open_=0.5)
    windows(k, W, D, 'right', lo['right'], open_=0.6)
    k.gable(W, D, H, 1.55, 0.65, 'x', patch=0.16)
    k.awning(4.7, 1.15, 2.38, -1.95, 0.4, 'canvas', poles=True)
    k.awning(3.4, 1.05, 2.42, 2.5, 0.42, 'canvas_b')
    # patched skylight and tyres holding the sheets down
    for x, z, y in ((-2.4, -1.6, 3.25), (1.6, -2.4, 3.6), (2.9, -1.2, 3.05)):
        with k.at(x, y, z, pitch=0.37):
            k.lathe('dark', [(0.2, 0), (0.3, 0.02), (0.33, 0.1), (0.3, 0.18), (0.2, 0.2)], 14, caps=False)
    k.antenna(-3.4, H + 1.4, -D / 2)
    k.dish(3.7, H + 0.3, -1.0)
    k.box('concrete', W, 0.12, 1.0, 0, 0, 0.45)
    # shop counter and crates behind the canvas
    k.box('wood', 2.0, 0.85, 0.55, -3.0, 0.1, 0.25)
    for x, y in ((-1.4, 0.1), (-0.8, 0.1), (-1.1, 0.42)):
        k.box('plastic', 0.55, 0.3, 0.4, x, y, 0.35)
    k.jar(0.65, 0.5, 0.8)
    return k


def tin_shack():
    """two low sheds grown into each other, blocks below and tin above"""
    k = House('tin1b', 47)
    k.rng.random()
    with k.at(-1.6, 0, 0):
        W, D, H = 4.8, 7.6, 2.7
        lo = {'front': [(-2.0, 0, -0.9, 2.05), (-0.3, 0.9, 1.7, 2.0)], 'left': [(-1.5, 0.9, 0.1, 1.9)]}
        shell(k, W, D, 1.0, 'blocks', 0, {'front': [(-2.0, 0, -0.9, 1.0), (-0.3, 0.9, 1.7, 1.0)], 'left': [(-1.5, 0.9, 0.1, 1.0)]})
        shell(k, W, D, H - 1.0, 'tin_wall', 1.0, {s: [(a, max(0, b - 1), c, e - 1) for a, b, c, e in v] for s, v in lo.items()})
        k.box('planks_light', 1.1, 2.05, 0.04, -1.45, 0, -0.06)
        windows(k, W, D, 'front', lo['front'][1:], hood=True, open_=0.0, grille=True)
        windows(k, W, D, 'left', lo['left'], open_=0.5)
        k.gable(W, D, H, 1.25, 0.5, 'z', wall='tin_wall', patch=0.3)
    with k.at(2.4, 0, -0.8):
        W, D = 3.4, 6.4
        lo = {'front': [(-1.4, 0, 0.9, 2.0)], 'right': [(-1.4, 0.9, 0.4, 1.8)]}
        shell(k, W, D, 2.25, 'planks_gray', 0, lo)
        k.folding(-0.25, 2.3, 2.0, 0.7)
        windows(k, W, D, 'right', lo['right'], open_=0.5)
        k.slope(W + 0.7, D + 1.5, 3.0, 2.2, -D - 0.2, 0.1, patch=0.35)
        for x in (-1.5, 1.6):
            k.bar('wood_dark', 0.045, (x, 0, 1.1), (x, 2.2, 1.1), 6)
        k.wall('tin_wall', W, 0.75, (), 0.1, 2.25)
        k.jar(1.2, 0.5)
        k.cloth_line(2.4, 1.95, 0.9)
    k.tank(3.3, 0, -7.4, 0.5, 1.3, 2.4)
    k.antenna(-1.6, 3.8, -4.0)
    k.pot(0.5, 0.35)
    k.pot(-3.7, 0.4, 0.9)
    k.box('concrete', 8.0, 0.1, 0.9, 0, 0, 0.4)
    return k


def tin_narrow():
    """a one-room shack for the narrow plots: board front, tin sides, a counter under a flap"""
    k = House('tin1c', 71)
    W, D, H = 4.2, 7.2, 2.6
    lo = {'front': [(-1.8, 0, -0.8, 2.05), (-0.4, 0.95, 1.7, 2.1)], 'right': [(-1.6, 0.9, -0.3, 1.9)], 'left': [(0.2, 0.9, 1.5, 1.9)]}
    shell(k, W, D, H, 'planks_gray', 0, lo)
    k.box('planks_light', 1.0, 2.05, 0.04, -1.3, 0, -0.06)
    k.box('dark', 2.1, 1.15, 0.02, 0.65, 0.95, -0.5)
    k.box('wood', 2.3, 0.07, 0.5, 0.65, 0.9, 0.2)
    k.slope(2.4, 0.95, 2.5, 2.15, 0.02, 0.65, patch=0.4)
    for s in ('left', 'right'):
        windows(k, W, D, s, lo[s], hood=True, open_=0.5)
    k.gable(W, D, H, 1.2, 0.5, 'z', wall='tin_wall', patch=0.28)
    k.antenna(0.6, H + 0.9, -3.0)
    k.box('concrete', W, 0.1, 0.9, 0, 0, 0.4)
    k.pot(-0.45, 0.45)
    k.box('plastic', 0.5, 0.3, 0.4, 1.6, 0.1, 0.5)
    return k


def yard_house():
    """block wall and steel gate on the street, a small board house behind, jars and plants in the yard"""
    k = House('yard1', 59)
    W = 8.6
    for x0, w in ((-1.85, 4.9), (3.75, 1.1)):
        k.box('blocks', w, 1.85, 0.14, x0, 0, -0.07)
        k.box('concrete', w + 0.06, 0.08, 0.24, x0, 1.85, -0.07)
        for i in range(max(2, round(w / 1.6) + 1)):
            k.box('concrete', 0.22, 2.0, 0.22, x0 - w / 2 + 0.1 + i * (w - 0.2) / max(1, round(w / 1.6)), 0, -0.07)
    for sx in (-1, 1):
        k.box('blocks', 0.14, 1.85, 8.0, sx * (W / 2 - 0.07), 0, -4.0)
    # gate, one leaf ajar
    for x, yaw in ((0.68, 0.0), (3.12, 0.55)):
        d = 1 if x < 2 else -1
        with k.at(x, 0.08, -0.05, yaw):
            k.box('metal', 1.2, 1.1, 0.03, d * 0.6, 0, 0)
            for i in range(9):
                k.box('metal', 0.03, 1.7, 0.03, d * (0.03 + i * 0.143), 0, 0)
            k.box('metal', 1.2, 0.05, 0.05, d * 0.6, 1.6, 0)
    with k.at(-0.7, 0, -2.6):
        w, D, H = 6.4, 5.2, 2.6
        lo = {'front': [(-2.6, 0.8, -1.2, 1.95), (-0.6, 0, 0.5, 2.05), (1.2, 0.8, 2.6, 1.95)], 'left': [(-1, 0.8, 0.5, 1.95)], 'right': [(-1.6, 0.8, -0.2, 1.95), (0.6, 0.8, 1.9, 1.95)]}
        shell(k, w, D, H, 'planks_gray', 0, lo)
        windows(k, w, D, 'front', [lo['front'][0], lo['front'][2]], open_=0.6)
        k.box('planks_light', 1.1, 2.05, 0.04, -0.05, 0, -0.06)
        for s in ('left', 'right'):
            windows(k, w, D, s, lo[s], hood=True, open_=0.4)
        k.gable(w, D, H, 1.45, 0.6, 'x', patch=0.2)
        k.slope(w - 0.6, 1.5, H - 0.25, 2.05, 0.1, patch=0.35)
        for x in (-2.7, 0, 2.7):
            k.bar('wood_dark', 0.05, (x, 0, 1.45), (x, 2.05, 1.45), 6)
        k.antenna(2.2, H + 1.2, -D / 2)
        with k.side(w, D, 'right'):
            k.ac(-2.1, 1.7)
    k.box('dirt', W - 0.3, 0.05, 7.8, 0, 0, -4.0)
    k.jar(3.2, -3.2)
    k.jar(3.5, -4.2, 0.9)
    for x, z, s in ((-3.7, -0.6, 1.3), (-3.0, -0.7, 1.0), (-2.2, -0.6, 1.2), (3.7, -1.2, 1.4), (3.6, -2.1, 1.0), (-1.2, -0.7, 0.9)):
        k.pot(x, z, s)
    k.cloth_line(2.4, 1.9, -1.4)
    return k


HOUSES = {'wood2a': wood_two_storey, 'wood2b': wood_gallery, 'shop2': shophouse2, 'shop3': shophouse3, 'tin1a': tin_shop, 'tin1b': tin_shack, 'yard1': yard_house, 'shop1': shophouse1, 'tin1c': tin_narrow}


# ---------------------------------------------------------------------- street props (long side along z where it matters)
def wheel(k, x, y, z, r, w=0.06, spokes=True, axis='x'):
    with k.at(x, y, z, 0 if axis == 'x' else PI / 2):
        k.pipe('rubber', r, r * 0.84, -w / 2, w / 2, 'x', n=18)
        k.cyl('metal', r * 0.14, -w * 0.7, w * 0.7, 'x', n=8)
        if spokes:
            for i in range(8):
                a = i * PI / 4
                k.bar('metal', 0.008, (0, 0, 0), (0, math.cos(a) * r * 0.86, math.sin(a) * r * 0.86), 4)


def noodle_cart():
    """pushcart: glass case, pot on a burner, tin roof; the customer side is +x"""
    k = House('cart', 3)
    k.box('steel', 0.8, 0.5, 1.75, 0, 0.42, 0)
    k.box('steel', 0.92, 0.05, 1.9, 0, 0.92, 0)
    for z in (-0.62, 0.62):
        for x in (-0.42, 0.42):
            wheel(k, x, 0.3, z, 0.3)
    # glass case with things hanging in it
    for x in (-0.36, 0.36):
        for z in (0.0, 0.85):
            k.box('metal', 0.03, 0.62, 0.03, x, 0.97, z)
    k.box('glass', 0.7, 0.5, 0.02, 0, 0.99, 0.84)
    k.box('glass', 0.02, 0.5, 0.82, 0.35, 0.99, 0.42)
    k.box('steel', 0.78, 0.04, 0.92, 0, 1.58, 0.42)
    for z in (0.15, 0.32, 0.5, 0.68):
        k.lathe('cloth_b', [(0.02, 1.52), (0.07, 1.4), (0.05, 1.2), (0.01, 1.16)], 7, 'y', 0.05, 0, z)
    # pots
    k.lathe('steel', [(0.24, 0.97), (0.26, 1.0), (0.26, 1.3), (0.28, 1.31), (0.2, 1.36), (0.03, 1.4)], 18, 'y', 0, 0, -0.35)
    k.lathe('steel', [(0.15, 0.97), (0.16, 1.18), (0.17, 1.19), (0.02, 1.23)], 14, 'y', 0.12, 0, -0.75)
    # roof on four posts
    for x in (-0.44, 0.44):
        for z in (-0.85, 0.85):
            k.box('metal', 0.03, 1.2, 0.03, x, 0.95, z)
    with k.at(-0.75, 2.28, 0, PI / 2, 0.12):
        k.tin(2.3, 1.5, 'tin_new', sheet=1.1, patch=0.2)
    with k.at(0.47, 0, 0, PI / 2):
        k.sign(0, 0.5, 1.3, 0.32, 0.0)
    k.bar('metal', 0.02, (-0.3, 0.85, -0.95), (-0.3, 0.98, -1.35), 6)
    k.bar('metal', 0.02, (0.3, 0.85, -0.95), (0.3, 0.98, -1.35), 6)
    k.bar('metal', 0.02, (-0.3, 0.98, -1.35), (0.3, 0.98, -1.35), 6)
    k.lathe('plastic', [(0.15, 0.05), (0.17, 0.1), (0.17, 0.55), (0.08, 0.66), (0.08, 0.72)], 14, 'y', -0.75, 0, -0.45)
    return k


def umbrella_stall():
    """folding table with crates of fruit under a market umbrella"""
    k = House('stall', 4)
    for z in (-0.55, 0.55):
        k.box('wood', 0.85, 0.05, 1.05, 0, 0.72, z)
        for x in (-0.36, 0.36):
            for q in (-0.42, 0.42):
                k.box('metal', 0.03, 0.72, 0.03, x, 0, z + q)
    for i, z in enumerate((-0.85, -0.4, 0.05, 0.5, 0.88)):
        with k.at(0.05, 0.77, z, k.rng.uniform(-0.1, 0.1), roll=-0.12):
            k.box('plastic' if i % 2 else 'wood', 0.62, 0.16, 0.38)
            for a in range(12):
                k.lathe('cloth_b' if i % 2 else 'clay', [(0.02, 0), (0.06, 0.03), (0.06, 0.08), (0.02, 0.11)], 6, 'y', k.rng.uniform(-0.24, 0.24), 0.12, k.rng.uniform(-0.13, 0.13))
    k.bar('metal', 0.025, (-0.5, 0, 0), (-0.5, 2.45, 0), 7)
    n = 10
    pts = [(-0.4, 2.55, 0)]
    for r, y in ((0.75, 2.36), (1.35, 2.02), (1.38, 1.86)):
        pts += [(-0.4 + math.cos(i / n * 2 * PI) * r, y - (0.04 if i % 2 else 0), math.sin(i / n * 2 * PI) * r) for i in range(n)]
    ring = lambda q, i: 1 + q * n + i % n
    fs = []
    for i in range(n):
        panel = [(0, ring(0, i + 1), ring(0, i)), *((ring(q, i), ring(q, i + 1), ring(q + 1, i + 1), ring(q + 1, i)) for q in (0, 1))]
        k.quads('canvas' if i % 2 else 'cloth_a', pts, panel, var=0.5)
        fs += panel
    k.quads('dark', [(p[0], p[1] - 0.015, p[2]) for p in pts], [f[::-1] for f in fs])
    k.box('plastic', 0.34, 0.42, 0.34, -0.85, 0, 0.5)
    return k


def motorbike():
    """a Thai step-through (125 cc), front to +z, leaning on its stand"""
    k = House('bike', 6)
    with k.at(0, 0, 0, roll=0.13):
        for z in (-0.6, 0.62):
            wheel(k, 0, 0.29, z, 0.29, 0.085)
        k.bar('metal', 0.028, (-0.07, 0.29, 0.62), (-0.05, 0.86, 0.42), 6)
        k.bar('metal', 0.028, (0.07, 0.29, 0.62), (0.05, 0.86, 0.42), 6)
        # front mudguard, leg shield, floor hump, tail
        k.prism('paint_a', [(0.36, 0.52), (0.5, 0.63), (0.68, 0.64), (0.84, 0.54), (0.86, 0.5), (0.68, 0.59), (0.5, 0.58)], 0.12)
        k.prism('paint_a', [(0.28, 0.34), (0.42, 0.42), (0.5, 0.7), (0.46, 0.98), (0.38, 1.0), (0.36, 0.7), (0.2, 0.42)], 0.4, top_in=0.06)
        k.prism('paint_a', [(-0.3, 0.42), (0.3, 0.34), (0.3, 0.44), (-0.1, 0.58), (-0.3, 0.62)], 0.2)
        k.prism('paint_a', [(-0.95, 0.68), (-0.3, 0.42), (-0.05, 0.5), (-0.12, 0.7), (-0.6, 0.76), (-0.92, 0.8)], 0.25, top_in=-0.02)
        k.prism('rubber', [(-0.82, 0.76), (-0.1, 0.68), (0.0, 0.72), (-0.15, 0.79), (-0.5, 0.82), (-0.82, 0.86)], 0.26)
        k.box('metal', 0.2, 0.24, 0.34, 0, 0.22, -0.06)
        k.cyl('metal', 0.05, -0.75, -0.1, 'z', -0.15, 0.3, 0, 10)
        k.bar('metal', 0.02, (-0.3, 1.03, 0.3), (0.3, 1.03, 0.3), 6)
        for s in (-1, 1):
            k.bar('rubber', 0.026, (s * 0.2, 1.03, 0.3), (s * 0.33, 1.02, 0.24), 6)
            k.bar('metal', 0.008, (s * 0.2, 1.03, 0.32), (s * 0.27, 1.24, 0.3), 4)
            k.lathe('glass', [(0.045, 0), (0.06, 0.015), (0.0, 0.03)], 8, 'z', s * 0.27, 1.27, 0.28, caps=False)
        k.lathe('white', [(0.085, 0), (0.08, 0.06), (0.03, 0.09)], 12, 'z', 0, 0.98, 0.42)
        # basket and rear rack
        for y in (0.68, 0.8, 0.92):
            for x in (-0.17, 0.17):
                k.box('metal', 0.012, 0.012, 0.26, x, y, 0.62)
            for z in (0.5, 0.75):
                k.box('metal', 0.34, 0.012, 0.012, 0, y, z)
        for x in (-0.17, -0.06, 0.06, 0.17):
            for z in (0.5, 0.75):
                k.box('metal', 0.01, 0.26, 0.01, x, 0.67, z)
        k.box('metal', 0.22, 0.02, 0.3, 0, 0.84, -0.88)
        k.box('white', 0.2, 0.13, 0.01, 0, 0.5, -0.99)
    k.bar('metal', 0.014, (0.05, 0.3, -0.05), (-0.28, 0.0, -0.05), 5)
    return k


def table_set():
    """noodle-shop folding table, stools, a bottle basket"""
    k = House('tables', 7)
    k.box('steel', 0.75, 0.035, 1.15, 0, 0.72, 0)
    for z in (-0.45, 0.45):
        for s in (-1, 1):
            k.bar('metal', 0.016, (-0.3 * s, 0, z), (0.3 * s, 0.72, z), 5)
    for x, z, lie in ((-0.72, -0.35, 0), (-0.75, 0.4, 0), (0.72, 0.3, 0), (0.85, -0.55, 1)):
        with k.at(x, 0.16 if lie else 0, z, k.rng.uniform(0, 3), PI / 2 if lie else 0):
            k.box('plastic', 0.3, 0.035, 0.3, 0, 0.43, 0)
            for a in (-0.13, 0.13):
                for b in (-0.13, 0.13):
                    k.bar('plastic', 0.02, (a * 1.2, 0, b * 1.2), (a, 0.44, b), 5)
    for i in range(4):
        k.cyl('glass' if i % 2 else 'clay', 0.03, 0.755, 0.93, 'y', -0.12 + i * 0.07, 0, 0.1 * (i % 2), 7)
    k.lathe('steel', [(0.08, 0.755), (0.12, 0.8), (0.11, 0.8)], 10, 'y', 0.1, 0, -0.35)
    return k


def spirit_house():
    """san phra phum: the little shrine on a post that stands by a Thai house"""
    k = House('shrine', 9)
    k.box('concrete', 1.1, 0.16, 1.1, 0, 0, 0)
    k.lathe('white', [(0.24, 0.16), (0.24, 0.3), (0.12, 0.4), (0.1, 0.7), (0.1, 0.95), (0.16, 1.1), (0.34, 1.2)], 12)
    k.box('white', 1.0, 0.08, 1.0, 0, 1.2, 0)
    with k.at(0, 1.28, 0.48):
        k.rail(0.96, 0.12, 'white', 0.12)
    k.box('white', 0.5, 0.42, 0.42, 0, 1.28, -0.08)
    k.box('dark', 0.22, 0.28, 0.02, 0, 1.3, 0.135)
    for x in (-0.3, 0.3):
        for z in (-0.32, 0.22):
            k.box('white', 0.05, 0.42, 0.05, x, 1.28, z)
    # three stacked steep roofs with their finials
    for s, y in ((1.0, 1.68), (0.78, 1.9), (0.56, 2.12)):
        a = 0.36 * s
        for q in (-1, 1):
            k.quads('tile', [(-0.5 * s, y, q * a), (0.5 * s, y, q * a), (0.42 * s, y + 0.4 * s, 0), (-0.42 * s, y + 0.4 * s, 0)], [(0, 1, 2, 3) if q > 0 else (3, 2, 1, 0)])
            k.quads('dark', [(-0.5 * s, y - 0.01, q * a), (0.5 * s, y - 0.01, q * a), (0.5 * s, y - 0.01, 0), (-0.5 * s, y - 0.01, 0)], [(3, 2, 1, 0) if q > 0 else (0, 1, 2, 3)])
        for q in (-1, 1):
            k.quads('white', [(q * 0.49 * s, y, -a), (q * 0.49 * s, y, a), (q * 0.42 * s, y + 0.4 * s, 0)], [(0, 2, 1) if q > 0 else (0, 1, 2)])
            k.bar('brass', 0.015, (q * 0.42 * s, y + 0.4 * s, 0), (q * 0.55 * s, y + 0.58 * s, 0), 5)
    for x in (-0.3, -0.1, 0.12, 0.33):
        k.lathe('clay', [(0.03, 1.28), (0.045, 1.33), (0.03, 1.37)], 7, 'y', x, 0, 0.36)
    return k


def power_pole():
    """square Thai concrete pole: cross arms, a transformer, and the coils of dead telephone cable (street side +z)"""
    k = House('pole', 12)
    k.box('concrete', 0.26, 8.6, 0.26, 0, 0, 0, taper=(0.62, 0.62))
    for y in (1.2, 2.6, 4.0, 5.4):
        k.box('dark', 0.1, 0.5, 0.012, 0, y, 0.125)
    for y, w in ((8.1, 2.0), (7.3, 1.6)):
        k.box('wood_dark', w, 0.11, 0.11, 0, y, 0.12)
        for x in (-0.45, -0.25, 0.25, 0.45):
            k.lathe('white', [(0.03, 0), (0.05, 0.03), (0.03, 0.06), (0.05, 0.09), (0.02, 0.13)], 8, 'y', x * w, y + 0.11, 0.12)
    k.lathe('metal', [(0.25, 0), (0.27, 0.04), (0.27, 0.78), (0.24, 0.84), (0.05, 0.88)], 14, 'y', 0.42, 5.9, 0.05)
    for i in range(6):
        k.box('metal', 0.02, 0.6, 0.1, 0.42 + 0.29 * math.cos(i), 6.0, 0.05 + 0.29 * math.sin(i))
    k.box('metal', 0.5, 0.06, 0.12, 0.2, 5.85, 0.05)
    R = k.rng
    for i in range(5):
        y, r, tl = 5.0 + R.uniform(-0.5, 0.5), R.uniform(0.24, 0.42), R.uniform(-0.3, 0.3)
        c, s = math.cos(tl), math.sin(tl)
        k.cable('rubber', 0.022, [(math.cos(a / 10 * 2 * PI) * r * (1 + 0.12 * math.sin(a * 2.3 + i)) * c + R.uniform(-0.02, 0.02), y + math.sin(a / 10 * 2 * PI) * r, 0.2 + i * 0.035 + s * 0.1 * math.cos(a)) for a in range(12)], 5, 3)
    for x in (-0.32, 0.36):
        k.box('metal', 0.34, 0.5, 0.18, x, 4.0 + x * 0.5, 0.2)
    k.box('sign', 0.3, 0.4, 0.02, 0, 2.0, 0.14)
    return k


def junk():
    """what collects along a wall: gas bottles, crates, sacks, a broom"""
    k = House('junk', 14)
    for x, z in ((-0.3, -0.7), (0.02, -0.85)):
        k.lathe('steel_tank', [(0.13, 0), (0.17, 0.04), (0.18, 0.1), (0.18, 0.5), (0.13, 0.62), (0.05, 0.66), (0.05, 0.72)], 14, 'y', x, 0, z)
        k.pipe('metal', 0.11, 0.095, 0.62, 0.78, 'y', x, 0, z, 10)
    for i, (x, y, z) in enumerate(((-0.2, 0, -0.15), (-0.18, 0.3, -0.12), (-0.22, 0.6, -0.17), (-0.2, 0, 0.32))):
        with k.at(x, y, z, k.rng.uniform(-0.12, 0.12)):
            k.box('plastic', 0.34, 0.03, 0.44)
            for a in (-1, 1):
                k.box('plastic', 0.02, 0.28, 0.44, a * 0.16, 0, 0)
                k.box('plastic', 0.34, 0.28, 0.02, 0, 0, a * 0.21)
            for b in range(6):
                k.cyl('glass', 0.035, 0.03, 0.27, 'y', -0.1 + (b % 2) * 0.2, 0, -0.13 + (b // 2) * 0.13, 6)
    for x, z, s in ((-0.1, 0.85, 1.0), (0.25, 0.72, 0.8), (0.2, 1.1, 0.7)):
        k.lathe('rubber', [(0.18 * s, 0), (0.3 * s, 0.1 * s), (0.28 * s, 0.32 * s), (0.1 * s, 0.5 * s), (0.04 * s, 0.52 * s), (0.09 * s, 0.6 * s)], 9, 'y', x, 0, z, phase=x)
    k.bar('wood', 0.014, (-0.38, 0, 0.55), (-0.42, 1.4, 0.5), 5)
    return k


def jars():
    k = House('jars', 15)
    k.jar(-0.05, -0.55, 1.0)
    k.jar(0.0, 0.4, 0.9)
    k.pot(0.1, 1.05, 1.1)
    k.pot(-0.15, -1.2, 1.0)
    k.lathe('plastic', [(0.2, 0), (0.24, 0.25), (0.26, 0.26), (0.22, 0.25), (0.18, 0.03)], 14, 'y', 0.42, 0, 0.0)
    return k


def fence():
    """two metres of block wall patched up with tin, to close a gap between houses"""
    k = House('fence', 16)
    k.box('blocks', 2.06, 1.3, 0.14, 0, 0, -0.07)
    k.box('concrete', 0.2, 2.1, 0.2, -0.95, 0, -0.07)
    with k.at(0.02, 2.2, 0.03, pitch=PI / 2):
        k.tin(1.95, 1.15, 'tin', patch=0.4)
    k.box('wood_dark', 2.0, 0.07, 0.05, 0, 1.95, -0.03)
    return k


PROPS = {'cart': noodle_cart, 'stall': umbrella_stall, 'bike': motorbike, 'tables': table_set, 'shrine': spirit_house, 'pole': power_pole, 'junk': junk, 'jars': jars, 'fence': fence}
