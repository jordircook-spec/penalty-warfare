"""Everything that is not gear: ore, bars, logs, fish, food, herbs, potions, runes, bones, relics, chests."""
from .core import *
from .gear import tier, wood, leather, GEMS, gem_mat, plate, HALF, METALS, WOODS, robe_mats


def stone(c='#6a6862', c2='#4a4844', **kw):
    return mat(c, 0, .85, c2, 4, wear='#b8b4a8', wear_amt=.6, bump=[('noise', 7, .5)], **kw)


# ------------------------------------------------------------------ metals and stone
def ore(m, host='#5f5c58', n=7, seed=0, veins=None, kind='rock'):
    rnd = random.Random(seed)
    rock(.75, stone(host, None or '#45423f'), seed, 4, flat=(1.1, .9, .85))
    for q in range(3):
        rock(rnd.uniform(.24, .36), stone(host, '#45423f'), seed + 20 + q, 3, loc=(rnd.uniform(-.8, .8), rnd.uniform(-.5, -.2), -.5))
    for q in range(n):
        a, b = rnd.uniform(-1.2, 1.2), rnd.uniform(-.5, 1.0)
        p = (math.sin(a) * .62 * math.cos(b), -abs(math.cos(a)) * .6 * math.cos(b), math.sin(b) * .56)
        r = rnd.uniform(.13, .25)
        if kind == 'crystal':
            crystal(r * .62, r * 4.2, m, 6, .4, q + seed, loc=p, rot=(HALF * .55 + rnd.uniform(-.4, .4), rnd.uniform(-.5, .5) + a * .7, rnd.uniform(-.4, .4)))
        elif kind == 'cube':
            box((r * 1.5,) * 3, m, .012, loc=p, rot=(rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3)))
        else:
            rock(r, m, seed * 7 + q, 2, loc=p)


ORES = {
    'copper_ore': dict(m=lambda: mat('#d0713a', 1, .35, '#3f9a80', 5, (.55, .66), wear='#ffc090'), n=8),
    'tin_ore': dict(m=lambda: mat('#c4c8cc', 1, .4, wear='#ffffff'), n=8, host='#7a746a'),
    'iron_ore': dict(m=lambda: mat('#8a4632', .7, .55, '#5c4a48', 5, wear='#d89880'), n=8, host='#544a46'),
    'silver_ore': dict(m=lambda: mat('#e8ecf4', 1, .18, wear='#fff'), n=9, host='#55565c'),
    'coal': dict(m=lambda: mat('#141416', .2, .3, wear='#5a5a62', coat=.6), n=11, host='#26262a'),
    'gold_ore': dict(m=lambda: mat('#f2b632', 1, .2, wear='#fff0a8'), n=9, host='#6a5e50'),
    'mithril_ore': dict(m=lambda: mat('#5f92e8', 1, .2, wear='#d8ecff'), n=8, kind='crystal', host='#4c5260'),
    'adamantite_ore': dict(m=lambda: mat('#2f9a68', 1, .22, wear='#b0ffd8'), n=8, kind='cube', host='#4a504a'),
    'runite_ore': dict(m=lambda: mat('#2f7f9c', .8, .2, wear='#b0f4ff', cracks=(3, '#20d8ff', 5, .07)), n=7, kind='crystal', host='#36424c'),
    'dragonstone_ore': dict(m=lambda: mat('#c02a24', .1, .1, trans=.4, coat=1, emit='#ff3010', emit_s=.5), n=8, kind='crystal', host='#3c3030'),
    'ancient_ore': dict(m=lambda: mat('#c79a3c', 1, .3, '#4f8f78', 4, wear='#ffe8a0', emit='#ffb030', emit_s=.25), n=8, kind='cube', host='#4f5648'),
    'celestial_ore': dict(m=lambda: mat('#e4ecff', .2, .08, trans=.4, coat=1, emit='#a8ccff', emit_s=.9), n=8, kind='crystal', host='#5c6078'),
    'void_crystal': dict(m=lambda: mat('#5a20a0', 0, .06, trans=.5, coat=1, emit='#9030ff', emit_s=.8), n=10, kind='crystal', host='#221a30')}


def bar(m, glow=None):
    def one(loc, rz):
        v = []
        for x, y, z in ((.62, .3, -.16), (.5, .2, .16)):
            v += [(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
        f = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        o = obj(v, f, m, 30, bevel=.035, bseg=3, loc=loc, rot=(0, 0, rz))
        s = [(-.34, -.1), (.34, -.1), (.34, .1), (-.34, .1)]
        plate(s, .012, m, .004, 1, rot=(0, 0, 0)).matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Translation((0, 0, .163)) @ Matrix.Rotation(-HALF, 4, 'X')
        if glow:
            g = mat('#fff', 0, .4, emit=glow, emit_s=3.5, dirt=0)
            for q in (-.18, 0, .18):
                tube([(q - .05, -.06, .175), (q + .05, .06, .175)], .014, g, 6, loc=loc, rot=(0, 0, rz))
        return o
    one((-.36, .22, 0), .5)
    one((.42, -.12, 0), .42)
    one((.02, .05, .33), .62)


def log(w, n=3):
    bark = wood(w)
    B = {'pine': '#5c4230', 'oak': '#4c3524', 'willow': '#6a6448', 'maple': '#6a4030', 'yew': '#4a2c26', 'magic': '#2c4a60', 'ancientwood': '#3c4434', 'corrupted': '#1e1628', 'world': '#a89468'}[w]
    kw = {'magic': dict(cracks=(2.6, '#40c8ff', 6, .05)), 'corrupted': dict(cracks=(2.6, '#c030ff', 7, .05)), 'world': dict(cracks=(2.4, '#ffe060', 5, .05)), 'ancientwood': dict(cracks=(2.4, '#60ff90', 3, .05))}.get(w, {})
    bk = mat(B, 0, .85, bump=[('plates', 5, .8, (1, 1, .35)), ('grain', 5, .6)], wear='#c8a888', wear_amt=.4, **kw)
    end = {'pine': '#d8b078', 'oak': '#c08a54', 'willow': '#d8d0a0', 'maple': '#e0a070', 'yew': '#d07a50', 'magic': '#a0e0ff', 'ancientwood': '#b0a880', 'corrupted': '#6a4a88', 'world': '#fff0c0'}[w]
    pos = [(-.36, 0, 0, .04), (.36, .05, 0, -.03), (0, .02, .56, .1)][:n]
    for q, (x, y, z, r) in enumerate(pos):
        rad = .32 - .02 * q
        c = lathe([(rad * .97, -.95), (rad * 1.02, -.6), (rad, 0), (rad * 1.03, .6), (rad * .96, .95)], bk, 26, 'Y', 70, loc=(x, y, z), rot=(0, 0, r))
        for s in (-1, 1):
            lathe([(0, 0), (rad * .9, 0), (rad * .9, .02), (0, .02)], mat(end, 0, .6, bump=[('noise', 4, .2)], **({'emit': kw['cracks'][1], 'emit_s': .25} if kw else {})), 26, 'Y', loc=(x + (.955 * s) * math.sin(-r), y - .955 * s * -1 * -1 if s < 0 else y + .955, z))
            for rr in (.28, .55, .8):
                ring(rad * rr, .012, mat(end, 0, .7, dirt=0, bump=()) if False else mat(B, 0, .8), 30, 6, loc=(x, y - .975, z))
        if q != 1:
            tube([(x + .1, y - .3, z + rad * .8), (x + .28 * (1 if q else -1), y - .42, z + rad + .22)], lambda t: .085 * (1 - .3 * t), bk, 10)
    if w in ('willow', 'world', 'pine', 'ancientwood'):
        for q in range(3):
            leaf((.2 - q * .3, -.8, .7 - q * .2), (.6, .1, q), {'willow': '#8fae4a', 'world': '#c8f060', 'pine': '#4a7a3a', 'ancientwood': '#5fae7a'}[w], .3)


def leaf(loc, rot, c, L=.4, W=.42, emit=None, es=0):
    m = mat(c, 0, .5, bump=[('noise', 10, .2)], coat=.3, sss=.15, sss_col=c, **({'emit': emit, 'emit_s': es} if emit else {}))
    o = spline([(0, 0), (L * W * .8, L * .3), (L * W * .7, L * .7), (0, L * 1.15), (-L * W * .7, L * .7), (-L * W * .8, L * .3)], 30, True)
    a = plate(o, .02, m, .006, 1, dome=.05 * L / .4, loc=loc, rot=rot)
    b = tube([(0, -.03 - .05 * L / .4, 0), (0, -.02 - .05 * L / .4, L * 1.05)], .012 * L / .4, m, 6, loc=loc, rot=rot)
    return [a, b]


def plank(w):
    m = wood(w)
    for q, (x, z, r) in enumerate(((0, 0, .0), (.1, .22, .12), (-.06, .44, -.1))):
        box((2.0, .5, .16), m, .025, loc=(x, 0, z), rot=(0, 0, r + .5))
        for s in (-1, 1):
            c, sn = math.cos(r + .5), math.sin(r + .5)
            ball(.03, mat('#5a5a60', 1, .4), 10, 6, loc=(x + s * .85 * c, s * .85 * sn - .05, z + .09))


TREES = {'pine': ('#2f5c34', 'cone', '#5c4230'), 'oak': ('#4f7a30', 'round', '#4c3524'), 'willow': ('#7a9a48', 'weep', '#6a6448'), 'maple': ('#c0501c', 'round', '#6a4030'), 'yew': ('#2c4a2c', 'tall', '#4a2c26'),
         'magic': ('#3f90d0', 'round', '#2c4a60'), 'ancientwood': ('#3f7a58', 'spread', '#3c4434'), 'corrupted': ('#5a2478', 'dead', '#1e1628'), 'world': ('#d8c040', 'spread', '#a89468')}


def foliage(c, pts, r, seed=0, emit=None, es=0, n=170, leaf_s=.17):
    """Leafy masses: noisy clumps covered in small leaves."""
    rnd = random.Random(seed)
    m = mat(c, 0, .7, tuple(x * .35 for x in srgb(c)[:3]), 3, bump=[('noise', 9, .9)], **({'emit': emit, 'emit_s': es * .4} if emit else {}))
    lm = [mat(cc, 0, .6, dirt=.4, **({'emit': emit, 'emit_s': es} if emit else {})) for cc in (c, tuple(min(1, x * 1.8 + .02) for x in srgb(c)[:3]), tuple(x * .6 for x in srgb(c)[:3]))]
    V, F = [[], [], []], [[], [], []]
    for (x, y, z), k in pts:
        rock(r * k * .92, m, rnd.randint(0, 999), 3, .5, facets=False, loc=(x, y, z))
        for _ in range(int(n * k)):
            d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(.25, 1))).normalized()
            p = Vector((x, y, z)) + d * r * k * rnd.uniform(.82, 1.14)
            t = d.cross(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))).normalized()
            b = (d.cross(t) + d * rnd.uniform(-.2, .7)).normalized()
            s = leaf_s * rnd.uniform(.6, 1.2)
            i = rnd.randrange(3)
            k0 = len(V[i])
            V[i] += [p, p + t * s * .4 + b * s * .5, p + b * s * 1.2, p - t * s * .4 + b * s * .5]
            F[i].append((k0, k0 + 1, k0 + 2, k0 + 3))
    for i in range(3):
        if V[i]:
            obj(V[i], F[i], lm[i], 0)


