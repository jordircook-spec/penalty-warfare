import { ACTIVITY } from '../../data/activities'
import { ARTISAN, COMBAT_IDS, GATHERING, SKILL, SKILL_IDS } from '../../data/skills'
import type { SkillId } from '../../engine/types'
import { progress, TOP_LEVEL } from '../../engine/xp'
import { fmt, full, pct } from '../format'
import { Art, Bar, Head } from '../kit'
import { app, go } from '../store'

function Card({ k }: { k: SkillId }) {
  const g = app.g, p = progress(g.s.xp[k]), t = g.s.task
  const busy = t?.kind === 'skill' && ACTIVITY[t.id].skill === k
  const pool = SKILL[k].mastery ? g.poolPct(k) : null
  return (
    <button type="button" class={`skillcard ${busy ? 'busy' : ''} ${p.level >= 99 ? 'nine' : ''}`} style={{ '--c': SKILL[k].colour }} onClick={() => go('skill', k)}>
      <Art k={`skills/${k}`} s={52} />
      <span class="n">{SKILL[k].name}</span>
      <span class="l"><b>{p.level}</b>{p.level < 99 ? <i>/99</i> : p.level < TOP_LEVEL && <i>/{TOP_LEVEL}</i>}</span>
      <Bar pct={p.pct} cls="xp" label={`${SKILL[k].name} progress`} />
      <small>{p.level >= TOP_LEVEL ? 'Complete' : `${fmt(p.need - p.into)} XP to go`}{pool !== null ? ` · pool ${pct(pool, 0)}` : ''}</small>
    </button>
  )
}
export function Skills() {
  const g = app.g
  return (
    <>
      <Head region="highlands" icon="items/steel_pickaxe" title="Skills" sub={`Total level ${fmt(g.total())} of ${fmt(SKILL_IDS.length * TOP_LEVEL)}. ${full(g.totalXp())} experience.`} />
      <h2 class="rule">Gathering</h2><div class="skillgrid">{GATHERING.map((k) => <Card k={k} key={k} />)}</div>
      <h2 class="rule">Making</h2><div class="skillgrid">{ARTISAN.map((k) => <Card k={k} key={k} />)}</div>
      <h2 class="rule">Combat</h2><div class="skillgrid">{([...COMBAT_IDS, 'slayer'] as SkillId[]).map((k) => <Card k={k} key={k} />)}</div>
    </>
  )
}
