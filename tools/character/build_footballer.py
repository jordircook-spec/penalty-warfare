"""
Builds the PENALTY WARFARE footballer as a rigged glTF binary (.glb) with Blender as a library (bpy).

  python tools/character/build_footballer.py --mh <MPFB2 data folder> --out public/models

Read tools/character/README.md first: it explains where the CC0 source data comes from, what the
model contains and how to replace it with a hand-made or scanned character later.

Nothing here is painted by hand: the body, face, skeleton and weights come from MakeHuman's CC0
data shaped by targets; the clothing, boots, hair and beard are generated from the body surface;
textures are generated procedurally.
"""
import argparse
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mh  # noqa: E402
import gen  # noqa: E402

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

T0 = time.time()


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


# ---------------------------------------------------------------------------------------------
# the hero: shaped to the reference turnaround sheet (athletic build, strong jaw and brows,
# straight nose, defined cheekbones). Values are MakeHuman slider weights.

GROUND_LIFT = 0.012

MACRO = dict(gender=1.0, age=0.5, muscle=0.72, weight=0.42, proportions=0.85, height=0.56,
             race={'caucasian': 0.9, 'african': 0.05, 'asian': 0.05})

DETAIL = [
    ('head/head-oval', 0.35), ('head/head-square', 0.25), ('head/head-scale-depth-incr', 0.1),
    ('chin/chin-prominent-incr', 0.35), ('chin/chin-width-incr', 0.15), ('chin/chin-height-incr', 0.15),
    ('cheek/l-cheek-bones-incr', 0.45), ('cheek/r-cheek-bones-incr', 0.45),
    ('cheek/l-cheek-volume-decr', 0.35), ('cheek/r-cheek-volume-decr', 0.35),
    ('eyebrows/eyebrows-trans-down', 0.35), ('eyebrows/eyebrows-angle-down', 0.25),
    ('forehead/forehead-nubian-incr', 0.25),
    ('eyes/l-eye-height2-decr', 0.15), ('eyes/r-eye-height2-decr', 0.15),
    ('eyes/l-eye-push1-in', 0.2), ('eyes/r-eye-push1-in', 0.2),
    ('nose/nose-scale-vert-incr', 0.25), ('nose/nose-hump-incr', 0.15), ('nose/nose-point-width-decr', 0.25),
    ('nose/nose-width1-decr', 0.1), ('nose/nose-trans-forward', 0.1),
    ('mouth/mouth-lowerlip-volume-decr', 0.1), ('mouth/mouth-scale-horiz-incr', 0.1),
    ('neck/measure-neck-circ-incr', 0.35),
    ('torso/torso-vshape-incr', 0.35), ('torso/measure-shoulder-dist-incr', 0.2),
    ('torso/torso-muscle-pectoral-incr', 0.25), ('torso/measure-waist-circ-decr', 0.2),
    ('legs/l-upperleg-muscle-incr', 0.35), ('legs/r-upperleg-muscle-incr', 0.35),
    ('legs/l-lowerleg-muscle-incr', 0.35), ('legs/r-lowerleg-muscle-incr', 0.35),
    ('arms/l-upperarm-muscle-incr', 0.2), ('arms/r-upperarm-muscle-incr', 0.2),
]

# morph targets kept in the .glb so every player can look different (weights 0..1 at runtime)
VARIATION = {
    'jawWide': [('chin/chin-width-incr', 0.8), ('head/head-square', 0.5)],
    'jawNarrow': [('chin/chin-width-decr', 0.7), ('head/head-triangular', 0.35)],
    'chinLong': [('chin/chin-prominent-incr', 0.7), ('chin/chin-height-incr', 0.5)],
    'cheeksFull': [('cheek/l-cheek-volume-incr', 0.8), ('cheek/r-cheek-volume-incr', 0.8)],
    'cheekbones': [('cheek/l-cheek-bones-incr', 0.8), ('cheek/r-cheek-bones-incr', 0.8)],
    'noseBig': [('nose/nose-scale-vert-incr', 0.6), ('nose/nose-scale-depth-incr', 0.5), ('nose/nose-volume-incr', 0.5)],
    'noseWide': [('nose/nose-scale-horiz-incr', 0.7), ('nose/nose-flaring-incr', 0.5), ('nose/nose-nostrils-width-incr', 0.4)],
    'noseHook': [('nose/nose-hump-incr', 0.8), ('nose/nose-point-down', 0.4)],
    'lipsFull': [('mouth/mouth-lowerlip-volume-incr', 0.8), ('mouth/mouth-upperlip-volume-incr', 0.6)],
    'browHeavy': [('forehead/forehead-nubian-incr', 0.7), ('eyebrows/eyebrows-trans-down', 0.5)],
    'eyesBig': [('eyes/l-eye-scale-incr', 0.6), ('eyes/r-eye-scale-incr', 0.6)],
    'earsOut': [('ears/l-ear-wing-incr', 0.7), ('ears/r-ear-wing-incr', 0.7), ('ears/l-ear-scale-incr', 0.3), ('ears/r-ear-scale-incr', 0.3)],
}
# head size, face length and body build vary through bone scales in the game, not shape keys
EXPRESSIONS = {
    'blink': ['eye-left-closure', 'eye-right-closure'],
    'browsDown': ['eyebrows-left-down', 'eyebrows-right-down'],
    'mouthOpen': ['mouth-open'],
    'smile': ['mouth-corner-puller'],
}


# ---------------------------------------------------------------------------------------------
# coordinates: MakeHuman decimetres (Y up, +Z front) -> metres; Blender wants Z up, -Y front.

def to_bl(p):
    p = np.asarray(p, dtype=np.float64)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1)


def from_bl(p):
    p = np.asarray(p, dtype=np.float64)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], axis=-1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mh', required=True, help='MPFB2 src/mpfb/data folder')
    ap.add_argument('--eyes', required=True, help='folder with high-poly.mhclo, high-poly.obj, brown_eye.png')
    ap.add_argument('--out', required=True)
    ap.add_argument('--fbx', action='store_true', help='also write an FBX for Mixamo upload')
    ap.add_argument('--preview', action='store_true', help='skip slow texture bakes')
    ap.add_argument('--debug-regions', action='store_true', help='colour scalp/beard/brow regions')
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    os.makedirs(args.out, exist_ok=True)

    base = mh.BaseMesh(args.mh)
    n = len(base.V0)
    log('base mesh', n, 'vertices')

    stack = mh.macro_stack(args.mh, **MACRO) + DETAIL
    V = base.V0 + mh.target_delta(args.mh, stack, n)
    ground = V[base.group_verts['body']][:, 1].min()
    V[:, 1] -= ground
    V *= 0.1  # metres from here on (MakeHuman axes)
    V[:, 1] += GROUND_LIFT   # the boots' soles stand on the floor, the studs go into the grass
    log('hero shaped: height %.3f m' % V[base.group_verts['body']][:, 1].max())

    gen.reset_scene()
    model = gen.Model(base, V, args)
    model.ground = GROUND_LIFT
    model.build_rig()
    model.build_body()
    model.build_eyes()
    model.build_clothes()
    model.build_hair()
    model.build_morphs(stack, MACRO, VARIATION, EXPRESSIONS)
    model.finish()
    model.export(os.path.join(args.out, 'footballer.glb'))
    if args.fbx:
        model.export_fbx(os.path.join(args.out, 'footballer.fbx'))
    log('done')


if __name__ == '__main__':
    main()
