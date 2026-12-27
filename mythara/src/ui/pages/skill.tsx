/** A skill's own page: its level, its mastery pool, and a card for everything it lets you do. */
import { useMemo, useState } from 'preact/hooks'
import { ACTIVITIES, ACTIVITY, BY_SKILL, CROPS, PLOTS } from '../../data/activities'
import { ITEMS } from '../../data/items'
import { BEYOND, LEGEND } from '../../data/legends'
import { OPENABLES } from '../../data/loot'
import { PRAYERS } from '../../data/magic'
import { BOSSES, MONSTER } from '../../data/monsters'
import { SKILL } from '../../data/skills'
import { REGION } from '../../data/world'
import type { Activity, Crop, SkillId } from '../../engine/types'
import { masteryProgress, progress, TOP_LEVEL, xpFor } from '../../engine/xp'
import { dur, fmt, full, modText, odds, pct, secs } from '../format'
import { Art, Bar, Btn, Cell, Empty, Head, Icon, ModList, Need, Panel, rar, Sheet, Tabs, Luck } from '../kit'
import { act, app, bump, close, go, open, since, useGame } from '../store'
import { ItemSheet } from '../item'
import { PrayerBook } from './combat'

export const SCENE: Partial<Record<SkillId, string>> = { woodcutting: 'whisperwood', mining: 'copperfang', fishing: 'coast', foraging: 'verdant', hunter: 'frostveil', archaeology: 'sunscar', farming: 'hearthmere', thieving: 'gallowmoor', cartography: 'highlands', firemaking: 'whisperwood', cooking: 'hearthmere', smithing: 'cinderforge', fletching: 'whisperwood', crafting: 'sunscar', herblore: 'gloomdeep', runecrafting: 'skyreach', construction: 'hearthmere', attack: 'copperfang', strength: 'highlands', defence: 'shattered', hitpoints: 'verdant', ranged: 'frostveil', magic: 'skyreach', prayer: 'barrows', slayer: 'gallowmoor' }
const seen: Record<string, string> = {}
const quick: Record<string, number> = {}

