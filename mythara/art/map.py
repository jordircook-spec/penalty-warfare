"""The map of Mythara: land grown from noise around the fifteen regions, then lit from the north-west like a relief model.

    FORGE_CACHE=... python art/map.py [scale]
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('FORGE_CACHE', os.path.join(HERE, '.cache'))
K = float(sys.argv[1]) if len(sys.argv) > 1 else 1
W, H = int(1600 * K), int(1000 * K)
# id: x, y in percent (as in src/data/world.ts), ground, second ground, relief
R = {
    'hearthmere': (47, 61, '#8aa548', '#b8a854', 'fields'), 'whisperwood': (35, 50, '#3f6a3c', '#2c4f33', 'forest'), 'copperfang': (60, 50, '#a5693a', '#7c4a2a', 'hills'),
    'coast': (24, 70, '#97a368', '#c8b684', 'low'), 'barrows': (38, 78, '#6c8a68', '#4a6455', 'mounds'), 'gallowmoor': (19, 55, '#7a6458', '#574650', 'low'),
    'highlands': (62, 33, '#8a8f8c', '#6a7358', 'mountain'), 'sunscar': (73, 72, '#d8b068', '#c08e4c', 'dunes'), 'frostveil': (47, 14, '#dfe9f2', '#a9c0d6', 'mountain'),
    'verdant': (78, 56, '#3f8a3c', '#2a6a34', 'forest'), 'gloomdeep': (58, 80, '#3d4a63', '#2c3348', 'hills'), 'cinderforge': (80, 37, '#4a332c', '#2c2020', 'volcano'),
    'shattered': (48, 40, '#a598a8', '#7c6f88', 'ruin'), 'skyreach': (32, 24, '#a9b9c8', '#7f94a4', 'mountain'), 'rift': (84, 18, '#4a3463', '#231634', 'rift'),
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
U, V = xx / W * 1.6, yy / H
rng0 = np.random.default_rng(7)


def noise(seed, f, octaves=6, ridge=False, gain=.5):
    rng = np.random.default_rng(seed)
    out, amp, tot = np.zeros((H, W), np.float32), 1., 0.
    for o in range(octaves):
        n = int(f * 2 ** o)
        g = np.asarray(Image.fromarray(rng.random((n + 3, int(n * 1.6) + 3)).astype(np.float32)).resize((W, H), Image.BICUBIC))
        if ridge:
            g = (1 - np.abs(g * 2 - 1)) ** 2
        out += g * amp
        tot += amp
        amp *= gain
    return out / tot


def main():
    w1, w2 = noise(1, 5, 5) - .5, noise(2, 5, 5) - .5
    X, Y = U + w1 * .13, V + w2 * .13
    ids = list(R)
    D = np.stack([np.hypot(X - R[k][0] / 100 * 1.6, Y - R[k][1] / 100) for k in ids])
    w = np.exp(-(D / .075) ** 2) + 1e-9
    w /= w.sum(0)
    near = D.min(0)
    land = .165 - near + (noise(3, 7, 6) - .5) * .19
    land = np.maximum(land, .02 + (noise(5, 22, 4) - .74) * .6 - np.abs(near - .26) * .55)     # small islands
    sea = land < 0
    of = lambda k: w[ids.index(k)]
    kind = lambda n: sum((w[i] for i, k in enumerate(ids) if R[k][4] == n), np.zeros((H, W), np.float32))
    ridged, rough, fine = noise(11, 9, 6, True), noise(12, 14, 6), noise(13, 60, 4)
    h = np.clip(land * 1.1, 0, .13) * .55
    h += kind('mountain') * np.clip(ridged - .34, 0, 1) * .62 + kind('hills') * np.clip(ridged - .3, 0, 1) * .2 + kind('mounds') * np.clip(noise(14, 26, 2) - .52, 0, 1) * .22
    dune = np.sin((U * 1.0 + V * .55) * 150 + (noise(15, 6, 4) - .5) * 26)
    h += kind('dunes') * (.012 + .007 * dune) + kind('ruin') * rough * .05
    c = np.hypot((X - 1.28), (Y - .37))
    cone = np.clip(.115 - c, 0, 1) * 2.2 * (1 + (ridged - .4) * .7) - np.clip(.026 - c, 0, 1) * 7
    h += cone * (c < .115) + of('cinderforge') * np.clip(ridged - .35, 0, 1) * .25
    rv = np.abs(noise(16, 5, 5) - .5) * of('rift')
    crack = step(.022, .004, np.abs(noise(16, 5, 5) - .5)) * step(.45, .8, of('rift'))
    h -= crack * .09
    h += rough * .02 + fine * .006
    # rivers: thin lines of a warped field, only on open ground
    rf = np.abs(noise(21, 3.4, 5) - .5)
    river = step(.0075, .003, rf) * (land > .012) * step(.75, .45, kind('mountain') + of('sunscar') + of('rift') + of('cinderforge')) * step(.17, .1, h)
    h -= river * .012
    # ground colours
    col = np.zeros((H, W, 3), np.float32)
    mix = np.clip(noise(31, 11, 5) * 1.7 - .35, 0, 1)[..., None]
    for i, k in enumerate(ids):
        col += w[i][..., None] * (rgb(R[k][2]) * mix + rgb(R[k][3]) * (1 - mix))
    fld = of('hearthmere')
    patch = (np.floor(X * 42 + np.floor(Y * 30) * .37) * 7 + np.floor(Y * 30) * 13) % 5
    pal = np.stack([rgb(x) for x in ('#8aa548', '#c9b45a', '#a8b04e', '#6f9440', '#d3c070')])
    col += (step(.6, .85, fld) * .55)[..., None] * (pal[patch.astype(int) % 5] - col)
    snow = np.clip(step(.13, .22, h) * (of('highlands') * .9 + of('skyreach') + of('frostveil')) + of('frostveil') * .45, 0, 1)[..., None]
    rock = np.clip(step(.09, .17, h) * (kind('mountain') + kind('hills')), 0, 1)[..., None]
    col = col * (1 - rock * .6) + rgb('#7d7770') * rock * .6
    col = col * (1 - snow) + rgb('#f2f6fb') * snow
    beach = step(.026, .006, land)[..., None]
    col = col * (1 - beach * .75) + rgb('#dcc894') * beach * .75
    col = col * (1 - river[..., None]) + rgb('#4f93a8') * river[..., None]
    # light
    gy, gx = np.gradient(h * 900 * K)
    n = np.stack([-gx, -gy, np.ones_like(h) * 1.5], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L = np.array([-.6, -.55, .58])
    shade = np.clip(n @ (L / np.linalg.norm(L)), 0, 1)
    col = col * (.34 + 1.02 * shade[..., None]) + np.clip(-n[..., 0:1] * .06, 0, 1) * np.array([.4, .3, .1]) + np.clip(n[..., 0:1], 0, 1) * np.array([.0, .02, .07])
    # sea
    depth = np.clip(-land / .3, 0, 1)
    sc = rgb('#4f97a5') * (1 - step(0, .16, depth))[..., None] + rgb('#235169') * step(0, .16, depth)[..., None]
    sc = sc * (1 - step(.12, .8, depth))[..., None] + rgb('#112a3f') * step(.12, .8, depth)[..., None]
    wave = np.sin(land * 520 + (noise(41, 12, 3) - .5) * 5) * step(.09, .004, -land)
    sc = sc * (.93 + .14 * noise(42, 40, 3))[..., None] + (np.clip(wave - .55, 0, 1) * .3 + step(.006, .0, -land) * .35)[..., None]
    img = np.where(sea[..., None], sc, col)
    # fire, and the place where the world is missing
    lava = step(.02, .0, np.abs(noise(51, 8, 5) - .5) - .004) * step(.45, .85, of('cinderforge')) * step(.03, .06, c) * (land > .004)
    lava = np.maximum(lava * .85, step(.022, .012, c))
    glow = lambda m, r: np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * K))).astype(np.float32)[..., None] / 255
    img = img * (1 - lava[..., None]) + rgb('#ffb347') * lava[..., None] + glow(lava, 12) * rgb('#ff5a1c') * .8
    img = img * (1 - crack[..., None]) + rgb('#d9a0ff') * crack[..., None] + glow(crack, 14) * rgb('#9a40ff') * .9
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).convert('RGBA')

    # things that stand up: trees, houses, stones, spires; from the back to the front
    S = 3
    items = []
    px = lambda k: (R[k][0] / 100 * W, R[k][1] / 100 * H)
    for kindname, dens in (('forest', 5200), ('fields', 420), ('low', 700), ('mounds', 520), ('hills', 300), ('ruin', 260), ('mountain', 1500)):
        m = kind(kindname)
        for _ in range(dens):
            x, y = rng0.integers(0, W), rng0.integers(0, H)
            if sea[y, x] or land[y, x] < .018 or river[y, x] > .05 or rng0.random() > m[y, x] ** 1.6 or h[y, x] > .16:
                continue
            items.append((y, x, kindname, ids[int(D[:, y, x].argmin())], rng0.random()))
    layer = Image.new('RGBA', (W, H))
    dr = ImageDraw.Draw(layer)
    u = K * 1.0
    def tree(x, y, a, b, s, pine):
        dr.ellipse((x - 4 * s, y - 1.5 * s, x + 7 * s, y + 2.4 * s), fill=(12, 16, 14, 95))
        if pine:
            for j in range(3):
                q = s * (4.6 - j * 1.1)
                yy_ = y - j * 3.6 * s
                dr.polygon([(x - q, yy_), (x + q, yy_), (x, yy_ - 6.4 * s)], fill=b)
                dr.polygon([(x - q, yy_), (x - .1 * q, yy_), (x, yy_ - 6.4 * s)], fill=a)
        else:
            dr.ellipse((x - 4.4 * s, y - 9 * s, x + 4.4 * s, y - .5 * s), fill=b)
            dr.ellipse((x - 4.2 * s, y - 9 * s, x + 1.6 * s, y - 3 * s), fill=a)
    def house(x, y, s, roof):
        dr.ellipse((x - 4 * s, y - 1 * s, x + 10 * s, y + 4 * s), fill=(10, 10, 12, 100))
        dr.rectangle((x - 4.5 * s, y - 4 * s, x + 4.5 * s, y + 2 * s), fill=(214, 194, 156, 255))
        dr.rectangle((x + 1.5 * s, y - 4 * s, x + 4.5 * s, y + 2 * s), fill=(160, 138, 106, 255))
        dr.polygon([(x - 6 * s, y - 3.6 * s), (x, y - 9.5 * s), (x + 6 * s, y - 3.6 * s)], fill=roof)
        dr.rectangle((x - 1.4 * s, y - 1.6 * s, x + .6 * s, y + 2 * s), fill=(255, 206, 110, 255))
    def spire(x, y, s, a, b, hh=22):
        dr.ellipse((x - 4 * s, y - 2 * s, x + 14 * s, y + 4 * s), fill=(8, 8, 14, 110))
        dr.polygon([(x - 3.4 * s, y), (x - 2.4 * s, y - hh * s), (x, y - (hh + 8) * s), (x + 2.4 * s, y - hh * s), (x + 3.4 * s, y)], fill=b)
        dr.polygon([(x - 3.4 * s, y), (x - 2.4 * s, y - hh * s), (x, y - (hh + 8) * s), (x, y)], fill=a)
    for q in range(9):
        a = q / 9 * math.tau
        x, y = px('hearthmere')
        items.append((y + 26 * u * math.sin(a), x + 46 * u * math.cos(a), 'house', 'hearthmere', q / 9))
    for q in range(6):
        x, y = px('coast')
        items.append((y - 14 * u + q * 7 * u, x + 26 * u + (q * 37 % 40) * u, 'house', 'coast', .5))
    for q in range(5):
        x, y = px('gallowmoor')
        items.append((y - 12 * u + q * 9 * u, x - 24 * u + (q * 53 % 50) * u, 'house', 'gallowmoor', .9))
    for q in range(8):
        x, y = px('shattered')
        a = q / 8 * math.tau
        items.append((y + 24 * u * math.sin(a), x + 48 * u * math.cos(a), 'spire', 'shattered', (q * .37) % 1))
    for q in range(4):
        x, y = px('skyreach')
        items.append((y + 12 * u - q * 9 * u, x - 34 * u + q * 24 * u, 'spire', 'skyreach', .8))
    for q in range(3):
        x, y = px('sunscar')
        items.append((y + 6 * u + q * 7 * u, x - 40 * u + q * 34 * u, 'pyramid', 'sunscar', q / 3))
    TREE = {'whisperwood': ((92, 142, 78), (42, 80, 50)), 'verdant': ((96, 178, 78), (32, 96, 44)), 'gallowmoor': ((128, 96, 88), (72, 54, 58)), 'barrows': ((112, 142, 108), (58, 82, 72)), 'highlands': ((96, 124, 92), (46, 68, 56)), 'frostveil': ((226, 238, 246), (92, 122, 140)), 'skyreach': ((150, 176, 176), (82, 106, 116)), 'gloomdeep': ((96, 150, 220), (44, 60, 110))}
    for y, x, t, k, r in sorted(items):
        s = (.75 + r * .5) * u
        if t == 'house':
            house(x, y, 1.0 * u, {'hearthmere': (164, 78, 44, 255), 'coast': (58, 110, 130, 255), 'gallowmoor': (92, 60, 74, 255)}[k])
        elif t == 'spire':
            spire(x, y, 1.05 * u, *(((216, 206, 226, 255), (128, 112, 146, 255)) if k == 'shattered' else ((232, 240, 250, 255), (134, 158, 190, 255))), 12 + r * 16)
        elif t == 'pyramid':
            q = (22 + r * 10) * u
            dr.polygon([(x - q, y), (x + q, y), (x, y - q * 1.1)], fill=(150, 106, 56, 255))
            dr.polygon([(x - q, y), (x - q * .1, y + q * .16), (x, y - q * 1.1)], fill=(240, 206, 136, 255))
        elif t in ('mounds',) and r > .6:
            dr.ellipse((x - 1.6 * u, y - 5 * u, x + 1.6 * u, y + 1 * u), fill=(150, 152, 146, 255))
        else:
            a, b = TREE.get(k, ((132, 156, 78), (76, 98, 50)))
            tree(x, y, (*a, 255), (*b, 255), s * (1.12 if k in ('verdant', 'whisperwood') else .9), k in ('whisperwood', 'highlands', 'frostveil', 'skyreach', 'gallowmoor'))
    im.alpha_composite(layer)
    # paper: vignette, a little cloud, and a faded edge
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    cl = np.clip(noise(61, 4, 6) - .56, 0, 1) * 2.0 * step(.06, .3, np.abs(U - .8) * .6 + np.abs(V - .5))
    a = a * (1 - np.roll(cl, (int(14 * K), int(18 * K)), (0, 1))[..., None] * .35)
    a = a * (1 - cl[..., None] * .6) + np.array([.93, .94, .96]) * cl[..., None] * .6
    e = np.maximum(np.abs(U / .8 - 1), np.abs(V * 2 - 1))
    a = a * (1 - .72 * step(.72, 1.03, e))[..., None]
    a = np.clip((a - .5) * 1.06 + .5, 0, 1) * np.array([1.04, 1.0, .94])
    out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    os.makedirs(os.path.join(CACHE, 'world'), exist_ok=True)
    out.save(os.path.join(CACHE, 'world', 'map.png'))


main()