def tree(w):
    c, kind, bk = TREES[w]
    kw = {'magic': dict(cracks=(2.2, '#40c8ff', 6, .06)), 'corrupted': dict(cracks=(2.2, '#c030ff', 9, .06)), 'world': dict(cracks=(2.0, '#ffe060', 6, .05)), 'ancientwood': dict(cracks=(2.2, '#60ff90', 4, .05))}.get(w, {})
    B = mat(bk, 0, .85, bump=[('grain', 4, .9), ('noise', 6, .4)], wear='#b89878', wear_amt=.4, **kw)
    em = {'magic': ('#40b0ff', .5), 'world': ('#ffd040', .5), 'corrupted': ('#a030ff', .4)}.get(w, (None, 0))
    rnd = random.Random(hash(w) % 999 if False else len(w) * 7 + ord(w[0]))
    H = {'cone': 1.0, 'round': 1.0, 'weep': 1.0, 'tall': 1.0, 'spread': .9, 'dead': 1.1}[kind]
    tube(spline([(0, 0, -1.2), (.05, 0, -.6), (-.04, 0, 0), (.03, 0, H)], 24), lambda t: (.3 if kind in ('spread', 'dead') else .2) * (1.25 - .85 * t) + .12 * max(0, .16 - t) * 6, B, 14)
    for a in range(6):
        q = TAU * a / 6 + .3
        tube(spline([(.1 * math.cos(q), .1 * math.sin(q), -1.0), (.34 * math.cos(q), .34 * math.sin(q), -1.16), (.6 * math.cos(q), .6 * math.sin(q), -1.26)], 10), lambda t: .13 * (1 - .8 * t), B, 8)
    if kind == 'cone':
        for q in range(6):
            z = -.55 + q * .42
            r = .95 - q * .145
            foliage(c, [((r * .55 * math.cos(a), r * .55 * math.sin(a), z), 1) for a in np.linspace(0, TAU, 7)[:-1]] + [((0, 0, z + .15), 1)], r * .42, q, n=60, leaf_s=.15)
    elif kind == 'round':
        P = [((0, 0, 1.0), 1.25)] + [((.72 * math.cos(a), .72 * math.sin(a), .62 + .16 * math.sin(a * 3)), .95) for a in np.linspace(0, TAU, 7)[:-1]] + [((.4 * math.cos(a), .4 * math.sin(a), 1.35), .8) for a in np.linspace(.5, TAU + .5, 5)[:-1]]
        foliage(c, P, .56, 3, *em)
    elif kind == 'weep':
        P = [((0, 0, 1.1), 1.2)] + [((.6 * math.cos(a), .6 * math.sin(a), .95), .9) for a in np.linspace(0, TAU, 8)[:-1]]
        foliage(c, P, .5, 4)
        lm = mat(c, 0, .6, '#4f6a2c', 5)
        for q in range(60):
            a = rnd.uniform(0, TAU)
            r = rnd.uniform(.7, 1.1)
            L = rnd.uniform(.9, 1.7)
            p0 = (r * math.cos(a), r * math.sin(a), 1.0 + rnd.uniform(-.2, .2))
            tube(spline([p0, (p0[0] * 1.14, p0[1] * 1.14, p0[2] - L * .4), (p0[0] * 1.1, p0[1] * 1.1, p0[2] - L)], 10), lambda t: .045 * (1 - .7 * t), lm, 5, flat=.4)
    elif kind == 'tall':
        P = [((.3 * math.cos(q * 2.2), .3 * math.sin(q * 2.2), -.3 + q * .27), 1.05 - .09 * q) for q in range(9)]
        foliage(c, P, .56, 5, n=130, leaf_s=.13)
        for _ in range(26):
            a, z = rnd.uniform(-2.8, -.3), rnd.uniform(-.4, 1.3)
            ball(.045, mat('#e02a20', 0, .25, coat=1), 10, 6, loc=(.72 * math.cos(a) * (1.1 - z * .3), .72 * math.sin(a) * (1.1 - z * .3), z))
    elif kind == 'spread':
        ends = []
        for a in range(7):
            q = TAU * a / 7
            e = (1.15 * math.cos(q), .9 * math.sin(q), 1.15 + .2 * math.sin(a * 2.1))
            tube(spline([(0, 0, .2), (.4 * math.cos(q), .35 * math.sin(q), .8), e], 14), lambda t: .13 * (1 - .75 * t), B, 8)
            ends.append((e, .95))
        ends += [((0, 0, 1.55), 1.3), ((.5, 0, 1.5), 1), ((-.5, 0, 1.45), 1)]
        foliage(c, ends, .52, 6, *em)
    else:
        for a in range(9):
            q = TAU * a / 9 + .2
            z0 = .1 + .1 * a
            e = (rnd.uniform(.8, 1.2) * math.cos(q), rnd.uniform(.6, 1) * math.sin(q), z0 + rnd.uniform(.5, 1.0))
            tube(spline([(0, 0, z0), (.45 * math.cos(q), .4 * math.sin(q), z0 + .1), (e[0] * .8, e[1] * .8, z0 + .55), e], 16), lambda t: .12 * (1 - .92 * t), B, 8)
        foliage(c, [((.7 * math.cos(a), .5 * math.sin(a), 1.1 + .3 * math.sin(a * 2)), .7) for a in np.linspace(0, TAU, 6)[:-1]], .34, 7, *em, n=90, leaf_s=.13)
    rock(1.0, mat('#4a5a34' if w not in ('corrupted',) else '#2c2434', 0, .9, '#5a4a34', 3, bump=[('noise', 12, .6)]), 3, 3, .12, flat=(1.15, 1.0, .16), facets=False, loc=(0, 0, -1.28))


# ------------------------------------------------------------------ fish and other food
FISH = {  # body colour, belly, length, height, fin colour, features
    'shrimp': ('#e08a6a', '#f8d0b0', 'shrimp'), 'sardine': ('#5f86a8', '#dfe8ee', .34, 1.0), 'trout': ('#7a8a50', '#e8d0b0', .42, 1.05), 'salmon': ('#c86a5c', '#f0d8c8', .46, 1.15),
    'lobster': ('#2f4a7a', '#4a6a9a', 'lobster'), 'swordfish': ('#3a5c9c', '#dce8f4', .44, 1.35), 'shark': ('#5c6a78', '#e8ecf0', .5, 1.4), 'anglerfish': ('#4a3a44', '#8a6a70', .78, .9),
    'elderfin': ('#4f8f78', '#d8c890', .56, 1.15), 'abyssmaw': ('#2c1c48', '#7a40c0', .72, 1.05)}


def fish(k, cooked=False):
    d = FISH[k]
    if d[2] == 'shrimp':
        for q, (x, z, r, s) in enumerate(((-.42, .28, .3, 1), (.42, -.02, -.5, .95), (-.2, -.55, 2.4, .85))):
            shrimp('#f08048' if cooked else d[0], (x, -.1 * q, z), r, s)
        return plate_dish() if cooked else None
    if d[2] == 'lobster':
        return lobster('#e03a1c' if cooked else d[0], cooked)
    body, belly, H, L = d
    if cooked:
        body, belly = '#a8602a', '#e0a860'
    m = mat(body, .25 if not cooked else 0, .28 if not cooked else .5, tuple(x * .5 for x in srgb(body)[:3]), 5, bump=[('scales', 11, .5, (1, 1, 1.2))], coat=.8, grad=('Z', -.34 * H / .45, .05, body), film=0,
            **({'cracks': (2.6, '#a040ff', 6, .06)} if k == 'abyssmaw' and not cooked else {}))
    m2 = mat(belly, .2, .3, coat=.8, bump=[('scales', 11, .3)])
    c = Clay((-1.7, -.6, -1.1), (1.7, .6, 1.1), 130, .1)
    c.path([(-L, 0, .0), (-L * .45, 0, .04), (L * .15, 0, .0), (L * .95, 0, .02)], [.09, H * .62, H * .66, .07], n=20)
    c.d = np.maximum(c.d, np.abs(c.Y) - .26)
    c.d = c.d * .9
    if k in ('anglerfish', 'abyssmaw'):
        c.ball((-L * .95, 0, -.12), (.4, .5, .2), sub=True, k=.05)
    elif k == 'shark':
        c.limb((-L, 0, .03), (-L * 1.12, 0, .06), .14, .05, k=.2)
        c.ball((-L * .8, 0, -.26), (.2, .5, .045), sub=True, k=.03)
    else:
        c.ball((-L * 1.02, 0, -.06), (.13, .5, .03), sub=True, k=.02)
    c.mesh(m)
    e = Clay((-1.7, -.6, -1.1), (1.7, .6, 1.1), 70)
    e.path([(-L * .82, 0, -.07), (-L * .3, 0, -.09), (L * .3, 0, -.07), (L * .7, 0, -.03)], [.06, H * .56, H * .52, .05], n=14)
    e.d = np.maximum(np.maximum(e.d, np.abs(e.Y) - .266), e.Z + .1)
    e.mesh(m2)
    fin = mat({'salmon': '#a84a44', 'swordfish': '#2a4480', 'elderfin': '#c8a040', 'abyssmaw': '#7a30d0'}.get(k, body) if not cooked else '#7a4018', 0, .5, bump=[('grain', 5, .7, (1, 1, .3))], sss=.2)
    tail = [(0, .05), (.46, .5), (.38, .1), (.38, -.1), (.46, -.5), (0, -.05)] if k not in ('swordfish', 'shark') else [(0, .06), (.42, .72), (.3, .1), (.24, -.06), (.36, -.55), (0, -.06)]
    plate(tail, .035, fin, .012, 1, loc=(L * .9, 0, .02))
    dz = H * .56
    if k == 'shark':
        plate([(-.3, 0), (.12, .56), (.3, .5), (.26, 0)], .05, fin, .02, 1, loc=(0, 0, dz - .04))
        plate([(0, 0), (.4, -.5), (.5, -.1)], .05, fin, .02, 1, loc=(-.35, -.24, -.16), rot=(-.6, 0, 0))
    elif k == 'swordfish':
        plate(spline([(-.6, 0), (-.5, .5), (-.1, .62), (.1, .2), (.5, .05), (.55, 0)], 30, True), .035, fin, .012, 1, loc=(0, 0, dz - .08))
        cone(.07, .004, 1.0, m, 10, loc=(-L * .96, 0, .0), rot=(0, -HALF, 0), scale=(.7, 1, 1))
    else:
        o = [(-.5, 0)] + [(-.45 + q * .16, .2 + .16 * (q % 2) + .12 * math.sin(q * .6)) for q in range(6)] + [(.55, 0)]
        plate(o, .035, fin, .012, 1, loc=(0, 0, dz - .06))
        plate([(-.16, 0), (.1, -.3), (.26, -.24), (.2, 0)], .035, fin, .012, 1, loc=(.1, 0, -dz + .05))
        plate([(0, .06), (.34, -.16), (.36, -.02), (.3, .1)], .03, fin, .01, 1, loc=(-.32, -.25, -.06), rot=(-.4, 0, 0))
    if k == 'elderfin':
        for q in range(3):
            plate([(0, .05), (.36, -.2), (.42, 0), (.32, .1)], .03, fin, .01, 1, loc=(-.1 + q * .3, -.22, -.2 - .02 * q), rot=(-.4, .3, 0))
    big = k in ('anglerfish', 'abyssmaw')
    ex = -L * .72 if not big else -L * .55
    ball(.1 if not big else .12, mat('#f0e8c8' if k != 'abyssmaw' else '#ffe060', 0, .1, coat=1, dirt=0, **({'emit': '#ffd040', 'emit_s': 2} if big and not cooked else {})), 24, 14, loc=(ex, -.21 if not big else -.24, .12), scale=(1, .5, 1))
    ball(.055, mat('#08080a', 0, .05, coat=1, dirt=0), 20, 12, loc=(ex - .01, -.26 if not big else -.3, .12), scale=(1, .5, 1))
    if big:
        for q in range(8):
            cone(.03, 0, .16 if q % 2 else .11, mat('#f4ecd0', 0, .3), 6, loc=(-L * 1.0 + q * .055, -.18 - .012 * q, -.26 + .005 * q))
            cone(.03, 0, .12, mat('#f4ecd0', 0, .3), 6, loc=(-L * 1.0 + q * .055, -.18 - .012 * q, .06), rot=(math.pi, 0, 0))
        tube(spline([(-.35, 0, .45), (-.7, 0, .85), (-1.05, 0, .7)], 16), lambda t: .035 * (1 - .5 * t), fin, 8)
        ball(.1, mat('#fff', 0, .3, emit='#60ffd8' if k == 'anglerfish' else '#c060ff', emit_s=4 if not cooked else .3, dirt=0), 20, 12, loc=(-1.08, 0, .66))
    if cooked:
        for q in range(4):
            tube([(-.45 + q * .27, -.272, -.2), (-.3 + q * .27, -.272, .22)], .022, mat('#3a1c0c', 0, .8), 6)
        plate_dish()


def plate_dish(z=-.62, r=1.3, lemon=True):
    lathe([(0, 0), (r * .7, .02), (r * .98, .12), (r, .15), (r * .94, .13), (r * .68, .05), (0, .04)], mat('#e4dcc8', 0, .25, wear='#fff', coat=.6), 60, loc=(0, .1, z), rot=(.18, 0, 0))
    if lemon:
        lathe([(0, 0), (.2, 0), (.2, .05), (0, .05)], mat('#f8d840', 0, .4), 30, 'Y', loc=(.86, -.62, z + .2), rot=(-.3, 0, -.3))
        for q in range(3):
            leaf((-.8 + q * .1, -.68, z + .08), (-.8, .6 - q * .5, .3), '#4f9a34', .26)


def shrimp(c, loc, r, s=1.0):
    m = mat(c, 0, .3, tuple(min(1, x * 1.5) for x in srgb(c)[:3]), 6, coat=.8, sss=.25, bump=[('noise', 8, .1)])
    obs = []
    P = spline([(-.42, 0, .1), (-.1, 0, .32), (.28, 0, .22), (.42, 0, -.1), (.24, 0, -.34)], 16)
    for q, p in enumerate(P):
        t = q / (len(P) - 1)
        obs.append(ball(.2 * (1 - .58 * t), m, 20, 12, loc=tuple(p), scale=(1, .85, 1)))
    for q in range(5):
        p = P[4 + q * 2]
        obs.append(tube([tuple(p), (p[0] * .5, -.05, p[2] * .5 - .12)], lambda t: .025 * (1 - .8 * t), m, 6))
    for q in range(2):
        obs.append(tube(spline([(-.55, -.06, .1), (-.8, -.1, .3 + q * .1), (-.75 + q * .2, -.1, .7 + q * .08)], 14), .012, m, 6))
    obs.append(ball(.035, mat('#101014', 0, .1, coat=1), 12, 8, loc=(-.52, -.14, .16)))
    for a in (-.4, 0, .4):
        obs.append(plate([(0, .03), (.22, .08), (.22, -.08), (0, -.03)], .02, m, .006, 1, loc=(.2, 0, -.38), rot=(0, 2.3 + a, 0)))
    group(obs, loc=loc, rot=(0, r, 0), scale=s)


