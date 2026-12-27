/** The night sky: mended a star at a time, and the one place the whole story can be seen from. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { LETTER, LETTERS, LETTER_AT } from '../../data/letters'
import { SKY, SKY_STARS, STAR_EVERY, STAR_FLIGHT, skyAt, type Constellation } from '../../data/sky'
import { REGION } from '../../data/world'
import { dur, fmt } from '../format'
import { Art, artUrl, Bar, Btn, Panel, Sheet, Tabs } from '../kit'
import { act, app, go, heard, open, saveNow, since, useGame } from '../store'

/** a little night sky that is always the same one */
const DUST = Array.from({ length: 130 }, (_, i) => { const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x) }; return { x: r(1) * 100, y: r(2) * 100, s: 1 + r(3) ** 4 * 2.4, o: 0.25 + r(4) * 0.6 } })
/** where the sky came apart. It closes as the stars go back. */
const CRACK: [number, number][] = [[90, -2], [87, 9], [93, 17], [88, 28], [94, 38], [89, 47], [96, 58], [91, 68], [95, 79], [90, 90], [93, 102]]
const crack = (open: number) => { const n = (CRACK.length - 1) * open, k = Math.floor(n), f = n - k, p = CRACK.slice(0, k + 1), a = CRACK[k], b = CRACK[k + 1]; if (b && f) p.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); return `M${p.map((x) => x.map((y) => y.toFixed(1)).join(' ')).join('L')}` }

export function Figure({ c, lit, big, fresh }: { c: Constellation; lit: number; big?: boolean; fresh?: boolean }) {
  const whole = lit >= c.stars.length
  return (
    <svg class={`figure ${whole ? 'whole' : ''} ${fresh ? 'fresh' : ''}`} viewBox="-4 -4 108 108" role="img" aria-label={`${c.name}, ${Math.min(lit, c.stars.length)} of ${c.stars.length} stars`}>
      {c.lines.map(([a, b], i) => { const p = c.stars[a], q = c.stars[b], on = a < lit && b < lit; return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} class={on ? 'on' : ''} pathLength={1} style={{ '--i': i }} /> })}
      {c.stars.map(([x, y], i) => i < lit
        ? <g key={i} class={`st ${big && i === lit - 1 ? 'new' : ''}`} style={{ transformOrigin: `${x}px ${y}px` }}><circle cx={x} cy={y} r={i ? 4.4 : 6.5} class="halo" /><path d={spark(x, y, i ? 3.1 : 4.8)} /></g>
        : <circle key={i} cx={x} cy={y} r={big ? 1.5 : 2} class="gap" />)}
    </svg>
  )
}
const spark = (x: number, y: number, r: number) => { const k = r * 0.2; return `M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z` }

