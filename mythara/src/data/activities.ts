/** Everything you can set your character to do outside battle. One entry, one button, one timer. */
import type { Activity, Crop, Drop, Qty, SkillId } from '../engine/types'
import { ITEMS } from './items'
import { ARMOUR, GEMS, HIDES, METALS, ROBES, WEAPONS, WOODS } from './tiers'

/** Experience per hour a level deserves before any bonus. Every recipe's experience comes from this one line. */
export const hourly = (level: number) => 5200 + 620 * level + 4.2 * level * level
const xpAt = (level: number, ms: number, mult = 1) => Math.round(((hourly(level) * ms) / 3_600_000) * mult * 10) / 10

export const ACTIVITIES: Activity[] = []
type More = Partial<Omit<Activity, 'id' | 'skill' | 'name' | 'level' | 'ms'>> & { rate?: number }
function act(skill: SkillId, key: string, name: string, level: number, seconds: number, more: More) {
  const { rate = 1, ...rest } = more
  const ms = seconds * 1000
  const first = rest.outputs?.[0]?.[0]
  ACTIVITIES.push({ id: `${skill}.${key}`, skill, name, level, ms, xp: xpAt(level, ms, rate), icon: first ? ITEMS[first]?.icon ?? `items/${first}` : `items/${key}`, ...rest })
}
const d = (item: string, odds: number, min = 1, max = min, rare = odds >= 100): Drop => ({ item, min, max, odds, rare })

// ---------------------------------------------------------------- gathering
const TREES: [string, string, number, number, string, string][] = [
  ['pine', 'Pine', 1, 3, 'hearthmere', 'The Vale is mostly pines, with some space left for people.'], ['oak', 'Oak', 12, 4, 'hearthmere', 'Older than the village and just as stubborn.'], ['willow', 'Willow', 25, 5, 'whisperwood', 'They lean in when you talk.'],
  ['maple', 'Maple', 39, 6, 'whisperwood', 'The only thing in the Whisperwood that is not green.'], ['yew', 'Yew', 53, 8, 'gallowmoor', 'Planted over graves, to keep them shut.'], ['magic', 'Magic Tree', 67, 10, 'verdant', 'Its shadow falls the wrong way.'],
  ['ancientwood', 'Ancient Tree', 77, 12, 'shattered', 'It was a sapling in the first Empress’s garden.'], ['corrupted', 'Corrupted Tree', 86, 11, 'rift', 'It heals behind the axe.'], ['world', 'World Tree', 95, 16, 'skyreach', 'You are allowed the fallen branches.'],
]
for (const [id, name, lv, s, region, desc] of TREES)
  act('woodcutting', id, name, lv, s, { region, desc, icon: `items/tree_${id}`, outputs: [[`${id}_logs`, 1]], drops: [d('birds_nest', 90, 1, 1, true), ...(lv >= 77 ? [d('treasure_map_4', 9000), d('soulvine_seed', 600)] : lv >= 39 ? [d('treasure_map_2', 3000)] : [d('treasure_map_1', 1600)])] })

const ROCKS: [string, string, number, number, string][] = [
  ['copper_ore', 'Copper Vein', 1, 3, 'copperfang'], ['tin_ore', 'Tin Vein', 1, 3, 'copperfang'], ['rune_essence', 'Essence Quarry', 6, 2.4, 'copperfang'], ['iron_ore', 'Iron Vein', 10, 3.6, 'copperfang'], ['silver_ore', 'Silver Vein', 18, 4.2, 'copperfang'], ['coal', 'Coal Seam', 24, 4.2, 'barrows'],
  ['mithril_ore', 'Mithril Vein', 32, 5.4, 'highlands'], ['gold_ore', 'Gold Vein', 37, 5.4, 'sunscar'], ['adamantite_ore', 'Adamantite Vein', 43, 6.6, 'highlands'], ['pure_essence', 'Singing Quarry', 48, 3.6, 'sunscar'], ['runite_ore', 'Runite Vein', 55, 9, 'frostveil'], ['dragonstone_ore', 'Dragonstone Seam', 65, 11, 'cinderforge'],
  ['ancient_ore', 'Buried Avenue', 75, 13, 'shattered'], ['celestial_ore', 'Fallen Star', 84, 15, 'skyreach'], ['void_crystal', 'Void Crystal Growth', 92, 18, 'rift'],
]
for (const [id, name, lv, s, region] of ROCKS)
  act('mining', id, name, lv, s, { region: lv < 6 ? 'hearthmere' : region, desc: ITEMS[id].desc, outputs: [[id, 1]], special: 'gems', drops: lv < 6 ? [d('rough_sapphire', 260, 1, 1, true)] : lv < 30 ? [d('rough_sapphire', 150, 1, 1, true), d('rough_emerald', 320, 1, 1, true)] : lv < 60 ? [d('rough_emerald', 140, 1, 1, true), d('rough_ruby', 260, 1, 1, true), d('rough_diamond', 700, 1, 1, true)] : [d('rough_ruby', 120, 1, 1, true), d('rough_diamond', 260, 1, 1, true), d('rough_dragonstone', 900, 1, 1, true), ...(lv >= 84 ? [d('rough_voidstone', 1800)] : [])] })

