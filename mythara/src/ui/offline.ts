import { toast } from './store'

/** Keeps a copy of the game on the device, so that it opens with no signal. Only for the game on its own page, not inside another. */
export function keep() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || window.top !== window || !/^https?:$/.test(location.protocol)) return
  const go = async () => {
    try {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data !== 'ready' || localStorage.getItem('mythara.offline')) return
        localStorage.setItem('mythara.offline', '1'); toast({ tone: 'plain', icon: 'items/lantern', text: 'Saved to this device', sub: 'Mythara now opens without a signal' })
      })
      await navigator.serviceWorker.register('./sw.js'); const r = await navigator.serviceWorker.ready
      // on a metered connection only what is looked at is kept
      if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) r.active?.postMessage('fill')
    } catch { /* private windows and embedded pages may refuse, and the game is fine without it */ }
  }
  setTimeout(go, 6000)
}
