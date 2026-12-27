"""The film's music and every sound in it, made from nothing and cut to the picture: python score.py <out.wav>   (numpy, scipy)
120 beats a minute, D minor. Times are the film's own, in seconds, so a shot that moves in film.js must move here."""
import sys, wave
import numpy as np
from scipy.signal import butter, fftconvolve, istft, sosfilt, stft

SR, END = 44100, 90.
rng = np.random.default_rng(41)
dry, wet = np.zeros((int((END + 4) * SR), 2)), np.zeros((int((END + 4) * SR), 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(d * SR)) / SR


def put(at, x, vol=1., pan=0., send=.35):
    i = int(round(at * SR)); a = (pan + 1) * np.pi / 4
    if i < 0: x, i = x[-i:], 0
    x = x[:max(0, len(dry) - i)]; x = np.dstack([x * np.cos(a), x * np.sin(a)])[0] * vol if x.ndim == 1 else x * vol
    dry[i:i + len(x)] += x; wet[i:i + len(x)] += x * send


def flt(x, lo=None, hi=None, n=2):
    if lo: x = sosfilt(butter(n, lo, 'high', fs=SR, output='sos'), x, axis=0)
    if hi: x = sosfilt(butter(n, hi, 'low', fs=SR, output='sos'), x, axis=0)
    return x


def env(t, d, a, r): return np.clip(t / a, 0, 1) ** 1.5 * np.clip((d - t) / r, 0, 1)
def noise(d): return rng.normal(size=int(d * SR))


def sweep(d, f0, f1, width=.5, curve=1., amp=lambda u: np.sin(np.pi * u)):
    """air whose pitch moves from f0 to f1"""
    f, t, Z = stft(noise(d), SR, nperseg=2048); u = np.clip(t / d, 0, 1); c = f0 * (f1 / f0) ** (u ** curve)
    Z = Z * np.exp(-(np.log2(np.maximum(f, 20)[:, None] / c[None]) / width) ** 2); x = istft(Z, SR, nperseg=2048)[1][:int(d * SR)]
    x = np.pad(x, (0, int(d * SR) - len(x))); return x / (np.abs(x).max() + 1e-9) * amp(T(d) / d)


# ------------------------------------------------------------------ the players
def bowed(m, d, a=.25, r=.5, bright=1.5, n=5, spread=.09):
    t, y = T(d), 0; f = hz(m)
    for k in range(n):
        v = f * 2 ** (rng.uniform(-spread, spread) / 12); ph = 2 * np.pi * v * t + .1 * np.sin(2 * np.pi * rng.uniform(4.6, 5.8) * t + rng.uniform(0, 6)) + rng.uniform(0, 6)
        y = y + sum(np.sin(h * ph) / h ** bright for h in range(1, min(16, int(9000 / f) + 1)))
    return y / n * env(t, d, a, r)


def spic(m, d=.22, v=1.):
    t = T(d); return (bowed(m, d, .004, .06, 1.15, 4) * np.exp(-t * 13) + flt(noise(d), 1500, 6000) * np.exp(-t * 90) * .15) * v


def brass(m, d, a=.09, r=.3, power=1.):
    t = T(d); f = hz(m); e = env(t, d, a, r); y = 0
    for det in (-.05, .03, .0, .07):
        ph = 2 * np.pi * f * 2 ** (det / 12) * t + .05 * np.sin(2 * np.pi * 5 * t + det * 50) * np.clip(t - .3, 0, 1)
        y = y + sum(np.sin(h * ph) * np.exp(-h * (.62 - .4 * e * power)) for h in range(1, min(22, int(10000 / f) + 1)))
    return y / 4 * e


def choir(m, d, a=.6, r=.9, vowel='a'):
    x = bowed(m, d, a, r, .9, 7, .16); F = {'a': ((700, 1), (1150, .6), (2700, .22)), 'o': ((420, 1), (800, .5), (2600, .08))}[vowel]
    return sum(sosfilt(butter(2, (c * .8, c * 1.25), 'band', fs=SR, output='sos'), x) * g for c, g in F) * 2.6


def harp(m, d=2.6):
    t = T(d); f = hz(m); return sum(np.sin(2 * np.pi * f * k * t * (1 + .0002 * k * k)) * np.exp(-t * (1.4 + k * 1.1)) / k ** 1.35 for k in range(1, 9)) * np.minimum(1, t / .003)


def box(m, d=2.2):
    t = T(d); f = hz(m); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.4) + .35 * np.sin(2 * np.pi * f * 4.02 * t) * np.exp(-t * 9) + .12 * np.sin(2 * np.pi * f * 9.4 * t) * np.exp(-t * 26)) * np.minimum(1, t / .002)


