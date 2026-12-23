"""The engineer's three turrets. Nodes: base (stands still), head (yaws round x = z = 0), gun (recoils along +Z).
The FOB wall and its sandbags top out at about 1.65 m, so every bore sits at BORE = 2.05 m and clears it.
Keep the front of each base within 0.85 m of the centre: the wall is right there."""
import math

from kit import PI, Kit

BORE = 2.05


def legs_ring(k, r, n, phase, y):
    for i in range(n):
        t = i / n * 2 * PI + phase
        yield math.sin(t) * r, y, math.cos(t) * r, t


def slew_ring(k, y, r):
    """fixed half of the turntable, on top of the pedestal"""
    k.lathe('steel', [(r * 0.8, y - 0.05), (r, y - 0.035), (r, y), (r * 0.9, y + 0.012)], 36, bevel=0.004)
    k.bolt_ring(r * 0.93, y - 0.002, 14, 0.012)


def optic_pod(k, x, y, z, w=0.2, h=0.2, d=0.26):
    """day / thermal sight box with two lenses, a hood and a wiper bar"""
    k.box('olive', w, h, d, x, y, z, 0.016)
    k.box('olive2', w * 1.08, 0.016, d * 1.12, x, y + h, z + d * 0.06, 0.004)
    f = z + d / 2
    k.lathe('dark', [(0.052, f - 0.01), (0.052, f + 0.035), (0.044, f + 0.035), (0.042, f + 0.012)], 24, 'z', x + w * 0.2, y + h * 0.56, 0, caps=False)
    k.lathe('glass', [(0.043, f + 0.008), (0.03, f + 0.018), (0.001, f + 0.022)], 24, 'z', x + w * 0.2, y + h * 0.56, 0)
    k.lathe('dark', [(0.034, f - 0.01), (0.034, f + 0.028), (0.028, f + 0.028), (0.026, f + 0.01)], 20, 'z', x - w * 0.25, y + h * 0.68, 0, caps=False)
    k.lathe('glass', [(0.027, f + 0.006), (0.001, f + 0.016)], 20, 'z', x - w * 0.25, y + h * 0.68, 0)
    k.cyl('dark', 0.018, f - 0.005, f + 0.012, 'z', x - w * 0.25, y + h * 0.28, 0, 14)
    for sx in (-1, 1):
        for sy in (0.12, 0.88):
            k.bolt(x + sx * w * 0.42, y + h * sy, f, 'z', 0.008, 0.006)
    k.vents(x, y + h * 0.2, z - d / 2, w * 0.7, h * 0.55, 5)


def antenna(k, x, y, z, h=0.75):
    k.cyl('dark', 0.022, y, y + 0.05, 'y', x, 0, z, 12)
    k.lathe('dark', [(0.012, y + 0.05), (0.01, y + 0.12), (0.004, y + 0.14), (0.0025, y + h)], 8, 'y', x, 0, z)


