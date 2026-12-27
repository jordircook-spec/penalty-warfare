import { render } from 'preact'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/cinzel-decorative/latin-700.css'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-ext-400.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-ext-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/alegreya-sans/latin-ext-700.css'
import './ui/style.css'
import { App } from './ui/app'
import { keep } from './ui/offline'
import { app, boot, start } from './ui/store'

start()
void boot().then(() => { if (!app.ready) return; })
const root = document.getElementById('app')!
const wait = setInterval(() => { if (!app.ready) return; clearInterval(wait); root.textContent = ''; render(<App />, root) }, 16)
keep()
