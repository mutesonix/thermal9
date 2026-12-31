"""Dao, Thana's wife, after the character sheet: low ponytail with a star clip, pale long coat worn open over a dark
Thai shirt with knotted buttons, dark trousers, hospital wristband. T-pose on unrotated Mixamo-named bones, 1.68 m."""
from anatomy import *

_side = lambda s, n: [
    (n + 'Shoulder', 'Spine2', (s * .038, 1.345, -.028)), (n + 'Arm', n + 'Shoulder', (s * .128, 1.338, -.045)),
    (n + 'ForeArm', n + 'Arm', (s * .372, 1.338, -.045)), (n + 'Hand', n + 'ForeArm', (s * .600, 1.338, -.045))]
_leg = lambda s, n: [
    (n + 'UpLeg', 'Hips', (s * .080, .900, 0)), (n + 'Leg', n + 'UpLeg', (s * .080, .495, .004)),
    (n + 'Foot', n + 'Leg', (s * .080, .078, -.022)), (n + 'ToeBase', n + 'Foot', (s * .080, .012, .070))]
BONES = [('Hips', None, (0, .965, 0)), ('Spine', 'Hips', (0, 1.060, .010)), ('Spine1', 'Spine', (0, 1.150, .005)), ('Spine2', 'Spine1', (0, 1.240, -.008)),
         ('Neck', 'Spine2', (0, 1.395, -.025)), ('Head', 'Neck', (0, 1.456, -.010)), *_side(1, 'Left'), *_side(-1, 'Right'), *_leg(1, 'Left'), *_leg(-1, 'Right')]
HEAD, S = (0, 1.456, -.010), .95
COAT, SHIRT, TROUSERS = .66, .46, .45


def fingers(s):
    """relaxed, slightly bent; knuckle to tip"""
    y, z = 1.336, -.045
    f = {}
    for n, dz, x, l in (('Index', .024, .682, .066), ('Middle', .006, .686, .072), ('Ring', -.011, .682, .066), ('Pinky', -.027, .672, .052)):
        f[n] = [V(s * (x + l * a), y - b, z + dz * (1 + .1 * a)) for a, b in ((0, 0), (.42, .004), (.74, .012), (1, .024))]
    f['Thumb'] = [V(s * .632, y - .010, z + .026), V(s * .660, y - .018, z + .044), V(s * .684, y - .026, z + .052)]
    return f


