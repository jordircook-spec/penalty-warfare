"""The trailer's music, played by small synthesised instruments: harp, strings, flute, drum and bell.
python3 tools/trailer/music.py <seconds> <out.wav>   (needs numpy)"""
import sys, wave
import numpy as np
SR = 44100
T = float(sys.argv[1]); out = sys.argv[2]
rng = np.random.default_rng(7)
mix = np.zeros((int((T + 3) * SR), 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def put(at, x, vol=1., pan=0.):
    i = int(at * SR)
    x = x[:max(0, len(mix) - i)]
    mix[i:i + len(x), 0] += x * vol * np.cos((pan + 1) * np.pi / 4); mix[i:i + len(x), 1] += x * vol * np.sin((pan + 1) * np.pi / 4)

def harp(m, d=2.4):
    t = np.arange(int(d * SR)) / SR; f = hz(m)
    return sum(np.sin(2 * np.pi * f * k * t * (1 + .0002 * k * k)) * np.exp(-t * (1.5 + k * 1.1)) / k ** 1.35 for k in range(1, 9)) * np.minimum(1, t / .003)

def strings(m, d):
    t = np.arange(int(d * SR)) / SR; f = hz(m); y = 0
    for det in (-.06, .0, .05):
        v = f * 2 ** (det / 12) ; ph = 2 * np.pi * v * t + .12 * np.sin(2 * np.pi * 5.1 * t + det * 40)
        y = y + sum(np.sin(k * ph) / k ** 1.7 for k in range(1, 8))
    return y / 3 * np.minimum(1, t / .7) * np.minimum(1, (d - t) / .8)

def flute(m, d):
    t = np.arange(int(d * SR)) / SR; f = hz(m)
    ph = 2 * np.pi * f * t + .22 * np.minimum(1, t / .5) * np.sin(2 * np.pi * 5.4 * t)
    air = np.convolve(rng.normal(size=len(t)), np.ones(12) / 12, 'same') * .06
    return (np.sin(ph) + .28 * np.sin(2 * ph) + .08 * np.sin(3 * ph) + air) * np.minimum(1, t / .07) * np.minimum(1, (d - t) / .12)

def drum(low=52, d=1.1):
    t = np.arange(int(d * SR)) / SR
    return np.sin(2 * np.pi * (low * t + 26 * (1 - np.exp(-t * 26)) / 26)) * np.exp(-t * 5) + rng.normal(size=len(t)) * np.exp(-t * 60) * .18

def bell(m, d=4):
    t = np.arange(int(d * SR)) / SR; f = hz(m)
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in ((1, 1, 1.1), (2.01, .5, 1.8), (2.76, .35, 2.6), (5.4, .15, 5)))

beat = 60 / 88; bar = beat * 4
chords = [(50, 57, 62, 65), (46, 53, 58, 62), (53, 57, 60, 65), (48, 55, 60, 64), (50, 57, 62, 65), (55, 58, 62, 67), (46, 53, 58, 65), (48, 55, 60, 67), (50, 57, 62, 66)]
tune = {2: [(0, 69, 1.5), (1.5, 72, .5), (2, 74, 2)], 3: [(0, 72, 1), (1, 67, 1), (2, 69, 2)], 4: [(0, 74, 1.5), (1.5, 76, .5), (2, 77, 1), (3, 76, 1)], 5: [(0, 74, 2), (2, 70, 1), (3, 72, 1)],
        6: [(0, 74, 1), (1, 77, 1), (2, 81, 2)], 7: [(0, 79, 1.5), (1.5, 77, .5), (2, 76, 1), (3, 72, 1)], 8: [(0, 74, 4)]}
bars = int(np.ceil(T / bar))
for b in range(bars):
    last = b >= bars - 2
    n = 8 if last else b % 8
    ch, at = chords[n], b * bar
    grow = min(1, .45 + b / bars * .8)
    for i, m in enumerate(ch): put(at, strings(m, bar + .7), .05 * grow, (-.5, .4, -.2, .5)[i])
    put(at, strings(ch[0] - 12, bar + .5), .09 * grow)
    if not (last and b == bars - 1):
        for k, i in enumerate((0, 2, 1, 3, 2, 3, 1, 2)): put(at + k * beat / 2, harp(ch[i] + 12), .11 if k % 4 else .15, .35 * np.sin(k))
    if b >= 2 and not (last and b == bars - 1):
        for k, v in ((0, 1), (2, .6), (2.5, .45)) + (((3.5, .5),) if b % 2 else ()): put(at + k * beat, drum(), .34 * v * grow)
    if b % 4 == 0: put(at, bell(ch[2] + 12), .05, .2)
    if b >= 2 or last:
        for a, m, d in tune.get(8 if last and b == bars - 2 else n if not last else -1, []): put(at + a * beat, flute(m, d * beat * .96), .085, -.15)
# a small hall: a few decaying echoes with the top softened
wet = np.zeros_like(mix)
for d, g in ((.031, .3), (.047, .26), (.071, .22), (.113, .18), (.167, .14), (.241, .1), (.353, .07)):
    k = int(d * SR); wet[k:, 0] += mix[:-k, 1] * g; wet[k:, 1] += mix[:-k, 0] * g
k = np.hanning(15); k /= k.sum()
mix += np.stack([np.convolve(wet[:, i], k, 'same') for i in (0, 1)], 1)
mix = mix[:int(T * SR)]; t = np.arange(len(mix)) / SR
mix *= (np.minimum(1, t / .4) * np.minimum(1, (T - t) / 1.6))[:, None]
mix = np.tanh(mix / np.abs(mix).max() * 1.15) * .86
with wave.open(out, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
