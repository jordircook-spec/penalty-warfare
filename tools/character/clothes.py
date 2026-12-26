"""
The footballer's clothes: long-sleeve top (raglan sleeves), shorts, compression leggings, low and
high socks, boots with sole plate and studs, and goalkeeper gloves.
"""
import math

import numpy as np

import gen
import garments as G
from gen import Part, smoothstep


def tights(model):
    b, V = model.base, model.V
    tv = b.group_verts['helper-tights']
    remap = -np.ones(len(V), dtype=np.int64); remap[tv] = np.arange(len(tv))
    faces = [remap[b.faces[i]].tolist() for i in b.group_faces['helper-tights']]
    return V[tv].copy(), faces


def near_line(a, b, r):
    """Region test: within r of the segment a-b (extended a little past b)."""
    ab = b - a; L2 = ab @ ab

    def f(p):
        t = np.clip((p - a) @ ab / L2, -0.2, 1.6)
        return np.linalg.norm(p - (a + ab * t)) < r
    return f


def finish_part(model, name, V, faces, mats, uv_fn, material_names, fold=0.004, fold_loops=None,
                drop_bones=()):
    n0 = len(V)
    N = G.garment_normals(V, faces)
    loops = G.boundary_loops(len(V), faces) if fold_loops is None else fold_loops
    V2, F2, rim = G.hem(V, faces, loops, depth=fold, normals=N)
    mats2 = list(mats) + mats_of_rim(faces, mats, loops, n0)
    uvs = uv_fn(V2, F2)
    p = Part(name, V2, F2, uvs, mats2)
    p.material_names = material_names
    p.binding = gen.Binding(V2, model.V, model.body_tris)
    W = p.binding.weights(model.Wall[:, :])
    for src, dst in drop_bones:
        si, di = model.bone_index['mixamorig:' + src], model.bone_index['mixamorig:' + dst]
        W[:, di] += W[:, si]; W[:, si] = 0
    p.W = gen.trim4(W)
    model.parts.append(p)
    return p


def mats_of_rim(faces, mats, loops, n0):
    """Material of each rim face = material of the face that owns that boundary edge."""
    edge_mat = {}
    for f, m in zip(faces, mats):
        k = len(f)
        for i in range(k):
            edge_mat[(f[i], f[(i + 1) % k])] = m
    out = []
    for loop in loops:
        k = len(loop)
        for i in range(k):
            a, b = loop[i], loop[(i + 1) % k]
            out.append(edge_mat.get((a, b), edge_mat.get((b, a), 0)))
    return out


def build(model):
    L = model.L
    surf = G.BodySurface(model.V, model.body_tris)
    model.surf = surf
    build_top(model, surf, L)
    build_top(model, surf, L, short=True)
    build_shorts(model, surf, L)
    build_leggings(model, surf, L)
    build_socks(model, surf, L, 'SocksLow', L['sock_low_y'])
    build_socks(model, surf, L, 'SocksHigh', L['sock_high_y'])
    build_boots(model, surf, L)
    build_gloves(model, surf, L)


# ---------------------------------------------------------------------------------------------

