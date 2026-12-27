/** Everything that is saved. Plain data only: no classes, no functions, no derived values. */
import type { SkillId, Slot, StatusId, Style } from './types'
import { SKILL_IDS } from '../data/skills'
import { xpFor } from './xp'

export const SAVE_VERSION = 1

export type Stance = 'accurate' | 'aggressive' | 'defensive' | 'balanced' | 'rapid' | 'longrange' | 'standard' | 'warding'
export interface Stack { id: string; n: number }
export interface Task {
  kind: 'skill' | 'fight' | 'dungeon'
  id: string
  /** stop after this many (0 = until something runs out) */
  goal: number
  /** or stop once the bank holds this many of something */
  until?: { item: string; n: number }
  /** part of a plan to get this item */
  plan?: string
  done: number
  /** milliseconds into the current action */
  t: number
  /** milliseconds of stun left */
  stun?: number
}
export type StatusMap = Partial<Record<StatusId, { power: number; left: number; tick: number }>>
export interface Foe {
  id: string
  hp: number
  max: number
  /** stat multiplier: 1 for ordinary foes, more on the Endless Stair */
  scale: number
  level: number
  next: number
  n: number
  used: string[]
  shield: number
  ward?: Style
  enrage: string[]
  status: StatusMap
  wind?: { ability: string; left: number; total: number; braced?: boolean }
}
export interface Fight {
  foe: Foe | null
  /** time until the next foe appears */
  wait: number
  waitTotal: number
  next: number
  n: number
  energy: number
  status: StatusMap
  kills: number
  dungeon?: string
  wave?: number
  floor?: number
  noEat: boolean
  /** fallen back to recover before the next foe */
  resting?: boolean
  /** the next attack is a special */
  special?: boolean
  wind: boolean
  curse: number
  ward: number
  started: number
  loot: Stack[]
  xp: number
  dealt: number
  taken: number
}
export interface Plot { crop?: string; at?: number; compost?: 0 | 1 | 2; seedN?: number }
export interface Buff { id: string; left: number }
export interface QuestState { step: number; n: number; flags: string[] }
export interface DailyTask { id: string; text: string; stat: string; goal: number; from: number; claimed?: boolean; icon: string }
export interface Save {
  v: number
  id: string
  name: string
  look: { skin: number; hair: number; hairColour: number; tunic: number; trim: number; frame: string; banner: string; title: string }
  created: number
  /** credited time, in ms: every growing or cooling thing is measured against this, never against the wall clock */
  clock: number
  /** last wall-clock moment that was credited, and the server's view of it when there was one */
  last: number
  lastServer?: number
  rng: number
  gold: number
  xp: Record<SkillId, number>
  mastery: Record<string, number>
  pool: Partial<Record<SkillId, number>>
  bank: Record<string, number>
  order: string[]
  locked: Record<string, 1>
  tabs: { name: string; icon: string; items: string[] }[]
  equip: Partial<Record<Slot, string>>
  ammo: number
  food: (Stack | null)[]
  foodAt: number
  loadouts: { name: string; equip: Partial<Record<Slot, string>>; stance: Stance; spell?: string }[]
  hp: number
  faith: number
  stance: Record<Style, Stance>
  /** the chosen attack spell, or empty for the best the hero can cast */
  spell: string
  curse?: string
  ward?: string
  prayers: string[]
  auto: { special: boolean; retreat: boolean; repeat: boolean; potion: boolean; meal: boolean; contract: boolean }
  buffs: Buff[]
  hearth: { pct: number; left: number }
  task: Task | null
  queue: Task[]
  fight: Fight | null
  plots: Record<string, Plot>
  expeditions: { id: string; at: number; ms: number }[]
  survey: Record<string, number>
  secrets: Record<string, 1>
  flags: Record<string, 1>
  regions: Record<string, 1>
  upgrades: Record<string, number>
  rooms: Record<string, number>
  trophies: string[]
  talents: Record<string, number>
  stars: number
  pets: Record<string, number>
  petOut: string[]
  quests: Record<string, QuestState>
  questsDone: Record<string, number>
  tracked?: string
  contract: { monster: string; n: number; left: number } | null
  contractsRow: number
  log: Record<string, number>
  kills: Record<string, number>
  best: Record<string, number>
  achieved: Record<string, number>
  stats: Record<string, number>
  daily: { day: string; tasks: DailyTask[]; week: string; weekly: DailyTask[] }
  season: { id: string; xp: number; claimed: number[]; tokens: number; frames: string[]; banners: string[]; titles: string[] }
  shop: { day: string; bought: Record<string, number> }
  trades: { item: string; n: number; gold: number; at: number }[]
  settings: { sound: number; music: number; motion: boolean; numbers: 'short' | 'full'; confirmSell: boolean; big: boolean; toasts: boolean }
  seen: Record<string, 1>
  /** time towards the next falling star, stars found but not yet put back, stars back in the sky, and when one was last seen falling */
  sky: { t: number; found: number; lit: number; fell: number }
  /** how many times over each rare thing should have been found by now, since it last was */
  dry: Record<string, number>
  /** sold the moment it is found */
  junk: Record<string, 1>
  letters: Record<string, number>
  /** what the player wrote on the last blank page */
  page: string
  plan: { item: string; n: number; tries: number } | null
}

