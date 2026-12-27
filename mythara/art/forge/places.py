"""Places: region landscapes, dungeon halls and the rooms of your house."""
from .core import *
from . import core as C
from . import gear as G
from . import goods as Q
from . import beasts as B
from .gear import HALF, tier

R = random.Random


# ------------------------------------------------------------------ kit
def noise2(x, y, seed=0, oct=5, f=1.0, ridge=False):
    """Fractal value noise on arrays."""
    r = np.random.RandomState(seed)
    tab = r.rand(256, 256).astype('f')
    out, amp, tot = 0, 1.0, 0
    for o in range(oct):
        u, v = x * f + 37.1 * o + 1000, y * f + 11.7 * o + 1000
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        i0, i1, j0, j1 = i % 256, (i + 1) % 256, j % 256, (j + 1) % 256
        n = (tab[i0, j0] * (1 - a) + tab[i1, j0] * a) * (1 - b) + (tab[i0, j1] * (1 - a) + tab[i1, j1] * a) * b
        if ridge:
            n = 1 - np.abs(n * 2 - 1)
            n = n * n
        out, tot = out + n * amp, tot + amp
        amp *= .5
        f *= 2.03
    return out / tot


def land(h, m, x=(-30, 30), y=(-6, 60), n=(260, 260), smooth=180, loc=(0, 0, 0)):
    """A ground sheet: h(X, Y) gives height. The grid is denser near the camera."""
    X = np.linspace(x[0], x[1], n[0])
    t = np.linspace(0, 1, n[1]) ** 1.7
    Y = y[0] + (y[1] - y[0]) * t
    X, Y = np.meshgrid(X, Y)
    Z = h(X, Y)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    w = n[0]
    i = (np.arange(n[1] - 1)[:, None] * w + np.arange(w - 1)[None]).ravel()
    F = np.stack([i, i + 1, i + w + 1, i + w], 1)
    me = bpy.data.meshes.new('land')
    me.from_pydata(V.tolist(), [], F.tolist())
    me.update()
    return finish_mesh(me, m, smooth, loc=loc)


def clone(proto, loc, rot=0.0, s=1.0, tilt=(0, 0)):
    """An instance that shares geometry with its prototype (a list of objects at the origin)."""
    e = link(bpy.data.objects.new('i', None))
    e.location, e.rotation_euler, e.scale = loc, (tilt[0], tilt[1], rot), (s, s, s) if isinstance(s, (int, float)) else s
    for o in proto:
        c = o.copy()
        c.hide_render = False
        link(c)
        if o.parent is None or o.parent.name.startswith('proto'):
            c.parent = e
            c.matrix_parent_inverse = Matrix()
    return e


def proto(fn, *a, **k):
    """Builds something once, bakes it into plain meshes at the origin and hides it."""
    before = set(bpy.context.scene.objects)
    fn(*a, **k)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    new = [o for o in bpy.context.scene.objects if o not in before]
    keep = []
    for o in [o for o in new if o.type == 'MESH']:
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev)
        me.transform(o.matrix_world)
        k_ = bpy.data.objects.new('p', me)
        keep.append(k_)
    for o in new:
        bpy.data.objects.remove(o)
    for k_ in keep:
        link(k_)
        k_.hide_render = True
    return keep


def scatter(protos, n, xs, ys, h, seed=0, s=(.8, 1.3), keep=None, tilt=.05, sink=0):
    r = R(seed)
    c = 0
    for _ in range(n * 6):
        if c >= n:
            break
        x, y = r.uniform(*xs), ys[0] + (ys[1] - ys[0]) * r.random() ** 1.3
        if keep and not keep(x, y):
            continue
        z = float(h(np.array([[x]]), np.array([[y]]))[0, 0]) - sink
        clone(r.choice(protos), (x, y, z), r.uniform(0, TAU), r.uniform(*s), (r.uniform(-tilt, tilt), r.uniform(-tilt, tilt)))
        c += 1


def pine(c='#2f5030', c2='#1c3422', h=4.0, snow=None, seed=0, tiers=7):
    r = R(seed)
    tube([(0, 0, 0), (.03, 0, h)], lambda t: .13 * (1 - .85 * t), mat('#4a3424', 0, .9, bump=[('grain', 4, .8)]), 8)
    m = mat(c, 0, .8, c2, 2, wear=tuple(min(1, x * 1.8 + .02) for x in srgb(c)[:3]), wear_r=.08)
    V, F = [], []
    for q in range(tiers):
        t = q / tiers
        z = h * (.22 + .74 * t)
        rad = (1 - t) ** .85 * h * .27 + .06
        k = 15
        b = len(V)
        V.append((0, 0, z + h * .2))
        for i in range(k * 2):
            a = TAU * i / (k * 2) + q
            rr = rad * (1 if i % 2 == 0 else .62) * r.uniform(.85, 1.12)
            V.append((rr * math.cos(a), rr * math.sin(a), z - (.1 * h / 4 if i % 2 == 0 else 0) - r.uniform(0, .06)))
        F += [(b, b + 1 + i, b + 1 + (i + 1) % (k * 2)) for i in range(k * 2)]
        if snow:
            b = len(V)
    obj(V, F, m, 20)
    if snow:
        obj([(x * .93, y * .93, z + .05) for x, y, z in V], F, snow, 20)


def dead(c='#2c2420', h=3.5, seed=0):
    r = R(seed)
    m = mat(c, 0, .9, bump=[('grain', 4, .9)])

    def br(p, d, L, w, k):
        P = [p]
        for _ in range(4):
            d = (d + Vector((r.uniform(-.35, .35), r.uniform(-.25, .25), r.uniform(-.05, .25)))).normalized()
            P.append(P[-1] + d * L / 4)
        tube(spline(P, 14), lambda t: w * (1 - .6 * t), m, 7)
        if k:
            for q in range(r.choice((2, 3))):
                a = P[r.randint(2, 4)]
                br(a, (d + Vector((r.uniform(-1.1, 1.1), r.uniform(-.7, .7), r.uniform(-.1, .5)))).normalized(), L * r.uniform(.5, .75), w * .5, k - 1)
    br(Vector((0, 0, -.1)), Vector((r.uniform(-.2, .2), 0, 1)), h * .6, .17 * h / 3.5, 3)


def broad(c, h=3.2, seed=0, trunk='#4a3828', emit=None):
    r = R(seed)
    tube(spline([(0, 0, -.1), (r.uniform(-.15, .15), 0, h * .3), (r.uniform(-.2, .2), 0, h * .62)], 12), lambda t: .2 * (1 - .5 * t) * h / 3, mat(trunk, 0, .9, bump=[('grain', 4, .9)]), 9)
    Q.foliage(c, [((r.uniform(-.8, .8) * h / 3.2, r.uniform(-.5, .5) * h / 3.2, h * r.uniform(.6, .95)), r.uniform(.7, 1.2)) for _ in range(8)], .5 * h / 3.2, seed, emit, .5 if emit else 0, n=130, leaf_s=.17)


def giant_trunk(c='#33291f', h=22, r0=.9, seed=0, moss='#40582a'):
    r = R(seed)
    m = mat(c, 0, .95, moss, 1.2, (.5, .68), bump=[('grain', 2, 1.2), ('plates', 1.5, .8, (1, 1, .3))], wear=tuple(x * 2 for x in srgb(c)[:3]))
    tube(spline([(0, 0, -.4), (r.uniform(-.2, .2), 0, h * .3), (r.uniform(-.6, .6), 0, h)], 24), lambda t: r0 * (1 - .4 * t) * (1 + .9 * math.exp(-t * 26)), m, 22)
    for q in range(6):
        a = TAU * q / 6 + r.random()
        tube(spline([(.5 * r0 * math.cos(a), .5 * r0 * math.sin(a), 1.0), (1.3 * r0 * math.cos(a), 1.3 * r0 * math.sin(a), .25), (2.2 * r0 * math.cos(a + .3), 2.2 * r0 * math.sin(a + .3), -.15)], 14), lambda t: .3 * r0 * (1 - .8 * t), m, 9)


def tuft(c='#6a8a3a', n=16, h=.35, seed=0, em=None):
    r = R(seed)
    V, F = [], []
    for q in range(n):
        a, d = r.uniform(0, TAU), r.uniform(0, .22)
        x, y = d * math.cos(a), d * math.sin(a)
        w, hh = .02, h * r.uniform(.5, 1.1)
        lx, ly = r.uniform(-.14, .14), r.uniform(-.14, .14)
        b = len(V)
        V += [(x - w, y, 0), (x + w, y, 0), (x + lx * .5 + w * .7, y + ly * .5, hh * .6), (x + lx * .5 - w * .7, y + ly * .5, hh * .6), (x + lx, y + ly, hh)]
        F += [(b, b + 1, b + 2, b + 3), (b + 3, b + 2, b + 4)]
    return obj(V, F, mat(c, 0, .7, tuple(x * .55 for x in srgb(c)[:3]), 5, sss=.1, **({'emit': em, 'emit_s': .5} if em else {})), 180)


def cottage(roof='#8a6a38', wall='#cbb890', lit='#ffb040', w=1.5, d=1.2, h=1.1, chim=True, seed=0, thatch=True):
    W = mat(wall, 0, .9, tuple(x * .7 for x in srgb(wall)[:3]), 3, bump=[('noise', 9, .5)])
    T = mat('#4a3222', 0, .85, bump=[('grain', 5, .7)])
    box((w, d, h), W, .03, loc=(0, 0, h / 2))
    box((w * 1.04, d * 1.04, .28), mat('#6a6862', 0, .9, '#4a4844', 5, bump=[('plates', 6, 1)]), .03, loc=(0, 0, .12))
    rm = mat(roof, 0, .95, tuple(x * .55 for x in srgb(roof)[:3]), 5, bump=[('grain', 14, 1, (1, 1, 1))] if thatch else [('scales', 5, 1)])
    H = w * .55
    for s in (-1, 1):
        plate([(-d * .62, 0), (d * .62, 0), (d * .62, math.hypot(w * .62, H * 1.24)), (-d * .62, math.hypot(w * .62, H * 1.24))], .13, rm, .04, 2, loc=(s * w * .62, 0, h - H * .24), rot=(0, -s * (HALF - math.atan2(H, w / 2)), HALF * s))
    obj([(-w / 2, -d / 2, h), (w / 2, -d / 2, h), (0, -d / 2, h + H), (-w / 2, d / 2, h), (w / 2, d / 2, h), (0, d / 2, h + H)], [(0, 1, 2), (4, 3, 5), (0, 2, 5, 3), (1, 4, 5, 2)], W, 20)
    for x in (-w / 2, 0, w / 2):
        box((.07, .05, h), T, .01, loc=(x, -d / 2 - .02, h / 2))
    box((w, .05, .07), T, .01, loc=(0, -d / 2 - .02, h))
    for s in (-1, 1):
        box((.07, .05, H * 1.05), T, .01, loc=(s * w * .2, -d / 2 - .02, h + H * .32), rot=(0, s * .62, 0))
    gl = mat(lit, 0, .5, emit=lit, emit_s=4)
    box((w * .2, .05, h * .3), gl, .01, loc=(w * .26, -d / 2 - .03, h * .58))
    box((w * .2, .05, h * .3), gl, .01, loc=(-w * .26, -d / 2 - .03, h * .58)) if seed % 2 else box((w * .2, .06, h * .6), T, .02, loc=(-w * .26, -d / 2 - .03, h * .3))
    box((w * .14, .05, h * .2), gl, .01, loc=(0, -d / 2 - .03, h + H * .35))
    if chim:
        box((.2, .2, .7), mat('#6a625a', 0, .9, bump=[('plates', 8, 1)]), .02, loc=(w * .27, .1, h + H * .72))


def spire(c='#8a8494', roof='#3a3a5a', h=6, r=.7, lit='#ffc860', seed=0, broken=False, trim='#c8a050'):
    m = mat(c, 0, .85, tuple(x * .6 for x in srgb(c)[:3]), 2, bump=[('plates', 3, .8), ('noise', 6, .4)], wear=tuple(min(1, x * 1.6) for x in srgb(c)[:3]))
    t = mat(trim, 1, .35)
    lathe([(r * 1.3, 0), (r * 1.15, h * .06), (r, h * .1), (r * .92, h * .55), (r * 1.18, h * .6), (r * 1.18, h * .64), (r * .85, h * .66), (r * .8, h * .8), (r * 1.0, h * .83)], m, 10, smooth=20, caps=broken)
    ring(r * 1.18, .04, t, 30, 6, loc=(0, 0, h * .62), rot=(0, 0, 0))
    if not broken:
        lathe([(r * 1.12, h * .82), (r * .55, h * 1.05), (r * .14, h * 1.32), (0, h * 1.5)], mat(roof, .3, .5, bump=[('scales', 6, .8)]), 10, smooth=20)
        cone(.03, 0, .5, t, 6, loc=(0, 0, h * 1.48))
    gl = mat(lit, 0, .5, emit=lit, emit_s=5)
    for q in range(3):
        for k in range(3):
            a = -HALF + (k - 1) * .75
            plate(spline([(-.09, 0), (.09, 0), (.09, .22), (0, .36), (-.09, .22)], 20, True), .04, gl, .005, 1, loc=(r * .98 * math.cos(a), r * .98 * math.sin(a), h * (.2 + q * .15)), rot=(0, 0, a + HALF))


def pillar(c='#a89a80', h=3, r=.28, broken=0, seed=0):
    m = mat(c, 0, .85, tuple(x * .6 for x in srgb(c)[:3]), 3, bump=[('noise', 6, .6)], wear=tuple(min(1, x * 1.5) for x in srgb(c)[:3]))
    H = h * (1 - broken)
    k = Clay((-.6, -.6, -.1), (.6, .6, H + .4), 60, .02)
    k.limb((0, 0, .1), (0, 0, H), r, r * .88)
    k.d = k.d + .02 * np.cos(np.arctan2(k.Y, k.X) * 12)
    k.box((0, 0, .06), (r * 1.6, r * 1.6, .12), .02, k=.01)
    if not broken:
        k.box((0, 0, H + .05), (r * 1.6, r * 1.6, .1), .02, k=.01)
    else:
        k.cut((.4, .1, 1), H * .93)
    k.rough(.02, 5, seed)
    k.mesh(m, 60)


