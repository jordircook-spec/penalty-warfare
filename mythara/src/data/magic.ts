/** Spellbooks and prayers. */
import type { Element, Mods, Prayer, Qty, Requirement, Spell, StatusId } from '../engine/types'

export const SPELLS: Spell[] = []
const EL: [Element, string, [StatusId, number, number, number] | undefined, string][] = [
  ['gale', 'Gale', undefined, 'Fast and accurate'], ['tide', 'Tide', ['chill', 15, 5, 20], 'May chill the foe'], ['stone', 'Stone', ['weaken', 10, 6, 20], 'May weaken the foe'], ['ember', 'Ember', ['burn', 5, 6, 25], 'May set the foe alight'],
]
// five tiers of four elements: [name, catalyst rune, first level, step, hit, casting runes, needs a tome]
const TIERS: [string, string, number, number, number, number, Requirement?][] = [['Dart', 'wisp', 1, 4, 5, 1], ['Lance', 'strife', 17, 5, 13, 2], ['Orb', 'grave', 38, 5, 24, 3], ['Tempest', 'crimson', 58, 5, 37, 5, { flag: 'tome_of_storms' }], ['Cataclysm', 'astral', 79, 5, 54, 8]]
TIERS.forEach(([tn, cat, l0, step, hit, n, req], t) =>
  EL.forEach(([el, en, st, how], e) =>
    SPELLS.push({
      id: `${el}_${tn.toLowerCase()}`, name: `${en} ${tn}`, level: l0 + e * step, book: 'elements', element: el, icon: `spells/${el}_${t + 1}`, hit: hit + e * (1 + t), req,
      runes: [[`${el}_rune`, n], [`${cat}_rune`, 1]], xp: Math.round((6 + hit * 0.9 + e) * 10) / 10, status: st ? [st[0], st[1] * (st[0] === 'burn' ? 1 + t * 0.9 : 1 + t * 0.12), st[2], st[3]] : undefined,
      desc: `${how}.`,
    })))
const side = (book: Spell['book'], id: string, name: string, level: number, runes: Qty[], seconds: number, desc: string, more: Partial<Spell>) => SPELLS.push({ id, name, level, book, icon: `spells/${id}`, runes, desc, xp: 8 + level * 0.6, seconds, ...more })
const curse = (id: string, name: string, level: number, runes: Qty[], foe: Mods, desc: string, req?: Requirement) => side('curses', id, name, level, runes, 30, desc, { foe, req })
const ward = (id: string, name: string, level: number, runes: Qty[], mods: Mods, desc: string, req?: Requirement) => side('wards', id, name, level, runes, 60, desc, { mods, req })
const tc: Requirement = { flag: 'tome_of_curses' }, tw: Requirement = { flag: 'tome_of_wards' }, ta: Requirement = { flag: 'tome_of_ancients' }
curse('fumble', 'Fumble', 6, [['wisp_rune', 3], ['stone_rune', 3]], { 'acc.all': -8 }, 'The foe is 8% less accurate')
curse('wither', 'Wither', 22, [['strife_rune', 2], ['stone_rune', 4]], { 'dmg.all': -8 }, 'The foe deals 8% less damage')
curse('expose', 'Expose', 36, [['strife_rune', 3], ['tide_rune', 6]], { 'def.all': -15 }, 'The foe loses 15% of its defence')
curse('mire', 'Mire', 52, [['grave_rune', 3], ['tide_rune', 8]], { atkspeed: -12 }, 'The foe attacks 12% slower', tc)
curse('hollow', 'Hollow', 68, [['spirit_rune', 2], ['grave_rune', 4]], { 'dmg.all': -15 }, 'The foe deals 15% less damage', tc)
curse('doom', 'Doom', 84, [['astral_rune', 2], ['spirit_rune', 3]], { 'def.all': -25, 'dmg.all': -8 }, 'The foe loses 25% of its defence and deals 8% less damage', tc)
ward('mend', 'Mending Light', 12, [['verdant_rune', 1], ['tide_rune', 4]], { regen: 60 }, 'You regenerate 60% faster')
ward('stoneskin', 'Stoneskin', 28, [['verdant_rune', 2], ['stone_rune', 8]], { 'def.all': 10 }, '+10% defence')
ward('swiftness', 'Swiftness', 44, [['verdant_rune', 3], ['gale_rune', 10]], { atkspeed: 6 }, 'You attack 6% faster')
ward('thornmail', 'Briar Ward', 56, [['verdant_rune', 4], ['grave_rune', 2]], { thorns: 12 }, 'Attackers take 12% of the damage they deal', tw)
ward('aegis', 'Aegis', 72, [['spirit_rune', 2], ['verdant_rune', 5]], { dr: 7 }, '7% damage reduction', tw)
ward('starshield', 'Star Shield', 88, [['astral_rune', 3], ['spirit_rune', 2]], { dr: 6, 'hp.pct': 8, 'dmg.all': 5 }, '6% damage reduction, +8% health and +5% damage', tw)
const old = (id: string, name: string, level: number, hit: number, runes: Qty[], desc: string, more: Partial<Spell>) => SPELLS.push({ id, name, level, book: 'ancient', icon: `spells/${id}`, runes, desc, hit, xp: 8 + hit, req: ta, ...more })
old('blood_pact', 'Blood Pact', 62, 38, [['crimson_rune', 3], ['grave_rune', 2]], 'Heals you for 20% of the damage dealt', { leech: 20 })
old('soulfire', 'Soulfire', 70, 46, [['spirit_rune', 3], ['ember_rune', 10]], 'Likely to set the foe alight', { status: ['burn', 26, 8, 50] })
old('frozen_hour', 'Frozen Hour', 78, 52, [['spirit_rune', 3], ['tide_rune', 14]], 'Likely to chill, slowing the foe by 30%', { status: ['chill', 30, 6, 50] })
old('black_sun', 'Black Sun', 86, 64, [['astral_rune', 3], ['crimson_rune', 4]], 'Likely to curse: the foe takes 15% more damage', { status: ['curse', 15, 8, 45] })
old('devouring_dark', 'Devouring Dark', 92, 74, [['void_rune', 2], ['spirit_rune', 4]], 'Heals you for 25% of the damage dealt', { leech: 25 })
old('unmaking', 'Unmaking', 97, 90, [['void_rune', 4], ['astral_rune', 4]], 'The sentence that ends the page', { status: ['weaken', 25, 6, 40] })
export const SPELL = Object.fromEntries(SPELLS.map((s) => [s.id, s])) as Record<string, Spell>
export const BOOKS: { id: Spell['book']; name: string; text: string }[] = [
  { id: 'elements', name: 'Elements', text: 'Attack spells. Foes with an element take 25% more from the one that opposes it.' },
  { id: 'curses', name: 'Curses', text: 'Cast on the foe and kept up on their own while you have the runes. Works with any weapon.' },
  { id: 'wards', name: 'Wards', text: 'Cast on yourself and kept up on their own while you have the runes. Works with any weapon.' },
  { id: 'ancient', name: 'Ancient', text: 'Older than the Meridian. Powerful attack spells that need the Tome of the Ancients.' },
]
/** what each element is strong against */
export const OPPOSES: Record<Element, Element> = { tide: 'ember', ember: 'tide', gale: 'stone', stone: 'gale' }