export function newSave(name: string, now: number, seed = (now ^ (Math.random() * 2 ** 31)) >>> 0): Save {
  return {
    v: SAVE_VERSION, id: Math.random().toString(36).slice(2, 10) + now.toString(36), name, look: { skin: 1, hair: 1, hairColour: 2, tunic: 0, trim: 0, frame: 'plain', banner: 'hearthmere', title: '' },
    created: now, clock: 0, last: now, rng: seed, gold: 40,
    xp: Object.fromEntries(SKILL_IDS.map((k) => [k, k === 'hitpoints' ? xpFor(10) : 0])) as Save['xp'], mastery: {}, pool: {},
    bank: { shrimp: 12, bronze_arrow: 40, wisp_rune: 60, gale_rune: 60 }, order: ['shrimp', 'bronze_arrow', 'wisp_rune', 'gale_rune'], locked: {}, tabs: [],
    equip: { cape: 'travellers_cloak' }, ammo: 0, food: [null, null], foodAt: 0, loadouts: [], hp: 100, faith: 20, stance: { melee: 'accurate', ranged: 'accurate', magic: 'standard' }, spell: '', prayers: [],
    auto: { special: true, retreat: true, repeat: true, potion: false, meal: false, contract: false }, buffs: [], hearth: { pct: 0, left: 0 }, task: null, queue: [], fight: null, plots: {}, expeditions: [], survey: {}, secrets: {}, flags: {}, regions: { hearthmere: 1 },
    upgrades: {}, rooms: {}, trophies: [], talents: {}, stars: 0, pets: {}, petOut: [], quests: {}, questsDone: {}, contract: null, contractsRow: 0, log: { travellers_cloak: 1, meridian_shard: 1, shrimp: 12, bronze_arrow: 40, wisp_rune: 60, gale_rune: 60 },
    kills: {}, best: {}, achieved: {}, stats: {}, daily: { day: '', tasks: [], week: '', weekly: [] }, season: { id: 'embers', xp: 0, claimed: [], tokens: 0, frames: ['plain'], banners: ['hearthmere'], titles: [] }, shop: { day: '', bought: {} }, trades: [],
    settings: { sound: 0.6, music: 0.35, motion: true, numbers: 'short', confirmSell: true, big: false, toasts: true }, seen: {}, sky: { t: 0, found: 0, lit: 0, fell: -1 }, dry: {}, junk: {}, letters: {}, page: '', plan: null,
  }
}
