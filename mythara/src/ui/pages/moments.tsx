/** The moments that stop you: arriving, coming back, and opening something. */
import { useEffect, useState } from 'preact/hooks'
import { ITEMS } from '../../data/items'
import { ACHIEVEMENT, PET } from '../../data/meta'
import { MONSTER } from '../../data/monsters'
import { SKILL } from '../../data/skills'
import type { GameEvent, Tally } from '../../engine/game'
import type { SkillId } from '../../engine/types'
import type { Save } from '../../engine/state'
import { levelFor, TOP_LEVEL } from '../../engine/xp'

const levelAt = (xp: number) => levelFor(xp, TOP_LEVEL)
import { dur, fmt } from '../format'
import { Art, artUrl, Btn, Cell, Gold, hasArt, Icon, rar } from '../kit'
import { app, begin, bump, go, heard, settle } from '../store'
import { HEROES } from './character'

export function Begin({ done }: { done: () => void }) {
  const [name, setName] = useState(''), [look, setLook] = useState(0)
  return (
    <div class="begin" style={{ backgroundImage: artUrl('world/title') === 'none' ? artUrl('regions/hearthmere') : artUrl('world/title') }}>
      <form onSubmit={(e) => { e.preventDefault(); begin(name, look); done() }}>
        <div class="wordmark"><h1>Mythara</h1><span>The Forgotten Kingdoms</span></div>
        <p>The sky broke four hundred years ago, and people have been finding the pieces ever since. This morning, one landed in your barley.</p>
        <label class="field">Your name<input id="begin-name" value={name} maxLength={20} placeholder="Adventurer" autoComplete="off" onInput={(e) => setName(e.currentTarget.value)} /></label>
        <div class="heroes">{HEROES.map((h, i) => <button type="button" key={h} class={i === look ? 'on' : ''} aria-label={h} onClick={() => setLook(i)}><Art k={`people/hero_${i + 1}`} s={64} /></button>)}</div>
        <button class="btn gold huge" type="submit">Begin</button>
        {app.cloud === 'checking' && <small role="status">Looking for a game saved to your account…</small>}
        <small>It keeps going when you close it. Up to 12 hours at first, longer later.</small>
      </form>
    </div>
  )
}
/** this device and the account have both been played since they last agreed */
export function Clash() {
  const c = app.clash!
  const card = (s: Save, title: string, pick: 'here' | 'there') => {
    const total = Object.values(s.xp).reduce((a, x) => a + levelAt(x), 0)
    return <button type="button" onClick={() => void settle(pick)}><Art k={`people/hero_${s.look.skin + 1}`} s={96} /><b>{title}</b><span>{s.name}, total level {fmt(total)}</span><small>{fmt(s.gold)} gold, {Object.keys(s.questsDone).length} quests</small><small>Last played {new Date(s.last).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></button>
  }
  return <div class="block clash"><h1>Two saved games</h1><p>This device and your account have both moved on. Pick the one to carry on with. The other is kept under Settings, in this device's backups.</p><div>{card(c.here, 'On this device', 'here')}{card(c.there, 'On your account', 'there')}</div></div>
}
export function AwayReport({ t }: { t: Tally }) {
  const s = app.g.s
  const shut = () => { app.away = null; bump() }
  const items = Object.entries(t.items).sort((a, b) => ITEMS[b[0]].value * b[1] - ITEMS[a[0]].value * a[1])
  const xp = (Object.entries(t.xp) as [SkillId, number][]).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1])
  return (
    <div class="veil"><div class="sheet away" role="dialog" aria-modal="true" aria-label="While you were away">
      <header><Art k="items/last_lantern" s={56} /><h2>Welcome back, {s.name}<small>You were away {dur(t.ms)}{t.credited < t.ms - 1000 ? `. The lamp burned for ${dur(t.credited)} of it` : ''}</small></h2></header>
      <div class="body">
        {t.doing && <p>You spent it on <b>{t.doing}</b>{t.actions ? `, ${fmt(t.actions)} times` : ''}.</p>}
        {t.rare.length > 0 && <div class="rares"><h3>Rare finds</h3><div class="cells">{[...new Set(t.rare)].map((i) => <Cell key={i} id={i} s={72} />)}</div></div>}
        {xp.length > 0 && <><h3>Experience</h3><div class="xplist">{xp.map(([k, n]) => { const to = levelAt(s.xp[k]), from = t.from[k] ?? levelAt(s.xp[k] - n); return <div key={k}><Art k={`skills/${k}`} s={34} /><span><b>{SKILL[k].name}</b><small>+{fmt(n)} XP</small></span>{to > from && <em>{from} <Icon n="right" s={14} /> {to}</em>}</div> })}</div></>}
        {(items.length > 0 || t.gold > 0) && <><h3>Gained</h3>{t.gold > 0 && <p><Gold n={t.gold} /></p>}<div class="cells">{items.map(([i, n]) => <Cell key={i} id={i} n={n} s={46} />)}</div></>}
        {Object.keys(t.used).length > 0 && <><h3>Used</h3><div class="cells">{Object.entries(t.used).map(([i, n]) => <Cell key={i} id={i} n={n} s={38} />)}</div></>}
        {Object.keys(t.kills).length > 0 && <><h3>Defeated</h3><div class="miles">{Object.entries(t.kills).map(([m, n]) => <div class="got" key={m}><b>{fmt(n)}</b><Art k={MONSTER[m].art} s={40} /><span>{MONSTER[m].name}</span></div>)}</div></>}
        {t.pets.map((p) => <p key={p} class="good"><Art k={PET[p].icon} s={48} /> <b>{PET[p].name}</b> has decided to follow you.</p>)}
        {t.achievements.length > 0 && <><h3>Achievements</h3><p>{t.achievements.map((a) => ACHIEVEMENT[a]?.name).join(', ')}</p></>}
        {!!t.stars && <p class="good"><Art k="items/star_fragment" s={30} /> {t.stars} star{t.stars > 1 ? 's' : ''} fell while you were gone. <button type="button" class="link" onClick={() => { app.away = null; go('sky') }}>Put {t.stars > 1 ? 'them' : 'it'} back</button></p>}
        {t.mastery > 0 && <p>{fmt(t.mastery)} mastery levels gained.</p>}
        {t.ready.map((r) => <p key={r} class="good"><Icon n="check" s={16} /> {r}</p>)}
        {t.deaths > 0 && <p class="no">You were defeated {t.deaths === 1 ? 'once' : `${t.deaths} times`}.</p>}
        {t.stop && <p class="lockline">{t.stop}</p>}
        {!t.actions && !Object.keys(t.kills).length && <p class="dim">Nothing was underway. Pick something before you go next time, and it will carry on without you.</p>}
      </div>
      <footer><Btn kind="gold huge" onClick={shut}>Carry on</Btn></footer>
    </div></div>
  )
}
/** what was in it */
export function Opened() {
  const [e, set] = useState<Extract<GameEvent, { type: 'opened' }> | null>(null)
  useEffect(() => { const f = (x: GameEvent) => { if (x.type === 'opened') set(x) }; heard.add(f); return () => { heard.delete(f) } }, [])
  if (!e) return null
  const icon = e.what in ITEMS ? ITEMS[e.what].icon : e.what
  return <div class="veil top" onClick={() => set(null)}><div class="opened"><Art k={hasArt(`${icon}_open`) ? `${icon}_open` : icon} s={150} cls="chest" /><h2>{e.what in ITEMS ? ITEMS[e.what].name : 'They brought back'}</h2>{e.gold > 0 && <Gold n={e.gold} s={28} />}<div class="cells">{e.items.map((x, i) => <span key={x.item} class={`pop ${x.rare ? 'rare' : ''} ${rar(ITEMS[x.item].rarity)}`} style={{ '--i': i }}><Cell id={x.item} n={x.n} s={64} onClick={() => {}} /><small>{ITEMS[x.item].name}</small></span>)}</div><Btn kind="gold" onClick={() => set(null)}>Take it all</Btn></div></div>
}
