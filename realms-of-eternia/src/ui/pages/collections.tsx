import { useState } from 'preact/hooks'
import { CAPES } from '../../data/capes'
import { LEGENDS } from '../../data/legends'
import { ITEMS, RELICS } from '../../data/items'
import { RELIC_SETS } from '../../data/loot'
import { ACHIEVEMENTS } from '../../data/meta'
import { BOSSES, FAMILIES, MONSTERS } from '../../data/monsters'
import { REGION, REGIONS } from '../../data/world'
import type { Achievement, ItemDef } from '../../engine/types'
import { fmt, odds, pct, secs } from '../format'
import { Art, Bar, Cell, Head, Panel, rar, Tabs } from '../kit'
import { app, open } from '../store'
import { MonsterSheet } from './combat'

const SITE: Record<string, string> = { barrow: 'The Barrow finds', coast: 'The drowned harbour', desert: 'The Sun Kings', frost: 'The northern halls', city: 'The city of brass', sky: 'The fallen observatory' }
const GROUPS: [string, (d: ItemDef) => boolean][] = [
  ['Weapons', (d) => d.type === 'weapon' && !LEGENDS.includes(d.id)], ['Armour', (d) => d.type === 'armour' && !CAPES.includes(d.id)], ['Jewellery and gems', (d) => ['jewellery', 'gem'].includes(d.type)], ['Food', (d) => d.type === 'food'], ['Potions', (d) => d.type === 'potion'], ['Materials', (d) => ['resource', 'bar', 'herb', 'seed', 'bones'].includes(d.type)], ['Runes, arrows and tools', (d) => ['rune', 'ammo', 'tool'].includes(d.type)], ['Treasure', (d) => ['treasure', 'tome', 'token'].includes(d.type)],
]
export function Collections() {
  const g = app.g, log = g.s.log
  const [tab, setTab] = useState<'rare' | 'items' | 'relics' | 'beasts' | 'bosses' | 'capes' | 'legends'>((['rare', 'items', 'relics', 'beasts', 'bosses', 'capes', 'legends'].includes(app.arg) ? app.arg : 'rare') as 'rare')
  const [miss, setMiss] = useState(false)
  const all = Object.values(ITEMS).filter((d) => !CAPES.includes(d.id) && !LEGENDS.includes(d.id)), got = all.filter((d) => log[d.id]).length
  return (
    <>
      <Head region="rooms/library" icon="items/tome_of_storms" title="Collections" sub={`${fmt(got)} of ${fmt(all.length)} items found.`}><div class="xprow"><Bar pct={(got / all.length) * 100} cls="gold tall">{pct((got / all.length) * 100)}</Bar></div></Head>
      <Tabs items={[['rare', 'Rare drops'], ['bosses', 'Boss log'], ['items', 'Item log'], ['relics', 'Relics'], ['beasts', 'Bestiary'], ['capes', 'Capes'], ['legends', 'Level 200']]} value={tab} set={setTab} />
      {tab === 'items' && <><label class="check"><input id="only-missing" type="checkbox" checked={miss} onChange={(e) => setMiss(e.currentTarget.checked)} />Only what I am missing</label>
        {GROUPS.map(([n, f]) => { const l = all.filter(f), h = l.filter((d) => log[d.id]).length, show = miss ? l.filter((d) => !log[d.id]) : l; return <Panel key={n} title={n} right={<b>{h}/{l.length}</b>}><div class="cells log">{show.map((d) => <Cell key={d.id} id={d.id} dim={!log[d.id]} n={log[d.id]} s={44} />)}</div></Panel> })}</>}
      {tab === 'rare' && <Rares />}
      {tab === 'relics' && RELIC_SETS.map(({ site, items }) => { const h = items.filter((i) => log[i]).length; return <Panel key={site} title={SITE[site] ?? site} right={<b>{h}/{items.length}</b>}><div class="cells">{items.map((i) => <Cell key={i} id={i} dim={!log[i]} s={64} />)}</div>{h === items.length && <p class="ok">Set complete</p>}</Panel> })}
      {tab === 'relics' && <p class="dim centre">Relics come from Archaeology. {RELICS.length} are known to exist.</p>}
      {tab === 'beasts' && REGIONS.map((r) => { const l = MONSTERS.filter((m) => m.region === r.id && !m.boss); return l.length ? <Panel key={r.id} title={r.name} right={<b>{l.filter((m) => g.s.kills[m.id]).length}/{l.length}</b>}><div class="foes sm">{l.map((m) => { const k = g.s.kills[m.id] ?? 0; return <button type="button" key={m.id} class={`foe ${k ? '' : 'unmet'}`} onClick={() => open(() => <MonsterSheet m={m} />)}><Art k={m.art} s="100%" /><b>{m.name}</b><small>{k ? `${fmt(k)} defeated` : 'Never defeated'}</small></button> })}</div></Panel> : null })}
      {tab === 'bosses' && BOSSES.map((m) => { const k = g.s.kills[m.id] ?? 0, d = m.drops.filter((x) => x.rare); if (m.boss!.secret && !k) return <Panel key={m.id} title="Unknown"><p class="dim">Something is missing from the records. Whoever tore the page out was careful.</p></Panel>; return <Panel key={m.id} title={m.name} right={<b>{d.filter((x) => log[x.item]).length}/{d.length}</b>} cls="bosslog"><button type="button" class={`bossrow ${k ? '' : 'unmet'}`} onClick={() => open(() => <MonsterSheet m={m} />)}><Art k={m.art} s={110} /><span><small>{m.boss!.title}, {REGION[m.region].name}</small><b>{fmt(k)} defeated</b><small>{g.s.best[m.id] ? `Best time ${secs(g.s.best[m.id])}` : `Level ${m.level} ${FAMILIES[m.family]?.toLowerCase() ?? ''}`}</small></span></button><div class="cells">{d.map((x) => <Cell key={x.item} id={x.item} dim={!log[x.item]} n={log[x.item]} s={52} tag={log[x.item] ? undefined : odds(g.dropOdds(x))} />)}</div></Panel> })}
      {tab === 'legends' && <><p class="dim centre">Every skill goes on to level 200, and each has a weapon waiting there.</p><div class="cells capes">{LEGENDS.map((c) => <Cell key={c} id={c} dim={!log[c]} s={84} />)}</div></>}
      {tab === 'capes' && <div class="cells capes">{CAPES.map((c) => <Cell key={c} id={c} dim={!log[c]} s={84} />)}</div>}
    </>
  )
}
function Rares() {
  const g = app.g, log = g.s.log
  const seen = new Map<string, number>()
  for (const m of MONSTERS) for (const d of m.drops) if (d.rare) seen.set(d.item, Math.min(seen.get(d.item) ?? Infinity, d.odds))
  const list = [...seen].map(([id, o]) => ({ d: ITEMS[id], o })).sort((a, b) => b.o - a.o)
  const tier = [['Legends', (r: string) => ['divine', 'mythic', 'legendary'].includes(r)], ['Treasures', (r: string) => r === 'epic'], ['Good finds', (r: string) => ['rare', 'uncommon', 'common'].includes(r)]] as const
  return <>{tier.map(([n, f]) => { const l = list.filter((x) => f(x.d.rarity)); return <Panel key={n} title={n} right={<b>{l.filter((x) => log[x.d.id]).length}/{l.length}</b>}><div class="cells">{l.map((x) => <Cell key={x.d.id} id={x.d.id} dim={!log[x.d.id]} n={log[x.d.id]} s={56} tag={log[x.d.id] ? undefined : odds(x.o)} />)}</div></Panel> })}</>
}

