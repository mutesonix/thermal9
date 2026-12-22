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
    # hide grown into scales, torn off at 40 % health
    A = []
    A.append(pad([blob('chest', (0, 1.70, -.10), (.36, .22, .30), 0, rot(20))], (0, -.35, -1), .105, .13, .026, .022))
    A += pair([blob('arm_L', (.60, 1.64, .0), (.29, .24, .28), 0, rot(0, 0, -28))], (.75, -.7, 0), .105, .13, .028, .026)
    A += pair([blob('arm_L', (.74, 1.32, -.05), (.17, .14, .2), 0, rot(0, 0, 30))], (.5, -1, 0), .085, .11, .024, .016)
    A += pair([blob('fore_L', (.99, .95, -.06), (.17, .27, .20), 0, aim((.12, -.44, .26)))], (.12, -.44, .26), .08, .105, .024, .018)
    A += pair([blob('chest', (.27, 1.38, -.24), (.16, .24, .16), 0)], (.2, -1, 0), .095, .12, .026, .02)
    A += pair([blob('shin_L', (.36, .36, .13), (.14, .21, .14), 0)], (0, -1, -.3), .07, .09, .022, .016)
    A += pair([blob('thigh_L', (.42, .72, .10), (.13, .19, .18), 0)], (.15, -1, 0), .08, .105, .024, .016)
    A += pair([blob('chest', (.27, 1.58, .22), (.17, .09, .2), 0, rot(0, 0, -14))], (.3, -1, 0), .075, .095, .022, .012)
    A.append(pad([blob('head', hc + [0, .15, -.02], (.19, .10, .21), 0)], (0, .25, -1), .055, .075, .020, .014))
    A.append(pad([blob('pelvis', (0, .94, -.24), (.20, .16, .12), 0)], (0, -1, 0), .08, .10, .022, .016))
    H = both(spike('arm_L', (.66, 1.74, .02), (.5, 1, -.1), .34, .08, .03, (.05, 0, -.10)), spike('arm_L', (.76, 1.62, -.06), (1, .6, -.3), .28, .07, .03),
             spike('arm_L', (.56, 1.76, -.12), (.2, 1, -.6), .26, .065, .03), spike('fore_L', (.98, 1.04, -.22), (.35, .4, -1), .28, .06, .03, (0, .08, 0)),
             spike('fore_L', (1.04, .86, -.13), (.6, .2, -1), .20, .05, .03), spike('head', hc + [.13, .15, -.04], (.5, .5, -1), .36, .06, .02, (.02, .16, .10)),
             spike('head', hc + [.16, .06, -.06], (1, .1, -.8), .22, .046, .02, (0, .05, .06)), spike('shin_L', (.36, .50, .20), (.1, .5, 1), .10, .045, .03))
    for i, (y, z) in enumerate(((1.86, -.20), (1.72, -.34), (1.18, -.33), (1.04, -.30))):
        H += [spike('chest' if i < 2 else 'spine', (0, y, z + .06), (0, .7, -1), (.26, .28, .16, .12)[i], .06, .03, (0, .05, 0))]
    return dict(name='tyrant', joints=j, body=P, armor=A, horns=H, chunk=.0024, tone=.25, lo=(-1.45, -.02, -1.15), hi=(1.45, 2.45, .95), vox=.0085,
                core=[((0, 1.38, .30), .13), ((0, 1.44, -.32), .15)], bigcrack=.15, tris=30000, tex=2048, tent=tent, teeth=teeth)


# --------------------------------------------------------------------------------------------------- JUGGERNAUT
def pad(shapes, flow, w, L, t, keel=0.0, **k):
    """one breakable patch of hide. flow: where the scale tips point; w, L: half width and length of a scale"""
    return dict(pad=shapes, flow=flow, w=w, L=L, t=t, keel=keel, **k)


def pair(shapes, flow, *a, **k):
    return [pad(shapes, flow, *a, **k), pad([q.mirror() for q in shapes], (-flow[0], *flow[1:]), *a, **k)]