def shroom(cap, stem='#c8c0b0', h=4, r=1.6, em=None, es=.8, seed=0):
    rr = R(seed)
    x = rr.uniform(-.4, .4)
    tube(spline([(0, 0, -.2), (x * .6, 0, h * .5), (x, 0, h)], 16), lambda t: r * (.24 - .1 * t + .1 * (1 - t) ** 6), mat(stem, 0, .7, bump=[('grain', 5, .6)], sss=.1, **({'emit': em, 'emit_s': es * .12} if em else {})), 14)
    lathe([(0, r * .55), (r * .5, r * .45), (r * .9, r * .1), (r, -r * .12), (r * .8, -r * .06), (0, r * .05)], mat(cap, 0, .4, tuple(q * .4 for q in srgb(cap)[:3]), 2, coat=.4, **({'emit': em, 'emit_s': es * .35} if em else {})), 40, smooth=80, loc=(x, 0, h), rot=(rr.uniform(-.15, .15), rr.uniform(-.15, .15), 0))
    if em:
        for q in range(12):
            a = rr.uniform(0, TAU)
            e = rr.uniform(.3, 1.2)
            ball(rr.uniform(.05, .13) * r, mat(em, 0, .4, emit=em, emit_s=es * 2), 10, 6, loc=(x + r * .86 * math.cos(a) * math.sin(e), r * .86 * math.sin(a) * math.sin(e), h + r * .5 * math.cos(e)), scale=(1, 1, .5))


def isle(m_top, m_rock, r=3, seed=0, depth=1.3):
    k = Clay((-r * 1.25, -r * 1.25, -r * depth * 1.2), (r * 1.25, r * 1.25, r * .5), 80, r * .15)
    a = np.arctan2(k.Y, k.X)
    q = np.sqrt(k.X ** 2 + k.Y ** 2)
    edge = r * (1 + .13 * np.sin(a * 3 + seed) + .07 * np.sin(a * 7 + seed * 2))
    prof = np.clip(-k.Z / (r * depth), 0, 1)
    w = edge * (1 - prof) ** .62 * (1 + .1 * np.sin(k.Z * 5 / r + 3 * np.sin(a * 2)))
    k.d = np.maximum(np.maximum(q - w, k.Z - .06 * r * np.sin(k.X * 2 / r + seed)), -k.Z - r * depth).astype('f') * .6
    k.rough(.04 * r, 3 / r, seed)
    k.mesh(m_rock, 60)
    n = 40
    V = [(0, 0, .1 * r)] + [((r * (1 + .13 * math.sin(3 * t + seed) + .07 * math.sin(7 * t + seed * 2)) * 1.02) * math.cos(t), (r * (1 + .13 * math.sin(3 * t + seed) + .07 * math.sin(7 * t + seed * 2)) * 1.02) * math.sin(t), .02 * r) for t in np.linspace(0, TAU, n, endpoint=False)]
    obj(V, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], m_top, 180, sub=2)


def sky_img(w, h, top, mid, low, clouds=None, cseed=0, camt=.5, cscale=3.0, stars=0, disc=None, aurora=None, horizon=.62, streak=1.0):
    """The sky, painted: gradient, lit clouds, stars, sun or moon, aurora. Linear RGB."""
    lin = lambda c: np.array(srgb(c)[:3])
    v = np.linspace(0, 1, h)[:, None]
    u = np.linspace(-1, 1, w)[None] * w / h
    t = np.clip(v / horizon, 0, 1)
    s = np.where((t < .55)[..., None], lin(top) * (1 - t / .55)[..., None] + lin(mid) * (t / .55)[..., None], lin(mid) * (1 - (t - .55) / .45)[..., None] + lin(low) * ((t - .55) / .45)[..., None])
    s = np.broadcast_to(s, (h, w, 3)).copy()
    U, V = np.broadcast_to(u, (h, w)), np.broadcast_to(v, (h, w))
    if stars:
        r = np.random.RandomState(5)
        for _ in range(stars):
            x, y, b = r.randint(2, w - 2), int(r.rand() ** 1.3 * h * horizon), r.rand() ** 4
            s[max(0, y - 1):y + 1, x:x + 2] += (.12 + 1.6 * b) * np.array([1, .97, 1.08])
    if aurora:
        for q, c in enumerate(aurora):
            y0 = .2 + .09 * q + .07 * np.sin(U * 1.7 + q * 1.3) + .03 * np.sin(U * 4.1 + q)
            ray = .55 + .45 * noise2(U * 9, V * .0 + q, 7 + q, 3)
            d = V - y0
            s += lin(c) * (np.where(d < 0, np.exp(d * 9), np.exp(-d * 34)) * ray * .9)[..., None]
    lit = 0
    if disc:
        dx, dy, dr, dc, ds = disc
        q = np.sqrt((U - dx) ** 2 + ((V - dy)) ** 2 * (1.0))
        s += lin(dc) * (np.exp(-q * 3.2) * .55 * ds + np.exp(-q * 12) * .6 * ds)[..., None]
        s = np.where((q < dr)[..., None], lin(dc) * ds * 2.2 * (1 - .18 * noise2(U * 14, V * 14, 3, 4))[..., None], s)
        lit = np.exp(-q * 1.6)
    if clouds:
        pv = 1 / np.maximum(horizon - V + .12, .05)
        n = noise2(U * cscale * pv * .16 * streak + 5, pv * cscale * .5, cseed, 6)
        n2 = noise2(U * cscale * pv * .16 * streak + 5.12, pv * cscale * .5 + .16, cseed, 6)
        a = np.clip((n - (1 - camt)) * 3.4, 0, 1) * np.clip((horizon + .02 - V) * 9, 0, 1)
        sh = np.clip(.5 + (n - n2) * 5, 0, 1)
        c0, c1 = lin(clouds[0]), lin(clouds[1])
        col = c0 * (1 - sh)[..., None] + c1 * sh[..., None]
        col = col * (1 + 1.4 * np.asarray(lit)[..., None] if disc else 1)
        s = s * (1 - a[..., None] * .92) + col * a[..., None] * .92
    return s


