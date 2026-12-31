"""The people of Mission 0 who are not army: Thana, Sgt. Sak and the traffic police, after the story portraits.
All stand in a T-pose on unrotated Mixamo-named bones like Dao. The men have the squad soldier's proportions, the
policewoman has Dao's. The right hand is closed round a pistol grip (GRIP in psxHumanRig.ts holds the gun there)."""
import dao as D
import soldier as M
from anatomy import *

_side = lambda s, n: [
    (n + 'Shoulder', 'Spine2', (s * .046, 1.446, -.033)), (n + 'Arm', n + 'Shoulder', (s * .152, 1.441, -.055)),
    (n + 'ForeArm', n + 'Arm', (s * .430, 1.441, -.055)), (n + 'Hand', n + 'ForeArm', (s * .713, 1.441, -.055))]
_leg = lambda s, n: [
    (n + 'UpLeg', 'Hips', (s * .082, .975, 0)), (n + 'Leg', n + 'UpLeg', (s * .082, .532, .003)),
    (n + 'Foot', n + 'Leg', (s * .082, .087, -.027)), (n + 'ToeBase', n + 'Foot', (s * .082, .012, .080))]
BONES = [('Hips', None, (0, 1.043, .016)), ('Spine', 'Hips', (0, 1.145, .017)), ('Spine1', 'Spine', (0, 1.244, .002)), ('Spine2', 'Spine1', (0, 1.336, -.012)),
         ('Neck', 'Spine2', (0, 1.503, -.032)), ('Head', 'Neck', (0, 1.599, -.015)), *_side(1, 'Left'), *_side(-1, 'Right'), *_leg(1, 'Left'), *_leg(-1, 'Right')]
HEAD = M.HEAD
flat = lambda h, a: (lambda c: (np.full(len(c.p), h, F) * (.6 + .4 * c.a), np.full(len(c.p), a, F) * (.5 + .5 * c.a)))
one = lambda p: np.ones(len(p), F)


# ------------------------------------------------------------------------------------------------ hands and arms
def fist(w, k=1.0):
    """the right hand round a pistol grip, forefinger straight along the frame"""
    P = lambda x, y, z: V(w[0] - x * k, w[1] + y * k, w[2] + z * k)
    f = {n: [P(.088 - a, -.003, z), P(.116 - a, -.014, z), P(.112 - a, -.043, z - .002), P(.078, -.053, z - .003)] for n, z, a in (('Middle', .004, 0), ('Ring', -.015, .002), ('Pinky', -.032, .008))}
    f['Index'] = [P(.088, -.003, .024), P(.124, -.006, .033), P(.150, -.007, .040), P(.172, -.009, .043)]
    f['Thumb'] = [P(.022, -.014, .028), P(.055, -.045, .036), P(.085, -.051, .038), P(.108, -.050, .040)]
    return f


def relaxed(w, k):
    o = V(.600, 1.338, -.045)
    return {n: [V(*w) + (q - o) * k for q in pts] for n, pts in D.fingers(1).items()}


def skin_tone(c):
    return (.84 + .10 * c.k + .04 * (fbm(c.p, 30, 2) - .5)) * (.6 + .4 * c.a), (.40 + .06 * c.k) * (.5 + .5 * c.a)


def hands(pos, k=1.0, bare=None):
    """bare: x where the bare arm starts (short sleeves), else only the wrists show"""
    x, y, z = pos['LeftHand']
    e = pos['LeftForeArm'][0]
    arm = [L((x - .09, y, z), (x + .012, y, z), .031 * k, .027 * k, .012)]
    if bare:
        arm += [L((bare, y, z), (e, y, z), .048 * k, .046 * k, .02), L((e, y, z), (x, y, z), .045 * k, .028 * k, .02), B((e + .085, y - .002, z), (.095, .043 * k, .041 * k), .03), B((e, y, z - .022 * k), (.030, .030 * k, .026 * k), .02)]
    return Layer('hands', hand(pos['LeftHand'], relaxed(pos['LeftHand'], 1.16 * k), .0102 * k, .0165 * k) + hand(pos['RightHand'], fist(pos['RightHand'], k), .0102 * k, .0165 * k) + both(*arm), skin_tone)


# ------------------------------------------------------------------------------------------------ hair
def man_hair_disp(p):
    x, y, z = p.T
    q = np.stack([x * 90, y * 26, z * 12], 1) * .05
    w = np.sin(x * 150 + 5 * noise(p * V(1, .4, .4), 22)) * step(1.76, 1.80, y)   # combed-back locks
    return .013 * (fbm(q + 6, 15, 3) - .5) + .0022 * w


