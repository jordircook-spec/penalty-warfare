"""Creatures: sculpted with distance fields, then dressed with the same gear the player can wear."""
from .core import *
from . import gear as G
from . import goods as Q
from .gear import HALF, tier


def made(fn, *a, **k):
    """Runs a model function and returns only the new top-level objects."""
    before = set(bpy.context.scene.objects)
    fn(*a, **k)
    return [o for o in bpy.context.scene.objects if o not in before and o.parent is None and o.type in ('MESH', 'EMPTY')]


def put(fn, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, *a, **k):
    return group(made(fn, *a, **k), loc, rot, scale)


def glow(c, s=5):
    return mat(c, 0, .4, emit=c, emit_s=s * .62, dirt=0)


def skin(c, c2=None, rough=.5, bump=.35, sss=.12, sc=3, **kw):
    return mat(c, 0, rough, c2 or tuple(x * .5 for x in srgb(c)[:3]), sc, bump=[('noise', 9, bump), ('cells', 26, .12)], sss=sss, wear=tuple(min(1, x * 1.9 + .02) for x in srgb(c)[:3]), wear_amt=.45, **kw)


def hair(ob, c, length=.1, n=9000, seed=1, brush=(0, .06, -.05), c2=None, width=.017, lift=.5, short=None, thick=None):
    """Fur or down: a coat of tapered blades lying along `brush`."""
    me = ob.data
    nf = len(me.polygons)
    ar = np.empty(nf, 'f')
    me.polygons.foreach_get('area', ar)
    r = np.random.RandomState(seed)
    pick = r.choice(nf, n, p=ar / ar.sum())
    ce = np.empty(nf * 3, 'f')
    me.polygons.foreach_get('center', ce)
    no = np.empty(nf * 3, 'f')
    me.polygons.foreach_get('normal', no)
    P = ce.reshape(-1, 3)[pick]
    M = no.reshape(-1, 3)[pick]
    keep = P[:, 2] > .16
    P, M = P[keep], M[keep]
    n = len(P)
    b = np.array(brush, 'f')
    b = b / np.linalg.norm(b) + r.normal(0, .22, (n, 3))
    t = b - M * (b * M).sum(1, keepdims=True)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), .05)
    side = np.cross(t, M)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-3)
    L = length * r.uniform(.55, 1.25, (n, 1)) * np.clip((P[:, 2:3] - .1) / .35, .35, 1)
    if short:  # (centre, radius): a sleek muzzle
        q = np.linalg.norm(P - np.array(short[0], 'f'), axis=1, keepdims=True) / short[1]
        L *= np.clip(.2 + .8 * (q - .7), .2, 1)
    if thick:  # a ruff
        q = np.linalg.norm(P - np.array(thick[0], 'f'), axis=1, keepdims=True) / thick[1]
        L *= 1 + .9 * np.clip(1.2 - q, 0, 1)
    w = width * r.uniform(.7, 1.3, (n, 1)) * np.clip(L / length, .45, 1)
    p0 = P - M * .008
    p1 = P + t * L * .5 + M * L * .28 * lift
    p2 = P + t * L + M * L * .3 * lift
    V = np.concatenate([p0 - side * w, p0 + side * w, p1 - side * w * .7, p1 + side * w * .7, p2])
    F = [(i, i + n, i + 3 * n, i + 2 * n) for i in range(n)] + [(i + 2 * n, i + 3 * n, i + 4 * n) for i in range(n)]
    m = bpy.data.materials.new('fur')
    m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    nn = N(m.node_tree)
    base = srgb(c)[:3]
    c2 = srgb(c2)[:3] if isinstance(c2, str) else (c2 or tuple(x * .38 for x in base))
    g = nn.add('ShaderNodeNewGeometry')
    ps = nn.noise(2.2, 3)
    col = nn.mix(g.outputs['Random Per Island'], tuple(x * .72 for x in base), tuple(min(1, x * 1.35 + .01) for x in base))
    col = nn.mix(nn.ramp(ps, [(.42, '#000000'), (.62, '#ffffff')]), col, c2)
    nn.set(bs.inputs['Base Color'], col)
    bs.inputs['Roughness'].default_value = .6
    bs.inputs['Sheen Weight'].default_value = .35
    o = obj(V.tolist(), F, m, 180)
    o.matrix_world = ob.matrix_world.copy()
    if ob.parent:
        o.parent = ob.parent
    o['noframe'] = 1
    return ob


def eyes(x, y, z, r=.05, c='#ffd020', s=5, pupil=True, sy=.7):
    r *= .86
    for q in (-1, 1):
        ball(r, glow(c, s), 18, 10, loc=(q * x, y, z), scale=(1.15, sy, .85))
        if pupil:
            ball(r * .42, mat('#050304', 0, .1, dirt=0), 12, 8, loc=(q * x, y - r * sy * .85, z), scale=(.5, .5, 1.5))


def teeth(n, w, y, z, h=.07, r=.02, up=True, curve=.06, c='#efe4c4'):
    m = mat(c, 0, .3, '#b8a070', 6)
    for q in range(n):
        t = q / (n - 1) * 2 - 1
        cone(r, .002, h * (1.25 if q in (0, n - 1) else 1 if q % 2 else .7), m, 6, loc=(t * w, y + curve * t * t, z), rot=((0 if up else math.pi), 0, 0))


def claws(p, d, m, n=3, L=.14, r=.026, spread=.09):
    """Curved nails leaving point p along direction d."""
    d = Vector(d).normalized()
    side = d.cross(Vector((0, 1, 0))).normalized() if abs(d.y) < .9 else Vector((1, 0, 0))
    for q in range(n):
        o = side * ((q - (n - 1) / 2) * spread / max(1, (n - 1) / 2))
        a = Vector(p) + o
        tube(spline([a, a + d * L * .6 + o * .4 + Vector((0, -L * .28, 0)), a + d * L + o * .5 + Vector((0, -L * .1, 0))], 10), lambda t: r * (1 - .93 * t), m, 8)


def horns(kind, m, z, w=.16, s=1.0, y=0.0):
    for q in (-1, 1):
        if kind == 'curl':
            tube(spline([(q * w, y, z), (q * (w + .2 * s), y + .08, z + .14 * s), (q * (w + .32 * s), y + .02, z - .04 * s), (q * (w + .2 * s), y - .14 * s, z - .14 * s)], 26), lambda t: .075 * s * (1 - .9 * t), m, 10)
        elif kind == 'up':
            tube(spline([(q * w, y, z), (q * (w + .16 * s), y + .02, z + .12 * s), (q * (w + .13 * s), y - .04, z + .42 * s)], 22), lambda t: .062 * s * (1 - .93 * t), m, 10)
        elif kind == 'back':
            tube(spline([(q * w, y, z), (q * (w + .06 * s), y + .22 * s, z + .16 * s), (q * (w + .12 * s), y + .5 * s, z + .14 * s)], 22), lambda t: .06 * s * (1 - .93 * t), m, 10)
        elif kind == 'bull':
            tube(spline([(q * w, y, z), (q * (w + .28 * s), y, z + .02 * s), (q * (w + .4 * s), y - .06, z + .3 * s)], 24), lambda t: .08 * s * (1 - .93 * t), m, 10)
        elif kind == 'antler':
            P = spline([(q * w, y, z), (q * (w + .22 * s), y + .08 * s, z + .3 * s), (q * (w + .5 * s), y + .05, z + .55 * s), (q * (w + .46 * s), y - .05, z + 1.0 * s)], 30)
            tube(P, lambda t: .062 * s * (1 - .85 * t), m, 10)
            for k, (i, dx, dz) in enumerate(((7, .02, .42), (13, .42, .16), (19, .02, .4), (23, .3, .2))):
                a = Vector(tuple(P[i]))
                tube(spline([a, a + Vector((q * dx * .6 * s, -.06, dz * .5 * s)), a + Vector((q * dx * s, -.05, dz * s))], 14), lambda t: .042 * s * (1 - .93 * t), m, 8)


def wing(sg, m, bone, span=1.3, h=1.1, z=1.45, y=.18, fold=.35, feathers=None, n=4):
    """A leathery wing, or a feathered one when feathers gives a material."""
    root = Vector((sg * .14, y, z))
    elbow = root + Vector((sg * span * .38, .14, h * .38))
    wrist = root + Vector((sg * span * .62, .1, h * .74))
    if feathers:
        tube(spline([root, elbow, wrist, wrist + Vector((sg * .1, -.02, .12))], 24), lambda t: .07 * (1 - .5 * t), bone, 10)
        for row, (cnt, L, off) in enumerate(((13, 1.0, .0), (11, .66, -.03), (9, .4, -.06))):
            for q in range(cnt):
                t = q / (cnt - 1)
                P = spline([root, elbow, wrist], 24)
                p = Vector(tuple(P[min(len(P) - 1, int(t * (len(P) - 1)))]))
                a = 2.75 - 2.1 * t
                l = L * span * (.52 + .5 * t)
                o = spline([(0, 0), (l * .12, -l * .4), (l * .08, -l * .85), (0, -l), (-l * .08, -l * .85), (-l * .1, -l * .4)], 26, True)
                plate(o, .018, feathers, .005, 1, dome=.02, loc=(p.x, p.y + off * 2 + .01 * (q % 2), p.z), rot=(0, -sg * (math.pi - a) * 1.0, sg * .1))
        return
    tips = []
    for q in range(n):
        t = q / (n - 1)
        a = 1.05 - 2.15 * t
        l = span * (.78 - .22 * t)
        tips.append(wrist + Vector((sg * math.cos(a) * l, .1 - .05 * q, math.sin(a) * l)))
    tube(spline([root, elbow, wrist], 20), lambda t: .075 * (1 - .4 * t), bone, 10)
    for t_ in tips:
        mid = (wrist + t_) / 2 + Vector((0, -.05, .1))
        tube(spline([wrist, mid, t_], 16), lambda t: .036 * (1 - .85 * t), bone, 8)
    cone(.03, 0, .2, bone, 6, loc=tuple(wrist), rot=(0, sg * .3, 0))
    V, F = [], []
    edge = [tips[0]]
    for a, b in zip(tips, tips[1:]):
        for k in (.25, .5, .75):
            c = a.lerp(b, k)
            edge.append(c.lerp(wrist, .30 * math.sin(math.pi * k)))
        edge.append(b)
    hip = root + Vector((sg * .02, .02, -h * .62))
    for k in (.35, .7):
        c = tips[-1].lerp(hip, k)
        edge.append(c.lerp(elbow, .22))
    edge.append(hip)
    hub = [wrist] * len(edge)
    res = 7
    for i, e in enumerate(edge):
        w = i / (len(edge) - 1)
        s = wrist if w < .72 else wrist.lerp(root, (w - .72) / .28)
        for j in range(res + 1):
            t = j / res
            p = s.lerp(e, t)
            p.y += .05 * math.sin(math.pi * t) + .015 * math.sin(i * 1.7)
            V.append(p)
    for i in range(len(edge) - 1):
        for j in range(res):
            a = i * (res + 1) + j
            F.append((a, a + 1, a + res + 2, a + res + 1))
    o = obj(V, F, m, 180)
    o.modifiers.new('s', 'SOLIDIFY').thickness = .012


# ------------------------------------------------------------------ people-shaped
POSE = {  # shoulder-relative elbow and hand offsets: left (x-) then right (x+)
    'ready': (((-.2, -.02, -.3), (-.26, -.32, -.42)), ((.2, .02, -.3), (.34, -.3, -.36))),
    'claw': (((-.28, -.02, -.2), (-.42, -.4, -.1)), ((.28, -.02, -.2), (.42, -.4, -.1))),
    'hang': (((-.14, .02, -.38), (-.2, -.08, -.78)), ((.14, .02, -.38), (.2, -.08, -.78))),
    'raise': (((-.3, -.02, -.12), (-.5, -.2, .2)), ((.3, -.02, -.12), (.46, -.22, .22))),
    'cast': (((-.24, -.08, -.24), (-.4, -.42, -.02)), ((.2, .02, -.3), (.34, -.3, -.3))),
    'archer': (((-.34, -.1, -.03), (-.66, -.24, 0)), ((.34, .06, .0), (.06, -.26, .02)))}


def body(m, w=1.0, bulk=1.0, belly=0.0, arm=1.0, legs=1.0, pose='ready', hunch=.0, neck=True, res=125, sh=1.52, hands=True, thin=False, seed=0, armlen=1.0, rough=.004, lh=.92, st=1.0):
    """Torso, arms and legs. Returns the anchor points used to attach heads, gear and claws."""
    hw = 1.25 + .3 * max(0, w - 1)
    c = Clay((-hw, -.95, -.06), (hw, .85, 2.0), res, .07)
    b = bulk
    hy = -.28 * hunch
    D = lh - .92
    sh += D
    top = (0, hy, sh - .16 * hunch)
    if thin:
        c.limb((0, 0, .92 + D), (0, hy * .4, 1.18 + D), .07, .07)
        c.ball((0, hy * .8, sh - .16), (.2 * w, .13, .22))
        c.ball((0, 0, .92 + D), (.17 * w, .1, .09))
    else:
        c.limb((0, .01, .98 + D), (0, hy * .5, 1.22 + D), .2 * b * (1 + belly * .4), .23 * b * (1 + belly * .3))
        c.ball((0, hy * .8, sh - .15), (.33 * w * b ** .5, .2 * b, .25))
        for s in (-1, 1):
            c.ball((s * .14 * w, hy * .8 - .13 * b, sh - .13), (.16 * w, .1 * b, .11), k=.04)
            c.limb((s * .06, hy * .8 + .02, sh + .02), (s * .27 * w, hy * .85, sh - .03), .075 * b, .06 * b, k=.06)
        if belly:
            c.ball((0, -.1 * belly, 1.08 + D), (.28 * b + .08 * belly, .24 * b + .1 * belly, .27))
            c.ball((0, -.1 * belly - .24 * b - .1 * belly, 1.05 + D), .022, sub=True, k=.03)
        else:
            for q in range(3):
                for s in (-1, 1):
                    c.ball((s * .062 * b, hy * .4 - .19 * b, 1.24 - q * .1 + D), (.055 * b, .04, .042), k=.025)
        c.ball((0, .02, .94 + D), (.23 * b, .17 * b, .14))
    if neck:
        c.limb(top, (0, hy * 1.25 - .02, sh + .14 - .2 * hunch), .1 * b, .085 * b)
    A = {'top': Vector((0, hy * 1.25 - .02, sh + .14 - .2 * hunch)), 'hand': [], 'elbow': [], 'sh': [], 'foot': [], 'chest': Vector((0, hy * .8 - .2 * b, sh - .13)), 'knee': [], 'm': m, 'D': D, 'fing': [[], []]}
    for i, s in enumerate((-1, 1)):
        S = Vector((s * (.33 * w + .05 * (b - 1)), hy * .85, sh - .05 - .1 * hunch))
        eo, ho = POSE[pose][i]
        E = S + Vector(eo) * armlen
        H = S + Vector(ho) * armlen
        r = .094 * arm * b ** .6
        if thin:
            c.limb(S, E, .036, .03, k=.03).limb(E, H, .032, .026, k=.02).ball(S, .055).ball(E, .045)
        else:
            c.ball(S + Vector((s * .015, 0, 0)), (.135 * arm * b ** .5, .12 * arm * b ** .5, .135 * arm * b ** .5), k=.045)
            c.limb(S, E, r * .92, r * .72, k=.04).limb(E, H, r * .9, r * .56, k=.03)
            c.ball(S.lerp(E, .5) + Vector((0, -.035, 0)), (r * 1.1, r * 1.12, .12 * armlen), k=.03)
            c.ball(E.lerp(H, .25), r * .98, k=.03)
        if hands:
            d = (H - E).normalized()
            c.ball(H + d * .05, r * .85 if not thin else .045, k=.03)
        A['sh'].append(S)
        A['elbow'].append(E)
        A['hand'].append(H + (H - E).normalized() * .06)
        f = lh / .92
        hip = Vector((s * .13 * b ** .5 * w ** .5, 0, lh))
        kn = Vector((s * (.18 * w ** .5 + .05 * st), -.1 - (.12 if i == 0 else -.01) * st, .52 * f))
        an = Vector((s * (.19 * w ** .5 + .08 * st), .03 + (-.12 if i == 0 else .19) * st, .1))
        lr = .13 * legs * b ** .6
        if thin:
            c.limb(hip, kn, .045, .036, k=.03).limb(kn, an, .038, .03, k=.02).ball(kn, .055)
        else:
            c.limb(hip, kn, lr, lr * .7, k=.04).limb(kn, an, lr * .74, lr * .46, k=.03)
            c.ball(hip.lerp(kn, .4) + Vector((0, -.03, 0)), (lr * 1.02, lr * 1.08, .16 * f), k=.04)
            c.ball(kn.lerp(an, .3) + Vector((0, .05, 0)), (lr * .76, lr * .84, .13 * f), k=.03)
            c.ball(kn + Vector((0, -.05, 0)), lr * .6, k=.03)
        c.limb(an, an + Vector((s * .04, -.2, -.05)), .065 * legs if not thin else .035, .06 * legs if not thin else .03, k=.05)
        A['foot'].append(an + Vector((s * .04, -.22, -.05)))
        A['knee'].append(kn)
    if rough:
        c.rough(rough, 9, seed)
    A['mesh'] = c.mesh(m)
    A['w'], A['b'] = w, b
    return A


def fingers(A, m, r=.028, L=.11, n=4, claw=None, cl=.08):
    A['fr'], A['fm'] = r, m
    for i, s in enumerate((-1, 1)):
        H, E = A['hand'][i], A['elbow'][i]
        d = (H - E).normalized()
        side = d.cross(Vector((0, 0, 1)))
        side = side.normalized() if side.length > .1 else Vector((1, 0, 0))
        dn = side.cross(d)
        dn = dn if dn.z < 0 else -dn
        for q in range(n + 1):
            o = side * ((q - (n - 1) / 2) * r * 2.1) if q < n else side * s * -r * 3.4
            a = H + o + d * .02
            b = a + d * L * (.95 if q < n else .6) + o * .4 - dn * .015
            e = b + d * L * .55 + dn * L * .42
            A['fing'][i].append(tube(spline([a, b, e], 10), lambda t: r * (1.05 - .35 * t), m, 8))
            if claw:
                A['fing'][i].append(tube(spline([e, e + d * cl * .5 + dn * cl * .25, e + d * cl * .8 + dn * cl * .8], 6), lambda t: r * .72 * (1 - .92 * t), claw, 6))


def hold(A, fn, side=1, rot=(-.45, .2, 0), scale=.42, off=(0, 0, 0), *a, **k):
    i = 1 if side > 0 else 0
    h = A['hand'][i]
    for o in A['fing'][i]:
        bpy.data.objects.remove(o)
    A['fing'][i] = []
    r = A.get('fr', .026)
    ax = (Euler(rot).to_matrix() @ Vector((0, 0, 1))).normalized()
    d = (h - A['elbow'][i]).normalized()
    u = (d - ax * d.dot(ax)).normalized()
    v = ax.cross(u)
    for q in range(4):
        c = h + ax * ((q - 1.5) * r * 1.95)
        R = .05 + r * .9
        tube([c + (u * math.cos(t) + v * math.sin(t)) * R for t in np.linspace(-1.9, 1.5, 14)], lambda t: r * (1.1 - .25 * t), A.get('fm') or A['m'], 8)
    return put(fn, tuple(h + Vector(off)), rot, scale, *a, **k)


def loin(A, c='#5a3a22', long=.42, trim=None, back=True, z=.96):
    m = mat(c, 0, .8, tuple(x * .5 for x in srgb(c)[:3]), 4, bump=[('weave', 30, .3), ('noise', 6, .5)], sheen=.3)
    b = A['b']
    z += A.get('D', 0)
    ring(.235 * b, .035, G.leather(), 50, 8, rot=(HALF, 0, 0), flat=1.6, loc=(0, 0, z)).scale = (1.05, 1, .85)
    rnd = random.Random(3)
    for s, y, r in ((1, -.21 * b, .1), (-1, .19 * b, -.1)):
        if s < 0 and not back:
            continue
        o = [(-.15 * b, 0), (.15 * b, 0)] + [(.17 * b - q * .055 * b, -long + rnd.uniform(-.07, .05)) for q in range(7)]
        plate(o, .03, m, .008, 1, loc=(0, y, z), rot=(-r, 0, 0))
    if trim:
        ball(.05, trim, loc=(0, -.24 * b, z), scale=(1.2, .5, 1))


def bracer(A, m, trim=None, r=.1):
    for i in (0, 1):
        E, H = A['elbow'][i], A['hand'][i]
        a, b = E.lerp(H, .3), E.lerp(H, .78)
        tube([a, b], lambda t: r * (1 - .18 * t), m, 16)
        if trim:
            for p in (a, b):
                d = (b - a).to_track_quat('Y', 'Z').to_euler()
                ring(r * (.98 if p is a else .84), .016, trim, 24, 6, loc=tuple(p), rot=tuple(d))


def greave(A, m, trim=None):
    for i, s in enumerate((-1, 1)):
        k, f = A['knee'][i], A['foot'][i]
        an = f + Vector((0, .2, .1))
        tube([k + Vector((0, -.01, -.06)), an], lambda t: .1 * (1 - .2 * t), m, 16)
        ball(.095, trim or m, loc=tuple(k + Vector((0, -.04, 0))), scale=(1, .8, 1.1))
        c = Clay((-.2, -.35, -.12), (.2, .2, .16), 40)
        c.limb((0, .05, 0), (0, -.2, -.03), .085, .06)
        c.mesh(m, loc=tuple(an + Vector((0, 0, -.0))))


def plates(A, tn, i, chest=True, sh=True, scale=.40):
    M = tier(tn)
    if chest:
        put(lambda: (G.chest(M, i, 90).mesh(M['m'], 60), gem(.1, .08, M['g'], loc=(0, -.54, .3)) if i > 1 else None), (0, A['chest'].y + .2 * A['b'], 1.38 + A.get('D', 0)), (0, 0, 0), (.45 * A['w'], .5 * A['b'] ** .5, .43))
    if sh:
        for s in (-1, 1):
            S = A['sh'][0 if s < 0 else 1]
            put(G.pauldron, (S.x - s * .02, S.y, S.z + .02), (0, 0, 0), scale * A['b'] ** .5, M, i, s, 0.0, 0.0)


