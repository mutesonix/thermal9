"""The large infected, written as shapes. Lengths in metres at game scale 1 (see SCALE in heavyInfected.ts)."""
from sculpt import *

L = '_L'


def skeleton(j):
    """joint table -> ordered bones [(name, parent, head)], mirrored to the right side"""
    out = [('pelvis', None, j['pelvis']), ('spine', 'pelvis', j['spine']), ('chest', 'spine', j['chest']),
           ('head', 'chest', j['neck'])]
    for s, m in (('_L', 1), ('_R', -1)):
        f = lambda n: (j[n][0] * m, *j[n][1:])
        out += [('arm' + s, 'chest', f('shoulder')), ('fore' + s, 'arm' + s, f('elbow')), ('hand' + s, 'fore' + s, f('wrist')),
                ('thigh' + s, 'pelvis', f('hip')), ('shin' + s, 'thigh' + s, f('knee')), ('foot' + s, 'shin' + s, f('ankle'))]
    return out


def body(j, m, claws=False):
    """A muscled body on the joints. m: thickness multipliers."""
    g = lambda k: m.get(k, 1.0)
    sh, el, wr = (np.array(j[k]) for k in ('shoulder', 'elbow', 'wrist'))
    hp, kn, an = (np.array(j[k]) for k in ('hip', 'knee', 'ankle'))
    pv, sp, ch, nk, hd = (np.array(j[k]) for k in ('pelvis', 'spine', 'chest', 'neck', 'headc'))
    T, A, G = g('torso'), g('arm'), g('leg')
    O = m.get('fore', A)
    mix = lambda a, b, t: a + (b - a) * t
    P = []
    # trunk
    P += [blob('pelvis', pv, (.20 * T, .15 * T, .16 * T), .08), blob('spine', mix(pv, ch, .45), (.19 * T, .19 * T, .155 * T), .1),
          blob('chest', ch + [0, .08, -.01], (.27 * T, .25 * T, .19 * T), .1)]
    P += both(blob('chest', ch + [.12 * T, .13 * T, .135 * T], (.135 * T, .10 * T, .07 * T), .018, rot(-12, 14, -8)),       # pecs
              blob('chest', ch + [.17 * T, .02, -.12 * T], (.12 * T, .22 * T, .08 * T), .05, rot(0, 0, 10)),                # lats
              blob('chest', mix(nk, sh, .45) + [0, .02, -.05 * T], (.17 * T, .085 * T, .10 * T), .06, rot(0, 0, -24)),       # traps
              blob('chest', ch + [.09 * T, .12, -.155 * T], (.09 * T, .16 * T, .06 * T), .02),                             # back
              blob('spine', mix(pv, ch, .5) + [.15 * T, 0, .05 * T], (.05 * T, .13 * T, .07 * T), .02, rot(0, 0, -8)))     # obliques
    for r in range(3):
        c = mix(pv, ch, .22 + r * .27)
        P += both(blob('spine', c + [.05 * T, .02, .145 * T - r * .002], (.052 * T, .048 * T, .042 * T), .014))
    # neck
    P += [limb('head', mix(ch, nk, .7), mix(nk, hd, .5), .105 * g('neck'), .085 * g('neck'), .07)]
    # arm
    d = el - sh
    f = wr - el
    P += both(blob('arm_L', sh + d * .12, (.125 * A, .15 * A, .125 * A), .05),
              limb('arm_L', sh, el, .092 * A, .068 * A, .04),
              blob('arm_L', mix(sh, el, .52) + [0, 0, .045 * A], (.07 * A, .125 * A, .07 * A), .016, aim(d)),
              blob('arm_L', mix(sh, el, .5) + [.02 * A, 0, -.05 * A], (.068 * A, .14 * A, .066 * A), .016, aim(d)),
              limb('fore_L', el, wr, .066 * O, .05 * O, .04),
              blob('fore_L', mix(el, wr, .32) + [.02 * A, 0, .02 * A], (.068 * O, .135 * A, .066 * O), .016, aim(f)),
              blob('fore_L', mix(el, wr, .3) + [-.025 * A, 0, -.02 * A], (.056 * O, .12 * A, .058 * O), .016, aim(f)))
    # hand
    u = f / np.linalg.norm(f)
    side = np.array([0, 0, 1.0])
    H = g('hand')
    palm = wr + u * .075 * H
    P += both(blob('hand_L', palm, (.042 * H, .085 * H, .068 * H), .03, aim(f)))
    for i, o in enumerate((-.052, -.018, .018, .052)):
        a = palm + u * .06 * H + side * o * H
        b = a + u * (.075 - abs(o) * .2) * H + side * o * .25 * H
        c = b + (u * .06 + np.array([-.045, 0, .012])) * H
        P += both(limb('hand_L', a, b, .021 * H, .018 * H, .014), limb('hand_L', b, c, .018 * H, .013 * H, .01))
        if claws:
            P += both(spike('hand_L', c, u * .8 + np.array([-.45, 0, .1]), .12 * H, .017 * H, .008, (-.03, 0, .01)))
    a = wr + u * .03 * H + side * .05 * H
    b = a + (u * .05 + side * .06) * H
    c = b + (u * .055 + side * .02) * H
    P += both(limb('hand_L', a, b, .024 * H, .02 * H, .02), limb('hand_L', b, c, .02 * H, .013 * H, .01))
    if claws:
        P += both(spike('hand_L', c, u + side * .1, .09 * H, .015 * H, .008))
    # leg
    d = kn - hp
    f = an - kn
    P += both(limb('thigh_L', hp, kn, .125 * G, .075 * G, .07),
              blob('thigh_L', mix(hp, kn, .45) + [.03 * G, 0, .055 * G], (.078 * G, .19 * G, .075 * G), .016, aim(d)),
              blob('thigh_L', mix(hp, kn, .5) + [-.04 * G, 0, .03 * G], (.062 * G, .16 * G, .07 * G), .016, aim(d)),
              blob('thigh_L', mix(hp, kn, .5) + [0, 0, -.06 * G], (.07 * G, .17 * G, .06 * G), .03, aim(d)),
              blob('pelvis', hp + [-.02, .02, -.09 * G], (.10 * G, .115 * G, .085 * G), .04),
              blob('shin_L', kn + [0, 0, .035 * G], (.052 * G, .06 * G, .045 * G), .03),
              limb('shin_L', kn, an, .07 * G, .046 * G, .04),
              blob('shin_L', mix(kn, an, .3) + [.01, 0, -.045 * G], (.068 * G, .135 * G, .062 * G), .018, aim(f)))
    ft = g('foot')
    P += both(blob('foot_L', an + [0, -an[1] * .4, -.02], (.058 * ft, an[1] * .62, .075 * ft), .04),
              blob('foot_L', (an[0] + .015, .045 * ft, an[2] + .11 * ft), (.068 * ft, .05 * ft, .14 * ft), .05))
    return P


