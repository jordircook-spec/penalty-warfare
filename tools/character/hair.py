"""
Hair: a scalp cap (so no skin shows through) and strand cards for the hairstyle.

The hero's cut (from the reference sheet): dark, medium length, swept back off the forehead with
volume on top, combed back over the temples and the tops of the ears, falling to the nape where
the wavy ends flick outwards.

Cards are ribbons laid along strand paths that start at roots on the scalp and run back towards
the nape over a raised hair surface. Roots near the front sit in the top layer and roots further
back lie underneath, as in real swept-back hair. Neighbouring strands share a wave and gather at
the tips, which makes locks.
"""
import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import gen
from gen import Part, smoothstep


def faces_where(model, dens, thr):
    b = model.base
    out = []
    for i in b.group_faces['body']:
        f = b.faces[i]
        if (dens[f] > thr).any():
            out.append(i)
    return out


def scalp_density(model, head):
    d = np.zeros(len(model.V))
    body = model.base.group_verts['body']
    d[body] = head.scalp(model.V[body])
    return d


CAP_AXIS = (0.0, 0.8, -0.35)      # around the crown: the scalp and the brows have no seam
FACE_AXIS = (0.0, -0.5, 0.87)     # around the mouth: cheeks, chin and under the jaw
CAP_THETA, FACE_THETA = 122.0, 104.0


def grow(model, fidx, rings):
    """Add the faces around a set of faces (so painted hairs that run past the edge are not cut)."""
    b = model.base
    if rings <= 0:
        return fidx
    body = b.group_faces['body']
    vf = {}
    for i in body:
        for v in b.faces[i]:
            vf.setdefault(v, []).append(i)
    cur = set(fidx)
    for _ in range(rings):
        nxt = set(cur)
        for i in cur:
            for v in b.faces[i]:
                nxt.update(vf.get(v, ()))
        cur = nxt
    return sorted(cur)


def overlay(model, dens, lift, name, mat, axis, theta, thr=0.02, rings=0):
    """A layer of the body surface where dens > thr, lifted along the normals, with its own uvs."""
    import strokes
    b, V, N = model.base, model.V, model.N
    fidx = grow(model, faces_where(model, dens, thr), rings)
    used = np.unique(np.concatenate([b.faces[i] for i in fidx]))
    remap = -np.ones(len(V), dtype=np.int64); remap[used] = np.arange(len(used))
    faces = [remap[b.faces[i]].tolist() for i in fidx]
    P = V[used] + N[used] * np.broadcast_to(lift(dens[used]) if callable(lift) else lift, (len(used),))[:, None]
    uvv = strokes.polar_uv(P, model.head.C, axis, theta)
    uvs = [[tuple(uvv[k]) for k in f] for f in faces]
    p = Part(name, P, faces, uvs, [0] * len(faces))
    p.material_names = [mat]
    p.src = used
    p.uvv = uvv
    p.Nv = N[used]
    p.binding = gen.Binding(P, model.V, model.body_tris)
    p.W = p.binding.weights(model.Wall)
    return p


def build_cap(model, head, dens, name='HairCap', lift=0.0015):
    """The scalp region of the body, lifted a little; its texture carries the short hair and hairline."""
    return overlay(model, dens, lift, name, 'HairCap', CAP_AXIS, CAP_THETA)


def comb_many(U, style):
    return np.array([comb(u, style) for u in U])


