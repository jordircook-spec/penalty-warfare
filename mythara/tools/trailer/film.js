/** The film. film.html?shape=phone|pc&art=<folder>&work=<folder>&scale=1 then await seek(seconds) for any moment of it. */
import { chain, Film, move, size, spin } from './engine.js'
const ask = new URLSearchParams(location.search), phone = ask.get('shape') !== 'pc', scale = +(ask.get('scale') ?? 1)
const W = phone ? 1080 : 1920, H = phone ? 1920 : 1080, ART = ask.get('art'), WORK = ask.get('work')
const $ = (s) => document.querySelector(s)
document.documentElement.style.setProperty('--w', `${W}px`); document.documentElement.style.setProperty('--h', `${H}px`)
const cv = $('canvas'); cv.width = W * scale; cv.height = H * scale
const film = new Film(cv, ART, phone ? 'tall' : 'wide')
if (ask.get('draft')) { const load = film.load.bind(film); film.load = async (k) => { if (film.pics[k]) return; try { await load(k) } catch { const d = k.startsWith('arms/') ? 'arms/firstlight' : k.startsWith('cast/') ? 'cast/barrow_lich' : 'hearthmere'; if (d === k) throw new Error(`no ${k}`); console.warn(`stand-in for ${k}`); await film.load(d); film.pics[k] = film.pics[d] } } }
const facts = await (await fetch(`${WORK}/facts.json`)).json()

// ---------------------------------------------------------------- small sums
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, u) => a + (b - a) * u
const ramp = (t, a, b) => clamp((t - a) / (b - a)), soft = (u) => u * u * (3 - 2 * u), out = (u) => 1 - (1 - u) ** 3, inn = (u) => u ** 3, slam = (u) => 1 - 2 ** (-10 * u)
const rnd = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7 + 17) * 43758.5453; return x - Math.floor(x) }
const wob = (t, k = 0) => Math.sin(t * 1.7 + k) * .5 + Math.sin(t * 2.9 + k * 2.3) * .3 + Math.sin(t * 5.3 + k * 1.1) * .2
const flick = (t, k = 0) => .82 + .18 * wob(t * 4, k) + .1 * (rnd(Math.floor(t * 15), k) - .5)
const hit = (t, at, d = .5) => (t < at ? 0 : Math.exp(-(t - at) / (d / 3)))
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), hue = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2)

// ---------------------------------------------------------------- words
const cues = []
/** a line of words: from, until, the words, and how */
const say = (at, to, text, o = {}) => cues.push({ at, to, text, y: .7, px: phone ? 74 : 72, how: 'rise', cls: '', ...o })
function words(t) {
  for (const c of cues) {
    const live = t >= c.at - .02 && t < c.to + (c.how === 'hit' ? .12 : .45)
    if (!live) { if (c.el) { c.el.remove(); c.el = null } continue }
    if (!c.el) {
      c.el = document.createElement('div'); c.el.className = `line ${c.cls} ${c.how === 'hit' ? 'hit' : ''}`; c.el.style.fontSize = `${c.px}px`; c.el.style.top = `${c.y * 100}%`; if (c.track) c.el.style.letterSpacing = `${c.track}em`
      let n = 0; for (const w of c.text.split(' ')) { const u = document.createElement('u'); for (const ch of w) { const i = document.createElement('i'); i.textContent = ch; i.dataset.n = n++; u.append(i) } c.el.append(u, ' ') } c.n = n; $('#words').append(c.el)
    }
    const s = t - c.at, end = t - c.to
    if (c.how === 'hit') { const k = slam(clamp(s / .22)); c.el.style.transform = `translateY(-50%) scale(${lerp(1.9, 1, k) + s * .05})`; c.el.style.opacity = clamp(s / .06) * (1 - clamp(end / .1)); c.el.style.filter = `blur(${(1 - k) * 14}px)`; continue }
    c.el.style.transform = `translateY(-50%) scale(${1 + s * .012})`
    const span = Math.min(.9, c.n * .035)
    for (const i of c.el.querySelectorAll('i')) {
      const n = +i.dataset.n / Math.max(1, c.n - 1), a = out(clamp((s - n * span) / .55)), z = clamp((end - n * .12) / .33)
      i.style.opacity = a * (1 - z); i.style.filter = a < 1 || z ? `blur(${(1 - a) * 12 + z * 9}px)` : 'none'; i.style.transform = `translateY(${(1 - a) * .32 - z * .12}em)`
    }
  }
}

// ---------------------------------------------------------------- the game, playing in a frame
const frames = {}
const waits = []
function show(id, clip, t, o) {
  let f = frames[id]
  if (!f) { f = frames[id] = document.createElement('div'); f.className = 'frame'; f.append(document.createElement('img')); $('#play').append(f) }
  const w = o.w ?? (phone ? 690 : 1200), h = phone ? w * 800 / 390 : w * 765 / 1360
  f.style.cssText = `width:${w}px;height:${h}px;margin:${-h / 2}px 0 0 ${-w / 2}px;border-radius:${phone ? 64 : 12}px;--b:${phone ? 15 : 9};--g:${(o.glare ?? 0) * 100}%;opacity:${o.a ?? 1};z-index:${o.z ?? 1};filter:brightness(${o.lit ?? 1}) blur(${o.blur ?? 0}px);transform:translate3d(${o.x ?? 0}px,${o.y ?? 0}px,${o.d ?? 0}px) rotateX(${o.rx ?? 0}deg) rotateY(${o.ry ?? 0}deg) rotateZ(${o.rz ?? 0}deg)`
  f.dataset.on = seekNo
  const n = Math.max(0, Math.min((o.n ?? 999), Math.floor(t * 30 + .01))), src = `${WORK}/play/${phone ? 'phone' : 'pc'}/${clip}/${String(n).padStart(3, '0')}.jpg`, img = f.firstChild
  if (img.dataset.src !== src) { img.dataset.src = src; img.src = src; waits.push(img.decode().catch(() => { throw new Error(`no frame ${src}`) })) }
}