def build_top(model, surf, L, short=False):
    """Long-sleeve training top ('Top', as on the reference sheet) or a short-sleeve match shirt
    ('TopShort', sleeves ending halfway down the upper arm)."""
    SHORT_T = 0.2        # where the short sleeve ends, as a fraction of shoulder -> wrist
    V, F = tights(model)
    bm = G.bm_from(V, F)
    G.cut(bm, (0, L['hem_y'], 0), (0, -1, 0))
    cF, cN = model.collar_plane()
    G.cut(bm, cF, cN, inside=lambda c: abs(c[0]) < 0.25 and c[1] > cF[1] - 0.08)
    for s in (1, -1):
        A = L[s]
        if short:
            d = A['el'] - A['sh']; d /= np.linalg.norm(d)
            at = A['sh'] + (A['wr'] - A['sh']) * SHORT_T
            G.cut(bm, at, d, inside=near_line(A['sh'], A['wr'], 0.16))
        else:
            d = A['wr'] - A['el']; d /= np.linalg.norm(d)
            G.cut(bm, A['wr'] - d * 0.012, d, inside=near_line(A['el'], A['wr'], 0.14))
    # the raglan seams split shirt from sleeves
    for s in (1, -1):
        o, n = model.raglan_plane(s)
        G.cut(bm, o, n, inside=lambda c: False)
    G.drop_small_islands(bm)
    V, F = G.bm_to(bm); bm.free()
    V, F = G.subdivide(V, F, 1)

    def sleeve_side(P):
        out = np.zeros(len(P), dtype=bool)
        for s in (1, -1):
            o, n = model.raglan_plane(s)
            out |= ((P - o) @ n) > 0
        return out

    hem_y = L['hem_y']

    def offset(P):
        y = P[:, 1]
        o = 0.0075 + 0.012 * smoothstep(1.12, hem_y, y)          # loosens towards the hem
        sl = sleeve_side(P)
        o = np.where(sl, 0.0065, o)
        for s in (1, -1):                                            # snug cuffs
            A = L[s]
            t = np.linalg.norm(P - A['wr'], axis=1)
            o = np.where(sl & (P[:, 0] * s > 0), o - 0.0025 * (1 - smoothstep(0.03, 0.09, t)), o)
        cF, cN = model.collar_plane()
        near_collar = 1 - smoothstep(0.0, 0.05, -((P - cF) @ cN))
        return o * (1 - 0.45 * near_collar)

    V = G.fit(surf, V, F, offset, iters=14, relax=0.5)
    sl_face = []
    for f in F:
        sl_face.append(1 if sleeve_side(V[f].mean(0, keepdims=True))[0] else 0)

    top_y = L['neck'][1] + 0.004
    sc = (top_y - hem_y) / 0.71

    def torso_v(y):
        y0 = hem_y
        return np.interp(y, [y0, y0 + 0.235 * sc, y0 + 0.435 * sc, y0 + 0.71 * sc], [0, 0.25, 0.58, 1.0])

    def uv_fn(V2, F2):
        U = G.cyl_u(V2, 0.0, L['chest'][2])
        Vv = torso_v(V2[:, 1])
        out = G.face_uvs(F2, U, Vv)
        # sleeves: their own canvas, u around the arm, v = 0 at the cuff
        for k, f in enumerate(F2):
            P = V2[f]
            if not sleeve_side(P.mean(0, keepdims=True))[0]:
                continue
            s = 1 if P[:, 0].mean() > 0 else -1
            A = L[s]
            u, t = G.axis_uv(P, A['sh'], A['wr'], np.array([0, 0, 1.0]))
            if u.max() - u.min() > 0.5:
                u = np.where(u < 0.5, u + 1, u)
            tc = SHORT_T if short else 1.0
            out[k] = [(u[i], float(np.clip(1 - t[i] / tc, 0, 1.2))) for i in range(len(f))]
        return out

    p = finish_part(model, 'TopShort' if short else 'Top', V, F, sl_face, uv_fn, ['Shirt', 'Sleeve'], fold=0.005,
                    drop_bones=[('LeftUpLeg', 'Hips'), ('RightUpLeg', 'Hips')])
    p.kind = 'top'


def build_shorts(model, surf, L):
    V, F = tights(model)
    bm = G.bm_from(V, F)
    G.cut(bm, (0, L['waist_y'], 0), (0, 1, 0))
    for s in (1, -1):
        A = L[s]
        d = A['knee'] - A['hip']; d /= np.linalg.norm(d)
        t = (L['shorts_hem_y'] - A['hip'][1]) / d[1]
        G.cut(bm, A['hip'] + d * t, d, inside=lambda c, s=s: c[0] * s > 0.0 and c[1] < L['waist_y'])
    G.drop_small_islands(bm)
    V, F = G.bm_to(bm); bm.free()
    V, F = G.subdivide(V, F, 1)
    wy, hy = L['waist_y'], L['shorts_hem_y']

    def offset(P):
        y = P[:, 1]
        o = 0.006 + 0.028 * smoothstep(wy - 0.06, hy, y) ** 1.2
        crotch = 1 - smoothstep(0.0, 0.07, np.abs(P[:, 0]))         # don't cling between the legs
        return o + 0.012 * crotch * smoothstep(wy - 0.02, L['crotch'] + 0.05, y)

    V = G.fit(surf, V, F, offset, iters=24, relax=0.55)

    def uv_fn(V2, F2):
        U = G.cyl_u(V2, 0.0, L['hips'][2])
        Vv = np.clip((V2[:, 1] - hy) / (wy - hy), 0, 1)
        return G.face_uvs(F2, U, Vv)

    p = finish_part(model, 'Shorts', V, F, [0] * len(F), uv_fn, ['Shorts'], fold=0.006)
    p.kind = 'shorts'