# ---------------------------------------------------------------------------------------------- M240 Sentry
def sentry():
    k = Kit('sentry', 3)
    piv = 1.56
    # --- base: braced steel stand, feet weighed down with sandbags
    k.node = 'base'
    k.lathe('steel', [(0.2, 0.02), (0.2, 0.05), (0.1, 0.07)], 24, bevel=0.004)
    k.cyl('olive', 0.085, 0.05, piv - 0.06, n=24)
    for y in (0.55, 1.05):
        k.lathe('olive2', [(0.085, y - 0.05), (0.108, y - 0.04), (0.108, y + 0.04), (0.085, y + 0.05)], 24, caps=False)
    for sx, sz in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        fx, fz = sx * 0.56, sz * 0.5
        k.bar('olive', 0.034, (fx, 0.06, fz), (sx * 0.07, 1.06, sz * 0.07), 12)
        k.bar('steel', 0.017, (fx * 0.62, 0.42, fz * 0.62), (sx * 0.06, 0.5, sz * 0.06))
        k.box('steel', 0.2, 0.025, 0.2, fx, 0.0, fz, 0.006)
        k.box('olive2', 0.09, 0.07, 0.09, fx, 0.025, fz, 0.012)
        for bx in (-0.07, 0.07):
            for bz in (-0.07, 0.07):
                k.bolt(fx + bx, 0.025, fz + bz, 'y', 0.013)
    p = [(-0.35, 0.42, -0.31), (0.35, 0.42, -0.31), (0.35, 0.42, 0.31), (-0.35, 0.42, 0.31)]
    for a, b in zip(p, p[1:] + p[:1]):
        k.bar('steel', 0.014, a, b, 8)
    slew_ring(k, piv, 0.17)
    # control cabinet and battery box behind the stand
    with k.at(-0.13, 0, -0.66):
        k.box('olive', 0.42, 0.5, 0.26, 0, 0.05, 0, 0.012)
        k.box('olive2', 0.44, 0.025, 0.3, 0, 0.55, 0, 0.006)
        k.box('olive2', 0.35, 0.4, 0.014, 0, 0.1, -0.132, 0.004)
        k.box('dark', 0.03, 0.1, 0.022, 0.13, 0.27, -0.142, 0.004)
        k.vents(-0.03, 0.36, -0.142, 0.2, 0.1, 5)
        k.box('yellow', 0.09, 0.07, 0.003, -0.05, 0.2, -0.1405, 0.0005)
        for sx in (-0.17, 0.17):
            k.box('steel', 0.04, 0.05, 0.28, sx, 0, 0, 0.006)
    k.ammo_can(0.24, 0, -0.68, 0.15)
    k.ammo_can(0.43, 0, -0.62, -0.2)
    k.ammo_can(0.33, 0.21, -0.65, 1.35)
    k.cable('rubber', 0.014, [(-0.05, 0.5, -0.52), (0.0, 0.42, -0.36), (0.05, 0.62, -0.18), (0.04, 0.9, -0.1), (0.05, 1.25, -0.095), (0.05, 1.49, -0.1)])
    k.cable('rubber', 0.01, [(-0.1, 0.45, -0.53), (-0.12, 0.2, -0.38), (-0.08, 0.55, -0.16), (-0.05, 1.0, -0.09), (-0.04, 1.49, -0.11)])
    gap = [(PI, 0.62)]
    k.bag_ring(0.78, 0.0, 10, gap, 0.86, 0.0, 0.5)
    k.bag_ring(0.77, 0.135, 10, gap + [(0, 0.2)], 0.86, 0.5, 0.48)
    k.bag_ring(0.76, 0.27, 10, gap + [(0, 0.9)], 0.86, 0.0, 0.48)
    # --- head: yoke, sight, ammunition box
    k.node = 'head'
    k.lathe('olive', [(0.15, piv + 0.014), (0.165, piv + 0.024), (0.165, piv + 0.075), (0.13, piv + 0.09)], 32, bevel=0.004)
    k.box('olive', 0.36, 0.05, 0.4, 0, piv + 0.085, -0.02, 0.01)
    ax = BORE
    for s in (-1, 1):
        k.prism('olive', [(-0.17, piv + 0.12), (0.15, piv + 0.12), (0.12, ax - 0.03), (0.07, ax + 0.055), (-0.03, ax + 0.055), (-0.08, ax - 0.03)], 0.03, s * 0.15, 0.007)
        k.cyl('steel', 0.045, 0.165, 0.2, 'x', 0, ax - 0.02, 0.02, 20) if s > 0 else k.cyl('steel', 0.045, -0.2, -0.165, 'x', 0, ax - 0.02, 0.02, 20)
        k.prism('olive2', [(-0.12, piv + 0.13), (0.1, piv + 0.13), (0.04, piv + 0.26)], 0.02, s * 0.176, 0.005)
        for z, y in ((-0.11, 0.17), (0.09, 0.17), (0.02, 0.33)):
            k.bolt(s * 0.166, piv + y, z, 'x', 0.012, 0.01, d=s)
    # elevation motor and actuator
    k.cyl('dark', 0.05, -0.12, 0.1, 'x', 0, piv + 0.17, -0.12, 20)
    k.bar('steel', 0.016, (0.06, piv + 0.17, -0.1), (0.06, ax - 0.09, -0.02))
    # ammunition box on the left, feed chute curling up into the gun
    with k.at(0.4, piv + 0.13, -0.05):
        k.box('olive', 0.27, 0.3, 0.44, 0, 0, 0, 0.012)
        k.box('olive2', 0.285, 0.03, 0.455, 0, 0.3, 0, 0.007)
        k.box('olive2', 0.012, 0.2, 0.32, 0.138, 0.05, 0, 0.004)
        k.box('steel', 0.016, 0.07, 0.05, 0.145, 0.245, 0.1, 0.004)
        k.box('steel', 0.016, 0.07, 0.05, 0.145, 0.245, -0.1, 0.004)
        k.box('yellow', 0.002, 0.045, 0.22, 0.1455, 0.13, 0, 0.0004)
        k.box('steel', 0.14, 0.03, 0.3, -0.16, -0.02, 0, 0.006)
    path = [(0.37, ax - 0.13), (0.34, ax - 0.03), (0.27, ax + 0.035), (0.19, ax + 0.04), (0.11, ax + 0.012)]
    for i in range(16):
        t = i / 15 * (len(path) - 1)
        a = min(int(t), len(path) - 2)
        f = t - a
        x = path[a][0] * (1 - f) + path[a + 1][0] * f
        y = path[a][1] * (1 - f) + path[a + 1][1] * f
        ang = math.atan2(path[a + 1][1] - path[a][1], path[a + 1][0] - path[a][0])
        with k.at(x, y, 0.03, roll=ang):
            k.box('steel' if i % 2 else 'dark', 0.026, 0.035, 0.1, 0, -0.017, 0, 0.004)
    # sight on the right, balancing the box
    k.box('olive2', 0.1, 0.04, 0.12, -0.23, ax - 0.05, 0.0, 0.006)
    optic_pod(k, -0.35, ax - 0.1, 0.03, 0.18, 0.2, 0.28)
    k.box('olive', 0.24, 0.17, 0.12, -0.0, piv + 0.14, -0.26, 0.01)
    k.vents(0, piv + 0.17, -0.32, 0.18, 0.11, 5)
    k.cable('rubber', 0.01, [(-0.08, piv + 0.28, -0.28), (-0.2, piv + 0.36, -0.24), (-0.3, ax - 0.02, -0.17), (-0.34, ax, -0.1)])
    antenna(k, -0.1, piv + 0.31, -0.26, 0.7)
    # splinter shield either side of the barrel, swept back
    for s in (-1, 1):
        with k.at(s * 0.215, piv + 0.13, 0.27, yaw=s * 0.42):
            k.prism('olive', [(-0.008, 0), (0.008, 0), (-0.035, 0.6), (-0.051, 0.6)], 0.3, 0, 0.003, 0.03)
            for y in (0.08, 0.5):
                for x in (-0.1, 0.1):
                    k.bolt(x, y, 0.006 - y * 0.07, 'z', 0.012, 0.01)
        k.bar('steel', 0.013, (s * 0.165, piv + 0.25, 0.08), (s * 0.2, piv + 0.3, 0.25))
    # --- gun: M240
    k.node = 'gun'
    k.box('gun', 0.085, 0.13, 0.6, 0, ax - 0.085, -0.08, 0.008)
    k.box('gun', 0.105, 0.035, 0.36, 0, ax + 0.042, -0.02, 0.01)
    k.box('dark', 0.13, 0.03, 0.12, 0.01, ax + 0.012, 0.03, 0.006)
    k.box('gun', 0.03, 0.012, 0.3, 0, ax + 0.076, -0.03, 0.002)
    for i in range(9):
        k.box('gun', 0.03, 0.008, 0.016, 0, ax + 0.086, -0.16 + i * 0.032, 0.002)
    k.box('dark', 0.05, 0.11, 0.1, 0, ax - 0.075, -0.42, 0.01)
    k.box('steel', 0.03, 0.03, 0.08, -0.055, ax - 0.03, -0.12, 0.005)
    k.cyl('gun', 0.034, 0.2, 0.32, 'z', 0, ax, 0, 20)
    k.lathe('gun', [(0.021, 0.3), (0.021, 0.62), (0.017, 0.64), (0.0165, 1.12)], 18, 'z', 0, ax)
    k.cyl('gun', 0.016, 0.22, 0.78, 'z', 0, ax - 0.052, 0, 14)
    k.box('gun', 0.036, 0.075, 0.05, 0, ax - 0.066, 0.76, 0.007)
    for i in range(8):  # vented heat guard
        k.box('dark', 0.062, 0.008, 0.026, 0, ax + 0.026, 0.35 + i * 0.045, 0.002)
    for s in (-1, 1):
        k.box('dark', 0.008, 0.03, 0.38, s * 0.029, ax + 0.0, 0.51, 0.002)
    k.box('gun', 0.012, 0.055, 0.02, 0, ax + 0.015, 1.02, 0.003)
    k.lathe('gun', [(0.0165, 1.11), (0.025, 1.125), (0.025, 1.24), (0.019, 1.25), (0.012, 1.25), (0.012, 1.2)], 18, 'z', 0, ax)
    for i in range(5):
        t = i / 5 * 2 * PI
        k.box('dark', 0.006, 0.005, 0.075, math.cos(t) * 0.025, ax + math.sin(t) * 0.025 - 0.002, 1.185, 0.001)
    return k, piv, (0, BORE, 1.25)


