/** Shapes shared by the databases, the engine and the interface. */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'divine'
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine']

export type SkillId =
  | 'woodcutting' | 'mining' | 'fishing' | 'foraging' | 'hunter' | 'archaeology' | 'farming' | 'thieving' | 'cartography'
  | 'firemaking' | 'cooking' | 'smithing' | 'fletching' | 'crafting' | 'herblore' | 'runecrafting' | 'construction'
  | 'attack' | 'strength' | 'defence' | 'hitpoints' | 'ranged' | 'magic' | 'prayer' | 'slayer'

/** Every bonus in the game is a number under one of these keys; see engine/modifiers.ts for what each one does. */
export type Mods = Record<string, number>
export type Qty = [item: string, n: number]
export type SkillReq = Partial<Record<SkillId, number>>

export interface Requirement {
  /** met when any one of these is met */
  any?: Requirement[]
  skills?: SkillReq
  combat?: number
  total?: number
  quest?: string
  region?: string
  /** percent of a region that has been surveyed: [region, percent] */
  survey?: [string, number]
  item?: string
  boss?: string
  dungeon?: string
  mastery?: [string, number]
  flag?: string
}

// ---------------------------------------------------------------- items
export type Slot = 'weapon' | 'shield' | 'head' | 'body' | 'legs' | 'gloves' | 'boots' | 'cape' | 'amulet' | 'ring' | 'ammo'
export type Style = 'melee' | 'ranged' | 'magic'
export type WeaponKind = 'dagger' | 'sword' | 'scimitar' | 'battleaxe' | 'warhammer' | 'greatsword' | 'bow' | 'longbow' | 'staff' | 'unarmed'
export type Element = 'gale' | 'tide' | 'stone' | 'ember'

/** a charged attack; a weapon without its own uses the one for its kind */
export interface WeaponSpecial { name: string; text: string; mult: number; hits?: number; sure?: boolean; status?: [StatusId, number, number]; heal?: number }
export interface Equip {
  slot: Slot
  req: SkillReq
  style?: Style
  kind?: WeaponKind
  speed?: number
  twoHand?: boolean
  acc?: number
  /** raises the largest hit: melee and ranged strength, or percent for magic */
  str?: number
  /** which style acc and str on armour apply to; weapons use their own style */
  for?: Style
  def?: [melee: number, ranged: number, magic: number]
  mods?: Mods
  /** id of a passive in engine/combat.ts, with its strength */
  passive?: [id: string, power: number]
  passiveText?: string
  special?: WeaponSpecial
  element?: Element
  tier?: number
  set?: string
}
export interface Tool { skill: SkillId; level: number; speed: number }
export interface ItemDef {
  id: string
  name: string
  desc: string
  type: ItemType
  rarity: Rarity
  value: number
  icon: string
  equip?: Equip
  tool?: Tool
  heal?: number
  /** a timed bonus from food or potions; minutes counts play and offline time alike */
  buff?: { mods: Mods; minutes: number; text: string }
  /** prayer points restored, statuses removed */
  use?: { faith?: number; cure?: string[]; heal?: number }
  opens?: string
  bones?: number
  seed?: string
  tier?: number
  /** where it comes from; filled in by the registry from every other database */
  sources?: string[]
  uses?: string[]
  untradeable?: boolean
}
export type ItemType = 'resource' | 'bar' | 'weapon' | 'armour' | 'jewellery' | 'ammo' | 'tool' | 'food' | 'potion' | 'rune' | 'seed' | 'herb' | 'bones' | 'gem' | 'relic' | 'treasure' | 'tome' | 'token'

// ---------------------------------------------------------------- loot
export interface Drop {
  item: string
  min: number
  max: number
  /** one in `odds`; 1 is always */
  odds: number
  /** raised by "rare find" bonuses and announced when it drops */
  rare?: boolean
}

// ---------------------------------------------------------------- skills
export interface Activity {
  id: string
  skill: SkillId
  name: string
  level: number
  ms: number
  xp: number
  icon: string
  desc?: string
  group?: string
  inputs?: Qty[]
  outputs?: [string, number, number?][]
  gold?: [number, number]
  /** chance to succeed at the required level, in percent, and how much each level above adds */
  success?: [base: number, perLevel: number]
  /** what a failed attempt costs */
  fail?: { item?: string; stunMs?: number; damage?: number; text: string }
  drops?: Drop[]
  region?: string
  req?: Requirement
  /** percent of a region surveyed per action */
  survey?: string
  special?: string
}
export interface SkillDef {
  id: SkillId
  name: string
  kind: 'gathering' | 'artisan' | 'combat' | 'special'
  desc: string
  verb: string
  colour: string
  /** bonus for each mastery level of an activity, and one-off bonuses at certain mastery levels */
  mastery?: { per: Mods; perText: string; steps: { level: number; mods: Mods; text: string }[] }
  /** bonuses unlocked when the skill's mastery pool reaches 10, 25, 50 and 95 percent */
  pool?: { pct: number; mods: Mods; text: string }[]
  cape: { mods: Mods; text: string }
}
export interface Crop {
  id: string
  name: string
  kind: 'allotment' | 'herb' | 'tree' | 'fruit'
  level: number
  seed: string
  minutes: number
  plantXp: number
  xp: number
  yield: [string, number, number]
  extra?: Drop[]
  icon: string
  disease: number
}

