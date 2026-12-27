"""Turns finished renders into what the game loads.

    python art/pack.py            reads art/.cache (or $FORGE_CACHE), writes public/art and src/ui/art.json

Small pictures share sheets of 64, grouped so that a page only needs one or two. Large ones stay on their own and load when seen.
"""
import hashlib
import io
import json, math, os, re, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('FORGE_CACHE', os.path.join(HERE, '.cache'))
OUT = os.path.join(HERE, '..', 'public', 'art')
TILE, GRID = 192, 8
SHEETED = ('items', 'skills', 'capes', 'spells', 'prayers', 'talents', 'season')
METAL = 'bronze iron steel mithril adamantite runic dragon ancient celestial abyssal eternal'.split()
WOOD = 'pine oak willow maple yew magic ancientwood corrupted world'.split()


def shelf(key):
    """things that are looked at together sit on the same sheet"""
    kind, name = key.split('/', 1)
    if kind != 'items':
        return (0, kind, name)
    for i, m in enumerate(METAL):
        if name.startswith(m + '_'):
            return (3, '%02d' % i, name)
    if re.search(r'_(logs|sapling)$|(short|long)bow$|_rod$', name):
        return (4, 'wood', name)
    if re.search(r'hide_|leather|_(hood|robe|skirt|staff)$|pelt', name):
        return (5, 'cloth', name)
    if re.search(r'_(seed|rune|potion|elixir|tonic)$|raw_|relic|_amulet$|_ring$', name):
        return (2, name.rsplit('_', 1)[-1], name)
    return (1, 'thing', name)


def molten(im):
    """lava so bright that it rendered white gets its colour back: the whiter it is, the closer to liquid gold"""
    import numpy as np
    a = np.asarray(im.convert('RGB')).astype('f') / 255
    w = np.clip((a.min(-1, keepdims=True) - .3) / .6, 0, 1)
    w = w * w * (3 - 2 * w)
    core = np.concatenate([np.ones_like(w), .52 + .34 * w, .1 + .3 * w], -1)
    return Image.fromarray(((a * (1 - w * .92) + core * w * .92).clip(0, 1) * 255).round().astype('u1'))


def main():
    keys = []
    for d, _, fs in os.walk(CACHE):
        for f in fs:
            if f.endswith('.png'):
                keys.append(os.path.relpath(os.path.join(d, f), CACHE)[:-4])
    os.makedirs(OUT, exist_ok=True)
    small = sorted((k for k in keys if k.split('/')[0] in SHEETED), key=shelf)
    big = sorted(k for k in keys if k.split('/')[0] not in SHEETED)
    man = {'grid': GRID, 'sheets': [], 'at': {}, 'big': {}}
    made = set()
    per = GRID * GRID
    for n in range(math.ceil(len(small) / per)):
        sheet = Image.new('RGBA', (TILE * GRID, TILE * GRID))
        for i, k in enumerate(small[n * per:(n + 1) * per]):
            im = Image.open(os.path.join(CACHE, k + '.png')).convert('RGBA')
            if im.size != (TILE, TILE):
                im = im.resize((TILE, TILE), Image.LANCZOS)
            badge = os.path.join(CACHE, k.replace('capes/', 'skills/') + '.png')
            if k.startswith('capes/') and os.path.exists(badge):     # every cape carries the emblem of its own skill
                b = Image.open(badge).convert('RGBA').resize((84, 84), Image.LANCZOS)
                im.alpha_composite(b, (TILE // 2 - 40, TILE // 2 - 34))
            sheet.paste(im, ((i % GRID) * TILE, (i // GRID) * TILE))
            man['at'][k] = n * per + i
        buf = io.BytesIO()
        sheet.save(buf, 'WEBP', quality=84, method=6, alpha_quality=90)
        # named after its contents, so a browser never pairs an old sheet with new positions
        name = f'sheet-{n}-{hashlib.md5(buf.getvalue()).hexdigest()[:8]}.webp'
        with open(os.path.join(OUT, name), 'wb') as f:
            f.write(buf.getvalue())
        man['sheets'].append(name)
        made.add(name)
    for k in big:
        im = Image.open(os.path.join(CACHE, k + '.png'))
        im = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
        if im.mode == 'RGBA' and im.getextrema()[3][0] == 255:
            im = im.convert('RGB')
        if k == 'regions/cinderforge':
            im = molten(im)
        p = os.path.join(OUT, k + '.webp')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        im.save(p, quality=84, method=6, alpha_quality=90)
        man['big'][k] = [im.width, im.height]
        made.add(k + '.webp')
    for d, _, fs in os.walk(OUT):
        for f in fs:
            if os.path.relpath(os.path.join(d, f), OUT) not in made:
                os.remove(os.path.join(d, f))
    json.dump(man, open(os.path.join(HERE, '..', 'src', 'ui', 'art.json'), 'w'), separators=(',', ':'))
    size = sum(os.path.getsize(os.path.join(OUT, m)) for m in made)
    print(f'{len(small)} on {math.ceil(len(small) / per)} sheets, {len(big)} large, {size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