def bell(m, d=5.):
    t = T(d); f = hz(m); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in ((.5, .5, .7), (1, 1, 1.), (1.19, .4, 1.4), (2.01, .5, 1.8), (2.76, .35, 2.6), (5.4, .15, 5)))


def flute(m, d):
    t = T(d); ph = 2 * np.pi * hz(m) * t + .22 * np.minimum(1, t / .5) * np.sin(2 * np.pi * 5.4 * t); return (np.sin(ph) + .28 * np.sin(2 * ph) + .08 * np.sin(3 * ph) + flt(noise(d), 800, 5000) * .05) * env(t, d, .06, .14)


# ------------------------------------------------------------------ the things that are hit
def taiko(low=58, d=1.3, snap=.35):
    t = T(d); return np.tanh((np.sin(2 * np.pi * (low * t + low * .055 * (1 - np.exp(-t * 28)))) * np.exp(-t * 4.6) + np.sin(2 * np.pi * low * 1.6 * t) * np.exp(-t * 11) * .4 + flt(noise(d), 200, 5200) * np.exp(-t * 55) * snap) * 1.5)


def rim(d=.12): t = T(d); return flt(noise(d), 1800, 9000) * np.exp(-t * 60) + np.sin(2 * np.pi * 900 * t) * np.exp(-t * 70) * .5
def boom(d=3.4, f=52): t = T(d); return np.tanh(2.1 * np.sin(2 * np.pi * (26 * t + (f - 26) * (1 - np.exp(-t * 5)) / 5)) * np.exp(-t * 1.35)) + flt(noise(d), 40, 900) * np.exp(-t * 7) * .8


def braam(m, d=2.6):
    t = T(d); y = sum(brass(m + k, d, .03, d * .7, 1.25) * g for k, g in ((0, 1), (.08, .8), (-12, 1.2), (7, .45), (12, .35))); return np.tanh(y * 1.9 * (1 + .12 * np.sin(2 * np.pi * 27 * t))) * np.exp(-t * .7)


def thunder(d=3.6, near=1.):
    t = T(d); r = flt(noise(d), 28, 320, 3) * np.exp(-t * 1.1) * (1 + .7 * np.interp(t, np.linspace(0, d, 26), rng.uniform(-1, 1, 26))); c = flt(noise(d), 700, 9000) * sum(np.exp(-np.abs(t - a) * 55) * (t >= a) * g for a, g in ((0, 1), (.045, .7), (.11, .55), (.19, .35), (.3, .2))); return r * 5 + c * near


def anvil(f=1240, d=1.6): t = T(d); return sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * k) for r, a, k in ((1, 1, 5), (1.52, .8, 6), (2.31, .7, 8), (3.17, .5, 10), (4.6, .4, 16), (.5, .5, 5))) * .5 + flt(noise(d), 2500) * np.exp(-t * 130) * .7
def tick(f=2400, d=.05): t = T(d); return np.sin(2 * np.pi * f * t) * np.exp(-t * 140) + flt(noise(d), 3000) * np.exp(-t * 300) * .4
def heart(): x = np.zeros(int(.8 * SR)); a = taiko(44, .45, .04); b = taiko(38, .5, .03); x[:len(a)] += a; k = int(.24 * SR); x[k:k + len(b)] += b * .7; return flt(x, None, 190)