// ---------------------------------------------------------------- scenery
const near = (k) => film.pics[k].near
/** a region or a hall, with a camera inside it. Distances are in the scene's own metres. */
function place(k, c = {}, o = {}) {
  film.begin({ tan: film.tanOf(k), zoom: (c.zoom ?? 1.06), x: c.x, y: c.y, z: -(c.go ?? 0), yaw: c.yaw, pitch: c.pitch, roll: c.roll, clear: o.sky })
  film.mesh(k, k === 'cinderforge' ? { ...o, glowC: [1, .4, .09] } : o) // lava is so bright it renders white, and white lava looks like milk
}
/** a camera for figures alone. They are about three high and stand at the middle. */
const studio = (c = {}) => film.begin({ tan: phone ? [.34, .34 * H / W] : [.34 * W / H, .34], ...c, z: c.z ?? 6 })
const tall = (k) => { const m = film.pics[k]; return m.tan[1] * (m.near + m.far) / 2 }
/** one of the cast or an object, made to stand `high` tall at a place */
function figure(k, high, at, turn, o = {}) { film.mesh(k, { ...o, model: chain(move(...at), spin(turn[1] ?? 0, 'y'), spin(turn[0] ?? 0, 'x'), spin(turn[2] ?? 0, 'z'), size(high / 2 / tall(k))) }) }
/** things that drift in the air: embers rise, snow falls, dust hangs */
function drift(t, n, how, c, o = {}) {
  const l = [], b = o.box ?? [9, 6, 14], v = { embers: [.25, .9, .1], snow: [-.5, -1.1, .2], dust: [.08, .03, .02], ash: [.3, -.35, .1] }[how]
  for (let i = 0; i < n; i++) {
    const w = (a, k) => { const s = b[k], x = rnd(i, k) * s + v[k] * (t + 20) * (.6 + rnd(i, k + 5) * .8) + Math.sin(t * (.6 + rnd(i, 9)) + i) * .15; return ((x % s) + s) % s - s / 2 }
    const z = -(o.from ?? 1) - ((rnd(i, 2) * b[2] + v[2] * t) % b[2])
    l.push([w(0, 0) + (o.x ?? 0), w(1, 1) + (o.y ?? 0), z, (o.size ?? .012) * (.5 + rnd(i, 7) * 1.3), ...c, (how === 'embers' ? .4 + .6 * rnd(i, Math.floor(t * 9)) : .7) * (o.a ?? 1) * (.4 + rnd(i, 8))])
  }
  film.dots(l)
}
/** a line of light between points, up to a fraction of its length */
function streak(p, q, a, b, n, sz, c, k = 1) { const l = []; for (let i = 0; i < n; i++) { const u = lerp(a, b, i / (n - 1)); l.push([lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u), sz * (.15 + .85 * i / n), ...c, k * (i / n) ** 1.6]) } film.dots(l) }
/** sparks thrown out from a point */
function burst(at, s, n, c, o = {}) { if (s < 0 || s > (o.life ?? 1.4)) return; const l = []; for (let i = 0; i < n; i++) { const a = rnd(i, 1) * 6.283, e = (rnd(i, 2) - (o.up ?? .3)) * 2.2, v = (o.v ?? 3) * (.3 + rnd(i, 3)), r = v * (1 - Math.exp(-s * 2.6)) / 2.6; l.push([at[0] + Math.cos(a) * Math.cos(e) * r, at[1] + Math.sin(e + .6) * r - (o.g ?? 1.2) * s * s, at[2] + Math.sin(a) * Math.cos(e) * r, (o.size ?? .03) * (.4 + rnd(i, 4)), ...c, (o.k ?? 1.6) * Math.exp(-s * (2 + rnd(i, 5) * 3))]) } film.dots(l) }
const shake = (t, k) => ({ x: wob(t * 19, 1) * k, y: wob(t * 23, 4) * k, roll: wob(t * 17, 7) * k * .12 })
const NIGHT = [.16, .2, .38], GOLD = [1, .72, .3], VIOLET = [.62, .34, 1], GREEN = [.3, 1, .45], ICE = [.55, .85, 1], FIRE = [1, .42, .1]

// ---------------------------------------------------------------- the shots: from, until, what the camera sees (t is seconds into the shot, u how far through)
const shots = []
const shot = (at, to, need, f) => shots.push({ at, to, need, f })

// I. what happened
shot(0, 5, ['crypt'], (t) => {
  const k = near('crypt'), g = soft(ramp(t, .5, 2.6)), f = flick(t)
  place('crypt', { go: k * lerp(-.02, .34, t / 5), x: wob(t * .3) * .05, y: .06, zoom: 1.07 }, { tint: [.19 * g, .23 * g, .25 * g], glow: 1.6 * g * f, glowC: [.6, 1, .7], lamps: [{ at: [.7, -.2, -k * 1.1 - t * .5], c: [.5 * g * f, 1.9 * g * f, 1 * g * f], r: k * .7 }], fog: [.006, .02, .018, .03], fogAt: k })
  drift(t, 170, 'dust', [.5, .9, .7], { from: 1.2, a: .5 * g }); return { bloom: .5, fade: ramp(t, .2, 1.6), vig: 1 }
})
say(1.2, 4.3, 'Forty kings are buried here.', { y: .72 })
shot(5, 8, ['crypt'], (t) => {
  const k = near('crypt'), f = flick(t, 3)
  place('crypt', { go: k * .3 + t * .12, x: lerp(-.55, .35, soft(t / 3)), y: -.12, yaw: lerp(-.14, .06, soft(t / 3)), zoom: 1.5 }, { tint: [.13, .16, .18], glow: 1.35 * f, glowC: [.6, 1, .7], lamps: [{ at: [lerp(-2.4, 2.2, t / 3), .3, -k * 1.5], c: [.6 * f, 2.6 * f, 1.3 * f], r: k * .5 }], fog: [.004, .016, .014, .05], fogAt: k })
  drift(t + 5, 150, 'dust', [.5, .9, .7], { from: 1, a: .5 }); return { bloom: .5, vig: 1.1, fade: 1 - ramp(t, 2.75, 3) }
})
say(5.3, 7.5, 'There are forty-one graves.', { y: .72 })
shot(8, 11.5, ['cast/barrow_lich'], (t) => {
  const on = hit(t, 1.5, 3), open = soft(ramp(t, .25, 1.1)) * (t > .62 && t < .74 ? .2 : 1), e = ramp(t, 1.5, 1.7)
  studio({ z: t < 1.5 ? lerp(3, 2.3, t / 1.5) : lerp(3.9, 3.3, soft((t - 1.5) / 2)), y: t < 1.5 ? .85 : lerp(.3, .45, soft((t - 1.5) / 2)), x: -.05 + shake(t, .02 * on).x, clear: [.0015, .003, .003] })
  figure('cast/barrow_lich', 3.1, [0, 0, 0], [0, lerp(-.3, .12, soft(t / 3.5)), 0], { tint: [.02 + .1 * e, .03 + .14 * e, .03 + .13 * e], glow: open * (e ? 1.1 : 2.2), glowC: [.4, 1, .55], only: e ? undefined : [-.12, .78, 0, .125], dark: 1 - e, rim: e * (.5 + on), rimC: [.2, 1, .5], lamps: [{ at: [-1, .4, 1.3], c: [e * .5, e * 2.6 * flick(t), e], r: 1.2 }], deep: 1.2 })
  drift(t, 90, 'embers', [.3, 1, .5], { from: -2, box: [5, 5, 5], a: e * .9, size: .02 }); return { bloom: .55, vig: 1, ab: .004 + on * .03, flash: [.55, 1, .75, on * .5 * (t < 1.7)], fade: 1 - ramp(t, 3.3, 3.5) }
})
say(8.3, 9.4, 'The last one is scratched', { y: .76, px: phone ? 66 : 62 })
say(9.5, 11.1, 'from the inside.', { y: .76, cls: 'gold', px: phone ? 92 : 92 })