def paint_cap(model, head, cap, brows, style, path, size=1024, seed=5):
    """Short hairs over the scalp (combed like the long hair, finer and sparser at the hairline) and
    the eyebrows, in one texture."""
    import strokes
    rng = np.random.default_rng(seed)
    cv = strokes.Canvas(size)
    surf = strokes.Surface(cap.V, cap.faces, cap.uvv, cap.Nv)

    def dens_scalp(P, N, idx, bc):
        return head.scalp(P)

    def dir_scalp(P, N):
        U = (P - head.C) / np.linalg.norm(P - head.C, axis=1, keepdims=True)
        return comb_many(U, style)
    strokes.paint(cv, surf, 520000, dens_scalp, dir_scalp, (0.006, 0.012), (1.0, 1.5), rng, bright=(0.55, 1.0), jitter=0.3)
    if brows is not None:
        bs = strokes.Surface(brows.V, brows.faces, brows.uvv, brows.Nv)

        def dens_brow(P, N, idx, bc):
            return head.brows(P)

        def dir_brow(P, N):
            s = np.sign(P[:, 0])
            inner = np.zeros(len(P))
            for side in (1, -1):
                e = head.eye[side]
                m = s == side
                inner[m] = smoothstep(e[0] * side - 0.6 * head.eye_r, e[0] * side - 1.6 * head.eye_r, P[m, 0] * side)
            g = np.stack([s * (1 - 0.65 * inner), 0.3 + 0.8 * inner, np.zeros(len(P))], 1)
            return g
        strokes.paint(cv, bs, 1150000, dens_brow, dir_brow, (0.004, 0.008), (0.85, 1.2), rng, bright=(0.5, 0.95), jitter=0.22)
    import tex
    img = cv.image()
    # a dense base of short hair under the strokes, well inside the hairline: a buzz cut reads as
    # cropped hair rather than strokes on skin, and no scalp shows between longer cards. The hairline
    # itself keeps the strokes alone, so it stays soft.
    base = smoothstep(0.45, 0.8, shadow_fill(cap, head.scalp(cap.V), size))
    a = img[..., 3:4]
    grain = 0.34 + 0.08 * rng.random(a.shape)
    img[..., :3] = np.where(a < 0.004, grain, img[..., :3] * a + grain * (1 - a))
    img[..., 3] = np.maximum(img[..., 3], base * (0.8 + 0.15 * rng.random(base.shape)))
    if brows is not None:
        # the brows likewise: thin hairs alone average out to a faint grey at playing distance, so a
        # soft base under them keeps the brow dark and full, fading out at its edges
        bb = blur(shadow_fill(brows, smoothstep(0.15, 0.75, head.brows(brows.V)), size), 2.5)
        img[..., 3] = np.maximum(img[..., 3], 0.72 * bb)
    return tex.save_image(img, path)


class Scalp:
    """Distance from the skull centre to the body surface along any direction (ray cast)."""

    def __init__(self, model, head):
        self.C = head.C
        V, T = model.V, model.body_tris
        self.bvh = BVHTree.FromPolygons([Vector(v) for v in V], T.tolist(), all_triangles=True)

    def radius(self, d):
        hit = self.bvh.ray_cast(Vector(self.C), Vector(d), 0.5)
        if hit[0] is None:
            return 0.09
        return (np.array(hit[0]) - self.C) @ d

    def surface(self, d):
        return self.C + d * self.radius(d)


def slerp(a, b, t):
    om = math.acos(max(-1.0, min(1.0, float(a @ b))))
    if om < 1e-6:
        return a
    so = math.sin(om)
    return (math.sin((1 - t) * om) * a + math.sin(t * om) * b) / so


def poisson_on_faces(model, faces_idx, dens, spacing, rng):
    """Roughly even roots over the scalp faces (area weighted, then thinned to a minimum spacing)."""
    b, V = model.base, model.V
    tris = []
    for i in faces_idx:
        f = b.faces[i]
        for k in range(1, len(f) - 1):
            tris.append((f[0], f[k], f[k + 1]))
    tris = np.array(tris)
    A = 0.5 * np.linalg.norm(np.cross(V[tris[:, 1]] - V[tris[:, 0]], V[tris[:, 2]] - V[tris[:, 0]]), axis=1)
    w = A * dens[tris].mean(1)
    n = int(w.sum() / (spacing ** 2) * 4)
    pick = rng.choice(len(tris), size=n, p=w / w.sum())
    r1, r2 = rng.random(n), rng.random(n)
    s1 = np.sqrt(r1)
    bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
    P = (V[tris[pick]] * bc[..., None]).sum(1)
    keep = []
    grid = {}
    for i, p in enumerate(P):
        key = tuple((p / spacing).astype(int))
        ok = True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for j in grid.get((key[0] + dx, key[1] + dy, key[2] + dz), ()):
                        if np.linalg.norm(P[j] - p) < spacing:
                            ok = False; break
                    if not ok: break
                if not ok: break
            if not ok: break
        if ok:
            keep.append(i); grid.setdefault(key, []).append(i)
    return P[keep]