def roar(d=1.5, f=70):
    t = T(d); w = 1 + .35 * np.sin(np.pi * t / d); ph = 2 * np.pi * np.cumsum(f * w * (1 + .05 * np.interp(t, np.linspace(0, d, 60), rng.normal(size=60)))) / SR
    g = np.sign(np.sin(ph)) * .4 + sum(np.sin(h * ph + rng.uniform(0, 6)) / h ** .6 for h in range(1, 30)) * .22; x = (g * (1 + .8 * np.sin(2 * np.pi * 31 * t)) + noise(d) * .5) * env(t, d, .12, d * .6)
    return np.tanh(sum(sosfilt(butter(2, (c * .75, c * 1.3), 'band', fs=SR, output='sos'), x) * k for c, k in ((190, 1.4), (520, 1.1), (1300, .5))) * 2.4)


def riser(d, m=50):
    t = T(d); u = t / d; ph = 2 * np.pi * np.cumsum(hz(m) * 2 ** (u ** 1.6)) / SR; s = sum(np.sin(h * ph * k) / h ** 1.2 for h in range(1, 9) for k in (1, 1.004, 1.498)) * .1
    return (sweep(d, 300, 7000, .8, 1.3, lambda v: v ** 2.4) * .8 + s * u ** 2.6 * (1 - .5 * (np.sin(2 * np.pi * (3 * t + 5 * t * u)) > 0))) * np.clip((d - t) / .012, 0, 1)


def slam(at, v=1., m=38, big=True):
    put(at, boom(), .62 * v, 0, .22); put(at, taiko(52), .5 * v, -.25, .4); put(at + .008, taiko(64), .4 * v, .3, .4); put(at, flt(noise(1.6), 2500) * np.exp(-T(1.6) * 4), .05 * v, 0, .6)
    if big: put(at, braam(m), .2 * v, 0, .45)


def whoosh(at, d=.6, f0=300, f1=3800, v=.3, p0=-.7, p1=.7): x = sweep(d, f0, f1, .7, 1, lambda u: np.sin(np.pi * u ** 1.6)); a = (np.linspace(p0, p1, len(x)) + 1) * np.pi / 4; put(at, np.dstack([x * np.cos(a), x * np.sin(a)])[0], v, 0, .35)


# ------------------------------------------------------------------ the tune
Dm, Bb, F, C, Gm, A, Eb, D = (50, 57, 62, 65), (46, 58, 62, 65), (53, 57, 60, 65), (48, 55, 60, 64), (43, 55, 58, 62), (45, 57, 61, 64), (51, 58, 63, 67), (50, 57, 62, 66)
TUNE = [[(0, 69, 1), (1, 74, 1.5), (2.5, 76, .5), (3, 77, 1)], [(0, 77, 1.5), (1.5, 76, .5), (2, 74, 2)], [(0, 72, 1), (1, 77, 1.5), (2.5, 79, .5), (3, 81, 1)], [(0, 79, 2), (2, 76, 2)],
        [(0, 82, 1.5), (1.5, 81, .5), (2, 79, 2)], [(0, 81, 1.5), (1.5, 79, .5), (2, 77, 1), (3, 74, 1)], [(0, 74, 1), (1, 77, 1), (2, 82, 1), (3, 81, 1)], [(0, 81, 2), (2, 76, 1), (3, 73, 1)]]


def pad(at, ch, d, v=.05, low=1., sing=0.):
    for i, m in enumerate(ch): put(at, bowed(m, d, .3, .6), v, (-.55, .45, -.2, .5)[i], .5); sing and put(at, choir(m + 12 * (i > 0), d, .3, .7), v * sing, (.4, -.5, .5, -.3)[i], .7)
    put(at, bowed(ch[0] - 12, d, .1, .4, 1.3), v * 1.5 * low, 0, .25)