const WATERS: [string, string, number, number, string, string][] = [
  ['shrimp', 'Miller’s Weir', 1, 3, 'hearthmere', 'Shallow, slow and full of shrimp.'], ['sardine', 'Harbour Wall', 8, 3.6, 'coast', 'Fish with your legs over the edge like everyone else.'], ['trout', 'Whisperwood Beck', 18, 4.5, 'whisperwood', 'Quiet water. The trout hear you coming.'], ['salmon', 'Drowned Causeway', 28, 5.4, 'barrows', 'They swim up through what used to be a gate.'],
  ['lobster', 'Lobster Pots', 38, 6.6, 'coast', 'Tilda lends you hers.'], ['swordfish', 'Outer Banks', 49, 7.8, 'coast', 'Bring a longer line.'], ['shark', 'Wreck of the Marrowbone', 61, 9.6, 'coast', 'They live in the hold now.'], ['anglerfish', 'Gloomdeep Lake', 72, 11.4, 'gloomdeep', 'Follow the light. No, the other light.'],
  ['elderfin', 'Sky Cistern', 83, 13.8, 'skyreach', 'A lake with no bottom, because it is hanging in the air.'], ['abyssmaw', 'The Tear', 93, 16.8, 'rift', 'You are not sure what the line is going down into.'],
]
for (const [id, name, lv, s, region, desc] of WATERS)
  act('fishing', id, name, lv, s, { region, desc, outputs: [[`raw_${id}`, 1]], drops: [lv < 28 ? d('treasure_map_1', 700) : lv < 61 ? d('treasure_map_2', 1100) : d('treasure_map_3', 1800), ...(lv >= 38 ? [d('drowned_compass', 9000)] : []), d('casket_1', lv < 40 ? 1500 : 700), ...(lv >= 61 ? [d('casket_3', 4500)] : [])] })

const FORAGE: [string, string, number, number, string, string, string][] = [
  ['berries', 'Hedgerows', 1, 3, 'hearthmere', 'Mind the thorns.', 'potato_seed'], ['flax', 'Flax Fields', 9, 3, 'hearthmere', 'Blue for a week, useful all year.', 'wheat_seed'], ['mushroom', 'Fallen Logs', 19, 4.2, 'whisperwood', 'If it is red with white spots, leave it for someone you dislike.', 'dawnleaf_seed'], ['honeycomb', 'Wild Hives', 30, 5.4, 'whisperwood', 'Move slowly. Hum.', 'silverthyme_seed'],
  ['silk_cocoon', 'Silk Hollow', 41, 6.6, 'gallowmoor', 'The moths left long ago. Probably.', 'emberwort_seed'], ['glowcap', 'Glowcap Terraces', 54, 8.4, 'gloomdeep', 'The only garden in Mythara that lights itself.', 'frostsage_seed'], ['moonpetal', 'Moonlit Clearings', 67, 10.2, 'verdant', 'They open when you look away.', 'nightbloom_seed'], ['starbloom', 'Hanging Meadows', 80, 12.6, 'skyreach', 'Reach up. Then further up.', 'dragonmoss_seed'], ['voidlotus', 'Edge of the Tear', 92, 15.6, 'rift', 'Do not step where the reflections are.', 'soulvine_seed'],
]
FORAGE.forEach(([id, name, lv, s, region, desc, seed], i) =>
  act('foraging', id, name, lv, s, { region, desc, outputs: [[id, 1, lv < 20 ? 3 : 2]], special: 'seeds', drops: [d(seed, 26, 1, 2), ...(id === 'honeycomb' ? [d('pumpkin_seed', 30, 1, 3)] : []), ...(i < 7 ? [d(['oak_sapling', 'apple_sapling', 'willow_sapling', 'maple_sapling', 'sunfruit_sapling', 'yew_sapling', 'magic_sapling'][i], 160, 1, 1, true)] : [d('starfruit_sapling', 190)])] }))

const GAME: [string, string, number, number, string, string, [string, number, number?][], Drop[], string][] = [
  ['rabbit', 'Vale Rabbit', 1, 4, 'hearthmere', 'Quick, but not especially bright.', [['raw_meat', 1], ['pelt_leather', 1]], [d('bones', 2)], 'pets/hunt_rabbit'],
  ['pheasant', 'Copper Pheasant', 9, 4.5, 'hearthmere', 'Loud, vain and well feathered.', [['feather', 6, 12], ['raw_meat', 1]], [d('bones', 2)], 'pets/hunt_pheasant'],
  ['boar', 'Thicket Boar', 20, 5.6, 'whisperwood', 'It hunts back.', [['pelt_boarhide', 1], ['raw_meat', 1, 2]], [d('beast_fang', 6), d('bones', 2)], 'pets/hunt_boar'],
  ['stag', 'Highland Stag', 32, 7, 'highlands', 'It has seen you already.', [['raw_meat', 2, 3], ['pelt_leather', 2]], [d('big_bones', 3), d('beast_fang', 10)], 'pets/hunt_stag'],
  ['silverfox', 'Silver Fox', 43, 8, 'frostveil', 'Follow the only tracks that stop.', [['pelt_wolfhide', 1]], [d('beast_fang', 5), d('silver_ore', 6)], 'pets/hunt_silverfox'],
  ['direbear', 'Dire Bear', 55, 10, 'frostveil', 'Bring a friend you can outrun.', [['pelt_direhide', 1], ['raw_meat', 3, 5]], [d('big_bones', 2), d('beast_fang', 3)], 'pets/hunt_direbear'],
  ['salamander', 'Cinder Salamander', 67, 12, 'cinderforge', 'Use tongs.', [['pelt_wyrmhide', 1]], [d('ember_core', 14), d('demon_ashes', 9)], 'pets/hunt_salamander'],
  ['cloudray', 'Cloud Ray', 80, 14, 'skyreach', 'It thinks the sky is a sea. It may be right.', [['pelt_dragonhide', 1]], [d('storm_core', 14), d('star_fragment', 40)], 'pets/hunt_cloudray'],
  ['riftstalker', 'Rift Stalker', 91, 17, 'rift', 'Set the trap where it was, not where it is.', [['pelt_voidhide', 1]], [d('void_shard', 12)], 'pets/hunt_riftstalker'],
]
for (const [id, name, lv, s, region, desc, outputs, drops, icon] of GAME)
  act('hunter', id, name, lv, s, { region, desc, outputs, drops, icon, success: [62, 0.9], fail: { text: 'It got away.' }, rate: 1.35 })

