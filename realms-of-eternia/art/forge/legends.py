"""The level 200 weapons: one for every skill, each built from the things that skill works with."""
from .core import *
from .gear import tier, wood, blade, edge_rows, guard, grip, glow_strip, haft, leather, gem_mat, HALF

cos, sin, pi = math.cos, math.sin, math.pi


def shine(c, s=4.5):
    return mat('#ffffff', 0, .3, emit=c, emit_s=s, dirt=0)


def gold():
    return mat('#e3b04a', 1, .2, wear='#fff2c4', bump=[('scratch', 13, .1)])


def dark():
    return mat('#2a2630', 1, .3, wear='#9a94b0', bump=[('scratch', 13, .12)])


def curl(pts, r, m, n=24, end=.12, seg=10, flat=1.0):
    return tube(spline(pts, n), lambda t: r * (1 - (1 - end) * t), m, seg, flat=flat)


def leaf(m, s=.2, **kw):
    return plate(spline([(0, 0), (.32 * s, .4 * s), (.26 * s, .8 * s), (0, 1.25 * s), (-.26 * s, .8 * s), (-.32 * s, .4 * s)], 24, True), .035 * s + .01, m, .004, 1, **kw)


def feather(m, L=.8, w=.13, **kw):
    return plate(spline([(0, 0), (w * .8, L * .25), (w, L * .6), (w * .3, L), (-w * .5, L * .7), (-w * .55, L * .25)], 30, True), .035, m, .01, 1, **kw)


def collar(m, z, r=.09, h=.05):
    lathe([(r * .6, -h), (r, -h * .7), (r, h * .7), (r * .6, h)], m, 24, loc=(0, 0, z))


def motes(m, pts, r=.035):
    for x, z in pts:
        ball(r, m, 12, 8, loc=(x, -.1, z))


def two_sided(fn):
    for s in (-1, 1):
        fn(s)


# ------------------------------------------------------------------ gathering
def rootsunder():
    """woodcutting: an axe that grew"""
    M = tier('celestial'); g = shine('#8dff5a'); w = wood('world'); lf = mat('#5fae3a', 0, .45, '#3c7a2a', 5, sss=.2, coat=.3)
    haft(M, -1.35, 1.2, .062, m=w)
    for q in range(3):
        tube(spline([(.09 * cos(t * 9 + q * 2.1), .09 * sin(t * 9 + q * 2.1), -1.0 + 1.75 * t) for t in np.linspace(0, 1, 16)], 60), .024, w, 8)
    o = [(.05, .2), (.28, .22), (.42, .72), (.74, .62), (.95, .1), (.86, -.34), (.56, -.66), (.36, -.2), (.05, -.16)]
    two_sided(lambda s: (plate([(s * x * (1 if s > 0 else .78), z * (1 if s > 0 else .8) + .8) for x, z in (o if s > 0 else o[::-1])], .12, M['m'], .05, 1, smooth=20),
                         curl([(s * .1, -.07, .8), (s * .35, -.09, .95), (s * .55, -.08, .8), (s * .6, -.07, 1.05)], .03, g)))
    gem(.13, .1, g, loc=(0, -.12, .8)); collar(gold(), .5); collar(gold(), 1.08)
    for q, (x, z, a) in enumerate([(.12, 1.25, -.5), (-.12, 1.22, .5), (0, 1.3, 0), (.14, .3, -1.1), (-.13, .05, 1.1), (.13, -.35, -1.0)]):
        leaf(lf, .3, loc=(x, -.05, z), rot=(0, -a, 0))


def deepheart():
    """mining: the mountain's own pick"""
    M = tier('runic'); g = shine('#5fd8ff')
    haft(M, -1.3, 1.05, .066)
    p = spline([(-1.12, 0, .42), (-.62, 0, .9), (0, 0, 1.05), (.62, 0, .9), (1.12, 0, .42)], 50)
    tube(p, lambda t: .02 + .14 * sin(pi * t) ** .6, M['m'], 4, 20, flat=.8)
    tube([(x * .82, -.1, z + .03) for x, _, z in p[6:-6]], .02, g, 6)
    cm = mat('#7fe0ff', 0, .05, trans=.5, coat=1, emit='#4fc8ff', emit_s=1.4)
    for q, (x, a, h) in enumerate([(0, 0, .75), (.22, .45, .52), (-.22, -.45, .52), (.4, .8, .32), (-.4, -.8, .32)]):
        crystal(.1, h, cm, 6, .4, q, loc=(x, 0, 1.0), rot=(0, a, 0))
    box((.34, .3, .36), M['t'], .05, loc=(0, 0, 1.0)); gem(.14, .1, g, loc=(0, -.17, 1.0))
    collar(gold(), .68, .11)