def build_leggings(model, surf, L):
    V, F = tights(model)
    bm = G.bm_from(V, F)
    G.cut(bm, (0, L['waist_y'] - 0.012, 0), (0, 1, 0))
    for s in (1, -1):
        A = L[s]
        d = A['ankle'] - A['knee']; d /= np.linalg.norm(d)
        G.cut(bm, A['ankle'] - d * 0.012, d, inside=lambda c, s=s: c[0] * s > 0.0 and c[1] < 0.35)
    G.drop_small_islands(bm)
    V, F = G.bm_to(bm); bm.free()
    V = G.fit(surf, V, F, lambda P: np.full(len(P), 0.0028), iters=4, relax=0.3)

    def uv_fn(V2, F2):
        U = G.cyl_u(V2, 0.0, 0.0)
        return G.face_uvs(F2, U, V2[:, 1])

    p = finish_part(model, 'Leggings', V, F, [0] * len(F), uv_fn, ['Leggings'], fold=0.003)
    p.kind = 'leggings'


def build_socks(model, surf, L, name, top_y):
    V, F = tights(model)
    bm = G.bm_from(V, F)
    G.cut(bm, (0, model.ground + 0.046, 0), (0, -1, 0))
    for s in (1, -1):
        A = L[s]
        d = A['knee'] - A['ankle']; d /= np.linalg.norm(d)
        t = (top_y - A['ankle'][1]) / d[1]
        G.cut(bm, A['ankle'] + d * t, d, inside=lambda c, s=s: c[0] * s > 0.0)
    G.drop_small_islands(bm, keep=2)
    V, F = G.bm_to(bm); bm.free()
    V, F = G.subdivide(V, F, 1)
    V = G.fit(surf, V, F, lambda P: np.full(len(P), 0.0048), iters=4, relax=0.3)

    def uv_fn(V2, F2):
        U = np.zeros(len(V2)); Vv = np.zeros(len(V2))
        for s in (1, -1):
            A = L[s]
            m = V2[:, 0] * s > 0
            u, t = G.axis_uv(V2[m], A['ankle'], A['knee'], np.array([0, 0, 1.0]))
            U[m] = u
            Vv[m] = (V2[m, 1] - A['ankle'][1]) / (top_y - A['ankle'][1])
        return G.face_uvs(F2, U, np.clip(Vv, 0, 1))

    p = finish_part(model, name, V, F, [0] * len(F), uv_fn, ['Socks'], fold=0.004)
    p.kind = 'socks'


def foot_frame(model, s):
    """Heel, toe and axis of one foot from the body mesh (the foot points a little outwards)."""
    b, V = model.base, model.V
    bv = V[b.group_verts['body']]
    A = model.L[s]['ankle']
    foot = bv[(bv[:, 0] * s > 0.02) & (bv[:, 1] < A[1] + 0.05) & (np.abs(bv[:, 0] - A[0]) < 0.09)]
    sole = foot[foot[:, 1] < model.ground + 0.03]
    c = sole[:, [0, 2]].mean(0)
    X = sole[:, [0, 2]] - c
    w, U = np.linalg.eigh(X.T @ X)
    ax = U[:, 1]
    if ax[1] < 0:
        ax = -ax
    axis = np.array([ax[0], 0.0, ax[1]])
    across = np.cross(np.array([0.0, 1.0, 0.0]), axis)       # towards the character's left (+x)
    origin = np.array([c[0], model.ground, c[1]])
    t = (foot - origin) @ axis
    return dict(origin=origin, axis=axis, across=across, foot=foot, t0=t.min(), t1=t.max(), ankle=A)


