"""The squad soldier, fitted to the Mixamo skeleton of the shooter pack (T-pose, 1.8 m).

Meshes: body, helmet, boonie (marksman), pack (radio pack), medbag. The game shows the ones a class wears.
"""
from anatomy import *

HEAD = (0, 1.599, -.015)
CLOTH, KIT, DARK = .65, .47, .37


def joints(pos, side):
    q = {}
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
        q[f] = [pos[f'{side}Hand{f}{i}'] for i in (1, 2, 3, 4)]
    return q


def hair_line(q):
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    top = step(.150, .172, y + .28 * np.maximum(0, .02 - z))
    side = step(.018, -.012, z) * step(.045, .075, y)
    return np.maximum(np.maximum(top, side), step(.045, .03, z) * step(.12, .135, y))


def trouser_disp(p):
    y, z = p[:, 1], p[:, 2]
    knee = np.exp(-((y - .50) / .09) ** 2)
    ankle = np.exp(-((y - .22) / .07) ** 2)
    hip = np.exp(-((y - .93) / .07) ** 2)
    return folds(p, (.15, .95, .2), .085, .0030 + .0050 * knee + .0080 * ankle + .0050 * hip, 2) + folds(p, (.5, .85, 0), .05, .0016, 12)


def shirt_disp(p):
    x = np.abs(p[:, 0])
    elbow = np.exp(-((x - .43) / .08) ** 2)
    cuff = np.exp(-((x - .66) / .05) ** 2)
    pit = np.exp(-((x - .20) / .06) ** 2)
    arm = step(.17, .24, x)
    f = folds(np.stack([x, p[:, 1], p[:, 2]], 1), (.93, .3, .1), .07, .0030 + .0070 * elbow + .0056 * cuff + .0050 * pit, 6) * arm
    return f + folds(p, (.1, .97, .1), .08, .0052, 9) * (1 - arm)


def flag(c, H, A):
    """Thai flag patch on the upper arm"""
    x, z = (np.abs(c.p[:, 0]) - .262) / .034, (c.p[:, 2] + .055) / .023
    on = (np.abs(x) < 1) & (np.abs(z) < 1) & (c.n[:, 1] > .3)
    b = np.abs(z)
    tone = np.where(b > .667, .16, np.where(b > .333, .55, .10))
    return np.where(on, H - .10 + .22 * (tone > .3), H), np.where(on, tone, A)