def comb(u, style):
    """Direction the hair is combed at a point of the scalp (u: unit vector from the skull centre).
    Over the front and top it goes back; towards the back and the sides gravity takes over, so the
    back falls straight down instead of gathering into a tail."""
    back = smoothstep(0.35, -0.45, u[2])
    side = smoothstep(0.35, 0.9, abs(u[0]))
    wb = (1 - back) * (1 - 0.45 * side) * style.get('back', 1.0)
    wg = 0.12 + 1.2 * back + 0.7 * side
    F = np.array([0.0, -wg, -wb])
    t = F - (F @ u) * u
    n = np.linalg.norm(t)
    return t / n if n > 1e-9 else np.array([0.0, -1.0, 0.0])


SWEPT = dict(max_seg=10, spacing=0.0082, length=(0.10, 0.165), top=0.026, side=0.010, back=1.0, wave=(0.003, 0.0065),
             end_back=0.03, end_side=-0.004, flick=0.014)


SHORT = dict(max_seg=5, spacing=0.0072, length=(0.028, 0.058), top=0.011, side=0.003, back=1.0, wave=(0.0012, 0.0026),
             end_back=0.03, end_side=-0.004, flick=0.0)


# shoulder-length: combed back off the face, chin length at the sides, down to the top of the back
LONG = dict(max_seg=14, spacing=0.0080, length=(0.17, 0.31), top=0.024, side=0.012, back=1.0, wave=(0.004, 0.0085),
            end_back=-0.10, end_side=-0.07, flick=0.008)

# short back and sides with a longer, textured top (the sides are the clipped scalp cap)
TOP = dict(max_seg=6, spacing=0.0068, length=(0.045, 0.085), top=0.024, side=0.0, back=0.85, wave=(0.002, 0.0045),
           end_back=0.03, end_side=-0.004, flick=0.0)

# tight curls: coils standing out from the scalp, fullest on top, close at the nape and over the ears
CURLY = dict(spacing=0.0072, height=(0.012, 0.030), radius=(0.0040, 0.0058), pitch=(0.0085, 0.0115), seg_per_turn=4,
             max_seg=14)


def top_density(head, dens, V):
    """The scalp density kept only over the top of the head (between the temples, front to crown)."""
    el, az = head.sph(V)
    keep = smoothstep(20, 36, el) * (1 - smoothstep(100, 140, np.abs(az)))
    return dens * keep


def coils(model, head, dens, seed=21, style=CURLY, grow=1.0):
    """Curl strands: each a helix round an axis that leaves the scalp, leaning back on top and down at
    the sides and nape. `grow` lengthens and widens every coil (the afro uses the same coils, grown,
    as a shape key; every random draw is the same, so the two sets match point for point)."""
    rng = np.random.default_rng(seed)
    C = head.C
    fidx = faces_where(model, dens, 0.5)
    roots = poisson_on_faces(model, fidx, dens, style['spacing'], rng)
    el, az = head.sph(roots)
    strands = []
    for i, r in enumerate(roots):
        top = smoothstep(-20, 50, el[i])
        nape = smoothstep(100, 170, abs(az[i])) * (1 - top)
        H = (style['height'][0] + (style['height'][1] - style['height'][0]) * top * (1 - 0.5 * nape)) * rng.uniform(0.85, 1.15)
        R = rng.uniform(*style['radius'])
        pitch = rng.uniform(*style['pitch'])
        ph = rng.random() * 2 * math.pi
        hand = 1 if rng.random() < 0.5 else -1
        u = (r - C) / np.linalg.norm(r - C)
        axis = u + np.array([0.0, 0.0, -0.25]) * top + np.array([0.0, -0.45, 0.0]) * (1 - top)
        axis /= np.linalg.norm(axis)
        a = np.cross(axis, [0.0, 1.0, 0.0])
        if np.linalg.norm(a) < 0.2:
            a = np.cross(axis, [1.0, 0.0, 0.0])
        a /= np.linalg.norm(a)
        b = np.cross(axis, a)
        Hg, Rg = H * grow, R * (1 + 0.35 * (grow - 1))
        turns = H / pitch
        nseg = int(np.clip(round(turns * style['seg_per_turn']), 4, style['max_seg']))
        t = np.linspace(0, 1, nseg + 1)
        ang = ph + hand * t * turns * 2 * math.pi
        rad = Rg * smoothstep(0.0, 0.3, t)
        # roots sit just under the cap; the coil starts a little out so the scalp stays covered
        base = r + u * 0.0015
        P = base[None] + axis[None] * (t * Hg)[:, None] + (a[None] * np.cos(ang)[:, None] + b[None] * np.sin(ang)[:, None]) * rad[:, None]
        side = np.repeat(axis[None], nseg + 1, 0)
        strands.append(dict(p=P, side=side, wscale=1 + 0.5 * (grow - 1)))
    return strands


