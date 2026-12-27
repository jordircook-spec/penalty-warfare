/** Plays every fight with a character of the right level, and reports how it goes. Writes docs/BALANCE.csv with --csv. */
import { writeFileSync } from 'node:fs'
import { BY_SKILL } from '../src/data/activities'
import { ITEMS } from '../src/data/items'
import { MONSTERS } from '../src/data/monsters'
import { QUESTS } from '../src/data/quests'
import { SKILL_IDS } from '../src/data/skills'
import { DUNGEONS } from '../src/data/world'
import { Game, HOUR } from '../src/engine/game'
import { newSave } from '../src/engine/state'
import type { Style } from '../src/engine/types'
import { xpFor } from '../src/engine/xp'

export function hero(level: number, style: Style, seed = 5) {
  const g = new Game(newSave('Sim', 0, seed))
  const L = Math.min(99, level)
  for (const k of SKILL_IDS) g.s.xp[k] = xpFor(k === 'hitpoints' ? Math.max(10, L) : L)
  g.s.upgrades = { bank: 10, autoeat: L < 12 ? 0 : L < 40 ? 1 : L < 70 ? 2 : 3 }
  g.s.auto.retreat = L < 12
  for (const q of QUESTS) g.s.questsDone[q.id] = 1
  for (const m of MONSTERS) g.s.kills[m.id] = 1
  for (const d of DUNGEONS) g.s.stats[`dungeon:${d.id}`] = 1
  for (const f of ['first_echo', 'lamplighter', 'tome_of_storms']) g.s.flags[f] = 1
  g.dirty(); g.checkUnlocks(); g.checkUnlocks()
  // quest rewards would inflate the numbers: this measures bare levels and shop-floor gear
  g.s.questsDone = {}
  const wear = (id: string) => { if (ITEMS[id]) { g.putBack(id, ITEMS[id].type === 'ammo' ? 1e6 : 1); g.equip(id) } }
  const best = (f: (id: string) => boolean) => Object.keys(ITEMS).filter((i) => ITEMS[i].equip && f(i) && g.canEquip(i).ok && ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine'].includes(ITEMS[i].rarity)).sort((a, b) => (ITEMS[b].tier ?? 0) - (ITEMS[a].tier ?? 0))[0]
  const sfx = style === 'melee' ? ['_sword', '_shield', '_helm', '_platebody', '_platelegs', '_gauntlets', '_boots'] : style === 'ranged' ? ['_longbow', '_cowl', '_body', '_chaps', '_vambraces', '_boots'] : ['_staff', '_hood', '_robe', '_skirt']
  for (const s of sfx) { const id = best((i) => i.endsWith(s) && (s !== '_boots' || (style === 'ranged' ? /hide/.test(i) : !/hide/.test(i)))); if (id) wear(id) }
  if (style === 'ranged') { const a = best((i) => i.endsWith('_arrow')); if (a) wear(a) }
  if (style === 'magic') { for (const r of Object.keys(ITEMS).filter((i) => i.endsWith('_rune'))) g.putBack(r, 1e6); g.s.spell = 'nothing' }
  const food = BY_SKILL.cooking.filter((a) => a.level <= L && ITEMS[a.outputs![0][0]].heal).sort((a, b) => ITEMS[b.outputs![0][0]].heal! - ITEMS[a.outputs![0][0]].heal!).find((a) => !ITEMS[a.outputs![0][0]].buff)?.outputs![0][0] ?? 'shrimp'
  g.putBack(food, 1e6); g.setFood(0, food)
  g.s.hp = g.maxHp()
  return { g, food }
}
export function trial(id: string, level: number, style: Style, ms = HOUR / 2) {
  const { g, food } = hero(level, style)
  const start = g.s.food[0]!.n
  const t0 = g.s.kills[id]
  let deaths = 0
  let time = 0
  const xp0 = g.totalXp()
  while (time < ms) { const r = g.start({ kind: 'fight', id }); if (!r.ok) return { err: r.why } as const; const step = 5000; while (g.s.task && time < ms) { g.advance(step); time += step } if (g.s.task) break; deaths++; g.s.hp = g.maxHp(); if (deaths > 200) break }
  const kills = g.s.kills[id] - t0
  const ate = start - (g.s.food[0]?.n ?? 0)
  return { kills, deaths, ttk: kills ? time / kills / 1000 : Infinity, ate, perKill: kills ? ate / kills : ate, food, heal: ITEMS[food].heal!, xpHour: ((g.totalXp() - xp0) / time) * HOUR, hp: g.maxHp() }
}
const main = process.argv[1]?.endsWith('balance.ts')
if (main) {
  const rows = ['monster,kind,level,style,kills per hour,seconds per kill,deaths in 30 min,food per kill,food,xp per hour']
  const pick = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
  for (const m of [...MONSTERS].sort((a, b) => a.level - b.level)) {
    if (pick && !new RegExp(pick).test(m.id)) continue
    const out: string[] = []
    for (const st of ['melee', 'ranged', 'magic'] as Style[]) {
      const lv = Math.max(1, Math.round(m.boss ? m.level * 1.04 + 2 : m.level))
      const r = trial(m.id, lv, st)
      if ('err' in r) { out.push(`${st}: ${r.err}`); continue }
      out.push(`${r.kills.toString().padStart(4)}k ${r.deaths.toString().padStart(3)}d ${r.ttk.toFixed(0).padStart(4)}s ${r.perKill.toFixed(1).padStart(5)}f ${(r.xpHour! / 1000).toFixed(1).padStart(5)}xp`)
      rows.push([m.name, m.boss ? 'boss' : 'monster', m.level, st, r.kills * 2, r.ttk.toFixed(1), r.deaths, r.perKill.toFixed(2), ITEMS[r.food!].name, Math.round(r.xpHour!)].join(','))
    }
    console.log(`${m.boss ? '★' : ' '} ${String(m.level).padStart(3)} ${m.id.padEnd(20)} ${String(m.hp).padStart(6)}hp hit ${String(m.hit).padStart(3)} | ${out.join(' | ')}`)
  }
  if (process.argv.includes('--csv')) writeFileSync('docs/BALANCE.csv', rows.join('\n') + '\n')
}
