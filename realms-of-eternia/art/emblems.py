"""Emblems that are drawn rather than rendered: skill medallions, spells, prayers, talents, frames.

    FORGE_CACHE=... python art/emblems.py [--only regex] [--sheet out.png]

Each is built from a height field that is lit like metal, enamel or glass, with our own rendered items set into it.
"""
import argparse, math, os, re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('FORGE_CACHE', os.path.join(HERE, '.cache'))
N, OUT = 384, 192
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
U, V = (X - N / 2 + .5) / (N / 2), (Y - N / 2 + .5) / (N / 2)
R, A = np.hypot(U, V), np.arctan2(V, U)
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
step = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def noise(seed, scale, octaves=5, warp=0.):
    rng = np.random.default_rng(seed)
    out, amp, tot = np.zeros((N, N), np.float32), 1., 0.
    for o in range(octaves):
        s = int(scale * 2 ** o) + 2
        g = Image.fromarray(rng.random((s, s)).astype(np.float32)).resize((N, N), Image.BICUBIC)
        out += np.asarray(g) * amp
        tot += amp
        amp *= .5
    out /= tot
    if warp:
        w1, w2 = noise(seed + 1, scale, 3), noise(seed + 2, scale, 3)
        yy = np.clip(Y + (w1 - .5) * warp * N, 0, N - 1).astype(int)
        xx = np.clip(X + (w2 - .5) * warp * N, 0, N - 1).astype(int)
        out = out[yy, xx]
    return out


def light(h, strength=60):
    """normals of a height field, lit from the upper left with a warm key and a cool rim"""
    gy, gx = np.gradient(h * strength)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L, L2 = np.array([-.5, -.62, .6]), np.array([.7, .55, .45])
    L, L2 = L / np.linalg.norm(L), L2 / np.linalg.norm(L2)
    d = np.clip(n @ L, 0, 1)
    r = 2 * (n @ L)[..., None] * n - L
    return d, np.clip(r[..., 2], 0, 1) ** 22, np.clip(n @ L2, 0, 1), n


METALS = {'gold': ('#3a2108', '#c8913a', '#fff0b8'), 'bronze': ('#241408', '#96683a', '#ffdca8'), 'iron': ('#14161a', '#707a86', '#f4faff'), 'dark': ('#0c0a0e', '#4a4452', '#d8d0f0'), 'silver': ('#20242c', '#a8b4c4', '#ffffff')}


def metal(h, kind, seed=0):
    a, b, c = (rgb(x) for x in METALS[kind])
    d, s, k, _ = light(h, 70)
    t = np.clip(np.clip(d * 1.12, 0, 1) ** 2.1 + (noise(seed + 9, 26, 3) - .5) * .2, 0, 1)[..., None]
    col = np.where(t < .5, a + (b - a) * t * 2, b + (c - b) * (t - .5) * 1.4)
    return np.clip(col + s[..., None] * c * .95 + k[..., None] * np.array([.05, .07, .12]), 0, 1)


def put(dst, src, alpha):
    a = alpha[..., None]
    rgb_, al = dst
    na = a + al[..., None] * (1 - a)
    dst[0][:] = np.where(na > 0, (src * a + rgb_ * al[..., None] * (1 - a)) / np.maximum(na, 1e-6), 0)
    dst[1][:] = na[..., 0]


def load(key):
    return Image.open(os.path.join(CACHE, 'items', key + '.png')).convert('RGBA')


def place(key, size, at=(0, 0), rot=0, flip=False):
    im = load(key)
    im = im.crop(im.getbbox())
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    s = size * N / max(im.size)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    if rot:
        im = im.rotate(rot, Image.BICUBIC, expand=True)
    c = Image.new('RGBA', (N, N))
    c.alpha_composite(im, (round(N / 2 + at[0] * N / 2 - im.width / 2), round(N / 2 + at[1] * N / 2 - im.height / 2))) if im.width <= N and im.height <= N else None
    a = np.asarray(c).astype(np.float32) / 255
    return a[..., :3], a[..., 3]


def blur(a, r):
    return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


