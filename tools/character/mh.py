"""
Readers for the MakeHuman / MPFB2 data used to build the footballer.

All of that data is released under CC0 1.0 (public domain): the base mesh (hm08), the shape
targets, the Mixamo-named rig and its skin weights, and the high-poly eyes. See
tools/character/README.md for where it comes from and how to fetch it.

Coordinates here are MakeHuman's own: decimetres, +Y up, +Z towards the character's front,
+X towards the character's left. That is the glTF / three.js convention apart from the unit.
"""
import gzip
import json
import os

import numpy as np


# ---------------------------------------------------------------------------------------------
# base mesh

class BaseMesh:
    """The hm08 base mesh: one OBJ holding the body, helper geometry and joint marker cubes."""

    def __init__(self, data_dir):
        self.data_dir = data_dir
        V, UV, faces, face_uvs, face_groups = load_obj(os.path.join(data_dir, '3dobjs', 'base.obj'))
        self.V0 = V                      # rest positions (N, 3), decimetres
        self.UV = UV                     # texture coordinates (M, 2)
        self.faces = faces               # list of vertex-index lists (quads and a few triangles)
        self.face_uvs = face_uvs         # matching uv-index lists
        self.face_groups = face_groups   # OBJ group name per face
        self.group_faces = {}
        for i, g in enumerate(face_groups):
            self.group_faces.setdefault(g, []).append(i)
        self.group_verts = {g: np.unique(np.concatenate([faces[i] for i in fs])) for g, fs in self.group_faces.items()}

    def cube_centres(self, V):
        """Centre of every joint marker cube (joint-*) for vertex positions V."""
        return {g: V[idx].mean(axis=0) for g, idx in self.group_verts.items() if g.startswith('joint-')}


def load_obj(path):
    V, UV, F, FUV, FG = [], [], [], [], []
    group = None
    with open(path) as fh:
        for line in fh:
            if line.startswith('v '):
                V.append([float(x) for x in line.split()[1:4]])
            elif line.startswith('vt '):
                UV.append([float(x) for x in line.split()[1:3]])
            elif line.startswith('g '):
                group = line.split(None, 1)[1].strip()
            elif line.startswith('f '):
                toks = line.split()[1:]
                F.append([int(t.split('/')[0]) - 1 for t in toks])
                FUV.append([int(t.split('/')[1]) - 1 if '/' in t and t.split('/')[1] else -1 for t in toks])
                FG.append(group)
    return np.array(V, dtype=np.float64), np.array(UV, dtype=np.float64), F, FUV, FG


# ---------------------------------------------------------------------------------------------
# targets (morphs)

_target_cache = {}


def load_target(data_dir, name):
    """A .target.gz as (vertex indices, deltas in decimetres). name is relative to targets/."""
    if name in _target_cache:
        return _target_cache[name]
    path = os.path.join(data_dir, 'targets', name + '.target.gz')
    idx, d = [], []
    with gzip.open(path, 'rt') as fh:
        for line in fh:
            p = line.split()
            if len(p) < 4 or p[0].startswith('#'):
                continue
            idx.append(int(p[0]))
            d.append((float(p[1]), float(p[2]), float(p[3])))
    out = (np.array(idx, dtype=np.int64), np.array(d, dtype=np.float64).reshape(-1, 3))
    _target_cache[name] = out
    return out


def target_delta(data_dir, stack, n):
    """Sum of weighted targets as a dense (n, 3) delta array. stack: [(name, weight), ...]."""
    D = np.zeros((n, 3))
    for name, w in stack:
        if abs(w) < 1e-6:
            continue
        idx, d = load_target(data_dir, name)
        np.add.at(D, idx, d * w)
    return D


def _components(parts, value):
    out = []
    for p in parts:
        lo, hi = p['lowest'], p['highest']
        if lo < value < hi:
            t = (value - lo) / (hi - lo)
            if p['low']:
                out.append((p['low'], round(1 - t, 4)))
            if p['high']:
                out.append((p['high'], round(t, 4)))
    return out