const DIGS: [string, string, number, number, string, string, number][] = [
  ['barrow', 'The Sunken Barrows', 5, 6, 'barrows', 'Kings, mostly, and the things they could not leave behind.', 0], ['coast', 'Old Harbour', 20, 7.5, 'coast', 'The sea took it in one night and gives it back in pieces.', 3], ['desert', 'Avenue of the Sun', 42, 9.5, 'sunscar', 'Sweep. Sweep. Sweep. Gold.', 6], ['frost', 'The Ice Halls', 58, 11.5, 'frostveil', 'Everything here was put away carefully.', 9], ['city', 'The Drowned Library', 76, 14, 'shattered', 'Quill weeps openly when you describe it.', 12], ['sky', 'Observatory Ruins', 90, 17, 'skyreach', 'Somebody was watching the Sundering when it happened.', 15],
]
DIGS.forEach(([id, name, lv, s, region, desc, r], i) =>
  act('archaeology', id, name, lv, s, { region, desc, icon: `items/relic_${r + 1}`, outputs: i < 2 ? [['rune_essence', 2, 4]] : [['pure_essence', 1, 3]], gold: [4 + lv, 12 + lv * 3], drops: [d(`relic_${r + 1}`, 220 + i * 40), d(`relic_${r + 2}`, 360 + i * 60), d(`relic_${r + 3}`, 900 + i * 180), d(i < 2 ? 'bones' : 'ancient_bones', 8), ...(i === 2 ? [d('sun_key', 260), d('ancient_cog', 60)] : i === 4 ? [d('ancient_cog', 14), d('hour_key', 420), d('tome_of_ancients', 4000)] : [])] }))

const MARKS: [string, string, number, number, string, string, string, [number, number], Drop[]][] = [
  ['apprentice', 'Miller’s Apprentice', 1, 3, 'hearthmere', 'Asleep more often than not.', 'items/wheat', [3, 9], [d('wheat', 3, 1, 3), d('potato_seed', 8, 1, 3), d('bread', 14)]],
  ['dockhand', 'Dockhand', 13, 3, 'coast', 'Big pockets. Big fists.', 'monsters/corsair', [10, 26], [d('raw_sardine', 4, 1, 3), d('shrimp', 6, 2, 4), d('treasure_map_1', 260)]],
  ['merchant', 'Travelling Merchant', 26, 3, 'copperfang', 'He counts it every night. He will notice.', 'items/gold', [28, 64], [d('silver_ore', 9), d('rough_sapphire', 40), d('linen', 8, 1, 2)]],
  ['graverobber', 'Barrow Robber', 38, 3, 'barrows', 'It is only stealing it on.', 'items/relic_1', [54, 120], [d('big_bones', 5), d('rough_emerald', 40), d('crypt_key', 220)]],
  ['bandit', 'Moor Bandit', 50, 3, 'gallowmoor', 'Professional courtesy does not apply.', 'monsters/moor_bandit', [95, 210], [d('coal', 4, 2, 5), d('rough_ruby', 50), d('treasure_map_2', 200)]],
  ['jarlsman', 'Jarl’s Quartermaster', 63, 3, 'frostveil', 'Keys on the left. Dagger on the right.', 'items/mithril_battleaxe', [170, 340], [d('mithril_bar', 9), d('rough_diamond', 90), d('salmon', 5, 2, 4)]],
  ['priest', 'Sun Priest', 76, 3, 'sunscar', 'Blessed are the light-fingered.', 'monsters/sun_priest', [290, 560], [d('gold_bar', 7), d('sun_key', 240), d('treasure_map_3', 260)]],
  ['magister', 'Court Magister', 88, 3, 'shattered', 'She has been dead for three centuries and still checks her purse.', 'monsters/court_magister', [480, 940], [d('astral_rune', 5, 3, 9), d('rough_dragonstone', 110), d('hour_key', 300), d('treasure_map_4', 700)]],
]
for (const [id, name, lv, s, region, desc, icon, gold, drops] of MARKS)
  act('thieving', id, name, lv, s, { region, desc, icon, gold, drops, success: [55, 0.85], fail: { stunMs: 3000, damage: 6 + lv * 1.6, text: 'Caught!' }, rate: 1.5 })

// ---------------------------------------------------------------- cartography
export const SURVEYS: [string, string, number, number][] = [
  ['hearthmere', 'Hearthmere Vale', 1, 6], ['whisperwood', 'Whisperwood', 6, 7], ['copperfang', 'Copperfang Hills', 12, 7], ['coast', 'Saltmarrow Coast', 18, 8], ['barrows', 'The Drowned Barrows', 26, 8], ['gallowmoor', 'Gallowmoor', 34, 9], ['highlands', 'Stonewake Highlands', 41, 9], ['sunscar', 'Sunscar Expanse', 48, 10], ['frostveil', 'Frostveil Reach', 55, 10],
  ['verdant', 'The Verdant Maw', 61, 11], ['gloomdeep', 'Gloomdeep', 67, 11], ['cinderforge', 'Cinderforge Caldera', 73, 12], ['shattered', 'The Shattered City', 80, 12], ['skyreach', 'Skyreach Isles', 87, 13], ['rift', 'The Abyssal Rift', 94, 14],
]
for (const [id, name, lv, s] of SURVEYS)
  act('cartography', id, `Survey ${name}`, lv, s, { region: id, survey: id, desc: 'Fills in the map and uncovers whatever is hidden there.', icon: `regions/${id}`, special: 'maps', drops: [lv < 26 ? d('treasure_map_1', 60, 1, 1, true) : lv < 55 ? d('treasure_map_2', 80, 1, 1, true) : lv < 80 ? d('treasure_map_3', 110) : d('treasure_map_4', 260)], rate: 1.2 })