def shadowed(dst, layer, strength=.75):
    col, a = layer
    sh = np.roll(blur(a, 9), (9, 4), (0, 1)) * strength * np.minimum(1, dst[1])
    dst[0][:] *= 1 - sh[..., None]
    put(dst, col, a)


def done(dst):
    a = np.concatenate([np.clip(dst[0], 0, 1), np.clip(dst[1], 0, 1)[..., None]], -1)
    return Image.fromarray((a * 255).astype(np.uint8)).resize((OUT, OUT), Image.LANCZOS)


def blank():
    return np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32)


# ------------------------------------------------------------------ skills: a struck medallion with enamel in the middle
def medallion(colour, parts, rim='gold', seed=1):
    d = blank()
    lobes = 1 + .018 * np.cos(A * 12)
    r = R / lobes
    ring = np.clip(1 - ((r - .85) / .105) ** 2, 0, 1) ** .5 * .09
    bead = np.zeros_like(R)
    for i in range(24):
        q = i / 24 * 2 * math.pi
        bead = np.maximum(bead, np.clip(1 - (np.hypot(U - .85 * math.cos(q), V - .85 * math.sin(q)) / .042) ** 2, 0, 1) ** .5 * .05)
    lip = np.clip(1 - ((r - .735) / .03) ** 2, 0, 1) ** .5 * .04
    m = metal(ring + bead + lip, rim, seed)
    m *= (1 - .5 * step(.03, 0, np.abs(r - .77)))[..., None]
    put(d, m, step(.965, .945, r))
    c = rgb(colour)
    ray = .5 + .5 * np.cos(A * 36 + R * 9)
    bowl = -np.sqrt(np.clip(1.15 - (R / .74) ** 2, 0, None)) * .16
    lamb, spec, _, _ = light(bowl + ray * .0045 * step(.1, .5, R), 60)
    e = c * (.28 + .95 * lamb[..., None]) + spec[..., None] * .3 + (c * .5 + .12) * np.exp(-(np.hypot(U * 1.0, V + .1) / .36) ** 2)[..., None]
    e *= (1 - .55 * step(.52, .74, R) * (.6 - .4 * (V + U) / 1.4))[..., None]
    put(d, e, step(.735, .72, R))
    for p in parts:
        shadowed(d, heart() if p[0] == 'heart' else place(*p[:2], **p[2]))
    return done(d)


def heart():
    x, y = np.abs(U) / .5, -(V + .02) / .5
    f = x * x + (y * 1.12 - np.sqrt(x + 1e-4) * .78) ** 2
    h = np.sqrt(np.clip(1 - f, 0, None))
    l, sp, k, _ = light(h * .34, 60)
    c = rgb('#d8242c') * (.16 + 1.05 * l[..., None]) + sp[..., None] * .8 + k[..., None] * np.array([.25, .06, .1])
    e = np.clip(1 - ((f - 1.0) / .13) ** 2, 0, 1) ** .5 * .05
    c = np.where((e > .004)[..., None], metal(e, 'gold', 4), c)
    return c, step(1.12, 1.05, f)