def swept_back(model, head, dens, seed=7, style=SWEPT, name='Hair'):
    """Trace strands from roots on the scalp through the comb field. Roots high on the head make the
    outer layer (more lift); strands leave the scalp where it turns under and hang, ending at the
    nape at the back and around the ear lobes at the sides."""
    rng = np.random.default_rng(seed)
    sc = Scalp(model, head)
    C = head.C
    fidx = faces_where(model, dens, 0.5)
    roots = poisson_on_faces(model, fidx, dens, style['spacing'], rng)
    el, az = head.sph(roots)
    cl_centres = poisson_on_faces(model, fidx, dens, 0.02, np.random.default_rng(seed + 1))
    clump = np.argmin(((roots[:, None, :] - cl_centres[None]) ** 2).sum(-1), axis=1)
    cl_phase = rng.random(len(cl_centres)) * 2 * math.pi
    cl_amp = style['wave'][0] + rng.random(len(cl_centres)) * (style['wave'][1] - style['wave'][0])
    cl_len = 1 + (rng.random(len(cl_centres)) - 0.5) * 0.25
    eb = (head.ear_bot[1] + head.ear_bot[-1]) / 2
    end_az = [0, 60, 90, 115, 140, 180]
    end_y = [eb + 0.015, eb + style['end_side'] + 0.004, eb + style['end_side'] - 0.009,
             head.neck_y + style['end_back'] + 0.02, head.neck_y + style['end_back'] + 0.005, head.neck_y + style['end_back']]
    strands = []
    for i, r in enumerate(roots):
        f = smoothstep(-25, 40, el[i]) * (1 - 0.5 * smoothstep(60, 140, abs(az[i])))
        side = smoothstep(55, 100, abs(az[i])) * (1 - smoothstep(110, 150, abs(az[i])))
        H = 0.005 + style['top'] * f ** 1.2 + style['side'] * side
        L = (style['length'][0] + (style['length'][1] - style['length'][0]) * f) * cl_len[clump[i]] * rng.uniform(0.9, 1.08)
        ds = 0.005
        p = r.copy()
        pts = [p.copy()]
        hv = None
        sarc = 0.0
        for k in range(400):
            sarc += ds
            u = (p - C) / np.linalg.norm(p - C)
            if hv is None:
                t = comb(u, style)
                q = p + t * ds
                uq = (q - C) / np.linalg.norm(q - C)
                lift = 0.0012 + H * smoothstep(0.0, 0.03, sarc)
                p = C + uq * (sc.radius(uq) + lift)
                if uq[1] < -0.12 and uq[2] < 0.45:
                    hv = p - pts[-1]; hv /= np.linalg.norm(hv)
            else:
                g = np.array([0.0, -1.0, -0.06])
                g /= np.linalg.norm(g)
                hv = hv * 0.8 + g * 0.2; hv /= np.linalg.norm(hv)
                p = p + hv * ds
                uq = (p - C) / np.linalg.norm(p - C)
                rr = sc.radius(uq) + 0.004
                if np.linalg.norm(p - C) < rr:
                    p = C + uq * rr
            pts.append(p.copy())
            a = abs(head.sph(p[None])[1][0])
            if sarc >= L or p[1] < np.interp(a, end_az, end_y):
                break
        pts = np.array(pts)
        if len(pts) < 4:
            continue
        seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        nseg = int(np.clip(seg[-1] / 0.012, 4, style.get('max_seg', 10)))
        tt = np.linspace(0, seg[-1], nseg + 1)
        pts = np.stack([np.interp(tt, seg, pts[:, j]) for j in range(3)], 1)
        strands.append(dict(p=pts, clump=clump[i], root=r, el=el[i], az=az[i], H=H, f=f))
    tips = {}
    for st in strands:
        tips.setdefault(st['clump'], []).append(st['p'][-1])
    tip_c = {k: np.mean(v, 0) for k, v in tips.items()}
    for st in strands:
        P = st['p']
        s_len = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        u = s_len / s_len[-1]
        Tn = np.gradient(P, axis=0); Tn /= np.linalg.norm(Tn, axis=1, keepdims=True)
        Nn = P - C; Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
        Sd = np.cross(Tn, Nn); Sd /= np.maximum(np.linalg.norm(Sd, axis=1, keepdims=True), 1e-9)
        ph, amp = cl_phase[st['clump']], cl_amp[st['clump']]
        wave = np.sin(s_len / 0.05 * 2 * math.pi + ph) * amp * smoothstep(0.1, 0.5, u)
        wave2 = np.sin(s_len / 0.034 * 2 * math.pi + ph * 1.7) * amp * 0.5 * smoothstep(0.2, 0.6, u)
        P2 = P + Sd * wave[:, None] + Nn * np.abs(wave2)[:, None]
        g = smoothstep(0.55, 1.0, u)[:, None] * 0.3
        P2 = P2 + (tip_c[st['clump']] - P[-1])[None] * g
        # the ends that hang at the back and the sides flick outwards and up a little
        low = smoothstep(head.C[1] - 0.05, head.C[1] - 0.10, P2[:, 1])
        flick = smoothstep(0.75, 1.0, u) * low
        out = P2 - C; out[:, 1] = 0; out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-6)
        P2 = P2 + out * (flick * style['flick'])[:, None] + np.array([0, 1.0, 0]) * (flick ** 2 * 0.005)[:, None]
        st['p'] = P2
    return strands