;([[1, 10, 20], [2, 32, 30], [3, 58, 45], [4, 84, 60]] as const).forEach(([n, lv, s]) =>
  act('cartography', `follow_${n}`, `Follow a ${ITEMS[`treasure_map_${n}`].name}`, lv, s, { group: 'Treasure', desc: 'Pace it out, dig it up.', inputs: [[`treasure_map_${n}`, 1]], outputs: [[`casket_${n}`, 1]], rate: 3.2 }))

// ---------------------------------------------------------------- firemaking and cooking
WOODS.forEach((w, i) => {
  const lv = [1, 14, 27, 41, 55, 69, 79, 88, 96][i]
  act('firemaking', w.id, `Burn ${w.name} Logs`, lv, [2.4, 2.8, 3.2, 3.8, 4.6, 5.6, 6.6, 6.6, 8.4][i], { icon: `items/${w.id}_logs`, inputs: [[`${w.id}_logs`, 1]], outputs: [['ash', 1]], drops: [d('charcoal', [6, 5, 4, 4, 3, 3, 2, 2, 2][i], 1, 1, false), ...(i >= 5 ? [d('ember_core', 160)] : [])], special: `hearth:${2 + i * 0.5}`, desc: `Feeds your Hearthfire: +${2 + i * 0.5}% experience in everything while it lasts.`, rate: 2.1 })
})
const CATCH: [string, number, number][] = [['shrimp', 1, 2.4], ['sardine', 8, 2.4], ['trout', 18, 2.8], ['salmon', 28, 3], ['lobster', 38, 3.4], ['swordfish', 49, 3.8], ['shark', 61, 4.4], ['anglerfish', 72, 5], ['elderfin', 83, 5.6], ['abyssmaw', 93, 6.4]]
for (const [id, lv, s] of CATCH) act('cooking', id, ITEMS[id].name, lv, s, { group: 'Grill', inputs: [[`raw_${id}`, 1]], outputs: [[id, 1]], success: [68, 1.2], fail: { item: 'ash', text: 'Burnt.' }, rate: 1.8 })
act('cooking', 'roast_meat', 'Roast Meat', 3, 2.4, { group: 'Grill', inputs: [['raw_meat', 1]], outputs: [['roast_meat', 1]], success: [70, 1.2], fail: { item: 'ash', text: 'Burnt.' }, rate: 1.7 })
const DISHES: [string, number, number, Qty[], [string, number]?][] = [
  ['bread', 5, 3, [['wheat', 2]]], ['berry_pie', 14, 4, [['berries', 6], ['wheat', 2]]], ['mushroom_stew', 23, 4.6, [['mushroom', 3], ['potato', 3]]], ['vegetable_soup', 33, 5.2, [['carrot', 3], ['cabbage', 2], ['tomato', 2]]], ['hunters_pie', 42, 6, [['raw_meat', 5], ['wheat', 3], ['mushroom', 3]]], ['fish_stew', 50, 6.6, [['raw_salmon', 2], ['raw_lobster', 1], ['potato', 4]]], ['honey_cake', 57, 7.2, [['honeycomb', 4], ['wheat', 4], ['strawberry', 2]]],
  ['sunfruit_tart', 65, 8, [['sunfruit', 2], ['wheat', 4], ['honeycomb', 2]]], ['dragonfire_curry', 74, 9, [['tomato', 6], ['emberwort', 2], ['raw_swordfish', 2], ['pumpkin', 2]]], ['starfruit_cake', 81, 10, [['starfruit', 2], ['honeycomb', 4], ['wheat', 6]]], ['void_broth', 88, 11, [['voidlotus', 1], ['glowcap', 4], ['raw_abyssmaw', 1]]],
  ['heroes_feast', 85, 14, [['raw_shark', 2], ['raw_meat', 8], ['melon', 2], ['bread', 4], ['dragonmoss', 1]], ['cooking.dragonfire_curry', 40]], ['eternal_feast', 95, 18, [['raw_elderfin', 2], ['starfruit', 3], ['voidlotus', 2], ['heroes_feast', 1], ['star_fragment', 1]], ['cooking.heroes_feast', 50]],
]
for (const [id, lv, s, inputs, m] of DISHES) act('cooking', id, ITEMS[id].name, lv, s, { group: m ? 'Secret recipes' : 'Kitchen', inputs, outputs: [[id, 1]], success: [72, 1.1], fail: { item: 'ash', text: 'Ruined.' }, req: m ? { mastery: m } : undefined, rate: 2.2 })

