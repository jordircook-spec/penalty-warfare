import { useState } from 'preact/hooks'
import { ITEMS } from '../../data/items'
import { ACHIEVEMENT, FRAMES, ROOM, ROOMS, TALENTS, TRACK, COSMETICS } from '../../data/meta'
import { SKILL_IDS } from '../../data/skills'
import { REGION } from '../../data/world'
import type { Talent } from '../../engine/types'
import { dur, fmt, full } from '../format'
import { Art, artUrl, Btn, Cell, Gold, Head, Icon, Need, Panel, Sheet, Tabs, skillName } from '../kit'
import { Boast } from '../boast'
import { act, app, bump, close, go, open, saveNow, useGame } from '../store'

export const HEROES = ['The Shepherd', 'The Ranger', 'The Scholar', 'The Sellsword', 'The Sailor', 'The Pilgrim', 'The Smith', 'The Stranger']
/** you, in the frame you have chosen */
export function Portrait({ s, plain }: { s: number | string; plain?: boolean }) {
  const l = app.g.s.look, f = FRAMES[l.frame] ?? FRAMES.plain
  const art = <Art k={`people/hero_${(l.skin % HEROES.length) + 1}`} s={plain ? s : '100%'} cls="hero" alt={app.g.s.name} />
  return plain ? art : <span class="frame" style={{ width: s, height: s, '--a': f.colours[0], '--b': f.colours[1], '--c': f.colours[2] }}>{art}</span>
}
const bannerOf = (b: string) => (b === 'hearth' ? 'rooms/hearth' : REGION[b] ? `regions/${b}` : 'regions/hearthmere')

