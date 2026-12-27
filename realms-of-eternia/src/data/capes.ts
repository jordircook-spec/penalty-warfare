/** A cape for every skill, worn at 99. They are ordinary items, so the bank, equipment and collection log need no special case. */
import { ITEMS } from './items'
import { SKILLS } from './skills'

for (const s of SKILLS)
  ITEMS[`cape_${s.id}`] = {
    id: `cape_${s.id}`, name: `${s.name} Cape`, type: 'armour', rarity: 'legendary', value: 99000, icon: `capes/${s.id}`, untradeable: true, tier: 99,
    desc: `Given to those who reach 99 ${s.name}. The clasp is engraved with the date.`,
    equip: { slot: 'cape', req: { [s.id]: 99 }, def: [16, 16, 16], mods: { ...s.cape.mods, 'xp.all': 2 }, passiveText: `${s.cape.text}, +2% experience in everything`, tier: 99 },
  }
ITEMS.cape_eternity = {
  id: 'cape_eternity', name: 'Cape of Eternity', type: 'armour', rarity: 'divine', value: 999000, icon: 'capes/eternity', untradeable: true, tier: 99,
  desc: 'For the one who mastered everything. There is a small tag inside that says: well done.',
  equip: { slot: 'cape', req: Object.fromEntries(SKILLS.map((s) => [s.id, 99])), def: [40, 40, 40], mods: { 'xp.all': 10, 'dmg.all': 8, 'double.all': 8, rare: 10, 'speed.all': 4 }, passiveText: '+10% experience, +8% damage, +8% double yields, +10% rare find, everything is 4% faster', tier: 99 },
}
export const CAPES = [...SKILLS.map((s) => `cape_${s.id}`), 'cape_eternity']
