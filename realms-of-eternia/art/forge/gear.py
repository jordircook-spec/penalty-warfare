"""Weapons, armour, tools and ammunition. Every metal tier has its own silhouette, trim and finish."""
from .core import *

METALS = ['bronze', 'iron', 'steel', 'mithril', 'adamantite', 'runic', 'dragon', 'ancient', 'celestial', 'abyssal']
WOODS = ['pine', 'oak', 'willow', 'maple', 'yew', 'magic', 'ancientwood', 'corrupted', 'world']
HALF = math.pi / 2


def leather(c='#3d2115', w='#8a5636'):
    return mat(c, 0, .55, wear=w, wear_amt=.7, bump=[('noise', 22, .35)], coat=.15)


def tier(t):
    """Materials for a metal tier: m main, t trim, l grip, g gem or glow, s secondary metal."""
    scr = ('scratch', 13, .12)
    A = {
        'bronze': dict(m=mat('#a4602f', 1, .36, '#7d4420', 5, wear='#ffcf94', bump=[('hammer', 10, .22), scr]), t=mat('#6e3f1f', 1, .42, wear='#d99a5a'), l=leather(), g=mat('#c98b3a', .3, .3), glow='#ffb060'),
        'iron': dict(m=mat('#6a6c72', 1, .46, '#4a4644', 6, wear='#c9ccd2', bump=[('hammer', 12, .35), scr]), t=mat('#3c3a3b', 1, .5, wear='#9a9896'), l=leather('#2c1a12', '#6b4630'), g=mat('#8a2f22', 0, .3), glow='#ffffff'),
        'steel': dict(m=mat('#aab2bf', 1, .24, wear='#f4f8ff', bump=[scr]), t=mat('#b08a3e', 1, .3, wear='#ffe6a4'), l=leather('#1f2a44', '#5a76ab'), g=mat('#2a5fd0', 0, .08, trans=.5, coat=1, emit='#2050ff', emit_s=0.25), glow='#5a8cff'),
        'mithril': dict(m=mat('#6f97d6', 1, .2, '#4f74b4', 3, wear='#e3f0ff', bump=[scr]), t=mat('#d9dfe8', 1, .22, wear='#ffffff'), l=leather('#26324a', '#7088b4'), g=mat('#7fe0ff', 0, .06, trans=.5, coat=1, emit='#4fc8ff', emit_s=0.7), glow='#7fd4ff'),
        'adamantite': dict(m=mat('#2f7a58', 1, .28, '#1d5440', 4, wear='#a8f0c8', bump=[scr]), t=mat('#c79a3c', 1, .28, wear='#ffeaa8'), l=leather('#3a2410', '#8f6636'), g=mat('#e8c040', 0, .1, trans=.4, coat=1, emit='#ffb020', emit_s=0.4), glow='#6affb0'),
        'runic': dict(m=mat('#2f5f80', 1, .25, '#1f4058', 3, wear='#a8e8ff', bump=[scr]), t=mat('#8fb4c4', 1, .25, wear='#eaffff'), l=leather('#142430', '#3f7088'), g=mat('#30e8ff', 0, .1, emit='#20d8ff', emit_s=1.9), glow='#30e0ff'),
        'dragon': dict(m=mat('#b0403a', 1, .3, '#7c2024', 4, wear='#ffc0a0', bump=[('scales', 9, .3), scr]), t=mat('#5a4038', 1, .35, wear='#f0b48a'), l=leather('#2a1512', '#8a4434'), g=mat('#ffb020', 0, .1, emit='#ff7a10', emit_s=1.62), glow='#ff5a20'),
        'ancient': dict(m=mat('#8f7434', 1, .36, '#3f6f5c', 5, (.5, .66), wear='#ffe9a0', bump=[('noise', 9, .3), scr]), t=mat('#3f6f62', 1, .45, '#6a5a2c', 6, wear='#c8f0d8'), l=leather('#3a2c18', '#8f7646'), g=mat('#ffd060', 0, .1, emit='#ffb030', emit_s=1.45), glow='#ffc850'),
        'celestial': dict(m=mat('#e6eaf6', 1, .18, '#c2cdf0', 3, wear='#ffffff', bump=[scr]), t=mat('#e3bd62', 1, .2, wear='#fff3c8'), l=leather('#2c3a78', '#8fa4ff'), g=mat('#bfe0ff', 0, .05, emit='#8fc4ff', emit_s=1.9), glow='#a8d0ff'),
        'abyssal': dict(m=mat('#4a3a68', 1, .32, '#6a4a90', 3, wear='#d0b0ff', cracks=(3.2, '#a030ff', 6, .05), bump=[('noise', 8, .3)]), t=mat('#2c2240', 1, .3, wear='#b090f0'), l=leather('#140c1c', '#4a2f70'), g=mat('#c060ff', 0, .1, emit='#a030ff', emit_s=2.46), glow='#a040ff'),
        # looks used by unique weapons and by monsters
        'scrap': dict(m=mat('#6b4a34', 1, .62, '#4d5257', 5, (.42, .52), wear='#d6b08a', bump=[('noise', 10, .7), ('plates', 4, .4)]), t=mat('#7a6a3a', 1, .5, wear='#d8c070'), l=leather('#33241a', '#77543a'), g=mat('#9ae040', 0, .2, emit='#80d020', emit_s=0.95), glow='#a0e040'),
        'bone': dict(m=mat('#d9cba8', 0, .5, '#a8926a', 5, wear='#fff6dc', bump=[('noise', 12, .4)]), t=mat('#5c4a34', 0, .6, wear='#b49a70'), l=leather('#2a1c14', '#6a4a34'), g=mat('#80ff70', 0, .1, emit='#50ff40', emit_s=1.62), glow='#70ff50'),
        'tide': dict(m=mat('#3f8f96', 1, .28, '#2a5f72', 4, wear='#c8fff4', bump=[scr]), t=mat('#c2a254', 1, .4, '#4f8f7c', 6, wear='#ffeeb0'), l=leather('#14303a', '#4a8a94'), g=mat('#60ffe0', 0, .1, emit='#30f0d0', emit_s=1.62), glow='#50ffe0'),
        'frost': dict(m=mat('#a8d8f2', .3, .12, '#6fb0e0', 3, wear='#ffffff', trans=.45, bump=[('noise', 7, .3)]), t=mat('#4f6f94', 1, .3, wear='#dff4ff'), l=leather('#1c2c44', '#6a90c0'), g=mat('#c8f4ff', 0, .05, emit='#90e0ff', emit_s=1.62), glow='#a0e8ff'),
        'sun': dict(m=mat('#e0a030', 1, .22, '#b86a18', 3, wear='#fff0b0', bump=[scr]), t=mat('#274f8f', 1, .3, wear='#90c0ff'), l=leather('#5a2412', '#b8643a'), g=mat('#ffe080', 0, .1, emit='#ffc030', emit_s=1.9), glow='#ffc040'),
        'ember': dict(m=mat('#2c2422', .7, .5, '#1a1416', 4, wear='#a86a48', cracks=(3.6, '#ff6a10', 14, .06), bump=[('plates', 4, .5)]), t=mat('#6a2c14', 1, .4, wear='#ffa060'), l=leather('#1c100c', '#7a3820'), g=mat('#ffa030', 0, .1, emit='#ff6a10', emit_s=2.74), glow='#ff7020'),
        'thorn': dict(m=mat('#4f6a34', 0, .55, '#33482a', 5, wear='#c4e088', bump=[('grain', 4, .5)]), t=mat('#5a3a24', 0, .6, wear='#b08a5a'), l=leather('#2c2414', '#6f6034'), g=mat('#d0ff50', 0, .1, emit='#a0f020', emit_s=1.34), glow='#b0f040'),
        'star': dict(m=mat('#2f3f8c', 1, .18, '#5a3f9c', 2.5, wear='#e0e8ff', runes=('#c0d8ff', 4, 9)), t=mat('#e8d090', 1, .2, wear='#ffffff'), l=leather('#1a1f44', '#6a74c4'), g=mat('#ffffff', 0, .05, emit='#c0d8ff', emit_s=2.74), glow='#c0d8ff'),
        'blood': dict(m=mat('#5c1020', 1, .22, '#2c0a14', 3, wear='#ff8a90', bump=[scr]), t=mat('#1c1418', 1, .3, wear='#8a6a70'), l=leather('#1a0a0e', '#6a2030'), g=mat('#ff3050', 0, .1, emit='#ff1030', emit_s=1.9), glow='#ff3050'),
    }
    return A[t]


def wood(w):
    B = {'pine': ('#8a6238', '#6a4826'), 'oak': ('#7a4f2a', '#5a381c'), 'willow': ('#8f8450', '#6b6238'), 'maple': ('#a5552a', '#7a3818'),
         'yew': ('#6e2f24', '#4a1c16'), 'magic': ('#3f6f8c', '#2a4a70'), 'ancientwood': ('#5c5038', '#3a3426'), 'corrupted': ('#33253c', '#1c1424'), 'world': ('#c8b078', '#8f9a5c')}
    a, b = B[w]
    kw = {}
    if w == 'magic':
        kw = dict(cracks=(3, '#40c8ff', 5, .06, (1, 1, .3)))
    if w == 'corrupted':
        kw = dict(cracks=(3, '#c030ff', 7, .06, (1, 1, .3)))
    if w == 'world':
        kw = dict(cracks=(3, '#ffe060', 6, .05, (1, 1, .3)))
    if w == 'ancientwood':
        kw = dict(cracks=(3, '#60ff90', 3, .05, (1, 1, .3)))
    return mat(a, 0, .5, b, 4, stretch=(1, 1, .25), wear='#e8c890' if w not in ('corrupted', 'magic') else '#a0b8e0', wear_amt=.6, bump=[('grain', 3.4, .3)], coat=.1, **kw)


# ------------------------------------------------------------------ blades
def blade(rows, material, thick=.055, fuller=.0, edge=.34, smooth=28, y=0):
    """rows: (z, left x, right x[, centre shift]). Builds a bevelled blade with a sharp rim and an optional groove."""
    v, f = [], []
    n = len(rows)
    for i, r in enumerate(rows):
        z, a, b = r[:3]
        t = i / (n - 1)
        th = thick * (1 - .55 * t)
        c, h = (a + b) / 2, (b - a) / 2
        dz = r[3] if len(r) > 3 else 0
        e = h * (1 - edge)
        gw = h * .24
        for x, yy in ((-h, 0), (-e, -th), (-gw, -th * 1.05), (0, -th * (1 - fuller)), (gw, -th * 1.05), (e, -th), (h, 0), (e, th), (0, th), (-e, th)):
            v.append((c + x, yy + y, z + dz * x))
    k = 10
    for i in range(n - 1):
        for s in range(k):
            q = (s + 1) % k
            f.append((i * k + s, i * k + q, (i + 1) * k + q, (i + 1) * k + s))
    f.append(tuple(range(k))[::-1])
    f.append(tuple((n - 1) * k + s for s in range(k)))
    return obj(v, f, material, smooth)


