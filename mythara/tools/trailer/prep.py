"""Gets the film pictures from art/film.py ready for the camera: python prep.py <art folder> <out folder>
Distance is split over two 8-bit channels so a browser can read all 16 bits, and every scene also gets a second layer,
what is behind its nearer things, so that moving past them uncovers something."""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np

src, out = sys.argv[1:3]


def pack(z):
    z = z.astype('u2')
    return np.dstack([np.zeros_like(z, 'u1'), (z & 255).astype('u1'), (z >> 8).astype('u1')])  # B, G low, R high


def one(job):
    kind, k = job
    a, b = f'{src}/{kind}/{k}', f'{out}/{kind}/{k}'
    if os.path.exists(b + '.json') and os.path.getmtime(b + '.json') > os.path.getmtime(a + '.json'):
        return
    os.makedirs(os.path.dirname(b), exist_ok=True)
    c, z, n, m = cv2.imread(a + '.png', -1), cv2.imread(a + '.z.png', -1), cv2.imread(a + '.n.png', -1), json.load(open(a + '.json'))
    if kind in ('wide', 'tall'):
        c = c[..., :3]
        d = m['near'] + z / 65535. * (m['far'] - m['near'])
        r = max(9, c.shape[1] // 36) | 1
        back = cv2.dilate(d.astype('f4'), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r)))
        hole = (back > d * 1.12).astype('u1')
        hole = cv2.dilate(hole, np.ones((13, 13), 'u1'))
        small = cv2.resize(c, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
        fill = cv2.inpaint(small, cv2.resize(hole, small.shape[1::-1], interpolation=cv2.INTER_NEAREST), 4, cv2.INPAINT_TELEA)
        fill = cv2.resize(fill, c.shape[1::-1], interpolation=cv2.INTER_CUBIC)
        soft = cv2.GaussianBlur(hole.astype('f4'), (0, 0), 1.5)[..., None]
        cv2.imwrite(b + '.back.jpg', (c * (1 - soft) + fill * soft).astype('u1'), [cv2.IMWRITE_JPEG_QUALITY, 92])
        # the hidden ground runs smoothly between what can be seen of it
        zb = cv2.GaussianBlur(back, (0, 0), r / 5)
        zb = np.where(hole > 0, zb, d)
        cv2.imwrite(b + '.back.z.png', pack(np.clip((zb - m['near']) / (m['far'] - m['near']), 0, 1) * 65535))
        cv2.imwrite(b + '.png', c)
    else:
        cv2.imwrite(b + '.png', c)
    cv2.imwrite(b + '.z.png', pack(z))
    cv2.imwrite(b + '.n.png', n)
    json.dump(m, open(b + '.json', 'w'))


if __name__ == '__main__':
    jobs = [(kind, f[:-5]) for kind in ('wide', 'tall', 'cast', 'arms') if os.path.isdir(f'{src}/{kind}') for f in sorted(os.listdir(f'{src}/{kind}')) if f.endswith('.json')]
    cv2.setNumThreads(1)
    with ProcessPoolExecutor(3) as ex:
        list(ex.map(one, jobs))
    have = {}
    for kind, k in jobs:
        have.setdefault(kind, []).append(k)
    json.dump(have, open(f'{out}/index.json', 'w'))
    print({k: len(v) for k, v in have.items()})