def face(kind, A, m, S=1.0, eye='#ffd020', es=4, **kw):
    """Heads, sculpted at the origin and placed on the neck."""
    p = A['top']

    def build():
        c = Clay((-.6, -.7, -.45), (.6, .55, .55), 95, .05)
        if kind == 'goblin':
            c.ball((0, 0, .08), (.22, .24, .2)).ball((0, -.1, -.08), (.17, .17, .13))
            c.limb((0, -.2, .06), (0, -.44, -.06), .06, .035, k=.05)
            c.ball((0, -.43, -.06), .045)
            for s in (-1, 1):
                c.ball((s * .1, -.22, .1), (.07, .06, .05), sub=True, k=.03)
                c.limb((s * .04, -.23, .17), (s * .19, -.17, .2), .035, .025, k=.03)
                c.ball((s * .15, -.16, -.0), (.07, .06, .06), k=.05)
            c.limb((-.11, -.27, -.1), (.11, -.27, -.1), .022, .022, k=.02, sub=True)
            c.limb((0, -.18, -.18), (0, -.24, -.23), .05, .03)
        elif kind in ('orc', 'troll'):
            c.ball((0, .02, .08), (.22, .25, .23)).ball((0, -.1, -.1), (.21, .19, .16))
            for s in (-1, 1):
                c.ball((s * .1, -.22, .09), (.06, .06, .04), sub=True, k=.03)
                c.limb((s * .02, -.23, .15), (s * .2, -.16, .16), .05, .035, k=.04)
                c.ball((s * .17, -.12, -.02), (.07, .08, .08), k=.05)
            c.limb((0, -.23, .06), (0, -.32 if kind == 'orc' else -.42, -.03), .045, .06 if kind == 'orc' else .085, k=.04)
            c.limb((-.13, -.28, -.13), (.13, -.28, -.13), .024, .024, k=.02, sub=True)
            c.ball((0, -.2, -.22), (.15, .1, .07))
        elif kind == 'giant':
            c.ball((0, .02, .1), (.21, .24, .22)).ball((0, -.08, -.1), (.17, .17, .16))
            for s in (-1, 1):
                c.ball((s * .085, -.22, .09), (.055, .06, .035), sub=True, k=.025)
                c.limb((s * .02, -.225, .14), (s * .17, -.17, .15), .035, .025, k=.03)
                c.ball((s * .13, -.15, .0), (.06, .06, .05), k=.05)
            c.limb((0, -.22, .1), (0, -.31, -.02), .03, .05, k=.03)
            c.limb((-.07, -.25, -.11), (.07, -.25, -.11), .014, .014, k=.02, sub=True)
        elif kind == 'demon':
            c.ball((0, .02, .1), (.2, .24, .2)).ball((0, -.12, -.08), (.15, .2, .13)).limb((0, -.2, -.1), (0, -.28, -.24), .07, .03)
            for s in (-1, 1):
                c.ball((s * .1, -.21, .09), (.075, .06, .035), sub=True, k=.02)
                c.limb((s * .02, -.24, .12), (s * .2, -.15, .22), .04, .02, k=.03)
                c.limb((s * .1, -.18, -.02), (s * .2, -.05, .0), .05, .02, k=.04)
            c.ball((0, -.32, -.1), (.12, .13, .05), sub=True, k=.03)
            c.limb((0, -.24, .08), (0, -.31, .0), .03, .035, k=.03)
        elif kind == 'zombie':
            c.ball((0, .02, .1), (.19, .23, .21)).ball((0, -.1, -.08), (.13, .15, .13))
            for s in (-1, 1):
                c.ball((s * .08, -.21, .08), (.06, .07, .05), sub=True, k=.03)
                c.ball((s * .13, -.13, -.05), (.05, .08, .07), k=.03, sub=True)
            c.ball((0, -.24, .01), (.03, .05, .04), sub=True, k=.02)
            c.ball((0, -.24, -.12), (.09, .1, .05), sub=True, k=.03)
        c.rough(.006, 13, 2)
        c.mesh(m)
        ey = {'goblin': (.1, -.2, .09, .045), 'orc': (.1, -.215, .085, .038), 'troll': (.1, -.215, .085, .036), 'giant': (.085, -.205, .09, .035), 'demon': (.1, -.2, .092, .045), 'zombie': (.08, -.19, .08, .035)}[kind]
        eyes(*ey, eye, es, kind not in ('demon', 'zombie'))
        if kind == 'goblin':
            teeth(6, .09, -.285, -.13, .05, .016)
            for s in (-1, 1):
                o = spline([(0, -.05), (.2, .02), (.52, .2), (.3, .16), (.04, .13)], 30, True)
                plate([(s * x, z) for x, z in (o if s > 0 else o[::-1])], .04, m, .012, 2, dome=.03, loc=(s * .17, .0, .04), rot=(0, 0, s * .45))
        if kind in ('orc', 'troll'):
            b = mat('#efe0b8', 0, .3, '#a88a50', 5)
            for s in (-1, 1):
                tube(spline([(s * .1, -.27, -.17), (s * .13, -.34, -.1), (s * .12, -.33, .03)], 12), lambda t: .032 * (1 - .9 * t), b, 8)
                o = spline([(0, -.04), (.14, .02), (.26, .1), (.1, .1)], 20, True)
                plate([(s * x, z) for x, z in (o if s > 0 else o[::-1])], .035, m, .01, 1, loc=(s * .19, .02, .04), rot=(0, 0, s * .4))
            teeth(5, .09, -.3, -.15, .035, .014)
        if kind == 'demon':
            teeth(7, .085, -.315, -.05, .055, .013, False)
            teeth(6, .07, -.31, -.15, .05, .013)
            for s in (-1, 1):
                o = spline([(0, -.04), (.16, .06), (.34, .22), (.1, .12)], 20, True)
                plate([(s * x, z) for x, z in (o if s > 0 else o[::-1])], .03, m, .01, 1, loc=(s * .17, .02, .05), rot=(0, 0, s * .4))
        if kind == 'zombie':
            teeth(6, .06, -.215, -.1, .035, .012, False)
            teeth(6, .055, -.21, -.15, .03, .012)
        if kw.get('horns'):
            horns(kw['horns'], kw.get('hm') or mat('#4a3a34', .1, .4, '#1c1412', 4, wear='#d8c0a0', bump=[('grain', 6, .3)]), .22, .13, kw.get('hs', .8))
        if kw.get('hair'):
            hm = mat(kw['hair'], 0, .8, bump=[('grain', 14, .9)], sheen=.4)
            rnd = random.Random(4)
            for q in range(46):
                a = rnd.uniform(0, TAU)
                rr = rnd.uniform(.02, .2)
                p0 = Vector((rr * math.cos(a), .06 + rr * math.sin(a), .28 - rr * .5))
                tube(spline([p0, p0 * 1.25 + Vector((0, .06, .04)), p0 * 1.35 + Vector((rnd.uniform(-.06, .06), .14, -.24 - rnd.random() * .22))], 10), lambda t: .03 * (1 - .8 * t), hm, 6)
        if kw.get('beard'):
            hm = mat(kw['beard'], 0, .8, bump=[('grain', 14, .9)], sheen=.4)
            rnd = random.Random(5)
            for q in range(54):
                t = rnd.uniform(-1, 1)
                p0 = Vector((t * .16, -.2 + .1 * t * t, -.1 - .07 * (1 - t * t)))
                L = kw.get('bl', .4) * (1 - .5 * abs(t)) * rnd.uniform(.7, 1.1)
                tube(spline([p0, p0 + Vector((t * .02, -.1, -L * .45)), p0 + Vector((-t * .08, -.06, -L))], 10), lambda u: .034 * (1 - .85 * u), hm, 6)
    return put(build, (p.x, p.y - .02, p.z + .13 * S), (kw.get('tilt', 0), 0, kw.get('turn', .0)), S)


def skullhead(A, m, S=.3, glow_c='#ff4020', kind='man', helm_=None, tilt=0):
    p = A['top']
    e = put(Q.skull, (p.x, p.y - .03, p.z + .12), (tilt, 0, 0), S, m, kind, glow_c)
    if helm_:
        helm_on(A, helm_[0], helm_[1], S * 1.12)
    return e


def helm_on(A, tn, style, S=.33, tilt=0):
    p = A['top']
    return put(G.helm, (p.x, p.y - .01, p.z + .15), (tilt, 0, 0), S, tn, style)


def ribs(A, m):
    y = A['chest'].y + .2
    for q in range(6):
        z = 1.5 - q * .075
        w = (.2 + .03 * math.sin(q * .7)) * A['w']
        for s in (-1, 1):
            tube(spline([(0, y + .12, z + .03), (s * w * .8, y + .06, z + .03), (s * w, y - .06, z), (s * w * .6, y - .17, z - .04), (s * .03, y - .18, z - .02)], 22), .02, m, 8)
    tube([(0, y - .18, 1.52), (0, y - .18, 1.12)], .025, m, 8)
    for q in range(9):
        ball(.045, m, 12, 8, loc=(0, y + .1, 1.52 - q * .07), scale=(1, 1, .7))


def robe(A, c, trim='#b89040', glow_c=None, z0=1.42, flare=.42, ragged=.0, res=110, sleeves=True, cr=None, seed=0):
    kw = dict(cracks=(2.5, glow_c, 4, .05)) if cr else {}
    m = mat(c, 0, .8, tuple(x * .5 for x in srgb(c)[:3]), 3, bump=[('weave', 40, .15), ('noise', 4, .4, (3, 3, .5))], sheen=.4, **kw)
    c1 = Clay((-1.15, -.85, -.12), (1.15, .85, 1.75), res, .08)
    y = A['chest'].y + .2
    c1.ball((0, y, 1.36), (.31 * A['w'], .22, .27)).limb((0, y * .5, 1.2), (0, 0, 0), .23, flare)
    if sleeves:
        for i in (0, 1):
            S, E, H = A['sh'][i], A['elbow'][i], A['hand'][i]
            c1.limb(S, E, .125, .11).limb(E, E.lerp(H, .85), .11, .15)
            c1.limb(E.lerp(H, .7), H + (H - E) * .2, .1, .14, sub=True, k=.02)
    a = np.arctan2(c1.Y, c1.X)
    f = np.clip((1.0 - c1.Z), 0, 1)
    c1.d = c1.d + .03 * np.sin(a * 12 + seed + 1.2 * np.sin(c1.Z * 3)) * f
    if ragged:
        r = random.Random(seed)
        hem = .08 + ragged * (.5 + .5 * np.sin(a * 9 + seed)) * (.5 + .5 * np.sin(a * 5 + 1.3 * seed))
        c1.d = np.maximum(c1.d, hem - c1.Z)
        c1.ball((0, 0, 0), (flare * .92, flare * .92, .55), sub=True, k=.03)
    else:
        c1.box((0, 0, -.1), (2, 2, .1), sub=True)
    c1.mesh(m)
    t = mat(trim, 1, .3, wear='#fff0c0') if isinstance(trim, str) else trim
    if t:
        ring(.25, .035, t, 50, 8, rot=(HALF, 0, 0), flat=1.6, loc=(0, y * .6, 1.08))
        for s in (-1, 1):
            tube(spline([(s * .12, y - .2, 1.5), (s * .07, y - .24, 1.2), (s * .07, -.27, .9), (s * .1, -flare * .95, .08 + ragged * .6)], 24), .022, t, 8, flat=.6)
    return m


def cowl(A, c, eye=None, S=.34, trim='#b89040', dark=True, k=0, tilt=0):
    p = A['top']
    H = dict(m=mat(c, 0, .8, tuple(x * .5 for x in srgb(c)[:3]), 3, bump=[('weave', 40, .15), ('noise', 5, .4)], sheen=.4), t=mat(trim, 1, .3), l=mat(trim, .6, .4), g=mat(trim, 1, .3), glow=eye or '#fff')
    return put(G.hood, (p.x, p.y + .02, p.z + .06), (tilt, 0, 0), S, H, 4 if eye else 1)


def cloak(A, c, long=1.35, ragged=0, seed=0):
    m = mat(c, 0, .8, tuple(x * .45 for x in srgb(c)[:3]), 3, bump=[('weave', 40, .15), ('noise', 4, .4, (3, 3, .4))], sheen=.4)
    y = A['chest'].y + .2
    V, F = [], []
    nu, nv = 34, 16
    rnd = random.Random(seed)
    cut = [rnd.uniform(0, ragged) for _ in range(nu + 1)]
    for j in range(nv + 1):
        t = j / nv
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            w = (.34 + .34 * t) * A['w']
            a = u * 1.35
            z = 1.6 - t * long * (1 - cut[i] * .4)
            V.append((math.sin(a) * w, y + .12 + .12 * t + math.cos(a) * .2 * (1 + .5 * t) + .05 * math.sin(i * .9 + seed) * t, z))
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i
            F.append((k, k + 1, k + nu + 2, k + nu + 1))
    o = obj(V, F, m, 180)
    o.modifiers.new('s', 'SOLIDIFY').thickness = .025
    return o


def rocks_on(A, m, r=.14, seed=0, n=1.0, joints=True):
    """Covers a body in chunks of stone (golems and elementals)."""
    rnd = random.Random(seed)
    segs = []
    for i in (0, 1):
        segs += [(A['sh'][i], A['elbow'][i], r * 1.25, 3), (A['elbow'][i], A['hand'][i], r * 1.15, 3), (Vector((A['knee'][i].x * .8, 0, .92)), A['knee'][i], r * 1.2, 3), (A['knee'][i], A['foot'][i] + Vector((0, .18, .02)), r * 1.05, 3)]
    y = A['chest'].y + .2
    segs += [(Vector((-.26 * A['w'], y, 1.42)), Vector((.26 * A['w'], y, 1.42)), r * 1.75, 5), (Vector((-.18, y, 1.18)), Vector((.18, y, 1.18)), r * 1.45, 4), (Vector((-.14, 0, .97)), Vector((.14, 0, .97)), r * 1.3, 3)]
    for a, b, rr, k in segs:
        k = max(2, int(k * n))
        for q in range(k):
            p = a.lerp(b, (q + .5) / k) + Vector((rnd.uniform(-.04, .04), rnd.uniform(-.09, .02), rnd.uniform(-.04, .04)))
            rock(rr * rnd.uniform(.8, 1.15), m, rnd.randint(0, 9999), 2, .22, flat=(rnd.uniform(.8, 1.1), rnd.uniform(.8, 1), rnd.uniform(.85, 1.2)), loc=tuple(p), rot=(rnd.uniform(0, 3), rnd.uniform(0, 3), 0))


def spikes_on(A, m, L=.3, r=.05, back=True):
    y = A['chest'].y + .2
    for s in (-1, 1):
        S = A['sh'][0 if s < 0 else 1]
        for q in range(4):
            cone(r * (1 - q * .1), 0, L * (1.15 - q * .18), m, 6, loc=(S.x + s * (.02 + q * .035), S.y + .05 - q * .05, S.z + .06 - q * .035), rot=(-.25 + q * .1, s * (.35 + q * .3), 0))
        for q in range(3):
            E, H = A['elbow'][0 if s < 0 else 1], A['hand'][0 if s < 0 else 1]
            p = E.lerp(H, .1 + q * .28)
            cone(r * .7, 0, L * .6, m, 6, loc=tuple(p + Vector((s * .05, .04, .02))), rot=(.9, s * 1.0, 0))
    if back:
        for q in range(4):
            cone(r, 0, L * 1.1, m, 6, loc=(0, y + .17, 1.62 - q * .15), rot=(-1.0, 0, 0))


def flames(p, h=.5, r=.2, c='#ff8020', c2='#ffe080', n=9, seed=0, s=5):
    rnd = random.Random(seed)
    for q in range(n):
        a = TAU * q / n
        k = rnd.uniform(.6, 1.1)
        b = Vector(p) + Vector((r * math.cos(a) * .8, r * math.sin(a) * .8, 0))
        tube(spline([b, b + Vector((r * .35 * math.cos(a + 1), r * .3 * math.sin(a + 1), h * .4 * k)), b + Vector((-r * .5 * math.cos(a), 0, h * .75 * k)), b + Vector((-r * .7 * math.cos(a) + rnd.uniform(-.05, .05), 0, h * k))], 18), lambda t: r * .42 * math.sin(math.pi * (.22 + .78 * t)) + .003, glow(c if q % 3 else c2, s), 8)