SKILLS = {
    'woodcutting': ('#5f8f3c', [('oak_logs', .5, dict(at=(-.08, .3))), ('steel_axe', .86, dict(at=(.06, -.1)))]),
    'mining': ('#66707f', [('iron_ore', .5, dict(at=(.22, .3))), ('steel_pickaxe', .88, dict(at=(-.04, -.08)))]),
    'fishing': ('#2f7fae', [('willow_rod', .86, dict(at=(-.08, -.1))), ('salmon', .6, dict(at=(.1, .26)))]),
    'foraging': ('#a3a534', [('berries', .56, dict(at=(-.22, .14))), ('mushroom', .5, dict(at=(.3, .2))), ('honeycomb', .46, dict(at=(.05, -.3)))]),
    'hunter': ('#96602c', [('pelt_wolfhide', .74, dict(at=(-.1, .02))), ('beast_fang', .52, dict(at=(.26, .16)))]),
    'archaeology': ('#a98440', [('relic_1', .8, dict(at=(0, 0)))]),
    'farming': ('#6f9a2c', [('wheat', .82, dict(at=(-.06, -.08))), ('carrot', .5, dict(at=(.26, .28)))]),
    'thieving': ('#54456f', [('gold', .55, dict(at=(-.18, .26))), ('iron_dagger', .8, dict(at=(.08, -.08)))]),
    'cartography': ('#3f6f7c', [('treasure_map_2', .8, dict(at=(-.02, 0))), ('drowned_compass', .44, dict(at=(.28, .28)))]),
    'firemaking': ('#b04a12', [('maple_logs', .6, dict(at=(0, .28))), ('ember_core', .62, dict(at=(0, -.14)))]),
    'cooking': ('#b8742a', [('roast_meat', .84, dict(at=(0, .02)))]),
    'smithing': ('#8c3f1c', [('steel_bar', .54, dict(at=(-.14, .32))), ('steel_warhammer', .84, dict(at=(.08, -.08)))]),
    'fletching': ('#4f7a45', [('yew_longbow', .9, dict(at=(-.06, 0))), ('steel_arrow', .72, dict(at=(.16, .06)))]),
    'crafting': ('#8f5a34', [('leather_body', .72, dict(at=(-.12, -.04))), ('ruby_ring', .44, dict(at=(.28, .28)))]),
    'herblore': ('#2f8a62', [('dawnleaf', .56, dict(at=(-.24, -.08))), ('healing_draught', .74, dict(at=(.12, .02)))]),
    'runecrafting': ('#4a56ac', [('stone_rune', .46, dict(at=(-.27, .2))), ('tide_rune', .46, dict(at=(.28, .2))), ('astral_rune', .56, dict(at=(0, -.16)))]),
    'construction': ('#7c5a30', [('oak_plank', .72, dict(at=(-.04, .18))), ('bronze_warhammer', .7, dict(at=(.1, -.14))), ('nails', .32, dict(at=(-.34, -.26)))]),
    'attack': ('#a03a28', [('runic_sword', .94, dict(at=(0, 0)))]),
    'strength': ('#34704a', [('runic_warhammer', .94, dict(at=(0, 0)))]),
    'defence': ('#3f63a0', [('runic_shield', .82, dict(at=(0, 0)))]),
    'hitpoints': ('#5c1518', [('heart',)]),
    'ranged': ('#63842a', [('magic_longbow', .92, dict(at=(-.06, 0))), ('runic_arrow', .7, dict(at=(.16, .06)))]),
    'magic': ('#4648b0', [('starweave_staff', .94, dict(at=(-.04, 0))), ('astral_rune', .36, dict(at=(.36, .3)))]),
    'prayer': ('#b89a48', [('halo_of_the_ninth', .6, dict(at=(0, -.24))), ('last_lantern', .66, dict(at=(0, .14)))]),
    'slayer': ('#7c2446', [('slayers_visage', .74, dict(at=(0, -.02)))]),
}