def edge_rows(L, W, kind='straight', n=60, z0=0.0, tip=.16, seed=0):
    """Blade outlines by name. Returns rows for blade()."""
    out = []
    for i in range(n + 1):
        t = i / n
        z = z0 + L * t
        a = b = W
        s = 0
        if kind == 'leaf':
            a = b = W * (.72 + .42 * math.sin(math.pi * min(t * 1.18, 1) ** 1.5))
        elif kind == 'taper':
            a = b = W * (1 - .42 * t)
        elif kind == 'flame':
            s = .16 * W * math.sin(t * 17)
            a = b = W * (1 - .25 * t)
        elif kind == 'serrated':
            q = (t * 7) % 1
            a = W * (1 - .25 * t) + (W * .34 * (1 - q) if .12 < t < .82 else 0)
            b = W * (1 - .25 * t)
        elif kind == 'barbed':
            q = (t * 5) % 1
            a = b = W * (.86 - .2 * t) + (W * .42 * (1 - q) ** 1.6 if .06 < t < .8 else 0)
        elif kind == 'waist':
            a = b = W * (1.05 - .5 * math.sin(math.pi * min(t / .7, 1)) + .15 * max(0, t - .7))
        elif kind == 'broad':
            a = b = W * (1.0 + .12 * t)
        elif kind == 'winged':
            a = b = W * (.8 - .1 * t) + W * .9 * math.exp(-((t - .06) / .05) ** 2) + W * .3 * math.exp(-((t - .72) / .1) ** 2)
        elif kind == 'saber':
            s = .62 * W * 3.0 * t * t
            a, b = W * .62, W * (.62 + .42 * math.sin(math.pi * t ** 1.3))
        elif kind == 'cleaver':
            s = .25 * W * t
            a, b = W * .55, W * (.7 + .85 * t)
        elif kind == 'hookback':
            s = 1.9 * W * t * t
            a = W * .6 + W * .9 * math.exp(-((t - .74) / .035) ** 2) * (t < .76)
            b = W * (.6 + .55 * math.sin(math.pi * t ** 1.2))
        if t > 1 - tip:
            q = (t - (1 - tip)) / tip
            if kind in ('saber', 'hookback', 'cleaver'):
                b *= max(1e-3, (1 - q ** 1.6))
                a = a * (1 - q) + (-0.0) * q
            else:
                k = max(1e-3, 1 - q ** 1.35)
                a, b = a * k, b * k
        out.append((z, s - a, s + b))
    return out


def grip(M, L=.55, r=.055, wrap=True, z=0.0, pommel='ball', pr=.1):
    tube([(0, 0, z), (0, 0, z - L)], r, M['l'], 16)
    if wrap:
        for i in range(int(L / .055)):
            ring(r * 1.05, r * .24, M['l'], 20, 8, loc=(0, 0, z - .03 - i * .055), rot=(HALF + .3, 0, 0))
    p = (0, 0, z - L - pr * .5)
    if pommel == 'ball':
        ball(pr, M['t'], loc=p, scale=(1, .8, 1))
    elif pommel == 'disc':
        lathe([(0, -.05), (pr * 1.15, -.045), (pr * 1.25, 0), (pr * 1.15, .045), (0, .05)], M['t'], 32, axis='Y', loc=p)
        gem(pr * .6, .05, M['g'], loc=(p[0], -.05, p[2]))
    elif pommel == 'spike':
        cone(pr * .9, .0, pr * 2.6, M['t'], 8, loc=(0, 0, z - L), rot=(math.pi, 0, 0))
        ring(pr * .75, .03, M['t'], 24, 8, loc=(0, 0, z - L), rot=(HALF, 0, 0))
    elif pommel == 'claw':
        gem(pr * .8, .09, M['g'], loc=(0, 0, p[2] - .05))
        for s in (-1, 1):
            tube(spline([(0, 0, z - L), (s * pr * 1.3, 0, z - L - pr * .7), (s * pr * .5, 0, z - L - pr * 2.2)], 14), lambda t: .036 * (1 - .75 * t), M['t'], 10)
    elif pommel == 'moon':
        tube(spline([(-pr * 1.5, 0, p[2] - pr), (-pr * .9, 0, p[2] + pr * .2), (0, 0, p[2] + pr * .4), (pr * .9, 0, p[2] + pr * .2), (pr * 1.5, 0, p[2] - pr)], 24), lambda t: .05 * math.sin(math.pi * (t * .9 + .05)) + .006, M['t'], 10)
        gem(pr * .55, .05, M['g'], loc=(0, -.04, p[2] - .02))


def guard(M, style, w=.42):
    m = M['t']
    if style == 'bar':
        box((w * 2, .12, .1), m, .025)
    elif style == 'curve':
        tube(spline([(-w, 0, .14), (-w * .75, 0, .01), (0, 0, -.02), (w * .75, 0, .01), (w, 0, .14)], 30), lambda t: .062 - .022 * abs(2 * t - 1), m, 12)
        for s in (-1, 1):
            ball(.05, m, loc=(s * w, 0, .15))
    elif style == 'down':
        tube(spline([(-w, 0, -.2), (-w * .8, 0, -.03), (0, 0, .03), (w * .8, 0, -.03), (w, 0, -.2)], 30), lambda t: .07 - .045 * abs(2 * t - 1), m, 12)
    elif style == 'wing':
        for s in (-1, 1):
            for i in range(3):
                tube(spline([(0, 0, 0), (s * w * (.55 + i * .1), 0, .02 + i * .07), (s * w * (1.15 - i * .16), 0, .24 + i * .16)], 16), lambda t: .055 * (1 - .8 * t), m, 10, flat=.6)
    elif style == 'claw':
        for s in (-1, 1):
            tube(spline([(0, 0, 0), (s * w * .7, 0, -.04), (s * w * 1.05, 0, .12), (s * w * .92, 0, .36)], 20), lambda t: .075 * (1 - .85 * t), m, 10)
            tube(spline([(s * w * .45, 0, 0), (s * w * .75, 0, -.14), (s * w * .7, 0, -.3)], 14), lambda t: .05 * (1 - .85 * t), m, 10)
    elif style == 'star':
        for a in range(6):
            q = a * TAU / 6 + math.pi / 6
            l = w * (1.0 if a in (0, 2, 3, 5) else .3)
            tube([(0, 0, 0), (math.cos(q) * l, 0, math.sin(q) * l * .55)], lambda t: .07 * (1 - t) + .004, m, 8, flat=.7)
    elif style == 'crescent':
        o = [(-w * 1.1, .34), (-w * .95, .02), (-w * .5, -.12), (0, -.15), (w * .5, -.12), (w * .95, .02), (w * 1.1, .34), (w * .62, .1), (0, .02), (-w * .62, .1)]
        plate(spline(o, 80, True), .11, m, .025)
    elif style == 'disc':
        lathe([(0, -.035), (w * .55, -.03), (w * .6, 0), (w * .55, .03), (0, .035)], m, 40)
    if style not in ('bar', 'disc'):
        ball(.095, m, loc=(0, 0, 0), scale=(1.1, .95, 1))


SPEC = {  # tier: sword outline, guard, pommel, gem in the guard, glowing groove
    'bronze': ('leaf', 'bar', 'ball', 0, 0), 'iron': ('straight', 'bar', 'disc', 0, 0), 'steel': ('taper', 'curve', 'disc', 1, 0),
    'mithril': ('waist', 'wing', 'ball', 1, 0), 'adamantite': ('broad', 'down', 'disc', 1, 0), 'runic': ('taper', 'star', 'moon', 1, 1),
    'dragon': ('barbed', 'claw', 'claw', 1, 0), 'ancient': ('leaf', 'crescent', 'moon', 1, 1), 'celestial': ('winged', 'wing', 'moon', 1, 1),
    'abyssal': ('flame', 'claw', 'claw', 1, 0), 'scrap': ('serrated', 'bar', 'spike', 0, 0), 'bone': ('barbed', 'crescent', 'claw', 1, 0),
    'tide': ('waist', 'crescent', 'moon', 1, 0), 'frost': ('barbed', 'star', 'spike', 1, 0), 'sun': ('winged', 'crescent', 'disc', 1, 1),
    'ember': ('serrated', 'claw', 'spike', 1, 0), 'thorn': ('flame', 'claw', 'spike', 1, 0), 'star': ('winged', 'star', 'moon', 1, 1), 'blood': ('hookback', 'claw', 'claw', 1, 0)}


def glow_strip(M, L, z0, w=.022, y=-.058, bend=None):
    g = mat('#ffffff', 0, .3, emit=M['glow'], emit_s=6, dirt=0)
    pts = [(bend(t) if bend else 0, y * (1 - .45 * t), z0 + L * t) for t in np.linspace(0, 1, 18)]
    tube(pts, lambda t: w * (1 - .55 * t), g, 8, flat=.45)
    for i in range(4):
        t = .12 + i * .19
        x = bend(t) if bend else 0
        for s in (-1, 1):
            tube([(x, y * (1 - .45 * t), z0 + L * t), (x + s * w * 2.8, y * (1 - .45 * t), z0 + L * t + w * 3)], w * .42, g, 6)


def sword(tn, L=2.0, W=.21, kind=None, thick=.055, hilt=.52):
    M = tier(tn)
    k, g, p, gm, gl = SPEC[tn]
    blade(edge_rows(L, W, kind or k, tip=.2 if k != 'broad' else .12), M['m'], thick, .45)
    guard(M, g, .42)
    grip(M, hilt, pommel=p)
    if gm:
        gem(.075, .06, M['g'], loc=(0, -.1, 0))
    if gl:
        glow_strip(M, L * .6, .16)


def dagger(tn):
    M = tier(tn)
    k, g, p, gm, gl = SPEC[tn]
    k = {'straight': 'taper', 'broad': 'leaf', 'taper': 'leaf' if tn == 'runic' else 'taper'}.get(k, k)
    blade(edge_rows(1.05, .2, k, tip=.34, n=40), M['m'], .055, .4)
    guard(M, g, .27)
    grip(M, .46, .06, pommel=p, pr=.085)
    if gm:
        gem(.06, .05, M['g'], loc=(0, -.1, 0))
    if gl:
        glow_strip(M, .55, .12, .018)


def scimitar(tn):
    M = tier(tn)
    i = METALS.index(tn) if tn in METALS else 6
    k = 'hookback' if i in (4, 6, 9) else 'cleaver' if i in (1, 7) else 'saber'
    blade(edge_rows(1.95, .25 if k != 'cleaver' else .22, k, tip=.26), M['m'], .05, .3, .42)
    guard(M, SPEC[tn][1] if i > 2 else 'down', .32)
    grip(M, .5, pommel=SPEC[tn][2])
    if SPEC[tn][3]:
        gem(.07, .06, M['g'], loc=(0, -.1, 0))
    if SPEC[tn][4]:
        glow_strip(M, 1.1, .16, .018, bend=(lambda t: .30 * (t * .6) ** 2 * 1.2) if k != 'cleaver' else None)


def greatsword(tn):
    M = tier(tn)
    k = {'leaf': 'broad', 'taper': 'taper', 'straight': 'broad'}.get(SPEC[tn][0], SPEC[tn][0])
    L = 2.6
    blade(edge_rows(L, .33, k, tip=.17), M['m'], .075, .5)
    box((.36, .13, .22), M['t'], .03, loc=(0, 0, .16))
    guard(M, SPEC[tn][1], .56)
    grip(M, .95, .062, pommel=SPEC[tn][2], pr=.13)
    gem(.1, .08, M['g'], loc=(0, -.12, .1))
    if SPEC[tn][4]:
        glow_strip(M, L * .6, .32, .03, -.075)


def haft(M, lo=-1.2, hi=1.15, r=.055, bands=True, m=None):
    w = m or mat('#5a3820', 0, .55, '#40261a', 4, stretch=(1, 1, .2), wear='#a87848', bump=[('grain', 4, .35)])
    tube([(0, 0, lo), (0, 0, hi)], r, w, 16)
    for i in range(7):
        ring(r * 1.06, r * .26, M['l'], 20, 8, loc=(0, 0, lo + .22 + i * .06), rot=(HALF + .3, 0, 0))
    if bands:
        for z in (lo + .1, lo + .75, hi - .6):
            lathe([(r * 1.0, -.05), (r * 1.4, -.04), (r * 1.4, .04), (r, .05)], M['t'], 24, loc=(0, 0, z))
    ball(r * 1.5, M['t'], loc=(0, 0, lo))
    return w


