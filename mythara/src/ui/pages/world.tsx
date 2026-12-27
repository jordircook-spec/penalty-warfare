import { ACTIVITIES } from '../../data/activities'
import { BOSSES, MONSTERS } from '../../data/monsters'
import { QUESTS } from '../../data/quests'
import { SKILL } from '../../data/skills'
import { NPC, REGION, REGIONS, SHOP, surveyNeed } from '../../data/world'
import { fmt } from '../format'
import { Art, artUrl, Bar, Btn, Head, hasArt, Icon, Lock, Panel } from '../kit'
import { act, app, go, open } from '../store'
import { ActivitySheet } from './skill'
import { MonsterSheet } from './combat'
import { QuestSheet } from './quests'

export function World() {
  const g = app.g, s = g.s
  return (
    <>
      <Head region="skyreach" icon="items/treasure_map_2" title="Mythara" sub={`${Object.keys(s.regions).length} of ${REGIONS.length} regions open. ${s.stats.secrets ?? 0} of ${REGIONS.length * 3} hidden places found.`} />
      <div class={`map ${hasArt('world/map') ? '' : 'plainmap'}`} style={{ backgroundImage: artUrl('world/map') }}>
        {REGIONS.map((r) => <button type="button" key={r.id} class={`pin ${s.regions[r.id] ? '' : 'shut'}`} style={{ left: `${r.at[0]}%`, top: `${r.at[1]}%`, '--c': r.colour }} onClick={() => go('region', r.id)} aria-label={r.name}><i style={{ backgroundImage: artUrl(`regions/${r.id}`) }}>{!s.regions[r.id] && <Icon n="lock" s={18} />}</i><span>{r.name}</span></button>)}
      </div>
      <div class="places">{REGIONS.map((r) => { const ok = s.regions[r.id]; return <button type="button" key={r.id} class={`place ${ok ? '' : 'shut'}`} onClick={() => go('region', r.id)}><div class="pic" style={{ backgroundImage: artUrl(`regions/${r.id}`) }}><b>{r.name}</b><small>{r.tag}</small></div><span><em class={`d-${r.difficulty}`}>{r.difficulty}</em>{ok ? <>Level {r.level}+ · surveyed {Math.floor(g.surveyPct(r.id))}%</> : <><Icon n="lock" s={14} />{g.lacks(r.req).join(', ')}</>}</span></button> })}</div>
    </>
  )
}
export function RegionPage({ id }: { id: string }) {
  const r = REGION[id], g = app.g, s = g.s
  if (!r) { queueMicrotask(() => go('world')); return null }
  const ok = !!s.regions[id], pct = g.surveyPct(id)
  const mobs = MONSTERS.filter((m) => m.region === id && !m.boss), boss = BOSSES.filter((m) => m.region === id && (!m.boss!.secret || s.kills[m.id] || g.meets(m.req)))
  const nodes = ACTIVITIES.filter((a) => a.region === id && !a.survey)
  const quests = QUESTS.filter((q) => q.region === id && !(q.line === 'hidden' && g.questState(q.id) === 'locked'))
  const survey = ACTIVITIES.find((a) => a.survey === id)!
  return (
    <>
      <div class="vista" style={{ backgroundImage: artUrl(`regions/${id}`) }}><Btn kind="sm" onClick={() => go('world')}><Icon n="left" s={16} />Map</Btn><div><h1>{r.name}</h1><p>{r.tag}. <em class={`d-${r.difficulty}`}>{r.difficulty}</em>, level {r.level} and up.</p></div></div>
      {r.lore.map((l) => <p class="lore" key={l}>{l}</p>)}
      {!ok && <Lock>Opens with {g.lacks(r.req).join(', ')}</Lock>}
      <Panel title="Surveyed" right={<b>{Math.floor(pct)}%</b>}><div class="poolbar"><Bar pct={pct} cls="gold" label="Surveyed" />{r.secrets.map((x) => <i key={x.id} class={s.secrets[x.id] ? 'got' : ''} style={{ left: `${x.survey}%` }} />)}</div>
        <div class="list">{r.secrets.map((x) => s.secrets[x.id] ? <div class="rowcard on" key={x.id}><Art k="items/treasure_map_4" s={40} /><span><b>{x.name}</b><small>{x.text} {x.reward?.text}</small></span></div> : <div class="rowcard empty" key={x.id}><Art k="items/treasure_map_1" s={40} cls="unseen" /><span><b>Something hidden</b><small>Survey to {x.survey}%</small></span></div>)}</div>
        <Btn kind="gold" off={!ok || !g.canDo(survey).ok || pct >= 100} onClick={() => { if (act(g.start({ kind: 'skill', id: survey.id, goal: Math.ceil(surveyNeed(id) - (s.survey[id] ?? 0)) }))) go('skill', 'cartography') }}>{pct >= 100 ? 'Fully surveyed' : g.canDo(survey).ok || !ok ? 'Survey this region' : g.lacks({ skills: { cartography: survey.level } }).join('')}</Btn></Panel>
      <Panel title="Who lives here"><div class="foes sm">{[...mobs, ...boss].map((m) => <button type="button" key={m.id} class={`foe ${m.boss ? 'boss' : ''}`} onClick={() => open(() => <MonsterSheet m={m} />)}><Art k={m.art} s="100%" /><b>{m.name}</b><small>Level {m.level}</small></button>)}</div></Panel>
      {nodes.length > 0 && <Panel title="What grows, swims and glitters here"><div class="miles">{nodes.map((a) => <button type="button" key={a.id} class={g.level(a.skill) >= a.level ? 'got' : ''} onClick={() => open(() => <ActivitySheet a={a} />)}><b>{a.level}</b><Art k={a.icon} s={38} /><span>{a.name}<small>{SKILL[a.skill].name}</small></span></button>)}</div></Panel>}
      {r.shops.length > 0 && <Panel title="Shops"><div class="list">{r.shops.map((x) => <button type="button" class="rowcard" key={x} disabled={!ok} onClick={() => go('shops', x)}><Art k={NPC[SHOP[x].keeper].art} s={48} /><span><b>{SHOP[x].name}</b><small>{NPC[SHOP[x].keeper].name}</small></span><Icon n="right" /></button>)}</div></Panel>}
      {quests.length > 0 && <Panel title="Quests"><div class="list">{quests.map((q) => <button type="button" class="rowcard" key={q.id} onClick={() => open(() => <QuestSheet q={q} />)}><Art k={NPC[q.giver].art} s={48} /><span><b>{q.name}</b><small>{{ done: 'Finished', active: 'Under way', open: 'Available', locked: `Needs ${g.lacks(q.req).join(', ')}` }[g.questState(q.id)]}</small></span><Icon n="right" /></button>)}</div></Panel>}
    </>
  )
}
void fmt