def leviathan():
    """fishing: a trident with the tide still on it"""
    M = tier('tide'); g = shine('#4fffe0'); w = mat('#e8e2d0', 0, .4, '#b8b090', 5, wear='#fff', bump=[('noise', 12, .4)])
    haft(M, -1.6, .75, .058, m=wood('willow'))
    for s, L in ((0, 1.25), (-1, .95), (1, .95)):
        blade([(z + .72 + (0 if s == 0 else .12), a * .5, b * .5) for z, a, b in edge_rows(L, .2, 'barbed', n=40, tip=.3)] if s == 0 else [(z + .85, a * .45 + s * (.5 + .1 * sin(z * 3)), b * .45 + s * (.5 + .1 * sin(z * 3))) for z, a, b in edge_rows(L, .2, 'taper', n=40, tip=.3)], w, .05, .3)
    two_sided(lambda s: curl([(0, 0, .55), (s * .3, 0, .5), (s * .52, 0, .7), (s * .5, 0, .95)], .1, M['m'], end=.6))
    two_sided(lambda s: curl([(s * .08, 0, .5), (s * .42, 0, .3), (s * .5, 0, .06), (s * .34, 0, .0)], .055, M['t']))
    ball(.16, mat('#eafffb', .1, .12, coat=1, emit='#50ffe0', emit_s=.9), loc=(0, -.08, .62)); collar(M['t'], .4, .11); collar(M['t'], -.5, .1)
    motes(g, [(.75, 1.25), (-.8, 1.0), (.85, .6), (-.62, .4), (.3, 1.75)], .04)


def briarwake():
    """foraging: a bow of living briar in flower"""
    v = mat('#4a6a30', 0, .5, '#2f4822', 5, wear='#a8c870', bump=[('grain', 4, .5)]); th = mat('#c8a070', 0, .4); g = shine('#ff8ad8')
    H, D = 1.35, .62
    p = spline([(-.2, 0, H), (.12, 0, H * .85), (.55, 0, H * .45), (D, 0, 0), (.55, 0, -H * .45), (.12, 0, -H * .85), (-.2, 0, -H)], 80)
    for k in range(3):
        tube([(x + .05 * cos(i * .33 + k * 2.1), .05 * sin(i * .33 + k * 2.1), z) for i, (x, y, z) in enumerate(p)], lambda t: .02 + .035 * sin(pi * t) ** .7, v, 10)
    tube([(p[0][0], 0, H), (p[-1][0], 0, -H)], .011, g, 6)
    for i in range(6, 76, 7):
        x, _, z = p[i]; cone(.028, 0, .17, th, 6, loc=(x + .05, -.02, z), rot=(0, HALF - z * .5, 0))
    pet = mat('#ff7ac0', 0, .5, '#ffd0ea', 4, sss=.3); lf = mat('#6fbf40', 0, .45, sss=.2)
    for x, z, s in ((.68, 0, 1.25), (.5, .72, .9), (.5, -.72, .9), (.02, 1.22, .65), (.02, -1.22, .65)):
        for q in range(6):
            leaf(pet, .24 * s, loc=(x, -.12, z), rot=(0, q * TAU / 6, 0))
        ball(.055 * s, shine('#ffe060', 3), loc=(x, -.15, z))
        leaf(lf, .3 * s, loc=(x + .1, -.03, z - .05), rot=(0, 1.4, 0)); leaf(lf, .3 * s, loc=(x + .05, -.03, z + .08), rot=(0, .7, 0))


def last_stag():
    """hunter: a longbow of antler"""
    a = mat('#e0cfa8', 0, .45, '#a88c60', 4, wear='#fffaf0', bump=[('noise', 10, .4)]); M = tier('dragon'); g = shine('#ffb040')
    H, D = 1.6, .5
    p = spline([(-.25, 0, H), (.05, 0, H * .82), (.42, 0, H * .42), (D, 0, 0), (.42, 0, -H * .42), (.05, 0, -H * .82), (-.25, 0, -H)], 80)
    tube(p, lambda t: .035 + .055 * sin(pi * t) ** .7, a, 12)
    tube([(p[0][0], 0, H), (p[-1][0], 0, -H)], .011, g, 6)
    for s in (-1, 1):
        for z0, L, up in ((.38, .55, .42), (.72, .5, .5), (1.05, .36, .45)):
            x = D * (1 - (z0 / H) ** 2 * .9)
            curl([(x, 0, s * z0), (x + L * .6, 0, s * (z0 + .05)), (x + L, 0, s * (z0 + up))], .05, a)
    tube([(D, 0, -.24), (D + .02, 0, 0), (D, 0, .24)], .1, leather('#3a1c10', '#a8643a'), 14, flat=.8)
    for s in (-1, 1):
        ring(.1, .026, gold(), 20, 8, loc=(D, 0, s * .25), rot=(HALF, 0, 0)); gem(.07, .06, g, loc=(D - .08, -.09, s * .62))
        feather(mat('#b03a24', 0, .6), .45, .08, loc=(D - .06, -.09, -.28), rot=(0, pi + s * .2, 0))