def lobster(c, cooked):
    m = mat(c, .1, .3, tuple(x * .45 for x in srgb(c)[:3]), 5, wear=tuple(min(1, x * 2 + .1) for x in srgb(c)[:3]), coat=.8, bump=[('noise', 12, .25)])
    ball(.36, m, loc=(0, 0, .25), scale=(.8, .7, 1.25))
    for q in range(5):
        ball(.3 - q * .03, m, 28, 14, loc=(0, 0, -.2 - q * .2), scale=(1, .7, .5))
    for a in (-.7, -.35, 0, .35, .7):
        plate(spline([(0, 0), (.12, -.2), (0, -.42), (-.12, -.2)], 20, True), .05, m, .015, 1, loc=(0, 0, -1.08), rot=(0, a, 0))
    for s in (-1, 1):
        tube(spline([(s * .25, 0, .45), (s * .62, 0, .4), (s * .66, 0, .78)], 14), .075, m, 10)
        cl = Clay((-1.1, -.4, .5), (1.1, .4, 1.7), 90, .04)
        cl.ball((s * .64, 0, 1.0), (.2, .13, .27))
        cl.path([(s * .74, 0, 1.1), (s * .78, 0, 1.32), (s * .64, 0, 1.52)], [.1, .08, .02], n=10)
        cl.path([(s * .52, 0, 1.14), (s * .46, 0, 1.3), (s * .54, 0, 1.44)], [.07, .05, .015], n=10)
        cl.mesh(m)
        for q in range(4):
            tube(spline([(s * .22, .02, .2 - q * .12), (s * .55, 0, .16 - q * .2), (s * .72, 0, -.1 - q * .22)], 12), lambda t: .036 * (1 - .7 * t), m, 6)
        tube(spline([(s * .1, -.1, .6), (s * .3, -.1, 1.1), (s * .1, -.1, 1.7)], 14), .013, m, 6)
        ball(.045, mat('#0a0a0c', 0, .1, coat=1), 12, 8, loc=(s * .13, -.2, .56))


def meat(cooked):
    c = '#8a4420' if cooked else '#c03a34'
    m = mat(c, 0, .35 if not cooked else .45, tuple(x * .45 for x in srgb(c)[:3]), 4, coat=.7, bump=[('noise', 6, .4)], sss=.15, sss_col='#ff4020')
    c1 = Clay((-1.2, -.9, -.9), (1.2, .9, .9), 90, .2)
    c1.ball((.15, 0, 0), (.72, .5, .56)).ball((-.35, 0, .08), (.4, .34, .36))
    c1.rough(.025, 4, 2)
    c1.mesh(m)
    b = mat('#efe4cc', 0, .45, wear='#fff', bump=[('noise', 10, .2)])
    tube([(-.6, 0, .12), (-1.15, 0, .3)], .1, b, 14)
    for s in (-1, 1):
        ball(.13, b, 20, 12, loc=(-1.2 + .02 * s, 0, .32 + s * .1))
    if not cooked:
        fat = mat('#f4dcd0', 0, .4, coat=.4)
        tube(spline([(-.2, -.44, .34), (.3, -.5, .3), (.72, -.32, .1), (.7, -.35, -.3)], 24), lambda t: .05 + .02 * math.sin(t * 20), fat, 8, flat=.5)
        ball(.13, fat, 20, 12, loc=(.3, -.44, -.06), scale=(1.2, .4, .9))
    else:
        for q in range(3):
            tube([(-.1 + q * .28, -.5, -.3), (.1 + q * .28, -.52, .32)], .025, mat('#241008', 0, .8), 6)
        plate_dish(-.66, 1.3)


def bowl(content, c='#7a4c2c', bits=(), glow=None):
    w = mat(c, 0, .5, '#5a3418', 4, stretch=(1, 1, .3), wear='#d8a868', bump=[('grain', 4, .3)], coat=.2)
    lathe([(.0, -.55), (.42, -.55), (.46, -.5), (.86, -.1), (.98, .22), (.92, .24), (.8, -.04), (.5, -.3), (0, -.34)], w, 60)
    lathe([(0, .1), (.86, .1), (.88, .06), (.8, -.1), (0, -.12)], mat(content, 0, .25, tuple(x * .6 for x in srgb(content)[:3]), 5, coat=.8, bump=[('noise', 5, .3)], **({'emit': glow, 'emit_s': .7} if glow else {})), 60)
    rnd = random.Random(len(content) + len(bits))
    for q in range(16):
        b = bits[q % len(bits)] if bits else content
        a, r = rnd.uniform(0, TAU), rnd.uniform(0, .72)
        rock(rnd.uniform(.09, .16), mat(b, 0, .4, coat=.5), q, 2, loc=(r * math.cos(a), r * math.sin(a), .12))
    for q in range(3):
        leaf((.1 * q - .1, -.1 * q, .2), (-1.2, .6 * q, q), '#4f9a34', .24)


def pie(crust='#d89a48', fill='#a02a3a', whole=True, glow=None):
    m = mat(crust, 0, .5, '#a0602a', 5, coat=.35, bump=[('noise', 9, .35)], wear='#7a3c14', wear_amt=.5)
    f = mat(fill, 0, .2, coat=1, bump=[('noise', 7, .5)], **({'emit': glow, 'emit_s': .8} if glow else {}))
    lathe([(0, -.4), (.72, -.4), (.95, .02), (.86, .06), (0, .04)], mat('#8a8c92', 1, .35, wear='#fff'), 60)
    lathe([(0, .06), (.82, .06), (.84, .1), (.0, .16)], f, 60)
    P = [(.92 * math.cos(a), .92 * math.sin(a), .1) for a in np.linspace(0, TAU, 90, endpoint=False)]
    tube(P, lambda t: .1 + .025 * math.sin(t * TAU * 22), m, 12, closed=True)
    for q in range(-3, 4):
        w = math.sqrt(max(0, .84 ** 2 - (q * .24) ** 2))
        for ax in (0, 1):
            pts = [((q * .24, t, .17 + .02 * math.sin(t * 13 + q * 3.14 + ax * 3.14)) if ax == 0 else (t, q * .24, .17 + .02 * math.sin(t * 13 + q * 3.14 + ax * 3.14))) for t in np.linspace(-w, w, 16)]
            tube(pts, .055, m, 8, flat=.45)


def bread():
    m = mat('#c88a40', 0, .6, '#8f5420', 3, bump=[('noise', 7, .35)], wear='#f0c880', coat=.1)
    c = Clay((-1.3, -.8, -.7), (1.3, .8, .8), 100, .1)
    c.ball((0, 0, 0), (1.0, .5, .42))
    for q in range(4):
        c.limb((-.62 + q * .4, -.4, .36), (-.42 + q * .4, .3, .46), .05, .05, k=.05, sub=True)
    c.cut((0, 0, -1), .26)
    c.mesh(m)
    for q in range(4):
        tube(spline([(-.62 + q * .4, -.36, .3), (-.52 + q * .4, -.05, .43), (-.42 + q * .4, .24, .38)], 12), .035, mat('#f0d8a0', 0, .7, bump=[('noise', 14, .4)]), 8)


def cake(c1='#f0c860', c2='#fff4d8', top='#e88820', n=3, glow=None):
    for q in range(n):
        r = .82 - q * .2
        lathe([(0, 0), (r, 0), (r + .02, .04), (r + .02, .26), (r - .04, .32), (0, .32)], mat(c1, 0, .6, bump=[('noise', 12, .3)]), 60, loc=(0, 0, -.6 + q * .36))
        P = [(r * math.cos(a), r * math.sin(a), -.27 + q * .36) for a in np.linspace(0, TAU, 60, endpoint=False)]
        tube(P, lambda t: .06 + .03 * math.sin(t * TAU * 11), mat(c2, 0, .3, coat=.8), 10, closed=True)
        lathe([(0, 0), (r, 0), (r - .02, .04), (0, .05)], mat(c2, 0, .3, coat=.8), 60, loc=(0, 0, -.28 + q * .36))
    for q in range(5):
        a = TAU * q / 5
        ball(.1, mat(top, 0, .15, coat=1, **({'emit': glow, 'emit_s': 1.2} if glow else {})), 20, 12, loc=(.2 * math.cos(a), .2 * math.sin(a), .54 - .36 * (3 - n)))


def feast(glow=None):
    lathe([(0, 0), (1.2, .02), (1.36, .1), (1.3, .12), (1.1, .06), (0, .05)], mat('#d8a840', 1, .25, wear='#fff0b0'), 60, loc=(0, 0, -.7), scale=(1.1, .8, 1))
    m = mat('#a85a24', 0, .35, '#7a3814', 3, coat=.8, bump=[('noise', 8, .3)])
    c = Clay((-1.2, -1, -.7), (1.2, 1, 1.0), 90, .12)
    c.ball((0, 0, .0), (.62, .5, .48)).ball((.0, -.2, .16), (.42, .34, .36))
    for s in (-1, 1):
        c.limb((s * .42, -.2, -.1), (s * .74, -.42, .2), .22, .1)
        c.limb((s * .5, .1, .1), (s * .7, -.15, -.25), .15, .1)
    c.mesh(m)
    b = mat('#f4ead4', 0, .4)
    for s in (-1, 1):
        tube([(s * .74, -.42, .2), (s * .88, -.52, .36)], .05, b, 10)
        ball(.08, b, 14, 8, loc=(s * .9, -.53, .38))
    for q in range(11):
        a = math.pi + math.pi * q / 10
        col = ['#d83028', '#e8a020', '#7a2a6a', '#5f9a30'][q % 4]
        ball(.15, mat(col, 0, .25, coat=1, **({'emit': glow, 'emit_s': .5} if glow else {})), 20, 12, loc=(1.08 * math.cos(a), .75 * math.sin(a), -.52))
        leaf((1.0 * math.cos(a + .1), .72 * math.sin(a + .1), -.6), (-1.0, math.cos(a) * 1.2, 0), '#4f8f34', .28)


# ------------------------------------------------------------------ plants
def herb(c, kind, fl=None, glow=None, seed=0):
    rnd = random.Random(seed)
    st = mat('#4f7a3a', 0, .6)
    e = dict(emit=glow, es=.5) if glow else {}
    n = 7
    for q in range(n):
        a = (q - (n - 1) / 2) * .26
        L = 1.35 - abs(a) * .5 + rnd.uniform(-.1, .1)
        tip = (math.sin(a) * L, rnd.uniform(-.15, .15), math.cos(a) * L - .7)
        P = spline([(0, 0, -.95), (math.sin(a) * L * .4, 0, -.7 + math.cos(a) * L * .45), tip], 14)
        tube(P, lambda t: .03 * (1 - .5 * t), st, 7)
        if kind == 'broad':
            leaf(tuple(P[8]), (rnd.uniform(-.3, .2), a * 1.2, rnd.uniform(-.4, .4)), c, .62, .55, **e)
        elif kind == 'fine':
            for k in range(4, 14, 2):
                for s in (-1, 1):
                    leaf(tuple(P[k]), (rnd.uniform(-.3, .3), a + s * .9, 0), c, .26, .38, **e)
        elif kind == 'spike':
            leaf(tuple(P[6]), (0, a * 1.3, rnd.uniform(-.5, .5)), c, .85, .24, **e)
        elif kind == 'curl':
            tube(spline([tuple(P[8]), (tip[0] * 1.15, -.1, tip[2] + .1), (tip[0] * 1.35 + .1, -.15, tip[2] - .1), (tip[0] * 1.15, -.18, tip[2] - .2)], 20), lambda t: .075 * (1 - .8 * t), mat(c, 0, .5, coat=.3, **({'emit': glow, 'emit_s': .5} if glow else {})), 8, flat=.5)
            leaf(tuple(P[6]), (0, a + .7, 0), c, .3, .5, **e)
        if fl and q % 2 == 0:
            flower(tip, fl, .2, glow)
    for q in range(4):
        ring(.12, .022, mat('#b89868', 0, .8, bump=[('noise', 20, .4)]), 20, 6, loc=(0, 0, -.8 + q * .035), rot=(HALF, .1 * q, 0))


def flower(p, c, r=.3, glow=None, petals=6, core='#f8d040', tilt=.0):
    m = mat(c, 0, .5, coat=.2, sss=.2, sss_col=c, **({'emit': glow, 'emit_s': .8} if glow else {}))
    obs = []
    for q in range(petals):
        o = spline([(0, 0), (r * .42, r * .5), (0, r * 1.05), (-r * .42, r * .5)], 20, True)
        obs.append(plate(o, .02, m, .006, 1, dome=.03, rot=(0, TAU * q / petals, 0)))
    obs.append(ball(r * .26, mat(core, 0, .6, bump=[('noise', 30, .6)], **({'emit': glow, 'emit_s': 1.5} if glow else {})), 18, 10, loc=(0, -.04, 0), scale=(1, .6, 1)))
    group(obs, loc=(p[0], p[1] - .04, p[2]), rot=(tilt, 0, 0))


