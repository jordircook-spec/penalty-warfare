/** Plays a new character's first hours the way a curious player might, and lists what they are given and when.
 *  npx tsx tools/pacing.ts [minutes] */
import { ACTIVITIES } from '../src/data/activities'
import { ACHIEVEMENT } from '../src/data/meta'
import { QUESTS } from '../src/data/quests'
import { SKILL } from '../src/data/skills'
import { Game } from '../src/engine/game'
import { newSave } from '../src/engine/state'
import type { SkillId } from '../src/engine/types'

const MIN = 60_000, total = Number(process.argv[2] ?? 60)
const g = new Game(newSave('Pace', 1e12))
let t = 0
const log: { t: number; what: string; big: boolean }[] = []
const say = (what: string, big = false) => log.push({ t, what, big })
g.on((e) => {
  if (e.type === 'level') { const u = ACTIVITIES.filter((a) => a.skill === e.skill && a.level === e.level); say(`${SKILL[e.skill].name} ${e.level}${u.length ? `, opens ${u.map((a) => a.name).join(', ')}` : ''}`, u.length > 0) }
  if (e.type === 'item' && e.rare) say(`rare: ${e.item}`, true)
  if (e.type === 'achievement') say(`achievement: ${ACHIEVEMENT[e.id].name}`, true)
  if (e.type === 'quest') say(`quest ${e.what}: ${e.id}`, e.what === 'done')
  if (e.type === 'pet') say(`pet: ${e.id}`, true)
  if (e.type === 'secret') say(`secret: ${e.id}`, true)
  if (e.type === 'defeat') say('defeated', true)
  if (e.type === 'region') say(`region: ${e.id}`, true)
})
g.startQuest('main_1')
// five minutes at a time, on the least trained skill that has something to do; a fight every third turn
const order: SkillId[] = ['woodcutting', 'mining', 'fishing', 'firemaking', 'cooking', 'smithing', 'foraging', 'thieving', 'fletching', 'cartography', 'crafting', 'hunter', 'herblore', 'runecrafting', 'construction', 'archaeology']
let turn = 0
while (t < total * MIN) {
  for (const q of QUESTS) if (!g.s.quests[q.id] && !g.s.questsDone[q.id]) g.startQuest(q.id)
  let ok = false
  if (turn % 3 === 2) ok = g.start({ kind: 'fight', id: 'meadow_rat', goal: 0 }).ok
  for (const s of [...order].sort((a, b) => g.s.xp[a] - g.s.xp[b])) { if (ok) break; for (const a of ACTIVITIES.filter((x) => x.skill === s && x.ms).sort((x, y) => y.level - x.level)) { if (g.start({ kind: 'skill', id: a.id, goal: 0 }).ok) { ok = true; break } } }
  for (let i = 0; i < 100 && g.s.task; i++) { g.advance(3000); t += 3000 }
  if (!g.s.task) t += 3000
  turn++
}
let gap = 0, last = 0
for (const e of log) { gap = Math.max(gap, e.t - last); last = e.t }
for (const e of log.filter((x) => x.big)) console.log(`${(e.t / MIN).toFixed(1).padStart(5)} min  ${e.what}`)
console.log(`${log.length} rewards in ${total} minutes, ${log.filter((e) => e.big).length} of them large. Longest wait: ${(gap / MIN).toFixed(1)} minutes. Total level ${g.total()}.`)