def man_hair(o, line, side, grey=0.0, volume=(), strands=()):
    """line: hairline height at the forehead, side: how far down the hair reaches above the ears (head units)"""
    P = lambda x, y, z: (o[0] + x, o[1] + y, o[2] + z)
    face = Prim(lambda p: np.maximum(o[2] + .038 - p[..., 2], p[..., 1] - o[1] - line + 7 * np.minimum(p[..., 0] ** 2, .006)), P(-.12, -.05, .03), P(.12, .24, .16), '', .004)
    low = Prim(lambda p: p[..., 1] - o[1] - side + .9 * np.maximum(0, -.02 - (p[..., 2] - o[2])), P(-.12, -.10, -.16), P(.12, side + .01, .16), '', .004)

    def shade(c):
        H, A = D.hair_shade(c)
        y = c.p[:, 1] - o[1]
        g = grey * step(.175, .135, y) * step(.035, .055, np.abs(c.p[:, 0] - o[0]))
        return H, A + .20 * g * (.6 + .8 * noise(c.p * V(1, .25, .6), 260))
    return Layer('hair', [B(P(0, .146, -.003), (.0785, .0870, .1010), .01), *volume], shade, cut=[face, low], extra=list(strands), disp=man_hair_disp, bones='Head')


def string(a, b, w):
    """a cord drawn in the front view from a to b, for a band over the chest"""
    d = V(*b) - V(*a)
    return X(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .13), (w, float(np.linalg.norm(d)) / 2, .10), .001, .001, rot(0, 0, float(np.degrees(np.arctan2(-d[0], d[1])))))


# ------------------------------------------------------------------------------------------------ Thana
def collar_ring(top, low, r, flare, z, gap, t=.0055):
    """a folded collar: a ring round the neck that widens downwards, open in front"""
    return Prim(lambda p: np.maximum(smax(np.abs(np.hypot(p[..., 0], (p[..., 2] - z) * 1.05) - r - flare * np.clip((top - p[..., 1]) / (top - low), 0, 1)) - t, np.maximum(p[..., 1] - top, low - p[..., 1]), .004),
                                     gap(p) - np.abs(p[..., 0]) - 9 * np.maximum(0, z + .03 - p[..., 2])) * .85, (-r - flare - .03, low - .02, z - r - flare - .03), (r + flare + .03, top + .02, z + r + flare + .03), '', .004)


