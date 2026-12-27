"""Pictures for the trailer: the game's own scenes, bosses and weapons at film size, each with how far away
every point is, which way it faces and how much it glows, so the film can move a camera through them and relight them.

  python film.py <out folder> <wide|tall|cast|arms> [--only regex] [--part 0/4]

Each writes NAME.png (colour), NAME.z.png (16-bit distance), NAME.n.png (direction, with glow as its alpha) and NAME.json.
"""
import argparse, json, math, os, re, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import cv2
import OpenEXR
from forge import beasts as B, core as C, places as P, registry as R

LAST = {}


def render():
    """core.render, also keeping distance, direction and glow."""
    s, v = bpy.context.scene, bpy.context.view_layer
    v.use_pass_z = v.use_pass_normal = v.use_pass_emit = True
    s.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    s.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
    s.render.image_settings.color_depth = '32'
    path = os.path.join(C._tmp, f'film{os.getpid()}.exr')
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    ch = {k: c for part in OpenEXR.File(path, separate_channels=True).parts for k, c in part.channels.items()}
    get = lambda *names: np.stack([ch[next(k for k in ch if k.endswith(n))].pixels for n in names], -1).astype('f')
    cam = s.camera
    LAST.update(z=get('Depth.Z')[..., 0], n=get('Normal.X', 'Normal.Y', 'Normal.Z') @ np.array(cam.matrix_world.to_3x3()),
                e=get('Emission.R', 'Emission.G', 'Emission.B').max(-1) if any(k.endswith('Emission.R') for k in ch) else get('Emit.R', 'Emit.G', 'Emit.B').max(-1),
                fov=2 * math.atan(cam.data.sensor_width / 2 / cam.data.lens))
    os.remove(path)
    s.render.image_settings.media_type = 'IMAGE'  # as the forge expects to find it
    return get('Combined.R', 'Combined.G', 'Combined.B', 'Combined.A').copy()


C.render = P.render = R.render = render


def save(path, far=None):
    """Writes the passes next to the finished picture. Empty sky is pushed to the far distance."""
    z, n, e = LAST['z'], LAST['n'], LAST['e']
    ok = z < 1e6
    near, top = float(z[ok].min()), float(np.percentile(z[ok], 99.7))
    far = min(top, far) if far else top
    if not ok.all() and far < top * 1.001 and not LAST.get('scene'):
        # a figure's edge must not stretch towards nothing: spread its own distances outwards
        zz = np.where(ok, z, 0).astype('f')
        for _ in range(60):
            m = (zz > 0).astype('f')
            if m.all():
                break
            b, w = cv2.blur(zz, (9, 9)), cv2.blur(m, (9, 9))
            zz = np.where(zz > 0, zz, np.where(w > 0, b / np.maximum(w, 1e-6), 0))
        z = np.where(zz > 0, zz, (near + far) / 2)
    u = np.clip((z - near) / max(far - near, 1e-6), 0, 1)
    cv2.imwrite(path[:-4] + '.z.png', (u * 65535).astype('u2'))
    rgba = np.concatenate([n * .5 + .5, np.clip(e, 0, 4)[..., None] / 4], -1)
    cv2.imwrite(path[:-4] + '.n.png', (np.clip(rgba, 0, 1)[..., [2, 1, 0, 3]] * 255 + .5).astype('u1'))
    json.dump(dict(w=z.shape[1], h=z.shape[0], near=near, far=far, fov=LAST['fov']), open(path[:-4] + '.json', 'w'))


def scenes(size, samples, small):
    """size for the scenes the film lingers on, small for the ones it only passes"""
    J = {}
    for k, f in {**P.regions(), **P.halls()}.items():
        J[k] = P.scene(f, size if k in ('crypt', 'rift', 'hearthmere', 'shattered') else small, samples)
    return J


CAST = ('barrow_lich', 'ymirra', 'ignarok', 'first_echo', 'nulvareth', 'lamplighter', 'hangman', 'sekhara', 'hollow_empress', 'astraeon', 'captain_morrow', 'broodmother', 'rotmother', 'cragmaw')
ARMS = 'rootsunder deepheart leviathan briarwake last_stag first_hour harvest_moon nobodys_knife true_north everburn suppers_end anvilsong featherfall threadcutter last_dose runeheart keystone firstlight mountainfall oathwall everbeat horizon unwritten vesper final_contract'.split()
GOODS = 'iron_ore mithril_ore gold_ore sapphire ruby diamond mithril_bar gold_bar bronze_bar steel_sword mithril_platebody dragon_helm shark salmon ruby_ring luck_potion attack_potion fire_rune storm_core dragon_scale casket_3 casket_3_open casket_4 casket_4_open meridian_shard star_fragment gold tome_of_ancients'.split()
ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('kind', choices=['wide', 'tall', 'cast', 'arms'])
ap.add_argument('--only', default='.')
ap.add_argument('--part', default='0/1')
a = ap.parse_args()
if a.kind in ('wide', 'tall'):
    LAST['scene'] = True
    jobs = scenes((1600, 900), 16, (1152, 648)) if a.kind == 'wide' else scenes((900, 1600), 16, (648, 1152))
elif a.kind == 'cast':
    b = {**B.bosses(), **B.heroes()}
    jobs = {k: R.figure(s['fn'], s['turn'], s['tilt'], size=1000 if k in CAST else 640, out=1000 if k in CAST else 640, samples=22, bloom=.6, paint=3) for k, s in b.items()}
else:
    icon = R.icon
    R.icon = lambda fn, **kw: icon(fn, **{**kw, 'size': 640, 'out': 640, 'samples': 20})
    jobs = {k[6:]: j for k, j in R.icons().items() if k[6:] in GOODS or k[6:] in ARMS}
i, n = map(int, a.part.split('/'))
todo = [k for k in jobs if re.search(a.only, k)][i::n]
for k in todo:
    path = os.path.join(a.out, a.kind, k + '.png')
    if os.path.exists(path[:-4] + '.json'):
        continue
    os.makedirs(os.path.dirname(path), exist_ok=True)
    t = time.time()
    jobs[k](path)
    save(path, 90 if LAST.get('scene') else None)
    print(f'ok {a.kind}/{k} {time.time() - t:.0f}s', flush=True)
