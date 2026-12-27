/** Find anything: one box over the whole game. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { VNode } from 'preact'
import { ACTIVITIES } from '../data/activities'
import { ITEMS } from '../data/items'
import { MONSTERS } from '../data/monsters'
import { QUESTS } from '../data/quests'
import { SKILLS } from '../data/skills'
import { PRAYERS, SPELLS } from '../data/magic'
import { DUNGEONS, REGION, REGIONS, SHOPS } from '../data/world'
import { Art, Sheet } from './kit'
import { app, go, open, shortcut, useGame } from './store'
import { ItemSheet, TYPE_NAME } from './item'
import { MonsterSheet } from './pages/combat'
import { QuestSheet } from './pages/quests'
import { ActivitySheet } from './pages/skill'

interface Hit { key: string; name: string; what: string; icon: string; go: () => void; w: number }
let index: Hit[] | null = null
let pages: { id: string; name: string; icon: string }[] = []
export const setPages = (p: typeof pages) => { pages = p }
function build(): Hit[] {
  const out: Hit[] = []
  const add = (kind: string, id: string, name: string, what: string, icon: string, f: () => void, w: number) => out.push({ key: `${kind}/${id}`, name, what, icon, go: f, w })
  const sheet = (f: () => VNode) => () => open(f)
  for (const p of pages) add('page', p.id, p.name, 'Page', p.icon, () => go(p.id), 6)
  for (const s of SKILLS) add('skill', s.id, s.name, 'Skill', `skills/${s.id}`, () => go('skill', s.id), 5)
  for (const r of REGIONS) add('region', r.id, r.name, 'Region', `regions/${r.id}`, () => go('region', r.id), 4)
  for (const d of DUNGEONS) add('dungeon', d.id, d.name, `Dungeon, level ${d.level}`, 'items/crypt_key', () => go('dungeons'), 4)
  for (const m of MONSTERS) add('monster', m.id, m.name, `${m.boss ? 'Boss' : 'Monster'}, level ${m.level}, ${REGION[m.region].name}`, m.art, sheet(() => <MonsterSheet m={m} />), m.boss ? 4 : 3)
  for (const q of QUESTS) add('quest', q.id, q.name, 'Quest', `people/${q.giver}`, sheet(() => <QuestSheet q={q} />), 3)
  for (const s of SHOPS) add('shop', s.id, s.name, 'Shop', 'items/gold', () => go('shops', s.id), 3)
  for (const i of Object.values(ITEMS)) add('item', i.id, i.name, TYPE_NAME[i.type], i.icon, sheet(() => <ItemSheet id={i.id} />), 2)
  for (const a of ACTIVITIES) add('do', a.id, a.name, `${SKILLS.find((s) => s.id === a.skill)!.name} ${a.level}`, a.icon, sheet(() => <ActivitySheet a={a} />), 1)
  for (const s of SPELLS) add('spell', s.id, s.name, `Spell, magic ${s.level}`, s.icon, () => go('combat', 'spells'), 1)
  for (const p of PRAYERS) add('prayer', p.id, p.name, `Prayer ${p.level}`, p.icon, () => go('combat', 'prayers'), 1)
  return out
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’'‘]/g, '')
/** the best matches first: whole starts, then starts of words, then anywhere */
export function find(q: string): Hit[] {
  index ??= build()
  const words = plain(q).trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const g = app.g, out: { h: Hit; s: number }[] = []
  for (const h of index) {
    const n = plain(h.name), all = `${n} ${plain(h.what)}`
    if (!words.every((w) => all.includes(w))) continue
    // secrets stay secret
    if (h.key.startsWith('monster/')) { const m = MONSTERS.find((x) => x.id === h.key.slice(8))!; if (m.boss?.secret && !g.s.kills[m.id]) continue }
    if (h.key.startsWith('quest/')) { const x = QUESTS.find((y) => y.id === h.key.slice(6))!; if (x.line === 'hidden' && g.questState(x.id) === 'locked') continue }
    const whole = words.join(' ')
    out.push({ h, s: (n === whole ? 40 : 0) + (n.startsWith(whole) ? 20 : 0) + (n.split(' ').some((x) => x.startsWith(words[0])) ? 10 : 0) + (n.includes(whole) ? 6 : 0) + h.w - n.length / 40 })
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 40).map((x) => x.h)
}
export function Finder() {
  useGame()
  const [q, set] = useState(''), [at, setAt] = useState(0)
  const box = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => { box.current?.focus() }, [])
  const list = find(q)
  const key = (e: KeyboardEvent) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(list.length - 1, at + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) } else if (e.key === 'Enter' && list[at]) { e.preventDefault(); list[at].go() } }
  return (
    <Sheet title="Find anything" icon="items/treasure_map_1">
      <input id="find" ref={box} type="search" enterKeyHint="go" autoComplete="off" placeholder="An item, a monster, a place, a skill" value={q} onInput={(e) => { set(e.currentTarget.value); setAt(0) }} onKeyDown={key} aria-label="Find anything" />
      {q.trim() ? (list.length ? <div class="list found">{list.map((h, i) => <button type="button" class={`rowcard ${i === at ? 'on' : ''}`} key={h.key} onClick={h.go}><Art k={h.icon} s={38} /><span><b>{h.name}</b><small>{h.what}</small></span></button>)}</div> : <p class="dim">Nothing by that name. Try part of a word.</p>)
        : <><p class="dim">Try “oak”, “boss”, “rune” or the name of anything you have heard about.</p><div class="tiles">{pages.map((p) => <button type="button" key={p.id} onClick={() => go(p.id)}><Art k={p.icon} s={44} /><span>{p.name}</span></button>)}</div></>}
    </Sheet>
  )
}
export const openFinder = () => open(() => <Finder />)
shortcut.find = openFinder