def coat_skirt():
    def fn(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        t = np.clip((1.09 - y) / .57, 0, 1)
        u = t ** .8
        a = np.arctan2(x, z)
        w = 1 + t * (.028 * np.cos(a * 7 + 2) + .016 * np.cos(a * 11 + 4 * t))
        rx, rz = (.156 + .100 * u) * w, (.119 + .106 * u) * w
        d = np.abs(np.hypot(x / rx, z / rz) - 1) * np.minimum(rx, rz) - .0065
        d = smax(d, np.maximum(y - 1.09, .515 + .010 * np.cos(a * 5) - y), .004)
        d = np.maximum(d, np.where(z > 0, .045 + .050 * t - np.abs(x), -1.0))
        return np.maximum(d, np.where((z < 0) & (y < .86), .004 + .02 * (.86 - y) - np.abs(x), -1.0)) * .85   # vent
    return Prim(fn, (-.31, .48, -.28), (.31, 1.10, .28), '', .03)


def coat_w(p):
    from figure import segment_weights
    names = [n for n, _, _ in BONES]
    W = segment_weights(segments({n: V(*h) for n, _, h in BONES}), names, 34)(p)
    W = W / W.sum(1, keepdims=True)
    x, y, z = p.T
    k = step(1.12, 1.03, y)
    front = step(-.06, .03, z)
    s = step(-.14, .14, x) * (1 - front) + front * (x > 0)
    leg = .97 * step(1.03, .80, y) * front + .78 * step(1.07, .60, y) * (1 - front)
    up = step(1.05, 1.13, y)
    out = {n: W[:, i] * (1 - k) for i, n in enumerate(names)}
    for b, w in dict(Hips=(1 - leg) * (1 - up), LeftUpLeg=leg * s, RightUpLeg=leg * (1 - s), Spine=up).items():
        out[b] = out[b] + w * k
    return out


def torso_man():
    return [B((0, 1.345, -.004), (.156, .165, .104), .04), B((0, 1.16, .004), (.142, .15, .100), .05), B((0, 1.0, .0), (.152, .10, .108), .04),
            *both(L((.02, 1.495, -.035), (.150, 1.452, -.050), .044, .054, .035), B((.180, 1.434, -.052), (.074, .066, .068), .03), B((.072, 1.385, .058), (.070, .056, .042), .03))]


def legs_man():
    return both(L((.090, .945, -.002), (.086, .55, .008), .092, .066, .02), L((.086, .55, .004), (.083, .20, -.030), .064, .052, .03), B((.086, .385, -.036), (.055, .125, .050), .03),
                B((.070, .960, -.048), (.082, .085, .072), .03), B((.083, .205, -.028), (.058, .036, .058), .02))


def trousers_man(shade, low=-.2):
    return Layer('trousers', [B((0, .985, .0), (.154, .085, .110), .03), *legs_man()], shade, cut=[region((-.007, -.1, -.3), (.007, .855, .3), .002), region((-.4, -.3, -.4), (.4, low, .4), .002)], disp=lambda p: .8 * M.trouser_disp(p))


def thana(pos):
    sk, sockets, eyes = head(HEAD)
    neck = L((0, 1.46, -.034), (0, 1.635, -.008), .064, .060, .02)
    base = face_shade(HEAD, hot=.85, hair=M.hair_line, stubble=1.0)

    def face(c):
        H, A = base(c)
        q = c.p - V(*HEAD)
        scar = np.exp(-((q[:, 0] - .036 - .25 * (q[:, 1] - .13)) / .0014) ** 2) * step(.024, .016, np.abs(q[:, 1] - .130)) * step(.05, .08, q[:, 2])
        return H - .12 * scar, A + .22 * scar
    skin = Layer('skin', [*sk, neck, *both(L((.01, 1.545, -.050), (.085, 1.480, -.050), .040, .036, .03)), B((0, 1.575, .038), (.014, .016, .012)), B((0, 1.47, .02), (.080, .045, .062), .03)], face, cut=sockets, extra=eyes, k=.002, bones=lambda p: M.head_w(p))
    P = lambda x, y, z: (HEAD[0] + x, HEAD[1] + y, HEAD[2] + z)
    hair = man_hair(HEAD, .186, .118, 1.0, volume=[B(P(.006, .206, .034), (.068, .040, .070), .02), B(P(0, .186, -.050), (.072, .056, .060), .02), B(P(-.022, .222, .058), (.036, .024, .040), .02)],
                    strands=[L(P(.012, .212, .088), P(.026, .186, .107), .0070, .0050, .008), L(P(.026, .186, .107), P(.036, .150, .104), .0050, .0020, .003), L(P(-.030, .215, .092), P(-.052, .182, .092), .0085, .0055, .010), L(P(-.052, .182, .092), P(-.063, .150, .078), .0055, .0022, .004), L(P(.040, .212, .084), P(.062, .178, .080), .0080, .0050, .010), L(P(.062, .178, .080), P(.070, .150, .066), .0050, .0020, .004)])

    tee = Layer('tee', torso_man(), cloth(.66, .06), cut=[Prim(lambda p: np.linalg.norm((p - V(0, 1.545, .012)) / V(1, 1, 1), axis=-1) - .088, (-.1, 1.44, -.09), (.1, 1.64, .12), '', .002)], disp=lambda p: folds(p, (.15, .96, .1), .08, .0042, 9))
    trousers = trousers_man(cloth(.60, .07, body=lambda p: .06 * np.exp(-((p[:, 1] - .56) / .06) ** 2)))
    boots = Layer('boots', both(L((.083, .205, -.030), (.083, .095, -.030), .052, .050, .02), L((.083, .058, -.055), (.084, .050, .085), .046, .039, .03), B((.085, .046, .118), (.047, .040, .054), .02), sole((.083, -.052), (.0855, .118), .044, .050, .026)),
                  gear(.40, .05, mark=lambda c, H, A: M.laces(c, H, A)), cut=[X((0, -.05, 0), (1, .05, 1), .001)], bones=lambda p: M.foot_w(p))
    belt = Layer('belt', [region((-.3, 1.000, -.3), (.3, 1.036, .3), .004)], gear(.36, .04), band=('trousers', -.01, .010), bones='Hips', extra=[X((0, 1.018, .120), (.022, .016, .005), .003)])

    sleeves = both(L((.150, 1.447, -.052), (.43, 1.441, -.055), .070, .060, .03), L((.43, 1.441, -.055), (.660, 1.441, -.055), .060, .052, .02), B((.170, 1.432, -.053), (.070, .070, .072), .03), T((.622, 1.441, -.055), (.668, 1.441, -.055), .058, .006, rnd=.006))
    front = Prim(lambda p: np.maximum(np.abs(p[..., 0]) - (.042 + .13 * np.clip(p[..., 1] - 1.18, 0, .3)), -p[..., 2] + .005) * .95, (-.14, .4, 0), (.14, 1.6, .28), '', 0)
    neck_hole = L((0, 1.47, .02), (0, 1.75, .0), .062, .10, .001)
    ends = both(T((.650, 1.441, -.055), (.71, 1.441, -.055), .044, .001))
    dark = cloth(.47, .10, weave=.03)

    def coat_shade(c):
        H, A = dark(c)
        x, y, z = np.abs(c.p[:, 0]), c.p[:, 1], c.p[:, 2]
        seam = np.exp(-((x - .176 - .1 * np.maximum(0, 1.42 - y)) / .0028) ** 2) * (y > 1.36) + np.exp(-((y - .535) / .0025) ** 2) * (x < .35) + np.exp(-((y - 1.085) / .003) ** 2) * (x < .3)
        flap = step(.004, .0025, np.abs(np.maximum(np.abs(x - .165) - .060, np.abs(y - .925 - .10 * (x - .165)) - .028))) * (z > 0) * (y < 1)
        chest = step(.004, .0025, np.abs(np.maximum(np.abs(x - .110) - .042, np.abs(y - 1.330) - .018))) * (z > .02)
        strap = np.exp(-(((np.abs(x - .610)) - .014) / .0025) ** 2) * (x > .5)
        k = np.clip(seam + flap + chest + strap, 0, 1)
        return H - .13 * k, A * (1 - .5 * k)
    coat = Layer('coat', [region((-.3, 1.06, -.3), (.3, 1.52, .3), .01)], coat_shade, band=('tee', -.02, .0165), extra=sleeves + [coat_skirt()], k=.024, cut=[front, neck_hole, *ends],
                 disp=lambda p: folds(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1), (.9, .4, .1), .085, .0062, 7) * step(.17, .26, np.abs(p[:, 0])) * step(1.28, 1.34, p[:, 1]) + folds(p, (.9, .2, .3), .11, .0030, 1) * step(1.28, 1.18, p[:, 1]), bones=coat_w)
    lap = slab(((.040, 1.190), (.052, 1.215), (.080, 1.415), (.138, 1.440), (.126, 1.398), (.160, 1.376), (.084, 1.225)), .0)
    lapel = Layer('lapel', [lap], cloth(.51, .13), band=('coat', -.01, .0085), extra=[collar_ring(1.584, 1.498, .088, .034, -.030, lambda p: .074 + .25 * np.clip(1.582 - p[..., 1], 0, .1), .0075)], bones=lambda p: {'Spine2': one(p)})
    ep = Layer('ep', both(region((.090, 1.44, -.078), (.186, 1.60, -.030), .006)), cloth(.43, .08), band=('coat', -.01, .0075), extra=both(B((.108, 1.533, -.054), (.008, .007, .008), .001)), bones=lambda p: D_soft(p))
    buttons = Layer('buttons', both(*[B((.066 + .012 * i, y, z), (.011, .011, .008), .001) for i, (y, z) in enumerate(((1.190, .120), (1.085, .132), (.985, .152)))]), flat(.34, .05), bones=coat_w)

    cup = lambda r, a, b: T((.066 + .020 * a, 1.505 - .006 * a, .040 + .022 * a), (.066 + .020 * b, 1.505 - .006 * b, .040 + .022 * b), r, .004, rnd=.006)
    phones = Layer('phones', [*both(cup(.031, .3, 1.05), cup(.027, -.15, .3), *path('', [(.090, 1.530, .046), (.094, 1.548, -.020), (.072, 1.556, -.090), (0, 1.560, -.118)], .0072, .006)), L((-.085, 1.482, .062), (-.040, 1.455, .105), .0035, .0035, .002), B((-.038, 1.454, .107), (.009, .007, .007), .001)],
                   gear(.33, .035, mark=lambda c, H, A: (H, A)), bones=lambda p: {'Spine2': one(p)})
    cord = Layer('cord', both(string((.050, 1.500), (.004, 1.392), .0022)), flat(.40, .55), band=('tee', -.02, .0045), extra=[T((0, 1.380, .107), (0, 1.380, .1125), .0110, .001, hole=.0065)], bones=lambda p: {'Spine2': one(p)})
    return [('body', [skin, hair, hands(pos), tee, trousers, boots, belt, coat, lapel, ep, buttons, phones, cord], 30000)]