/** the break in the sky, far off, opening: a crack with smaller ones running from it */
const CRACK = (() => {
  const grow = (P, n, k) => { for (let j = 0; j < n; j++) { P = P.flatMap((a, i) => { const b = P[i + 1]; if (!b) return [a]; const h = rnd(i * 7 + j * 31, k) - .5, d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a, [(a[0] + b[0]) / 2 + (b[1] - a[1]) / d * h * d * .55, (a[1] + b[1]) / 2 - (b[0] - a[0]) / d * h * d * .55]] }) } return P }
  const main = grow([[-17, 58], [-9, 38], [-4, 22], [1, 9], [3, -3]], 5, 1), all = [{ P: main, at: 0, w: 1 }]
  for (let i = 0; i < 9; i++) { const k = Math.floor(20 + i * 11.4), [x, y] = main[k], s = i % 2 ? 1 : -1, d = 5 + rnd(i, 4) * 9; all.push({ P: grow([[x, y], [x + s * d * .6, y - d * .25], [x + s * d, y - d * .8 * rnd(i, 5) - 1]], 4, i + 2), at: k / main.length, w: .5 }) }
  return all
})()
function broken(t, open, k = 1, far = 60) {
  const l = [], S = far / 60
  for (const { P, at, w } of CRACK) P.forEach(([x, y], i) => {
    const u = w === 1 ? i / P.length : at + i / P.length * .35; if (u > open) return
    const q = P[i + 1] ?? [x, y], thin = w === 1 ? 1.15 - .8 * u : .5 * (1 - i / P.length) + .12
    for (let j = 0; j < 4; j++) { const X = lerp(x, q[0], j / 4), Y = lerp(y, q[1], j / 4); l.push([X * S, Y * S, -58 * S, 1.7 * S * thin * (.85 + .15 * wob(t * 5, i)), ...VIOLET, .16 * k], [X * S, Y * S, -57.9 * S, .42 * S * thin, 1, .93, 1, .9 * k]) }
  })
  film.dots(l)
}
shot(11.5, 15.5, ['rift'], (t) => {
  const z = near('rift'), a = hit(t, 0, .9), b = hit(t, 1.5, .8), c = hit(t, 2.5, .6), l = a + b * .9 + c * .7
  place('rift', { go: z * lerp(0, .32, soft(t / 4)), y: lerp(-.1, .35, t / 4), pitch: lerp(-.02, .1, soft(t / 4)), zoom: 1.12, ...shake(t, .05 * l) }, { tint: add([.3, .27, .5], [1.6, 1.4, 2.4], l), glow: 1 + l, glowC: [.9, .6, 1.3], lamps: [{ at: [-2, 6, -14], c: add([.8, .4, 2], [5, 4, 9], l), r: 9 }], fog: [.05, .02, .1, .012], fogAt: z })
  broken(t, out(ramp(t, .1, 1.6)), 1 + l, film.pics.rift.far)
  for (let i = 0; i < 16; i++) { const s = t - .5 - i * .19, u = s / 1.5; if (u > 0 && u < 1.15) streak([(rnd(i) - .5) * 2, 5.5 + rnd(i, 1) * 2.5, -13], [(rnd(i, 2) - .5) * 17, -1.5 + rnd(i, 3) * 3, -6.5 - rnd(i, 4) * 5], Math.max(0, u - .2), Math.min(1, u), 34, .11, i % 3 ? [1, .92, .8] : ICE, 1.5) }
  drift(t, 120, 'ash', VIOLET, { from: 1.5, a: .7 }); return { bloom: .55, ab: .004 + l * .02, flash: [.85, .8, 1, clamp(a * .9 * (t < .25) + c * .25 * (t < 2.6))], vig: .9, fade: 1 - ramp(t, 3.85, 4) }
})
say(11.9, 13.2, 'Four hundred years ago', { y: .74, px: phone ? 68 : 64 })
say(13.4, 15.1, 'the sky broke.', { y: .74, px: phone ? 104 : 104 })
/** three kingdoms, each going dark */
const fading = [['shattered', 15.5, 16.75, .08], ['barrows', 16.75, 18, -.08], ['frostveil', 18, 19.5, .05]]
fading.forEach(([k, a, b, yaw], i) => shot(a, b, [k], (t) => {
  const z = near(k), d = b - a, off = soft(ramp(t, d * .42, d * .72)), f = off < 1 && off > 0 ? .6 + .4 * rnd(Math.floor(t * 24)) : 1
  place(k, { go: z * (.06 + t * .14), yaw: yaw * (phone ? .3 : 1) * (1 - t / d), x: yaw * (phone ? 1.2 : 3) * (t / d - .5), zoom: 1.12 }, { tint: [lerp(.75, .1, off), lerp(.72, .12, off), lerp(.8, .2, off)], sat: lerp(.85, .12, off), glow: (1 - off) * 1.3 * f, fog: [.03, .035, .06, .012 + off * .02], fogAt: z })
  drift(t + i * 3, 130, i === 2 ? 'snow' : 'ash', [.6, .65, .8], { from: 1.2, a: .6 }); return { bloom: .4, vig: 1, fade: (i === 2 ? 1 - ramp(t, 1.2, 1.5) : 1) * lerp(1, .8, off) }
}))
say(15.9, 19, 'And the kingdoms were forgotten.', { y: .72 })

// the barley
const FIELD = phone ? [.6, -1.35, -8.6] : [2.3, -1.3, -8.8]
shot(19.5, 24, ['hearthmere'], (t) => {
  const z = near('hearthmere'), hitAt = 2.5, u = inn(ramp(t, .9, hitAt)) * .6 + ramp(t, .9, hitAt) * .4, from = [phone ? -9 : -24, 17, -52], s = from.map((x, i) => lerp(x, FIELD[i], u)), b = hit(t, hitAt, 1.1), after = t > hitAt, fly = t > .9 && !after, n = soft(ramp(t, 0, .7))
  const L = after ? { at: add(FIELD, [0, .5, 0]), c: [6 * b + 1.7 * flick(t), 5 * b + 1.35 * flick(t), 3.4 * b + .75], r: 3 + b * 6 } : { at: add(s, [0, 0, 2]), c: fly ? [3.4 * u, 3.4 * u, 4.4 * u] : [0, 0, 0], r: 6 + u * 5 }
  place('hearthmere', { go: z * lerp(0, .17, soft(t / 4.5)), y: lerp(.3, .05, soft(t / 4.5)), zoom: 1.08, ...shake(t, .08 * b) }, { tint: NIGHT.map((x) => x * n), glow: .9 * n, glowC: [1, .75, .4], lamps: [L], fog: [.012, .018, .05, .02], fogAt: z, sat: .85 })
  const stars = []; for (let i = 0; i < 140; i++) stars.push([(rnd(i) - .5) * 120, 6 + rnd(i, 1) * 44, -60.5, .1 + rnd(i, 2) ** 4 * .4, .8, .88, 1, (.35 + .5 * rnd(i, 3)) * n]); film.dots(stars)
  if (fly) { const back = Math.max(0, u - .2); streak(from, FIELD, back, u, 60, .28 + (1 - u) * .5, [1, .9, .7], 1.2); film.dots([[...s, 1.1, 1, .85, .55, .8], [...s, .3, 1, 1, 1, 2]]) }
  if (after) { burst(FIELD, t - hitAt, 170, [1, .85, .5], { v: 6, size: .06, life: 2, up: .15 }); film.dots([[...add(FIELD, [0, .12, 0]), .8, 1, .8, .45, .5 + b], [...add(FIELD, [0, .1, 0]), .16, 1, 1, .9, 2.4]]); const r = (t - hitAt) * 7, ring = []; if (r < 9) for (let i = 0; i < 120; i++) ring.push([FIELD[0] + Math.cos(i / 19.1) * r, FIELD[1] + .1, FIELD[2] + Math.sin(i / 19.1) * r * .8, .14, 1, .85, .5, .6 * (1 - r / 9)]); film.dots(ring) }
  drift(t, 80, 'dust', GOLD, { from: 1.5, a: after ? .9 : .3 }); return { bloom: .5, vig: .95, ab: .004 + b * .025, flash: [1, .95, .85, after ? clamp(hit(t, hitAt, .35)) * .95 : 0], fade: ramp(t, 0, .4) }
})
say(19.9, 21.5, 'Last night, a piece of it', { y: phone ? .2 : .2, px: phone ? 66 : 62 })
say(22.3, 23.8, 'landed in your barley.', { y: phone ? .2 : .2, px: phone ? 78 : 80, cls: 'gold' })