def run(at, ch, bars=1, v=.1, thick=False, stop=None):
    """the strings that keep everything moving"""
    P = (0, 0, 2, 0, 1, 0, 3, 0) if not thick else (0, 0, 3, 0, 2, 0, 3, 2)
    for b in range(bars):
        for k in range(16 if thick else 8):
            s = at + b * 2 + k * (.125 if thick else .25)
            if stop and s >= stop: return
            m = ch[P[k % 8]] ; acc = 1.35 if k % 4 == 0 else .85
            put(s, spic(m, .24, acc), v, -.4, .3); put(s, spic(m + 12, .2, acc), v * .55, .4, .35)
            if k % 2 == 0: put(s, spic(ch[0] - 12, .3, acc), v * .9, 0, .2)


def drums(at, bars=1, v=.4, full=False, stop=None):
    H = ((0, 1, 50), (.75, .6, 62), (1, .8, 56), (1.5, .55, 62), (1.75, .75, 56)) if not full else ((0, 1.1, 48), (.25, .45, 66), (.5, .7, 58), (.75, .6, 62), (1, 1, 50), (1.25, .5, 66), (1.375, .5, 66), (1.5, .85, 56), (1.75, .75, 60), (1.875, .6, 66))
    for b in range(bars):
        for o, g, low in H:
            if stop is None or at + b * 2 + o < stop: put(at + b * 2 + o, taiko(low), v * g, .5 * np.sin(low * 3 + o), .35)
        for k in range(8):
            if stop is None or at + b * 2 + k * .25 < stop: put(at + b * 2 + k * .25, rim(), v * (.16 if k % 2 else .09), .55 if k % 2 else -.5, .3)


def sing(at, bar, who, v, up=0, half=1.):
    for a, m, d in TUNE[bar]: put(at + a * .5 * half, who(m + up, d * .5 * half * .98), v, .08, .5)


horn = lambda m, d: brass(m, d, .05, .12, .9)
high = lambda m, d: bowed(m, d, .06, .15, 1.35, 6)

# ================================================================== I. what happened
t = T(12.4); put(0, (np.sin(2 * np.pi * hz(26) * t) + .6 * np.sin(2 * np.pi * hz(38) * t + np.sin(t * .7)) + .25 * np.sin(2 * np.pi * hz(45) * t + 2 * np.sin(t * .31))) * np.clip(t / 3, 0, 1) * np.clip((7.75 - t) / .04, 0, 1), .16, 0, .3)
put(0, flt(noise(7.8), 200, 900) * (.6 + .4 * np.sin(T(7.8) * 1.3)) * np.clip(T(7.8) / 2, 0, 1) * np.clip((7.75 - T(7.8)) / .05, 0, 1), .035, .2, .6)
for a in (1., 2., 3., 4., 5., 5.8, 6.5, 7.1): put(a, heart(), .3 + a * .035, 0, .2)
for a, m in ((.7, 86), (2.45, 85), (3.9, 86), (6.2, 80)): put(a, box(m, 1.6), .035, rng.uniform(-.7, .7), 1.1)
for i, m in enumerate((62, 65, 68, 69)): put(3 + i * .5, choir(m - 12, 4.8 - i * .5, 2, .05, 'o'), .055, (-.5, .5, -.2, .3)[i], .8)
put(5, bowed(74, 2.76, 2.2, .03, 1.2, 8, .3), .035, .3, .6); put(5, bowed(75, 2.76, 2.4, .03, 1.2, 8, .3), .035, -.3, .6)
# the lid moves
put(8.1, sweep(1.25, 140, 420, .6, 1, lambda u: np.sin(np.pi * u) * (.5 + .5 * np.sin(u * 60) ** 2)), .34, -.2, .8); put(8.35, riser(1.13, 38), .24, 0, .5)
slam(9.5, .95, 38); put(9.5, choir(62, 1.9, .02, .6), .1, -.3, .9); put(9.5, choir(63, 1.9, .02, .6), .1, .3, .9); put(9.55, sweep(1.5, 3200, 900, .25, 1, lambda u: (1 - u) ** 2), .08, 0, 1)
# the sky goes
for a, v in ((11.5, 1.), (13., .8), (14., .7)): put(a, thunder(), .3 * v, rng.uniform(-.4, .4), .5); put(a, boom(), .5 * v, 0, .3)
pad(11.5, (38, 50, 57, 62), 2.1, .06, 1.2, .9); pad(13.5, (39, 51, 58, 63), 2.1, .065, 1.2, 1.1)
for i in range(14): whoosh(12. + i * .19, .5, 2600, 500, .06, rng.uniform(-1, 1), rng.uniform(-1, 1))
for k, a in enumerate((15.5, 16.75, 18.)):
    slam(a, .72 - k * .06, (38, 34, 31)[k]); x = T(.7); put(a + .55, np.sin(2 * np.pi * np.cumsum(420 * np.exp(-x * 4)) / SR) * np.exp(-x * 3) * (np.sin(2 * np.pi * 17 * x) > -.2), .06, 0, .6)
    pad(a, ((50, 57, 62, 65), (46, 53, 58, 62), (43, 50, 55, 58))[k], 1.7 if k < 2 else 1.9, .05, 1, .9)
