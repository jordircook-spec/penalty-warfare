import { render } from 'preact'
import '@fontsource/cinzel/600.css'
import '@fontsource/cinzel/700.css'
import '@fontsource/cinzel-decorative/700.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import './ui/style.css'
import { App } from './ui/app'
import { app, boot, start } from './ui/store'

start()
void boot().then(() => { if (!app.ready) return; })
const root = document.getElementById('app')!
const wait = setInterval(() => { if (!app.ready) return; clearInterval(wait); root.textContent = ''; render(<App />, root) }, 16)