def aim(d):
    """rotation taking +Y onto direction d (keeps Z close to forward)"""
    y = np.asarray(d, F) / np.linalg.norm(d)
    z = np.array([0, 0, 1], F)
    x = np.cross(y, z)
    x /= np.linalg.norm(x)
    z = np.cross(x, y)
    return np.stack([x, y, z], 1).astype(F)


# ------------------------------------------------------------------------------------------------------- TYRANT
def tyrant():
    j = dict(pelvis=(0, .90, -.06), spine=(0, 1.02, -.05), chest=(0, 1.32, .0), neck=(0, 1.66, .18), headc=(0, 1.80, .44),
             shoulder=(.54, 1.55, .02), elbow=(.84, 1.14, -.12), wrist=(.96, .70, .14),
             hip=(.20, .88, -.05), knee=(.33, .49, .12), ankle=(.33, .13, -.08))
    P = body(j, dict(torso=1.5, arm=1.85, fore=2.35, leg=1.62, hand=2.3, neck=2.1, foot=1.7), claws=True)
    hc = np.array(j['headc'])
    # brow, snout and jaw: a heavy skull pushed forward, mouth wide open
    P += [blob('head', hc + [0, .02, -.04], (.17, .155, .19), .05), blob('head', hc + [0, .03, .135], (.085, .055, .10), .03, rot(20)),
          blob('head', hc + [0, -.035, .17], (.098, .05, .085), .025), blob('head', hc + [0, -.185, .11], (.10, .038, .125), .02, rot(24))]
    P += both(blob('head', hc + [.075, .072, .115], (.075, .026, .06), .012, rot(16, 0, 24)),   # angry brow
              blob('head', hc + [.115, -.02, .09], (.045, .05, .075), .018), limb('head', hc + [.13, .0, -.02], hc + [.088, -.165, .06], .05, .036, .03))
    # clawed toes
    for x in (-.06, .01, .08):
        P += both(limb('foot_L', (.34 + x * .8, .055, .10), (.345 + x * 1.3, .045, .20), .042, .034, .02), spike('foot_L', (.345 + x * 1.3, .045, .21), (x, -.12, 1), .085, .028, .01, (0, -.03, 0)))
    # brood sacs and the open core on the back
    r = np.random.default_rng(3)
    for i in range(9):
        a = r.random() * 6.28
        P += [blob('chest', (np.cos(a) * .15, 1.44 + np.sin(a) * .15, -.27 + r.random() * .03), [.055 + r.random() * .04] * 3, .03)]
    teeth = []
    for i in range(6):
        x = (i - 2.5) * .023
        teeth += [spike('head', hc + [x * 1.25, -.070, .235 - abs(x) * .8], (0, -1, .1), .055 + (i in (1, 4)) * .035, .0135, .004),
                  spike('head', hc + [x * 1.25, -.165, .215 - abs(x) * .8], (0, 1, .1), .045 + (i in (0, 5)) * .035, .012, .004)]
    # tentacle stubs of the Hive out of the back
    tent = both(spike('chest', (.22, 1.62, -.22), (.45, 1.0, -.55), .72, .085, .05, (.42, -.52, .10)),
                spike('chest', (.15, 1.30, -.28), (.6, .35, -1), .62, .07, .05, (.30, -.42, .18)))
    P += teeth + tent
    # stone-like carapace, breaks off at 40 % health
    S = [blob('chest', (0, 1.70, -.10), (.36, .22, .30), 0, rot(20))]
    S += both(blob('arm_L', (.60, 1.64, .0), (.29, .24, .28), .0, rot(0, 0, -28)), blob('arm_L', (.72, 1.34, -.05), (.17, .12, .2), 0, rot(0, 0, 30)),
              blob('fore_L', (.99, .95, -.06), (.17, .27, .20), 0, aim((.12, -.44, .26))), blob('chest', (.27, 1.38, -.24), (.14, .24, .16), 0),
              blob('shin_L', (.36, .36, .13), (.14, .21, .14), 0), blob('thigh_L', (.42, .72, .10), (.12, .19, .18), 0),
              blob('chest', (.27, 1.58, .22), (.17, .07, .2), 0, rot(0, 0, -14)))
    S += [blob('head', hc + [0, .15, -.02], (.19, .09, .21), 0), blob('pelvis', (0, .94, -.24), (.17, .14, .12), 0)]
    H = both(spike('arm_L', (.66, 1.74, .02), (.5, 1, -.1), .34, .08, .03, (.05, 0, -.10)), spike('arm_L', (.76, 1.62, -.06), (1, .6, -.3), .28, .07, .03),
             spike('arm_L', (.56, 1.76, -.12), (.2, 1, -.6), .26, .065, .03), spike('fore_L', (.98, 1.04, -.22), (.35, .4, -1), .28, .06, .03, (0, .08, 0)),
             spike('fore_L', (1.04, .86, -.13), (.6, .2, -1), .20, .05, .03), spike('head', hc + [.13, .15, -.04], (.5, .5, -1), .36, .06, .02, (.02, .16, .10)),
             spike('head', hc + [.16, .06, -.06], (1, .1, -.8), .22, .046, .02, (0, .05, .06)), spike('shin_L', (.36, .50, .20), (.1, .5, 1), .10, .045, .03))
    for i, (y, z) in enumerate(((1.86, -.20), (1.72, -.34), (1.18, -.33), (1.04, -.30))):
        H += [spike('chest' if i < 2 else 'spine', (0, y, z + .06), (0, .7, -1), (.26, .28, .16, .12)[i], .06, .03, (0, .05, 0))]
    return dict(name='tyrant', joints=j, body=P, plates=S, horns=H, shell=(-.022, .052), lo=(-1.45, -.02, -1.15), hi=(1.45, 2.45, .95), vox=.0085,
                core=[((0, 1.38, .30), .13), ((0, 1.44, -.32), .15)], bigcrack=.15, tris=30000, tex=2048, tent=tent, teeth=teeth)