const pr = (id: string, name: string, level: number, mods: Mods, cost: number, desc: string, group?: string): Prayer => ({ id, name, level, icon: `prayers/${id}`, desc, mods, cost, group })
export const PRAYERS: Prayer[] = [
  pr('keen_eye', 'Keen Eye', 1, { 'acc.all': 5 }, 3, '+5% accuracy', 'acc'),
  pr('stone_vow', 'Stone Vow', 5, { 'def.all': 8 }, 3, '+8% defence', 'def'),
  pr('burning_heart', 'Burning Heart', 10, { 'dmg.all': 4 }, 4, '+4% damage', 'dmg'),
  pr('gentle_rain', 'Gentle Rain', 16, { regen: 60 }, 4, '+60% regeneration'),
  pr('open_hand', 'Open Hand', 22, { rare: 4, 'gold.monster': 8 }, 5, '+4% rare find, +8% gold from monsters'),
  pr('hawk_vow', 'Vow of the Hawk', 28, { 'acc.all': 10 }, 7, '+10% accuracy', 'acc'),
  pr('iron_vow', 'Iron Vow', 34, { 'def.all': 14, dr: 2 }, 7, '+14% defence, 2% damage reduction', 'def'),
  pr('wrath', 'Wrath', 40, { 'dmg.all': 8 }, 9, '+8% damage', 'dmg'),
  pr('quickening', 'Quickening', 46, { atkspeed: 5 }, 10, 'You attack 5% faster'),
  pr('undying', 'Undying Flame', 52, { 'hp.pct': 8 }, 9, '+8% health'),
  pr('lantern', 'Lantern Vigil', 58, { 'dmg.slayer': 10, 'xp.slayer': 8 }, 11, '+10% damage and +8% Slayer experience on contracts'),
  pr('bulwark', 'Bulwark', 66, { dr: 7 }, 14, '7% damage reduction', 'def'),
  pr('fury', 'Righteous Fury', 74, { 'dmg.all': 13, 'acc.all': 6 }, 17, '+13% damage, +6% accuracy', 'dmg'),
  pr('communion', 'Communion', 82, { lifesteal: 4 }, 18, 'Heals 4% of the damage you deal'),
  pr('meridian', 'Light of the Meridian', 92, { 'dmg.all': 16, 'acc.all': 12, dr: 5 }, 26, '+16% damage, +12% accuracy, 5% damage reduction', 'dmg'),
]
export const PRAYER = Object.fromEntries(PRAYERS.map((p) => [p.id, p])) as Record<string, Prayer>
export const MAX_PRAYERS = 3
