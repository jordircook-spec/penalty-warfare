export const full = (n: number) => Math.floor(n).toLocaleString('en-GB')
let short = true
export const setShort = (x: boolean) => { short = x }
/** 1,234 · 12.3k · 4.56M */
export function fmt(n: number): string {
  n = Math.floor(n)
  if (!short || Math.abs(n) < 10_000) return n.toLocaleString('en-GB')
  for (const [d, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']] as const) if (Math.abs(n) >= d) { const x = n / d; return `${x >= 100 ? Math.floor(x) : (Math.floor(x * 10) / 10).toString()}${u}` }
  return String(n)
}
export function dur(ms: number, fine = false): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (!Number.isFinite(s)) return '∞'
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  if (m) return fine || m < 10 ? `${m}m ${x}s` : `${m}m`
  return `${x}s`
}
export const secs = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`
export const pct = (n: number, d = 1) => `${n.toFixed(n >= 99.95 || n === Math.round(n) ? 0 : d)}%`
export const odds = (n: number) => (n <= 1.005 ? 'Always' : `1 in ${n < 10 ? (Math.round(n * 10) / 10).toLocaleString('en-GB') : Math.round(n).toLocaleString('en-GB')}`)
/** a bonus in words */
const NAMES: Record<string, string> = {
  'xp.all': 'experience', 'xp.combat': 'combat experience', 'xp.gathering': 'gathering experience', 'xp.artisan': 'artisan experience', 'speed.all': 'speed', 'speed.gathering': 'gathering speed', 'speed.artisan': 'crafting speed', 'double.all': 'double yields', 'save.all': 'materials kept', 'mastery.all': 'mastery experience',
  'acc.melee': 'melee accuracy', 'acc.ranged': 'ranged accuracy', 'acc.magic': 'magic accuracy', 'acc.all': 'accuracy', 'acc.slayer': 'accuracy on contracts', 'dmg.melee': 'melee damage', 'dmg.ranged': 'ranged damage', 'dmg.magic': 'magic damage', 'dmg.all': 'damage', 'dmg.slayer': 'damage on contracts', 'dmg.boss': 'damage to bosses',
  'def.all': 'defence', dr: 'damage reduction', 'hp.pct': 'health', crit: 'critical chance', lifesteal: 'of damage healed', regen: 'regeneration', atkspeed: 'attack speed', evade: 'evasion', thorns: 'damage reflected', 'gold.all': 'gold', 'gold.monster': 'gold from monsters', 'gold.thieving': 'stolen gold', rare: 'rare find',
  'food.heal': 'food healing', 'farm.yield': 'harvests', 'slayer.marks': 'Slayer Marks', 'prayer.cost': 'prayer cost', 'rune.save': 'runes kept', 'ammo.save': 'arrows kept', 'potion.time': 'potion time', 'house.discount': 'off rooms', 'expedition.speed': 'expedition speed', hearth: 'Hearthfire experience', nest: 'birds’ nests', gems: 'gems', seeds: 'seeds', maps: 'treasure maps', 'pet.xp': 'pet experience', 'pet.chance': 'pet chance', 'ward.ember': 'fire protection',
}
export function modText(k: string, v: number, skillName: (id: string) => string): string {
  const n = Math.round(v * 10) / 10
  const plus = n > 0 ? '+' : ''
  if (k === 'faith.max') return `${plus}${n} maximum faith`
  if (k === 'bank.slots') return `${plus}${n} bank slots`
  if (k === 'offline.hours') return `${plus}${n} hours of offline progress`
  if (k === 'queue.slots') return `${plus}${n} queue places`
  if (k === 'food.slots') return `${plus}${n} food slots`
  if (k === 'pet.slots') return `${plus}${n} pets out at once`
  if (k === 'trophy.slots') return `${plus}${n} trophy stands`
  if (k === 'loadouts') return `${plus}${n} equipment sets`
  if (k === 'autoeat') return `Eats by itself, tier ${n}`
  if (k === 'second.wind') return 'Survives one killing blow in each battle'
  if (k.startsWith('immune.')) return `Immune to ${k.slice(7)}`
  if (NAMES[k]) return `${plus}${n}% ${NAMES[k]}`
  const [a, b] = k.split('.')
  const w: Record<string, string> = { xp: 'experience', speed: 'speed', double: 'double chance', save: 'materials kept', success: 'success', mastery: 'mastery experience' }
  return `${plus}${n}% ${skillName(b)} ${w[a] ?? a}`
}