export function Sky() {
  const g = app.g, k = g.s.sky
  const [tab, setTab] = useState<'sky' | 'letters'>(app.arg === 'letters' ? 'letters' : 'sky')
  const [done, setDone] = useState<string[]>([])
  useEffect(() => { const f = (e: { type: string; id?: string }) => { if (e.type === 'constellation') setDone((d) => [...d, e.id!]) }; heard.add(f as never); return () => { heard.delete(f as never) } }, [])
  const at = skyAt(k.lit), whole = k.lit >= SKY_STARS
  const need = at.now ? at.now.stars.length - at.into : 0
  const unread = LETTERS.filter((l) => l.id in g.s.letters && !g.s.seen[l.id]).length
  return (
    <>
      <header class="night">
        <svg class="dust" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{DUST.map((d, i) => <path key={i} d={`M${d.x} ${d.y}h.01`} stroke-width={d.s} opacity={d.o} class={i % 9 ? '' : 'tw'} style={i % 9 ? undefined : { '--i': i % 7 }} />)}</svg>
        {!whole && <svg class="crack" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={crack(1 - k.lit / SKY_STARS)} /></svg>}
        <div class="over"><h1>The Sky</h1><p>{whole ? 'Whole again. It has been four hundred years.' : k.lit ? `${k.lit} of ${SKY_STARS} stars are back where they belong.` : 'Four hundred years ago it broke. The pieces are still coming down.'}</p></div>
        {at.now && <div class="working"><Figure c={at.now} lit={at.into} big key={at.now.id} /><div><h2>{at.now.name}</h2><p class="lore">{at.now.lore}</p><p class="boon">{at.now.text}</p><small>{need} more star{need === 1 ? '' : 's'} to finish it</small></div></div>}
        {whole && <div class="working all">{SKY.map((c) => <Figure key={c.id} c={c} lit={99} />)}</div>}
        <div class="falling-in">
          <span class="held"><Art k="items/star_fragment" s={44} /><b>{fmt(k.found)}</b><small>{k.found === 1 ? 'star' : 'stars'} to put back</small></span>
          <Btn kind="gold" off={!k.found} onClick={() => act(g.light(1), 'star')}>{whole ? 'Make a wish' : 'Put one back'}</Btn>
          <Btn off={k.found < 2} onClick={() => act(g.light(k.found), 'star')}>{whole ? 'Wish on them all' : 'Put them all back'}</Btn>
        </div>
        <div class="next"><Bar cls="star" f={() => (app.g.s.sky.t + (app.g.s.task ? since() : 0)) / STAR_EVERY} label="Next star" /><small>{g.s.task ? `The next one falls in ${dur(STAR_EVERY - k.t)}` : 'Stars fall while your hero is at work'}{whole ? '. Each is worth a fragment and some gold now.' : ', watched or not. Catch one on its way down and it brings another.'}</small></div>
      </header>
      <Tabs items={[['sky', `Constellations ${at.done}/${SKY.length}`], ['letters', `Letters ${Object.keys(g.s.letters).length}/${LETTERS.length}`, unread || false]]} value={tab} set={setTab} />
      {tab === 'sky' && <div class="atlas">{SKY.map((c, i) => { const lit = i < at.done ? 99 : i === at.done ? at.into : 0; return <button type="button" key={c.id} class={`star-card ${i < at.done ? 'got' : ''} ${i === at.done ? 'mending' : ''}`} onClick={() => open(() => <Chart c={c} lit={lit} />)}><Figure c={c} lit={lit} /><b>{c.name}</b><small>{c.text}</small></button> })}</div>}
      {tab === 'letters' && <Letters />}
      {done.length > 0 && <Mended key={done[0]} id={done[0]} shut={() => setDone(done.slice(1))} />}
    </>
  )
}
function Chart({ c, lit }: { c: Constellation; lit: number }) {
  useGame()
  return <Sheet title={<>{c.name}<small>{Math.min(lit, c.stars.length)} of {c.stars.length} stars</small></>} icon="items/star_fragment"><div class="chart"><Figure c={c} lit={lit} big /></div><p class="lore">{c.lore}</p><p class="passive">{lit >= c.stars.length ? 'Yours for good: ' : 'When it is whole: '}{c.text}</p></Sheet>
}
function Mended({ id, shut }: { id: string; shut: () => void }) {
  const c = SKY.find((x) => x.id === id)!, last = SKY[SKY.length - 1].id === id
  return <div class="veil top nightveil" onClick={shut}><div class="mended"><small>{last ? 'The sky is whole' : 'Back in the sky'}</small><h2>{c.name}</h2><Figure c={c} lit={99} big fresh /><p class="lore">{last ? 'All over the kingdoms people have come outside to look up. Nobody is saying anything.' : c.lore}</p><p class="boon">{c.text}</p><Btn kind="gold" onClick={shut}>Look down again</Btn></div></div>
}

