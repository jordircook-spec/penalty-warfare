/** What the film says about the game, taken from the game. npx tsx tools/trailer/facts.ts <out.json> */
import { writeFileSync } from 'node:fs'
import { ITEMS } from '../../src/data/items'
import '../../src/data/capes'
import { LEGENDS } from '../../src/data/legends'
import { BOSSES, MONSTERS } from '../../src/data/monsters'
import { SKILLS } from '../../src/data/skills'
import { SKY, SKY_STARS } from '../../src/data/sky'
import { REGIONS } from '../../src/data/world'
const best = MONSTERS.flatMap((m) => m.drops.filter((d) => d.rare).map((d) => ({ item: d.item, odds: d.odds, from: m.name }))).sort((a, b) => b.odds - a.odds)
writeFileSync(process.argv[2], JSON.stringify({
  skills: SKILLS.length, items: Object.keys(ITEMS).length, monsters: MONSTERS.length, bosses: BOSSES.length, regions: REGIONS.length, secrets: REGIONS.reduce((n, r) => n + r.secrets.length, 0), stars: SKY_STARS,
  sky: SKY.map(({ id, name, stars, lines }) => ({ id, name, stars, lines })), legends: LEGENDS.map((id) => ({ id, name: ITEMS[id].name })),
  boss: Object.fromEntries(BOSSES.map((b) => [b.id, { name: b.name, title: b.boss!.title, line: b.desc, level: b.level }])), rare: best.slice(0, 12).map((x) => ({ ...x, name: ITEMS[x.item].name })), names: Object.fromEntries(Object.values(ITEMS).map((i) => [i.id, i.name])),
}))