def grade(rgb, bg, exposure=1.0, bloom=.5, paint=2, sat=1.12, vig=.35, contrast=1.06, tint=None):
    """Puts a render over its sky and finishes it like a painting."""
    a = np.clip(rgb[..., 3:4], 0, 1)
    x = rgb[..., :3] + bg * (1 - a)
    x = x * exposure
    k = max(2, x.shape[1] // 90)
    hi = np.maximum(x - 1.0, 0)
    for q, w_ in ((k * .5, .5), (k * 1.6, .3), (k * 4.5, .2)):
        x = x + bloom * w_ * C._blur(hi, q)
    x = C.to_srgb(C.filmic(x, 1.0))
    if paint:
        x = C.kuwahara(x, paint)
    g = x.mean(-1, keepdims=True)
    x = np.clip(g + (x - g) * sat, 0, 1)
    x = np.clip((x - .5) * contrast + .5, 0, 1)
    if tint is not None:
        x = x * (1 - tint[1]) + x * np.array(tint[0]) * tint[1]
    h, w = x.shape[:2]
    V, U = np.mgrid[0:h, 0:w]
    d = np.sqrt(((U / w - .5) * 1.15) ** 2 + ((V / h - .5) * 1.0) ** 2)
    x = x * (1 - vig * np.clip((d - .28) * 1.9, 0, 1) ** 1.5)[..., None]
    return Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1'), 'RGB')


def scene(build, size=(1024, 576), samples=18):
    """A job: build() sets fog, lights and camera, and returns the sky plus grading options."""
    def job(path):
        q = float(os.environ.get('FORGE_PREVIEW', '1'))
        w, h = int(size[0] * q), int(size[1] * q)
        reset()
        setup(w, h, samples if q == 1 else 16, world='#8090a8', world_strength=.5)
        bg, opt = build(w, h)
        px = render()
        if bg is None:
            bg = np.zeros((h, w, 3))
        grade(px, bg, paint=(2 if q == 1 else 1), **opt).save(path)
    return job


def world(c, s):
    bg = bpy.context.scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = srgb(c), s


def cam(loc, target, lens=28):
    c = camera(loc, target, lens=lens)
    return c


def water(c='#1c4a5a', y=(-10, 90), x=(-60, 60), z=0, rough=.08, rip=1.2, em=None):
    kw = {'emit': em, 'emit_s': .25} if em else {}
    obj([(x[0], y[0], z), (x[1], y[0], z), (x[1], y[1], z), (x[0], y[1], z)], [(0, 1, 2, 3)], mat(c, 0, rough, coat=1, spec=1, bump=[('noise', rip, .25, (1, 2.6, 1)), ('noise', rip * 4, .1, (1, 2.2, 1))], dirt=0, **kw))


# ------------------------------------------------------------------ the fifteen regions
def regions():
    J = {}

    def add(k):
        def deco(f):
            J[k] = f
            return f
        return deco

    @add('hearthmere')
    def _(w, h):
        set_fog(('#f0c090', 10, 60, .82))
        world('#a8c0e8', .55)
        sun((1.18, 0, -.95), 5.2, '#ffc880', .02)
        H = lambda X, Y: .9 * noise2(X, Y, 1, 4, .09) * np.clip((Y + 2) / 8, .15, 1.6) * 2 - 1.1 + .02 * Y + 7 * np.clip((Y - 30) / 30, 0, 1) ** 1.6 * noise2(X, Y, 5, 5, .05, True) * 1.5 - 1.5 * np.exp(-((X - 4 - .35 * Y) / 3.2) ** 2) * (Y < 40)
        land(H, mat('#6f8f3a', 0, .9, '#4a6a2c', .6, wear='#c0c860', bump=[('noise', 3, .5)]), (-40, 40), (-5, 62))
        water('#5a90b0', z=-1.0)
        cs = [proto(cottage, '#9a7038', seed=1), proto(cottage, '#8a5a30', '#d8c8a0', seed=2, w=1.8), proto(cottage, '#7a4a34', seed=3, thatch=False)]
        for i, (x, y, rz, s) in enumerate([(-3.2, 7, .35, 1.25), (-5.6, 9.5, .1, 1.2), (-1.4, 10.5, -.2, 1.1), (-7.2, 6.2, .6, 1.2), (-3.6, 13, 0, 1.1), (-.2, 14.5, -.3, 1.0), (-6.6, 15, .2, 1.1)]):
            clone(cs[i % 3], (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0]) - .05), rz, s)
        # mill
        z = float(H(np.array([[1.4]]), np.array([[12.]]))[0, 0])
        clone(proto(lambda: (lathe([(1.0, 0), (.72, 2.6), (.8, 2.7), (.45, 3.3), (0, 3.6)], mat('#d0c4a8', 0, .9, '#a89878', 3, bump=[('noise', 8, .6)]), 14, smooth=20), [plate([(-.03, 0), (.03, 0), (.03, 1.7), (.32, 1.7), (.32, .35), (.03, .35)], .03, mat('#c8a878', 0, .8, bump=[('weave', 8, .8)]), .005, 1, loc=(0, -.95, 2.75), rot=(0, .5 + q * HALF, 0)) for q in range(4)])), (1.4, 12, z), .35, 1.1)
        ps = [proto(pine, seed=q, h=3.6 + q * .5) for q in range(3)] + [proto(broad, '#8a9a34', 3.0, 4), proto(broad, '#c08a2c', 2.8, 6)]
        scatter(ps[:3], 70, (-30, 30), (14, 45), H, 3, keep=lambda x, y: abs(x - 4 - .35 * y) > 5 and not (-9 < x < 3 and y < 17))
        scatter(ps[3:], 12, (-14, 14), (5, 20), H, 5, keep=lambda x, y: abs(x - 4 - .35 * y) > 3.4 and not (-9 < x < 3), s=(.8, 1.2))
        scatter([proto(tuft, '#8aa040', seed=q) for q in range(3)] + [proto(tuft, '#c8b050', seed=9)], 420, (-8, 8), (-1.5, 9), H, 6, (.7, 1.5))
        clone(ps[1], (5.6, 4.4, float(H(np.array([[5.6]]), np.array([[4.4]]))[0, 0])), 0, 1.6)
        cam((0, -4, 2.1), (-.6, 12, 1.5), 26)
        return sky_img(w, h, '#3a6ab0', '#90b0d0', '#ffd8a0', ('#a89098', '#fff0d8'), 4, .52, 2.6, disc=(.75, .5, .035, '#ffe0a0', 1.4)), dict(exposure=1.05)

    @add('whisperwood')
    def _(w, h):
        set_fog(('#7fae90', 5, 34, .96))
        world('#80b0a0', .55)
        sun((.75, .15, .4), 4.0, '#e8ffc0', .03)
        H = lambda X, Y: .7 * noise2(X, Y, 2, 4, .2) - .5 + .5 * np.clip(np.abs(X) - 1.4, 0, 3) * .35
        land(H, mat('#3f5a2c', 0, .95, '#4a3a24', .8, wear='#8aa850', bump=[('noise', 4, 1)]), (-22, 22), (-5, 40))
        ts = [proto(giant_trunk, seed=q, r0=.8 + .15 * q) for q in range(3)]
        for i, (x, y) in enumerate([(-3.4, 3), (3.9, 2.2), (-6, 7), (5.6, 7.5), (-2.8, 11), (2.7, 12.5), (-8, 13), (8.4, 13.5), (-4.6, 17), (5, 18), (.6, 22), (-1.8, 26), (-9, 22), (9, 23), (3, 29), (-6, 30)]):
            clone(ts[i % 3], (x, y, 0), i * 1.3, 1)
        scatter([proto(tuft, '#5a8a3a', 20, .5, q) for q in range(3)], 260, (-7, 7), (-1.5, 14), H, 6, (.7, 1.8), keep=lambda x, y: abs(x) > .9)
        scatter([proto(Q.mushrooms, '#c04a30', '#e8dcc4', None, '#fff'), proto(Q.mushrooms, '#60c0a0', '#d0f0e0', '#60ffc0', None)], 26, (-5, 5), (0, 9), H, 8, (.18, .36), keep=lambda x, y: abs(x) > 1.1, sink=-.12)
        scatter([proto(lambda: rock(.6, mat('#5a6050', 0, .95, '#4a6a30', 2, bump=[('noise', 6, .8)]), 3, 3))], 14, (-7, 7), (1, 14), H, 9, (.6, 1.6), keep=lambda x, y: abs(x) > 1.3)
        for q in range(22):
            r = R(q)
            ball(.035, mat('#fff', 0, .5, emit='#d8ff80', emit_s=16), 8, 6, loc=(r.uniform(-4, 4), r.uniform(1, 10), r.uniform(.5, 3)))
        for q in range(6):  # shafts of light
            obj([(-2.5 + q * 1.4, 9 + q, 13), (-1.9 + q * 1.4, 9 + q, 13), (-3.0 + q * 1.4, 8 + q, 0), (-4.2 + q * 1.4, 8 + q, 0)], [(0, 1, 2, 3)], mat('#fff', 0, 1, emit='#d0ffb0', emit_s=.10, alpha=.06, dirt=0))
        cam((0, -3.6, 1.5), (0, 10, 2.8), 24)
        return sky_img(w, h, '#5a9a80', '#a0d0a8', '#c0e0b8'), dict(exposure=1.0, bloom=.7)

    @add('copperfang')
    def _(w, h):
        set_fog(('#e09868', 12, 60, .8))
        world('#c09088', .5)
        sun((1.2, 0, .8), 5.5, '#ffb070', .03)
        H = lambda X, Y: 5.5 * np.clip((np.abs(X + .5) - 2.5 + 1.5 * noise2(X, Y, 3, 3, .3)) / 6, 0, 1.6) ** 1.2 * noise2(X, Y, 7, 5, .12, True) * 1.6 + 9 * np.clip((Y - 13) / 16, 0, 1.2) * noise2(X, Y, 8, 5, .1, True) - .2
        land(H, mat('#a86a40', 0, .95, '#7a4a34', .7, wear='#e8b080', bump=[('plates', 1.2, 1), ('noise', 5, .8)]), (-32, 32), (-5, 50), smooth=40)
        wd = mat('#5a3c24', 0, .85, bump=[('grain', 4, .9)])
        def mine():
            ball(1.5, mat('#0a0606', 0, 1), loc=(0, .8, 1.0), scale=(1, .5, 1))
            for s in (-1, 1):
                box((.28, .3, 2.5), wd, .04, loc=(s * 1.25, 0, 1.2), rot=(0, s * .06, 0))
            box((3.2, .36, .32), wd, .04, loc=(0, 0, 2.45))
            box((1.8, .1, .5), wd, .03, loc=(0, -.2, 2.9), rot=(0, .06, 0))
            for s in (-1, 1):
                box((.07, 9, .08), mat('#8a8480', 1, .4), .01, loc=(s * .42, -4, .1))
            for q in range(12):
                box((1.3, .18, .07), wd, .02, loc=(0, -.4 - q * .7, .04))
        clone(proto(mine), (-.5, 11.5, .55), .0, 1.35)
        clone(proto(lambda: (box((1.1, 1.5, .7), mat('#6a4a34', .3, .6, bump=[('grain', 4, .6)]), .05, loc=(0, 0, .7)), [Q.ore(mat('#c87840', .8, .4), '#7a5a4a', 5, 2)], [ring(.24, .06, mat('#4a4648', 1, .4), 20, 8, loc=(s * .6, y, .28), rot=(0, HALF, 0)) for s in (-1, 1) for y in (-.45, .45)])), (1.9, 3.8, .1), .5, .95)
        def totem():
            tube([(0, 0, 0), (.05, 0, 3)], .1, wd, 8)
            B.put(Q.skull, (.05, -.1, 3), (0, 0, 0), .4, B.BONE(), 'horned', '#ff6020')
            plate([(-.5, 0), (.5, 0), (.35, -1.2), (.1, -.9), (-.1, -1.3), (-.4, -1.0)], .03, mat('#9a2a20', 0, .9, bump=[('weave', 14, .6)]), .01, 1, loc=(.05, -.12, 2.5))
        T = proto(totem)
        clone(T, (-3.6, 4.6, .2), .2, 1)
        clone(T, (3.4, 7.8, .3), -.3, 1)
        scatter([proto(lambda q=q: rock(.6, mat('#9a6444', 0, .95, '#6a4030', 2, wear='#e0a880', bump=[('noise', 6, .8)]), q, 3)) for q in range(3)], 40, (-8, 8), (0, 16), H, 3, (.4, 1.7), keep=lambda x, y: abs(x + .5) > 1.8)
        scatter([proto(tuft, '#c89048', 14, .4, q) for q in range(2)], 120, (-7, 7), (-1, 12), H, 4, (.7, 1.4), keep=lambda x, y: abs(x + .5) > 1.2)
        scatter([proto(pine, '#6a6a34', '#4a4a24', 3.4, None, q) for q in range(2)], 26, (-22, 22), (8, 30), H, 7, keep=lambda x, y: abs(x) > 4)
        point((-.5, 11, 2), 90, '#ff9040', .3)
        cam((.4, -3.8, 1.9), (-.4, 11, 2.9), 27)
        return sky_img(w, h, '#5a5a9a', '#e09070', '#ffd090', ('#8a5a6a', '#ffc090'), 9, .55, 3, disc=(-.9, .45, .04, '#ffd890', 1.6)), dict(exposure=1.0)

    @add('coast')
    def _(w, h):
        set_fog(('#b8d0dc', 16, 90, .85))
        world('#a0c0e0', .6)
        sun((.95, 0, .75), 4.8, '#fff0d0', .03)
        H = lambda X, Y: 5.6 * np.clip((-X - 4.6 + 2.5 * noise2(X, Y, 4, 4, .16)) / 4, 0, 1) ** .6 * np.clip((Y - 2.5) / 5, 0, 1) * (1 + .5 * noise2(X, Y, 6, 4, .1)) * np.clip(1.35 - Y / 36, 0, 1) - 1.0 + 1.5 * np.clip((1.5 - Y) / 4, 0, 1) * np.clip((X + 6) / 4, 0, 1)
        land(H, mat('#8a8272', 0, .95, '#6a7a48', .5, (.45, .6), wear='#d8d0b8', bump=[('plates', 1.4, 1), ('noise', 5, .7)]), (-30, 16), (-5, 50), smooth=50)
        water('#1f6a80', y=(-12, 160), x=(-120, 120), rough=.12, rip=.8)
        def light():
            lathe([(1.1, 0), (.75, 4.6), (1.0, 4.7), (1.0, 4.85), (.6, 4.9)], mat('#e8e0d0', 0, .8, '#b8483a', 1, (.5, .52), stretch=(0, 0, 1)), 20, smooth=30)
            lathe([(.55, 4.9), (.55, 5.7)], mat('#fff', 0, .3, emit='#ffe080', emit_s=9), 14)
            lathe([(.75, 5.7), (0, 6.5)], mat('#7a2a24', .2, .5), 14)
        clone(proto(light), (-7.2, 20, float(H(np.array([[-7.2]]), np.array([[20.]]))[0, 0]) - .3), 0, 1.25)
        wd = mat('#6a5038', 0, .85, '#3f3024', 3, bump=[('grain', 4, .9)])
        def wreck():
            k = Clay((-1.4, -3.4, -.6), (1.4, 3.4, 2.2), 90, .05)
            q = np.clip(1 - (k.Y / 3.3) ** 2, 0, 1) ** .55
            d = np.sqrt((k.X / np.maximum(1.1 * q, .05)) ** 2 + (np.minimum(k.Z - 1.4, 0) / 1.7) ** 2) - 1
            k.d = np.maximum(np.maximum(d * .6, k.Z - 1.4 - .5 * (k.Y / 3.3) ** 2), -(d * .6 + .09)).astype('f')
            k.ball((1.0, -.6, .7), (.5, .8, .6), sub=True)
            k.mesh(wd, 50)
            for q_, (y, hh) in enumerate(((-.9, 4.6), (1.2, 3.0))):
                tube([(0, y, .2), (.1, y, hh)], .1, wd, 8)
                tube([(-1.1, y, hh * .72), (1.1, y, hh * .76)], .05, wd, 6)
                plate([(-1, 0), (1, 0), (.7, -1.4), (.2, -.9), (-.1, -1.6), (-.6, -1.0)], .03, mat('#b8a888', 0, .95, bump=[('weave', 10, .6)]), .01, 1, loc=(0, y - .06, hh * .72))
        clone(proto(wreck), (4.6, 10.5, -.55), 1.0, 1.15, (.22, .1))
        def dock():
            for q in range(14):
                box((1.5, .34, .08), wd, .02, loc=(0, q * .4, .55), rot=(0, R(q).uniform(-.03, .03), 0))
            for q in range(5):
                for s in (-1, 1):
                    tube([(s * .72, q * 1.2, -1.4), (s * .72, q * 1.2, .95)], .09, wd, 8)
        clone(proto(dock), (.6, .4, -.1), .12, 1)
        clone(proto(lambda: Q.charm('#e8d8a0', '#ffd070', 'lantern')), (1.35, 1.4, 1.1), .3, .28)
        cs = proto(cottage, '#6a5a50', '#d8d0c0', seed=1, thatch=False)
        for x, y, rz in ((-5.4, 7, .6), (-7.4, 10, .4), (-6.0, 13, .8)):
            clone(cs, (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0]) - .15), rz, 1.05)
        scatter([proto(lambda q=q: rock(.6, mat('#6a6a66', 0, .8, '#4a5048', 2, wear='#c0c0b8', bump=[('noise', 6, .8)]), q, 3)) for q in range(3)], 30, (-4, 9), (2, 22), lambda X, Y: X * 0 - .15, 5, (.4, 1.5), keep=lambda x, y: x < -1.4 or x > 3 + (y > 8) * 9)
        for q in range(5):
            tube(spline([(-1.4 + q * 1.1, 26, 6.4 + .4 * (q % 2)), (-1.1 + q * 1.1, 26, 6.15 + .4 * (q % 2)), (-.8 + q * 1.1, 26, 6.4 + .4 * (q % 2))], 8), .035, mat('#f0f0f0', 0, .8), 5)
        cam((.2, -4, 2.0), (-.2, 12, 1.9), 25)
        return sky_img(w, h, '#3a78b8', '#98c0dc', '#f0ecd8', ('#98a8b8', '#ffffff'), 12, .56, 3, disc=(.6, .3, .03, '#fff4d0', 1.0)), dict(exposure=1.0)

    @add('barrows')
    def _(w, h):
        set_fog(('#6a9a88', 6, 42, .92, -1.0, 1.4, .8))
        world('#6a90a0', .5)
        sun((.95, 0, -2.6), 3.2, '#b0f0e0', .05)
        H = lambda X, Y: 2.6 * np.exp(-(((X + 4) / 2.6) ** 2 + ((Y - 9) / 2.4) ** 2)) + 3.2 * np.exp(-(((X - 4.6) / 3) ** 2 + ((Y - 13) / 2.6) ** 2)) + 2.8 * np.exp(-(((X + .5) / 3) ** 2 + ((Y - 21) / 3) ** 2)) + .55 * noise2(X, Y, 3, 4, .3) - .45
        land(H, mat('#4a5a34', 0, .95, '#38402c', .8, wear='#8a9a58', bump=[('noise', 4, 1)]), (-24, 24), (-5, 44))
        water('#142c2c', z=-.05, rough=.05, rip=1.6)
        st = mat('#6a706a', 0, .9, '#4a5a40', 2, wear='#b8c0b0', bump=[('noise', 6, .8)])
        def door():
            for s in (-1, 1):
                box((.5, .5, 1.9), st, .06, loc=(s * .85, 0, .85), rot=(0, s * .04, 0))
            box((2.6, .6, .5), st, .07, loc=(0, 0, 2.0), rot=(0, .03, 0))
            box((1.2, .2, 1.7), mat('#04100c', 0, 1, emit='#40ffb0', emit_s=.25), .01, loc=(0, .15, .85))
        D = proto(door)
        clone(D, (-3.6, 6.7, .3), .1, 1.0)
        clone(D, (4.2, 10.6, .3), -.25, 1.1)
        clone(D, (-.4, 18.2, .3), 0, 1.2)
        S_ = [proto(lambda q=q: box((.55, .35, 2.6), st, .1, loc=(0, 0, 1.0), rot=(.05 * q, .08 * (q - 1), 0))) for q in range(3)]
        for i, (x, y) in enumerate([(-1.6, 4.4), (1.9, 4.9), (3.0, 7.2), (-1.2, 12), (1.6, 14), (-6.6, 5.0), (7.4, 8)]):
            clone(S_[i % 3], (x, y, -.2), i, .8 + .12 * (i % 3), (.1 * (i % 3 - 1), .08))
        ds = [proto(dead, '#2a2a26', 4, q) for q in range(3)]
        for i, (x, y, s) in enumerate([(-5.8, 2.4, 1.2), (5.8, 4.4, 1.35), (-8.5, 12, 1.2), (8, 16, 1.4), (2.4, 19, 1.0)]):
            clone(ds[i % 3], (x, y, -.1), i * 2, s)
        scatter([proto(tuft, '#7a8a50', 18, .8, q) for q in range(3)], 160, (-8, 8), (0, 14), H, 4, (.6, 1.4))
        for q in range(8):
            r = R(q + 3)
            ball(.07, mat('#fff', 0, .5, emit='#70ffc8', emit_s=14), 10, 6, loc=(r.uniform(-4, 5), r.uniform(4, 14), r.uniform(.4, 1.6)))
        point((-3.6, 5.8, 1), 30, '#50ffb8', .3)
        cam((0, -3.8, 1.5), (0, 11, 1.7), 26)
        return sky_img(w, h, '#1c3448', '#4a7a80', '#a0c8b0', ('#2c4850', '#90b8b0'), 14, .55, 3.4, 120, disc=(.55, .22, .06, '#e8fff0', 1.0)), dict(exposure=1.05, bloom=.8)

    @add('gallowmoor')
    def _(w, h):
        set_fog(('#a06a70', 8, 50, .9, -.8, 1.0, .6))
        world('#8a7090', .45)
        sun((1.3, 0, .5), 4.4, '#ff9a70', .04)
        H = lambda X, Y: 1.6 * noise2(X, Y, 6, 4, .1) + 2.4 * np.exp(-(((X - 1.8) / 4) ** 2 + ((Y - 10) / 3.5) ** 2)) + 5 * np.clip((Y - 24) / 20, 0, 1) * noise2(X, Y, 9, 4, .08) - 1.0
        land(H, mat('#5a4838', 0, .95, '#7a5048', .7, wear='#c09070', bump=[('noise', 4, 1)]), (-30, 30), (-5, 50))
        wd = mat('#2c221c', 0, .9, bump=[('grain', 4, .9)])
        def gallows():
            tube([(0, 0, -.3), (.05, 0, 4.2)], .15, wd, 8)
            tube([(-.2, 0, 4.05), (2.3, 0, 4.15)], .12, wd, 8)
            tube([(.05, 0, 3.0), (1.0, 0, 4.05)], .08, wd, 8)
            for x, L in ((1.3, 1.1), (2.1, .8)):
                tube([(x, 0, 4.1), (x, 0, 4.1 - L)], .028, mat('#4a4448', 1, .5), 6)
                B.put(Q.charm, (x, 0, 4.1 - L - .3), (0, 0, 0), .3, '#e8c080', '#ff9040', 'lantern')
        clone(proto(gallows), (.6, 9.6, 2.1), .15, 1.1)
        ds = [proto(dead, '#241c1c', 4.4, q + 5) for q in range(3)]
        for i, (x, y, s) in enumerate([(-4.6, 3.6, 1.4), (6.0, 5.2, 1.4), (-7.5, 12, 1.3), (-2.6, 17, 1.2), (8.6, 15, 1.5), (4.2, 21, 1.2)]):
            clone(ds[i % 3], (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0]) - .1), i * 2, s)
        st = mat('#5a5458', 0, .95, '#40383c', 3, wear='#a89a9a', bump=[('noise', 7, .7)])
        gs = [proto(lambda: plate(spline([(-.3, -.2), (.3, -.2), (.3, .5), (0, .75), (-.3, .5)], 30, True), .14, st, .03, 2)), proto(lambda: (box((.14, .14, 1.2), st, .02, loc=(0, 0, .4)), box((.6, .14, .14), st, .02, loc=(0, 0, .65))))]
        scatter(gs, 34, (-7, 7), (2, 14), H, 8, (.8, 1.3), tilt=.2)
        scatter([proto(tuft, '#a07858', 18, .6, q) for q in range(3)], 260, (-8, 8), (-1, 13), H, 9, (.6, 1.4))
        for q in range(6):
            tube(spline([(3 + q * .7, 22, 8.2 + .5 * math.sin(q * 2)), (3.25 + q * .7, 22, 8 + .5 * math.sin(q * 2)), (3.5 + q * .7, 22, 8.2 + .5 * math.sin(q * 2))], 8), .05, mat('#181014', 0, .9), 5)
        clone(proto(lambda: Q.charm('#e8c080', '#ffa040', 'lantern')), (-1.7, 3.0, .5), .4, .34)
        point((-1.7, 2.6, .8), 22, '#ff9a40', .2)
        cam((-.2, -3.6, 1.3), (.6, 10, 2.6), 27)
        return sky_img(w, h, '#241c3a', '#8a4058', '#ff9a68', ('#38243c', '#e87860'), 21, .6, 3.6, 60, disc=(-.35, .5, .055, '#ffc090', 1.2)), dict(exposure=1.05)

    @add('highlands')
    def _(w, h):
        set_fog(('#b0c4dc', 14, 110, .8))
        world('#90b0e0', .6)
        sun((.95, 0, -.8), 5.0, '#fff0d8', .02)
        H = lambda X, Y: 30 * np.clip((Y - 16) / 40, 0, 1) ** 1.15 * noise2(X, Y, 12, 6, .05, True) * 1.5 + 2.2 * noise2(X, Y, 3, 5, .12, True) * np.clip((np.abs(X) - 1) / 4, 0, 1) * 1.8 - .6
        land(H, mat('#6f7a4a', 0, .95, '#7a746a', .35, (.42, .55), wear='#d8d8d0', wear_r=.2, bump=[('plates', .8, 1.4), ('noise', 3, .8)]), (-60, 60), (-5, 95), (320, 320), smooth=40)
        land(lambda X, Y: H(X, Y) + .35 - 60 * (np.clip(9.5 + 3 * noise2(X, Y, 2, 3, .2) - H(X, Y), 0, 1)), mat('#eef4ff', 0, .7, bump=[('noise', 2, .6)], sss=.1), (-60, 60), (16, 95), (300, 300), smooth=60)
        st = mat('#8a8880', 0, .9, '#6a6a5a', 2, wear='#d0ccc0', bump=[('noise', 5, .9), ('plates', 2, .6)])
        def colossus():
            A = B.body(st, 1.5, 1.35, pose='hang', rough=.02, res=110)
            B.face('giant', A, st, 1.1, '#80c0ff', 2)
            put_ = B.hold(A, G.greatsword, 1, (math.pi, 0, 0), .8, (0, 0, .25), 'iron')
        clone(proto(colossus), (-7.4, 17, 1.6), .42, 5.4)
        def arch():
            for s in (-1, 1):
                box((1.1, 1.2, 4), st, .15, loc=(s * 2, 0, 1.6), rot=(0, s * .04, .1 * s))
            box((5.6, 1.4, .9), st, .15, loc=(0, 0, 4.0), rot=(0, .03, 0))
        clone(proto(arch), (4.4, 10.5, .5), -.3, 1.05)
        scatter([proto(pine, '#3a5a3c', '#24402c', 4 + q, None, q) for q in range(3)], 90, (-26, 26), (7, 34), H, 7, keep=lambda x, y: abs(x) > 2.2 and not (x < -3 and y < 20) and not (1 < x < 8 and y < 13))
        scatter([proto(lambda q=q: rock(.7, st, q, 3)) for q in range(3)], 40, (-9, 9), (0, 14), H, 9, (.4, 1.6), keep=lambda x, y: abs(x) > 1.4)
        scatter([proto(tuft, '#90a050', 16, .4, q) for q in range(3)] + [proto(tuft, '#a070a8', 14, .35, 7)], 320, (-8, 8), (-1.5, 11), H, 10, (.7, 1.5))
        cam((0, -4.0, 1.9), (-.2, 14, 4.2), 24)
        return sky_img(w, h, '#2f64b0', '#88b0dc', '#e0ecf4', ('#90a4c0', '#ffffff'), 31, .54, 2.6, disc=(.9, .2, .03, '#fff8e0', .9)), dict(exposure=1.0)

    @add('sunscar')
    def _(w, h):
        set_fog(('#f0c890', 14, 80, .85))
        world('#e0b890', .55)
        sun((.85, 0, .75), 6.0, '#ffe0a8', .02)
        H = lambda X, Y: 2.3 * np.abs(np.sin(X * .16 + .13 * Y + 1.6 * noise2(X, Y, 3, 3, .06))) ** 1.4 * np.clip((np.abs(X - 1) + .25 * np.abs(Y - 4)) / 6, .12, 1.4) + .03 * Y - .6
        land(H, mat('#e0b070', 0, .95, '#c88a50', .3, wear='#ffe8b0', bump=[('grain', 1.4, .35, (1, 3, 1)), ('noise', 3, .2)]), (-50, 50), (-5, 90))
        sn = mat('#d8b078', 0, .9, '#a87848', 2, wear='#fff0c8', bump=[('plates', 1.6, .8), ('noise', 6, .4)])
        gd = mat('#e8b030', 1, .25, wear='#fff0a0')
        def pyr():
            for q in range(11):
                s = 1 - q / 11
                box((9 * s, 9 * s, .62), sn, .05, loc=(0, 0, q * .6))
            obj([(-.6, -.6, 6.5), (.6, -.6, 6.5), (.6, .6, 6.5), (-.6, .6, 6.5), (0, 0, 7.6)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], gd, 10)
        Py = proto(pyr)
        clone(Py, (-9, 32, .6), .5, 1.6)
        clone(Py, (9, 44, .6), .3, 1.9)
        def obel():
            box((1.6, 1.6, .4), sn, .05, loc=(0, 0, .2))
            obj([(-.5, -.5, .3), (.5, -.5, .3), (.5, .5, .3), (-.5, .5, .3), (-.34, -.34, 5), (.34, -.34, 5), (.34, .34, 5), (-.34, .34, 5)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], sn, 10)
            obj([(-.36, -.36, 5), (.36, -.36, 5), (.36, .36, 5), (-.36, .36, 5), (0, 0, 5.8)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], gd, 10)
            for q in range(6):
                Q.glyph(list(Q.GLYPH)[q], mat('#7a4a28', 0, .8), .2, -.47 + q * .016, .03) if False else ring(.13, .025, gd, 20, 6, loc=(0, -.46 + q * .022, 1.2 + q * .62))
        O = proto(obel)
        clone(O, (-3.6, 9, .1), .2, 1.05)
        clone(O, (4.4, 9.6, .1), -.1, 1.05)
        def sphinx():
            k = Clay((-1.6, -3.2, -.2), (1.6, 3, 3.4), 90, .15)
            k.ball((0, 1.2, .8), (1.0, 1.8, .9)).ball((0, -.9, 1.3), (.75, .7, 1.1)).ball((0, -1.2, 2.5), (.5, .5, .62))
            for s in (-1, 1):
                k.limb((s * .62, -1.0, .35), (s * .62, -2.9, .25), .3, .26)
                k.box((s * .52, -1.05, 2.1), (.2, .32, .6), .06, k=.1)
            k.rough(.03, 3, 2)
            k.mesh(sn, 60)
            ball(.06, mat('#fff', 0, .3, emit='#50c8ff', emit_s=10), loc=(-.17, -1.66, 2.6))
            ball(.06, mat('#fff', 0, .3, emit='#50c8ff', emit_s=10), loc=(.17, -1.66, 2.6))
        clone(proto(sphinx), (.6, 17, .1), -.15, 1.6)
        ps = [proto(pillar, '#d8b078', 3.4, .3, b, q) for q, b in enumerate((0, .35, .55))]
        for i, (x, y) in enumerate([(-2.2, 5.2), (2.9, 5.8), (-2.6, 12.5), (3.9, 13), (-6.2, 6.6), (6.8, 7.4)]):
            clone(ps[i % 3], (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0]) - .2), i, 1, (.04 * (i % 3), .05))
        scatter([proto(lambda q=q: rock(.5, sn, q, 3)) for q in range(3)], 26, (-8, 8), (1, 12), H, 4, (.3, 1.1))
        cam((.3, -4, 1.6), (.3, 13, 2.5), 25)
        return sky_img(w, h, '#3f7cc0', '#a0c8d8', '#ffe4b0', ('#e0c0a0', '#fff8e8'), 41, .4, 2.6, disc=(-.72, .2, .05, '#fff0c0', 1.7)), dict(exposure=.95)

    @add('frostveil')
    def _(w, h):
        set_fog(('#6a90c8', 12, 70, .85))
        world('#5a80c0', .6)
        sun((1.0, 0, -.7), 2.6, '#c0e0ff', .05)
        point((-2, 6, 9), 700, '#60ffc0', 3)
        H = lambda X, Y: 1.2 * noise2(X, Y, 2, 4, .1) + 16 * np.clip((Y - 18) / 24, 0, 1.2) * noise2(X, Y, 15, 6, .06, True) * 1.4 + 1.6 * np.clip((np.abs(X) - 3) / 5, 0, 1) - .9
        land(H, mat('#d8e8fc', 0, .6, '#a0c0e8', .6, sss=.15, bump=[('noise', 2.4, .5)]), (-40, 40), (-5, 62), smooth=60)
        water('#3a78a8', z=-.35, rough=.03, rip=.6)
        ic = mat('#a0d8ff', .05, .08, '#5aa0e0', 1, trans=.3, coat=1, wear='#ffffff', emit='#2a80d8', emit_s=.12)
        cr = [proto(lambda q=q: [crystal(.35 + .1 * k, 2.6 + k * .9, ic, 6, .4, q * 7 + k, loc=(.6 * math.cos(k * 1.9), .5 * math.sin(k * 1.9), -.3), rot=(.25 * math.sin(k * 2 + q), .3 * math.cos(k * 2), 0)) for k in range(5)]) for q in range(3)]
        for i, (x, y, s) in enumerate([(-4.6, 4.2, 1.0), (5.0, 5.4, 1.1), (-7.4, 11, 1.7), (7.6, 13, 1.8), (-3.0, 18, 1.6), (2.4, 15, 1.0), (0.6, 24, 2.2)]):
            clone(cr[i % 3], (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0]) - .2), i * 1.4, s)
        def hall():
            st = mat('#5a7090', 0, .8, '#3f5070', 2, wear='#e0f0ff', bump=[('plates', 2, .8)])
            for s in (-1, 1):
                spire('#6a80a0', '#2c4060', 5.4, .7, '#a0f0ff', trim='#c0d8f0') if s < 0 else None
            box((6, 3, 3.2), st, .1, loc=(3.4, .6, 1.6))
            B.group(B.made(spire, '#6a80a0', '#2c4060', 6.4, .8, '#a0f0ff', trim='#c0d8f0'), (6.6, 0, 0))
            obj([(.3, -1, 3.2), (6.5, -1, 3.2), (3.4, -1, 5.4), (.3, 2.2, 3.2), (6.5, 2.2, 3.2), (3.4, 2.2, 5.4)], [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2)], mat('#e8f4ff', 0, .7), 10)
            plate(spline([(-.6, 0), (.6, 0), (.6, 1.2), (0, 1.9), (-.6, 1.2)], 24, True), .1, mat('#fff', 0, .5, emit='#80e0ff', emit_s=3), .01, 1, loc=(3.4, -.95, .1))
        clone(proto(hall), (-6.2, 25, 2.4), .1, 1.4)
        scatter([proto(pine, '#3a5a68', '#2a4454', 3.6 + q, mat('#f0f8ff', 0, .7), q) for q in range(3)], 60, (-24, 24), (7, 34), H, 7, keep=lambda x, y: abs(x) > 3.4)
        cam((0, -3.8, 1.7), (0, 13, 3.4), 25)
        return sky_img(w, h, '#0c1638', '#2a4a88', '#90b8e0', None, stars=420, aurora=('#40ffb0', '#30d0e0', '#8060f0')), dict(exposure=1.1, bloom=.8)

    @add('verdant')
    def _(w, h):
        set_fog(('#a8d0a0', 7, 50, .92))
        world('#a0d0b0', .55)
        sun((.7, 0, .5), 4.6, '#fff8c0', .03)
        H = lambda X, Y: 1.0 * noise2(X, Y, 5, 4, .2) + 9 * np.clip((Y - 15 + .3 * np.abs(X)) / 5, 0, 1) + 1.4 * np.clip((np.abs(X) - 2) / 4, 0, 1) - .8
        land(H, mat('#4a6a34', 0, .95, '#5a5444', .5, wear='#a0c060', bump=[('noise', 3, 1), ('plates', 1.2, .8)]), (-30, 30), (-5, 46), smooth=60)
        water('#2a7a68', z=-.25, rough=.06, rip=1.4)
        fw = mat('#e8fff8', 0, .3, emit='#d0fff0', emit_s=.7, bump=[('grain', 4, .9, (1, 1, .1))])
        for x, wd_, top in ((-.6, 1.2, 8.4), (2.6, .5, 8.2), (-3.4, .4, 8.3)):
            obj([(x - wd_ + q * wd_ / 5, 13.6 + .15 * math.sin(q * 2), z) for z in (-.3, top) for q in range(11)], [(q, q + 1, q + 12, q + 11) for q in range(10)], fw, 180)
        st = mat('#8a9070', 0, .95, '#4a6a34', 1.4, (.45, .6), wear='#d0d8b0', bump=[('plates', 1.6, .9), ('noise', 5, .7)])
        def temple():
            for q in range(5):
                box((5.4 - q * .95, 4.4 - q * .75, .75), st, .06, loc=(0, 0, .3 + q * .72))
            box((1.7, 1.5, 1.4), st, .06, loc=(0, 0, 4.2))
            box((.8, .1, 1.0), mat('#06120a', 0, 1, emit='#80ff80', emit_s=.3), .01, loc=(0, -.78, 4.1))
            for q in range(9):
                box((1.3, .3, .3 + q * .4), st, .02, loc=(0, -3.6 + q * .27, .1 + q * .2))
        clone(proto(temple), (5.4, 11.5, .7), -.35, 1.05)
        ts = [proto(giant_trunk, '#4a3c2a', 18, .8, q, '#5a8030') for q in range(2)]
        for i, (x, y) in enumerate([(-5.2, 4), (7.4, 4.2), (-8.6, 9), (-5.6, 14), (11, 12)]):
            clone(ts[i % 2], (x, y, .3), i * 2, 1)
        def fern():
            m = mat('#4f9a34', 0, .5, '#2c6a24', 3, sss=.2, wear='#b8e070')
            for q in range(9):
                a = TAU * q / 9
                P = spline([(0, 0, 0), (.6 * math.cos(a), .6 * math.sin(a), .75), (1.3 * math.cos(a), 1.3 * math.sin(a), .35)], 12)
                V, F = [], []
                for i, p in enumerate(P):
                    wd_ = .2 * math.sin(math.pi * (.06 + .94 * i / (len(P) - 1))) * (1 if i % 2 else .7)
                    V += [(p[0] - math.sin(a) * wd_, p[1] + math.cos(a) * wd_, p[2] - .03), tuple(p), (p[0] + math.sin(a) * wd_, p[1] - math.cos(a) * wd_, p[2] - .03)]
                for i in range(len(P) - 1):
                    F += [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4)]
                obj(V, F, m, 180)
        Fe = proto(fern)
        scatter([Fe], 70, (-8, 8), (-1, 13), H, 3, (.6, 1.5), keep=lambda x, y: abs(x) > 1.6)
        scatter([proto(broad, '#5a9a30', 4.6, 3), proto(broad, '#3f8a3a', 5.2, 5)], 34, (-20, 20), (14, 30), H, 6, (.9, 1.6), keep=lambda x, y: abs(x) > 4)
        scatter([proto(lambda: Q.flower((0, 0, .4), '#e03a80', .5, None, 7)), proto(lambda: Q.flower((0, 0, .4), '#f0a020', .45, None, 6))], 24, (-6, 6), (0, 8), H, 11, (.5, .9), keep=lambda x, y: abs(x) > 1.8, tilt=.5)
        vn = mat('#3a5a2a', 0, .8)
        for q in range(9):
            r = R(q)
            x = r.uniform(-5, 6)
            tube(spline([(x, 3, 8), (x + r.uniform(-.4, .4), 3, 5.4), (x + r.uniform(-.6, .6), 3, 3.9 + r.random())], 14), .035, vn, 5)
        cam((.2, -3.8, 1.7), (.4, 12, 3.3), 24)
        return sky_img(w, h, '#5ab0c0', '#b0e0c8', '#f0ffd8', ('#c0e0c8', '#ffffff'), 51, .5, 2.6), dict(exposure=1.0, bloom=.6)

    @add('gloomdeep')
    def _(w, h):
        set_fog(('#102848', 8, 46, .94))
        world('#1c3a5a', .4)
        H = lambda X, Y: 1.3 * noise2(X, Y, 4, 4, .2) + 2.2 * np.clip((np.abs(X) - 2.5) / 5, 0, 1.4) + 3 * np.clip((Y - 24) / 10, 0, 1) - .9
        st = mat('#3a4458', 0, .9, '#28304a', 1, wear='#8a9ac0', bump=[('plates', 1.4, 1), ('noise', 5, .8)])
        land(H, st, (-26, 26), (-5, 44), smooth=50)
        land(lambda X, Y: 10.5 - 3.4 * noise2(X, Y, 8, 5, .16, True) * 1.8 - 5 * np.clip((np.abs(X) - 8) / 8, 0, 1), st, (-26, 26), (-6, 44), smooth=50)
        water('#0c3048', z=-.2, rough=.03, rip=.8, em='#0a4060')
        sh = [proto(shroom, '#2060a0', '#a0b0c8', 4.6, 1.8, '#40d0ff', 1.3, 1), proto(shroom, '#a03080', '#c0a8c0', 3.4, 1.4, '#ff60d0', 1.2, 2), proto(shroom, '#30a080', '#a8c8b8', 2.4, 1.0, '#50ffb0', 1.3, 3)]
        for i, (x, y, s) in enumerate([(-4.4, 5.4, 1.15), (4.9, 6.4, 1.1), (-7.4, 11, 1.6), (7.8, 12.5, 1.6), (-2.6, 13.5, .9), (2.2, 15.5, 1.3), (-5, 20, 1.8), (5.4, 21, 1.7), (.2, 25, 2)]):
            clone(sh[i % 3], (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0]) - .1), i, s)
            point((x, y - 1.2, 3 * s), 70 * s, ('#40c0ff', '#ff50c0', '#40ffa0')[i % 3], .5)
        cr = [proto(lambda c=c, q=q: [crystal(.16 + .05 * k, 1.1 + k * .4, mat(c, 0, .06, trans=.4, coat=1, emit=c, emit_s=.9), 6, .4, q * 9 + k, loc=(.3 * math.cos(k * 2), .25 * math.sin(k * 2), -.1), rot=(.35 * math.sin(k * 2), .4 * math.cos(k * 2), 0)) for k in range(5)]) for q, c in enumerate(('#6040ff', '#30a0ff', '#d040ff'))]
        scatter(cr, 26, (-8, 8), (1, 18), H, 5, (.6, 1.4), keep=lambda x, y: abs(x) > 2.4)
        scatter(sh, 40, (-8, 8), (1, 14), H, 6, (.12, .3), keep=lambda x, y: abs(x) > 1.8)
        for q in range(26):
            r = R(q)
            ball(.03, mat('#fff', 0, .5, emit='#90ffe8', emit_s=12), 8, 6, loc=(r.uniform(-5, 5), r.uniform(1, 12), r.uniform(.6, 5)))
        L = proto(lambda: (tube([(0, 0, 0), (0, 0, 2.2)], .06, mat('#2c241c', 0, .8), 8), B.put(Q.charm, (0, -.05, 2.3), (0, 0, 0), .34, '#d8f0a0', '#c8ff70', 'lantern')))
        for x, y in ((-1.9, 3.2), (2.2, 5.6), (-1.7, 9)):
            clone(L, (x, y, -.1), 0, 1)
            point((x, y - .4, 2.2), 16, '#d0ff80', .1)
        cam((0, -3.8, 1.6), (0, 11, 2.9), 24)
        return None, dict(exposure=1.25, bloom=.9)

    @add('cinderforge')
    def _(w, h):
        set_fog(('#8a2c14', 12, 70, .85))
        world('#6a3028', .4)
        sun((.9, 0, -2.4), 2.4, '#ff9060', .05)
        def H(X, Y):
            v = 21 * np.clip(1 - np.sqrt((X + 1) ** 2 + (Y - 46) ** 2) / 26, 0, 1) ** 1.15
            v = np.where(v > 14, 14 - (v - 14) * .7, v)
            riv = np.abs(X - 1.2 * np.sin(Y * .3) - .3) - .9 - .02 * Y
            return v + 2.8 * noise2(X, Y, 6, 5, .16, True) * np.clip(riv / 3, 0, 1.3) + .4 * np.clip(riv, -1, .6) - .2
        rk = mat('#38282a', 0, .95, '#241a1e', 1, wear='#9a6a58', bump=[('plates', 1.2, 1.2), ('noise', 5, .9)], cracks=(.5, '#ff5010', 7, .02))
        land(H, rk, (-34, 34), (-5, 70), (300, 300), smooth=40)
        obj([(-30, -8, -.35), (30, -8, -.35), (30, 60, -.35), (-30, 60, -.35)], [(0, 1, 2, 3)], mat('#2a0c04', 0, .6, emit='#ff4a08', emit_s=3.6, bump=[('noise', 2, 1)], cracks=(1.1, '#ffb040', 26, .5)))
        for q in range(4):
            tube(spline([(-1 + q * .5, 34, 13.0), (-2.4 + q * 1.4, 30, 9.5), (-3 + q * 2.2, 26, 5.4), (-1.6 + q * 1.4, 21, 1)], 20), lambda t: .22 + .25 * t, mat('#fff', 0, .5, emit='#ff6a10', emit_s=9), 8, flat=.5)
        ball(2.8, mat('#fff', 0, .5, emit='#ff7a20', emit_s=11), loc=(-1, 45, 13.2), scale=(1, 1, .3))
        for y in (3, 8, 14, 20):
            point((1.2 * math.sin(y * .3) + .3, y, .7), 150, '#ff5a10', .8)
        def forge():
            m = mat('#4a3a3c', .2, .7, '#2c2226', 2, wear='#b08a78', bump=[('plates', 2, .8)])
            box((3, 2.4, 3.4), m, .1, loc=(0, 0, 1.6))
            for x, hh in ((-1, 6), (.2, 7.4), (1.2, 5.4)):
                lathe([(.5, 0), (.38, hh), (.48, hh + .1), (.48, hh + .4), (.34, hh + .4)], m, 12, loc=(x, .3, 0), smooth=20)
                ball(.3, mat('#fff', 0, .5, emit='#ff7020', emit_s=10), loc=(x, .3, hh + .3))
            plate(spline([(-.7, 0), (.7, 0), (.7, 1.0), (0, 1.8), (-.7, 1.0)], 24, True), .1, mat('#fff', 0, .5, emit='#ff9030', emit_s=8), .01, 1, loc=(0, -1.25, .2))
        clone(proto(forge), (6.0, 14, 1.0), -.3, 1.15)
        sp = [proto(lambda q=q: cone(.5, 0, 3.4, rk, 7, rot=(.12 * q, .1, 0))) for q in range(3)]
        for i, (x, y, s) in enumerate([(-4.6, 4.4, 1.1), (5.4, 5.2, .9), (-6.8, 9, 1.6), (-4.2, 12.5, 1.1), (9.4, 10, 1.7), (-8, 16, 1.9)]):
            clone(sp[i % 3], (x, y, .3), i * 2, s, (.1 * (i % 2), .12))
        for q in range(40):
            r = R(q)
            ball(.028, mat('#fff', 0, .5, emit='#ffa030', emit_s=20), 6, 5, loc=(r.uniform(-5, 5), r.uniform(0, 12), r.uniform(.4, 6)))
        cam((0, -4, 1.9), (-.2, 14, 3.6), 25)
        return sky_img(w, h, '#1c0c14', '#5a1c18', '#ff7a30', ('#241418', '#b84a28'), 61, .66, 3.2, disc=(-.05, .36, .001, '#ff8030', 1.3)), dict(exposure=1.05, bloom=.8)

    @add('shattered')
    def _(w, h):
        set_fog(('#b08ab8', 12, 72, .88, -2.0, 1.5, .7))
        world('#9080c0', .5)
        sun((1.15, 0, -.7), 4.4, '#ffd0a0', .03)
        H = lambda X, Y: .9 * noise2(X, Y, 3, 4, .2) * np.clip((np.abs(X) - 1.6) / 3, 0, 1) * 1.6 - .4
        pv = mat('#8a8294', 0, .85, '#5a5468', 1, wear='#d8d0e0', bump=[('plates', 1.1, 1), ('noise', 5, .5)])
        land(H, pv, (-34, 34), (-5, 60), smooth=50)
        T = [proto(spire, '#9a90a8', '#3a3464', 7 + q, .8, '#ffc860', q, q == 1) for q in range(3)]
        for i, (x, y, s) in enumerate([(-6, 9, 1.0), (6.4, 10, 1.05), (-10, 16, 1.4), (10.6, 18, 1.5), (-5.2, 22, 1.5), (5.4, 25, 1.7), (-13, 28, 2), (14, 30, 2.1)]):
            clone(T[i % 3], (x, y, -.3), i, s, (.05 * (i % 3 - 1), .06 * (i % 2)))
        def palace():
            for x, hh, r in ((0, 13, 1.5), (-2.6, 9, 1.0), (2.6, 9.6, 1.0), (-4.6, 6.4, .8), (4.6, 6.8, .8)):
                B.group(B.made(spire, '#a89cb8', '#443a78', hh, r, '#ffd070'), (x, abs(x) * .2, 0))
            box((10, 2, 4), mat('#a89cb8', 0, .85, bump=[('plates', 1.6, .8)]), .1, loc=(0, 1, 2))
        clone(proto(palace), (0, 36, .6), 0, 1.3)
        gd = mat('#d8b058', 1, .3, wear='#fff0b0')
        def clock():
            ring(3.2, .16, gd, 90, 10)
            ring(2.6, .07, gd, 90, 8)
            for q in range(12):
                a = TAU * q / 12
                box((.12, .16, .6), gd, .02, loc=(2.9 * math.cos(a), 0, 2.9 * math.sin(a)), rot=(0, HALF - a, 0)) if q not in (3, 4) else None
            cone(.09, 0, 2.6, gd, 6, loc=(0, -.05, 0), rot=(0, .02, 0))
            cone(.12, 0, 1.7, gd, 6, loc=(0, -.05, 0), rot=(0, -.45, 0))
        clone(proto(clock), (0, 30, 15.2), .1, 1.45, (.15, .1))
        for q in range(26):  # pieces that never landed
            r = R(q)
            x, y, z = r.uniform(-12, 12), r.uniform(10, 30), r.uniform(3.4, 14)
            clone(proto(lambda q=q: rock(.7, pv, q, 3)) if q < 4 else P_[q % 4], (x, y, z), r.uniform(0, 6), r.uniform(.3, 1.2)) if q >= 4 else P_.append(proto(lambda q=q: rock(.7, pv, q, 3))) if q else globals().__setitem__('P_', [proto(lambda: rock(.7, pv, 0, 3))])
        ps = [proto(pillar, '#b0a4bc', 3.6, .34, b, q) for q, b in enumerate((0, .3, .6))]
        for i, (x, y) in enumerate([(-2.6, 3.6), (2.8, 4.2), (-2.9, 8), (3.0, 8.8), (-3.1, 13), (3.2, 14)]):
            clone(ps[(i * 2) % 3], (x, y, -.3), i, 1.05, (.02, .03 * (i % 3 - 1)))
        scatter([P_[1], P_[2]], 34, (-8, 8), (0, 16), H, 6, (.25, .8), keep=lambda x, y: abs(x) > 1.8)
        for x, y in ((-2.0, 5.6), (2.2, 6.4), (-2.2, 10.5)):
            clone(proto(lambda: crystal(.16, 1.2, mat('#ffa0e0', 0, .06, trans=.4, coat=1, emit='#ff70d0', emit_s=1.6), 6, .4, 3)), (x, y, .3), 0, 1)
            point((x, y - .3, 1), 14, '#ff80d8', .1)
        cam((0, -4, 1.7), (0, 14, 4.4), 24)
        return sky_img(w, h, '#241c50', '#8a5a98', '#ffc898', ('#4a3468', '#f0a8a0'), 71, .55, 3, 160, disc=(.8, .5, .04, '#ffe0b0', 1.2)), dict(exposure=1.05)

    @add('skyreach')
    def _(w, h):
        set_fog(('#c0d0f8', 18, 110, .8))
        world('#a0b8f0', .65)
        sun((.95, 0, -.75), 4.8, '#fff0d8', .02)
        gr = mat('#7aa84a', 0, .9, '#5a8a40', 1, wear='#d8e890', bump=[('noise', 3, .7)])
        rk = mat('#8a8098', 0, .9, '#5f5878', .6, wear='#e0d8f0', bump=[('plates', 1, 1), ('noise', 4, .8)])
        isl = [proto(isle, gr, rk, 3, q, 1.2 + .2 * q) for q in range(3)]
        place = [(-5.5, 9, .2, 1.1), (6.2, 12, 1.6, 1.2), (0, 26, 3.4, 2.4), (-12, 24, 5.2, 1.5), (13, 28, 7.5, 1.7), (-7, 40, 9, 1.8), (6, 44, 12, 1.6), (17, 46, 3, 2)]
        for i, (x, y, z, s) in enumerate(place):
            clone(isl[i % 3], (x, y, z), i * 1.7, s)
        clone(isl[0], (0, .5, -.35), .4, 1.45)
        ml = mat('#e0dcec', 0, .5, '#b8b0d0', 2, wear='#fff', bump=[('noise', 7, .3)])
        gd = mat('#e0b850', 1, .25, wear='#fff0b0')
        def obsv():
            lathe([(1.9, 0), (1.7, .3), (1.6, 2.2), (1.8, 2.3), (1.8, 2.5)], ml, 24, smooth=30)
            lathe([(1.7, 2.5), (1.65, 3.1), (1.2, 3.9), (.5, 4.3), (0, 4.4)], mat('#3a4a9a', .6, .25, '#5a6ad0', 2, coat=1, runes=('#fff', 2, 5)), 30, smooth=60)
            ring(1.78, .08, gd, 60, 8, loc=(0, 0, 2.55), rot=(HALF, 0, 0))
            tube([(0, -.3, 3.4), (.5, -2.0, 4.7)], lambda t: .22 + .12 * t, gd, 16)
            for q in range(8):
                a = TAU * q / 8
                B.group(B.made(pillar, '#e8e4f4', 2.3, .16), (2.2 * math.cos(a), 2.2 * math.sin(a), 0))
            ring(2.2, .13, ml, 60, 8, loc=(0, 0, 2.45), rot=(HALF, 0, 0))
        clone(proto(obsv), (0, 25, 4.0), .3, 1.7)
        for q in range(2):
            ring(6.4 + q * .8, .06, gd, 120, 6, loc=(0, 26, 10.5), rot=(.35 + q * .4, .3 - q * .5, 0))
        fw = mat('#fff', 0, .3, emit='#e8f8ff', emit_s=.8)
        for x, y, z, L in ((-4.4, 6.4, .3, 7), (5.0, 8.8, 1.7, 9), (-2.0, 20, 3.3, 12)):
            tube(spline([(x, y + .5, z), (x, y, z - .3), (x + .1, y - .3, z - L)], 14), lambda t: .16 + .3 * t, fw, 8, flat=.35)
        br = [proto(broad, '#e0a0c8', 2.6, 3, '#6a5a60'), proto(broad, '#c8c0f0', 2.4, 5, '#6a5a60')]
        for i, (x, y, z, s) in enumerate([(-6.4, 9.6, .5, 1.1), (-4.6, 10.2, .5, .9), (7.2, 12.6, 1.9, 1.2), (5.4, 13, 1.9, 1.0), (-4.4, 27, 4.2, 1.6), (4.6, 28, 4.2, 1.7), (-3.3, 1.8, -.1, 1.1), (3.4, 2.4, -.1, 1.2)]):
            clone(br[i % 2], (x, y, z), i, s)
        scatter([proto(tuft, '#90b850', 16, .3, q) for q in range(2)] + [proto(tuft, '#d0a0e0', 12, .3, 5)], 220, (-3.6, 3.6), (-2.4, 3.6), lambda X, Y: X * 0 - .05, 4, (.7, 1.4))
        cl = mat('#ffffff', 0, 1, sss=.3, emit='#c8d4ff', emit_s=.25)
        for q in range(46):
            r = R(q)
            ball(r.uniform(1.4, 4), cl, 14, 8, loc=(r.uniform(-34, 34), r.uniform(12, 62), r.uniform(-6.5, -3.5)), scale=(1.5, 1, .5))
        cam((0, -4.4, 1.5), (0, 16, 4.6), 24)
        return sky_img(w, h, '#1c2c7a', '#6a8ae0', '#f0e8ff', ('#a0a8e0', '#ffffff'), 81, .46, 2.4, 260, disc=(-.8, .22, .05, '#fff4e0', .9), horizon=.75), dict(exposure=1.0)

    @add('rift')
    def _(w, h):
        set_fog(('#3a1460', 10, 70, .85))
        world('#5030a0', .45)
        sun((.8, 0, 2.6), 2.4, '#c080ff', .05)
        rk = mat('#2c2238', 0, .85, '#1a1226', .8, wear='#8a70b0', bump=[('plates', 1, 1.2), ('noise', 4, .9)], cracks=(.7, '#a030ff', 7, .025))
        H = lambda X, Y: 1.4 * noise2(X, Y, 9, 5, .2, True) + 2.2 * np.clip((np.abs(X) - 2.2) / 4, 0, 1.3) - .8 - 30 * np.clip((Y - 14 + 2 * noise2(X, Y, 2, 3, .3)) / 6, 0, 1)
        land(H, rk, (-26, 26), (-5, 26), smooth=40)
        def tear():
            r = R(4)
            L = [(0, 0)]
            for q in range(9):
                L.append((r.uniform(-.7, .7) + (q % 2 - .5) * .9, (q + 1) * 1.7))
            wd_ = [0, .8, 1.6, 2.4, 2.9, 2.7, 2.1, 1.4, .7, 0]
            for k, (sc, c, s, y) in enumerate(((1.35, '#6010c0', 2.5, .3), (1.0, '#c050ff', 6, .15), (.62, '#ffd0ff', 14, 0))):
                V = [(x - w_ * sc * .6, y, z) for (x, z), w_ in zip(L, wd_)] + [(x + w_ * sc * .6, y, z) for (x, z), w_ in zip(L, wd_)]
                n = len(L)
                obj(V, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], mat('#fff', 0, 1, emit=c, emit_s=s, dirt=0))
            for q in range(18):
                a = r.uniform(0, TAU)
                P = [(r.uniform(-1, 1), 0, r.uniform(3, 13))]
                for _ in range(5):
                    P.append((P[-1][0] + math.cos(a) * r.uniform(.6, 1.8) + r.uniform(-.5, .5), 0, P[-1][2] + math.sin(a) * r.uniform(.4, 1.4) + r.uniform(-.5, .5)))
                tube(P, lambda t: .07 * (1 - .9 * t), mat('#fff', 0, 1, emit='#e090ff', emit_s=12, dirt=0), 5)
        clone(proto(tear), (.5, 32, -4), 0, 1.45)
        point((.5, 24, 8), 5200, '#b050ff', 3)
        fr = [proto(lambda q=q: rock(.9, rk, q + 3, 3, .35)) for q in range(4)]
        for q in range(46):
            r = R(q + 60)
            x, y, z = r.uniform(-15, 15), r.uniform(9, 34), r.uniform(-2, 15)
            if abs(x - .5) < 3 and y > 14:
                continue
            clone(fr[q % 4], (x, y, z), r.uniform(0, 6), r.uniform(.4, 2.2), (r.uniform(-1, 1), r.uniform(-1, 1)))
        cr = [proto(lambda q=q: [crystal(.2 + .05 * k, 1.5 + k * .6, mat('#5a20a0', 0, .06, trans=.4, coat=1, emit='#9030ff', emit_s=.9), 6, .4, q * 9 + k, loc=(.35 * math.cos(k * 2), .3 * math.sin(k * 2), -.1), rot=(.35 * math.sin(k * 2), .4 * math.cos(k * 2), 0)) for k in range(5)]) for q in range(2)]
        for i, (x, y, s) in enumerate([(-3.8, 3.6, 1.2), (4.4, 4.6, 1.3), (-5.4, 8, 1.6), (5.8, 9, 1.8), (-3, 11.5, 1.1), (3.2, 12, 1.0)]):
            clone(cr[i % 2], (x, y, float(H(np.array([[x]]), np.array([[y]]))[0, 0])), i, s)
            point((x, y - .8, 1.6), 30, '#a040ff', .3)
        T = proto(spire, '#4a4060', '#241a38', 6, .7, '#c060ff', 1, True)
        clone(T, (-8.6, 13, 0), .4, 1.2, (.14, .2))
        clone(T, (9.4, 14, 0), 1, 1.3, (-.1, -.24))
        for q in range(30):
            r = R(q)
            ball(.03, mat('#fff', 0, .5, emit='#e0a0ff', emit_s=14), 6, 5, loc=(r.uniform(-5, 5), r.uniform(0, 12), r.uniform(.4, 5)))
        cam((0, -4, 1.7), (.2, 14, 4.2), 24)
        return sky_img(w, h, '#0c0420', '#30105a', '#9a40c0', ('#1c0a34', '#8a40b0'), 91, .6, 3.4, 300, disc=(.05, .34, .001, '#c060ff', 1.6), horizon=.8), dict(exposure=1.1, bloom=.8)

    return J