def first_hour():
    """archaeology: a sceptre older than the calendar"""
    M = tier('ancient'); g = shine('#ffc850')
    haft(M, -1.5, .7, .06, m=M['t'])
    z = 1.2
    ring(.52, .06, M['m'], 60, 10, loc=(0, 0, z)); ring(.4, .03, gold(), 50, 8, loc=(0, 0, z), rot=(.5, 0, .7)); ring(.3, .026, M['t'], 40, 8, loc=(0, 0, z), rot=(-.6, 0, -.6))
    for q in range(12):
        t = q * TAU / 12; box((.05, .1, .15 if q % 3 else .26), M['m'] if q % 3 else gold(), .012, loc=(.6 * cos(t), 0, z + .6 * sin(t)), rot=(0, HALF - t, 0))
    ball(.17, g, loc=(0, 0, z))
    plate([(0, .34), (.035, 0), (0, -.08), (-.035, 0)], .03, gold(), .006, 1, loc=(0, -.2, z), rot=(0, .6, 0)); plate([(0, .24), (.035, 0), (0, -.08), (-.035, 0)], .03, gold(), .006, 1, loc=(0, -.22, z), rot=(0, -1.4, 0))
    two_sided(lambda s: curl([(0, 0, .5), (s * .3, 0, .5), (s * .5, 0, .78)], .07, M['m'])); collar(gold(), .52, .13); collar(gold(), -.4, .1); gem(.1, .08, g, loc=(0, -.11, .52))


def harvest_moon():
    """farming: a scythe with the moon for a blade"""
    M = tier('celestial'); g = shine('#ffe08a'); w = wood('oak')
    tube(spline([(-.1, 0, -1.7), (.06, 0, -.8), (-.04, 0, .2), (.06, 0, 1.25)], 40), .06, w, 12)
    o, i = [], []
    for t in np.linspace(0, 1, 30):
        a = 1.62 + 1.95 * t; o.append((.1 + 1.25 * cos(a) - .02, .25 + 1.25 * sin(a)))
        b = 1.62 + 1.95 * t; k = .98 - .27 * (1 - t) ** 1.2 + .27 * t ** 3; i.append((.1 + 1.25 * k * cos(b), .25 + 1.25 * k * sin(b)))
    plate(o + i[::-1], .08, mat('#f2ead0', .7, .22, '#e0c890', 3, wear='#ffffff', emit='#ffe8a8', emit_s=.35), .03, 1, smooth=20)
    tube([(x * .93 + .01, -.05, z * .93 + .02) for x, z in o[2:26]], .018, g, 6)
    box((.24, .2, .3), M['t'], .04, loc=(.06, 0, 1.38)); gem(.12, .09, g, loc=(.06, -.12, 1.38))
    curl([(.1, 0, 1.4), (.42, 0, 1.55), (.6, 0, 1.36)], .06, M['t'])
    tube([(0, 0, -.35), (.3, 0, -.32)], .045, w, 10); ball(.07, M['t'], loc=(.32, 0, -.32)); collar(M['t'], 1.05, .1); collar(M['t'], -.9, .1)
    wh = mat('#e8c050', 0, .5, wear='#fff0b0')
    for q in range(5):
        a = -.35 + q * .18; tube([(.02, -.07, .75), (.02 + .42 * sin(a), -.09, .75 - .5 * cos(a))], .013, wh, 6)
        for k in range(4):
            ball(.032, wh, 10, 6, loc=(.02 + (.42 + k * .05) * sin(a), -.09, .75 - (.5 + k * .06) * cos(a)), scale=(.8, .8, 1.5))
    ring(.08, .025, mat('#b03a24', 0, .6), 20, 8, loc=(.02, -.03, .75), rot=(HALF, 0, 0))


# ------------------------------------------------------------------ the quieter trades
def nobodys_knife():
    """thieving: a dagger that is hard to look at"""
    M = tier('abyssal'); g = shine('#b060ff'); k = mat('#14101c', .8, .22, wear='#b8a0ff', cracks=(2.4, '#9a40ff', 5, .05))
    blade(edge_rows(1.5, .24, 'flame', n=70, tip=.34), k, .06, .5); glow_strip(M, .85, .15, .02)
    guard(M, 'crescent', .4); guard(M, 'claw', .3); grip(M, .5, .06, pommel='moon', pr=.1); gem(.1, .08, g, 6, loc=(0, -.12, 0))
    for q, (x, z, s) in enumerate([(.36, .55, 1), (-.4, .85, .8), (.3, 1.15, .6), (-.28, 1.4, .5), (.42, .25, .7)]):
        curl([(x * .5, .05, z - .2), (x, .05, z), (x * .8, .05, z + .28 * s), (x * 1.2, .05, z + .5 * s)], .035 * s, mat('#3a2458', 0, .7, emit='#7030d0', emit_s=.8))