def juggernaut():
    """A wall-breaker: hunched, a ram of horn for a forehead, pangolin scales over everything that faces a gun."""
    j = dict(pelvis=(0, .96, -.02), spine=(0, 1.06, -.03), chest=(0, 1.34, .0), neck=(0, 1.62, .16), headc=(0, 1.71, .35),
             shoulder=(.45, 1.56, .02), elbow=(.67, 1.18, -.06), wrist=(.75, .80, .10),
             hip=(.17, .92, -.02), knee=(.25, .52, .06), ankle=(.26, .13, -.05))
    P = body(j, dict(torso=1.46, arm=1.6, fore=1.95, leg=1.5, hand=1.9, neck=1.9, foot=1.6), claws=True)
    hc = np.array(j['headc'])
    P += [blob('chest', (0, 1.60, -.10), (.30, .20, .20), .10), blob('spine', (0, 1.13, .12), (.24, .17, .17), .08)]   # hump, gut
    P += [blob('head', hc + [0, .03, -.03], (.135, .125, .15), .04), blob('head', hc + [0, -.03, .10], (.090, .060, .085), .03),
          blob('head', hc + [0, -.125, .06], (.088, .036, .115), .02, rot(16))]
    P += both(blob('head', hc + [.062, .040, .105], (.060, .024, .045), .012, rot(14, 0, 20)), blob('head', hc + [.10, -.045, .03], (.038, .062, .06), .02))
    for x in (-.06, .01, .08):
        P += both(limb('foot_L', (.27 + x * .8, .055, .12), (.275 + x * 1.2, .045, .22), .042, .034, .02), spike('foot_L', (.275 + x * 1.2, .045, .23), (x, -.12, 1), .07, .026, .01, (0, -.03, 0)))
    teeth = []
    for i in range(6):
        x = (i - 2.5) * .021
        teeth += [spike('head', hc + [x, -.118, .160 - abs(x) * .8], (0, 1, .15), .040 + (i in (0, 5)) * .045, .0125, .004)]
        teeth += [spike('head', hc + [x, -.060, .172 - abs(x) * .8], (0, -1, .1), .032, .011, .004)]
    mouth = [blob('head', hc + [0, -.085, .125], (.066, .026, .09), 0, rot(8))]
    b = lambda bone, c, r, R=None: blob(bone, c, r, 0, R)
    fore, thigh, shin = (.08, -.38, .16), (.08, -.40, .08), (.01, -.39, -.11)
    A = []
    # shoulders: a dome of big scales, then the sleeve below it
    A += pair([b('arm_L', (.50, 1.70, .02), (.27, .17, .29), rot(0, 0, -30))], (.8, -.6, 0), .092, .115, .026, .020)
    A += pair([b('arm_L', (.64, 1.45, .0), (.18, .15, .25), rot(0, 0, 22))], (.5, -.85, 0), .080, .105, .024, .014)
    # hump and back, three rows of shedding
    A.append(pad([b('chest', (0, 1.72, -.10), (.30, .17, .27))], (0, -.3, -1), .095, .115, .026, .022))
    A += pair([b('chest', (.17, 1.42, -.28), (.17, .20, .20))], (.12, -1, 0), .090, .115, .026, .020)
    A.append(pad([b('spine', (0, 1.13, -.22), (.27, .13, .17))], (0, -1, 0), .082, .105, .024, .016))
    # breast and belly: broad flat bands like a crocodile
    A += pair([b('chest', (.17, 1.47, .22), (.17, .13, .17), rot(0, 0, -8))], (.10, -1, 0), .080, .082, .022, .008)
    A.append(pad([b('chest', (0, 1.27, .24), (.25, .085, .17))], (0, -1, 0), .125, .062, .020, 0, lift=4))
    A.append(pad([b('spine', (0, 1.09, .24), (.24, .085, .17))], (0, -1, 0), .120, .060, .020, 0, lift=4))
    A += pair([b('pelvis', (.21, .93, .06), (.17, .11, .22))], (.2, -1, 0), .076, .095, .022, .012)
    A.append(pad([b('pelvis', (0, .92, -.20), (.22, .13, .14))], (0, -1, 0), .080, .100, .022, .014))
    # limbs: the outer side only, the inside stays bare
    A += pair([b('fore_L', (.78, 1.00, -.02), (.15, .21, .20), aim(fore))], fore, .070, .095, .022, .015)
    A += pair([b('hand_L', (.82, .72, .12), (.09, .08, .11), aim(fore))], fore, .040, .055, .015, .008)
    A += pair([b('thigh_L', (.32, .74, .08), (.15, .17, .20), aim(thigh))], thigh, .080, .092, .022, .012)
    A += pair([b('shin_L', (.27, .52, .16), (.11, .085, .12))], (0, -1, .1), .055, .070, .022, .016)
    A += pair([b('shin_L', (.28, .32, .05), (.13, .14, .15))], shin, .060, .080, .020, .014)
    # skull: ram plate in front, a cape of scales over the nape
    A.append(pad([b('head', hc + [0, .115, .075], (.135, .085, .105), rot(28))], (0, 1, -.35), .055, .070, .030, .012, skin=(-.010, .034), lift=5))
    A.append(pad([b('head', hc + [0, .10, -.14], (.19, .13, .14))], (0, .1, -1), .062, .085, .022, .014))
    H = both(spike('head', hc + [.060, .135, .115], (.35, .55, 1), .20, .042, .02, (.02, .09, -.02)), spike('head', hc + [.125, .07, -.01], (1, .15, .1), .20, .036, .02, (-.02, .03, .13)),
             spike('arm_L', (.56, 1.83, .02), (.55, 1, -.1), .20, .055, .03, (.03, 0, -.05)), spike('arm_L', (.66, 1.74, -.10), (.9, .7, -.5), .17, .048, .03),
             spike('fore_L', (.76, 1.10, -.17), (.35, .15, -1), .19, .046, .03, (0, .06, 0)), spike('shin_L', (.262, .55, .185), (.05, .35, 1), .08, .040, .03))
    for i, (y, z) in enumerate(((1.80, -.14), (1.68, -.30), (1.52, -.37), (1.34, -.36), (1.17, -.31), (1.02, -.26))):
        H += [spike('chest' if i < 4 else 'spine', (0, y, z + .05), (0, .65, -1), (.17, .22, .21, .17, .13, .10)[i], .055, .03, (0, .04, 0))]
    return dict(name='juggernaut', joints=j, body=P, armor=A, horns=H, teeth=teeth, mouth=mouth, skin=.02, tone=.235, chunk=.0013,
                eyes=[((s * .056, .012, .125), .020) for s in (1, -1)], throat=((0, -.085, .12), (.075, .045, .08)),
                lo=(-1.05, -.02, -.70), hi=(1.05, 2.15, .82), vox=.0068, core=[], tris=36000, tex=2048)