// II. what you do about it
const HERO = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `cast/hero_${i}`)
shot(24, 26, HERO, (t) => {
  const u = t / 2, g = out(ramp(t, .1, 1.2)), w = phone ? 1.25 : 1.7
  studio({ z: lerp(5.2, 4.3, soft(u)), y: -.1, x: lerp(-.5, .5, u), clear: [.004, .004, .008] })
  HERO.map((k, i) => ({ k, i, x: (i - 3.5) * w, z: -Math.abs(i - 3.5) * .55 - 1 })).sort((a, b) => a.z - b.z).forEach(({ k, i, x, z }) => { const d = Math.abs(x - lerp(-w * 4, w * 4, u)), l = Math.exp(-d * d * .16) * g; figure(k, 2.9, [x, 0, z], [0, (3.5 - i) * .09, 0], { tint: [.03 + l * .5, .03 + l * .45, .05 + l * .4], rim: .25 + l * .9, rimC: GOLD, glow: .8, lamps: [{ at: [x, -1.4, z + 1.6], c: [2.4 * l, 1.8 * l, .9 * l], r: 1.6 }] }) })
  drift(t, 120, 'embers', GOLD, { from: -1, box: [10, 6, 5], size: .022 }); return { bloom: .45, vig: 1, zoom: ramp(t, 1.8, 2) * .14, flash: [1, .9, .7, inn(ramp(t, 1.75, 2)) * .85] }
})
say(24.15, 25.75, 'You picked it up.', { y: phone ? .8 : .8, px: phone ? 92 : 92 })

/** a word with the thing itself thrown at you */
function verb(at, k, word, goods, c, c2) {
  shot(at, at + 1, [k, ...goods.map((g) => `arms/${g}`)], (t) => {
    const z = near(k), b = hit(t, 0, .4), s = shake(t, .06 * b)
    place(k, { go: z * (.1 + .28 * out(t)), yaw: lerp(.2, 0, slam(clamp(t * 1.6))) * (c2 ? -1 : 1), zoom: 1.12, ...s }, { tint: [.55, .5, .5], glow: 1.4, lamps: [{ at: [0, 0, -z * 1.4], c: c.map((x) => x * (1.2 + 3 * b)), r: z }], fog: [.02, .015, .015, .015], fogAt: z })
    goods.forEach((g, i) => { const q = clamp((t * 1.15 + i * .05)), a = rnd(i, at) * 6.28 + i * 2.1, r = lerp(.1, 1.15, out(q)), n = i === 0; figure(`arms/${g}`, n ? .95 : .55, n ? [0, phone ? .28 : .12, -lerp(4.4, 2.5, out(q))] : [Math.cos(a) * r * (phone ? .75 : 1.5), Math.sin(a) * r * .9 + .1, -lerp(5.5, 1.9, q)], [wob(t, i) * .3, lerp(-1.1, .5, q) * (i % 2 ? 1 : -1), (i % 2 ? 1 : -1) * q * .9], { tint: [1, .97, .92], glow: .7, rim: .5, rimC: c, deep: 4, lamps: [{ at: [0, 1, -1.5], c: c.map((x) => x * 1.3), r: 2 }] }) })
    burst([0, 0, -3], t, 90, c, { v: 5, size: .035 }); return { bloom: .45, ab: .005 + .03 * b, zoom: hit(t, 0, .2) * .12, flash: [1, .9, .75, hit(t, 0, .16) * .6], vig: .85 }
  })
  say(at + .02, at + .95, word, { how: 'hit', y: phone ? .76 : .8, px: phone ? 220 : 210 })
}
verb(26, 'highlands', 'MINE', ['mithril_ore', 'ruby', 'gold_ore', 'iron_ore', 'diamond', 'sapphire'], ICE)
verb(27, 'cinderforge', 'FORGE', ['mithril_platebody', 'mithril_bar', 'steel_sword', 'gold_bar', 'bronze_bar'], FIRE, 1)
verb(28, 'gloomdeep', 'BREW', ['luck_potion', 'attack_potion', 'dragon_scale', 'star_fragment', 'salmon'], VIOLET)
verb(29, 'sunscar', 'HUNT', ['dragon_helm', 'storm_core', 'shark', 'casket_4', 'ruby_ring'], GOLD, 1)