const G: Achievement['group'][] = ['Skilling', 'Combat', 'Exploration', 'Collection', 'Mastery', 'Legacy']
export function Achievements() {
  const g = app.g
  const [grp, setGrp] = useState<Achievement['group']>('Skilling'), [left, setLeft] = useState(false)
  const done = Object.keys(g.s.achieved).length
  const max = ACHIEVEMENTS.reduce((t, a) => t + a.points, 0)
  const list = ACHIEVEMENTS.filter((a) => a.group === grp && !(a.hidden && !g.s.achieved[a.id])).map((a) => ({ a, n: g.s.achieved[a.id] ? a.goal : Math.min(a.goal, g.measure(a.stat)) })).filter((x) => !left || !g.s.achieved[x.a.id]).sort((x, y) => +!!g.s.achieved[x.a.id] - +!!g.s.achieved[y.a.id] || y.n / y.a.goal - x.n / x.a.goal)
  return (
    <>
      <Head region="rooms/trophies" icon="items/talent_star" title="Achievements" sub={`${done} of ${ACHIEVEMENTS.length} earned, ${fmt(g.points())} of ${fmt(max)} points.`}><div class="xprow"><Bar pct={(done / ACHIEVEMENTS.length) * 100} cls="gold tall">{pct((done / ACHIEVEMENTS.length) * 100)}</Bar></div></Head>
      <Tabs items={G.map((x) => [x, x])} value={grp} set={setGrp} />
      <label class="check"><input id="only-left" type="checkbox" checked={left} onChange={(e) => setLeft(e.currentTarget.checked)} />Hide what I have earned</label>
      <div class="list two-up">{list.map(({ a, n }) => { const ok = !!g.s.achieved[a.id]; return <div key={a.id} class={`rowcard big ${ok ? 'on' : ''}`}><Art k={a.icon} s={50} cls={ok ? '' : 'faded'} /><span><b>{a.name}</b><small>{a.text}{a.title ? `. Title: ${a.title}` : ''}</small>{!ok && <Bar pct={(n / a.goal) * 100} cls="mini gold" />}</span><i>{ok ? `${a.points} pts` : `${fmt(n)}/${fmt(a.goal)}`}</i></div> })}</div>
      {ACHIEVEMENTS.some((a) => a.hidden && !g.s.achieved[a.id] && a.group === grp) && <p class="dim centre">There are also some nobody will tell you about.</p>}
    </>
  )
}
void rar