def axe_head(M, i, side=1, size=1.0, z=.75, single=False):
    """An axe blade built as a bevelled plate with a bright edge strip."""
    S = [
        [(.05, .16), (.4, .3), (.62, .5), (.72, .1), (.66, -.34), (.42, -.2), (.05, -.12)],
        [(.05, .14), (.3, .18), (.66, .42), (.72, 0), (.62, -.52), (.36, -.16), (.05, -.12)],
        [(.05, .18), (.34, .24), (.58, .52), (.76, .02), (.58, -.5), (.34, -.22), (.05, -.16)],
        [(.05, .16), (.26, .16), (.5, .6), (.78, .16), (.74, -.2), (.44, -.56), (.26, -.14), (.05, -.14)],
        [(.05, .22), (.42, .36), (.7, .36), (.8, 0), (.7, -.4), (.42, -.34), (.05, -.2)],
        [(.05, .15), (.3, .2), (.44, .62), (.7, .3), (.8, -.05), (.62, -.42), (.36, -.7), (.32, -.2), (.05, -.14)],
        [(.05, .2), (.3, .22), (.4, .74), (.6, .4), (.86, .28), (.72, -.02), (.82, -.36), (.52, -.44), (.36, -.8), (.28, -.22), (.05, -.18)],
        [(.05, .18), (.28, .16), (.46, .56), (.7, .42), (.78, 0), (.7, -.42), (.46, -.56), (.28, -.16), (.05, -.18)],
        [(.05, .14), (.24, .14), (.34, .5), (.62, .72), (.76, .3), (.8, -.04), (.7, -.4), (.42, -.66), (.3, -.16), (.05, -.14)],
        [(.05, .2), (.26, .2), (.3, .84), (.6, .44), (.9, .46), (.74, 0), (.92, -.5), (.56, -.44), (.34, -.9), (.26, -.2), (.05, -.2)]][i % 10]
    pts = [(side * x * size, z + y * size) for x, y in S]
    if side < 0:
        pts = pts[::-1]
    plate(pts, .1 * size, M['m'], .042 * size, 1, smooth=20)
    inner = [(side * (.12 + (x - .05) * .62) * size, z + y * .58 * size) for x, y in S]
    plate(inner if side > 0 else inner[::-1], .125 * size, M['t'], .01, 1, smooth=20)


def battleaxe(tn):
    M = tier(tn)
    i = METALS.index(tn) if tn in METALS else 6
    haft(M)
    double = i in (2, 4, 5, 7, 8) or tn in ('scrap',)
    axe_head(M, i, 1, 1.05)
    if double:
        axe_head(M, i, -1, .95)
    else:
        cone(.09, 0, .5, M['m'], 4, loc=(-.04, 0, .78), rot=(0, -HALF, 0))
    box((.2, .17, .38), M['t'], .035, loc=(0, 0, .75))
    cone(.07, 0, .42, M['m'], 8, loc=(0, 0, 1.1))
    if SPEC[tn][3]:
        gem(.085, .07, M['g'], loc=(0, -.1, .75))


def warhammer(tn):
    M = tier(tn)
    i = METALS.index(tn) if tn in METALS else 6
    haft(M, m=None)
    z = .85
    if i in (0, 1):
        box((.95, .4, .42), M['m'], .05, loc=(0, 0, z))
        for s in (-1, 1):
            box((.1, .46, .48), M['t'], .03, loc=(s * .4, 0, z))
    elif i in (2, 3, 8):
        for s in (-1, 1):
            lathe([(.13, 0), (.15, .12), (.24, .2), (.26, .42), (.22, .46), (0, .46)], M['m'], 8, 'Z', 20, loc=(s * .06, 0, z), rot=(0, s * HALF, 0))
        box((.3, .3, .3), M['t'], .04, loc=(0, 0, z))
    elif i in (4, 5):
        lathe([(.14, 0), (.16, .12), (.27, .18), (.29, .44), (.25, .48), (0, .48)], M['m'], 6, 'Z', 20, loc=(.04, 0, z), rot=(0, HALF, 0))
        tube(spline([(0, 0, z), (-.35, 0, z + .03), (-.72, 0, z - .2)], 16), lambda t: .13 * (1 - .92 * t), M['m'], 4, 20)
        box((.28, .32, .32), M['t'], .04, loc=(0, 0, z))
    else:
        ball(.25, M['t'], loc=(0, 0, z), scale=(1, 1, 1.25))
        for a in range(8):
            q = TAU * (a + .5) / 8
            o = [(0, -.42), (.2, -.36), (.3, -.1), (.52, .0), (.3, .12), (.24, .34), (0, .44)] if i != 7 else [(0, -.42), (.26, -.3), (.4, 0), (.26, .3), (0, .42)]
            plate(o, .07, M['m'], .022, 1, loc=(.14 * math.cos(q), .14 * math.sin(q), z), rot=(0, 0, q))
        ring(.2, .05, M['t'], 32, 10, loc=(0, 0, z - .34), rot=(HALF, 0, 0))
    cone(.07, 0, .38, M['t'], 8, loc=(0, 0, z + .2))
    if SPEC[tn][3]:
        gem(.1, .08, M['g'], loc=(0, -.2 if i < 6 or i == 8 else -.27, z))


def staff(M, w, style=0, orb=True):
    pole = wood(w) if isinstance(w, str) else w
    pts = [(0, 0, -1.5), (.02, 0, -.6), (-.02, 0, .3), (0, 0, .95)]
    tube(spline(pts, 40), lambda t: .05 + .012 * math.sin(t * 26) * (style % 2) + .012 * t, pole, 12)
    z = 1.28
    g = M['g']
    if style in (0, 1):
        ball(.17, g, loc=(0, 0, z))
        for a in range(3):
            q = TAU * a / 3 + .4
            tube(spline([(0, 0, .9), (.24 * math.cos(q), .24 * math.sin(q), 1.1), (.22 * math.cos(q), .22 * math.sin(q), 1.36), (.05 * math.cos(q), .05 * math.sin(q), 1.62)], 20), lambda t: .05 * (1 - .8 * t), pole if style == 0 else M['t'], 8)
    elif style == 2:
        crystal(.14, .55, g, 6, .5, loc=(0, 0, 1.02))
        for s in (-1, 1):
            tube(spline([(0, 0, .8), (s * .34, 0, .98), (s * .38, 0, 1.4), (s * .12, 0, 1.78)], 24), lambda t: .062 * (1 - .85 * t), M['m'], 10)
            tube(spline([(s * .3, 0, .95), (s * .5, 0, 1.0), (s * .6, 0, 1.18)], 12), lambda t: .036 * (1 - .85 * t), M['m'], 8)
    elif style == 3:
        ring(.32, .045, M['t'], 60, 10, loc=(0, 0, z + .08))
        ring(.2, .028, M['t'], 40, 8, loc=(0, 0, z + .08), rot=(0, 0, 1.0))
        gem(.13, .12, g, loc=(0, -.02, z + .08))
        for a in range(8):
            q = TAU * a / 8
            cone(.035, 0, .16, M['t'], 6, loc=(.34 * math.cos(q), 0, z + .08 + .34 * math.sin(q)), rot=(0, HALF - q, 0))
    elif style == 4:
        tube(spline([(0, 0, .85), (-.3, 0, 1.1), (-.24, 0, 1.55), (.14, 0, 1.7), (.34, 0, 1.44), (.2, 0, 1.18), (.02, 0, 1.24)], 40), lambda t: .075 * (1 - .75 * t), M['m'], 10)
        ball(.115, g, loc=(.03, -.02, 1.42))
    elif style == 5:
        o = [(0, .5), (.12, .2), (.45, .32), (.24, .02), (.4, -.3), (.1, -.16), (0, -.42), (-.1, -.16), (-.4, -.3), (-.24, .02), (-.45, .32), (-.12, .2)]
        plate(o, .09, M['m'], .03, 1, loc=(0, 0, z + .04))
        gem(.13, .1, g, loc=(0, -.06, z + .06))
    for zz in (-.1, .72, -1.3):
        lathe([(.05, -.05), (.085, -.035), (.085, .035), (.05, .05)], M['t'], 20, loc=(0, 0, zz))


def bow(w, long=False, M=None, style=0):
    pole = wood(w) if w in WOODS else M['m']
    trim = (M or tier(['bronze', 'iron', 'steel', 'steel', 'mithril', 'runic', 'ancient', 'abyssal', 'celestial'][WOODS.index(w)] if w in WOODS else 'steel'))
    i = WOODS.index(w) if w in WOODS else style
    H = 1.55 if long else 1.15
    D = .5 if long else .58
    pts = [(-D * .35, 0, H), (-D * .02, 0, H * .84), (D * .72, 0, H * .42), (D, 0, 0), (D * .72, 0, -H * .42), (-D * .02, 0, -H * .84), (-D * .35, 0, -H)]
    if i % 3 == 0:
        pts = [(-D * .2, 0, H), (D * .3, 0, H * .72), (D * .82, 0, H * .36), (D, 0, 0), (D * .82, 0, -H * .36), (D * .3, 0, -H * .72), (-D * .2, 0, -H)]
    p = spline(pts, 70)
    tube(p, lambda t: .03 + .05 * math.sin(math.pi * t) ** .7, pole, 12, flat=.75)
    st = mat('#d8d0bc', 0, .6, dirt=0) if i < 5 else mat('#ffffff', 0, .5, emit=trim['glow'], emit_s=2.2, dirt=0)
    tube([(p[0][0], 0, p[0][2]), (p[-1][0], 0, p[-1][2])], .011, st, 8)
    tube([(D * 1.0, 0, -.2), (D * 1.02, 0, 0), (D * 1.0, 0, .2)], .092, trim['l'], 14, flat=.8)
    for s in (-1, 1):
        ring(.088, .022, trim['t'], 20, 8, loc=(D, 0, s * .21), rot=(HALF, 0, 0))
    if i >= 3:
        for s in (-1, 1):
            tube(spline([(D * .74, 0, s * H * .42), (D * 1.02, 0, s * H * .5), (D * .94, 0, s * H * .68)], 14), lambda t: .045 * (1 - .88 * t), trim['t'], 8)
    if i >= 5:
        for s in (-1, 1):
            gem(.05, .05, trim['g'], loc=(D * .75, -.07, s * H * .4))
            tube(spline([(D * .3, 0, s * H * .7), (D * .55, 0, s * H * .84), (D * .4, 0, s * H * 1.02)], 14), lambda t: .036 * (1 - .88 * t), trim['t'], 8)


def arrow(tn, n=3):
    M = tier(tn)
    sh = mat('#a87c4a', 0, .6, bump=[('grain', 5, .2)])
    fl = {'bronze': '#a03a2a', 'iron': '#7a7a7a', 'steel': '#2f58a8', 'mithril': '#9cc4ff', 'adamantite': '#c79a3c', 'runic': '#30b8d8', 'dragon': '#c8201c', 'ancient': '#4f9a78', 'celestial': '#ffffff', 'abyssal': '#8a40d8'}[tn]
    fm = mat(fl, 0, .7, bump=[('weave', 20, .3)])
    for k in range(n):
        obs = [tube([(0, 0, -1.1), (0, 0, 1.0)], .026, sh, 10)]
        h = [(0, .36), (.13, -.02), (.05, .02), (0, -.05), (-.05, .02), (-.13, -.02)] if METALS.index(tn) % 3 != 2 else [(0, .4), (.07, .16), (.17, -.08), (.05, .0), (0, -.06), (-.05, .0), (-.17, -.08), (-.07, .16)]
        obs.append(plate(h, .06, M['m'], .02, 1, smooth=15, loc=(0, 0, 1.02)))
        for a in range(3):
            obs.append(plate([(0.01, .0), (.12, -.06), (.13, -.36), (.01, -.42)], .012, fm, .002, 1, loc=(0, 0, -.62), rot=(0, 0, a * TAU / 3 + .4)))
        a = (k - (n - 1) / 2)
        group(obs, loc=(a * .16, k * .08, 0), rot=(0, a * .16, 0))