def true_north():
    """cartography: a rapier hung on a compass"""
    M = tier('steel'); G = gold(); g = shine('#60d0ff')
    blade(edge_rows(2.3, .11, 'taper', tip=.2), M['m'], .05, .4)
    z = -.02
    lathe([(0, -.05), (.44, -.05), (.5, 0), (.44, .05), (0, .05)], G, 60, 'Y', loc=(0, 0, z)); lathe([(0, -.075), (.36, -.07), (.36, .0), (0, .0)], mat('#10283c', .1, .25, coat=1), 50, 'Y', loc=(0, 0, z))
    for q in range(8):
        plate([(0, .34 if q % 2 == 0 else .2), (.055, .05), (0, 0), (-.055, .05)], .03, G if q else shine('#ff6a4a', 3), .006, 1, loc=(0, -.09, z), rot=(0, q * TAU / 8, 0))
    ball(.055, g, loc=(0, -.12, z))
    two_sided(lambda s: curl([(s * .42, 0, 0), (s * .62, 0, -.18), (s * .4, 0, -.5), (s * .06, 0, -.62)], .04, G, end=.6)); grip(M, .6, .055, pommel='ball', z=-.05)


def everburn():
    """firemaking: a greatsword that is mostly fire"""
    M = tier('ember'); f1 = mat('#ff6a18', 0, .4, '#c8300c', 3, emit='#ff4a08', emit_s=.9); f2 = shine('#ffb040', 1.5)
    k = 26
    def flame(w, h, n, z0, m, th, y=0, ph=0):
        o = []
        for s in (1, -1):
            r = [(s * w * (1 - t) ** .6 * (1 + .34 * sin(t * n + ph + (s > 0) * 1.7)) + .1 * sin(t * 5 + ph) * t, z0 + h * t) for t in np.linspace(0, .985, k)]
            o += r if s > 0 else r[::-1]
        plate(o, th, m, .02, 1, smooth=30, loc=(0, y, 0))
    flame(.42, 2.6, 19, .1, f1, .08); flame(.25, 2.0, 17, .12, f2, .12, 0, 1.0)
    blade(edge_rows(1.5, .13, 'taper', tip=.3), M['m'], .09, .3)
    guard(M, 'claw', .6); guard(M, 'wing', .42); grip(M, .9, .064, pommel='claw', pr=.13); gem(.13, .1, f2, loc=(0, -.12, .06))
    motes(shine('#ffb040'), [(.55, 1.2), (-.5, 1.7), (.42, 2.1), (-.62, .9), (.2, 2.75)], .035)


def suppers_end():
    """cooking: the cleaver from the last kitchen"""
    M = tier('steel'); G = gold(); st = mat('#c9d2de', 1, .2, wear='#ffffff', bump=[('hammer', 9, .25), ('scratch', 13, .1)])
    plate([(-.16, .02), (.12, .02), (.62, .1), (.72, .5), (.7, 1.5), (.55, 1.75), (-.02, 1.72), (-.16, 1.55)], .12, st, .045, 1, smooth=20)
    plate([(-.1, .1), (.32, .16), (.4, .5), (.4, 1.45), (.3, 1.58), (0, 1.56), (-.1, 1.45)], .145, G, .01, 1, smooth=20); plate([(-.04, .18), (.28, .22), (.34, .5), (.34, 1.42), (.26, 1.5), (.02, 1.49), (-.04, 1.4)], .16, st, .01, 1, smooth=20)
    ring(.1, .03, G, 24, 8, loc=(.16, 0, 1.3)); g = shine('#ffb050')
    curl([(.04, -.1, .4), (.24, -.1, .55), (.04, -.1, .75), (.22, -.1, .98)], .035, g, end=.5)
    box((.38, .18, .14), G, .04, loc=(-.02, 0, -.02)); grip(M, .8, .075, pommel='disc', pr=.13)
    two_sided(lambda s: leaf(mat('#5fae3a', 0, .45, sss=.2), .28, loc=(s * .1, -.12, -.05), rot=(0, s * 1.9, 0)))


def anvilsong():
    """smithing: struck once, still ringing"""
    M = tier('ember'); S = tier('steel'); G = gold(); hot = mat('#ff9a40', .2, .4, '#ffe08a', 4, emit='#ff6a18', emit_s=2.2)
    haft(S, -1.4, 1.1, .07)
    z = .92
    box((.62, .5, .5), S['m'], .05, loc=(0, 0, z)); box((.36, .58, .58), hot, .05, loc=(.42, 0, z)); box((.12, .66, .66), G, .03, loc=(.2, 0, z)); box((.1, .64, .64), G, .03, loc=(.64, 0, z))
    lathe([(.24, 0), (.22, .2), (.08, .55), (0, .62)], S['m'], 24, 'Z', 40, loc=(-.28, 0, z), rot=(0, -HALF, 0)); ring(.25, .04, G, 30, 8, loc=(-.32, 0, z), rot=(0, 0, HALF))
    gem(.14, .1, shine('#ffd060'), loc=(-.02, -.28, z)); cone(.09, 0, .3, G, 8, loc=(0, 0, z + .24))
    for q in range(3):
        ring(.42 + q * .13, .014, shine('#ffb050', 3), 60, 6, loc=(.72, 0, z), rot=(0, 0, 0), scale=(.35, 1, 1))
    motes(shine('#ffc060'), [(.95, 1.5), (1.1, 1.15), (1.05, .55), (.8, .3), (.55, 1.55)], .03)


