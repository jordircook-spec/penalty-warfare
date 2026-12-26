"""
Hair painted as individual strokes into textures: stubble, beard, eyebrows and the short hair of the
scalp. Roots are scattered over the surface in 3D (more where the density is higher), each hair is
drawn along its growth direction, and the stroke is mapped into texture space through the
surface's own uv mapping, so the hairs come out the right length and direction everywhere.

The overlay meshes get their own uv layout: an azimuthal projection around an axis through the
skull centre, which is continuous over the whole region and has no seam where the hair is.
"""
import math

import numpy as np

from gen import smoothstep


def polar_uv(P, C, axis, theta_max):
    """(u, v) in 0..1: angle from `axis` (as a radius) and the direction around it."""
    a = np.asarray(axis, float); a = a / np.linalg.norm(a)
    x = np.array([1.0, 0.0, 0.0]); x = x - (x @ a) * a; x /= np.linalg.norm(x)
    y = np.cross(a, x)
    d = P - C
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    th = np.arccos(np.clip(d @ a, -1, 1))
    ph = np.arctan2(d @ y, d @ x)
    r = th / math.radians(theta_max) * 0.5
    return np.stack([0.5 + r * np.cos(ph), 0.5 + r * np.sin(ph)], 1)


class Surface:
    """Triangles of an overlay mesh with their 3D positions, uvs and normals."""

    def __init__(self, V, faces, uv_of_vertex, N):
        tris = []
        for f in faces:
            for k in range(1, len(f) - 1):
                tris.append((f[0], f[k], f[k + 1]))
        self.T = np.array(tris)
        self.V, self.UV, self.N = V, uv_of_vertex, N
        P0, P1, P2 = V[self.T[:, 0]], V[self.T[:, 1]], V[self.T[:, 2]]
        self.A = 0.5 * np.linalg.norm(np.cross(P1 - P0, P2 - P0), axis=1)
        E = np.stack([P1 - P0, P2 - P0], 2)                         # (n, 3, 2)
        T0, T1, T2 = uv_of_vertex[self.T[:, 0]], uv_of_vertex[self.T[:, 1]], uv_of_vertex[self.T[:, 2]]
        D = np.stack([T1 - T0, T2 - T0], 2)                         # (n, 2, 2)
        self.J = D @ np.linalg.pinv(E)                              # (n, 2, 3): 3D tangent -> uv

    def scatter(self, per_m2, density, rng):
        """Roots: uniform by area at per_m2, kept with probability density(P, N, tri, bary)."""
        n = rng.poisson(self.A.sum() * per_m2)
        tri = rng.choice(len(self.A), size=n, p=self.A / self.A.sum())
        r1, r2 = rng.random(n), rng.random(n)
        s1 = np.sqrt(r1)
        bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
        idx = self.T[tri]
        P = (self.V[idx] * bc[..., None]).sum(1)
        N = (self.N[idx] * bc[..., None]).sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True)
        d = density(P, N, idx, bc)
        keep = rng.random(n) < d
        return P[keep], N[keep], tri[keep], bc[keep], d[keep]

    def uv_at(self, tri, bc):
        return (self.UV[self.T[tri]] * bc[..., None]).sum(1)


class Canvas:
    def __init__(self, size, ss=1):
        self.n = size * ss
        self.ss = ss
        self.A = np.zeros((self.n, self.n))
        self.C = np.zeros((self.n, self.n))
        self.W = np.full((self.n, self.n), 1e-6)

    def px(self, uv):
        return np.stack([uv[:, 0] * self.n, (1 - uv[:, 1]) * self.n], 1)

    def strokes(self, start_uv, dir_uv, width_px, bright, alpha=1.0, taper=0.6, samples_per_px=1.5):
        """Draw strokes from start_uv along dir_uv (uv units, whole length)."""
        s = self.px(start_uv)
        d = np.stack([dir_uv[:, 0] * self.n, -dir_uv[:, 1] * self.n], 1)
        L = np.linalg.norm(d, axis=1)
        m = int(np.clip(np.ceil(L.max() * samples_per_px), 2, 64)) if len(L) else 2
        t = np.linspace(0, 1, m)
        pts = s[:, None, :] + d[:, None, :] * t[None, :, None]     # (h, m, 2)
        w = (np.asarray(width_px) * self.ss)[:, None] * (1 - taper * t[None, :])
        al = np.broadcast_to(np.asarray(alpha, float), (len(s),))[:, None] * np.clip((1 - t[None, :]) / 0.25, 0, 1) ** 0.7
        br = np.broadcast_to(np.asarray(bright, float), (len(s),))[:, None] * np.ones_like(t)[None, :]
        X = pts[..., 0].ravel(); Y = pts[..., 1].ravel()
        Wd = w.ravel(); Al = al.ravel(); Br = br.ravel()
        r = int(math.ceil(max(1.0, float(Wd.max()) if len(Wd) else 1.0)))
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                xi = np.floor(X).astype(int) + dx
                yi = np.floor(Y).astype(int) + dy
                ok = (xi >= 0) & (xi < self.n) & (yi >= 0) & (yi < self.n)
                dist = np.hypot(xi + 0.5 - X, yi + 0.5 - Y)
                a = Al * np.clip(Wd * 0.5 + 0.5 - dist, 0, 1)
                ok &= a > 0.003
                np.maximum.at(self.A, (yi[ok], xi[ok]), a[ok])
                np.add.at(self.C, (yi[ok], xi[ok]), a[ok] * Br[ok])
                np.add.at(self.W, (yi[ok], xi[ok]), a[ok])

    def image(self, bg=0.6):
        C = self.C / self.W
        C[self.A < 0.004] = bg
        img = np.dstack([C, C, C, self.A])
        if self.ss > 1:
            k = self.ss
            img = img.reshape(self.n // k, k, self.n // k, k, 4).mean(axis=(1, 3))
        return img


def tangent(N, g):
    t = g - (g * N).sum(1, keepdims=True) * N
    n = np.linalg.norm(t, axis=1, keepdims=True)
    return t / np.maximum(n, 1e-9)


def paint(canvas, surf, per_m2, density, direction, length, width_px, rng, bright=(0.6, 1.0), jitter=0.35,
          alpha=1.0, taper=0.6):
    """Scatter roots and draw one stroke per hair. direction(P, N) gives the growth direction."""
    P, N, tri, bc, d = surf.scatter(per_m2, density, rng)
    if not len(P):
        return 0
    g = direction(P, N)
    # every hair leans a little differently
    g = g + rng.normal(0, jitter, g.shape)
    g = tangent(N, g)
    L = rng.uniform(*length, len(P)) * (0.55 + 0.45 * np.clip(d, 0, 1))
    J = surf.J[tri]
    duv = np.einsum('nij,nj->ni', J, g * L[:, None])
    uv = surf.uv_at(tri, bc)
    wpx = rng.uniform(*width_px, len(P))
    br = rng.uniform(*bright, len(P))
    al = alpha if np.isscalar(alpha) else rng.uniform(*alpha, len(P))
    for i in range(0, len(P), 20000):
        sl = slice(i, i + 20000)
        canvas.strokes(uv[sl], duv[sl], wpx[sl], br[sl], al if np.isscalar(al) else al[sl], taper)
    return len(P)
