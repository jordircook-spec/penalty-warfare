import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vite'

/** after a build, writes sw.js with the list of files to keep for playing without a signal */
const offline = (): Plugin => { let dist = 'dist'; return {
  name: 'offline', apply: 'build', configResolved(c) { dist = c.build.outDir },
  closeBundle() {
    const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.slice(dist.length + 1)).filter((f) => f !== 'sw.js' && !f.startsWith('.')).sort()
    const sum = createHash('sha256'); for (const f of files) sum.update(f).update(readFileSync(`${dist}/${f}`))
    const core = files.filter((f) => /^(index\.html|assets\/.*\.(js|css)|assets\/.*latin-\d.*woff2|manifest)/.test(f)).map((f) => (f === 'index.html' ? './' : `./${f}`))
    const rest = files.map((f) => `./${f}`).filter((f) => f !== './index.html' && !core.includes(f))
    writeFileSync(`${dist}/sw.js`, readFileSync('src/sw.js', 'utf8').replace('__VERSION__', sum.digest('hex').slice(0, 12)).replace('__CORE__', JSON.stringify(core)).replace('__REST__', JSON.stringify(rest)))
  },
} }

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, modulePreload: false },
})
