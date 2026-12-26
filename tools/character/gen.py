"""
Geometry, rig, weights, morphs and export for build_footballer.py (Blender as a Python module).

Positions are kept in numpy in MakeHuman axes (metres, +Y up, +Z front) and converted to Blender
axes (+Z up, -Y front) only when Blender objects are made. glTF export converts back, so the .glb
is +Y up and faces +Z, like the game's own characters.
"""
import math
import os

import numpy as np

import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

import mh
import tex

D2 = np.float64


def to_bl(p):
    p = np.asarray(p, dtype=D2)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1)


def from_bl(p):
    p = np.asarray(p, dtype=D2)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], axis=-1)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def tris_of(faces):
    """Fan-triangulate polygon index lists into an (n, 3) array, plus the source face of each."""
    out, src = [], []
    for i, f in enumerate(faces):
        for k in range(1, len(f) - 1):
            out.append((f[0], f[k], f[k + 1])); src.append(i)
    return np.array(out, dtype=np.int64), np.array(src, dtype=np.int64)


def vertex_normals(V, T):
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    L = np.linalg.norm(N, axis=1, keepdims=True)
    return N / np.maximum(L, 1e-12)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------------------------------------
# a point set bound to a surface (the body): used to carry skin weights and morphs over to the
# clothing, hair, beard and eyes, the way MakeHuman fits its proxies to the body.

class Binding:
    def __init__(self, P, SV, ST, max_dist=1.0):
        self.ST = ST
        bvh = BVHTree.FromPolygons([Vector(v) for v in SV], ST.tolist(), all_triangles=True)
        m = len(P)
        self.tri = np.zeros(m, dtype=np.int64)
        self.bary = np.zeros((m, 3))
        for i, p in enumerate(P):
            loc, nor, idx, dist = bvh.find_nearest(Vector(p), max_dist)
            if idx is None:
                raise RuntimeError('binding: no surface near %s' % (p,))
            self.tri[i] = idx
            a, b, c = SV[ST[idx]]
            self.bary[i] = _bary(np.array(loc), a, b, c)
        self.local = self._to_local(P, SV)

    def _frames(self, SV):
        N = vertex_normals(SV, self.ST)
        t = self.ST[self.tri]
        n = (N[t] * self.bary[..., None]).sum(1)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        e = SV[t[:, 1]] - SV[t[:, 0]]
        e -= n * (e * n).sum(1, keepdims=True)
        e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-12)
        b = np.cross(n, e)
        o = (SV[t] * self.bary[..., None]).sum(1)
        return o, e, b, n

    def _to_local(self, P, SV):
        o, e, b, n = self._frames(SV)
        d = P - o
        return np.stack([(d * e).sum(1), (d * b).sum(1), (d * n).sum(1)], axis=1)

    def evaluate(self, SV):
        o, e, b, n = self._frames(SV)
        L = self.local
        return o + e * L[:, :1] + b * L[:, 1:2] + n * L[:, 2:3]

    def weights(self, W):
        """W: (nsurf, nbones) dense weights -> (m, nbones) blended and trimmed to 4 influences."""
        t = self.ST[self.tri]
        out = (W[t] * self.bary[..., None]).sum(1)
        return trim4(out)


def trim4(W):
    W = W.copy()
    if W.shape[1] > 4:
        part = np.argpartition(-W, 4, axis=1)[:, 4:]
        np.put_along_axis(W, part, 0, axis=1)
    s = W.sum(1, keepdims=True)
    return W / np.maximum(s, 1e-12)


