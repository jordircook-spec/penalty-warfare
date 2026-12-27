/** Films the real game for the trailer, one frame at a time, so it is smooth whatever the computer.
 *  node tools/trailer/play.mjs <phone|pc> <work folder> <clip>     writes <work>/play/<shape>/<clip>/000.jpg and so on
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const [shape, out, name] = process.argv.slice(2)
const phone = shape === 'phone', FPS = 30, URL_ = process.env.URL_ ?? 'http://localhost:4173/'
const size = phone ? { width: 390, height: 800 } : { width: 1360, height: 765 }, D = phone ? 2 : 1.4

const tap = (s, i = 0) => (p) => p.locator(s).nth(i).evaluate((e) => e.click())
const word = (t, i = 0) => (p) => p.getByText(t, { exact: true }).nth(i).evaluate((e) => (e.closest('button') ?? e).click())
const glide = (px, ms) => (p) => p.evaluate(([px, n]) => { window.__glide = { px: px / n, n } }, [px, Math.round(ms / 1000 * FPS)])
const type = (t) => async (p) => { await p.keyboard.type(t) }
export const CLIPS = {
  craft: { s: 2.6, save: 'late', at: 'skill-smithing', down: phone ? 330 : 250, do: { 1: tap('.act .hit', phone ? 2 : 3), 44: tap('.act .hit', phone ? 5 : 8) } },
  mine: { s: 2.2, save: 'late', at: 'skill-mining', down: phone ? 300 : 120, do: { 1: tap('.act .hit', phone ? 5 : 8) } },
  map: { s: 2.6, save: 'peak', at: 'world', do: { 8: glide(phone ? 520 : 420, 2300) } },
  plan: { s: 3, save: 'plan', at: 'bank', before: [tap('.btn[title="Find anything"], .finder', phone ? 0 : 0), type('celestial longs')], do: { 10: tap('.found .rowcard'), 28: word('Plan it'), 72: word('Do it all') } },
  fight: { s: 3.7, save: 'late', at: 'combat-bosses', boss: 'Ignarok', skip: 8500, brace: 1 },
  foe: { s: 3, save: 'late', at: 'combat-bosses', boss: 'Ymirra', skip: 3000 },
  log: { s: 2.4, save: 'peak', at: 'collections', do: { 4: glide(phone ? 900 : 620, 2300) } },
  legends: { s: 2.4, save: 'peak', at: 'collections-legends', down: phone ? 170 : 0, do: { 6: glide(phone ? 330 : 0, 1200), 44: tap('.capes .cell:not(.dim)', 2) } },
  sky: { s: 3.6, save: 'peak', at: 'sky', do: Object.fromEntries([14, 26, 38, 50, 62].map((f) => [f, word('Put one back')])) },
  away: { s: 4, save: 'away', at: 'home', do: { 40: glide(phone ? 420 : 300, 2400) } },
}
const sc = CLIPS[name]
const b = await chromium.launch(), c = await b.newContext({ serviceWorkers: 'block', viewport: size, deviceScaleFactor: D, isMobile: phone, hasTouch: phone })
const p = await c.newPage()
p.on('pageerror', (e) => { console.error('PAGE', e.message); process.exitCode = 1 })
await c.addInitScript((t) => { if (location.protocol.startsWith('http')) localStorage.setItem('mythara.save', t) }, readFileSync(`${out}/saves/${sc.save}.txt`, 'utf8'))
await p.clock.install({ time: Date.now() })
await p.goto(`${URL_}#${sc.at}`)
await p.waitForTimeout(700)
await p.clock.pauseAt(await p.evaluate(() => Date.now() + 400)) // from here time passes only when the film says so
await p.clock.runFor(6000)
if (name !== 'away') await p.evaluate(() => document.querySelector('.away .btn')?.click())
const step = async () => { await p.clock.runFor(33); await p.waitForTimeout(30) }
if (sc.boss) {
  await p.locator('.foe', { hasText: sc.boss }).first().evaluate((e) => e.click()); await step()
  await p.locator('.sheet .btn.gold').evaluate((e) => e.click()); await p.clock.runFor(sc.skip ?? 620)
}
for (const f of sc.before ?? []) { await f(p); await p.clock.runFor(200); await p.waitForTimeout(60) }
if (sc.down) await p.evaluate((y) => { document.getElementById('main').scrollTop = y }, sc.down)
await p.waitForTimeout(700)
const dir = `${out}/play/${shape}/${name}`, n = Math.round(sc.s * FPS)
mkdirSync(dir, { recursive: true })
// a fight is filmed until the boss draws breath for its worst blow; the shield goes up, and the film ends just after it lands
let keep = [], end = Infinity, warned = 0, before = 0, braced = false
for (let i = 0; i < (sc.brace ? 1500 : n) && i < end; i++) {
  await sc.do?.[i]?.(p)
  if (sc.brace) {
    const now = await p.locator('.warning:not(.done)').count()
    if (!warned && now && !before && i > 45) { warned = i; end = i + 92 }
    if (warned && i === warned + 13 && now) { await p.locator('.warning').evaluate((e) => e.click()); braced = true }
    before = now
  }
  await p.clock.runFor(i % 3 ? 33 : 34)
  await p.evaluate((dt) => {
    for (const a of document.getAnimations()) { if (a.__t === undefined) { a.__t = 0; a.pause() } a.__t += dt; const end = a.effect?.getComputedTiming().endTime ?? Infinity; if (a.__t >= end) a.finish(); else a.currentTime = a.__t }
    const g = window.__glide, box = document.querySelector('.away .body') ?? document.getElementById('main')
    if (g && g.n > 0) { g.y = (g.y ?? box.scrollTop) + g.px; box.scrollTop = g.y; g.n-- }
  }, 33.33)
  keep.push(await p.screenshot({ type: 'jpeg', quality: 90, animations: 'allow' })); if (keep.length > n) keep.shift()
}
if (sc.brace && !braced) throw new Error('the shield never went up')
keep.forEach((f, i) => writeFileSync(`${dir}/${String(i).padStart(3, '0')}.jpg`, f))
await b.close()
console.log(`${shape} ${name}: ${n} frames`)