# ------------------------------------------------------------------------------------- Mk44 30 mm autocannon
def cannon():
    k = Kit('cannon', 5)
    piv = 1.44
    k.node = 'base'
    # --- base: octagonal plinth, ribbed drum, shell crates
    k.lathe('steel', [(0.8, 0.0), (0.8, 0.05), (0.76, 0.07)], 8, bevel=0.008, phase=PI / 8)
    for x, _, z, t in legs_ring(k, 0.7, 8, PI / 8, 0):
        k.bolt(x, 0.068, z, 'y', 0.026)
    k.lathe('olive', [(0.47, 0.06), (0.44, 0.12), (0.36, 0.5), (0.33, 1.05), (0.36, 1.2), (0.42, 1.3), (0.42, piv - 0.05)], 32, bevel=0.006)
    for y in (0.5, 1.05):
        k.lathe('olive2', [(0.36, y - 0.03), (0.39, y - 0.02), (0.39, y + 0.02), (0.34, y + 0.03)], 32, caps=False)
    for x, _, z, t in legs_ring(k, 0.0, 8, 0, 0):
        with k.at(0, 0, 0, yaw=t):
            k.prism('olive', [(0.36, 0.07), (0.7, 0.07), (0.7, 0.13), (0.4, 0.62), (0.34, 0.62)], 0.032, 0, 0.006)
    slew_ring(k, piv, 0.42)
    with k.at(0, 0, 0, yaw=PI):
        k.box('olive2', 0.3, 0.38, 0.03, 0, 0.62, 0.36, 0.01)
        k.box('steel', 0.03, 0.12, 0.03, 0.1, 0.74, 0.385, 0.005)
        for y in (0.68, 0.92):
            k.cyl('steel', 0.013, y - 0.03, y + 0.03, 'y', -0.155, 0, 0.375, 10)
        k.box('yellow', 0.1, 0.08, 0.004, -0.04, 0.84, 0.3755, 0.0005)
    # crates of 30 mm: one open
    with k.at(-0.6, 0, -0.76, yaw=0.12):
        k.box('wood', 0.62, 0.26, 0.34, 0, 0, 0, 0.006)
        for x in (-0.24, 0.24):
            k.box('wood', 0.05, 0.27, 0.37, x, 0, 0, 0.005)
        k.box('white', 0.2, 0.06, 0.002, 0, 0.1, -0.171, 0.0004)
        k.box('wood', 0.6, 0.02, 0.04, 0, 0.26, -0.15, 0.004)
        k.box('wood', 0.6, 0.02, 0.04, 0, 0.26, 0.15, 0.004)
        for i in range(7):
            x = -0.18 + i * 0.06
            k.cyl('brass', 0.021, -0.12, 0.05, 'z', x, 0.275, 0, 12)
            k.lathe('olive2', [(0.017, 0.05), (0.017, 0.09), (0.004, 0.14)], 12, 'z', x, 0.275)
    k.ammo_can(0.62, 0, -0.68, 0.5, 1.25)
    k.ammo_can(0.4, 0, -0.84, 1.4, 1.25)
    k.cable('rubber', 0.02, [(0.25, 0.95, -0.27), (0.4, 0.75, -0.4), (0.42, 0.25, -0.52), (0.2, 0.09, -0.66), (-0.1, 0.02, -0.95), (-0.3, 0.02, -1.02)])
    gap = [(PI, 0.75)]
    k.bag_ring(0.92, 0.0, 12, gap, 0.8, 0.0)
    k.bag_ring(0.91, 0.135, 12, gap, 0.8, 0.5)
    k.bag_ring(0.9, 0.27, 12, gap + [(0, 0.5)], 0.8, 0.0)
    # --- head: faceted armoured turret
    k.node = 'head'
    ax = BORE
    b = piv + 0.05
    k.cyl('olive2', 0.39, piv + 0.014, b + 0.03, n=36)
    hull = [(-0.62, b + 0.12), (-0.5, b), (0.42, b), (0.66, b + 0.3), (0.6, b + 0.5), (0.28, b + 0.8), (-0.52, b + 0.84), (-0.66, b + 0.74)]
    k.prism('olive', hull, 0.92, 0, 0.018, 0.1)
    for s in (-1, 1):  # bolted applique plates on the cheeks
        with k.at(s * 0.452, 0, 0, roll=s * 0.117):
            for z0, z1 in ((-0.55, -0.12), (-0.08, 0.36)):
                off = -s * 0.177  # undo the shift the roll causes at this height
                k.prism('olive2', [(z0, b + 0.14), (z1, b + 0.14), (z1 + (0.06 if z1 > 0 else 0), b + 0.4), (z1 - (0.04 if z1 > 0 else 0), b + 0.62), (z0, b + 0.62)], 0.045, off * -1.0, 0.008)
                for z in (z0 + 0.05, z1 - 0.05):
                    for y in (b + 0.2, b + 0.56):
                        k.bolt(-off + s * 0.022, y, z, 'x', 0.017, 0.012, d=s)
        # smoke launchers
        for i in range(4):
            with k.at(s * (0.44 + 0.0), b + 0.68 - 0.0, 0.34 - i * 0.085, yaw=s * (0.5 + i * 0.12), pitch=-0.5):
                k.pipe('dark', 0.036, 0.028, 0.0, 0.17, n=14)
                k.cyl('red', 0.028, 0.02, 0.14, 'z', n=14)
        k.box('olive2', 0.06, 0.05, 0.36, s * 0.42, b + 0.63, 0.21, 0.008)
        # lifting eyes, side vents
        for z in (0.2, -0.45):
            k.cable('steel', 0.011, [(s * 0.3, b + 0.8, z - 0.04), (s * 0.3, b + 0.87, z - 0.03), (s * 0.3, b + 0.87, z + 0.03), (s * 0.3, b + 0.8, z + 0.04)], 8, 5)
    # roof: hatch, panoramic sight, feed cover, antenna
    top = b + 0.82
    k.lathe('olive2', [(0.19, top - 0.03), (0.19, top + 0.03), (0.175, top + 0.045)], 28, 'y', 0.17, 0, -0.28, 0.004)
    k.box('steel', 0.05, 0.03, 0.12, 0.17, top + 0.035, -0.48, 0.006)
    k.cable('steel', 0.009, [(0.12, top + 0.04, -0.2), (0.12, top + 0.075, -0.2), (0.22, top + 0.075, -0.2), (0.22, top + 0.04, -0.2)], 8, 5)
    k.cyl('olive2', 0.1, top - 0.03, top + 0.04, 'y', -0.22, 0, 0.02, 24)
    k.cyl('dark', 0.08, top + 0.04, top + 0.07, 'y', -0.22, 0, 0.02, 24)
    optic_pod(k, -0.22, top + 0.07, 0.02, 0.2, 0.19, 0.22)
    for i in range(6):
        k.box('dark', 0.2, 0.014, 0.022, -0.2, top + 0.0, -0.3 - i * 0.04, 0.003)
    antenna(k, -0.32, top, -0.5, 0.95)
    # rear bustle rack with cans and a rolled net
    for y in (b + 0.18, b + 0.42, b + 0.62):
        for s in (-1, 1):
            k.bar('steel', 0.011, (s * 0.38, y, -0.6), (s * 0.38, y, -0.92), 8)
        k.bar('steel', 0.011, (-0.38, y, -0.92), (0.38, y, -0.92), 8)
    for x in (-0.38, -0.13, 0.13, 0.38):
        k.bar('steel', 0.011, (x, b + 0.18, -0.92), (x, b + 0.62, -0.92), 8)
        k.bar('steel', 0.011, (x, b + 0.18, -0.6), (x, b + 0.18, -0.92), 8)
    k.ammo_can(-0.26, b + 0.2, -0.77, 0.03, 1.1)
    k.ammo_can(-0.06, b + 0.2, -0.77, -0.05, 1.1)
    k.lathe('bag', [(0.05, 0.06), (0.095, 0.08), (0.1, 0.2), (0.095, 0.33), (0.05, 0.35)], 16, 'x', 0, b + 0.31, -0.77)
    for x in (0.13, 0.28):
        k.lathe('dark', [(0.102, x - 0.012), (0.104, x), (0.102, x + 0.012)], 16, 'x', 0, b + 0.31, -0.77, caps=False)
    # mantlet ring round the bore
    k.prism('olive2', [(0.48, ax - 0.2), (0.7, ax - 0.16), (0.74, ax), (0.7, ax + 0.13), (0.46, ax + 0.18)], 0.44, 0, 0.018, 0.03)
    for sx in (-0.17, 0.17):
        for y in (ax - 0.12, ax + 0.08):
            k.bolt(sx, y, 0.705 - abs(y - ax) * 0.1, 'z', 0.018, 0.02)
    # coaxial gun port and searchlight
    k.cyl('gun', 0.016, 0.68, 0.95, 'z', 0.16, ax + 0.0, 0, 12)
    # --- gun: Bushmaster II barrel
    k.node = 'gun'
    k.lathe('gun', [(0.115, 0.6), (0.115, 0.82), (0.095, 0.85), (0.095, 1.12), (0.075, 1.15), (0.062, 1.17)], 28, 'z', 0, ax, 0, 0.004)
    k.lathe('steel', [(0.1, 0.9), (0.104, 0.905), (0.104, 0.94), (0.1, 0.945)], 28, 'z', 0, ax, caps=False)
    k.lathe('steel', [(0.1, 1.03), (0.104, 1.035), (0.104, 1.07), (0.1, 1.075)], 28, 'z', 0, ax, caps=False)
    k.lathe('gun', [(0.056, 1.1), (0.054, 1.75), (0.045, 1.8), (0.041, 2.62)], 24, 'z', 0, ax)
    for i in range(8):  # flutes read as raised ribs
        t = i / 8 * 2 * PI
        with k.at(0, ax, 0, roll=t):
            k.box('gun', 0.016, 0.01, 0.52, 0, 0.051, 1.45, 0.003)
    k.lathe('dark', [(0.041, 2.58), (0.066, 2.6), (0.066, 2.66), (0.056, 2.67), (0.056, 2.71), (0.066, 2.72), (0.066, 2.77), (0.056, 2.78), (0.056, 2.82), (0.066, 2.83), (0.066, 2.89), (0.052, 2.9), (0.022, 2.9), (0.022, 2.8)], 24, 'z', 0, ax)
    for s in (-1, 1):
        for z in (2.69, 2.8):
            k.box('gun', 0.03, 0.05, 0.03, s * 0.05, ax - 0.025, z, 0.004)
    return k, piv, (0, BORE, 2.9)