# ------------------------------------------------------------------ spells: something alive inside a glass ball
def ball(ramp, field, rim, tier=0, core=None, glow=None, seed=0):
    d = blank()
    cs = [rgb(x) for x in ramp]
    f = np.clip(field, 0, 1)[..., None] * (len(cs) - 1)
    i = np.clip(np.floor(f), 0, len(cs) - 2).astype(int)[..., 0]
    pal = np.stack(cs)
    col = pal[i] + (pal[i + 1] - pal[i]) * (f - i[..., None])
    r = R / .8
    z = np.sqrt(np.clip(1 - r ** 2, 0, None))
    shade = .32 + .85 * z
    col = col * shade[..., None]
    if core is not None:
        col = 1 - (1 - np.clip(col, 0, 1)) * (1 - np.clip(core, 0, 1))
    gl = np.exp(-(np.hypot(U + .28, V + .36) / .16) ** 2) * .75 + np.exp(-(np.hypot((U + .1) * .6, V + .62) / .12) ** 2) * .35
    col = col + gl[..., None] + (np.clip(r, 0, 1) ** 7)[..., None] * cs[-1] * .5
    halo = rgb(glow or ramp[-2])
    put(d, np.broadcast_to(halo, (N, N, 3)), np.clip(np.exp(-((R - .8) / .11) ** 2) * .42 * (R > .78), 0, 1))
    put(d, col, step(.8, .785, R))
    h = np.clip(1 - ((R - .815) / .05) ** 2, 0, 1) ** .5 * .06
    for k in range(tier):
        q = -math.pi / 2 + (k - (tier - 1) / 2) * .36
        h = np.maximum(h, np.clip(1 - (np.hypot(U - .83 * math.cos(q + math.pi), V + .83 * math.sin(q)) / .075) ** 2, 0, 1) ** .5 * .1)
    put(d, metal(h, rim, seed), (h > .002).astype(np.float32) * step(0, .012, h))
    for k in range(tier):
        q = -math.pi / 2 + (k - (tier - 1) / 2) * .36
        rr = np.hypot(U - .83 * math.cos(q + math.pi), V + .83 * math.sin(q))
        put(d, cs[-2] * (.6 + .8 * np.exp(-(np.hypot(U - .83 * math.cos(q + math.pi) + .015, V + .83 * math.sin(q) + .02) / .025) ** 2))[..., None], step(.05, .04, rr))
    return done(d)


def ghost(key, colour, size=.78, at=(0, 0), rot=0, bright=1.25):
    """one of our items, seen as light"""
    col, a = place(key, size, at, rot)
    lum = (col @ np.array([.3, .55, .15])) ** .7
    c = rgb(colour)
    t = np.clip(lum * bright, 0, 1)[..., None]
    body = (c * t * 1.25 + np.clip(t - .55, 0, 1) * 1.1) * a[..., None]
    edge = np.clip(blur(a, 2) - blur(a, 7), 0, 1)[..., None] * c * 1.5
    return np.clip(body + edge + blur(a, 16)[..., None] * c * .55, 0, 1)


