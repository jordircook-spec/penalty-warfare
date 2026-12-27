/** "I want one of those": every step of the way there, worked out and done in order. */
import { useState } from 'preact/hooks'
import { ITEMS } from '../data/items'
import { SKILL } from '../data/skills'
import { SHOP } from '../data/world'
import { plan } from '../engine/plan'
import type { SkillId } from '../engine/types'
import { levelFor, TOP_LEVEL } from '../engine/xp'
import { dur, fmt } from './format'
import { Art, Btn, Gold, Icon, rar, Sheet } from './kit'
import { act, app, close, go, open, useGame } from './store'
import { ItemSheet } from './item'

const MANY = new Set(['resource', 'bar', 'food', 'potion', 'rune', 'ammo', 'herb', 'gem', 'bones'])
export function PlanSheet({ id }: { id: string }) {
  const g = useGame(), d = ITEMS[id]
  const [n, set] = useState(MANY.has(d.type) ? 10 : 1)
  const p = plan(g, id, n)
  const xp: Partial<Record<SkillId, number>> = {}
  for (const s of p.steps) xp[s.a.skill] = (xp[s.a.skill] ?? 0) + s.xp
  const ups = (Object.entries(xp) as [SkillId, number][]).map(([k, x]) => ({ k, from: g.shown(k), to: levelFor(g.s.xp[k] + x, TOP_LEVEL) })).filter((x) => x.to > x.from)
  const why = p.missing.length ? `Nobody can make ${ITEMS[p.missing[0].item].name}: it has to be found` : p.steps.find((s) => s.why)?.why ?? (g.s.gold < p.gold ? `${fmt(p.gold - g.s.gold)} more gold is needed` : '')
  return (
    <Sheet title={<>Plan: {d.name}<small>{g.count(id) ? `You have ${fmt(g.count(id))} already` : 'You have none yet'}</small></>} icon={d.icon} tone={rar(d.rarity)}
      foot={<><Btn kind="gold" off={!p.ok} onClick={() => { if (act(g.startPlan(id, n), 'quest')) close() }}>Do it all</Btn><Btn onClick={() => open(() => <ItemSheet id={id} />)}>Back</Btn></>}>
      <div class="row chips">{[1, 10, 50, 100].map((x) => <button type="button" key={x} class={n === x ? 'on' : ''} onClick={() => set(x)}>{x}</button>)}<input id="plan-n" type="number" inputMode="numeric" min={1} max={100000} placeholder="Other" value={[1, 10, 50, 100].includes(n) ? '' : n} onInput={(e) => set(Math.min(100000, Math.max(1, Math.floor(+e.currentTarget.value) || 1)))} aria-label="How many to make" /></div>
      {p.steps.length > 0 && <div class="facts"><span>Takes <b>{dur(p.ms)}</b></span>{p.gold > 0 && <span>Costs <Gold n={p.gold} s={16} /></span>}<span>Steps <b>{p.steps.length + p.buy.length}</b></span></div>}
      {why && <p class="lockline"><Icon n="lock" s={15} />{why}</p>}
      <ol class="plan">
        {p.buy.map((b) => <li key={`b${b.item}`}><button type="button" onClick={() => go('shops', b.shop)}><Art k={ITEMS[b.item].icon} s={40} /><span><b>Buy {fmt(b.n)} {ITEMS[b.item].name}</b><small>{SHOP[b.shop].name}</small></span><i><Gold n={b.gold} s={15} /></i></button></li>)}
        {p.steps.map((s) => <li key={s.item} class={s.why ? 'shut' : ''}><button type="button" onClick={() => go('skill', s.a.skill)}><Art k={s.a.icon} s={40} /><span><b>{s.a.name}</b><small>{s.why ?? `${SKILL[s.a.skill].name}, about ${fmt(s.runs)} time${s.runs === 1 ? '' : 's'}`}</small></span><i>{dur(s.ms)}</i></button></li>)}
        {p.missing.map((m) => <li key={`m${m.item}`} class="shut"><button type="button" onClick={() => open(() => <ItemSheet id={m.item} />)}><Art k={ITEMS[m.item].icon} s={40} /><span><b>Find {fmt(m.n)} {ITEMS[m.item].name}</b><small>See where it comes from</small></span><i><Icon n="right" s={16} /></i></button></li>)}
      </ol>
      {ups.length > 0 && <p class="ok">On the way: {ups.map((u) => `${SKILL[u.k].name} ${u.from} to ${u.to}`).join(', ')}.</p>}
      <p class="dim">Anything already in your bank is used first. It takes one place in the queue however many steps there are, and carries on while you are away.{g.s.task && !g.s.task.plan ? ' What you are doing now is picked up again afterwards.' : ''}</p>
    </Sheet>
  )
}
void app
