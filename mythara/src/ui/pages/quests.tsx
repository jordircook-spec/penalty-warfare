import { useState } from 'preact/hooks'
import { ACTIVITY } from '../../data/activities'
import { ITEMS } from '../../data/items'
import { PET } from '../../data/meta'
import { FAMILIES, MONSTER } from '../../data/monsters'
import { QUEST, QUESTS } from '../../data/quests'
import { SKILL } from '../../data/skills'
import { DUNGEON, NPC, REGION } from '../../data/world'
import type { Objective, Quest } from '../../engine/types'
import { fmt } from '../format'
import { Art, artUrl, Bar, Btn, Cell, Gold, Head, Icon, Lock, Panel, Sheet, Tabs } from '../kit'
import { act, app, bump, close, go, open, useGame } from '../store'

export function stepText(o: Objective): string {
  switch (o.do) {
    case 'talk': return `Speak with ${NPC[o.npc].name}`
    case 'choice': return `Decide what to tell ${NPC[o.npc].name}`
    case 'puzzle': return 'Solve the riddle'
    case 'bring': return o.text ?? `Bring ${o.n} ${ITEMS[o.item].name}`
    case 'act': return o.text
    case 'kill': return o.text ?? (o.n === 1 ? `Defeat ${MONSTER[o.monster!].name}` : `Defeat ${o.n} × ${o.monster ? MONSTER[o.monster].name : FAMILIES[o.family!]}`)
    case 'level': return `Reach ${SKILL[o.skill].name} ${o.level}`
    case 'survey': return `Survey ${REGION[o.region].name} to ${o.pct}%`
    case 'dungeon': return o.n === 1 ? `Clear ${DUNGEON[o.dungeon].name}` : `Clear ${DUNGEON[o.dungeon].name} ${o.n} times`
    case 'wear': return o.text
  }
}
/** takes you to where the current step happens */
export function goStep(o: Objective) {
  if (o.do === 'act') { if (o.activity) go('skill', ACTIVITY[o.activity].skill); else go('skill', o.skill) }
  else if (o.do === 'kill') go('combat', o.monster ?? '')
  else if (o.do === 'level') go('skill', o.skill)
  else if (o.do === 'survey') go('skill', 'cartography')
  else if (o.do === 'dungeon') go('dungeons')
  else if (o.do === 'bring') go('bank')
}
type F = 'active' | 'open' | 'locked' | 'done'
const LINE: Record<Quest['line'], string> = { main: 'The Meridian', side: 'Side stories', skill: 'Lessons', faction: 'Factions', hidden: 'Hidden', boss: 'Great hunts' }
export function Quests() {
  const g = app.g
  const by = (s: F) => QUESTS.filter((q) => g.questState(q.id) === s && !(q.line === 'hidden' && s === 'locked'))
  const [f, setF] = useState<F>(by('active').length ? 'active' : by('open').length ? 'open' : 'locked')
  if (app.arg && QUEST[app.arg] && jumped !== app.arg) { jumped = app.arg; const q = QUEST[app.arg]; queueMicrotask(() => open(() => <QuestSheet q={q} />)) }
  const list = by(f)
  return (
    <>
      <Head region="hearthmere" icon="items/scroll" title="Journal" sub={`${by('done').length} of ${QUESTS.length} quests finished. ${Object.keys(g.s.questsDone).some((x) => x.startsWith('main')) ? '' : 'It starts with a shard and a barley field.'}`} />
      <Tabs items={[['active', 'Under way', by('active').length || false], ['open', 'Available', by('open').length || false], ['locked', 'Not yet'], ['done', 'Finished']]} value={f} set={setF} />
      {(Object.keys(LINE) as Quest['line'][]).map((l) => { const x = list.filter((q) => q.line === l); return x.length ? <div key={l}><h2 class="rule">{LINE[l]}</h2><div class="quests">{x.map((q) => <Row q={q} key={q.id} />)}</div></div> : null })}
      {!list.length && <p class="dim centre">{f === 'active' ? 'Nothing under way. There is usually somebody who needs something.' : f === 'done' ? 'Finished quests are kept here, with their stories.' : 'Nothing here right now. New levels bring new quests.'}</p>}
    </>
  )
}
let jumped = ''
function Row({ q }: { q: Quest }) {
  const g = app.g, st = g.questState(q.id), o = g.objective(q.id), ready = st === 'active' && g.questReady(q.id)
  const p = st === 'active' ? g.questProgress(q.id) : null
  return <button type="button" class={`quest ${st} ${ready ? 'ready' : ''}`} onClick={() => open(() => <QuestSheet q={q} />)}>
    <Art k={NPC[q.giver].art} s={64} /><span><b>{q.name}</b><small>{st === 'active' && o ? stepText(o) : st === 'locked' ? `Needs ${g.lacks(q.req).join(', ')}` : q.blurb}</small>{p && p[1] > 1 && <Bar pct={(p[0] / p[1]) * 100} cls="mini gold" />}</span>
    <i>{q.kind}{ready && <em>Ready</em>}{g.s.tracked === q.id && !ready && <em class="t">Followed</em>}</i></button>
}
export function Rewards({ q }: { q: Quest }) {
  const r = q.reward
  return <div class="rewards">{r.gold ? <span><Gold n={r.gold} s={26} /></span> : null}{r.xp?.map(([k, n]) => <span key={k}><Art k={`skills/${k}`} s={30} />{fmt(n)} {SKILL[k].name} XP</span>)}{r.items?.map(([i, n]) => <Cell key={i} id={i} n={n} s={44} />)}{r.modText && <span class="mod"><Icon n="star" s={16} />{r.modText}, for good</span>}{r.title && <span class="mod">Title: {r.title}</span>}{r.pet && <span class="mod"><Art k={PET[r.pet].icon} s={30} />{PET[r.pet].name}</span>}</div>
}
export function QuestSheet({ q }: { q: Quest }) {
  const g = useGame(), st = g.questState(q.id), qs = g.s.quests[q.id], o = g.objective(q.id)
  const npc = NPC[q.giver]
  const [line, setLine] = useState(0)
  const [said, setSaid] = useState<{ step: number; text: string } | null>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [hint, setHint] = useState(false)
  const next = () => { setLine(0); setPicked([]); setHint(false) }
  const who = o && 'npc' in o && o.npc ? NPC[o.npc] : npc
  const done = q.steps.slice(0, qs?.step ?? (st === 'done' ? q.steps.length : 0)).filter((x) => !['talk'].includes(x.do))
  return (
    <Sheet wide title={<>{q.name}<small>{q.kind} · {LINE[q.line]} · about {q.minutes} minutes</small></>} foot={
      st === 'open' ? <Btn kind="gold" onClick={() => { act(g.startQuest(q.id), 'quest') }}>Begin</Btn>
        : st === 'active' && g.s.tracked !== q.id ? <Btn onClick={() => { g.s.tracked = q.id; bump() }}>Follow this quest</Btn> : undefined}>
      <div class="talkscene" style={{ backgroundImage: artUrl(`regions/${q.region}`) }}><Art k={who.art} s={210} /><span><b>{who.name}</b><small>{who.role}</small></span></div>
      {st === 'locked' && <><p class="lore">{q.blurb}</p><Lock>Needs {g.lacks(q.req).join(', ')}</Lock></>}
      {st === 'open' && <><p class="lore">{q.blurb}</p><p class="say">{npc.hello[q.id.length % npc.hello.length]}</p></>}
      {st === 'done' && <><p class="lore">{q.outro}</p>{said && <p class="say">{said.text}</p>}</>}
      {st === 'active' && o && <>
        {said && said.step === qs!.step && <p class="say">{said.text}</p>}
        {o.do === 'talk' && <><p class="say" key={line}>{o.lines[line]}</p><Btn kind="gold" onClick={() => { if (line < o.lines.length - 1) { setLine(line + 1); act({ ok: true }) } else { next(); act(g.completeStep(q.id), 'rustle') } }}>{line < o.lines.length - 1 ? 'Go on' : 'Continue'}</Btn></>}
        {o.do === 'choice' && <><p class="say">{o.lines.join(' ')}</p><div class="list">{o.options.map((x, i) => <button type="button" class="choice" key={x.text} onClick={() => { if (x.right === false) { setSaid({ step: qs!.step, text: x.reply }); play_(); return } const at = qs!.step + 1; next(); act(g.completeStep(q.id, i), 'rune'); setSaid({ step: at, text: x.reply }) }}>{x.text}</button>)}</div></>}
        {o.do === 'puzzle' && <><p class="say">{o.text}</p><div class="answer">{Array.from({ length: o.answer.length }, (_, i) => <span key={i}>{picked[i] !== undefined ? o.options[picked[i]] : ''}</span>)}</div><div class="row chips">{o.options.map((x, i) => <button type="button" key={x} class={picked.includes(i) ? 'on' : ''} onClick={() => { const p = picked.length >= o.answer.length ? [i] : [...picked, i]; setPicked(p); if (p.length === o.answer.length) { const at = qs!.step + 1; if (act(g.completeStep(q.id, 0, p), 'quest')) { next(); setSaid({ step: at, text: 'Something gives way.' }) } else setTimeout(() => setPicked([]), 500) } }}>{x}</button>)}</div>{hint ? <p class="dim">{o.hint}</p> : <Btn kind="sm" onClick={() => setHint(true)}>Give me a hint</Btn>}</>}
        {!['talk', 'choice', 'puzzle'].includes(o.do) && (() => { const [a, b] = g.questProgress(q.id); return <div class="task"><b>{stepText(o)}</b><Bar pct={(a / b) * 100} cls="gold tall">{fmt(a)} / {fmt(b)}</Bar><div class="row">{o.do === 'bring' ? <Btn kind="gold" off={a < b} onClick={() => { next(); act(g.completeStep(q.id), 'coins') }}>Hand over</Btn> : null}{!g.questReady(q.id) && <Btn onClick={() => goStep(o)}>Show me where</Btn>}</div></div> })()}
      </>}
      {done.length > 0 && <ul class="steps">{done.map((x, i) => <li class="got" key={i}><Icon n="check" s={16} />{stepText(x)}</li>)}</ul>}
      <h3>{st === 'done' ? 'You were given' : 'Reward'}</h3><Rewards q={q} />
    </Sheet>
  )
}
const play_ = () => act({ ok: true }, 'miss')
void close, void Panel