# the barley
for k, m in enumerate((62, 69, 74, 77, 74, 69, 65, 69, 70, 74, 77, 74)): put(19.6 + k * .25, harp(m), .11, .4 * np.sin(k), .6)
pad(19.6, (50, 57, 62, 65), 2.6, .026, .5)
put(20.4, sweep(1.62, 500, 3400, .35, 1.4, lambda u: u ** 1.8), .3, .1, .5); x = T(1.6); put(20.4, np.sin(2 * np.pi * np.cumsum(1900 - 1250 * (x / 1.6) ** 1.5) / SR) * (x / 1.6) ** 2, .05, 0, .7)
put(22, boom(3, 60), .5, 0, .4); put(22, taiko(48), .4, 0, .5)
for i, m in enumerate((74, 78, 81, 86, 90, 93)): put(22.02 + i * .06, bell(m, 3.5), .03, (-1) ** i * .5, .9)
pad(22, (46, 58, 62, 69), 2.1, .045, 1, .6)
# you
for k in range(16): put(24 + k * .125, taiko(48 + k), .08 + .02 * k, .4 * (-1) ** k, .3)
pad(24, (45, 57, 62, 64), 1., .045, 1); pad(25, (45, 57, 61, 64), .98, .055, 1, .5); put(24, riser(1.97, 45), .4, 0, .4)

# ================================================================== II. what you do about it
for k, a in enumerate((26., 27., 28., 29.)): slam(a, .95, (38, 34, 41, 36)[k]); run(a, (Dm, Bb, F, C)[k], 1, .12, True, a + 1); put(a, choir((62, 62, 65, 67)[k], 1., .02, .3), .1, .3, .7); put(a, choir((69, 70, 72, 76)[k], 1., .02, .3), .09, -.3, .7)
put(26.02, anvil(1700), .2, .2, .4); put(26.5, anvil(1580), .13, -.3, .4); put(27.02, anvil(980, 2), .28, -.1, .4); put(27.5, anvil(980, 2), .16, .2, .4)
for i in range(9): x = T(.12); put(28.05 + i * .09, np.sin(2 * np.pi * np.cumsum(rng.uniform(300, 700) * (1 + 6 * x)) / SR) * np.exp(-x * 26), .13, rng.uniform(-.6, .6), .4)
whoosh(28.85, .3, 900, 6000, .35); put(29.02, brass(62, .8, .04, .4), .15, -.4, .6); put(29.02, brass(69, .8, .04, .4), .14, .4, .6)
for k, ch in enumerate((Dm, Bb, F, C)):
    a = 30 + 2 * k; run(a, ch, 1, .1, k > 1); drums(a, 1, .36, k > 1); pad(a, ch, 2.2, .04, 1); sing(a, k, high, .1); sing(a, k, horn, .05 + .02 * k, -12)
