/** Daily and weekly tasks, chosen from things you can already do and sized to your levels. Missing a day costs nothing. */
import { BY_SKILL } from '../data/activities'
import { SKILL } from '../data/skills'
import type { DailyTask } from './state'
import type { Game } from './game'
import type { SkillId } from './types'
import { Rng, hash } from './rng'

type T = Omit<DailyTask, 'from'>
const POOL: SkillId[] = ['woodcutting', 'mining', 'fishing', 'foraging', 'hunter', 'thieving', 'cooking', 'smithing', 'crafting', 'fletching', 'firemaking', 'herblore', 'runecrafting']
const WORDS: Partial<Record<SkillId, (n: number) => string>> = {
  woodcutting: (n) => `Fell ${n} trees`, mining: (n) => `Mine ${n} times`, fishing: (n) => `Cast your line ${n} times`, foraging: (n) => `Forage ${n} times`, hunter: (n) => `Track game ${n} times`, thieving: (n) => `Pick ${n} pockets`, cooking: (n) => `Cook ${n} meals`, smithing: (n) => `Work the forge ${n} times`, crafting: (n) => `Craft ${n} things`, fletching: (n) => `Fletch ${n} times`, firemaking: (n) => `Burn ${n} logs`, herblore: (n) => `Brew ${n} potions`, runecrafting: (n) => `Bind runes ${n} times`,
}
function build(g: Game, seed: string, minutes: number, extra: T[], count: number): DailyTask[] {
  const rng = new Rng(hash(seed + g.s.id))
  const skills = [...POOL]
  const out: T[] = []
  const round = (n: number) => (n > 400 ? Math.round(n / 50) * 50 : n > 60 ? Math.round(n / 10) * 10 : Math.max(5, Math.round(n / 5) * 5))
  while (out.length < count - 1) {
    const k = skills.splice(Math.floor(rng.next() * skills.length), 1)[0]
    const best = BY_SKILL[k].filter((a) => a.level <= g.level(k)).at(-1)
    if (!best) continue
    const n = round((minutes * 60000) / Math.max(best.ms, 2400))
    out.push({ id: k, text: WORDS[k]!(n), stat: `did:${k}`, goal: n, icon: `skills/${k}` })
  }
  out.splice(Math.floor(rng.next() * count), 0, rng.pick(extra))
  return out.map((t) => ({ ...t, from: g.s.stats[t.stat] ?? 0 }))
}
export function dailyTasks(g: Game, day: string): DailyTask[] {
  const cb = g.combatLevel()
  return build(g, day, 12, [
    { id: 'kills', text: 'Defeat 25 monsters', stat: 'kills', goal: 25, icon: 'items/steel_scimitar' },
    { id: 'harvest', text: 'Harvest 3 crops', stat: 'harvests', goal: 3, icon: 'items/pumpkin' },
    ...(cb >= 12 ? [{ id: 'contract', text: 'Finish a slayer contract', stat: 'contracts', goal: 1, icon: 'items/slayers_ring' }] : []),
    ...(cb >= 25 ? [{ id: 'boss', text: 'Defeat 2 bosses', stat: 'bosskills', goal: 2, icon: 'items/crown_of_scrap' }] : []),
  ], 3)
}
export function weeklyTasks(g: Game, week: string): DailyTask[] {
  const cb = g.combatLevel()
  return build(g, week, 150, [
    { id: 'kills', text: 'Defeat 300 monsters', stat: 'kills', goal: 300, icon: 'items/steel_scimitar' },
    { id: 'harvest', text: 'Harvest 20 crops', stat: 'harvests', goal: 20, icon: 'items/pumpkin' },
    ...(cb >= 15 ? [{ id: 'contract', text: 'Finish 6 slayer contracts', stat: 'contracts', goal: 6, icon: 'items/slayers_ring' }] : []),
    ...(cb >= 25 ? [{ id: 'dungeon', text: 'Clear 5 dungeons', stat: 'dungeons', goal: 5, icon: 'dungeons/warrens' }] : []),
  ], 3)
}
void SKILL
