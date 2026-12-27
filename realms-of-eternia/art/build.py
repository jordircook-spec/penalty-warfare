"""Renders the game's art. Run with a Python that has bpy, numpy, scipy, scikit-image and Pillow:

    python art/build.py icons [--only REGEX] [--force]     every item, skill, spell and room icon
    python art/build.py scenes [--only REGEX]              monsters, bosses, people, hero layers, places
    python art/build.py sheet --only REGEX --out x.png     a contact sheet of finished renders, for checking

Finished renders are kept in art/.cache (not in git). art/pack.py turns them into the game's atlases.
"""
import argparse, os, re, sys, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('FORGE_CACHE', os.path.join(HERE, '.cache'))


def registry(kind):
    from forge import registry as R
    return R.icons() if kind == 'icons' else R.scenes()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('kind', choices=['icons', 'scenes', 'sheet', 'list'])
    ap.add_argument('--only', default='.')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--out', default='sheet.png')
    ap.add_argument('--part', default='0/1', help='i/n: render every nth job, for running several at once')
    ap.add_argument('--cell', type=int, default=160)
    ap.add_argument('--cols', type=int, default=8)
    a = ap.parse_args()
    rx = re.compile(a.only)
    if a.kind == 'sheet':
        fs = []
        for d, _, names in os.walk(CACHE):
            for n in sorted(names):
                k = os.path.relpath(os.path.join(d, n), CACHE).rsplit('.', 1)[0]
                if n.endswith('.png') and rx.search(k):
                    fs.append((k, os.path.join(d, n)))
        fs.sort()
        rows = (len(fs) + a.cols - 1) // a.cols
        out = Image.new('RGBA', (a.cols * a.cell, max(rows, 1) * a.cell), (24, 22, 30, 255))
        for i, (k, f) in enumerate(fs):
            im = Image.open(f).convert('RGBA')
            im.thumbnail((a.cell, a.cell), Image.LANCZOS)
            out.alpha_composite(im, ((i % a.cols) * a.cell + (a.cell - im.width) // 2, (i // a.cols) * a.cell + (a.cell - im.height) // 2))
        out.convert('RGB').save(a.out)
        print(len(fs), 'images:', ' '.join(k.split('/')[-1] for k, _ in fs))
        return
    jobs = registry(a.kind if a.kind != 'list' else 'icons')
    if a.kind == 'list':
        print(len(jobs), 'icons', len(registry('scenes')), 'scenes')
        return
    pi, pn = map(int, a.part.split('/'))
    todo = [(k, j) for k, j in jobs.items() if rx.search(k)]
    todo = [t for i, t in enumerate(todo) if i % pn == pi]
    from forge import core
    t0 = time.time()
    done = bad = 0
    for k, job in todo:
        path = os.path.join(CACHE, k + '.png')
        if os.path.exists(path) and not a.force:
            continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        t = time.time()
        try:
            job(path)
            done += 1
            print(f'ok {k} {time.time() - t:.1f}s', flush=True)
        except Exception:
            bad += 1
            print(f'FAILED {k}', flush=True)
            traceback.print_exc()
    print(f'finished: {done} rendered, {bad} failed, {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    main()
