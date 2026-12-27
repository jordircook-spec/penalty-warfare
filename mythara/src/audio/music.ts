/** Quiet music, composed as it plays: a mood gives the chords and the pace, and a seeded phrase is stated, answered and brought back. */
export interface Mood { bpm: number; root: number; scale: number[]; chords: number[][]; harp: number; pad: number; lead: 'flute' | 'bell' | 'low' | null; drum: number }
const DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], PHRYG = [0, 1, 4, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11]
// chords are steps of the scale, one a bar
const ii = (...d: number[]) => d.map((x) => [x, x + 2, x + 4])
export const MOODS: Record<string, Mood> = {
  hearth: { bpm: 72, root: 53, scale: MAJOR, chords: ii(0, 4, 5, 3, 0, 2, 3, 4), harp: 1, pad: .8, lead: 'flute', drum: 0 },
  wilds: { bpm: 80, root: 50, scale: DORIAN, chords: ii(0, 3, 6, 0, 0, 2, 3, 6), harp: 1, pad: .7, lead: 'flute', drum: 0 },
  forge: { bpm: 84, root: 48, scale: MINOR, chords: ii(0, 0, 5, 6, 0, 3, 5, 4), harp: .7, pad: .8, lead: 'low', drum: .5 },
  road: { bpm: 76, root: 52, scale: LYDIAN, chords: ii(0, 1, 5, 4, 0, 1, 3, 4), harp: .9, pad: .9, lead: 'bell', drum: 0 },
  battle: { bpm: 104, root: 45, scale: MINOR, chords: ii(0, 0, 5, 6, 0, 3, 5, 6), harp: .8, pad: 1, lead: 'low', drum: 1 },
  deep: { bpm: 60, root: 45, scale: PHRYG, chords: ii(0, 1, 0, 6, 0, 3, 1, 0), harp: .5, pad: 1, lead: 'bell', drum: .3 },
}
const PLAYS = 32, RESTS = 6 // bars of music, then bars of quiet
let ctx: AudioContext | null = null, out: GainNode | null = null, bus: GainNode | null = null, send: GainNode | null = null
let level = 0, mood = '', next = 0, bar = 0, phrase: [number, number, number][] = [], timer = 0