/** the game itself, over one of its places */
function playing(at, to, k, clip, big, small, o = {}) {
  shot(at, to, [k], (t) => {
    const d = to - at, z = near(k), b = hit(t, 0, .3), g = out(clamp(t / .5)), left = o.left ? -1 : 1, leave = inn(ramp(t, d - .22, d))
    place(k, { go: z * (.05 + t * .05), yaw: left * .05, x: left * t * .06, zoom: 1.14 }, { tint: [.2, .19, .22], glow: .7, sat: .8, fog: [.02, .018, .025, .02], fogAt: z })
    drift(t, 90, 'embers', o.c ?? GOLD, { from: 1.2, a: .7 })
    show('a', clip, t + (o.skip ?? 0), { n: o.n, x: phone ? left * lerp(260, 0, g) : left * lerp(700, 415, g) - left * leave * 200, y: phone ? lerp(260, 96, g) - leave * 120 : 0, d: lerp(-900, 0, g) + t * 40, ry: left * (phone ? lerp(-38, -7, g) + t * 3 : lerp(-46, -13, g) + t * 2.4), rx: phone ? 5 : 3, rz: left * (phone ? 1.4 : .8), a: clamp(t / .12) * (1 - leave), glare: 1.2 - t * .8, lit: 1.08 })
    return { bloom: .4, ab: .004 + b * .02, zoom: hit(t, 0, .16) * .1, flash: [1, .9, .75, hit(t, 0, .12) * .35] }
  })
  const x = phone ? {} : { side: o.left ? 1 : -1, tight: 1 }
  say(at + .15, to - .2, big, { y: phone ? .075 : .42, px: phone ? Math.min(84, 1640 / big.length) : Math.min(76, 1250 / big.length), cls: 'gold', ...x }); if (small) say(at + .35, to - .2, small, { y: phone ? .128 : .56, px: phone ? 46 : 40, cls: 'small', ...x })
}
playing(30, 32.5, 'cinderforge', 'craft', `${facts.skills} skills`, 'Each with its own mastery')
playing(32.5, 35, 'highlands', 'map', `${facts.regions} lands`, `and ${facts.secrets} places nobody told you about`, { left: 1 })
playing(35, 38, 'gloomdeep', 'plan', 'Want it? Plan it.', 'Every step worked out, then done for you')
const GOODS = ['iron_ore', 'mithril_ore', 'gold_ore', 'sapphire', 'ruby', 'diamond', 'mithril_bar', 'gold_bar', 'bronze_bar', 'steel_sword', 'mithril_platebody', 'dragon_helm', 'shark', 'salmon', 'ruby_ring', 'luck_potion', 'attack_potion', 'star_fragment', 'storm_core', 'dragon_scale', 'casket_3', 'casket_4', 'meridian_shard', 'gold', 'rootsunder', 'deepheart', 'leviathan', 'briarwake', 'last_stag', 'harvest_moon', 'everburn', 'suppers_end', 'featherfall', 'last_dose', 'runeheart'].map((x) => `arms/${x}`)
let counted = null
shot(38, 40, GOODS, (t) => {
  studio({ z: 6, clear: [.012, .008, .005], roll: t * .06 })
  const l = GOODS.concat(GOODS, GOODS).map((k, i) => { const v = 1 + rnd(i, 3), z = ((rnd(i, 4) * 26 + t * 9 * v) % 26) - 21, a = rnd(i, 1) * 6.28, r = .75 + rnd(i, 2) * 2.6; return { k, i, p: [Math.cos(a) * r * (phone ? .8 : 1.7), Math.sin(a) * r * (phone ? 1.5 : .95), z] } }).filter((x) => x.p[2] < 5).sort((a, b) => a.p[2] - b.p[2])
  for (const { k, i, p } of l) figure(k, .8, p, [t * (1 + rnd(i, 6)) + i, t * 1.4 * (rnd(i, 7) + .4) + i, i], { tint: [1, .96, .9], glow: .5, deep: 4, rim: .3, rimC: GOLD, grid: [44, 44], fog: [.012, .008, .005, .085], fogAt: 6 })
  drift(t, 160, 'embers', GOLD, { from: -4, box: [9, 9, 16], size: .02 })
  if (counted) counted.count = Math.round(facts.items * out(clamp(t / 1.5))); return { bloom: .4, ab: .008, flash: [1, .9, .7, hit(t, 0, .14) * .5], vig: .7 }
})
cues.push(counted = { at: 38.05, to: 39.8, text: '000', y: .46, px: phone ? 330 : 330, how: 'hit', cls: 'gold', count: 0 })
say(38.3, 39.8, 'things to find', { y: phone ? .56 : .64, px: phone ? 80 : 76 })

// what is waiting out there
function boss(at, to, id, k, o) {
  const f = `cast/${id}`, b = facts.boss[id]
  shot(at, to, [k, f], (t) => {
    const d = to - at, h = hit(t, 0, .6), z = near(k), g = out(clamp(t / .7)), roar = hit(t, o.roar ?? .5, .7) * (t > (o.roar ?? .5))
    place(k, { go: z * (.05 + t * .05), y: -.1, zoom: 1.15, ...shake(t, .05 * (h + roar)) }, { tint: o.dim ?? [.2, .2, .25], glow: o.glow ?? .8, sat: .85, lamps: [{ at: [0, 1, -z * 1.5], c: o.c.map((x) => x * (.5 + 2.5 * roar + h)), r: z }], fog: [...o.c.map((x) => x * .035), .02], fogAt: z })
    const T = phone ? 3.3 : 2.9, Z = -(phone ? 5.7 : 4.1)
    figure(f, T * lerp(.86, 1.06, soft(t / d)) * (o.size ?? 1), [phone ? 0 : lerp(1.5, .95, g) * (o.left ? -1 : 1), (phone ? .42 : 0) + Math.sin(t * 1.8) * .03, Z], [Math.sin(t) * .02, (o.left ? -1 : 1) * lerp(.42, -.16, soft(t / d)), 0], { tint: [.34 * g + .06, .34 * g + .06, .36 * g + .06], glow: (.75 + roar * 1.1) * g, glowC: o.c.map((x) => .5 + .6 * x), rim: .55 + h * 1.2 + roar * .6, rimC: o.c, deep: 1.25, lamps: [{ at: [-1.6, 1.2, Z + 2], c: o.c.map((x) => x * (1.5 + roar * 3)), r: 1.9 }, { at: [2, 1.6, Z + 1.4], c: [1.3, 1.15, 1], r: 1.5 }] })
    drift(t, 190, o.air, o.c, { from: 1, a: 1, size: .016 }); return { bloom: .42, ab: .004 + .022 * (h + roar), zoom: hit(t, 0, .16) * .1 + roar * .025, flash: [...o.c.map((x) => .5 + x * .5), hit(t, 0, .13) * .7], vig: 1 }
  })
  const x = phone ? {} : { side: o.left ? 1 : -1 }
  say(at + .12, to - .1, b.name, { how: 'hit', cls: 'name', y: phone ? .735 : .4, px: Math.min(phone ? 170 : 150, (phone ? 1300 : 1060) / b.name.length), ...x })
  if (to - at > 2) say(at + .55, to - .15, b.line, { cls: 'small', y: phone ? .82 : .555, px: phone ? 52 : 46, ...x })
}
boss(40, 43, 'ymirra', 'frostveil', { c: ICE, air: 'snow', roar: 1 })
boss(43, 46, 'ignarok', 'cinderforge', { c: FIRE, glow: .62, air: 'embers', left: 1, roar: 1 })
playing(46, 49, 'cinderforge', 'fight', 'Read the blow. Brace.', `${facts.bosses} bosses, and every one has a tell`, { skip: .4, c: FIRE })
boss(49, 49.75, 'captain_morrow', 'barrows', { c: [.2, 1, .8], air: 'ash', roar: .1 })
boss(49.75, 50.5, 'sekhara', 'sunscar', { c: GOLD, air: 'dust', left: 1, roar: .1 })
boss(50.5, 51.25, 'rotmother', 'gloomdeep', { c: [1, .25, .55], air: 'embers', roar: .1 })
boss(51.25, 52, 'astraeon', 'skyreach', { c: [.8, .85, 1], air: 'dust', left: 1, roar: .1 })
const PRIZE = facts.rare.find((x) => x.item === 'tome_of_ancients')
shot(52, 56, ['arms/tome_of_ancients', 'arms/casket_4', 'arms/casket_4_open'], (t) => {
  const on = 2, o = t > on, b = hit(t, on, .9), s = t - on, j = !o ? wob(t * 26) * .02 * ramp(t, .6, on) : 0
  studio({ z: lerp(5.2, 4.2, soft(t / 4)), ...shake(t, .05 * b), clear: [.004, .003, .002] })
  if (!o) figure('arms/casket_4', 1.9, [j, phone ? .35 : .25, 0], [0, lerp(-.5, .2, soft(t / 2)), j], { tint: [.16, .14, .13], rim: .5 + ramp(t, .8, on) * 1.5, rimC: GOLD, glow: .3 + ramp(t, .5, on) * 2, deep: 4, lamps: [{ at: [0, -.4, 1.2], c: GOLD.map((x) => x * ramp(t, .2, on) * 2.4 * flick(t)), r: 1.2 }] })
  else { const l = []; for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + s * .25, r = 1.1 + rnd(i) * 2.4; for (let j2 = 0; j2 < 14; j2++) l.push([Math.cos(a) * r * j2 / 9, (phone ? .35 : .25) + Math.sin(a) * r * j2 / 9, -1.2, .16 * (1 - j2 / 15), 1, .62, .25, .16 * clamp(s * 4) * (1 - j2 / 14)]) } film.dots(l); figure('arms/tome_of_ancients', lerp(2.7, 1.9, slam(clamp(s / .5))), [0, (phone ? .35 : .25) + Math.sin(t * 2) * .04, 0], [.1, lerp(-1.4, .3, out(clamp(s / 1.6))) + s * .1, 0], { tint: [1.05, 1, .95], glow: 1.1, rim: .5 + b, rimC: GOLD, deep: 4, lamps: [{ at: [1, 1, 1.5], c: [1.4, 1.1, .7], r: 2 }] }); burst([0, .3, 0], s, 220, [1, .75, .35], { v: 5, size: .05, life: 2, up: .5, g: .5 }) }
  drift(t, 80, 'embers', GOLD, { from: -3, box: [6, 6, 6], size: .02, a: o ? 1 : .4 }); return { bloom: .5, ab: .004 + b * .03, zoom: o ? hit(t, on, .3) * .14 : 0, flash: [1, .92, .75, o ? hit(t, on, .4) : 0], vig: 1.05, fade: ramp(t, 0, .15) * (1 - ramp(t, 3.7, 4)) }
})
say(52.2, 53.7, `One in ${PRIZE.odds.toLocaleString('en-GB')}.`, { y: .74, px: phone ? 92 : 88 })
say(54.1, 55.6, 'Tonight.', { how: 'hit', y: .76, px: phone ? 180 : 170, cls: 'gold' })

