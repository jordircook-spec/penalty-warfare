/** Battle: choose an opponent, watch it, help when it matters. */
import { useState } from 'preact/hooks'
import { ITEMS } from '../../data/items'
import { BOOKS, PRAYER, PRAYERS, SPELL, SPELLS } from '../../data/magic'
import { BOSSES, FAMILIES, MONSTER, MONSTERS } from '../../data/monsters'
import { REGION, REGIONS } from '../../data/world'
import { DUNGEON } from '../../data/world'
import { brace, castable, affordable, ghost, mine, odds as chances, special, specialOf, STANCES, STATUS, togglePrayer } from '../../engine/combat'
import type { Monster, Spell, StatusId } from '../../engine/types'
import type { StatusMap } from '../../engine/state'
import { fmt, odds, pct, secs } from '../format'
import { Art, artUrl, Bar, Btn, Cell, Head, Icon, Lock, Luck, ModList, Need, Panel, rar, Sheet, Tabs } from '../kit'
import { ItemSheet } from '../item'
import { act, app, bump, close, go, open, since, useGame, shortcut } from '../store'
import { FoodSheet } from './bank'
import { Portrait } from './character'

let where = ''
export function Combat() {
  const g = app.g, s = g.s
  const [tab, setTab] = useState<'regions' | 'bosses' | 'spells' | 'prayers'>(app.arg === 'spells' ? 'spells' : app.arg === 'prayers' ? 'prayers' : app.arg === 'bosses' ? 'bosses' : 'regions')
  const target = MONSTER[app.arg]
  if (target && !app.sheet && handled !== app.arg) { handled = app.arg; queueMicrotask(() => open(() => <MonsterSheet m={target} />)) }
  if (!target) handled = ''
  if (!where) where = [...REGIONS].reverse().find((r) => s.regions[r.id] && r.level <= g.combatLevel() + 4)?.id ?? 'hearthmere'
  const [reg, setReg] = useState(target?.region ?? where)
  where = reg
  return (
    <>
      {s.fight ? <Arena /> : <Head region="regions/shattered" icon="items/steel_sword" title="Combat" sub={`Combat level ${g.combatLevel()}. Pick a fight below. It carries on while you are away.`} />}
      {!s.fight && <Ready />}
      <Tabs items={[['regions', 'Monsters'], ['bosses', 'Bosses'], ['spells', 'Spellbook'], ['prayers', 'Prayers']]} value={tab} set={setTab} />
      {tab === 'regions' && <>
        <div class="regions">{REGIONS.map((r) => <button type="button" key={r.id} class={`${reg === r.id ? 'on' : ''} ${s.regions[r.id] ? '' : 'shut'}`} style={{ backgroundImage: artUrl(`regions/${r.id}`) }} onClick={() => setReg(r.id)}><b>{r.name}</b><small>{s.regions[r.id] ? `Level ${r.level}+` : 'Locked'}</small></button>)}</div>
        {!s.regions[reg] && <Lock>{REGION[reg].name} opens with {g.lacks(REGION[reg].req).join(', ')}</Lock>}
        <div class="foes">{MONSTERS.filter((m) => m.region === reg && !m.boss).map((m) => <Foe m={m} key={m.id} />)}{MONSTERS.filter((m) => m.region === reg && m.boss && (!m.boss.secret || s.kills[m.id] || g.meets(m.req))).map((m) => <Foe m={m} key={m.id} />)}</div>
      </>}
      {tab === 'bosses' && <div class="foes">{BOSSES.filter((m) => !m.boss!.secret || s.kills[m.id] || g.meets(m.req)).map((m) => <Foe m={m} key={m.id} />)}</div>}
      {tab === 'spells' && <Spellbook />}
      {tab === 'prayers' && <PrayerBook />}
    </>
  )
}
let handled = ''
const canFight = (m: Monster) => app.g.validate({ kind: 'fight', id: m.id })
function Foe({ m }: { m: Monster }) {
  const g = app.g, ok = canFight(m), k = g.s.kills[m.id] ?? 0, cur = g.s.task?.id === m.id
  const cb = g.combatLevel(), d = m.level - cb
  const danger = d > 18 ? 'Deadly' : d > 8 ? 'Dangerous' : d > -4 ? 'Even' : 'Easy'
  return <button type="button" class={`foe ${m.boss ? 'boss' : ''} ${cur ? 'on' : ''} ${ok.ok ? '' : 'shut'}`} onClick={() => open(() => <MonsterSheet m={m} />)}>
    <Art k={m.art} s="100%" /><b>{m.name}</b><small>Level {m.level}{m.boss ? ' boss' : ''}</small>
    {ok.ok ? <em class={`d-${danger}`}>{danger}</em> : <em class="d-lock"><Icon n="lock" s={13} />{m.slayer && g.level('slayer') < m.slayer ? `Slayer ${m.slayer}` : 'Locked'}</em>}
    {k > 0 && <i>{fmt(k)}</i>}{g.s.contract?.monster === m.id && <u>Contract</u>}
  </button>
}
export function MonsterSheet({ m }: { m: Monster }) {
  const g = useGame(), ok = canFight(m), o = chances(g, ghost(m.id)), k = g.s.kills[m.id] ?? 0
  const [goal, setGoal] = useState(0)
  const fighting = g.s.task?.kind === 'fight' && g.s.task.id === m.id
  return (
    <Sheet title={<>{m.name}<small>{m.boss ? `${m.boss.title}. ` : ''}Level {m.level} {FAMILIES[m.family]?.toLowerCase() ?? m.family}, {REGION[m.region].name}</small></>} tone={m.boss ? 'r-legendary' : ''} foot={<>
      <Btn kind="gold" off={!ok.ok || fighting} onClick={() => { if (act(g.start({ kind: 'fight', id: m.id, goal }), 'hit')) { go('combat'); document.getElementById('main')?.scrollTo(0, 0) } }}>{fighting ? 'Already fighting' : 'Fight'}</Btn>
      <Btn off={!ok.ok} onClick={() => { if (act(g.enqueue({ kind: 'fight', id: m.id, goal }))) close() }}><Icon n="queue" s={18} />Add to queue</Btn></>}>
      <div class="portrait" style={{ backgroundImage: artUrl(`regions/${m.region}`) }}><Art k={m.art} s={230} /></div>
      <p class="lore">{m.desc}</p>{m.boss && <p>{m.boss.lore}</p>}
      {!ok.ok && <Lock>{ok.why}</Lock>}
      <div class="facts"><span>Health <b>{fmt(m.hp)}</b></span><span>Largest hit <b>{fmt(Math.round(m.hit * (1 - o.a.dr / 100)))}</b></span><span>Attacks every <b>{secs(m.speed)}</b> with <b>{m.style}</b></span><span>You hit <b>{o.me}%</b></span><span>It hits you <b>{o.foe}%</b></span>{m.weak && <span>Weak to <b>{m.weak}</b></span>}{m.element && <span>Element <b>{m.element}</b></span>}<span>Defeated <b>{fmt(k)}</b></span>{g.s.best[m.id] && <span>Best time <b>{secs(g.s.best[m.id])}</b></span>}</div>
      {m.abilities && <div class="abil"><h3>What it does</h3>{m.abilities.map((a) => <p key={a.id}><b>{a.name}</b> {a.text}. <i>{a.every ? `Every ${a.every} attacks` : `Once, below ${a.below}% health`}{a.windup ? `, after a ${secs(a.windup)} warning you can Brace for` : ''}.</i></p>)}</div>}
      {m.boss && <div class="abil"><h3>What helps</h3>{m.boss.tips.map((t) => <p key={t}>{t}</p>)}</div>}
      <div class="where"><h3>What it drops</h3>{m.gold[1] > 0 && <div class="plainrow"><Art k="items/gold" s={30} /><span>{fmt(m.gold[0])}–{fmt(m.gold[1])} gold</span><i>Always</i></div>}
        {[...m.drops].sort((a, b) => a.odds - b.odds).map((d) => { const got = g.s.log[d.item]; const it = ITEMS[d.item]; return <button type="button" key={d.item} onClick={() => open(() => <ItemSheet id={d.item} />)}><Art k={it.icon} s={30} cls={got ? '' : 'unseen'} /><span class={`rn ${rar(it.rarity)}`}>{d.max > 1 ? `${d.min === d.max ? d.min : `${d.min}–${d.max}`} × ` : ''}{it.name}{got ? <Icon n="check" s={13} /> : null}</span><i class={d.rare ? 'gold' : ''}>{odds(g.dropOdds(d))}<Luck x={g.luck(d)} /></i></button> })}{m.drops.some((d) => g.luck(d) > 1.04) && <p class="dim">Luck remembers. When something should have turned up and has not, its odds climb, up to three times as good, until it does.</p>}</div>
      <div class="goal"><h3>How many</h3><div class="row chips">{[0, 1, 10, 50, 100].map((x) => <button type="button" key={x} class={goal === x ? 'on' : ''} onClick={() => setGoal(x)}>{x || 'No limit'}</button>)}</div></div>
    </Sheet>
  )
}
/** a last look at yourself before a fight */
function Ready() {
  const g = app.g, s = g.s, a = mine(g)
  return <div class="ready">
    <button type="button" class="cardbtn" onClick={() => go('equipment')}><Art k={s.equip.weapon ? ITEMS[s.equip.weapon].icon : 'items/molten_gauntlets'} s={42} /><span><b>{s.equip.weapon ? ITEMS[s.equip.weapon].name : 'Bare hands'}</b><small>Hits up to {fmt(a.max)}{a.style === 'ranged' ? `, ${fmt(s.ammo)} arrows` : ''}</small></span></button>
    <button type="button" class="cardbtn" onClick={() => open(() => <FoodSheet slot={s.foodAt} />)}><Art k={s.food[s.foodAt] ? ITEMS[s.food[s.foodAt]!.id].icon : 'items/bread'} s={42} cls={s.food[s.foodAt] ? '' : 'unseen'} /><span><b>{s.food[s.foodAt] ? ITEMS[s.food[s.foodAt]!.id].name : 'No food packed'}</b><small>{s.food[s.foodAt] ? `${fmt(s.food[s.foodAt]!.n)} packed` : 'Tap to pack some'}</small></span></button>
    <Stances />
  </div>
}
function Stances() {
  const g = app.g, st = g.style()
  return <div class="stances">{STANCES[st].map((x) => <button type="button" key={x.id} title={x.text} class={g.s.stance[st] === x.id ? 'on' : ''} onClick={() => { g.s.stance[st] = x.id; g.dirty(); bump() }}><b>{x.name}</b><small>{x.text}</small></button>)}</div>
}
const Status = ({ st }: { st: StatusMap }) => <div class="status">{Object.entries(st).map(([k, x]) => <span key={k} style={{ '--c': STATUS[k as StatusId].colour }} title={STATUS[k as StatusId].text(x!.power)}>{STATUS[k as StatusId].name} {Math.ceil(x!.left / 1000)}s</span>)}</div>
const Floats = ({ on }: { on: 'foe' | 'me' }) => <>{app.floaters.filter((f) => f.on === on).map((f) => <span key={f.id} class={`float ${f.kind}`} style={{ left: `${f.x}%` }}>{f.kind === 'miss' ? 'Miss' : f.kind === 'block' ? 'Blocked' : f.kind === 'heal' ? `+${fmt(f.n)}` : fmt(f.n)}</span>)}</>