def soldier(pos):
    lh, rh = joints(pos, 'Left'), joints(pos, 'Right')
    sk, sockets, eyes = head(HEAD)
    neck = L((0, 1.48, -.034), (0, 1.635, -.008), .064, .060, .02)
    skin = Layer('skin', [*sk, neck, B((0, 1.575, .038), (.014, .016, .012))], face_shade(HEAD, hair=hair_line, stubble=.8), cut=sockets, extra=eyes, k=.002, bones=lambda p: head_w(p))

    torso = [
        B((0, 1.345, -.004), (.158, .165, .106), .04), B((0, 1.16, .004), (.150, .15, .106), .05), B((0, 1.0, .0), (.160, .10, .112), .04), B((0, 1.062, .003), (.166, .042, .121), .03),
        *both(L((.02, 1.495, -.035), (.150, 1.452, -.050), .046, .056, .035), B((.180, 1.434, -.052), (.074, .070, .072), .03), B((.072, 1.385, .058), (.070, .058, .044), .03)),
    ]
    arms = both(L((.17, 1.438, -.054), (.43, 1.441, -.055), .066, .054, .03), L((.43, 1.441, -.055), (.695, 1.441, -.055), .055, .041, .02), B((.505, 1.438, -.060), (.075, .048, .045), .02))
    collar = [L((0, 1.485, -.030), (0, 1.545, -.020), .080, .075, .012)]
    cuffs = both(T((.665, 1.441, -.055), (.692, 1.441, -.055), .045, .004))
    arm_pocket = both(X((.265, 1.496, -.055), (.050, .008, .036), .006, .004))
    shirt = Layer('shirt', torso + arms + collar + arm_pocket, None, disp=shirt_disp, extra=cuffs)
    sh = cloth(CLOTH, .155, body=lambda p: .06 * step(.17, .30, np.abs(p[:, 0])) + .05 * np.exp(-((np.abs(p[:, 0]) - .21) / .05) ** 2))

    def shirt_shade(c):
        H, A = sh(c)
        return flag(c, H, A)
    shirt.shade = shirt_shade

    legs = both(
        L((.090, .945, -.002), (.086, .55, .008), .096, .072, .02), L((.086, .55, .004), (.083, .20, -.030), .070, .058, .03), B((.086, .385, -.036), (.062, .125, .056), .03),
        B((.070, .960, -.048), (.082, .085, .074), .03), B((.083, .205, -.028), (.064, .036, .064), .02), B((.086, .545, .030), (.052, .07, .045), .03))
    trousers = Layer('trousers', [B((0, .985, .0), (.160, .085, .114), .03), *legs], cut=[region((-.007, -.1, -.3), (.007, .855, .3), .002)], shade=cloth(CLOTH - .02, .13, body=lambda p: .07 * np.exp(-((p[:, 1] - .84) / .10) ** 2 - (p[:, 0] / .07) ** 2) + .04 * np.exp(-((p[:, 1] - .56) / .06) ** 2)), disp=trouser_disp)
    pockets = Layer('pockets', both(region((.135, .665, -.062), (.24, .815, .062), .012), region((.130, .790, -.070), (.24, .838, .070), .008)), cloth(CLOTH - .07, .115), band=('trousers', -.004, .013), disp=lambda p: .0035 * step(.795, .800, p[:, 1]) + folds(p, (0, 1, .1), .06, .0012, 3))

    boots = Layer('boots', both(
        L((.083, .205, -.030), (.083, .095, -.030), .052, .050, .02), L((.083, .058, -.055), (.084, .050, .085), .046, .039, .03), B((.085, .046, .118), (.047, .040, .054), .02),
        sole((.083, -.052), (.0855, .118), .044, .050, .026)),
        gear(DARK + .02, .055, mark=lambda c, H, A: laces(c, H, A)), cut=[X((0, -.05, 0), (1, .05, 1), .001)], bones=lambda p: foot_w(p))

    # ---- load carriage
    corner = lambda x, y, z: both(X((x, y, z), (.05, .05, .12), .002, .001, rot(0, 0, 45)))
    plate_f = Layer('plate_f', [B((0, 1.345, .060), (.150, .185, .078), .002)], gear(KIT, .085, web=1), cut=[*corner(.154, 1.515, .1), region((-.3, 1.505, -.2), (.3, 1.7, .3)), region((-.3, 1.0, -.2), (.3, 1.155, .3)), *both(region((.134, 1, -.2), (.4, 1.7, .3))), region((-.3, 1, -.3), (.3, 1.7, .03))], bones=lambda p: vest_w(p))
    plate_f.prims = [smooth_box((0, 1.335, .088), (.134, .175, .052), .040)]
    plate_b = Layer('plate_b', [smooth_box((0, 1.335, -.090), (.134, .175, .050), .038)], gear(KIT - .02, .085, web=1), cut=corner(.152, 1.522, -.1), bones=lambda p: vest_w(p))
    wrap = Layer('wrap', [region((-.3, 1.145, -.2), (.3, 1.295, .2), .01)], gear(KIT + .02, .08, web=1), band=('shirt', -.01, .020), cut=both(region((.185, 1.30, -.2), (.4, 1.6, .2))), bones=lambda p: vest_w(p))
    straps = Layer('straps', both(region((.062, 1.40, -.13), (.118, 1.60, .13), .008)), gear(KIT + .01, .075), band=('shirt', -.01, .019), bones=lambda p: vest_w(p))
    mags = []
    for x in (-.083, 0, .083):
        mags += [X((x, 1.208, .153), (.035, .066, .021), .008), X((x, 1.260, .158), (.036, .017, .021), .006), X((x, 1.238, .1805), (.009, .020, .003), .002)]
    mags += [X((-.045, 1.392, .145), (.056, .034, .011), .006), X((.062, 1.402, .149), (.030, .046, .017), .006), T((.074, 1.440, .150), (.074, 1.476, .146), .009)]
    # wrist-thick things on the cummerbund: left radio, right grenade pouches
    mags += [X((.182, 1.222, .020), (.021, .070, .036), .010), X((.180, 1.205, -.055), (.020, .050, .030), .010), X((-.182, 1.212, .025), (.022, .046, .031), .012), X((-.180, 1.212, -.048), (.022, .046, .031), .012)]
    pouches = Layer('pouches', mags, gear(KIT - .05, .062, mark=webline), bones=lambda p: vest_w(p))
    ptt = Layer('ptt', [*path('', [(.074, 1.46, .150), (.082, 1.505, .10), (.070, 1.560, .055), (.075, 1.640, .012)], .0045), X((-.082, 1.440, .118), (.014, .020, .008), .004)], gear(DARK - .05, .03), bones=lambda p: vest_w(p))

    belt = Layer('belt', [region((-.3, .985, -.3), (.3, 1.035, .3), .006)], gear(DARK + .03, .05, web=.6), band=('trousers', -.01, .016), bones='Hips')
    kit = [X((0, 1.000, -.142), (.075, .044, .028), .012), X((.030, 1.0, .123), (.022, .018, .008), .004),
           *[X((sx * .158, .995, z), (.018, .040, .030), .010, .003, rot(0, sx * 18, 0)) for sx, z in ((-1, -.075), (1, .045))],
           B((.168, .945, -.055), (.034, .075, .058), .01)]
    beltkit = Layer('beltkit', kit, gear(KIT - .06, .06, mark=webline), bones='Hips')
    holster = Layer('holster', [X((-.194, .800, .012), (.017, .085, .036), .010, .004, rot(6, 0, 4)), X((-.192, .905, -.012), (.015, .042, .016), .006, .004, rot(-14, 0, 4)), X((-.186, .955, .0), (.008, .05, .020), .004, .003)], gear(DARK - .02, .035), bones=lambda p: hip_leg_w(p, 'Right'))
    legstrap = Layer('legstrap', [region((-.3, .745, -.2), (-.014, .770, .2), .004), region((-.3, .835, -.2), (-.014, .860, .2), .004)], gear(DARK, .04), band=('trousers', -.01, .010))
    knees = Layer('knees', both(region((.022, .455, .010), (.152, .640, .2), .02)), gear(DARK + .04, .06, mark=lambda c, H, A: (H + .05 * step(.05, .035, np.hypot(np.abs(c.p[:, 0]) - .087, c.p[:, 1] - .55)), A)), band=('trousers', -.01, .022))
    kstraps = Layer('kstraps', both(region((.014, .478, -.2), (.2, .498, .2), .003), region((.014, .598, -.2), (.2, .616, .2), .003)), gear(DARK, .045), band=('trousers', -.01, .009))

    gloves = Layer('gloves', hand((.713, 1.441, -.055), lh, .0108, .018) + hand((-.713, 1.441, -.055), rh, .0108, .018) + both(L((.690, 1.441, -.055), (.735, 1.440, -.055), .034, .031, .015)),
                   lambda c: (lambda q: (q[0] + .06 * step(.80, .83, np.abs(c.p[:, 0])), q[1]))(gear(.68, .06, mark=lambda c, H, A: (H - .10 * step(.3, .7, c.n[:, 1]) * step(.83, .79, np.abs(c.p[:, 0])), A))(c)))

    # ---- helmet: high cut, rails, night-vision tubes folded up, headset
    hz = lambda z: np.where(z > 0, 1.752 + .012 * step(.05, .11, z), 1.752 - .068 * step(-.02, -.075, z))
    shell = Prim(lambda p: smax(ell((0, 1.748, -.006), (.1085, .1100, .1290))(p) * .1085 - .1085, hz(p[..., 2]) - p[..., 1], .006), (-.13, 1.65, -.16), (.13, 1.88, .15), '', 0)
    lip = Prim(lambda p: smax(smax(ell((0, 1.748, -.006), (.1115, .1130, .1320))(p) * .1115 - .1115, hz(p[..., 2]) - p[..., 1], .003), p[..., 1] - hz(p[..., 2]) - .009, .003), (-.13, 1.65, -.16), (.13, 1.88, .15), '', 0)
    hel = Layer('helmet', [shell, lip], helmet_shade, bones='Head', disp=lambda p: folds(p, (0, .2, 1), .06, .0007, 1))
    rails = Layer('rails', [
        *both(X((.110, 1.768, -.006), (.005, .009, .052), .003), X((.113, 1.766, .030), (.008, .012, .014), .003)),
        X((0, 1.792, .121), (.020, .024, .007), .004, .003, rot(-18, 0, 0)), X((0, 1.826, .134), (.012, .016, .018), .004), X((0, 1.846, .140), (.040, .008, .014), .004),
        *both(T((.030, 1.846, .108), (.030, 1.872, .182), .0195, hole=.0), T((.030, 1.869, .172), (.030, 1.874, .188), .0225)),
        X((0, 1.752, -.139), (.034, .022, .013), .006), X((0, 1.861, -.020), (.017, .006, .024), .005)], gear(DARK - .02, .03), bones='Head')
    cups = Layer('cups', [*both(B((.090, 1.690, -.002), (.021, .040, .032), .006), X((.106, 1.692, -.002), (.006, .026, .020), .005)),
                          *path('', [(.098, 1.665, .018), (.078, 1.640, .075), (.030, 1.640, .112)], .0045), B((.022, 1.641, .113), (.010, .007, .007), .002)], gear(DARK + .03, .045), bones='Head')
    chin = Layer('chin', both(*path('', [(.083, 1.760, .035), (.074, 1.668, .040), (.045, 1.622, .072), (0, 1.603, .094)], .0055), *path('', [(.088, 1.745, -.050), (.074, 1.668, .040)], .0050)), gear(DARK + .08, .06), bones='Head')

    # ---- marksman's boonie hat
    brim = Prim(lambda p: np.maximum(np.abs(p[..., 1] - (1.757 - 5.5 * np.maximum(0, np.hypot(p[..., 0] * 1.12, p[..., 2] + .004) - .105) ** 2 + .16 * np.abs(p[..., 0]) ** 1.6 - .010 * np.cos(np.arctan2(p[..., 0], p[..., 2]) * 3))) - .0052, np.hypot(p[..., 0] * 1.06, p[..., 2] + .004) - .168) * .8, (-.18, 1.70, -.19), (.18, 1.80, .18), '', .012)
    crown = [Prim(lambda p: smax(ell((0, 1.752, -.004), (.094, .095, .112))(p) * .094 - .094, 1.752 - p[..., 1], .004), (-.12, 1.74, -.14), (.12, 1.87, .13), '', .012), X((0, 1.800, -.004), (.074, .030, .090), .028, .02)]
    boonie = Layer('boonie', [brim, *crown], cloth(CLOTH - .15, .11, edge=.15), bones='Head', disp=lambda p: folds(p, (0, 1, .2), .05, .0022, 5))
    hband = Layer('hband', [T((0, 1.766, -.004), (0, 1.786, -.004), .099, .002)], gear(KIT - .03, .07), bones='Head')
    hband.prims = [Prim(lambda p: np.maximum(ell((0, 1.752, -.004), (.0985, .11, .1165))(p) * .0985 - .0985, np.abs(p[..., 1] - 1.776) - .009), (-.12, 1.75, -.14), (.12, 1.80, .13), '', 0)]

    # ---- radio pack
    pk = Layer('pack', [smooth_box((0, 1.335, -.205), (.128, .175, .072), .045), smooth_box((0, 1.255, -.285), (.098, .078, .030), .022), smooth_box((0, 1.425, -.280), (.092, .050, .020), .016), *both(smooth_box((.136, 1.265, -.200), (.026, .080, .045), .020))],
               gear(KIT + .03, .09, web=.8), bones=lambda p: {'Spine2': np.ones(len(p))}, disp=lambda p: folds(p, (.1, 1, 0), .09, .0026, 8))
    pstrap = Layer('pstrap', [*both(region((.088, 1.17, -.32), (.106, 1.52, -.11), .003)), region((-.2, 1.352, -.33), (.2, 1.370, -.10), .003)], gear(DARK + .02, .045), band=('pack', -.01, .006), bones='Spine2')
    roll = Layer('roll', [T((-.125, 1.145, -.215), (.125, 1.145, -.215), .043, .004, rnd=.02)], cloth(CLOTH - .12, .10), bones='Spine2', disp=lambda p: folds(p, (1, .1, .1), .05, .003, 4))
    radio = Layer('radio', [X((.082, 1.545, -.200), (.030, .040, .022), .006), T((.070, 1.58, -.205), (.070, 1.61, -.207), .010), L((.070, 1.60, -.207), (.082, 1.93, -.240), .0062, .0052, .002), *path('', [(.100, 1.57, -.19), (.128, 1.52, -.12), (.110, 1.47, .02), (.085, 1.45, .12)], .0045)], gear(DARK - .04, .03), bones='Spine2')

    # ---- medic's bag
    def cross(c, H, A):
        x, y = np.abs(c.p[:, 0]), np.abs(c.p[:, 1] - 1.335)
        on = ((x < .015) & (y < .046)) | ((y < .015) & (x < .046))
        disc = (np.hypot(x, y) < .066) & (c.n[:, 2] < -.5)
        return np.where(disc, np.where(on, H - .16, H + .24), H), np.where(disc, np.where(on, .10, .62), A)
    mb = Layer('medbag', [smooth_box((0, 1.335, -.205), (.138, .150, .072), .034), smooth_box((0, 1.335, -.275), (.108, .108, .024), .020), *both(smooth_box((.148, 1.33, -.200), (.024, .085, .045), .018))],
               gear(KIT + .04, .10, mark=cross), bones='Spine2', disp=lambda p: folds(p, (.1, 1, 0), .09, .0018, 8))
    mstrap = Layer('mstrap', [region((-.2, 1.448, -.29), (.2, 1.462, -.12), .003), region((-.2, 1.205, -.29), (.2, 1.219, -.12), .003)], gear(DARK + .02, .045), band=('medbag', -.01, .006), bones='Spine2')

    return [
        ('body', [skin, shirt, trousers, pockets, boots, wrap, plate_f, plate_b, straps, pouches, ptt, belt, beltkit, holster, legstrap, knees, kstraps, gloves], 30000),
        ('helmet', [hel, rails, cups, chin], 7000),
        ('boonie', [boonie, hband], 3000),
        ('pack', [pk, pstrap, roll, radio], 6000),
        ('medbag', [mb, mstrap], 3500),
    ]