def boot_shell(model, s, n_len=30, n_ring=24):
    """A football boot as a loft of rounded sections from heel to toe: flat bottom, snug heel
    counter, low toe box with a little toe spring, and an opening for the ankle."""
    fr = foot_frame(model, s)
    o, ax, ac = fr['origin'], fr['axis'], fr['across']
    foot = fr['foot']
    ft = (foot - o) @ ax; fx = (foot - o) @ ac; fy = foot[:, 1] - model.ground
    t_heel, t_toe = fr['t0'] - 0.006, fr['t1'] + 0.014
    Lb = t_toe - t_heel
    sole_top = 0.0
    ts = t_heel + Lb * (1 - np.cos(np.linspace(0, math.pi, n_len))) / 2     # denser at both ends
    rows = []
    for t in ts:
        u = (t - t_heel) / Lb
        m = np.abs(ft - t) < 0.008
        if m.sum() < 3:
            m = np.abs(ft - t) < 0.02
        lo_y = fy[m] < 0.11
        xs = fx[m][lo_y] if lo_y.any() else fx[m]
        cx = 0.5 * (xs.max() + xs.min())
        hw = 0.5 * (xs.max() - xs.min()) + 0.0045
        top = (fy[m][fy[m] < 0.12].max() if (fy[m] < 0.12).any() else 0.05) + 0.006
        open_part = u < 0.45
        if open_part:
            top = 0.115
        top = max(top, 0.034 + 0.02 * smoothstep(0.95, 0.6, u))
        # rounded ends: narrower and lower at the very toe; vertical heel counter
        d_toe = (t_toe - t) / 0.06
        k_toe = math.sqrt(max(0.0, 1 - max(0.0, 1 - d_toe) ** 2)) if d_toe < 1 else 1.0
        d_heel = (t - t_heel) / 0.022
        k_heel = math.sqrt(max(0.0, 1 - max(0.0, 1 - d_heel) ** 2)) if d_heel < 1 else 1.0
        hw *= max(k_toe * k_heel, 0.04)
        top = sole_top + (top - sole_top) * max(0.25 + 0.75 * k_toe, 0.2)
        spring = 0.009 * smoothstep(0.8, 1.0, u) ** 2
        rows.append((t, cx, hw, top, spring))
    # smooth the width and height along the length
    arr = np.array(rows)
    for col in (1, 2, 3):
        v = arr[:, col].copy()
        for _ in range(3):
            v[1:-1] = 0.25 * v[:-2] + 0.5 * v[1:-1] + 0.25 * v[2:]
        arr[:, col] = v
    Vb, Fb = [], []
    th = 2 * math.pi * np.arange(n_ring) / n_ring
    for i, (t, cx, hw, top, spring) in enumerate(arr):
        hh = (top - sole_top) / 2
        yc = sole_top + hh
        for a in th:
            c, sn = math.cos(a), math.sin(a)
            ex = 2.4 if sn >= 0 else 6.0                     # rounded upper, nearly flat bottom
            x = hw * math.copysign(abs(c) ** (2 / ex), c)
            y = yc + hh * math.copysign(abs(sn) ** (2 / ex), sn)
            y = max(y, sole_top) + spring
            P = o + ax * t + ac * (cx + x)
            Vb.append(np.array([P[0], model.ground + y, P[2]]))
    for i in range(n_len - 1):
        for j in range(n_ring):
            a, b2 = i * n_ring + j, i * n_ring + (j + 1) % n_ring
            Fb.append([a, a + n_ring, b2 + n_ring, b2])
    # end caps
    Fb.append([j for j in range(n_ring)][::-1])
    Fb.append([(n_len - 1) * n_ring + j for j in range(n_ring)])
    Vb = np.array(Vb)
    # the ankle opening: a plane from the top of the heel counter down to the front of the opening
    heel_top = o + ax * t_heel; heel_top = np.array([heel_top[0], model.ground + 0.094, heel_top[2]])
    front = o + ax * (t_heel + 0.47 * Lb); front = np.array([front[0], model.ground + 0.079, front[2]])
    n = np.cross(ac, front - heel_top); n /= np.linalg.norm(n)
    if n[1] < 0:
        n = -n
    return Vb, Fb, (heel_top, n), dict(fr=fr, t_heel=t_heel, Lb=Lb, rows=arr, sole_top=sole_top)