def _bary(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11 = v0 @ v0, v0 @ v1, v1 @ v1
    d20, d21 = v2 @ v0, v2 @ v1
    den = d00 * d11 - d01 * d01
    if abs(den) < 1e-18:
        return np.array([1.0, 0, 0])
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    return np.array([1 - v - w, v, w])


# ---------------------------------------------------------------------------------------------

class Part:
    """One exported mesh: numpy geometry plus per-loop uvs, a material per face, weights, morphs."""

    def __init__(self, name, V, faces, uvs=None, mats=None, W=None):
        self.name = name
        self.V = np.asarray(V, dtype=D2)
        self.faces = [list(f) for f in faces]
        self.uvs = uvs            # list (per face) of lists of (u, v), or None
        self.mats = mats or [0] * len(self.faces)
        self.W = W                # (n, nbones) dense weights
        self.morphs = {}          # name -> (n, 3) absolute positions
        self.binding = None
        self.material_names = []
        self.attrs = {}           # name -> per-vertex float array (exported as vertex colour)
        self.kind = None
        self.recalc = False


class Model:
    def __init__(self, base, V, args):
        self.base = base
        self.V = V                  # all base-mesh vertices, metres, shaped hero
        self.args = args
        self.parts = []
        body_faces = [base.faces[i] for i in base.group_faces['body']]
        self.body_tris, self.body_tri_src = tris_of(body_faces)
        self.N = vertex_normals(V, self.body_tris)
        self.cubes = base.cube_centres(V)

    # -----------------------------------------------------------------------------------------
    def build_rig(self):
        rig = mh.load_rig(self.args.mh)
        self.bone_names = list(rig['bones'].keys())
        arm_data = bpy.data.armatures.new('Footballer_Rig')
        arm = bpy.data.objects.new('Footballer', arm_data)
        bpy.context.scene.collection.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        arm.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        ebs = {}
        self.joint = {}
        for name, bi in rig['bones'].items():
            eb = arm_data.edit_bones.new(name)
            h = mh.bone_end(bi['head'], self.V, self.cubes, unit=1.0)
            t = mh.bone_end(bi['tail'], self.V, self.cubes, unit=1.0)
            eb.head = Vector(to_bl(h)); eb.tail = Vector(to_bl(t))
            eb.roll = bi.get('roll', 0.0)
            ebs[name] = eb
            self.joint[name] = (h, t)
        for name, bi in rig['bones'].items():
            if bi.get('parent'):
                ebs[name].parent = ebs[bi['parent']]
        bpy.ops.object.mode_set(mode='OBJECT')
        self.arm = arm
        self.bone_index = {n: i for i, n in enumerate(self.bone_names)}
        # dense weights for every base-mesh vertex
        wj = mh.load_weights(self.args.mh)
        W = np.zeros((len(self.V), len(self.bone_names)))
        for bone, lst in wj.items():
            if bone not in self.bone_index:
                continue
            a = np.array(lst)
            W[a[:, 0].astype(int), self.bone_index[bone]] = a[:, 1]
        self.Wall = trim4(W)

    # -----------------------------------------------------------------------------------------
    def subset(self, name, groups, mat_of_group=None, drop_faces=None):
        """A Part made from base-mesh groups (keeps uvs and weights)."""
        b = self.base
        fidx = [i for g in groups for i in b.group_faces[g]]
        if drop_faces is not None:
            fidx = [i for i in fidx if not drop_faces(i)]
        used = np.unique(np.concatenate([b.faces[i] for i in fidx]))
        remap = -np.ones(len(self.V), dtype=np.int64)
        remap[used] = np.arange(len(used))
        faces = [remap[b.faces[i]].tolist() for i in fidx]
        uvs = [[tuple(b.UV[k]) for k in b.face_uvs[i]] for i in fidx]
        mats = [(mat_of_group or {}).get(b.face_groups[i], 0) for i in fidx]
        p = Part(name, self.V[used], faces, uvs, mats, self.Wall[used])
        p.src = used
        return p

    def landmarks(self):
        """Key heights and joints (MakeHuman axes, metres) used to place hems and cuts."""
        b, V = self.base, self.V
        J = lambda n: self.joint['mixamorig:' + n][0]
        L = {}
        for s, S in ((1, 'Left'), (-1, 'Right')):
            L[s] = dict(sh=J(S + 'Arm'), el=J(S + 'ForeArm'), wr=J(S + 'Hand'), hip=J(S + 'UpLeg'),
                        knee=J(S + 'Leg'), ankle=J(S + 'Foot'), toe=J(S + 'ToeBase'))
        bv = V[b.group_verts['body']]
        mid = bv[(abs(bv[:, 0]) < 0.012) & (bv[:, 1] > 0.5) & (bv[:, 1] < 1.1)]
        L['crotch'] = mid[:, 1].min()
        L['neck'] = J('Neck'); L['head'] = J('Head'); L['hips'] = J('Hips'); L['chest'] = J('Spine2')
        # front and back of the neck base, for the collar
        ny = L['neck'][1]
        ring = bv[(abs(bv[:, 1] - (ny - 0.045)) < 0.006) & (abs(bv[:, 0]) < 0.02)]
        L['neck_front_z'] = ring[:, 2].max()
        ring = bv[(abs(bv[:, 1] - (ny + 0.005)) < 0.006) & (abs(bv[:, 0]) < 0.02)]
        L['neck_back_z'] = ring[:, 2].min()
        L['hem_y'] = L['crotch'] + 0.115
        L['waist_y'] = L['hips'][1] + 0.05
        L['shorts_hem_y'] = L[1]['knee'][1] + 0.135
        L['sock_low_y'] = self.ground + 0.175
        L['sock_high_y'] = L[1]['knee'][1] - 0.085
        L['boot_heel_y'], L['boot_front_y'] = 0.098, 0.072
        self.L = L
        return L

    def collar_plane(self):
        L = self.L
        F = np.array([0, L['neck'][1] - 0.058, L['neck_front_z']])
        B = np.array([0, L['neck'][1] + 0.004, L['neck_back_z']])
        n = np.cross(np.array([1.0, 0, 0]), B - F); n /= np.linalg.norm(n)
        if n[1] < 0:
            n = -n
        return F, n

    def raglan_plane(self, s):
        """Plane splitting sleeve from body: through the neckline and the armpit, containing the
        front-back axis. Normal points towards the arm."""
        L = self.L
        top = np.array([s * 0.062, L['neck'][1] - 0.012, 0.0])
        pit = np.array([s * 0.165, L[s]['sh'][1] - 0.095, 0.0])
        n = np.cross(pit - top, np.array([0, 0, 1.0])); n /= np.linalg.norm(n)
        if n[0] * s < 0:
            n = -n
        return top, n

    def build_body(self):
        self.landmarks()
        b, V, L = self.base, self.V, self.L
        cF, cN = self.collar_plane()
        rag = {s: self.raglan_plane(s) for s in (1, -1)}

        def covered(i):
            # faces of the body that are always under the shirt or inside a boot: not exported
            if b.face_groups[i] != 'body':
                return False
            P = V[b.faces[i]]
            if (P[:, 1] < self.ground + 0.045).all():
                return True
            if not ((P[:, 1] > L['hem_y'] + 0.035).all() and (((P - cF) @ cN) < -0.016).all()):
                return False
            for s in (1, -1):
                o, n = rag[s]
                if (((P - o) @ n) > -0.01).any():
                    return False
            return True

        mats = {'body': 0, 'helper-upper-teeth': 1, 'helper-lower-teeth': 1, 'helper-tongue': 2}
        body = self.subset('Body', ['body', 'helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue'], mats, drop_faces=covered)
        body.material_names = ['Skin', 'Teeth', 'Tongue']
        self.body = body
        if getattr(self.args, 'debug_regions', False):
            import face
            hd = face.Head(self)
            P = self.V[body.src]
            body.attrs['dbg'] = np.stack([0.15 + 0.85 * hd.scalp(P), 0.15 + 0.85 * hd.beard(P, body.src), 0.15 + 0.85 * hd.brows(P)], 1)
        self.parts.append(body)
        lashes = self.subset('Eyelashes', ['helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2'])
        lashes.material_names = ['Eyelashes']
        self.lashes = lashes
        self.parts.append(lashes)

    # -----------------------------------------------------------------------------------------
    def build_eyes(self):
        ed = self.args.eyes
        prox = mh.Proxy(os.path.join(ed, 'high-poly.mhclo'))
        V, UV, faces, fuv, _ = mh.load_obj(os.path.join(ed, 'high-poly.obj'))
        P = prox.fit(self.V)
        # the model has two layers per eye: the eyeball and a cornea shell (uvs in the corner of the
        # texture). Only the eyeball is kept; its glossy material gives the highlight.
        keep = [i for i, f in enumerate(fuv) if not (UV[f, 0].mean() > 0.85 and UV[f, 1].mean() < 0.15)]
        faces = [faces[i] for i in keep]; fuv = [fuv[i] for i in keep]
        used = np.unique(np.concatenate(faces))
        remap = -np.ones(len(P), dtype=np.int64); remap[used] = np.arange(len(used))
        P = P[used]
        faces = [remap[np.asarray(f)].tolist() for f in faces]
        uvs = [[tuple(UV[k]) for k in f] for f in fuv]
        eyes = Part('Eyes', P, faces, uvs)
        eyes.material_names = ['Eye']
        import skin
        tex.register_image('Eye_albedo', skin.tone_eye(os.path.join(ed, 'brown_eye.png'), os.path.join(self.args.out, 'eye_brown.jpg')))
        # rigid on the head
        W = np.zeros((len(P), len(self.bone_names)))
        W[:, self.bone_index['mixamorig:Head']] = 1
        eyes.W = W
        eyes.proxy = prox
        eyes.keep_verts = used
        self.eyes = eyes
        self.parts.append(eyes)

    def build_clothes(self):
        import clothes
        clothes.build(self)
        self.mark_leg_skin()

    def mark_leg_skin(self):
        """Body faces that are always under the leggings get their own material slot, 'SkinLegs'
        (same texture as 'Skin'). It loads as a separate mesh in the game, which hides it while
        leggings are worn: no skin can poke through the tights and nothing is drawn twice."""
        import garments as G
        from mathutils.kdtree import KDTree
        leg = next((p for p in self.parts if p.name == 'Leggings'), None)
        if leg is None:
            return
        body = self.body
        T, _ = tris_of(leg.faces)
        surf = G.BodySurface(leg.V, np.asarray(T))
        Q, N, _ = surf.nearest(body.V)
        d = np.linalg.norm(Q - body.V, axis=1)
        rim = np.unique(np.concatenate([np.asarray(l) for l in G.boundary_loops(len(leg.V), leg.faces)]))
        kd = KDTree(len(rim))
        for i, k in enumerate(rim):
            kd.insert(Vector(leg.V[k]), i)
        kd.balance()
        far = np.array([kd.find(Vector(q))[2] for q in Q]) > 0.025   # well away from the hems
        ok = (d < 0.012) & far      # (where the body pokes through the tights too)
        n = 0
        for fi, f in enumerate(body.faces):
            if body.mats[fi] == 0 and ok[f].all():
                body.mats[fi] = 3; n += 1
        body.material_names = body.material_names + ['SkinLegs']
        getattr(self, 'log', print)(f'leg skin under the leggings: {n} faces')

    def build_hair(self):
        import hair
        head = hair.build(self)
        hair.facial_hair(self, head)

    def build_morphs(self, stack, macro, variation, expressions):
        """Shape keys for face variation and expressions. Each is a MakeHuman target mix applied to
        the base mesh; the body, eyes and lashes take it directly, layers bound to the body (stubble,
        beard, brows, the scalp, clothes) follow through their binding. Parts that move less than
        half a millimetre do not get the key (keeps the file small)."""
        n = len(self.V)
        base_eval = {}
        for p in self.parts:
            if p.binding is not None and p.name not in ('Body', 'Eyes', 'Eyelashes'):
                base_eval[p.name] = p.binding.evaluate(self.V)
        jobs = [(k, v) for k, v in variation.items()]
        for k, units in expressions.items():
            jobs.append((k, [('expression/units/caucasian/' + u, 1.0) for u in units]))
        self.morph_names = []
        for name, mix in jobs:
            dV = mh.target_delta(self.args.mh, mix, n) * 0.1
            Vm = self.V + dV
            moved = np.linalg.norm(dV, axis=1)
            if moved.max() < 1e-4:
                continue
            self.morph_names.append(name)
            for p in self.parts:
                if p.name == 'Body' or p.name == 'Eyelashes':
                    P = Vm[p.src]
                elif p.name == 'Eyes':
                    P = p.proxy.fit(Vm)[p.keep_verts]
                elif p.name in base_eval:
                    P = p.V + (p.binding.evaluate(Vm) - base_eval[p.name])
                else:
                    continue
                lim = 0.002 if p.name.startswith('Hair') else 0.0005
                if np.abs(P - p.V).max() < lim or getattr(p, 'lod', 0):
                    continue
                if p.name.startswith('Hair') and name in ('mouthOpen', 'smile', 'blink'):
                    continue
                p.morphs[name] = P

    def finish(self):
        import skin
        import kit
        tex.register_image('Shirt_albedo', kit.shirt(self.args.out))
        tex.register_image('Shorts_albedo', kit.shorts(self.args.out))
        tex.register_image('Boot_albedo', kit.boots(self.args.out))
        log = getattr(self, 'log', print)
        uv = skin.lash_uvs(self, self.lashes)
        self.lashes.uvs = [[tuple(uv[k]) for k in f] for f in self.lashes.faces]
        tex.register_image('Eyelashes_albedo', skin.bake_lashes(self))
        size = 1024 if getattr(self.args, 'preview', False) else 2048
        occ = [p for p in self.parts if p.name in ('Eyes', 'TopShort')]
        tex.register_image('Skin_albedo', skin.bake_skin(self, size, occ))
        tex.alias_image('SkinLegs_albedo', 'Skin_albedo')

    # -----------------------------------------------------------------------------------------
    def make_object(self, part):
        me = bpy.data.meshes.new(part.name)
        Vb = to_bl(part.V)
        me.from_pydata([tuple(v) for v in Vb], [], [tuple(f) for f in part.faces])
        me.update()
        if part.uvs is not None:
            uvl = me.uv_layers.new(name='UVMap')
            flat = [uv for f in part.uvs for uv in f]
            uvl.data.foreach_set('uv', np.array(flat, dtype=np.float32).ravel())
        me.polygons.foreach_set('material_index', np.array(part.mats, dtype=np.int32))
        if part.recalc:
            bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(me); bm.free()
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new(part.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for mn in part.material_names:
            me.materials.append(self.material(mn))
        # weights
        if part.W is not None:
            for bi, bn in enumerate(self.bone_names):
                col = part.W[:, bi]
                nz = np.nonzero(col > 1e-4)[0]
                if not len(nz):
                    continue
                vg = ob.vertex_groups.new(name=bn)
                for vi in nz:
                    vg.add([int(vi)], float(col[vi]), 'REPLACE')
            mod = ob.modifiers.new('Armature', 'ARMATURE')
            mod.object = self.arm
        ob.parent = self.arm
        # morphs as shape keys
        if part.morphs:
            ob.shape_key_add(name='Basis', from_mix=False)
            for mname, Pm in part.morphs.items():
                sk = ob.shape_key_add(name=mname, from_mix=False)
                sk.data.foreach_set('co', to_bl(Pm).astype(np.float32).ravel())
                sk.value = 0.0
        for an, vals in part.attrs.items():
            ca = me.color_attributes.new(an, 'FLOAT_COLOR', 'POINT')
            c = np.ones((len(part.V), 4), dtype=np.float32)
            vals = np.asarray(vals)
            if vals.ndim == 1:
                c[:, 0] = vals
            else:
                c[:, :vals.shape[1]] = vals
            ca.data.foreach_set('color', c.ravel())
            me.color_attributes.active_color = ca
        return ob

    _mats = {}

    def material(self, name):
        if name in self._mats:
            return self._mats[name]
        m = bpy.data.materials.new(name)
        tex.setup_material(m, name, self)
        self._mats[name] = m
        return m

    LOD1 = {'Body': 0.2, 'Top': 0.22, 'TopShort': 0.22, 'Shorts': 0.35, 'Leggings': 0.45, 'SocksLow': 0.4, 'SocksHigh': 0.35,
            'Boots': 0.4, 'Beard': 0.3, 'Gloves': 0.25, 'HairCap': 0.5, 'Eyes': 0.5}

    def make_lod(self, ob, ratio):
        """A decimated copy of a mesh (no shape keys) skinned to the same armature: '<name>_LOD1'."""
        me = ob.data.copy()
        if me.shape_keys:
            tmp = bpy.data.objects.new('tmp', me)
            bpy.context.scene.collection.objects.link(tmp)
            tmp.shape_key_clear()
        else:
            tmp = bpy.data.objects.new('tmp', me)
            bpy.context.scene.collection.objects.link(tmp)
        for vg in ob.vertex_groups:
            tmp.vertex_groups.new(name=vg.name)
        mod = tmp.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        ev = tmp.evaluated_get(dg)
        me2 = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        me2.name = ob.name + '_LOD1'
        bpy.data.objects.remove(tmp)
        lod = bpy.data.objects.new(ob.name + '_LOD1', me2)
        bpy.context.scene.collection.objects.link(lod)
        for vg in ob.vertex_groups:
            if vg.name not in lod.vertex_groups:
                lod.vertex_groups.new(name=vg.name)
        m = lod.modifiers.new('Armature', 'ARMATURE'); m.object = self.arm
        lod.parent = self.arm
        return lod

    def export(self, path):
        for p in self.parts:
            ob = self.make_object(p)
            if p.name in self.LOD1:
                self.make_lod(ob, self.LOD1[p.name])
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', export_yup=True, export_apply=False,
            export_skins=True, export_influence_nb=4, export_morph=True, export_morph_normal=False,
            export_try_sparse_sk=True, export_animations=False, export_texcoords=True, export_normals=True,
            export_materials='EXPORT', export_image_format='AUTO', export_extras=True, export_def_bones=False,
            export_leaf_bone=False, export_vertex_color='ACTIVE',
            export_attributes=False)

    # what the reference sheet shows: the long-sleeve top, swept hair, beard, leggings and low socks
    HERO = ('Body', 'Eyes', 'Eyelashes', 'Brows', 'HairCap', 'Hair', 'Stubble', 'Beard', 'Top', 'Shorts', 'Leggings',
            'SocksLow', 'Boots')

    def export_fbx(self, path):
        """The hero outfit only (no level-of-detail copies or squad variants), for Mixamo or a DCC."""
        # The FBX exporter only finds a texture wired straight into the shader, so take out the colour multiply
        # the glTF export reads (texture x colour). Run after export(): the .glb is already written.
        for mat in bpy.data.materials:
            nt = mat.node_tree if mat.use_nodes else None
            bsdf = nt and nt.nodes.get('Principled BSDF')
            if not bsdf:
                continue
            for node in list(nt.nodes):
                if node.type == 'MIX' and node.blend_type == 'MULTIPLY':
                    tex = [lk.from_node for lk in nt.links if lk.to_node == node and lk.from_node.type == 'TEX_IMAGE']
                    if tex:
                        nt.links.new(tex[0].outputs['Color'], bsdf.inputs['Base Color'])
        bpy.ops.object.select_all(action='DESELECT')
        for ob in bpy.data.objects:
            if ob.type == 'ARMATURE' or ob.name in self.HERO:
                ob.select_set(True)
        bpy.ops.export_scene.fbx(filepath=path, use_selection=True, add_leaf_bones=False, bake_anim=False,
                                 path_mode='COPY', embed_textures=True, armature_nodetype='NULL')