// ---------------------------------------------------------------- smithing
const SMELT: [string, number, number, Qty[]][] = [
  ['bronze_bar', 1, 2.4, [['copper_ore', 1], ['tin_ore', 1]]], ['iron_bar', 10, 2.8, [['iron_ore', 1]]], ['silver_bar', 18, 3, [['silver_ore', 1]]], ['steel_bar', 20, 3.2, [['iron_ore', 1], ['coal', 1]]], ['mithril_bar', 30, 3.6, [['mithril_ore', 1], ['coal', 2]]], ['gold_bar', 36, 3.6, [['gold_ore', 1]]], ['adamantite_bar', 40, 4.2, [['adamantite_ore', 1], ['coal', 3]]],
  ['runic_bar', 50, 5, [['runite_ore', 1], ['coal', 4], ['rune_essence', 10]]], ['dragon_bar', 60, 6, [['dragonstone_ore', 1], ['coal', 5], ['steel_bar', 1]]], ['ancient_bar', 70, 7, [['ancient_ore', 1], ['coal', 6], ['gold_bar', 1]]], ['celestial_bar', 80, 8, [['celestial_ore', 1], ['silver_bar', 2], ['mithril_bar', 1]]], ['abyssal_bar', 90, 9.5, [['void_crystal', 1], ['dragon_bar', 1], ['coal', 8]]],
]
for (const [id, lv, s, inputs] of SMELT) act('smithing', id, ITEMS[id].name, lv, s, { group: 'Smelting', inputs, outputs: [[id, 1]], rate: 1.7 })
act('smithing', 'folded_steel', 'Folded Steel', 35, 6, { group: 'Secret techniques', inputs: [['iron_ore', 2], ['coal', 1]], outputs: [['steel_bar', 3]], req: { mastery: ['smithing.steel_bar', 40] }, desc: 'Three bars from ore for two. Old Bram pretends not to be impressed.', rate: 1.9 })
act('smithing', 'star_iron', 'Star Alloy', 88, 15, { group: 'Secret techniques', inputs: [['celestial_ore', 1], ['star_fragment', 1], ['silver_bar', 2]], outputs: [['celestial_bar', 3]], req: { mastery: ['smithing.celestial_bar', 50] }, desc: 'The star does most of the work.', rate: 2.1 })
act('smithing', 'nails', 'Nails', 4, 2.4, { group: 'Smelting', inputs: [['iron_bar', 1]], outputs: [['nails', 12]], rate: 1.7 })
for (const m of METALS) {
  const i = METALS.indexOf(m)
  const per = 2.6 + i * 0.35
  const g = m.name
  const put = (k: string, plus: number, bars: number, n = 1) => act('smithing', `${m.id}_${k}`, ITEMS[`${m.id}_${k}`].name, Math.min(99, m.level + plus), Math.round((per + bars * 0.5) * 10) / 10, { group: g, inputs: [[m.bar, bars], ...(i >= 7 && bars >= 3 ? [[['ancient_cog', 'star_fragment', 'void_shard'][i - 7], 1] as Qty] : [])], outputs: [[`${m.id}_${k}`, n]], rate: 1.6 + bars * 0.12 })
  put('dagger', 0, 1)
  put('axe', 1, 2)
  put('pickaxe', 1, 2)
  for (const [k, a] of Object.entries(ARMOUR)) put(k, a.plus, a.bars)
  for (const [k, w] of Object.entries(WEAPONS)) if (k !== 'dagger') put(k, w.plus, w.bars)
}

// ---------------------------------------------------------------- fletching
act('fletching', 'arrow_shaft', 'Arrow Shafts', 1, 2, { group: 'Arrows', inputs: [['pine_logs', 1]], outputs: [['arrow_shaft', 15]], rate: 1.5 })
METALS.forEach((m, i) => act('fletching', `${m.id}_arrow`, ITEMS[`${m.id}_arrow`].name + 's', Math.min(97, m.level + 2), 2.4 + i * 0.2, { group: 'Arrows', inputs: [['arrow_shaft', 15], ['feather', 15], [m.bar, 1]], outputs: [[`${m.id}_arrow`, 15]], rate: 1.9 }))
WOODS.forEach((w, i) => {
  const lv = [2, 13, 26, 40, 52, 64, 75, 85, 95][i]
  act('fletching', `${w.id}_shortbow`, ITEMS[`${w.id}_shortbow`].name, lv, 3 + i * 0.6, { group: 'Bows', inputs: [[`${w.id}_logs`, 2], ['bowstring', 1]], outputs: [[`${w.id}_shortbow`, 1]], rate: 1.9 })
  act('fletching', `${w.id}_longbow`, ITEMS[`${w.id}_longbow`].name, Math.min(99, lv + 4), 3.6 + i * 0.7, { group: 'Bows', inputs: [[`${w.id}_logs`, 3], ['bowstring', 1], ...(i >= 6 ? [[['star_fragment', 'void_shard', 'star_fragment'][i - 6], 1] as Qty] : [])], outputs: [[`${w.id}_longbow`, 1]], rate: 2 })
})
const STAFFS: [string, number, number, Qty[]][] = [
  ['apprentice_staff', 3, 3, [['pine_logs', 2], ['rough_sapphire', 1]]], ['gale_staff', 12, 4, [['oak_logs', 3], ['gale_rune', 60], ['sapphire', 1]]], ['tide_staff', 16, 4, [['oak_logs', 3], ['tide_rune', 60], ['sapphire', 1]]], ['stone_staff', 20, 4, [['oak_logs', 3], ['stone_rune', 60], ['emerald', 1]]], ['ember_staff', 24, 4, [['oak_logs', 3], ['ember_rune', 60], ['ruby', 1]]],
  ['mystic_staff', 37, 5, [['maple_logs', 4], ['wisp_rune', 120], ['ruby', 1]]], ['runeweave_staff', 54, 7, [['yew_logs', 5], ['grave_rune', 120], ['diamond', 2]]], ['starweave_staff', 74, 9, [['ancientwood_logs', 5], ['astral_rune', 120], ['star_fragment', 3]]], ['voidweave_staff', 92, 12, [['world_logs', 5], ['void_rune', 160], ['voidstone', 1]]],
]
for (const [id, lv, s, inputs] of STAFFS) act('fletching', id, ITEMS[id].name, lv, s, { group: 'Staves and rods', inputs, outputs: [[id, 1]], rate: 2.1 })
for (const [id, lv, inputs] of [['willow_rod', 27, [['willow_logs', 6], ['bowstring', 2], ['steel_bar', 1]]], ['yew_rod', 53, [['yew_logs', 8], ['bowstring', 3], ['adamantite_bar', 2]]], ['ancientwood_rod', 76, [['ancientwood_logs', 10], ['silk', 4], ['ancient_bar', 2]]], ['world_rod', 96, [['world_logs', 12], ['voidcloth', 2], ['celestial_bar', 4]]]] as [string, number, Qty[]][])
  act('fletching', id, ITEMS[id].name, lv, 8, { group: 'Staves and rods', inputs, outputs: [[id, 1]], rate: 2.1 })

