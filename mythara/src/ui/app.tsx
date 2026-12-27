import { Component, type ComponentChildren, type VNode } from 'preact'
import { useState } from 'preact/hooks'
import { ACTIVITY } from '../data/activities'
import { MONSTER } from '../data/monsters'
import { ARTISAN, COMBAT_IDS, GATHERING, SKILL } from '../data/skills'
import { DUNGEON } from '../data/world'
import { taskIcon, taskName } from '../engine/game'
import type { SkillId } from '../engine/types'
import { progress } from '../engine/xp'
import { dur, fmt } from './format'
import { Art, Bar, Btn, Gold, Icon, rar, Sheet } from './kit'
import { Portrait } from './pages/character'
import { app, bump, go, open, since, useGame } from './store'
import { Home } from './pages/home'
import { Skills } from './pages/skills'
import { SkillPage } from './pages/skill'
import { Combat } from './pages/combat'
import { Quests } from './pages/quests'
import { Bank, Equipment, Satchel } from './pages/bank'
import { Shops } from './pages/shops'
import { RegionPage, World } from './pages/world'
import { Dungeons } from './pages/dungeons'
import { Achievements, Collections } from './pages/collections'
import { Pets } from './pages/pets'
import { Character } from './pages/character'
import { Season } from './pages/season'
import { Options } from './pages/options'
import { AwayReport, Begin, Clash, Opened } from './pages/moments'
import { Falling, Sky, skyBadge } from './pages/sky'
import { openFinder, setPages } from './find'
import { ITEMS } from '../data/items'

export const NAV: { id: string; name: string; icon: string; page: () => VNode }[] = [
  { id: 'home', name: 'Home', icon: 'items/last_lantern', page: () => <Home /> },
  { id: 'skills', name: 'Skills', icon: 'items/steel_pickaxe', page: () => <Skills /> },
  { id: 'combat', name: 'Combat', icon: 'items/steel_sword', page: () => <Combat key={['spells', 'prayers', 'bosses'].includes(app.arg) ? app.arg : 'fight'} /> },
  { id: 'quests', name: 'Quests', icon: 'items/scroll', page: () => <Quests /> },
  { id: 'inventory', name: 'Satchel', icon: 'items/casket_1', page: () => <Satchel /> },
  { id: 'equipment', name: 'Equipment', icon: 'items/steel_platebody', page: () => <Equipment /> },
  { id: 'bank', name: 'Bank', icon: 'items/casket_2', page: () => <Bank /> },
  { id: 'shops', name: 'Shops', icon: 'items/gold', page: () => <Shops key={app.arg} /> },
  { id: 'world', name: 'World', icon: 'items/treasure_map_2', page: () => <World /> },
  { id: 'dungeons', name: 'Dungeons', icon: 'items/crypt_key', page: () => <Dungeons key={app.arg} /> },
  { id: 'sky', name: 'The Sky', icon: 'items/star_fragment', page: () => <Sky key={app.arg} /> },
  { id: 'season', name: 'Tasks', icon: 'items/season_token', page: () => <Season /> },
  { id: 'achievements', name: 'Achievements', icon: 'items/talent_star', page: () => <Achievements /> },
  { id: 'collections', name: 'Collections', icon: 'items/tome_of_storms', page: () => <Collections key={app.arg} /> },
  { id: 'pets', name: 'Pets', icon: 'items/feather', page: () => <Pets /> },
  { id: 'character', name: 'Character', icon: 'items/steel_helm', page: () => <Character key={app.arg} /> },
  { id: 'options', name: 'Settings', icon: 'items/ancient_cog', page: () => <Options /> },
]
setPages(NAV)
const EXTRA: Record<string, () => VNode> = { skill: () => <SkillPage id={app.arg as SkillId} key={app.arg} />, region: () => <RegionPage id={app.arg} key={app.arg} /> }
const BOTTOM = ['home', 'skills', 'combat', 'bank']

function badge(id: string): number {
  const g = app.g
  if (id === 'season') return [...g.s.daily.tasks, ...g.s.daily.weekly].filter((t) => !t.claimed && g.taskDone(t) >= t.goal).length + Array.from({ length: g.seasonTier() }, (_, i) => i + 1).filter((t) => !g.s.season.claimed.includes(t)).length
  if (id === 'quests') return Object.keys(g.s.quests).filter((q) => g.questReady(q)).length
  if (id === 'dungeons') return g.s.expeditions.filter((_, i) => g.expeditionReady(i)).length
  if (id === 'character') return g.talentSpare()
  if (id === 'sky') return skyBadge()
  return 0
}
const taskPage = () => { const t = app.g.s.task; if (!t) return go('skills'); if (t.kind === 'skill') go('skill', ACTIVITY[t.id].skill); else go('combat') }

