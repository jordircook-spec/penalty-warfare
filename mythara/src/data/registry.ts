/** Joins the databases together: works out where every item comes from and what it is for, and checks that nothing points at something missing. */
import { ACTIVITIES, ACTIVITY, CROPS, PLOTS } from './activities'
import { CAPES } from './capes'
import { LEGEND } from './legends'
import { ITEMS } from './items'
import { OPENABLES } from './loot'
import { PRAYERS, SPELLS } from './magic'
import { ACHIEVEMENTS, PETS, PET, ROOMS, TALENTS, TALENT, TRACK } from './meta'
import { MONSTER, MONSTERS } from './monsters'
import { QUEST, QUESTS } from './quests'
import { SKILL, SKILL_IDS } from './skills'
import { DUNGEON, DUNGEONS, EXPEDITIONS, NPC, REGION, REGIONS, SHOPS } from './world'
import type { Mods, Requirement, SkillId } from '../engine/types'

export interface Source { text: string; icon: string; go?: [page: string, id?: string]; odds?: number; rare?: boolean }
export const SOURCES: Record<string, Source[]> = {}
export const USES: Record<string, Source[]> = {}
const add = (m: Record<string, Source[]>, id: string, s: Source) => { const l = (m[id] ??= []); if (!l.some((x) => x.text === s.text)) l.push(s) }

for (const a of ACTIVITIES) {
  const go: [string, string] = ['skill', a.skill]
  for (const [i] of a.outputs ?? []) add(SOURCES, i, { text: `${SKILL[a.skill].name}: ${a.name}`, icon: a.icon, go })
  for (const d of a.drops ?? []) add(SOURCES, d.item, { text: `${SKILL[a.skill].name}: ${a.name}`, icon: a.icon, go, odds: d.odds, rare: d.rare })
  for (const [i] of a.inputs ?? []) add(USES, i, { text: `${SKILL[a.skill].name}: ${a.name}`, icon: a.icon, go })
}
for (const c of CROPS) {
  add(SOURCES, c.yield[0], { text: `Farming: ${c.name}`, icon: c.icon, go: ['skill', 'farming'] })
  for (const d of c.extra ?? []) add(SOURCES, d.item, { text: `Farming: ${c.name}`, icon: c.icon, go: ['skill', 'farming'], odds: d.odds, rare: d.rare })
  add(USES, c.seed, { text: `Plant: ${c.name}`, icon: c.icon, go: ['skill', 'farming'] })
}
for (const m of MONSTERS) for (const d of m.drops) add(SOURCES, d.item, { text: `${m.boss ? 'Boss' : 'Monster'}: ${m.name}`, icon: m.art, go: ['monster', m.id], odds: d.odds, rare: d.rare })
for (const d of DUNGEONS) {
  for (const x of d.chest) add(SOURCES, x.item, { text: `Dungeon chest: ${d.name}`, icon: `dungeons/${d.id}`, go: ['dungeons'], odds: x.odds, rare: x.rare })
  for (const [i] of d.first?.items ?? []) add(SOURCES, i, { text: `First clear: ${d.name}`, icon: `dungeons/${d.id}`, go: ['dungeons'] })
  if (d.key) add(USES, d.key, { text: `Opens ${d.name}`, icon: `dungeons/${d.id}`, go: ['dungeons'] })
}
for (const e of EXPEDITIONS) {
  for (const x of e.drops) add(SOURCES, x.item, { text: `Expedition: ${e.name}`, icon: `regions/${e.region}`, go: ['dungeons', 'expeditions'], odds: x.odds, rare: x.rare })
  for (const [i] of e.cost) add(USES, i, { text: `Expedition: ${e.name}`, icon: `regions/${e.region}`, go: ['dungeons', 'expeditions'] })
}
for (const s of SHOPS) {
  for (const x of s.stock) { add(SOURCES, x.item, { text: `Sold at ${s.name}`, icon: 'items/coins', go: ['shops', s.id] }); if (x.currency && x.currency !== 'gold') add(USES, x.currency, { text: `Spend at ${s.name}`, icon: ITEMS[x.currency]?.icon, go: ['shops', s.id] }) }
  for (const x of s.rotating?.pool ?? []) add(SOURCES, x.item, { text: `Sometimes at ${s.name}`, icon: 'items/coins', go: ['shops', s.id] })
}
for (const [id, o] of Object.entries(OPENABLES)) { const total = o.table.reduce((t, p) => t + p.w, 0); for (const p of o.table) add(SOURCES, p.item, { text: `Inside a ${ITEMS[id]?.name ?? id}`, icon: ITEMS[id]?.icon, go: ['item', id], odds: total / p.w / o.rolls, rare: p.rare }) }
for (const q of QUESTS) for (const [i] of q.reward.items ?? []) add(SOURCES, i, { text: `Quest: ${q.name}`, icon: `people/${q.giver}`, go: ['quests', q.id] })
for (const r of REGIONS) for (const x of r.secrets) for (const [i] of x.reward?.items ?? []) add(SOURCES, i, { text: `Hidden in ${r.name}`, icon: `regions/${r.id}`, go: ['region', r.id] })
for (const t of TRACK) for (const [i] of t.items ?? []) add(SOURCES, i, { text: `Season tier ${t.tier}`, icon: 'items/candle', go: ['season'] })
for (const k in LEGEND) add(SOURCES, LEGEND[k as SkillId], { text: `Reach level 200 in ${SKILL[k as SkillId].name}`, icon: `skills/${k}`, go: ['skill', k] })
for (const id of CAPES) { const k = id.slice(5); add(SOURCES, id, { text: k === 'eternity' ? 'Reach level 99 in every skill' : `Reach level 99 in ${SKILL[k as SkillId].name}`, icon: `skills/${k}`, go: k === 'eternity' ? ['skills'] : ['skill', k] }) }
for (const s of SPELLS) for (const [i] of s.runes) add(USES, i, { text: `Cast ${s.name}`, icon: s.icon, go: ['combat', 'spells'] })
for (const r of ROOMS) for (const t of r.tiers) for (const [i] of t.cost) add(USES, i, { text: `Build: ${r.name}`, icon: r.icon, go: ['character', 'house'] })
for (const k of ['travellers_cloak']) add(SOURCES, k, { text: 'You woke up wearing it', icon: ITEMS[k].icon })
add(SOURCES, 'meridian_shard', { text: 'It was in your hand when you woke', icon: ITEMS.meridian_shard.icon })
add(SOURCES, 'season_token', { text: 'The Season of Embers track', icon: 'items/candle', go: ['season'] })
add(SOURCES, 'slayer_mark', { text: 'Finishing slayer contracts', icon: 'skills/slayer', go: ['skill', 'slayer'] })
for (const s of ['compost', 'rich_compost']) add(USES, s, { text: 'Spread on a plot', icon: ITEMS[s].icon, go: ['skill', 'farming'] })