def featherfall():
    """fletching: a bow that would rather be flying"""
    G = gold(); w = wood('maple'); f = mat('#f2f4fa', 0, .5, '#c8d4ea', 4, sheen=.4); f2 = mat('#8fc0e8', 0, .5, sheen=.4); g = shine('#a8e0ff')
    H, D = 1.35, .5
    p = spline([(-.3, 0, H), (0, 0, H * .84), (.44, 0, H * .42), (D, 0, 0), (.44, 0, -H * .42), (0, 0, -H * .84), (-.3, 0, -H)], 70)
    tube(p, lambda t: .03 + .05 * sin(pi * t) ** .7, w, 12); tube([(p[0][0], 0, H), (p[-1][0], 0, -H)], .011, g, 6)
    for s in (-1, 1):
        for q in range(7):
            z = s * (.24 + q * .15); x = D * (1 - (abs(z) / H) ** 2 * .95)
            feather(f if q % 2 == 0 else f2, .78 - q * .07, .1, loc=(x - .02, .02 + q * .012, z), rot=(0, HALF - s * (.35 + q * .1), 0))
        ring(.1, .026, G, 20, 8, loc=(D, 0, s * .22), rot=(HALF, 0, 0)); ball(.05, G, loc=p[0] if s > 0 else p[-1])
    tube([(D, 0, -.2), (D + .02, 0, 0), (D, 0, .2)], .095, leather('#26324a', '#7088b4'), 14, flat=.8); gem(.09, .07, g, loc=(D + .02, -.11, 0))


def threadcutter():
    """crafting: the shears that cut the last thread"""
    M = tier('celestial'); G = gold(); g = shine('#ffa0c8')
    for s in (-1, 1):
        a = s * .16
        obs = [blade([(z, x0 * .8 + s * .03, x1 * .8 + s * .03) for z, x0, x1 in edge_rows(1.75, .17, 'taper', tip=.5)], M['m'], .045, .25, y=s * .05)]
        obs.append(tube(spline([(0, 0, .05), (-s * .1, 0, -.3), (-s * .32, 0, -.5), (-s * .5, 0, -.82), (-s * .28, 0, -1.08), (-s * .06, 0, -.84), (-s * .12, 0, -.5)], 50), .062, G, 10))
        group(obs, rot=(0, a, 0))
    gem(.13, .1, gem_mat('diamond', .8), loc=(0, -.16, .12)); ring(.15, .03, G, 30, 8, loc=(0, -.08, .12))
    th = shine('#ff80b8', 3)
    tube(spline([(.1, -.1, 1.7), (-.35, -.12, 1.35), (.38, -.12, .95), (-.3, -.12, .6), (.3, -.1, .3), (.72, 0, .0), (.62, 0, -.4)], 70), .018, th, 6)


def last_dose():
    """herblore: a staff with something in the flask"""
    M = tier('thorn'); g = mat('#60ff90', 0, .05, trans=.6, coat=1, emit='#30f070', emit_s=1.3); G = gold(); w = wood('ancientwood')
    tube(spline([(0, 0, -1.6), (.05, 0, -.7), (-.04, 0, .2), (0, 0, .75)], 40), .06, w, 12)
    z = 1.2
    lathe([(0, -.36), (.26, -.32), (.38, -.12), (.36, .08), (.16, .26), (.1, .34), (.1, .5), (.15, .53), (.15, .57), (0, .57)], g, 40, loc=(0, 0, z), smooth=50)
    lathe([(.08, 0), (.12, .02), (.11, .16), (0, .18)], mat('#a87848', 0, .8, bump=[('noise', 20, .4)]), 20, loc=(0, 0, z + .55)); ring(.135, .028, G, 24, 8, loc=(0, 0, z + .34), rot=(HALF, 0, 0))
    for q in range(4):
        a = q * TAU / 4 + .5; curl([(.04 * cos(a), .04 * sin(a), .55), (.34 * cos(a), .34 * sin(a), .74), (.44 * cos(a), .44 * sin(a), 1.12), (.3 * cos(a), .3 * sin(a), 1.42), (.44 * cos(a), .44 * sin(a), 1.56)], .05, w)
    lf = mat('#5fae3a', 0, .45, '#3a7a2a', 4, sss=.2)
    for x, zz, a in ((.12, .5, -1.0), (-.12, .42, 1.0), (.1, .2, -1.4), (-.1, -.1, 1.3), (.1, -.5, -1.2), (-.45, 1.45, .8), (.47, 1.5, -.7)):
        leaf(lf, .32, loc=(x, -.07, zz), rot=(0, -a, 0))
    motes(shine('#c0ffd0'), [(.1, 1.1), (-.12, 1.25), (.04, 1.34), (-.02, 1.0)], .035); collar(G, .5, .1); collar(G, -.6, .1)


