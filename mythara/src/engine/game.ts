/** The game. One object owns the save, and one method, advance(ms), moves time forward: live play and time away run the same code. */
import { ACTIVITY, CROP, PLOTS } from '../data/activities'
import { ITEMS, RELICS, UNIQUE_IDS } from '../data/items'
import '../data/capes'
import { BEYOND, LEGEND } from '../data/legends'
import { ROOM, TALENT, TALENTS, PET, PETS, PET_MAX, petScale, ACHIEVEMENTS, ACHIEVEMENT, TRACK, SEASON, COSMETICS, DUNGEONS_META } from '../data/meta'
import { PRAYER, SPELL } from '../data/magic'
import { ARTISAN, COMBAT_IDS, GATHERING, SKILL, SKILL_IDS } from '../data/skills'
import { HIDES, METALS, ROBES } from '../data/tiers'
import { REGION, REGIONS, SHOP, UPGRADE, EXPEDITION, EXPEDITION_SLOTS, surveyNeed, DUNGEON } from '../data/world'
import { OPENABLES } from '../data/loot'
import { MONSTER, MONSTERS, BOSSES } from '../data/monsters'
import { QUEST, QUESTS } from '../data/quests'
import { SKY, SKY_STARS, STAR_EVERY, STAR_FLIGHT, skyAt } from '../data/sky'
import { LETTERS, LETTER_AT, LETTER_STARS } from '../data/letters'
import { Rng, hash } from './rng'
import type { Activity, Drop, Mods, Objective, Quest, Requirement, SkillId, Slot, Style } from './types'
import { newSave, type Save, type Task, type DailyTask } from './state'
import { levelFor, masteryFor, masteryLevelFor, MAX_LEVEL, TOP_LEVEL } from './xp'
import * as combat from './combat'
import { dailyTasks, weeklyTasks } from './dailies'
import { plan } from './plan'

export type GameEvent =
  | { type: 'level'; skill: SkillId; level: number }
  | { type: 'mastery'; activity: string; level: number }
  | { type: 'item'; item: string; n: number; rare?: boolean; first?: boolean }
  | { type: 'toast'; tone: 'good' | 'bad' | 'plain' | 'gold'; text: string; icon?: string }
  | { type: 'achievement'; id: string }
  | { type: 'quest'; id: string; what: 'step' | 'ready' | 'done' }
  | { type: 'pet'; id: string }
  | { type: 'secret'; region: string; id: string }
  | { type: 'region'; id: string }
  | { type: 'boss'; id: string; ms: number; best: boolean }
  | { type: 'opened'; what: string; gold: number; items: { item: string; n: number; rare?: boolean }[] }
  | { type: 'hit'; on: 'foe' | 'me'; n: number; kind: 'hit' | 'crit' | 'miss' | 'heal' | 'dot' | 'block' | 'special' | 'ability' }
  | { type: 'done'; activity: string; ok: boolean; items: { item: string; n: number }[]; xp: number }
  | { type: 'defeat'; by: string }
  | { type: 'stop'; reason: string }
  | { type: 'star' }
  | { type: 'constellation'; id: string }
  | { type: 'letter'; id: string }
  | { type: 'foe'; id: string }

/** what happened while you were away */
export interface Tally {
  ms: number; credited: number; items: Record<string, number>; used: Record<string, number>; xp: Partial<Record<SkillId, number>>; from: Partial<Record<SkillId, number>>
  gold: number; kills: Record<string, number>; rare: string[]; achievements: string[]; pets: string[]; mastery: number; actions: number; fails: number; deaths: number; stop?: string; ready: string[]; secrets: string[]; stars?: number; doing?: string
}
export type Ok = { ok: true } | { ok: false; why: string }
const yes: Ok = { ok: true }
const no = (why: string): Ok => ({ ok: false, why })

export const HOUR = 3_600_000
export const BASE_OFFLINE_HOURS = 12
export const SLOTS: Slot[] = ['weapon', 'shield', 'head', 'body', 'legs', 'gloves', 'boots', 'cape', 'amulet', 'ring', 'ammo']
export const SELL = 0.5
const SETS: Record<string, { name: string; parts: string[]; mods: Mods; text: string }> = {}
for (const m of METALS) SETS[m.id] = { name: m.name, parts: ['helm', 'platebody', 'platelegs', 'gauntlets', 'boots'].map((k) => `${m.id}_${k}`), mods: m.set, text: m.setText }
for (const h of HIDES) SETS[h.id] = { name: h.name, parts: ['cowl', 'body', 'chaps', 'vambraces', 'boots'].map((k) => `${h.id}_${k}`), mods: h.set, text: h.setText }
for (const r of ROBES) SETS[r.id] = { name: r.name, parts: ['hood', 'robe', 'skirt'].map((k) => `${r.id}_${k}`), mods: r.set, text: r.setText }
export { SETS }

export class Game {
  s: Save
  rng: Rng
  /** goes up with every change; the interface redraws when it does */
  version = 0
  tally: Tally | null = null
  private bag: Mods | null = null
  private listeners = new Set<(e: GameEvent) => void>()
  private checkIn = 0
  /** real date, injectable for tests */
  today: () => Date = () => new Date()

  constructor(save?: Save) {
    this.s = save ?? newSave('Adventurer', Date.now())
    this.rng = new Rng(this.s.rng)
    this.s.hp = Math.min(this.s.hp, this.maxHp())
    if (!save) this.s.hp = this.maxHp()
    this.refreshDay()
    this.checkUnlocks()
  }