def hair_disp(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    # locks sweep back from the parting to the tie
    a = np.arctan2(y - 1.50, z + .12)
    q = np.stack([np.abs(x) * 95, a * 7, z * 9], 1) * .05
    tail = np.stack([x * 100, y * 9, z * 100], 1) * .05
    low = step(1.55, 1.50, y)[:, None]
    n = fbm(q * (1 - low) + tail * low + 2, 14, 3) - .5
    part = np.exp(-((x + .010) / .005) ** 2) * step(1.62, 1.66, y) * step(-.04, .0, z)
    return .011 * n - .006 * part


def hair_shade(c):
    n = noise(np.stack([np.abs(c.p[:, 0]) * 380, c.p[:, 1] * 40, c.p[:, 2] * 60], 1), 1) - .5
    shine = np.exp(-((c.n[:, 1] - .62) / .22) ** 2)
    H = .46 + .16 * c.k + .14 * c.kk + .10 * n + .04 * shine
    A = .035 + .07 * shine * (1 + n) + .03 * c.k + .02 * n
    return H * (.5 + .5 * c.a), np.maximum(A, .012) * (.5 + .5 * c.a)


def skirt():
    """the coat below the waist: an open cone with soft folds"""
    def fn(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        t = np.clip((1.03 - y) / .51, 0, 1)
        u = t ** .75
        a = np.arctan2(x, z)
        w = 1 + t * (.030 * np.cos(a * 7 + 1) + .018 * np.cos(a * 12 + 4 * t))
        rx, rz = (.126 + .098 * u) * w, (.090 + (.100 + .012 * (z > 0)) * u) * w
        r = np.hypot(x / rx, z / rz)
        d = np.abs(r - 1) * np.minimum(rx, rz) - .0058
        d = smax(d, np.maximum(y - 1.03, .520 + .012 * np.cos(a * 5) - y), .004)
        gap = .032 + .055 * t
        return np.maximum(d, np.where(z > 0, gap - np.abs(x), -1.0)) * .85

    return Prim(fn, (-.27, .49, -.24), (.27, 1.04, .24), '', .03)


def skirt_w(p):
    x, y, z = p.T
    front = step(-.06, .03, z)
    s = step(-.13, .13, x) * (1 - front) + front * (x > 0)
    # the front panels ride on the thighs so a raised knee lifts them; the back hangs looser
    leg = .97 * step(.96, .74, y) * front + .78 * step(1.0, .56, y) * (1 - front)
    up = step(.97, 1.05, y)
    return dict(Hips=(1 - leg) * (1 - up), LeftUpLeg=leg * s, RightUpLeg=leg * (1 - s), Spine=up)


def dao(pos):
    sk, sockets, eyes = head(HEAD, S, 1.0)
    o = lambda x, y, z: (HEAD[0] + x * S, HEAD[1] + y * S, HEAD[2] + z * S)
    neck = L((0, 1.36, -.028), (0, 1.490, -.008), .046, .042, .02)
    chest = [B((0, 1.345, -.010), (.085, .040, .058), .03)]
    face = Layer('face', [*sk, neck, *chest], face_shade(HEAD, S, hot=.88, lips=1.0), cut=sockets, extra=eyes, k=.002, bones=lambda p: head_w(p))
    hands = Layer('hands', hand(pos['LeftHand'], fingers(1), .0082, .0135) + hand(pos['RightHand'], fingers(-1), .0082, .0135) + both(L((.50, 1.338, -.045), (.612, 1.338, -.045), .026, .0225, .012)),
                  lambda c: ((.84 + .10 * c.k + .04 * (fbm(c.p, 30, 2) - .5)) * (.6 + .4 * c.a), (.42 + .06 * c.k) * (.5 + .5 * c.a)))
    band = Layer('band', [T((.580, 1.338, -.045), (.597, 1.338, -.045), .0275, .001)], lambda c: (np.full(len(c.p), .60, F), np.full(len(c.p), .80, F)), bones='LeftForeArm')

    cap = B(o(0, .142, -.002), tuple(S * q for q in (.0880, .0975, .1105)), .01)
    fringe = Prim(lambda p: np.maximum(np.maximum((HEAD[2] + .040 * S) - p[..., 2] - .25 * np.maximum(0, p[..., 1] - HEAD[1] - .150 * S), p[..., 1] - (HEAD[1] + (.186 - 13 * np.minimum((p[..., 0] + .009) ** 2, .02)) * S)), -9), o(-.12, -.06, .02), o(.12, .24, .16), '', 0)
    ear = both(B(o(.082, .088, .016), (.015, .034, .024)))
    under = region(o(-.12, -.10, -.045), o(.12, .062, .15), .012)
    strands = both(L(o(.058, .168, .070), o(.073, .118, .066), .0090, .0062, .012), L(o(.073, .118, .066), o(.077, .050, .060), .0062, .0042, .008),
                   L(o(.077, .050, .060), o(.071, .002, .066), .0042, .0024, .004), L(o(.078, .125, .044), o(.081, .045, .046), .0070, .0028, .008))
    knot = [B(o(0, .046, -.106), (.026, .026, .024), .012)]
    tail = [L(o(0, .046, -.110), o(.004, -.020, -.146), .021, .029, .02), L(o(.004, -.020, -.146), o(.012, -.130, -.146), .029, .025, .02), L(o(.012, -.130, -.146), o(.020, -.235, -.120), .024, .006, .02)]
    hair = Layer('hair', [cap], hair_shade, cut=[fringe, *ear, under], disp=hair_disp, bones=lambda p: hair_w(p))
    locks = Layer('locks', strands + knot + tail, hair_shade, disp=lambda p: .6 * hair_disp(p) * step(-.05, -.08, p[:, 2]), bones=lambda p: hair_w(p))
    tie = Layer('tie', [T(o(0, .040, -.120), o(.001, .024, -.130), .0245, .002)], lambda c: (np.full(len(c.p), .40, F), np.full(len(c.p), .12, F)), bones='Head')
    star = [L(o(-.0865, .152 + .013 * np.cos(a), .028 + .013 * np.sin(a)), o(-.0865, .152, .028), .0022, .0045, .002) for a in np.arange(5) * 2 * np.pi / 5]
    clip = Layer('clip', [L(o(-.083, .172, .058), o(-.0865, .152, .028), .0034, .0034, .002), *star], lambda c: (np.full(len(c.p), .30, F), np.full(len(c.p), .85, F)), bones='Head')

    torso = [L((0, 1.355, -.024), (0, 1.392, -.018), .054, .051, .012), B((0, 1.255, -.004), (.133, .135, .092), .04), *both(B((.056, 1.248, .050), (.054, .054, .046), .03), L((.02, 1.375, -.030), (.120, 1.345, -.040), .034, .044, .03)),
             B((0, 1.10, .0), (.112, .12, .080), .05), B((0, .945, -.004), (.143, .095, .100), .05), *both(B((.062, .915, -.040), (.070, .070, .062), .03))]

    def frogs(c, H, A):
        x, y = np.abs(c.p[:, 0]), c.p[:, 1]
        d = np.abs((y - .955) / .062 - np.round(np.clip((y - .955) / .062, 0, 6))) * .062
        f = step(.0045, .003, np.abs(d - .0018 * np.sin(x * 260))) * step(.028, .025, x) + step(.0075, .006, np.hypot(x, d))
        f = np.clip(f, 0, 1) * (c.n[:, 2] > .4)
        seam = step(.0025, .0012, x) * (c.n[:, 2] > .4) * (1 - f)
        weave = .5 * (np.sin(c.p[:, 0] * 900) + np.sin(c.p[:, 1] * 900))
        return H + .12 * f - .10 * seam, A * (1 + .12 * weave - .6 * seam) + .09 * f
    sh = cloth(SHIRT, .085)
    shirt = Layer('shirt', torso, lambda c: frogs(c, *sh(c)), cut=[region((-.3, .6, -.3), (.3, .885, .3), .003)], disp=lambda p: folds(p, (.2, .96, .1), .07, .0030, 3))
    trousers = Layer('trousers', [B((0, .915, -.002), (.138, .070, .094), .03), *both(L((.078, .87, -.002), (.079, .50, .006), .080, .056, .02), L((.079, .50, .004), (.080, .105, -.020), .055, .041, .03), B((.079, .36, -.028), (.045, .10, .042), .03), B((.062, .895, -.040), (.070, .070, .062), .03))],
                     cloth(TROUSERS, .055), cut=[region((-.006, -.1, -.3), (.006, .80, .3), .002)],
                     disp=lambda p: folds(p, (.15, .95, .2), .075, .0022 + .0036 * np.exp(-((p[:, 1] - .47) / .08) ** 2) + .0040 * np.exp(-((p[:, 1] - .15) / .06) ** 2), 2))
    shoes = Layer('shoes', both(L((.080, .046, -.040), (.081, .032, .090), .034, .027, .03), B((.081, .030, .100), (.036, .028, .045), .02), L((.080, .10, -.024), (.080, .05, -.026), .036, .034, .02), sole((.080, -.048), (.081, .108), .031, .036, .018)),
                  gear(.38, .05), cut=[X((0, -.05, 0), (1, .05, 1), .001)], bones=lambda p: shoe_w(p))

    sleeves = both(L((.125, 1.337, -.043), (.37, 1.338, -.045), .058, .049, .03), L((.37, 1.338, -.045), (.560, 1.338, -.045), .050, .046, .02), B((.140, 1.330, -.043), (.062, .058, .060), .03),
                   T((.520, 1.338, -.045), (.566, 1.338, -.045), .053, .006, rnd=.006))
    neck_hole = L((0, 1.36, .02), (0, 1.60, .0), .046, .075, .001)
    front = Prim(lambda p: np.maximum(np.abs(p[..., 0]) - (.030 + .16 * np.clip(p[..., 1] - 1.14, 0, .3)), -p[..., 2] + .005) * .95, (-.12, .4, 0), (.12, 1.45, .25), '', 0)
    ends = both(T((.545, 1.338, -.045), (.60, 1.338, -.045), .040, .001))
    pale = cloth(COAT, .34, weave=.02)

    def coat_shade(c):
        H, A = pale(c)
        x, y = np.abs(c.p[:, 0]), c.p[:, 1]
        strap = step(.010, .008, np.abs(x - .535)) * step(1.30, 1.31, y + .0)
        seam = np.exp(-((x - .150 - .1 * np.maximum(0, 1.33 - y)) / .0025) ** 2) * (y > 1.27) + np.exp(-((y - .535) / .002) ** 2) * (x < .3)
        pocket = np.exp(-(((x - .165) - .35 * (y - .86)) / .003) ** 2) * step(.075, .07, np.abs(y - .86)) * (c.n[:, 2] > .1)
        k = np.clip(seam + pocket + .5 * strap * np.exp(-((np.abs(x - .535) - .008) / .002) ** 2), 0, 1)
        return H - .14 * k, A * (1 - .45 * k)
    coat = Layer('coat', [region((-.3, 1.0, -.3), (.3, 1.42, .3), .01)], coat_shade, band=('shirt', -.02, .0125), extra=sleeves + [skirt()], k=.022, cut=[front, neck_hole, *ends],
                 disp=lambda p: folds(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1), (.9, .4, .1), .075, .0050, 7) * step(.14, .22, np.abs(p[:, 0])) * step(1.2, 1.26, p[:, 1]) + folds(p, (.9, .2, .3), .10, .0022, 1) * step(1.2, 1.1, p[:, 1]),
                 bones=lambda p: coat_w(p))
    # notched lapels and a folded collar, both laid on the coat itself
    lap = slab(((.026, 1.135), (.036, 1.16), (.064, 1.335), (.098, 1.352), (.092, 1.318), (.118, 1.306), (.060, 1.165)), .0)
    collar = Prim(lambda p: np.maximum.reduce([1.352 - .012 * np.clip(p[..., 2] / .05, -1, 1) - p[..., 1], np.hypot(p[..., 0], p[..., 2] + .022) - .112,
                                               .060 - np.abs(p[..., 0]) - 9 * np.maximum(0, .01 - p[..., 2])]) * .85, (-.13, 1.33, -.17), (.13, 1.45, .14), '', .002)
    stand = Prim(lambda p: np.maximum(smax(np.abs(np.hypot(p[..., 0], (p[..., 2] + .022) * 1.05) - (.064 + .25 * np.clip(1.424 - p[..., 1], 0, .1))) - .0062, np.maximum(p[..., 1] - 1.424, 1.365 - p[..., 1]), .004), .062 - np.abs(p[..., 0]) - 9 * np.maximum(0, .01 - p[..., 2])) * .85, (-.12, 1.35, -.14), (.12, 1.44, .10), '', .006)
    lapel = Layer('lapel', [lap, collar], cloth(COAT + .03, .36, weave=.02), band=('coat', -.01, .0070), extra=[stand], bones=lambda p: {'Spine2': one(p)})
    buttons = Layer('buttons', both(*[B((.058 + .02 * i, y, z), (.009, .009, .008), .001) for i, (y, z) in enumerate(((1.085, .086), (.985, .093), (.880, .110)))]), lambda c: (np.full(len(c.p), .42, F), np.full(len(c.p), .10, F)), bones=lambda p: coat_w(p))
    return [('body', [face, hands, band, shirt, trousers, shoes, coat, lapel, buttons, hair, locks, tie, clip], 32000)]


one = lambda p: np.ones(len(p), F)


def head_w(p):
    t = step(1.425, 1.495, p[:, 1] + .35 * np.maximum(p[:, 2], 0))
    s = step(1.415, 1.375, p[:, 1])
    return dict(Head=t, Neck=(1 - t) * (1 - s), Spine2=(1 - t) * s)


def hair_w(p):
    s = step(1.45, 1.28, p[:, 1]) * step(-.05, -.09, p[:, 2]) * .6
    return dict(Head=1 - s, Spine2=s)


def shoe_w(p):
    side = p[:, 0] > 0
    toe = step(.050, .095, p[:, 2])
    shin = step(.085, .14, p[:, 1])
    o = {}
    for n, m in (('Left', side), ('Right', ~side)):
        o[n + 'ToeBase'], o[n + 'Leg'], o[n + 'Foot'] = m * toe * (1 - shin), m * shin, m * (1 - toe) * (1 - shin)
    return o


_soft = None


def coat_w(p):
    """sleeves and shoulders follow the soft weights, the skirt its own"""
    from figure import segment_weights
    names = [n for n, _, _ in BONES]
    W = segment_weights(segments({n: V(*h) for n, _, h in BONES}), names, 34)(p)
    W = W / W.sum(1, keepdims=True)
    k = step(1.06, .98, p[:, 1])
    out = {n: W[:, i] * (1 - k) for i, n in enumerate(names)}
    for b, w in skirt_w(p).items():
        out[b] = out[b] + w * k
    return out


def segments(pos):
    s = {'Hips': [((-.04, .93, 0), (.04, .93, 0), .10)], 'Spine': [((0, 1.04, 0), (0, 1.09, 0), .095)], 'Spine1': [((0, 1.13, 0), (0, 1.18, 0), .10)],
         'Spine2': [((-.045, 1.29, -.01), (.045, 1.29, -.01), .095)], 'Neck': [((0, 1.41, -.022), (0, 1.45, -.018), .046)], 'Head': [((0, 1.55, 0), (0, 1.60, 0), .075)]}
    for n in ('Left', 'Right'):
        j = lambda b: pos[n + b]
        x = 1 if n == 'Left' else -1
        s[n + 'Shoulder'] = [(j('Shoulder') + (j('Arm') - j('Shoulder')) * .45, j('Arm') + (j('Shoulder') - j('Arm')) * .15, .048)]
        s[n + 'Arm'] = [(j('Arm') + (j('ForeArm') - j('Arm')) * .16, j('ForeArm') + (j('Arm') - j('ForeArm')) * .13, .048)]
        s[n + 'ForeArm'] = [(j('ForeArm') + (j('Hand') - j('ForeArm')) * .13, j('Hand') - (j('Hand') - j('ForeArm')) * .06, .040)]
        s[n + 'Hand'] = [(j('Hand') + V(x * .02, 0, 0), j('Hand') + V(x * .15, 0, 0), .030)]
        s[n + 'UpLeg'] = [(j('UpLeg') + (j('Leg') - j('UpLeg')) * .12, j('Leg') + (j('UpLeg') - j('Leg')) * .13, .066)]
        s[n + 'Leg'] = [(j('Leg') + (j('Foot') - j('Leg')) * .13, j('Foot') + (j('Leg') - j('Foot')) * .1, .044)]
        s[n + 'Foot'] = [(j('Foot'), j('ToeBase'), .030)]
    return s