# ------------------------------------------------------------------ dungeon halls
def hall(wall, floor, light, prop, fog, arch='round', torch=True, trim=None, width=3.2, ceil=5.2, water_=None, amb='#404860', depth=4):
    """A receding hall of arches with something worth reaching at the far end."""
    def build(w, h):
        set_fog((fog, 5, 34, .9))
        world(amb, .35)
        W = mat(wall, 0, .9, tuple(x * .55 for x in srgb(wall)[:3]), 1.5, wear=tuple(min(1, x * 1.7 + .03) for x in srgb(wall)[:3]), bump=[('plates', 1.7, 1), ('noise', 6, .6)])
        F = mat(floor, 0, .7, tuple(x * .6 for x in srgb(floor)[:3]), 1.5, bump=[('plates', 1.2, 1)], coat=.2)
        obj([(-8, -8, 0), (8, -8, 0), (8, 40, 0), (-8, 40, 0)], [(0, 1, 2, 3)], F)
        for s in (-1, 1):
            obj([(s * width * 1.25, -8, -1), (s * width * 1.25, 40, -1), (s * width * 1.25, 40, 9), (s * width * 1.25, -8, 9)], [(0, 1, 2, 3)], W)
        obj([(-8, -8, ceil + 1), (8, -8, ceil + 1), (8, 40, ceil + 1), (-8, 40, ceil + 1)], [(0, 1, 2, 3)], W)
        T = mat(*(trim or (wall, 0, .8)), wear='#fff0c0')

        def glow(*a):
            # lights the stone without showing up as a white ball in a wet floor
            point(*a).visible_glossy = False

        def bay():
            for s in (-1, 1):
                box((.7, .9, ceil * .62), W, .06, loc=(s * width, 0, ceil * .31))
                box((.95, 1.1, .35), W, .05, loc=(s * width, 0, .17))
                box((.95, 1.1, .28), T, .05, loc=(s * width, 0, ceil * .62))
            if arch == 'round':
                P = [(width * math.cos(a), 0, ceil * .62 + width * .72 * math.sin(a)) for a in np.linspace(0, math.pi, 28)]
            elif arch == 'point':
                P = spline([(width, 0, ceil * .62), (width * .8, 0, ceil * .86), (0, 0, ceil * 1.16), (-width * .8, 0, ceil * .86), (-width, 0, ceil * .62)], 30)
            else:
                P = [(width, 0, ceil * .7), (-width, 0, ceil * .7)]
            tube(P, .36, W, 8, flat=1.1, smooth=20)
        Bay = proto(bay)
        for q in range(depth):
            clone(Bay, (0, 1.5 + q * 3.4, 0))
        gl = mat('#fff', 0, .5, emit=light, emit_s=12)
        tr = proto(lambda: (tube([(0, 0, 0), (0, -.25, .5)], .05, mat('#2c2420', .4, .6), 8), B.flames((0, -.28, .5), .5, .12, light, '#fff4d0', 7, 1, 7)))
        if torch:
            for q in range(depth):
                for s in (-1, 1):
                    clone(tr, (s * (width - .42), 1.5 + q * 3.4, 2.1), 0, 1.1)
                    glow((s * (width - .7), .9 + q * 3.4, 2.7), 60, light, .15)
        if water_:
            water(water_, (-10, 40), (-8, 8), .12, .04, 1.4, water_)
        elif not torch:
            # only the spiders' hall is lit by what hangs in it
            egg = proto(lambda: (ball(.19, mat('#7a9a50', 0, .35, sss=.6, emit=light, emit_s=.55), 20, 16, loc=(0, 0, 0)), tube([(0, 0, .17), (.05, 0, 2.6)], .015, mat('#d8e0d8', 0, .6), 5)))
            for q in range(depth):
                for s in (-1, 1):
                    clone(egg, (s * (width - .9), 1.2 + q * 3.4, 2.3 + .7 * ((q + (s > 0)) % 2)), 0, 1.0 + .35 * (q % 2))
                    glow((s * (width - 1.1), .9 + q * 3.4, 2.5), 60, light, .3)
        # the far end: a lit alcove, so the thing worth reaching stands against light instead of darkness
        end = 1.5 + depth * 3.4 + 1.6
        obj([(-8, end, -1), (8, end, -1), (8, end, 9), (-8, end, 9)], [(0, 1, 2, 3)], W)
        niche = [(1.75 * math.cos(a), 2.3 + 1.75 * math.sin(a)) for a in np.linspace(0, math.pi, 30)] + [(-1.75, 0), (1.75, 0)]
        plate(niche, .1, mat('#fff', 0, .9, emit=light, emit_s=.55), .01, 1, loc=(0, end - .06, .05))
        tube([(x, end - .15, z + .05) for x, z in niche[-1:] + niche[:-1]], .2, T, 8, smooth=20)
        glow((0, end - 1.2, 3.4), 190, light, .5)
        glow((0, end - 5.4, 3.2), 200, '#fff0d8', .8)
        prop(1.5 + depth * 3.4 - 1.2)
        cam((0, -4.2, 1.9), (0, 12, 2.1), 27)
        return None, dict(exposure=1.35, bloom=.4)
    return build


