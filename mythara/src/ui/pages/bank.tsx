import { useMemo, useState } from 'preact/hooks'
import { ITEMS } from '../../data/items'
import { SETS, SLOTS } from '../../engine/game'
import { mine } from '../../engine/combat'
import type { ItemDef, Slot, Style } from '../../engine/types'
import { dur, fmt, pct, secs } from '../format'
import { Art, Btn, Cell, Empty, Gold, Head, Icon, ModList, Panel, rar, Sheet, Tabs } from '../kit'
import { ItemSheet, SLOT_NAME } from '../item'
import { act, app, bump, close, go, open, toast, useGame } from '../store'
import { Portrait } from './character'

const FILTERS: [string, string, (d: ItemDef) => boolean][] = [
  ['all', 'All', () => true], ['new', 'Gear', (d) => !!d.equip && d.type !== 'ammo'], ['food', 'Food', (d) => d.type === 'food'], ['potion', 'Potions', (d) => d.type === 'potion'], ['mats', 'Materials', (d) => ['resource', 'bar', 'gem', 'bones'].includes(d.type)], ['farm', 'Seeds and herbs', (d) => ['seed', 'herb'].includes(d.type)], ['magic', 'Runes and arrows', (d) => ['rune', 'ammo', 'tome'].includes(d.type)], ['tool', 'Tools', (d) => d.type === 'tool'], ['rest', 'Treasure', (d) => ['treasure', 'relic', 'token'].includes(d.type)],
]
let kept = { f: 'all', q: '' }
export function Bank() {
  const g = app.g, s = g.s
  const [f, setF] = useState(kept.f), [q, setQ] = useState(kept.q)
  const [pick, setPick] = useState<Set<string> | null>(null)
  const [sure, setSure] = useState(false)
  kept = { f, q }
  const test = FILTERS.find((x) => x[0] === f)![2]
  const list = s.order.filter((id) => test(ITEMS[id]) && (!q || ITEMS[id].name.toLowerCase().includes(q.toLowerCase())))
  const worth = useMemo(() => s.order.reduce((t, id) => t + (ITEMS[id].untradeable ? 0 : g.sellPrice(id) * g.count(id)), 0), [s.order.length, Math.floor(g.s.clock / 3000)])
  const chosen = pick ? [...pick].filter((id) => g.has(id) && !s.locked[id] && !ITEMS[id].untradeable) : []
  const sum = chosen.reduce((t, id) => t + g.sellPrice(id) * g.count(id), 0)
  const onCell = useMemo(() => (id: string) => { setSure(false); setPick((p) => { if (!p) { open(() => <ItemSheet id={id} />); return p } const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n }) }, [])
  return (
    <>
      <Head region="rooms/vault" icon="items/casket_2" title="Bank" sub={`${g.bankUsed()} of ${g.bankSlots()} slots used. Worth ${fmt(worth)} gold.`} right={<Btn kind="sm" onClick={() => go('shops', 'upgrades')}>More space</Btn>} />
      <div class="tools"><label class="search"><Icon n="search" s={18} /><input id="bank-q" type="search" placeholder="Search the bank" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <Btn kind="sm" onClick={() => open(() => <SortSheet />)}><Icon n="swap" s={16} />Sort</Btn><Btn kind={`sm ${pick ? 'gold' : ''}`} onClick={() => { setPick(pick ? null : new Set()); setSure(false) }}>{pick ? 'Done' : 'Sell many'}</Btn></div>
      <Tabs items={FILTERS.map(([k, t]) => [k, t])} value={f} set={setF} />
      {pick && <div class="sellbar"><span>{chosen.length ? <>{chosen.length} chosen, worth <Gold n={sum} s={16} /></> : 'Tap what you want to sell'}</span><Btn kind="sm" onClick={() => setPick(new Set(list))}>Choose all shown</Btn><Btn kind={`sm ${sure ? 'red' : 'gold'}`} off={!chosen.length} onClick={() => { if (!sure) { setSure(true); return } for (const id of chosen) g.sell(id, g.count(id)); act({ ok: true }, 'coins'); setPick(null); setSure(false) }}>{sure ? 'Really sell all of these' : 'Sell'}</Btn></div>}
      {list.length ? <div class="cells bankgrid">{list.map((id) => <Cell key={id} id={id} n={g.count(id)} locked={!!s.locked[id]} sel={pick?.has(id)} onClick={onCell} />)}</div> : <Empty icon="items/casket_1_open">{q ? 'Nothing by that name.' : 'Nothing here yet.'}</Empty>}
    </>
  )
}
function SortSheet() { useGame(); return <Sheet title="Sort the bank" icon="items/casket_2"><div class="list">{([['type', 'By kind', 'Weapons, then armour, tools, food and so on'], ['value', 'By value', 'What each stack would sell for'], ['rarity', 'By rarity', 'Divine first'], ['name', 'By name', 'A to Z']] as const).map(([k, t, d]) => <button type="button" class="rowcard" key={k} onClick={() => { app.g.sortBank(k); close() }}><span><b>{t}</b><small>{d}</small></span></button>)}</div></Sheet> }

