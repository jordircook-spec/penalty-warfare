"""
The hero's training kit as textures (generated, no image files needed): black top with grey camo
side panels and an original chest wordmark, black shorts with side graphics, a number and an
original striped crest, and cream boots with an original side mark.

Branding: the reference sheet shows a real company's wordmark (CATAPULT) and boot logo. They are
NOT reproduced. WORDMARK below is the game's own; change it only to a name you own or license.

Texture layouts (the same conventions the game uses for team kits):
  shirt   u: 0 = front centre, 0.25 = player's left side, 0.5 = back, 0.75 = right; v: 0 = hem, 1 = neck
  shorts  u: as the shirt; v: 0 = leg hem, 1 = waistband
  boots   u: 0 = heel, 1 = toe (both sides of the boot); v: 0 = floor, 1 = 12 cm up
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WORDMARK = 'WARFARE'
NUMBER = '41'
FONT_DIRS = ['/usr/share/fonts/opentype/inter', '/usr/share/fonts/truetype/dejavu']


def font(size, bold=True):
    names = ['Inter-Bold.otf', 'Inter-SemiBold.otf', 'DejaVuSans-Bold.ttf'] if bold else ['Inter-Medium.otf', 'DejaVuSans.ttf']
    for d in FONT_DIRS:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def noise2(w, h, scale, seed, octaves=4):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w)); amp = 1.0; tot = 0
    for o in range(octaves):
        s = max(2, int(scale * 2 ** o))
        g = rng.random((s + 1, s + 1))
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        out += amp * np.asarray(im, dtype=np.float32) / 255
        tot += amp; amp *= 0.5
    return out / tot


def camo(w, h, seed=3):
    """Grey digital-style camo: light grey ground with mid-grey and near-black blotches."""
    n1 = noise2(w, h, 6, seed); n2 = noise2(w, h, 9, seed + 5)
    c = np.full((h, w, 3), 0.72)
    c[n1 > 0.53] = 0.42
    c[(n2 > 0.58) & (n1 < 0.5)] = 0.12
    c[(n1 > 0.62)] = 0.2
    return c


def fabric(w, h, base, seed=1, amount=0.035):
    n = noise2(w, h, 64, seed, 2)[..., None]
    rows = ((np.sin(np.arange(h)[:, None] * 2.2) * 0.5 + 0.5) * 0.4 + 0.6)[..., None]
    return np.clip(base * (1 + amount * (n - 0.5) * 2) * (0.985 + 0.015 * rows), 0, 1)


def text_image(txt, size, color=(255, 255, 255, 255), track=0.06):
    f = font(size)
    widths = [f.getbbox(ch)[2] - f.getbbox(ch)[0] for ch in txt]
    W = int(sum(widths) + track * size * (len(txt) - 1) + size)
    im = Image.new('RGBA', (W, int(size * 1.4)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x = size // 2
    for ch, w in zip(txt, widths):
        d.text((x, size * 0.1), ch, font=f, fill=color)
        x += w + track * size
    return im.crop(im.getbbox())


def emblem(size, color=(255, 255, 255, 255)):
    """An original mark: two stacked chevrons."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = size
    for k, y0 in enumerate((0.12, 0.5)):
        d.polygon([(0.1 * s, (y0 + 0.28) * s), (0.5 * s, y0 * s), (0.9 * s, (y0 + 0.28) * s),
                   (0.9 * s, (y0 + 0.4) * s), (0.5 * s, (y0 + 0.12) * s), (0.1 * s, (y0 + 0.4) * s)], fill=color)
    return im