# ------------------------------------------------------------------------------------------------------- PLATED
def plated():
    """An ordinary man whose skin has turned to scales, thicker and further along on the left side."""
    j = dict(pelvis=(0, .93, -.02), spine=(0, 1.02, -.02), chest=(0, 1.27, .0), neck=(0, 1.55, .06), headc=(0, 1.69, .11),
             shoulder=(.31, 1.45, .0), elbow=(.46, 1.14, -.05), wrist=(.53, .84, .06),
             hip=(.14, .89, -.02), knee=(.20, .50, .04), ankle=(.21, .11, -.05))
    P = body(j, dict(torso=1.06, arm=1.05, leg=1.06, hand=1.08, neck=1.05, foot=1.15))
    hc = np.array(j['headc'])
    P += [blob('head', hc + [0, .025, -.01], (.082, .100, .100), .03), blob('head', hc + [0, -.045, .045], (.058, .062, .055), .03), blob('spine', (0, 1.08, .10), (.17, .14, .12), .06),
          blob('head', hc + [0, -.098, .062], (.046, .024, .042), .015), blob('head', hc + [0, -.005, .098], (.014, .026, .018), .012),
          blob('arm_L', (.35, 1.47, .0), (.15, .13, .15), .05)]
    P += both(blob('head', hc + [.034, .036, .083], (.032, .013, .018), .01, rot(0, 0, 12)), blob('head', hc + [.052, -.022, .062], (.020, .018, .026), .012))
    teeth = []
    for i in range(6):
        x = (i - 2.5) * .0125
        teeth += [limb('head', hc + [x, -.052, .098 - abs(x) * .7], hc + [x, -.066, .099 - abs(x) * .7], .0068, .005, 0),
                  limb('head', hc + [x, -.088, .092 - abs(x) * .7], hc + [x, -.076, .094 - abs(x) * .7], .0066, .005, 0)]
    mouth = [blob('head', hc + [0, -.071, .088], (.036, .017, .040), 0)] + both(blob('head', hc + [.034, .012, .096], (.019, .012, .018), 0))
    b = lambda bone, c, r, R=None: blob(bone, c, r, 0, R)
    A = []
    one = lambda *a, **k: A.append(pad(*a, **k))
    # the bad side
    one([b('arm_L', (.36, 1.56, .0), (.20, .14, .21), rot(0, 0, -30))], (.8, -.6, 0), .064, .082, .021, .015)
    one([b('arm_L', (.45, 1.36, .0), (.13, .12, .17), rot(0, 0, 20))], (.45, -1, 0), .056, .074, .019, .010)
    one([b('fore_L', (.53, .99, .0), (.12, .16, .14), aim((.07, -.30, .11)))], (.07, -.30, .11), .050, .068, .018, .010)
    one([b('hand_L', (.57, .78, .08), (.05, .06, .07))], (.07, -.30, .11), .026, .036, .010, .004)
    one([b('chest', (.14, 1.40, .17), (.15, .12, .13), rot(0, 0, -10))], (.1, -1, 0), .054, .068, .018, .008)
    one([b('chest', (.11, 1.41, -.17), (.17, .19, .13))], (.1, -1, 0), .060, .078, .020, .012)
    # the other side: patches
    one([b('arm_R', (-.36, 1.53, .0), (.16, .11, .17), rot(0, 0, 32))], (-.8, -.6, 0), .054, .072, .018, .010)
    one([b('chest', (-.12, 1.35, .17), (.12, .10, .13), rot(0, 0, 24))], (-.2, -1, 0), .050, .062, .017, .006)
    one([b('chest', (-.13, 1.30, -.17), (.14, .15, .13))], (-.1, -1, 0), .056, .072, .018, .010)
    one([b('fore_R', (-.53, 1.03, .0), (.10, .11, .13), aim((-.07, -.30, .11)))], (-.07, -.30, .11), .044, .060, .016, .008)
    one([b('spine', (.03, 1.14, .18), (.15, .09, .12), rot(0, 0, -24))], (-.2, -1, 0), .052, .055, .015, .004)
    one([b('pelvis', (.03, .97, -.14), (.17, .11, .12))], (0, -1, 0), .054, .068, .017, .008)
    one([b('thigh_L', (.25, .72, .07), (.11, .14, .14))], (.05, -1, .1), .052, .070, .017, .008)
    one([b('shin_L', (.215, .33, .06), (.10, .15, .11))], (0, -1, -.2), .044, .060, .016, .008)
    # scalp and one cheek
    one([b('head', hc + [.030, .075, -.035], (.090, .095, .120), rot(0, 0, -22))], (.35, -.1, -1), .033, .040, .012, .007, lift=7)
    one([b('head', hc + [.075, -.015, .02], (.034, .055, .055))], (.1, -.4, -1), .026, .034, .011, .004)
    H = [spike('arm_L', (.40, 1.625, .0), (.5, 1, -.1), .15, .034, .02, (.03, 0, -.03)), spike('arm_L', (.47, 1.56, -.07), (1, .7, -.5), .12, .028, .02),
         spike('fore_L', (.515, 1.07, -.10), (.3, .2, -1), .11, .026, .02, (0, .03, 0)), spike('chest', (.06, 1.50, -.17), (.2, .7, -1), .12, .030, .02),
         spike('chest', (.05, 1.36, -.19), (.2, .5, -1), .10, .028, .02)]
    return dict(name='plated', joints=j, body=P, armor=A, horns=H, teeth=teeth, mouth=mouth, skin=.09, tone=.245, chunk=.0005, trousers=True,
                eyes=[((s * .034, .012, .080), .015) for s in (1, -1)], throat=((0, -.071, .075), (.04, .02, .04)),
                lo=(-.80, -.02, -.46), hi=(.84, 1.95, .48), vox=.0055, core=[], tris=16000, tex=1024)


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