// ---------------------------------------------------------------- satchel: what you carry and what you can use right now
export function Satchel() {
  const g = app.g, s = g.s
  const have = (f: (d: ItemDef) => boolean) => s.order.filter((id) => f(ITEMS[id]))
  const open_ = have((d) => !!d.opens || d.id.startsWith('treasure_map'))
  const potions = have((d) => d.type === 'potion'), meals = have((d) => d.type === 'food' && !!d.buff), special = have((d) => ['tome', 'token'].includes(d.type) || /_key$/.test(d.id))
  return (
    <>
      <Head region="hearthmere" icon="items/casket_1" title="Satchel" sub="What you carry: food for battle, potions at work, and things waiting to be opened." />
      <Panel title="Food for battle" right={<Btn kind="sm" onClick={() => go('shops', 'upgrades')}>Bigger satchel</Btn>}>
        <div class="foods">{s.food.map((f, i) => <div key={i} class={`food ${i === s.foodAt ? 'on' : ''}`}>{f ? <><Art k={ITEMS[f.id].icon} s={56} /><b>{ITEMS[f.id].name}</b><small>{fmt(f.n)} left, heals {fmt(g.healOf(f.id))}</small><div class="row"><Btn kind="sm" off={i === s.foodAt} onClick={() => { s.foodAt = i; bump() }}>{i === s.foodAt ? 'Eating first' : 'Eat first'}</Btn><Btn kind="sm" onClick={() => open(() => <FoodSheet slot={i} />)}>Change</Btn></div></> : <><Icon n="plus" s={30} /><Btn kind="gold sm" onClick={() => open(() => <FoodSheet slot={i} />)}>Pack food</Btn></>}</div>)}</div>
        <p class="dim">{g.mod('autoeat') ? `You eat by yourself when your health falls below ${[0, 30, 40, 50][g.mod('autoeat')]}%.` : 'You only eat when you tap the food. Quick Hands, sold in every shop’s Upgrades, makes you eat by yourself.'}</p>
      </Panel>
      <Panel title="Working on you now">
        {s.buffs.length || s.hearth.left > 0 ? <div class="list">{s.hearth.left > 0 && <div class="rowcard"><Art k="items/ember_core" s={44} /><span><b>Hearthfire</b><small>+{g.hearthPct()}% experience, {dur(s.hearth.left)} left</small></span></div>}{s.buffs.map((b) => <div class="rowcard" key={b.id}><Art k={ITEMS[b.id].icon} s={44} /><span><b>{ITEMS[b.id].name}</b><small>{ITEMS[b.id].buff!.text}, {dur(b.left)} left</small></span><Btn kind="icon" title="End it early" onClick={() => { g.cancelBuff(b.id); bump() }}><Icon n="close" /></Btn></div>)}</div> : <p class="dim">Nothing yet. Potions, hot meals and a lit hearth all help, and all keep working while you are away.</p>}
        <label class="check"><input id="auto-potion" type="checkbox" checked={s.auto.potion} onChange={(e) => { s.auto.potion = e.currentTarget.checked; bump() }} />Drink another potion when one wears off</label>
        <label class="check"><input id="auto-meal" type="checkbox" checked={s.auto.meal} onChange={(e) => { s.auto.meal = e.currentTarget.checked; bump() }} />Eat another hot meal when one wears off</label>
      </Panel>
      <Panel title="Ready to open">{open_.length ? <div class="cells">{open_.map((id) => <Cell key={id} id={id} n={g.count(id)} s={60} />)}</div> : <p class="dim">Birds’ nests, caskets and treasure maps wait here.</p>}</Panel>
      {(potions.length > 0 || meals.length > 0) && <Panel title="Potions and hot meals"><div class="cells">{[...potions, ...meals].map((id) => <Cell key={id} id={id} n={g.count(id)} />)}</div></Panel>}
      {special.length > 0 && <Panel title="Keys, tomes and tokens"><div class="cells">{special.map((id) => <Cell key={id} id={id} n={g.count(id)} />)}</div></Panel>}
      <Btn onClick={() => go('bank')}>Everything else is in the bank</Btn>
    </>
  )
}
export function FoodSheet({ slot }: { slot: number }) {
  const g = useGame(), list = g.s.order.filter((id) => ITEMS[id].heal).sort((a, b) => ITEMS[b].heal! - ITEMS[a].heal!)
  return <Sheet title={`Food slot ${slot + 1}`} icon="items/hunters_pie">{g.s.food[slot] && <Btn onClick={() => { g.setFood(slot, null); close() }}>Put it back in the bank</Btn>}<div class="list">{list.map((id) => <button type="button" class="rowcard" key={id} onClick={() => { if (act(g.setFood(slot, id), 'eat')) close() }}><Art k={ITEMS[id].icon} s={44} /><span><b>{ITEMS[id].name}</b><small>Heals {fmt(g.healOf(id))}{ITEMS[id].buff ? `. ${ITEMS[id].buff!.text}` : ''}</small></span><i>{fmt(g.count(id))}</i></button>)}{!list.length && <p class="dim">No food in the bank. Cook some, or buy bread in Hearthmere.</p>}</div></Sheet>
}