def keep_outside(model, P, margin=0.004):
    """Push points that went inside the body back out."""
    bvh = BVHTree.FromPolygons([Vector(v) for v in model.V], model.body_tris.tolist(), all_triangles=True)
    out = P.copy()
    for i, p in enumerate(P):
        loc, nor, idx, dist = bvh.find_nearest(Vector(p), 0.05)
        if loc is None:
            continue
        q = np.array(loc); n = np.array(nor)
        d = (p - q) @ n
        if d < margin:
            out[i] = p + n * (margin - d)
    return out


def cards(model, strands, name='Hair', width=(0.013, 0.021), seed=3, variants=4, long=False, extra=None):
    """Ribbons along the strands. A strand may bring its own side vectors ('side': coils wind a ribbon
    whose width runs along the coil's axis, so a curl looks round from every side). `long`: ends that
    lie on the upper back follow the spine instead of swinging with the head. `extra`: other point
    sets with the same strands (same random draws), returned as extra vertex arrays for shape keys."""
    rng = np.random.default_rng(seed)
    V, F, UV = [], [], []
    alts = [[] for _ in (extra or [])]
    for si, st in enumerate(strands):
        P = keep_outside(model, st['p'], 0.003)
        n = len(P)
        Tn = np.gradient(P, axis=0); Tn /= np.linalg.norm(Tn, axis=1, keepdims=True)
        Nn = P - model.head.C; Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
        if 'side' in st:
            Sd = st['side']
        else:
            Sd = np.cross(Tn, Nn); Sd /= np.linalg.norm(Sd, axis=1, keepdims=True)
        # a slight twist so cards are not all flat to the head
        tw = (rng.random() - 0.5) * 0.35
        s_len = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        u = s_len / s_len[-1]
        w0 = rng.uniform(*width)
        w = w0 * (1 - 0.55 * u ** 1.5)
        k = int(rng.integers(variants))
        base = len(V)
        for i in range(n):
            ang = tw * u[i]
            side = Sd[i] * math.cos(ang) + Nn[i] * math.sin(ang)
            V.append(P[i] - side * w[i] / 2); V.append(P[i] + side * w[i] / 2)
            UV.append(((k + 0.02) / variants, 1 - u[i])); UV.append(((k + 0.98) / variants, 1 - u[i]))
        for a, ex in zip(alts, extra or []):
            Q = keep_outside(model, ex[si]['p'], 0.003)
            Sq = ex[si]['side'] if 'side' in ex[si] else Sd
            wq = w * ex[si].get('wscale', 1.0)
            for i in range(n):
                ang = tw * u[i]
                side = Sq[i] * math.cos(ang) + Nn[i] * math.sin(ang)
                a.append(Q[i] - side * wq[i] / 2); a.append(Q[i] + side * wq[i] / 2)
        for i in range(n - 1):
            a = base + 2 * i
            F.append([a, a + 1, a + 3, a + 2])
    V = np.array(V)
    uvs = [[UV[i] for i in f] for f in F]
    p = Part(name, V, F, uvs, [0] * len(F))
    p.material_names = ['Hair']
    p.binding = gen.Binding(V, model.V, model.body_tris)
    W = p.binding.weights(model.Wall)
    # hair moves with the head, blending to the neck only where it lies on the neck
    hi = model.bone_index['mixamorig:Head']; ni = model.bone_index['mixamorig:Neck']
    W2 = np.zeros_like(W)
    below = smoothstep(model.head.neck_y + 0.03, model.head.neck_y - 0.01, V[:, 1])
    W2[:, ni] = 0.35 * below
    if long:
        # hair lying on the shoulders and the upper back moves with the chest, not the head
        si_ = model.bone_index['mixamorig:Spine2']
        low = smoothstep(model.head.neck_y - 0.01, model.head.neck_y - 0.08, V[:, 1])
        W2[:, si_] = 0.75 * low
        W2[:, ni] = W2[:, ni] * (1 - low) + 0.2 * low
    W2[:, hi] = 1 - W2.sum(1) + W2[:, hi]
    p.W = W2
    if extra:
        p.alt = [np.array(a) for a in alts]
    return p