def pickaxe(tn):
    M = tier(tn)
    i = METALS.index(tn)
    haft(M, -1.1, .95, .06)
    b = .16 + .03 * (i % 3)
    p = spline([(-.98, 0, .72 - b), (-.5, 0, .92), (0, 0, 1.0), (.5, 0, .92), (.98, 0, .72 - b)], 40)
    tube(p, lambda t: .02 + .1 * math.sin(math.pi * t) ** .6, M['m'], 4 if i % 2 else 8, 20, flat=.8)
    box((.26, .24, .3), M['t'], .04, loc=(0, 0, .96))
    if i >= 5:
        gem(.08, .07, M['g'], loc=(0, -.13, .96))
    if i in (6, 9):
        for s in (-1, 1):
            cone(.05, 0, .26, M['m'], 6, loc=(s * .45, 0, .95), rot=(0, s * .4, 0))


def axe_tool(tn):
    M = tier(tn)
    i = METALS.index(tn)
    haft(M, -1.15, .95, .058, bands=i > 1)
    o = [(.02, .2), (.3, .26), (.64, .4), (.74, .02), (.62, -.4), (.34, -.22), (.02, -.14), (-.2, -.1), (-.2, .12)]
    if i in (3, 5, 8):
        o = [(.02, .2), (.26, .2), (.56, .52), (.76, .1), (.68, -.3), (.4, -.5), (.26, -.18), (.02, -.14), (-.24, -.06), (-.24, .1)]
    if i in (6, 9):
        o = [(.02, .2), (.26, .22), (.44, .62), (.6, .34), (.82, .2), (.7, -.02), (.78, -.32), (.46, -.42), (.26, -.18), (.02, -.14), (-.3, .0)]
    plate([(x, z + .72) for x, z in o], .13, M['m'], .05, 1, smooth=20)
    plate([(.02 + x * .5, z * .5 + .73) for x, z in o], .155, M['t'], .01, 1, smooth=20)
    if i >= 5:
        gem(.075, .06, M['g'], loc=(.05, -.1, .74))


def rod(k):
    w = ['pine', 'willow', 'yew', 'ancientwood', 'world'][k]
    M = tier(['iron', 'steel', 'adamantite', 'ancient', 'celestial'][k])
    p = spline([(-.9, 0, -1.2), (-.3, 0, -.3), (.35, 0, .75), (.95, 0, 1.35)], 50)
    tube(p, lambda t: .052 * (1 - .8 * t), wood(w), 10)
    tube([p[0], p[10]], .075, M['l'], 12)
    line = mat('#e8e8f0', 0, .4, dirt=0) if k < 3 else mat('#fff', 0, .4, emit=M['glow'], emit_s=1.5, dirt=0)
    tube(spline([p[-1], (1.0, 0, .5), (.95, 0, -.35)], 20), .009, line, 6)
    ball(.1, mat('#c8281c', 0, .25, coat=1), loc=(.95, 0, -.35), scale=(.8, .8, 1.15))
    lathe([(.081, 0), (.081, .06)], mat('#f0ece0', 0, .3), 20, loc=(.95, 0, -.36))
    tube(spline([(.95, 0, -.45), (.95, 0, -.75), (.84, 0, -.88), (.74, 0, -.74)], 16), .017, M['m'], 8)
    lathe([(0, -.08), (.14, -.075), (.14, .075), (0, .08)], M['t'], 28, 'Y', loc=(p[12][0] + .1, -.05, p[12][2] - .12))


# ------------------------------------------------------------------ armour
def helm(tn, style=None):
    M = tier(tn)
    i = style if style is not None else METALS.index(tn)
    dark = mat('#060508', 0, .9, dirt=0)
    c = Clay((-1, -1.25, -1.2), (1, 1.25, 1.4), 105, .06)
    c.ball((0, .02, .22), (.7, .84, .84))
    c.limb((0, .0, .05), (0, .02, -.6), .68, .56, k=.1)
    if i in (2, 4, 7):
        c.box((0, -.62, -.35), (.34, .3, .5), .14, k=.18)
    c.ball((0, .08, .1), (.6, .72, .72), sub=True, k=.02)
    c.limb((0, .1, 0), (0, .1, -1.2), .58, .5, sub=True, k=.02)
    c.box((0, 0, -1.04), (2, 2, .22), sub=True, k=.02)
    open_face = i in (0, 3)
    if i == 1:
        for s in (-1, 1):
            c.box((s * .28, -.8, .1), (.2, .5, .06), .03, k=.02, sub=True, rot=(0, -s * .1, 0))
        for a in range(3):
            for s in (-1, 1):
                c.ball((s * .13, -.85, -.22 - a * .14), (.035, .4, .035), sub=True, k=.01)
    elif open_face:
        c.box((0, -.9, -.45), (.36, .55, .6), .12, k=.05, sub=True)
        c.box((0, -.82, -.02), (.07, .14, .34), .03, k=.03)
    else:
        e = -.22 if i in (6, 9, 5) else .12
        for s in (-1, 1):
            c.box((s * .29, -.8, .1), (.24, .5, .075 if i != 9 else .095), .03, k=.02, sub=True, rot=(0, s * e * 1.4, 0))
        c.box((0, -.85, -.55), (.065 if i != 7 else .12, .5, .5), .02, k=.02, sub=True)
    shell = c.mesh(M['m'], 40)
    c2 = Clay((-1, -1.25, -1.2), (1, 1.25, 1.4), 50)
    c2.ball((0, .06, .1), (.6, .73, .72))
    c2.limb((0, .1, 0), (0, .12, -.72), .55, .48)
    c2.mesh(dark)
    if i in (5, 6, 9, 8):  # eyes glow inside the higher helms
        for s in (-1, 1):
            ball(.055, mat('#fff', 0, .5, emit=M['glow'], emit_s=9, dirt=0), loc=(s * .27, -.72, .1), scale=(1.5, .6, .6))
    # brow and rim trim
    ring(.715, .038, M['t'], 60, 10, flat=1.4, scale=(1, 1, 1), rot=(HALF, 0, 0), loc=(0, .02, .3 if i not in (5, 6, 9) else .36)).scale = (1.0, 1.19, 1)
    if i in (2, 4, 5, 7):
        tube(spline([(0, -.93, .05), (0, -.84, .5), (0, -.5, .92), (0, 0, 1.1), (0, .55, .9), (0, .84, .4)], 40), lambda t: .05 + .025 * math.sin(math.pi * t), M['t'], 10)
    if i == 4:
        o = spline([(0, -.7, .8), (0, -.4, 1.25), (0, .1, 1.42), (0, .7, 1.2), (0, 1.0, .6), (0, 1.02, .1)], 40)
        pl = mat('#1f7a4a', 0, .8, '#0f4a2c', 8, bump=[('grain', 9, .8, (1, .3, 1))], sheen=.5)
        for q in range(len(o) - 1):
            pass
        tube(o, lambda t: .1 + .1 * math.sin(math.pi * t), pl, 10, flat=2.2)
    if i == 7:
        cr = mat('#a8281c', 0, .8, '#5c120c', 10, bump=[('grain', 10, .8)], sheen=.4)
        tube(spline([(0, -.62, 1.0), (0, -.2, 1.36), (0, .35, 1.36), (0, .85, .95), (0, 1.02, .3)], 40), lambda t: .1 + .13 * math.sin(math.pi * t) ** .6, cr, 10, flat=1.6)
    if i == 3 or i == 8:  # wings
        for s in (-1, 1):
            for q in range(5 if i == 8 else 4):
                L = .95 - q * .13
                a = .55 + q * .3
                tube(spline([(s * .68, .1, .3 - q * .07), (s * (.72 + .32 * L), .22, .45 - q * .06 + .25 * L), (s * (.7 + .55 * L * math.cos(a) * .9), .36, .45 + L * math.sin(a + .7) * .95 - q * .12)], 18),
                     lambda t: .085 * math.sin(math.pi * (.2 + .8 * t)) ** .8 + .004, M['t'], 8, flat=.45)
            ball(.12, M['t'], loc=(s * .69, .1, .22), scale=(.6, 1, 1))
    if i in (6, 9):  # horns
        for s in (-1, 1):
            hn = mat('#d9c8a0', 0, .4, '#4a3a2a', 3, bump=[('noise', 9, .3)], grad=('Z', .5, 1.4, '#3a2620')) if i == 6 else M['m']
            tube(spline([(s * .5, .05, .62), (s * .98, .1, .72), (s * 1.18, .0, 1.12), (s * .98, -.12, 1.55)], 30), lambda t: .15 * (1 - .93 * t), hn, 12)
            if i == 9:
                tube(spline([(s * .3, -.2, .9), (s * .5, -.25, 1.2), (s * .42, -.3, 1.6)], 20), lambda t: .09 * (1 - .93 * t), hn, 10)
        for q in range(4):
            cone(.07, 0, .3 - q * .03, M['t'], 6, loc=(0, -.55 + q * .36, .93 + .1 * math.sin(q)), rot=(-.5 + q * .35, 0, 0))
    if i >= 2:
        gem(.085, .07, M['g'], loc=(0, -.9 if i != 3 else -.84, .4))
    if i == 0:
        ball(.08, M['t'], loc=(0, 0, 1.08))
    for s in (-1, 1):
        for q in range(4):
            ball(.028, M['t'], 12, 8, loc=(s * .62, -.32 + q * .24, -.62 if i not in (0, 3) else -.55))


def chest(M, i, res=115):
    """The plate torso shared by body armour icons and the hero."""
    c = Clay((-1.15, -.8, -1.2), (1.15, .8, 1.1), res, .1)
    c.ball((0, 0, .32), (.72, .46, .5))
    c.limb((0, 0, .1), (0, 0, -.62), .5, .44)
    c.ball((0, 0, -.35), (.52, .38, .5))
    for s in (-1, 1):
        c.ball((s * .28, -.24, .34), (.32, .25, .27), k=.06)
    if i in (2, 4, 7, 8):
        for s in (-1, 1):
            for q in range(2):
                c.ball((s * .13, -.36, -.12 - q * .2), (.13, .09, .1), k=.05)
    c.limb((0, .02, .7), (0, .02, 1.2), .26, .28, sub=True, k=.05)
    c.box((0, 0, -1.02), (2, 2, .2), sub=True, k=.02)
    return c


