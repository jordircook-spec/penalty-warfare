/** The ladders that most equipment is built from. */
import type { Mods, Rarity, WeaponKind } from '../engine/types'

export interface Metal { id: string; name: string; level: number; rarity: Rarity; bar: string; set: Mods; setText: string; lore: string }
export const METALS: Metal[] = [
  { id: 'bronze', name: 'Bronze', level: 1, rarity: 'common', bar: 'bronze_bar', set: { 'xp.combat': 5 }, setText: '+5% combat experience', lore: 'Copper and tin, and the first thing every smith in the Vale learns to ruin.' },
  { id: 'iron', name: 'Iron', level: 10, rarity: 'common', bar: 'iron_bar', set: { 'dmg.melee': 4 }, setText: '+4% melee damage', lore: 'Plain, heavy and honest.' },
  { id: 'steel', name: 'Steel', level: 20, rarity: 'common', bar: 'steel_bar', set: { 'hp.pct': 6 }, setText: '+6% health', lore: 'Iron that has been argued with.' },
  { id: 'mithril', name: 'Mithril', level: 30, rarity: 'uncommon', bar: 'mithril_bar', set: { 'atkspeed': 4 }, setText: '+4% attack speed', lore: 'Half the weight of steel. It rings when it rains.' },
  { id: 'adamantite', name: 'Adamantite', level: 40, rarity: 'uncommon', bar: 'adamantite_bar', set: { dr: 4 }, setText: '4% damage reduction', lore: 'Green as deep water, and just as unwilling to move.' },
  { id: 'runic', name: 'Runic', level: 50, rarity: 'rare', bar: 'runic_bar', set: { 'acc.melee': 8 }, setText: '+8% melee accuracy', lore: 'The runes are not carved. They surface as the metal cools.' },
  { id: 'dragon', name: 'Dragon', level: 60, rarity: 'rare', bar: 'dragon_bar', set: { crit: 6 }, setText: '+6% critical chance', lore: 'Quenched in dragonstone dust. It never quite goes cold.' },
  { id: 'ancient', name: 'Ancient', level: 70, rarity: 'epic', bar: 'ancient_bar', set: { lifesteal: 3 }, setText: 'Heals 3% of the damage you deal', lore: 'Metal from before the Sundering. It remembers its old owners.' },
  { id: 'celestial', name: 'Celestial', level: 80, rarity: 'epic', bar: 'celestial_bar', set: { 'hp.pct': 10, regen: 40 }, setText: '+10% health and +40% regeneration', lore: 'Fell burning from a clear sky and was still singing when they found it.' },
  { id: 'abyssal', name: 'Abyssal', level: 90, rarity: 'legendary', bar: 'abyssal_bar', set: { 'dmg.melee': 10, dr: 5 }, setText: '+10% melee damage and 5% damage reduction', lore: 'Forged where the world is thin. Do not look at it for long.' },
]

export interface Wood { id: string; name: string; level: number; rarity: Rarity; lore: string }
export const WOODS: Wood[] = [
  { id: 'pine', name: 'Pine', level: 1, rarity: 'common', lore: 'Soft, sticky and everywhere.' },
  { id: 'oak', name: 'Oak', level: 15, rarity: 'common', lore: 'Slow to grow and slow to burn.' },
  { id: 'willow', name: 'Willow', level: 28, rarity: 'common', lore: 'Bends for anyone. Breaks for no one.' },
  { id: 'maple', name: 'Maple', level: 42, rarity: 'uncommon', lore: 'Gold in autumn, gold at market.' },
  { id: 'yew', name: 'Yew', level: 55, rarity: 'uncommon', lore: 'The best bows in the realm start as a yew nobody wanted cut.' },
  { id: 'magic', name: 'Magic', level: 68, rarity: 'rare', lore: 'Its leaves hum on still nights.' },
  { id: 'ancientwood', name: 'Ancient', level: 78, rarity: 'epic', lore: 'Older than the Sundering, and patient about it.' },
  { id: 'corrupted', name: 'Corrupted', level: 87, rarity: 'epic', lore: 'The Rift got into the roots. It grows faster at night.' },
  { id: 'world', name: 'World', level: 95, rarity: 'legendary', lore: 'A splinter of the tree the islands were hung from.' },
]

export interface Hide { id: string; name: string; level: number; rarity: Rarity; set: Mods; setText: string }
export const HIDES: Hide[] = [
  { id: 'leather', name: 'Leather', level: 1, rarity: 'common', set: { 'xp.ranged': 5 }, setText: '+5% Ranged experience' },
  { id: 'boarhide', name: 'Boarhide', level: 15, rarity: 'common', set: { 'acc.ranged': 5 }, setText: '+5% ranged accuracy' },
  { id: 'wolfhide', name: 'Wolfhide', level: 30, rarity: 'uncommon', set: { evade: 4 }, setText: '+4% chance to dodge' },
  { id: 'direhide', name: 'Direhide', level: 45, rarity: 'uncommon', set: { 'dmg.ranged': 6 }, setText: '+6% ranged damage' },
  { id: 'wyrmhide', name: 'Wyrmhide', level: 60, rarity: 'rare', set: { 'dmg.ranged': 6, crit: 3 }, setText: '+6% ranged damage and +3% critical chance' },
  { id: 'dragonhide', name: 'Dragonhide', level: 75, rarity: 'epic', set: { 'dmg.ranged': 8, dr: 4 }, setText: '+8% ranged damage and 4% damage reduction' },
  { id: 'voidhide', name: 'Voidhide', level: 90, rarity: 'legendary', set: { 'dmg.ranged': 12, evade: 6 }, setText: '+12% ranged damage and +6% chance to dodge' },
]