def smooth_box(c, h, r):
    return X(c, h, r, .006)


def helmet_shade(c):
    H, A = gear(KIT + .02, .095)(c)
    # cover seams and hook-and-loop patches
    x, y, z = c.p[:, 0], c.p[:, 1], c.p[:, 2]
    seam = np.exp(-((np.abs(x) - .040) / .0022) ** 2) * step(1.77, 1.79, y)
    patch = step(.026, .023, np.abs(np.abs(z + .012) - .055)) * step(.030, .027, np.abs(x)) * step(1.80, 1.82, y)
    side = step(.030, .027, np.hypot((z + .045), (y - 1.800))) * step(.07, .08, np.abs(x))
    blot = step(.50, .56, fbm(c.p + 11, 16, 3))
    return H - .10 * seam - .07 * patch - .05 * side + .035 * blot, A * (1 - .5 * seam - .35 * patch - .3 * side + .5 * blot)


def webline(c, H, A):
    y = np.abs((c.p[:, 1] / .025) % 1 - .5)
    l = np.exp(-((y - .3) / .05) ** 2) * step(.8, .5, np.abs(c.n[:, 1])) * .5
    return H - .10 * l, A * (1 - .4 * l)


def laces(c, H, A):
    x, y, z = np.abs(c.p[:, 0]) - .083, c.p[:, 1], c.p[:, 2]
    up = step(.0, .012, z + .03) * step(.024, .018, np.abs(x)) * step(.055, .075, y) * step(-.3, .1, c.n[:, 2] + c.n[:, 1] * .6)
    s = up * step(.35, .15, np.abs((y - .5 * z + .35 * np.abs(x)) / .017 % 1 - .5))
    sole = step(.030, .024, y)
    return H + .12 * s - .06 * sole, A * (1 + 1.2 * s - .4 * sole)