HERBS = {'dawnleaf': ('#7ab04a', 'broad', '#f8d860', None), 'bitterroot': ('#7a6a3a', 'curl', None, None), 'silverthyme': ('#a8c0b8', 'fine', '#e0e0ff', None), 'emberwort': ('#b8502a', 'spike', '#ff9030', '#ff7020'),
         'frostsage': ('#8fc8e0', 'broad', '#e8faff', '#80d0ff'), 'nightbloom': ('#3a3a6a', 'broad', '#7a5ae0', '#7050ff'), 'dragonmoss': ('#a02828', 'curl', None, '#ff4020'), 'soulvine': ('#4fd0a8', 'curl', '#e0fff4', '#40ffc0')}


def mushrooms(c, st='#e8dcc4', glow=None, spots=None):
    rnd = random.Random(4)
    for x, y, h, r, t in ((0, 0, .75, .62, .05), (-.62, -.12, .4, .4, -.2), (.6, -.1, .48, .36, .25), (.25, -.5, .12, .26, .1)):
        obs = [lathe([(.17 * r / .5, -.9), (.13 * r / .5, -.4), (.15 * r / .5, h - .3)], mat(st, 0, .6, bump=[('grain', 5, .3)]), 24, smooth=80)]
        m = mat(c, 0, .35, tuple(q * .5 for q in srgb(c)[:3]), 3, coat=.5, **({'emit': glow, 'emit_s': .9} if glow else {}))
        obs.append(lathe([(.0, .52 * r), (.4 * r, .46 * r), (.8 * r, .22 * r), (r, -.12 * r), (.92 * r, -.2 * r), (.3 * r, -.06 * r), (0, -.05 * r)], m, 44, smooth=80, loc=(0, 0, h - .25)))
        if spots:
            for q in range(9):
                a, e = rnd.uniform(0, TAU), rnd.uniform(.2, 1.2)
                obs.append(ball(.08 * r / .5, mat(spots, 0, .5, **({'emit': glow, 'emit_s': 2} if glow else {})), 14, 8, loc=(.86 * r * math.cos(a) * math.sin(e), .86 * r * math.sin(a) * math.sin(e), h - .25 + .5 * r * math.cos(e) + .02), scale=(1, 1, .5)))
        group(obs, loc=(x, y, 0), rot=(0, t, 0))


def berries(c='#c02038', n=13, lf='#4f8a34', r=.24, glow=None):
    rnd = random.Random(2)
    m = mat(c, 0, .15, coat=1, sss=.2, sss_col=c, **({'emit': glow, 'emit_s': .8} if glow else {}))
    for q in range(n):
        a, k = rnd.uniform(0, TAU), rnd.uniform(0, .6)
        z = -.5 + .75 * (q / n)
        ball(r * rnd.uniform(.85, 1.1), m, 24, 14, loc=(k * math.cos(a) * (1.1 - q / n), -.2 + k * .5 * math.sin(a), z))
    tube(spline([(0, .1, .2), (.05, .1, .6), (.3, .1, 1.0)], 12), .035, mat('#5a4028', 0, .8), 8)
    for q in range(4):
        leaf((0, 0, .42), (-.4, -1.5 + q * .95, 0), lf, .62, .6)


def lotus(c, glow, core='#fff0a0'):
    m = mat(c, 0, .35, coat=.4, sss=.2, sss_col=c, emit=glow, emit_s=.55)
    for k, (n, r, t) in enumerate(((9, 1.0, 1.25), (8, .85, .85), (6, .66, .45))):
        for q in range(n):
            a = TAU * (q + .5 * k) / n
            o = spline([(0, 0), (.24 * r, .4 * r), (0, r), (-.24 * r, .4 * r)], 22, True)
            p = plate(o, .025, m, .008, 1, dome=.09)
            p.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0, -.12, -.35 + k * .05)) @ Matrix.Rotation(t, 4, 'X')
    ball(.2, mat(core, 0, .5, emit=glow, emit_s=2.4, dirt=0), loc=(0, 0, -.1))


def flax():
    st = mat('#c8b070', 0, .7)
    for q in range(16):
        a = (q - 7.5) * .055
        L = 1.9 + .1 * math.sin(q * 5)
        tube(spline([(math.sin(a) * -.5, (q % 3) * .05 - .05, -1.1), (0, (q % 3) * .05, -.3), (math.sin(a * 2.2) * L * .55, 0, L - 1.1)], 12), .025, st, 6)
        flower((math.sin(a * 2.2) * L * .55, 0, L - 1.1), '#5a80e0', .15, petals=5)
    for q in range(5):
        ring(.2, .025, mat('#8a6a3a', 0, .8), 24, 6, loc=(0, .02, -.38 + q * .04), rot=(HALF, .08 * q, 0))


def honey():
    m = mat('#e8a020', 0, .15, trans=.35, coat=1, sss=.3, sss_col='#ff9000')
    w = mat('#d89030', 0, .5, wear='#ffe090')
    for i in range(-2, 3):
        for j in range(-2, 3):
            x, z = (i + .5 * (j % 2)) * .42, j * .365
            if abs(x) + abs(z) < 1.25:
                P = [(x + .235 * math.cos(a), 0, z + .235 * math.sin(a)) for a in [math.pi / 6 + k * TAU / 6 for k in range(6)]]
                tube(P, .055, w, 6, closed=True, flat=2.6)
                if (i + j) % 3:
                    plate([(p[0], p[2]) for p in P], .12, m, .01, 1)
    tube(spline([(.5, -.1, -.6), (.52, -.12, -1.0), (.5, -.12, -1.2)], 14), lambda t: .06 + .05 * t, m, 12)


def cocoon():
    m = mat('#f4f0e4', 0, .5, bump=[('grain', 9, .7, (2, 2, 2))], sheen=.8)
    for x, z, r in ((-.42, .1, .3), (.4, .0, -.35), (0, -.35, 1.4)):
        ball(.4, m, loc=(x, -.1 if z < 0 else 0, z), scale=(.72, .72, 1.4), rot=(0, r, 0))
    tube(spline([(-1.0, 0, .9), (-.3, .1, .62), (.4, .1, .7), (1.05, 0, .55)], 20), lambda t: .07 * (1 - .4 * t), mat('#5a4028', 0, .8, bump=[('grain', 4, .6)]), 10)
    for q in range(3):
        leaf((-.7 + q * .6, 0, .7), (0, -.5 + q * .7, 0), '#6a9a40', .42, .55)


def feather(c='#e8e4dc', c2='#8a5a34', n=3):
    for k in range(n):
        a = (k - (n - 1) / 2) * .42
        m = mat(c if k % 2 else c2, 0, .6, bump=[('grain', 9, .6, (.4, 1, 1))], sheen=.3)
        o = spline([(0, -.6), (.2, -.3), (.27, .3), (.12, .85), (0, 1.0), (-.12, .8), (-.24, .25), (-.18, -.35)], 50, True)
        group([plate(o, .02, m, .006, 1, dome=.05), tube([(0, -.07, -1.1), (0, -.06, .85)], lambda t: .026 * (1 - .7 * t), mat('#f4ecd8', 0, .4), 8)], loc=(a * .7, k * .1, -abs(a) * .2), rot=(0, a, 0))


VEG = ['potato', 'wheat', 'carrot', 'cabbage', 'tomato', 'pumpkin', 'strawberry', 'melon', 'apple', 'sunfruit', 'starfruit']


def crop(k):
    if k == 'potato':
        m = mat('#b88850', 0, .7, '#8a5c30', 5, bump=[('noise', 9, .4)])
        for q, p in enumerate(((-.42, 0, -.1), (.42, -.1, -.15), (0, -.1, .32))):
            rock(.46, m, q + 3, 3, .3, flat=(1.15, .85, .85), facets=False, loc=p)
            for j in range(4):
                ball(.03, mat('#5a3a1c', 0, .9), 8, 6, loc=(p[0] + .2 * math.cos(j * 2), p[1] - .36, p[2] + .18 * math.sin(j * 2)))
    elif k == 'wheat':
        m = mat('#e0b048', 0, .6, wear='#fff0b0')
        for q in range(9):
            a = (q - 4) * .13
            P = spline([(-math.sin(a) * .4, (q % 3) * .05, -1.1), (0, 0, -.35), (math.sin(a) * 1.4, 0, math.cos(a) * .9 - .1)], 16)
            tube(P, .022, m, 6)
            for j in range(6):
                for s in (-1, 1):
                    p = P[-1] * (1 - j * .075) + P[8] * j * .075
                    ball(.06, m, 10, 6, loc=(p[0] + s * .05, p[1] - .02, p[2] + .28 - j * .02), scale=(.7, .7, 1.6), rot=(0, a + s * .4, 0))
        for q in range(4):
            ring(.15, .028, mat('#a87838', 0, .8), 24, 6, loc=(0, 0, -.42 + q * .05), rot=(HALF, .1 * q, 0))
    elif k == 'carrot':
        m = mat('#f07820', 0, .4, '#c85010', 4, coat=.4, bump=[('noise', 8, .3, (.6, .6, 4))])
        for x, r in ((-.32, .28), (.32, -.22), (0, .02)):
            obs = [lathe([(0.01, -1.0), (.08, -.7), (.2, 0), (.27, .4), (.2, .52), (0, .54)], m, 26, smooth=80)]
            for q in range(5):
                obs += leaf((0, 0, .5), (0, -.7 + q * .35, q), '#4f9a30', .55, .28)
            group(obs, loc=(x, -.15 if x == 0 else 0, 0), rot=(0, r, 0))
    elif k == 'cabbage':
        ball(.62, mat('#a8d070', 0, .45, bump=[('noise', 6, .4)], coat=.3))
        for ring_n, r, t in ((7, .72, .3), (6, .64, .7)):
            for q in range(ring_n):
                a = TAU * q / ring_n + t
                o = spline([(-.18, -.5), (-.52, 0), (-.4, .5), (0, .66), (.4, .5), (.52, 0), (.18, -.5)], 34, True)
                p = plate(o, .03, mat('#6fae48' if r > .7 else '#94c860', 0, .45, bump=[('noise', 5, .5)], coat=.3), .008, 1, dome=.24)
                p.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0, -r * .72, -.05)) @ Matrix.Rotation(-.25 + t * .3, 4, 'X')
    elif k == 'tomato':
        for p, s in (((-.4, 0, 0), 1), ((.42, -.05, -.06), .92), ((.02, -.35, -.2), .8)):
            c = Clay((-.8, -.8, -.7), (.8, .8, .7), 60)
            c.ball((0, 0, 0), (.52, .52, .43))
            c.d = c.d + .025 * np.cos(np.arctan2(c.Y, c.X) * 6) * np.clip(np.abs(c.Z) + .3, 0, 1)
            o = c.mesh(mat('#d82818', 0, .12, coat=1, sss=.1))
            o.location, o.scale = p, (s,) * 3
            for q in range(5):
                leaf((p[0], p[1], p[2] + .4 * s), (-.9, TAU * q / 5, 0), '#4f8a30', .26 * s, .3)
            tube([(p[0], p[1], p[2] + .38 * s), (p[0] + .05, p[1], p[2] + .6 * s)], .035, mat('#4f7a30', 0, .7), 8)
    elif k == 'pumpkin' or k == 'melon':
        c = Clay((-1.1, -1.1, -.9), (1.1, 1.1, .9), 100)
        c.ball((0, 0, 0), (.95, .95, .74 if k == 'pumpkin' else .88))
        a = np.arctan2(c.Y, c.X)
        if k == 'pumpkin':
            c.d = c.d + .05 * (1 - np.abs(np.cos(a * 5))) ** 2 * 1.4
            c.mesh(mat('#e87818', 0, .35, '#c05408', 3, coat=.5))
            tube(spline([(0, 0, .55), (.05, 0, .85), (.28, 0, 1.0)], 12), lambda t: .13 * (1 - .4 * t), mat('#5f7a34', 0, .7, bump=[('grain', 4, .6)]), 10)
        else:
            c.mesh(mat('#3f8a34', 0, .25, '#1c4a1c', 3, (.45, .55), stretch=(2.2, 2.2, .2), coat=.8))
            tube(spline([(0, 0, .8), (.05, 0, 1.0), (.2, 0, 1.08)], 12), .05, mat('#5f7a34', 0, .7), 8)
        for q in range(3):
            leaf((-.1, -.1, .62 if k == 'pumpkin' else .8), (-.7, -1.2 + q * 1.1, 0), '#4f8a30', .5, .75)
        tube(spline([(0, 0, .7), (-.4, -.2, .9), (-.7, -.3, .6), (-.6, -.4, .4)], 24), .022, mat('#5f8a34', 0, .7), 6)
    elif k == 'strawberry':
        m = mat('#e01c28', 0, .18, coat=1, sss=.1, bump=[('cells', 11, -.5)])
        for p, r in (((-.38, 0, 0), .2), ((.4, -.05, -.05), -.25), ((0, -.3, .1), 0)):
            obs = [lathe([(.01, -.7), (.16, -.6), (.38, -.15), (.4, .15), (.25, .34), (0, .36)], m, 34, smooth=80)]
            rnd = random.Random(5)
            for q in range(26):
                a, z = rnd.uniform(0, TAU), rnd.uniform(-.5, .2)
                rr = np.interp(z, [-.7, -.6, -.15, .15, .34], [.01, .16, .38, .4, .25])
                obs.append(ball(.022, mat('#f8e080', 0, .4), 8, 5, loc=(rr * math.cos(a), rr * math.sin(a), z), scale=(.7, .7, 1.4)))
            for q in range(6):
                obs += leaf((0, 0, .3), (-1.1, TAU * q / 6, 0), '#4f9a30', .28, .35)
            group(obs, loc=p, rot=(0, r, 0))
    else:
        col, gl = {'apple': ('#d02a20', None), 'sunfruit': ('#ffb020', '#ff9010'), 'starfruit': ('#b0d0ff', '#80b0ff')}[k]
        for p, s in (((-.36, 0, -.05), 1), ((.42, -.15, -.12), .92)):
            if k == 'starfruit':
                o = plate([(math.cos(a) * (.62 if q % 2 == 0 else .3), math.sin(a) * (.62 if q % 2 == 0 else .3)) for q, a in enumerate(np.linspace(HALF, HALF + TAU, 10, endpoint=False))], .36, mat(col, 0, .12, trans=.3, coat=1, emit=gl, emit_s=.9), .12, 4, loc=p, rot=(0, .2 * s, 0))
            else:
                c = Clay((-.8, -.8, -.8), (.8, .8, .8), 60)
                c.ball((0, 0, 0), (.54, .54, .5)).ball((0, 0, .56), .16, k=.14, sub=True)
                o = c.mesh(mat(col, 0, .15, '#f0c040' if k == 'apple' else None, 1.5, (.6, .75), coat=1, **({'emit': gl, 'emit_s': .5} if gl else {})))
                o.location, o.scale = p, (s,) * 3
            tube(spline([(p[0], p[1], p[2] + .36), (p[0] + .06, p[1], p[2] + .78)], 8), .032, mat('#5a4028', 0, .8), 8)
            leaf((p[0] + .04, p[1], p[2] + .58), (-.2, 1.0, 0), '#4f8a30', .4, .5)


