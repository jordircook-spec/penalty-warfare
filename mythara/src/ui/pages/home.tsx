import { ACTIVITIES, ACTIVITY, PLOTS } from '../../data/activities'
import { ITEMS } from '../../data/items'
import { MONSTERS } from '../../data/monsters'
import { QUESTS } from '../../data/quests'
import { SKILL, SKILL_IDS } from '../../data/skills'
import { skyAt } from '../../data/sky'
import { NPC } from '../../data/world'
import { taskName } from '../../engine/game'
import type { SkillId } from '../../engine/types'
import { masteryProgress, progress, TOP_LEVEL } from '../../engine/xp'
import { dur, fmt } from '../format'
import { Art, Bar, Btn, Cell, Head, Icon, Panel } from '../kit'
import { app, go, open, since } from '../store'
import { ActivitySheet, SCENE } from './skill'
import { QuestSheet, stepText } from './quests'
import { MonsterSheet } from './combat'

/** what is close, so there is always one more thing */
function nearly() {
  const g = app.g, out: { icon: string; text: string; sub: string; pct: number; go: () => void }[] = []
  for (const k of SKILL_IDS) { const p = progress(g.s.xp[k]); if (g.s.xp[k] > 0 && p.level < TOP_LEVEL && p.pct > 55) { const nx = ACTIVITIES.find((a) => a.skill === k && a.level === p.level + 1); out.push({ icon: `skills/${k}`, text: `${SKILL[k].name} ${p.level + 1}`, sub: nx ? `Opens ${nx.name}` : `${fmt(p.need - p.into)} XP to go`, pct: p.pct + (nx ? 12 : 0), go: () => go('skill', k) }) } }
  for (const id in g.s.mastery) { const p = masteryProgress(g.s.mastery[id]); if (p.level < 99 && p.pct > 80 && ACTIVITY[id]) out.push({ icon: ACTIVITY[id].icon, text: `${ACTIVITY[id].name} mastery ${p.level + 1}`, sub: 'Nearly there', pct: p.pct - 12, go: () => open(() => <ActivitySheet a={ACTIVITY[id]} />) }) }
  return out.sort((a, b) => b.pct - a.pct).slice(0, 4)
}
export function Home() {
  const g = app.g, s = g.s, t = s.task
  const active = QUESTS.filter((q) => g.questState(q.id) === 'active')
  const q = active.find((x) => x.id === s.tracked) ?? active[0] ?? QUESTS.find((x) => g.questState(x.id) === 'open' && x.line === 'main') ?? QUESTS.find((x) => g.questState(x.id) === 'open')
  const o = q && g.objective(q.id), qp = q && g.questState(q.id) === 'active' ? g.questProgress(q.id) : null
  const a = t?.kind === 'skill' ? ACTIVITY[t.id] : null
  const crops = PLOTS.map((p) => g.plotState(p.id)).filter(Boolean), ripe = crops.filter((c) => c!.ready).length
  const hunt = MONSTERS.filter((m) => m.boss && g.s.regions[m.region] && g.meets(m.req) && !g.s.kills[m.id] && m.level <= g.combatLevel() + 15).sort((x, y) => x.level - y.level)[0]
  const near = nearly(), sk = skyAt(s.sky.lit)
  return (
    <>
      <Head region={a ? SCENE[a.skill as SkillId]! : 'hearthmere'} title={`Well met, ${s.name}`} sub={`Total level ${fmt(g.total())}. Combat ${g.combatLevel()}. Away for up to ${g.offlineHours()} hours.`} />
      {a && t ? <button type="button" class="doing" onClick={() => go('skill', a.skill)}><Art k={a.icon} s={84} /><span><b>{taskName(t)}</b><small>{SKILL[a.skill].name} {g.shown(a.skill)} · {fmt(g.rateNow().xpHour)} XP an hour · {fmt(t.done)} done</small><Bar cls="gold tall" f={() => { const x = app.g.s.task; return !x || x.stun || x.kind !== 'skill' ? 0 : (x.t + since()) / app.g.rateNow().ms }} label="Progress" /><Bar pct={progress(s.xp[a.skill]).pct} cls="xp" label="Level progress" /></span></button>
        : t ? <button type="button" class="doing" onClick={() => go('combat')}><Art k="items/steel_sword" s={84} /><span><b>{taskName(t)}</b><small>{fmt(s.fight?.kills ?? 0)} defeated so far</small></span></button>
          : <Panel title="Pick something to do"><p>Anything you start keeps going until it runs out, even with the game closed.</p><div class="starters">{(['woodcutting', 'mining', 'fishing', 'foraging'] as SkillId[]).map((k) => <button type="button" key={k} onClick={() => go('skill', k)}><Art k={`skills/${k}`} s={64} /><b>{SKILL[k].name}</b></button>)}</div></Panel>}
      {q && <button type="button" class={`quest ${qp && g.questReady(q.id) ? 'ready' : ''}`} onClick={() => open(() => <QuestSheet q={q} />)}><Art k={NPC[q.giver].art} s={72} /><span><b>{q.name}</b><small>{qp && o ? stepText(o) : q.blurb}</small>{qp && qp[1] > 1 && <Bar pct={(qp[0] / qp[1]) * 100} cls="mini gold" />}</span><i>{qp ? (g.questReady(q.id) ? <em>Ready</em> : 'Quest') : <em>New</em>}</i></button>}
      <div class="two">
        <div>
          {near.length > 0 && <Panel title="Nearly there"><div class="list">{near.map((n) => <button type="button" class="rowcard" key={n.text} onClick={n.go}><Art k={n.icon} s={42} /><span><b>{n.text}</b><small>{n.sub}</small><Bar pct={Math.min(100, n.pct)} cls="mini gold" /></span></button>)}</div></Panel>}
          <Panel title="Today" right={<Btn kind="sm" onClick={() => go('season')}>All tasks</Btn>}><div class="list">{s.daily.tasks.map((d) => { const n = Math.max(0, g.taskDone(d)); return <button type="button" class={`rowcard ${d.claimed ? 'spent' : n >= d.goal ? 'on' : ''}`} key={d.id} onClick={() => go('season')}><Art k={d.icon} s={36} /><span><b>{d.text}</b><Bar pct={(n / d.goal) * 100} cls="mini gold" /></span>{d.claimed ? <Icon n="check" /> : n >= d.goal ? <em class="ok">Claim</em> : <i>{fmt(n)}/{fmt(d.goal)}</i>}</button> })}</div></Panel>
        </div>
        <div>
          <Panel title="Around the realm"><div class="list">
            {crops.length > 0 && <button type="button" class={`rowcard ${ripe ? 'on' : ''}`} onClick={() => go('skill', 'farming')}><Art k="skills/farming" s={42} /><span><b>{ripe ? `${ripe} plot${ripe > 1 ? 's' : ''} ready to harvest` : 'Your crops are growing'}</b><small>{ripe ? 'They will keep' : `Next in ${dur(Math.min(...crops.filter((c) => !c!.ready).map((c) => c!.left)))}`}</small></span></button>}
            {!crops.length && <button type="button" class="rowcard" onClick={() => go('skill', 'farming')}><Art k="skills/farming" s={42} /><span><b>Your fields are empty</b><small>Crops grow while you do other things</small></span></button>}
            {s.expeditions.map((x, i) => <button type="button" class={`rowcard ${g.expeditionReady(i) ? 'on' : ''}`} key={i} onClick={() => go('dungeons', 'expeditions')}><Art k="items/treasure_map_1" s={42} /><span><b>{g.expeditionReady(i) ? 'A party is back' : 'A party is out'}</b><small>{g.expeditionReady(i) ? 'See what they found' : `Back in ${dur(x.ms - (s.clock - x.at))}`}</small></span></button>)}
            {s.contract && <button type="button" class="rowcard" onClick={() => go('skill', 'slayer')}><Art k="skills/slayer" s={42} /><span><b>Contract: {MONSTERS.find((m) => m.id === s.contract!.monster)!.name}</b><small>{s.contract.left} of {s.contract.n} to go</small></span></button>}
            {(g.s.sky.found > 0 || g.s.sky.lit > 0) && <button type="button" class={`rowcard ${s.sky.found ? 'on' : ''}`} onClick={() => go('sky')}><Art k="items/star_fragment" s={42} /><span><b>{s.sky.found ? `${fmt(s.sky.found)} star${s.sky.found > 1 ? 's' : ''} to put back` : 'The sky is healing'}</b><small>{sk.now ? `${sk.now.name}: ${sk.into} of ${sk.now.stars.length}` : 'Every constellation is whole'}</small></span></button>}
            {hunt && <button type="button" class="rowcard" onClick={() => open(() => <MonsterSheet m={hunt} />)}><Art k={hunt.art} s={48} /><span><b>{hunt.name}</b><small>{hunt.boss!.title}, never defeated by you. Level {hunt.level}</small></span></button>}
          </div></Panel>
          <Panel title="Lately">{app.feed.length ? <div class="feed">{app.feed.slice(0, 8).map((f) => <p key={f.id} class={f.tone ? `t-${f.tone}` : ''}><Art k={f.icon} s={28} />{f.text}</p>)}</div> : <p class="dim">Levels, rare finds and discoveries appear here.</p>}</Panel>
        </div>
      </div>
    </>
  )
}
void Cell, void ITEMS
