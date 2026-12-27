/** A picture of your hero to keep or to send to somebody. Drawn here, on your device. */
import { useEffect, useState } from 'preact/hooks'
import { ITEMS } from '../data/items'
import { FRAMES } from '../data/meta'
import { SKILL_IDS } from '../data/skills'
import { SKY, SKY_STARS, skyAt } from '../data/sky'
import { REGION } from '../data/world'
import type { Rarity } from '../engine/types'
import { app, toast, useGame } from './store'
import art from './art.json'
import { fmt } from './format'
import { Btn, Sheet } from './kit'

const AT = art.at as Record<string, number>, GRID = art.grid
const cache = new Map<string, Promise<HTMLImageElement>>()
const load = (src: string) => { if (!cache.has(src)) cache.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src })); return cache.get(src)! }
async function pic(c: CanvasRenderingContext2D, k: string, x: number, y: number, s: number) {
  const at = AT[k]
  if (at === undefined) { const i = await load(`art/${k}.webp`); c.drawImage(i, x, y, s, s); return }
  const i = await load(`art/${art.sheets[Math.floor(at / (GRID * GRID))]}`), n = at % (GRID * GRID), w = i.width / GRID
  c.drawImage(i, (n % GRID) * w, Math.floor(n / GRID) * w, w, w, x, y, s, s)
}
const RANK: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine']
const GLOW: Record<Rarity, string> = { common: '#b3aca0', uncommon: '#7cc45c', rare: '#5ba6f0', epic: '#b981f2', legendary: '#f0b23c', mythic: '#f05a4c', divine: '#8ff0ea' }