def seeds(c, big=False, glow=None):
    m = mat(c, 0, .4, tuple(x * .5 for x in srgb(c)[:3]), 6, coat=.4, **({'emit': glow, 'emit_s': .8} if glow else {}))
    cl = Clay((-1, -1, -1), (1, 1, 1.0), 80, .1)
    cl.ball((0, 0, -.3), (.66, .56, .52)).limb((0, 0, 0), (0, 0, .5), .4, .34).ball((0, 0, .7), (.3, .3, .34), sub=True, k=.04)
    cl.box((0, 0, 1.0), (2, 2, .36), sub=True)
    cl.rough(.02, 5, 3)
    cl.mesh(mat('#a08458', 0, .85, bump=[('weave', 34, .5), ('noise', 5, .3)], wear='#d8c090'))
    for q in range(3):
        ring(.375, .03, mat('#5a3a20', 0, .8), 40, 6, loc=(0, 0, .28 + q * .045), rot=(HALF, .06 * q, 0), scale=(1, 1, 1))
    rnd = random.Random(1)
    for q in range(26):
        a, r = rnd.uniform(0, TAU), rnd.uniform(0, .24)
        ball(.085, m, 12, 8, loc=(r * math.cos(a), r * math.sin(a), .58 + .08 * rnd.random()), scale=(1, .8, 1.35), rot=(rnd.uniform(0, 3), rnd.uniform(0, 3), 0))
    for q in range(9):
        a = math.pi + math.pi * q / 8
        ball(.1 if not big else .14, m, 14, 8, loc=(.92 * math.cos(a) + rnd.uniform(-.1, .1), .7 * math.sin(a) + rnd.uniform(-.1, .1), -.74), scale=(1.3, .85, .8), rot=(0, 0, rnd.uniform(0, 3)))


def sapling(c, glow=None):
    lathe([(0, -.95), (.42, -.95), (.56, -.2), (.62, -.2), (.62, -.08), (.5, -.08), (.46, -.2), (0, -.22)], mat('#a85c34', 0, .7, '#7a3c20', 4, wear='#e8a878', bump=[('noise', 8, .3)]), 40)
    lathe([(0, -.14), (.5, -.16)], mat('#3a2818', 0, .95, bump=[('noise', 12, .9)]), 30)
    tube(spline([(0, 0, -.2), (.04, 0, .3), (-.03, 0, .8)], 12), lambda t: .05 * (1 - .5 * t), mat('#6a4a2c', 0, .8), 8)
    rnd = random.Random(3)
    for q in range(12):
        z = .1 + .07 * q
        leaf((.02, 0, z), (rnd.uniform(-.5, .1), (1 if q % 2 else -1) * (1.1 - q * .06), rnd.uniform(-.6, .6)), c, .5 - q * .015, .5, **(dict(emit=glow, es=.6) if glow else {}))


# ------------------------------------------------------------------ potions
def potion(c, shape=0, glow=None, metal='#c8a048', level=.62):
    glass = mat('#eaf4ff', 0, .02, trans=1.0, ior=1.18, dirt=0, spec=.8)
    P = [
        [(0, -.85), (.5, -.84), (.72, -.6), (.74, -.3), (.55, .0), (.22, .22), (.2, .62), (.28, .66), (.28, .74), (.2, .75)],
        [(0, -.9), (.34, -.9), (.4, -.84), (.4, .25), (.32, .38), (.2, .46), (.2, .68), (.28, .72), (.28, .8), (.2, .81)],
        [(0, -.75), (.62, -.75), (.72, -.68), (.6, -.45), (.24, .3), (.2, .4), (.2, .66), (.28, .7), (.28, .78), (.2, .79)],
        [(0, -.95), (.12, -.9), (.45, -.55), (.62, -.15), (.55, .2), (.24, .42), (.2, .5), (.2, .7), (.28, .74), (.28, .82), (.2, .83)],
        [(0, -.85), (.56, -.85), (.6, -.8), (.6, .12), (.54, .2), (.22, .28), (.2, .6), (.28, .64), (.28, .72), (.2, .73)],
        [(0, -.9), (.3, -.88), (.5, -.7), (.52, -.48), (.32, -.24), (.4, -.02), (.4, .14), (.22, .32), (.19, .62), (.27, .66), (.27, .74), (.19, .75)]][shape % 6]
    segs = 4 if shape % 6 == 4 else 48
    pr = spline(P, 60) if shape % 6 in (0, 3, 5) else P
    lathe([(max(float(p[0]), 0), float(p[1])) for p in pr], glass, segs if segs > 4 else 6, smooth=60 if segs > 4 else 25, caps=False)
    zs = [p[1] for p in P]
    top = P[0][1] + (.35 - P[0][1]) * level + (.12 if shape % 6 == 1 else 0)
    inner = [(max(0, float(p[0]) - .045), float(p[1]) + .03) for p in (pr if len(pr) > 20 else spline(P, 60)) if p[1] < top]
    inner.append((inner[-1][0], top))
    inner.append((0, top))
    lathe(inner, mat(c, 0, .15, tuple(min(1, x * 2.2 + .03) for x in srgb(c)[:3]), 2.4, emit=glow or c, emit_s=.95 if glow else .4, dirt=0, coat=1), segs if segs > 4 else 6, smooth=60 if segs > 4 else 25)
    rnd = random.Random(shape)
    for q in range(6):
        ball(rnd.uniform(.02, .05), mat('#ffffff', 0, .1, emit=glow or c, emit_s=1.6, dirt=0), 10, 6, loc=(rnd.uniform(-.25, .25), -.3, rnd.uniform(-.6, top - .1)))
    z = P[-1][1]
    lathe([(.0, -.14), (.17, -.14), (.2, .12), (.0, .14)], mat('#a87848', 0, .8, '#7a5030', 9, bump=[('noise', 16, .5)]), 20, loc=(0, 0, z + .04))
    M = mat(metal, 1, .28, wear='#fff4c8')
    ring(.225, .035, M, 40, 8, loc=(0, 0, z - .2), rot=(HALF, 0, 0))
    if shape % 6 in (0, 3):
        r = .72 if shape % 6 == 0 else .62
        zz = -.42 if shape % 6 == 0 else -.12
        ring(r + .02, .028, M, 60, 8, loc=(0, 0, zz), rot=(HALF, 0, 0))
    if shape >= 6:
        gem(.1, .07, mat(c, 0, .1, coat=1, emit=glow or c, emit_s=1.2), 6, loc=(0, -.28, z - .2))
        for s in (-1, 1):
            tube(spline([(s * .22, 0, z - .2), (s * .5, 0, z - .1), (s * .46, 0, z - .42), (s * .34, 0, z - .5)], 18), lambda t: .038 * (1 - .4 * t), M, 8)
    # a light behind so the liquid glows through
    pl = area((0, 3.2, .4), (0, 0, -.2), 2.2, 90)
    pl.visible_glossy = False


# ------------------------------------------------------------------ runes, bones, trophies
GLYPH = {  # strokes on a -1..1 grid
    'gale': [[(-.6, .3), (.2, .3), (.5, .55), (.2, .75)], [(-.7, 0), (.5, 0), (.7, -.25), (.4, -.45)], [(-.5, -.35), (.0, -.35), (.2, -.6)]],
    'tide': [[(-.7, .35), (-.35, .6), (0, .35), (.35, .6), (.7, .35)], [(-.7, -.05), (-.35, .2), (0, -.05), (.35, .2), (.7, -.05)], [(-.7, -.45), (-.35, -.2), (0, -.45), (.35, -.2), (.7, -.45)]],
    'stone': [[(-.7, -.5), (0, .7), (.7, -.5), (-.7, -.5)], [(-.35, -.05), (.35, -.05)]],
    'ember': [[(0, .8), (.45, .1), (.3, -.55), (-.3, -.55), (-.45, .0), (-.15, .25), (0, .8)], [(0, .1), (.12, -.3), (-.12, -.3), (0, .1)]],
    'wisp': [[(.5, .5), (0, .7), (-.5, .35), (-.5, -.3), (0, -.6), (.45, -.3), (.35, .15), (0, .25), (-.15, 0)]],
    'strife': [[(-.6, .6), (.6, -.6)], [(.6, .6), (-.6, -.6)], [(0, .8), (0, -.8)], [(-.8, 0), (.8, 0)]],
    'verdant': [[(0, -.8), (0, .8)], [(0, 0), (.5, .4), (.5, .7)], [(0, -.2), (-.5, .2), (-.5, .5)], [(0, -.45), (.4, -.2)]],
    'grave': [[(-.45, .1), (-.35, .6), (.35, .6), (.45, .1), (.2, -.15), (.2, -.5), (-.2, -.5), (-.2, -.15), (-.45, .1)], [(-.2, .2), (-.15, .22)], [(.2, .2), (.15, .22)]],
    'crimson': [[(0, .8), (.5, -.1), (.3, -.6), (-.3, -.6), (-.5, -.1), (0, .8)], [(-.2, -.2), (-.05, -.4)]],
    'spirit': [[(-.7, 0), (-.3, .4), (.3, .4), (.7, 0), (.3, -.4), (-.3, -.4), (-.7, 0)], [(0, .2), (.2, 0), (0, -.2), (-.2, 0), (0, .2)]],
    'astral': [[(0, .85), (.2, .2), (.85, 0), (.2, -.2), (0, -.85), (-.2, -.2), (-.85, 0), (-.2, .2), (0, .85)]],
    'void': [[(.6, .6), (-.2, .7), (-.7, .1), (-.4, -.6), (.3, -.65), (.55, -.1), (.2, .3), (-.2, .15), (-.15, -.2), (.1, -.2)]]}
RUNES = {'gale': ('#c8d8e0', '#e0f4ff'), 'tide': ('#3a6ac0', '#50a0ff'), 'stone': ('#8a6a40', '#e0a850'), 'ember': ('#a0381c', '#ff6020'), 'wisp': ('#b080a8', '#ffb0f0'), 'strife': ('#c08020', '#ffb030'), 'verdant': ('#3a7a3a', '#60ff60'),
         'grave': ('#5a5a62', '#c0ffd0'), 'crimson': ('#7a1420', '#ff2040'), 'spirit': ('#3a8a8a', '#60fff0'), 'astral': ('#4a4a9a', '#c0c8ff'), 'void': ('#2c1a44', '#b050ff')}


def glyph(k, m, s=.4, y=-.2, r=.036):
    for st in GLYPH[k]:
        tube([(x * s, y, z * s) for x, z in st], r, m, 8, flat=.6)


def rune(k):
    c, g = RUNES[k]
    o = [(math.cos(a) * (.78 + .06 * math.sin(a * 5 + len(k))), math.sin(a) * (.86 + .05 * math.cos(a * 4))) for a in np.linspace(0, TAU, 9, endpoint=False)]
    plate(o, .32, mat('#5c5a5e', 0, .8, '#3f3e44', 4, wear='#c0bcb8', bump=[('noise', 8, .5)]), .09, 2)
    ring(.6, .022, mat(c, 0, .5, emit=g, emit_s=1.0), 60, 8, loc=(0, -.17, 0))
    glyph(k, mat(c, 0, .4, emit=g, emit_s=3.2, dirt=0), .44, -.17)