// III. and when you stop
shot(56, 59, ['hearthmere'], (t) => {
  const z = near('hearthmere'), off = ramp(t, 1.4, 1.75)
  place('hearthmere', { go: z * (.1 + t * .01), zoom: 1.1 }, { tint: NIGHT.map((x) => x * lerp(.5, .3, off)), glow: lerp(.8, .5, off), fog: [.008, .012, .035, .03], fogAt: z, sat: .7 })
  drift(t, 60, 'dust', [.7, .8, 1], { from: 1.5, a: .5 })
  show('a', 'mine', t * .6, { n: 65, y: (phone ? 130 : 90) + t * 14, w: phone ? 560 : 1000, rx: lerp(2, 26, soft(t / 3)), d: -t * 90, a: ramp(t, 0, .5), lit: lerp(.95, .04, off), glare: .2 }); return { bloom: .35, vig: 1.1, fade: ramp(t, 0, .5) }
})
say(56.5, 58.8, 'Then put it down.', { y: phone ? .11 : .175, px: phone ? 88 : 76 })
shot(59, 63, ['hearthmere'], (t) => {
  const z = near('hearthmere'), g = out(ramp(t, .2, 1)), dawn = soft(ramp(t, 0, 3.2))
  place('hearthmere', { go: z * (.13 + t * .012), zoom: 1.1 }, { tint: NIGHT.map((x, i) => lerp(x * .4, [.62, .46, .36][i], dawn)), glow: .8, fog: [lerp(.01, .1, dawn), lerp(.014, .06, dawn), .04, .015], fogAt: z, sat: .9 })
  drift(t, 90, 'embers', GOLD, { from: 1.5, a: dawn })
  show('a', 'away', Math.max(0, t - .6), { n: 119, y: phone ? lerp(260, 120, g) : lerp(200, 105, g), w: phone ? 640 : 1040, rx: lerp(26, 3, g), ry: phone ? lerp(0, -5, t / 4) : lerp(8, -6, t / 4), d: lerp(-270, 0, g), lit: lerp(.04, 1.05, ramp(t, .5, .8)), glare: 1.2 - t * .4, a: 1 - ramp(t, 3.7, 4) }); return { bloom: .4, vig: 1, fade: 1 - ramp(t, 3.8, 4) }
})
say(59.4, 62.6, 'It keeps going without you.', { y: phone ? .085 : .175, px: phone ? 74 : 72, cls: 'gold' })
const CON = ['drake', 'empress', 'ship'].map((id) => facts.sky.find((c) => c.id === id))
shot(63, 67, ['skyreach'], (t) => {
  const z = near('skyreach')
  place('skyreach', { go: z * .05, pitch: lerp(.02, .12, soft(t / 4)), zoom: 1.12 }, { tint: [.12, .13, .26], glow: .5, fog: [.01, .012, .04, .02], fogAt: z, sat: .8 })
  const l = []; for (let i = 0; i < 420; i++) l.push([(rnd(i) - .5) * 130, -8 + rnd(i, 1) * 70, -60, .08 + rnd(i, 2) ** 5 * .5, .8, .88, 1, .25 + .6 * rnd(i, 3) * (.7 + .3 * wob(t * 2, i))]); film.dots(l)
  const s = inn(ramp(t, 0, .9)); if (t < .95) streak([-26, -10, -50], [2, 16, -50], Math.max(0, s - .25), s, 40, .4, [1, .95, .8], 1.2)
  skyward(t); return { bloom: .45, vig: .9, flash: [.8, .88, 1, hit(t, .95, .25) * (t > .95) * .35], fade: ramp(t, 0, .35) * (1 - ramp(t, 3.75, 4)) }
})
say(63.6, 66.7, 'Mend the sky, one star at a time.', { y: phone ? .74 : .82, px: phone ? 70 : 62 })
function skyward(t) {
  const at = phone ? [[540, 640, 700], [250, 270, 300], [850, 1120, 300]] : [[960, 400, 560], [400, 330, 330], [1530, 360, 330]]
  $('#sky').innerHTML = CON.map((c, k) => { const [cx, cy, s] = at[k], q = t - 1 - k * .35, P = c.stars.map(([x, y]) => [cx + (x - 50) * s / 100, cy + (y - 50) * s / 100]), n = c.stars.length
    const on = (i) => clamp((q - i * .11) / .2), a = 1 - ramp(t, 3.6, 3.95)
    return `<g opacity="${a}">` + c.lines.map(([i, j]) => { const u = soft(clamp((q - Math.max(i, j) * .11) / .3)), [x1, y1] = P[i], [x2, y2] = P[j]; return u ? `<line x1="${x1}" y1="${y1}" x2="${lerp(x1, x2, u)}" y2="${lerp(y1, y2, u)}" stroke="#cfe0ff" stroke-width="${k ? 2 : 3.2}" opacity=".8"/>` : '' }).join('') + P.map(([x, y], i) => { const u = on(i); if (!u) return `<circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#8fa4dd" opacity=".45"/>`; const r = (k ? 11 : 19) * (1 + (1 - u) * 2.4) * (i ? 1 : 1.5), e = r * .18; return `<circle cx="${x}" cy="${y}" r="${r * 1.6}" fill="#8fb4ff" opacity="${.2 * u}"/><path d="M${x} ${y - r}L${x + e} ${y - e}L${x + r} ${y}L${x + e} ${y + e}L${x} ${y + r}L${x - e} ${y + e}L${x - r} ${y}L${x - e} ${y - e}Z" fill="#fff" opacity="${u}"/>` }).join('') + '</g>' }).join('')
}