# --------------------------------------------------------------------------------------------------- JUGGERNAUT
def juggernaut():
    j = dict(pelvis=(0, .96, -.02), spine=(0, 1.06, -.02), chest=(0, 1.34, .0), neck=(0, 1.70, .05), headc=(0, 1.84, .10),
             shoulder=(.45, 1.58, .0), elbow=(.67, 1.20, -.06), wrist=(.75, .82, .08),
             hip=(.17, .92, -.02), knee=(.25, .52, .06), ankle=(.26, .13, -.05))
    P = body(j, dict(torso=1.42, arm=1.55, fore=1.75, leg=1.45, hand=1.85, neck=1.45, foot=1.6))
    hc = np.array(j['headc'])
    P += [blob('head', hc, (.10, .125, .12), .03)]
    # fitted plates: (bone, shapes, thickness)
    A = []
    plate = lambda *shapes, t=(.012, .055): A.append((list(shapes), t))
    b2 = lambda *a, **k: both(box(*a, **k))
    # cuirass: chest halves, belly lames, back
    plate(*b2('chest', (.165, 1.46, .20), (.150, .135, .22), .03, R=rot(0, 0, -6)))
    plate(box('chest', (0, 1.245, .20), (.27, .062, .24), .02), t=(.012, .048))
    plate(box('spine', (0, 1.125, .20), (.24, .046, .24), .02), t=(.012, .042))
    plate(box('spine', (0, 1.025, .20), (.21, .042, .24), .02), t=(.012, .036))
    plate(box('chest', (0, 1.42, -.22), (.30, .20, .20), .04), t=(.012, .07))
    plate(box('spine', (0, 1.13, -.20), (.24, .07, .2), .02))
    plate(box('pelvis', (0, .945, 0), (.40, .034, .4), .01), t=(.02, .062))
    plate(*b2('pelvis', (.0, .83, .22), (.10, .10, .16), .03))
    # collar
    A.append(([tube('chest', (0, 1.63, .04), (0, 1.77, .075), .215, hole=.0)], 'collar'))
    # shoulders: three overlapping lames
    for i, (y, o) in enumerate(((1.655, .47), (1.545, .535), (1.44, .575))):
        plate(*b2('arm_L', (o + .03, y + (.13 if i == 0 else 0), 0), (.23 - i * .012, .062 + (.13 if i == 0 else 0), .26), .02, R=rot(0, 0, -30 + i * 6)), t=(.018, .105 - i * .024))
    # arms
    plate(*b2('fore_L', (.71, 1.01, .0), (.19, .135, .20), .03, R=aim((.08, -.38, .14))), t=(.012, .05))
    plate(*b2('fore_L', (.67, 1.19, -.15), (.085, .07, .09), .03), t=(.01, .055))
    plate(*b2('hand_L', (.785, .735, .125), (.13, .07, .15), .02, R=aim((.08, -.38, .14))), t=(.008, .032))
    # legs
    plate(*b2('thigh_L', (.25, .73, .11), (.15, .13, .16), .03, R=aim((.08, -.4, .08))), t=(.012, .052))
    plate(*b2('shin_L', (.25, .53, .16), (.085, .075, .12), .03), t=(.01, .062))
    plate(*b2('shin_L', (.258, .315, .06), (.13, .125, .14), .03), t=(.012, .05))
    plate(*b2('foot_L', (.27, .06, .05), (.17, .10, .42), .03), t=(.008, .036))
    # add-ons, plain solids
    X = [blob('head', hc + [0, .02, -.005], (.150, .165, .172), 0)]
    cut = [box('head', hc + [0, .0, .17], (.105, .040, .10), .03), box('head', hc + [0, -.20, 0], (.3, .07, .3), .01)]
    ridge = [box('head', hc + [0, .165, -.02], (.018, .03, .13), .01, R=rot(-4)), box('head', hc + [0, -.085, .150], (.055, .045, .045), .02)]
    ridge += both(tube('head', hc + [.045, -.08, .15], hc + [.075, -.10, .215], .032, hole=.02), box('head', hc + [.145, -.01, .0], (.022, .055, .05), .012))
    # power pack and two thruster stacks
    pack = [box('chest', (0, 1.46, -.36), (.19, .19, .085), .03), box('chest', (0, 1.22, -.31), (.13, .07, .07), .02)]
    pack += both(tube('chest', (.20, 1.46, -.37), (.29, 1.94, -.46), .096, hole=.072), tube('chest', (.235, 1.645, -.405), (.25, 1.70, -.417), .114),
                 tube('chest', (.283, 1.90, -.453), (.292, 1.96, -.465), .116, hole=.074), limb('chest', (.15, 1.30, -.42), (.22, 1.50, -.42), .022, .022),
                 limb('chest', (.10, 1.36, -.45), (.10, 1.58, -.45), .028, .028))
    slats = both(*[tube('chest', np.array((.20, 1.46, -.37)) + np.array((.09, .48, -.09)) * t, np.array((.20, 1.46, -.37)) + np.array((.09, .48, -.09)) * (t + .035), .1005) for t in (.55, .64, .73, .82)])
    # kit: pouches, straps, rivets
    kit = both(box('pelvis', (.20, .925, .235), (.052, .062, .035), .012), box('pelvis', (.30, .915, .10), (.03, .07, .06), .012),
               box('thigh_L', (.375, .74, .04), (.028, .085, .055), .012, R=rot(0, 0, 8)))
    kit += [box('chest', (.13, 1.40, .315), (.05, .035, .022), .01), box('pelvis', (0, .945, .285), (.05, .036, .016), .008)]
    riv = []
    for x, y in ((.06, 1.56), (.27, 1.56), (.06, 1.37), (.28, 1.38), (.17, 1.575)):
        riv += both(limb('chest', (x, y, .10), (x, y, .60), .0125, .0125))
    return dict(name='juggernaut', joints=j, body=P, armor=A, helm=(X, cut), ridge=ridge, solids=pack + kit, slats=slats, rivets=riv,
                lo=(-1.0, -.02, -.70), hi=(1.0, 2.12, .60), vox=.0068, core=[], tris=30000, tex=2048,
                glow=[('visor', hc + [0, 0, .11], (.10, .034, .06)), ])