def pauldron(M, i, s, z=.55, x=.86):
    obs = []
    layers = 2 + (i > 1) + (i > 5)
    for q in range(layers):
        k = 1 - q * .1
        c = lathe([(0.001, .3 * k), (.16 * k, .27 * k), (.28 * k, .16 * k), (.345 * k, .0), (.36 * k, -.06), (.33 * k, -.06), (.3 * k, .0)], M['m'] if q % 2 == 0 or i < 2 else M['m'], 40)
        c.location, c.rotation_euler, c.scale = (s * (x + q * .055), 0, z - q * .17), (0, s * (.45 + q * .14), 0), (1.0, 1.12, 1.05)
        obs.append(c)
        r = ring(.35 * k, .022, M['t'], 48, 8, rot=(HALF, 0, 0))
        g = group([r], loc=(s * (x + q * .055), 0, z - q * .17), rot=(0, s * (.45 + q * .14), 0), scale=(1.0, 1.12, 1.05))
    if i in (6, 9):
        for q in range(3):
            tube(spline([(s * (x - .1 + q * .13), -.05, z + .24 - q * .05), (s * (x + .02 + q * .2), -.05, z + .46 - q * .05), (s * (x + .02 + q * .26), -.05, z + .72 - q * .12)], 12), lambda t: .07 * (1 - .93 * t), M['t'], 8)
    if i in (3, 8):
        for q in range(4):
            tube(spline([(s * (x - .1), .05, z + .2), (s * (x + .15 + q * .07), .08, z + .42 - q * .08), (s * (x + .2 + q * .13), .1, z + .74 - q * .17)], 14), lambda t: .062 * math.sin(math.pi * (.25 + .75 * t)) + .003, M['t'], 8, flat=.5)
    if i in (4, 7):
        ball(.09, M['t'], loc=(s * x, -.36, z - .02))


def platebody(tn, style=None):
    M = tier(tn)
    i = style if style is not None else METALS.index(tn)
    chest(M, i).mesh(M['m'], 60)
    # inner darkness at the neck, a collar and side straps
    c = Clay((-.6, -.6, .2), (.6, .6, 1.2), 40)
    c.ball((0, .02, .62), (.3, .3, .22))
    c.mesh(mat('#0a080c', 0, .9, dirt=0))
    lathe([(.3, 0), (.33, .02), (.37, .2), (.34, .21), (.29, .05)], M['t'] if i > 1 else M['m'], 48, loc=(0, .02, .66), scale=(1.05, .9, 1), rot=(.1, 0, 0))
    for s in (-1, 1):
        pauldron(M, i, s)
        c = Clay((-1.5, -.5, -.6), (1.5, .5, .7), 60)
        c.limb((s * .8, .02, .4), (s * .98, 0, -.2), .19, .16)
        c.mesh(mat('#3a3d45', 1, .5, bump=[('cells', 30, .8)]) if i > 0 else M['l'])
    # belt
    r = ring(.5, .06, M['l'], 60, 10, rot=(HALF, 0, 0), flat=1.6, loc=(0, 0, -.66))
    r.scale = (1.0, 1.0, .82)
    box((.24, .08, .18), M['t'], .03, loc=(0, -.46, -.66))
    if i >= 2:
        gem(.06, .05, M['g'], loc=(0, -.5, -.66))
    # chest decoration
    if i in (2, 5):
        o = [(0, .3), (.1, .05), (.34, .12), (.12, -.08), (0, -.5), (-.12, -.08), (-.34, .12), (-.1, .05)]
        plate(o, .05, M['t'], .015, 1, loc=(0, -.52, .28))
    if i in (3, 8):
        for s in (-1, 1):
            for q in range(3):
                tube(spline([(0, -.49, .1), (s * .2, -.53, .24 + q * .07), (s * (.52 - q * .06), -.42, .42 + q * .1)], 14), lambda t: .035 * (1 - .8 * t), M['t'], 8, flat=.5)
    if i == 4:
        tube(spline([(-.56, -.26, .6), (-.2, -.52, .2), (0, -.52, -.1), (.2, -.52, .2), (.56, -.26, .6)], 30), .035, M['t'], 8)
    if i == 6:
        for q in range(4):
            cone(.05, 0, .2, M['t'], 6, loc=(0, -.46, .4 - q * .25), rot=(HALF + .3, 0, 0))
    if i == 7:
        ring(.17, .03, M['t'], 40, 8, loc=(0, -.5, .3))
        for a in range(8):
            q = TAU * a / 8
            cone(.03, 0, .2, M['t'], 6, loc=(.18 * math.cos(q), -.5, .3 + .18 * math.sin(q)), rot=(0, HALF - q, 0))
    if i >= 5:
        gem(.11, .09, M['g'], loc=(0, -.54, .3))
    # skirt plates
    for s in (-1, 0, 1):
        plate([(-.2, 0), (.2, 0), (.24, -.36), (0, -.48), (-.24, -.36)], .05, M['m'], .02, 1, loc=(s * .33, -.36 + abs(s) * .14, -.72), rot=(-.12, 0, s * .62))


def leg_pair(M, i, armor=True, cloth=None):
    c = Clay((-.9, -.6, -1.4), (.9, .6, .6), 105, .09)
    c.ball((0, 0, .3), (.5, .34, .24))
    for s in (-1, 1):
        c.limb((s * .25, 0, .2), (s * .3, -.04, -.5), .27, .19)
        c.limb((s * .3, -.04, -.5), (s * .32, .03, -1.25), .18, .14)
    c.box((0, 0, .56), (2, 2, .12), sub=True)
    c.box((0, 0, -1.36), (2, 2, .14), sub=True)
    c.mesh(cloth or mat('#2b2c33', .6, .55, bump=[('cells', 26, .7)]))
    if not armor:
        return
    for s in (-1, 1):
        d = Clay((-.9, -.6, -1.4), (.9, .6, .6), 105, .05)
        d.limb((s * .27, -.05, .12), (s * .31, -.08, -.36), .28, .2)
        d.limb((s * .31, -.06, -.62), (s * .33, 0, -1.2), .2, .165)
        d.box((0, .62, 0), (2, .55, 2), sub=True)
        d.box((0, 0, -.49), (2, 2, .045), sub=True, k=.03)
        d.mesh(M['m'], 45)
        ball(.17, M['t'], loc=(s * .31, -.17, -.5), scale=(1, .8, 1.05))
        if i in (6, 9):
            cone(.08, 0, .3, M['t'], 6, loc=(s * .31, -.28, -.5), rot=(HALF, 0, 0))
        if i >= 3:
            gem(.055, .05, M['g'], loc=(s * .31, -.32, -.5)) if i not in (6, 9) else None
        for z, rr in ((.02, .3), (-.68, .215), (-1.14, .19)):
            r = ring(rr * .98, .022, M['t'], 40, 8, rot=(HALF, 0, 0), loc=(s * (.28 if z > -.5 else .32), -.05 if z > -.5 else -.02, z))
        if i in (2, 4, 5, 7, 8):
            tube([(s * .33, -.28, -.66), (s * .335, -.2, -1.16)], .03, M['t'], 8)
    ring(.47, .06, M['l'], 60, 10, rot=(HALF, 0, 0), flat=1.6, loc=(0, 0, .37)).scale = (1.03, 1, .72)
    box((.2, .08, .17), M['t'], .03, loc=(0, -.36, .37))


def platelegs(tn, style=None):
    M = tier(tn)
    i = style if style is not None else METALS.index(tn)
    leg_pair(M, i)
    for s in (-1, 1):
        plate([(-.17, 0), (.17, 0), (.2, -.32), (0, -.44), (-.2, -.32)], .05, M['m'], .02, 1, loc=(s * .37, -.29, .32), rot=(-.12, 0, s * .5))


def boot(M, s, i, soft=False):
    c = Clay((-.5, -1.0, -.7), (.5, .6, .9), 90, .07)
    c.limb((0, .1, .75), (0, .1, -.25), .235, .175)
    c.limb((0, .05, -.4), (0, -.55, -.5), .19, .15)
    c.ball((0, -.52, -.5), (.18, .3, .13))
    c.ball((0, .14, -.45), (.17, .2, .19))
    if not soft and i in (6, 8, 9):
        c.limb((0, -.7, -.5), (0, -1.0, -.42), .11, .02)
    c.box((0, 0, -.72), (2, 2, .12), sub=True)
    c.ball((0, .1, .95), (.19, .19, .3), sub=True, k=.02)
    m = c.mesh(M['m'], 50)
    obs = [m]
    obs.append(box((.36, 1.05, .07), M['l'], .03, loc=(0, -.26, -.6)))
    r = ring(.235, .03, M['t'], 40, 8, rot=(HALF, 0, 0), loc=(0, .1, .74))
    obs.append(r)
    if not soft:
        obs.append(plate([(-.13, .42), (0, .56), (.13, .42), (.1, -.1), (0, -.22), (-.1, -.1)], .05, M['t'], .015, 1, loc=(0, -.15, .3), rot=(.06, 0, 0)))
        for q in range(3):
            obs.append(tube(spline([(-.18, -.2 - q * .14, -.42), (0, -.22 - q * .14, -.3 - q * .035), (.18, -.2 - q * .14, -.42)], 12), .022, M['t'], 8))
        if i in (3, 8):
            for q in range(3):
                obs.append(tube(spline([(s * .2, .15, .45), (s * .36, .32, .55 + q * .05), (s * .4, .5, .85 - q * .16)], 12), lambda t: .05 * math.sin(math.pi * (.25 + .75 * t)) + .003, M['t'], 8, flat=.5))
    else:
        for z in (.35, .02):
            obs.append(ring(.215, .03, M['l'], 40, 8, rot=(HALF, 0, 0), loc=(0, .1, z)))
            obs.append(box((.1, .05, .08), M['t'], .015, loc=(s * .1, -.12, z)))
    return obs


def boots(M, i, soft=False):
    a = boot(M, -1, i, soft)
    ga = group(a, loc=(-.32, .15, 0), rot=(0, 0, -.62))
    b = boot(M, 1, i, soft)
    group(b, loc=(.36, -.1, -.05), rot=(0, 0, -.38))


def glove(M, s, i, soft=False):
    c = Clay((-.7, -.5, -1.1), (.7, .5, 1.0), 95, .05)
    c.limb((0, 0, .8), (0, 0, .1), .27 if not soft else .22, .17)
    c.box((0, 0, -.16), (.2, .1, .22), .09, k=.08)
    for q in range(4):
        x = -.165 + q * .11
        L = [.3, .36, .34, .26][q]
        c.limb((x, 0, -.3), (x * 1.15, -.06, -.36 - L * .6), .062, .058, k=.02)
        c.limb((x * 1.15, -.06, -.36 - L * .6), (x * 1.18, -.16, -.36 - L * 1.1), .058, .045 if i not in (6, 9) else .012, k=.02)
    c.limb((s * .18, 0, -.1), (s * .34, -.1, -.3), .07, .06, k=.04)
    c.limb((s * .34, -.1, -.3), (s * .36, -.16, -.5), .06, .045, k=.02)
    c.ball((0, 0, .95), (.2, .2, .28), sub=True, k=.02)
    obs = [c.mesh(M['m'], 60)]
    if not soft:
        o = [(-.27, .5), (0, .66), (.27, .5), (.2, -.2), (0, -.32), (-.2, -.2)]
        obs.append(plate(o, .06, M['m'], .02, 1, dome=.05, loc=(0, -.24, .32)))
        obs.append(tube(spline([(-.27, -.25, .82), (0, -.31, .98), (.27, -.25, .82)], 16), .028, M['t'], 8))
        for q in range(3):
            obs.append(tube(spline([(-.19, -.1, .0 - q * .11), (0, -.155, .035 - q * .11), (.19, -.1, .0 - q * .11)], 12), .032, M['m'], 8))
        for q in range(4):
            obs.append(ball(.052, M['t'], 14, 8, loc=(-.165 + q * .11, -.08, -.32)))
        if i >= 3:
            obs.append(gem(.08, .06, M['g'], loc=(0, -.32, .4)))
        if i in (6, 9):
            for q in range(3):
                obs.append(cone(.05, 0, .26, M['t'], 6, loc=(s * .24, -.05, .65 - q * .22), rot=(0, s * 1.1, 0)))
    else:
        for z in (.62, .36, .1):
            obs.append(ring(.235 - (.62 - z) * .08, .026, M['l'], 32, 8, rot=(HALF, 0, 0), loc=(0, 0, z)))
            obs.append(box((.09, .05, .07), M['t'], .012, loc=(0, -.235 + (.62 - z) * .07, z)))
    return obs