def D_soft(p):
    s = p[:, 0] > 0
    t = step(.10, .17, np.abs(p[:, 0]))
    return dict(Spine2=1 - t, LeftShoulder=t * s, RightShoulder=t * ~s)


# ------------------------------------------------------------------------------------------------ the police
KHAKI, VEST = .62, .50


def vest_shade(y1, y2, xs, w):
    base = gear(VEST, .33)

    def f(c):
        H, A = base(c)
        x, y = np.abs(c.p[:, 0]), c.p[:, 1]
        edge = lambda d: step(w + .0015, w - .0005, d)
        tape = np.clip(edge(np.abs(y - y1)) + edge(np.abs(y - y2)) + edge(np.abs(x - xs)) * (y > y2), 0, 1)
        bead = .5 + .5 * np.sin(c.p[:, 0] * 1100) * np.sin(c.p[:, 1] * 1100)
        zipper = step(.005, .003, x) * (c.n[:, 2] > .3)
        H = H * (1 - tape) + (.27 + .05 * c.k + .02 * bead) * tape - .12 * zipper * (1 - tape)
        return H, A * (1 - tape) + (.74 + .08 * bead) * (.6 + .4 * c.a) * tape - .12 * zipper * (1 - tape)
    return f


def police_trousers(c0):
    def f(c):
        H, A = c0(c)
        s = step(.013, .011, np.abs(c.p[:, 2] + .008)) * step(.5, .7, np.abs(c.n[:, 0])) * (np.abs(c.p[:, 0]) > .09)
        return H - .10 * s, A * (1 - .7 * s)
    return f


