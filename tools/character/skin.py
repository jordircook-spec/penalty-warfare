"""
Skin, eyelash and eye textures, baked in the model's own uv layouts.

The skin texture is close to white and is multiplied by the material colour, so every player can
have a different skin tone from the same texture. It carries: soft mottling and redness (3D noise),
redder lips, nose, cheeks and ears, eyelid and nail colours, the inside of the mouth, and ambient
occlusion in the creases (ray cast per vertex).
"""
import os

import numpy as np
from PIL import Image

import gen
import uvbake
from gen import smoothstep

SKIN_BASE = 0.75          # linear value of plain skin in the texture (headroom for lighter areas)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def mask(model, name, size):
    path = os.path.join(model.args.mh, 'textures', name)
    im = Image.open(path).convert('L').resize((size, size), Image.BILINEAR)
    return np.asarray(im, dtype=np.float32) / 255.0


def bake_skin(model, size=2048, occluders=()):
    body = model.body
    head = model.head
    T, TUV = [], []
    for fi, f in enumerate(body.faces):
        if body.mats[fi] != 0:
            continue
        uv = body.uvs[fi]
        for k in range(1, len(f) - 1):
            T.append((f[0], f[k], f[k + 1])); TUV.append((uv[0], uv[k], uv[k + 1]))
    T = np.array(T); TUV = np.array(TUV, dtype=np.float64)
    ras = uvbake.Raster(T, TUV, size)
    # ambient occlusion per vertex, with the eyes and the shirt as occluders
    allT = gen.tris_of(body.faces)[0]
    Vs, Ts, off = [body.V], [allT], len(body.V)
    for p in occluders:
        Vs.append(p.V); Ts.append(gen.tris_of(p.faces)[0] + off); off += len(p.V)
    N = gen.vertex_normals(body.V, allT)
    ao = uvbake.vertex_ao(np.concatenate(Vs), np.concatenate([N] + [np.zeros_like(v) for v in Vs[1:]]),
                          np.concatenate(Ts), rays=40, dist=0.05)[:len(body.V)]
    AO = ras.vertex_field(ao)
    P = ras.vertex_field(body.V)
    m = ras.filled
    # soft variation
    mott = np.zeros((size, size), np.float32); red = np.zeros((size, size), np.float32)
    mott[m] = uvbake.fbm(P[m], 60.0, 4, seed=1)
    red[m] = uvbake.fbm(P[m], 14.0, 3, seed=7)
    rd = 0.25 + 0.25 * red
    # redder: nose tip and wings, cheeks, ears, chin; hands and knees a little
    def near(c, r):
        return np.clip(1 - np.linalg.norm(P - c, axis=-1) / r, 0, 1) ** 1.5
    nose = near(head.nose_tip, 0.022)
    cheeks = sum(near(head.eye[s] + np.array([s * 0.012, -0.032, 0.006]), 0.03) for s in (1, -1))
    chin = near(head.chin, 0.02) * 0.5
    rd = rd + 0.55 * nose + 0.45 * cheeks + chin
    for s in (1, -1):
        L = model.L[s]
        rd = rd + 0.35 * near(L['knee'] + np.array([0, 0, 0.05]), 0.06) + 0.25 * near(L['wr'] + np.array([0, -0.08, 0]), 0.07)
    rd = np.clip(rd, 0, 1)
    lips = mask(model, 'mpfb_lips.jpg', size)
    lids = mask(model, 'mpfb_eyelids.jpg', size)
    ears = mask(model, 'mpfb_ears.jpg', size)
    nails = np.maximum(mask(model, 'mpfb_fingernails.jpg', size), mask(model, 'mpfb_toenails.jpg', size))
    mouth = mask(model, 'mpfb_inside-mouth.jpg', size)
    C = np.ones((size, size, 3), np.float32) * SKIN_BASE
    C *= (1 + 0.05 * mott)[..., None]
    C *= np.stack([np.ones_like(rd), 1 - 0.13 * rd, 1 - 0.15 * rd], -1)
    C *= np.stack([1 - 0.06 * lips, 1 - 0.36 * lips, 1 - 0.36 * lips], -1)
    C *= np.stack([1 - 0.05 * lids, 1 - 0.13 * lids, 1 - 0.13 * lids], -1)
    C *= np.stack([1 + 0 * ears, 1 - 0.1 * ears, 1 - 0.1 * ears], -1)
    C = C * (1 - nails[..., None]) + nails[..., None] * np.array([0.86, 0.75, 0.72]) * (1 + 0.03 * mott)[..., None]
    C = C * (1 - mouth[..., None]) + mouth[..., None] * np.array([0.42, 0.16, 0.15])
    a = np.clip(AO, 0, 1)
    C *= np.stack([a ** 1.2, a ** 1.45, a ** 1.6], -1)
    C[~m] = SKIN_BASE
    img = srgb(C)
    out = os.path.join(model.args.out, 'skin.jpg')
    Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(out, quality=88, optimize=True)
    return out