// IV. how far it goes
let level = null
shot(67, 71, ['shattered'], (t) => {
  const z = near('shattered'), up = ramp(t, 1.25, 3), L = Math.round(99 + 101 * inn(up)), top = hit(t, 3, 1) * (t > 3), p = ramp(t, 1.25, 3)
  place('shattered', { go: z * (.05 + inn(p) * .3), pitch: .03 + p * .05, zoom: 1.12, ...shake(t, .012 * p + .07 * top) }, { tint: [lerp(.1, .5, p), lerp(.09, .38, p), lerp(.14, .4, p)], glow: .6 + p, glowC: GOLD, lamps: [{ at: [0, 1.5, -z * 1.6], c: GOLD.map((x) => x * (p * 2.5 + top * 6)), r: z }], fog: [.03, .02, .03, .02], fogAt: z })
  const l = []; for (let i = 0; i < 150 * p; i++) { const s = ((rnd(i, 1) + t * (.5 + rnd(i, 2))) % 1); l.push([(rnd(i) - .5) * 9, -3 + s * 8, -4 - rnd(i, 3) * 5, .05, ...GOLD, .8 * Math.sin(s * 3.14)]) } film.dots(l)
  if (level) { level.count = L; level.glow = p + top } burst([0, .3, -4], t - 3, 240, GOLD, { v: 7, size: .05, up: .5, g: .4 }); return { bloom: .5, ab: .004 + top * .04, zoom: hit(t, 0, .2) * .1 + top * .06, flash: [1, .9, .65, clamp(top * (t < 3.4) * .9) + hit(t, 0, .14) * .4], vig: 1, fade: 1 - ramp(t, 3.85, 4) }
})
cues.push(level = { at: 67, to: 70.8, text: '000', y: .44, px: phone ? 390 : 480, how: 'hit', cls: 'gold', count: 99 })
say(67.5, 68.7, 'is not the end.', { y: phone ? .62 : .78, px: phone ? 92 : 88 })
const ARMS = facts.legends.map((x) => `arms/${x.id}`)
shot(71, 75, ARMS, (t) => {
  const u = t / 4, go = out(ramp(t, 0, 1.2))
  studio({ z: phone ? lerp(8.2, 5.9, soft(u)) : lerp(9.4, 7.2, soft(u)), y: lerp(1.9, .55, soft(u)), pitch: lerp(-.2, -.06, soft(u)), clear: [.004, .003, .008] })
  const ring = ARMS.filter((k) => k !== 'arms/firstlight').map((k, i, a) => { const n = i % 2, th = i / a.length * 6.283 + t * (n ? -.34 : .4), r = (n ? 3.6 : 2.4) * (phone ? .82 : 1.12) * lerp(3, 1, go); return { k, i, p: [Math.cos(th) * r, (n ? 1.15 : -.75) * (phone ? 1.5 : .85) + Math.sin(t * 1.3 + i) * .08, Math.sin(th) * r - .4] } }).concat({ k: 'arms/firstlight', i: 99, p: [0, .15, 0] }).sort((a, b) => a.p[2] - b.p[2])
  for (const { k, i, p } of ring) { const f = i === 99; figure(k, f ? 2.5 : .95, p, [0, f ? lerp(-.85, .6, soft(u)) : wob(t, i) * .5, f ? Math.PI / 4 * 1 : 0], { tint: f ? [.7, .62, .5] : [.72, .7, .72], glow: f ? 1.25 + .25 * Math.sin(t * 2.4) : .8, glowC: f ? [1, .74, .34] : [1, 1, 1], rim: f ? .8 : .4, rimC: GOLD, deep: 4, grid: f ? [140, 140] : [64, 64], fog: [.004, .003, .008, .07], fogAt: 6, lamps: [{ at: [0, .3, 0], c: f ? [.8, .62, .34] : [2, 1.6, .9], r: 2.4 }] }) }
  drift(t, 200, 'embers', GOLD, { from: -4, box: [12, 9, 12], size: .026 }); return { bloom: .42, vig: 1, flash: [1, .9, .7, hit(t, 0, .2) * .5], fade: 1 - ramp(t, 3.7, 4) }
})
say(71.6, 74.6, 'A legend waits at the top of every one.', { y: phone ? .86 : .835, px: phone ? 64 : 58 })
shot(75, 79.5, ['hearthmere', 'cast/first_echo'], (t) => {
  const z = near('hearthmere'), e = soft(ramp(t, .3, 1.6)), b = hit(t, 2.25, .9) * (t > 2.25)
  place('hearthmere', { go: z * (.12 + t * .014), zoom: 1.16, ...shake(t, .03 * b) }, { tint: [.045, .06, .12], glow: .25, sat: .5, fog: [.012, .016, .035, .05], fogAt: z * .7 })
  const Z = -(phone ? 5.6 : 4.4)
  figure('cast/first_echo', lerp(phone ? 2.9 : 3, phone ? 3.3 : 3.6, soft(t / 4.5)), [0, phone ? -.1 : lerp(-.55, -.85, soft(t / 4.5)), Z], [0, lerp(-.2, .1, soft(t / 4.5)), 0], { tint: [.015 + .1 * b + .05 * ramp(t, 2.3, 3), .02 + .1 * b + .05 * ramp(t, 2.3, 3), .04 + .1 * b + .06 * ramp(t, 2.3, 3)], glow: e * (t < 2.25 ? .7 : 1.3), glowC: [.6, .82, 1], dark: 1 - .25 - .75 * ramp(t, 2.25, 2.6), rim: .55 * e + b, rimC: [.6, .8, 1], lamps: [{ at: [0, -.4, Z + 1.2], c: GOLD.map((x) => x * ramp(t, 2.25, 2.8) * 1.4 * flick(t)), r: 1 }], deep: 1.2 })
  drift(t, 120, 'ash', [.6, .75, 1], { from: 1.2, a: .6 }); return { bloom: .5, vig: 1.1, ab: .004 + b * .02, fade: ramp(t, 0, .5) * (1 - ramp(t, 4.3, 4.5)) }
})
say(75.6, 77.1, 'You are the ninth to try.', { y: phone ? .8 : .82, px: phone ? 72 : 70 })
say(77.25, 79.2, 'The other eight had your handwriting.', { y: phone ? .8 : .82, px: phone ? 72 : 70, cls: 'gold' })
shot(79.5, 82, ['rift', 'cast/nulvareth'], (t) => {
  const z = near('rift'), r = ramp(t, .5, .7), k = hit(t, .5, 2.4) * (t > .5), u = inn(ramp(t, 1.4, 2.5))
  place('rift', { go: z * (.05 + t * .08), y: -.2, pitch: .05, zoom: 1.14, ...shake(t, .02 + .1 * k) }, { tint: add([.05, .04, .1], [.5, .3, .9], k * .6), glow: .6 + k, glowC: VIOLET, fog: [.02, .008, .05, .02], fogAt: z })
  broken(t, 1, .5 + k, film.pics.rift.far)
  figure('cast/nulvareth', phone ? 5 + t * .5 + u * 6 : 4 + t * .5 + u * 6, [0, .5, -(phone ? 7.6 : 5.4)], [0, Math.sin(t) * .1, 0], { tint: [.03 + r * .25, .03 + r * .2, .05 + r * .3], glow: .4 + r * 1.1, glowC: [.85, .55, 1], dark: .85 * (1 - r), rim: .5 + k, rimC: VIOLET, deep: 1.2, lamps: [{ at: [0, 2, -4], c: VIOLET.map((x) => x * r * 3), r: 2.4 }] })
  drift(t, 200, 'ash', VIOLET, { from: .8, size: .02 }); return { bloom: .5, ab: .006 + k * .03, zoom: k * .05 + u * .2, vig: 1.1, fade: ramp(t, 0, .2) * (t < 2.4 ? 1 : 0), warp: k * .2 }
})

