"""
Clothing and boots, generated from MakeHuman's 'tights' helper: a body suit that already sits about
6 mm above the skin and follows every shape target. Each garment is cut out of it with planes
(clean hems), subdivided, refitted at its own distance from the body, relaxed so it drapes over
hollows instead of clinging, and given a folded hem so the cloth has visible thickness.
"""
import math

import numpy as np

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import gen


# ---------------------------------------------------------------------------------------------
# bmesh helpers (MakeHuman axes, metres)

def bm_from(V, faces):
    bm = bmesh.new()
    vs = [bm.verts.new(Vector(v)) for v in V]
    for f in faces:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bm.verts.ensure_lookup_table()
    return bm


def bm_to(bm):
    bm.verts.index_update()
    V = np.array([v.co[:] for v in bm.verts])
    faces = [[v.index for v in f.verts] for f in bm.faces]
    return V, faces


def cut(bm, co, no, inside=None):
    """Cut along the plane (co, no) and delete faces on its positive side (where no points).
    inside(centroid) limits the deletion to one region (planes are infinite)."""
    co = Vector(co); no = Vector(no).normalized()
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=1e-5)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        if (c - co).dot(no) > 0 and (inside is None or inside(np.array(c[:]))):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.verts.ensure_lookup_table()


def keep_largest(bm):
    """Drop islands smaller than the largest (bits left over by the cuts)."""
    seen, islands = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        stack, isl = [f], []
        seen.add(f)
        while stack:
            g = stack.pop(); isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen:
                        seen.add(h); stack.append(h)
        islands.append(isl)
    islands.sort(key=len, reverse=True)
    return islands


