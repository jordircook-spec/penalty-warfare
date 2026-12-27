/** Turns the film into frames.
 *  node tools/trailer/render.mjs <phone|pc> <art folder> <work folder> stills 1.5,9.8,22.1       pictures of those moments, half size
 *  node tools/trailer/render.mjs <phone|pc> <art folder> <work folder> part 0/4 [from] [to]      its share of the finished frames, as a film without sound
 */
import { spawn } from 'node:child_process'
import { createReadStream, mkdirSync, renameSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright')
const [shape, art, work, mode, what, a0, b0] = process.argv.slice(2), FPS = 30, still = mode === 'stills'
const roots = { mythara: fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''), art, work }
const type = { html: 'text/html', js: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' }
const web = createServer((q, r) => {
  const [, a, ...x] = decodeURIComponent(q.url.split('?')[0]).split('/'), f = `${roots[a]}/${x.join('/')}`
  try { if (x.includes('..') || !roots[a] || !statSync(f).isFile()) throw 0; r.writeHead(200, { 'content-type': type[f.split('.').pop()] ?? 'application/octet-stream' }); createReadStream(f).pipe(r) } catch { r.writeHead(404); r.end() }
})
await new Promise((r) => web.listen(0, '127.0.0.1', r))
const [w, h] = shape === 'phone' ? [1080, 1920] : [1920, 1080], k = still ? .5 : 1
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
p.on('console', (m) => { if (m.type() === 'warning' && m.text().startsWith('stand-in')) console.log(shape, m.text()) })
p.on('pageerror', (e) => { console.error('PAGE', e.message); process.exitCode = 1 })
await p.goto(`http://127.0.0.1:${web.address().port}/mythara/tools/trailer/film.html?shape=${shape}&art=/art&work=/work&scale=${k}${still ? '&draft=1' : ''}`)
await p.waitForFunction('window.ready', null, { timeout: 30000 })
const take = async (t) => { await p.evaluate((t) => window.seek(t), t); return p.screenshot({ type: 'jpeg', quality: still ? 86 : 95 }) }
if (still) {
  const { writeFileSync } = await import('node:fs')
  mkdirSync(`${work}/stills`, { recursive: true })
  for (const t of what.split(',')) { try { writeFileSync(`${work}/stills/${shape}-${(+t).toFixed(2).padStart(5, '0')}.jpg`, await take(+t)) } catch (e) { console.log(shape, t, e.message.split('\n')[0].slice(0, 200)) } }
} else {
  const [i, n] = what.split('/').map(Number), end = await p.evaluate('window.END'), from = Math.round(+(a0 ?? 0) * FPS), to = Math.round(+(b0 ?? end) * FPS)
  const s = from + Math.round((to - from) * i / n), e = from + Math.round((to - from) * (i + 1) / n), out = `${work}/${shape}-${String(s).padStart(4, '0')}.mp4`
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-threads', '1', '-f', 'mp4', `${out}.part`], { stdio: ['pipe', 'inherit', 'inherit'] })
  const t0 = Date.now()
  for (let f = s; f < e; f++) { if (!ff.stdin.write(await take(f / FPS + 1e-4))) await new Promise((r) => ff.stdin.once('drain', r)); if ((f - s) % 90 === 89) console.log(`${shape} ${i}: ${f - s + 1} of ${e - s}, ${((Date.now() - t0) / (f - s + 1)).toFixed(0)} ms each`) }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); renameSync(`${out}.part`, out); console.log(`${shape} ${i} done`)
}
await b.close(); web.close()