def gauntlets(M, i, soft=False):
    group(glove(M, 1, i, soft), loc=(-.42, .1, .1), rot=(0, .32, -.15))
    group(glove(M, -1, i, soft), loc=(.4, -.12, -.08), rot=(0, -.3, .2))


SHIELDS = {
    'round': [(math.cos(a) * .95, math.sin(a) * .95) for a in np.linspace(0, TAU, 40, endpoint=False)],
    'heater': spline([(-.8, .85), (0, .98), (.8, .85), (.8, .1), (.5, -.6), (0, -1.05), (-.5, -.6), (-.8, .1)], 90, True),
    'kite': [(-.72, .72), (0, 1.0), (.72, .72), (.78, .25), (.5, -.45), (0, -1.3), (-.5, -.45), (-.78, .25)],
    'tower': [(-.7, 1.0), (-.35, 1.12), (.35, 1.12), (.7, 1.0), (.76, 0), (.7, -.95), (0, -1.2), (-.7, -.95), (-.76, 0)],
    'spiked': [(-.5, .8), (-.95, 1.1), (-.82, .55), (-1.1, .2), (-.74, -.1), (-.7, -.6), (0, -1.3), (.7, -.6), (.74, -.1), (1.1, .2), (.82, .55), (.95, 1.1), (.5, .8), (0, 1.2)],
    'wing': [(0, 1.05), (.3, .8), (1.0, 1.05), (.86, .55), (1.02, .3), (.76, 0), (.8, -.3), (.42, -.62), (0, -1.25), (-.42, -.62), (-.8, -.3), (-.76, 0), (-1.02, .3), (-.86, .55), (-1.0, 1.05), (-.3, .8)],
    'hex': [(0, 1.1), (.85, .6), (.85, -.5), (0, -1.1), (-.85, -.5), (-.85, .6)]}


def shield(tn, style=None):
    M = tier(tn)
    i = style if style is not None else METALS.index(tn)
    sh = ['round', 'heater', 'kite', 'heater', 'tower', 'hex', 'spiked', 'round', 'wing', 'spiked'][i]
    o = SHIELDS[sh]
    face = M['m']
    if i == 0:
        face = mat('#7a4d2a', 0, .6, '#5a351c', 4, stretch=(1, 1, .15), wear='#c89058', bump=[('grain', 2.4, .5)])
    plate(o, .1, M['t'], .035, 2, loc=(0, .05, 0))
    plate([(x * .87, z * .87) for x, z in o], .12, face, .02, 1, dome=.16)
    dome = lambda x, z: -.06 - .16 * max(0, 1 - (x / .8) ** 2 - (z / 1.0) ** 2)
    if i in (0, 7):
        lathe([(0, .16), (.14, .13), (.24, .04), (.27, 0)], M['t'], 40, 'Y', loc=(0, -.2, 0), rot=(0, 0, 0)).rotation_euler = (math.pi, 0, 0)
        for a in range(8):
            q = TAU * a / 8
            ball(.045, M['t'], 14, 8, loc=(.8 * math.cos(q), -.08, .8 * math.sin(q)))
        if i == 7:
            for a in range(8):
                q = TAU * (a + .5) / 8
                tube([(.3 * math.cos(q), dome(.3, 0), .3 * math.sin(q)), (.74 * math.cos(q), -.08, .74 * math.sin(q))], lambda t: .045 * (1 - .8 * t), M['t'], 6)
    elif i in (1, 2, 4):
        tube(spline([(0, dome(0, z) - .01, z) for z in np.linspace(.86, -.95, 9)], 24), .05, M['t'], 10, flat=.7)
        tube(spline([(x, dome(x, .25) - .01, .25) for x in np.linspace(-.68, .68, 9)], 24), .05, M['t'], 10, flat=.7)
        ball(.17, M['t'], loc=(0, dome(0, .25) - .02, .25), scale=(1, .6, 1))
        for x, z in ((-.5, .62), (.5, .62), (-.45, -.25), (.45, -.25)):
            ball(.045, M['t'], 14, 8, loc=(x, dome(x, z) - .01, z))
    elif i in (3, 5, 8):
        s = [(0, .6), (.1, .18), (.45, .16), (.16, -.06), (.26, -.5), (0, -.2), (-.26, -.5), (-.16, -.06), (-.45, .16), (-.1, .18)] if i != 8 else [(0, .75), (.09, .15), (.5, .06), (.09, -.04), (0, -.8), (-.09, -.04), (-.5, .06), (-.09, .15)]
        plate(s, .07, M['t'], .025, 1, loc=(0, -.24, .08))
    else:
        for s in (-1, 1):
            for q in range(3):
                tube(spline([(s * .08, -.22, .1 - q * .14), (s * .4, -.18, .34 - q * .26), (s * .68, -.08, .62 - q * .42)], 14), lambda t: .06 * (1 - .85 * t), M['t'], 8)
        for q in range(3):
            cone(.06, 0, .24, M['t'], 6, loc=(0, -.2, .62 - q * .75), rot=(HALF, 0, 0))
    if i >= 2:
        gem(.13, .1, M['g'], loc=(0, -.26 if i not in (4, 2) else -.3, .1 if i not in (1, 2, 4) else .25))


# ------------------------------------------------------------------ hide and cloth
HIDES = {'leather': ('#7a4c2c', '#c08a56', 'iron'), 'boarhide': ('#5a3a28', '#a87a54', 'bronze'), 'wolfhide': ('#5f636c', '#b8bec8', 'steel'), 'direhide': ('#3a2c24', '#94704c', 'adamantite'),
         'wyrmhide': ('#2f5c4a', '#8fd0a8', 'mithril'), 'dragonhide': ('#6e1a18', '#f08a60', 'dragon'), 'voidhide': ('#231a30', '#9a70d8', 'abyssal')}
ROBES = {'apprentice': ('#3f5a8c', '#c8b078', 'bronze'), 'acolyte': ('#5a3a70', '#d8c890', 'steel'), 'mystic': ('#1f6a70', '#d8e0e8', 'mithril'),
         'runeweave': ('#23365c', '#50d8ff', 'runic'), 'starweave': ('#e0dcec', '#f0cc70', 'celestial'), 'voidweave': ('#1c1226', '#b050ff', 'abyssal')}


def hide_mats(h):
    base, wear, tn = HIDES[h]
    k = list(HIDES).index(h)
    b = [('noise', 14, .4)] if k < 4 else [('scales', 9, .7)]
    T = tier(tn)
    return dict(m=mat(base, 0, .5, wear=wear, wear_amt=.8, bump=b, coat=.12, **({'cracks': (3, '#a030ff', 5, .05)} if h == 'voidhide' else {})), l=mat('#2c1c14', 0, .6, wear='#7a5438', bump=[('noise', 22, .3)]), t=T['t'], g=T['g'], glow=T['glow']), k


def fur(pts, base, r=.12, n=60, seed=0):
    m = mat(base, 0, .85, bump=[('grain', 16, 1.0, (1, 1, 1))], sheen=.6)
    rnd = random.Random(seed)
    P = spline(pts, n)
    for p in P:
        for _ in range(2):
            q = [p[j] + rnd.uniform(-.05, .05) for j in range(3)]
            d = [rnd.uniform(-1, 1), rnd.uniform(-1, .3), rnd.uniform(-1.0, .5)]
            l = math.sqrt(sum(x * x for x in d)) + 1e-6
            tube([q, [q[j] + d[j] / l * r * rnd.uniform(.8, 1.7) for j in range(3)]], lambda t: r * .5 * (1 - .9 * t), m, 6)


def hood(H, k, robe=False):
    """A cowl with a dark opening."""
    c = Clay((-1.05, -1.1, -1.2), (1.05, 1.1, 1.3), 110, .1)
    c.ball((0, .05, .3), (.7, .78, .8))
    c.limb((0, .1, .0), (0, .05, -.55), .66, .74)
    c.limb((0, .55, .7), (0, .85, .55), .3, .1, k=.2)
    c.ball((0, 0, -.8), (.98, .72, .34), k=.16)
    c.ball((0, -.55, .12), (.47, .75, .6), sub=True, k=.07)
    c.limb((0, -.5, 0), (0, -.55, -.62), .36, .16, sub=True, k=.06)
    c.box((0, 0, -1.2), (2, 2, .22), sub=True)
    c.rough(.012, 5, k)
    c.mesh(H['m'], 180)
    d = Clay((-1, -1, -1), (1, 1, 1), 40)
    d.ball((0, .12, .1), (.55, .6, .66))
    d.mesh(mat('#050407', 0, .95, dirt=0))
    p = [(-.12, -.8, -.66), (-.38, -.76, -.2), (-.47, -.68, .22), (-.3, -.6, .66), (0, -.58, .84), (.3, -.6, .66), (.47, -.68, .22), (.38, -.76, -.2), (.12, -.8, -.66)]
    tube(spline(p, 60), .042, H['t'] if robe or k > 2 else H['l'], 10)
    if k >= 2 and not robe:
        fur([(-.85, -.2, -.72), (-.45, -.64, -.78), (0, -.74, -.8), (.45, -.64, -.78), (.85, -.2, -.72)], ['#8a8f98', '#4a382c', '#3f7a60', '#8c2a20', '#3a2850'][k - 2], .13, 46, k)
    ball(.09, H['t'], loc=(0, -.74, -.74), scale=(1, .6, 1))
    if k >= 2:
        gem(.06, .05, H['g'], loc=(0, -.8, -.74))
    if k >= 4 or (robe and k >= 3):
        for s in (-1, 1):
            ball(.05, mat('#fff', 0, .5, emit=H['glow'], emit_s=9, dirt=0), loc=(s * .17, -.44, .16), scale=(1.5, .6, .55))


def tunic(H, k):
    c = Clay((-1.15, -.75, -1.25), (1.15, .75, 1.1), 110, .1)
    c.ball((0, 0, .32), (.66, .4, .46))
    c.limb((0, 0, .1), (0, 0, -.62), .46, .44)
    c.limb((0, 0, -.6), (0, 0, -1.1), .47, .56)
    for s in (-1, 1):
        c.limb((s * .58, 0, .5), (s * .95, -.02, -.12), .24, .2)
    c.limb((0, 0, .72), (0, 0, 1.2), .24, .26, sub=True, k=.05)
    c.box((0, 0, -1.2), (2, 2, .2), sub=True)
    c.rough(.01, 4, k)
    c.mesh(H['m'], 180)
    d = Clay((-.6, -.6, .2), (.6, .6, 1.2), 40)
    d.ball((0, .02, .62), (.27, .27, .2))
    d.mesh(mat('#0a080c', 0, .9, dirt=0))
    for q in range(5):
        for s in (-1, 1):
            tube([(s * .1, -.43 - .02 * (q < 3), .5 - q * .14), (-s * .1, -.43 - .02 * (q < 3), .4 - q * .14)], .018, mat('#d8c098', 0, .7), 6)
    ring(.47, .065, H['l'], 60, 10, rot=(HALF, 0, 0), flat=1.6, loc=(0, 0, -.52)).scale = (1, 1, .9)
    box((.22, .08, .18), H['t'], .03, loc=(0, -.46, -.52))
    tube(spline([(-.55, -.2, .64), (-.2, -.46, .3), (.2, -.48, -.12), (.44, -.3, -.46)], 30), .05, H['l'], 10, flat=.5)
    for s in (-1, 1):
        for q in range(2 + (k > 3)):
            o = lathe([(0.001, .2), (.2, .15), (.3, 0), (.28, 0)], H['m'], 32)
            o.location, o.rotation_euler = (s * (.72 + q * .06), 0, .56 - q * .13), (0, s * .55, 0)
            r = ring(.295, .018, H['t'] if k > 1 else H['l'], 36, 8, rot=(HALF, 0, 0))
            group([r], loc=(s * (.72 + q * .06), 0, .56 - q * .13), rot=(0, s * .55, 0))
    if k >= 2 and k != 5:
        fur([(-.6, -.1, .72), (-.3, -.34, .7), (0, -.4, .66), (.3, -.34, .7), (.6, -.1, .72)], ['#8a8f98', '#4a382c', '#3f7a60', '#8c2a20', '#3a2850'][min(k - 2, 4)], .12, 40, k)
    if k >= 5:
        for s in (-1, 1):
            for q in range(3):
                cone(.045, 0, .24, H['t'], 6, loc=(s * (.62 + q * .13), 0, .78 - q * .07), rot=(0, s * (.2 + q * .2), 0))
        gem(.09, .07, H['g'], loc=(0, -.5, .12))