  // ------------------------------------------------------------ plumbing
  on(fn: (e: GameEvent) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  emit(e: GameEvent) { if (!this.tally) for (const f of this.listeners) f(e) }
  touch() { this.version++ }
  /** call after anything that could change a bonus */
  dirty() { this.bag = null; this.version++ }
  stat(k: string, n = 1) { this.s.stats[k] = (this.s.stats[k] ?? 0) + n }
  toast(text: string, tone: 'good' | 'bad' | 'plain' | 'gold' = 'plain', icon?: string) { this.emit({ type: 'toast', tone, text, icon }) }

  // ------------------------------------------------------------ levels
  level(k: SkillId, cap = MAX_LEVEL) { return levelFor(this.s.xp[k] ?? 0, cap) }
  /** the level as the player sees it, up to 200; formulas use level(), and the levels past 99 count through BEYOND */
  shown(k: SkillId) { return this.level(k, TOP_LEVEL) }
  total() { let t = 0; for (const k of SKILL_IDS) t += this.shown(k); return t }
  totalXp() { let t = 0; for (const k of SKILL_IDS) t += this.s.xp[k]; return t }
  combatLevel() {
    const l = (k: SkillId) => this.level(k)
    return Math.floor((l('defence') + l('hitpoints') + l('prayer') / 2) / 4 + Math.max(0.325 * (l('attack') + l('strength')), 0.4875 * l('ranged'), 0.4875 * l('magic')))
  }
  masteryLevel(activity: string) { return masteryLevelFor(this.s.mastery[activity] ?? 0) }
  /** the pool is full at 60,000 experience for each activity in the skill */
  poolMax(skill: SkillId) { return Math.max(1, (SKILL_COUNT[skill] ?? 1)) * 60000 }
  poolPct(skill: SkillId) { return Math.min(100, ((this.s.pool[skill] ?? 0) / this.poolMax(skill)) * 100) }

  addXp(skill: SkillId, base: number, bonusKeys: string[] = []) {
    if (base <= 0) return 0
    const m = this.mods()
    const group = COMBAT_IDS.includes(skill) || skill === 'slayer' ? 'xp.combat' : GATHERING.includes(skill) ? 'xp.gathering' : 'xp.artisan'
    let pct = (m['xp.all'] ?? 0) + (m[group] ?? 0) + (m[`xp.${skill}`] ?? 0) + this.hearthPct()
    for (const k of bonusKeys) pct += m[k] ?? 0
    const n = base * (1 + pct / 100)
    const before = this.shown(skill)
    this.s.xp[skill] += n
    if (this.tally) { this.tally.xp[skill] = (this.tally.xp[skill] ?? 0) + n; this.tally.from[skill] ??= before }
    const after = this.shown(skill)
    if (after > before) {
      for (let l = before + 1; l <= after; l++) { this.emit({ type: 'level', skill, level: l }); this.seasonXp(4 + Math.floor(l / 5)) }
      if (after >= 99 && before < 99) { this.give(`cape_${skill}`, 1); if (SKILL_IDS.every((k) => this.level(k) >= 99)) this.give('cape_eternity', 1) }
      if (after >= TOP_LEVEL) this.give(LEGEND[skill], 1)
      this.dirty()
      this.checkUnlocks()
      if (skill === 'hitpoints') this.s.hp = Math.min(this.maxHp(), this.s.hp + 10 * (after - before))
    }
    return n
  }
  addMastery(a: Activity, base: number) {
    if (!SKILL[a.skill].mastery) return
    const m = this.mods()
    const n = base * (1 + ((m['mastery.all'] ?? 0) + (m[`mastery.${a.skill}`] ?? 0)) / 100)
    const before = this.masteryLevel(a.id)
    this.s.mastery[a.id] = (this.s.mastery[a.id] ?? 0) + n
    const after = this.masteryLevel(a.id)
    const p0 = this.poolPct(a.skill)
    this.s.pool[a.skill] = Math.min(this.poolMax(a.skill), (this.s.pool[a.skill] ?? 0) + n * (after >= 99 ? 0.5 : 0.25))
    const p1 = this.poolPct(a.skill)
    if (SKILL[a.skill].pool?.some((p) => p0 < p.pct && p1 >= p.pct)) { this.dirty(); this.toast(`${SKILL[a.skill].name} mastery pool reached ${SKILL[a.skill].pool!.filter((p) => p1 >= p.pct).at(-1)!.pct}%`, 'gold', `skills/${a.skill}`) }
    if (after > before) {
      this.stat('masteryTotal', after - before)
      if (after >= 99 && before < 99) this.stat('mastery99')
      if (this.tally) this.tally.mastery += after - before
      this.emit({ type: 'mastery', activity: a.id, level: after })
    }
  }
  /** pay from the pool to raise one activity by a level */
  poolCost(id: string) { const lv = this.masteryLevel(id); return lv >= 99 ? 0 : Math.ceil(masteryFor(lv + 1) - (this.s.mastery[id] ?? 0)) }
  spendPool(id: string): Ok {
    const a = ACTIVITY[id]
    const cost = this.poolCost(id)
    if (!cost) return no('Already at mastery 99')
    if ((this.s.pool[a.skill] ?? 0) < cost) return no('Not enough in the pool')
    this.s.pool[a.skill]! -= cost
    const before = this.masteryLevel(id)
    this.s.mastery[id] = (this.s.mastery[id] ?? 0) + cost
    const after = this.masteryLevel(id)
    this.stat('masteryTotal', after - before)
    if (after >= 99) this.stat('mastery99')
    this.emit({ type: 'mastery', activity: id, level: after })
    this.dirty()
    return yes
  }

  // ------------------------------------------------------------ bonuses
  /** every permanent and timed bonus, summed */
  mods(): Mods {
    if (this.bag) return this.bag
    const m: Mods = {}
    const add = (x: Mods | undefined, k = 1) => { if (x) for (const key in x) m[key] = (m[key] ?? 0) + x[key] * k }
    const s = this.s
    for (const slot of SLOTS) { const id = s.equip[slot]; if (id) add(ITEMS[id]?.equip?.mods) }
    for (const set of this.activeSets()) add(SETS[set].mods)
    for (const [id, lv] of Object.entries(s.rooms)) for (let i = 0; i < 1; i++) add(ROOM[id]?.tiers[lv - 1]?.mods)
    for (const [id, n] of Object.entries(s.talents)) add(TALENT[id]?.mods, n)
    for (const [id, n] of Object.entries(s.upgrades)) add(UPGRADE[id]?.mods, n)
    for (const id of s.petOut) if (id in s.pets) add(PET[id]?.mods, petScale(this.petLevel(id)))
    for (const k of SKILL_IDS) { const pct = this.poolPct(k); if (pct >= 10) for (const p of SKILL[k].pool ?? []) if (pct >= p.pct) add(p.mods) }
    for (const k of SKILL_IDS) { const n = this.shown(k) - MAX_LEVEL; if (n > 0) add(BEYOND[k], n) }
    for (const r of REGIONS) for (const x of r.secrets) if (s.secrets[x.id]) add(x.reward?.mods)
    for (const id in s.questsDone) add(QUEST[id]?.reward.mods)
    for (const b of s.buffs) add(ITEMS[b.id]?.buff?.mods)
    if (s.fight) {
      for (const p of s.prayers) add(PRAYER[p]?.mods)
      if (s.ward && s.fight.ward > 0) add(SPELL[s.ward]?.mods)
    }
    add({ rare: s.trophies.length * 0.5 })
    for (let i = skyAt(s.sky.lit).done; i-- > 0;) add(SKY[i].mods)
    return (this.bag = m)
  }
  mod(...keys: string[]) { const m = this.mods(); let t = 0; for (const k of keys) t += m[k] ?? 0; return t }
  activeSets() { return Object.keys(SETS).filter((k) => SETS[k].parts.every((p) => Object.values(this.s.equip).includes(p))) }
  hearthPct() { return this.s.hearth.left > 0 ? this.s.hearth.pct + this.mod('hearth') : 0 }
  /** bonuses that only apply to one activity: mastery, and the best tool you own */
  masteryMods(a: Activity): Mods {
    const def = SKILL[a.skill].mastery
    const m: Mods = {}
    if (!def) return m
    const lv = this.masteryLevel(a.id)
    for (const k in def.per) m[k] = def.per[k] * lv
    for (const st of def.steps) if (lv >= st.level) for (const k in st.mods) m[k] = (m[k] ?? 0) + st.mods[k]
    return m
  }
  tool(skill: SkillId) {
    let best: string | undefined
    const lv = this.level(skill)
    for (const id of TOOLS[skill] ?? []) if (this.has(id) && lv >= ITEMS[id].tool!.level && (!best || ITEMS[id].tool!.speed > ITEMS[best].tool!.speed)) best = id
    return best
  }
  /** numbers behind an activity, as shown on its card */
  rate(a: Activity) {
    const mm = this.masteryMods(a)
    const g = (k: string) => this.mod(k) + (mm[k] ?? 0)
    const group = GATHERING.includes(a.skill) ? 'speed.gathering' : 'speed.artisan'
    const tool = this.tool(a.skill)
    const speed = g('speed.all') + g(group) + g(`speed.${a.skill}`) + (tool ? ITEMS[tool].tool!.speed : 0)
    const ms = Math.max(500, a.ms / (1 + speed / 100))
    const over = Math.max(0, this.level(a.skill) - a.level)
    const success = a.success ? Math.min(a.skill === 'thieving' ? 97 : 100, a.success[0] + a.success[1] * over + g(`success.${a.skill}`)) : 100
    const double = Math.min(80, g('double.all') + g(`double.${a.skill}`))
    const save = a.inputs ? Math.min(60, g('save.all') + g(`save.${a.skill}`)) : 0
    const xpPct = g('xp.all') + g(GATHERING.includes(a.skill) ? 'xp.gathering' : COMBAT_IDS.includes(a.skill) ? 'xp.combat' : 'xp.artisan') + g(`xp.${a.skill}`) + this.hearthPct()
    const xp = a.xp * (1 + xpPct / 100)
    return { ms, speed, success, double, save, xp, tool, xpHour: (xp * (success / 100) * HOUR) / (ms + (1 - success / 100) * (a.fail?.stunMs ?? 0)), rare: g('rare') }
  }

  maxHp() { return Math.round(this.level('hitpoints') * 10 * (1 + this.mod('hp.pct') / 100)) }
  maxFaith() { return Math.round(20 + this.level('prayer') * 2 + this.mod('faith.max')) }
  bankSlots() { return 50 + this.mod('bank.slots') }
  bankUsed() { return this.s.order.length }
  queueSlots() { return 2 + this.mod('queue.slots') }
  offlineHours() { return BASE_OFFLINE_HOURS + this.mod('offline.hours') }
  foodSlots() { return 2 + this.mod('food.slots') }
  petSlots() { return 1 + this.mod('pet.slots') }
  petLevel(id: string) { return Math.min(PET_MAX, 1 + Math.floor(Math.sqrt((this.s.pets[id] ?? 0) / 60))) }

  // ------------------------------------------------------------ requirements
  meets(r?: Requirement): boolean {
    if (!r) return true
    if (r.any && !r.any.some((x) => this.meets(x))) return false
    if (r.skills) for (const k in r.skills) if (this.level(k as SkillId) < r.skills[k as SkillId]!) return false
    if (r.combat && this.combatLevel() < r.combat) return false
    if (r.total && this.total() < r.total) return false
    if (r.quest && !(r.quest in this.s.questsDone)) return false
    if (r.region && !this.s.regions[r.region]) return false
    if (r.survey && this.surveyPct(r.survey[0]) < r.survey[1]) return false
    if (r.item && !this.s.log[r.item]) return false
    if (r.boss && !this.s.kills[r.boss]) return false
    if (r.dungeon && !this.s.stats[`dungeon:${r.dungeon}`]) return false
    if (r.mastery && this.masteryLevel(r.mastery[0]) < r.mastery[1]) return false
    if (r.flag && !this.s.flags[r.flag]) return false
    return true
  }
  /** what is still missing, in words */
  lacks(r?: Requirement): string[] {
    if (!r || this.meets(r)) return []
    const out: string[] = []
    if (r.any && !r.any.some((x) => this.meets(x))) out.push(r.any.filter((x) => !(x.combat && x.combat > 200)).map((x) => describe(x)).join(' or '))
    const rest = { ...r, any: undefined }
    for (const [k, v] of Object.entries(rest)) {
      if (!v) continue
      if (k === 'skills') { for (const sk in r.skills) if (this.level(sk as SkillId) < r.skills![sk as SkillId]!) out.push(`${SKILL[sk as SkillId].name} ${r.skills![sk as SkillId]}`) }
      else if (!this.meets({ [k]: v } as Requirement)) out.push(describe({ [k]: v } as Requirement))
    }
    return out
  }
  checkUnlocks() {
    for (const r of REGIONS) if (!this.s.regions[r.id] && this.meets(r.req)) { this.s.regions[r.id] = 1; this.emit({ type: 'region', id: r.id }); this.dirty() }
  }

  // ------------------------------------------------------------ bank
  has(id: string, n = 1) { return (this.s.bank[id] ?? 0) >= n }
  count(id: string) { return this.s.bank[id] ?? 0 }
  /** puts items in the bank. With no room for a new stack they are sold on the spot, so nothing blocks and nothing vanishes. */
  give(id: string, n: number, rare = false): boolean {
    if (n <= 0) return true
    const def = ITEMS[id]
    if (!def) return false
    const s = this.s
    const first = !s.log[id]
    s.log[id] = (s.log[id] ?? 0) + n
    if (this.tally) { this.tally.items[id] = (this.tally.items[id] ?? 0) + n; if (rare) this.tally.rare.push(id) }
    if (first && UNIQUE_IDS.includes(id)) this.stat('uniques')
    if (first && def.type === 'relic') this.stat('relics')
    // arrows you are already carrying go straight into the quiver
    if (s.equip.ammo === id && s.ammo > 0) { s.ammo += n; this.emit({ type: 'item', item: id, n, rare, first }); return true }
    if (!(id in s.bank)) {
      if (s.order.length >= this.bankSlots() && !def.untradeable && def.type !== 'relic' && !rare) {
        const g = Math.ceil(def.value * SELL) * n
        this.gold(g)
        this.stat('overflow')
        if ((s.stats.overflow ?? 0) % 25 === 1) this.toast(`Your bank is full. ${def.name} was sold instead.`, 'bad', def.icon)
        return false
      }
      s.order.push(id)
    }
    s.bank[id] = (s.bank[id] ?? 0) + n
    this.emit({ type: 'item', item: id, n, rare, first })
    this.version++
    return true
  }
  /** something found or made: into the bank, or straight to the shop if you have said so */
  gain(id: string, n: number, rare = false) {
    if (!this.s.junk[id] || rare || !this.s.log[id]) return this.give(id, n, rare)
    this.s.log[id] += n
    this.gold(this.sellPrice(id) * n)
    this.stat('junked', n)
    return true
  }
  /** sell on sight, on or off */
  toggleJunk(id: string): Ok {
    if (this.s.junk[id]) { delete this.s.junk[id]; this.touch(); return yes }
    if (ITEMS[id].untradeable || ITEMS[id].type === 'relic') return no('Nobody would buy that')
    if (this.s.locked[id]) return no('Unlock it first')
    this.s.junk[id] = 1
    if (this.count(id) > 0) return this.sell(id, this.count(id))
    this.touch()
    return yes
  }
  take(id: string, n: number): boolean {
    const have = this.s.bank[id] ?? 0
    if (have < n) return false
    if (this.tally) this.tally.used[id] = (this.tally.used[id] ?? 0) + n
    if (have === n) { delete this.s.bank[id]; this.s.order = this.s.order.filter((x) => x !== id); for (const t of this.s.tabs) t.items = t.items.filter((x) => x !== id || true) }
    else this.s.bank[id] = have - n
    this.version++
    return true
  }
  gold(n: number) {
    this.s.gold = Math.max(0, this.s.gold + n)
    if (n > 0) this.stat('goldEarned', n)
    if (this.tally) this.tally.gold += n
    this.version++
  }
  earn(n: number, ...keys: string[]) { const g = Math.round(n * (1 + this.mod('gold.all', ...keys) / 100)); this.gold(g); return g }
  sellPrice(id: string) { return Math.max(1, Math.floor(ITEMS[id].value * SELL)) }
  sell(id: string, n: number): Ok {
    const d = ITEMS[id]
    if (d.untradeable) return no('Nobody can buy that')
    if (this.s.locked[id]) return no('It is locked. Unlock it first')
    n = Math.min(n, this.count(id))
    if (n <= 0) return no('You have none in the bank')
    this.take(id, n)
    const g = this.sellPrice(id) * n
    this.gold(g)
    this.stat('sold', n)
    this.s.trades = [{ item: id, n: -n, gold: g, at: Date.now() }, ...this.s.trades].slice(0, 40)
    return yes
  }
  /** breaks equipment back into about half of what it was made of */
  dismantleYield(id: string) {
    const a = Object.values(ACTIVITY).find((x) => x.outputs?.[0]?.[0] === id && x.inputs && (ITEMS[id].type === 'weapon' || ITEMS[id].type === 'armour' || ITEMS[id].type === 'tool'))
    if (!a) return null
    const out = a.inputs!.map(([i, n]) => [i, Math.floor(n * 0.5)] as [string, number]).filter(([i, n]) => n > 0 && !i.endsWith('_rune'))
    return out.length ? out : null
  }
  dismantle(id: string, n: number): Ok {
    const y = this.dismantleYield(id)
    if (!y) return no('It cannot be taken apart')
    if (this.s.locked[id]) return no('It is locked. Unlock it first')
    n = Math.min(n, this.count(id))
    if (n <= 0) return no('You have none in the bank')
    this.take(id, n)
    for (const [i, k] of y) this.give(i, k * n)
    this.stat('dismantled', n)
    return yes
  }
  lock(id: string) { if (this.s.locked[id]) delete this.s.locked[id]; else this.s.locked[id] = 1; this.touch() }
  sortBank(by: 'type' | 'value' | 'name' | 'rarity') {
    const rar = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine']
    const all = Object.keys(ITEMS)
    const f: Record<string, (a: string, b: string) => number> = {
      type: (a, b) => TYPE_ORDER.indexOf(ITEMS[a].type) - TYPE_ORDER.indexOf(ITEMS[b].type) || all.indexOf(a) - all.indexOf(b),
      value: (a, b) => ITEMS[b].value * this.count(b) - ITEMS[a].value * this.count(a),
      name: (a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name),
      rarity: (a, b) => rar.indexOf(ITEMS[b].rarity) - rar.indexOf(ITEMS[a].rarity) || ITEMS[b].value - ITEMS[a].value,
    }
    this.s.order.sort(f[by])
    this.touch()
  }

  // ------------------------------------------------------------ equipment, food, potions
  canEquip(id: string): Ok {
    const e = ITEMS[id]?.equip
    if (!e) return no('You cannot wear that')
    for (const k in e.req) if (this.shown(k as SkillId) < e.req[k as SkillId]!) return no(`Needs ${SKILL[k as SkillId].name} ${e.req[k as SkillId]}`)
    return yes
  }
  equip(id: string): Ok {
    const c = this.canEquip(id)
    if (!c.ok) return c
    if (!this.has(id)) return no('It is not in your bank')
    const e = ITEMS[id].equip!
    const s = this.s
    if (e.slot === 'ammo') {
      const n = this.count(id)
      if (s.equip.ammo === id) { this.take(id, n); s.ammo += n } else { this.unequip('ammo'); this.take(id, n); s.equip.ammo = id; s.ammo = n }
    } else {
      if (s.equip[e.slot] === id) return no('You are already wearing it')
      this.take(id, 1)
      this.unequip(e.slot)
      if (e.slot === 'weapon' && e.twoHand) this.unequip('shield')
      if (e.slot === 'shield' && s.equip.weapon && ITEMS[s.equip.weapon].equip!.twoHand) this.unequip('weapon')
      s.equip[e.slot] = id
    }
    this.dirty()
    s.hp = Math.min(s.hp, this.maxHp())
    this.note('wear', id, 1)
    return yes
  }
  unequip(slot: Slot) {
    const id = this.s.equip[slot]
    if (!id) return
    const n = slot === 'ammo' ? this.s.ammo : 1
    delete this.s.equip[slot]
    if (slot === 'ammo') this.s.ammo = 0
    if (n > 0) this.putBack(id, n)
    this.dirty()
    this.s.hp = Math.min(this.s.hp, this.maxHp())
  }
  /** returns something you already owned: never counts as new, never refused for space */
  putBack(id: string, n: number) { if (!(id in this.s.bank)) this.s.order.push(id); this.s.bank[id] = (this.s.bank[id] ?? 0) + n; this.version++ }
  saveLoadout(i: number, name: string) { this.s.loadouts[i] = { name, equip: { ...this.s.equip }, stance: this.stance(), spell: this.s.spell }; this.touch() }
  wearLoadout(i: number): Ok {
    const l = this.s.loadouts[i]
    if (!l) return no('That set is empty')
    const missing: string[] = []
    for (const slot of SLOTS) {
      const want = l.equip[slot]
      if (want === this.s.equip[slot]) continue
      if (!want) { this.unequip(slot); continue }
      const r = this.equip(want)
      if (!r.ok) missing.push(ITEMS[want].name)
    }
    if (l.spell) this.s.spell = l.spell
    return missing.length ? no(`Could not wear: ${missing.join(', ')}`) : yes
  }
  /** wears the strongest things in the bank for a style */
  /** false when no weapon of that kind is owned, in which case nothing changes */
  equipBest(style: Style): boolean {
    const owns = (i?: string) => !!i && ITEMS[i].equip?.style === style
    if (!owns(this.s.equip.weapon) && !Object.keys(this.s.bank).some((i) => owns(i) && this.canEquip(i).ok)) return false
    const score = (id: string) => {
      const e = ITEMS[id].equip!
      const d = (e.def ?? [0, 0, 0]).reduce((a, b) => a + b, 0)
      const st = e.slot === 'weapon' ? e.style === style : !e.for || e.for === style
      const bonus = Object.entries(e.mods ?? {}).reduce((t, [k, v]) => t + (k.startsWith('dmg.') && !k.endsWith('all') && !k.endsWith(style) ? 0 : Math.abs(v)), 0)
      return (st ? (e.str ?? 0) * (e.slot === 'weapon' ? 3 * (2400 / (e.speed ?? 2400)) : 2) + (e.acc ?? 0) : -50) + d * 0.5 + bonus * 4 + (ITEMS[id].tier ?? 0) * 0.2
    }
    for (const slot of SLOTS) {
      if (slot === 'shield' && this.s.equip.weapon && ITEMS[this.s.equip.weapon].equip!.twoHand) continue
      const all = Object.keys(this.s.bank).filter((i) => ITEMS[i].equip?.slot === slot && this.canEquip(i).ok && (slot !== 'weapon' || ITEMS[i].equip!.style === style))
      const cur = this.s.equip[slot]
      const pick = all.sort((a, b) => score(b) - score(a))[0]
      if (pick && (!cur || score(pick) > score(cur))) this.equip(pick)
    }
    return true
  }
  weapon() { return this.s.equip.weapon ? ITEMS[this.s.equip.weapon].equip! : undefined }
  style(): Style { return this.weapon()?.style ?? 'melee' }
  stance() { return this.s.stance[this.style()] }

  setFood(slot: number, id: string | null): Ok {
    const cur = this.s.food[slot]
    if (cur) this.putBack(cur.id, cur.n)
    this.s.food[slot] = null
    if (id) {
      if (!ITEMS[id]?.heal) return no('That is not food')
      const n = this.count(id)
      if (!n) return no('You have none')
      this.take(id, n)
      this.s.food[slot] = { id, n }
    }
    this.touch()
    return yes
  }
  healOf(id: string) { return Math.round((ITEMS[id].heal ?? 0) * (1 + this.mod('food.heal') / 100)) }
  /** eats one piece from a satchel slot */
  eat(slot = this.s.foodAt, share = 1): boolean {
    let f = this.s.food[slot]
    if (!f || f.n <= 0) { slot = this.s.food.findIndex((x) => x && x.n > 0); f = this.s.food[slot] }
    if (!f) return false
    if (this.s.hp >= this.maxHp()) return false
    this.s.foodAt = slot
    const heal = Math.round(this.healOf(f.id) * share)
    this.s.hp = Math.min(this.maxHp(), this.s.hp + heal)
    this.emit({ type: 'hit', on: 'me', n: heal, kind: 'heal' })
    if (this.tally) this.tally.used[f.id] = (this.tally.used[f.id] ?? 0) + 1
    if (--f.n <= 0) this.s.food[slot] = null
    if (this.s.fight) this.s.fight.noEat = false
    this.stat('eaten')
    this.touch()
    return true
  }
  /** one meal and up to two potions can be active */
  use(id: string): Ok {
    const d = ITEMS[id]
    if (!this.has(id)) return no('You have none')
    if (d.opens) return this.open(id, 1)
    if (d.type === 'tome') { if (this.s.flags[id]) return no('You have already read it'); this.take(id, 1); this.s.flags[id] = 1; this.toast(`${d.name} read. New spells are in your spellbook.`, 'gold', d.icon); this.dirty(); return yes }
    if (id === 'talent_star') { this.take(id, 1); this.s.stars++; this.toast('You gained a talent point.', 'gold', d.icon); this.dirty(); return yes }
    if (d.type === 'food' && d.buff) return this.drink(id, 1)
    if (d.type === 'food') { if (this.s.hp >= this.maxHp()) return no('You are at full health'); this.take(id, 1); this.s.hp = Math.min(this.maxHp(), this.s.hp + this.healOf(id)); this.touch(); return yes }
    if (d.type === 'potion') return this.drink(id, 2)
    if (d.seed) return no('Plant it at your farm')
    return no('There is nothing to do with it here')
  }
  private drink(id: string, max: number): Ok {
    const d = ITEMS[id]
    if (d.use) {
      if (d.use.heal && !d.buff && this.s.hp >= this.maxHp()) return no('You are at full health')
      if (d.use.faith && this.s.faith >= this.maxFaith()) return no('Your faith is already full')
      if (d.use.heal) this.s.hp = Math.min(this.maxHp(), this.s.hp + d.use.heal)
      if (d.use.faith) this.s.faith = Math.min(this.maxFaith(), this.s.faith + d.use.faith)
      if (d.use.cure && this.s.fight) for (const c of d.use.cure) delete this.s.fight.status[c as 'poison']
    }
    if (d.buff) {
      const left = d.buff.minutes * 60000 * (1 + (d.type === 'potion' ? this.mod('potion.time') : 0) / 100)
      const cur = this.s.buffs.find((b) => b.id === id)
      if (cur) { if (cur.left > left * 5) return no('That is enough for now'); cur.left += left }
      else {
        const same = this.s.buffs.filter((b) => ITEMS[b.id].type === d.type)
        if (same.length >= max) return no(max === 1 ? 'You are still full from your last meal' : 'Two potions at a time is the limit')
        this.s.buffs.push({ id, left })
      }
    }
    this.take(id, 1)
    this.stat(d.type === 'potion' ? 'drunk' : 'eaten')
    this.dirty()
    return yes
  }
  cancelBuff(id: string) { this.s.buffs = this.s.buffs.filter((b) => b.id !== id); this.dirty() }
  open(id: string, n: number): Ok {
    const o = OPENABLES[ITEMS[id]?.opens ?? '']
    if (!o) return no('It does not open')
    n = Math.min(n, this.count(id))
    if (n <= 0) return no('You have none')
    this.take(id, n)
    let gold = 0
    const got: Record<string, { n: number; rare?: boolean }> = {}
    const total = o.table.reduce((t, p) => t + p.w, 0)
    for (let k = 0; k < n; k++) {
      if (o.gold) gold += this.rng.int(...o.gold)
      for (let r = 0; r < o.rolls; r++) {
        let x = this.rng.next() * total
        const p = o.table.find((q) => (x -= q.w) < 0) ?? o.table[0]
        const g = (got[p.item] ??= { n: 0, rare: p.rare })
        g.n += this.rng.int(p.min, p.max)
      }
    }
    if (gold) gold = this.earn(gold)
    for (const [i, g] of Object.entries(got)) this.give(i, g.n, g.rare)
    if (id.startsWith('casket')) this.stat('caskets', n)
    this.count_('open', id, n)
    this.emit({ type: 'opened', what: id, gold, items: Object.entries(got).map(([item, g]) => ({ item, n: g.n, rare: g.rare })) })
    this.s.rng = this.rng.s
    this.check()
    return yes
  }

  // ------------------------------------------------------------ doing things
  canDo(a: Activity): Ok {
    if (this.level(a.skill) < a.level) return no(`Needs ${SKILL[a.skill].name} ${a.level}`)
    if (a.region && !this.s.regions[a.region]) return no(`${REGION[a.region].name} is not open yet`)
    if (!this.meets(a.req)) return no(this.lacks(a.req).join(', '))
    return yes
  }
  /** how many more times the materials allow; Infinity when none are needed */
  canMake(a: Activity) {
    let n = Infinity
    for (const [i, k] of a.inputs ?? []) n = Math.min(n, Math.floor(this.count(i) / k))
    if (a.gold && a.gold[0] < 0) n = Math.min(n, Math.floor(this.s.gold / -a.gold[0]))
    return n
  }
  start(task: { kind: Task['kind']; id: string; goal?: number; until?: Task['until']; plan?: string }): Ok {
    const c = this.validate(task)
    if (!c.ok) return c
    this.stop()
    if (!task.plan && this.s.plan && !this.s.queue.some((q) => q.plan)) this.s.plan = null
    if (task.kind === 'dungeon') { const d = DUNGEON[task.id]; if (d.key) this.take(d.key, 1) }
    this.s.task = { kind: task.kind, id: task.id, goal: task.goal ?? 0, done: 0, t: 0, ...(task.until && { until: task.until }), ...(task.plan && { plan: task.plan }) }
    if (task.kind !== 'skill') combat.begin(this)
    this.dirty()
    return yes
  }
  validate(task: { kind: Task['kind']; id: string }): Ok {
    if (task.kind === 'skill') {
      const a = ACTIVITY[task.id]
      const c = this.canDo(a)
      if (!c.ok) return c
      if (this.canMake(a) < 1) { const lack = a.inputs?.find(([i, n]) => !this.has(i, n)); return no(lack ? `You need ${lack[1]} ${ITEMS[lack[0]].name}` : 'You need more gold') }
      return yes
    }
    if (task.kind === 'dungeon') {
      const d = DUNGEON[task.id]
      if (!this.meets(d.req)) return no(this.lacks(d.req).join(', '))
      if (d.key && !this.has(d.key)) return no(`You need a ${ITEMS[d.key].name}`)
    } else {
      const m = MONSTER[task.id]
      if (!this.s.regions[m.region]) return no(`${REGION[m.region].name} is not open yet`)
      if (m.slayer && this.level('slayer') < m.slayer) return no(`Needs Slayer ${m.slayer}`)
      if (!this.meets(m.req)) return no(this.lacks(m.req).join(', ') || 'Not yet')
    }
    if (this.s.hp < this.maxHp() * 0.1 && !this.s.food.some(Boolean)) return no('You are too hurt to fight. Rest or eat first')
    return yes
  }
  /** the whole of a plan takes one place */
  queueUsed() { const q = this.s.queue; return q.filter((x) => !x.plan).length + (q.some((x) => x.plan) ? 1 : 0) }
  enqueue(task: { kind: Task['kind']; id: string; goal?: number }): Ok {
    if (this.queueUsed() >= this.queueSlots()) return no('Your queue is full')
    this.s.queue.push({ kind: task.kind, id: task.id, goal: task.goal ?? 0, done: 0, t: 0 })
    if (!this.s.task) this.next()
    this.touch()
    return yes
  }
  unqueue(i: number) { this.s.queue.splice(i, 1); if (!this.s.queue.some((q) => q.plan) && !this.s.task?.plan) this.s.plan = null; this.touch() }
  stop(reason?: string) {
    if (!this.s.task) return
    this.s.task = null
    this.s.fight = null
    if (reason) { if (this.tally) this.tally.stop = reason; this.emit({ type: 'stop', reason }) }
    this.dirty()
  }
  /** about how many of something one go gives */
  yieldOf(a: Activity, item: string) { const o = a.outputs?.find(([i]) => i === item); return o ? ((o[1] + (o[2] ?? o[1])) / 2) * (this.rate(a).success / 100) : 1 }
  dropPlan() { const on = !!this.s.task?.plan; this.s.queue = this.s.queue.filter((q) => !q.plan); this.s.plan = null; if (on) this.next(); this.touch() }
  promote(i: number) { const q = this.s.queue, [x] = q.splice(i, 1); if (x) q.splice(q.findIndex((y) => !y.plan) < 0 ? q.length : q.filter((y) => y.plan).length, 0, x); this.touch() }
  /** stopping by hand also drops the plan it belonged to */
  halt() { if (this.s.task?.plan) { this.s.queue = this.s.queue.filter((q) => !q.plan); this.s.plan = null } this.stop() }
  /** moves on to the next thing in the queue that can still be done */
  next(reason?: string) {
    this.stop(reason)
    for (;;) {
      if (this.s.plan && !this.s.queue.some((q) => q.plan)) this.planned()
      const q = this.s.queue.shift()
      if (!q) return
      if (q.until && this.count(q.until.item) >= q.until.n) continue
      if (this.start({ kind: q.kind, id: q.id, goal: q.goal, until: q.until, plan: q.plan }).ok) return
    }
  }

  // ------------------------------------------------------------ plans
  /** buys what has to be bought, then does every step in order, and goes back to what you were doing */
  startPlan(item: string, n: number): Ok {
    const p = plan(this, item, n)
    if (!p.ok) return no(p.missing.length ? `You still need ${ITEMS[p.missing[0].item].name}` : p.steps.find((x) => x.why)?.why ?? (this.s.gold < p.gold ? 'Not enough gold' : 'There is nothing to do'))
    for (const b of p.buy) { const r = this.buy(b.shop, b.item, b.n); if (!r.ok) return r }
    const s = this.s, was = s.task && !s.task.plan && s.task.kind !== 'dungeon' ? s.task : null
    s.queue = s.queue.filter((q) => !q.plan)
    for (const x of p.steps) delete s.junk[x.item]
    delete s.junk[item]
    s.plan = { item, n: this.count(item) + (p.buy.some((b) => b.item === item) ? 0 : n), tries: 0 }
    if (was && this.queueUsed() + 1 < this.queueSlots()) s.queue.unshift({ kind: was.kind, id: was.id, goal: was.goal ? Math.max(1, was.goal - was.done) : 0, done: 0, t: 0, ...(was.until && { until: was.until }) })
    s.queue.unshift(...p.steps.map((x) => ({ kind: 'skill' as const, id: x.a.id, goal: 0, done: 0, t: 0, until: { item: x.item, n: x.until }, plan: item })))
    if (!p.steps.length) s.plan = null
    this.next()
    this.touch()
    return yes
  }
  /** the last step is over: say so, or go round again when burnt or broken pieces left it short */
  private planned() {
    const s = this.s, w = s.plan!, short = w.n - this.count(w.item)
    if (short > 0 && w.tries < 6) {
      const p = plan(this, w.item, short)
      if (p.ok && !p.buy.length) { w.tries++; s.queue.unshift(...p.steps.map((x) => ({ kind: 'skill' as const, id: x.a.id, goal: 0, done: 0, t: 0, until: { item: x.item, n: x.until }, plan: w.item }))); return }
    }
    s.plan = null
    if (short <= 0) { this.stat('plans'); if (this.tally) this.tally.stop = `Your plan is finished: ${ITEMS[w.item].name}`; this.toast(`Your plan is finished: ${ITEMS[w.item].name}`, 'good', ITEMS[w.item].icon) }
    else this.toast(`Your plan for ${ITEMS[w.item].name} ran out of materials`, 'bad', ITEMS[w.item].icon)
  }

  // ------------------------------------------------------------ the sky
  private starfall(ms: number) {
    const k = this.s.sky
    k.t += ms
    // steps are fractions of a millisecond at times, so a hair short still counts
    while (k.t > STAR_EVERY - 1) {
      k.t = Math.max(0, k.t - STAR_EVERY)
      k.found++
      k.fell = this.s.clock
      this.stat('stars')
      if (this.tally) this.tally.stars = (this.tally.stars ?? 0) + 1
      this.emit({ type: 'star' })
    }
  }
  /** caught before it lands, a star brings another down with it */
  catchStar(): Ok {
    const k = this.s.sky
    if (k.fell < 0 || this.s.clock - k.fell > STAR_FLIGHT) return no('It has landed. You will find it in the barley')
    k.fell = -1
    k.found++
    this.stat('stars')
    this.stat('caught:star')
    this.touch()
    return yes
  }
  /** puts found stars back, finishing constellations as it goes. Once the sky is whole each one is worth something else. */
  light(n = 1): Ok {
    const k = this.s.sky
    n = Math.min(n, k.found)
    if (n < 1) return no('No stars to put back yet. One falls for every half hour your hero is at work')
    for (; n > 0; n--) {
      k.found--
      if (k.lit >= SKY_STARS) { this.give('star_fragment', 1); this.gold(this.total() * 20); this.stat('wishes'); continue }
      const was = skyAt(k.lit).done
      k.lit++
      if (skyAt(k.lit).done > was) { this.stat('constellations'); this.dirty(); this.emit({ type: 'constellation', id: SKY[was].id }) }
    }
    this.check()
    this.touch()
    return yes
  }

  /** Luck remembers. Once something should have been found and has not been, its odds climb, up to three times as good, until it is. */
  luck(d: Drop) { return d.odds < 40 ? 1 : Math.max(1, Math.min(3, this.s.dry[d.item] ?? 0)) }
  dropOdds(d: Drop, extraRare = 0) {
    const m = this.mods()
    let pct = d.rare ? (m.rare ?? 0) + extraRare : 0
    if (d.item.startsWith('rough_')) pct += m.gems ?? 0
    else if (d.item.endsWith('_seed') || d.item.endsWith('_sapling')) pct += m.seeds ?? 0
    else if (d.item.startsWith('treasure_map')) pct += m.maps ?? 0
    else if (d.item === 'birds_nest') pct += m.nest ?? 0
    return d.odds / (1 + pct / 100) / this.luck(d)
  }
  rollDrops(drops: Drop[] | undefined, extraRare = 0, into?: { item: string; n: number }[]) {
    for (const d of drops ?? []) {
      if (!this.rng.oneIn(this.dropOdds(d, extraRare))) { if (d.odds >= 40) this.s.dry[d.item] = (this.s.dry[d.item] ?? 0) + 1 / d.odds; continue }
      delete this.s.dry[d.item]
      const n = d.min === d.max ? d.min : this.rng.int(d.min, d.max)
      this.gain(d.item, n, d.rare)
      into?.push({ item: d.item, n })
    }
  }

  /** finishes one action of the current activity */
  private act(task: Task, a: Activity) {
    const r = this.rate(a)
    const s = this.s
    const got: { item: string; n: number }[] = []
    if (!(r.save > 0 && this.rng.chance(r.save))) for (const [i, n] of a.inputs ?? []) this.take(i, n)
    task.done++
    this.stat('actions')
    this.stat(`did:${a.skill}`)
    const ok = r.success >= 100 || this.rng.chance(r.success)
    if (!ok) {
      if (this.tally) this.tally.fails++
      if (a.fail?.item) this.give(a.fail.item, 1)
      if (a.skill === 'cooking') this.stat('burnt')
      if (a.fail?.damage) { this.stat('caught'); s.hp -= Math.max(1, Math.round(a.fail.damage * (0.6 + this.rng.next() * 0.8) * (1 - this.mod('dr') / 100))) }
      if (a.fail?.stunMs) task.stun = a.fail.stunMs
      this.autoEat()
      if (s.hp <= 0) { s.hp = Math.round(this.maxHp() * 0.3); task.stun = 20000; this.stat('knocked'); this.toast('You were knocked out cold. It takes a while to come round.', 'bad') }
      this.addMastery(a, a.ms * 0.03)
      this.emit({ type: 'done', activity: a.id, ok: false, items: got, xp: 0 })
      return
    }
    const times = r.double > 0 && this.rng.chance(r.double) ? 2 : 1
    for (const [i, lo, hi] of a.outputs ?? []) {
      let n = (hi ? this.rng.int(lo, hi) : lo) * times
      if (a.special === 'runes') n += Math.floor((this.level(a.skill) - a.level) / 25) * times
      this.gain(i, n)
      got.push({ item: i, n })
    }
    if (a.gold) { if (a.gold[0] < 0) this.gold(a.gold[0]); else this.earn(this.rng.int(...a.gold) * (a.skill === 'thieving' ? times : 1), a.skill === 'thieving' ? 'gold.thieving' : '') }
    const mm = this.masteryMods(a)
    this.rollDrops(a.drops, mm.rare ?? 0, got)
    if (a.special?.startsWith('hearth:')) {
      const pct = +a.special.slice(7)
      s.hearth.pct = s.hearth.left <= 0 ? pct : Math.max(pct, s.hearth.pct)
      s.hearth.left = Math.min(4 * HOUR, s.hearth.left + a.ms * 11)
    }
    if (a.special?.startsWith('faith:')) s.faith = Math.min(this.maxFaith(), s.faith + +a.special.slice(6))
    if (a.survey) this.surveyed(a.survey, 1)
    const xp = this.addXp(a.skill, a.xp)
    this.addMastery(a, a.ms * 0.06)
    if (this.tally) this.tally.actions++
    this.petRoll(a.skill, a.ms)
    this.count_('act', a.id, 1, a.skill)
    for (const g of got) this.count_('get', g.item, g.n)
    this.emit({ type: 'done', activity: a.id, ok: true, items: got, xp })
  }
  autoEat() {
    const tier = this.mod('autoeat')
    if (!tier) return
    const max = this.maxHp()
    const at = [0, 0.3, 0.4, 0.5][tier]
    const share = [0, 0.6, 0.8, 1][tier]
    let guard = 0
    while (this.s.hp > -9999 && this.s.hp <= max * at && guard++ < 12) if (!this.eat(this.s.foodAt, share)) break
  }

  // ------------------------------------------------------------ pets
  private petRoll(skill: SkillId, ms: number) {
    const p = SKILL_PET[skill]
    if (!p || p in this.s.pets) return
    if (this.rng.next() < (ms / (24 * HOUR)) * (1 + this.level(skill) / 99) * (1 + this.mod('pet.chance') / 100)) this.findPet(p)
  }
  findPet(id: string) {
    if (id in this.s.pets) return
    this.s.pets[id] = 0
    if (this.s.petOut.length < this.petSlots()) this.s.petOut.push(id)
    if (this.tally) this.tally.pets.push(id)
    this.emit({ type: 'pet', id })
    this.dirty()
  }
  togglePet(id: string): Ok {
    const s = this.s
    if (s.petOut.includes(id)) s.petOut = s.petOut.filter((x) => x !== id)
    else { if (s.petOut.length >= this.petSlots()) { if (this.petSlots() === 1) s.petOut = []; else return no('Build the Menagerie to walk more pets at once') } s.petOut = [...s.petOut, id] }
    this.dirty()
    return yes
  }

  // ------------------------------------------------------------ exploring
  surveyPct(region: string) { return Math.min(100, ((this.s.survey[region] ?? 0) / surveyNeed(region)) * 100) }
  surveyed(region: string, n: number) {
    const before = this.surveyPct(region)
    if (before >= 100) return
    this.s.survey[region] = (this.s.survey[region] ?? 0) + n
    const now = this.surveyPct(region)
    for (const x of REGION[region].secrets) {
      if (now < x.survey || this.s.secrets[x.id]) continue
      this.s.secrets[x.id] = 1
      this.stat('secrets')
      if (this.tally) this.tally.secrets.push(x.name)
      if (x.reward?.gold) this.gold(x.reward.gold)
      for (const [i, k] of x.reward?.items ?? []) this.give(i, k, true)
      if (x.reward?.flag) this.s.flags[x.reward.flag] = 1
      this.emit({ type: 'secret', region, id: x.id })
      this.dirty()
    }
  }
  /** a letter turns up once you know a place well enough to look where its writer stopped */
  letters() {
    for (const l of LETTERS) if (!(l.id in this.s.letters) && this.surveyPct(l.region) >= LETTER_AT) {
      this.s.letters[l.id] = this.s.clock
      this.s.sky.found += LETTER_STARS
      this.stat('letters')
      this.stat('stars', LETTER_STARS)
      if (this.tally) this.tally.secrets.push(`A letter from ${l.name}`)
      this.emit({ type: 'letter', id: l.id })
    }
  }

  // ------------------------------------------------------------ farm
  plotOpen(id: string) { const p = PLOTS.find((x) => x.id === id)!; return !!this.s.plots[id] || (p.gold === 0 && this.level('farming') >= p.level) }
  buyPlot(id: string): Ok {
    const p = PLOTS.find((x) => x.id === id)!
    if (this.level('farming') < p.level) return no(`Needs Farming ${p.level}`)
    if (this.s.gold < p.gold) return no('Not enough gold')
    this.gold(-p.gold)
    this.s.plots[id] = {}
    return yes
  }
  plant(plot: string, crop: string): Ok {
    const c = CROP[crop]
    const p = PLOTS.find((x) => x.id === plot)!
    if (!this.plotOpen(plot)) return no('That plot is not yours yet')
    if (p.kind !== c.kind) return no('It will not grow there')
    if (this.level('farming') < c.level) return no(`Needs Farming ${c.level}`)
    if (this.s.plots[plot]?.crop) return no('Something is already growing')
    const n = c.kind === 'allotment' ? 3 : 1
    if (!this.has(c.seed, n)) return no(`You need ${n} ${ITEMS[c.seed].name}${n > 1 ? 's' : ''}`)
    this.take(c.seed, n)
    this.s.plots[plot] = { ...this.s.plots[plot], crop, at: this.s.clock, seedN: this.rng.int(0, 1e9) }
    this.addXp('farming', c.plantXp)
    this.stat('planted')
    this.count_('plant', crop, 1)
    this.s.rng = this.rng.s
    this.touch()
    return yes
  }
  compost(plot: string, kind: 1 | 2): Ok {
    const id = kind === 1 ? 'compost' : 'rich_compost'
    if ((this.s.plots[plot]?.compost ?? 0) >= kind) return no('Already done')
    if (!this.has(id)) return no(`You have no ${ITEMS[id].name}`)
    this.take(id, 1)
    this.s.plots[plot] = { ...this.s.plots[plot], compost: kind }
    this.touch()
    return yes
  }
  plotState(plot: string) {
    const p = this.s.plots[plot]
    if (!p?.crop) return null
    const c = CROP[p.crop]
    const total = c.minutes * 60000
    const pct = Math.min(100, ((this.s.clock - p.at!) / total) * 100)
    // whether it falls ill is settled when it is planted, and compost always helps
    const risk = p.compost === 2 ? 0 : p.compost === 1 ? c.disease / 2 : c.disease
    const sick = new Rng(p.seedN! + 7).next() * 100 < risk && pct >= 50
    return { crop: c, pct, left: Math.max(0, total - (this.s.clock - p.at!)), ready: pct >= 100, sick, compost: p.compost ?? 0 }
  }
  harvest(plot: string): Ok {
    const st = this.plotState(plot)
    if (!st) return no('Nothing is growing there')
    if (!st.ready && !st.sick) return no('Not ready yet')
    const c = st.crop
    const items: { item: string; n: number }[] = []
    if (st.sick) { this.addXp('farming', c.xp * 0.25); this.stat('blighted') } else {
      const n = Math.max(1, Math.round(this.rng.int(c.yield[1], c.yield[2]) * (1 + (this.mod('farm.yield') + [0, 15, 35][st.compost]) / 100) * (this.rng.chance(this.mod('double.all')) ? 2 : 1)))
      this.give(c.yield[0], n)
      items.push({ item: c.yield[0], n })
      this.rollDrops(c.extra, 0, items)
      if (this.rng.chance(35)) { const k = c.kind === 'allotment' ? this.rng.int(1, 3) : 1; if (c.kind === 'allotment' || c.kind === 'herb') { this.give(c.seed, k); items.push({ item: c.seed, n: k }) } }
      this.addXp('farming', c.xp)
      this.stat('harvests')
      this.count_('harvest', c.id, 1)
      this.count_('act', `farming.${c.id}`, 1, 'farming')
      this.petRoll('farming', c.minutes * 6000)
    }
    const keep = this.s.plots[plot]
    this.s.plots[plot] = {}
    void keep
    this.emit({ type: 'opened', what: st.sick ? 'blight' : c.icon, gold: 0, items })
    this.s.rng = this.rng.s
    this.check()
    return yes
  }

  // ------------------------------------------------------------ expeditions
  expeditionSlots() { return EXPEDITION_SLOTS.filter((r) => this.meets(r)).length }
  sendExpedition(id: string): Ok {
    const e = EXPEDITION[id]
    if (!this.meets(e.req)) return no(this.lacks(e.req).join(', '))
    if (this.s.expeditions.length >= this.expeditionSlots()) return no('Every party is already out')
    for (const [i, n] of e.cost) if (!this.has(i, n)) return no(`They need ${n} ${ITEMS[i].name}`)
    for (const [i, n] of e.cost) this.take(i, n)
    this.s.expeditions.push({ id, at: this.s.clock, ms: (e.hours * HOUR) / (1 + this.mod('expedition.speed') / 100) })
    this.touch()
    return yes
  }
  expeditionReady(i: number) { const x = this.s.expeditions[i]; return x && this.s.clock - x.at >= x.ms }
  claimExpedition(i: number): Ok {
    const x = this.s.expeditions[i]
    if (!x || !this.expeditionReady(i)) return no('They are not back yet')
    const e = EXPEDITION[x.id]
    const got: { item: string; n: number }[] = []
    // the first drop is certain; the rest are rolled for each stage of the journey
    for (let k = 0; k < e.rolls; k++) { const d = this.rng.pick(e.drops); if (this.rng.oneIn(this.dropOdds(d))) { const n = this.rng.int(d.min, d.max); this.give(d.item, n, d.rare); got.push({ item: d.item, n }) } }
    if (!got.length) { const d = e.drops[0]; const n = d.max; this.give(d.item, n); got.push({ item: d.item, n }) }
    this.s.expeditions.splice(i, 1)
    this.addXp('cartography', 260 * e.hours * (1 + REGION[e.region].no * 0.6))
    this.stat('expeditions')
    this.count_('expedition', e.id, 1)
    const merged: Record<string, number> = {}
    for (const g of got) merged[g.item] = (merged[g.item] ?? 0) + g.n
    this.emit({ type: 'opened', what: `regions/${e.region}`, gold: 0, items: Object.entries(merged).map(([item, n]) => ({ item, n, rare: e.drops.find((d) => d.item === item)?.rare })) })
    this.s.rng = this.rng.s
    this.check()
    return yes
  }

  // ------------------------------------------------------------ shops
  shelf(shop: string) {
    const r = SHOP[shop].rotating
    if (!r) return []
    const rng = new Rng(hash(`${shop}:${this.s.shop.day}`))
    const pool = [...r.pool]
    const out = []
    while (out.length < r.n && pool.length) out.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0])
    return out.map((x) => ({ ...x, left: x.n - (this.s.shop.bought[`${shop}:${x.item}`] ?? 0) }))
  }
  buy(shop: string, item: string, n: number): Ok {
    const def = SHOP[shop]
    const line = def.stock.find((x) => x.item === item)
    const shelf = line ? undefined : this.shelf(shop).find((x) => x.item === item)
    if (!line && !shelf) return no('It is not for sale')
    if (line && !this.meets(line.req)) return no(this.lacks(line.req).join(', '))
    if (shelf) n = Math.min(n, shelf.left)
    if (n <= 0) return no('Sold out until tomorrow')
    const price = (line ?? shelf)!.price * n
    const cur = line?.currency ?? 'gold'
    if (cur === 'gold' ? this.s.gold < price : !this.has(cur, price)) return no(cur === 'gold' ? 'Not enough gold' : `Not enough ${ITEMS[cur].name}s`)
    if (!(item in this.s.bank) && this.s.order.length >= this.bankSlots()) return no('Your bank is full')
    if (cur === 'gold') this.gold(-price); else this.take(cur, price)
    this.give(item, n)
    if (shelf) this.s.shop.bought[`${shop}:${item}`] = (this.s.shop.bought[`${shop}:${item}`] ?? 0) + n
    this.stat('bought', n)
    this.count_('buy', item, n)
    this.s.trades = [{ item, n, gold: cur === 'gold' ? -price : 0, at: Date.now() }, ...this.s.trades].slice(0, 40)
    this.check()
    return yes
  }
  upgradeCost(id: string) { const u = UPGRADE[id]; return u.costs[this.s.upgrades[id] ?? 0] }
  buyUpgrade(id: string): Ok {
    const c = this.upgradeCost(id)
    if (c === undefined) return no('You have all of them')
    if (this.s.gold < c) return no('Not enough gold')
    this.gold(-c)
    this.s.upgrades[id] = (this.s.upgrades[id] ?? 0) + 1
    if (id === 'foodbag') this.s.food.push(null)
    this.count_('upgrade', id, 1)
    this.dirty()
    return yes
  }

  // ------------------------------------------------------------ house, trophies, talents
  roomCost(id: string) {
    const r = ROOM[id], t = r.tiers[this.s.rooms[id] ?? 0]
    if (!t) return null
    const k = 1 - this.mod('house.discount') / 100
    return { ...t, gold: Math.round(t.gold * k), cost: t.cost.map(([i, n]) => [i, i.endsWith('_plank') ? Math.max(1, Math.round(n * k)) : n] as [string, number]) }
  }
  build(id: string): Ok {
    const t = this.roomCost(id)
    if (!t) return no('It is finished')
    if (this.level('construction') < t.level) return no(`Needs Construction ${t.level}`)
    if (this.s.gold < t.gold) return no('Not enough gold')
    for (const [i, n] of t.cost) if (!this.has(i, n)) return no(`You need ${n} ${ITEMS[i].name}`)
    for (const [i, n] of t.cost) this.take(i, n)
    this.gold(-t.gold)
    this.s.rooms[id] = (this.s.rooms[id] ?? 0) + 1
    this.addXp('construction', t.level * t.level * 6 + 120)
    this.stat('rooms')
    this.count_('build', id, 1)
    this.dirty()
    this.check()
    return yes
  }
  trophySlots() { return this.mod('trophy.slots') }
  display(id: string): Ok {
    const t = this.s.trophies
    if (t.includes(id)) this.s.trophies = t.filter((x) => x !== id)
    else { if (t.length >= this.trophySlots()) return no('Every stand is taken'); if (!this.s.log[id]) return no('You have not found one'); this.s.trophies = [...t, id] }
    this.dirty()
    return yes
  }
  talentPoints() { return Math.floor(this.total() / 25) + this.s.stars }
  talentSpent() { return Object.values(this.s.talents).reduce((a, b) => a + b, 0) }
  /** points still worth having: none once every talent is learned */
  talentSpare() { let left = -this.talentSpent(); for (const t of TALENTS) left += t.max; return Math.max(0, Math.min(left, this.talentPoints() - this.talentSpent())) }
  learn(id: string): Ok {
    const t = TALENT[id]
    const n = this.s.talents[id] ?? 0
    if (n >= t.max) return no('Fully learned')
    if (t.needs && (this.s.talents[t.needs] ?? 0) < (t.keystone ? TALENT[t.needs].max : 1)) return no(`Needs ${TALENT[t.needs].name}${t.keystone ? ' at full rank' : ''}`)
    if (this.talentPoints() - this.talentSpent() < 1) return no('No talent points. You earn one every 25 total levels')
    this.s.talents[id] = n + 1
    this.dirty()
    return yes
  }
  resetTalents(): Ok { const c = this.talentSpent() * 500; if (this.s.gold < c) return no(`Costs ${c} gold`); this.gold(-c); this.s.talents = {}; this.dirty(); return yes }

  // ------------------------------------------------------------ slayer contracts
  newContract(free = false): Ok {
    const s = this.s
    if (s.contract && !free) { const c = this.contractSkipCost(); if (s.gold < c) return no(`Changing a contract costs ${c} gold`); this.gold(-c) }
    const cb = this.combatLevel(), sl = this.level('slayer')
    const all = MONSTERS.filter((m) => !m.boss && s.regions[m.region] && (m.slayer ?? 0) <= sl && m.level <= cb * 1.15 + 8 && m.level >= Math.min(cb * 0.45, 70) && m.id !== s.contract?.monster)
    const list = all.length ? all : MONSTERS.filter((m) => !m.boss && m.region === 'hearthmere')
    const m = this.rng.pick(list)
    const n = this.rng.int(14, 26) + Math.floor(cb / 5)
    s.contract = { monster: m.id, n, left: n }
    s.rng = this.rng.s
    this.touch()
    return yes
  }
  contractSkipCost() { return 50 + this.combatLevel() * 25 }

  // ------------------------------------------------------------ quests
  questState(id: string): 'locked' | 'open' | 'active' | 'done' { return id in this.s.questsDone ? 'done' : id in this.s.quests ? 'active' : this.meets(QUEST[id].req) ? 'open' : 'locked' }
  startQuest(id: string): Ok {
    if (this.questState(id) !== 'open') return no('Not available')
    this.s.quests[id] = { step: 0, n: 0, flags: [] }
    this.s.tracked = id
    this.settle(id)
    this.touch()
    return yes
  }
  objective(id: string): Objective | undefined { const q = this.s.quests[id]; return q && QUEST[id].steps[q.step] }
  /** how far along the current step is: [have, need] */
  questProgress(id: string): [number, number] {
    const o = this.objective(id), q = this.s.quests[id]
    if (!o) return [0, 1]
    switch (o.do) {
      case 'bring': return [Math.min(o.n, this.count(o.item)), o.n]
      case 'act': case 'kill': case 'dungeon': return [Math.min(o.n, q.n), o.n]
      case 'level': return [Math.min(o.level, this.level(o.skill)), o.level]
      case 'survey': return [Math.min(o.pct, Math.floor(this.surveyPct(o.region))), o.pct]
      case 'wear': return [q.n, 1]
      default: return [0, 1]
    }
  }
  questReady(id: string) { const o = this.objective(id); if (!o) return false; if (o.do === 'talk' || o.do === 'choice' || o.do === 'puzzle') return true; const [a, b] = this.questProgress(id); return a >= b }
  /** finishes the current step: talking, handing things over, or answering */
  completeStep(id: string, choice?: number, answer?: number[]): Ok {
    const o = this.objective(id), q = this.s.quests[id]
    if (!o || !this.questReady(id)) return no('Not finished yet')
    if (o.do === 'choice') { const c = o.options[choice ?? 0]; if (c.right === false) return no(c.reply); if (c.flag) { q.flags.push(c.flag); this.s.flags[c.flag] = 1 } }
    if (o.do === 'puzzle' && JSON.stringify(answer) !== JSON.stringify(o.answer)) return no('That is not it')
    if (o.do === 'bring') this.take(o.item, o.n)
    this.advanceQuest(id)
    this.check()
    return yes
  }
  private advanceQuest(id: string) {
    const q = this.s.quests[id]
    q.step++
    q.n = 0
    if (q.step >= QUEST[id].steps.length) this.finishQuest(id)
    else { this.emit({ type: 'quest', id, what: 'step' }); this.settle(id) }
    this.touch()
  }
  /** steps that are already satisfied (a level you have, a place already surveyed) pass by themselves */
  private settle(id: string) { const o = this.objective(id); if (o && (o.do === 'level' || o.do === 'survey') && this.questReady(id)) this.advanceQuest(id) }
  private finishQuest(id: string) {
    const q = QUEST[id], r = q.reward
    delete this.s.quests[id]
    this.s.questsDone[id] = this.s.clock
    if (this.s.tracked === id) this.s.tracked = Object.keys(this.s.quests)[0]
    if (r.gold) this.gold(r.gold)
    for (const [k, n] of r.xp ?? []) this.addXp(k, n)
    for (const [i, n] of r.items ?? []) this.give(i, n, true)
    if (r.flag) this.s.flags[r.flag] = 1
    if (r.title) this.s.season.titles = [...new Set([...this.s.season.titles, r.title])]
    if (r.pet) this.findPet(r.pet)
    this.stat('quests')
    this.seasonXp(120)
    this.emit({ type: 'quest', id, what: 'done' })
    this.dirty()
    this.checkUnlocks()
  }
  /** tells quests that something happened */
  note(what: 'act' | 'kill' | 'dungeon' | 'wear', id: string, n: number, skill?: SkillId) {
    for (const qid in this.s.quests) {
      const o = this.objective(qid), q = this.s.quests[qid]
      if (!o) continue
      const hit =
        (what === 'act' && o.do === 'act' && (o.activity ? o.activity === id : o.skill === skill)) ||
        (what === 'kill' && o.do === 'kill' && (o.monster ? o.monster === id : !o.family || MONSTER[id]?.family === o.family)) ||
        (what === 'dungeon' && o.do === 'dungeon' && o.dungeon === id) ||
        (what === 'wear' && o.do === 'wear' && (id.includes(o.tag) || ITEMS[id].equip?.slot === o.tag))
      if (!hit) continue
      const need = 'n' in o ? o.n : 1
      const was = q.n
      q.n = Math.min(need, q.n + n)
      if (was < need && q.n >= need) this.advanceQuest(qid)
    }
  }
  /** counts something for quests, daily tasks and the season at once */
  count_(what: string, id: string, n: number, skill?: SkillId) {
    this.stat(`${what}:${id}`, n)
    if (what === 'act' || what === 'kill' || what === 'dungeon') this.note(what, id, n, skill)
  }

  // ------------------------------------------------------------ daily, weekly, season
  refreshDay() {
    const d = this.today()
    const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
    const wk = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
    const week = `w${wk.getFullYear()}-${wk.getMonth() + 1}-${wk.getDate()}`
    if (this.s.daily.day !== day) { this.s.daily.day = day; this.s.daily.tasks = dailyTasks(this, day); this.s.shop = { day, bought: {} }; this.touch() }
    if (this.s.daily.week !== week) { this.s.daily.week = week; this.s.daily.weekly = weeklyTasks(this, week); this.touch() }
  }
  taskDone(t: DailyTask) { return Math.min(t.goal, (this.s.stats[t.stat] ?? 0) - t.from) }
  claimTask(kind: 'tasks' | 'weekly', i: number): Ok {
    const t = this.s.daily[kind][i]
    if (!t || t.claimed) return no('Already claimed')
    if (this.taskDone(t) < t.goal) return no('Not finished yet')
    t.claimed = true
    const week = kind === 'weekly'
    this.earn((60 + this.total() * 9) * (week ? 6 : 1))
    this.seasonXp(week ? 900 : 260)
    if (week) this.give(this.total() > 1200 ? 'casket_3' : this.total() > 400 ? 'casket_2' : 'casket_1', 1)
    this.stat('dailies')
    this.check()
    this.touch()
    return yes
  }
  seasonXp(n: number) { this.s.season.xp += n }
  seasonTier() { return Math.min(SEASON.tiers, Math.floor(this.s.season.xp / SEASON.perTier)) }
  claimTier(tier: number): Ok {
    const t = TRACK[tier - 1], se = this.s.season
    if (this.seasonTier() < tier) return no('Not reached yet')
    if (se.claimed.includes(tier)) return no('Already claimed')
    se.claimed.push(tier)
    if (t.gold) this.gold(t.gold)
    if (t.tokens) se.tokens += t.tokens
    if (t.star) this.s.stars += t.star
    for (const [i, n] of t.items ?? []) this.give(i, n)
    if (t.title) se.titles = [...new Set([...se.titles, t.title])]
    if (t.frame) se.frames = [...new Set([...se.frames, t.frame])]
    if (t.banner) se.banners = [...new Set([...se.banners, t.banner])]
    if (t.pet) this.findPet(t.pet)
    this.dirty()
    return yes
  }
  buyCosmetic(id: string): Ok {
    const c = COSMETICS.find((x) => x.id === id)!, se = this.s.season
    const list = c.kind === 'frame' ? se.frames : c.kind === 'banner' ? se.banners : se.titles
    if (list.includes(id)) return no('You already have it')
    if (se.tokens < c.price) return no('Not enough Ember Tokens')
    se.tokens -= c.price
    list.push(id)
    this.touch()
    return yes
  }

  // ------------------------------------------------------------ achievements
  measure(stat: string): number {
    const s = this.s
    const [a, b] = stat.split(':')
    if (b) {
      if (a === 'level') return this.shown(b as SkillId)
      if (a === 'kill') return s.kills[b] ?? 0
      if (a === 'survey') return Math.floor(this.surveyPct(b))
      if (a === 'quest') return b in s.questsDone ? 1 : 0
      return s.stats[stat] ?? 0
    }
    switch (stat) {
      case 'total': return this.total()
      case 'nines': return SKILL_IDS.filter((k) => this.level(k) >= 99).length
      case 'peaks': return SKILL_IDS.filter((k) => this.shown(k) >= TOP_LEVEL).length
      case 'pools': return SKILL_IDS.filter((k) => this.poolPct(k) >= 95).length
      case 'bestiary': return MONSTERS.filter((m) => !m.boss && s.kills[m.id]).length
      case 'bossKinds': return BOSSES.filter((m) => s.kills[m.id]).length
      case 'regions': return Object.keys(s.regions).length
      case 'log': return Object.keys(s.log).length
      case 'pets': return Object.keys(s.pets).length
      case 'lit': return Math.min(SKY_STARS, s.sky.lit)
      case 'letters': return Object.keys(s.letters).length
      default: return s.stats[stat] ?? 0
    }
  }
  check() {
    this.letters()
    for (const a of ACHIEVEMENTS) {
      if (a.id in this.s.achieved || this.measure(a.stat) < a.goal) continue
      this.s.achieved[a.id] = this.s.clock
      if (a.title) this.s.season.titles = [...new Set([...this.s.season.titles, a.title])]
      if (this.tally) this.tally.achievements.push(a.id)
      this.seasonXp(a.points * 2)
      this.emit({ type: 'achievement', id: a.id })
      this.version++
    }
  }
  points() { let n = 0; for (const id in this.s.achieved) n += ACHIEVEMENT[id]?.points ?? 0; return n }

  // ------------------------------------------------------------ time
  /** Moves the game forward. Safe with any amount of time; a day away takes well under a second or two. */
  advance(ms: number) {
    let left = ms
    let guard = 0
    while (left > 0.5 && guard++ < 4_000_000) {
      const step = this.stepSize(left)
      this.tick(step)
      left -= step
    }
    this.s.rng = this.rng.s
    this.version++
  }
  /** the longest stretch in which nothing can happen */
  private stepSize(left: number): number {
    const s = this.s
    let n = Math.min(left, 60_000)
    for (const b of s.buffs) n = Math.min(n, Math.max(1, b.left))
    if (s.hearth.left > 0) n = Math.min(n, Math.max(1, s.hearth.left))
    const t = s.task
    if (t?.kind === 'skill') n = Math.min(n, t.stun ? t.stun : Math.max(1, this.rateNow().ms - t.t))
    else if (s.fight) n = Math.min(n, Math.max(1, combat.untilNext(this)))
    return n
  }
  private rateKey = ''
  private rateMemo = null as unknown as ReturnType<Game['rate']>
  /** the timing of the current action, remembered until a bonus or mastery level changes */
  rateNow() {
    const t = this.s.task!
    const a = ACTIVITY[t.id]
    const key = `${t.id}|${this.masteryLevel(t.id)}|${this.bag ? 1 : 0}|${this.level(a.skill)}|${this.s.buffs.length}`
    if (key !== this.rateKey || !this.bag) { this.rateMemo = this.rate(a); this.rateKey = `${t.id}|${this.masteryLevel(t.id)}|1|${this.level(a.skill)}|${this.s.buffs.length}` }
    return this.rateMemo
  }
  private tick(ms: number) {
    const s = this.s
    s.clock += ms
    this.stat('playMs', ms)
    for (const id of s.petOut) if (id in s.pets && s.task) s.pets[id] += (ms / 1000) * (1 + this.mod('pet.xp') / 100)
    if (s.hearth.left > 0) s.hearth.left = Math.max(0, s.hearth.left - ms)
    if (s.buffs.length) {
      let ended = false
      for (const b of s.buffs) b.left -= ms
      for (const b of s.buffs) if (b.left <= 0) ended = true
      if (ended) {
        const over = s.buffs.filter((b) => b.left <= 0).map((b) => b.id)
        s.buffs = s.buffs.filter((b) => b.left > 0)
        for (const id of over) if ((ITEMS[id].type === 'potion' ? s.auto.potion : s.auto.meal) && this.has(id)) this.use(id)
        this.dirty()
      }
    }
    const t = s.task
    if (t) this.starfall(ms)
    if (t?.kind === 'skill') {
      if (t.stun) { t.stun -= ms; if (t.stun <= 0.5) delete t.stun }
      else {
        t.t += ms
        const a = ACTIVITY[t.id]
        if (t.t >= this.rateNow().ms - 0.6) {
          t.t = 0
          if (this.canMake(a) < 1) this.next(a.inputs ? `Out of materials for ${a.name}` : 'Out of gold')
          else {
            this.act(t, a)
            if (this.s.task === t && t.goal && t.done >= t.goal) this.next(`${a.name}: finished ${t.goal}`)
            else if (this.s.task === t && t.until && this.count(t.until.item) >= t.until.n) this.next(t.plan ? undefined : `${a.name}: you have ${t.until.n}`)
            else if (this.s.task === t && this.canMake(a) < 1) this.next(`Out of materials for ${a.name}`)
          }
        }
      }
      this.rest(ms, 1)
    } else if (s.fight) combat.tick(this, ms)
    else this.rest(ms, 3)
    if ((this.checkIn += ms) > 4000) { this.checkIn = 0; this.check(); if (!this.tally) this.refreshDay() }
  }
  private restT = 0
  /** health and a little faith come back when you are not fighting */
  private rest(ms: number, k: number) {
    this.restT += ms
    if (this.restT < 1000) return
    const sec = this.restT / 1000
    this.restT = 0
    const max = this.maxHp()
    if (this.s.hp < max) this.s.hp = Math.min(max, this.s.hp + max * 0.004 * k * sec * (1 + this.mod('regen') / 100))
    if (this.s.faith < this.maxFaith()) this.s.faith = Math.min(this.maxFaith(), this.s.faith + sec / 60)
  }

  /** Credits time away and reports it. Actions are simulated up to the offline limit; crops and expeditions get all of it. */
  away(ms: number): Tally {
    const cap = this.offlineHours() * HOUR
    const sim = Math.min(ms, cap)
    const t: Tally = { ms, credited: sim, items: {}, used: {}, xp: {}, from: {}, gold: 0, kills: {}, rare: [], achievements: [], pets: [], mastery: 0, actions: 0, fails: 0, deaths: 0, ready: [], secrets: [], doing: this.s.task ? taskName(this.s.task) : undefined }
    const was = PLOTS.filter((p) => { const x = this.plotState(p.id); return x && !x.ready && !x.sick }).map((p) => p.id)
    const exp = this.s.expeditions.map((_, i) => this.expeditionReady(i))
    this.tally = t
    this.advance(sim)
    this.s.clock += ms - sim
    this.tally = null
    for (const id of was) { const x = this.plotState(id)!; if (x.ready || x.sick) t.ready.push(x.sick ? `${x.crop.name} fell ill` : `${x.crop.name} ready to harvest`) }
    this.s.expeditions.forEach((x, i) => { if (!exp[i] && this.expeditionReady(i)) t.ready.push(`${EXPEDITION[x.id].name} has returned`) })
    this.refreshDay()
    this.dirty()
    return t
  }
}