# ------------------------------------------------------------------------------------------------------- PLATED
def plated():
    j = dict(pelvis=(0, .93, -.02), spine=(0, 1.02, -.02), chest=(0, 1.27, .0), neck=(0, 1.55, .06), headc=(0, 1.69, .11),
             shoulder=(.31, 1.45, .0), elbow=(.46, 1.14, -.05), wrist=(.53, .84, .06),
             hip=(.14, .89, -.02), knee=(.20, .50, .04), ankle=(.21, .11, -.05))
    P = body(j, dict(torso=1.06, arm=1.05, leg=1.06, hand=1.08, neck=1.05, foot=1.15))
    hc = np.array(j['headc'])
    P += [blob('head', hc, (.092, .12, .11), .03), blob('spine', (0, 1.08, .10), (.17, .14, .12), .06)]
    A = []
    plate = lambda *shapes, t=(.008, .036): A.append((list(shapes), t))
    b2 = lambda *a, **k: both(box(*a, **k))
    # scrap plates, bolted on crooked and not matching left to right
    plate(box('chest', (.13, 1.40, .18), (.120, .095, .18), .012, R=rot(0, 0, 9)))
    plate(box('chest', (-.12, 1.37, .18), (.115, .125, .18), .012, R=rot(0, 0, -7)), t=(.01, .046))
    plate(box('chest', (.07, 1.215, .18), (.13, .065, .18), .012, R=rot(0, 0, -14)), t=(.01, .040))
    plate(box('spine', (-.11, 1.12, .18), (.08, .075, .18), .012, R=rot(0, 0, 18)))
    plate(box('chest', (.10, 1.36, -.18), (.12, .16, .16), .012, R=rot(0, 0, -6)))
    plate(box('chest', (-.12, 1.32, -.18), (.11, .17, .16), .012, R=rot(0, 0, 8)), t=(.01, .046))
    plate(box('pelvis', (0, .915, 0), (.3, .026, .3), .008), t=(.012, .034))
    for s in (1, -1):
        S = '_L' if s > 0 else '_R'
        for i, (y, o) in enumerate(((1.52, .33), (1.42, .385), (1.33, .42))):
            plate(box('arm' + S, ((o + .02) * s, y + (.10 if i == 0 else 0), 0), (.155, .050 + (.10 if i == 0 else 0), .18), .012, R=rot(0, 0, s * (-34 + i * 8) + (i - 1) * 5)), t=(.012, .072 - i * .014))
        a = np.array((.07 * s, -.30, .11))
        plate(box('fore' + S, (.50 * s, .98, .01), (.12, .105, .14), .012, R=aim(a)), t=(.008, .032 + (s > 0) * .012))
        plate(box('thigh' + S, (.21 * s, .70, .09), (.11, .115, .12), .012, R=rot(0, 0, 6)), t=(.008, .034))
        plate(box('shin' + S, (.205 * s, .30, .07), (.10, .13, .10), .012, R=rot(0, 0, -4)), t=(.008, .036))
        plate(box('foot' + S, (.21 * s, .05, .04), (.13, .085, .34), .02), t=(.006, .022))
    X = [blob('head', hc + [0, .02, -.005], (.118, .142, .14), 0)]
    cut = [box('head', hc + [0, .012, .14], (.080, .019, .08), .012), box('head', hc + [0, -.165, 0], (.3, .055, .3), .01), box('head', hc + [0, -.08, .15], (.006, .07, .06), .002)]
    ridge = [box('head', hc + [.0, .05, .132], (.09, .012, .014), .005, R=rot(-16)), box('head', hc + [.09, .06, .07], (.045, .05, .012), .006, R=rot(-20, 50, 10))]
    kit = both(limb('chest', (.13, 1.545, .085), (.15, 1.30, .205), .017, .017, .0), limb('chest', (.13, 1.545, -.08), (.13, 1.25, -.19), .017, .017, .0))
    riv = []
    for x, y in ((.05, 1.46), (.21, 1.45), (.20, 1.33), (-.04, 1.46), (-.20, 1.45), (-.21, 1.28), (-.03, 1.29), (.16, 1.20), (-.02, 1.24)):
        riv += [limb('chest', (x, y, .05), (x, y, .5), .009, .009)]
    return dict(name='plated', joints=j, body=P, armor=A, helm=(X, cut), ridge=ridge, solids=kit, slats=[], rivets=riv,
                lo=(-.80, -.02, -.42), hi=(.80, 1.92, .48), vox=.0058, core=[], tris=12000, tex=1024,
                glow=[('visor', hc + [0, .01, .085], (.075, .02, .03))])