# ---------------------------------------------------------------------------------------- Hydra rocket pods
def rocket():
    k = Kit('rocket', 9)
    piv = 1.34
    k.node = 'base'
    # --- base: jacked-up launcher carriage on four outriggers
    k.box('olive', 0.62, 0.16, 0.8, 0, 0.32, -0.03, 0.016)
    k.box('olive2', 0.5, 0.03, 0.66, 0, 0.48, -0.03, 0.006)
    for s in (-1, 1):
        k.box('olive2', 0.07, 0.12, 0.9, s * 0.32, 0.34, -0.03, 0.012)
        for zs, fz in ((1, 0.6), (-1, -0.72)):
            foot = (s * 0.84, 0, fz)
            k.bar('olive', 0.046, (s * 0.3, 0.4, zs * 0.3 - 0.03), (foot[0], 0.36, foot[2]), 14)
            k.bar('olive2', 0.022, (s * 0.31, 0.33, zs * 0.12), (foot[0] * 0.8, 0.33, foot[2] * 0.8), 10)
            k.cyl('olive2', 0.055, 0.2, 0.46, 'y', foot[0], 0, foot[2], 18)
            k.cyl('steel', 0.026, 0.04, 0.22, 'y', foot[0], 0, foot[2], 14)
            k.lathe('steel', [(0.13, 0.0), (0.13, 0.025), (0.05, 0.05)], 20, 'y', foot[0], 0, foot[2], 0.004)
            k.bar('steel', 0.01, (foot[0], 0.475, foot[2]), (foot[0] + 0.12, 0.475, foot[2]), 8)
            k.bar('dark', 0.013, (foot[0] + 0.12, 0.47, foot[2]), (foot[0] + 0.12, 0.55, foot[2]), 8)
            k.lathe('yellow', [(0.0565, 0.3), (0.0565, 0.35)], 18, 'y', foot[0], 0, foot[2], caps=False)
        # road wheels
        with k.at(s * 0.47, 0.24, -0.06):
            k.lathe('rubber', [(0.15, -0.075), (0.21, -0.08), (0.235, -0.055), (0.24, 0), (0.235, 0.055), (0.21, 0.08), (0.15, 0.075)], 30, 'x', caps=False)
            for i in range(20):
                t = i / 20 * 2 * PI
                with k.at(0, 0, 0, pitch=t):
                    k.box('rubber', 0.12, 0.012, 0.03, 0, 0.232, 0, 0.003)
            k.lathe('olive2', [(0.155, -0.06), (0.13, -0.03), (0.06, -0.02), (0.05, 0.0), (0.06, 0.02), (0.13, 0.03), (0.155, 0.06)], 26, 'x')
            for i in range(6):
                t = i / 6 * 2 * PI
                k.bolt(s * 0.025, math.cos(t) * 0.09, math.sin(t) * 0.09, 'x', 0.012, 0.014, d=s)
    # tow bar and generator on the back
    k.bar('olive', 0.03, (0.2, 0.38, -0.42), (0, 0.32, -1.02), 10)
    k.bar('olive', 0.03, (-0.2, 0.38, -0.42), (0, 0.32, -1.02), 10)
    k.lathe('steel', [(0.03, -0.02), (0.055, -0.015), (0.055, 0.015), (0.03, 0.02)], 18, 'y', 0, 0.32, -1.07, caps=False)
    k.box('olive', 0.44, 0.27, 0.2, 0, 0.5, -0.38, 0.014)
    k.vents(0.0, 0.54, -0.48, 0.32, 0.18, 7)
    k.cyl('dark', 0.022, 0.76, 0.9, 'y', 0.15, 0, -0.38, 12)
    # pedestal
    k.lathe('olive', [(0.27, 0.49), (0.25, 0.54), (0.19, 0.72), (0.18, 1.08), (0.22, 1.2), (0.25, piv - 0.05)], 30, bevel=0.005)
    for i in range(6):
        with k.at(0, 0, 0, yaw=i / 6 * 2 * PI):
            k.prism('olive2', [(0.17, 0.5), (0.27, 0.5), (0.19, 0.78), (0.17, 0.78)], 0.02, 0, 0.004)
    slew_ring(k, piv, 0.27)
    k.cable('rubber', 0.016, [(-0.12, 0.72, -0.36), (-0.2, 0.86, -0.3), (-0.17, 0.98, -0.18), (-0.13, 1.12, -0.16), (-0.13, 1.29, -0.2)])
    # reload rockets on a stand beside the wheel
    for i in range(3):
        with k.at(0.62 + (i % 2) * 0.1, 0.05 + (i // 2) * 0.085, -0.95 - 0.0, yaw=0.1):
            rocket_round(k, 0, 0.0, 0.0, 0.0, 1.0)
    # --- head: fork, sight, control box
    k.node = 'head'
    ax = BORE
    k.lathe('olive', [(0.24, piv + 0.014), (0.26, piv + 0.024), (0.26, piv + 0.09), (0.2, piv + 0.11)], 32, bevel=0.004)
    k.box('olive', 0.27, ax - piv - 0.03, 0.34, 0, piv + 0.09, -0.02, 0.016, (0.86, 0.8))
    k.cyl('olive2', 0.075, -0.24, 0.24, 'x', 0, ax, 0, 24)
    for s in (-1, 1):
        k.cyl('steel', 0.1, 0.135 if s > 0 else -0.16, 0.16 if s > 0 else -0.135, 'x', 0, ax, 0, 24)
        for i in range(6):
            t = i / 6 * 2 * PI
            k.bolt(s * 0.16, ax + math.sin(t) * 0.085, math.cos(t) * 0.085, 'x', 0.009, 0.008, d=s)
        k.box('olive2', 0.012, 0.3, 0.18, s * 0.128, piv + 0.2, -0.02, 0.004)
    k.box('olive2', 0.24, 0.12, 0.24, 0, ax + 0.06, 0.0, 0.012)
    optic_pod(k, 0, ax + 0.18, 0.03, 0.22, 0.2, 0.26)
    k.box('olive', 0.23, 0.3, 0.16, 0, piv + 0.16, -0.25, 0.012)
    k.vents(0, piv + 0.2, -0.33, 0.17, 0.2, 7)
    antenna(k, 0.07, ax + 0.18, -0.08, 0.85)
    k.bar('steel', 0.02, (0, piv + 0.2, 0.16), (0.0, ax - 0.06, 0.15), 10)
    # --- gun: two 19-tube pods, nose up a little
    k.node = 'gun'
    for s in (-1, 1):
        with k.at(s * 0.47, ax, 0, pitch=-0.07):
            R = 0.255
            k.lathe('olive', [(R - 0.03, -0.78), (R, -0.74), (R, 0.66), (R - 0.012, 0.69), (R - 0.02, 0.69), (R - 0.02, 0.62)], 40, 'z')
            for z in (-0.6, -0.16, 0.16, 0.56):
                k.lathe('olive2', [(R, z - 0.03), (R + 0.011, z - 0.024), (R + 0.011, z + 0.024), (R, z + 0.03)], 40, 'z', caps=False)
            k.lathe('yellow', [(R + 0.0015, 0.32), (R + 0.0015, 0.36)], 40, 'z', caps=False)
            k.box('olive2', 0.1, 0.05, 0.62, 0, R - 0.008, 0, 0.01)
            for z in (-0.18, 0.18):
                k.cable('steel', 0.011, [(0, R + 0.03, z - 0.035), (0, R + 0.085, z - 0.03), (0, R + 0.085, z + 0.03), (0, R + 0.03, z + 0.035)], 8, 5)
            # arm to the fork
            k.box('olive2', 0.08, 0.14, 0.24, -s * (R + 0.01), -0.07, 0, 0.012)
            tubes = [(0.0, 0.0)]
            tubes += [(math.cos(i / 6 * 2 * PI) * 0.099, math.sin(i / 6 * 2 * PI) * 0.099) for i in range(6)]
            tubes += [(math.cos((i + 0.5) / 12 * 2 * PI) * 0.189, math.sin((i + 0.5) / 12 * 2 * PI) * 0.189) for i in range(12)]
            for i, (x, y) in enumerate(tubes):
                k.pipe('steel', 0.0445, 0.0385, 0.55, 0.725, 'z', x, y, 0, 18)
                k.lathe('dark', [(0.039, 0.56), (0.039, 0.57)], 14, 'z', x, y)
                k.lathe('olive2', [(0.033, 0.565), (0.033, 0.6), (0.03, 0.635)], 16, 'z', x, y)
                k.lathe('yellow' if i % 3 else 'red', [(0.03, 0.635), (0.022, 0.675), (0.009, 0.705), (0.002, 0.71)], 16, 'z', x, y)
                # nozzles at the back
                k.lathe('dark', [(0.038, -0.76), (0.038, -0.815), (0.03, -0.815), (0.02, -0.775)], 14, 'z', x, y, caps=False)
            k.cable('rubber', 0.011, [(-s * 0.1, 0.2, -0.79), (-s * 0.17, 0.17, -0.88), (-s * 0.28, 0.06, -0.7), (-s * 0.3, 0.02, -0.12)])
    return k, piv, (0.47, BORE + 0.05, 0.74)


def rocket_round(k, x, y, z, yaw, s):
    k.lathe('olive2', [(0.034, -0.42), (0.034, 0.34)], 14, 'z', x, y + 0.035, z)
    k.lathe('yellow', [(0.034, 0.34), (0.03, 0.42), (0.012, 0.51), (0.003, 0.53)], 14, 'z', x, y + 0.035, z)
    k.lathe('dark', [(0.034, -0.42), (0.026, -0.45), (0.03, -0.5)], 14, 'z', x, y + 0.035, z)


TURRETS = {'sentry': sentry, 'cannon': cannon, 'rocket': rocket}