def lash_uvs(model, lashes):
    """Eyelash strips: u along the lid (inner corner to outer), v from the root (0) to the tip (1)."""
    head = model.head
    P = lashes.V
    uv = np.zeros((len(P), 2))
    side = np.sign(P[:, 0])
    upper = P[:, 1] > np.where(side > 0, head.eye[1][1], head.eye[-1][1])
    for s in (1, -1):
        for up in (True, False):
            sel = (side == s) & (upper == up)
            if not sel.any():
                continue
            e = head.eye[s]
            d = P[sel] - e
            ang = np.arctan2(d[:, 1] * (1 if up else -1), d[:, 0] * s)
            u = (ang - ang.min()) / max(1e-6, ang.max() - ang.min())
            r = np.linalg.norm(d, axis=1)
            v = (r - r.min()) / max(1e-6, r.max() - r.min())
            uv[sel] = np.stack([u * 0.96 + 0.02, (0.5 if up else 0.0) + v * 0.48], 1)
    return uv


def bake_lashes(model, size=256, seed=4):
    """Lash texture: upper lashes in the top half (v 0.5..1), lower lashes in the bottom half."""
    rng = np.random.default_rng(seed)
    W, H = size * 2, size
    A = np.zeros((H, W))
    for half, n, ln in ((1, 150, (0.7, 1.0)), (0, 70, (0.35, 0.6))):
        for _ in range(n):
            u = rng.beta(1.6, 1.4)
            x0 = u * W
            L = rng.uniform(*ln) * 0.48 * H
            curl = rng.uniform(0.3, 0.9) * (1 if half else 0.4)
            t = np.linspace(0, 1, 60)
            xs = x0 + (u - 0.5) * 14 * t + rng.normal(0, 2) * t
            ys = (1 - (half * 0.5 + 0.0)) * H - t * L if half else H - t * L
            ys = ys - curl * 6 * t ** 2
            for k in range(len(t)):
                xi, yi = int(xs[k]), int(ys[k])
                if 0 <= xi < W and 0 <= yi < H:
                    a = 0.9 * (1 - t[k] ** 2)
                    A[yi, xi] = max(A[yi, xi], a)
                    if xi + 1 < W:
                        A[yi, xi + 1] = max(A[yi, xi + 1], a * 0.5)
    img = np.dstack([np.full((H, W), 0.25)] * 3 + [A])
    out = os.path.join(model.args.out, 'lashes.webp')
    Image.fromarray((img * 255).astype(np.uint8), 'RGBA').save(out, quality=90, method=6)
    return out


def tone_eye(src, dst, size=512):
    """MakeHuman's brown eye texture, with the iris made a darker, less red brown."""
    im = np.asarray(Image.open(src).convert('RGB').resize((size, size), Image.LANCZOS), dtype=np.float32) / 255
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    sat = im.max(-1) - im.min(-1)
    w = smoothstep(0.12, 0.3, sat) * (r > g)
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    brown = np.stack([lum * 1.25, lum * 0.82, lum * 0.55], -1) * 0.85
    out = im * (1 - w[..., None]) + brown * w[..., None]
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(dst, quality=90)
    return dst