def halls():
    P = B.put
    J = {}
    J['warrens'] = hall('#7a5438', '#5a4030', '#ff9030', lambda y: (P(Q.chest_box, (0, y, .9), (0, 0, 0), 1.0, '#6a4426', '#a8823c', '#ffc040', False, True), P(G.battleaxe, (-1.7, y - 1, 1.3), (.1, .4, .3), .9, 'scrap'), P(Q.skull, (1.6, y - 1.4, .5), (0, 0, -.3), .5, B.BONE())), '#5a2c14', 'round', ceil=4.4)
    J['spiderhollow'] = hall('#4a4a48', '#3a3c34', '#b0ff70', lambda y: (P(lambda: B.spider(B.skin('#2a1c24'), '#ff3040', mark='#ff3040'), (0, y, .1), (0, 0, 0), 1.7), [tube(spline([(s * 3, y - 3 - k * 3, 4.6), (s * 1.2, y - 3 - k * 3, 3.6 - k * .2), (-s * 2.8, y - 3 - k * 3, 4.4)], 16), .03, mat('#d8e0d8', 0, .6), 5) for s in (-1, 1) for k in range(5)]), '#1c3420', 'round', False)
    J['crypt'] = hall('#4f6a6a', '#2c4444', '#50ffc0', lambda y: (P(lambda: box((1.6, 3, 1.0), mat('#6a8080', 0, .85, bump=[('plates', 2, .8)]), .08), (0, y, .6), (0, 0, 0), 1), P(G.shield, (0, y - .4, 2.2), (0, 0, 0), .9, 'steel')), '#123430', 'point', water_='#0c3a38')
    J['keep'] = hall('#6a6260', '#5a4a40', '#ffa850', lambda y: (P(lambda: box((2.4, 1.4, .5), mat('#5a4a40', 0, .8), .05), (0, y, .25)), P(G.crown, (0, y - .3, 1.0), (0, 0, 0), .5, 'steel', 7, .7), [plate([(-.6, 0), (.6, 0), (.6, -2.4), (0, -2.9), (-.6, -2.4)], .04, mat('#8a2020', 0, .9, bump=[('weave', 14, .5)]), .01, 1, loc=(s * 1.7, y + .2, 4.6)) for s in (-1, 1)]), '#3a2018', 'flat')
    J['sunkings'] = hall('#c89a5c', '#a8783f', '#ffc050', lambda y: (P(lambda: Q.relic(8), (0, y, 2.3), (0, 0, 0), 1.5), P(Q.chest_box, (0, y - .8, .7), (0, 0, 0), .9, '#7a4a1c', '#e8b840', '#ffd060', False, True)), '#6a3a10', 'flat', trim=('#e8b030', 1, .3), ceil=5.8)
    J['frozenvault'] = hall('#8ab0d0', '#a0c8e8', '#80e0ff', lambda y: ([crystal(.4 + .1 * k, 3 + k * .6, mat('#b0e4ff', .1, .08, trans=.4, coat=1, emit='#60c0ff', emit_s=.7), 6, .4, k, loc=(1.1 * math.cos(k * 1.3), y + .8 * math.sin(k * 1.3), 0), rot=(.2 * math.sin(k), .3 * math.cos(k * 1.3), 0)) for k in range(6)], P(G.sword, (0, y - .9, 2.0), (math.pi, 0, 0), .9, 'frost')), '#143a6a', 'point', trim=('#e0f4ff', .3, .2))
    J['forgeheart'] = hall('#4a3432', '#2c2020', '#ff6a18', lambda y: (P(lambda: box((1.7, .8, .5), mat('#3a3436', 1, .4, wear='#c0a8a0'), .08), (0, y, 1.1)), P(lambda: box((.8, .6, .9), mat('#3a3436', 1, .5), .08), (0, y, .45)), P(G.warhammer, (.5, y - .3, 2.0), (0, 1.0, 0), .7, 'ember'), P(lambda: box((1.2, .16, .1), mat('#fff', 0, .5, emit='#ff8020', emit_s=12), .02), (-.1, y - .1, 1.42))), '#5a1808', 'round', trim=('#8a4a28', .8, .4))
    J['palace'] = hall('#8a7ea0', '#4a4468', '#ffc8f0', lambda y: (ring(2.0, .12, mat('#e0b858', 1, .25), 80, 10, loc=(0, y, 3.0)), ring(1.6, .05, mat('#e0b858', 1, .25), 80, 8, loc=(0, y, 3.0)), cone(.08, 0, 1.6, mat('#e0b858', 1, .25), 6, loc=(0, y - .1, 3.0)), cone(.1, 0, 1.1, mat('#e0b858', 1, .25), 6, loc=(0, y - .1, 3.0), rot=(0, -.45, 0)), P(G.crown, (0, y - .4, 1.0), (0, 0, 0), .6, 'star', 9, .95, True)), '#4a2c6a', 'point', trim=('#e0b858', 1, .3), ceil=6)
    J['endless'] = hall('#4a4a6a', '#34345a', '#a0b0ff', lambda y: ([box((3.6 - q * .1, .5, .34), mat('#6a6a90', 0, .8, bump=[('plates', 2, .7)], wear='#c0c0e8'), .04, loc=(0, y - 5 + q * .55, .1 + q * .34)) for q in range(14)], ball(.9, mat('#fff', 0, .5, emit='#c0d0ff', emit_s=9), loc=(0, y + 3.4, 5.0))), '#1c1c48', 'point', trim=('#c0c8ff', .6, .3), ceil=6.4)
    return J