for a in (32.5, 35.): put(a, boom(2), .32, 0, .3); put(a, taiko(50), .35, 0, .4)
for a in (30.03, 32.5 - .15, 35 - .15): whoosh(a, .45)
for a, f in ((35.33, 2100), (35.93, 2300), (37.4, 2700)): put(a, tick(f, .08), .2, .2, .4)
put(37, riser(.98, 57), .3, 0, .4); slam(38, .85, 43)
run(38, Gm, 1, .12, True); drums(38, 1, .42, True); pad(38, Gm, 2.1, .05, 1, .8); sing(38, 4, high, .11); sing(38, 4, horn, .09, -12)
for i in range(46): put(38.05 + i * .034, box(rng.choice((86, 89, 91, 93, 94, 98)), .5), .045, rng.uniform(-.9, .9), .5)
put(39.2, riser(.79, 50), .36, 0, .4)
# what is out there
for a, m, v in ((40, 38, 1.05), (43, 39, 1.05), (46, 38, .7), (49, 38, .85), (49.75, 39, .85), (50.5, 41, .9), (51.25, 44, 1.)): slam(a, v, m)
for a, ch in ((40, Dm), (42, Eb), (44, Dm), (46, Bb), (48, C)): run(a, ch, 1, .115, True, 49); drums(a, 1, .44, True, 49); pad(a, ch, 2.1, .045, 1.3, .9)
for a, ch in ((49, Dm), (49.75, Eb), (50.5, F), (51.25, A)): run(a, ch, 1, .13, True, a + .74); pad(a, ch, .8, .06, 1.2, 1.1); [put(a + .1875 * k, taiko(60), .3, .4 * (-1) ** k) for k in range(4)]
put(40.9, roar(1.7, 96), .3, .2, .6); put(43.9, roar(1.8, 58), .42, -.2, .6); put(43.95, thunder(2.4, .4), .16, 0, .4)
for a, m, d in ((40.5, 62, 1.4), (42, 63, .9), (43.5, 62, .4), (44, 65, 1.5), (45.5, 63, .45), (46, 62, 1.9), (48, 60, .9)): put(a, brass(m - 12, d, .04, .15, 1.1), .16, -.2, .45); put(a, brass(m, d, .04, .15, 1), .1, .25, .45)
x = T(.5); put(46.2, sum(np.sin(2 * np.pi * f * x) for f in (587, 622)) * (np.sin(2 * np.pi * 8 * x) > 0), .05, 0, .4); put(46.64, anvil(560, 1.4), .3, 0, .5); put(46.64, taiko(70), .35, 0, .4)
whoosh(51.7, .3, 400, 5000, .3)
# one chance in many
for a in (52.3, 53., 53.5, 53.8): put(a, heart(), .42, 0, .2)
for i in range(26): put(52.5 + 1.45 * (i / 26) ** .7, tick(700 + rng.uniform(-80, 80), .06), .05 + .1 * i / 26, rng.uniform(-.3, .3), .4)
put(52.2, bowed(81, 1.8, 1.6, .02, 1.6, 8, .2), .03, 0, .6); put(53, riser(.98, 62), .3, 0, .5)
put(54, boom(3.4), .6, 0, .35); put(54, taiko(50), .5, 0, .5); pad(54, D, 2.3, .07, 1.2, 1.4); put(54, brass(62, 1.5, .03, 1), .13, -.3, .7); put(54, brass(69, 1.5, .03, 1), .13, .3, .7); put(54, brass(78, 1.5, .03, 1), .07, 0, .7)
for i, m in enumerate((74, 78, 81, 86, 90, 93, 98, 102)): put(54 + i * .055, bell(m, 3), .045, (-1) ** i * .6, .9)