export async function card(): Promise<HTMLCanvasElement> {
  const g = app.g, s = g.s, W = 1080, H = 1350
  await document.fonts?.ready
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const c = cv.getContext('2d')!
  const text = (t: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'center') => { c.font = font; c.fillStyle = colour; c.textAlign = align; c.fillText(t, x, y) }
  const serif = (n: number, w = 700) => `${w} ${n}px Cinzel, Georgia, serif`, sans = (n: number, w = 400) => `${w} ${n}px "Alegreya Sans", "Segoe UI", sans-serif`
  c.fillStyle = '#0f0d0b'; c.fillRect(0, 0, W, H)
  const place = s.look.banner === 'hearth' ? 'rooms/hearth' : REGION[s.look.banner] ? `regions/${s.look.banner}` : 'regions/hearthmere'
  try { const i = await load(`art/${place}.webp`); const h = (W / i.width) * i.height, k = Math.max(1, 700 / h); c.drawImage(i, (W - W * k) / 2, 0, W * k, h * k) } catch { /* the card is fine without it */ }
  const f = c.createLinearGradient(0, 0, 0, 760); f.addColorStop(0, '#0f0d0b66'); f.addColorStop(0.45, '#0f0d0b33'); f.addColorStop(1, '#0f0d0b')
  c.fillStyle = f; c.fillRect(0, 0, W, 760); c.fillStyle = '#0f0d0b'; c.fillRect(0, 758, W, H)
  // the hero
  const fr = FRAMES[s.look.frame] ?? FRAMES.plain, cx = W / 2, cy = 330, r = 210
  const halo = c.createRadialGradient(cx, cy, 60, cx, cy, 330); halo.addColorStop(0, `${fr.colours[1]}55`); halo.addColorStop(1, '#0000'); c.fillStyle = halo; c.fillRect(0, 0, W, 760)
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fillStyle = '#1a1613'; c.fill(); c.clip()
  await pic(c, `people/hero_${(s.look.skin % 8) + 1}`, cx - r, cy - r, r * 2); c.restore()
  const ring = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r); fr.colours.forEach((x, i) => ring.addColorStop(i / Math.max(1, fr.colours.length - 1), x)); c.lineWidth = 12; c.strokeStyle = ring; c.beginPath(); c.arc(cx, cy, r + 4, 0, 7); c.stroke()
  text(s.name, cx, 640, serif(74), '#f7dc94')
  text(s.look.title || (Object.keys(s.questsDone).length ? 'Shardbearer' : 'Newly arrived'), cx, 690, sans(36), '#d9cbb0')
  // four numbers
  const at = skyAt(s.sky.lit)
  const facts: [string, string][] = [[fmt(g.total()), 'Total level'], [String(g.combatLevel()), 'Combat'], [`${Object.keys(s.log).length}`, 'Items found'], [`${Object.keys(s.achieved).length}`, 'Achievements']]
  facts.forEach(([a, b], i) => { const x = 60 + 240 * i; c.fillStyle = '#1c1815'; c.strokeStyle = '#5a4630'; c.lineWidth = 2; c.beginPath(); c.roundRect(x, 730, 225, 124, 14); c.fill(); c.stroke(); text(a, x + 112, 792, serif(50), '#f7dc94'); text(b, x + 112, 832, sans(27), '#a99b86') })
  // best skills
  const best = [...SKILL_IDS].sort((a, b) => s.xp[b] - s.xp[a]).slice(0, 6)
  await Promise.all(best.map((k, i) => pic(c, `skills/${k}`, 74 + 160 * i, 884, 104).catch(() => {})))
  best.forEach((k, i) => text(String(g.shown(k)), 126 + 160 * i, 1026, serif(38), g.shown(k) >= 99 ? '#f7dc94' : '#ece3d2'))
  // rarest finds
  const finds = Object.keys(s.log).filter((i) => ITEMS[i] && RANK.indexOf(ITEMS[i].rarity) >= 2).sort((a, b) => RANK.indexOf(ITEMS[b].rarity) - RANK.indexOf(ITEMS[a].rarity) || ITEMS[b].value - ITEMS[a].value).slice(0, 7)
  finds.forEach((id, i) => { const x = 60 + 138 * i, y = 1052; c.fillStyle = '#1c1815'; c.strokeStyle = GLOW[ITEMS[id].rarity]; c.lineWidth = 3; c.beginPath(); c.roundRect(x, y, 126, 126, 12); c.fill(); c.stroke() })
  await Promise.all(finds.map((id, i) => pic(c, ITEMS[id].icon, 60 + 138 * i + 10, 1062, 106).catch(() => {})))
  if (!finds.length) text('The first rare find is still out there', cx, 1126, sans(34), '#7d705f')
  // the sky, as far as it has been mended
  let n = s.sky.lit
  SKY.forEach((x, i) => { const ox = 66 + i * 80, oy = 1200, k = 0.66, lit = Math.max(0, Math.min(n, x.stars.length)); n -= x.stars.length; c.strokeStyle = '#bcd0ff'; c.lineWidth = 1.5; c.globalAlpha = 0.65; for (const [a, b] of x.lines) if (a < lit && b < lit) { c.beginPath(); c.moveTo(ox + x.stars[a][0] * k, oy + x.stars[a][1] * k); c.lineTo(ox + x.stars[b][0] * k, oy + x.stars[b][1] * k); c.stroke() } x.stars.forEach(([a, b], j) => { c.globalAlpha = j < lit ? 1 : 0.22; c.fillStyle = '#e8efff'; c.beginPath(); c.arc(ox + a * k, oy + b * k, j < lit ? 3 : 1.6, 0, 7); c.fill() }) })
  c.globalAlpha = 1
  text('MYTHARA', 60, 1320, serif(40), '#e0b65c', 'left'); text('The Forgotten Kingdoms', 282, 1318, sans(28), '#a99b86', 'left')
  text(at.done === SKY.length ? 'The sky is whole' : `${Math.min(SKY_STARS, s.sky.lit)} of ${SKY_STARS} stars mended`, 1020, 1318, sans(28), '#a99b86', 'right')
  return cv
}
export function Boast() {
  const g = useGame()
  const [src, set] = useState(''), [bad, setBad] = useState(false)
  useEffect(() => { let on = true; card().then((c) => { if (on) set(c.toDataURL('image/png')) }).catch(() => { if (on) setBad(true) }); return () => { on = false } }, [])
  const file = async () => new File([await (await fetch(src)).blob()], `mythara-${g.s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'hero'}.png`, { type: 'image/png' })
  const can = typeof navigator.canShare === 'function'
  const share = async () => { try { const f = await file(); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else save() } catch (e) { if ((e as Error).name !== 'AbortError') save() } }
  const save = () => { const a = document.createElement('a'); a.href = src; a.download = 'mythara-hero.png'; a.click(); toast({ tone: 'good', text: 'Card saved', key: 'card' }) }
  return <Sheet title="Your card" icon="items/scroll" foot={src ? <>{can && <Btn kind="gold" onClick={share}>Share</Btn>}<Btn kind={can ? '' : 'gold'} onClick={save}>Save the picture</Btn></> : undefined}>{src ? <img class="boast" src={src} alt={`${g.s.name}, total level ${g.total()}`} /> : bad ? <p class="no">The card could not be drawn in this browser.</p> : <p class="dim">Painting it…</p>}<p class="dim">On a phone you can also press and hold the picture to save it.</p></Sheet>
}