def macro_stack(data_dir, gender=1.0, age=0.5, muscle=0.5, weight=0.5, proportions=0.5, height=0.5,
                race=None, cutoff=0.01):
    """MakeHuman's macro sliders turned into a list of (target, weight), as MPFB2 does it."""
    cfg = json.load(open(os.path.join(data_dir, 'targets', 'macrodetails', 'macro.json')))['macrotargets']
    race = race or {'african': 1 / 3, 'asian': 1 / 3, 'caucasian': 1 / 3}
    c = {k: _components(cfg[k]['parts'], v) for k, v in
         dict(gender=gender, age=age, muscle=muscle, weight=weight, proportions=proportions, height=height).items()}
    out = []
    for r, rw in race.items():
        if rw <= 1e-4:
            continue
        for a, aw in c['age']:
            for g, gw in c['gender']:
                w = rw * gw * aw
                if w > cutoff:
                    out.append((f'macrodetails/{r}-{g}-{a}', w))
    for g, gw in c['gender']:
        for a, aw in c['age']:
            for m, mw in c['muscle']:
                for wt, ww in c['weight']:
                    w = gw * aw * mw * ww
                    if w > cutoff:
                        out.append((f'macrodetails/universal-{g}-{a}-{m}-{wt}', w))
                    for h, hw in c['height']:
                        if w * hw > cutoff:
                            out.append((f'macrodetails/height/{g}-{a}-{m}-{wt}-{h}', w * hw))
                    for p, pw in c['proportions']:
                        if w * pw > cutoff and a != 'baby':
                            out.append((f'macrodetails/proportions/{g}-{a}-{m}-{wt}-{p}', w * pw))
    return out


# ---------------------------------------------------------------------------------------------
# rig and weights

def load_rig(data_dir, name='mixamo'):
    return json.load(open(os.path.join(data_dir, 'rigs', 'standard', f'rig.{name}.json')))


def load_weights(data_dir, name='mixamo'):
    return json.load(open(os.path.join(data_dir, 'rigs', 'standard', f'weights.{name}.json')))['weights']


def bone_end(info, V, cubes, unit=0.1):
    """Position (MakeHuman axes, in the units of V: unit=0.1 for decimetres, 1.0 for metres) of a bone
    head or tail from its placement strategy."""
    s = info['strategy']
    if s == 'CUBE':
        p = cubes[info['cube_name']].copy()
    elif s == 'VERTEX':
        p = V[info['vertex_index']].copy()
    elif s == 'MEAN':
        p = V[info['vertex_indices']].mean(axis=0)
    elif s == 'XYZ':
        vi = info['vertex_indices']
        p = np.array([V[vi[0]][0], V[vi[1]][1], V[vi[2]][2]])
    else:
        raise ValueError(s)
    if 'offset' in info:  # stored in Blender axes (metres); convert back
        ox, oy, oz = info['offset']
        p = p + np.array([ox, oz, -oy]) / unit
    return p


# ---------------------------------------------------------------------------------------------
# proxies (.mhclo): geometry fitted to the body by three reference vertices each

class Proxy:
    def __init__(self, mhclo_path):
        self.refs, self.w, self.off = [], [], []
        self.scale = {}
        self.obj = None
        in_verts = False
        folder = os.path.dirname(mhclo_path)
        with open(mhclo_path) as fh:
            for line in fh:
                p = line.split()
                if not p or p[0].startswith('#'):
                    continue
                if p[0] in ('x_scale', 'y_scale', 'z_scale'):
                    self.scale[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
                elif p[0] == 'obj_file':
                    self.obj = os.path.join(folder, p[1])
                elif p[0] == 'verts':
                    in_verts = True
                elif in_verts and p[0].lstrip('-').isdigit():
                    if len(p) == 1:
                        self.refs.append((int(p[0]),) * 3); self.w.append((1, 0, 0)); self.off.append((0, 0, 0))
                    else:
                        self.refs.append(tuple(int(x) for x in p[0:3]))
                        self.w.append(tuple(float(x) for x in p[3:6]))
                        self.off.append(tuple(float(x) for x in p[6:9]))
                elif in_verts:
                    in_verts = False
        self.refs = np.array(self.refs); self.w = np.array(self.w); self.off = np.array(self.off)

    def fit(self, V):
        s = []
        for ax, k in (('x', 0), ('y', 1), ('z', 2)):
            a, b, ref = self.scale[ax]
            s.append(abs(V[a][k] - V[b][k]) / ref)
        return (V[self.refs] * self.w[..., None]).sum(axis=1) + self.off * np.array(s)