def cap(o, s=1.0):
    P = lambda x, y, z: (o[0] + x * s, o[1] + y * s, o[2] + z * s)
    ax = lambda p: tuple((p[..., i] - o[i]) / s for i in range(3))

    def band(p):
        x, y, z = ax(p)
        return np.maximum((np.hypot(x / .0845, (z + .001) / .1060) - 1) * .0845, np.abs(y - .182 - .06 * z) - .017) * s

    def visor(p):
        x, y, z = ax(p)
        t = z - .085
        return np.maximum.reduce([np.abs(y - .174 + .42 * np.maximum(t, -.02) + 4.5 * x * x) - .0042, (np.hypot(x / .080, (z - .062) / .092) - 1) * .080, .062 - z]) * s * .8
    crown = [B(P(0, .214, .000), (.118 * s, .024 * s, .130 * s), .012, rot(-7, 0, 0)), B(P(0, .226, .072), (.078 * s, .024 * s, .050 * s), .03)]
    box_ = (P(-.12, .10, -.13), P(.12, .22, .17))
    return [Layer('crown', crown, cloth(.45, .50, edge=.3), bones='Head', disp=lambda p: folds(p, (0, .3, 1), .07, .0010, 2)),
            Layer('capband', [Prim(band, *box_, '', .002)], gear(.38, .07), bones='Head'),
            Layer('visor', [Prim(visor, *box_, '', .002)], gear(.31, .03), bones='Head'),
            Layer('badge', [B(P(0, .205, .1235), (.013 * s, .016 * s, .006 * s), .002), *both(B(P(.072, .174, .056), (.006 * s,) * 3, .001))], flat(.28, .75), bones='Head')]


def kit_man(sak=False):
    """duty belt: radio, torch, handcuffs, spare magazines, open holster"""
    belt = Layer('belt', [region((-.3, .990, -.3), (.3, 1.038, .3), .005)], gear(.38, .05), band=('trousers', -.01, .0135), bones='Hips')
    items = [X((0, 1.014, .126), (.024, .020, .006), .004), X((.176, 1.020, -.030), (.019, .062, .031), .008), T((.176, 1.08, -.040), (.182, 1.215, -.052), .0055), T((.150, .930, -.090), (.150, 1.055, -.090), .017),
             X((-.050, 1.012, -.140), (.032, .032, .016), .008), X((.045, 1.012, -.140), (.032, .032, .016), .008), *[X((x, 1.005, .128 - .25 * abs(x - .06)), (.015, .036, .013), .004) for x in (.078, .114)]]
    hol = [X((-.182, .985, -.004), (.012, .040, .026), .006), X((-.190, .915, .004), (.017, .062, .034), .010, .004, rot(6, 0, 4))]
    return [belt, Layer('kit', items + hol, gear(.33, .04), bones='Hips')]


def boots_man():
    return Layer('boots', both(L((.0845, .345, -.024), (.083, .220, -.032), .066, .056, .02), L((.083, .220, -.032), (.083, .095, -.030), .056, .050, .02), L((.083, .058, -.055), (.084, .050, .085), .046, .039, .03), B((.085, .046, .118), (.046, .040, .054), .02),
                               sole((.083, -.052), (.0855, .118), .044, .049, .026)), gear(.40, .035), cut=[X((0, -.05, 0), (1, .05, 1), .001), region((-.3, .350, -.3), (.3, .6, .3), .003)], bones=lambda p: M.foot_w(p), disp=lambda p: folds(p, (.1, 1, 0), .05, .0012, 4) * step(.30, .20, p[:, 1]))


