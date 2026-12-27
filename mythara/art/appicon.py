"""The app icon: the Meridian Shard in a gilded ring. FORGE_CACHE=... python art/appicon.py  (after the items are rendered)"""
import os
import numpy as np
from PIL import Image, ImageFilter
CACHE = os.environ['FORGE_CACHE']; OUT = os.path.join(os.path.dirname(__file__), '..', 'public')
N = 1024
y, x = np.mgrid[0:N, 0:N] / N * 2 - 1
r = np.hypot(x, y)
c = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
px = mix(c('#4a3320'), c('#0f0c0a'), r / 1.15)
px = mix(px, c('#7fd8ff'), .42 * np.exp(-(r / .42) ** 2))
rng = np.random.default_rng(3)
px += rng.normal(size=(N, N, 1)) * 2.2
# the ring: a rounded bevel lit from the top left
for mid, w in ((.8, .075), (.695, .014)):
    t = (r - mid) / w; on = np.clip((1 - np.abs(t)) * w * N / 3, 0, 1)
    nz = np.sqrt(np.clip(1 - t * t, 0, 1)); nx, ny = x / (r + 1e-6) * t, y / (r + 1e-6) * t
    lit = np.clip(-.55 * nx - .65 * ny + .55 * nz, 0, 1)
    gold = mix(c('#4d3008'), c('#d9a441'), lit * 1.5); gold = mix(gold, c('#fff1c4'), (lit - .72) * 3)
    px = px * (1 - on[..., None]) + gold * on[..., None]
im = Image.fromarray(np.clip(px, 0, 255).astype('u1')).convert('RGBA')
gem = Image.open(os.path.join(CACHE, 'items/meridian_shard.png')).convert('RGBA')
gem = gem.crop(gem.getbbox()); k = 690 / max(gem.size); gem = gem.resize((round(gem.width * k), round(gem.height * k)), Image.LANCZOS)
at = ((N - gem.width) // 2, (N - gem.height) // 2)
glow = Image.new('RGBA', im.size); glow.paste((150, 225, 255, 150), at, gem.getchannel('A')); im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(46)))
im.alpha_composite(gem, at)
for name, n in (('icon-512.png', 512), ('icon-180.png', 180), ('icon-64.png', 64)): im.convert('RGB').resize((n, n), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