/** what you are doing, always in reach */
function Now() {
  const g = app.g, t = g.s.task, f = g.s.fight
  if (!t) return <div class="now idle"><button type="button" class="what" onClick={() => go('skills')}><Art k="items/last_lantern" s={36} /><span><b>Nothing underway</b><small>Pick a skill or a fight to begin</small></span></button><Btn kind="gold sm" onClick={() => go('skills')}>Choose</Btn></div>
  const a = t.kind === 'skill' ? ACTIVITY[t.id] : null
  const left = a ? Math.min(g.canMake(a), t.goal ? t.goal - t.done : Infinity, t.until ? Math.ceil((t.until.n - g.count(t.until.item)) / Math.max(1, g.yieldOf(a, t.until.item))) : Infinity) : Infinity
  const ms = a ? g.rateNow().ms : 0
  return (
    <div class="now">
      <button type="button" class="what" onClick={taskPage}>
        <Art k={f?.foe ? MONSTER[f.foe.id].art : taskIcon(t)} s={36} />
        <span><b>{taskName(t)}</b><small>{a ? <>{fmt(t.done)}{t.goal ? ` of ${fmt(t.goal)}` : ''} done{Number.isFinite(left) ? `, ${dur(left * ms)} left` : ''}</> : f ? <>{f.floor ? `Floor ${f.floor}` : f.dungeon ? `Fight ${f.wave! + 1} of ${DUNGEON[f.dungeon].waves.length}` : `${fmt(f.kills)} defeated`} · {Math.max(0, Math.ceil(g.s.hp))}/{g.maxHp()} health</> : ''}{g.queueUsed() ? ` · ${g.queueUsed()} queued` : ''}</small></span>
      </button>
      <Btn kind="icon" title="Queue" onClick={() => open(() => <QueueSheet />)}><Icon n="queue" />{g.queueUsed() > 0 && <b class="dot">{g.queueUsed()}</b>}</Btn>
      <Btn kind="icon red" title="Stop" onClick={() => { g.halt(); bump() }}><Icon n="stop" /></Btn>
      {a ? <Bar cls="thin gold" f={() => { const x = app.g.s.task; return !x || x.kind !== 'skill' ? 0 : x.stun ? 0 : (x.t + since()) / app.g.rateNow().ms }} label="Progress" /> : <Bar cls="thin red" pct={f?.foe ? (f.foe.hp / f.foe.max) * 100 : 0} label="Enemy health" />}
    </div>
  )
}
function QueueSheet() {
  const g = useGame(), steps = g.s.queue.filter((q) => q.plan)
  return (
    <Sheet title="Queue" icon="items/tome_of_wards">
      <p class="dim">When an activity runs out of materials or reaches its goal, the next one starts by itself, even while you are away.</p>
      <div class="list">
        {g.s.task && <div class="rowcard on"><Art k={taskIcon(g.s.task)} s={44} /><span><b>{taskName(g.s.task)}</b><small>Now{g.s.task.until ? `, until you have ${fmt(g.s.task.until.n)} ${ITEMS[g.s.task.until.item].name}` : g.s.task.goal ? `, until ${fmt(g.s.task.goal)}` : ''}</small></span></div>}
        {g.s.plan && <div class="rowcard planrow"><Art k={ITEMS[g.s.plan.item].icon} s={44} /><span><b>Plan: {ITEMS[g.s.plan.item].name}</b><small>{steps.length ? `Then ${steps.map((q) => taskName(q)).join(', ')}` : 'On the last step'}</small></span><Btn kind="icon" title="Give up the plan" onClick={() => { g.dropPlan(); bump() }}><Icon n="close" /></Btn></div>}
        {g.s.queue.map((q, i) => q.plan ? null : <div class="rowcard" key={i}><Art k={taskIcon(q)} s={44} /><span><b>{taskName(q)}</b><small>{q.goal ? `${fmt(q.goal)} times` : 'Until it runs out'}</small></span>{i > 0 && <Btn kind="icon" title="Do this first" onClick={() => { g.promote(i); bump() }}><Icon n="upward" /></Btn>}<Btn kind="icon" title="Remove" onClick={() => { g.unqueue(i); bump() }}><Icon n="close" /></Btn></div>)}
        {Array.from({ length: Math.max(0, g.queueSlots() - g.queueUsed()) }, (_, i) => <div class="rowcard empty" key={`e${i}`}>Empty place. Add to it from any activity’s menu.</div>)}
      </div>
      <Btn onClick={() => go('shops', 'upgrades')}>Buy more places</Btn>
    </Sheet>
  )
}
function More() {
  useGame()
  return <Sheet title="Mythara" icon="items/last_lantern"><div class="tiles">{NAV.map((n) => <button type="button" key={n.id} class={app.page === n.id ? 'on' : ''} onClick={() => go(n.id)}><Art k={n.icon} s={52} /><span>{n.name}</span>{badge(n.id) > 0 && <b class="dot">{badge(n.id)}</b>}</button>)}</div></Sheet>
}
const SkillRow = ({ k }: { k: SkillId }) => { const p = progress(app.g.s.xp[k]); const t = app.g.s.task; const on = t?.kind === 'skill' && ACTIVITY[t.id].skill === k; return <button type="button" class={`sk ${app.page === 'skill' && app.arg === k ? 'on' : ''} ${on ? 'busy' : ''}`} onClick={() => go('skill', k)}><Art k={`skills/${k}`} s={26} /><span>{SKILL[k].name}</span><b>{p.level}</b></button> }