def policeman(pos, sak=False):
    wide = 1.05 if sak else 1.0
    sk, sockets, eyes = head(HEAD)
    neck = L((0, 1.46, -.034), (0, 1.635, -.008), .066 * wide, .062 * wide, .02)
    skin = Layer('skin', [*sk, neck, *both(L((.01, 1.545, -.050), (.085, 1.480, -.050), .040, .036, .03)), B((0, 1.575, .038), (.014, .016, .012)), B((0, 1.475, .015), (.075, .040, .060), .03), *(both(B((.046, 1.642, .036), (.022, .026, .032), .02)) if sak else [])],
                 face_shade(HEAD, hot=.85, hair=M.hair_line, stubble=.7 if sak else .3), cut=sockets, extra=eyes, k=.002, bones=lambda p: M.head_w(p))
    P = lambda x, y, z: (HEAD[0] + x, HEAD[1] + y, HEAD[2] + z)
    hair = man_hair(HEAD, .188, .148, .9 if sak else 0, volume=[B(P(0, .200, .030), (.060, .030, .062), .02)] if sak else [])
    head_bits = [skin, hair]
    if sak:
        tache = Layer('tache', both(L(P(.001, .0645, .1165), P(.018, .0615, .1090), .0062, .0058, .003), L(P(.018, .0615, .1090), P(.030, .0510, .0975), .0055, .0025, .003)), lambda c: ((.55 + .2 * (noise(c.p * V(1, .3, 1), 500) - .5)) * (.7 + .3 * c.a), .035 + .03 * noise(c.p * V(1, .3, 1), 500)), bones='Head')
        R = rot(-42, 0, 0)
        lens = Layer('lens', both(B(P(.034, .2215, .0850), (.0300, .0235, .0050), .001, R)), lambda c: (.24 + .10 * step(.2, .9, c.n[:, 1]), .02 + .10 * step(.75, .95, c.n[:, 1])), bones='Head')
        frame = Layer('frame', [*both(Prim(lambda p, c=V(*P(.034, .2215, .0850)): (lambda q: np.hypot((np.hypot(q[..., 0] / .0305, q[..., 1] / .0240) - 1) * .026, q[..., 2]) - .0024)((p - c) @ R), P(-.005, .18, .05), P(.075, .26, .13), '', .001)),
                                L(P(-.008, .2300, .0795), P(.008, .2300, .0795), .0024, .0024, .001), *both(L(P(.064, .2210, .0835), P(.083, .1750, .0100), .0022, .0022, .001))], flat(.36, .30), bones='Head')
        head_bits += [tache, lens, frame]

    chest = torso_man()
    if sak:
        chest += [B((0, 1.330, .006), (.168, .165, .116), .04), B((0, 1.130, .022), (.150, .120, .112), .05)]
    sleeves = both(L((.17, 1.438, -.054), (.388, 1.441, -.055), .066 * wide, .060 * wide, .03), T((.372, 1.441, -.055), (.398, 1.441, -.055), .0620 * wide, .004))
    ends = both(T((.392, 1.441, -.055), (.44, 1.441, -.055), .0530 * wide, .001))
    kh = cloth(KHAKI, .20)

    def shirt_shade(c):
        H, A = kh(c)
        x, y = np.abs(c.p[:, 0]), c.p[:, 1]
        placket = np.exp(-((x - .016) / .002) ** 2) * (c.n[:, 2] > .4)
        hem = np.exp(-((x - .374) / .002) ** 2)
        patch = step(.030, .028, np.abs(x - .262)) * step(.032, .030, np.abs(c.p[:, 2] + .055)) * (c.n[:, 1] > .45)
        H, A = H - .10 * np.clip(placket + hem, 0, 1), A * (1 - .4 * np.clip(placket + hem, 0, 1))
        return H - .13 * patch, np.where(patch > .5, .07 + .5 * (np.hypot(x - .262, c.p[:, 2] + .055) < .014), A)
    shirt = Layer('shirt', chest + sleeves, shirt_shade, cut=[L((0, 1.505, .030), (0, 1.62, .04), .050, .060, .001), *ends], disp=lambda p: .55 * M.shirt_disp(p),
                  extra=[collar_ring(1.542, 1.490, .070 * wide, .030, -.026, lambda p: .010 + .75 * np.clip(1.542 - p[..., 1], 0, .1), .0075)], k=.003)
    vneck = Prim(lambda p: np.maximum(np.abs(p[..., 0]) - .10 * step(1.33, 1.49, p[..., 1]) - .003, -p[..., 2]) * .8, (-.14, 1.32, 0), (.14, 1.6, .25), '', 0)
    vest = Layer('vest', [region((-.182, 1.045, -.3), (.182, 1.56, .3), .006)], vest_shade(1.105, 1.225, .108, .025), band=('shirt', -.01, .017), cut=[vneck, L((0, 1.50, -.02), (0, 1.75, -.02), .084, .10, .001), *both(L((.236, 1.420, -.054), (.40, 1.420, -.054), .092, .11, .001))],
                 disp=lambda p: folds(p, (.2, .95, .1), .09, .0036, 21), bones=lambda p: yoke_w(p, M.vest_w(p), 1.40, .085))
    trousers = trousers_man(police_trousers(cloth(KHAKI - .02, .17, body=lambda p: .05 * np.exp(-((p[:, 1] - .56) / .06) ** 2))), .325)
    cords = []
    if sak:
        cords = [Layer('cords', both(string((.052, 1.510), (.010, 1.395), .0022), string((.030, 1.510), (.004, 1.430), .0018)), flat(.38, .60), band=('shirt', -.02, .0045), bones=lambda p: {'Spine2': one(p)}),
                 Layer('whistle', [X((.006, 1.386, .134), (.007, .012, .013), .004), T((.006, 1.378, .132), (.006, 1.378, .1325), .012), T((0, 1.428, .124), (0, 1.402, .131), .0060)], flat(.34, .60), bones=lambda p: {'Spine2': one(p)})]
    mic = Layer('mic', [X((.112, 1.440, .108), (.018, .025, .011), .005, .003, rot(-18, 0, 0)), *path('', [(.112, 1.415, .112), (.150, 1.300, .112), (.178, 1.150, .060), (.178, 1.070, -.010)], .0042)], gear(.31, .03), bones=lambda p: M.vest_w(p))
    body = [*head_bits, hands(pos, 1.03 if sak else 1.0, bare=.36), shirt, trousers, boots_man(), *kit_man(), vest, *cords, mic]
    return [('body', body, 28000)] + ([] if sak else [('cap', cap(HEAD, 1.02), 4000)])


