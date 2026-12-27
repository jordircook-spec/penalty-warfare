import { existsSync } from 'node:fs'
import { ACTIVITIES } from '../src/data/activities'
import { ITEMS } from '../src/data/items'
import { SPELLS, PRAYERS } from '../src/data/magic'
import { ACHIEVEMENTS, PETS, ROOMS, TALENTS } from '../src/data/meta'
import { BOSSES, MONSTERS } from '../src/data/monsters'
import { QUESTS } from '../src/data/quests'
import { artKeys, validate } from '../src/data/registry'
import { SKILLS } from '../src/data/skills'
import { DUNGEONS, EXPEDITIONS, REGIONS, SHOPS } from '../src/data/world'

const bad = validate()
console.log(`skills ${SKILLS.length} · activities ${ACTIVITIES.length} · items ${Object.keys(ITEMS).length} · monsters ${MONSTERS.length - BOSSES.length} · bosses ${BOSSES.length} · quests ${QUESTS.length} · spells ${SPELLS.length} · prayers ${PRAYERS.length} · regions ${REGIONS.length} · dungeons ${DUNGEONS.length} · expeditions ${EXPEDITIONS.length} · shops ${SHOPS.length} · achievements ${ACHIEVEMENTS.length} · pets ${PETS.length} · rooms ${ROOMS.length} · talents ${TALENTS.length}`)
for (const b of bad) console.log('✗', b)
const missing = artKeys().filter((k) => !existsSync(`art/out/${k}.webp`) && !existsSync(`art/out/${k}.png`))
console.log(`pictures asked for: ${artKeys().length}, missing: ${missing.length}`)
if (process.argv.includes('--art')) console.log(missing.join(' '))
if (bad.length) process.exit(1)