def build(model):
    import face
    head = face.Head(model)
    model.head = head
    dens = scalp_density(model, head)
    model.scalp = dens
    cap = build_cap(model, head, dens)
    model.parts.append(cap)
    model.cap = cap
    import tex, os
    tex.register_image('Hair_albedo', tex.hair_atlas(os.path.join(model.args.out, 'hair_strands.webp')))
    strands = swept_back(model, head, dens)
    hair = cards(model, strands)
    hair.style = 'swept'
    model.parts.append(hair)
    # far level of detail: fewer, wider cards along the same comb
    far = dict(SWEPT, spacing=0.017, max_seg=5)
    lod = cards(model, swept_back(model, head, dens, seed=8, style=far), name='Hair_LOD1', width=(0.026, 0.034), seed=4)
    lod.lod = 1
    model.parts.append(lod)
    # a second style for variety in the squad: a short textured crop on the same scalp
    crop = cards(model, swept_back(model, head, dens, seed=11, style=SHORT), name='HairShort', width=(0.011, 0.017), seed=5)
    crop.style = 'short'
    model.parts.append(crop)
    far = dict(SHORT, spacing=0.015, max_seg=3)
    lod = cards(model, swept_back(model, head, dens, seed=12, style=far), name='HairShort_LOD1', width=(0.022, 0.028), seed=6)
    lod.lod = 1
    model.parts.append(lod)
    add_styles(model, head, dens)
    return head


def add_styles(model, head, dens):
    """More cuts for the squad, all on the same scalp and cap: long, short sides with a long top, and
    tight curls (with an afro shape key that grows the same curls out)."""
    long = cards(model, swept_back(model, head, dens, seed=31, style=LONG), name='HairLong', width=(0.014, 0.022), seed=7, long=True)
    long.style = 'long'
    model.parts.append(long)
    lod = cards(model, swept_back(model, head, dens, seed=32, style=dict(LONG, spacing=0.016, max_seg=7)), name='HairLong_LOD1',
                width=(0.028, 0.036), seed=8, long=True)
    lod.lod = 1
    model.parts.append(lod)

    td = top_density(head, dens, model.V)
    top = cards(model, swept_back(model, head, td, seed=41, style=TOP), name='HairTop', width=(0.011, 0.017), seed=9)
    top.style = 'top'
    model.parts.append(top)
    lod = cards(model, swept_back(model, head, td, seed=42, style=dict(TOP, spacing=0.014, max_seg=3)), name='HairTop_LOD1',
                width=(0.022, 0.028), seed=10)
    lod.lod = 1
    model.parts.append(lod)

    for name, sp, ms, wd, sd, lvl in (('HairCurly', CURLY['spacing'], CURLY['max_seg'], (0.0075, 0.011), 51, 0),
                                      ('HairCurly_LOD1', 0.015, 6, (0.016, 0.022), 52, 1)):
        st = dict(CURLY, spacing=sp, max_seg=ms)
        tight = coils(model, head, dens, seed=sd, style=st)
        afro = coils(model, head, dens, seed=sd, style=st, grow=2.1)
        part = cards(model, tight, name=name, width=wd, seed=sd + 100, extra=[afro])
        part.style = 'curly'
        if lvl:
            part.lod = 1
        part.morphs['afro'] = part.alt[0]
        model.parts.append(part)