def drop_small_islands(bm, keep=1):
    isl = keep_largest(bm)
    kill = [f for i in isl[keep:] for f in i]
    if kill:
        bmesh.ops.delete(bm, geom=kill, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.verts.ensure_lookup_table()


def subdivide(V, faces, levels=1):
    """Catmull-Clark through a throwaway object and the Subdivision Surface modifier."""
    me = bpy.data.meshes.new('tmp_subd')
    me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in faces])
    ob = bpy.data.objects.new('tmp_subd', me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new('s', 'SUBSURF'); mod.levels = levels; mod.render_levels = levels
    mod.boundary_smooth = 'PRESERVE_CORNERS'
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    m2 = ev.to_mesh()
    V2 = np.array([v.co[:] for v in m2.vertices])
    F2 = [list(p.vertices) for p in m2.polygons]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return V2, F2


def adjacency(n, faces):
    nb = [set() for _ in range(n)]
    edges = {}
    for f in faces:
        k = len(f)
        for i in range(k):
            a, b = f[i], f[(i + 1) % k]
            nb[a].add(b); nb[b].add(a)
            key = (min(a, b), max(a, b))
            edges[key] = edges.get(key, 0) + 1
    boundary = np.zeros(n, dtype=bool)
    bnb = [set() for _ in range(n)]
    for (a, b), c in edges.items():
        if c == 1:
            boundary[a] = boundary[b] = True
            bnb[a].add(b); bnb[b].add(a)
    return [list(s) for s in nb], boundary, [list(s) for s in bnb]


def boundary_loops(n, faces):
    """Ordered boundary loops (lists of vertex indices), following face winding."""
    nxt = {}
    edges = {}
    for f in faces:
        k = len(f)
        for i in range(k):
            a, b = f[i], f[(i + 1) % k]
            edges[(min(a, b), max(a, b))] = edges.get((min(a, b), max(a, b)), 0) + 1
    for f in faces:
        k = len(f)
        for i in range(k):
            a, b = f[i], f[(i + 1) % k]
            if edges[(min(a, b), max(a, b))] == 1:
                nxt[a] = b
    loops, seen = [], set()
    for s in list(nxt):
        if s in seen:
            continue
        loop, v = [], s
        while v not in seen and v in nxt:
            seen.add(v); loop.append(v); v = nxt[v]
        if len(loop) > 2:
            loops.append(loop)
    return loops


# ---------------------------------------------------------------------------------------------
# fitting a garment to the body

class BodySurface:
    def __init__(self, V, T):
        self.V, self.T = V, T
        self.N = gen.vertex_normals(V, T)
        self.bvh = BVHTree.FromPolygons([Vector(v) for v in V], T.tolist(), all_triangles=True)

    def nearest(self, P):
        Q = np.zeros_like(P); Nn = np.zeros_like(P); idx = np.zeros(len(P), dtype=np.int64)
        for i, p in enumerate(P):
            loc, nor, k, dist = self.bvh.find_nearest(Vector(p))
            Q[i] = loc; idx[i] = k
            a, b, c = self.V[self.T[k]]
            w = gen._bary(np.array(loc), a, b, c)
            n = (self.N[self.T[k]] * w[:, None]).sum(0)
            Nn[i] = n / max(np.linalg.norm(n), 1e-12)
        return Q, Nn, idx


def fit(surf, V, faces, offset, iters=12, relax=0.5, min_frac=0.85, lock=None):
    """Place each vertex at offset(p) (metres) above the body, then relax so the cloth bridges
    hollows (Laplacian smoothing that may only push outwards). lock: vertices to leave alone."""
    n = len(V)
    nb, boundary, bnb = adjacency(n, faces)
    Q, Nn, _ = surf.nearest(V)
    off = offset(V)
    P = Q + Nn * off[:, None]
    if lock is not None:
        P[lock] = V[lock]
    for it in range(iters):
        L = np.zeros_like(P)
        for i in range(n):
            ns = bnb[i] if boundary[i] else nb[i]
            if ns:
                L[i] = P[ns].mean(0) - P[i]
        P2 = P + relax * L
        Q2, N2, _ = surf.nearest(P2)
        d = ((P2 - Q2) * N2).sum(1)
        want = offset(P2) * min_frac
        low = d < want
        P2[low] += N2[low] * (want[low] - d[low])[:, None]
        if lock is not None:
            P2[lock] = P[lock]
        P = P2
    return P


def hem(V, faces, loops, depth=0.004, inward=None, normals=None):
    """Fold every open edge loop under by `depth` (towards the body) so the cloth shows thickness."""
    V = list(map(np.asarray, V)); faces = [list(f) for f in faces]
    N = normals
    new_faces = []
    rim = []
    for loop in loops:
        k = len(loop)
        base = len(V)
        for i, vi in enumerate(loop):
            V.append(np.asarray(V[vi]) - N[vi] * depth)
        for i in range(k):
            a, b = loop[i], loop[(i + 1) % k]
            new_faces.append([b, a, base + i, base + (i + 1) % k])
        rim.extend(range(base, base + k))
    return np.array(V), faces + new_faces, rim


def garment_normals(V, faces):
    T, _ = gen.tris_of(faces)
    return gen.vertex_normals(V, T)


# ---------------------------------------------------------------------------------------------
# uv layouts matching the game's kit canvases (see makeKitTextures in src/player/Humanoid.ts)
# shirt/shorts: u 0 = front centre, 0.25 = player's left, 0.5 = back, 0.75 = right; v 0 = hem.

def cyl_u(P, cx=0.0, cz=0.0):
    return (np.arctan2(P[:, 0] - cx, P[:, 2] - cz) / (2 * math.pi)) % 1.0


def face_uvs(faces, U, Vv, wrap=True):
    """Per-corner uvs from per-vertex u, v; faces that straddle the u seam get u unwrapped."""
    out = []
    for f in faces:
        us = [U[i] for i in f]
        if wrap and max(us) - min(us) > 0.5:
            us = [u + 1 if u < 0.5 else u for u in us]
        out.append([(us[k], Vv[f[k]]) for k in range(len(f))])
    return out


def axis_uv(P, a, b, front):
    """u around the axis a->b (0 at the `front` direction), v along it (0 at a, 1 at b)."""
    ax = b - a
    L = np.linalg.norm(ax); ax = ax / L
    f = front - ax * (front @ ax); f /= np.linalg.norm(f)
    s = np.cross(ax, f)
    d = P - a
    t = d @ ax / L
    x, y = d @ f, d @ s
    u = (np.arctan2(y, x) / (2 * math.pi)) % 1.0
    return u, t