# ---------------------------------------------------------------------------- parts worn by the ordinary bodies
def parts():
    """Worn by the scanned walking infected. Origin = the bone they hang on, axes as above."""
    r = np.random.default_rng(5)
    out = {}
    # bloater: swollen gut with blisters
    g = [blob('p', (0, 0, .03), (.235, .245, .215), .05), blob('p', (0, -.10, .06), (.21, .17, .20), .06), blob('p', (.02, .19, .02), (.17, .12, .13), .07)]
    for i in range(26):
        a, b = r.uniform(-1.3, 1.3), r.uniform(-.9, .9)
        s = r.uniform(.018, .052)
        g.append(blob('p', (np.sin(a) * .22 * np.cos(b), np.sin(b) * .22, .03 + np.cos(a) * np.cos(b) * .20), (s, s, s), .02))
    out['belly'] = dict(prims=g, lo=(-.34, -.36, -.26), hi=(.34, .38, .34), kind='sac')
    # brood mother: one taut womb, three small bodies pressed against the skin
    g = [blob('p', (0, -.03, .05), (.225, .26, .235), .05)]
    on = lambda x, y, o: (x, y, .05 + .235 * np.sqrt(max(0.05, 1 - (x / .225) ** 2 - ((y + .03) / .26) ** 2)) + o)
    for cx, cy, a in ((-.085, .085, 20), (.09, .0, -35), (-.04, -.135, 80)):
        R = rot(0, 0, a)
        at = lambda x, y, o: on(cx + R[0, 0] * x + R[0, 1] * y, cy + R[1, 0] * x + R[1, 1] * y, o)
        g += [blob('p', at(0, .058, .004), (.036, .036, .030), .012), blob('p', at(.012, 0, 0), (.036, .054, .028), .015, R),
              limb('p', at(0, .02, .012), at(-.05, .015, .008), .012, .010, .01), limb('p', at(0, -.04, .006), at(-.055, -.03, .006), .016, .012, .012),
              limb('p', at(-.055, -.03, .006), at(-.03, -.075, .004), .012, .010, .01)]
    out['womb'] = dict(prims=g, lo=(-.32, -.36, -.26), hi=(.32, .32, .36), kind='womb')
    # spitter: cluster of acid sacs from the neck down one shoulder
    g = [blob('p', (.03, .08, -.13), (.135, .14, .125), .05), blob('p', (-.10, .10, -.10), (.10, .11, .10), .04), blob('p', (.15, .13, -.05), (.10, .105, .095), .04)]
    for i in range(22):
        a, b = r.uniform(0, 6.28), r.uniform(-.4, 1.5)
        s = r.uniform(.022, .055)
        g.append(blob('p', (.03 + np.cos(a) * .17 * np.cos(b), .09 + np.sin(b) * .15, -.10 + np.sin(a) * .13 * np.cos(b)), (s, s, s), .015))
    out['sacs'] = dict(prims=g, lo=(-.32, -.16, -.36), hi=(.36, .36, .16), kind='sac')
    # riot kit
    X = [blob('p', (0, .02, -.005), (.128, .142, .150), 0)]
    out['helmet'] = dict(prims=X, inner=.018, cut=[box('p', (0, -.06, .15), (.095, .085, .12), .03), box('p', (0, -.175, 0), (.3, .085, .3), .02)],
                         add=both(box('p', (.118, .0, .05), (.014, .028, .028), .008)) + [box('p', (0, .062, .150), (.105, .012, .018), .006)],
                         lo=(-.18, -.15, -.2), hi=(.18, .2, .22), kind='metal', shards=3, tris=900)
    g = [blob('p', (0, 0, 0), (.205, .30, .165), 0)]
    out['vest'] = dict(prims=g, inner=.03, cut=[box('p', (0, .30, 0), (.10, .10, .3), .03), box('p', (0, -.33, 0), (.4, .08, .4), .01)] + both(blob('p', (.235, .10, 0), (.085, .13, .12), 0)),
                       add=[box('p', (0, .05, .155), (.115, .10, .022), .012), box('p', (0, .04, -.150), (.13, .14, .022), .012), box('p', (-.075, -.10, .165), (.032, .042, .024), .008),
                            box('p', (.0, -.10, .172), (.032, .042, .024), .008), box('p', (.075, -.10, .165), (.032, .042, .024), .008)] + both(box('p', (.13, .22, .0), (.035, .02, .13), .012)),
                       lo=(-.3, -.34, -.26), hi=(.3, .34, .28), kind='metal', shards=0, tris=1600)
    # curved ballistic shield with a view slot; stands in front of the bearer
    big = tube('p', (0, -.60, -.62), (0, .60, -.62), .66)
    g = [Prim(lambda p: np.maximum(big.fn(p), box('p', (0, 0, .05), (.29, .56, .2), .05).fn(p)), (-.3, -.57, -.2), (.3, .57, .08), 'p', 0)]
    out['shield'] = dict(prims=g, inner=.022, open=True, cut=[box('p', (0, .30, .0), (.15, .055, .3), .02)],
                         add=[box('p', (0, .365, .036), (.18, .014, .016), .006), box('p', (0, .235, .036), (.18, .014, .016), .006), box('p', (0, -.12, .037), (.20, .05, .010), .008),
                              limb('p', (-.09, -.05, -.05), (.09, -.05, -.05), .016, .016)] + both(limb('p', (.262, -.50, -.03), (.262, .50, -.03), .018, .018), box('p', (.09, -.05, -.01), (.012, .02, .045), .005)),
                         lo=(-.34, -.62, -.12), hi=(.34, .62, .12), kind='metal', shards=9, tris=1400)
    return out