def blur(img, sigma):
    """Separable Gaussian blur of a 2D array (sigma in texels)."""
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    out = img.astype(np.float64)
    for ax in (0, 1):
        out = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), ax, out)
    return out


def shadow_fill(part, dens, size):
    """Per-texel density of an overlay layer (its polar uvs), smoothed a little."""
    import uvbake
    T, _ = gen.tris_of(part.faces)
    T = np.asarray(T)
    r = uvbake.Raster(T, part.uvv[T], size, pad=4)
    f = r.vertex_field(np.clip(dens, 0, 1))
    k = np.array([1, 4, 6, 4, 1], dtype=np.float32); k /= k.sum()
    for ax in (0, 1):
        f = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), ax, f)
    return np.clip(f, 0, 1) ** 0.8


def facial_hair(model, head):
    """Stubble, beard and eyebrows: layers of the face, lifted a little, with hairs painted into
    their textures."""
    import os
    import strokes
    import tex
    b, V = model.base, model.V
    body = b.group_verts['body']
    bd = np.zeros(len(V)); bd[body] = head.beard(V[body], body)
    br = np.zeros(len(V)); br[body] = head.brows(V[body])
    stub = overlay(model, bd, lambda d: 0.0005 + 0 * d, 'Stubble', 'Stubble', FACE_AXIS, FACE_THETA, 0.02, 1)
    beard = overlay(model, bd, lambda d: 0.0008 + 0.0018 * d ** 0.6, 'Beard', 'Beard', FACE_AXIS, FACE_THETA, 0.02, 1)
    brows = overlay(model, br, lambda d: 0.0005 + 0.0009 * d, 'Brows', 'HairCap', CAP_AXIS, CAP_THETA, 0.02, 1)
    for p in (stub, beard, brows):
        model.parts.append(p)
    out = model.args.out
    rng = np.random.default_rng(21)
    lipsV = head.lips[stub.src]

    def dens_beard(P, N, idx, bc):
        lp = (lipsV[idx] * bc).sum(1)
        return head.beard(P, lips=lp)

    def dir_beard(P, N):
        sx = np.sign(P[:, 0])
        under = smoothstep(-0.2, -0.8, N[:, 1])
        moust = smoothstep(0.012, 0.0, np.abs(P[:, 1] - (head.lip_top + 0.008))) * smoothstep(0.03, 0.01, np.abs(P[:, 0]))
        g = np.stack([sx * (0.22 + 0.5 * moust), -np.ones(len(P)), -0.55 * under], 1)
        return g
    cv = strokes.Canvas(1024)
    surf = strokes.Surface(stub.V, stub.faces, stub.uvv, stub.Nv)
    strokes.paint(cv, surf, 2000000, dens_beard, dir_beard, (0.001, 0.0018), (0.8, 1.1), rng, bright=(0.6, 1.0),
                  jitter=0.45, alpha=(0.25, 0.5), taper=0.3)
    img = cv.image()
    # a soft shadow under the hairs, as shaved or bearded skin has: the beard reads as dense, and the
    # game fades the whole layer for clean-shaven players
    # (blurred wide, so the shadow fades over a centimetre or two instead of stopping at the beard line)
    shade = blur(shadow_fill(stub, smoothstep(0.25, 0.85, head.beard(stub.V, lips=head.lips[stub.src])), 1024), 18)
    img[..., 3] = np.maximum(img[..., 3], 0.42 * shade)
    tex.register_image('Stubble_albedo', tex.save_image(img, os.path.join(out, 'stubble.webp')))
    lipsB = head.lips[beard.src]

    def dens_beard2(P, N, idx, bc):
        lp = (lipsB[idx] * bc).sum(1)
        return head.beard(P, lips=lp)
    cv = strokes.Canvas(1024)
    surf = strokes.Surface(beard.V, beard.faces, beard.uvv, beard.Nv)
    strokes.paint(cv, surf, 620000, dens_beard2, dir_beard, (0.0025, 0.005), (0.8, 1.15), rng, bright=(0.5, 1.0), jitter=0.35)
    tex.register_image('Beard_albedo', tex.save_image(cv.image(), os.path.join(out, 'beard.webp')))
    tex.register_image('HairCap_albedo', paint_cap(model, head, model.cap, brows, SWEPT, os.path.join(out, 'haircap.webp')))
    model.beard_density, model.brow_density = bd, br
    return [stub, beard, brows]