export interface Robe { id: string; name: string; level: number; rarity: Rarity; cloth: string; set: Mods; setText: string }
export const ROBES: Robe[] = [
  { id: 'apprentice', name: 'Apprentice', level: 1, rarity: 'common', cloth: 'linen', set: { 'xp.magic': 5 }, setText: '+5% Magic experience' },
  { id: 'acolyte', name: 'Acolyte', level: 15, rarity: 'common', cloth: 'linen', set: { 'rune.save': 8 }, setText: '8% chance to keep the runes of a spell' },
  { id: 'mystic', name: 'Mystic', level: 30, rarity: 'uncommon', cloth: 'silk', set: { 'dmg.magic': 5 }, setText: '+5% magic damage' },
  { id: 'runeweave', name: 'Runeweave', level: 50, rarity: 'rare', cloth: 'silk', set: { 'dmg.magic': 5, 'rune.save': 12 }, setText: '+5% magic damage, 12% chance to keep runes' },
  { id: 'starweave', name: 'Starweave', level: 70, rarity: 'epic', cloth: 'starcloth', set: { 'dmg.magic': 9, 'acc.magic': 6 }, setText: '+9% magic damage and +6% magic accuracy' },
  { id: 'voidweave', name: 'Voidweave', level: 90, rarity: 'legendary', cloth: 'voidcloth', set: { 'dmg.magic': 14, 'rune.save': 15 }, setText: '+14% magic damage, 15% chance to keep runes' },
]

export const GEMS = [
  { id: 'sapphire', name: 'Sapphire', level: 8, rarity: 'uncommon', value: 60 },
  { id: 'emerald', name: 'Emerald', level: 22, rarity: 'uncommon', value: 140 },
  { id: 'ruby', name: 'Ruby', level: 38, rarity: 'rare', value: 320 },
  { id: 'diamond', name: 'Diamond', level: 54, rarity: 'rare', value: 780 },
  { id: 'dragonstone', name: 'Dragonstone', level: 70, rarity: 'epic', value: 2200 },
  { id: 'voidstone', name: 'Voidstone', level: 88, rarity: 'legendary', value: 6800 },
] as const

/** Weapon families: how each one trades speed, accuracy and weight, and what makes it worth picking. */
export const WEAPONS: Record<string, { name: string; kind: WeaponKind; speed: number; acc: number; str: number; twoHand?: boolean; passive?: [string, number]; text: string; bars: number; plus: number; lore: string }> = {
  dagger: { name: 'Dagger', kind: 'dagger', speed: 1800, acc: 1.12, str: 0.7, passive: ['twin', 14], text: '14% chance to strike twice', bars: 1, plus: 0, lore: 'Quick, quiet and close.' },
  sword: { name: 'Longsword', kind: 'sword', speed: 2400, acc: 1.04, str: 1.1, passive: ['parry', 8], text: '8% chance to parry a blow entirely', bars: 2, plus: 2, lore: 'Good at everything, great at nothing, and never the wrong choice.' },
  scimitar: { name: 'Scimitar', kind: 'scimitar', speed: 2200, acc: 1, str: 0.98, passive: ['bleed', 18], text: '18% chance to open a bleeding wound', bars: 2, plus: 3, lore: 'The curve does the work.' },
  battleaxe: { name: 'Battleaxe', kind: 'battleaxe', speed: 3000, acc: 0.92, str: 1.34, passive: ['crit', 10], text: '+10% critical chance', bars: 3, plus: 5, lore: 'For arguments that have gone on long enough.' },
  warhammer: { name: 'Warhammer', kind: 'warhammer', speed: 3400, acc: 0.88, str: 1.58, passive: ['pierce', 25], text: 'Ignores 25% of armour', bars: 3, plus: 6, lore: 'Armour only decides what shape you end up.' },
  greatsword: { name: 'Greatsword', kind: 'greatsword', speed: 3600, acc: 1.05, str: 2.0, twoHand: true, passive: ['cleave', 20], text: '+20% damage to foes above half health', bars: 4, plus: 9, lore: 'Takes two hands and a good deal of room.' },
}

export const ARMOUR: Record<string, { name: string; slot: 'head' | 'body' | 'legs' | 'gloves' | 'boots' | 'shield'; share: number; bars: number; plus: number }> = {
  helm: { name: 'Helm', slot: 'head', share: 0.16, bars: 2, plus: 1 },
  boots: { name: 'Sabatons', slot: 'boots', share: 0.06, bars: 1, plus: 2 },
  gauntlets: { name: 'Gauntlets', slot: 'gloves', share: 0.06, bars: 1, plus: 3 },
  shield: { name: 'Shield', slot: 'shield', share: 0.2, bars: 3, plus: 4 },
  platelegs: { name: 'Platelegs', slot: 'legs', share: 0.22, bars: 3, plus: 7 },
  platebody: { name: 'Platebody', slot: 'body', share: 0.3, bars: 5, plus: 8 },
}

/** Weapon power and total armour at a given equipment level; everything in between is interpolated. */
export const power = (level: number) => 5 + level * 0.62 + level * level * 0.0058
export const guard = (level: number) => 14 + level * 1.5 + level * level * 0.0145
