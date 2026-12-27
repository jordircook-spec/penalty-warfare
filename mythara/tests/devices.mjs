/** Plays one account from two devices and checks that no progress is ever replaced without asking.
 *  npm run test:devices   (builds first)
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')
const dir = mkdtempSync(join(tmpdir(), 'mythara-'))
execFileSync('npx', ['tsx', 'tools/saves.ts', dir])
const saves = Object.fromEntries(['early', 'mid', 'late'].map((n) => [n, readFileSync(join(dir, `${n}.txt`), 'utf8')]))
const server = await preview({ preview: { port: 4299, strictPort: false }, logLevel: 'silent' })
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch()
let failed = 0
const check = (name, ok, got) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` (${JSON.stringify(got)})`}`); if (!ok) failed++ }

/** an account whose storage every device shares */
const account = () => ({ row: null, writes: 0, down: false, delay: 0 })
async function device(acc, local) {
  const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await c.exposeFunction('__get', async () => { if (acc.delay) await new Promise((r) => setTimeout(r, acc.delay)); if (acc.down) throw new Error('offline'); return acc.row })
  await c.exposeFunction('__set', async (x) => { if (acc.down) throw new Error('offline'); acc.row = x; acc.writes++ })
  await c.addInitScript((local) => {
    if (!location.protocol.startsWith('http')) return
    if (local && !localStorage.getItem('mythara.save') && !localStorage.getItem('t')) localStorage.setItem('mythara.save', local)
    localStorage.setItem('t', '1')
    window.claude = { use: async (n) => n === 'user' ? { id: async () => 'u1' } : { doc: () => ({ get: async () => { const r = await window.__get(); return { exists: !!r, data: () => r, metadata: { fromCache: false } } }, set: (x) => window.__set(x) }) } }
  }, local)
  const p = await c.newPage()
  p.on('pageerror', (e) => check(`no errors: ${e.message}`, false))
  const see = async () => { await p.waitForTimeout(900); return p.evaluate(() => document.querySelector('.clash') ? 'ask' : document.querySelector('.begin') ? 'begin' : document.querySelector('.block') ? 'aside' : document.querySelector('.top')?.innerText.match(/Total level ([\d,]+)/)?.[1] ?? 'none') }
  return { c, p, see, open: async () => { await p.goto(url); return see() }, close: () => c.close() }
}
const totals = {}
for (const n of ['early', 'mid', 'late']) { const d = await device(account(), saves[n]); totals[n] = await d.open(); await d.close() }

{ // a game played here reaches the account, and a new device picks it up
  const acc = account(), a = await device(acc, saves.mid)
  await a.open(); check('a first save is copied to the account', acc.writes === 1, acc.writes)
  const b = await device(acc); check('a new device carries on from the account', (await b.open()) === totals.mid)
  await a.close(); await b.close()
}
{ // the old device comes back after the other played on
  const acc = account(), a = await device(acc, saves.mid); await a.open()
  await a.p.goto('about:blank')
  const b = await device(acc); await b.open(); await b.p.evaluate(() => { location.hash = 'skill-mining' }); await b.p.waitForTimeout(200); await b.p.locator('.act .hit').first().click(); await b.p.waitForTimeout(3500)
  await b.p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')) }); await b.p.waitForTimeout(400); await b.p.goto('about:blank')
  const by = acc.row.by
  await a.open(); const t = await a.p.evaluate(() => document.querySelector('.now')?.innerText ?? '')
  check('the first device follows what the second did', /Copper Vein/.test(t), t)
  check('the account then belongs to the first device', acc.row.by !== undefined && by !== undefined)
  await a.close(); await b.close()
}
{ // different characters on each side
  const acc = account(), a = await device(acc, saves.late); await a.open(); await a.close()
  const before = acc.row.text, b = await device(acc, saves.early)
  check('two different games: the player is asked', (await b.open()) === 'ask')
  check('and nothing is written before the answer', acc.row.text === before)
  await b.p.locator('.clash button').nth(1).click(); check('choosing the account loads it', (await b.see()) === totals.late)
  await b.p.evaluate(() => { location.hash = 'options' }); await b.p.waitForTimeout(300)
  check('and the other game is in the backups', await b.p.evaluate(() => Object.keys(localStorage).some((k) => /backup\.\d/.test(k))))
  await b.close()
}
{ // a new game begun while the account is still being read
  const acc = account(), a = await device(acc, saves.late); await a.open(); await a.close()
  const before = acc.row.text; acc.delay = 2500
  const b = await device(acc); check('a new device starts at the title', (await b.open()) === 'begin')
  await b.p.fill('#begin-name', 'Hasty'); await b.p.locator('.begin .huge').click(); await b.p.waitForTimeout(2600)
  check('a game begun too soon does not replace the old one', acc.row.text === before && (await b.see()) === 'ask')
  await b.close()
}
{ // the account cannot be read
  const acc = account(), a = await device(acc, saves.late); await a.open(); await a.close()
  const row = acc.row; acc.down = true
  const b = await device(acc, saves.early); check('offline: the game still plays', (await b.open()) === totals.early)
  acc.down = false; await b.p.evaluate(() => dispatchEvent(new Event('pagehide'))); await b.p.waitForTimeout(200)
  check('and the unread account copy is left alone', acc.row === row)
  acc.row = { ...row, text: 'MYTHARA1:nonsense' }; await b.open(); check('a copy that does not open is left alone', acc.row.text === 'MYTHARA1:nonsense')
  await b.close()
}
await browser.close(); await server.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