// ---------------------------------------------------------------- crafting
act('crafting', 'vial', 'Glass Vials', 1, 2.4, { group: 'Materials', inputs: [['ash', 1]], outputs: [['vial', 2]], rate: 1.5 })
act('crafting', 'bowstring', 'Bowstring', 2, 2.4, { group: 'Materials', inputs: [['flax', 2]], outputs: [['bowstring', 1]], rate: 1.6 })
act('crafting', 'linen', 'Linen', 7, 2.8, { group: 'Materials', inputs: [['flax', 4]], outputs: [['linen', 1]], rate: 1.7 })
act('crafting', 'silk', 'Silk', 34, 3.8, { group: 'Materials', inputs: [['silk_cocoon', 2]], outputs: [['silk', 1]], rate: 1.8 })
act('crafting', 'spun_silk', 'Spin Spider Silk', 44, 4, { group: 'Materials', inputs: [['spider_silk', 2]], outputs: [['silk', 2]], rate: 1.9 })
act('crafting', 'starcloth', 'Starcloth', 68, 6, { group: 'Materials', inputs: [['silk', 2], ['star_fragment', 1]], outputs: [['starcloth', 2]], rate: 1.9 })
act('crafting', 'voidcloth', 'Voidcloth', 86, 8, { group: 'Materials', inputs: [['silk', 3], ['void_shard', 1], ['ectoplasm', 3]], outputs: [['voidcloth', 2]], rate: 2 })
HIDES.forEach((h, i) => ([['vambraces', 1, 0], ['boots', 1, 1], ['cowl', 1, 2], ['chaps', 2, 4], ['body', 3, 6]] as const).forEach(([k, n, plus]) =>
  act('crafting', `${h.id}_${k}`, ITEMS[`${h.id}_${k}`].name, Math.min(99, h.level + plus), Math.round((2.8 + i * 0.5 + n * 0.5) * 10) / 10, { group: 'Hide armour', inputs: [[`pelt_${h.id}`, n + 1], [i < 2 ? 'linen' : i < 5 ? 'silk' : 'starcloth', 1]], outputs: [[`${h.id}_${k}`, 1]], rate: 1.9 })))
ROBES.forEach((r, i) => ([['hood', 2, 0], ['skirt', 3, 3], ['robe', 4, 5]] as const).forEach(([k, n, plus]) =>
  act('crafting', `${r.id}_${k}`, ITEMS[`${r.id}_${k}`].name, Math.min(99, r.level + plus + 1), Math.round((3 + i * 0.6 + n * 0.4) * 10) / 10, { group: 'Robes', inputs: [[r.cloth, n], [['wisp_rune', 'wisp_rune', 'strife_rune', 'grave_rune', 'astral_rune', 'void_rune'][i], 20 + i * 10]], outputs: [[`${r.id}_${k}`, 1]], rate: 1.95 })))
for (const g of GEMS) act('crafting', g.id, `Cut ${g.name}`, g.level, 2.6 + g.level * 0.02, { group: 'Gems', inputs: [[`rough_${g.id}`, 1]], outputs: [[g.id, 1]], rate: 2.4 })
act('crafting', 'gold_ring', 'Gold Ring', 5, 3, { group: 'Jewellery', inputs: [['gold_bar', 1]], outputs: [['gold_ring', 1]], rate: 1.9 })
act('crafting', 'gold_amulet', 'Gold Amulet', 8, 3.2, { group: 'Jewellery', inputs: [['gold_bar', 1], ['bowstring', 1]], outputs: [['gold_amulet', 1]], rate: 1.9 })
for (const g of GEMS) {
  act('crafting', `${g.id}_ring`, `${g.name} Ring`, Math.min(99, g.level + 5), 4 + g.level * 0.04, { group: 'Jewellery', inputs: [['gold_ring', 1], [g.id, 1]], outputs: [[`${g.id}_ring`, 1]], rate: 2.2 })
  act('crafting', `${g.id}_amulet`, `${g.name} Amulet`, Math.min(99, g.level + 9), 4.4 + g.level * 0.04, { group: 'Jewellery', inputs: [['gold_amulet', 1], [g.id, 1]], outputs: [[`${g.id}_amulet`, 1]], rate: 2.3 })
}
act('crafting', 'moonsilk_mantle', 'Moonsilk Mantle', 62, 20, { group: 'Secret patterns', inputs: [['silk', 20], ['moonpetal', 10], ['diamond', 1]], outputs: [['moonsilk_mantle', 1]], req: { mastery: ['crafting.silk', 60] }, rate: 2.4 })

// ---------------------------------------------------------------- herblore
const BREWS: [string, number, number, Qty[], [string, number]?][] = [
  ['attack_potion', 3, 3, [['dawnleaf', 2], ['berries', 3]]], ['healing_draught', 9, 3.2, [['dawnleaf', 2], ['honeycomb', 1]]], ['strength_potion', 15, 3.4, [['bitterroot', 2], ['beast_fang', 1]]], ['antivenom', 20, 3.4, [['bitterroot', 2], ['slime_gel', 1]]], ['defence_potion', 26, 3.8, [['silverthyme', 2], ['iron_ore', 2]]], ['gatherers_tonic', 32, 4, [['silverthyme', 2], ['mushroom', 3]]], ['ranged_potion', 38, 4.2, [['emberwort', 2], ['feather', 30]]], ['magic_potion', 42, 4.2, [['emberwort', 2], ['ectoplasm', 1]]],
  ['prayer_potion', 47, 4.6, [['frostsage', 2], ['big_bones', 1]]], ['haste_potion', 53, 4.8, [['frostsage', 2], ['glowcap', 2]]], ['emberward', 58, 5, [['nightbloom', 1], ['frost_core', 1]]], ['scholars_elixir', 63, 5.6, [['nightbloom', 2], ['moonpetal', 1]]], ['slayers_brew', 68, 5.8, [['nightbloom', 2], ['troll_heart', 1]]], ['luck_potion', 74, 6.4, [['dragonmoss', 2], ['starbloom', 1]]], ['warlords_elixir', 80, 7, [['dragonmoss', 2], ['demon_horn', 1], ['dragon_scale', 1]]], ['archons_elixir', 84, 7.4, [['soulvine', 1], ['storm_core', 1], ['star_fragment', 1]]],
  ['bossbane', 91, 9, [['soulvine', 2], ['void_shard', 1], ['venom_vial', 2]]], ['elixir_of_eternity', 97, 14, [['soulvine', 3], ['voidlotus', 2], ['star_fragment', 2], ['scholars_elixir', 1]], ['herblore.luck_potion', 60]],
]
for (const [id, lv, s, inputs, m] of BREWS) act('herblore', id, ITEMS[id].name, lv, s, { group: m ? 'Secret recipes' : lv < 45 ? 'Tonics' : 'Elixirs', desc: ITEMS[id].desc, inputs: [['vial', 1], ...inputs], outputs: [[id, 1]], req: m ? { mastery: m } : undefined, rate: 2.3 })
act('herblore', 'compost', 'Compost', 1, 2.4, { group: 'Garden', inputs: [['ash', 2], ['berries', 2]], outputs: [['compost', 2]], rate: 1.5 })
act('herblore', 'rich_compost', 'Rich Compost', 30, 3.6, { group: 'Garden', inputs: [['compost', 2], ['mushroom', 2]], outputs: [['rich_compost', 1]], rate: 1.8 })
act('herblore', 'venom_vial', 'Milk Venom', 40, 3.6, { group: 'Garden', inputs: [['vial', 1], ['beast_fang', 2]], outputs: [['venom_vial', 1]], rate: 1.9 })