def sak(pos):
    return policeman(pos, True)


def policewoman(pos):
    O, S = D.HEAD, D.S
    sk, sockets, eyes = head(O, S, 1.0)
    o = lambda x, y, z: (O[0] + x * S, O[1] + y * S, O[2] + z * S)
    face = Layer('face', [*sk, L((0, 1.36, -.028), (0, 1.490, -.008), .046, .042, .02), B((0, 1.360, -.002), (.060, .035, .050), .03)], face_shade(O, S, hot=.88, lips=.8), cut=sockets, extra=eyes, k=.002, bones=lambda p: D.head_w(p))
    fringe = Prim(lambda p: np.maximum((O[2] + .040 * S) - p[..., 2] - .25 * np.maximum(0, p[..., 1] - O[1] - .150 * S), p[..., 1] - (O[1] + (.180 - 9 * np.minimum(p[..., 0] ** 2, .02)) * S)), o(-.12, -.06, .02), o(.12, .24, .16), '', 0)
    hair = Layer('hair', [B(o(0, .142, -.002), tuple(S * q for q in (.0860, .0920, .1085)), .01)], D.hair_shade, cut=[fringe, *both(B(o(.082, .088, .016), (.015, .034, .024))), region(o(-.12, -.10, -.045), o(.12, .062, .15), .012)],
                 disp=D.hair_disp, bones='Head', extra=[B(o(0, .066, -.118), (.036, .034, .028), .008), B(o(0, .066, -.100), (.026, .026, .022), .01)])

    torso = [B((0, 1.255, -.004), (.133, .135, .092), .04), *both(B((.056, 1.248, .050), (.054, .054, .046), .03), L((.02, 1.375, -.030), (.120, 1.345, -.040), .034, .046, .03), L((.125, 1.337, -.043), (.318, 1.338, -.045), .053, .049, .03), T((.302, 1.338, -.045), (.326, 1.338, -.045), .0505, .003)),
             B((0, 1.10, .0), (.114, .12, .082), .05), B((0, .945, -.004), (.140, .095, .098), .05)]
    kh = cloth(KHAKI, .20)

    def shade(c):
        H, A = kh(c)
        k = np.clip(np.exp(-((np.abs(c.p[:, 0]) - .014) / .002) ** 2) * (c.n[:, 2] > .4) + np.exp(-((np.abs(c.p[:, 0]) - .304) / .002) ** 2), 0, 1)
        return H - .10 * k, A * (1 - .4 * k)
    shirt = Layer('shirt', torso, shade, cut=[L((0, 1.395, .024), (0, 1.52, .03), .038, .050, .001), *both(T((.320, 1.338, -.045), (.37, 1.338, -.045), .043, .001))], disp=lambda p: folds(p, (.3, .9, .1), .07, .0040, 3), k=.003,
                  extra=[collar_ring(1.418, 1.372, .053, .026, -.024, lambda p: .008 + .75 * np.clip(1.418 - p[..., 1], 0, .1), .0065)])
    vneck = Prim(lambda p: np.maximum(np.abs(p[..., 0]) - .078 * step(1.22, 1.37, p[..., 1]) - .003, -p[..., 2]) * .8, (-.14, 1.21, 0), (.14, 1.5, .25), '', 0)
    vest = Layer('vest', [region((-.148, .985, -.3), (.148, 1.46, .3), .006)], vest_shade(1.035, 1.145, .086, .022), band=('shirt', -.01, .015), cut=[vneck, L((0, 1.385, -.02), (0, 1.62, -.02), .064, .09, .001), *both(L((.194, 1.318, -.044), (.36, 1.318, -.044), .078, .10, .001))],
                 disp=lambda p: folds(p, (.2, .95, .1), .08, .0030, 21), bones=lambda p: yoke_w(p, vest_w(p), 1.30, .070))
    trousers = Layer('trousers', [B((0, .915, -.002), (.138, .070, .094), .03), *both(L((.078, .87, -.002), (.079, .50, .006), .080, .056, .02), L((.079, .50, .004), (.080, .105, -.020), .055, .041, .03), B((.079, .36, -.028), (.047, .10, .044), .03), B((.062, .895, -.040), (.070, .070, .062), .03))],
                     police_trousers(cloth(KHAKI - .02, .17)), cut=[region((-.006, -.1, -.3), (.006, .80, .3), .002), region((-.4, -.3, -.4), (.4, .305, .4), .002)], disp=lambda p: folds(p, (.15, .95, .2), .075, .0022 + .0036 * np.exp(-((p[:, 1] - .47) / .08) ** 2), 2))
    boots = Layer('boots', both(L((.080, .325, -.024), (.080, .200, -.026), .055, .046, .02), L((.080, .200, -.026), (.080, .075, -.024), .046, .039, .02), L((.080, .046, -.040), (.081, .036, .090), .036, .030, .03), B((.081, .033, .100), (.037, .030, .045), .02), sole((.080, -.048), (.081, .108), .032, .037, .020)),
                  gear(.40, .035), cut=[X((0, -.05, 0), (1, .05, 1), .001), region((-.3, .330, -.3), (.3, .6, .3), .003)], bones=lambda p: D.shoe_w(p), disp=lambda p: folds(p, (.1, 1, 0), .05, .0011, 4) * step(.28, .18, p[:, 1]))
    belt = Layer('belt', [region((-.3, .915, -.3), (.3, .958, .3), .005)], gear(.38, .05), band=('trousers', -.01, .0120), bones='Hips')
    kit = Layer('kit', [X((0, .937, .102), (.021, .018, .006), .004), X((.152, .945, -.030), (.017, .056, .028), .008), T((.152, 1.00, -.038), (.156, 1.120, -.048), .0050), X((-.046, .936, -.112), (.029, .029, .015), .008), X((.042, .936, -.112), (.029, .029, .015), .008), X((.075, .932, .092), (.014, .032, .012), .004),
                        X((-.158, .915, -.002), (.011, .036, .024), .006), X((-.165, .850, .004), (.016, .056, .031), .010, .004, rot(6, 0, 4))], gear(.33, .04), bones='Hips')
    mic = Layer('mic', [X((.086, 1.318, .088), (.016, .023, .010), .005, .003, rot(-14, 0, 0)), *path('', [(.088, 1.295, .094), (.122, 1.19, .080), (.146, 1.06, .040), (.152, .99, -.015)], .0038)], gear(.31, .03), bones=lambda p: vest_w(p))
    return [('body', [face, hair, hands(pos, .86, bare=.30), shirt, trousers, boots, belt, kit, vest, mic], 28000), ('cap', cap(O, S * 1.05), 4000)]