def crest(size):
    """An original crest: a shield with vertical stripes and a band (no real club's badge)."""
    im = Image.new('RGBA', (size, int(size * 1.2)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    w, h = size, int(size * 1.2)
    shield = [(0.08 * w, 0.18 * h), (0.92 * w, 0.18 * h), (0.92 * w, 0.62 * h), (0.5 * w, 0.97 * h), (0.08 * w, 0.62 * h)]
    d.polygon(shield, fill=(235, 235, 235, 255))
    mask = Image.new('L', (w, h), 0); ImageDraw.Draw(mask).polygon(shield, fill=255)
    stripes = Image.new('RGBA', (w, h), (0, 0, 0, 0)); sd = ImageDraw.Draw(stripes)
    for k in range(5):
        x0 = 0.08 * w + (k * 2 + 1) * (0.84 * w / 10)
        sd.rectangle([x0, 0.3 * h, x0 + 0.84 * w / 10, h], fill=(20, 20, 22, 255))
    im.paste(stripes, (0, 0), Image.composite(stripes, Image.new('RGBA', (w, h)), mask).split()[3])
    d.rectangle([0.03 * w, 0.06 * h, 0.97 * w, 0.24 * h], fill=(235, 235, 235, 255), outline=(20, 20, 22, 255), width=max(1, w // 40))
    d.polygon(shield, outline=(20, 20, 22, 255), width=max(1, w // 30))
    return im


def paste_scaled(canvas, im, cx, cy, w_px, aspect_y=1.0, wrap=True):
    """Paste `im` centred at (cx, cy) with width w_px; aspect_y stretches it vertically (the texture's
    v unit is shorter on the body than its u unit). Wraps around in u."""
    h_px = int(im.height * w_px / im.width * aspect_y)
    im2 = im.resize((max(1, int(w_px)), max(1, h_px)), Image.LANCZOS)
    for dx in ((0, -canvas.width, canvas.width) if wrap else (0,)):
        x, y = int(cx - w_px / 2) + dx, int(cy - h_px / 2)
        if x + im2.width > 0 and x < canvas.width and y >= 0:
            layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
            layer.paste(im2, (x, y))
            canvas.alpha_composite(layer)
    return canvas


def to_img(arr):
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).convert('RGBA')


def shirt(out_dir, size=1024, v_per_m=1 / 0.63, u_per_m=1 / 1.0):
    W = H = size
    base = fabric(W, H, np.full((H, W, 3), 0.11), seed=2)
    img = to_img(base)
    # camo side panels from the hem to the armpit
    cm = to_img(camo(W, H, 7))
    mask = Image.new('L', (W, H), 0); md = ImageDraw.Draw(mask)
    for uc in (0.25, 0.75):
        x0, x1 = (uc - 0.03) * W, (uc + 0.03) * W
        md.polygon([(x0, H), (x1, H), (x1 + 0.004 * W, (1 - 0.7) * H), (x0 - 0.004 * W, (1 - 0.7) * H)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    img = Image.composite(cm, img, mask)
    aspect = (v_per_m / u_per_m)          # a square on the body spans more v than u
    # chest wordmark and emblem (front centre is at u = 0 = 1, so it wraps)
    tw = text_image(WORDMARK, 160)
    paste_scaled(img, tw, 0, (1 - 0.655) * H, 0.2 * W, aspect)
    paste_scaled(img, emblem(160), 0, (1 - 0.745) * H, 0.035 * W, aspect)
    # small mark on the player's right chest (u ~ 0.93) like a maker's logo
    paste_scaled(img, emblem(96), 0.93 * W, (1 - 0.8) * H, 0.022 * W, aspect, wrap=False)
    p = os.path.join(out_dir, 'kit_shirt.jpg')
    img.convert('RGB').save(p, quality=90)
    return p


def shorts(out_dir, size=1024):
    W = H = size
    img = to_img(fabric(W, H, np.full((H, W, 3), 0.10), seed=4))
    cm = to_img(camo(W, H, 11))
    mask = Image.new('L', (W, H), 0); md = ImageDraw.Draw(mask)
    for uc, sgn in ((0.25, 1), (0.75, -1)):
        # a panel on the outside of each leg, wide at the hem, rising to a point at the front
        md.polygon([((uc - 0.07) * W, H), ((uc + 0.07) * W, H), ((uc - sgn * 0.01) * W, (1 - 0.55) * H)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.0))
    img = Image.composite(cm, img, mask)
    # number on the front of the left leg, crest on the front of the right leg
    num = text_image(NUMBER, 200, track=0.02)
    paste_scaled(img, num, 0.115 * W, (1 - 0.3) * H, 0.05 * W, 1.6, wrap=False)
    paste_scaled(img, crest(200), 0.885 * W, (1 - 0.3) * H, 0.05 * W, 1.6, wrap=False)
    # vertical wordmark on each side panel
    vw = text_image(WORDMARK, 120, color=(20, 20, 22, 255)).rotate(90, expand=True)
    for uc in (0.25, 0.75):
        paste_scaled(img, vw, uc * W, (1 - 0.2) * H, 0.018 * W, 4.0, wrap=False)
    p = os.path.join(out_dir, 'kit_shorts.jpg')
    img.convert('RGB').save(p, quality=90)
    return p


def boots(out_dir, size=512):
    W = H = size
    # near-white: the material colour (cream for the hero) tints it, so each player's boots can differ
    base = fabric(W, H, np.array([0.97, 0.965, 0.95])[None, None, :] * np.ones((H, W, 3)), seed=9, amount=0.05)
    img = to_img(base)
    d = ImageDraw.Draw(img)
    # the game's own mark (two chevrons pointing to the toe) on both sides of the boot
    em = emblem(256, (92, 86, 78, 255)).rotate(-90, expand=True)
    paste_scaled(img, em, 0.55 * W, (1 - 0.36) * H, 0.2 * W, 0.9, wrap=False)
    d = ImageDraw.Draw(img)
    # darker band where the upper meets the sole, and a heel tab
    d.rectangle([0, (1 - 0.06) * H, W, H], fill=(206, 202, 194, 255))
    d.rectangle([0, (1 - 0.78) * H, 0.06 * W, (1 - 0.45) * H], fill=(120, 112, 100, 255))
    p = os.path.join(out_dir, 'kit_boots.jpg')
    img.convert('RGB').save(p, quality=90)
    return p