export function startOrStop(id: string) {
  const g = app.g, t = g.s.task
  if (t?.kind === 'skill' && t.id === id) { g.halt(); bump(); return }
  act(g.start({ kind: 'skill', id, goal: quick[id] ?? 0 }))
}
/** what lies past 99: a bonus for every level, and the weapon at 200 */
function Beyond({ k }: { k: SkillId }) {
  const g = app.g, lv = g.shown(k), n = Math.max(0, lv - 99), w = ITEMS[LEGEND[k]], name = (id: string) => SKILL[id as SkillId]?.name ?? id
  return <button type="button" class={`beyond ${n ? 'on' : ''} ${lv >= TOP_LEVEL ? 'got' : ''}`} onClick={() => open(() => <ItemSheet id={w.id} />)}>
    <Art k={w.icon} s={72} /><span><small>{lv >= TOP_LEVEL ? 'The summit, reached' : 'Level 200'}</small><b>{w.name}</b>
      <em>{n ? <>From {n} level{n > 1 ? 's' : ''} past 99: {Object.entries(BEYOND[k]).map(([m, v]) => modText(m, v * n, name)).join(', ')}</> : <>Each level past 99 adds {Object.entries(BEYOND[k]).map(([m, v]) => fine(m, v, name)).join(' and ')}, for good</>}</em></span></button>
}
const fine = (m: string, v: number, name: (id: string) => string) => modText(m, 1, name).replace(/^\+1/, `+${v}`)
function Card({ a, i }: { a: Activity; i?: number }) {
  const g = app.g, s = g.s
  const t = s.task, on = t?.kind === 'skill' && t.id === a.id
  const can = g.canDo(a)
  const lv = g.level(a.skill)
  const m = g.masteryLevel(a.id), mp = masteryProgress(s.mastery[a.id] ?? 0)
  const has = SKILL[a.skill].mastery
  if (lv < a.level) return <div class="act locked"><Art k={a.icon} s={72} /><b class="name">{a.name}</b><p class="lockline"><Icon n="lock" s={15} />Level {a.level}</p></div>
  const r = g.rate(a)
  const n = g.canMake(a)
  const out = a.outputs?.[0]
  return (
    <div class={`act ${on ? 'on' : ''} ${m >= 99 ? 'gilded' : ''} ${!can.ok ? 'barred' : ''} ${can.ok && n < 1 ? 'short' : ''}`} style={{ '--i': i }}>
      <button type="button" class="hit" aria-pressed={on} aria-label={`${on ? 'Stop' : 'Start'} ${a.name}`} onClick={() => (can.ok ? startOrStop(a.id) : open(() => <ActivitySheet a={a} />))}>
        <span class="verb">{on ? SKILL[a.skill].verb : secs(r.ms)}</span>
        <Art k={a.icon} s={76} />
        <b class="name">{a.name}</b>
        {!can.ok ? <span class="lockline"><Icon n="lock" s={14} />{can.why}</span> : <span class="give">{fmt(r.xp)} XP{out ? <> · {out[2] && out[2] !== out[1] ? `${out[1]}–${out[2]}` : out[1]} × {ITEMS[out[0]].name}</> : a.gold ? <> · {a.gold[0] < 0 ? `${fmt(-a.gold[0])} gold each` : `${fmt(a.gold[0])}–${fmt(a.gold[1])} gold`}</> : null}</span>}
        {a.success && can.ok && <span class="odds">{pct(r.success, 0)} success</span>}
      </button>
      {a.inputs && can.ok && <div class="needs">{a.inputs.map(([id, k]) => <Need key={id} id={id} have={g.count(id)} need={k} />)}</div>}
      <div class="foot">{has && <span class="mast" title={`Mastery ${m}`}><Icon n="star" s={14} /><b>{m}</b><Bar pct={mp.pct} cls="mini" label="Mastery" /></span>}<Btn kind="icon sm" title={`${a.name}: details, goals and queue`} onClick={() => open(() => <ActivitySheet a={a} />)}><Icon n="more" s={18} /></Btn></div>
      {on && <Bar cls="run" f={() => { const x = app.g.s.task; return !x || x.stun ? 0 : (x.t + since()) / app.g.rateNow().ms }} label="Progress" />}
      {on && t!.stun ? <span class="stun">{a.fail?.stunMs ? 'Caught!' : 'Resting'} {secs(t!.stun)}</span> : null}
      {on && app.gains.filter((x) => x.activity === a.id).map((x) => <span class="gain" key={x.id}>{x.text}</span>)}
    </div>
  )
}
export function ActivitySheet({ a }: { a: Activity }) {
  const g = useGame()
  const def = SKILL[a.skill], r = g.rate(a), can = g.canDo(a), n = g.canMake(a), m = g.masteryLevel(a.id), p = masteryProgress(g.s.mastery[a.id] ?? 0)
  const [goal, setGoal] = useState(quick[a.id] ?? 0)
  const set = (x: number) => { quick[a.id] = x; setGoal(x) }
  const on = g.s.task?.kind === 'skill' && g.s.task.id === a.id
  const cost = def.mastery ? g.poolCost(a.id) : 0
  const count = Math.min(goal || Infinity, n)
  const lp = progress(g.s.xp[a.skill]), climb = lp.level < TOP_LEVEL ? Math.ceil((lp.need - lp.into) / Math.max(0.01, r.xp * (r.success / 100))) : 0
  return (
    <Sheet title={<>{a.name}<small>{def.name} {a.level}{a.region ? ` · ${REGION[a.region].name}` : ''}</small></>} icon={a.icon} foot={<>
      <Btn kind={on ? 'red' : 'gold'} off={!can.ok || (!on && n < 1)} onClick={() => { if (on) { g.halt(); bump() } else act(g.start({ kind: 'skill', id: a.id, goal })); close() }}>{on ? 'Stop' : 'Start'}</Btn>
      <Btn off={!can.ok} onClick={() => { if (act(g.enqueue({ kind: 'skill', id: a.id, goal }))) close() }}><Icon n="queue" s={18} />Add to queue ({g.queueUsed()}/{g.queueSlots()})</Btn></>}>
      {a.desc && <p class="lore">{a.desc}</p>}
      {!can.ok && <p class="lockline"><Icon n="lock" s={15} />{can.why}</p>}
      <div class="facts"><span>Time <b>{secs(r.ms)}</b></span><span>Experience <b>{fmt(r.xp)}</b></span><span>Per hour <b>{fmt(r.xpHour)}</b></span>{a.success && <span>Success <b>{pct(r.success)}</b></span>}{r.double > 0 && <span>Double <b>{pct(r.double)}</b></span>}{r.save > 0 && <span>Materials kept <b>{pct(r.save)}</b></span>}{r.tool && <span>Tool <b>{ITEMS[r.tool].name}</b></span>}</div>
      <div class="goal"><h3>How many</h3><div class="row chips">{[0, 10, 50, 100, 500].map((x) => <button type="button" key={x} class={goal === x ? 'on' : ''} onClick={() => set(x)}>{x || 'No limit'}</button>)}{climb > 0 && climb < 1e6 && <button type="button" class={goal === climb ? 'on' : ''} onClick={() => set(climb)}>To level {lp.level + 1}</button>}<input id="goal-n" type="number" inputMode="numeric" min={0} placeholder="Other" value={[0, 10, 50, 100, 500, climb].includes(goal) ? '' : goal} onInput={(e) => set(Math.max(0, Math.floor(+e.currentTarget.value) || 0))} aria-label="Another amount" /></div>
        {Number.isFinite(count) && count > 0 && <p class="dim">{fmt(count)} will take about {dur(count * r.ms)} and earn {fmt(count * r.xp * (r.success / 100))} XP.</p>}</div>
      {a.inputs && <div><h3>Uses</h3><div class="needs big">{a.inputs.map(([i, k]) => <Need key={i} id={i} have={g.count(i)} need={k} />)}</div></div>}
      {(a.outputs || a.drops) && <div class="where"><h3>Gives</h3>
        {a.outputs?.map(([i, lo, hi]) => <button type="button" key={i} onClick={() => open(() => <ItemSheet id={i} />)}><Art k={ITEMS[i].icon} s={30} /><span class={`rn ${rar(ITEMS[i].rarity)}`}>{hi && hi !== lo ? `${lo}–${hi}` : lo} × {ITEMS[i].name}</span><i>Always</i></button>)}
        {a.drops?.map((d) => <button type="button" key={d.item} onClick={() => open(() => <ItemSheet id={d.item} />)}><Art k={ITEMS[d.item].icon} s={30} /><span class={`rn ${rar(ITEMS[d.item].rarity)}`}>{d.max > 1 ? `${d.min}–${d.max} × ` : ''}{ITEMS[d.item].name}</span><i class={d.rare ? 'gold' : ''}>{odds(g.dropOdds(d))}<Luck x={g.luck(d)} /></i></button>)}</div>}
      {a.fail && <p class="dim">{a.fail.text}</p>}
      {def.mastery && <div class="mastery"><h3>Mastery {m}</h3><Bar pct={p.pct} cls="star">{m >= 99 ? 'Mastered' : `${fmt(p.into)} / ${fmt(p.need)}`}</Bar><p class="dim">{def.mastery.perText}</p>
        <ul class="steps">{def.mastery.steps.map((s) => <li key={s.level} class={m >= s.level ? 'got' : ''}><b>{s.level}</b>{s.text}</li>)}</ul>
        {m < 99 && <Btn off={(g.s.pool[a.skill] ?? 0) < cost} onClick={() => act(g.spendPool(a.id), 'mastery')}>Raise to {m + 1} for {fmt(cost)} from the pool ({fmt(g.s.pool[a.skill] ?? 0)})</Btn>}</div>}
    </Sheet>
  )
}
function PoolSheet({ k }: { k: SkillId }) {
  const g = useGame(), def = SKILL[k], now = g.poolPct(k)
  const list = BY_SKILL[k] ?? []
  return <Sheet title={<>{def.name} mastery pool<small>{full(g.s.pool[k] ?? 0)} of {full(g.poolMax(k))}</small></>} icon={`skills/${k}`}>
    <p>Everything you do here adds a quarter of its mastery experience to a shared pool. Fill it for lasting bonuses, or spend it to raise a single activity. Spending can drop you below a bonus, so mind the marks.</p>
    <div class="poolbar"><Bar pct={now} cls="star" />{def.pool!.map((x) => <i key={x.pct} style={{ left: `${x.pct}%` }} class={now >= x.pct ? 'got' : ''} />)}</div>
    <ul class="steps">{def.pool!.map((x) => <li key={x.pct} class={now >= x.pct ? 'got' : ''}><b>{x.pct}%</b>{x.text}</li>)}</ul>
    <h3>Masteries</h3><div class="mgrid">{list.map((a) => <button type="button" key={a.id} class={g.masteryLevel(a.id) >= 99 ? 'got' : ''} onClick={() => open(() => <ActivitySheet a={a} />)}><Art k={a.icon} s={34} /><b>{g.masteryLevel(a.id)}</b></button>)}</div>
  </Sheet>
}
function Milestones({ k }: { k: SkillId }) {
  const g = app.g, lv = g.level(k)
  const list = useMemo(() => [...ACTIVITIES.filter((a) => a.skill === k).map((a) => ({ level: a.level, icon: a.icon, text: a.name })), ...(k === 'farming' ? [...CROPS.map((c) => ({ level: c.level, icon: c.icon, text: `Grow ${c.name}` })), ...PLOTS.map((p) => ({ level: p.level, icon: 'items/compost', text: `Plot: ${p.name}` }))] : []), ...(k === 'prayer' ? PRAYERS.map((p) => ({ level: p.level, icon: p.icon, text: p.name })) : []), ...Object.values(ITEMS).filter((i) => i.equip?.req[k] && i.id !== LEGEND[k] && !i.equip.passiveText?.startsWith('+9')).filter((i) => !['smithing', 'crafting', 'fletching'].includes(k)).map((i) => ({ level: i.equip!.req[k]!, icon: i.icon, text: `Wear ${i.name}` }))].sort((a, b) => a.level - b.level), [k])
  return <Sheet title={`${SKILL[k].name} milestones`} icon={`skills/${k}`}><div class="miles">{list.map((x, i) => <div key={i} class={lv >= x.level ? 'got' : ''}><b>{x.level}</b><Art k={x.icon} s={30} /><span>{x.text}</span></div>)}<div class={lv >= 99 ? 'got' : ''}><b>99</b><Art k={`capes/${k}`} s={30} /><span>{SKILL[k].name} cape: {SKILL[k].cape.text}</span></div></div><Beyond k={k} /></Sheet>
}