def yoke_w(p, w, y, x):
    """the vest's shoulders lift and drop with the shoulder and a little with the arm"""
    a = np.abs(p[:, 0])
    k = step(y - .06, y + .02, p[:, 1]) * step(x, x + .08, a)
    out = {b: q * (1 - k) for b, q in w.items()}
    for n, m in (('Left', p[:, 0] > 0), ('Right', p[:, 0] <= 0)):
        out[n + 'Shoulder'], out[n + 'Arm'] = .6 * k * m, .4 * k * m
    return out


def vest_w(p):
    t = step(1.09, 1.23, p[:, 1])
    return dict(Spine2=.25 + .75 * t, Spine1=.75 * (1 - t))


def segments(pos):
    """Dao's rig segments work for any bone set without fingers; the men's trunk is higher and wider"""
    s = D.segments(pos)
    s.update(Hips=[((-.05, 1.0, 0), (.05, 1.0, 0), .11)], Spine=[((0, 1.12, .0), (0, 1.17, .0), .115)], Spine1=[((0, 1.22, 0), (0, 1.27, 0), .12)],
             Spine2=[((-.05, 1.38, -.01), (.05, 1.38, -.01), .115)], Neck=[((0, 1.51, -.03), (0, 1.56, -.02), .062)], Head=[((0, 1.68, 0), (0, 1.74, 0), .08)])
    return s


# file name -> (sculpt, bones, segments, grid)
_man = ((-.95, -.02, -.32), (.95, 1.90, .32))
CAST = {'thana': (thana, BONES, segments, _man), 'sak': (sak, BONES, segments, _man), 'cop_m': (policeman, BONES, segments, _man),
        'cop_f': (policewoman, D.BONES, D.segments, ((-.85, -.02, -.34), (.85, 1.78, .32))), 'dao': (D.dao, D.BONES, D.segments, ((-.85, -.02, -.34), (.85, 1.78, .32)))}