def runeheart():
    """runecrafting: eleven stones and the word between them"""
    M = tier('runic'); G = gold(); st = mat('#7a8494', 0, .6, '#5a6272', 5, bump=[('noise', 9, .5)]); cs = ['#60d0ff', '#ff7a40', '#8dff6a', '#ffd850', '#c070ff', '#ff70a8']
    haft(M, -1.55, .72, .06, m=M['m'])
    z = 1.28; ball(.18, shine('#b8d8ff', 4), loc=(0, 0, z)); ring(.29, .03, G, 50, 8, loc=(0, 0, z), rot=(.45, 0, .5)); ring(.29, .024, M['t'], 50, 8, loc=(0, 0, z), rot=(-.5, 0, -.5))
    for q in range(6):
        a = q * TAU / 6 + HALF; x, zz = .62 * cos(a), z + .58 * sin(a)
        rock(.17, st, q + 3, 3, .2, (1, .6, 1.15), loc=(x, 0, zz)); c = shine(cs[q], 5)
        mk = [[(0, .08), (0, -.08)], [(-.06, -.06), (0, .08), (.06, -.06)], [(-.05, .08), (.05, 0), (-.05, -.08)], [(-.06, 0), (.06, 0)], [(-.05, .07), (.05, -.07)], [(-.05, -.07), (-.05, .07), (.05, .02)]][q]
        tube([(x + i * 1.1, -.13, zz + j * 1.1) for i, j in mk], .018, c, 6)
    two_sided(lambda s: curl([(0, 0, .55), (s * .24, 0, .62), (s * .3, 0, .88)], .06, G)); collar(G, .55, .12); collar(G, -.5, .1)


def keystone():
    """construction: the stone that holds the rest up"""
    M = tier('steel'); G = gold(); st = mat('#a89c88', 0, .7, '#8a7e6c', 5, wear='#e0d8c8', bump=[('noise', 8, .6)]); g = shine('#ffd070')
    haft(M, -1.4, .85, .078)
    z = .95
    plate([(-.62, .42), (.62, .42), (.44, -.36), (-.44, -.36)], .62, st, .05, 1, loc=(0, 0, z), smooth=20)
    for x, a in ((-.4, .22), (.4, -.22)):
        box((.11, .72, .92), G, .025, loc=(x, 0, z + .02), rot=(0, -a, 0))
    ring(.17, .035, G, 40, 8, loc=(0, -.33, z + .04)); gem(.13, .09, g, 6, loc=(0, -.34, z + .04))
    tube([(-.17, -.33, z - .26), (0, -.33, z - .16), (.17, -.33, z - .26)], .022, g, 6); box((.3, .3, .16), M['t'], .04, loc=(0, 0, z + .46)); cone(.1, 0, .26, G, 4, loc=(0, 0, z + .5)); collar(G, .5, .13)


# ------------------------------------------------------------------ combat
def firstlight():
    """attack: the sword morning was cut with"""
    M = tier('sun'); L = tier('celestial'); g = shine('#ffe08a', 5)
    blade(edge_rows(2.3, .25, 'winged', tip=.18, n=80), L['m'], .065, .5); glow_strip(M, 1.7, .2, .034, -.068)
    for q in range(9):
        a = pi * (q + .0) / 8; l = .52 if q % 2 == 0 else .36
        plate([(0, l), (.05, .12), (-.05, .12)], .05, M['m'], .012, 1, loc=(0, 0, .04), rot=(0, HALF - a, 0))
    lathe([(0, -.08), (.2, -.07), (.24, 0), (.2, .07), (0, .08)], M['m'], 40, 'Y', loc=(0, 0, .04)); ball(.13, g, loc=(0, -.08, .04)); grip(M, .62, .058, pommel='disc', pr=.11)


def mountainfall():
    """strength: a mountain, with a handle"""
    M = tier('dragon'); rk = mat('#6f6a72', 0, .75, '#4c4850', 5, wear='#c8c2cc', bump=[('noise', 7, .8)], cracks=(2.6, '#ff6a20', 7, .06)); G = gold()
    haft(M, -1.5, .7, .09)
    z = .98
    rock(.66, rk, 11, 4, .22, (1.15, .8, .82), loc=(0, 0, z)); 
    for x in (-.36, .36):
        ring(.55, .06, G, 50, 8, loc=(x, 0, z), rot=(0, 0, HALF), scale=(.82, 1, 1))
    sn = mat('#f4f8ff', 0, .5, sss=.2)
    for x, h, r in ((0, .62, .26), (-.32, .42, .2), (.34, .46, .21)):
        cone(r, 0, h, rk, 7, loc=(x, 0, z + .32)); cone(r * .5, 0, h * .5, sn, 7, loc=(x, 0, z + .32 + h * .52))
    gem(.17, .12, shine('#ff8a30'), 6, loc=(0, -.52, z)); collar(G, .42, .15)