# ------------------------------------------------------------------ the house, one cut-away room at a time
def rooms():
    P = B.put
    wd = lambda c='#7a5232': mat(c, 0, .8, tuple(x * .6 for x in srgb(c)[:3]), 3, bump=[('grain', 4, .7)], wear=tuple(min(1, x * 1.8 + .03) for x in srgb(c)[:3]))
    gl = lambda c, s=5: mat(c, 0, .5, emit=c, emit_s=s)

    def shell(wall='#c8b48c', floor='#8a5c38', rug=None, window='#ffd890'):
        W = mat(wall, 0, .9, tuple(x * .75 for x in srgb(wall)[:3]), 2, bump=[('noise', 7, .4)])
        for q in range(8):
            box((.48, 4, .12), wd(floor), .02, loc=(-1.75 + q * .5, 0, -.06))
        box((4.2, 4.2, .3), mat('#6a625a', 0, .9, bump=[('plates', 3, 1)]), .05, loc=(0, 0, -.28))
        box((4.1, .16, 2.7), W, .03, loc=(0, 2.05, 1.3))
        box((.16, 4.1, 2.7), W, .03, loc=(-2.05, 0, 1.3))
        for x in (-2, 0, 2):
            box((.16, .1, 2.7), wd('#4f3422'), .02, loc=(x, 1.94, 1.3))
        for y in (-2, 0, 2):
            box((.1, .16, 2.7), wd('#4f3422'), .02, loc=(-1.94, y, 1.3))
        box((4.3, .24, .2), wd('#4f3422'), .03, loc=(0, 2.05, 2.7))
        box((.24, 4.3, .2), wd('#4f3422'), .03, loc=(-2.05, 0, 2.7))
        if window:
            box((.9, .06, 1.0), gl(window, 3), .02, loc=(1.0, 1.95, 1.6))
            for a in ((.06, 1.0, 0, 0), (.9, .06, 0, 0)):
                box((a[0], .1, a[1]), wd('#4f3422'), .01, loc=(1.0, 1.92, 1.6))
        if rug:
            plate(spline([(1.2 * math.cos(a), .9 * math.sin(a)) for a in np.linspace(0, TAU, 24, endpoint=False)], 60, True), .05, mat(rug, 0, .95, bump=[('weave', 20, .7)], sheen=.4), .01, 1, loc=(.2, -.3, .03), rot=(-HALF, 0, 0))

    def table(x, y, w=1.2, d=.8, h=.75, c='#7a5232', r=0):
        o = [box((w, d, .1), wd(c), .03, loc=(0, 0, h))] + [box((.1, .1, h), wd(c), .02, loc=(sx * (w / 2 - .1), sy * (d / 2 - .1), h / 2)) for sx in (-1, 1) for sy in (-1, 1)]
        return group(o, (x, y, 0), (0, 0, r))

    def shelf(x, y, r, items='books', c='#6a4428', seed=0):
        rr = R(seed)
        o = [box((1.3, .32, .06), wd(c), .01, loc=(0, 0, .1 + q * .55)) for q in range(5)] + [box((.07, .34, 2.3), wd(c), .01, loc=(s * .65, 0, 1.15)) for s in (-1, 1)] + [box((1.3, .04, 2.3), wd(c), .01, loc=(0, .16, 1.15))]
        for q in range(4):
            u = -.56
            while u < .54:
                t = rr.uniform(.06, .13)
                hh = rr.uniform(.28, .44)
                if items == 'books':
                    o.append(box((t, .22, hh), mat(rr.choice(('#7a2a24', '#2a4a7a', '#3a6a3a', '#8a6a2a', '#5a2a5a')), 0, .7), .01, loc=(u + t / 2, -.03, .13 + q * .55 + hh / 2)))
                else:
                    o.append(lathe([(0, 0), (t * .8, .02), (t * .8, hh * .5), (t * .3, hh * .65), (t * .3, hh * .8), (0, hh * .8)], mat(rr.choice(('#e04a60', '#40a0e0', '#50c060', '#e0b040', '#a050d0')), 0, .1, trans=.4, coat=1, emit=rr.choice(('#e04a60', '#40a0e0', '#50c060')), emit_s=.2), 12, loc=(u + t, -.03, .13 + q * .55)))
                    t *= 2
                u += t + .015
        return group(o, (x, y, 0), (0, 0, r))

    def lamp(x, y, z=2.0, c='#ffc060'):
        ball(.09, gl(c, 10), loc=(x, y, z))
        point((x, y, z), 26, c, .1)

    def fire(x, y, r=0):
        st = mat('#7a706a', 0, .9, '#5a524c', 3, bump=[('plates', 3, 1)])
        o = [box((1.5, .5, 1.3), st, .05, loc=(0, 0, .65)), box((1.7, .6, .16), wd('#5a3a24'), .03, loc=(0, -.02, 1.36)), box((.9, .4, 1.3), st, .05, loc=(0, .05, 2.0)), plate(spline([(-.42, 0), (.42, 0), (.42, .5), (0, .8), (-.42, .5)], 24, True), .1, mat('#120806', 0, 1), .01, 1, loc=(0, -.25, .1))]
        g_ = group(o, (x, y, 0), (0, 0, r))
        c, s = math.cos(r), math.sin(r)
        B.flames((x + .3 * s, y - .3 * c, .12), .55, .2, '#ff7a18', '#ffe080', 9, 3, 6)
        point((x + .8 * s, y - .8 * c, .7), 60, '#ff8a30', .2)
        return g_
    J = {}

    def hearth():
        shell(rug='#8a2a24')
        fire(-.6, 1.7)
        table(.6, -.4, 1.2, .8)
        P(Q.bowl, (.6, -.4, .95), (.5, 0, 0), .18, '#c08030')
        for x, y, r in ((-.5, -.5, .8), (1.6, -.1, -1.0)):
            group([box((.55, .55, .1), wd(), .03, loc=(0, 0, .45)), box((.55, .1, .75), wd(), .03, loc=(0, .25, .85))] + [box((.08, .08, .45), wd(), .01, loc=(sx * .22, sy * .22, .22)) for sx in (-1, 1) for sy in (-1, 1)], (x, y, 0), (0, 0, r))
        P(G.shield, (-1.92, -.4, 1.7), (0, 0, HALF), .42, 'steel')
        lamp(-1.6, -1.2, 1.9)
    J['hearth'] = hearth

    def bedroom():
        shell('#a8b0b8', '#7a5a44', '#3a4a7a', '#a0c0ff')
        group([box((1.3, 2.1, .4), wd('#5a3a24'), .04, loc=(0, 0, .3)), box((1.2, 2.0, .28), mat('#e8e0d0', 0, .9, bump=[('noise', 5, .5)]), .1, loc=(0, 0, .58)), box((1.24, 1.35, .16), mat('#2f4a8a', 0, .85, '#c8a040', 6, (.62, .64), bump=[('weave', 16, .5)], sheen=.4), .07, loc=(0, -.34, .74)), box((.8, .4, .2), mat('#f4f0e8', 0, .9), .09, loc=(0, .72, .8)), box((1.4, .12, 1.3), wd('#5a3a24'), .04, loc=(0, 1.05, .65))], (-.9, .7, 0))
        table(.5, 1.5, .6, .5, .6)
        P(lambda: Q.charm('#a0c8ff', '#90b8ff', 'lantern'), (.5, 1.5, .9), (0, 0, 0), .2)
        lamp(.5, 1.4, 1.0, '#a0c0ff')
        P(Q.chest_box, (1.2, -.6, .35), (0, 0, -.6), .38, '#6a4426', '#a8823c', None, False, False)
    J['bedroom'] = bedroom

    def kitchen():
        shell('#d0bc90', '#a07a50', None)
        fire(-1.7, -.2, -HALF)
        P(lambda: lathe([(0, -.4), (.35, -.35), (.45, 0), (.36, .3), (.42, .34), (.34, .34), (.3, .3)], mat('#3a3a40', 1, .5), 30), (-1.15, -.2, .75), (0, 0, 0), .7)
        table(.6, 1.2, 1.9, .75)
        P(Q.bread, (.2, 1.2, .95), (0, 0, .3), .2)
        P(lambda: Q.pie(), (.9, 1.2, .92), (.6, 0, 0), .22)
        shelf(-1.0, 1.75, 0, 'jars', seed=2)
        for q in range(5):
            P(Q.herb, (.1 + q * .32, 1.85, 2.35), (math.pi, 0, 0), .15, ('#6a9a40', '#8aa040', '#5a8a5a')[q % 3], 'broad')
        P(lambda: Q.crop('pumpkin'), (1.4, -.8, .28), (0, 0, 0), .3)
        P(lambda: Q.crop('cabbage'), (.8, -1.2, .22), (0, 0, 0), .24)
    J['kitchen'] = kitchen

    def workshop():
        shell('#a89878', '#6a4a34', None, '#ffb060')
        P(lambda: (box((1.0, .5, .3), mat('#4a4a50', 1, .4, wear='#d0d0d8'), .06, loc=(0, 0, .75)), cone(.2, .02, .6, mat('#4a4a50', 1, .4), 14, loc=(.5, 0, .78), rot=(0, HALF, 0)), box((.5, .4, .4), mat('#4a4a50', 1, .5), .05, loc=(0, 0, .45)), box((.7, .6, .3), wd('#4a3222'), .04, loc=(0, 0, .15))), (.3, -.4, 0), (0, 0, -.3), 1)
        P(G.warhammer, (.35, -.5, 1.15), (0, 1.2, .2), .28, 'iron')
        fire(-.8, 1.7)
        table(1.2, 1.3, 1.3, .7)
        for q, (f, a) in enumerate(((G.sword, 'steel'), (G.axe_tool, 'iron'), (G.pickaxe, 'steel'), (G.battleaxe, 'iron'))):
            P(f, (-1.9, -1.3 + q * .62, 1.7), (0, 0, HALF), .36, a)
        P(lambda: Q.bar(tier('gold') if 'gold' in G.METALS else mat('#e8b030', 1, .25)) if False else Q.ore(mat('#c87840', .8, .4)), (1.2, 1.3, .95), (0, 0, 0), .2)
    J['workshop'] = workshop

    def vault():
        shell('#6a6a74', '#5a5a64', None, None)
        for x, y, r, s in ((-1.1, 1.2, .1, .62), (.4, 1.3, -.1, .7), (1.4, .3, -.8, .5)):
            P(Q.chest_box, (x, y, .62 * s / .62 * .72), (0, 0, r), s, '#5a3a24', '#c8a040', '#ffd060', False, True)
        for q in range(26):
            r = R(q)
            P(Q.coin, (r.uniform(-1.2, 1.2), r.uniform(-1.4, .3), .08), (r.uniform(-.2, .2), 0, r.uniform(0, 3)), .13, '#f0b830', 1)
        P(lambda: Q.orb('#6040e0', '#a080ff', 1), (-1.4, -.4, .7), (0, 0, 0), .3)
        table(-1.4, -.4, .5, .5, .4)
        lamp(1.7, 1.7, 2.1, '#ffd080')
        lamp(-1.7, 1.7, 2.1, '#ffd080')
    J['vault'] = vault

    def garden():
        box((4.2, 4.2, .4), mat('#5a7a34', 0, .95, '#40602a', 2, bump=[('noise', 6, 1)]), .08, loc=(0, 0, -.2))
        for q, k in enumerate(('carrot', 'cabbage', 'tomato')):
            box((.9, 2.6, .22), mat('#4a3020', 0, .95, bump=[('noise', 8, 1)]), .05, loc=(-1.25 + q * 1.15, -.3, .1))
            for j in range(4):
                P(lambda k=k: Q.crop(k), (-1.25 + q * 1.15, -1.2 + j * .62, .42), (0, 0, j), .2)
        P(lambda: broad('#6aa030', 2.6, 3), (1.6, 1.5, 0), (0, 0, 0), 1.0)
        for x in np.linspace(-2, 2, 9):
            box((.12, .08, .9), wd('#9a7a50'), .02, loc=(x, 2.0, .4))
            box((.08, .12, .9), wd('#9a7a50'), .02, loc=(-2.0, x, .4))
        box((4, .06, .1), wd('#9a7a50'), .02, loc=(0, 2.0, .55))
        box((.06, 4, .1), wd('#9a7a50'), .02, loc=(-2.0, 0, .55))
        scat = [tuft('#7a9a40', 14, .3, q) for q in range(8)]
        for q, o in enumerate(scat if scat[0] else []):
            o.location = (R(q).uniform(-1.8, 1.9), R(q + 9).uniform(1.0, 1.9), 0)
        P(lambda: lathe([(0, 0), (.3, 0), (.36, .5), (.3, .5), (.26, .1)], mat('#8a8a90', 1, .4), 20), (1.6, -1.4, 0))
    J['garden'] = garden

    def library():
        shell('#8a6a5a', '#5a3a2a', '#2a5a4a')
        for q in range(2):
            shelf(-1.2 + q * 1.4 - .1, 1.74, 0, seed=q)
        shelf(-1.74, -.4, HALF, seed=5)
        table(.9, -.2, 1.2, .8, .75, '#6a4028', .3)
        P(lambda: Q.charm('#8a3a20', '#ffb040', 'book'), (.8, -.2, .86), (-HALF, 0, .4), .22)
        P(lambda: (ring(.3, .02, mat('#d8b050', 1, .25), 40, 8, rot=(0, 0, .5)), ball(.25, mat('#3a70a0', .1, .3, '#6a8a40', 3, (.5, .54), coat=1))), (1.3, .1, 1.15))
        P(lambda: Q.charm('#e8c080', '#ffc060', 'lantern'), (.5, -.35, .98), (0, 0, 0), .16)
        lamp(.5, -.4, 1.1)
    J['library'] = library

    def shrine():
        shell('#c0b8c8', '#8a8290', '#6a4a9a', '#ffe8a0')
        ml = mat('#e8e4ec', 0, .4, '#c0b8c8', 2, bump=[('noise', 7, .3)])
        for q in range(3):
            box((2 - q * .4, 1.1 - q * .24, .2), ml, .03, loc=(0, 1.2, .1 + q * .2))
        P(lambda: (B.robe(B.body(ml, .95, .9, pose='cast', thin=True), '#e8e4ec', None), None), (0, 1.3, .6), (0, 0, 0), .8)
        ring(.42, .03, gl('#ffd860', 6), 50, 8, loc=(0, 1.45, 2.05))
        for s in (-1, 1):
            for q in range(3):
                lathe([(0, 0), (.06, 0), (.06, .3 + q * .1), (0, .32 + q * .1)], mat('#f0e8d0', 0, .5, sss=.4), 12, loc=(s * (.75 + q * .2), .9 - q * .16, .05))
                B.flames((s * (.75 + q * .2), .9 - q * .16, .36 + q * .1), .14, .035, '#ffb040', '#fff0c0', 4, q, 6)
        point((0, .4, 1.2), 60, '#ffd890', .3)
    J['shrine'] = shrine

    def trophy():
        shell('#7a4a3a', '#5a3a28', '#8a2a24')
        P(Q.skull, (-.7, 1.75, 1.85), (0, 0, 0), .42, B.BONE(), 'dragon', '#ff8030')
        P(G.helm, (-1.1, .9, 1.15), (0, 0, .4), .3, 'dragon')
        P(G.platebody, (.1, 1.0, 1.0), (0, 0, .2), .42, 'celestial')
        P(G.crown, (1.3, .9, 1.1), (0, 0, 0), .26, 'sun', 7, .8)
        for x in (-1.1, .1, 1.3):
            lathe([(0, 0), (.32, 0), (.3, .1), (.2, .14), (.2, .6), (.3, .68), (.3, .76), (0, .76)], mat('#e0d8d0', 0, .5, '#b0a8a0', 2), 24, loc=(x, .95, 0))
        for q, a in enumerate(('ancient', 'abyssal', 'ember')):
            P(G.greatsword, (-1.9, -1.2 + q * .8, 1.6), (0, .5, HALF), .32, a)
        lamp(1.7, 1.6, 2.1)
        point((.1, -.6, 2.4), 60, '#fff0d0', .3)
    J['trophy'] = trophy

    def menagerie():
        shell('#a0a878', '#8a6a44', None, '#d0f0a0')
        for q in range(30):
            tuft('#c8a850', 12, .22, q).location = (R(q).uniform(-1.7, 1.7), R(q + 40).uniform(-1.6, 1.5), 0)
        P(lambda: B.owl('#a08058', '#e8d8b0', '#ffb020'), (1.3, 1.4, 1.5), (0, 0, .3), .42)
        tube([(1.3, 1.4, 0), (1.3, 1.4, 1.1)], .06, wd(), 8)
        P(lambda: B.beast(B.skin('#d0641c'), .68, .55, .82, .2, 'fox', 'bush', '#ffb020', '#e07828', hs=1.15), (-.4, -.3, 0), (0, 0, .9), 1.0)
        P(lambda: B.dragon(mat('#3a8a48', .15, .3, '#1c4a2c', 3, bump=[('scales', 10, .6)], coat=.5), mat('#d8c880', .1, .4), mat('#2c6a3a', 0, .5), span=1.0), (-1.1, 1.1, 0), (0, 0, .2), .5)
        P(Q.nest, (1.0, -.9, .2), (.5, 0, 0), .3)
    J['menagerie'] = menagerie
    return J


def room_job(fn, size=560, out=440):
    def job(path):
        reset()
        q = float(os.environ.get('FORGE_PREVIEW', '1'))
        setup(int(size * q), int(size * q), 26 if q == 1 else 16, world='studio', world_strength=.55)
        fn()
        cam_ = camera((9, -11, 8.6), (-.1, .1, .75))
        cam_.data.type = 'ORTHO'
        frame(cam_, 1.05)
        sun((.8, .1, .35), 2.6, '#fff0d8', .06)
        area((4, -5, 6), (0, 0, 0), 4, 260, '#ffe8c8')
        shrink(finish(render(), exposure=1.1, bloom=.6, paint=2 if q == 1 else 1), int(out * q)).save(path)
    return job


def scenes():
    J = {}
    for k, f in regions().items():
        J['regions/' + k] = scene(f)
    for k, f in halls().items():
        J['dungeons/' + k] = scene(f, (1024, 576), 22)
    for k, f in rooms().items():
        J['rooms/' + k] = room_job(f)
    return J