def chaps(H, k):
    leg_pair(H, k, False, H['m'])
    ring(.47, .06, H['l'], 60, 10, rot=(HALF, 0, 0), flat=1.6, loc=(0, 0, .37)).scale = (1.03, 1, .72)
    box((.2, .08, .17), H['t'], .03, loc=(0, -.36, .37))
    for s in (-1, 1):
        for z, rr, x in ((-.1, .275, .27), (-.62, .19, .3), (-.95, .165, .315)):
            ring(rr, .026, H['l'], 36, 8, rot=(HALF, 0, 0), loc=(s * x, -.02, z))
            box((.08, .05, .07), H['t'], .012, loc=(s * x, -.02 - rr, z))
        if k >= 2:
            c = Clay((-.7, -.5, -.8), (.7, .4, -.2), 50)
            c.ball((s * .3, -.12, -.48), (.17, .14, .2))
            c.mesh(H['m'])


def robe_mats(r):
    base, trim, tn = ROBES[r]
    k = list(ROBES).index(r)
    T = tier(tn)
    kw = {}
    if r == 'runeweave':
        kw = dict(runes=('#40d8ff', 1.6, 7))
    if r == 'voidweave':
        kw = dict(cracks=(2.4, '#a030ff', 4, .05))
    if r == 'starweave':
        kw = dict(runes=('#ffe9a0', .8, 9))
    return dict(m=mat(base, 0, .75, bump=[('weave', 40, .15), ('noise', 3, .35, (3, 3, .5))], sheen=.4, dirt=.7, **kw), t=T['t'] if k < 3 else mat(trim, 1, .28, wear='#ffffff'), l=mat(trim, .3, .5, bump=[('weave', 30, .2)]), g=T['g'], glow=T['glow']), k


def robe_top(R, k):
    c = Clay((-1.4, -.8, -1.3), (1.4, .8, 1.1), 120, .1)
    c.ball((0, 0, .34), (.62, .38, .44))
    c.limb((0, 0, .1), (0, 0, -.55), .42, .42)
    c.limb((0, 0, -.55), (0, 0, -1.15), .44, .62)
    for s in (-1, 1):
        c.limb((s * .5, 0, .52), (s * .86, -.05, -.05), .2, .21)
        c.limb((s * .86, -.05, -.05), (s * 1.0, -.12, -.6), .21, .33)
        c.limb((s * 1.01, -.14, -.56), (s * 1.06, -.16, -.95), .24, .33, sub=True, k=.03)
    c.limb((0, 0, .7), (0, 0, 1.2), .22, .26, sub=True, k=.05)
    c.box((0, 0, -1.25), (2, 2, .16), sub=True)
    c.d = c.d + .016 * np.sin(np.arctan2(c.Y, c.X) * 13 + k) * np.clip(-c.Z - .3, 0, 1) * 1.6
    c.mesh(R['m'], 180)
    d = Clay((-.6, -.6, .2), (.6, .6, 1.2), 40)
    d.ball((0, .02, .64), (.25, .25, .18))
    d.mesh(mat('#0a080c', 0, .9, dirt=0))
    # stole, collar, sash
    for s in (-1, 1):
        tube(spline([(s * .26, -.12, .78), (s * .2, -.4, .45), (s * .12, -.45, .0), (s * .12, -.45, -.5), (s * .16, -.6, -1.08)], 30), .055, R['l'], 8, flat=.35)
    lathe([(.26, 0), (.3, .02), (.38, .26 + .03 * k), (.35, .27 + .03 * k), (.26, .06)], R['l'], 48, loc=(0, .03, .66), rot=(-.12, 0, 0))
    ring(.43, .075, R['l'], 60, 10, rot=(HALF, 0, 0), flat=1.8, loc=(0, 0, -.42)).scale = (1, 1, .97)
    ball(.1, R['t'], loc=(0, -.44, -.42), scale=(1, .6, 1))
    gem(.065, .05, R['g'], loc=(0, -.5, -.42))
    if k >= 2:
        for s in (-1, 1):
            for q in range(2 + (k > 3)):
                tube(spline([(s * .35, -.05, .74), (s * (.62 + q * .1), 0, .82 + q * .05), (s * (.92 + q * .06), .05, .7 + q * .16 + .03 * k)], 16), lambda t: .075 * math.sin(math.pi * (.2 + .8 * t)) + .004, R['t'], 8, flat=.45)
    if k >= 3:
        ring(.13, .02, R['t'], 32, 8, loc=(0, -.43, .2))
        gem(.085, .06, R['g'], loc=(0, -.44, .2))


def robe_bottom(R, k):
    c = Clay((-1.05, -1.0, -1.35), (1.05, 1.0, .75), 115, .08)
    c.limb((0, 0, .5), (0, 0, -1.2), .4, .86)
    c.box((0, 0, .68), (2, 2, .16), sub=True)
    c.box((0, 0, -1.3), (2, 2, .16), sub=True)
    a = np.arctan2(c.Y, c.X)
    c.d = c.d + .045 * np.sin(a * 11 + k * 1.3 + .6 * np.sin(c.Z * 3)) * np.clip((.55 - c.Z) * .7, 0, 1.1)
    c.ball((0, 0, -1.3), (.75, .7, .4), sub=True, k=.03)
    c.mesh(R['m'], 180)
    ring(.4, .08, R['l'], 60, 10, rot=(HALF, 0, 0), flat=1.7, loc=(0, 0, .46))
    ball(.1, R['t'], loc=(0, -.44, .46), scale=(1, .6, 1))
    gem(.065, .05, R['g'], loc=(0, -.5, .46))
    o = [(-.13, .4), (.13, .4), (.19, -.95), (0, -1.1), (-.19, -.95)]
    plate(o, .03, R['l'], .01, 1, loc=(0, -.62, 0), rot=(-.28, 0, 0))
    for q in range(2 + (k > 2)):
        gem(.055 + .01 * k * .5, .04, R['g'], sides=4, loc=(0, -.62 - .1 - q * .1, .05 - q * .36))


def wizard_hat(R, k):
    lathe([(0, .02), (.95, -.06), (1.05, 0), (.95, .02), (.5, .1), (.5, .12)], R['m'], 60, loc=(0, 0, -.45), rot=(.14, .06, 0))
    p = spline([(0, 0, -.45), (0, .02, .1), (.1, .06, .65), (.32, .1, 1.0), (.62, .06, .98)], 36)
    tube(p, lambda t: .5 * (1 - t) ** .85 + .03, R['m'], 28)
    ring(.49, .065, R['l'], 60, 10, rot=(HALF, 0, 0), flat=1.4, loc=(0, 0, -.3))
    box((.2, .07, .2), R['t'], .03, loc=(0, -.5, -.3))
    gem(.07, .06, R['g'], loc=(0, -.56, -.3))
    ball(.06, R['t'], loc=(.64, .05, .95))


def cape(base, trim, emblem=None, glow=None, k=0):
    m = mat(base, 0, .75, bump=[('weave', 40, .15), ('noise', 3, .3, (3, 3, .4))], sheen=.5, dirt=.8)
    t = mat(trim, 1, .28, wear='#fff4d0')
    c = Clay((-1.05, -.5, -1.4), (1.05, .5, 1.1), 115, .06)
    c.box((0, 0, -.1), (.62, .035, 1.05), .03)
    w = np.interp(c.Z, [-1.4, .9], [1.45, .92])
    c2 = Clay((-1.05, -.5, -1.4), (1.05, .5, 1.1), 115, .06)
    X = c2.X / w
    fold = .085 * np.sin(X * 15 + k) * np.clip((.9 - c2.Z) * .55, 0, 1)
    q = [np.abs(X) - .62, np.abs(c2.Y - fold) - .035, np.abs(c2.Z + .12) - 1.03]
    c2.d = (np.maximum(np.maximum(q[0], q[1]), q[2]) * .7).astype('f')
    c2.mesh(m, 180)
    tube(spline([(-.6, -.05, .9), (-.3, -.12, .8), (0, -.14, .76), (.3, -.12, .8), (.6, -.05, .9)], 30), .07, t, 10)
    for s in (-1, 1):
        ball(.11, t, loc=(s * .6, -.06, .9))
    if emblem:
        plate(emblem, .03, mat(trim, 1, .3, emit=glow, emit_s=2.5) if glow else t, .01, 1, loc=(0, -.16, -.12))


# ------------------------------------------------------------------ jewellery
GEMS = {'sapphire': ('#2050e0', '#2050ff'), 'emerald': ('#109a4a', '#10e060'), 'ruby': ('#d01024', '#ff1020'), 'diamond': ('#eaf6ff', '#c8e4ff'),
        'dragonstone': ('#a020c8', '#d040ff'), 'voidstone': ('#2a0a4a', '#8a20ff')}


def gem_mat(g, e=.6):
    c, em = GEMS[g]
    return mat(c, .45, .06, trans=.25, ior=1.9, coat=1, emit=em, emit_s=e * .22, dirt=0)


def ringitem(metal, gm=None, k=0):
    M = metal
    r = .62
    tube([(r * math.cos(a), 0, r * math.sin(a) - .25) for a in np.linspace(0, TAU, 72, endpoint=False)], lambda t: .1 + .05 * max(0, math.sin(t * TAU)) ** 2, M, 16, flat=1.35, closed=True)
    if gm:
        z = .47
        lathe([(.12, -.12), (.24, 0), (.3, .12), (.25, .12), (.12, 0)], M, 40 if k % 2 == 0 else 6, 'Z', loc=(0, 0, z))
        g = gem(.27, .22, gm, 8 if k % 2 == 0 else 6)
        g.rotation_euler, g.location = (-HALF, 0, 0), (0, 0, z + .16)
        for a in range(4):
            q = TAU * a / 4 + .78
            tube([(.24 * math.cos(q), .24 * math.sin(q), z), (.25 * math.cos(q), .25 * math.sin(q), z + .22)], .032, M, 8)
        if k >= 2:
            for s in (-1, 1):
                tube(spline([(s * .2, 0, z + .02), (s * .42, 0, z + .06), (s * .5, 0, z - .14)], 14), lambda t: .055 * (1 - .8 * t), M, 8)
                s1 = gem(.07, .06, gm, 6)
                s1.location, s1.rotation_euler = (s * .36, -.13, z - .06), (-.5, 0, 0)
    return None