def essence(pure=False):
    m = mat('#b0a890' if not pure else '#e8e4f8', 0, .7, '#7a7464' if not pure else '#b0a8e0', 4, wear='#fff', bump=[('noise', 8, .5)], **({'emit': '#b0a0ff', 'emit_s': .5} if pure else {}))
    for q, p in enumerate(((-.42, 0, -.2), (.45, -.05, -.25), (0, -.15, .4))):
        o = rock(.52, m, q + 40, 3, .25, loc=p)
        ring(.24, .016, mat('#8a8270' if not pure else '#fff', 0, .6, **({'emit': '#c0b0ff', 'emit_s': 2.5} if pure else {})), 30, 6, loc=(p[0], p[1] - .46, p[2]))


def bones(kind='bones'):
    c = {'bones': '#ddd0b0', 'big_bones': '#d0bc90', 'dragon_bones': '#c8a080', 'ancient_bones': '#8a8470', 'demon_ashes': '#3a3236'}[kind]
    if kind == 'demon_ashes':
        rock(.9, mat('#3a3438', 0, .95, '#6a5c5c', 5, bump=[('noise', 14, 1)], cracks=(4, '#ff5010', 6, .08)), 3, 4, .3, flat=(1.1, .9, .42), facets=False, loc=(0, 0, -.4))
        for q in range(3):
            tube(spline([(-.3 + q * .3, -.3, -.2), (-.25 + q * .3, -.4, .1), (-.35 + q * .35, -.3, .5)], 12), lambda t: .09 * (1 - .95 * t), mat('#1c1416', .2, .4, wear='#8a6a60'), 8)
        return
    m = mat(c, 0, .5, tuple(x * .55 for x in srgb(c)[:3]), 4, wear='#fff8e4', bump=[('noise', 9, .3)], **({'cracks': (3, '#40ffc0', 4, .06)} if kind == 'ancient_bones' else {}))
    def bone(a, loc, L=1.0, r=.1):
        cl = Clay((-1.4, -.4, -.5), (1.4, .4, .5), 90, .06)
        cl.limb((-L, 0, 0), (L, 0, 0), r, r)
        for s in (-1, 1):
            for z in (-1, 1):
                cl.ball((s * (L + .02), 0, z * r * 1.05), r * 1.35)
        cl.mesh(m, loc=loc, rot=(0, a, 0))
    if kind == 'bones':
        bone(.7, (0, 0, 0))
        bone(-.7, (0, .2, 0))
    elif kind == 'big_bones':
        bone(.6, (0, 0, 0), 1.0, .17)
        bone(-.75, (0, .3, 0), .95, .15)
    else:
        skull(m, 'dragon' if kind == 'dragon_bones' else 'horned', glow='#40ffc0' if kind == 'ancient_bones' else None)


def skull(m, kind='man', glow=None):
    c = Clay((-1.0, -1.3, -1.1), (1.0, 1.0, 1.1), 110, .1)
    if kind == 'dragon':
        c.ball((0, .25, .25), (.5, .55, .42))
        c.limb((0, -.1, .1), (0, -.95, -.2), .36, .2)
        for s in (-1, 1):
            c.ball((s * .27, -.16, .3), (.14, .22, .13), sub=True, k=.04)
            c.ball((s * .09, -1.08, -.12), (.05, .1, .04), sub=True, k=.02)
            c.limb((s * .3, .1, .45), (s * .36, -.3, .46), .09, .06, k=.05)
            c.limb((s * .36, .2, -.1), (s * .16, -.85, -.42), .09, .06, k=.03)
    else:
        c.ball((0, .1, .3), (.6, .68, .58))
        c.ball((0, -.35, -.12), (.4, .36, .34))
        c.box((0, -.4, -.55), (.26, .2, .16), .08)
        for s in (-1, 1):
            c.ball((s * .25, -.68, .1), (.17, .22, .155), sub=True, k=.04)
            c.ball((s * .42, -.35, -.1), (.12, .2, .1), k=.08)
        c.ball((0, -.72, -.18), (.075, .15, .11), sub=True, k=.03)
        c.box((0, -.6, -.45), (.24, .2, .012), sub=True, k=.01)
        for q in range(-2, 3):
            c.box((q * .09, -.62, -.46), (.008, .1, .11), sub=True, k=.01)
    c.mesh(m)
    dk = mat('#0a0608', 0, .9, dirt=0)
    for s in (-1, 1):
        if glow:
            ball(.07, mat('#fff', 0, .4, emit=glow, emit_s=5, dirt=0), 16, 10, loc=(s * .25, -.5, .1) if kind != 'dragon' else (s * .27, -.18, .3))
        if kind == 'dragon':
            tube(spline([(s * .3, .4, .5), (s * .6, .75, .8), (s * .8, .7, 1.25)], 18), lambda t: .13 * (1 - .93 * t), m, 10)
            for q in range(5):
                cone(.035, 0, .16, m, 6, loc=(s * (.3 - q * .03), -.35 - q * .13, -.12 - q * .035), rot=(math.pi, 0, 0))
        if kind == 'horned':
            tube(spline([(s * .45, .1, .6), (s * .95, .1, .75), (s * 1.05, -.05, 1.25)], 18), lambda t: .15 * (1 - .93 * t), m, 10)


def pelt(c, c2=None, scales=False, glow=None):
    kw = dict(cracks=(3, glow, 5, .05)) if glow else {}
    m = mat(c, 0, .55 if scales else .85, c2, 2.4, bump=[('scales', 9, .8)] if scales else [('grain', 13, 1.0, (1, 1, .5))], sheen=0 if scales else .7, coat=.3 if scales else 0, wear=tuple(min(1, x * 2.2 + .05) for x in srgb(c)[:3]), wear_amt=.5, **kw)
    o = spline([(0, .95), (.3, .72), (.85, .95), (.98, .62), (.62, .3), (.6, -.3), (.95, -.72), (.72, -1.0), (.3, -.68), (0, -1.12), (-.3, -.68), (-.72, -1.0), (-.95, -.72), (-.6, -.3), (-.62, .3), (-.98, .62), (-.85, .95), (-.3, .72)], 110, True)
    p = plate(o, .07, m, .02, 1, dome=.18)
    plate([(x * 1.03, z * 1.03) for x, z in o], .04, mat('#d8b890', 0, .7), .01, 1, loc=(0, .08, 0))


def cloth(c, trim=None, glow=None):
    m = mat(c, 0, .7, bump=[('weave', 36, .2)], sheen=.6, **({'emit': glow, 'emit_s': .35} if glow else {}))
    for q in range(3):
        ww = .92 - q * .06
        o = spline([(-ww, 0), (-ww * .98, .2), (0, .25), (ww * .98, .2), (ww, 0), (ww * .98, -.03), (0, -.02), (-ww * .98, -.03)], 40, True)
        plate(o, 1.0 - q * .08, m, .03, 2, loc=(0, 0, -.42 + q * .27))
    if trim:
        for q in range(3):
            tube([(-.5, -.51 + q * .04, -.4 + q * .27), (-.5, -.51 + q * .04, -.19 + q * .27)], .05, mat(trim, 1, .3, wear='#fff'), 8, flat=.3)


def string():
    m = mat('#d8c8a0', 0, .7, bump=[('grain', 12, .5)])
    for q in range(9):
        ring(.62 + .03 * math.sin(q * 2), .045, m, 60, 8, loc=(.03 * math.sin(q * 3), q * .05 - .2, .03 * math.cos(q * 5)))
    for q in range(5):
        ring(.24, .035, m, 24, 8, loc=(.0, -.0, -.62), rot=(0, HALF + .1 * q, 0), scale=(1.4, 1, .7))
    tube(spline([(.55, -.25, .2), (.95, -.3, -.1), (.8, -.3, -.7)], 14), .04, m, 8)


