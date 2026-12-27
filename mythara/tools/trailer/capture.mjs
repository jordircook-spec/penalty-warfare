/** Records the trailer's scenes from the real game, one frame at a time, so the film is smooth whatever the computer.
 *  node tools/trailer/capture.mjs <vertical|horizontal> <folder> [scene]
 *  tools/trailer/make.sh runs every scene and joins them.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)('playwright')
const [shape, out, only] = process.argv.slice(2)
const tall = shape === 'vertical', FPS = 30, URL_ = process.env.URL_ ?? 'http://localhost:4173/'
const save = (n) => readFileSync(`${out}/saves/${n}.txt`, 'utf8')
const size = tall ? { width: 432, height: 768 } : { width: 1280, height: 720 }
const band = tall ? 148 : 96

const tap = (s, i = 0) => (p) => p.locator(s).nth(i).evaluate((e) => e.click())
const hash = (h) => (p) => p.evaluate((h) => { location.hash = h }, h)
const glide = (px, ms) => (p) => p.evaluate(([px, n]) => { window.__glide = { px: px / n, n } }, [px, Math.round(ms / 1000 * FPS)])
/** a still picture with a slow push in, and the words over it */
const card = (img, html, from = 1.02, to = 1.12) => ({ card: { img, html, from, to } })
const mark = '<h1>Mythara</h1><span class="sub">The Forgotten Kingdoms</span>'
export const SCENES = {
  a: { s: 4.4, ...card('art/regions/hearthmere.webp', `${mark}<p>The sky broke four hundred years ago.<br>This morning, a piece landed in your barley.</p>`) },
  b: { s: 4, save: 'mid', at: 'skill-mining', cap: 'Train 25 skills', sub: 'Every one with its own mastery', down: tall ? 150 : 0, do: { 6: tap('.act .hit', 0), 62: tap('.act .hit', 3) } },
  c: { s: 3.6, save: 'mid', at: 'skill-smithing', cap: 'Forge what you find', sub: '599 items to gather, make and wear', down: tall ? 150 : 0, do: { 4: tap('.act .hit', 0), 24: glide(620, 2600) } },
  d: { s: 5.6, save: 'peak', at: 'combat', cap: 'Fight monsters', sub: '73 of them, and 15 bosses', fight: 'Ignarok' },
  e: { s: 3.8, save: 'late', at: 'world', cap: 'Uncover Mythara', sub: '15 regions, each with its secrets', do: { 40: glide(tall ? 420 : 300, 2200) } },
  f: { s: 3.8, save: 'late', at: 'collections', cap: 'Hunt the rare drops', sub: 'Every find goes in the log', do: { 20: glide(460, 2800) } },
  l: { s: 4.4, save: 'peak', at: 'collections-legends', cap: 'Climb to level 200', sub: 'A legendary weapon waits in every skill', down: tall ? 170 : 0, do: { 34: tall ? glide(330, 2000) : () => {}, [tall ? 96 : 60]: tap('.capes .cell:not(.dim)', tall ? 3 : 3) } },
  g: { s: 4.4, save: 'away', at: 'home', cap: 'Then put it down', sub: 'Your hero carries on without you', do: { 30: glide(340, 3000) } },
  h: { s: 4.6, ...card('art/regions/coast.webp', `${mark}<div class="soon">${tall ? 'Coming to iOS<br>and Android' : 'Coming to Steam'}</div><p>Play free in your browser now</p>`, 1.12, 1.02) },
}
const css = `
#app{position:absolute!important;inset:${band}px 0 0 0!important;height:auto!important;transform:translateZ(0);overflow:hidden;border-top:1px solid #6b5228}
#cap{position:fixed;inset:0 0 auto 0;height:${band}px;display:grid;place-content:center;text-align:center;gap:${tall ? 4 : 1}px;background:radial-gradient(ellipse at 50% 130%,#3a2a17,#120f0c 70%)}
#cap b{font:700 ${tall ? 34 : 33}px/1.1 Cinzel,serif;color:#f3cf86;text-shadow:0 2px 0 #000}#cap i{font:500 ${tall ? 18 : 18}px/1.3 'Alegreya Sans',sans-serif;color:#dccfb6}
#card{position:fixed;inset:0;overflow:hidden;background:#000;display:grid;place-items:center;text-align:center}
#card .bg{position:absolute;inset:0;background-size:cover;background-position:center}#card .bg::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,#0009,#000c 75%)}
#card .in{position:relative;padding:0 28px}#card span{display:block;font:600 ${tall ? 25 : 38}px/1 Cinzel,serif;color:#e9d3a0;letter-spacing:.02em;white-space:nowrap;margin-bottom:${tall ? 26 : 22}px}
#card h1{margin:0 0 ${tall ? 6 : 4}px;font:700 ${tall ? 70 : 118}px/1.05 'Cinzel Decorative',Cinzel,serif;color:#f6cf7c;text-shadow:0 3px 0 #5e3d10,0 10px 34px #000}
#card .soon{margin:${tall ? 34 : 26}px auto ${tall ? 26 : 20}px;padding:${tall ? '20px 30px' : '16px 46px'};width:max-content;border:2px solid #b98a3d;border-radius:12px;background:linear-gradient(#3b2a14e6,#1b130ae6);box-shadow:0 8px 30px #000a;font:700 ${tall ? 36 : 44}px/1.2 Cinzel,serif;color:#ffe2a0}
#card p{margin:0;font:500 ${tall ? 22 : 27}px/1.4 'Alegreya Sans',sans-serif;color:#f4ead6;text-shadow:0 2px 8px #000}`

