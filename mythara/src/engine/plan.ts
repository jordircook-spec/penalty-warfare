/** Works out how to get something: what to gather, what to make and in which order, counting what is already in the bank. */
import { ACTIVITIES } from '../data/activities'
import { ITEMS } from '../data/items'
import { SHOPS } from '../data/world'
import type { Game } from './game'
import type { Activity } from './types'

export interface Step { a: Activity; item: string; /** how many the bank should hold when this step is done */ until: number; runs: number; ms: number; xp: number; why?: string }
export interface Plan { item: string; n: number; steps: Step[]; buy: { item: string; n: number; shop: string; gold: number }[]; missing: { item: string; n: number }[]; ms: number; gold: number; ok: boolean }

const MAKES: Record<string, Activity[]> = {}
for (const a of ACTIVITIES) for (const [i] of a.outputs ?? []) (MAKES[i] ??= []).push(a)
export const makeable = (id: string) => id in MAKES

const per = (a: Activity, item: string) => { const o = a.outputs!.find(([i]) => i === item)!; return o[2] ? (o[1] + o[2]) / 2 : o[1] }

export function plan(g: Game, item: string, n: number): Plan {
  const spare: Record<string, number> = {}
  const need = new Map<string, number>()
  const order: string[] = []
  const buy: Plan['buy'] = [], missing: Plan['missing'] = []
  const pick = (id: string) => {
    const all = (MAKES[id] ?? []).filter((a) => !a.inputs?.some(([i]) => i === id))
    const can = all.filter((a) => g.canDo(a).ok)
    const cost = (a: Activity) => g.rate(a).ms / per(a, id) / (g.rate(a).success / 100)
    return can.length ? can.sort((a, b) => cost(a) - cost(b))[0] : all.sort((a, b) => a.level - b.level)[0]
  }
  const chosen: Record<string, Activity> = {}
  const want = (id: string, k: number, path: string[]) => {
    spare[id] ??= path.length ? g.count(id) : 0 // the thing itself is always made afresh
    const used = Math.min(spare[id], k)
    spare[id] -= used
    k -= used
    if (k <= 0) return
    const a = path.includes(id) ? undefined : (chosen[id] ??= pick(id)!)
    if (!a || !g.canDo(a).ok) {
      const s = SHOPS.find((x) => x.stock.some((y) => y.item === id && (y.currency ?? 'gold') === 'gold' && g.meets(y.req)))
      const line = s?.stock.find((y) => y.item === id)
      if (s && line) { const b = buy.find((x) => x.item === id); if (b) { b.n += k; b.gold += k * line.price } else buy.push({ item: id, n: k, shop: s.id, gold: k * line.price }); return }
      if (!a) { const m = missing.find((x) => x.item === id); if (m) m.n += k; else missing.push({ item: id, n: k }); return }
    }
    const was = runsFor(id)
    need.set(id, (need.get(id) ?? 0) + k)
    const more = runsFor(id) - was
    for (const [i, q] of a.inputs ?? []) want(i, q * more, [...path, id])
    // an ingredient always comes before everything made from it
    const at = order.indexOf(id)
    if (at >= 0) order.splice(at, 1)
    order.push(id)
  }
  const runsFor = (id: string) => { const a = chosen[id], k = need.get(id) ?? 0; if (!a || !k) return 0; const sure = Math.min(100, g.rate(a).success) / 100; return Math.ceil(k / per(a, id) / sure * (sure < 1 ? 1.06 : 1)) }
  want(item, n, [])
  const steps = sorted(order, chosen).map((id): Step => {
    const a = chosen[id], r = g.rate(a), runs = runsFor(id), c = g.canDo(a)
    return { a, item: id, until: g.count(id) + need.get(id)!, runs, ms: runs * r.ms, xp: runs * r.xp * (r.success / 100), why: c.ok ? undefined : c.why }
  })
  const gold = buy.reduce((t, b) => t + b.gold, 0) + steps.reduce((t, s) => t + (s.a.gold && s.a.gold[0] < 0 ? -s.a.gold[0] * s.runs : 0), 0)
  return { item, n, steps, buy, missing, gold, ms: steps.reduce((t, s) => t + s.ms, 0), ok: steps.length + buy.length > 0 && !missing.length && steps.every((s) => !s.why) && g.s.gold >= gold }
}
/** ingredients first */
function sorted(ids: string[], chosen: Record<string, Activity>) {
  const out: string[] = [], seen = new Set<string>()
  const visit = (id: string) => { if (seen.has(id)) return; seen.add(id); for (const [i] of chosen[id]?.inputs ?? []) if (ids.includes(i)) visit(i); out.push(id) }
  ids.forEach(visit)
  return out
}
/** a short name for what a step does */
export const stepName = (s: Step) => `${s.a.name}: ${ITEMS[s.item].name}`
