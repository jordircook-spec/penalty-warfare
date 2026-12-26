"""
Texture baking without a renderer: rasterise a mesh in its uv layout, so that every texel knows
which triangle it lies in and where (barycentric coordinates). Any per-vertex value or 3D field
can then be written into a texture.
"""
import math

import numpy as np


class Raster:
    def __init__(self, tri_v, tri_uv, size, pad=6):
        """tri_v: (n,3) vertex indices; tri_uv: (n,3,2) uvs; size: texture size in pixels."""
        self.size = size
        n = size
        self.tri = np.full((n, n), -1, dtype=np.int64)
        self.bc = np.zeros((n, n, 3), dtype=np.float32)
        self.tri_v = tri_v
        px = np.empty_like(tri_uv)
        px[..., 0] = tri_uv[..., 0] * n - 0.5
        px[..., 1] = (1 - tri_uv[..., 1]) * n - 0.5
        for i in range(len(tri_v)):
            (x0, y0), (x1, y1), (x2, y2) = px[i]
            xa, xb = int(math.floor(min(x0, x1, x2))), int(math.ceil(max(x0, x1, x2)))
            ya, yb = int(math.floor(min(y0, y1, y2))), int(math.ceil(max(y0, y1, y2)))
            xa, ya = max(xa, 0), max(ya, 0)
            xb, yb = min(xb, n - 1), min(yb, n - 1)
            if xb < xa or yb < ya:
                continue
            X, Y = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1))
            d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
            if abs(d) < 1e-12:
                continue
            l0 = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / d
            l1 = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / d
            l2 = 1 - l0 - l1
            inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
            if not inside.any():
                continue
            yy, xx = Y[inside], X[inside]
            self.tri[yy, xx] = i
            self.bc[yy, xx] = np.stack([l0[inside], l1[inside], l2[inside]], 1)
        self.mask = self.tri >= 0
        self._pad(pad)

    def _pad(self, pad):
        """Texels just outside the islands copy their nearest neighbour inside (no dark seams when
        the texture is filtered)."""
        tri, bc, filled = self.tri.copy(), self.bc.copy(), self.mask.copy()
        n = self.size
        for _ in range(pad):
            new = filled.copy()
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                src = np.roll(np.roll(filled, dy, 0), dx, 1)
                take = src & ~new
                if not take.any():
                    continue
                st = np.roll(np.roll(tri, dy, 0), dx, 1)
                sb = np.roll(np.roll(bc, dy, 0), dx, 1)
                tri[take] = st[take]; bc[take] = sb[take]
                new |= take
            filled = new
        self.tri_pad, self.bc_pad, self.filled = tri, bc, filled

    def vertex_field(self, values):
        """Interpolate a per-vertex array (n_vertices, ...) to every covered texel."""
        values = np.asarray(values)
        out = np.zeros((self.size, self.size) + values.shape[1:], dtype=np.float32)
        m = self.filled
        tv = self.tri_v[self.tri_pad[m]]
        b = self.bc_pad[m]
        if values.ndim == 1:
            out[m] = (values[tv] * b).sum(1)
        else:
            out[m] = (values[tv] * b[..., None]).sum(1)
        return out


def vertex_ao(V, N, tris, rays=48, dist=0.06, seed=3):
    """Ambient occlusion per vertex by ray casting against the mesh (1 = open, 0 = closed in)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([Vector(v) for v in V], tris.tolist(), all_triangles=True)
    rng = np.random.default_rng(seed)
    D = rng.normal(size=(rays, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    ao = np.ones(len(V))
    for i in range(len(V)):
        n = N[i]
        o = V[i] + n * 0.0008
        hit = 0.0; tot = 0.0
        for d in D:
            c = d @ n
            if c <= 0:
                d = d - 2 * c * n; c = -c
            w = c
            loc = bvh.ray_cast(Vector(o), Vector(d), dist)[0]
            if loc is not None:
                hit += w * (1 - (np.linalg.norm(np.array(loc) - o) / dist) ** 0.5 * 0.5)
            tot += w
        ao[i] = 1 - hit / tot
    return ao


def value_noise3(P, freq, seed=0):
    """Smooth 3D value noise in -1..1 (trilinear on a hashed lattice)."""
    q = P * freq
    i = np.floor(q).astype(np.int64); f = q - i
    f = f * f * (3 - 2 * f)

    def h(ix, iy, iz):
        x = (ix * 374761393 + iy * 668265263 + iz * 1274126177 + seed * 69069) & 0xFFFFFFFF
        x = (x ^ (x >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((x ^ (x >> 16)) & 0xFFFF) / 32767.5 - 1.0
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * h(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz)
    return out


def fbm(P, freq, octaves=4, seed=0):
    out = 0; amp = 1; tot = 0
    for o in range(octaves):
        out = out + amp * value_noise3(P, freq * 2 ** o, seed + o)
        tot += amp; amp *= 0.5
    return out / tot
