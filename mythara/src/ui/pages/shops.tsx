import { useState } from 'preact/hooks'
import { ITEMS } from '../../data/items'
import { NPC, REGION, REGIONS, SHOP, SHOPS, UPGRADES } from '../../data/world'
import { fmt } from '../format'
import { Art, artUrl, Btn, Cell, Gold, Head, Icon, Lock, Panel, rar, Sheet, Tabs } from '../kit'
import { EquipStats, ItemSheet } from '../item'
import { act, app, close, go, open, toast, useGame } from '../store'

const regionOf = (shop: string) => REGIONS.find((r) => r.shops.includes(shop))
let last = 'general'
export function Shops() {
  const g = app.g
  const first = SHOP[app.arg] ? app.arg : last
  const [tab, setTab] = useState<'shops' | 'upgrades' | 'history'>(app.arg === 'upgrades' ? 'upgrades' : 'shops')
  const [id, setId] = useState(first)
  last = id
  const shop = SHOP[id], r = regionOf(id), shut = r && !g.s.regions[r.id], npc = NPC[shop.keeper]
  return (
    <>
      <Head region="coast" icon="items/gold" title="Shops" sub="Eighteen counters and a good many opinions." right={<Gold n={g.s.gold} s={26} />} />
      <Tabs items={[['shops', 'Shops'], ['upgrades', 'Upgrades'], ['history', 'Recent trades']]} value={tab} set={setTab} />
      {tab === 'upgrades' && <div class="upgrades">{UPGRADES.map((u) => { const n = g.s.upgrades[u.id] ?? 0, c = g.upgradeCost(u.id); return <div class="rowcard big" key={u.id}><Art k={u.icon} s={60} /><span><b>{u.name}</b><small>{u.text}</small><small>{n} of {u.costs.length} bought</small></span>{c !== undefined ? <Btn kind="gold" off={g.s.gold < c} onClick={() => act(g.buyUpgrade(u.id), 'coins')}><Gold n={c} s={18} /></Btn> : <span class="ok"><Icon n="check" s={18} />All yours</span>}</div> })}</div>}
      {tab === 'history' && <Panel title="Recent trades">{g.s.trades.length ? <div class="list">{g.s.trades.map((t, i) => <div class="rowcard" key={i}><Art k={ITEMS[t.item]?.icon ?? ''} s={36} /><span><b>{t.n > 0 ? 'Bought' : 'Sold'} {fmt(Math.abs(t.n))} {ITEMS[t.item]?.name}</b><small>{new Date(t.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span><i class={t.gold >= 0 ? 'ok' : ''}>{t.gold >= 0 ? '+' : ''}{fmt(t.gold)}</i></div>)}</div> : <p class="dim">Nothing bought or sold yet.</p>}</Panel>}
      {tab === 'shops' && <>
        <div class="keepers">{SHOPS.map((s) => { const x = regionOf(s.id), no = x && !g.s.regions[x.id]; return <button type="button" key={s.id} class={`${s.id === id ? 'on' : ''} ${no ? 'shut' : ''}`} onClick={() => setId(s.id)}><Art k={NPC[s.keeper].art} s={52} /><small>{s.name}</small></button> })}</div>
        <Panel title={shop.name} right={r && <small class="dim">{REGION[r.id].name}</small>}>
          <div class="keeper" style={{ backgroundImage: artUrl(`regions/${r?.id ?? 'hearthmere'}`) }}><Art k={npc.art} s={130} /><p class="say">{shop.desc}</p></div>
          {shut ? <Lock>{r!.name} opens with {g.lacks(r!.req).join(', ')}</Lock> : <>
            {shop.rotating && <><h3>Today only</h3><div class="stock">{g.shelf(id).map((x) => <Line key={x.item} shop={id} item={x.item} price={x.price} left={x.left} />)}</div></>}
            {shop.stock.length > 0 && <div class="stock">{shop.stock.map((x) => <Line key={x.item} shop={id} item={x.item} price={x.price} cur={x.currency} lock={g.lacks(x.req).join(', ')} />)}</div>}</>}
        </Panel>
        <Btn onClick={() => go('bank')}>Sell from the bank</Btn></>}
    </>
  )
}
function Line({ shop, item, price, cur = 'gold', left, lock }: { shop: string; item: string; price: number; cur?: string; left?: number; lock?: string }) {
  const g = app.g, d = ITEMS[item], ok = cur === 'gold' ? g.s.gold >= price : g.has(cur, price)
  return <button type="button" class={`ware ${rar(d.rarity)} ${lock || left === 0 ? 'shut' : ''}`} onClick={() => open(() => <BuySheet shop={shop} item={item} price={price} cur={cur} left={left} lock={lock} />)}><Art k={d.icon} s={50} /><span class="rn">{d.name}</span><small>{lock ? lock : left === 0 ? 'Sold out today' : <span class={ok ? '' : 'no'}><Price n={price} cur={cur} /></span>}{left ? <i> · {left} left</i> : null}</small>{g.count(item) > 0 && <b>{fmt(g.count(item))}</b>}</button>
}
const Price = ({ n, cur }: { n: number; cur: string }) => (cur === 'gold' ? <Gold n={n} s={16} /> : <span class="gold"><Art k={ITEMS[cur].icon} s={18} />{fmt(n)}</span>)
function BuySheet({ shop, item, price, cur, left, lock }: { shop: string; item: string; price: number; cur: string; left?: number; lock?: string }) {
  const g = useGame(), d = ITEMS[item], [n, setN] = useState(1)
  const have = cur === 'gold' ? g.s.gold : g.count(cur), most = Math.min(Math.floor(have / price), left ?? 1e6, 1e6)
  const stack = !(d.equip && d.type !== 'ammo') && d.type !== 'tool'
  return <Sheet title={<><span class={`rn ${rar(d.rarity)}`}>{d.name}</span><small>{SHOP[shop].name}</small></>} icon={d.icon} foot={<><Btn kind="gold" off={!!lock || most < n || left === 0} onClick={() => { if (!act(g.buy(shop, item, n), 'coins')) return; toast({ tone: 'plain', icon: d.icon, text: `Bought ${fmt(n)} × ${d.name}. You have ${g.count(item).toLocaleString('en-GB')}`, key: 'bought' }); if (!stack) close() }}>Buy {fmt(n)} for <Price n={price * n} cur={cur} /></Btn><Btn onClick={() => open(() => <ItemSheet id={item} />)}>More about it</Btn></>}>
    <p class="lore">{d.desc}</p>{lock && <Lock>Needs {lock}</Lock>}
    {d.equip && <EquipStats id={item} />}{d.equip?.passiveText && <p class="passive">{d.equip.passiveText}</p>}{d.heal && <p class="passive">Heals {d.heal}</p>}{d.buff && <p class="passive">{d.buff.text} for {d.buff.minutes} minutes</p>}{d.tool && <p class="passive">{d.tool.speed}% faster work. Needs level {d.tool.level}.</p>}
    <div class="facts"><span>You have <b>{fmt(g.count(item))}</b></span><span>You can afford <b>{fmt(Math.max(0, most))}</b></span></div>
    {stack && <div class="row chips">{[1, 10, 100, 1000].map((x) => <button type="button" key={x} class={n === x ? 'on' : ''} onClick={() => setN(x)}>{fmt(x)}</button>)}<button type="button" class={n === most ? 'on' : ''} disabled={most < 1} onClick={() => setN(Math.max(1, most))}>Most</button><input id="buy-n" type="number" inputMode="numeric" min={1} value={n} onInput={(e) => setN(Math.max(1, Math.floor(+e.currentTarget.value) || 1))} aria-label="How many" /></div>}
  </Sheet>
}
void Cell