# ================================================================== III. and when you stop
for i in range(34): x = T(.06); c = 56.2 + i * .09 + (i // 4) * .22; c < 59.6 and put(c, np.sin(2 * np.pi * 4300 * x) * np.sin(np.pi * x / .06), .012, -.6, .3)
for a, m, d in TUNE[0] + [(4 + q, m, d) for q, m, d in TUNE[1]]: put(56.4 + a * .62, box(m + 12), .1, .1, .8)
put(57.4, taiko(90, .4, .5), .3, 0, .3); put(57.42, flt(noise(.3), 300, 1800) * np.exp(-T(.3) * 40), .16, 0, .3)
pad(59.5, Bb, 2., .03, .8); pad(61., (48, 60, 64, 67), 2.2, .042, .9, .3); sing(59.5, 6, flute, .09); put(60.6, bell(81, 3), .03, .3, .9)
for k, m in enumerate((58, 62, 65, 70, 74, 70, 65, 62, 60, 64, 67, 72, 76, 72)): put(59.5 + k * .25, harp(m + 12), .08, .4 * np.sin(k), .6)
# every star, a bell
put(63, sweep(.95, 600, 5200, .35, 1.2, lambda u: u ** 1.7), .22, -.3, .6); put(63.95, boom(2.6), .28, 0, .4)
pad(63, Dm, 2.2, .035, .8, .5); pad(65, Bb, 2.05, .05, 1, 1.)
for i, m in enumerate([74, 77, 81, 86, 89, 86, 81, 84, 89, 93, 86, 89, 93, 98] * 2): put(64 + i * .102, bell(m, 2.6), .038, .7 * np.sin(i * 2.1), .9)
sing(63, 2, high, .05); sing(65, 6, high, .075); drums(65, 1, .16); put(65.7, riser(1.28, 57), .26, 0, .4)

# ================================================================== IV. how far it goes
slam(67, .9, 45); s = 68.25; n = 0
while s < 69.98: u = (s - 68.25) / 1.75; put(s, tick(1500 + 1900 * u, .06), .12 + .1 * u, .4 * (-1) ** n, .25); put(s, taiko(46 + 30 * u, .4), .05 + .3 * u, .3 * (-1) ** n, .3); n += 1; s += .16 - .1 * u
pad(67, (45, 57, 62, 64), 1.6, .04, 1); pad(68.5, (45, 57, 61, 64), 1.6, .06, 1.2, 1.); put(68, riser(1.99, 45), .46, 0, .4)
slam(70, 1.1, 38); pad(70, D, 1.15, .07, 1.2, 1.3); [put(70 + i * .05, bell(m, 2.5), .04, (-1) ** i * .5, .9) for i, m in enumerate((74, 81, 86, 90, 93))]
for k, (ch, b) in enumerate(((F, 2), (C, 3))):
    a = 71 + 2 * k; run(a, ch, 1, .125, True); drums(a, 1, .48, True); pad(a, ch, 2.05 if not k else 1.95, .06, 1.2, 1.3); sing(a, b, high, .14); sing(a, b, horn, .15, -12); sing(a, b, lambda m, d: choir(m, d, .05, .12), .11)
slam(71, .9, 41); slam(73, .7, 36)
# the ninth
t = T(4.5); put(75, (np.sin(2 * np.pi * hz(38) * t) + .5 * np.sin(2 * np.pi * hz(45) * t + np.sin(t))) * env(t, 4.5, .5, .4), .13, 0, .4)
for i, (m, a) in enumerate(((81, 75.4), (77, 75.9), (76, 76.3), (74, 76.55), (69, 77.4), (70, 78.), (69, 78.5))): put(a, box(m + 12, 2.6), .075, .2 * np.sin(i), 1.1)
put(77.25, boom(2.6, 46), .4, 0, .4); put(77.25, choir(50, 2.2, .4, .8, 'o'), .16, 0, .9); put(77.25, choir(56, 2.2, .5, .8, 'o'), .11, .3, .9); put(76.9, sweep(1.6, 700, 1500, .5, 1, lambda u: np.sin(np.pi * u) ** 2), .05, .4, .9)
# the one behind it all
slam(80, 1.15, 32); put(80, roar(1.9, 46), .55, 0, .6); put(80, thunder(2, .8), .26, .3, .4)
for m in (50, 51, 56, 57, 62, 63): put(79.5, choir(m, 2.4, .5, .02), .07, rng.uniform(-.6, .6), .6)
put(79.5, riser(2.4, 43), .55, 0, .3)

# and what it is called
put(82.02, sweep(.5, 700, 6500, .4, 1.2, lambda u: u ** 1.6), .3, 0, .4); slam(82.5, 1.2, 38); put(82.5, bell(50, 7), .16, 0, .8); put(82.5, bell(62, 7), .1, .2, .8)
for a, ch, d in ((82.5, (50, 57, 62, 69), 2.2), (84.5, Bb, 1.7), (86, C, 1.7), (87.5, D, 2.6)): pad(a, ch, d, .066, 1.2, 1.3); [put(a, brass(m, d, .05, .5, .8), .06, (-1) ** i * .4, .5) for i, m in enumerate(ch)]; put(a, taiko(50), .4, 0, .5); put(a, boom(2.6), .3, 0, .3)
for a, m, d in ((82.5, 74, 1.), (83.5, 76, .5), (84, 77, .5), (84.5, 77, .75), (85.25, 76, .25), (85.5, 74, .5), (86, 79, 1.), (87, 76, .5), (87.5, 78, 2.4)): put(a, high(m, d), .12, .1, .5); put(a, horn(m - 12, d), .12, -.15, .5); put(a, choir(m, d, .05, .2), .09, 0, .7)
for i, m in enumerate((74, 78, 81, 86, 90, 93, 98)): put(87.5 + i * .09, bell(m, 2.6), .035, (-1) ** i * .5, .9)

# ------------------------------------------------------------------ the hall, and keeping the peaks down
d = 3.1; ir = np.stack([flt(noise(d), 140, 6500, 1) * np.exp(-T(d) * 2.1) * np.clip(T(d) / .02, 0, 1) for _ in (0, 1)], 1); ir /= np.sqrt((ir ** 2).sum(0))
mix = dry + np.stack([fftconvolve(wet[:, i], ir[:, i])[:len(dry)] for i in (0, 1)], 1) * .85
# silences are part of the music, so the hall is cut with the picture there
g = np.ones(len(mix)); s = np.arange(len(mix)) / SR
for a, b, v in ((7.76, 8.1, .12), (52., 52.35, .35), (75., 75.5, .4), (81.9, 82.03, .02)): g = np.where((s > a) & (s < b), v, g)
k = np.hanning(int(.03 * SR)); g = fftconvolve(g, k / k.sum(), 'same'); mix *= g[:, None]
mix = flt(mix, 24)[:int(END * SR)]; mix /= np.percentile(np.abs(mix), 99.7) * 1.25
e = np.maximum(1, fftconvolve(np.abs(mix).max(1), np.hanning(int(.012 * SR)) / (np.hanning(int(.012 * SR)).sum()), 'same') / .8); mix = np.tanh(mix / e[:, None] ** .7 * .98) * .93
s = s[:len(mix)]; mix *= np.clip((END - s) / 1.4, 0, 1)[:, None]
with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
lv = [20 * np.log10(np.sqrt((mix[int(a * SR):int((a + 2) * SR)] ** 2).mean()) + 1e-9) for a in range(0, 90, 2)]
print('loudness every two seconds:', ' '.join(f'{x:.0f}' for x in lv), '| peak', round(float(np.abs(mix).max()), 3))