// ---------------------------------------------------------------- equipment
const DOLL: Slot[][] = [['cape', 'head', 'amulet'], ['weapon', 'body', 'shield'], ['gloves', 'legs', 'ring'], ['ammo', 'boots']]
const BLANK: Record<Slot, string> = { weapon: 'items/iron_sword', shield: 'items/iron_shield', head: 'items/iron_helm', body: 'items/iron_platebody', legs: 'items/iron_platelegs', gloves: 'items/iron_gauntlets', boots: 'items/iron_boots', cape: 'items/travellers_cloak', amulet: 'items/gold_amulet', ring: 'items/gold_ring', ammo: 'items/iron_arrow' }
export function Equipment() {
  const g = app.g, s = g.s, a = mine(g)
  const sets = g.activeSets()
  const racks = 1 + g.mod('loadouts')
  return (
    <>
      <Head region="shattered" icon="items/steel_platebody" title="Equipment" sub={`Combat level ${g.combatLevel()}. ${a.weapon ? `Fighting with ${a.style === 'melee' ? 'steel' : a.style === 'ranged' ? 'a bow' : 'magic'}.` : 'Fighting with bare hands.'}`} />
      <div class="two">
        <Panel title="Worn" right={<span class="row">{(['melee', 'ranged', 'magic'] as Style[]).map((k) => <Btn key={k} kind="sm" title={`Wear the best ${k} gear you own`} onClick={() => { const was = JSON.stringify(s.equip); const any = g.equipBest(k); if (!any) toast({ tone: 'plain', text: `You have no ${k} weapon you can use yet`, key: 'best' }); else if (JSON.stringify(s.equip) === was) toast({ tone: 'plain', text: `That is already the best ${k} gear you have`, key: 'best' }); act({ ok: true }, 'block') }}>Best {k}</Btn>)}</span>}>
          <div class="doll"><div class="figure"><Portrait s={330} plain /></div>{DOLL.flat().map((slot) => { const id = s.equip[slot]; return <div class={`slot s-${slot}`} key={slot}>{id ? <Cell id={id} n={slot === 'ammo' ? s.ammo : undefined} s={58} /> : <button type="button" class="cell void" aria-label={`${SLOT_NAME[slot]}: empty`} onClick={() => open(() => <SlotSheet slot={slot} />)}><Art k={BLANK[slot]} s={46} /></button>}<button type="button" class="swap" onClick={() => open(() => <SlotSheet slot={slot} />)}>{SLOT_NAME[slot]}</button></div> })}</div>
          {sets.map((k) => <div class="setbox on" key={k}><b>{SETS[k].name} set complete</b><br />{SETS[k].text}</div>)}
        </Panel>
        <div>
          <Panel title="Your numbers"><table class="stats wide"><tbody>
            <tr><th>Largest hit</th><td>{fmt(a.max)}</td></tr><tr><th>Attack speed</th><td>{secs(a.speed)}</td></tr><tr><th>Accuracy</th><td>{fmt(a.roll)}</td></tr><tr><th>Critical chance</th><td>{pct(a.crit)}</td></tr>
            <tr><th>Melee defence</th><td>{fmt(a.defRoll[0])}</td></tr><tr><th>Ranged defence</th><td>{fmt(a.defRoll[1])}</td></tr><tr><th>Magic defence</th><td>{fmt(a.defRoll[2])}</td></tr><tr><th>Damage reduction</th><td>{pct(a.dr)}</td></tr><tr><th>Evasion</th><td>{pct(a.evade)}</td></tr><tr><th>Health</th><td>{fmt(g.maxHp())}</td></tr></tbody></table></Panel>
          <Panel title="Saved sets" right={racks < 4 && <Btn kind="sm" onClick={() => go('shops', 'upgrades')}>More racks</Btn>}><div class="list">{Array.from({ length: racks }, (_, i) => { const l = s.loadouts[i]; return <div class="rowcard" key={i}><span class="mini">{l ? Object.values(l.equip).slice(0, 5).map((id) => <Art key={id} k={ITEMS[id!].icon} s={28} />) : <small>Empty rack</small>}</span><Btn kind="sm" onClick={() => { g.saveLoadout(i, `Set ${i + 1}`); act({ ok: true }) }}>Save</Btn>{l && <Btn kind="sm gold" onClick={() => act(g.wearLoadout(i), 'block')}>Wear</Btn>}</div> })}</div></Panel>
        </div>
      </div>
      <Panel title="All your bonuses"><p class="dim">From equipment, mastery pools, your house, talents, pets, quests, discoveries and potions together.</p><ModList mods={Object.fromEntries(Object.entries(g.mods()).filter(([, v]) => Math.abs(v) > 0.04).sort((x, y) => x[0].localeCompare(y[0])))} /></Panel>
    </>
  )
}
function SlotSheet({ slot }: { slot: Slot }) {
  const g = useGame()
  const list = g.s.order.filter((id) => ITEMS[id].equip?.slot === slot).sort((a, b) => (ITEMS[b].tier ?? 0) - (ITEMS[a].tier ?? 0) || ITEMS[b].value - ITEMS[a].value)
  return <Sheet title={SLOT_NAME[slot]} icon={g.s.equip[slot] ? ITEMS[g.s.equip[slot]!].icon : BLANK[slot]}>{g.s.equip[slot] && <Btn onClick={() => { g.unequip(slot); bump() }}>Take off {ITEMS[g.s.equip[slot]!].name}</Btn>}<div class="list">{list.map((id) => { const c = g.canEquip(id), e = ITEMS[id].equip!; return <div class="rowcard" key={id}><button type="button" class="plain" onClick={() => open(() => <ItemSheet id={id} />)}><Art k={ITEMS[id].icon} s={46} /><span><b class={`rn ${rar(ITEMS[id].rarity)}`}>{ITEMS[id].name}</b><small>{c.ok ? [e.acc && `accuracy ${e.acc}`, e.str && `power ${e.str}`, e.def && `defence ${e.def.join('/')}`, e.passiveText].filter(Boolean).join(', ') : c.why}</small></span></button><Btn kind="gold sm" off={!c.ok} onClick={() => { if (act(g.equip(id), 'block')) close() }}>Wear</Btn></div> })}{!list.length && <p class="dim">Nothing in the bank fits here. Smithing, Fletching and Crafting make most of it, and monsters drop the rest.</p>}</div></Sheet>
}
void SLOTS