/** how long at this rate, for the skill being trained */
function Pace({ id }: { id: SkillId }) {
  const g = app.g, t = g.s.task
  if (t?.kind !== 'skill' || ACTIVITY[t.id]?.skill !== id) return null
  const rate = g.rateNow().xpHour, xp = g.s.xp[id], p = progress(xp), lv = g.level(id)
  if (!(rate > 0)) return null
  const at = (l: number) => dur(((xpFor(l) - xp) / rate) * 3_600_000)
  const next = (BY_SKILL[id] ?? []).filter((a) => a.level > lv).sort((a, b) => a.level - b.level)[0]
  return <p class="pace"><span><b>{fmt(rate)}</b> XP an hour</span>{p.level < TOP_LEVEL && <span>Level {p.level + 1} in <b>{at(p.level + 1)}</b></span>}{next && next.level > p.level + 1 && <span>{next.name} in <b>{at(next.level)}</b></span>}</p>
}
export function SkillPage({ id }: { id: SkillId }) {
  const def = SKILL[id]
  if (!def) { queueMicrotask(() => go('skills')); return null }
  const g = app.g, p = progress(g.s.xp[id])
  return (
    <div class="skillpage" style={{ '--c': def.colour }}>
      <Head region={SCENE[id]!} icon={`skills/${id}`} title={def.name} sub={def.desc} right={<div class="lvl"><b>{p.level}</b><span>/{p.level < 99 ? 99 : TOP_LEVEL}</span></div>}>
        <div class="xprow"><Bar pct={p.pct} cls="xp tall" label="Experience">{p.level >= TOP_LEVEL ? full(g.s.xp[id]) : `${full(p.into)} / ${full(p.need)} XP to level ${p.level + 1}`}</Bar><Pace id={id} /></div>
      </Head>
      <div class="tools">
        {def.mastery && <button type="button" class="pool" onClick={() => open(() => <PoolSheet k={id} />)}><Icon n="star" s={16} /><span>Mastery pool</span><Bar pct={g.poolPct(id)} cls="star" label="Mastery pool" /><b>{pct(g.poolPct(id))}</b></button>}
        <Btn kind="sm" onClick={() => open(() => <Milestones k={id} />)}>Milestones</Btn>
      </div>
      {p.level >= 99 && <Beyond k={id} />}
      {id === 'farming' ? <Farm /> : id === 'slayer' ? <Slayer /> : id === 'cartography' ? <Maps /> : ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic'].includes(id) ? <Train id={id} /> : <Acts id={id} />}
      {id === 'prayer' && <PrayerBook />}
    </div>
  )
}
function Acts({ id }: { id: SkillId }) {
  const list = BY_SKILL[id] ?? []
  const groups = [...new Set(list.map((a) => a.group ?? ''))]
  const g = app.g, lv = g.level(id)
  const [grp, setGrp] = useState(() => seen[id] ?? groups.filter((x) => list.some((a) => (a.group ?? '') === x && a.level <= lv && !/^Secret/.test(x)))[0] ?? groups[0])
  const show = list.filter((a) => (a.group ?? '') === grp).sort((a, b) => (id === 'smithing' ? 0 : a.level - b.level))
  const open_ = show.filter((a) => a.level <= lv), next = show.filter((a) => a.level > lv).sort((a, b) => a.level - b.level)
  return (
    <>
      {groups.length > 1 && <Tabs items={groups.map((x) => { const min = Math.min(...list.filter((a) => (a.group ?? '') === x).map((a) => a.level)); return [x, <>{lv < min && <Icon n="lock" s={13} />}{x}</>] })} value={grp} set={(x) => { seen[id] = x; setGrp(x) }} />}
      {g.s.hearth.left > 0 && id === 'firemaking' && <p class="hearth"><Art k="items/ember_core" s={28} />Your Hearthfire gives +{g.hearthPct()}% experience for another {dur(g.s.hearth.left)}.</p>}
      <div class="acts">{open_.map((a, i) => <Card a={a} key={a.id} i={i} />)}{next.map((a) => <Card a={a} key={a.id} />)}</div>
      {id === 'thieving' && <p class="dim centre">Getting caught costs health. You have {Math.ceil(g.s.hp)} of {g.maxHp()}.</p>}
    </>
  )
}

// ---------------------------------------------------------------- farming
const KIND = { allotment: 'Allotments', herb: 'Herb beds', tree: 'Tree plots', fruit: 'Orchards' }
function Farm() {
  const g = app.g
  const ready = PLOTS.filter((p) => { const x = g.plotState(p.id); return x && (x.ready || x.sick) })
  return (
    <>
      <div class="tools">{ready.length > 0 && <Btn kind="gold" onClick={() => { for (const p of ready) g.harvest(p.id); bump() }}>Harvest all ({ready.length})</Btn>}<span class="dim">Crops grow in real time, whatever else you do.</span></div>
      {(Object.keys(KIND) as Crop['kind'][]).map((k) => <Panel key={k} title={KIND[k]}><div class="plots">{PLOTS.filter((p) => p.kind === k).map((p) => <Plot key={p.id} p={p} />)}</div></Panel>)}
      {(g.level('hunter') > 0) && <p class="dim centre">Compost is made with Herblore, or bought in Hearthmere. It means bigger harvests and less sickness.</p>}
    </>
  )
}
function Plot({ p }: { p: (typeof PLOTS)[number] }) {
  const g = app.g
  if (!g.plotOpen(p.id)) return <div class="plot locked"><Icon n="lock" s={26} /><b>{p.name}</b><small>Farming {p.level}{p.gold ? `, ${fmt(p.gold)} gold` : ''}</small>{p.gold > 0 && g.level('farming') >= p.level && <Btn kind="sm gold" off={g.s.gold < p.gold} onClick={() => act(g.buyPlot(p.id), 'coins')}>Buy</Btn>}</div>
  const st = g.plotState(p.id)
  if (!st) return <div class="plot empty"><b>{p.name}</b><Btn kind="gold sm" onClick={() => open(() => <PlantSheet p={p} />)}><Icon n="plus" s={16} />Plant</Btn><Compost p={p.id} have={g.s.plots[p.id]?.compost ?? 0} /></div>
  return (
    <div class={`plot ${st.sick ? 'sick' : st.ready ? 'ready' : 'grow'}`}>
      <Art k={st.crop.icon} s={64} cls={st.ready || st.sick ? '' : 'sprout'} /><b>{st.crop.name}</b>
      {st.sick ? <><small>It has fallen ill</small><Btn kind="red sm" onClick={() => act(g.harvest(p.id), 'dig')}>Clear</Btn></> : st.ready ? <Btn kind="gold sm" onClick={() => act(g.harvest(p.id), 'dig')}>Harvest</Btn> : <><Bar pct={st.pct} cls="green" /><small>{dur(st.left, true)}</small><Compost p={p.id} have={st.compost} /></>}
    </div>
  )
}
const Compost = ({ p, have }: { p: string; have: number }) => { const g = app.g; const best = g.has('rich_compost') ? 2 : g.has('compost') ? 1 : 0; return have ? <small class="ok">{have === 2 ? 'Rich compost' : 'Composted'}</small> : best ? <Btn kind="sm" onClick={() => act(g.compost(p, best as 1 | 2), 'dig')}>Compost</Btn> : null }
function PlantSheet({ p }: { p: (typeof PLOTS)[number] }) {
  const g = useGame()
  const list = CROPS.filter((c) => c.kind === p.kind)
  const per = p.kind === 'allotment' ? 3 : 1
  return <Sheet title={<>Plant in {p.name}<small>{per} seed{per > 1 ? 's' : ''} each time</small></>} icon="skills/farming"><div class="list">{list.map((c) => { const lv = g.level('farming') >= c.level, n = g.count(c.seed); return <button type="button" class="rowcard" key={c.id} disabled={!lv || n < per} onClick={() => { if (act(g.plant(p.id, c.id), 'dig')) close() }}><Art k={c.icon} s={46} /><span><b>{c.name}</b><small>{lv ? `${dur(c.minutes * 60000)} · ${fmt(c.xp)} XP · ${c.yield[1]}–${c.yield[2]} ${ITEMS[c.yield[0]].name}` : `Farming ${c.level}`}</small></span><i class={n >= per ? 'ok' : 'no'}>{fmt(n)} seed{n === 1 ? '' : 's'}</i></button> })}</div></Sheet>
}

// ---------------------------------------------------------------- slayer
function Slayer() {
  const g = app.g, c = g.s.contract, m = c && MONSTER[c.monster]
  return (
    <>
      <Panel title="Your contract" right={<span class="dim">{g.s.stats.contracts ?? 0} finished</span>}>
        {m ? <div class="contract"><Art k={m.art} s={120} /><div><h3>{m.name}</h3><p>Level {m.level}, {REGION[m.region].name}</p><Bar pct={((c!.n - c!.left) / c!.n) * 100} cls="tall red">{c!.n - c!.left} of {c!.n}</Bar>
          <div class="row"><Btn kind="gold" onClick={() => { if (act(g.start({ kind: 'fight', id: m.id }), 'hit')) go('combat') }}>Hunt</Btn><Btn onClick={() => act(g.newContract(), 'coins')}>Different contract ({fmt(g.contractSkipCost())} gold)</Btn></div></div></div>
          : <Empty icon="items/slayers_ring">Captain Hale has work. There is always work.<br /><Btn kind="gold" onClick={() => act(g.newContract(true), 'quest')}>Take a contract</Btn></Empty>}
        <label class="check"><input type="checkbox" id="auto-contract" checked={g.s.auto.contract} onChange={(e) => { g.s.auto.contract = e.currentTarget.checked; bump() }} />Take the next contract and keep hunting by myself</label>
        <p class="dim">Contracts pay Slayer experience and Slayer Marks. Every tenth in a row pays four times the marks; you have done {g.s.contractsRow}.</p>
      </Panel>
      <Panel title="Lantern Order stores" right={<span class="gold"><Art k="items/slayer_mark" s={20} />{fmt(g.count('slayer_mark'))}</span>}><p>Captain Hale trades marks for gear made for this work.</p><Btn onClick={() => go('shops', 'hale')}>Visit the stores</Btn></Panel>
      <Panel title="Only slayers may fight these"><div class="miles">{Object.values(MONSTER).filter((x) => x.slayer).sort((a, b) => a.slayer! - b.slayer!).map((x) => <button type="button" key={x.id} class={g.level('slayer') >= x.slayer! ? 'got' : ''} onClick={() => go('combat', x.id)}><b>{x.slayer}</b><Art k={x.art} s={36} /><span>{x.name}</span></button>)}</div></Panel>
    </>
  )
}
// ---------------------------------------------------------------- cartography
function Maps() {
  const g = app.g, list = BY_SKILL.cartography
  const [tab, setTab] = useState<'survey' | 'treasure'>(g.level('cartography') >= 10 && [1, 2, 3, 4].some((i) => g.has(`treasure_map_${i}`)) ? 'treasure' : 'survey')
  return (
    <>
      <Tabs items={[['survey', 'Survey'], ['treasure', 'Treasure maps', [1, 2, 3, 4].reduce((t, i) => t + g.count(`treasure_map_${i}`), 0) || false]]} value={tab} set={setTab} />
      {tab === 'survey' ? <div class="acts wide">{list.filter((a) => a.survey).map((a) => <div class="surv" key={a.id}><div class="pic" style={{ backgroundImage: `url(art/regions/${a.survey}.webp)` }}><b>{Math.floor(g.surveyPct(a.survey!))}%</b></div><Bar pct={g.surveyPct(a.survey!)} cls="mini gold" label="Surveyed" /><Card a={a} /></div>)}</div>
        : <><p class="dim">Maps come from monsters, chests and expeditions. Following one leads to a casket, and caskets hold things nothing else does.</p><div class="acts">{list.filter((a) => a.group === 'Treasure').map((a) => <Card a={a} key={a.id} />)}</div><Panel title="Caskets"><div class="cells">{['casket_1', 'casket_2', 'casket_3', 'casket_4'].filter((i) => OPENABLES[i]).map((i) => <Cell key={i} id={i} n={g.count(i)} dim={!g.count(i)} s={64} />)}</div></Panel></>}
    </>
  )
}
// ---------------------------------------------------------------- combat skills
function Train({ id }: { id: SkillId }) {
  const g = app.g
  const how: Partial<Record<SkillId, string>> = { attack: 'Fight with a melee weapon in the Accurate stance.', strength: 'Fight with a melee weapon in the Aggressive stance.', defence: 'Fight in any defensive stance: Defensive, Longrange or Warding.', hitpoints: 'Hitpoints grows with every point of damage you deal, whatever you fight with.', ranged: 'Fight with a bow and arrows.', magic: 'Fight with a staff. Curses and wards teach a little as well.' }
  const lv = g.combatLevel()
  const near = Object.values(MONSTER).filter((m) => !m.boss && g.s.regions[m.region] && (m.slayer ?? 0) <= g.level('slayer') && m.level <= lv + 6).sort((a, b) => b.level - a.level).slice(0, 6)
  return <>
    <Panel title="How to train"><p>{how[id]}</p><div class="row"><Btn kind="gold" onClick={() => go('combat')}>Go to combat</Btn><Btn onClick={() => go('equipment')}>Change equipment</Btn></div></Panel>
    <Panel title="Good opponents for you"><div class="miles">{near.map((m) => <button type="button" class="got" key={m.id} onClick={() => go('combat', m.id)}><b>{m.level}</b><Art k={m.art} s={40} /><span>{m.name}<small>{REGION[m.region].name}</small></span></button>)}</div></Panel>
    <Panel title="The cape"><div class="contract"><Art k={`capes/${id}`} s={96} /><div><h3>{SKILL[id].name} cape</h3><p>Given at level 99. {SKILL[id].cape.text}.</p><p class="dim">{full(Math.max(0, xpFor(99) - g.s.xp[id]))} experience to go.</p></div></div></Panel>
  </>
}
void BOSSES, void ModList