def element(kind, t):
    amp = .5 + t * .1
    if kind == 'ember':
        n = noise(40 + t, 5, 5, .22)
        flame = np.clip(1.15 - np.hypot(U * (1.5 - t * .12) * (1 + .6 * np.clip(-V, 0, 1)), (V - .25) * .82) * 1.35 + (np.roll(n, t * 13, 0) - .5) * 1.5, 0, 1)
        return ['#1a0403', '#7a1206', '#e2500f', '#ffb02c', '#fff6cc'], flame ** (1.5 - t * .12)
    if kind == 'tide':
        sp = np.sin(A * (2 + t // 2) + R * (9 + t * 2) - 1.2 + noise(60 + t, 4, 4) * 3.2)
        return ['#03101f', '#0c3f6f', '#1f8ec4', '#7fdcf2', '#f2ffff'], np.clip(.42 + .34 * sp * amp * 1.5 + (noise(61, 9, 4) - .5) * .7 + (.8 - R) * .12, 0, 1)
    if kind == 'gale':
        sp = np.abs(np.sin(A * 1.5 - np.log(R + .06) * (3.2 + t * .5) + noise(70 + t, 3, 3) * 1.6)) ** (3.4 - t * .35)
        return ['#0c1a1e', '#2d5a62', '#7fbdbb', '#d6f7ec', '#ffffff'], np.clip(.18 + sp * .82 * amp * 1.5 * step(.02, .25, R) + np.exp(-(R / .13) ** 2) * .9, 0, 1)
    rng = np.random.default_rng(80 + t)
    pts = rng.uniform(-.8, .8, (9 + t * 5, 2))
    ds = np.stack([np.hypot(U - p[0], V - p[1]) for p in pts], 0)
    ds.sort(0)
    crack = np.clip((ds[1] - ds[0]) * 9, 0, 1)
    face = np.asarray(Image.fromarray(np.argsort([1]) * 0 + ds[0].astype(np.float32)))
    body = .16 + .32 * crack * (.65 + noise(81, 12, 4) * .8) - face * .16
    return ['#0d0a06', '#4a3517', '#96793f', '#a6e05c', '#f2ffd0'], np.clip(body + (1 - crack) ** 3 * (.3 + .13 * t), 0, 1)


RIM = {1: 'bronze', 2: 'iron', 3: 'silver', 4: 'gold', 5: 'gold'}
CURSE = {'fumble': ('steel_gauntlets', '#d08cff'), 'wither': ('bitterroot', '#a8d84c'), 'expose': ('iron_platebody', '#ff8c5c'), 'mire': ('leather_boots', '#c0a050'), 'hollow': ('slayers_visage', '#9cb8ff'), 'doom': ('crown_of_hours', '#ff5c5c')}
WARD = {'mend': ('dawnleaf', '#8cf08c'), 'stoneskin': ('stone_core', '#e0c890'), 'swiftness': ('silkstep_boots', '#8cf0ff'), 'thornmail': ('thornlash', '#b4e060'), 'aegis': ('celestial_shield', '#a8c8ff'), 'starshield': ('aegis_of_dawn', '#ffe69c')}
OLD = {'blood_pact': ('heart_of_ignarok', '#ff4a50'), 'soulfire': ('ember_core', '#6cf0d8'), 'frozen_hour': ('frost_core', '#9ce4ff'), 'black_sun': ('sun_eater', '#ffb050'), 'devouring_dark': ('voidheart', '#b05cff'), 'unmaking': ('worldender', '#ff70d8')}


def spell(name):
    m = re.match(r'(gale|tide|stone|ember)_(\d)', name)
    if m:
        t = int(m[2])
        ramp, f = element(m[1], t)
        return ball(ramp, f, RIM[t], t, seed=t)
    for src, base, rim in ((CURSE, ['#08040e', '#23103a', '#4c2470', '#8a50c0'], 'dark'), (WARD, ['#04100c', '#0e3430', '#1f6a60', '#6cc4a8'], 'silver'), (OLD, ['#050308', '#1c0a26', '#4a1450', '#a040a0'], 'gold')):
        if name in src:
            k, c = src[name]
            s = sum(map(ord, name))
            return ball(base, noise(s, 4, 5, .25) * .9 - .12 + (.8 - R) * .2, rim, 0, ghost(k, c, .72), c, s)


# ------------------------------------------------------------------ prayers: light through a window
PRAYERS = {'gentle_rain': 'tide_rune', 'stone_vow': 'stone_core', 'iron_vow': 'steel_sword', 'hawk_vow': 'feather', 'lantern': 'last_lantern', 'open_hand': 'leather_vambraces', 'keen_eye': 'ring_of_the_wanderer', 'bulwark': 'steel_shield', 'fury': 'steel_battleaxe', 'quickening': 'silkstep_boots', 'burning_heart': 'heart_of_ignarok', 'communion': 'halo_of_the_ninth', 'undying': 'crown_of_hours', 'wrath': 'dragon_greatsword', 'meridian': 'meridian_shard'}


def prayer(name):
    d = blank()
    w = .62
    top = np.hypot(U, V + .22) / w
    arch = np.where(V < -.22, top, np.maximum(np.abs(U) / w, (V + .22) / 1.12))
    pt = np.maximum(np.hypot(U - .5, V + .06) / 1.12, np.hypot(U + .5, V + .06) / 1.12)
    arch = np.where(V < -.06, pt, np.maximum(np.abs(U) / w, (V + .06) / .98))
    s = sum(map(ord, name))
    rays = .5 + .5 * np.sin(A * 16 + noise(s, 3, 2) * 2)
    g = np.exp(-(np.hypot(U, V) / .62) ** 2)
    pane = np.stack([.2 + .62 * g + rays * g * .22, .12 + .42 * g + rays * g * .17, .1 + .16 * g + .05 * rays * g], -1)
    pane *= (.75 + .5 * noise(s + 3, 14, 4))[..., None]
    pane = 1 - (1 - np.clip(pane, 0, 1)) * (1 - ghost(PRAYERS[name], '#ffd98a', .62, (0, .06), 0, .86))
    lead = np.minimum(np.abs((U + V * .55) % .42 - .21), np.abs((U - V * .55) % .42 - .21))
    pane *= (.62 + .38 * step(.004, .016, lead))[..., None]
    put(d, np.broadcast_to(rgb('#ffcf70'), (N, N, 3)), np.clip(np.exp(-((arch - .97) / .1) ** 2) * .35 * (arch > .95), 0, 1))
    put(d, pane, step(.93, .915, arch))
    h = np.clip(1 - ((arch - .93) / .062) ** 2, 0, 1) ** .5 * .085
    put(d, metal(h, 'gold', s), step(0, .012, h))
    return done(d)


# ------------------------------------------------------------------ talents: a carved stone with a coloured vein
TALENTS = {
    'steady': ('a', 'bronze_warhammer'), 'thrift': ('a', 'oak_plank'), 'green': ('a', 'canopy_cloak'), 'abundance': ('a', 'berries'), 'scholar': ('a', 'tome_of_storms'), 'mastermind': ('a', 'talent_star'), 'perpetual': ('a', 'ancient_cog'),
    'edge': ('w', 'steel_sword'), 'focus': ('w', 'steel_arrow'), 'savage': ('w', 'beast_fang'), 'tempo': ('w', 'steel_scimitar'), 'hunter': ('w', 'slayer_mark'), 'giant': ('w', 'cragmaw_maul'), 'ruin': ('w', 'worldender'),
    'hide': ('d', 'boarhide_body'), 'vigour': ('d', 'troll_heart'), 'mend': ('d', 'healing_draught'), 'stalwart': ('d', 'steel_platebody'), 'fortune': ('d', 'ring_of_fortune'), 'faithful': ('d', 'last_lantern'), 'unbroken': ('d', 'aegis_of_dawn'),
}
KEYSTONE = ('perpetual', 'ruin', 'unbroken')
VEIN = {'a': '#8ee05a', 'w': '#ff7a55', 'd': '#6fb6ff'}


def talent(name):
    side, key = TALENTS[name]
    big = name in KEYSTONE
    d = blank()
    hexa = np.maximum(np.maximum(np.abs(V), np.abs(V * .5 + U * .866)), np.abs(V * .5 - U * .866)) if not big else (np.abs(U) + np.abs(V)) / 1.18 * .75 + np.maximum(np.abs(U), np.abs(V)) * .25
    s = sum(map(ord, name))
    h = -step(.72, .5, hexa) * .05 + noise(s, 12, 5) * .035 + step(.95, .82, hexa) * .06
    l, sp, k, _ = light(h, 60)
    c = rgb(VEIN[side])
    st = np.array([.2, .185, .19]) * (.35 + 1.25 * l[..., None]) + sp[..., None] * .06 + k[..., None] * c * .12
    st += np.exp(-(R / .5) ** 2)[..., None] * c * .22
    vein = np.exp(-((hexa - .74) / .016) ** 2)[..., None]
    st = st + vein * c * 1.1 + np.exp(-((hexa - .74) / .06) ** 2)[..., None] * c * .3
    put(d, st, step(.93, .915, hexa))
    if big:
        q = np.clip(1 - ((hexa - .9) / .05) ** 2, 0, 1) ** .5 * .07
        put(d, metal(q, 'gold', s), step(0, .012, q))
    shadowed(d, place(key, .64 if not big else .58), .8)
    return done(d)


# ------------------------------------------------------------------ season rewards
FRAMES = {'ember': ('#b0481c', '#ffc060', '#4a1808'), 'phoenix': ('#d06a18', '#fff0a0', '#7a1808'), 'iron': ('#6a7078', '#c8d0d8', '#30343a'), 'verdant': ('#3f7a3a', '#a8e070', '#1c3a1c'), 'frost': ('#4a8ac0', '#d0f0ff', '#1c3a5a'), 'void': ('#5a28a0', '#d090ff', '#200c3a')}


def season(name):
    d = blank()
    if name.startswith('frame_'):
        a, b, c = (rgb(x) for x in FRAMES[name[6:]])
        box = np.maximum(np.abs(U), np.abs(V)) * .8 + np.hypot(U, V) * .2
        s = sum(map(ord, name))
        orn = .5 + .5 * np.cos(np.arctan2(V, U) * 24)
        h = np.clip(1 - ((box - .76) / .13) ** 2, 0, 1) ** .5 * .1 * (.82 + .18 * orn)
        l, sp, k, _ = light(h, 70)
        t = np.clip(l + (noise(s, 18, 4) - .5) * .4, 0, 1)[..., None]
        col = np.where(t < .5, c + (a - c) * t * 2, a + (b - a) * (t - .5) * 2) + sp[..., None] * b * .8
        put(d, np.broadcast_to(b, (N, N, 3)), np.clip(np.exp(-((box - .76) / .2) ** 2) * .3, 0, 1))
        put(d, col, step(0, .012, h))
        for x in (-1, 1):
            for y in (-1, 1):
                g = np.hypot(U - x * .66, V - y * .66)
                put(d, metal(np.clip(1 - (g / .15) ** 2, 0, 1) ** .5 * .1, 'gold', s), step(.15, .138, g))
                put(d, b * (.45 + .9 * np.exp(-(np.hypot(U - x * .66 + .03, V - y * .66 + .04) / .05) ** 2))[..., None], step(.1, .088, g))
        return done(d)
    if name == 'title':
        for p in (('scroll', .8, {}), ('gold_ring', .34, dict(at=(.3, .34)))):
            shadowed(d, place(p[0], p[1], **p[2]))
        return done(d)
    # the hearthlight banner
    cut = np.abs(U) < .5 - 0 * V
    tail = V < .8 - .24 * (1 - np.abs(np.abs(U) / .5 * 2 - 1) * 1.) * -1 - .22
    fold = np.sin(U * 13 + .6) * .035
    l, sp, _, _ = light(fold + noise(5, 60, 2) * .006, 60)
    cloth = rgb('#9c2f16') * (.35 + 1.05 * l[..., None])
    edge = step(.45, .47, np.abs(U))[..., None]
    cloth = cloth * (1 - edge) + rgb('#e0ac48') * (.4 + .9 * l[..., None]) * edge
    m = (cut & tail & (V > -.72)).astype(np.float32)
    put(d, cloth, blur(m, 1.2))
    col = ghost('ember_core', '#ffd070', .62, (0, -.08))
    d[0][:] = np.where(m[..., None] > .5, 1 - (1 - np.clip(d[0], 0, 1)) * (1 - col), d[0])
    bar = np.clip(1 - ((V + .76) / .055) ** 2, 0, 1) ** .5 * .08 * (np.abs(U) < .66)
    put(d, metal(bar, 'gold', 3), step(0, .012, bar))
    return done(d)


def jobs():
    J = {f'skills/{k}': (lambda v=v: medallion(*v)) for k, v in SKILLS.items()}
    for e in ('gale', 'tide', 'stone', 'ember'):
        for t in range(1, 6):
            J[f'spells/{e}_{t}'] = lambda e=e, t=t: spell(f'{e}_{t}')
    for k in [*CURSE, *WARD, *OLD]:
        J[f'spells/{k}'] = lambda k=k: spell(k)
    for k in PRAYERS:
        J[f'prayers/{k}'] = lambda k=k: prayer(k)
    for k in TALENTS:
        J[f'talents/{k}'] = lambda k=k: talent(k)
    for k in [*(f'frame_{f}' for f in FRAMES), 'title', 'banner_hearth']:
        J[f'season/{k}'] = lambda k=k: season(k)
    return J


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='.')
    ap.add_argument('--sheet')
    o = ap.parse_args()
    done_ = []
    for k, f in jobs().items():
        if not re.search(o.only, k):
            continue
        im = f()
        p = os.path.join(CACHE, k + '.png')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        im.save(p)
        done_.append(im)
    if o.sheet:
        c = 12
        s = Image.new('RGB', (c * 130, math.ceil(len(done_) / c) * 130), '#1c1815')
        for i, im in enumerate(done_):
            t = im.resize((122, 122), Image.LANCZOS)
            s.paste(t, (i % c * 130 + 4, i // c * 130 + 4), t)
        s.save(o.sheet)
    print(len(done_), 'emblems')