# ------------------------------------------------------------------ four legs and more
def beast(m, L=1.0, H=.8, bulk=1.0, neck=.3, head='wolf', tail='bush', eye='#ffd020', fur=None, mane=None, hs=1.0, leg=1.0, seed=0, claw='#2a2422', extra=None, k=.1, fl=.09, es=3.5):
    """Wolves, bears, boars, hounds, stags: walks towards the viewer's left. Body along x."""
    c = Clay((-1.65, -.75, -.05), (1.45, .75, 1.95), 150, k)
    b = bulk
    c.ball((-.42 * L, 0, H + .04), (.36, .27 * b, .33 * b)).ball((.05 * L, 0, H + .02), (.4 * L, .23 * b, .27 * b)).ball((.46 * L, 0, H + .03), (.3, .24 * b, .28 * b))
    N0 = Vector((-.55 * L, 0, H + .16))
    N1 = N0 + Vector((-.22 - .1 * neck, 0, neck))
    c.limb(N0, N1, .21 * b, .155 * b * hs ** .3)
    feet = []
    for s in (-1, 1):
        ph = .1 * s
        for fx, front in ((-.48 * L, True), (.52 * L, False)):
            x = fx + ph * (1 if front else -1)
            top = Vector((fx, s * .15 * b, H - .04))
            if front:
                kn = Vector((x + .04, s * .16 * b, H * .5))
                an = Vector((x + .03, s * .16 * b, .13))
                c.limb(top, kn, .115 * b * leg, .08 * b * leg).limb(kn, an, .075 * b * leg, .055 * b * leg, k=.04)
            else:
                kn = Vector((x - .08, s * .17 * b, H * .56))
                hk = Vector((x + .14, s * .17 * b, H * .34))
                an = Vector((x + .06, s * .17 * b, .12))
                c.limb(top, kn, .15 * b * leg, .1 * b * leg).limb(kn, hk, .09 * b * leg, .06 * b * leg, k=.04).limb(hk, an, .058 * b * leg, .052 * b * leg, k=.03)
            ft = an + Vector((-.09, 0, -.07))
            c.limb(an, ft, .065 * b * leg, .055 * b * leg, k=.04)
            feet.append(ft)
    if tail == 'bush':
        c.path([(.72 * L, 0, H + .12), (.95 * L, 0, H + .02), (1.12 * L, 0, H - .22)], [.07, .11, .03], n=10)
    elif tail == 'whip':
        c.path([(.72 * L, 0, H + .12), (1.0 * L, 0, H + .2), (1.2 * L, 0, H + .5), (1.05 * L, 0, H + .72)], [.07, .05, .04, .02], n=14)
    elif tail == 'stub':
        c.ball((.76 * L, 0, H + .12), .08)
    P = N1 + Vector((-.08, 0, .06))
    S = hs
    if head == 'hare':
        c.ball(P, (.18 * S, .15 * S, .16 * S)).limb(P + Vector((-.1 * S, 0, -.04 * S)), P + Vector((-.2 * S, 0, -.07 * S)), .1 * S, .07 * S, k=.05)
    if head == 'cat':
        sn = .13
        c.ball(P, (.18 * S, .175 * S, .16 * S)).limb(P + Vector((-.1 * S, 0, -.05 * S)), P + Vector((-.24 * S, 0, -.08 * S)), .11 * S, .075 * S, k=.05)
        c.limb(P + Vector((-.06 * S, 0, -.13 * S)), P + Vector((-.2 * S, 0, -.18 * S)), .07 * S, .05 * S, k=.03)
        for s in (-1, 1):
            c.ball(P + Vector((-.24 * S, s * .05 * S, -.09 * S)), .05 * S, k=.03)
            c.limb(P + Vector((-.14 * S, s * .05 * S, .08 * S)), P + Vector((-.05 * S, s * .14 * S, .08 * S)), .035 * S, .03 * S, k=.03)
    if head in ('wolf', 'hound', 'fox'):
        sn = .3 if head != 'fox' else .26
        c.ball(P, (.17 * S, .155 * S, .155 * S)).limb(P + Vector((-.1 * S, 0, -.03 * S)), P + Vector((-(.1 + sn) * S, 0, -.09 * S)), .1 * S, .055 * S, k=.05)
        c.limb(P + Vector((-.06 * S, 0, -.12 * S)), P + Vector((-(.06 + sn * .8) * S, 0, -.2 * S)), .055 * S, .035 * S, k=.03)
        for s in (-1, 1):
            c.limb(P + Vector((-.13 * S, s * .05 * S, .08 * S)), P + Vector((-.04 * S, s * .13 * S, .09 * S)), .035 * S, .03 * S, k=.03)
    elif head == 'bear':
        c.ball(P, (.21 * S, .2 * S, .19 * S)).limb(P + Vector((-.12 * S, 0, -.05 * S)), P + Vector((-.33 * S, 0, -.09 * S)), .115 * S, .08 * S, k=.05)
        c.limb(P + Vector((-.08 * S, 0, -.14 * S)), P + Vector((-.27 * S, 0, -.21 * S)), .07 * S, .045 * S, k=.03)
        for s in (-1, 1):
            c.ball(P + Vector((.02, s * .15 * S, .17 * S)), (.03, .065 * S, .065 * S), k=.03)
    elif head == 'boar':
        c.ball(P, (.2 * S, .17 * S, .19 * S)).limb(P + Vector((-.1 * S, 0, -.05 * S)), P + Vector((-.4 * S, 0, -.17 * S)), .13 * S, .085 * S, k=.05)
    elif head == 'stag':
        c.ball(P, (.13 * S, .105 * S, .12 * S)).limb(P + Vector((-.06 * S, 0, -.02 * S)), P + Vector((-.32 * S, 0, -.13 * S)), .085 * S, .05 * S, k=.05)
    elif head == 'lizard':
        c.ball(P, (.18 * S, .16 * S, .12 * S)).limb(P + Vector((-.06 * S, 0, -.02 * S)), P + Vector((-.4 * S, 0, -.04 * S)), .1 * S, .06 * S, k=.05)
        c.limb(P + Vector((-.04 * S, 0, -.09 * S)), P + Vector((-.34 * S, 0, -.15 * S)), .06 * S, .04 * S, k=.03)
    c.rough(.006, 8, seed)
    o = c.mesh(m)
    nose = mat('#0c0a0c', 0, .2, coat=1)
    cl = mat(claw, .1, .3, wear='#b0a090')
    for f in feet:
        if head in ('boar', 'stag'):
            box((.13, .1, .09), cl, .025, loc=(f.x, f.y, .045))
        else:
            for q in (-1, 0, 1):
                tube(spline([f + Vector((-.04, q * .035, 0)), f + Vector((-.1, q * .042, 0)), f + Vector((-.13, q * .045, -.05))], 6), lambda t: .018 * (1 - .9 * t), cl, 6)
    e = {'wolf': (-.13, .085, .045), 'hound': (-.13, .085, .045), 'fox': (-.12, .08, .04), 'cat': (-.155, .095, .035), 'hare': (-.1, .13, .04), 'bear': (-.17, .085, .05), 'boar': (-.17, .1, .06), 'stag': (-.09, .085, .03), 'lizard': (-.08, .125, .05)}[head]
    for s in (-1, 1):
        ball(.028 * S, glow(eye, es) if es > 1 else mat('#14100c', 0, .05, coat=1), 14, 8, loc=tuple(P + Vector((e[0] * S, s * e[1] * S, e[2] * S))))
    tm = mat('#f0e6cc', 0, .3, '#b09a68', 6)
    if head == 'hare':
        ball(.022 * S, nose, 14, 8, loc=tuple(P + Vector((-.27 * S, 0, -.04 * S))))
        for s in (-1, 1):
            plate(spline([(-.03 * S, 0), (.06 * S, .04 * S), (.16 * S, .42 * S), (.12 * S, .5 * S), (.02 * S, .3 * S)], 26, True), .04, m, .012, 1, loc=tuple(P + Vector((.02, s * .06 * S, .1 * S))), rot=(-s * .2, .1, s * .5))
    if head == 'cat':
        ball(.03 * S, nose, 14, 8, loc=tuple(P + Vector((-.315 * S, 0, -.05 * S))), scale=(.7, 1.2, .8))
        for s in (-1, 1):
            cone(.016 * S, 0, .09 * S, tm, 6, loc=tuple(P + Vector((-.27 * S, s * .04 * S, -.14 * S))), rot=(math.pi, 0, 0))
            plate(spline([(-.06 * S, 0), (.07 * S, 0), (.05 * S, .12 * S), (-.02 * S, .14 * S)], 20, True), .03, m, .008, 1, loc=tuple(P + Vector((.02, s * .12 * S, .11 * S))), rot=(-s * .3, 0, s * .7))
    if head in ('wolf', 'hound', 'fox'):
        ball(.036 * S, nose, 14, 8, loc=tuple(P + Vector((-(.1 + sn + .045) * S, 0, -.06 * S))))
        for s in (-1, 1):
            for q in range(4):
                cone(.013 * S, 0, (.07 if q == 0 else .035) * S, tm, 6, loc=tuple(P + Vector((-(.34 - q * .055) * S, s * (.035 + q * .008) * S, -.115 * S))), rot=(math.pi, 0, 0))
            a = plate([(0, 0), (.1 * S, .02 * S), (.035 * S, .22 * S)], .03, m, .008, 1, loc=tuple(P + Vector((.0, s * .1 * S, .1 * S))), rot=(-s * .2, 0, s * .5))
    if head == 'bear':
        ball(.05 * S, nose, 14, 8, loc=tuple(P + Vector((-.41 * S, 0, -.05 * S))), scale=(.7, 1.1, .8))
        for s in (-1, 1):
            cone(.018 * S, 0, .09 * S, tm, 6, loc=tuple(P + Vector((-.35 * S, s * .05 * S, -.13 * S))), rot=(math.pi, 0, 0))
    if head == 'boar':
        lathe([(0, -.03), (.085 * S, -.025), (.09 * S, .02), (0, .03)], skin('#a87868'), 24, 'X', loc=tuple(P + Vector((-.48 * S, 0, -.2 * S))), rot=(0, .3, 0))
        for s in (-1, 1):
            tube(spline([P + Vector((-.34 * S, s * .1 * S, -.23 * S)), P + Vector((-.42 * S, s * .18 * S, -.18 * S)), P + Vector((-.43 * S, s * .17 * S, .02 * S))], 12), lambda t: .032 * S * (1 - .9 * t), tm, 8)
            plate([(0, 0), (.12 * S, .06 * S), (.06 * S, .19 * S)], .03, m, .008, 1, loc=tuple(P + Vector((.02, s * .12 * S, .11 * S))), rot=(-s * .5, 0, s * .5))
    if head == 'stag':
        ball(.032 * S, nose, 14, 8, loc=tuple(P + Vector((-.37 * S, 0, -.12 * S))))
        for s in (-1, 1):
            plate(spline([(0, 0), (.06 * S, .1 * S), (.02 * S, .22 * S), (-.03 * S, .1 * S)], 20, True), .025, m, .006, 1, loc=tuple(P + Vector((.02, s * .1 * S, .06 * S))), rot=(-s * 1.0, 0, 0))
    if head == 'lizard':
        for s in (-1, 1):
            for q in range(6):
                cone(.012 * S, 0, .04 * S, tm, 6, loc=tuple(P + Vector((-(.42 - q * .05) * S, s * (.04 + q * .012) * S, -.065 * S))), rot=(math.pi, 0, 0))
    if fur:
        hair(o, fur, fl * 1.15, 17000, seed + 1, (.09, 0, -.035), short=(P + Vector((-.24 * S, 0, -.06 * S)), .3 * S), thick=(N0.lerp(N1, .5), .34) if head in ('wolf', 'fox', 'bear') else None)
    if mane:
        mm = mat(mane, .1, .5, wear='#d8c8b0', bump=[('grain', 6, .4)])
        for q in range(11):
            t = q / 10
            p = N1.lerp(Vector((.6 * L, 0, H + .24 * b)), t) + Vector((.02, 0, .12 + .06 * math.sin(math.pi * t)))
            cone(.045, 0, .2 * (1.2 - .6 * t), mm, 6, loc=tuple(p), rot=(0, .75, 0))
    if extra:
        extra(P, S, feet)
    return o


def facing(fn, a=.55):
    """Turns a side-on beast towards the viewer."""
    return lambda: put(fn, (0, 0, 0), (0, 0, a))


def spider(m, eye='#ff3020', spike=None, glow_c=None, s=1.0, hairc=None, mark=None):
    c = Clay((-.85, -1.0, .1), (.85, 1.35, 1.6), 110, .06)
    c.ball((0, .55, .85), (.5, .62, .48)).ball((0, -.22, .62), (.32, .36, .24)).ball((0, -.5, .58), (.2, .18, .17))
    c.rough(.008, 9, 2)
    o = c.mesh(m)
    lm = m
    for sd in (-1, 1):
        for q in range(4):
            a = -.95 + q * .62
            y0 = -.4 + q * .16
            p0 = Vector((sd * .22, y0, .62))
            r = [1.05, 1.15, 1.2, 1.25][q]
            d = Vector((sd * math.cos(a * .85), math.sin(a * .85), 0))
            P = spline([p0, p0 + d * .42 * r + Vector((0, 0, .5)), p0 + d * .85 * r + Vector((0, 0, .28)), p0 + d * 1.15 * r + Vector((0, 0, -.6))], 26)
            tube(P, lambda t: .062 * (1 - .75 * t) + .018 * (abs(math.sin(t * 9.4)) ** 6), lm, 9)
            if spike:
                for j in range(3, 20, 4):
                    cone(.02, 0, .1, spike, 5, loc=tuple(P[j]), rot=(0, sd * .7, 0))
        tube(spline([(sd * .07, -.62, .52), (sd * .11, -.78, .46), (sd * .05, -.8, .26)], 12), lambda t: .05 * (1 - .9 * t), mat('#1c1214', .1, .25, wear='#a08070', coat=.8), 8)
        tube(spline([(sd * .16, -.55, .5), (sd * .3, -.9, .5), (sd * .26, -1.05, .2)], 12), lambda t: .04 * (1 - .6 * t), lm, 8)
    for x, z, r in ((.055, .66, .042), (.14, .69, .032), (.05, .56, .028), (.17, .6, .024)):
        for sd in (-1, 1):
            ball(r, glow(eye, 4), 12, 8, loc=(sd * x, -.66 + .5 * x, z))
    if mark:
        for q in range(4):
            gem(.11 - q * .015, .05, glow(mark, 3), 4, loc=(0, .1 + q * .24, 1.23 + .09 * math.sin(q * 1.0) + .02), rot=(-HALF + .5 - q * .25, 0, 0))
    if spike and glow_c:
        for q in range(9):
            a = TAU * q / 9
            crystal(.09, .5, mat('#8060ff', 0, .06, trans=.4, coat=1, emit=glow_c, emit_s=.9), 6, .4, q, loc=(.25 * math.cos(a), .6 + .3 * math.sin(a), 1.15), rot=(-.5 * math.sin(a), .6 * math.cos(a), 0))
    if hairc:
        hair(o, hairc, .075, 9000, 2, (0, .05, -.01), lift=1.3, width=.011)


def slime(c, g, inside='bones', s=1.0):
    m = mat(c, 0, .04, trans=.8, ior=1.25, coat=1, emit=g, emit_s=.22, dirt=0)
    cl = Clay((-1.1, -1.0, -.05), (1.1, 1.0, 1.5), 100, .25)
    cl.ball((0, 0, .5), (.72, .66, .56)).ball((.1, 0, .95), (.4, .38, .34)).ball((-.6, -.2, .18), .24).ball((.62, -.25, .16), .22).ball((.3, -.6, .12), .18)
    cl.box((0, 0, -.1), (2, 2, .12), sub=True)
    cl.rough(.015, 4, 2)
    cl.mesh(m)
    for s_ in (-1, 1):
        ball(.13, mat('#f8ffe8', 0, .08, coat=1, emit='#ffffff', emit_s=.7, dirt=0), loc=(s_ * .22, -.46, .86), scale=(.9, .6, 1.15))
        ball(.06, mat('#08100a', 0, .05, coat=1, dirt=0), loc=(s_ * .21, -.55, .85), scale=(.9, .5, 1.2))
    tube(spline([(-.24, -.62, .56), (0, -.68, .47), (.24, -.62, .56)], 14), lambda t: .05 * math.sin(math.pi * (.1 + .8 * t)), mat('#0c1a08', 0, .4, dirt=0), 8)
    if inside == 'bones':
        put(Q.skull, (.2, .05, .4), (.3, .5, .4), .22, mat('#e8dcc0', 0, .5))
        put(Q.bones, (-.3, 0, .35), (.2, 0, .3), .25, 'bones')
    elif inside == 'lava':
        for q in range(9):
            rock(.13, mat('#1c1210', 0, .7, cracks=(4, '#ff6a10', 8, .1)), q, 2, loc=(.5 * math.cos(q * 2.4), .3 * math.sin(q * 2.4) - .2, .3 + .08 * q))


def wraith(c='#1c2430', g='#60ffd0', crown_=False, weapon=None, S=1.0, ragged=.75, hood_=True):
    b = mat('#cfc4a4', 0, .5, '#8a7c5c', 5, bump=[('noise', 12, .3)])
    A = body(b, .95, 1, thin=True, pose='claw' if not weapon else 'ready', hands=False)
    robe(A, c, None, g, flare=.5, ragged=ragged, cr=False, seed=2)
    fingers(A, b, .022, .14, 4, b, .07)
    if hood_:
        cowl(A, c, g, .4, '#5a6470')
    else:
        skullhead(A, b, .27, g)
    if crown_:
        put(G.crown, (A['top'].x, A['top'].y - .02, A['top'].z + .34), (.1, 0, 0), .24, crown_, 7, .7)
    if weapon:
        weapon(A)
    for q in range(7):
        a = q * 1.9
        P = spline([(.4 * math.cos(a), .3 * math.sin(a), .12), (.55 * math.cos(a + .6), .35 * math.sin(a + .6), -.12), (.35 * math.cos(a + 1.3), .3 * math.sin(a + 1.3), -.34), (.5 * math.cos(a + 1.8), .3, -.55)], 18)
        tube(P, lambda t: .05 * math.sin(math.pi * (.1 + .9 * t)) + .002, mat(c, 0, .5, trans=.5, emit=g, emit_s=.05, dirt=0), 8)
    point((0, -.9, .2), 14, g)
    return A