def shafts():
    m = mat('#c89858', 0, .6, '#a07038', 4, stretch=(1, 1, .2), bump=[('grain', 5, .2)])
    for q in range(9):
        x, y = (q % 3 - 1) * .15, (q // 3 - 1) * .15
        tube([(x, y, -1.2 + .05 * (q % 4)), (x * 1.3, y, 1.2 - .04 * (q % 5))], .05, m, 10)
    for z in (-.5, .5):
        ring(.27, .05, leather(), 30, 8, loc=(0, 0, z), rot=(HALF, 0, 0))


def nails(tn='iron'):
    M = tier(tn)['m']
    rnd = random.Random(1)
    for q in range(8):
        a = rnd.uniform(0, 3)
        lathe([(.0, -.6), (.045, -.45), (.05, .4), (.14, .42), (.14, .5), (0, .52)], M, 8, loc=(rnd.uniform(-.5, .5), rnd.uniform(-.3, .3), rnd.uniform(-.2, .3)), rot=(rnd.uniform(-.4, .4), a, 0))


def coin(c='#f0b830', n=3, emb='sun'):
    m = mat(c, 1, .22, wear='#fff4c0', bump=[('noise', 12, .12)])
    def one(loc, rot):
        obs = [lathe([(0, -.05), (.5, -.05), (.56, -.07), (.6, -.05), (.6, .05), (.56, .07), (.5, .05), (0, .05)], m, 48, 'Y')]
        if emb == 'sun':
            obs.append(plate([(math.cos(a) * (.36 if q % 2 == 0 else .19), math.sin(a) * (.36 if q % 2 == 0 else .19)) for q, a in enumerate(np.linspace(HALF, HALF + TAU, 16, endpoint=False))], .05, m, .012, 1, loc=(0, -.06, 0)))
        group(obs, loc=loc, rot=rot)
    if n == 1:
        one((0, 0, 0), (0, 0, .25))
        return
    for q in range(5):
        one((-.55 + .02 * math.sin(q * 3), .25, -.68 + q * .115), (HALF - .0, 0, q))
    for q in range(3):
        one((.5 + .02 * math.sin(q * 4), .1, -.68 + q * .115), (HALF, 0, q))
    one((.05, -.42, -.2), (-.18, 0, .3))


def orb(c, glow, kind=0):
    """Elemental cores and essences."""
    if kind == 0:
        rock(.55, mat(c, 0, .3, tuple(x * .4 for x in srgb(c)[:3]), 3, wear='#fff', cracks=(3, glow, 8, .1), coat=.5), 5, 3, .2)
        for q in range(5):
            a = TAU * q / 5 + .3
            rock(.16, mat(c, 0, .4, cracks=(4, glow, 6, .1)), q, 2, loc=(.85 * math.cos(a), -.1, .85 * math.sin(a)))
    elif kind == 1:
        ball(.62, mat(c, 0, .05, trans=.6, coat=1, fres=(glow, 1.6), emit=glow, emit_s=.4, dirt=0))
        for q in range(3):
            tube(spline([(.3 * math.cos(q * 2 + t * 5) * (1 - t * .5), -.62, -.4 + t * .9) for t in np.linspace(0, 1, 6)], 24), lambda t: .05 * math.sin(math.pi * t) + .004, mat('#fff', 0, .4, emit=glow, emit_s=3, dirt=0), 6)
    else:
        for q in range(5):
            crystal(.2 - .02 * q, 1.5 - q * .22, mat(c, 0, .06, trans=.4, coat=1, emit=glow, emit_s=.8), 6, .4, q, loc=(-.4 + q * .2, .1 * (q % 2), -.8), rot=(.1, -.5 + q * .26, 0))


def scale_item(c, glow=None):
    m = mat(c, .3, .25, tuple(x * .5 for x in srgb(c)[:3]), 3, wear=tuple(min(1, x * 2.5 + .1) for x in srgb(c)[:3]), coat=.8, bump=[('noise', 7, .2)], **({'emit': glow, 'emit_s': .3} if glow else {}))
    for x, z, r, s in ((-.4, .1, .35, 1), (.42, .0, -.3, .95), (0, -.1, .05, 1.1)):
        o = spline([(0, -.7), (.42, -.2), (.45, .3), (0, .6), (-.45, .3), (-.42, -.2)], 40, True)
        obs = [plate([(a * s, b * s) for a, b in o], .08, m, .03, 1, dome=.18)]
        obs.append(tube([(0, -.26, -.5 * s), (0, -.24, .4 * s)], lambda t: .04 * math.sin(math.pi * t) + .006, m, 8))
        group(obs, loc=(x, -.2 if x == 0 else 0, z), rot=(0, r, 0))


def horn(c='#4a3a34'):
    m = mat(c, .1, .35, '#1c1412', 3, wear='#e0c8a0', bump=[('noise', 9, .2), ('grain', 5, .3)], coat=.4)
    tube(spline([(-.7, 0, -.7), (.1, 0, -.6), (.6, 0, 0), (.4, 0, .8)], 40), lambda t: .3 * (1 - t) ** .8 + .01, m, 18)
    for q in range(6):
        P = spline([(-.7, 0, -.7), (.1, 0, -.6), (.6, 0, 0), (.4, 0, .8)], 40)
        p = P[2 + q * 4]
        d = Vector(tuple(P[3 + q * 4] - p)).to_track_quat('Y', 'Z').to_euler()
        ring(.3 * (1 - (2 + q * 4) / 40) ** .8 + .015, .03, m, 30, 8, loc=tuple(p), rot=tuple(d))


def vial(c=None):
    glass = mat('#e8f4ff', 0, .03, trans=1.0, ior=1.18, dirt=0, spec=.8)
    lathe([(0, -.9), (.3, -.9), (.36, -.82), (.36, .4), (.22, .52), (.22, .72), (.3, .76), (.3, .84), (.22, .85)], glass, 44, caps=False, smooth=60)
    if c:
        lathe([(0, -.84), (.3, -.84), (.32, -.78), (.32, .1), (0, .1)], mat(c, 0, .15, emit=c, emit_s=.7, dirt=0), 40)
    lathe([(0, -.14), (.19, -.14), (.22, .14), (0, .16)], mat('#a87848', 0, .8, '#7a5030', 9, bump=[('noise', 16, .5)]), 20, loc=(0, 0, .86))
    area((0, 3.2, .4), (0, 0, -.2), 2.2, 70).visible_glossy = False


def scroll(c='#e0c890', seal='#a02020', glow=None):
    m = mat(c, 0, .75, tuple(x * .6 for x in srgb(c)[:3]), 3, bump=[('noise', 7, .25)], sss=.1)
    P = []
    for t in np.linspace(0, 1, 40):
        P.append((-.62 + 1.24 * t, -.1 * math.sin(t * math.pi), 0))
    n = 40
    v, f = [], []
    for i, p in enumerate(P):
        for z in (-.75, .75):
            v.append((p[0], p[1] + .02 * math.sin(i * .7), z + .03 * math.sin(i * 1.3)))
    for i in range(n - 1):
        f.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    o = obj(v, f, m, 60)
    o.modifiers.new('s', 'SOLIDIFY').thickness = .02
    for s in (-1, 1):
        lathe([(.13, -.68), (.135, .68)], m, 24, 'X', loc=(0, 0, s * .8))
        for e in (-1, 1):
            lathe([(0, -.1), (.07, -.09), (.1, 0), (.07, .09), (0, .1)], mat('#8a5a2c', .2, .5, wear='#e0a860'), 20, 'X', loc=(e * .78, 0, s * .8))
    ink = mat('#3a2414', 0, .8, dirt=0) if not glow else mat(glow, 0, .5, emit=glow, emit_s=2.4, dirt=0)
    for q in range(5):
        w = .4 - .12 * (q == 4)
        tube([(-.42, -.13, .46 - q * .16), (-.42 + 2 * w * .5, -.14, .46 - q * .16), (-.42 + 2 * w, -.13, .46 - q * .16)], .014, ink, 6)
    lathe([(0, -.04), (.16, -.04), (.19, 0), (.16, .04), (0, .05)], mat(seal, 0, .3, coat=.6), 24, 'Y', loc=(.32, -.15, -.42))


def tmap(k=0):
    c = ['#d8b878', '#c8a068', '#b0a890', '#a08cc0'][k % 4]
    m = mat(c, 0, .8, tuple(x * .5 for x in srgb(c)[:3]), 3, bump=[('noise', 6, .3)])
    rnd = random.Random(k)
    o = []
    for x, z in spline([(-.9, .7), (0, .74), (.9, .7), (.92, 0), (.9, -.7), (0, -.72), (-.9, -.7), (-.92, 0)], 90, True):
        o.append((x + rnd.uniform(-.03, .03), z + rnd.uniform(-.03, .03)))
    plate(o, .03, m, .008, 1, dome=.06)
    ink = mat('#5a3418', 0, .8, dirt=0)
    P = spline([(-.7, -.4), (-.3, .1), (.0, -.15), (.3, .3), (.55, .1)], 22)
    for q in range(0, len(P) - 1, 2):
        tube([(P[q][0], -.085, P[q][1]), (P[q + 1][0], -.085, P[q + 1][1])], .024, mat('#a02018', 0, .7, dirt=0), 6)
    for a in (-1, 1):
        tube([(.55 - .1 * a, -.085, .2), (.55 + .1 * a, -.085, .0)], .032, mat('#c01c14', 0, .6, dirt=0), 6)
    for x, z in ((-.6, .35), (-.4, .42), (.1, -.45), (.32, -.4)):
        tube([(x - .1, -.08, z - .08), (x, -.08, z + .1), (x + .1, -.08, z - .08)], .016, ink, 6)
    ring(.13, .014, ink, 24, 6, loc=(-.62, -.06, -.02))


def key(c='#c8a040', gl='#ffb030', k=0):
    m = mat(c, 1, .3, wear='#fff0c0', bump=[('noise', 8, .2)])
    tube([(0, 0, .3), (0, 0, -1.0)], .07, m, 14)
    ring(.32, .07, m, 50, 12, loc=(0, 0, .62))
    gem(.17, .12, mat(gl, 0, .1, coat=1, emit=gl, emit_s=1.0), 8, loc=(0, 0, .62))
    for a in range(4):
        q = TAU * a / 4 + .78
        ball(.075, m, 16, 10, loc=(.4 * math.cos(q), 0, .62 + .4 * math.sin(q)))
    for z, L in ((-.95, .32), (-.78, .22), (-.62, .3)):
        box((L, .08, .09), m, .015, loc=(L / 2, 0, z))
    for z in (.24, .1):
        lathe([(.07, -.03), (.12, 0), (.07, .03)], m, 24, loc=(0, 0, z))


def chest_box(w='#6a4426', metal='#a8823c', glow=None, spikes=False, open_=True, gems=None, legs=False):
    wd = mat(w, 0, .6, tuple(x * .5 for x in srgb(w)[:3]), 3, stretch=(.25, 1, 1), wear=tuple(min(1, x * 2.6 + .05) for x in srgb(w)[:3]), bump=[('grain', 3, .5, (.15, 1, 1))])
    M = mat(metal, 1, .35, wear='#fff0c0', bump=[('hammer', 12, .2)])
    for q in range(3):
        box((1.6, .98, .235), wd, .02, loc=(0, 0, -.62 + q * .24))
    for x in (-.78, 0, .78):
        for y in (-.5, .5):
            box((.13, .05, .78), M, .012, loc=(x, y, -.38))
    for s in (-1, 1):
        box((.06, 1.0, .1), M, .012, loc=(s * .81, 0, -.7))
        ring(.13, .03, M, 24, 8, loc=(s * .86, 0, -.36), rot=(0, 0, HALF))
    for z in (-.72, -.04):
        box((1.68, 1.06, .09), M, .015, loc=(0, 0, z))
    # lid
    a = 1.15 if open_ else 0
    L = []
    n = 9
    prof = [(math.cos(t) * .5, math.sin(t) * .42) for t in np.linspace(0, math.pi, n)]
    v = [(x, y, z) for x in (-.8, .8) for y, z in prof]
    f = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    lid = obj(v, f, wd, 30, bevel=.012)
    if open_:
        lid.modifiers.new('s', 'SOLIDIFY').thickness = .06
    L.append(lid)
    for x in (-.78, 0, .78):
        L.append(tube([(x, y * 1.03, z * 1.05) for y, z in prof], .06, M, 8, flat=.45))
    L.append(box((1.68, .06, .1), M, .012, loc=(0, -.5, .02)))
    L.append(plate(spline([(-.14, .1), (.14, .1), (.12, -.12), (0, -.22), (-.12, -.12)], 30, True), .07, M, .02, 1, loc=(0, -.56, .02)))
    if gems:
        L.append(gem(.09, .07, mat(gems, 0, .1, coat=1, emit=gems, emit_s=1.2), 8, loc=(0, -.62, .02)))
    if spikes:
        for x in (-.55, -.2, .2, .55):
            L.append(cone(.06, 0, .3, M, 6, loc=(x, 0, .42)))
    e = group(L)
    if open_:
        e.matrix_world = Matrix.Translation((0, .5, .02)) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Translation((0, -.5, 0))
    if open_:
        g = mat('#f0b830', 1, .25, wear='#fff4c0')
        rnd = random.Random(2)
        rock(.7, g, 4, 4, .2, flat=(1.05, .62, .34), facets=False, loc=(0, 0, -.02))
        for q in range(46):
            lathe([(0, -.012), (.085, -.012), (.085, .012), (0, .012)], g, 18, loc=(rnd.uniform(-.66, .66), rnd.uniform(-.4, .4), .1 + rnd.uniform(0, .12)), rot=(rnd.uniform(-.8, .8), rnd.uniform(-.8, .8), 0))
        for q, c in enumerate(('#d01024', '#2050e0', '#10a050', '#a020c8')):
            gem(.13, .12, mat(c, 0, .06, trans=.5, coat=1, emit=c, emit_s=.7), 8, loc=(-.45 + q * .3, -.32, .22), rot=(-.7, .3 * q, 0))
        if glow:
            point((0, -.1, .5), 26, glow, .3)
            for q in range(14):
                ball(rnd.uniform(.012, .028), mat('#fff', 0, .4, emit=glow, emit_s=8, dirt=0), 8, 6, loc=(rnd.uniform(-.8, .8), rnd.uniform(-.3, .2), rnd.uniform(.4, 1.3)))


def nest():
    m = mat('#7a5c38', 0, .9)
    rnd = random.Random(8)
    for q in range(110):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(.6, .84)
        z = rnd.uniform(-.5, .02) + (r - .7) * .8
        tube(spline([(r * math.cos(a + t), r * math.sin(a + t), z + rnd.uniform(-.06, .06)) for t in (0, .35, .7, 1.05)], 8), .02, mat(['#7a5c38', '#94744a', '#5c4428'][q % 3], 0, .9), 5)
    lathe([(0, -.5), (.55, -.46), (.7, -.1), (.6, -.1), (.4, -.3), (0, -.36)], m, 30)
    for q, c in enumerate(('#8fc8d8', '#e0d0a8', '#a8d8c0')):
        a = TAU * q / 3 + .5
        ball(.24, mat(c, 0, .35, '#6a8a80', 9, (.62, .7), coat=.3), loc=(.25 * math.cos(a), .25 * math.sin(a), -.08), scale=(.8, .8, 1.1), rot=(.3, .3 * q, 0))


def compost(sup=False):
    seedm = mat('#4a3020', 0, .95, '#2c1c12', 5, bump=[('noise', 12, 1)])
    cl = Clay((-1, -1, -1), (1, 1, 1.0), 80, .1)
    cl.ball((0, 0, -.3), (.7, .6, .55)).limb((0, 0, 0), (0, 0, .5), .44, .46).ball((0, 0, .75), (.4, .4, .36), sub=True, k=.04)
    cl.box((0, 0, 1.0), (2, 2, .36), sub=True)
    cl.rough(.025, 5, 6)
    cl.mesh(mat('#94784c', 0, .85, bump=[('weave', 30, .5), ('noise', 5, .3)], wear='#d0b480'))
    rock(.42, seedm, 3, 3, .4, flat=(1, 1, .5), facets=False, loc=(0, 0, .56))
    leaf((0, -.1, .66), (-.2, -.5, 0), '#6fae40' if not sup else '#50ffb0', .5, .6, **(dict(emit='#40ffa0', es=.8) if sup else {}))
    leaf((0, -.1, .66), (-.2, .6, 0), '#6fae40' if not sup else '#50ffb0', .5, .6, **(dict(emit='#40ffa0', es=.8) if sup else {}))


# ------------------------------------------------------------------ relics (Archaeology)
def relic(k):
    cl = mat('#b0683c', 0, .75, '#7a4024', 4, wear='#e8b088', bump=[('noise', 9, .35)])
    st = stone('#9a9486', '#6a665a')
    au = mat('#d8a030', 1, .3, '#8a6a20', 5, wear='#fff0a8', bump=[('noise', 9, .25)])
    br = mat('#5f8a70', 1, .5, '#a07838', 4, wear='#d8f0c8', bump=[('noise', 9, .5)])
    ob = mat('#1c1a22', .2, .12, wear='#8a80a0', coat=1)
    gl = lambda c, s=2: mat(c, 0, .2, emit=c, emit_s=s, dirt=0)
    if k == 0:  # painted urn
        lathe(spline([(0, -.95), (.3, -.95), (.62, -.3), (.6, .2), (.3, .55), (.28, .75), (.42, .88), (.36, .9), (.2, .7)], 50), cl, 44, smooth=80)
        for z, r in ((-.25, .64), (.18, .62)):
            ring(r, .03, mat('#2c1a14', 0, .7), 50, 8, loc=(0, 0, z), rot=(HALF, 0, 0))
        for q in range(8):
            a = math.pi + math.pi * q / 7
            tube([(.64 * math.cos(a), .64 * math.sin(a), -.18), (.64 * math.cos(a + .18), .64 * math.sin(a + .18), .1)], .025, mat('#f0e0c0', 0, .7), 6)
    elif k == 1:  # carved idol
        c = Clay((-.8, -.7, -1.1), (.8, .7, 1.1), 90, .06)
        c.box((0, 0, -.85), (.55, .4, .2), .06).ball((0, 0, -.2), (.45, .34, .5)).ball((0, -.02, .5), (.36, .32, .36))
        for s in (-1, 1):
            c.limb((s * .4, 0, .05), (s * .2, -.34, -.25), .12, .09)
            c.ball((s * .14, -.33, .56), .075, sub=True, k=.02)
            c.ball((s * .36, 0, .56), (.08, .12, .16))
        c.box((0, -.32, .36), (.14, .1, .025), sub=True, k=.01)
        c.mesh(st)
        gem(.09, .05, gl('#50ffb0'), 6, loc=(0, -.34, -.12))
    elif k == 2:  # ancient coins
        coin('#b89a50', 3)
    elif k == 3:  # bronze mask
        c = Clay((-.9, -.7, -1.1), (.9, .7, 1.2), 100, .06)
        c.ball((0, .1, 0), (.62, .45, .85)).ball((0, .3, 0), (.6, .5, .82), sub=True, k=.02)
        c.limb((0, -.3, .35), (0, -.44, -.1), .06, .1, k=.06)
        for s in (-1, 1):
            c.ball((s * .24, -.3, .2), (.14, .4, .07), sub=True, k=.03)
            c.limb((s * .08, -.32, .36), (s * .4, -.24, .42), .05, .03, k=.03)
        c.ball((0, -.35, -.42), (.18, .4, .05), sub=True, k=.03)
        c.mesh(br)
        for q in range(7):
            a = math.pi * q / 6
            cone(.07, 0, .3, au, 4, loc=(.6 * math.cos(a), .05, .1 + .78 * math.sin(a)), rot=(0, HALF - a, 0))
    elif k == 4:  # tablet
        o = spline([(-.6, -.9), (-.62, .5), (-.3, .9), (.3, .92), (.62, .5), (.58, -.85), (.1, -.95)], 60, True)
        plate(o, .2, st, .05)
        for q in range(6):
            for j in range(5):
                if (q * 7 + j * 3) % 5:
                    box((.08 + .05 * ((q + j) % 2), .03, .05), mat('#3c382e', 0, .9), .008, loc=(-.36 + j * .18, -.11, .6 - q * .24), rot=(0, (q * j) % 3 * .6, 0))
    elif k == 5:  # sun disc
        lathe([(0, -.05), (.62, -.05), (.7, 0), (.62, .05), (0, .05)], au, 60, 'Y')
        for q in range(16):
            a = TAU * q / 16
            cone(.09, 0, .3 if q % 2 else .42, au, 4, loc=(.66 * math.cos(a), 0, .66 * math.sin(a)), rot=(0, HALF - a, 0))
        ring(.42, .035, mat('#2a5fb0', .4, .3), 50, 8, loc=(0, -.05, 0))
        gem(.22, .15, gl('#ffc030', 1), 10, loc=(0, -.05, 0))
    elif k == 6:  # scarab
        c = Clay((-.9, -.6, -1.1), (.9, .6, 1.1), 90, .04)
        c.ball((0, 0, -.15), (.52, .3, .62)).ball((0, 0, .5), (.34, .24, .24)).ball((0, 0, .75), (.2, .16, .14))
        c.box((0, -.3, -.25), (.012, .2, .5), sub=True, k=.02)
        c.mesh(mat('#1f6a9a', .6, .15, '#1a8a7a', 2, wear='#ffd870', coat=1))
        for s in (-1, 1):
            for z in (.35, 0, -.35):
                tube(spline([(s * .4, 0, z), (s * .72, -.05, z + .12), (s * .86, 0, z - .14)], 10), .05, au, 8)
        gem(.11, .09, gl('#ff5020', 1.2), loc=(0, -.0, 1.0))
    elif k == 7:  # clockwork
        for r, x, z, n in ((.55, -.2, .15, 12), (.36, .5, -.35, 9)):
            o = []
            for q in range(n):
                for d, rr in ((-.32, .86), (-.2, 1.08), (.2, 1.08), (.32, .86)):
                    a = TAU * (q + d) / n
                    o.append((x + r * rr * math.cos(a), z + r * rr * math.sin(a)))
            plate(o, .16, au if r > .5 else br, .02, 1)
            ring(r * .55, .04, br if r > .5 else au, 40, 8, loc=(x, -.09, z))
            ball(.12, au, loc=(x, -.08, z), scale=(1, .6, 1))
        gem(.13, .1, gl('#40d8ff', 1.6), loc=(-.2, -.12, .15))
    elif k == 8:  # crown shard
        ring(.7, .08, au, 60, 10, rot=(HALF, 0, 0), flat=1.6, loc=(0, 0, -.35))
        for q in range(9):
            a = TAU * q / 9 - 1.2
            h = .75 if q not in (3, 4) else .2
            plate([(-.14, 0), (.14, 0), (.05, h * .7), (0, h), (-.05, h * .7)], .07, au, .015, 1, loc=(.7 * math.cos(a), .7 * math.sin(a), -.3), rot=(0, 0, a + HALF))
            gem(.07, .05, gl(['#a0c8ff', '#ff4060'][q % 2], 1), 6, loc=(.78 * math.cos(a), .78 * math.sin(a), -.35))
    elif k == 9:  # star map sphere
        for q in range(3):
            ring(.8 - q * .14, .035, au, 70, 8, rot=(q * .8, q * .5, q * 1.1))
        ball(.32, mat('#1c2c6a', .3, .15, coat=1, runes=('#c0d8ff', 5, 8)))
        lathe([(0, -1.1), (.4, -1.1), (.36, -1.0), (.08, -.95), (.06, -.78)], br, 30)
    elif k == 10:  # obsidian blade
        plate([(0, 1.05), (.2, .5), (.17, -.1), (.1, -.25), (-.12, -.22), (-.2, .1), (-.16, .6)], .12, ob, .05, 1, smooth=15)
        tube([(0, 0, -.2), (0, 0, -.95)], .1, leather(), 14)
        for q in range(9):
            ring(.105, .02, mat('#c8a868', 0, .7), 20, 6, loc=(0, 0, -.28 - q * .07), rot=(HALF + .2, 0, 0))
    elif k == 11:  # void lens
        ring(.68, .1, ob, 60, 12)
        for q in range(6):
            a = TAU * q / 6
            cone(.11, 0, .36, ob, 5, loc=(.7 * math.cos(a), 0, .7 * math.sin(a)), rot=(0, HALF - a, 0))
        lathe([(0, -.06), (.6, -.02), (.6, .02), (0, .06)], mat('#3a1060', 0, .05, coat=1, cracks=(3, '#b040ff', 8, .1), emit='#6010c0', emit_s=.5), 50, 'Y')


RELICS = 12


# ------------------------------------------------------------------ odds and ends
def slime_gel(c='#60c040', glow='#80ff40'):
    cl = Clay((-1, -1, -.7), (1, 1, .9), 80, .2)
    cl.ball((0, 0, -.2), (.7, .6, .4)).ball((-.2, -.1, .1), .35).ball((.35, 0, 0), .28).ball((.1, 0, .5), .12)
    cl.box((0, 0, -.8), (2, 2, .3), sub=True)
    cl.mesh(mat(c, 0, .05, trans=.55, coat=1, emit=glow, emit_s=.35, dirt=0))
    for q in range(7):
        ball(.05, mat('#fff', 0, .1, emit=glow, emit_s=1, dirt=0), 10, 6, loc=(-.4 + q * .13, -.4, -.2 + .1 * math.sin(q * 2)))


def ecto():
    m = mat('#a0ffe0', 0, .3, emit='#50ffc8', emit_s=.7, trans=.3, dirt=0)
    for q in range(5):
        a = TAU * q / 5
        tube(spline([(.3 * math.cos(a), .2 * math.sin(a), -.8), (.5 * math.cos(a + .8), .3 * math.sin(a), -.2), (.25 * math.cos(a + 1.7), 0, .4), (.35 * math.cos(a + 2.4), 0, .95)], 26), lambda t: .15 * math.sin(math.pi * (.12 + .88 * t)) + .005, m, 10)
    ball(.25, mat('#fff', 0, .3, emit='#90ffe0', emit_s=2.5, dirt=0), loc=(0, -.1, -.3))


def cog():
    relic(7)


def fang(c='#e8dcc0'):
    for x, r, s in ((-.4, .4, 1), (.4, -.4, 1), (0, 0, .8)):
        tube(spline([(x, 0, .8 * s), (x * 1.1, 0, .1), (x * .6, 0, -.85 * s)], 24), lambda t: .22 * s * (1 - t) ** .7 + .005, mat(c, 0, .25, '#a08860', 3, grad=('Z', .2, .9, '#6a4a30'), coat=.6), 14)
    ring(.0 + .7, .03, leather(), 50, 8, loc=(0, 0, .85), scale=(1, 1, .3))


def charm(c, glow, kind):
    """Small keepsakes used by quests, slayer and seasons."""
    M = tier('ancient')['t'] if kind != 'mark' else tier('blood')['m']
    if kind == 'mark':
        lathe([(0, -.06), (.66, -.06), (.74, 0), (.66, .06), (0, .06)], M, 50, 'Y')
        ring(.6, .03, tier('blood')['t'], 50, 8, loc=(0, -.06, 0))
        for s in (-1, 1):
            tube(spline([(s * .12, -.1, .42), (s * .34, -.1, .1), (s * .06, -.1, -.45)], 16), lambda t: .07 * math.sin(math.pi * (.1 + .9 * t)) + .005, mat(c, 0, .4, emit=glow, emit_s=1.6), 8)
        ball(.08, mat(c, 0, .4, emit=glow, emit_s=3), loc=(0, -.1, .1), scale=(1, .5, 1))
    elif kind == 'lantern':
        m = tier('steel')['t']
        for z, r in ((-.6, .42), (.45, .42)):
            lathe([(0, -.05), (r, -.05), (r * 1.08, 0), (r, .05), (0, .05)], m, 6, loc=(0, 0, z), smooth=20)
        lathe([(.42, .5), (.1, .85), (0, .86)], m, 6, smooth=20)
        for q in range(6):
            a = TAU * q / 6
            tube([(.4 * math.cos(a), .4 * math.sin(a), -.6), (.4 * math.cos(a), .4 * math.sin(a), .45)], .035, m, 8)
        ring(.18, .03, m, 30, 8, loc=(0, 0, 1.02))
        ball(.2, mat('#fff', 0, .4, emit=glow, emit_s=5, dirt=0), loc=(0, 0, -.1), scale=(.8, .8, 1.5))
        ball(.36, mat(c, 0, .1, trans=.9, emit=glow, emit_s=.4, dirt=0), loc=(0, 0, -.08), scale=(.95, .95, 1.4))
    elif kind == 'shard':
        for q, (x, h, r) in enumerate(((0, 1.8, 0), (-.34, 1.0, .5), (.36, 1.2, -.42))):
            crystal(.26 - .06 * (q > 0), h, mat(c, 0, .04, trans=.45, ior=1.6, coat=1, emit=glow, emit_s=1.1), 6, .45, q + 2, loc=(x, 0, -.9), rot=(0, -r * -1 * (1 if x < 0 else 1) if False else (r if x > 0 else -r) * -1, 0))
        for q in range(8):
            a = TAU * q / 8
            rock(.07, mat(c, 0, .1, emit=glow, emit_s=2.4), q, 1, loc=(.95 * math.cos(a), 0, .95 * math.sin(a)))
    elif kind == 'book':
        cv = mat(c, 0, .5, tuple(x * .5 for x in srgb(c)[:3]), 4, bump=[('noise', 16, .3)], wear=tuple(min(1, x * 2.5 + .05) for x in srgb(c)[:3]))
        g = mat('#d8a840', 1, .28, wear='#fff0b0')
        for y in (-.2, .2):
            box((1.3, .07, 1.7), cv, .02, loc=(0, y, 0))
        box((1.18, .34, 1.58), mat('#e8dcc0', 0, .8, bump=[('grain', 16, .6, (.1, 4, 1))]), .01, loc=(.03, 0, 0))
        tube([(-.65, 0, -.85), (-.65, 0, .85)], .21, cv, 16, flat=1.0)
        for s in (-1, 1):
            for z in (-1, 1):
                plate([(0, 0), (.3, 0), (.0, .3)] if s * z > 0 else [(0, 0), (0, .3), (-.3, 0)][::-1], .05, g, .012, 1, loc=(s * .66, -.24, z * .86), rot=(0, 0 if z < 0 else math.pi, 0), scale=(1 if False else 1, 1, 1))
        ring(.36, .03, g, 50, 8, loc=(.05, -.24, 0))
        plate([(math.cos(a) * (.3 if q % 2 == 0 else .11) + .05, math.sin(a) * (.3 if q % 2 == 0 else .11)) for q, a in enumerate(np.linspace(HALF, HALF + TAU, 8, endpoint=False))], .05, mat(glow, 0, .3, emit=glow, emit_s=1.8), .01, 1, loc=(0, -.24, 0))
    elif kind == 'token':
        o = [(math.cos(a) * .74, math.sin(a) * .74) for a in np.linspace(math.pi / 8, TAU + math.pi / 8, 8, endpoint=False)]
        plate(o, .14, mat(c, 1, .28, wear='#fff'), .05)
        plate([(math.cos(a) * (.46 if q % 2 == 0 else .2), math.sin(a) * (.46 if q % 2 == 0 else .2)) for q, a in enumerate(np.linspace(HALF, HALF + TAU, 10, endpoint=False))], .08, mat(glow, .4, .25, emit=glow, emit_s=1.0), .02, 1, loc=(0, -.08, 0))
        ring(.6, .025, mat(c, 1, .28, wear='#fff'), 50, 8, loc=(0, -.08, 0))