// ---------------------------------------------------------------- runecrafting
const BIND: [string, number, number, boolean, number][] = [['gale', 1, 2, false, 2], ['wisp', 4, 2, false, 2], ['tide', 8, 2.2, false, 2], ['stone', 14, 2.2, false, 2], ['ember', 20, 2.4, false, 2], ['strife', 29, 2.8, false, 2], ['verdant', 38, 3, true, 2], ['grave', 47, 3.2, true, 2], ['crimson', 58, 3.6, true, 2], ['spirit', 68, 4, true, 2], ['astral', 78, 4.6, true, 2], ['void', 90, 5.4, true, 2]]
for (const [id, lv, s, pure, n] of BIND) act('runecrafting', id, ITEMS[`${id}_rune`].name + 's', lv, s, { inputs: [[pure ? 'pure_essence' : 'rune_essence', 1], ...(id === 'void' ? [['void_shard', 1] as Qty] : [])], outputs: [[`${id}_rune`, id === 'void' ? 24 : n]], special: 'runes', desc: `${ITEMS[`${id}_rune`].desc} You bind one more for every 25 levels above ${lv}.`, rate: 1.75 })

// ---------------------------------------------------------------- construction
for (const [w, lv, s, gold] of [['pine', 1, 2.4, 3], ['oak', 16, 3, 8], ['maple', 43, 4, 26], ['magic', 69, 5.4, 90]] as const)
  act('construction', `${w}_plank`, ITEMS[`${w}_plank`].name + 's', lv, s, { group: 'Sawmill', inputs: [[`${w}_logs`, 1]], outputs: [[`${w}_plank`, 1]], gold: [-gold, -gold], rate: 1.6 })
const BUILD: [string, string, number, number, Qty[], [number, number], string][] = [
  ['stool', 'Milking Stools', 3, 4, [['pine_plank', 2], ['nails', 2]], [44, 60], 'Three legs, so it never wobbles.'], ['table', 'Oak Tables', 20, 5.4, [['oak_plank', 3], ['nails', 4]], [165, 215], 'Every inn in the Vale wants one.'], ['bed', 'Feather Beds', 35, 6.4, [['oak_plank', 4], ['linen', 2], ['feather', 20]], [330, 420], 'Tested personally. For several hours.'], ['dresser', 'Maple Dressers', 48, 7.6, [['maple_plank', 4], ['nails', 6]], [720, 900], 'With one drawer that always sticks. Tradition.'],
  ['throne', 'Carved Thrones', 64, 10, [['maple_plank', 6], ['gold_bar', 2], ['silk', 2]], [1500, 1900], 'Three jarls are bidding. None of them knows about the others.'], ['orrery', 'Magic Orreries', 82, 14, [['magic_plank', 4], ['ancient_cog', 1], ['silver_bar', 4]], [3700, 4600], 'The planets are where they were before the Sundering.'],
]
for (const [id, name, lv, s, inputs, gold, desc] of BUILD) act('construction', id, name, lv, s, { group: 'Commissions', inputs, gold, desc, icon: `items/${inputs[0][0]}`, rate: 2.2 })

// ---------------------------------------------------------------- prayer
for (const id of ['bones', 'big_bones', 'ancient_bones', 'demon_ashes', 'dragon_bones']) {
  const b = ITEMS[id]
  ACTIVITIES.push({ id: `prayer.${id}`, skill: 'prayer', name: `Lay ${b.name} to Rest`, level: 1, ms: 1800, xp: b.bones!, icon: b.icon, inputs: [[id, 1]], special: `faith:${Math.max(1, Math.round(b.bones! / 5))}`, desc: `${b.bones} experience and ${Math.max(1, Math.round(b.bones! / 5))} faith each.` })
}

export const ACTIVITY = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a])) as Record<string, Activity>
export const BY_SKILL = ACTIVITIES.reduce<Record<string, Activity[]>>((m, a) => ((m[a.skill] ??= []).push(a), m), {})
for (const list of Object.values(BY_SKILL)) list.sort((a, b) => a.level - b.level)