def dragon(m, belly, wingm=None, eye='#ffd020', horn='#d8c8a0', S=1.0, neck=1.0, spines=True, breath=None, legs4=True, span=1.6, headh='back'):
    """Head-on three-quarter dragon: coiled neck, wings up, tail around."""
    c = Clay((-1.5, -1.3, -.05), (1.5, 1.35, 2.75), 165, .1)
    c.ball((0, .3, .95), (.5, .7, .55)).ball((0, -.1, 1.1), (.42, .42, .5)).ball((0, .75, .8), (.38, .45, .42))
    NK = [(0, -.2, 1.35), (.12, -.35, 1.85), (.05, -.32, 2.15), (-.05, -.62, 2.32)]
    c.path(NK, [.32, .2, .16, .17], n=16)
    TL = [(0, 1.0, .7), (.5, 1.1, .35), (1.05, .6, .14), (1.12, -.2, .12), (.8, -.75, .1)]
    c.path(TL, [.3, .2, .13, .08, .02], n=22)
    H = Vector((-.05, -.68, 2.34))
    c.ball(H, (.2, .24, .17)).limb(H + Vector((0, -.12, -.02)), H + Vector((0, -.5, -.1)), .14, .085, k=.06)
    c.limb(H + Vector((0, -.08, -.14)), H + Vector((0, -.42, -.27)), .085, .05, k=.03)
    for s in (-1, 1):
        c.limb(H + Vector((s * .05, -.2, .12)), H + Vector((s * .16, .0, .14)), .045, .04, k=.03)
        c.ball(H + Vector((s * .05, -.55, -.06)), .035, k=.03)
        c.limb((s * .36, -.1, 1.0), (s * .58, -.35, .62), .19, .12).limb((s * .58, -.35, .62), (s * .55, -.42, .16), .11, .075, k=.05).limb((s * .55, -.42, .14), (s * .57, -.62, .08), .085, .07, k=.04)
        c.ball((s * .42, .55, .62), (.22, .32, .32)).limb((s * .48, .4, .45), (s * .58, .15, .15), .12, .08).limb((s * .58, .15, .12), (s * .6, -.06, .07), .085, .07, k=.04)
    c.rough(.006, 9, 1)
    c.mesh(m)
    # belly plates
    for q in range(11):
        t = q / 10
        P = spline([(0, -.3, .62), (0, -.56, 1.05), (.06, -.55, 1.55), (.12, -.55, 1.85), (.03, -.58, 2.1)], 40)
        p = P[int(t * 39)]
        ball(.2 - .1 * t + (.05 if q < 5 else 0), belly, 22, 10, loc=(p[0], p[1] + .06, p[2]), scale=(1.1, .42, .42), rot=(.5, 0, 0))
    hm = mat(horn, .1, .35, tuple(x * .3 for x in srgb(horn)[:3]), 4, wear='#fff0d0', bump=[('grain', 7, .3)])
    e = made(horns, headh, hm, .12, .1, 1.05, .08)
    group(e, tuple(H))
    for s in (-1, 1):
        for q in range(3):
            cone(.03, 0, .16, hm, 6, loc=tuple(H + Vector((s * (.17 + .01 * q), .02 - q * .08, -.02 - q * .05))), rot=(-.9, s * 1.2, 0))
        ball(.038, glow(eye, 6), 14, 8, loc=tuple(H + Vector((s * .135, -.2, .06))))
    tm = mat('#f4ead0', 0, .3)
    for s in (-1, 1):
        for q in range(6):
            cone(.016, 0, .075 if q % 2 else .05, tm, 6, loc=tuple(H + Vector((s * (.055 + .012 * q), -.52 + q * .06, -.14 + .003 * q))), rot=(math.pi, 0, 0))
            cone(.014, 0, .055, tm, 6, loc=tuple(H + Vector((s * (.035 + .01 * q), -.46 + q * .055, -.24 + .012 * q))))
        for f in ((s * .57, -.64, .07), (s * .6, -.1, .06)):
            for q in (-1, 0, 1):
                tube(spline([Vector(f) + Vector((q * .06, 0, 0)), Vector(f) + Vector((q * .08, -.12, .02)), Vector(f) + Vector((q * .09, -.19, -.05))], 8), lambda t: .032 * (1 - .92 * t), hm, 7)
    if spines:
        P = spline([(-.05, -.5, 2.5), (.07, -.16, 2.18), (.12, -.12, 1.85), (0, .1, 1.55), (0, .5, 1.45), (0, .95, 1.05), (.5, 1.15, .55), (1.05, .6, .28), (1.12, -.2, .2)], 60)
        for q in range(0, len(P) - 3, max(2, len(P) // 20)):
            t = q / len(P)
            d = Vector(tuple(P[min(q + 2, len(P) - 1)] - P[q]))
            cone(.05 * (1 - .5 * t), 0, .22 * (1 - .55 * t), hm, 5, loc=tuple(P[q]), rot=(-.5 if t < .6 else 0, .3 if t > .6 else 0, 0))
    if wingm:
        for s in (-1, 1):
            wing(s, wingm, m, span, 1.25, 1.35, .25)
    if breath:
        flames(H + Vector((0, -.5, -.2)), .3, .07, breath, '#ffffff', 6, s=6)
        point(tuple(H + Vector((0, -.8, -.3))), 25, breath, .1)
    return H


def serpent(m, belly, hoodm=None, eye='#ffd020', tongue=True, crown_=None):
    c = Clay((-1.3, -1.0, -.05), (1.3, 1.0, 2.5), 150, .06)
    P = [(1.1, .1, .12), (.9, .65, .14), (0, .8, .2), (-.85, .4, .22), (-.75, -.45, .24), (.1, -.7, .3), (.75, -.2, .42), (.45, .4, .6), (-.25, .4, .78), (-.4, -.05, 1.05), (-.05, -.1, 1.5), (0, -.05, 1.9), (0, -.32, 2.12)]
    c.path(P, [.03, .1, .17, .2, .22, .22, .22, .21, .2, .19, .17, .14, .14], n=80, k=.03)
    if hoodm:
        c.ball((0, .02, 1.82), (.44, .09, .46), k=.08)
    H = Vector((0, -.42, 2.15))
    c.ball(H, (.17, .24, .115)).limb(H, H + Vector((0, -.26, -.03)), .11, .07)
    c.rough(.004, 9, 1)
    c.mesh(m)
    S = spline([(-.4, -.2, .98), (-.22, -.24, 1.28), (-.05, -.23, 1.5), (0, -.16, 1.78), (0, -.16, 1.95), (0, -.3, 2.04)], 26)
    for q, p in enumerate(S):
        ball(.15 - .045 * q / len(S), belly, 20, 8, loc=(p[0], p[1] + .05, p[2]), scale=(1.05, .55, .3), rot=(.25, 0, 0))
    for s in (-1, 1):
        ball(.036, glow(eye, 5), 14, 8, loc=(s * .12, -.56, 2.2))
        cone(.018, 0, .14, mat('#f4ead0', 0, .3), 6, loc=(s * .045, -.68, 2.08), rot=(math.pi, 0, 0))
        if hoodm:
            ball(.1, glow(eye, 1.2), 20, 10, loc=(s * .22, -.07, 1.86), scale=(1, .2, 1.3))
    if tongue:
        for s in (-1, 1):
            tube(spline([(0, -.7, 2.08), (0, -.88, 2.03), (s * .06, -1.0, 2.06)], 10), .012, mat('#c02040', 0, .3), 6)
    if crown_:
        put(G.crown, (0, -.36, 2.36), (-.1, 0, 0), .25, crown_, 7, .8)


def gazer(m, iris='#a040ff', n=8, lid=None, tent=True):
    c = Clay((-1.0, -1.0, -1.0), (1.0, 1.0, 1.0), 100, .08)
    c.ball((0, 0, 0), .72).ball((0, -.62, .06), .44, sub=True, k=.08).limb((-.36, -.72, -.42), (.36, -.72, -.42), .1, .1, sub=True, k=.05)
    c.rough(.02, 7, 2)
    c.mesh(m)
    ball(.46, mat('#f0e8e0', 0, .08, '#c08080', 7, (.5, .75), coat=1, dirt=.3), loc=(0, -.36, .07))
    lathe([(0, -.03), (.2, -.02), (.24, .02), (0, .03)], glow(iris, 2.4), 40, 'Y', loc=(0, -.81, .07))
    ball(.1, mat('#040206', 0, .05, dirt=0), loc=(0, -.82, .07), scale=(.45, .5, 1.5))
    teeth(9, .34, -.66, -.52, .15, .032, True, .16)
    teeth(9, .34, -.66, -.3, .13, .03, False, .16)
    for q in range(n):
        a = math.pi * (.06 + .88 * q / (n - 1))
        d = Vector((math.cos(a), .1 * math.sin(q * 3), math.sin(a)))
        P = spline([d * .62, d * .95 + Vector((.12 * math.sin(q * 2.2), -.08, .04)), d * 1.22 + Vector((.1 * math.cos(q * 1.7), -.2, .1))], 16)
        tube(P, lambda t: .075 * (1 - .45 * t), m, 9)
        e = Vector(tuple(P[-1]))
        ball(.095, mat('#f0e8e0', 0, .08, coat=1, dirt=.2), 18, 10, loc=tuple(e))
        ball(.05, glow(iris, 3), 12, 8, loc=tuple(e + Vector((0, -.07, 0))), scale=(1, .6, 1))
    if tent:
        for q in range(7):
            a = TAU * q / 7
            tube(spline([(.35 * math.cos(a), .3 * math.sin(a), -.55), (.45 * math.cos(a + .4), .35 * math.sin(a + .4), -.95), (.3 * math.cos(a + 1.1), .3 * math.sin(a + 1.1), -1.35), (.42 * math.cos(a + 1.6), .3 * math.sin(a + 1.6), -1.6)], 22), lambda t: .085 * (1 - .92 * t), m, 9)


def shellback(m, legm, eye='#ff6020', claw=True, horn=None, n=4, mark=None):
    """Crabs and scarabs."""
    c = Clay((-1.0, -.9, .1), (1.0, .9, 1.2), 100, .05)
    c.ball((0, .05, .6), (.72, .6, .42)).ball((0, -.5, .52), (.34, .24, .2))
    c.box((0, .1, 1.0), (.012, .9, .4), .005, sub=True, k=.05)
    c.box((0, 0, .3), (2, 2, .1), sub=True, k=.1)
    c.rough(.01, 6, 3)
    c.mesh(m)
    for s in (-1, 1):
        for q in range(n):
            y = -.25 + q * .24
            tube(spline([(s * .5, y, .5), (s * .88, y - .06 + q * .06, .78), (s * 1.12, y - .1 + q * .13, .42), (s * 1.2, y - .1 + q * .17, .02)], 18), lambda t: .07 * (1 - .82 * t), legm, 8)
        ball(.05, glow(eye, 5), 14, 8, loc=(s * .14, -.72, .64))
        if claw:
            tube(spline([(s * .42, -.4, .5), (s * .8, -.6, .62), (s * .74, -.95, .6)], 14), lambda t: .1, legm, 10)
            cl = Clay((-1.3, -1.6, .2), (1.3, -.7, 1.1), 80, .04)
            cl.ball((s * .72, -1.05, .62), (.2, .24, .16)).path([(s * .84, -1.18, .62), (s * .86, -1.4, .66), (s * .7, -1.54, .66)], [.09, .07, .02], n=8).path([(s * .6, -1.18, .6), (s * .52, -1.34, .6), (s * .58, -1.48, .62)], [.07, .05, .015], n=8)
            cl.mesh(m)
    if horn:
        tube(spline([(0, -.68, .62), (0, -1.0, .8), (0, -1.02, 1.2)], 18), lambda t: .09 * (1 - .85 * t), horn, 10)
        for s in (-1, 1):
            tube(spline([(0, -1.02, 1.08), (s * .14, -1.05, 1.22), (s * .18, -1.02, 1.36)], 10), lambda t: .04 * (1 - .9 * t), horn, 8)
    if mark:
        gem(.16, .06, glow(mark, 1.6), 6, loc=(0, -.12, 1.0), rot=(-HALF + .3, 0, 0))


def myconid(capc, body_c, g=None, spots=None, S=1.0, big=False):
    m = mat(body_c, 0, .7, tuple(x * .6 for x in srgb(body_c)[:3]), 4, bump=[('grain', 6, .5), ('noise', 9, .3)])
    c = Clay((-1.0, -.7, -.05), (1.0, .7, 1.7), 105, .1)
    c.limb((0, 0, .35), (0, 0, 1.2), .36, .24).ball((0, -.05, .55), (.4, .36, .36))
    for s in (-1, 1):
        c.limb((s * .3, 0, .95), (s * .62, -.12, .6), .1, .09).limb((s * .62, -.12, .6), (s * .66, -.4, .5), .09, .11)
        c.limb((s * .2, 0, .4), (s * .27, -.08, .06), .15, .15)
        c.ball((s * .13, -.31, .86), (.08, .1, .07), sub=True, k=.03)
    c.ball((0, -.34, .64), (.15, .1, .04), sub=True, k=.03)
    c.mesh(m)
    eyes(.13, -.29, .86, .058, g or '#ffd060', 5, False)
    kw = {'emit': g, 'emit_s': .09} if g else {}
    cm = mat(capc, 0, .35, tuple(x * .45 for x in srgb(capc)[:3]), 3, coat=.5, bump=[('noise', 8, .2)], **kw)
    R = .82 if not big else 1.0
    lathe([(0, .5), (.35 * R, .44), (.75 * R, .2), (R, -.12), (.94 * R, -.2), (.4 * R, -.05), (0, -.04)], cm, 56, smooth=80, loc=(0, .06, 1.34), rot=(-.1, .08, 0))
    if spots:
        rnd = random.Random(3)
        for q in range(15):
            a, e = rnd.uniform(0, TAU), rnd.uniform(.25, 1.25)
            ball(rnd.uniform(.05, .11), mat(spots, 0, .5, **({'emit': g, 'emit_s': 1.6} if g else {})), 14, 8, loc=(.84 * R * math.cos(a) * math.sin(e), .84 * R * math.sin(a) * math.sin(e), 1.33 + .5 * math.cos(e)), scale=(1, 1, .5))
    for q in range(3):
        put(Q.mushrooms, (-.5 + q * .5, .1, .05), (0, 0, q), .16, capc, body_c, g, None)


def treant(bark, leafc, g='#a0ff40', S=1.0, em=None, dead=False):
    B = mat(bark, 0, .85, tuple(x * .45 for x in srgb(bark)[:3]), 4, stretch=(1, 1, .3), bump=[('grain', 4, .9), ('plates', 5, .5, (1, 1, .4))], wear=tuple(min(1, x * 2.2 + .03) for x in srgb(bark)[:3]))
    c = Clay((-1.4, -.8, -.05), (1.4, .8, 2.3), 135, .1)
    c.limb((0, 0, .5), (0, 0, 1.7), .34, .3).ball((0, 0, 1.75), (.36, .32, .3))
    for s in (-1, 1):
        c.path([(s * .3, 0, 1.6), (s * .75, -.05, 1.5), (s * .95, -.25, 1.0), (s * .9, -.5, .65)], [.17, .15, .13, .12], n=14)
        c.path([(s * .16, 0, .6), (s * .3, -.05, .35), (s * .36, -.05, .05)], [.21, .19, .17], n=8)
        for q in range(3):
            c.limb((s * .36, -.05, .08), (s * (.36 + .3 * math.cos(q * 1.2 - 1.2)), -.05 - .32 * math.sin(q * .8 + .5), .03), .09, .03, k=.05)
        c.ball((s * .14, -.3, 1.72), (.085, .12, .06), sub=True, k=.03)
        c.limb((s * .04, -.32, 1.82), (s * .26, -.26, 1.86), .05, .035, k=.03)
        for q in range(4):
            c.limb((s * .9, -.5, .65), (s * (.78 + q * .1), -.62 - .05 * (q % 2), .36), .055, .015, k=.04)
    c.limb((0, -.3, 1.72), (0, -.42, 1.52), .05, .07, k=.05)
    c.ball((0, -.34, 1.36), (.16, .12, .06), sub=True, k=.04)
    c.d = c.d + .016 * np.sin(np.arctan2(c.Y, c.X) * 15 + 3 * np.sin(c.Z * 4))
    c.mesh(B)
    eyes(.14, -.29, 1.72, .05, g, 6, False)
    ends = []
    for q in range(8):
        a = TAU * q / 8 + .2
        e = (.75 * math.cos(a), .45 * math.sin(a), 2.45 + .18 * math.sin(q * 2.3))
        tube(spline([(.15 * math.cos(a), .12 * math.sin(a), 1.95), (.45 * math.cos(a), .3 * math.sin(a), 2.15), e], 14), lambda t: .09 * (1 - .85 * t), B, 8)
        ends.append((e, .9))
    if not dead:
        Q.foliage(leafc, ends + [((0, 0, 2.55), 1.2), ((.85, 0, 1.7), .5), ((-.85, 0, 1.7), .5)], .32, 5, em, .4, n=110, leaf_s=.12)


# ------------------------------------------------------------------ the bestiary
def P_(fn, turn=.3, tilt=.04, **kw):
    return dict(fn=fn, turn=turn, tilt=tilt, **kw)


BONE = lambda: mat('#dccfae', 0, .5, '#9a8862', 5, wear='#fff8e0', bump=[('noise', 12, .35)])
OLDBONE = lambda: mat('#a89a78', 0, .6, '#5f5238', 4, wear='#e8dcb8', bump=[('noise', 12, .5)])


def goblin(c='#74904a', gear='dagger', w=1.0, sh=True, cloth='#6a4426', hat=None, bulk=1.0, scale=1.0, eye='#ffc020', strap=True):
    m = skin(c, bump=.5)
    A = body(m, .95 * w, .88 * bulk, .4 if bulk > 1.1 else .18, 1.12, .92, 'ready' if gear not in ('sling', 'hex', 'none') else ('archer' if gear == 'sling' else 'cast' if gear == 'hex' else 'claw'), .45, sh=1.45, lh=.66, st=1.35, armlen=1.05)
    fingers(A, m, .029, .1, 3, mat('#2c2418', 0, .4), .06)
    face('goblin', A, m, 1.38, eye, 3)
    loin(A, cloth, .34)
    y = A['chest'].y + .2 * A['b']
    lt = G.leather()
    if strap:
        for q in (0, 1):
            ring(.33 * w ** .8 * bulk ** .5, .03, lt, 50, 8, rot=(HALF, .85 if q == 0 else .7, 0), flat=1.7, loc=(0, y, 1.08 + .01 * q), scale=(1, 1, .72))
        ball(.045, tier('scrap')['m'], loc=(.03, y - .24 * bulk ** .8, 1.1), scale=(1, .5, 1))
    if sh:
        for s_, k in ((0, .37), (1, .3)):
            put(G.pauldron, tuple(A['sh'][s_] + Vector((.02 if s_ == 0 else -.02, 0, .02))), (0, 0, 0), k * bulk ** .4, tier('scrap'), 1, -1 if s_ == 0 else 1, 0.0, 0.0)
    bracer(A, lt, tier('scrap')['m'], .092 * bulk ** .3)
    if gear == 'dagger':
        hold(A, G.dagger, 1, (-.5, .45, 0), .56, (0, 0, 0), 'scrap')
    elif gear == 'sling':
        hold(A, lambda: G.bow('pine'), -1, (0, 0, math.pi - .35), .48, (0, -.03, 0))
    elif gear == 'hex':
        hold(A, lambda: G.staff(tier('thorn'), 'oak', 0), 1, (-.1, .15, 0), .56, (0, 0, .1))
        put(lambda: flames((0, 0, 0), .3, .1, '#80ff30', '#f0ffc0', 7), tuple(A['hand'][0] + Vector((-.03, -.08, .07))))
        put(Q.skull, tuple(A['top'] + Vector((0, .06, .5))), (-.2, 0, 0), .16, BONE())
        for q in range(5):
            put(Q.feather, tuple(A['top'] + Vector((-.16 + q * .08, .12, .5 - .03 * abs(q - 2)))), (.4, (q - 2) * .35, 0), .17, *(('#c84030', '#5a1c14') if q % 2 else ('#e8d8a0', '#5a4a2c')), 1)
    elif gear == 'axe':
        hold(A, G.battleaxe, 1, (-.5, .4, 0), .62, (0, 0, .1), 'scrap')
        hold(A, G.shield, -1, (0, 0, -.5), .36, (-.03, -.12, .02), 'bronze')
    if hat == 'crown':
        put(G.crown, tuple(A['top'] + Vector((0, 0, .42))), (.05, .12, 0), .31, 'scrap', 7, .7)
        cloak(A, '#7a1c1c', 1.2, .6, 3)
    elif hat == 'pot':
        put(lambda: lathe([(0, .42), (.3, .36), (.44, .1), (.46, -.1), (.5, -.12), (.5, -.16), (.42, -.14)], tier('scrap')['m'], 26, smooth=30), tuple(A['top'] + Vector((0, .03, .4))), (-.1, .14, 0), .56)
    return A


def bandit(c='#4a3a2c', weapon='sword', tn='iron', eye='#ffffff', cloakc='#2c2420', mask=True, hoodc=None, body_='leather', w=1.0, b=1.0, offhand=None):
    cl = mat('#4a4038', 0, .8, bump=[('weave', 30, .3)])
    A = body(cl, w, b, 0, .95, 1, 'archer' if weapon == 'bow' else 'ready')
    H, k = G.hide_mats(body_)
    put(G.tunic, (0, 0, 1.3), (0, 0, 0), (.47 * w, .46 * b, .43), H, min(k, 1))
    cowl(A, hoodc or c, eye, .35, '#6a5a40')
    cloak(A, cloakc, 1.3, .5, 2)
    bracer(A, G.leather(), tier(tn)['m'])
    greave(A, G.leather(), None)
    if weapon == 'sword':
        hold(A, G.sword, 1, (-.6, .45, 0), .44, (0, 0, .02), tn)
    elif weapon == 'daggers':
        hold(A, G.dagger, 1, (-.6, .6, 0), .46, (0, 0, 0), tn)
        hold(A, G.dagger, -1, (-.6, -.6, 0), .46, (0, 0, 0), tn)
    elif weapon == 'scimitar':
        hold(A, G.scimitar, 1, (-.6, .45, 0), .46, (0, 0, .02), tn)
    elif weapon == 'axe':
        hold(A, G.battleaxe, 1, (-.5, .35, 0), .56, (0, 0, .1), tn)
    elif weapon == 'bow':
        hold(A, lambda: G.bow('yew'), -1, (0, 0, math.pi - .35), .55, (0, -.03, 0))
    elif weapon == 'staff':
        hold(A, lambda: G.staff(tier(tn), 'corrupted', 2), 1, (-.1, .1, 0), .62, (0, 0, .05))
    if offhand:
        hold(A, G.shield, -1, (0, 0, -.5), .36, (-.04, -.1, .0), offhand)
    return A


def cultist(c, g, st, tn, weapon=True, trim='#a88a48'):
    b = skin('#a89888')
    A = body(b, 1, .95, pose='cast', thin=True)
    robe(A, c, trim, g, seed=3)
    cowl(A, c, g, .36, trim)
    fingers(A, b, .024, .09)
    if weapon:
        hold(A, lambda: G.staff(tier(tn), 'corrupted' if tn != 'sun' else 'maple', st), 1, (-.08, .08, 0), .66, (0, 0, .1))
    put(lambda: flames((0, 0, 0), .34, .1, g, '#ffffff', 7), tuple(A['hand'][0] + Vector((-.02, -.08, .06))))
    point(tuple(A['hand'][0] + Vector((0, -.25, .2))), 8, g)
    return A


def skeleton(m=None, g='#ff5020', weapon='sword', tn='iron', helm_=None, shield_=None, armor=None, cloakc=None, w=1.0, hood_=None, horned=False):
    m = m or BONE()
    A = body(m, 1.0 * w, 1, thin=True, pose='archer' if weapon == 'bow' else 'ready', rough=0)
    if not armor:
        ribs(A, m)
    skullhead(A, m, .29, g, 'horned' if horned else 'man')
    fingers(A, m, .018, .09)
    loin(A, '#4a3428', .4)
    if armor:
        plates(A, armor[0], armor[1])
        greave(A, tier(armor[0])['m'], tier(armor[0])['t'])
        bracer(A, tier(armor[0])['m'], tier(armor[0])['t'], .085)
    if helm_:
        helm_on(A, *helm_, .345)
    if hood_:
        cowl(A, hood_, None, .4)
    if cloakc:
        cloak(A, cloakc, 1.35, .7, 5)
    if weapon == 'sword':
        hold(A, G.sword, 1, (-.6, .45, 0), .45, (0, 0, .02), tn)
    elif weapon == 'greatsword':
        hold(A, G.greatsword, 1, (-.5, .35, 0), .52, (0, 0, .05), tn)
    elif weapon == 'bow':
        hold(A, lambda: G.bow('oak'), -1, (0, 0, math.pi - .35), .55, (0, -.03, 0))
    if shield_:
        hold(A, G.shield, -1, (0, 0, -.5), .38, (-.05, -.1, .02), *shield_)
    return A


def undead(c='#7a8a6a', eye='#c0ff60', wrap=False, weed=False, bulk=.9, claw=True, cloth='#4a4034', pose='claw'):
    m = skin(c, '#4a3a34', .6, .7, sc=5)
    A = body(m, .95, bulk, 0, .85, .9, pose, .3, rough=.012, armlen=1.08)
    face('zombie', A, m, 1.05, eye, hair='#2a2620' if not wrap else None)
    fingers(A, m, .023, .11, 4, mat('#3a3024', 0, .5) if claw else None, .07)
    loin(A, cloth, .55)
    if wrap:
        wm = mat('#c8b488', 0, .85, '#8a7448', 5, bump=[('weave', 34, .5)])
        for i in (0, 1):
            for a, b, r in ((A['sh'][i], A['elbow'][i], .1), (A['elbow'][i], A['hand'][i], .085), (Vector((A['knee'][i].x * .85, 0, .85)), A['knee'][i], .125), (A['knee'][i], A['foot'][i] + Vector((0, .2, .06)), .095)):
                for q in range(6):
                    p = a.lerp(b, (q + .3) / 6)
                    ring(r * (1.02 - q * .02), .024, wm, 24, 6, loc=tuple(p), rot=tuple(((b - a).to_track_quat('Y', 'Z').to_matrix().to_4x4() @ Matrix.Rotation(.3 * (-1) ** q, 4, 'X')).to_euler()), flat=1.8)
        for q in range(8):
            ring(.27, .03, wm, 40, 6, loc=(0, A['chest'].y + .2, 1.05 + q * .06), rot=(HALF + .2 * (-1) ** q, .12 * (-1) ** q, 0), scale=(1.05, 1, .8), flat=1.8)
        for q in range(5):
            ring(.2, .026, wm, 30, 6, loc=tuple(A['top'] + Vector((0, -.02, .0 + q * .075 + (.06 if q > 1 else 0)))), rot=(HALF + .2 * (-1) ** q, .15 * (-1) ** q, 0), flat=1.8)
    if weed:
        wm = mat('#3f6a3a', 0, .4, coat=.6)
        rnd = random.Random(3)
        for q in range(16):
            i = q % 2
            p = (A['sh'][i] if q % 4 < 2 else A['chest']) + Vector((rnd.uniform(-.12, .12), -.05, rnd.uniform(-.05, .08)))
            tube(spline([p, p + Vector((rnd.uniform(-.06, .06), -.1, -.15)), p + Vector((rnd.uniform(-.1, .1), -.06, -.45))], 12), lambda t: .024 * (1 - .7 * t), wm, 6, flat=.4)
    return A


def brute(kind, c, c2=None, w=1.35, b=1.4, belly=.5, hunch=.3, weapon=None, tn='iron', armor=None, eye='#ffb020', hairc=None, beard=None, horn=None, cloth='#5a4028', S=1.1, moss=None, pose='ready', arml=1.0, legs=1.0, cr=None, hm=None, bl=.4):
    m = skin(c, c2, .55, .5, **({'cracks': cr} if cr else {}))
    A = body(m, w, b, belly, 1.15, legs, pose, hunch, armlen=arml, rough=.008)
    face(kind, A, m, S, eye, hair=hairc, beard=beard, horns=horn, hm=hm, bl=bl)
    fingers(A, m, .036, .11, 4, mat('#3a3028', .1, .5), .06)
    loin(A, cloth, .45)
    if armor:
        plates(A, armor[0], armor[1], armor[2] if len(armor) > 2 else True, True, .44)
        bracer(A, tier(armor[0])['m'], tier(armor[0])['t'], .115)
    if moss:
        mm = mat(moss, 0, .95, bump=[('noise', 20, 1)], sheen=.5)
        rnd = random.Random(5)
        for q in range(22):
            s = rnd.choice((-1, 1))
            p = A['sh'][0 if s < 0 else 1] + Vector((-s * rnd.uniform(-.05, .3), rnd.uniform(-.05, .16), rnd.uniform(.02, .12)))
            rock(rnd.uniform(.05, .1), mm, q, 2, .5, facets=False, loc=tuple(p))
    if weapon == 'club':
        w_ = mat('#5a4028', 0, .8, '#2f2014', 4, bump=[('grain', 4, .8)], wear='#a88050')
        def club():
            tube(spline([(0, 0, -.5), (.02, 0, .4), (-.03, 0, 1.4), (0, 0, 2.0)], 24), lambda t: .07 + .17 * t ** 1.4, w_, 14)
            for q in range(9):
                a = q * 2.1
                cone(.045, 0, .22, tier('iron')['m'], 6, loc=(.18 * math.cos(a), .18 * math.sin(a), 1.2 + q * .08), rot=(-1.4 * math.sin(a), 1.4 * math.cos(a), 0))
        hold(A, club, 1, (-.7, .5, 0), .5)
    elif weapon == 'axe':
        hold(A, G.battleaxe, 1, (-.55, .4, 0), .72, (0, 0, .1), tn)
    elif weapon == 'hammer':
        hold(A, G.warhammer, 1, (-.55, .4, 0), .78, (0, 0, .1), tn)
    elif weapon == 'sword':
        hold(A, G.greatsword, 1, (-.55, .4, 0), .55, (0, 0, .05), tn)
    return A


def demon(c, g='#ffb020', wings=True, w=1.2, b=1.2, horn='up', S=1.1, cr=None, weapon=None, tn='ember', small=False, hs=1.0, tail=True):
    m = mat(c, .05, .45, tuple(x * .4 for x in srgb(c)[:3]), 3, bump=[('noise', 9, .5), ('scales', 14, .25)], wear=tuple(min(1, x * 2 + .04) for x in srgb(c)[:3]), wear_amt=.6, sss=.05, **({'cracks': cr} if cr else {}))
    A = body(m, w, b, 0 if not small else .3, 1.05, 1, 'claw' if not weapon else 'ready', .15 if not small else .4, rough=.006)
    face('demon', A, m, S, g, 7, horns=horn, hs=hs)
    cl = mat('#1c1412', .2, .3, wear='#c0a890')
    fingers(A, m, .032, .11, 4, cl, .12)
    for i in (0, 1):
        claws(A['foot'][i], (0, -1, -.1), cl, 3, .13, .03, .05)
    loin(A, '#2c1a18', .4)
    if wings:
        for s in (-1, 1):
            wing(s, mat(c, 0, .5, tuple(x * .3 for x in srgb(c)[:3]), 3, sss=.3, sss_col='#ff4020', bump=[('noise', 7, .3)]), m, 1.15, 1.0, 1.42, .16)
    if tail:
        tube(spline([(0, .16, .95), (.2, .4, .6), (.6, .45, .35), (.85, .3, .65)], 26), lambda t: .07 * (1 - .8 * t), m, 10)
        plate([(0, .16), (.09, -.04), (0, 0), (-.09, -.04)], .03, m, .01, 1, loc=(.86, .29, .68), rot=(0, .4, 0))
    if weapon == 'sword':
        hold(A, G.greatsword, 1, (-.55, .4, 0), .56, (0, 0, .05), tn)
    elif weapon == 'fork':
        hold(A, lambda: G.staff(tier(tn), 'corrupted', 2), 1, (-.1, .1, 0), .6)
    return A


def golem(c, g, tn='iron', kind='stone', w=1.45, b=1.35, crystal_=False, seed=1):
    core_ = mat(c, 0, .6, cracks=(2.4, g, 3, .06))
    A = body(core_, w, b * .8, 0, 1.2, 1.15, 'ready', .2, neck=False, rough=0, armlen=1.05)
    m = mat(c, 0 if kind == 'stone' else .7, .8 if kind == 'stone' else .35, tuple(x * .5 for x in srgb(c)[:3]), 3, wear=tuple(min(1, x * 1.9 + .05) for x in srgb(c)[:3]), bump=[('noise', 8, .5)], cracks=(1.3, g, 1.6, .018))
    rocks_on(A, m, .17, seed)
    p = A['top']
    rock(.2, m, seed + 5, 3, .15, flat=(1, 1, 1.05), loc=(p.x, p.y - .08, p.z + .02))
    eyes(.075, p.y - .27, p.z + .05, .036, g, 8, False)
    if crystal_:
        for q in range(8):
            s = -1 if q % 2 else 1
            crystal(.06, .42 - .03 * (q % 3), mat(g, 0, .06, trans=.4, coat=1, emit=g, emit_s=.7), 6, .4, q, loc=(s * (.16 + .1 * (q // 2)), .06, 1.52), rot=(-.4, s * (.2 + .25 * (q // 2)), 0))
    for i in (0, 1):
        rock(.17, m, seed + 9 + i, 2, .15, loc=tuple(A['hand'][i]))
    return A


def elemental(kind):
    if kind == 'ember':
        m = mat('#2c1c18', 0, .8, wear='#8a5038', cracks=(2.4, '#ff6a10', 6, .055))
        A = golem_float(m, '#ff7a18')
        flames(A['top'] + Vector((0, 0, .0)), .7, .2, '#ff6a10', '#ffe070', 13, 1, 6)
        for i in (0, 1):
            flames(A['hand'][i], .34, .1, '#ff6a10', '#ffd060', 8, i, 6)
            flames(A['sh'][i] + Vector((0, 0, .1)), .34, .1, '#ff6a10', '#ffd060', 7, 3 + i, 6)
        point((0, -.8, 1.4), 25, '#ff7020')
    elif kind == 'frost':
        m = mat('#a8d8f8', .1, .1, '#5a9ad8', 3, trans=.3, coat=1, wear='#ffffff', emit='#3080e0', emit_s=.08, bump=[('noise', 7, .3)])
        A = golem_float(m, '#c0f0ff', True)
        for q in range(9):
            a = TAU * q / 9
            crystal(.06, .5, m, 6, .5, q, loc=tuple(A['top'] + Vector((.12 * math.cos(a), .05 + .1 * math.sin(a), .1))), rot=(-.5 * math.sin(a), .5 * math.cos(a), 0))
    elif kind == 'storm':
        m = mat('#3a4a8a', .2, .3, '#1c2450', 3, wear='#c0d0ff', cracks=(2.0, '#a0c0ff', 6, .04))
        A = golem_float(m, '#c0e0ff')
        for q in range(7):
            a = TAU * q / 7
            P = [(.5 * math.cos(a), .4 * math.sin(a), 1.7)]
            rnd = random.Random(q)
            for k in range(6):
                P.append((P[-1][0] + rnd.uniform(-.16, .16) + .06 * math.cos(a), P[-1][1] - .04, P[-1][2] - rnd.uniform(.12, .26)))
            tube(P, lambda t: .018 * (1 - .7 * t), glow('#d0e4ff', 9), 6)
        point((0, -.8, 1.5), 20, '#90b0ff')
    else:
        m = mat('#7a705c', 0, .9, '#4a4438', 3, wear='#c8bca0', bump=[('noise', 7, .7)], cracks=(2.0, '#ffc040', 5, .05))
        A = golem_float(m, '#ffd060')
        for q in range(8):
            rock(.09, mat('#5a7a3a', 0, .95, bump=[('noise', 18, 1)]), q, 2, .5, facets=False, loc=(-.35 + q * .1, .05, 1.63 + .03 * (q % 2)))
    return A


def golem_float(m, g, cr=False):
    """A body of loose pieces hanging in the air."""
    A = {'top': Vector((0, -.05, 1.62)), 'hand': [Vector((-.62, -.32, .95)), Vector((.66, -.3, 1.0))], 'elbow': [Vector((-.6, -.02, 1.2)), Vector((.6, -.02, 1.22))], 'sh': [Vector((-.44, 0, 1.48)), Vector((.44, 0, 1.48))], 'foot': [], 'knee': [], 'chest': Vector((0, -.2, 1.35)), 'w': 1.2, 'b': 1.2}
    rnd = random.Random(4)
    R = lambda r, p, s: (crystal(r * .7, r * 2.6, m, 6, .4, s, loc=(p[0], p[1], p[2] - r), rot=(rnd.uniform(-.5, .5), rnd.uniform(-.7, .7), 0)) if cr else rock(r, m, s, 3, .2, loc=tuple(p), rot=(rnd.uniform(0, 3), 0, rnd.uniform(0, 3))))
    rock(.36, m, 11, 3, .15, flat=(1.15, .8, .95), loc=(0, 0, 1.34))
    rock(.24, m, 12, 3, .15, flat=(1.1, .9, .8), loc=(0, 0, .95))
    rock(.18, m, 13, 3, .15, loc=(0, -.08, 1.78))
    for i in (0, 1):
        R(.2, A['sh'][i], 14 + i)
        R(.13, A['elbow'][i], 16 + i)
        R(.17, A['elbow'][i].lerp(A['hand'][i], .55), 18 + i)
        R(.18, A['hand'][i], 20 + i)
    for q in range(16):
        t = q / 16
        a = q * 1.7
        R(.12 * (1 - t) + .035, (.3 * (1 - t * .6) * math.cos(a), .24 * math.sin(a) * (1 - t * .5), .75 - .72 * t), 30 + q)
    eyes(.07, -.27, 1.8, .036, g, 10, False)
    ball(.13, glow(g, 4), loc=(0, -.2, 1.34), scale=(1, .6, 1))
    A['top'] = Vector((0, -.05, 1.84))
    return A


def seraph(tn='celestial', g='#c0dcff', broken=False, weapon='sword', style=8, wings=True, featherc='#f0f0fa'):
    M = tier(tn)
    A = body(mat('#1c2034', .3, .4, cracks=(2, g, 5, .06)), 1.05, 1.0, pose='ready')
    plates(A, tn, style)
    helm_on(A, tn, style, .35)
    bracer(A, M['m'], M['t'])
    greave(A, M['m'], M['t'])
    loin(A, '#d8dcf0' if tn == 'celestial' else '#2c2440', .7, M['t'])
    ring(.34, .02, glow(g, 6), 60, 8, loc=tuple(A['top'] + Vector((0, .2, .3))))
    if wings:
        fm = mat(featherc, 0, .6, tuple(x * .6 for x in srgb(featherc)[:3]), 4, bump=[('grain', 12, .4)], sheen=.4, emit=g, emit_s=.06)
        for s in (-1, 1):
            wing(s, None, M['t'], 1.5 if not (broken and s > 0) else .8, 1.1, 1.45, .2, feathers=fm)
    if weapon == 'sword':
        hold(A, G.sword, 1, (-.55, .4, 0), .5, (0, 0, .03), tn)
    elif weapon == 'spear':
        hold(A, G.greatsword, 1, (-.3, .2, 0), .55, (0, 0, .05), tn)
    return A


def horror(c, g, n=12, mouth=True):
    m = mat(c, .1, .3, tuple(x * .4 for x in srgb(c)[:3]), 3, coat=.5, bump=[('noise', 7, .5), ('cells', 16, .3)], cracks=(2.0, g, 1.8, .03), wear=tuple(min(1, x * 2.2 + .05) for x in srgb(c)[:3]))
    cl = Clay((-1.0, -.9, .1), (1.0, .9, 2.2), 115, .12)
    cl.ball((0, 0, 1.1), (.55, .48, .7)).ball((0, -.1, 1.65), (.36, .34, .32)).ball((0, -.42, 1.05), (.2, .3, .42), sub=True, k=.08)
    cl.rough(.02, 6, 3)
    cl.mesh(m)
    tm = mat('#e8dcc0', 0, .3)
    for q in range(9):
        z = .72 + q * .085
        w = .2 * math.sin(math.pi * (q + .8) / 9.6)
        for s in (-1, 1):
            cone(.026, 0, .15, tm, 6, loc=(s * (w + .02), -.45, z), rot=(0, -s * HALF, 0))
    ball(.3, glow(g, 1.2), loc=(0, -.12, 1.05), scale=(.6, .6, 1.3))
    for x, z, r in ((0, 1.82, .075), (.16, 1.72, .05), (-.16, 1.72, .05), (.09, 1.6, .036), (-.09, 1.6, .036), (.25, 1.6, .03), (-.25, 1.6, .03)):
        ball(r, glow(g, 6), 14, 8, loc=(x, -.4 + abs(x) * .4, z))
    rnd = random.Random(7)
    for q in range(n):
        a = TAU * q / n + .2
        up = q % 3 == 0
        d = Vector((math.cos(a), math.sin(a) * .8, 0))
        r = rnd.uniform(.95, 1.3)
        z0 = 1.25 if up else .7
        P = [d * .38 + Vector((0, 0, z0)), d * .8 * r + Vector((0, -.08, z0 + (.35 if up else -.25))), d * 1.15 * r + Vector((0, -.15, z0 + (.75 if up else -.52))), d * (1.0 if up else 1.45) * r + Vector((0, -.2, z0 + (1.05 if up else -.62)))]
        tube(spline(P, 30), lambda t: .13 * (1 - .92 * t), m, 10)
    return m


def monsters():
    lm = lambda c, **k: skin(c, **k)
    D = {}
    A = D.__setitem__
    # Hearthmere Vale
    A('meadow_rat', P_(facing(lambda: beast(skin('#7a6a5a'), .72, .42, .95, .02, 'wolf', 'whip', '#ff5030', '#6a5a4a', hs=.95, leg=.7, fl=.05), .92), 0))
    A('thornback_boar', P_(facing(lambda: beast(skin('#5a4434'), .85, .62, 1.3, .02, 'boar', 'stub', '#ffb040', '#4a382a', '#8a7a5a', hs=1.25, leg=.85, fl=.08), .92), 0))
    A('goblin_scrapper', P_(lambda: goblin(hat='pot'), .3))
    A('scarecrow', P_(lambda: scarecrow(), .2))
    # Whisperwood
    A('grey_wolf', P_(facing(lambda: beast(skin('#6a6c74'), 1, .8, 1.02, .1, 'wolf', 'bush', '#ffd040', '#7a7e88', hs=1.05), .92), 0))
    A('woodland_spider', P_(lambda: spider(skin('#4a3a2c'), '#ff5030', None, None, hairc='#5a4836'), .35, .2))
    A('thornling', P_(lambda: thornling(), .25))
    A('moss_troll', P_(lambda: brute('troll', '#6a7a4a', '#3a4a2c', 1.3, 1.25, .5, .75, 'club', moss='#5a8a34', arml=1.2, eye='#ffe060'), .3))
    # Copperfang Hills
    A('goblin_slinger', P_(lambda: goblin('#8a9a54', 'sling', cloth='#4a5a2c'), .45))
    A('goblin_hexer', P_(lambda: goblin('#5a8468', 'hex', cloth='#5a2c5a', sh=False), .25))
    A('goblin_brute', P_(lambda: goblin('#647c3c', 'axe', 1.25, bulk=1.45), .3))
    A('cave_bat', P_(lambda: bat(), .15))
    A('copperback', P_(lambda: shellback(mat('#b86a34', .8, .35, '#4a8a70', 4, wear='#ffc890', bump=[('noise', 8, .4)]), mat('#6a4028', .3, .4), '#60ffb0', True, None), .4, .28))
    # Saltmarrow Coast
    A('reef_crab', P_(lambda: shellback(mat('#c84a2c', .1, .3, '#e89a50', 4, coat=.8, wear='#ffd0a0', bump=[('noise', 10, .5)]), mat('#b84428', .1, .35, coat=.6), '#fff080'), .4, .28))
    A('corsair', P_(lambda: bandit('#8a2420', 'scimitar', 'steel', '#ffffff', '#2c3a5a', hoodc='#8a2420'), .3))
    A('drowned_sailor', P_(lambda: undead('#5a8a80', '#80ffe0', weed=True, cloth='#2c4458'), .25))
    A('tide_siren', P_(lambda: siren(), .2))
    # The Drowned Barrows
    A('mire_slime', P_(lambda: slime('#50b840', '#70ff40'), .2, .15))
    A('barrow_skeleton', P_(lambda: skeleton(None, '#60ffb0', shield_=('bronze',)), .3))
    A('skeleton_archer', P_(lambda: skeleton(None, '#ffb040', 'bow', hood_='#4a3c2c'), .5))
    A('grave_ghoul', P_(lambda: undead('#8a8478', '#ff5040', bulk=.85), .25))
    A('mourning_wraith', P_(lambda: wraith(), .2))
    # Gallowmoor
    A('moor_bandit', P_(lambda: bandit(), .3))
    A('bandit_marksman', P_(lambda: bandit('#3a4a30', 'bow', 'steel', cloakc='#26301f'), .5))
    A('nightblade', P_(lambda: bandit('#20202c', 'daggers', 'steel', '#ff3040', '#14141c', body_='voidhide'), .25))
    A('gallows_hound', P_(facing(lambda: beast(skin('#2c2624'), 1, .82, .85, .08, 'hound', 'whip', '#ff4020', '#2a2422', '#6a5a4a', hs=1.05), .92), 0))
    A('headless_rider', P_(lambda: headless(), .25))
    # Stonewake Highlands
    A('stone_troll', P_(lambda: brute('troll', '#7a7a78', '#4a4a4c', 1.45, 1.45, .55, .7, 'club', arml=1.2, hairc='#3a3a3c'), .3))
    A('hill_giant', P_(lambda: brute('giant', '#b08a6a', '#7a5a44', 1.35, 1.35, .6, .1, 'club', beard='#7a4a24', hairc='#6a3c1c', cloth='#6a5034', eye='#c0e0ff', S=.95), .25, -.06))
    A('orc_raider', P_(lambda: brute('orc', '#6c7850', '#3f4a30', 1.2, 1.2, 0, .25, 'axe', 'iron', ('iron', 1, False), hairc='#1c1a18'), .3))
    A('orc_warlord', P_(lambda: brute('orc', '#5c6a44', '#343f28', 1.35, 1.35, 0, .2, 'axe', 'dragon', ('iron', 6), hairc='#1c1a18', horn='bull'), .3))
    A('cairn_golem', P_(lambda: golem('#7a766c', '#ffc040'), .25))
    # Sunscar Expanse
    A('sand_viper', P_(lambda: serpent(mat('#c89a58', .1, .35, '#7a4a28', 5, bump=[('scales', 12, .6)], coat=.4), mat('#f0dcb0', 0, .4), mat('#fff'), '#ff8020'), .3))
    A('tomb_scarab', P_(lambda: shellback(mat('#1f6a9a', .7, .18, '#1a8a7a', 2, wear='#ffd870', coat=1), mat('#c89a3c', 1, .3), '#ffb020', False, mat('#c89a3c', 1, .3, wear='#fff0a0'), 3, '#ffb020'), .4, .28))
    A('dune_mummy', P_(lambda: undead('#8a7a5a', '#ffd040', True, cloth='#b89a60'), .25))
    A('sun_priest', P_(lambda: cultist('#e0d0a8', '#ffb020', 3, 'sun', trim='#2a5fb0'), .25))
    A('sphinx_guard', P_(lambda: jackal(), .25))
    # Frostveil Reach
    A('frost_wolf', P_(facing(lambda: beast(skin('#b8ccdc'), 1.05, .85, 1.08, .1, 'wolf', 'bush', '#60d0ff', '#e0ecf8', hs=1.1), .92), 0))
    A('ice_troll', P_(lambda: brute('troll', '#8ab0c8', '#4a7090', 1.4, 1.4, .5, .7, 'club', arml=1.2, hairc='#e8f4ff', eye='#a0f0ff', cloth='#3a4a5a'), .3))
    A('frost_elemental', P_(lambda: elemental('frost'), .25))
    A('rime_revenant', P_(lambda: skeleton(mat('#b8d4e4', 0, .4, '#6a90b0', 5, wear='#fff'), '#70e0ff', 'greatsword', 'frost', ('frost', 6), None, ('frost', 6), '#2c4460'), .3))
    A('ice_drake', P_(lambda: dragon(mat('#7ab0d8', .15, .28, '#3a6090', 3, bump=[('scales', 10, .6)], coat=.6, wear='#ffffff'), mat('#d8ecf8', .1, .3), None, '#80f0ff', '#e0f4ff', headh='back'), .3, .0))
    # Gloomdeep
    A('myconid', P_(lambda: myconid('#8a3a6a', '#c8b8a8', '#ff80e0', '#ffc0f0'), .25, .12))
    A('spore_lurker', P_(lambda: myconid('#2a7a8a', '#6a8a88', '#40f0ff', '#b0ffff', big=True), .25, .12))
    A('crystal_spider', P_(lambda: spider(mat('#4a3a7a', .3, .2, '#2c2050', 3, coat=1, wear='#c0b0ff', bump=[('noise', 8, .3)]), '#c080ff', mat('#a080ff', .2, .1, emit='#8060ff', emit_s=.4), '#9060ff'), .35, .2))
    A('deep_gazer', P_(lambda: gazer(skin('#7a4a6a', '#3a2040')), .2))
    A('lamp_thrall', P_(lambda: thrall(), .25))
    # The Verdant Maw
    A('jungle_panther', P_(facing(lambda: beast(skin('#26242c'), 1.05, .78, .96, .08, 'cat', 'whip', '#a0ff40', '#22202a', hs=1.0, fl=.045), .92), 0))
    A('venomfang', P_(lambda: serpent(mat('#3a9a40', .1, .3, '#1c5a2c', 5, bump=[('scales', 12, .6)], coat=.6), mat('#e8f0a0', 0, .4), None, '#ffff40'), .3))
    A('rotwood_treant', P_(lambda: treant('#4a3c2c', '#5a7a2c', '#c0ff30'), .25))
    A('canopy_stalker', P_(lambda: lizardman(), .3))
    A('emerald_drake', P_(lambda: dragon(mat('#3a8a48', .15, .3, '#1c4a2c', 3, bump=[('scales', 10, .6)], coat=.5, wear='#c0ffb0'), mat('#d8c880', .1, .4), mat('#2c6a3a', 0, .5, sss=.3, sss_col='#80ff40'), '#ffe040'), .3, .0))
    # Cinderforge Caldera
    A('cinder_imp', P_(lambda: demon('#b83a20', '#ffe040', True, .9, .75, 'up', 1.3, small=True, weapon='fork'), .25))
    A('hellhound', P_(facing(lambda: beast(mat('#2c1a18', 0, .6, wear='#8a4a30', cracks=(2.6, '#ff6010', 4, .035), bump=[('noise', 9, .5)]), 1.05, .85, 1.05, .08, 'hound', 'whip', '#ffc020', None, '#5a2a1c', hs=1.15, es=7), .92), 0))
    A('magma_ooze', P_(lambda: slime('#ff6a18', '#ff5a08', 'lava'), .2, .15))
    A('fire_giant', P_(lambda: brute('giant', '#6a2c20', '#2c1410', 1.45, 1.45, .3, .1, 'sword', 'ember', ('ember', 6), beard='#ff7a20', eye='#ffe040', cr=(2.0, '#ff6a10', 2.6, .03), S=.95, cloth='#2c1a18'), .25, -.06))
    A('ember_elemental', P_(lambda: elemental('ember'), .25))
    A('pit_fiend', P_(lambda: demon('#8a1c1c', '#ffc020', True, 1.4, 1.4, 'curl', 1.15, (2.0, '#ff5010', 2.6, .03), 'sword', 'ember', hs=1.3), .25, -.04))
    # The Shattered City
    A('hollow_guard', P_(lambda: hollow('ancient', 7, '#ffc850', 'sword', 'ancient'), .3))
    A('clockwork_sentinel', P_(lambda: clockwork(), .25))
    A('regal_shade', P_(lambda: wraith('#4a2440', '#ff90d0', 'ancient'), .2))
    A('court_magister', P_(lambda: cultist('#3a2c6a', '#a090ff', 3, 'star', trim='#e0c070'), .25))
    A('storm_elemental', P_(lambda: elemental('storm'), .25))
    # Skyreach Isles
    A('star_stag', P_(facing(lambda: beast(mat('#6a7ad0', .1, .3, '#9a80e0', 2, runes=('#ffffff', 4, 7), coat=.5, fres=('#a0c0ff', .5)), 1, 1.0, .82, .5, 'stag', 'stub', '#ffffff', hs=1.1, leg=.75, extra=lambda P, S, f: group(made(horns, 'antler', mat('#f0e0b0', .4, .3, emit='#ffe0a0', emit_s=.8), 0, .06, .85), tuple(P + Vector((.02, 0, .1))), (0, 0, -HALF))), .92), 0))
    A('seraph_husk', P_(lambda: seraph(broken=True), .25))
    A('sky_wyvern', P_(lambda: dragon(mat('#8a90c8', .15, .3, '#4a4a8a', 3, bump=[('scales', 10, .6)], coat=.5, wear='#ffffff'), mat('#f0e8d0', .1, .4), mat('#6a70b8', 0, .5, sss=.3, sss_col='#a0b0ff'), '#fff080', '#f0e0b0', span=1.9), .3, .0))
    A('starbound_sentinel', P_(lambda: hollow('celestial', 8, '#a0d0ff', 'greatsword', 'star'), .3))
    A('dawn_construct', P_(lambda: golem('#d8c890', '#ffe080', kind='metal', crystal_=True, seed=4), .25))
    # The Abyssal Rift
    A('rift_crawler', P_(lambda: spider(mat('#2c1a3a', .2, .3, '#1a0c24', 3, coat=.6, cracks=(2.2, '#b040ff', 3, .035), wear='#a070d0'), '#ff60ff', mat('#1a0c24', .3, .3, wear='#9060c0'), None, mark='#c050ff'), .35, .2))
    A('void_gazer', P_(lambda: gazer(mat('#3a2450', .1, .35, '#1c1028', 3, coat=.5, cracks=(2.0, '#c050ff', 2.4, .03), bump=[('noise', 7, .4)], wear='#9a70d0'), '#ff40a0', 10), .2))
    A('abyssal_horror', P_(lambda: horror('#3a2a50', '#b050ff'), .2, .05))
    A('unwoven_knight', P_(lambda: hollow('abyssal', 9, '#c060ff', 'greatsword', 'abyssal'), .3))
    A('void_drake', P_(lambda: dragon(mat('#2c2040', .2, .28, '#160e22', 3, bump=[('scales', 10, .6)], coat=.6, wear='#a080e0', cracks=(2.0, '#a030ff', 6, .05)), mat('#6a4a9a', .2, .3), mat('#3a1c5a', 0, .5, sss=.3, sss_col='#a040ff', emit='#6010b0', emit_s=.12), '#ff60ff', '#b0a0d0'), .3, .0))
    return D


# ------------------------------------------------------------------ odd ones out
def scarecrow():
    st = mat('#c8a050', 0, .9, '#8a6a2c', 5, bump=[('grain', 9, .9)])
    A = body(mat('#6a5038', 0, .85, '#3f2e20', 4, bump=[('weave', 26, .5), ('noise', 5, .4)]), .95, .85, pose='claw', hands=False)
    p = A['top']
    c = Clay((-.4, -.4, -.4), (.4, .4, .5), 60, .08)
    c.ball((0, 0, .1), (.2, .2, .23))
    for s in (-1, 1):
        c.ball((s * .08, -.2, .13), (.045, .07, .05), sub=True, k=.02)
    c.mesh(mat('#c8a878', 0, .9, '#8f7448', 4, bump=[('weave', 30, .6)]), loc=tuple(p + Vector((0, 0, .06))))
    eyes(.08, p.y - .16, p.z + .19, .032, '#ff8020', 7, False)
    for q in range(5):
        tube([(p.x - .1 + q * .05, p.y - .205, p.z + .04 - .02 * abs(q - 2)), (p.x - .1 + q * .05, p.y - .205, p.z - .02 - .02 * abs(q - 2))], .008, mat('#1c1410', 0, .8), 6)
    put(G.wizard_hat, tuple(p + Vector((0, .02, .4))), (-.1, .1, .3), .32, dict(m=mat('#4a3a28', 0, .9, bump=[('weave', 30, .5)]), l=mat('#7a2c1c', 0, .8), t=st, g=st), 0)
    rnd = random.Random(2)
    for i in (0, 1):
        for q in range(16):
            a = A['hand'][i] - (A['hand'][i] - A['elbow'][i]) * .1
            d = (A['hand'][i] - A['elbow'][i]).normalized()
            tube([a, a + d * rnd.uniform(.15, .3) + Vector((rnd.uniform(-.1, .1), rnd.uniform(-.1, .1), rnd.uniform(-.1, .1)))], .012, st, 5)
        for q in range(12):
            a = A['foot'][i] + Vector((0, .2, .1))
            tube([a, a + Vector((rnd.uniform(-.14, .14), rnd.uniform(-.18, .1), -.14))], .012, st, 5)
    for q in range(20):
        a = rnd.uniform(0, TAU)
        b = p + Vector((.12 * math.cos(a), .12 * math.sin(a), -.08))
        tube([b, b + Vector((.16 * math.cos(a), .16 * math.sin(a), -.1))], .012, st, 5)
    loin(A, '#5a4a34', .35)
    hold(A, G.scimitar, 1, (-.8, .7, 0), .42, (0, 0, 0), 'iron')


def thornling():
    m = mat('#4a5a2c', 0, .7, '#2c3a1c', 4, bump=[('grain', 5, .7)], wear='#a0b870')
    A = body(m, .9, .8, pose='claw', thin=False, rough=.012)
    rnd = random.Random(4)
    for q in range(26):
        a = rnd.choice(A['sh'] + A['elbow'] + A['knee'] + [A['chest'], A['top']])
        b = rnd.choice(A['sh'] + A['elbow'] + A['hand'] + A['knee'] + [A['chest']])
        mid = (a + b) / 2 + Vector((rnd.uniform(-.2, .2), rnd.uniform(-.25, 0), rnd.uniform(-.1, .15)))
        P = spline([a, mid, b], 20)
        tube(P, .025, m, 7)
        for j in range(3, 18, 4):
            cone(.018, 0, .09, mat('#8a6a3a', 0, .5), 5, loc=tuple(P[j]), rot=(rnd.uniform(-1.5, 1.5), rnd.uniform(-1.5, 1.5), 0))
    p = A['top'] + Vector((0, 0, .1))
    Q.flower(tuple(p + Vector((0, -.08, .06))), '#d02a50', .34, None, 9, '#2c1410')
    eyes(.06, p.y - .22, p.z + .08, .03, '#ffff60', 7, False)
    for q in range(8):
        a = -1.2 + q * .35
        Q.leaf(tuple(p + Vector((0, .06, 0))), (0, a, 0), '#5a8a30', .5, .4)
    fingers(A, m, .022, .13, 3, mat('#8a6a3a', 0, .5), .1)


def bat():
    m = skin('#4a3440')
    c = Clay((-.6, -.6, -.7), (.6, .6, .7), 80, .07)
    c.ball((0, 0, 0), (.27, .24, .33)).ball((0, -.12, .36), (.19, .18, .18)).limb((0, -.25, .33), (0, -.32, .29), .07, .06)
    for s in (-1, 1):
        c.limb((s * .1, 0, -.28), (s * .14, -.08, -.48), .05, .03)
    hair(c.mesh(m), '#5a4250', .07, 5000, 1, (0, .02, -.06))
    for s in (-1, 1):
        plate(spline([(0, 0), (.13, .1), (.1, .4), (-.04, .16)], 20, True), .025, m, .006, 1, loc=(s * .1, -.04, .46), rot=(0, s * .25, s * .3))
        wing(s, mat('#5a3444', 0, .5, '#2c1a24', 3, sss=.3, sss_col='#ff5040'), m, 1.1, .7, .08, .05)
        cone(.016, 0, .09, mat('#fff4e0', 0, .3), 6, loc=(s * .04, -.35, .27), rot=(math.pi, 0, 0))
    eyes(.075, -.27, .4, .04, '#ff4030', 6, False)


def siren():
    sk = skin('#7ac0b8', '#3a7a88')
    c = Clay((-1.0, -.8, -.05), (1.2, .9, 2.0), 125, .07)
    c.path([(0, 0, 1.1), (0, .05, .8), (.1, .15, .4), (.55, .2, .2), (.95, 0, .35)], [.22, .24, .2, .13, .05], n=22)
    c.mesh(mat('#2a7a8a', .3, .25, '#1c4a6a', 4, bump=[('scales', 12, .7)], coat=.8, wear='#b0fff0'))
    for s in (-1, 1):
        plate(spline([(0, 0), (.3, .3 * s + .1), (.5, .42 * s + .1), (.34, .1 * s)], 24, True)[::s], .03, mat('#40b0a8', .1, .3, sss=.3, emit='#30e0d0', emit_s=.2), .008, 1, loc=(.9, 0, .32), rot=(0, -.5, 0))
    A = body(sk, .85, .8, pose='cast', rough=0)
    A['mesh'].hide_render = False
    # hide the legs under the tail by cutting them away
    b = A['mesh'].modifiers.new('cut', 'BOOLEAN')
    bx = box((3, 3, 1.0), None, 0, loc=(0, 0, .42))
    bx.hide_render = True
    bx['noframe'] = 1
    b.object, b.operation = bx, 'DIFFERENCE'
    face('zombie', A, sk, .95, '#80fff0', 6, hair='#1c5a5a')
    fingers(A, sk, .022, .1, 4, mat('#c0fff0', 0, .3), .06)
    robe_top = mat('#3a5a7a', 0, .7, bump=[('weave', 30, .3)])
    ring(.25, .04, mat('#d8b860', 1, .3), 50, 8, rot=(HALF, 0, 0), loc=(0, 0, 1.05))
    put(lambda: Q.orb('#40c0d0', '#60fff0', 1), tuple(A['hand'][0] + Vector((-.02, -.16, .14))), (0, 0, 0), .2)
    hold(A, lambda: G.staff(tier('tide'), 'willow', 2), 1, (-.1, .1, 0), .62, (0, 0, .05))


def headless():
    A = body(mat('#2c2c34', .3, .5), 1.1, 1.05, pose='ready', neck=False)
    plates(A, 'blood', 1)
    bracer(A, tier('blood')['m'], tier('blood')['t'])
    greave(A, tier('blood')['m'], tier('blood')['t'])
    loin(A, '#3a1418', .6)
    cloak(A, '#2a0f16', 1.4, .8, 4)
    flames(A['top'] + Vector((0, .02, -.02)), .55, .12, '#60ff90', '#e0ffe0', 11, 2, 5)
    point(tuple(A['top'] + Vector((0, -.2, .3))), 12, '#60ff90')
    hold(A, G.battleaxe, 1, (-.55, .4, 0), .66, (0, 0, .1), 'blood')
    put(Q.skull, tuple(A['hand'][0] + Vector((0, -.05, -.08))), (.1, 0, -.2), .24, BONE(), 'man', '#60ff90')


def jackal():
    sk = mat('#1c1c26', .1, .35, '#0e0e16', 4, wear='#5a5a78', coat=.4)
    A = body(sk, 1.15, 1.05, pose='ready')
    M = tier('sun')

    def head():
        c = Clay((-.5, -.9, -.4), (.5, .5, .5), 90, .05)
        c.ball((0, 0, .05), (.19, .22, .2)).limb((0, -.15, .02), (0, -.52, -.08), .11, .06).limb((0, -.1, -.08), (0, -.42, -.17), .06, .04, k=.03)
        c.mesh(sk)
        for s in (-1, 1):
            plate(spline([(0, 0), (.12, .06), (.09, .5), (-.05, .1)], 20, True), .05, sk, .012, 1, loc=(s * .12, .04, .16), rot=(0, s * .1, s * .3))
        eyes(.1, -.2, .08, .036, '#ffc020', 7, False)
        ball(.035, mat('#050508', 0, .1, coat=1), loc=(0, -.58, -.05))
        for s in (-1, 1):
            tube(spline([(s * .19, -.05, .15), (s * .27, .02, -.1), (s * .24, -.1, -.42)], 16), .06, mat('#2a4fa0', .5, .3, '#e0b040', 6, (.48, .52)), 10, flat=.5)
    put(head, tuple(A['top'] + Vector((0, -.02, .1))), (0, 0, .15), 1.15)
    lathe([(.16, .1), (.3, .02), (.4, -.12), (.36, -.13), (.16, .02)], M['m'], 50, loc=tuple(A['top'] + Vector((0, .03, -.1))), scale=(1, .75, 1))
    bracer(A, M['m'], M['t'])
    greave(A, M['m'], M['t'])
    loin(A, '#e8dcc0', .55, M['m'])
    hold(A, G.scimitar, 1, (-.6, .45, 0), .52, (0, 0, .02), 'sun')
    hold(A, G.shield, -1, (0, 0, -.5), .38, (-.05, -.1, .02), 'sun', 7)


def lizardman():
    m = mat('#4a8a50', .05, .4, '#2c4a30', 4, bump=[('scales', 12, .6)], coat=.3, wear='#c0e0a0')
    A = body(m, 1.1, 1.05, pose='ready', hunch=.35)

    def head():
        c = Clay((-.5, -.9, -.4), (.5, .5, .5), 90, .05)
        c.ball((0, 0, .05), (.19, .24, .17)).limb((0, -.15, .04), (0, -.48, -.02), .13, .08).limb((0, -.1, -.08), (0, -.42, -.13), .08, .055, k=.03)
        c.mesh(m)
        eyes(.125, -.16, .12, .042, '#ffa020', 5)
        for s in (-1, 1):
            for q in range(6):
                cone(.013, 0, .05, mat('#fff4e0', 0, .3), 6, loc=(s * (.04 + .013 * q), -.53 + q * .06, -.045), rot=(math.pi, 0, 0))
        for q in range(7):
            plate([(-.05, 0), (.05, 0), (0, .26 - .02 * q)], .02, mat('#d05a20', 0, .4, sss=.3), .005, 1, loc=(0, -.1 + q * .07, .17 - .012 * q * q), rot=(-.3 - .1 * q, 0, HALF))
    put(head, tuple(A['top'] + Vector((0, -.05, .1))), (.1, 0, .15), 1.2)
    fingers(A, m, .03, .09, 3, mat('#2c2418', 0, .4), .08)
    tube(spline([(0, .15, .95), (.15, .5, .55), (.55, .6, .2), (1.0, .35, .12)], 28), lambda t: .14 * (1 - .9 * t), m, 12)
    loin(A, '#6a4a2c', .4)
    bracer(A, G.leather(), tier('thorn')['t'], .1)
    hold(A, G.sword, 1, (-.6, .45, 0), .5, (0, 0, .02), 'thorn')


def hollow(tn, style, g, weapon, wt):
    A = body(mat('#0c0a10', 0, .6, cracks=(2.2, g, 3.5, .05)), 1.12, 1.05, pose='ready')
    M = tier(tn)
    plates(A, tn, style)
    helm_on(A, tn, style, .36)
    bracer(A, M['m'], M['t'])
    greave(A, M['m'], M['t'])
    loin(A, {'ancient': '#4a1c24', 'celestial': '#2c3a78', 'abyssal': '#2a1440'}.get(tn, '#333'), .7, M['t'])
    cloak(A, {'ancient': '#5a1c28', 'celestial': '#3a4a9a', 'abyssal': '#20102c'}.get(tn, '#333'), 1.35, .5 if tn != 'celestial' else 0, 3)
    if weapon == 'sword':
        hold(A, G.sword, 1, (-.6, .45, 0), .5, (0, 0, .03), wt)
        hold(A, G.shield, -1, (0, 0, -.5), .4, (-.05, -.1, .02), wt if wt in G.METALS else 'ancient', 7)
    else:
        hold(A, G.greatsword, 1, (-.5, .35, 0), .55, (0, 0, .05), wt)
    return A


def clockwork():
    br = mat('#b8863c', 1, .32, '#6a8a6a', 4, (.52, .7), wear='#fff0a8', bump=[('noise', 9, .2)])
    dk = mat('#3a3640', 1, .4, wear='#a8a0b0')
    A = body(dk, 1.15, .85, pose='ready', neck=False, rough=0)
    for i in (0, 1):
        for p, r in ((A['sh'][i], .17), (A['elbow'][i], .11), (A['knee'][i], .13)):
            lathe([(0, -.06), (r, -.05), (r * 1.1, 0), (r, .05), (0, .06)], br, 12, 'X', loc=tuple(p), smooth=20)
        tube([A['elbow'][i], A['hand'][i]], .085, br, 12)
        tube([A['knee'][i], A['foot'][i] + Vector((0, .2, .08))], .095, br, 12)
    lathe([(.2, -.42), (.34, -.2), (.38, .06), (.3, .22), (.12, .28)], br, 24, loc=(0, 0, 1.36), scale=(1, .72, 1), smooth=30)
    put(Q.relic, (0, -.27, 1.36), (0, .2, 0), .24, 7)
    p = A['top']
    lathe([(.0, -.16), (.15, -.15), (.18, 0), (.16, .13), (.08, .2), (0, .21)], br, 20, loc=(0, p.y, p.z + .1))
    lathe([(0, -.03), (.075, -.03), (.09, 0), (0, .02)], glow('#50d8ff', 6), 24, 'Y', loc=(0, p.y - .17, p.z + .11))
    ring(.1, .025, dk, 30, 8, loc=(0, p.y - .165, p.z + .11))
    tube([(0, p.y, p.z + .28), (0, p.y, p.z + .5)], .02, dk, 6)
    ball(.045, glow('#50d8ff', 5), loc=(0, p.y, p.z + .52))
    hold(A, G.warhammer, 1, (-.5, .35, 0), .66, (0, 0, .1), 'ancient')
    ball(.12, br, loc=tuple(A['hand'][0]))
    for q in range(3):
        tube(spline([A['hand'][0], A['hand'][0] + Vector((-.12 + q * .1, -.14, .02)), A['hand'][0] + Vector((-.1 + q * .08, -.22, -.08))], 8), .03, dk, 8)


def thrall():
    A = undead('#6a7a8a', '#c0ff70', cloth='#3a4430', pose='ready')
    cloak(A, '#3a4a34', 1.2, .8, 3)
    e = hold(A, lambda: Q.charm('#d8f0a0', '#c8ff70', 'lantern'), 1, (0, 0, .2), .24, (0, -.04, -.3))
    point(tuple(A['hand'][1] + Vector((0, -.2, -.3))), 14, '#c8ff70')


# ------------------------------------------------------------------ bosses
def bosses():
    D = {}
    A_ = D.__setitem__

    def scrap_king():
        A = goblin('#6a8038', 'none', 1.35, bulk=1.6, hat='crown', cloth='#7a2420', eye='#ff9020')
        plates(A, 'scrap', 6, True, True, .4)
        hold(A, G.battleaxe, 1, (-.55, .45, 0), .82, (0, 0, .1), 'scrap')
        for q in range(5):
            put(Q.skull, (-.22 + q * .11, -.3, .94), (0, 0, 0), .06, BONE())
    A_('scrap_king', P_(scrap_king, .3))

    def broodmother():
        spider(mat('#3a1c2c', .05, .35, '#1c0c18', 3, coat=.6, bump=[('noise', 9, .5)], wear='#b06a80'), '#ff3050', mat('#1c0c14', .2, .3, wear='#c08090'), None, hairc='#4a2438', mark='#ff3060')
        for q in range(7):
            ball(.16, mat('#e8e0d0', 0, .4, sss=.4, sss_col='#ff8060', emit='#ff6040', emit_s=.1), loc=(-1.0 + q * .32, .9 - .1 * (q % 2), .14))
    A_('broodmother', P_(broodmother, .3, .16))

    def captain():
        A = undead('#5a9a90', '#60ffe0', weed=True, cloth='#22384a', bulk=1.05, pose='ready')
        plates(A, 'tide', 1, True, True)
        cloak(A, '#1c3448', 1.4, .8, 2)
        hold(A, G.scimitar, 1, (-.6, .45, 0), .62, (0, 0, .03), 'tide')
        p = A['top']
        hm = mat('#1c2c3a', 0, .8, bump=[('weave', 30, .4)])
        o = spline([(-.42, 0), (-.3, .1), (0, .3), (.3, .1), (.42, 0), (.2, -.03), (0, .03), (-.2, -.03)], 50, True)
        plate(o, .1, hm, .03, 2, loc=(0, p.y - .15, p.z + .33), rot=(.1, 0, 0))
        plate(o, .1, hm, .03, 2, loc=(0, p.y + .1, p.z + .36), rot=(-.1, 0, 0))
        put(Q.skull, (0, p.y - .22, p.z + .45), (0, 0, 0), .07, BONE())
        for q in range(6):
            tube(spline([(-.18 + q * .07, p.y - .2, p.z - .02), (-.2 + q * .08, p.y - .32, p.z - .22), (-.16 + q * .07 + .05 * math.sin(q * 2), p.y - .28, p.z - .44)], 16), lambda t: .035 * (1 - .85 * t), skin('#5a9a90'), 8)
        put(lambda: flames((0, 0, 0), .4, .12, '#40ffd0', '#ffffff', 8), tuple(A['hand'][0] + Vector((0, -.08, .06))))
        point((0, -1, .9), 14, '#40ffd0')
    A_('captain_morrow', P_(captain, .28))

    def lich():
        A = wraith('#1c1a2c', '#60ff80', 'bone', lambda A: hold(A, lambda: G.staff(tier('bone'), 'corrupted', 2), 1, (-.08, .1, 0), .72, (0, 0, .1)), hood_=False, ragged=.5)
        put(lambda: flames((0, 0, 0), .45, .13, '#50ff70', '#f0fff0', 9), tuple(A['hand'][0] + Vector((0, -.08, .06))))
        for s in (-1, 1):
            put(G.pauldron, (A['sh'][0 if s < 0 else 1].x, 0, 1.5), (0, 0, 0), .42, tier('bone'), 6, s, 0.0, 0.0)
        for q in range(5):
            a = 2.4 - q * .42
            put(Q.skull, (1.05 * math.cos(a), .35, 1.55 + .75 * math.sin(a)), (0, 0, .3 * math.cos(a)), .13, BONE(), 'man', '#60ff80')
    A_('barrow_lich', P_(lich, .22))

    def hangman():
        A = brute('orc', '#8a7a6a', '#5a4c40', 1.45, 1.4, .4, .2, None, armor=('blood', 1, False), S=.9, cloth='#2c1418')
        cowl(A, '#1c0f12', '#ff2030', .42, '#5a2028')
        hold(A, G.battleaxe, 1, (-.5, .4, 0), .9, (0, 0, .1), 'blood')
        rp = mat('#a88850', 0, .9, bump=[('grain', 10, .8, (1, 1, 3))])
        ring(.3, .04, rp, 40, 8, loc=(0, A['chest'].y - .05, 1.36), rot=(.2, 0, 0))
        tube(spline([A['hand'][0], A['hand'][0] + Vector((-.05, -.05, -.4)), A['hand'][0] + Vector((.02, -.08, -.7))], 16), .03, rp, 8)
        ring(.13, .028, rp, 30, 8, loc=tuple(A['hand'][0] + Vector((.02, -.08, -.82))))
        cloak(A, '#1c0f12', 1.35, .7, 3)
    A_('hangman', P_(hangman, .28))

    def cragmaw():
        A = brute('troll', '#7a7468', '#4a463c', 1.6, 1.6, .7, .6, 'hammer', 'bone', moss='#5a7a34', arml=1.2, eye='#ffb020', cr=(1.6, '#ffb030', 1.6, .02), horn='bull', S=1.2)
        rocks = mat('#6a665c', 0, .9, '#45423a', 3, wear='#b8b0a0', bump=[('noise', 8, .6)])
        rnd = random.Random(3)
        for q in range(26):
            s = rnd.choice((-1, 1))
            p = A['sh'][0 if s < 0 else 1] + Vector((-s * rnd.uniform(-.1, .4), rnd.uniform(0, .22), rnd.uniform(0, .16)))
            rock(rnd.uniform(.09, .18), rocks, q, 2, loc=tuple(p))
    A_('cragmaw', P_(cragmaw, .25, -.05))

    def suneater():
        serpent(mat('#d8a840', .6, .3, '#2a5fa0', 4, (.5, .58), bump=[('scales', 12, .7)], coat=.6, wear='#fff0a0'), mat('#f8e0a0', .3, .3), mat('#fff'), '#ff6010', crown_='sun')
        for s in (-1, 1):
            for q in range(5):
                P = Vector((s * (.4 + .02 * q), .0, 2.1 - q * .14))
                cone(.04, 0, .28, mat('#d8a840', 1, .25, wear='#fff'), 6, loc=tuple(P), rot=(0, s * (1.0 + .15 * q), 0))
        ring(.62, .03, glow('#ffb020', 4), 80, 8, loc=(0, .15, 2.1))
        for q in range(16):
            a = TAU * q / 16
            cone(.035, 0, .22 if q % 2 else .34, glow('#ffc040', 2.6), 4, loc=(.66 * math.cos(a), .15, 2.1 + .66 * math.sin(a)), rot=(0, HALF - a, 0))
    A_('sekhara', P_(suneater, .25))

    def ymirra():
        m = mat('#c0dcf0', .15, .22, '#6a9ac8', 3, bump=[('scales', 10, .6)], coat=.8, wear='#ffffff', cracks=(2.0, '#80d8ff', 3, .04))
        H = dragon(m, mat('#f0f8ff', .1, .3), mat('#7ab0e0', 0, .3, sss=.4, sss_col='#80d0ff', emit='#4090e0', emit_s=.1), '#60f0ff', '#e8f8ff', breath='#80e0ff', span=1.95)
        ic = mat('#b0e4ff', .1, .08, trans=.4, coat=1, emit='#60c0ff', emit_s=.4)
        for q in range(12):
            a = q * 2.4
            crystal(.08 + .03 * (q % 3), .55 + .2 * (q % 2), ic, 6, .5, q, loc=(1.15 * math.cos(a), .5 + .8 * math.sin(a) * .6, 0), rot=(.3 * math.sin(a), .35 * math.cos(a), 0))
    A_('ymirra', P_(ymirra, .3, .0))

    def lamplighter():
        A = wraith('#26301c', '#d0ff70', None, None, ragged=.7)
        hold(A, lambda: Q.charm('#d8f0a0', '#c8ff70', 'lantern'), 1, (0, 0, .2), .42, (0, -.05, -.45))
        point(tuple(A['hand'][1] + Vector((0, -.4, -.4))), 30, '#c8ff70')
        for q in range(6):
            a = 2.7 - q * .45
            put(lambda: Q.charm('#d8f0a0', '#c8ff70', 'lantern'), (1.1 * math.cos(a), .4, 1.45 + .8 * math.sin(a)), (0, .1, q), .13)
    A_('lamplighter', P_(lamplighter, .22))

    def rotmother():
        treant('#5a3a3a', '#7a2c50', '#ff50a0', em='#ff3080')
        for q in range(8):
            a = TAU * q / 8
            P = [(.4 * math.cos(a), .3 * math.sin(a), .3), (.9 * math.cos(a), .6 * math.sin(a) - .1, .5), (1.3 * math.cos(a + .2), .7 * math.sin(a + .2) - .2, .2), (1.5 * math.cos(a + .4), .6 * math.sin(a + .4) - .3, .5)]
            tube(spline(P, 24), lambda t: .1 * (1 - .85 * t), mat('#4a5a2c', 0, .6, '#6a2c3c', 4, bump=[('noise', 8, .4)]), 9)
        lathe([(0, -.05), (.18, -.02), (.2, .03), (0, .06)], glow('#ff60a0', 2.4), 30, 'Y', loc=(0, -.34, 1.0))
        for q in range(7):
            Q.flower((-.75 + q * .25, -.45 - .1 * (q % 2), .3 + .15 * (q % 3)), '#d02a70', .2, '#ff3080', 7, '#ffe060')
    A_('rotmother', P_(rotmother, .22))

    def ignarok():
        m = mat('#2a2428', .1, .6, '#151013', 3, wear='#8a6a60', cracks=(1.7, '#ff6a10', 9, .04), bump=[('plates', 4, .7), ('noise', 8, .4)])
        A = body(m, 1.75, 1.45, 0, 1.35, 1.1, 'claw', .35, res=150, armlen=1.3, rough=.012, neck=True)
        sp = mat('#2a2022', .1, .5, '#151013', 4, wear='#a07060', cracks=(3, '#ff7a18', 10, .06), grad=('Z', 0, 1, '#1c1416'))
        spikes_on(A, sp, .5, .085)
        rnd = random.Random(2)
        for i in (0, 1):
            s = -1 if i == 0 else 1
            for t in (.0, .35, .7):
                p = A['elbow'][i].lerp(A['hand'][i], t)
                rock(.17 - .03 * t, m, 5 + int(t * 10) + i, 3, .25, flat=(1, 1, 1.4), loc=tuple(p))
            rock(.26, m, 20 + i, 3, .25, flat=(1.2, 1, .9), loc=tuple(A['sh'][i] + Vector((0, 0, .04))))
            for q in range(4):
                d = Vector((s * (.02 + .07 * (q - 1.5)), -.16, -.12))
                a = A['hand'][i] + Vector((.075 * (q - 1.5), 0, -.02))
                tube(spline([a, a + d * 1.2, a + d * 1.8 + Vector((0, .02, -.18)), a + d * 1.6 + Vector((0, .1, -.4))], 16), lambda t: .062 * (1 - .93 * t), sp, 8)
        p = A['top']

        def head():
            c = Clay((-.5, -.8, -.5), (.5, .5, .5), 100, .05)
            c.ball((0, 0, .08), (.2, .24, .18)).limb((0, -.12, .04), (0, -.46, -.12), .14, .07).limb((0, -.08, -.12), (0, -.34, -.26), .08, .05, k=.03)
            for s in (-1, 1):
                c.limb((s * .03, -.26, .12), (s * .22, -.02, .2), .05, .03, k=.03)
                c.limb((s * .16, .05, -.05), (s * .32, .16, -.02), .07, .01, k=.04)
            c.mesh(m)
            eyes(.11, -.2, .1, .042, '#ffb020', 12, False)
            for s in (-1, 1):
                for q in range(6):
                    cone(.018, 0, .1 if q % 2 else .07, glow('#ff9020', 3), 6, loc=(s * (.035 + .012 * q), -.42 + q * .055, -.13 + .01 * q), rot=(math.pi, 0, 0))
            gem(.055, .04, glow('#ffb040', 6), 4, loc=(0, -.26, .2), rot=(-.5, 0, 0))
        put(head, tuple(p + Vector((0, -.12, .08))), (.1, 0, 0), 1.35)
        an = mat('#3a2822', .1, .5, cracks=(3.4, '#ff8a20', 16, .1), grad=('Z', .1, 1.0, '#ff7a20'), wear='#ffb070')
        group(made(horns, 'antler', an, 0, .1, 1.05), tuple(p + Vector((0, 0, .26))))
        group(made(horns, 'up', an, 0, .04, .8), tuple(p + Vector((0, -.05, .3))))
        for q in range(8):
            a = q * .9
            tube(spline([(.5 * math.cos(a), .35, 1.4 + .3 * math.sin(a)), (.9 * math.cos(a + .3), .5, 1.75 + .3 * math.sin(a)), (.8 * math.cos(a + .6), .5, 2.1 + .3 * math.sin(a)), (1.1 * math.cos(a + .8), .5, 2.4 + .2 * math.sin(a))], 24), lambda t: .05 * math.sin(math.pi * (.1 + .9 * t)) + .002, mat('#141016', 0, 1, dirt=0), 8)
        point((0, -1.0, 1.4), 35, '#ff7020')
    A_('ignarok', P_(ignarok, .18, -.06))

    def empress():
        b = mat('#c8bcc8', 0, .4, '#8a7a90', 4, cracks=(2.2, '#ff80c0', 5, .05), sss=.1)
        A = body(b, .88, .85, pose='cast', rough=0)
        robe(A, '#4a1838', '#e8c070', '#ff80c0', flare=.62, seed=5)

        def mask():
            c = Clay((-.4, -.5, -.4), (.4, .4, .5), 90, .04)
            c.ball((0, 0, .06), (.17, .2, .23)).limb((0, -.18, .08), (0, -.215, -.01), .02, .026, k=.03)
            for s in (-1, 1):
                c.ball((s * .068, -.2, .075), (.045, .06, .02), sub=True, k=.015)
            c.ball((0, -.2, -.075), (.03, .04, .007), sub=True, k=.01)
            c.mesh(mat('#f0e4dc', .1, .2, coat=1, cracks=(3, '#ff60b0', 6, .035)))
            eyes(.068, -.165, .075, .026, '#ff80d0', 8, False)
        put(mask, tuple(A['top'] + Vector((0, 0, .1))), (0, 0, 0), 1.0)
        put(G.crown, tuple(A['top'] + Vector((0, .02, .34))), (0, 0, 0), .27, 'star', 9, .95, True)
        hm = mat('#1c1020', 0, .5, sheen=.5, bump=[('grain', 14, .8)])
        for q in range(26):
            a = math.pi * (q / 25)
            s = Vector((.17 * math.cos(a), .06 + .1 * math.sin(a), .22))
            tube(spline([A['top'] + s, A['top'] + s * 1.3 + Vector((0, .06, -.3)), A['top'] + s * 1.7 + Vector((.05 * math.sin(q), .12, -.9))], 16), lambda t: .042 * (1 - .7 * t), hm, 7)
        lathe([(.12, 0), (.2, .06), (.42, .42), (.4, .43), (.16, .08)], mat('#e8c070', 1, .25, wear='#fff', runes=('#ff90d0', 5, 9)), 40, loc=tuple(A['top'] + Vector((0, .12, -.16))), scale=(1, .5, 1), rot=(.35, 0, 0))
        hold(A, lambda: G.staff(tier('star'), 'world', 5), 1, (-.06, .08, 0), .74, (0, 0, .1))
        for q in range(9):
            a = TAU * q / 9
            crystal(.05, .3, mat('#ffa0d8', 0, .06, trans=.4, coat=1, emit='#ff60b0', emit_s=1.4), 6, .5, q, loc=(1.0 * math.cos(a), .35, 1.35 + .95 * math.sin(a)), rot=(0, HALF - a, 0))
        fingers(A, b, .02, .1)
    A_('hollow_empress', P_(empress, .18))

    def astraeon():
        A = seraph('star', '#d0e0ff', weapon=None, style=8, featherc='#b8c4f8')
        hold(A, lambda: G.bow('x', True, tier('star'), 8), -1, (0, 0, -HALF - .3), .75, (0, -.05, 0))
        for q in range(2):
            ring(1.05 + q * .16, .014, glow('#ffe0a0', 4), 100, 6, loc=(0, .35, 1.5), rot=(.1 * q, .15 * q, 0))
        for q in range(9):
            a = TAU * q / 9
            put(lambda: plate([(math.cos(b) * (.1 if j % 2 == 0 else .04), math.sin(b) * (.1 if j % 2 == 0 else .04)) for j, b in enumerate(np.linspace(HALF, HALF + TAU, 8, endpoint=False))], .03, glow('#fff0c0', 5), .005, 1), (1.05 * math.cos(a), .33, 1.5 + 1.05 * math.sin(a)))
    A_('astraeon', P_(astraeon, .2))

    def nulvareth():
        m = horror('#33244a', '#c050ff', 15)
        for s in (-1, 1):
            wing(s, mat('#2c1440', 0, .4, '#120818', 3, sss=.3, sss_col='#a040ff', cracks=(2, '#b040ff', 5, .05)), m, 1.6, 1.2, 1.4, .3)
            tube(spline([(s * .4, -.1, 1.45), (s * .85, -.25, 1.35), (s * .95, -.6, 1.0)], 18), lambda t: .13 * (1 - .4 * t), m, 10)
            claws((s * .95, -.62, .98), (s * .1, -.6, -.7), mat('#120a1a', .3, .25, wear='#b090e0'), 4, .4, .05, .1)
        group(made(horns, 'antler', mat('#1c1028', .3, .3, wear='#b090e0', cracks=(3, '#d060ff', 8, .08)), 0, .12, .95), (0, -.05, 1.9))
        put(G.crown, (0, -.08, 2.02), (0, 0, 0), .34, 'abyssal', 9, .9)
        ring(1.25, .02, glow('#c050ff', 5), 100, 6, loc=(0, .5, 1.5))
        point((0, -1.2, 1.2), 30, '#b050ff')
    A_('nulvareth', P_(nulvareth, .15, .0))

    def echo():
        A = hollow('star', 8, '#c0e0ff', 'greatsword', 'star')
        for q in range(14):
            a = q * 2.4
            crystal(.04, .24, mat('#c0f0ff', 0, .05, trans=.4, coat=1, emit='#60d8ff', emit_s=1.6), 6, .5, q, loc=(.95 * math.cos(a), .3 * math.sin(a), .4 + .13 * q), rot=(q, q * .7, 0))
    A_('first_echo', P_(echo, .25))
    return D


# ------------------------------------------------------------------ people of Mythara
def npcs():
    D = {}

    def person(cloth, hoodc=None, head=None, eye='#ffffff', tn='bronze', props=None, trim='#b89040', w=1.0, b=1.0, robe_=True):
        A = body(mat(cloth, 0, .8, bump=[('weave', 30, .3)]) if not robe_ else skin('#b8a898'), w, b, pose='cast' if robe_ else 'ready', thin=robe_)
        if robe_:
            fingers(A, skin('#b8a898'), .022, .09)
        if robe_:
            robe(A, cloth, trim)
        if hoodc:
            cowl(A, hoodc, eye, .36, trim)
        if head:
            head(A)
        if props:
            props(A)
        return A

    def animal(kind, c, S=1.0, c2=None):
        def f(A):
            m = skin(c, c2, .6)
            p = A['top']
            def h():
                k = Clay((-.55, -.85, -.45), (.55, .55, .6), 95, .06)
                if kind == 'owl':
                    k.ball((0, 0, .1), (.27, .25, .27))
                    for s in (-1, 1):
                        k.ball((s * .1, -.2, .13), (.11, .06, .11), k=.03)
                elif kind == 'fox':
                    k.ball((0, 0, .08), (.2, .2, .18)).limb((0, -.14, .03), (0, -.44, -.06), .1, .035).ball((0, -.05, -.04), (.22, .16, .12))
                elif kind == 'badger':
                    k.ball((0, 0, .08), (.21, .22, .18)).limb((0, -.14, .04), (0, -.4, -.04), .12, .065)
                elif kind == 'bear':
                    k.ball((0, 0, .08), (.25, .24, .23)).limb((0, -.16, .02), (0, -.34, -.03), .12, .085)
                elif kind == 'raven':
                    k.ball((0, 0, .08), (.18, .2, .19))
                elif kind == 'hare':
                    k.ball((0, 0, .06), (.18, .2, .18)).limb((0, -.12, .0), (0, -.24, -.04), .11, .08)
                o = k.mesh(m)
                hair(o, c, .07 if kind != 'raven' else .055, 7000, 1, (0, .05, -.03), c2, .012)
                dk = mat('#0c0a0c', 0, .1, coat=1)
                if kind == 'owl':
                    for s in (-1, 1):
                        lathe([(0, -.02), (.085, -.02), (.09, .01), (0, .02)], mat('#ffb020', 0, .1, coat=1, emit='#ff9010', emit_s=.7), 30, 'Y', loc=(s * .105, -.27, .13), rot=(0, 0, s * .25))
                        ball(.045, dk, loc=(s * .115, -.29, .13), scale=(1, .5, 1))
                        plate([(0, 0), (.1, .02), (.09, .24)][::1], .04, m, .01, 1, loc=(s * .15, 0, .28), rot=(0, s * .3, 0 if s > 0 else math.pi))
                        ring(.1, .012, mat('#d8b050', 1, .2), 40, 8, loc=(s * .108, -.31, .13), rot=(0, 0, s * .2))
                    cone(.045, 0, .16, mat('#d8a040', 0, .3), 8, loc=(0, -.27, .06), rot=(HALF + .9, 0, 0))
                elif kind == 'raven':
                    tube(spline([(0, -.15, .08), (0, -.38, .07), (0, -.56, -.04)], 14), lambda t: .075 * (1 - .93 * t), mat('#1c1a20', .1, .25, coat=.8), 10)
                else:
                    ball(.035, dk, loc=(0, {'fox': -.475, 'badger': -.46, 'bear': -.43, 'hare': -.33}[kind], {'fox': -.045, 'badger': -.02, 'bear': .01, 'hare': -.01}[kind]))
                    for s in (-1, 1):
                        if kind == 'hare':
                            plate(spline([(0, 0), (.07, .2), (.03, .52), (-.05, .2)], 24, True), .035, m, .01, 1, loc=(s * .08, .04, .2), rot=(0, s * .16, s * .2))
                        elif kind == 'fox':
                            plate([(-.08, 0), (.09, 0), (.03, .26)], .035, m, .01, 1, loc=(s * .13, .02, .2), rot=(0, s * .12, s * .2))
                        else:
                            ball(.07, m, loc=(s * .18, .04, .24), scale=(1, .5, 1))
                if kind != 'owl':
                    for s in (-1, 1):
                        ball(.028, mat('#1c1008', 0, .05, coat=1, emit='#ffb040', emit_s=.12), loc=(s * {'raven': .12, 'bear': .1}.get(kind, .1), -.17, .13))
                if kind == 'badger':
                    for x in (-.0, ):
                        tube([(0, -.4, .035), (0, -.1, .25), (0, .15, .27)], .045, mat('#f0ece4', 0, .8), 8, flat=.5)
            put(h, tuple(p + Vector((0, -.02, .08))), (.0, 0, .12), 1.22 * S)
        return f

    def mask(c, g, kind='smile'):
        def f(A):
            p = A['top']
            def h():
                o = spline([(-.17, .1), (-.12, .25), (0, .28), (.12, .25), (.17, .1), (.12, -.14), (0, -.24), (-.12, -.14)], 50, True)
                plate(o, .05, mat(c, .2, .2, coat=1, wear='#fff'), .015, 2, dome=.09)
                for s in (-1, 1):
                    ball(.035, glow(g, 5), loc=(s * .07, -.1, .07), scale=(1.5, .5, .7))
            put(h, tuple(p + Vector((0, -.2, .08))), (.05, 0, .1), 1.05)
        return f
    D['elder_maren'] = P_(lambda: person('#5a6a4a', None, animal('hare', '#c8b8a0', 1.0, '#8a7a64'), props=lambda A: hold(A, lambda: G.staff(tier('bronze'), 'oak', 0), 1, (-.06, .06, 0), .7, (0, 0, .1))), .25)
    D['bram'] = P_(lambda: person('#6a4430', None, animal('bear', '#6a4a30', 1.05, '#3a2818'), w=1.3, b=1.35, robe_=False, props=lambda A: (put(G.tunic, (0, 0, 1.3), (0, 0, 0), (.62, .6, .43), G.hide_mats('leather')[0], 1), hold(A, G.warhammer, 1, (-.4, .3, 0), .6, (0, 0, .1), 'iron'), loin(A, '#4a2c1c', .6))), .25)
    D['tilda'] = P_(lambda: person('#3a6a80', '#4a7a90', None, '#ffe0a0', props=lambda A: hold(A, lambda: G.rod(1), 1, (0, .1, .3), .6, (0, 0, .55))), .3)
    D['sister_oriel'] = P_(lambda: person('#e0dccc', '#f0ece0', None, '#ffd060', trim='#d8a840', props=lambda A: (put(lambda: ball(.12, glow('#ffe080', 3)), tuple(A['hand'][0] + Vector((0, -.12, .12)))), ring(.36, .018, glow('#ffd860', 3), 60, 8, loc=tuple(A['top'] + Vector((0, .2, .22)))))), .2)
    D['quill'] = P_(lambda: person('#4a3a5a', None, animal('owl', '#a88458', 1.05, '#5a4028'), trim='#c8a050', props=lambda A: put(lambda: Q.charm('#8a3a20', '#ffb040', 'book'), tuple(A['hand'][0] + Vector((0, -.1, .1))), (-.4, 0, -.3), .24)), .25)
    D['fennick'] = P_(lambda: person('#7a4a1c', None, animal('fox', '#d0702c', 1.0, '#f0d8b8'), trim='#e8c050', props=lambda A: (cloak(A, '#3a5a3a', 1.3, 0, 2), put(Q.coin, tuple(A['hand'][0] + Vector((0, -.12, .12))), (0, 0, 0), .12))), .28)
    D['captain_hale'] = P_(lambda: hale(), .28)
    D['rook'] = P_(lambda: person('#24242c', None, animal('raven', '#1c1c26', 1.0, '#3a3a5a'), trim='#6a6a7a', robe_=False, props=lambda A: (put(G.tunic, (0, 0, 1.3), (0, 0, 0), (.47, .46, .43), G.hide_mats('voidhide')[0], 1), cloak(A, '#16161e', 1.35, .5, 2), loin(A, '#1c1c24', .5), hold(A, G.dagger, 1, (-.6, .6, 0), .46, (0, 0, 0), 'steel'))), .28)
    D['thistle'] = P_(lambda: person('#4a5a34', None, animal('badger', '#5a5a5c', 1.0, '#2c2c2e'), props=lambda A: put(lambda: Q.herb('#7ab04a', 'broad', '#f8d860'), tuple(A['hand'][0] + Vector((0, -.12, .2))), (0, 0, 0), .24)), .25)
    D['jarl_sigrun'] = P_(lambda: person('#3a4a5a', None, lambda A: helm_on(A, 'mithril', 3, .35), robe_=False, w=1.05, props=lambda A: (plates(A, 'mithril', 3), cloak(A, '#8a9ab0', 1.35, 0, 1), bracer(A, tier('mithril')['m'], tier('mithril')['t']), greave(A, tier('mithril')['m'], tier('mithril')['t']), loin(A, '#4a5a6a', .5), hold(A, G.battleaxe, 1, (-.4, .3, 0), .62, (0, 0, .15), 'mithril'), eyes(.09, A['top'].y - .26, A['top'].z + .18, .02, '#a0e0ff', 5, False))), .28)
    D['keeper_anu'] = P_(lambda: person('#d8c490', '#2a4f8a', mask('#e0b040', '#40c0ff'), None, trim='#e0b040', props=lambda A: hold(A, lambda: G.staff(tier('sun'), 'maple', 3), 1, (-.06, .06, 0), .68, (0, 0, .1))), .22)
    D['magister_velis'] = P_(lambda: person('#2c3a7a', '#2c3a7a', mask('#e8e8f4', '#80a0ff'), None, trim='#d8d8f0', props=lambda A: (put(lambda: Q.orb('#6080f0', '#90b0ff', 1), tuple(A['hand'][0] + Vector((0, -.16, .16))), (0, 0, 0), .2))), .22)
    D['cartographer'] = P_(lambda: person('#6a5034', '#8a6a40', None, '#80ffe0', props=lambda A: put(lambda: Q.tmap(0), tuple(A['hand'][0] + Vector((.1, -.14, .06))), (-.5, 0, 0), .3)), .25)
    D['the_echo'] = P_(lambda: person('#2a3a5a', '#3a5a80', None, '#80e8ff', trim='#a0e0ff', props=lambda A: put(lambda: Q.charm('#90e8ff', '#50d8ff', 'shard'), tuple(A['hand'][0] + Vector((0, -.14, .2))), (0, 0, 0), .2)), .2)
    return D


def hale():
    A = body(mat('#3a3a44', .2, .6), 1.12, 1.05, pose='ready')
    plates(A, 'steel', 2)
    helm_on(A, 'steel', 2, .35)
    bracer(A, tier('steel')['m'], tier('steel')['t'])
    greave(A, tier('steel')['m'], tier('steel')['t'])
    loin(A, '#8a2420', .6, tier('steel')['t'])
    cloak(A, '#8a2420', 1.35, 0, 1)
    hold(A, G.sword, 1, (-.5, .4, 0), .5, (0, 0, .03), 'steel')
    hold(A, G.shield, -1, (0, 0, -.45), .42, (-.05, -.1, .02), 'steel')
    return A


# ------------------------------------------------------------------ pets and prey
def pets():
    S = {}
    b = lambda m, *a, **k: facing(lambda: beast(m(), *a, **k), .9)
    S['pet_wolf_pup'] = P_(b(lambda: skin('#8a8c94'), .62, .5, .95, .16, 'wolf', 'bush', '#ffd040', '#9a9ea8', hs=1.25, leg=1.1), 0)
    S['pet_ember_fox'] = P_(b(lambda: skin('#d0641c'), .68, .55, .82, .2, 'fox', 'bush', '#ffb020', '#e07828', hs=1.15), 0)
    S['pet_shadow_cat'] = P_(b(lambda: mat('#1c1826', 0, .5, cracks=(2.4, '#8040ff', 4, .05)), .7, .55, .8, .12, 'cat', 'whip', '#c060ff', '#241c34', hs=1.05, fl=.05), 0)
    S['pet_bear_cub'] = P_(b(lambda: skin('#6a4a30'), .55, .5, 1.2, .1, 'bear', 'stub', '#ffc040', '#7a583a', hs=1.3), 0)
    S['pet_star_fawn'] = P_(b(lambda: mat('#5a60b0', .2, .3, '#8a70d0', 2, runes=('#ffffff', 4, 9)), .62, .72, .7, .4, 'stag', 'stub', '#ffffff', hs=1.2, leg=.75), 0)
    S['pet_piglet'] = P_(b(lambda: skin('#c89080'), .55, .42, 1.25, .02, 'boar', 'stub', '#ffd080', '#d8a898', hs=1.25, leg=.9, fl=.03), 0)
    S['pet_salamander'] = P_(b(lambda: mat('#d84a1c', .1, .3, '#5a1c10', 4, cracks=(3, '#ffb020', 6, .07), bump=[('scales', 12, .5)], coat=.6), .8, .3, .75, .06, 'lizard', 'whip', '#ffe040', None, '#ffb040', hs=1.25, leg=.75), 0)
    S['pet_hatchling'] = P_(lambda: dragon(mat('#c03a28', .1, .3, '#6a1810', 3, bump=[('scales', 10, .6)], coat=.6, wear='#ffc0a0'), mat('#f0c880', .1, .4), mat('#a03020', 0, .5, sss=.4, sss_col='#ff6020'), '#ffe040', '#f0e0b0', span=1.0, spines=True), .3)
    S['pet_frost_hatchling'] = P_(lambda: dragon(mat('#a0d0f0', .1, .25, '#5a90c8', 3, bump=[('scales', 10, .6)], coat=.8, wear='#fff'), mat('#f0f8ff', .1, .4), mat('#80b8e8', 0, .4, sss=.4, sss_col='#80d0ff'), '#60f0ff', '#e8f8ff', span=1.0), .3)
    S['pet_void_hatchling'] = P_(lambda: dragon(mat('#3a2a58', .15, .28, '#1c1030', 3, bump=[('scales', 10, .6)], coat=.6, wear='#b090f0', cracks=(2, '#b040ff', 6, .05)), mat('#8a60c0', .2, .3), mat('#4a2470', 0, .5, sss=.3, sss_col='#a040ff'), '#ff70ff', '#c0b0e0', span=1.0), .3)
    S['pet_golem'] = P_(lambda: golem('#8a8478', '#60e0ff', w=1.2, b=1.2, seed=7), .25)
    S['pet_myconid'] = P_(lambda: myconid('#d04a30', '#e8dcc4', None, '#fff0d8'), .25, .12)
    S['pet_spiderling'] = P_(lambda: spider(skin('#5a4a3a'), '#ff6040', hairc='#6a563e'), .35, .2)
    S['pet_slimeling'] = P_(lambda: slime('#50c0f0', '#50b0ff', None), .2, .15)
    S['pet_imp'] = P_(lambda: demon('#a83050', '#ffe040', True, .9, .75, 'up', 1.45, small=True), .25)
    S['pet_crab'] = P_(lambda: shellback(mat('#e0a030', .3, .3, '#c06a20', 4, coat=.8), mat('#c87828', .2, .35), '#fff0a0'), .4, .28)
    S['pet_scarab'] = P_(lambda: shellback(mat('#d8a830', .9, .18, '#2a8a7a', 2, wear='#fff0a0', coat=1), mat('#c89a3c', 1, .3), '#40e0ff', False, mat('#d8a830', 1, .3), 3, '#40e0ff'), .4, .28)
    S['pet_sapling'] = P_(lambda: treant('#6a5038', '#7ac040', '#ffe060'), .25)
    S['pet_wisp'] = P_(lambda: (ball(.35, glow('#80f0ff', 2)), ball(.6, mat('#80e0ff', 0, .1, trans=.8, fres=('#60d0ff', 1.5), dirt=0)), flames((0, 0, .3), .8, .3, '#50c0ff', '#e0ffff', 11, 2, 3), eyes(.13, -.58, .08, .07, '#103040', .2, False)), .2)
    S['pet_eye'] = P_(lambda: gazer(skin('#8a5a9a', '#4a2a5a'), '#40e0ff', 5), .2)
    S['pet_owl'] = P_(lambda: owl('#a08058', '#e8d8b0', '#ffb020'), .3)
    S['pet_star_owl'] = P_(lambda: owl('#4a50a0', '#c0c8ff', '#fff0a0', True), .3)
    S['pet_phoenix'] = P_(lambda: phoenix(), .3)
    S['pet_lantern'] = P_(lambda: (Q.charm('#d8f0a0', '#c8ff70', 'lantern'), eyes(.12, -.4, .0, .05, '#203010', .3, False), [wing(s, mat('#a0c060', 0, .5, sss=.4, sss_col='#c0ff60', emit='#90d040', emit_s=.2), mat('#5a6a34', 0, .5), .8, .6, .3, .1) for s in (-1, 1)]), .2)
    S['pet_goblin'] = P_(lambda: goblin('#90a860', 'none', .9, True, '#4a5a8a', bulk=.95), .3)
    S['pet_ghost'] = P_(lambda: wraith('#a8c0d8', '#a0e8ff', ragged=.5), .2)
    # quarry for the Hunter skill
    S['hunt_rabbit'] = P_(b(lambda: skin('#a08868'), .5, .34, 1.15, .08, 'hare', 'stub', '#201008', '#b09878', hs=1.05, leg=.85, es=.3, fl=.05), 0)
    S['hunt_boar'] = P_(b(lambda: skin('#5a4434'), .8, .6, 1.25, .02, 'boar', 'stub', '#201008', '#5a4636', None, hs=1.2, leg=.85, es=.3), 0)
    S['hunt_stag'] = P_(b(lambda: skin('#8a5c38'), .95, .95, .85, .48, 'stag', 'stub', '#201008', '#94663e', hs=1.05, leg=.75, es=.3, fl=.04, extra=lambda P, S_, f: group(made(horns, 'antler', mat('#c8a878', 0, .5, '#7a5a38', 4), 0, .06, .75), tuple(P + Vector((.02, 0, .1))), (0, 0, -HALF))), 0)
    S['hunt_silverfox'] = P_(b(lambda: skin('#8a90a0'), .85, .62, .85, .2, 'fox', 'bush', '#80c0ff', '#b0b8c8', hs=1.1), 0)
    S['hunt_direbear'] = P_(b(lambda: skin('#3a2c24'), .95, .82, 1.45, .12, 'bear', 'stub', '#ff9030', '#44342a', hs=1.25), 0)
    S['hunt_pheasant'] = P_(lambda: owl('#a8501c', '#e0b060', '#ff4020', False, True), .3)
    S['hunt_salamander'] = P_(b(lambda: mat('#b83018', .1, .3, '#3a1008', 4, cracks=(3, '#ff8010', 8, .07), bump=[('scales', 12, .5)], coat=.6), 1.05, .38, .85, .08, 'lizard', 'whip', '#ffe040', None, '#e08030', hs=1.35, leg=.8), 0)
    S['hunt_cloudray'] = P_(lambda: cloudray(), .3, .2)
    S['hunt_riftstalker'] = P_(b(lambda: mat('#2c1c40', .1, .35, '#140a20', 3, cracks=(2.4, '#c050ff', 8, .06), coat=.5, bump=[('noise', 8, .4)], wear='#a080d0'), 1.05, .85, .95, .08, 'hound', 'whip', '#ff60ff', None, '#5a3a80', hs=1.15, es=6), 0)
    return S


def owl(c, c2, eye, star=False, pheasant=False):
    m = mat(c, 0, .7, c2, 6, (.52, .62), bump=[('scales', 11, .7)], sheen=.4, **({'runes': ('#ffffff', 3, 9)} if star else {}))
    k = Clay((-.8, -.7, -.9), (.8, .9, 1.0), 95, .1)
    k.ball((0, 0, -.1), (.42, .36, .56)).ball((0, -.06, .55), (.33 if not pheasant else .19, .3 if not pheasant else .2, .3 if not pheasant else .2))
    if pheasant:
        k.limb((0, 0, .2), (0, -.05, .5), .2, .15)
    k.mesh(m)
    dk = mat('#0a080a', 0, .05, coat=1)
    for s in (-1, 1):
        if not pheasant:
            lathe([(0, -.02), (.15, -.02), (.17, .02), (0, .03)], mat(c2, 0, .8, bump=[('grain', 12, .5)]), 30, 'Y', loc=(s * .13, -.32, .58), rot=(0, 0, s * .3))
            ball(.085, mat(eye, 0, .05, coat=1, emit=eye, emit_s=.7), loc=(s * .135, -.34, .58), scale=(1, .6, 1))
            ball(.045, dk, loc=(s * .14, -.395, .58), scale=(1, .5, 1))
            plate([(-.05, 0), (.08, 0), (.08, .26)], .05, m, .01, 1, loc=(s * .18, -.05, .78), rot=(0, 0, 0 if s > 0 else math.pi))
        else:
            ball(.03, dk, loc=(s * .13, -.2, .6))
            ball(.07, mat('#d82020', 0, .4), loc=(s * .12, -.18, .55), scale=(.6, 1, 1))
        fm = [mat(c, 0, .7, bump=[('grain', 12, .5)]), mat(c2, 0, .7, bump=[('grain', 12, .5)])]
        for q in range(9):
            o = spline([(0, 0), (.1, -.25), (0, -.62), (-.1, -.25)], 20, True)
            plate(o, .02, fm[q % 2], .005, 1, dome=.03, loc=(s * (.36 + .02 * q), -.18 + q * .06, .2 - .03 * q), rot=(.12, s * .12, s * .9))
    cone(.05, 0, .16, mat('#e0a030', 0, .3), 8, loc=(0, -.32 if not pheasant else -.22, .5 if not pheasant else .55), rot=(HALF + .6, 0, 0))
    if pheasant:
        for q in range(9):
            o = spline([(0, 0), (.06, .5), (0, 1.5 - .1 * abs(q - 4)), (-.06, .5)], 24, True)
            plate(o, .02, mat('#c87830', 0, .7, '#4a2410', 5, bump=[('grain', 12, .5)]), .005, 1, loc=(0, .3, -.3), rot=(-1.0, (q - 4) * .13, 0))
    for s in (-1, 1):
        for q in (-1, 0, 1):
            tube(spline([(s * .15, -.12, -.62), (s * .15 + q * .06, -.26, -.68), (s * .15 + q * .08, -.34, -.76)], 8), lambda t: .03 * (1 - .7 * t), mat('#e0a030', 0, .4), 7)


def phoenix():
    m = mat('#ff7a18', 0, .4, '#ffd040', 4, emit='#ff4a08', emit_s=.45, bump=[('scales', 11, .6)])
    k = Clay((-.6, -.9, -.9), (.6, .9, 1.2), 95, .1)
    k.ball((0, 0, 0), (.28, .32, .42)).path([(0, -.05, .3), (0, -.2, .6), (0, -.22, .85)], [.18, .11, .13], n=8)
    k.mesh(m)
    fm = mat('#ff9020', 0, .5, '#ff3a08', 3, emit='#ff5a10', emit_s=.7, bump=[('grain', 12, .4)])
    for s in (-1, 1):
        wing(s, None, m, 1.35, 1.0, .15, .1, feathers=fm)
        ball(.03, glow('#ffffff', 5), loc=(s * .08, -.32, .9))
    cone(.045, 0, .16, mat('#ffe080', .3, .3), 8, loc=(0, -.32, .85), rot=(HALF + .4, 0, 0))
    for q in range(5):
        tube(spline([(0, -.15, .95), (.05 * (q - 2), .0, 1.15), (.12 * (q - 2), .1, 1.3)], 10), lambda t: .03 * (1 - .8 * t), glow('#ffb030', 3), 6)
    for q in range(7):
        a = (q - 3) * .2
        tube(spline([(0, .15, -.35), (math.sin(a) * .5, .3, -.8), (math.sin(a) * .9 + .1, .3, -1.25), (math.sin(a) * 1.0, .25, -1.6)], 24), lambda t: .08 * math.sin(math.pi * (.15 + .85 * t)) + .003, fm if q % 2 else glow('#ffa030', 2), 8, flat=.5)


def cloudray():
    m = mat('#b0c8f0', .1, .3, '#6a80d0', 3, coat=.6, runes=('#ffffff', 3, 8), sss=.2)
    o = spline([(0, -.7), (.3, -.55), (1.2, -.05), (1.35, .15), (.6, .3), (.15, .6), (-.15, .6), (-.6, .3), (-1.35, .15), (-1.2, -.05), (-.3, -.55)], 80, True)
    p = plate(o, .12, m, .04, 2, dome=.25)
    g_ = group([p], rot=(-.75, 0, .3))
    tube(spline([(0, .55, 0), (.1, 1.0, .1), (-.1, 1.5, .25), (.15, 1.9, .2)], 24), lambda t: .06 * (1 - .9 * t), m, 8)
    eyes(.2, -.62, .12, .05, '#fff0a0', 5, False)


# ------------------------------------------------------------------ the eight you can be
def heroes():
    """hooded, helmed or masked, so that anyone can be behind them"""
    def robed(c, hood, eye, trim, props, w=1.0, b=1.0):
        A = body(skin('#b8a898'), w, b, pose='cast', thin=True)
        fingers(A, skin('#b8a898'), .022, .09)
        robe(A, c, trim)
        cowl(A, hood, eye, .36, trim)
        props(A)
        return A

    def clad(under, props, w=1.0, b=1.0):
        A = body(mat(under, 0, .8, bump=[('weave', 30, .3)]), w, b, pose='ready')
        props(A)
        return A

    def jerkin(A, hide, s=.47):
        put(G.tunic, (0, 0, 1.3), (0, 0, 0), (s, s * .98, .43), G.hide_mats(hide)[0], 1)

    def look(A, c):
        eyes(.09, A['top'].y - .26, A['top'].z + .18, .02, c, 5, False)
    D = {}
    D['hero_1'] = P_(lambda: robed('#7a6a48', '#8a7a54', '#ffdf90', '#b89040', lambda A: hold(A, lambda: G.staff(tier('bronze'), 'oak', 0), 1, (-.06, .06, 0), .7, (0, 0, .1))), .25)
    D['hero_2'] = P_(lambda: clad('#4a4a38', lambda A: (jerkin(A, 'leather'), cowl(A, '#2f5a34', '#c8ffa0', .36, '#a08848'), cloak(A, '#2f5a34', 1.3, .2, 3), loin(A, '#3a2c1c', .5), bracer(A, tier('bronze')['m'], tier('bronze')['t']), hold(A, G.bow, 1, (0, .1, 0), .6, (0, 0, .1), 'yew', True))), .28)
    D['hero_3'] = P_(lambda: robed('#2c4a8a', '#2c4a8a', '#a0d8ff', '#d8c070', lambda A: put(lambda: Q.charm('#7a2a20', '#ffc050', 'book'), tuple(A['hand'][0] + Vector((0, -.1, .1))), (-.4, 0, -.3), .26)), .24)
    D['hero_4'] = P_(lambda: clad('#3c3438', lambda A: (helm_on(A, 'steel', 2, .35), plates(A, 'steel', 2), cloak(A, '#8a2420', 1.35, 0, 1), bracer(A, tier('steel')['m'], tier('steel')['t']), greave(A, tier('steel')['m'], tier('steel')['t']), loin(A, '#6a2420', .5), hold(A, G.sword, 1, (-.5, .35, 0), .55, (0, 0, .12), 'steel'), look(A, '#ffd890')), 1.05), .28)
    D['hero_5'] = P_(lambda: clad('#2c4858', lambda A: (jerkin(A, 'wolfhide'), cowl(A, '#1f6a78', '#a0fff0', .36, '#c8a860'), cloak(A, '#1f6a78', 1.05, .3, 5), loin(A, '#e0d4b8', .45), hold(A, G.scimitar, 1, (-.5, .4, 0), .52, (0, 0, .05), 'steel'))), .3)
    D['hero_6'] = P_(lambda: robed('#e4dcc8', '#ece4d0', '#ffe080', '#d8a840', lambda A: put(lambda: Q.charm('#ffe0a0', '#ffc850', 'lantern'), tuple(A['hand'][0] + Vector((0, -.14, .02))), (0, 0, 0), .26)), .22)
    D['hero_7'] = P_(lambda: clad('#5a4636', lambda A: (jerkin(A, 'boarhide', .56), helm_on(A, 'bronze', 1, .36), loin(A, '#4a2c1c', .6), bracer(A, tier('bronze')['m'], tier('bronze')['t']), hold(A, G.warhammer, 1, (-.4, .3, 0), .58, (0, 0, .1), 'iron'), look(A, '#ffb060')), 1.2, 1.2), .25)
    D['hero_8'] = P_(lambda: robed('#2a2236', '#241c30', '#d090ff', '#8a78b0', lambda A: (cloak(A, '#1c1628', 1.35, .5, 2), put(lambda: Q.charm('#a080ff', '#9050ff', 'shard'), tuple(A['hand'][0] + Vector((0, -.14, .2))), (0, 0, 0), .2))), .22)
    return D