# ------------------------------------------------------------------------------------------------ skin weights
one = lambda p: np.ones(len(p), F)


def head_w(p):
    t = step(1.545, 1.625, p[:, 1] + .35 * np.maximum(p[:, 2], 0))
    s = step(1.53, 1.49, p[:, 1])
    return dict(Head=t, Neck=(1 - t) * (1 - s), Spine2=(1 - t) * s)


def vest_w(p):
    t = step(1.17, 1.33, p[:, 1])
    return dict(Spine2=.25 + .75 * t, Spine1=.75 * (1 - t))


def foot_w(p):
    side = p[:, 0] > 0
    toe = step(.055, .105, p[:, 2]) * step(.12, .08, p[:, 1])
    shin = step(.095, .175, p[:, 1])
    o = {}
    for n, m in (('Left', side), ('Right', ~side)):
        o[n + 'ToeBase'], o[n + 'Leg'], o[n + 'Foot'] = m * toe * (1 - shin), m * shin, m * (1 - toe) * (1 - shin)
    return o


def hip_leg_w(p, s):
    t = step(.97, .88, p[:, 1])
    return {'Hips': 1 - t, s + 'UpLeg': t}


def segments(pos):
    """flesh round each bone, for the smooth weights of the clothes and gloves"""
    s = {'Hips': [((-.05, 1.0, 0), (.05, 1.0, 0), .11)], 'Spine': [((0, 1.12, .0), (0, 1.17, .0), .115)], 'Spine1': [((0, 1.22, 0), (0, 1.27, 0), .12)],
         'Spine2': [((-.05, 1.38, -.01), (.05, 1.38, -.01), .115)], 'Neck': [((0, 1.51, -.03), (0, 1.56, -.02), .062)], 'Head': [((0, 1.68, 0), (0, 1.74, 0), .08)]}
    for n in ('Left', 'Right'):
        j = lambda b: pos[n + b]
        s[n + 'Shoulder'] = [(j('Shoulder') + (j('Arm') - j('Shoulder')) * .45, j('Arm') + (j('Shoulder') - j('Arm')) * .15, .060)]
        s[n + 'Arm'] = [(j('Arm') + (j('ForeArm') - j('Arm')) * .16, j('ForeArm') + (j('Arm') - j('ForeArm')) * .13, .050)]
        s[n + 'ForeArm'] = [(j('ForeArm') + (j('Hand') - j('ForeArm')) * .13, j('Hand') - (j('Hand') - j('ForeArm')) * .06, .040)]
        s[n + 'Hand'] = [(j('Hand') + (j('HandMiddle1') - j('Hand')) * .25, j('HandMiddle1') - (j('HandMiddle1') - j('Hand')) * .2, .030)]
        for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
            for i in (1, 2, 3):
                a, b = j(f'Hand{f}{i}'), j(f'Hand{f}{i + 1}')
                s[f'{n}Hand{f}{i}'] = [(a + (b - a) * .15, b - (b - a) * .15, .009)]
        s[n + 'UpLeg'] = [(j('UpLeg') + (j('Leg') - j('UpLeg')) * .12, j('Leg') + (j('UpLeg') - j('Leg')) * .13, .075)]
        s[n + 'Leg'] = [(j('Leg') + (j('Foot') - j('Leg')) * .13, j('Foot') + (j('Leg') - j('Foot')) * .1, .052)]
        s[n + 'Foot'] = [(j('Foot'), j('ToeBase'), .035)]
    return s