// and what it is called
shot(82, 90, ['hearthmere'], (t) => {
  const z = near('hearthmere'), b = hit(t, .5, 1.6) * (t > .5), g = ramp(t, .5, .6), day = soft(ramp(t, .5, 3.4))
  place('hearthmere', { go: z * lerp(.02, .15, soft(t / 8)), y: lerp(.5, .15, soft(t / 8)), pitch: lerp(.09, .05, soft(t / 8)), zoom: 1.08 }, { tint: [lerp(.1, .5, day) * g, lerp(.09, .36, day) * g, lerp(.18, .4, day) * g], glow: 1 * g, glowC: [1, .75, .4], fog: [.05 * g, .025 * g, .04 * g, .018], fogAt: z, sat: .95 })
  if (t < .55) { const u = inn(ramp(t, .05, .5)); streak([-22, 22, -45], [0, 9, -45], Math.max(0, u - .4), u, 50, .5, [1, .95, .85], 1.4) }
  burst([0, phone ? 1.6 : 1, -6], t - .5, 260, GOLD, { v: 6, size: .045, life: 2.6, up: .5, g: .25 }); drift(t, 150, 'embers', GOLD, { from: 1.4, a: g }); return { bloom: .5, vig: 1.1, ab: .003 + b * .03, exp: .82, flash: [1, .93, .8, hit(t, .5, .5) * (t > .5)], fade: 1 - ramp(t, 7.4, 8) }
})
say(82.5, 89.6, 'Mythara', { cls: 'title', y: phone ? .33 : .34, px: phone ? 162 : 270, how: 'title' })
say(83.3, 89.6, 'The Forgotten Kingdoms', { y: phone ? .405 : .52, px: phone ? 58 : 72, track: .04 })
say(84.8, 89.6, phone ? 'Coming to iOS and Android' : 'Coming to Steam', { cls: 'gold', y: phone ? .62 : .7, px: phone ? 62 : 72 })
say(85.8, 89.6, 'Play free in your browser now', { cls: 'small', y: phone ? .685 : .79, px: phone ? 54 : 46 })
export const END = 90

// ---------------------------------------------------------------- showing a moment
const fig = cues.map((c) => c)
function extras(t) {
  for (const c of fig) {
    if (!c.el) continue
    if (c.count !== undefined) { const s = String(c.count); if (c.el.textContent.trim() !== s) c.el.textContent = s; if (c.glow !== undefined) c.el.style.textShadow = `0 0 ${30 + c.glow * 70}px rgba(255,190,80,${.25 + clamp(c.glow) * .6}),0 6px 20px #000c` }
    if (c.side) { const [a, b] = c.tight ? ['2.5%', '62.5%'] : ['4%', '55%']; c.el.style.left = c.side < 0 ? a : b; c.el.style.right = c.side < 0 ? b : a }
    if (c.how === 'title') { const s = t - c.at, k = slam(clamp(s / .5)); c.el.style.letterSpacing = `${lerp(.3, .02, out(clamp(s / 2.2)))}em`; c.el.style.transform = `translateY(-50%) scale(${lerp(1.35, 1, k)})`; c.el.style.textShadow = `0 0 ${40 + hit(s, 0, 2) * 120}px rgba(255,190,90,${.35 + hit(s, 0, 2) * .6}),0 3px 0 #7a4f16,0 10px 40px #000` }
  }
}
let seekNo = 0
export async function seek(t) {
  seekNo++; film.t = t; waits.length = 0
  const s = shots.find((x) => t >= x.at && t < x.to)
  $('#sky').innerHTML = ''
  if (s) { await Promise.all(s.need.map((k) => film.load(k))); film.end(s.f(t - s.at, (t - s.at) / (s.to - s.at))) } else { film.begin(); film.end({ fade: 0 }) }
  for (const f of Object.values(frames)) if (+f.dataset.on !== seekNo) f.style.opacity = 0
  words(t); extras(t)
  // a wide picture for the story, the whole screen for the game
  const open = phone ? 0 : 1 - soft(ramp(t, 25.6, 26)) + soft(ramp(t, 55.8, 56.4)) - soft(ramp(t, 88.5, 89.5)) * 0
  $('#b1').style.height = $('#b2').style.height = `${clamp(open) * 118}px`
  await Promise.all(waits); film.gl.finish()
}
/** which pictures a stretch of the film needs, for checking that they are all there */
export const needs = [...new Set(shots.flatMap((s) => s.need))]
await Promise.all([...document.querySelectorAll('x')]); await Promise.all(['700 40px Cinzel', '900 40px Cinzel', '500 40px Cinzel', '900 40px "Cinzel Decorative"', '700 40px "Cinzel Decorative"', '500 40px Alegreya'].map((f) => document.fonts.load(f, 'Mythara')))
Object.assign(window, { seek, film, shots, needs, END, facts }); window.ready = 1