function Side() {
  const g = app.g
  return (
    <nav class="side" aria-label="Main">
      <button type="button" class="logo" onClick={() => go('home')}>Mythara<span>The Forgotten Kingdoms</span></button>
      <button type="button" class="me" onClick={() => go('character')}><Portrait s={46} /><span><b>{g.s.name}</b><small>Total {fmt(g.total())} · Combat {g.combatLevel()}</small><Gold n={g.s.gold} s={16} /></span></button>
      <button type="button" class="finder" onClick={openFinder}><Icon n="search" s={18} /><span>Find anything</span><kbd>/</kbd></button>
      <div class="links">
        {NAV.map((n) => <button type="button" key={n.id} class={app.page === n.id ? 'on' : ''} onClick={() => go(n.id)}><Art k={n.icon} s={26} /><span>{n.name}</span>{badge(n.id) > 0 && <b class="dot">{badge(n.id)}</b>}</button>)}
        <h3>Combat</h3>{([...COMBAT_IDS, 'slayer'] as SkillId[]).map((k) => <SkillRow k={k} key={k} />)}
        <h3>Gathering</h3>{GATHERING.map((k) => <SkillRow k={k} key={k} />)}
        <h3>Making</h3>{ARTISAN.map((k) => <SkillRow k={k} key={k} />)}
      </div>
    </nav>
  )
}
function Top() {
  const g = app.g
  return (
    <div class="top">
      <button type="button" class="who" onClick={() => go('character')}><Portrait s={38} /><span><b>{g.s.name}</b><small>Total level {fmt(g.total())}</small></span></button>
      <span class="row"><Btn kind="icon" title="Find anything" onClick={openFinder}><Icon n="search" /></Btn><button type="button" class="purse" onClick={() => go('shops')}><Gold n={g.s.gold} s={20} /></button></span>
    </div>
  )
}
/** one page failing must not take the game with it: the clock, the save and the other pages carry on */
class Safe extends Component<{ children: ComponentChildren }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() { return this.state.bad ? <div class="block"><Art k="items/ancient_cog" s={84} /><h1>This page has jammed</h1><p>Your save is fine and your hero is still at work. Try another page, or load this one again.</p><Btn kind="gold" onClick={() => this.setState({ bad: false })}>Try again</Btn></div> : this.props.children }
}
function Toasts() {
  return <div class="toasts" aria-live="polite">{app.toasts.map((t) => <div key={t.tone === 'bad' ? `${t.id}.${t.n ?? 1}` : t.id} data-n={t.n ?? 1} class={`toast ${t.tone} ${t.big ? 'big' : ''} ${t.rarity ? rar(t.rarity) : ''}`} onClick={() => { app.toasts = app.toasts.filter((x) => x !== t); bump() }}>{t.icon && <Art k={t.icon} s={t.big ? 60 : 34} />}<span><b>{t.text}</b>{t.sub && <small>{t.sub}</small>}</span></div>)}</div>
}
export function App() {
  const g = useGame()
  const [, set] = useState(0)
  if (app.otherTab) return <div class="block"><Art k="items/meridian_shard" s={96} /><h1>Playing somewhere else</h1><p>{app.otherTab === 'device' ? 'Another device has been playing this save. Two at once would overwrite each other, so this one has stepped aside.' : 'Mythara is open in another tab. Two at once would overwrite each other, so this one has stepped aside.'}</p><Btn kind="gold" onClick={() => location.reload()}>Play here instead</Btn></div>
  if (app.clash) return <Clash />
  if (app.fresh) return <><Begin done={() => set((x) => x + 1)} /><Toasts /></>
  const page = EXTRA[app.page] ?? (NAV.find((n) => n.id === app.page) ?? NAV[0]).page
  const inTab = BOTTOM.includes(app.page) || (app.page === 'skill' && !['prayer', 'slayer'].includes(app.arg))
  return (
    <div class="shell">
      <Side />
      <div class="stage">
        <Top />
        <main id="main" key="main"><Safe key={`${app.page}/${app.arg}`}>{page()}</Safe></main>
        <Now />
        <nav class="bottom" aria-label="Main">
          {NAV.filter((n) => BOTTOM.includes(n.id)).map((n) => <button type="button" key={n.id} class={app.page === n.id || (n.id === 'skills' && app.page === 'skill') ? 'on' : ''} onClick={() => go(n.id)}><Art k={n.icon} s={32} /><span>{n.name}</span></button>)}
          <button type="button" class={inTab ? '' : 'on'} onClick={() => open(() => <More />)}><Art k="items/treasure_map_2" s={32} /><span>More</span>{NAV.some((n) => !BOTTOM.includes(n.id) && badge(n.id) > 0) && <b class="dot" />}</button>
        </nav>
      </div>
      {app.sheet?.()}
      <Opened />
      <Falling />
      {app.away && <AwayReport t={app.away} />}
      <Toasts />
      <b hidden>{g.version}</b>
    </div>
  )
}