def oathwall():
    """defence: half sword, half gate"""
    M = tier('mithril'); G = gold(); g = shine('#7fc8ff')
    blade(edge_rows(2.0, .36, 'broad', tip=.2), M['m'], .09, .5)
    o = spline([(0, .62), (.38, .7), (.66, .48), (.62, .02), (.36, -.36), (0, -.6), (-.36, -.36), (-.62, .02), (-.66, .48), (-.38, .7)], 80, True)
    plate(o, .16, G, .05, loc=(0, -.02, .22)); plate([(x * .85, y * .85) for x, y in o], .2, M['m'], .03, loc=(0, -.03, .22)); 
    box((.09, .06, 1.0), G, .02, loc=(0, -.14, .24)); box((.86, .06, .09), G, .02, loc=(0, -.14, .36)); gem(.17, .12, g, loc=(0, -.16, .36))
    grip(M, .75, .062, z=-.28, pommel='ball', pr=.12); glow_strip(M, .7, 1.0, .03, -.075)


def everbeat():
    """hitpoints: an axe with a pulse"""
    M = tier('blood'); G = gold(); ht = mat('#ff2848', 0, .12, '#b80c28', 3, coat=1, emit='#ff1838', emit_s=1.5); g = shine('#ff6a80')
    haft(M, -1.4, 1.15, .064)
    o = [(.1, .16), (.36, .24), (.56, .72), (.9, .5), (1.0, .02), (.88, -.46), (.52, -.7), (.36, -.22), (.1, -.14)]
    two_sided(lambda s: plate([(s * x * .9, z * .92 + .78) for x, z in (o if s > 0 else o[::-1])], .1, M['m'], .042, 1, smooth=20))
    two_sided(lambda s: plate([(s * x * .62, z * .56 + .78) for x, z in (o if s > 0 else o[::-1])], .125, G, .01, 1, smooth=20))
    h = spline([(0, .2), (.16, .34), (.34, .28), (.36, .06), (.18, -.2), (0, -.4), (-.18, -.2), (-.36, .06), (-.34, .28), (-.16, .34)], 70, True)
    plate(h, .3, ht, .09, 3, dome=.05, loc=(0, -.04, .8)); two_sided(lambda s: curl([(s * .2, -.12, .7), (s * .45, -.09, .84), (s * .62, -.08, .68), (s * .78, -.07, .86)], .026, g))
    cone(.07, 0, .5, M['m'], 8, loc=(0, 0, 1.1)); collar(G, .42, .12)


def horizon():
    """ranged: strung with the line where the sky stops"""
    M = tier('star'); G = gold(); g = shine('#8fd0ff', 5); m = mat('#24306c', 1, .18, '#5a3f9c', 2.5, wear='#e0e8ff', runes=('#c0d8ff', 4, 9))
    H, D = 1.75, .56
    p = spline([(-.35, 0, H), (.0, 0, H * .82), (.5, 0, H * .4), (D, 0, 0), (.5, 0, -H * .4), (.0, 0, -H * .82), (-.35, 0, -H)], 80)
    tube(p, lambda t: .03 + .06 * sin(pi * t) ** .7, m, 12, flat=.75); tube([(p[0][0], 0, H), (p[-1][0], 0, -H)], .014, g, 6)
    tube([(-.35, 0, 0), (1.05, 0, 0)], .02, g, 8); plate([(0, .26), (.1, -.04), (0, .02), (-.1, -.04)], .05, g, .01, 1, loc=(1.05, 0, 0), rot=(0, HALF, 0))
    for s in (-1, 1):
        for q in range(4):
            z = .34 + q * .28; x = D * (1 - (z / H) ** 2); plate([(0, 0), (.1, .2), (.02, .46 - q * .06), (-.05, .18)], .05, G, .012, 1, loc=(x + .03, 0, s * z), rot=(0, s * -.75 if s > 0 else pi + .75, 0))
        gem(.07, .06, g, loc=(D * .72, -.09, s * H * .4)); ball(.055, G, loc=p[0] if s > 0 else p[-1])
    ring(.2, .035, G, 40, 8, loc=(D, 0, 0)); motes(shine('#ffffff'), [(.95, .8), (1.1, -.6), (.8, 1.35), (.9, -1.2), (1.2, .4)], .028)


