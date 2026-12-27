/** What is inside things you open. Each openable gives its `always` drops, then rolls `rolls` times on a weighted table. */
import { ITEMS, RELICS } from './items'

export interface Pick { item: string; min: number; max: number; w: number; rare?: boolean }
export interface Openable { id: string; gold?: [number, number]; rolls: number; table: Pick[] }
const p = (item: string, w: number, min = 1, max = min, rare = false): Pick => ({ item, w, min, max, rare })
const u = (item: string, w: number): Pick => p(item, w, 1, 1, true)

export const OPENABLES: Record<string, Openable> = {
  birds_nest: { id: 'birds_nest', gold: [10, 80], rolls: 1, table: [p('oak_sapling', 18), p('willow_sapling', 12), p('maple_sapling', 8), p('yew_sapling', 4), u('magic_sapling', 1), p('apple_sapling', 14), p('sunfruit_sapling', 5), u('starfruit_sapling', 1), p('feather', 20, 10, 40), p('gold_ring', 6), p('sapphire_ring', 3), p('silverthyme_seed', 12, 1, 3), p('emberwort_seed', 9, 1, 2), p('nightbloom_seed', 3), u('ring_of_the_wanderer', 0.1)] },
  casket_1: { id: 'casket_1', gold: [150, 900], rolls: 3, table: [p('sapphire', 12, 1, 2), p('emerald', 7), p('steel_bar', 14, 4, 10), p('silver_bar', 12, 3, 8), p('strife_rune', 14, 10, 30), p('bitterroot_seed', 10, 2, 5), p('oak_plank', 10, 5, 15), p('healing_draught', 10, 1, 3), p('steel_sword', 4), p('steel_platebody', 3), p('treasure_map_2', 3), u('relic_1', 2), u('relic_4', 1.4), u('ring_of_the_wanderer', 0.7), u('ratcatchers_fang', 1)] },
  casket_2: { id: 'casket_2', gold: [900, 5200], rolls: 3, table: [p('ruby', 11, 1, 2), p('diamond', 4), p('adamantite_bar', 13, 3, 9), p('gold_bar', 12, 3, 9), p('grave_rune', 13, 12, 36), p('emberwort_seed', 10, 2, 5), p('maple_plank', 10, 5, 14), p('prayer_potion', 9, 1, 3), p('silk', 10, 4, 10), p('adamantite_platebody', 3), p('runic_scimitar', 2), p('treasure_map_3', 3), u('relic_3', 1.6), u('relic_5', 2), u('relic_6', 1.2), u('ring_of_the_wanderer', 1), u('drowned_compass', 0.8), u('ring_of_fortune', 0.25)] },
  casket_3: { id: 'casket_3', gold: [6000, 26000], rolls: 4, table: [p('diamond', 11, 1, 3), p('dragonstone', 5), p('dragon_bar', 12, 2, 7), p('runic_bar', 13, 4, 10), p('spirit_rune', 12, 15, 45), p('nightbloom_seed', 10, 2, 5), p('magic_plank', 9, 4, 12), p('luck_potion', 7, 1, 2), p('dragon_scale', 9, 1, 4), p('dragon_platebody', 2.4), p('dragon_greatsword', 2), p('treasure_map_4', 3), u('relic_9', 1.6), u('relic_12', 1.4), u('tome_of_storms', 2), u('tome_of_curses', 1), u('ring_of_fortune', 0.8), u('talent_star', 0.6)] },
  casket_4: { id: 'casket_4', gold: [32000, 140000], rolls: 4, table: [p('dragonstone', 10, 2, 5), p('voidstone', 5), p('celestial_bar', 11, 2, 6), p('ancient_bar', 12, 4, 10), p('astral_rune', 12, 25, 80), p('soulvine_seed', 9, 2, 6), p('star_fragment', 9, 2, 6), p('void_shard', 8, 2, 5), p('elixir_of_eternity', 3), p('celestial_platebody', 2.4), p('abyssal_sword', 1.4), u('relic_15', 1.6), u('relic_18', 1.2), u('tome_of_wards', 1.6), u('tome_of_ancients', 1), u('ring_of_fortune', 1.6), u('talent_star', 2)] },
}
for (const o of Object.values(OPENABLES)) for (const x of o.table) if (!ITEMS[x.item]) throw new Error(`${o.id} holds an unknown item: ${x.item}`)
export const RELIC_SETS = ['barrow', 'coast', 'desert', 'frost', 'city', 'sky'].map((site) => ({ site, items: RELICS.filter((r) => r[2] === site).map((r) => r[0]) }))
