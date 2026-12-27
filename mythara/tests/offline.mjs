/** Opens the built game once, takes the connection away, and opens it again: node tests/offline.mjs   (after npm run build) */
import { createRequire } from 'node:module'
import { preview } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, ...(process.env.DIST ? { build: { outDir: process.env.DIST } } : {}) }), url = server.resolvedUrls.local[0]
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(), bad = []
p.on('pageerror', (e) => bad.push(e.message))
const ok = (x, what) => { console.log(x ? 'ok  ' : 'FAIL', what); if (!x) process.exitCode = 1 }
await p.goto(url); await p.fill('#begin-name', 'Wren'); await p.locator('.begin .huge').click()
await p.waitForFunction(() => localStorage.getItem('mythara.offline'), null, { timeout: 60000 }); ok(true, 'the game is kept on the device after the first visit')
await p.goto(`${url}trailer/`); await p.waitForTimeout(400); await p.goto(url) // the page beside the game must not be kept in the game's place
const home = await p.evaluate(async () => { for (const k of await caches.keys()) { const r = await (await caches.open(k)).match('./', { ignoreVary: true }); if (r) return r.text() } return '' })
ok(home.includes('id="app"') && !home.includes('mythara-trailer'), 'watching the trailer leaves the kept game alone')
await p.waitForTimeout(1500); await c.setOffline(true); await server.close()
await p.reload(); await p.waitForSelector('nav >> visible=true'); ok(await p.getByText('Wren').filter({ visible: true }).count() > 0, 'it opens with no connection, and the hero is still there')
for (const h of ['world', 'combat', 'skill-mining', 'collections']) { await p.evaluate((h) => { location.hash = h }, h); await p.waitForTimeout(500) }
await p.evaluate(() => { location.hash = 'region-frostveil' }); await p.waitForTimeout(700)
const lost = await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).length })
ok(lost > 200, `everything it needs is there (${lost} files)`)
ok(await p.evaluate(() => [...document.images].every((i) => i.naturalWidth > 0)), 'no picture is missing')
ok(!bad.length, bad[0] ?? 'nothing broke'); await b.close(); process.exit()