def unwritten():
    """magic: a staff around a word nobody has said yet"""
    M = tier('celestial'); G = gold(); g = shine('#a890ff', 5); w = mat('#2a2458', .2, .3, '#4a3a90', 3, wear='#c0b0ff', cracks=(3, '#8a70ff', 5, .06, (1, 1, .3)))
    tube(spline([(0, 0, -1.7), (.03, 0, -.7), (-.03, 0, .2), (0, 0, .7)], 40), .06, w, 12)
    z = 1.35
    two_sided(lambda s: (curl([(0, 0, .6), (s * .5, 0, .85), (s * .62, 0, 1.4), (s * .3, 0, 1.95), (s * .08, 0, 1.85)], .075, M['m']), curl([(s * .4, 0, .8), (s * .72, 0, .8), (s * .86, 0, 1.12)], .045, G), curl([(s * .6, 0, 1.35), (s * .84, 0, 1.45), (s * .8, 0, 1.75)], .04, G)))
    crystal(.17, .42, g, 6, .7, 2, loc=(0, 0, z)); crystal(.17, .36, g, 6, .7, 3, loc=(0, 0, z), rot=(pi, 0, 0))
    ring(.36, .018, shine('#d8c8ff', 3), 60, 6, loc=(0, 0, z), rot=(1.15, .3, 0)); ring(.42, .014, shine('#80d0ff', 3), 60, 6, loc=(0, 0, z), rot=(1.2, -.5, 0))
    motes(shine('#ffffff'), [(.3, 1.72), (-.34, 1.1), (.26, 1.02), (-.2, 1.7)], .028); collar(G, .58, .12); collar(G, -.5, .1); gem(.09, .07, g, loc=(0, -.12, .58))


def vesper():
    """prayer: a mace that rings for evening"""
    M = tier('celestial'); G = gold(); g = shine('#fff0b0', 5); iv = mat('#f4eee0', 0, .35, coat=.4)
    haft(M, -1.4, .6, .066, m=iv)
    z = .98
    lathe([(.1, -.36), (.2, -.28), (.3, -.05), (.3, .12), (.2, .3), (.06, .42), (0, .5)], G, 40, loc=(0, 0, z), smooth=50)
    for q in range(8):
        a = q * TAU / 8 + TAU / 16; plate([(0, -.34), (.18, -.26), (.36, .02), (.22, .2), (.14, .4), (0, .4)], .06, M['m'], .02, 1, loc=(.18 * cos(a), .18 * sin(a), z), rot=(0, 0, a))
    ball(.12, g, loc=(0, 0, z + .58)); ring(.6, .035, g, 70, 8, loc=(0, .1, z + .1)); ring(.7, .02, G, 70, 8, loc=(0, .1, z + .1))
    for q in range(12):
        a = q * TAU / 12; cone(.028, 0, .16 if q % 3 else .28, G, 6, loc=(.7 * cos(a), .1, z + .1 + .7 * sin(a)), rot=(0, HALF - a, 0))
    two_sided(lambda s: [feather(iv, .55 - q * .1, .09, loc=(s * .08, 0, .5 - q * .04), rot=(0, s * (1.0 + q * .4), 0)) for q in range(3)]); collar(G, .5, .13)


def final_contract():
    """slayer: signed at the bottom by everything it has met"""
    M = tier('blood'); G = dark(); g = shine('#ff3050', 5); bn = tier('bone')
    blade(edge_rows(2.7, .4, 'barbed', tip=.26, n=90), M['m'], .085, .5); glow_strip(M, 1.75, .36, .036, -.085)
    ball(.2, bn['m'], loc=(0, -.05, .1), scale=(1, .8, 1.05)); box((.2, .2, .14), bn['m'], .05, loc=(0, -.07, -.06))
    two_sided(lambda s: (ball(.055, g, loc=(s * .08, -.19, .12)), curl([(s * .14, 0, .18), (s * .5, 0, .2), (s * .72, 0, .46), (s * .6, 0, .72)], .085, bn['m']), curl([(s * .3, 0, .06), (s * .6, 0, -.04), (s * .74, 0, -.24)], .055, G)))
    for x in (-.05, 0, .05):
        box((.035, .05, .09), bn['m'], .01, loc=(x, -.17, -.09))
    grip(M, .95, .066, z=-.08, pommel='claw', pr=.14)


LEGENDS = {'woodcutting': ('rootsunder', rootsunder), 'mining': ('deepheart', deepheart), 'fishing': ('leviathan', leviathan), 'foraging': ('briarwake', briarwake), 'hunter': ('last_stag', last_stag),
           'archaeology': ('first_hour', first_hour), 'farming': ('harvest_moon', harvest_moon), 'thieving': ('nobodys_knife', nobodys_knife), 'cartography': ('true_north', true_north), 'firemaking': ('everburn', everburn),
           'cooking': ('suppers_end', suppers_end), 'smithing': ('anvilsong', anvilsong), 'fletching': ('featherfall', featherfall), 'crafting': ('threadcutter', threadcutter), 'herblore': ('last_dose', last_dose),
           'runecrafting': ('runeheart', runeheart), 'construction': ('keystone', keystone), 'attack': ('firstlight', firstlight), 'strength': ('mountainfall', mountainfall), 'defence': ('oathwall', oathwall),
           'hitpoints': ('everbeat', everbeat), 'ranged': ('horizon', horizon), 'magic': ('unwritten', unwritten), 'prayer': ('vesper', vesper), 'slayer': ('final_contract', final_contract)}
BOWS = ('briarwake', 'last_stag', 'featherfall', 'horizon')