// ---------------------------------------------------------------- farming
const farmXp = (level: number, minutes: number, mult: number) => Math.round((hourly(level) * minutes * mult) / 60)
const crop = (id: string, name: string, kind: Crop['kind'], level: number, minutes: number, y: [string, number, number], disease: number, seed: string, icon: string, extra?: Drop[]): Crop => {
  const m = { allotment: 0.3, herb: 0.34, tree: 0.62, fruit: 0.6 }[kind]
  return { id, name, kind, level, minutes, yield: y, disease, seed, icon, extra, plantXp: Math.round(farmXp(level, minutes, m) * 0.1), xp: farmXp(level, minutes, m) }
}
export const CROPS: Crop[] = [
  crop('potato', 'Potatoes', 'allotment', 1, 5, ['potato', 8, 14], 6, 'potato_seed', 'items/potato'), crop('wheat', 'Wheat', 'allotment', 3, 8, ['wheat', 12, 20], 6, 'wheat_seed', 'items/wheat'), crop('carrot', 'Carrots', 'allotment', 7, 12, ['carrot', 10, 16], 8, 'carrot_seed', 'items/carrot'), crop('cabbage', 'Cabbages', 'allotment', 15, 18, ['cabbage', 9, 15], 8, 'cabbage_seed', 'items/cabbage'),
  crop('tomato', 'Tomatoes', 'allotment', 24, 25, ['tomato', 10, 17], 10, 'tomato_seed', 'items/tomato'), crop('pumpkin', 'Pumpkins', 'allotment', 36, 40, ['pumpkin', 6, 11], 10, 'pumpkin_seed', 'items/pumpkin'), crop('strawberry', 'Strawberries', 'allotment', 48, 60, ['strawberry', 12, 20], 12, 'strawberry_seed', 'items/strawberry'), crop('melon', 'Melons', 'allotment', 62, 90, ['melon', 7, 12], 12, 'melon_seed', 'items/melon'),
  crop('dawnleaf', 'Dawnleaf', 'herb', 5, 20, ['dawnleaf', 5, 9], 10, 'dawnleaf_seed', 'items/dawnleaf'), crop('bitterroot', 'Bitterroot', 'herb', 15, 30, ['bitterroot', 5, 9], 11, 'bitterroot_seed', 'items/bitterroot'), crop('silverthyme', 'Silverthyme', 'herb', 26, 40, ['silverthyme', 5, 9], 12, 'silverthyme_seed', 'items/silverthyme'), crop('emberwort', 'Emberwort', 'herb', 38, 50, ['emberwort', 5, 9], 13, 'emberwort_seed', 'items/emberwort'),
  crop('frostsage', 'Frostsage', 'herb', 50, 65, ['frostsage', 5, 10], 14, 'frostsage_seed', 'items/frostsage'), crop('nightbloom', 'Nightbloom', 'herb', 62, 80, ['nightbloom', 5, 10], 15, 'nightbloom_seed', 'items/nightbloom'), crop('dragonmoss', 'Dragonmoss', 'herb', 75, 100, ['dragonmoss', 5, 10], 16, 'dragonmoss_seed', 'items/dragonmoss'), crop('soulvine', 'Soulvine', 'herb', 87, 120, ['soulvine', 5, 10], 17, 'soulvine_seed', 'items/soulvine'),
  crop('oak_tree', 'Oak', 'tree', 15, 120, ['oak_logs', 25, 40], 12, 'oak_sapling', 'items/tree_oak', [d('birds_nest', 2, 1, 1, false)]), crop('willow_tree', 'Willow', 'tree', 30, 180, ['willow_logs', 30, 45], 13, 'willow_sapling', 'items/tree_willow', [d('birds_nest', 2, 1, 1, false)]), crop('maple_tree', 'Maple', 'tree', 45, 240, ['maple_logs', 30, 50], 14, 'maple_sapling', 'items/tree_maple', [d('birds_nest', 1, 1, 2, false)]), crop('yew_tree', 'Yew', 'tree', 60, 360, ['yew_logs', 35, 55], 15, 'yew_sapling', 'items/tree_yew', [d('birds_nest', 1, 1, 2, false)]), crop('magic_tree', 'Magic Tree', 'tree', 75, 480, ['magic_logs', 35, 60], 16, 'magic_sapling', 'items/tree_magic', [d('birds_nest', 1, 2, 3, false), d('star_fragment', 6)]),
  crop('apple_tree', 'Apple Tree', 'fruit', 27, 180, ['apple', 12, 20], 12, 'apple_sapling', 'items/apple'), crop('sunfruit_tree', 'Sunfruit Tree', 'fruit', 45, 300, ['sunfruit', 9, 15], 13, 'sunfruit_sapling', 'items/sunfruit'), crop('starfruit_tree', 'Starfruit Tree', 'fruit', 72, 480, ['starfruit', 7, 12], 15, 'starfruit_sapling', 'items/starfruit'),
]
export const CROP = Object.fromEntries(CROPS.map((c) => [c.id, c])) as Record<string, Crop>
/** Plots: kind, Farming level and gold to open. */
export const PLOTS: { id: string; kind: Crop['kind']; level: number; gold: number; name: string }[] = [
  { id: 'a1', kind: 'allotment', level: 1, gold: 0, name: 'Kitchen Garden' }, { id: 'a2', kind: 'allotment', level: 1, gold: 0, name: 'South Field' }, { id: 'a3', kind: 'allotment', level: 20, gold: 2500, name: 'Mill Field' }, { id: 'a4', kind: 'allotment', level: 45, gold: 40000, name: 'River Field' },
  { id: 'h1', kind: 'herb', level: 5, gold: 0, name: 'Herb Bed' }, { id: 'h2', kind: 'herb', level: 28, gold: 6000, name: 'Walled Garden' }, { id: 'h3', kind: 'herb', level: 58, gold: 90000, name: 'Moonlit Bed' },
  { id: 't1', kind: 'tree', level: 15, gold: 1000, name: 'Old Grove' }, { id: 't2', kind: 'tree', level: 50, gold: 60000, name: 'High Grove' }, { id: 'f1', kind: 'fruit', level: 27, gold: 4000, name: 'Orchard' }, { id: 'f2', kind: 'fruit', level: 65, gold: 140000, name: 'Upper Orchard' },
]