export function Character() {
  const g = app.g, s = g.s, t = s.stats
  const spare = g.talentSpare()
  const [tab, setTab] = useState<'me' | 'talents' | 'house'>(app.arg === 'talents' ? 'talents' : app.arg === 'house' ? 'house' : 'me')
  const row = (a: string, b: string | number) => <tr><th>{a}</th><td>{b}</td></tr>
  return (
    <>
      <Head region={bannerOf(s.look.banner)} title={<>{s.name}{s.look.title && <em class="titled"> {s.look.title}</em>}</>} sub={`Combat level ${g.combatLevel()}. Total level ${fmt(g.total())}.`} right={<Portrait s={92} />} />
      <Tabs items={[['me', 'Profile'], ['talents', 'Talents', spare > 0 ? spare : false], ['house', 'House']]} value={tab} set={setTab} />
      {tab === 'me' && <><div class="row"><Btn kind="gold" onClick={() => open(() => <Look />)}>Change how you look</Btn><Btn onClick={() => go('equipment')}>Equipment</Btn><Btn onClick={() => open(() => <Boast />)}>Make a card to share</Btn></div>
        <div class="two"><Panel title="Record"><table class="stats wide"><tbody>
          {row('Total experience', full(g.totalXp()))}{row('Skills at 99', `${SKILL_IDS.filter((k) => g.level(k) >= 99).length} of ${SKILL_IDS.length}`)}{row('Skills at 200', `${SKILL_IDS.filter((k) => g.shown(k) >= 200).length} of ${SKILL_IDS.length}`)}{row('Quests finished', Object.keys(s.questsDone).length)}{row('Monsters defeated', fmt(t.kills ?? 0))}{row('Bosses defeated', fmt(t.bosskills ?? 0))}{row('Dungeons cleared', fmt(t.dungeons ?? 0))}{row('Rare finds', fmt(t.uniques ?? 0))}{row('Things found', fmt(Object.keys(s.log).length))}{row('Achievement points', fmt(g.points()))}{row('Gold earned', fmt(t.goldEarned ?? 0))}{row('Defeats', fmt(t.deaths ?? 0))}{row('Time played', dur(s.clock))}{row('Adventuring since', new Date(s.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</tbody></table></Panel>
          <Panel title="Trophies" right={<small class="dim">{s.trophies.length} of {g.trophySlots()} stands</small>}>{g.trophySlots() ? <><div class="cells">{s.trophies.map((id) => <Cell key={id} id={id} s={72} onClick={(x) => { g.display(x); bump() }} />)}</div><Btn onClick={() => open(() => <TrophySheet />)}>Choose trophies</Btn></> : <p class="dim">Build a Trophy Hall in your house to put your best finds on show. Each one on a stand is only for looking at, and for being looked at.</p>}</Panel></div></>}
      {tab === 'talents' && <Talents />}
      {tab === 'house' && <House />}
    </>
  )
}
function Look() {
  const g = useGame(), l = g.s.look
  const [name, setName] = useState(g.s.name)
  const titles = ['', ...new Set([...g.s.season.titles, ...Object.keys(g.s.achieved).map((a) => ACHIEVEMENT[a]?.title).filter((x): x is string => !!x)])]
  const banners = [...new Set(['hearthmere', ...g.s.season.banners])], frames = [...new Set(['plain', ...g.s.season.frames])]
  return <Sheet title="How you look" foot={<Btn kind="gold" onClick={() => { g.s.name = name.trim().slice(0, 20) || g.s.name; saveNow(); close() }}>Done</Btn>}>
    <label class="field">Name<input id="hero-name" value={name} maxLength={20} onInput={(e) => setName(e.currentTarget.value)} /></label>
    <h3>Who you are</h3><div class="heroes">{HEROES.map((h, i) => <button type="button" key={h} class={l.skin % HEROES.length === i ? 'on' : ''} onClick={() => { l.skin = i; bump() }}><Art k={`people/hero_${i + 1}`} s={84} /><small>{h}</small></button>)}</div>
    <h3>Frame</h3><div class="heroes">{frames.map((f) => <button type="button" key={f} class={l.frame === f ? 'on' : ''} onClick={() => { l.frame = f; bump() }}><span class="frame" style={{ width: 60, height: 60, '--a': FRAMES[f].colours[0], '--b': FRAMES[f].colours[1], '--c': FRAMES[f].colours[2] }} /><small>{FRAMES[f].name}</small></button>)}</div>
    <h3>Banner</h3><div class="heroes">{banners.map((b) => <button type="button" key={b} class={l.banner === b ? 'on' : ''} onClick={() => { l.banner = b; bump() }}><span class="thumb" style={{ backgroundImage: artUrl(bannerOf(b)) }} /><small>{b === 'hearth' ? 'Hearthlight' : REGION[b]?.name}</small></button>)}</div>
    <h3>Title</h3><div class="row chips">{titles.map((x) => <button type="button" key={x} class={l.title === x ? 'on' : ''} onClick={() => { l.title = x; bump() }}>{x || 'None'}</button>)}</div>
    <p class="dim">Frames, banners and titles come from the season, achievements and quests. None of them make you stronger.</p></Sheet>
}
function TrophySheet() { const g = useGame(); const l = Object.keys(g.s.log).filter((i) => ITEMS[i] && ['epic', 'legendary', 'mythic', 'divine'].includes(ITEMS[i].rarity)); return <Sheet title="Trophies" icon="items/talent_star"><p class="dim">Anything epic or better that you have ever found can stand here.</p><div class="cells">{l.map((i) => <Cell key={i} id={i} sel={g.s.trophies.includes(i)} s={56} onClick={(x) => { act(g.display(x)) }} />)}</div>{!l.length && <p>Nothing worth a stand yet. It will come.</p>}</Sheet> }

const PATH = { artisan: ['The Artisan', 'For those who make and gather'], warlord: ['The Warlord', 'For those who fight'], warden: ['The Warden', 'For those who endure'] } as const
function Talents() {
  const g = app.g, spare = g.talentSpare()
  return <>
    <p>You have <b class="ok">{spare}</b> point{spare === 1 ? '' : 's'} to spend. One comes with every 25 total levels, and one from each Talent Star.</p>
    <div class="paths">{(Object.keys(PATH) as Talent['path'][]).map((p) => <Panel key={p} title={PATH[p][0]}><p class="dim">{PATH[p][1]}</p><div class="tree">{[1, 2, 3, 4, 5].map((ring) => <div class="ring" key={ring}>{TALENTS.filter((t) => t.path === p && t.at[0] === ring).sort((a, b) => a.at[1] - b.at[1]).map((t) => { const n = g.s.talents[t.id] ?? 0, shut = !!t.needs && !g.s.talents[t.needs]; return <button type="button" key={t.id} class={`tal ${n ? 'got' : ''} ${n >= t.max ? 'full' : ''} ${shut ? 'shut' : ''} ${t.keystone ? 'key' : ''}`} onClick={() => open(() => <TalentSheet t={t} />)}><Art k={t.icon} s={t.keystone ? 60 : 48} /><small>{t.name}</small><b>{n}/{t.max}</b></button> })}</div>)}</div></Panel>)}</div>
    {g.talentSpent() > 0 && <Btn onClick={() => act(g.resetTalents(), 'rune')}>Start over for <Gold n={g.talentSpent() * 500} s={16} /></Btn>}</>
}
function TalentSheet({ t }: { t: Talent }) {
  const g = useGame(), n = g.s.talents[t.id] ?? 0, need = t.needs && TALENTS.find((x) => x.id === t.needs)
  return <Sheet title={<>{t.name}<small>{n} of {t.max} learned</small></>} icon={t.icon} foot={<Btn kind="gold" off={n >= t.max} onClick={() => act(g.learn(t.id), 'mastery')}>{n >= t.max ? 'Fully learned' : 'Learn'}</Btn>}><p>{t.text}{t.max > 1 ? ', for each point' : ''}.</p>{need && !g.s.talents[need.id] && <p class="lockline"><Icon n="lock" s={15} />Learn {need.name} first</p>}</Sheet>
}
function House() {
  const g = app.g
  const built = ROOMS.filter((r) => g.s.rooms[r.id]).length
  return <><p>{built ? `${built} of ${ROOMS.length} rooms stand. What you build here helps you everywhere.` : 'There is a plot behind the Elder’s barley field with your name on the gate. Saw some planks and it can be a house.'}</p>
    <div class="halls">{ROOMS.map((r) => { const n = g.s.rooms[r.id] ?? 0; return <button type="button" class={`hall ${n ? '' : 'plan'}`} key={r.id} onClick={() => open(() => <RoomSheet id={r.id} />)}><div class="pic" style={{ backgroundImage: artUrl(`rooms/${r.id}`) }}><b>{r.name}</b><small>{n ? r.tiers[n - 1].name : 'Not built'}</small></div><span><span class="pips">{r.tiers.map((_, i) => <i key={i} class={i < n ? 'got' : ''} />)}</span>{n ? r.tiers[n - 1].text : `Construction ${r.level}`}</span></button> })}</div></>
}
function RoomSheet({ id }: { id: string }) {
  const g = useGame(), r = ROOM[id], n = g.s.rooms[id] ?? 0, c = g.roomCost(id)
  return <Sheet wide title={<>{r.name}<small>{n ? r.tiers[n - 1].name : 'Not built yet'}</small></>} foot={c && <Btn kind="gold" off={g.level('construction') < c.level || g.s.gold < c.gold || c.cost.some(([i, k]) => !g.has(i, k))} onClick={() => act(g.build(id), 'chop')}>{n ? 'Improve' : 'Build'} for <Gold n={c.gold} s={18} /></Btn>}>
    <div class="portrait tall" style={{ backgroundImage: artUrl(`rooms/${id}`) }} /><p class="lore">{r.desc}</p>
    <ul class="steps">{r.tiers.map((t, i) => <li key={t.name} class={i < n ? 'got' : ''}><b>{i + 1}</b>{t.name}: {t.text}</li>)}</ul>
    {c && <><h3>Next: {c.name}</h3>{g.level('construction') < c.level && <p class="lockline"><Icon n="lock" s={15} />Construction {c.level}</p>}<div class="needs big">{c.cost.map(([i, k]) => <Need key={i} id={i} have={g.count(i)} need={k} />)}</div></>}</Sheet>
}
void TRACK, void COSMETICS, void skillName