// ---------------------------------------------------------------- combat
export type StatusId = 'poison' | 'bleed' | 'burn' | 'stun' | 'chill' | 'weaken' | 'curse' | 'blind'
export interface Ability {
  id: string
  name: string
  text: string
  /** used every n attacks */
  every?: number
  /** used once, when health first falls below this percent */
  below?: number
  /** wind-up: a warning is shown and the hit lands after this long */
  windup?: number
  hit?: number
  hits?: number
  status?: [StatusId, power: number, seconds: number]
  heal?: number
  shield?: number
  enrage?: Mods
  /** immune to this style until the next ability */
  ward?: Style
  drainFaith?: number
}
export interface Monster {
  id: string
  name: string
  family: string
  level: number
  region: string
  desc: string
  hp: number
  acc: number
  hit: number
  speed: number
  style: Style
  def: [number, number, number]
  weak?: Style
  element?: Element
  abilities?: Ability[]
  gold: [number, number]
  drops: Drop[]
  slayer?: number
  boss?: BossInfo
  req?: Requirement
  art: string
}
export interface BossInfo {
  title: string
  lore: string
  respawn: number
  phases?: string[]
  tips: string[]
  secret?: boolean
}
export interface Spell {
  id: string
  name: string
  level: number
  book: 'elements' | 'curses' | 'wards' | 'ancient'
  icon: string
  runes: Qty[]
  desc: string
  xp: number
  /** attack spells */
  hit?: number
  element?: Element
  status?: [StatusId, number, number, chance: number]
  leech?: number
  /** curses and wards last for a while and are recast on their own */
  mods?: Mods
  foe?: Mods
  seconds?: number
  req?: Requirement
}
export interface Prayer {
  id: string
  name: string
  level: number
  icon: string
  desc: string
  mods: Mods
  /** faith spent each minute of battle */
  cost: number
  group?: string
}

// ---------------------------------------------------------------- world
export interface Region {
  id: string
  name: string
  no: number
  tag: string
  lore: string[]
  level: number
  req?: Requirement
  difficulty: 'Peaceful' | 'Mild' | 'Risky' | 'Dangerous' | 'Deadly' | 'Nightmare'
  /** position on the map art, in percent */
  at: [number, number]
  shops: string[]
  secrets: Secret[]
  colour: string
}
export interface Secret {
  id: string
  name: string
  survey: number
  text: string
  reward?: { items?: Qty[]; gold?: number; mods?: Mods; flag?: string; text?: string }
}
export interface Shop {
  id: string
  name: string
  keeper: string
  desc: string
  stock: { item: string; price: number; currency?: 'gold' | string; req?: Requirement; max?: number; upgrade?: string }[]
  /** a rotating shelf: n items picked afresh each day */
  rotating?: { n: number; pool: { item: string; price: number; n: number }[] }
}

export interface Dungeon {
  id: string
  name: string
  region: string
  level: number
  desc: string
  req?: Requirement
  key?: string
  waves: string[]
  chest: Drop[]
  xp: number
  first?: { items?: Qty[]; gold?: number }
  endless?: boolean
}
export interface Expedition {
  id: string
  name: string
  region: string
  hours: number
  cost: Qty[]
  desc: string
  drops: Drop[]
  rolls: number
  req?: Requirement
}

// ---------------------------------------------------------------- quests
export type QuestKind = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Grandmaster'
export type Objective =
  | { do: 'talk'; npc: string; lines: string[] }
  | { do: 'choice'; npc: string; lines: string[]; options: { text: string; reply: string; flag?: string; right?: boolean }[] }
  | { do: 'puzzle'; npc?: string; text: string; options: string[]; answer: number[]; hint: string }
  | { do: 'bring'; item: string; n: number; text?: string }
  | { do: 'act'; activity?: string; skill?: SkillId; n: number; text: string }
  | { do: 'kill'; monster?: string; family?: string; n: number; text?: string }
  | { do: 'level'; skill: SkillId; level: number }
  | { do: 'survey'; region: string; pct: number }
  | { do: 'dungeon'; dungeon: string; n: number }
  | { do: 'wear'; tag: string; text: string }
export interface Quest {
  id: string
  name: string
  kind: QuestKind
  line: 'main' | 'side' | 'skill' | 'faction' | 'hidden' | 'boss'
  region: string
  giver: string
  minutes: number
  blurb: string
  req?: Requirement
  steps: Objective[]
  reward: { gold?: number; xp?: [SkillId, number][]; items?: Qty[]; mods?: Mods; modText?: string; flag?: string; title?: string; pet?: string }
  outro: string
}

// ---------------------------------------------------------------- meta
export interface Achievement {
  id: string
  name: string
  text: string
  points: number
  group: 'Skilling' | 'Combat' | 'Exploration' | 'Collection' | 'Mastery' | 'Legacy'
  icon: string
  goal: number
  /** what is counted: read by engine/achievements.ts */
  stat: string
  title?: string
  hidden?: boolean
}
export interface Pet {
  id: string
  name: string
  rarity: Rarity
  icon: string
  source: string
  desc: string
  /** bonus at level 1; grows to five times as much at level 50 */
  mods: Mods
  from: { skill?: SkillId; monster?: string; quest?: string; dungeon?: string; season?: boolean; achievement?: string }
  odds?: number
  forms: [name: string, level: number][]
}
export interface Room {
  id: string
  name: string
  desc: string
  icon: string
  level: number
  tiers: { cost: Qty[]; gold: number; level: number; mods: Mods; text: string; name: string }[]
}
export interface Talent {
  id: string
  name: string
  path: 'warden' | 'artisan' | 'warlord'
  text: string
  max: number
  mods: Mods
  needs?: string
  at: [ring: number, slot: number]
  icon: string
  keystone?: boolean
}
