"""
Head landmarks and the regions that carry hair: scalp (with a hairline), beard and eyebrows.
All found geometrically on the shaped head, so they follow any face the targets produce.
"""
import math

import numpy as np
from PIL import Image

import gen
from gen import smoothstep


def vertex_uv(base):
    """One uv per base-mesh vertex (any of its corners)."""
    uv = np.zeros((len(base.V0), 2))
    for i, f in enumerate(base.faces):
        for v, t in zip(f, base.face_uvs[i]):
            if t >= 0:
                uv[v] = base.UV[t]
    return uv


def sample_mask(path, uv):
    im = np.asarray(Image.open(path).convert('L'), dtype=np.float32) / 255.0
    h, w = im.shape
    x = np.clip((uv[:, 0] * w).astype(int), 0, w - 1)
    y = np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1)
    return im[y, x]


class Head:
    def __init__(self, model):
        b, V = model.base, model.V
        self.V = V
        body = b.group_verts['body']
        self.body_mask = np.zeros(len(V), dtype=bool); self.body_mask[body] = True
        uv = vertex_uv(b)
        tdir = model.args.mh + '/textures/'
        self.lips = sample_mask(tdir + 'mpfb_lips.jpg', uv) * self.body_mask
        self.ears = sample_mask(tdir + 'mpfb_ears.jpg', uv) * self.body_mask
        self.eyelids = sample_mask(tdir + 'mpfb_eyelids.jpg', uv) * self.body_mask
        self.uv = uv
        self.eye = {1: V[b.group_verts['helper-l-eye']].mean(0), -1: V[b.group_verts['helper-r-eye']].mean(0)}
        self.eye_r = np.linalg.norm(V[b.group_verts['helper-l-eye']] - self.eye[1], axis=1).mean()
        bv = V[body]
        eye_y = (self.eye[1][1] + self.eye[-1][1]) / 2
        self.eye_y = eye_y
        lipv = V[self.lips > 0.5]
        self.mouth = lipv.mean(0)
        self.mouth_w = lipv[:, 0].max() - lipv[:, 0].min()
        self.lip_top = lipv[:, 1].max(); self.lip_bot = lipv[:, 1].min()
        mid = bv[np.abs(bv[:, 0]) < 0.006]
        face_mid = mid[(mid[:, 1] > self.mouth[1]) & (mid[:, 1] < eye_y)]
        self.nose_tip = face_mid[np.argmax(face_mid[:, 2])]
        below = mid[(mid[:, 1] < self.nose_tip[1]) & (mid[:, 1] > self.lip_top)]
        self.subnasale = below[np.argmin(below[:, 2])] if len(below) else self.nose_tip - [0, 0.015, 0.015]
        chin_zone = mid[(mid[:, 1] < self.lip_bot) & (mid[:, 1] > self.lip_bot - 0.09)]
        self.chin = chin_zone[np.argmax(chin_zone[:, 2])]
        front = chin_zone[chin_zone[:, 2] > self.chin[2] - 0.03]
        self.menton = front[np.argmin(front[:, 1])]
        self.top = bv[np.argmax(bv[:, 1])]
        back = bv[(np.abs(bv[:, 0]) < 0.01) & (np.abs(bv[:, 1] - (eye_y + 0.02)) < 0.03)]
        self.back_z = back[:, 2].min()
        earv = {s: V[(self.ears > 0.5) & (V[:, 0] * s > 0)] for s in (1, -1)}
        self.ear = {s: earv[s].mean(0) for s in (1, -1)}
        self.ear_top = {s: earv[s][:, 1].max() for s in (1, -1)}
        self.ear_bot = {s: earv[s][:, 1].min() for s in (1, -1)}
        self.ear_front = {s: earv[s][:, 2].max() for s in (1, -1)}
        self.ear_back = {s: earv[s][:, 2].min() for s in (1, -1)}
        # skull centre: between the ears, a little above them
        ez = (self.ear[1][2] + self.ear[-1][2]) / 2
        self.C = np.array([0.0, (self.ear[1][1] + self.ear[-1][1]) / 2 + 0.03, ez + 0.012])
        self.neck_y = model.L['neck'][1]
        gy = min(self.ear_bot[1], self.ear_bot[-1]) - 0.024
        gz = (self.ear_front[1] + self.ear_front[-1]) / 2 - 0.004
        ga, gb = np.array([0.05, gy, gz]), np.array([-0.05, gy, gz])
        m = np.array([0.0, self.menton[1] - 0.012, self.menton[2] - 0.034])
        n = np.cross(ga - gb, m - ga); n /= np.linalg.norm(n)
        if (self.chin - m) @ n < 0:
            n = -n
        self.neck_o, self.neck_n = m, n

    def sph(self, P):
        """Elevation and azimuth (degrees) of points seen from the skull centre."""
        q = P - self.C
        el = np.degrees(np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2])))
        az = np.degrees(np.arctan2(q[:, 0], q[:, 2]))
        return el, az

    # -----------------------------------------------------------------------------------------
    def scalp(self, P, hairline=None):
        """Hair density 0..1 on the head (swept-back cut: full front hairline, short neat sideburns,
        nape hairline at the top of the neck)."""
        el, az = self.sph(P)
        a = np.abs(az)
        hl = hairline or [(0, 39), (15, 38), (28, 35), (38, 30), (46, 23), (54, 15), (62, 6), (68, -4), (74, -15),
                          (80, -19), (88, -16), (100, -10), (118, -22), (140, -40), (160, -50), (180, -53)]
        xs, ys = zip(*hl)
        th = np.interp(a, xs, ys)
        d = smoothstep(th - 1.5, th + 3.0, el)
        # never on the face or the ears
        d *= 1 - smoothstep(0.2, 0.6, self.ears_at(P))
        front_face = (P[:, 2] > self.C[2] + 0.02) & (P[:, 1] < self.eye_y + 0.035)
        d[front_face] = 0
        return d

    def ears_at(self, P):
        out = np.zeros(len(P))
        for s in (1, -1):
            e = self.ear[s]
            r = np.array([0.018, (self.ear_top[s] - self.ear_bot[s]) / 2 + 0.006, 0.026])
            q = (P - e) / r
            out = np.maximum(out, 1 - smoothstep(0.85, 1.25, np.linalg.norm(q, axis=1)))
        return out

    def beard(self, P, idx=None, style='boxed', lips=None):
        """Beard density 0..1: cheeks below the cheek line, moustache, chin, jaw and under the jaw."""
        el, az = self.sph(P)
        a = np.abs(az)
        y = P[:, 1]
        nb = self.subnasale[1]
        # upper edge (cheek line), as a height, by azimuth
        up = np.interp(a, [0, 14, 24, 40, 55, 66, 76, 84, 92], [nb - 0.001, nb + 0.004, nb + 0.01, nb + 0.018, nb + 0.027,
                                                                  self.eye_y - 0.028, self.eye_y - 0.01, self.eye_y - 0.008, self.eye_y - 0.03])
        # lower edge, under the jaw
        lo = np.interp(a, [0, 30, 55, 75, 90, 105], [self.menton[1] - 0.007, self.menton[1] - 0.008, self.menton[1] - 0.002,
                                                     self.ear_bot[1] - 0.02, self.ear_bot[1] - 0.012, self.ear_bot[1] + 0.01])
        d = (1 - smoothstep(up - 0.004, up + 0.004, y)) * smoothstep(lo - 0.006, lo + 0.008, y)
        # neckline: a plane through both jaw angles and a point under the chin, a little in front
        # of the throat; the beard stops on its lower side (azimuths are unstable under the chin)
        d *= smoothstep(-0.003, 0.004, (P - self.neck_o) @ self.neck_n)
        d *= 1 - smoothstep(98, 108, a)                       # stops behind the jaw angle
        lp = self.lips[idx] if lips is None else lips
        d *= 1 - smoothstep(0.25, 0.6, lp)                    # not on the lips
        d *= 1 - self.ears_at(P)
        # the nose and the nostrils are never bearded
        nose = (np.abs(P[:, 0]) < 0.022) & (y > nb - 0.002)
        d[nose] = 0
        if style == 'stubble':
            d *= 0.9
        return np.clip(d, 0, 1)

    def brows(self, P):
        """Eyebrow density: thick straight brows, fuller at the inner end."""
        out = np.zeros(len(P))
        for s in (1, -1):
            e = self.eye[s]
            r = self.eye_r
            # inner, peak and tail of the brow (x outward from the face centre, y up)
            pts = np.array([[e[0] - s * 1.32 * r, e[1] + 1.12 * r], [e[0] - s * 0.5 * r, e[1] + 1.42 * r],
                            [e[0] + s * 0.9 * r, e[1] + 1.52 * r], [e[0] + s * 2.15 * r, e[1] + 1.1 * r]])
            thick = np.array([0.78, 0.7, 0.55, 0.26]) * r
            q = P[:, :2]
            best = np.full(len(P), 1e9); tk = np.zeros(len(P))
            for i in range(3):
                A, B = pts[i], pts[i + 1]
                ab = B - A
                t = np.clip(((q - A) @ ab) / (ab @ ab), 0, 1)
                dist = np.linalg.norm(q - (A + t[:, None] * ab), axis=1)
                th = thick[i] + (thick[i + 1] - thick[i]) * t
                m = dist < best
                best[m] = dist[m]; tk[m] = th[m]
            dd = 1 - smoothstep(tk * 0.45, tk * 0.62, best)
            front = (P[:, 2] > e[2] - 0.012) & (P[:, 0] * s > 0)
            out = np.maximum(out, dd * front)
        return out