const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
const note = (m: Mood, step: number, up = 0) => m.root + up + m.scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7)
function voice(f: number, t: number, d: number, peak: number, type: OscillatorType, a: number, r: number, wet = .5) {
  const o = ctx!.createOscillator(), g = ctx!.createGain()
  o.type = type; o.frequency.value = f
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, Math.max(t + a, t + d - r)); g.gain.setTargetAtTime(0, Math.max(t + a, t + d - r), r / 3)
  o.connect(g); g.connect(bus!)
  if (wet) { const s = ctx!.createGain(); s.gain.value = wet; g.connect(s); s.connect(send!) }
  o.start(t); o.stop(t + d + r)
  return o
}
const pluck = (f: number, t: number, p: number) => { for (const [k, a, d] of [[1, 1, 1.9], [2, .4, 1], [3, .16, .6]]) { const o = ctx!.createOscillator(), g = ctx!.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p * a, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(bus!); g.connect(send!); o.start(t); o.stop(t + d + .02) } }
function lead(kind: string, f: number, t: number, d: number) {
  if (kind === 'bell') { pluck(f * 2, t, .035); return }
  const o = voice(f, t, d, kind === 'low' ? .035 : .042, kind === 'low' ? 'triangle' : 'sine', .07, .16, .8), l = ctx!.createOscillator(), lg = ctx!.createGain()
  l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .006, t + .5); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + d + .3)
}
function thump(t: number, p: number) { const o = ctx!.createOscillator(), g = ctx!.createGain(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(46, t + .16); g.gain.setValueAtTime(p, t); g.gain.exponentialRampToValueAtTime(.0001, t + .6); o.connect(g); g.connect(bus!); o.start(t); o.stop(t + .65) }
/** two bars of tune, kept to the chord on the strong beats */
function compose(seed: number) {
  const out: [number, number, number][] = []
  let at = 0, step = 7 + Math.floor(rnd(seed) * 3), k = 1
  while (at < 8) { const len = [1, 1, 2, 1.5, .5, 3][Math.floor(rnd(seed + k * 3) * 6)], d = Math.min(len, 8 - at); if (rnd(seed + k * 5) > .16) out.push([at, step, d]); step = Math.max(4, Math.min(12, step + [-2, -1, -1, 1, 1, 2, 3][Math.floor(rnd(seed + k * 7) * 7)])); at += d; k++ }
  return out
}
function playBar(t: number) {
  const m = MOODS[mood], beat = 60 / m.bpm, i = bar % (PLAYS + RESTS), part = Math.floor(i / 8) % 4, ch = m.chords[i % 8]
  if (i === 0) phrase = compose(Math.floor(Math.random() * 1e6))
  if (i < PLAYS) {
    const shape = i < 2 ? .5 : i > PLAYS - 3 ? .55 : 1
    for (const s of ch) voice(hz(note(m, s)), t, beat * 4.1, .017 * m.pad * shape, 'triangle', beat * .8, beat * .9, .7)
    voice(hz(note(m, ch[0], -12)), t, beat * 4, .038 * m.pad * shape, 'sine', beat * .3, beat * .6, .2)
    const order = part % 2 ? [0, 2, 1, 2, 3, 2, 1, 2] : [0, 1, 2, 3, 2, 1, 2, 1], steps = [ch[0], ch[1], ch[2], ch[0] + 7]
    order.forEach((n, k) => { if ((part || k % 2 === 0) && rnd(bar * 9 + k) > .1) pluck(hz(note(m, steps[n], 12)), t + k * beat / 2 + rnd(bar + k) * .012, .034 * m.harp * shape * (k % 4 ? .72 : 1)) })
    // stated, answered a step lower, left out, brought back
    if (m.lead && part !== 0 && !(part === 2 && i % 8 < 4)) for (const [at, s, d] of phrase) if (Math.floor(at / 4) === i % 2) { const strong = at % 2 === 0; let st = s + (i % 8 >= 4 ? -1 : 0); if (strong) while (![0, 2, 4].includes((((st - ch[0]) % 7) + 7) % 7)) st--; lead(m.lead, hz(note(m, st, m.lead === 'low' ? 0 : 12)), t + (at % 4) * beat, d * beat * .95) }
    if (m.drum && i >= 4) for (const [k, p] of m.drum >= 1 ? [[0, 1], [1.5, .5], [2, .75], [3, .4], [3.5, .5]] : [[0, 1], [2.5, .5]]) thump(t + k * beat, .11 * m.drum * p)
  }
  bar++
  return beat * 4
}
function pump() { if (!ctx || !mood || level <= 0) return; if (next < ctx.currentTime - .5) next = ctx.currentTime + .1; while (next < ctx.currentTime + 1.6) next += playBar(next) }
function start() {
  if (!ctx || !mood || level <= 0) return
  // each mood has a bus of its own, so the old one can fade while the new one begins
  if (bus) { const b = bus, s = send!; b.gain.setTargetAtTime(0, ctx.currentTime, .5); s.gain.setTargetAtTime(0, ctx.currentTime, .5); setTimeout(() => { b.disconnect(); s.disconnect() }, 5000) }
  bus = ctx.createGain(); bus.connect(out!)
  send = ctx.createGain(); send.gain.value = .5
  for (const [d, g] of [[.31, .34], [.47, .28]]) { const l = ctx.createDelay(1), f = ctx.createGain(), w = ctx.createBiquadFilter(); l.delayTime.value = d; f.gain.value = g; w.type = 'lowpass'; w.frequency.value = 2200; send.connect(l); l.connect(w); w.connect(f); f.connect(l); w.connect(out!) }
  bar = 0; next = ctx.currentTime + .15
  pump()
  if (!timer) timer = window.setInterval(pump, 500)
}
/** hands over the page's one audio engine, once the browser allows sound */
export function attach(c: AudioContext, to: AudioNode) { if (ctx) return; ctx = c; out = c.createGain(); out.gain.value = level; out.connect(to); start() }
export function setMusic(v: number) { const was = level; level = v * 1.6; if (ctx && out) out.gain.setTargetAtTime(level, ctx.currentTime, .15); if (was <= 0 && v > 0) start() }
export function setMood(m: string) { if (m === mood || !(m in MOODS)) return; mood = m; start() }