// ---------------------------------------------------------------- lookups
const TYPE_ORDER = ['weapon', 'armour', 'jewellery', 'ammo', 'tool', 'food', 'potion', 'rune', 'bar', 'resource', 'gem', 'herb', 'seed', 'bones', 'relic', 'treasure', 'tome', 'token']
const TOOLS: Partial<Record<SkillId, string[]>> = {}
for (const i of Object.values(ITEMS)) if (i.tool) (TOOLS[i.tool.skill] ??= []).push(i.id)
const SKILL_COUNT: Partial<Record<SkillId, number>> = {}
for (const a of Object.values(ACTIVITY)) SKILL_COUNT[a.skill] = (SKILL_COUNT[a.skill] ?? 0) + 1
const SKILL_PET: Partial<Record<SkillId, string>> = {}
for (const p of PETS) if (p.from.skill) SKILL_PET[p.from.skill] = p.id


export function describe(r: Requirement): string {
  const out: string[] = []
  if (r.any) out.push(r.any.filter((x) => !(x.combat && x.combat > 200)).map(describe).join(' or '))
  for (const k in r.skills) out.push(`${SKILL[k as SkillId].name} ${r.skills![k as SkillId]}`)
  if (r.combat) out.push(`combat level ${r.combat}`)
  if (r.total) out.push(`total level ${r.total.toLocaleString('en-GB')}`)
  if (r.quest) out.push(`the quest ${QUEST[r.quest]?.name ?? r.quest}`)
  if (r.region) out.push(`${REGION[r.region].name}`)
  if (r.survey) out.push(`${REGION[r.survey[0]].name} surveyed to ${r.survey[1]}%`)
  if (r.item) out.push(`finding ${ITEMS[r.item].name}`)
  if (r.boss) out.push(`defeating ${MONSTER[r.boss].name}`)
  if (r.dungeon) out.push(`clearing ${DUNGEON[r.dungeon].name}`)
  if (r.mastery) out.push(`mastery ${r.mastery[1]} in ${ACTIVITY[r.mastery[0]].name}`)
  if (r.flag) out.push(FLAG_TEXT[r.flag] ?? 'something hidden')
  return out.join(', ')
}
const FLAG_TEXT: Record<string, string> = { tome_of_storms: 'the Tome of Storms', tome_of_curses: 'the Tome of Curses', tome_of_wards: 'the Tome of Wards', tome_of_ancients: 'the Tome of the Ancients' }
export const taskName = (t: { kind: Task['kind']; id: string }) => (t.kind === 'skill' ? ACTIVITY[t.id].name : t.kind === 'dungeon' ? DUNGEON[t.id].name : MONSTER[t.id].name)
export const taskIcon = (t: { kind: Task['kind']; id: string }) => (t.kind === 'skill' ? ACTIVITY[t.id].icon : t.kind === 'dungeon' ? `dungeons/${t.id}` : MONSTER[t.id].art)
export type { Quest }
void QUESTS, void RELICS, void ARTISAN, void DUNGEONS_META