/** a boss gets to be announced */
function Entrance() {
  const e = app.entrance
  if (!e || performance.now() - e.at > 2600 || app.g.s.fight?.foe?.id !== e.id) return null
  const m = MONSTER[e.id]
  return <div class="entrance" key={e.at} aria-hidden="true"><small>{m.boss!.title}</small><b>{m.name}</b><i>{m.desc}</i></div>
}
/** the arena from the keyboard: E to eat, S for the special attack, B or space to brace */
const eatNow = () => { const s = app.g.s; if (!s.fight || app.page !== 'combat') return; if (s.food[s.foodAt] && app.g.eat(s.foodAt)) bump() }
const strike = () => { if (app.g.s.fight && app.page === 'combat' && app.g.s.fight.energy >= 100) act(special(app.g) ? { ok: true } : { ok: false, why: 'Your special attack is still charging' }, 'special') }
const guard = () => { if (app.g.s.fight && app.page === 'combat' && brace(app.g)) act({ ok: true }, 'block') }
Object.assign(shortcut.keys, { e: eatNow, s: strike, b: guard })

function Arena() {
  const g = app.g, s = g.s, f = s.fight!, t = s.task!, foe = f.foe, m = foe ? MONSTER[foe.id] : null
  const a = mine(g, foe), hp = Math.max(0, Math.ceil(s.hp)), max = g.maxHp()
  const d = f.dungeon ? DUNGEON[f.dungeon] : null
  const o = foe ? chances(g, foe) : null
  const wind = foe?.wind && m!.abilities!.find((x) => x.id === foe.wind!.ability)
  const sp = specialOf(a.weapon)
  const bg = f.floor ? 'dungeons/endless' : d ? `dungeons/${d.id}` : `regions/${MONSTER[t.id]?.region ?? 'hearthmere'}`
  const shaking = performance.now() - app.shake < 260
  const maxFaith = g.maxFaith()
  return (
    <section class={`arena ${shaking ? 'shake' : ''} ${m?.boss ? 'isboss' : ''}`} style={{ backgroundImage: artUrl(bg) }}>
      <div class="line"><b>{d ? d.name : REGION[MONSTER[t.id].region].name}</b><span>{f.floor ? `Floor ${f.floor}` : d ? `${f.wave! + 1} of ${d.waves.length}` : `${fmt(f.kills)} defeated`}{t.goal ? ` of ${t.goal}` : ''}</span></div>
      <div class="field">
        <div class="side foeside">
          {m && foe ? <><div class="plate"><b>{m.name}</b><small>Level {foe.level}</small></div>
            <Bar cls="hp red" pct={(foe.hp / foe.max) * 100} label="Enemy health">{fmt(Math.max(0, foe.hp))} / {fmt(foe.max)}</Bar>
            {foe.shield > 0 && <Bar cls="mini shield" pct={(foe.shield / foe.max) * 400} label="Shield" />}
            <Bar cls="mini swing" f={() => { const x = app.g.s.fight?.foe; if (!x) return 0; if (x.wind) return 1 - (x.wind.left - since()) / x.wind.total; return 1 - (x.next - since()) / chances(app.g, x).b.speed }} label="Enemy attack" />
            <div class="mob"><Art k={m.art} s="100%" cls={`big ${foe.hp <= 0 ? 'dead' : ''}`} /><Floats on="foe" /></div><Status st={foe.status} />
            {foe.ward && <span class="wardnote">Immune to {foe.ward} for now</span>}</>
            : <div class="waiting">{f.resting ? <><b>Catching your breath</b><Bar cls="hp green" pct={(s.hp / (max * 0.9)) * 100} label="Resting" /></> : <><b>{d ? 'Moving on' : 'Looking for another'}</b><Bar cls="mini gold" f={() => { const x = app.g.s.fight; return x ? 1 - (x.wait - since()) / Math.max(1, x.waitTotal) : 0 }} label="Next opponent" /></>}</div>}
        </div>
        <div class="side myside">
          <div class="mob"><Portrait s="100%" plain /><Floats on="me" /></div><Status st={f.status} />
          <div class="plate"><b>{s.name}</b><small>{o ? `You hit ${o.me}%, it hits ${o.foe}%` : ''}</small></div>
          <Bar cls={`hp green ${hp / max < 0.3 ? 'low' : ''}`} pct={(hp / max) * 100} label="Your health">{fmt(hp)} / {fmt(max)}</Bar>
          <Bar cls="mini swing" f={() => { const x = app.g.s.fight; return x?.foe ? 1 - (x.next - since()) / a.speed : 0 }} label="Your attack" />
          {(s.prayers.length > 0 || s.faith < maxFaith) && <Bar cls="mini faith" pct={(s.faith / maxFaith) * 100} label="Faith" />}
        </div>
      </div>
      <Entrance />
      {wind && <button type="button" class={`warning ${foe!.wind!.braced ? 'done' : ''}`} onClick={() => { if (brace(g)) act({ ok: true }, 'block') }}><Icon n="shield" s={22} /><span><b>{foe!.wind!.braced ? 'Braced' : `${wind.name}! Tap to brace`}</b><small>{foe!.wind!.braced ? 'You will take a third of it' : wind.text}</small></span></button>}
      {a.weak && <p class="weaknote">{a.style === 'ranged' ? 'Out of arrows: your shots do little.' : 'Out of runes: your staff does little.'}</p>}
      <div class="controls">
        <button type="button" class="ctl food" onClick={() => { const x = s.food[s.foodAt]; if (!x) { open(() => <FoodSheet slot={s.foodAt} />); return } if (g.eat(s.foodAt)) bump(); else act({ ok: false, why: 'You are at full health' }) }}><Art k={s.food[s.foodAt] ? ITEMS[s.food[s.foodAt]!.id].icon : 'items/bread'} s={40} cls={s.food[s.foodAt] ? '' : 'unseen'} /><small>{s.food[s.foodAt] ? fmt(s.food[s.foodAt]!.n) : 'Food'}</small></button>
        <button type="button" class={`ctl power ${f.energy >= 100 ? 'full' : ''}`} title={sp.text} onClick={() => act(special(g) ? { ok: true } : { ok: false, why: 'Your special attack is still charging' }, 'special')}><Bar pct={f.energy} cls="energy" label="Special attack" /><Icon n="bolt" s={26} /><small>{sp.name}</small></button>
        <button type="button" class="ctl" onClick={() => open(() => <Tactics />)}><Icon n="shield" s={26} /><small>Tactics</small></button>
        <button type="button" class="ctl" onClick={() => open(() => <Spoils />)}><Art k="items/casket_1" s={36} /><small>Loot</small></button>
        <button type="button" class="ctl red" onClick={() => { g.halt(); bump() }}><Icon n="stop" s={26} /><small>Leave</small></button>
      </div>
      {f.loot.length > 0 && <div class="lootline">{f.loot.slice(0, 8).map((l) => <Cell key={l.id} id={l.id} n={l.n} s={34} />)}</div>}
    </section>
  )
}
function Spoils() { const g = useGame(), f = g.s.fight; return <Sheet title="From this battle" icon="items/casket_1_open">{f ? <><div class="facts"><span>Defeated <b>{fmt(f.kills)}</b></span><span>Damage dealt <b>{fmt(f.dealt)}</b></span><span>Damage taken <b>{fmt(f.taken)}</b></span><span>Experience <b>{fmt(f.xp)}</b></span></div><div class="cells">{f.loot.map((l) => <Cell key={l.id} id={l.id} n={l.n} />)}</div>{!f.loot.length && <p class="dim">Nothing yet.</p>}</> : <p>The battle is over. Everything is in your bank.</p>}</Sheet> }
function Tactics() {
  const g = useGame(), s = g.s
  const box = (k: 'special' | 'retreat' | 'repeat', t: string) => <label class="check"><input type="checkbox" id={`auto-${k}`} checked={s.auto[k]} onChange={(e) => { s.auto[k] = e.currentTarget.checked; bump() }} />{t}</label>
  return <Sheet title="Tactics" icon="items/steel_shield"><h3>Stance</h3><Stances />
    <h3>By yourself</h3>{box('special', 'Use the special attack as soon as it is ready')}{box('retreat', 'Fall back and rest when hurt and unable to eat')}{box('repeat', 'Start dungeons again while you have keys')}
    <h3>Prayers</h3><PrayerBook small />{g.style() === 'magic' && <><h3>Spell</h3><Spellbook small /></>}</Sheet>
}
export function PrayerBook({ small }: { small?: boolean }) {
  const g = app.g, s = g.s, lv = g.level('prayer')
  const list = small ? PRAYERS.filter((p) => p.level <= lv) : PRAYERS
  return <Panel title={small ? undefined : 'Prayers'} right={<span>Faith {Math.floor(s.faith)} / {g.maxFaith()}</span>} cls={small ? 'bare' : ''}>
    {small && <Bar pct={(s.faith / g.maxFaith()) * 100} cls="faith">Faith {Math.floor(s.faith)} / {g.maxFaith()}</Bar>}
    {!small && <p class="dim">Up to three at a time. They only use faith while you are fighting. Bones laid to rest bring it back.</p>}
    <div class="prayers">{list.map((p) => { const on = s.prayers.includes(p.id), ok = lv >= p.level; return <button type="button" key={p.id} class={`${on ? 'on' : ''} ${ok ? '' : 'shut'}`} onClick={() => { const e = togglePrayer(g, p.id); act(e ? { ok: false, why: e } : { ok: true }, 'rune') }}><Art k={p.icon} s={46} /><b>{p.name}</b><small>{ok ? <>{p.desc}<br />{p.cost} faith a minute</> : `Prayer ${p.level}`}</small></button> })}</div></Panel>
}
function Spellbook({ small }: { small?: boolean }) {
  const g = app.g, s = g.s, lv = g.level('magic'), cast = castable(g)
  const toggle = (x: Spell) => { if (x.hit) s.spell = s.spell === x.id ? '' : x.id; else if (x.book === 'wards' || (x.book === 'ancient' && x.mods)) s.ward = s.ward === x.id ? undefined : x.id; else s.curse = s.curse === x.id ? undefined : x.id; g.dirty(); act({ ok: true }, 'rune') }
  return <>{!small && <p class="dim">One attack spell, one curse and one ward can be active together. Attack spells need a staff; an elemental staff supplies its own runes.{s.spell && cast && s.spell !== cast.id ? ` You are short of runes for ${SPELL[s.spell].name}, so you are casting ${cast.name}.` : ''}</p>}
    <label class="check"><input type="checkbox" checked={!s.spell} onChange={() => { s.spell = s.spell ? '' : cast?.id ?? 'gale_dart'; g.dirty(); act({ ok: true }, 'rune') }} /><span>Cast the strongest attack spell I can{!s.spell && cast ? <small> Now {cast.name}</small> : ''}</span></label>
    {BOOKS.map((b) => { const list = SPELLS.filter((x) => x.book === b.id && (!small || (x.level <= lv && g.meets(x.req)))); return list.length ? <Panel key={b.id} title={b.name} right={<small class="dim">{b.text}</small>}><div class="prayers">{list.map((x) => { const ok = lv >= x.level && g.meets(x.req); const on = (s.spell || cast?.id) === x.id || s.curse === x.id || s.ward === x.id; return <button type="button" key={x.id} class={`${on ? 'on' : ''} ${ok ? '' : 'shut'}`} onClick={() => (ok ? toggle(x) : act({ ok: false, why: lv < x.level ? `Needs Magic ${x.level}` : `Needs ${g.lacks(x.req).join(', ')}` }))}><Art k={x.icon} s={46} /><b>{x.name}</b><small>{ok ? x.desc : lv < x.level ? `Magic ${x.level}` : g.lacks(x.req).join(', ')}</small>{ok && <span class={`runes ${affordable(g, x) ? '' : 'no'}`}>{x.runes.map(([r, n]) => <span key={r} title={ITEMS[r].name}><Art k={ITEMS[r].icon} s={20} />{n}</span>)}</span>}</button> })}</div></Panel> : null })}</>
}
void PRAYER, void ModList, void Need, void pct