def amulet(metal, gm=None, k=0, shape=None):
    M = metal
    P = spline([(-.12, 0, -.2), (-.55, 0, .35), (-.6, 0, .95), (0, .1, 1.3), (.6, 0, .95), (.55, 0, .35), (.12, 0, -.2)], 60)
    for q in range(0, len(P) - 1):
        ring(.052, .015, M, 14, 6, loc=tuple(P[q]), rot=(HALF * (q % 2), q * .3, 0), scale=(1, 1, 1.2))
    z = -.55
    if k % 4 == 0:
        ring(.34, .055, M, 60, 10, loc=(0, 0, z))
        lathe([(0, -.03), (.33, -.025), (.33, .025), (0, .03)], M, 40, 'Y', loc=(0, .02, z))
    elif k % 4 == 1:
        plate(spline([(0, .42), (.3, .1), (.24, -.25), (0, -.48), (-.24, -.25), (-.3, .1)], 50, True), .08, M, .025, loc=(0, 0, z))
    elif k % 4 == 2:
        plate([(0, .5), (.12, .16), (.46, .14), (.2, -.08), (.28, -.46), (0, -.24), (-.28, -.46), (-.2, -.08), (-.46, .14), (-.12, .16)], .09, M, .025, 1, loc=(0, 0, z))
    else:
        plate(spline([(-.42, .3), (-.2, .1), (0, .02), (.2, .1), (.42, .3), (.4, -.12), (.18, -.4), (0, -.52), (-.18, -.4), (-.4, -.12)], 70, True), .09, M, .025, loc=(0, 0, z))
    if gm:
        gem(.2 if k % 4 != 2 else .16, .14, gm, 8 if k % 2 == 0 else 6, loc=(0, -.05, z - (.04 if k % 4 == 1 else 0)))
        gem(.06, .05, gm, 6, loc=(0, -.05, z - .56), scale=(.8, 1, 1.4))
    ring(.07, .022, M, 24, 8, loc=(0, 0, -.12))


# ------------------------------------------------------------------ one-of-a-kind pieces
def crown(tn, spikes=8, tall=.7, halo=False):
    M = tier(tn)
    lathe([(.68, -.2), (.74, -.16), (.72, .12), (.76, .16), (.7, .2), (.66, .12), (.66, -.16)], M['m'], 60, loc=(0, 0, -.3), smooth=40)
    for q in range(spikes):
        a = TAU * q / spikes - HALF
        h = tall * (1.25 if q % 2 == 0 else .75)
        o = [(-.15, 0), (.15, 0), (.1, h * .45), (.16, h * .6), (0, h), (-.16, h * .6), (-.1, h * .45)]
        plate(o, .06, M['m'], .02, 1, loc=(.72 * math.cos(a), .72 * math.sin(a), -.16), rot=(.12 * math.sin(a), .12 * -math.cos(a), a + HALF))
        gem(.08 if q % 2 == 0 else .05, .06, M['g'], 8, loc=(.78 * math.cos(a), .78 * math.sin(a), -.3), rot=(0, 0, a + HALF))
    ring(.76, .035, M['t'], 60, 8, loc=(0, 0, -.12), rot=(HALF, 0, 0))
    ring(.76, .035, M['t'], 60, 8, loc=(0, 0, -.48), rot=(HALF, 0, 0))
    if halo:
        ring(.95, .035, mat('#fff', 0, .3, emit=M['glow'], emit_s=4, dirt=0), 80, 8, loc=(0, .3, .5))


def lantern_item():
    from .goods import charm
    charm('#d8f0a0', '#c8ff70', 'lantern')


def compass():
    M = tier('tide')
    lathe([(0, -.1), (.7, -.1), (.78, -.04), (.78, .08), (.66, .1), (.62, .02), (0, .02)], M['t'], 60, 'Y', rot=(math.pi, 0, 0))
    lathe([(0, 0), (.62, 0)], mat('#0f2a30', .2, .3, emit='#20c0b0', emit_s=.3), 50, 'Y', loc=(0, -.03, 0))
    plate([(0, .52), (.1, 0), (0, -.52), (-.1, 0)], .04, M['m'], .012, 1, loc=(0, -.09, 0), rot=(0, .5, 0))
    for q in range(8):
        a = TAU * q / 8
        tube([(.5 * math.cos(a), -.06, .5 * math.sin(a)), (.58 * math.cos(a), -.06, .58 * math.sin(a))], .022, mat('#fff', 0, .4, emit='#60ffe0', emit_s=2), 6)
    ball(.07, M['g'], loc=(0, -.12, 0))
    ring(.13, .035, M['t'], 24, 8, loc=(0, 0, .9))
    P = spline([(0, 0, 1.0), (.5, .1, 1.35), (1.0, .1, 1.0), (1.05, 0, .3)], 30)
    for q in range(len(P) - 1):
        ring(.055, .015, M['t'], 14, 6, loc=tuple(P[q]), rot=(HALF * (q % 2), q * .3, 0))


def worldender():
    M = tier('abyssal')
    L = 2.7
    blade(edge_rows(L, .42, 'barbed', tip=.24, n=90), M['m'], .09, .5)
    box((.4, .16, .26), M['t'], .04, loc=(0, 0, .14))
    guard(M, 'claw', .66)
    guard(M, 'wing', .5)
    grip(M, .95, .066, pommel='claw', pr=.15)
    ball(.15, mat('#fff', 0, .2, emit='#a040ff', emit_s=3), loc=(0, -.08, .14))
    glow_strip(M, L * .62, .34, .036, -.09)


STAVES = {'apprentice_staff': ('bronze', 'pine', 0), 'gale_staff': ('steel', 'oak', 1), 'tide_staff': ('mithril', 'willow', 4), 'stone_staff': ('bronze', 'oak', 0), 'ember_staff': ('dragon', 'maple', 2),
          'mystic_staff': ('mithril', 'yew', 3), 'runeweave_staff': ('runic', 'magic', 3), 'starweave_staff': ('celestial', 'world', 5), 'voidweave_staff': ('abyssal', 'corrupted', 2)}


def uniques():
    """id: (model, pose). Poses: d diagonal, h helm, b body, p plain, s shield."""
    T = tier
    return {
        'ratcatchers_fang': (lambda: dagger('bone'), 'd'), 'broodfang': (lambda: dagger('thorn'), 'd'), 'empress_edge': (lambda: sword('star', kind='taper'), 'd'),
        'silkstep_boots': (lambda: boots(dict(hide_mats('wolfhide')[0], m=mat('#d8d4e4', 0, .5, bump=[('weave', 24, .4)], sheen=.6)), 8, True), 't'),
        'howling_cowl': (lambda: hood(hide_mats('wolfhide')[0], 2), 'h'),
        'scrapkings_cleaver': (lambda: battleaxe('scrap'), 'd'), 'crown_of_scrap': (lambda: crown('scrap', 7, .6), 'c'),
        'tidecaller': (lambda: scimitar('tide'), 'd'), 'drowned_compass': (compass, 'p'),
        'gravewarden': (lambda: shield('bone', 6), 's'), 'barrow_staff': (lambda: staff(T('bone'), 'corrupted', 2), 'd'), 'lichs_signet': (lambda: ringitem(T('bone')['t'], mat('#50ff70', 0, .05, trans=.5, coat=1, emit='#30ff50', emit_s=1.2), 3), 'r'),
        'hangmans_axe': (lambda: battleaxe('blood'), 'd'), 'highwaymans_bow': (lambda: bow('x', False, T('blood'), 5), 'w'), 'gallowglass': (lambda: greatsword('blood'), 'd'),
        'cragmaw_maul': (lambda: warhammer('bone'), 'd'), 'mountainheart': (lambda: amulet(T('scrap')['m'], mat('#e8a860', 0, .3, '#8a5a30', 3, coat=1, cracks=(4, '#ffc060', 6, .1), emit='#ff9030', emit_s=.7), 1), 'p'),
        'sun_eater': (lambda: scimitar('sun'), 'd'), 'scarab_amulet': (lambda: amulet(T('sun')['m'], mat('#1a8a9a', .2, .1, coat=1, emit='#20c0d0', emit_s=.5), 3), 'p'), 'crown_of_sand': (lambda: helm('sun', 7), 'h'),
        'winterfang': (lambda: sword('frost'), 'd'), 'rimeguard': (lambda: shield('frost', 6), 's'), 'hoarfrost_blade': (lambda: greatsword('frost'), 'd'),
        'rotbloom_staff': (lambda: staff(T('thorn'), 'ancientwood', 4), 'd'), 'thornlash': (lambda: bow('x', False, T('thorn'), 4), 'w'), 'canopy_cloak': (lambda: cape('#3f6a34', '#a8c060', k=1), 'k'),
        'cinderbrand': (lambda: sword('ember'), 'd'), 'heart_of_ignarok': (lambda: amulet(T('ember')['t'], mat('#ff5010', 0, .1, coat=1, cracks=(4, '#ffd040', 6, .1), emit='#ff4000', emit_s=1.4), 0), 'p'), 'molten_gauntlets': (lambda: gauntlets(T('ember'), 6), 'g'), 'ember_plate': (lambda: platebody('ember', 6), 'b'),
        'crown_of_hours': (lambda: crown('star', 8, .8, True), 'c'), 'hollow_regalia': (lambda: robe_top(dict(robe_mats('starweave')[0], m=mat('#4a1a34', 0, .7, bump=[('weave', 40, .15)], sheen=.5, runes=('#ff9ac0', .8, 9))), 4), 'b'),
        'last_lantern': (lantern_item, 'p'), 'mycelial_wand': (lambda: staff(T('thorn'), 'willow', 0), 'd'),
        'starfall': (lambda: bow('x', True, T('star'), 8), 'w'), 'halo_of_the_ninth': (lambda: helm('star', 8), 'h'), 'aegis_of_dawn': (lambda: shield('sun', 8), 's'),
        'worldender': (worldender, 'd'), 'voidheart': (lambda: amulet(T('abyssal')['t'], mat('#3a0a60', 0, .05, coat=1, cracks=(4, '#c050ff', 6, .1), emit='#8020e0', emit_s=1.2), 2), 'p'), 'cloak_of_unmaking': (lambda: cape('#1c1028', '#a050ff', k=2), 'k'), 'riftwalker_boots': (lambda: boots(T('abyssal'), 6), 't'),
        'slayers_visage': (lambda: helm('blood', 9), 'h'), 'slayers_ring': (lambda: ringitem(T('blood')['t'], mat('#ff2040', 0, .05, trans=.5, coat=1, emit='#ff1030', emit_s=1), 2), 'r'),
        'ring_of_fortune': (lambda: ringitem(mat('#e8b840', 1, .2, wear='#fff4c0'), mat('#30e080', 0, .05, trans=.5, coat=1, emit='#20ff80', emit_s=.8), 0), 'r'), 'ring_of_the_wanderer': (lambda: ringitem(T('ancient')['m'], mat('#e8a030', 0, .05, trans=.4, coat=1, emit='#ffa020', emit_s=.8), 1), 'r'),
        'echo_blade': (lambda: sword('star'), 'd'), 'echo_mantle': (lambda: cape('#2c2f6a', '#c0d0ff', k=3), 'k'), 'wardens_plate': (lambda: platebody('frost', 5), 'b'), 'moonsilk_mantle': (lambda: cape('#c8cce8', '#e8d090', k=4), 'k'),
        'travellers_cloak': (lambda: cape('#6a5438', '#a08050', k=5), 'k')}
