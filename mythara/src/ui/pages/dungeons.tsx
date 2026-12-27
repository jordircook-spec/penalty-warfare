import { useState } from 'preact/hooks'
import { ITEMS } from '../../data/items'
import { MONSTER } from '../../data/monsters'
import { DUNGEONS, EXPEDITION, EXPEDITION_SLOTS, EXPEDITIONS, REGION } from '../../data/world'
import type { Dungeon } from '../../engine/types'
import { dur, fmt, odds } from '../format'
import { Art, artUrl, Bar, Btn, Cell, Head, Icon, Lock, Luck, Need, Panel, rar, Sheet, Tabs } from '../kit'
import { ItemSheet } from '../item'
import { act, app, close, go, open, useGame } from '../store'

export function Dungeons() {
  const g = app.g
  const out = g.s.expeditions.filter((_, i) => g.expeditionReady(i)).length
  const [tab, setTab] = useState<'d' | 'e'>(app.arg === 'expeditions' || out ? 'e' : 'd')
  return (
    <>
      <Head region="dungeons/crypt" icon="items/crypt_key" title="Dungeons" sub={`${fmt(g.s.stats.dungeons ?? 0)} cleared. Best floor of the Endless Stair: ${fmt(g.s.stats.endless ?? 0)}.`} />
      <Tabs items={[['d', 'Dungeons'], ['e', 'Expeditions', out || false]]} value={tab} set={setTab} />
      {tab === 'd' ? <div class="halls">{DUNGEONS.map((d) => <Hall d={d} key={d.id} />)}</div> : <Parties />}
    </>
  )
}
function Hall({ d }: { d: Dungeon }) {
  const g = app.g, ok = g.meets(d.req), n = g.s.stats[`dungeon:${d.id}`] ?? 0, on = g.s.task?.kind === 'dungeon' && g.s.task.id === d.id
  return <button type="button" class={`hall ${ok ? '' : 'shut'} ${on ? 'on' : ''}`} onClick={() => open(() => <DungeonSheet d={d} />)}><div class="pic" style={{ backgroundImage: artUrl(`dungeons/${d.id}`) }}><b>{d.name}</b><small>Level {d.level}, {REGION[d.region].name}</small></div>
    <span>{ok ? <>{d.endless ? 'It never ends' : `${d.waves.length} fights`}{d.key ? <> · <Art k={ITEMS[d.key].icon} s={20} /> {fmt(g.count(d.key))}</> : null}{n > 0 ? ` · cleared ${fmt(n)}` : ''}{on ? ' · inside now' : ''}</> : <><Icon n="lock" s={14} />{g.lacks(d.req).join(', ')}</>}</span></button>
}
function DungeonSheet({ d }: { d: Dungeon }) {
  const g = useGame(), v = g.validate({ kind: 'dungeon', id: d.id })
  const count = d.waves.reduce<Record<string, number>>((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {})
  return <Sheet wide title={<>{d.name}<small>Level {d.level}, {REGION[d.region].name}</small></>} foot={<><Btn kind="gold" off={!v.ok} onClick={() => { if (act(g.start({ kind: 'dungeon', id: d.id }), 'hit')) go('combat') }}>Enter</Btn><Btn off={!v.ok} onClick={() => { if (act(g.enqueue({ kind: 'dungeon', id: d.id, goal: 0 }))) close() }}><Icon n="queue" s={18} />Add to queue</Btn></>}>
    <div class="portrait tall" style={{ backgroundImage: artUrl(`dungeons/${d.id}`) }} />
    <p class="lore">{d.desc}</p>{!v.ok && <Lock>{v.why}</Lock>}
    {d.key && <p>Each visit uses one <Need id={d.key} have={g.count(d.key)} need={1} /></p>}
    <h3>{d.endless ? 'You may meet' : 'You will fight'}</h3><div class="wavelist">{Object.entries(count).map(([m, n]) => <span key={m} class={MONSTER[m].boss ? 'boss' : ''}><Art k={MONSTER[m].art} s={56} /><b>{MONSTER[m].name}</b><small>{d.endless ? `Level ${MONSTER[m].level}` : n > 1 ? `${n} of them` : MONSTER[m].boss ? 'The boss' : 'One'}</small></span>)}</div>
    {d.chest.length > 0 && <div class="where"><h3>{d.endless ? 'Every tenth floor may give' : 'The chest at the end'}</h3>{[...d.chest].sort((a, b) => a.odds - b.odds).map((x) => <button type="button" key={x.item} onClick={() => open(() => <ItemSheet id={x.item} />)}><Art k={ITEMS[x.item].icon} s={30} cls={g.s.log[x.item] ? '' : 'unseen'} /><span class={`rn ${rar(ITEMS[x.item].rarity)}`}>{x.max > 1 ? `${x.min}–${x.max} × ` : ''}{ITEMS[x.item].name}</span><i class={x.rare ? 'gold' : ''}>{odds(g.dropOdds(x))}<Luck x={g.luck(x)} /></i></button>)}</div>}
  </Sheet>
}
function Parties() {
  const g = app.g, slots = g.expeditionSlots()
  return <>
    <Panel title="Out in the world" right={<small class="dim">{g.s.expeditions.length} of {slots} parties</small>}>
      <p class="dim">Hired parties travel on their own while you do something else. They keep walking when the game is closed.</p>
      <div class="list">{g.s.expeditions.map((x, i) => { const e = EXPEDITION[x.id], left = x.ms - (g.s.clock - x.at), done = g.expeditionReady(i); return <div class={`rowcard big ${done ? 'on' : ''}`} key={i}><div class="thumb" style={{ backgroundImage: artUrl(`regions/${e.region}`) }} /><span><b>{e.name}</b><small>{done ? 'They are back, and their bags are heavy' : `Back in ${dur(left, true)}`}</small><Bar pct={(1 - left / x.ms) * 100} cls="mini gold" /></span>{done && <Btn kind="gold" onClick={() => act(g.claimExpedition(i), 'open')}>Unpack</Btn>}</div> })}
        {Array.from({ length: slots - g.s.expeditions.length }, (_, i) => <div class="rowcard empty" key={`f${i}`}>A party is waiting for orders</div>)}
        {EXPEDITION_SLOTS.slice(slots).map((r, i) => <div class="rowcard empty" key={`l${i}`}><Icon n="lock" s={15} />Another party at {g.lacks(r).join(', ')}</div>)}</div></Panel>
    <div class="halls">{EXPEDITIONS.map((e) => { const ok = g.meets(e.req); return <button type="button" key={e.id} class={`hall ${ok ? '' : 'shut'}`} onClick={() => open(() => <PartySheet id={e.id} />)}><div class="pic" style={{ backgroundImage: artUrl(`regions/${e.region}`) }}><b>{e.name}</b><small>{e.hours} hours, {REGION[e.region].name}</small></div><span>{ok ? e.cost.map(([i, n]) => <Need key={i} id={i} have={g.count(i)} need={n} />) : <><Icon n="lock" s={14} />{g.lacks(e.req).join(', ')}</>}</span></button> })}</div>
  </>
}
function PartySheet({ id }: { id: string }) {
  const g = useGame(), e = EXPEDITION[id], ok = g.meets(e.req)
  return <Sheet title={<>{e.name}<small>{e.hours} hours, {REGION[e.region].name}</small></>} foot={<Btn kind="gold" off={!ok || g.s.expeditions.length >= g.expeditionSlots() || e.cost.some(([i, n]) => !g.has(i, n))} onClick={() => { if (act(g.sendExpedition(id), 'coins')) close() }}>Send them</Btn>}>
    <div class="portrait tall" style={{ backgroundImage: artUrl(`regions/${e.region}`) }} /><p class="lore">{e.desc}</p>{!ok && <Lock>{g.lacks(e.req).join(', ')}</Lock>}
    <h3>They need</h3><div class="needs big">{e.cost.map(([i, n]) => <Need key={i} id={i} have={g.count(i)} need={n} />)}</div>
    <h3>They may bring back</h3><div class="cells">{e.drops.map((d) => <Cell key={d.item} id={d.item} dim={!g.s.log[d.item]} s={46} tag={d.rare ? odds(g.dropOdds(d)) : undefined} />)}</div><p class="dim">They search {e.rolls} times.</p></Sheet>
}
