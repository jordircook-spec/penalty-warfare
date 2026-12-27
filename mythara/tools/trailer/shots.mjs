/** Takes the README's pictures from the real game: node tools/trailer/shots.mjs <folder with saves>  (serve dist on $URL_ first) */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const saves = process.argv[2], url = process.env.URL_ ?? 'http://localhost:4173/', out = 'docs/readme'
const b = await chromium.launch()
const press = (s, text) => (p) => p.locator(s, text ? { hasText: text } : {}).first().evaluate((e) => e.click())
const SHOTS = [
  ['1-skills', 'mid', 'skill-mining', [press('.act .hit', 'Mithril'), 5200]],
  ['2-combat', 'late', 'combat-bosses', [press('.foe', 'Ignarok'), 300, press('.sheet .btn.gold'), 9000]],
  ['3-world', 'late', 'world', []],
  ['4-bank', 'late', 'bank', []],
  ['5-quest', null, 'home', [(p) => p.fill('#begin-name', 'Wren'), press('.heroes button:nth-child(2)'), press('.begin .huge'), 400, press('.quest'), 300]],
  ['6-away', 'away', 'home', [], true],
  ['7-sky', 'late', 'sky', [press('.btn', 'Put one back'), 2600]],
  ['8-plan', 'plan', 'bank', [press('.btn[title="Find anything"]'), 300, (p) => p.keyboard.type('celestial longs'), 400, press('.found .rowcard'), 400, press('.btn', 'Plan it'), 500]],
]
await Promise.all(SHOTS.map(async ([name, save, at, steps, keep]) => {
  const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  if (save) await c.addInitScript((t) => { if (!localStorage.getItem('mythara.save')) localStorage.setItem('mythara.save', t) }, readFileSync(`${saves}/${save}.txt`, 'utf8'))
  const p = await c.newPage(); p.on('pageerror', (e) => { console.error(name, e.message); process.exitCode = 1 })
  await p.goto(`${url}#${at}`); await p.waitForTimeout(1500)
  if (!keep) await p.evaluate(() => document.querySelector('.away .btn')?.click())
  for (const s of steps) await (typeof s === 'number' ? p.waitForTimeout(s) : s(p))
  await p.waitForLoadState('networkidle'); await p.waitForTimeout(900)
  await p.evaluate(() => { for (const t of document.querySelectorAll('.toasts')) t.style.display = 'none' })
  await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 }); await c.close()
}))
await b.close()
