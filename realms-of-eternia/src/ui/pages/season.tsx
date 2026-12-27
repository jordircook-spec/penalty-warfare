import { useState } from 'preact/hooks'
import { COSMETICS, SEASON, TRACK } from '../../data/meta'
import type { DailyTask } from '../../engine/state'
import { dur, fmt } from '../format'
import { Art, artUrl, Bar, Btn, Head, Icon, Panel, Tabs } from '../kit'
import { act, app, bump } from '../store'

const leftToday = () => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - n.getTime() }
const leftWeek = () => leftToday() + ((7 - ((new Date().getUTCDay() + 6) % 7) - 1) * 86_400_000)
export function Season() {
  const g = app.g, s = g.s, se = s.season, tier = g.seasonTier()
  const [tab, setTab] = useState<'tasks' | 'track' | 'shop'>('tasks')
  const open_ = Array.from({ length: tier }, (_, i) => i + 1).filter((t) => !se.claimed.includes(t))
  const List = ({ list, kind }: { list: DailyTask[]; kind: 'tasks' | 'weekly' }) => <div class="list">{list.map((t, i) => { const n = Math.max(0, g.taskDone(t)), ok = n >= t.goal; return <div key={t.id} class={`rowcard big ${t.claimed ? 'spent' : ok ? 'on' : ''}`}><Art k={t.icon} s={48} /><span><b>{t.text}</b><Bar pct={(n / t.goal) * 100} cls="mini gold" /><small>{fmt(n)} of {fmt(t.goal)}</small></span>{t.claimed ? <span class="ok"><Icon n="check" /></span> : ok ? <Btn kind="gold" onClick={() => act(g.claimTask(kind, i), 'coins')}>Claim</Btn> : null}</div> })}</div>
  return (
    <>
      <Head region="rooms/hearth" icon="items/season_token" title={SEASON.name} sub={SEASON.tag}><div class="xprow"><Bar pct={tier >= SEASON.tiers ? 100 : ((se.xp % SEASON.perTier) / SEASON.perTier) * 100} cls="gold tall">{tier >= SEASON.tiers ? 'Every step reached' : `Step ${tier} of ${SEASON.tiers}: ${fmt(se.xp % SEASON.perTier)} / ${fmt(SEASON.perTier)}`}</Bar></div></Head>
      <Tabs items={[['tasks', 'Tasks'], ['track', 'Season', open_.length || false], ['shop', 'Token shop']]} value={tab} set={setTab} />
      {tab === 'tasks' && <><Panel title="Today" right={<small class="dim">New ones in {dur(leftToday())}</small>}><List list={s.daily.tasks} kind="tasks" /></Panel><Panel title="This week" right={<small class="dim">New ones in {dur(leftWeek())}</small>}><List list={s.daily.weekly} kind="weekly" /></Panel><p class="dim centre">Miss a day, miss nothing. There are no streaks to lose, and unclaimed rewards are kept.</p></>}
      {tab === 'track' && <>{open_.length > 1 && <Btn kind="gold" onClick={() => { for (const t of open_) g.claimTier(t); act({ ok: true }, 'open') }}>Claim all {open_.length}</Btn>}<div class="track">{TRACK.map((t) => { const got = se.claimed.includes(t.tier), can = tier >= t.tier && !got; return <div key={t.tier} class={`${got ? 'spent' : ''} ${can ? 'can' : ''}`}><b>{t.tier}</b><Art k={t.icon} s={54} /><small>{t.name}</small>{got ? <Icon n="check" /> : can ? <Btn kind="gold sm" onClick={() => act(g.claimTier(t.tier), 'open')}>Claim</Btn> : null}</div> })}</div><p class="dim centre">The whole season is free. It never resets your character.</p></>}
      {tab === 'shop' && <Panel title="For Ember Tokens" right={<span class="gold"><Art k="items/season_token" s={22} />{fmt(se.tokens)}</span>}><p class="dim">Looks only. Nothing here makes anyone stronger.</p><div class="stock">{COSMETICS.map((c) => { const own = (c.kind === 'frame' ? se.frames : c.kind === 'banner' ? se.banners : se.titles).includes(c.id); return <button type="button" class={`ware ${own ? 'shut' : ''}`} key={c.id} onClick={() => { if (own) { if (c.kind === 'title') s.look.title = c.id; else s.look[c.kind] = c.id; bump(); act({ ok: true }) } else act(g.buyCosmetic(c.id), 'coins') }}>{c.kind === 'banner' ? <div class="thumb" style={{ backgroundImage: artUrl(c.icon) }} /> : <Art k={c.icon} s={54} />}<span>{c.name}</span><small>{own ? 'Yours. Tap to wear' : <span class="gold"><Art k="items/season_token" s={16} />{c.price}</span>}</small></button> })}</div></Panel>}
    </>
  )
}