const [name, sc] = [only, SCENES[only]]
const b = await chromium.launch()
const c = await b.newContext({ viewport: size, deviceScaleFactor: tall ? 2.5 : 1.5, isMobile: tall, hasTouch: tall })
const p = await c.newPage()
p.on('pageerror', (e) => { console.error('PAGE', e.message); process.exitCode = 1 })
await c.addInitScript((t) => { if (t && location.protocol.startsWith('http')) localStorage.setItem('mythara.save', t) }, sc.save ? save(sc.save) : save('mid'))
await p.clock.install({ time: Date.now() })
await p.goto(`${URL_}#${sc.at ?? 'home'}`)
await p.clock.runFor(900); await p.waitForTimeout(500); await p.clock.runFor(300)
await p.addStyleTag({ content: css })
if (sc.at && name !== 'g') await p.evaluate(() => document.querySelector('.away .btn')?.click())
await p.evaluate((sc) => {
  if (sc.card) { const d = document.createElement('div'); d.id = 'card'; d.innerHTML = `<div class="bg" style="background-image:url(${sc.card.img})"></div><div class="in">${sc.card.html}</div>`; document.body.append(d) }
  else { const d = document.createElement('div'); d.id = 'cap'; d.innerHTML = `<b>${sc.cap}</b><i>${sc.sub}</i>`; document.body.append(d) }
}, { cap: sc.cap, sub: sc.sub, card: sc.card })
if (sc.fight) { // start the fight the way a player would
  await p.evaluate(() => { location.hash = 'combat-bosses' }); await p.clock.runFor(400)
  await p.locator('.foe', { hasText: sc.fight }).first().evaluate((e) => e.click()); await p.clock.runFor(300)
  await p.locator('.sheet .btn.gold').evaluate((e) => e.click()); await p.clock.runFor(3600)
}
if (sc.down) await p.evaluate((y) => { document.getElementById('main').scrollTop = y }, sc.down)
await p.waitForTimeout(700)
mkdirSync(`${out}/clips`, { recursive: true })
const n = Math.round(sc.s * FPS), W = size.width * (tall ? 2.5 : 1.5), H = size.height * (tall ? 2.5 : 1.5)
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${W}:${H},format=yuv420p`, '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', `${out}/clips/${shape}-${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
for (let i = 0; i < n; i++) {
  await sc.do?.[i]?.(p)
  await p.clock.runFor(i % 3 ? 33 : 34)
  await p.evaluate(([k, card, dt]) => {
    for (const a of document.getAnimations()) {
      if (a.__t === undefined) { a.__t = 0; a.pause() }
      a.__t += dt
      const end = a.effect?.getComputedTiming().endTime ?? Infinity
      if (a.__t >= end) a.finish(); else a.currentTime = a.__t
    }
    document.getElementById('app').scrollTop = 0 // opening a sheet moves the focus, which can nudge the frame
    const g = window.__glide, box = document.querySelector('.away .body') ?? document.getElementById('main')
    if (g && g.n > 0) { const e = Math.sin(Math.PI * Math.min(1, g.n / 40)) * .35 + .85; g.y = (g.y ?? box.scrollTop) + g.px * e; box.scrollTop = g.y; g.n-- }
    if (card) { const e = k * k * (3 - 2 * k), bg = document.querySelector('#card .bg'), t = document.querySelector('#card .in'); bg.style.transform = `scale(${card.from + (card.to - card.from) * k})`; t.style.opacity = Math.min(1, k * 5); t.style.transform = `translateY(${(1 - Math.min(1, k * 4)) * 14 - e * 4}px)` }
  }, [i / n, sc.card, 33.33])
  const shot = await p.screenshot({ type: 'jpeg', quality: 93, animations: 'allow' })
  if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r))
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r))
await b.close()
console.log(`${shape} ${name}: ${n} frames`)
