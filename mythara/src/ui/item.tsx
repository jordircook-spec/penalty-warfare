/** Everything about one item, and everything you can do with it. */
import { useState } from 'preact/hooks'
import { PLOTS } from '../data/activities'
import { ITEMS } from '../data/items'
import { SOURCES, USES } from '../data/registry'
import { SKILL } from '../data/skills'
import { METALS, HIDES, ROBES } from '../data/tiers'
import { SETS } from '../engine/game'
import type { ItemDef, SkillId, Slot } from '../engine/types'
import { fmt, odds, secs } from './format'
import { Art, Btn, Gold, Icon, ModList, rar, Sheet } from './kit'
import { act, app, bump, close, go, open, useGame } from './store'
import { makeable } from '../engine/plan'
import { PlanSheet } from './plan'

export const SLOT_NAME: Record<Slot, string> = { weapon: 'Weapon', shield: 'Shield', head: 'Head', body: 'Body', legs: 'Legs', gloves: 'Gloves', boots: 'Boots', cape: 'Cape', amulet: 'Amulet', ring: 'Ring', ammo: 'Quiver' }
export const TYPE_NAME: Record<ItemDef['type'], string> = { resource: 'Material', bar: 'Bar', weapon: 'Weapon', armour: 'Armour', jewellery: 'Jewellery', ammo: 'Arrows', tool: 'Tool', food: 'Food', potion: 'Potion', rune: 'Rune', seed: 'Seed', herb: 'Herb', bones: 'Bones', gem: 'Gem', relic: 'Relic', treasure: 'Treasure', tome: 'Tome', token: 'Token' }
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** stats, with the change from what is worn now */
export function EquipStats({ id, compare = true }: { id: string; compare?: boolean }) {
  const e = ITEMS[id].equip!
  const worn = app.g.s.equip[e.slot]
  const w = compare && worn && worn !== id ? ITEMS[worn].equip : undefined
  const row = (name: string, a: number | undefined, b: number | undefined, unit = '') => (a || b ? <tr key={name}><th>{name}</th><td>{Math.round((a ?? 0) * 10) / 10}{unit}</td><td>{w && (a ?? 0) !== (b ?? 0) ? <span class={(a ?? 0) > (b ?? 0) ? 'up' : 'dn'}>{(a ?? 0) > (b ?? 0) ? '+' : ''}{Math.round(((a ?? 0) - (b ?? 0)) * 10) / 10}</span> : null}</td></tr> : null)
  return (
    <table class="stats"><tbody>
      {row('Accuracy', e.acc, w?.acc)}
      {row(e.style === 'magic' || e.for === 'magic' ? 'Spell power' : 'Power', e.str, w?.str, e.style === 'magic' || e.for === 'magic' ? '%' : '')}
      {e.speed && <tr><th>Attack speed</th><td>{secs(e.speed)}</td><td>{w?.speed && w.speed !== e.speed ? <span class={e.speed < w.speed ? 'up' : 'dn'}>{e.speed < w.speed ? 'faster' : 'slower'}</span> : null}</td></tr>}
      {row('Melee defence', e.def?.[0], w?.def?.[0])}{row('Ranged defence', e.def?.[1], w?.def?.[1])}{row('Magic defence', e.def?.[2], w?.def?.[2])}
      {w && <tr><td colSpan={3} class="dim">Compared with your {ITEMS[worn!].name}</td></tr>}
    </tbody></table>
  )
}
export function ItemSheet({ id }: { id: string }) {
  const g = useGame()
  const d = ITEMS[id], n = g.count(id), e = d.equip
  const [amount, setAmount] = useState(1)
  const [sure, setSure] = useState(false)
  const worn = e && g.s.equip[e.slot] === id
  const can = e ? g.canEquip(id) : null
  const set = e?.set && SETS[e.set]
  const y = g.dismantleYield(id)
  const qty = Math.min(Math.max(1, amount), Math.max(1, n))
  const rare = ['epic', 'legendary', 'mythic', 'divine'].includes(d.rarity)
  const sell = () => { if ((rare || g.sellPrice(id) * qty > 5000) && g.s.settings.confirmSell && !sure) { setSure(true); return } act(g.sell(id, qty), 'coins'); setSure(false); if (!g.count(id)) setAmount(1) }
  const tier = d.tier ? [...METALS, ...HIDES, ...ROBES].find((m) => m.id === e?.set)?.name : undefined
  return (
    <Sheet title={<><span class={`rn ${rar(d.rarity)}`}>{d.name}</span><small>{cap(d.rarity)} {e ? SLOT_NAME[e.slot].toLowerCase() : TYPE_NAME[d.type].toLowerCase()}{e?.twoHand ? ', two-handed' : ''}</small></>} icon={d.icon} tone={rar(d.rarity)}
      foot={<>
        {worn && <Btn onClick={() => { g.unequip(e!.slot); bump() }}>Take off</Btn>}
        {e && n > 0 && !worn && <Btn kind="gold" off={!can!.ok} onClick={() => act(g.equip(id), 'block')}>{e.slot === 'ammo' ? 'Fill quiver' : 'Equip'}</Btn>}
        {worn && e!.slot === 'ammo' && n > 0 && <Btn kind="gold" onClick={() => act(g.equip(id), 'block')}>Add {fmt(n)} to quiver</Btn>}
        {(d.heal || d.buff || d.use) && n > 0 && <Btn kind="gold" onClick={() => act(g.use(id), 'eat')}>{d.type === 'potion' ? 'Drink' : 'Eat'}</Btn>}
        {d.heal && n > 0 && g.s.food.map((f, i) => <Btn key={i} onClick={() => act(g.setFood(i, id))}>{f?.id === id ? `Refill slot ${i + 1}` : `Pack in slot ${i + 1}`}</Btn>)}
        {d.type === 'tome' && n > 0 && <Btn kind="gold" off={!!g.s.flags[id]} onClick={() => act(g.use(id), 'rune')}>Read</Btn>}
        {id === 'talent_star' && n > 0 && <Btn kind="gold" onClick={() => act(g.use(id), 'level')}>Use</Btn>}
        {d.opens && n > 0 && <><Btn kind="gold" onClick={() => { close(); act(g.open(id, 1), 'open') }}>Open</Btn>{n > 1 && <Btn onClick={() => { close(); act(g.open(id, Math.min(n, 100)), 'open') }}>Open {fmt(Math.min(n, 100))}</Btn>}</>}
        {makeable(id) && <Btn kind={e && n > 0 ? '' : 'gold'} onClick={() => open(() => <PlanSheet id={id} />)}><Icon n="queue" s={18} />Plan it</Btn>}
        {id.startsWith('treasure_map') && <Btn kind="gold" onClick={() => go('skill', 'cartography')}>Follow the map</Btn>}
        {d.seed && PLOTS.length > 0 && <Btn kind="gold" onClick={() => go('skill', 'farming')}>Go to your farm</Btn>}
        {d.bones && <Btn onClick={() => go('skill', 'prayer')}>Lay to rest</Btn>}
      </>}>
      <p class="lore">{d.desc}</p>
      <div class="facts"><span>In bank <b>{fmt(n)}</b></span>{!d.untradeable && <span>Value <Gold n={g.sellPrice(id)} s={16} /></span>}{tier && <span>Set <b>{tier}</b></span>}<span>Found so far <b>{fmt(g.s.log[id] ?? 0)}</b></span></div>
      {can && !can.ok && <p class="lockline"><Icon n="lock" s={15} />{can.why}</p>}
      {can?.ok && Object.keys(e!.req).length > 0 && <p class="dim">Needs {Object.entries(e!.req).map(([k, v]) => `${SKILL[k as SkillId].name} ${v}`).join(', ')}</p>}
      {e && <EquipStats id={id} />}
      {e?.passiveText ? <p class="passive">{e.passiveText}</p> : <ModList mods={e?.mods} />}
      {e?.special && <p class="passive"><b>{e.special.name}</b>, its own special attack: {e.special.text}</p>}
      {set && <div class="setbox"><b>{set.name} set</b> {set.parts.filter((p) => Object.values(g.s.equip).includes(p)).length}/{set.parts.length} worn<br />{set.text}</div>}
      {d.tool && <p class="passive">{SKILL[d.tool.skill].name} is {d.tool.speed}% faster while you own this. Needs {SKILL[d.tool.skill].name} {d.tool.level}.</p>}
      {d.heal && <p class="passive">Heals {fmt(g.healOf(id))}</p>}
      {d.buff && <p class="passive">{d.buff.text} for {d.buff.minutes} minutes</p>}
      {d.use && <p class="passive">{[d.use.heal && `Restores ${d.use.heal} health`, d.use.faith && `Restores ${d.use.faith} faith`, d.use.cure && `Cures ${d.use.cure.join(' and ')}`].filter(Boolean).join('. ')}</p>}
      {n > 0 && !d.untradeable && <div class="sellbox">
        {n > 1 && <div class="row"><input id="sell-n" type="number" inputMode="numeric" min={1} max={n} value={qty} onInput={(x) => { setAmount(Math.floor(+x.currentTarget.value) || 1); setSure(false) }} aria-label="How many" /><Btn kind="sm" onClick={() => setAmount(Math.max(1, Math.floor(n / 2)))}>Half</Btn><Btn kind="sm" onClick={() => setAmount(Math.max(1, n - 1))}>All but one</Btn><Btn kind="sm" onClick={() => setAmount(n)}>All</Btn></div>}
        <div class="row"><Btn kind={sure ? 'red' : ''} off={!!g.s.locked[id]} onClick={sell}>{sure ? 'Really sell' : 'Sell'} {fmt(qty)} for <Gold n={g.sellPrice(id) * qty} s={18} /></Btn>
          {y && <Btn off={!!g.s.locked[id]} onClick={() => act(g.dismantle(id, qty), 'craft')} title={`Take apart for ${y.map(([i, k]) => `${k * qty} ${ITEMS[i].name}`).join(', ')}`}>Dismantle</Btn>}
          <Btn onClick={() => { g.lock(id); bump() }}><Icon n="lock" s={16} />{g.s.locked[id] ? 'Unlock' : 'Lock'}</Btn></div>
        {y && <p class="dim">Dismantling {fmt(qty)} returns {y.map(([i, k]) => `${fmt(k * qty)} ${ITEMS[i].name}`).join(', ')}.</p>}
      </div>}
      {(g.s.log[id] ?? 0) > 0 && !d.untradeable && d.type !== 'relic' && <label class="check"><input id="on-sight" type="checkbox" checked={!!g.s.junk[id]} disabled={!!g.s.locked[id]} onChange={() => act(g.toggleJunk(id), 'coins')} /><span>Sell on sight<small> Turn every one you find or make straight into gold{!g.s.junk[id] && n > 0 ? `, starting with the ${fmt(n)} you have` : ''}</small></span></label>}
      <Where title="Where to find it" list={SOURCES[id]} /><Where title="What it is for" list={USES[id]} />
    </Sheet>
  )
}
function Where({ title, list }: { title: string; list?: (typeof SOURCES)[string] }) {
  const [all, setAll] = useState(false)
  if (!list?.length) return null
  const show = all ? list : list.slice(0, 6)
  return <div class="where"><h3>{title}</h3>{show.map((s) => <button type="button" key={s.text} disabled={!s.go} onClick={() => { const [p, a] = s.go!; if (p === 'item') open(() => <ItemSheet id={a!} />); else go(p === 'monster' ? 'combat' : p, a) }}><Art k={s.icon} s={30} /><span>{s.text}</span>{s.odds ? <i class={s.rare ? 'gold' : ''}>{odds(s.odds)}</i> : null}</button>)}{list.length > 6 && !all && <Btn kind="sm" onClick={() => setAll(true)}>Show all {list.length}</Btn>}</div>
}