def build_boots(model, surf, L):
    Vall, Fall, info = [], [], {}
    for s in (1, -1):
        Vb, Fb, (pp, pn), inf = boot_shell(model, s)
        bm = G.bm_from(Vb, Fb)
        G.cut(bm, pp, pn)
        V2, F2 = G.bm_to(bm); bm.free()
        Fall += [[k + len(Vall) for k in f] for f in F2]
        Vall += list(V2)
        info[s] = inf
    V, F = np.array(Vall), Fall
    model.boot_info = info
    # the heel counter and collar hug the ankle and heel (the toe box keeps its own shape)
    Q, Nn, _ = surf.nearest(V)
    target = Q + Nn * 0.0042
    w = np.zeros(len(V))
    for s in (1, -1):
        inf = info[s]; fr = inf['fr']
        m = V[:, 0] * s > 0
        u = ((V[m] - fr['origin']) @ fr['axis'] - inf['t_heel']) / inf['Lb']
        y = V[m, 1] - model.ground
        w[m] = smoothstep(0.028, 0.052, y) * smoothstep(0.66, 0.44, u)
    V = V + (target - V) * w[:, None]
    nb, _, _ = G.adjacency(len(V), F)
    for _ in range(4):
        avg = np.array([V[list(n)].mean(0) if len(n) else V[i] for i, n in enumerate(nb)])
        V = V + (avg - V) * (0.5 * w)[:, None]

    def uv_fn(V2, F2):
        # side projection: u from heel (0) to toe (1), v from the floor up; the top of the foot is plain
        U = np.zeros(len(V2)); Vv = np.zeros(len(V2))
        for s in (1, -1):
            inf = info[s]; fr = inf['fr']
            m = V2[:, 0] * s > 0
            t = (V2[m] - fr['origin']) @ fr['axis']
            U[m] = (t - inf['t_heel']) / inf['Lb']
            Vv[m] = (V2[m, 1] - model.ground) / 0.12
        return G.face_uvs(F2, U, Vv, wrap=False)

    p = finish_part(model, 'Boots', V, F, [0] * len(F), uv_fn, ['Boot', 'Sole', 'Stud'], fold=0.005)
    p.kind = 'boots'
    p.recalc = True
    add_soles(model, p, L)