// ---------------------------------------------------------------- letters
function Letters() {
  const g = app.g, all = Object.keys(g.s.letters).length === LETTERS.length
  return <><p class="dim">Eight people carried it before you. Each left a letter where they stopped. Survey a region to {LETTER_AT}% and you will know it well enough to look in the right place.</p>
    <div class="letters">{LETTERS.map((l) => { const got = l.id in g.s.letters; return <button type="button" key={l.id} disabled={!got} class={`envelope ${got ? '' : 'missing'} ${got && !g.s.seen[l.id] ? 'unread' : ''}`} onClick={() => { g.s.seen[l.id] = 1; saveNow(); open(() => <Read id={l.id} />) }}><i>{l.no}</i><b>{got ? l.name : 'Not found'}</b><small>{got ? REGION[l.region].name : g.s.regions[l.region] ? `${REGION[l.region].name}, ${Math.floor(g.surveyPct(l.region))}% surveyed` : 'Somewhere further on'}</small></button> })}
      <button type="button" disabled={!all} class={`envelope blank ${all ? '' : 'missing'}`} onClick={() => open(() => <Blank />)}><i>9</i><b>{all ? 'A blank sheet' : 'Not found'}</b><small>{all ? (g.s.page ? 'In your handwriting' : 'It was folded inside the eighth') : 'After the other eight'}</small></button></div></>
}
export function Read({ id }: { id: string }) {
  useGame()
  const l = LETTER[id]
  return <Sheet title={<>The letter from {l.name}<small>{REGION[l.region].name}</small></>} icon="items/scroll"><div class="paper">{l.body.map((p, i) => <p key={i}>{p}</p>)}<p class="sig">{l.name}</p></div><p class="dim">The handwriting is yours. There were two stars folded up in it.</p></Sheet>
}
function Blank() {
  const g = useGame()
  const [t, set] = useState(g.s.page)
  const keep = () => { g.s.page = t.trim().slice(0, 600); saveNow(); act({ ok: true }, 'quest'); app.sheet = null }
  return <Sheet title={<>A blank sheet<small>For whoever has it next</small></>} icon="items/scroll" foot={<Btn kind="gold" off={!t.trim()} onClick={keep}>Fold it up and leave it</Btn>}><div class="paper"><textarea id="ninth" rows={7} maxLength={600} value={t} placeholder="What would you tell them?" onInput={(e) => set(e.currentTarget.value)} aria-label="Your letter" /><p class="sig">{g.s.name}</p></div><p class="dim">Kept with your save. Nobody else can read it, unless the tenth turns up.</p></Sheet>
}

/** a star on its way down, over whatever page you are on. It can be caught. */
export function Falling() {
  const [on, set] = useState<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null)
  const off = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const f = (e: { type: string }) => {
      if (e.type !== 'star' || document.hidden || app.away) return
      const left = Math.random() < 0.5
      set({ id: Date.now(), x: left ? -8 : 100, y: 6 + Math.random() * 22, dx: left ? 116 : -116, dy: 34 + Math.random() * 22 })
      clearTimeout(off.current)
      off.current = setTimeout(() => set(null), STAR_FLIGHT - 1500)
    }
    heard.add(f as never)
    return () => { heard.delete(f as never); clearTimeout(off.current) }
  }, [])
  if (!on) return null
  return <button type="button" key={on.id} class="fallen" aria-label="Catch the falling star" style={{ left: `${on.x}%`, top: `${on.y}%`, '--dx': `${on.dx}vw`, '--dy': `${on.dy}vh`, '--turn': `${(Math.atan2(on.dy, on.dx) * 180) / Math.PI}deg` }} onClick={() => { if (act(app.g.catchStar(), 'star')) app.toasts = app.toasts.filter((t) => t.key !== 'star'); set(null) }}><i /><b /></button>
}
export const skyBadge = () => { const s = app.g.s; return s.sky.found + LETTERS.filter((l) => l.id in s.letters && !s.seen[l.id]).length }
void artUrl, void Panel, void go