export const MOD_KEYS = new Set(`xp.all xp.combat xp.gathering xp.artisan speed.all speed.gathering speed.artisan double.all save.all mastery.all acc.melee acc.ranged acc.magic acc.all acc.slayer dmg.melee dmg.ranged dmg.magic dmg.all dmg.slayer dmg.boss def.all dr hp.pct crit lifesteal regen atkspeed evade thorns gold.all gold.monster gold.thieving rare food.heal farm.yield slayer.marks prayer.cost faith.max rune.save ammo.save potion.time house.discount expedition.speed hearth nest gems seeds maps immune.poison immune.chill ward.ember bank.slots offline.hours queue.slots food.slots loadouts autoeat pet.xp pet.chance pet.slots trophy.slots second.wind`.split(' '))
for (const k of SKILL_IDS) for (const p of ['xp', 'speed', 'double', 'save', 'success', 'mastery']) MOD_KEYS.add(`${p}.${k}`)

/** every broken reference in the databases, in words; an empty list means the data is sound */
export function validate(): string[] {
  const bad: string[] = []
  const item = (id: string, at: string) => { if (!ITEMS[id]) bad.push(`${at}: no item "${id}"`) }
  const mods = (m: Mods | undefined, at: string) => { for (const k in m) { if (!MOD_KEYS.has(k)) bad.push(`${at}: unknown bonus "${k}"`); if (!Number.isFinite(m[k])) bad.push(`${at}: ${k} is not a number`) } }
  const flags = new Set<string>()
  for (const r of REGIONS) for (const x of r.secrets) if (x.reward?.flag) flags.add(x.reward.flag)
  for (const q of QUESTS) { if (q.reward.flag) flags.add(q.reward.flag); for (const s of q.steps) if (s.do === 'choice') for (const o of s.options) if (o.flag) flags.add(o.flag) }
  for (const i of Object.values(ITEMS)) if (i.type === 'tome') flags.add(i.id)
  const req = (r: Requirement | undefined, at: string) => {
    if (!r) return
    r.any?.forEach((x) => req(x, at))
    for (const k in r.skills) if (!SKILL[k as SkillId]) bad.push(`${at}: no skill "${k}"`)
    if (r.quest && !QUEST[r.quest]) bad.push(`${at}: no quest "${r.quest}"`)
    if (r.region && !REGION[r.region]) bad.push(`${at}: no region "${r.region}"`)
    if (r.survey && !REGION[r.survey[0]]) bad.push(`${at}: no region "${r.survey[0]}"`)
    if (r.item) item(r.item, at)
    if (r.boss && !MONSTER[r.boss]) bad.push(`${at}: no boss "${r.boss}"`)
    if (r.dungeon && !DUNGEON[r.dungeon]) bad.push(`${at}: no dungeon "${r.dungeon}"`)
    if (r.mastery && !ACTIVITY[r.mastery[0]]) bad.push(`${at}: no activity "${r.mastery[0]}"`)
    if (r.flag && !flags.has(r.flag)) bad.push(`${at}: nothing sets the flag "${r.flag}"`)
  }
  const unique = (list: { id: string }[], what: string) => { const seen = new Set<string>(); for (const x of list) { if (seen.has(x.id)) bad.push(`${what}: duplicate id "${x.id}"`); seen.add(x.id) } }
  unique(ACTIVITIES, 'activities'); unique(MONSTERS, 'monsters'); unique(QUESTS, 'quests'); unique(ACHIEVEMENTS, 'achievements'); unique(PETS, 'pets'); unique(SPELLS, 'spells'); unique(TALENTS, 'talents'); unique(ROOMS, 'rooms'); unique(REGIONS, 'regions'); unique(SHOPS, 'shops')
  for (const i of Object.values(ITEMS)) {
    mods(i.equip?.mods, i.id); mods(i.buff?.mods, i.id)
    if (!SOURCES[i.id]?.length) bad.push(`${i.id}: no way to get it`)
    if (i.seed && !CROPS.some((c) => c.seed === i.id)) bad.push(`${i.id}: a seed that grows nothing`)
    if (i.opens && !OPENABLES[i.opens]) bad.push(`${i.id}: opens nothing`)
    if (!(i.value > 0) && !i.untradeable) bad.push(`${i.id}: no value`)
  }
  for (const a of ACTIVITIES) {
    for (const x of [...(a.inputs ?? []), ...(a.outputs ?? [])]) item(x[0], a.id)
    for (const d of a.drops ?? []) item(d.item, a.id)
    if (a.fail?.item) item(a.fail.item, a.id)
    if (a.region && !REGION[a.region]) bad.push(`${a.id}: no region "${a.region}"`)
    if (a.survey && !REGION[a.survey]) bad.push(`${a.id}: no region "${a.survey}"`)
    req(a.req, a.id)
  }
  for (const c of CROPS) { item(c.seed, c.id); item(c.yield[0], c.id); for (const d of c.extra ?? []) item(d.item, c.id); if (!PLOTS.some((p) => p.kind === c.kind)) bad.push(`${c.id}: no plot of that kind`) }
  for (const m of MONSTERS) { for (const d of m.drops) item(d.item, m.id); if (!REGION[m.region]) bad.push(`${m.id}: no region "${m.region}"`); req(m.req, m.id); for (const a of m.abilities ?? []) if (!a.every && !a.below) bad.push(`${m.id}: ability ${a.id} is never used`) }
  for (const r of REGIONS) { req(r.req, r.id); for (const s of r.shops) if (!SHOPS.some((x) => x.id === s)) bad.push(`${r.id}: no shop "${s}"`); for (const x of r.secrets) { mods(x.reward?.mods, x.id); for (const [i] of x.reward?.items ?? []) item(i, x.id) } }
  for (const s of SHOPS) { if (!NPC[s.keeper]) bad.push(`${s.id}: no keeper "${s.keeper}"`); for (const x of s.stock) { item(x.item, s.id); if (x.currency && x.currency !== 'gold') item(x.currency, s.id); req(x.req, `${s.id}/${x.item}`); if (!x.currency && ITEMS[x.item] && x.price < ITEMS[x.item].value * 0.5) bad.push(`${s.id}: ${x.item} sells back for more than it costs`) } for (const x of s.rotating?.pool ?? []) { item(x.item, s.id); if (ITEMS[x.item] && x.price < ITEMS[x.item].value * 0.5) bad.push(`${s.id}: ${x.item} sells back for more than it costs`) } }
  for (const d of DUNGEONS) { for (const w of d.waves) if (!MONSTER[w]) bad.push(`${d.id}: no monster "${w}"`); for (const x of d.chest) item(x.item, d.id); for (const [i] of d.first?.items ?? []) item(i, d.id); if (d.key) item(d.key, d.id); req(d.req, d.id) }
  for (const e of EXPEDITIONS) { for (const [i] of e.cost) item(i, e.id); for (const x of e.drops) item(x.item, e.id); req(e.req, e.id) }
  for (const [id, o] of Object.entries(OPENABLES)) for (const p of o.table) item(p.item, id)
  for (const q of QUESTS) {
    req(q.req, q.id); mods(q.reward.mods, q.id)
    if (!NPC[q.giver]) bad.push(`${q.id}: no giver "${q.giver}"`)
    if (q.reward.mods && !q.reward.modText) bad.push(`${q.id}: a bonus with no description`)
    if (q.reward.pet && !PET[q.reward.pet]) bad.push(`${q.id}: no pet "${q.reward.pet}"`)
    for (const [i] of q.reward.items ?? []) item(i, q.id)
    for (const s of q.steps) {
      if ('npc' in s && s.npc && !NPC[s.npc]) bad.push(`${q.id}: no person "${s.npc}"`)
      if (s.do === 'bring') item(s.item, q.id)
      if (s.do === 'act' && s.activity && !ACTIVITY[s.activity]) bad.push(`${q.id}: no activity "${s.activity}"`)
      if (s.do === 'kill' && s.monster && !MONSTER[s.monster]) bad.push(`${q.id}: no monster "${s.monster}"`)
      if (s.do === 'kill' && s.family && !MONSTERS.some((m) => m.family === s.family)) bad.push(`${q.id}: no family "${s.family}"`)
      if (s.do === 'dungeon' && !DUNGEON[s.dungeon]) bad.push(`${q.id}: no dungeon "${s.dungeon}"`)
      if (s.do === 'survey' && !REGION[s.region]) bad.push(`${q.id}: no region "${s.region}"`)
      if (s.do === 'puzzle' && s.answer.some((x) => !s.options[x])) bad.push(`${q.id}: a puzzle answer that is not an option`)
    }
  }
  for (const s of SPELLS) { for (const [i] of s.runes) item(i, s.id); mods(s.mods, s.id); req(s.req, s.id) }
  for (const p of PRAYERS) mods(p.mods, p.id)
  for (const p of PETS) { mods(p.mods, p.id); if (p.from.monster && !MONSTER[p.from.monster]) bad.push(`${p.id}: no monster "${p.from.monster}"`); if (p.from.quest && !QUEST[p.from.quest]) bad.push(`${p.id}: no quest "${p.from.quest}"`) }
  for (const r of ROOMS) for (const t of r.tiers) { mods(t.mods, r.id); for (const [i] of t.cost) item(i, r.id) }
  for (const t of TALENTS) { mods(t.mods, t.id); if (t.needs && !TALENT[t.needs]) bad.push(`${t.id}: no talent "${t.needs}"`) }
  for (const s of Object.values(SKILL)) { mods(s.cape.mods, s.id); mods(s.mastery?.per, s.id); s.mastery?.steps.forEach((x) => mods(x.mods, s.id)); s.pool?.forEach((x) => mods(x.mods, s.id)) }
  return bad
}

/** every picture the game asks for, so the art build can prove none is missing */
export function artKeys(): string[] {
  const k = new Set<string>()
  for (const i of Object.values(ITEMS)) k.add(i.icon)
  for (const a of ACTIVITIES) k.add(a.icon)
  for (const c of CROPS) k.add(c.icon)
  for (const m of MONSTERS) k.add(m.art)
  for (const r of REGIONS) k.add(`regions/${r.id}`)
  for (const d of DUNGEONS) k.add(`dungeons/${d.id}`)
  for (const n of Object.values(NPC)) k.add(n.art)
  for (const s of SPELLS) k.add(s.icon)
  for (const p of PRAYERS) k.add(p.icon)
  for (const p of PETS) k.add(p.icon)
  for (const r of ROOMS) k.add(r.icon)
  for (const t of TALENTS) k.add(t.icon)
  for (const a of ACHIEVEMENTS) k.add(a.icon)
  for (const t of TRACK) k.add(t.icon)
  for (const s of SKILL_IDS) k.add(`skills/${s}`)
  return [...k].sort()
}