def add_soles(model, p, L):
    """Sole plate under each boot (the boot's outline, a little wider) and studs: four under the
    forefoot, two under the heel, as on a firm-ground boot."""
    V = list(p.V); F = list(p.faces); mats = list(p.mats); uvs = list(p.uvs)
    for s in (1, -1):
        inf = model.boot_info[s]; fr = inf['fr']
        o, ax, ac = fr['origin'], fr['axis'], fr['across']
        rows = inf['rows']
        top_y, bot_y = model.ground + 0.003, model.ground - 0.007
        right = []; left = []
        for (t, cx, hw, top, spring) in rows:
            if hw < 0.002:
                continue
            for sign, lst in ((1, left), (-1, right)):
                P = o + ax * t + ac * (cx + sign * (hw + 0.0025))
                lst.append((P, spring))
        outline = right + left[::-1]
        k = len(outline)
        base = len(V)
        for (P, sp) in outline:
            V.append(np.array([P[0], top_y + sp, P[2]]))
        cen = np.mean([q[0] for q in outline], 0)
        for (P, sp) in outline:
            Q = P + (cen - P) * 0.03
            V.append(np.array([Q[0], bot_y + sp * 1.1, Q[2]]))
        for i in range(k):
            a, b2 = i, (i + 1) % k
            F.append([base + a, base + k + a, base + k + b2, base + b2]); mats.append(1)
            uvs.append([(i / k, 0.06), (i / k, 0.0), ((i + 1) / k, 0.0), ((i + 1) / k, 0.06)])
        bottom = [base + k + i for i in range(k)]
        F.append(bottom[::-1] if s > 0 else bottom); mats.append(1); uvs.append([(0.5, 0.0)] * k)
        F.append([base + i for i in range(k)] if s > 0 else [base + i for i in range(k)][::-1]); mats.append(1); uvs.append([(0.5, 0.0)] * k)
        Lb, th = inf['Lb'], inf['t_heel']
        for (fx, fu) in [(-0.55, 0.88), (0.55, 0.86), (-0.6, 0.66), (0.6, 0.66), (-0.45, 0.12), (0.45, 0.12)]:
            t = th + fu * Lb
            j = int(np.argmin(np.abs(rows[:, 0] - t)))
            _, cx, hw, _, sp = rows[j]
            P = o + ax * t + ac * (cx + fx * hw)
            b0 = len(V)
            seg = 10
            r0, r1, h = 0.0062, 0.0042, 0.011
            for j2 in range(seg):
                a = 2 * math.pi * j2 / seg
                V.append(np.array([P[0] + r0 * math.cos(a), bot_y + sp + 0.0005, P[2] + r0 * math.sin(a)]))
            for j2 in range(seg):
                a = 2 * math.pi * j2 / seg
                V.append(np.array([P[0] + r1 * math.cos(a), bot_y + sp - h, P[2] + r1 * math.sin(a)]))
            for j2 in range(seg):
                a, b2 = j2, (j2 + 1) % seg
                F.append([b0 + a, b0 + b2, b0 + seg + b2, b0 + seg + a]); mats.append(2)
                uvs.append([(0, 0)] * 4)
            F.append([b0 + seg + j2 for j2 in range(seg)][::-1]); mats.append(2); uvs.append([(0, 0)] * seg)
    V = np.array(V)
    p.V, p.faces, p.mats, p.uvs = V, F, mats, uvs
    p.binding = gen.Binding(V, model.V, model.body_tris)
    W = p.binding.weights(model.Wall)
    p.W = gen.trim4(W)


def build_gloves(model, surf, L):
    b, V = model.base, model.V
    faces = []
    for s in (1, -1):
        A = L[s]
        d = A['wr'] - A['el']; d /= np.linalg.norm(d)
        cuff = A['wr'] - d * 0.075
        for i in b.group_faces['body']:
            P = V[b.faces[i]]
            if (((P - cuff) @ d) > 0).all() and (P[:, 0] * s > 0.25).all():
                faces.append(b.faces[i])
    used = np.unique(np.concatenate(faces))
    remap = -np.ones(len(V), dtype=np.int64); remap[used] = np.arange(len(used))
    F = [remap[f].tolist() for f in faces]
    P = V[used].copy()

    def offset(Q):
        o = np.full(len(Q), 0.0045)
        for s in (1, -1):
            A = L[s]
            d = A['wr'] - A['el']; d /= np.linalg.norm(d)
            t = (Q - A['wr']) @ d
            m = Q[:, 0] * s > 0
            # thick palm and back of the hand, bulky cuff, slimmer fingers
            o = np.where(m, 0.0045 + 0.005 * (1 - smoothstep(0.04, 0.09, t)) + 0.003 * (t < 0.0), o)
        return o

    P = G.fit(surf, P, F, offset, iters=3, relax=0.25)

    def uv_fn(V2, F2):
        U = np.zeros(len(V2)); Vv = np.zeros(len(V2))
        for s in (1, -1):
            A = L[s]
            m = V2[:, 0] * s > 0
            u, t = G.axis_uv(V2[m], A['el'], A['wr'] + (A['wr'] - A['el']) * 0.8, np.array([0, 1.0, 0]))
            U[m] = u; Vv[m] = t
        return G.face_uvs(F2, U, Vv)

    p = finish_part(model, 'Gloves', P, F, [0] * len(F), uv_fn, ['Glove'], fold=0.004)
    p.kind = 'gloves'
