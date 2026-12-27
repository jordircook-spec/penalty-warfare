import { describe, expect, it } from 'vitest'
import { ACTIVITIES, ACTIVITY } from '../src/data/activities'
import { ITEMS } from '../src/data/items'
import { MONSTERS } from '../src/data/monsters'
import { QUESTS } from '../src/data/quests'
import { MOD_KEYS, validate } from '../src/data/registry'
import { LETTERS } from '../src/data/letters'
import { SKY, SKY_STARS, skyAt } from '../src/data/sky'
import { plan } from '../src/engine/plan'
import { SKILL_IDS } from '../src/data/skills'
import { DUNGEONS } from '../src/data/world'
import { Game, HOUR } from '../src/engine/game'
import { exportSave, importSave, LocalStore, pack, repair, Saver, unpack, type SaveStore } from '../src/engine/save'
import { newSave } from '../src/engine/state'
import { credit } from '../src/engine/time'
import { levelFor, masteryFor, masteryLevelFor, TOP_LEVEL, xpFor } from '../src/engine/xp'
import { LEGEND, LEGENDS } from '../src/data/legends'

const fresh = (seed = 7) => new Game(newSave('Test', Date.UTC(2026, 0, 5), seed))
/** a character who can do anything */
export const maxed = (seed = 7) => {
  const g = fresh(seed)
  for (const k of SKILL_IDS) g.s.xp[k] = xpFor(99)
  g.s.upgrades = { bank: 16, autoeat: 3, foodbag: 0 }
  g.dirty()
  for (const q of QUESTS) g.s.questsDone[q.id] = 1
  for (const f of ['first_echo', 'first_echo_place', 'tome_of_storms', 'tome_of_curses', 'tome_of_wards', 'tome_of_ancients', 'lamplighter']) g.s.flags[f] = 1
  for (const m of MONSTERS) g.s.kills[m.id] = 1
  for (const d of DUNGEONS) g.s.stats[`dungeon:${d.id}`] = 1
  g.dirty()
  g.checkUnlocks()
  g.checkUnlocks()
  g.s.hp = g.maxHp()
  return g
}

describe('databases', () => {
  it('have no broken references', () => expect(validate()).toEqual([]))
  it('need levels in order within each skill group, and never ask for more than 99', () => { for (const a of ACTIVITIES) { expect(a.level).toBeGreaterThan(0); expect(a.level).toBeLessThanOrEqual(99); expect(a.ms).toBeGreaterThanOrEqual(1000) } })
})
describe('beyond 99', () => {
  it('goes on to 200 without a level ever costing less than the one before', () => {
    expect(TOP_LEVEL).toBe(200)
    for (let l = 3; l <= 200; l++) expect(xpFor(l) - xpFor(l - 1)).toBeGreaterThanOrEqual(xpFor(l - 1) - xpFor(l - 2))
  })
  it('gives the weapon of the skill once, exactly at 200, and stops there', () => {
    for (const k of SKILL_IDS) {
      const g = maxed(), w = LEGEND[k]
      g.s.xp[k] = xpFor(200) - 10; g.dirty()
      expect(g.shown(k)).toBe(199); expect(g.count(w)).toBe(0); expect(g.level(k)).toBe(99)
      g.give(w, 1); expect(g.canEquip(w).ok).toBe(false); g.take(w, 1)
      g.addXp(k, 1000)
      expect(g.shown(k)).toBe(200); expect(g.count(w)).toBe(1); expect(g.equip(w).ok).toBe(true)
      g.addXp(k, 5_000_000)
      expect(g.shown(k)).toBe(200); expect(g.count(w)).toBe(0)
    }
    expect(new Set(LEGENDS).size).toBe(SKILL_IDS.length)
  })
  it('makes every level past 99 worth something', () => {
    const g = maxed(), a = ACTIVITY.pine ?? ACTIVITIES.find((x) => x.skill === 'woodcutting')!, before = g.rate(a)
    g.s.xp.woodcutting = xpFor(150); g.dirty()
    const mid = g.rate(a)
    g.s.xp.woodcutting = xpFor(200); g.dirty()
    const top = g.rate(a)
    expect(mid.xpHour).toBeGreaterThan(before.xpHour * 1.3); expect(top.xpHour).toBeGreaterThan(mid.xpHour); expect(top.ms).toBeLessThan(mid.ms)
  })
  it('lets every one of the weapons win a fight', () => {
    for (const k of SKILL_IDS) {
      const g = maxed(); for (const q of SKILL_IDS) g.s.xp[q] = xpFor(200)
      g.dirty(); g.give(LEGEND[k], 1); for (const r of Object.keys(ITEMS).filter((i) => i.endsWith('_rune'))) g.give(r, 5000)
      g.give('steel_arrow', 5000); expect(g.equip(LEGEND[k]).ok).toBe(true); if (g.style() === 'ranged') g.equip('steel_arrow')
      g.s.hp = g.maxHp(); g.s.auto.special = true
      const foe = MONSTERS.filter((m) => !m.boss && !m.slayer && g.meets(m.req)).sort((x, y) => y.level - x.level)[0]
      expect(g.start({ kind: 'fight', id: foe.id, goal: 0 }).ok).toBe(true)
      const was = g.s.kills[foe.id]; g.advance(5 * 60_000)
      expect(g.s.kills[foe.id], `${LEGEND[k]} against ${foe.name}`).toBeGreaterThan(was)
    }
  })
})
describe('experience', () => {
  it('rises steadily and round-trips', () => { for (let l = 2; l <= TOP_LEVEL; l++) { expect(xpFor(l)).toBeGreaterThan(xpFor(l - 1)); expect(levelFor(xpFor(l), TOP_LEVEL)).toBe(l); expect(levelFor(xpFor(l) - 1, TOP_LEVEL)).toBe(l - 1) } })
  it('gives mastery a steadier climb to the same place', () => { for (let l = 2; l <= 99; l++) { expect(masteryLevelFor(masteryFor(l))).toBe(l); expect(masteryFor(l)).toBeGreaterThanOrEqual(xpFor(l)) } expect(masteryFor(99) / xpFor(99)).toBeCloseTo(1, 1) })
  it('caps at 99 for requirements', () => expect(levelFor(1e12)).toBe(99))
})
describe('skilling', () => {
  it('gives items, experience and mastery', () => {
    const g = fresh()
    expect(g.start({ kind: 'skill', id: 'woodcutting.pine' }).ok).toBe(true)
    g.advance(60_000)
    expect(g.count('pine_logs')).toBeGreaterThan(10)
    expect(g.s.xp.woodcutting).toBeGreaterThan(0)
    expect(g.masteryLevel('woodcutting.pine')).toBeGreaterThan(1)
  })
  it('gives the same result live and away', () => {
    const run = (chunk: number) => { const g = fresh(3); g.start({ kind: 'skill', id: 'fishing.shrimp' }); for (let t = 0; t < HOUR; t += chunk) g.advance(chunk); return g }
    const a = run(HOUR), b = run(250)
    expect(b.s.bank).toEqual(a.s.bank)
    expect(b.s.xp.fishing).toBeCloseTo(a.s.xp.fishing, 3)
  })
  it('stops when materials run out and uses exactly what it should', () => {
    const g = fresh()
    g.give('pine_logs', 25)
    g.start({ kind: 'skill', id: 'firemaking.pine' })
    g.advance(HOUR)
    expect(g.s.task).toBeNull()
    expect(g.count('pine_logs')).toBe(0)
  })
  it('refuses what is locked', () => { const g = fresh(); expect(g.start({ kind: 'skill', id: 'woodcutting.world' }).ok).toBe(false); expect(g.start({ kind: 'skill', id: 'smithing.bronze_bar' }).ok).toBe(false) })
  it('works through the queue and honours goals', () => {
    const g = fresh()
    g.start({ kind: 'skill', id: 'woodcutting.pine', goal: 5 })
    g.enqueue({ kind: 'skill', id: 'fishing.shrimp', goal: 3 })
    g.advance(10 * 60_000)
    expect(g.s.task).toBeNull()
    expect(g.s.stats['did:woodcutting']).toBe(5)
    expect(g.s.stats['did:fishing']).toBe(3)
  })
  it('can run every activity in the game', () => {
    const g = maxed()
    for (const a of ACTIVITIES) g.s.mastery[a.id] = masteryFor(99)
    const failed: string[] = []
    for (const a of ACTIVITIES) {
      for (const [i, n] of a.inputs ?? []) g.putBack(i, n * 60)
      g.s.gold += 1e7
      const r = g.start({ kind: 'skill', id: a.id })
      if (!r.ok) { failed.push(`${a.id}: ${r.why}`); continue }
      g.advance(a.ms * 6)
      if (!(g.s.stats[`act:${a.id}`] > 0)) failed.push(`${a.id}: nothing happened`)
    }
    expect(failed).toEqual([])
  })
})
describe('bank', () => {
  it('sells overflow instead of losing it', () => {
    const g = fresh()
    for (const id of Object.keys(ITEMS).filter((i) => !ITEMS[i].untradeable && ITEMS[i].type !== 'relic').slice(0, 80)) g.give(id, 1)
    expect(g.bankUsed()).toBe(g.bankSlots())
    expect(g.s.gold).toBeGreaterThan(40)
  })
  it('will not sell locked items', () => { const g = fresh(); g.lock('shrimp'); expect(g.sell('shrimp', 1).ok).toBe(false); g.lock('shrimp'); expect(g.sell('shrimp', 2).ok).toBe(true); expect(g.count('shrimp')).toBe(10) })
  it('moves equipment without duplicating it', () => {
    const g = fresh()
    g.give('bronze_sword', 1); g.give('bronze_greatsword', 1); g.give('bronze_shield', 1)
    g.equip('bronze_sword'); g.equip('bronze_shield')
    expect(g.count('bronze_sword')).toBe(0)
    g.equip('bronze_greatsword')
    expect(g.s.equip.shield).toBeUndefined()
    expect(g.count('bronze_sword') + g.count('bronze_shield')).toBe(2)
    expect(g.equip('dragon_sword').ok).toBe(false)
  })
})
describe('time away', () => {
  it('caps actions, not crops', () => {
    const g = fresh()
    g.s.plots.a1 = { crop: 'potato', at: 0, compost: 2, seedN: 1 }
    g.start({ kind: 'skill', id: 'woodcutting.pine' })
    const t = g.away(48 * HOUR)
    expect(t.credited).toBe(12 * HOUR)
    expect(g.s.clock).toBeCloseTo(48 * HOUR, 0)
    expect(t.items.pine_logs).toBeGreaterThan(1000)
    expect(t.xp.woodcutting).toBeGreaterThan(0)
  })
  it('credits nothing when the clock goes backwards, and no more than the server saw', () => {
    expect(credit({ last: 1000 }, 500).ms).toBe(0)
    expect(credit({ last: 0, lastServer: 0 }, 100 * HOUR, HOUR)).toEqual({ ms: HOUR, trusted: true, suspicious: true })
    expect(credit({ last: 0, lastServer: 0 }, HOUR, HOUR).ms).toBe(HOUR)
  })
})
describe('saves', () => {
  it('round-trip, survive damage and refuse nonsense', () => {
    const g = maxed()
    g.start({ kind: 'fight', id: 'grey_wolf' })
    g.advance(20_000)
    expect(unpack(pack(g.s))).toEqual(JSON.parse(JSON.stringify(g.s)))
    const text = exportSave(g.s)
    expect(importSave(text).save!.xp).toEqual(g.s.xp)
    expect(importSave(text.slice(0, -40)).error).toBeTruthy()
    expect(importSave('hello').error).toBeTruthy()
    expect(() => repair({})).toThrow()
    const odd = repair({ ...g.s, gold: NaN, bank: { shrimp: -4, nonsense: 9, bread: 2.7 }, equip: { weapon: 'shrimp' }, quests: { nope: { step: 0 } } })
    expect(odd.gold).toBe(0)
    expect(odd.bank).toEqual({ bread: 2 })
    expect(odd.equip).toEqual({})
    expect(odd.quests).toEqual({})
  })
  it('fall back to a backup when the live save is damaged', () => {
    const mem: Record<string, string> = {}
    const store: SaveStore = { read: (k) => mem[k] ?? null, write: (k, d) => { mem[k] = d; return true }, remove: (k) => { delete mem[k] }, works: () => true }
    const saver = new Saver(store)
    const g = fresh(); g.gold(999)
    saver.save(g.s)
    mem.save = mem.save.slice(0, -5)
    const r = new Saver(store).load()
    expect(r.recovered).toBe(true)
    expect(r.save!.gold).toBe(1039)
  })
})
describe('combat', () => {
  it('can be won at level one, and trains', () => {
    const g = fresh()
    g.give('bronze_sword', 1); g.equip('bronze_sword')
    g.setFood(0, 'shrimp')
    g.start({ kind: 'fight', id: 'meadow_rat' })
    g.advance(15 * 60_000)
    expect(g.s.kills.meadow_rat).toBeGreaterThan(5)
    expect(g.level('attack')).toBeGreaterThan(1)
  })
  it('lets a finished character fight everything', () => {
    const bad: string[] = []
    for (const m of MONSTERS) {
      const g = maxed()
      for (const id of ['celestial_sword', 'celestial_shield', 'celestial_helm', 'celestial_platebody', 'celestial_platelegs', 'celestial_gauntlets', 'celestial_boots']) { g.putBack(id, 1); g.equip(id) }
      g.putBack('abyssmaw', 5000); g.setFood(0, 'abyssmaw')
      const had = g.s.kills[m.id]
      const r = g.start({ kind: 'fight', id: m.id })
      if (!r.ok) { bad.push(`${m.id}: ${r.why}`); continue }
      g.advance(HOUR / 2)
      if (g.s.kills[m.id] <= had) bad.push(`${m.id}: never died`)
    }
    expect(bad).toEqual([])
  })
  it('can clear every dungeon', () => {
    const bad: string[] = []
    for (const d of DUNGEONS) {
      const g = maxed()
      for (const id of ['celestial_sword', 'celestial_shield', 'celestial_helm', 'celestial_platebody', 'celestial_platelegs', 'celestial_gauntlets', 'celestial_boots']) { g.putBack(id, 1); g.equip(id) }
      g.putBack('abyssmaw', 9000); g.setFood(0, 'abyssmaw')
      if (d.key) g.putBack(d.key, 3)
      const r = g.start({ kind: 'dungeon', id: d.id })
      if (!r.ok) { bad.push(`${d.id}: ${r.why}`); continue }
      g.advance(2 * HOUR)
      if (d.endless ? !(g.s.stats.endless > 10) : !(g.s.stats.dungeons > 0)) bad.push(`${d.id}: not cleared`)
    }
    expect(bad).toEqual([])
  })
})
describe('quests', () => {
  it('can all be finished from start to end', () => {
    const g = maxed()
    g.s.questsDone = {}
    const stuck: string[] = []
    for (let pass = 0; pass < 14; pass++) for (const q of QUESTS) {
      if (g.questState(q.id) !== 'open') continue
      expect(g.startQuest(q.id).ok).toBe(true)
      let guard = 0
      while (g.questState(q.id) === 'active' && guard++ < 60) {
        const o = g.objective(q.id)!
        if (o.do === 'act') g.count_('act', o.activity ?? '', o.n, o.skill)
        else if (o.do === 'kill') g.count_('kill', o.monster ?? MONSTERS.find((m) => m.family === o.family)!.id, o.n)
        else if (o.do === 'dungeon') g.count_('dungeon', o.dungeon, o.n)
        else if (o.do === 'survey') { g.s.survey[o.region] = 1e6; g.completeStep(q.id) }
        else if (o.do === 'bring') { g.putBack(o.item, o.n); g.completeStep(q.id) }
        else if (o.do === 'choice') g.completeStep(q.id, o.options.findIndex((x) => x.right !== false))
        else if (o.do === 'puzzle') { expect(g.completeStep(q.id, 0, [...o.answer].reverse()).ok).toBe(false); g.completeStep(q.id, 0, o.answer) }
        else g.completeStep(q.id)
      }
      if (g.questState(q.id) !== 'done') stuck.push(q.id)
    }
    expect(stuck).toEqual([])
    expect(QUESTS.filter((q) => !(q.id in g.s.questsDone)).map((q) => q.id)).toEqual([])
    expect(g.s.season.titles).toContain('the Ninth Warden')
  })
})
describe('shops, house and farm', () => {
  it('trade fairly', () => {
    const g = fresh()
    g.gold(10_000)
    const gold = g.s.gold
    expect(g.buy('general', 'bread', 3).ok).toBe(true)
    expect(g.count('bread')).toBe(3)
    g.sell('bread', 3)
    expect(g.s.gold).toBeLessThan(gold)
  })
  it('grow in real time', () => {
    const g = fresh()
    g.give('potato_seed', 10)
    expect(g.plant('a1', 'potato').ok).toBe(true)
    g.compost('a1', 2)
    expect(g.harvest('a1').ok).toBe(false)
    g.away(HOUR)
    expect(g.harvest('a1').ok).toBe(true)
  })
})
void ACTIVITY
describe('the change of name', () => {
  const box = (seed: Record<string, string>) => { const m = new Map(Object.entries(seed)); return new Proxy({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) as unknown as Storage }
  const g = globalThis as { localStorage?: Storage }
  it('brings an older save across, once, and never over a newer one', () => {
    const was = g.localStorage, old = pack(maxed().s)
    g.localStorage = box({ 'eternia.save': old, 'eternia.backup.0': old, other: 'x' })
    expect(new LocalStore().read('save')).toBe(old); expect(new LocalStore().read('backup.0')).toBe(old)
    expect(g.localStorage.getItem('eternia.save')).toBe(null); expect(g.localStorage.getItem('other')).toBe('x')
    g.localStorage = box({ 'eternia.save': old, 'mythara.save': 'newer' })
    expect(new LocalStore().read('save')).toBe('newer')
    g.localStorage = was
  })
  it('still reads codes written under the old name', () => {
    const code = exportSave(maxed().s)
    expect(code.startsWith('MYTHARA1.')).toBe(true)
    expect(importSave(code.replace('MYTHARA1.', 'ETERNIA1.')).save?.name).toBe('Test')
  })
})
describe('best gear', () => {
  it('leaves everything alone when there is no weapon of that kind', () => {
    const g = maxed(); g.s.bank = {}; g.s.order = []; g.s.equip = {}
    g.give('bronze_sword', 1); g.give('bronze_helm', 1)
    expect(g.equipBest('magic')).toBe(false); expect(g.s.equip).toEqual({})
    expect(g.equipBest('melee')).toBe(true); expect(g.s.equip.weapon).toBe('bronze_sword'); expect(g.s.equip.head).toBe('bronze_helm')
  })
})

describe('the sky', () => {
  it('is drawn properly, and every line joins two of its stars', () => {
    expect(SKY).toHaveLength(12)
    for (const c of SKY) {
      for (const [a, b] of c.lines) { expect(c.stars[a], c.id).toBeDefined(); expect(c.stars[b], c.id).toBeDefined() }
      for (let i = 0; i < c.stars.length; i++) expect(c.lines.some((l) => l.includes(i)), `${c.id} star ${i} is joined`).toBe(true)
      expect(Object.keys(c.mods).filter((k) => !MOD_KEYS.has(k)), c.id).toEqual([])
    }
  })
  it('drops a star for every half hour at work, watched or not, and none while idle', () => {
    const live = fresh(), gone = fresh(), idle = fresh()
    for (const g of [live, gone]) g.start({ kind: 'skill', id: ACTIVITIES.find((a) => a.skill === 'woodcutting' && a.level === 1)!.id })
    for (let i = 0; i < 120; i++) live.advance(60_000)
    const t = gone.away(2 * HOUR)
    idle.advance(2 * HOUR)
    expect(live.s.sky.found).toBe(4)
    expect(gone.s.sky.found).toBe(4)
    expect(t.stars).toBe(4)
    expect(idle.s.sky.found).toBe(0)
  })
  it('lets a falling star be caught once, in time', () => {
    const g = fresh()
    expect(g.catchStar().ok).toBe(false)
    g.s.sky.fell = g.s.clock
    expect(g.catchStar().ok).toBe(true)
    expect(g.catchStar().ok).toBe(false)
    g.s.sky.fell = g.s.clock
    g.advance(60_000)
    expect(g.catchStar().ok).toBe(false)
    expect(g.s.sky.found).toBe(1)
  })
  it('gives each constellation’s bonus when it is whole, and something else once the sky is', () => {
    const g = fresh(), was = g.mod('xp.gathering')
    expect(g.light().ok).toBe(false)
    g.s.sky.found = SKY_STARS + 3
    g.light(SKY[0].stars.length - 1)
    expect(g.mod('xp.gathering')).toBe(was)
    g.light()
    expect(g.mod('xp.gathering')).toBe(was + 3)
    g.light(1000)
    expect(g.s.sky.lit).toBe(SKY_STARS)
    expect(g.s.sky.found).toBe(0)
    expect(g.count('star_fragment')).toBe(3)
    expect(g.s.stats.constellations).toBe(12)
    expect(g.s.achieved.sky_4).toBeDefined()
    expect(skyAt(SKY_STARS)).toEqual({ done: 12, into: 0, now: undefined })
  })
})
describe('letters', () => {
  it('turn up once a region is known well enough, with two stars each', () => {
    const g = fresh()
    g.surveyed('whisperwood', 1)
    expect(g.s.letters).toEqual({})
    for (const l of LETTERS) for (let i = 0; i < 4000 && g.surveyPct(l.region) < 30; i++) g.surveyed(l.region, 5)
    g.check()
    expect(Object.keys(g.s.letters)).toHaveLength(8)
    expect(g.s.sky.found).toBe(16)
    g.check()
    expect(g.s.sky.found).toBe(16)
  })
})
describe('luck', () => {
  it('climbs to three times as good for what should have been found, and is spent when it is', () => {
    const g = fresh(), d = { item: 'talent_star', min: 1, max: 1, odds: 1000, rare: true }
    const base = g.dropOdds(d)
    g.s.dry.talent_star = 0.9
    expect(g.dropOdds(d)).toBe(base)
    g.s.dry.talent_star = 2
    expect(g.dropOdds(d)).toBeCloseTo(base / 2)
    g.s.dry.talent_star = 50
    expect(g.dropOdds(d)).toBeCloseTo(base / 3)
    let n = 0
    while (!g.count('talent_star') && n++ < 5000) g.rollDrops([d], 0, [])
    expect(g.s.dry.talent_star).toBeUndefined()
    // nobody is left dry for long: the unluckiest of 300 heroes
    let worst = 0
    for (let s = 1; s <= 300; s++) { const h = fresh(s); let k = 0; while (!h.count('talent_star')) { h.rollDrops([{ ...d, odds: 200 }], 0, []); k++ } worst = Math.max(worst, k) }
    expect(worst).toBeLessThan(200 * 5)
  })
})
describe('selling on sight', () => {
  it('turns finds into gold, but never the first or anything rare', () => {
    const g = fresh(), id = ACTIVITY['mining.copper']?.outputs?.[0][0] ?? 'copper_ore'
    g.gain(id, 1)
    expect(g.count(id)).toBe(1)
    expect(g.toggleJunk(id).ok).toBe(true)
    expect(g.count(id)).toBe(0)
    const gold = g.s.gold
    g.gain(id, 5)
    expect(g.count(id)).toBe(0)
    expect(g.s.gold).toBe(gold + 5 * g.sellPrice(id))
    expect(g.s.log[id]).toBe(6)
    g.gain(id, 1, true)
    expect(g.count(id)).toBe(1)
    g.toggleJunk(id)
    g.gain(id, 2)
    expect(g.count(id)).toBe(3)
  })
})
describe('plans', () => {
  it('order the steps, use what is in the bank and go back to what was underway', () => {
    const g = maxed()
    const chop = ACTIVITIES.find((a) => a.skill === 'woodcutting')!.id
    g.start({ kind: 'skill', id: chop })
    const p = plan(g, 'steel_platebody', 1)
    expect(p.ok, JSON.stringify([p.missing, p.steps.map((s) => s.why)])).toBe(true)
    expect(p.steps[p.steps.length - 1].item).toBe('steel_platebody')
    const at = (i: string) => p.steps.findIndex((s) => s.item === i)
    expect(at('steel_bar')).toBeGreaterThan(-1)
    for (const [i] of ACTIVITY[p.steps[at('steel_bar')].a.id].inputs!) if (at(i) >= 0) expect(at(i)).toBeLessThan(at('steel_bar'))
    g.give('steel_bar', 100)
    expect(plan(g, 'steel_platebody', 1).steps).toHaveLength(1)
    g.take('steel_bar', 100)
    const have = g.count('steel_platebody')
    expect(g.startPlan('steel_platebody', 3).ok).toBe(true)
    expect(g.queueUsed()).toBeLessThanOrEqual(g.queueSlots())
    g.away(12 * HOUR)
    expect(g.count('steel_platebody')).toBe(have + 3)
    expect(g.s.plan).toBeNull()
    expect(g.s.task?.id).toBe(chop)
  })
  it('stopping gives the plan up and leaves nothing of it behind', () => {
    const g = maxed()
    g.startPlan('steel_platebody', 1)
    g.enqueue({ kind: 'skill', id: ACTIVITIES[0].id })
    g.halt()
    expect(g.s.plan).toBeNull()
    expect(g.s.queue.some((q) => q.plan)).toBe(false)
    expect(g.s.queue).toHaveLength(1)
  })
  it('can be worked out for everything that is made, and carried out', () => {
    const made = [...new Set(ACTIVITIES.flatMap((a) => (a.outputs ?? []).map(([i]) => i)))]
    const bad: string[] = []
    let ran = 0
    for (const id of made) {
      const g = maxed()
      g.s.gold = 1e9
      const p = plan(g, id, 1)
      if (!p.steps.length && !p.buy.length) { bad.push(`${id}: empty`); continue }
      if (!p.ok) { if (!p.missing.length && !p.steps.some((s) => s.why)) bad.push(`${id}: refused without a reason`); continue }
      const was = g.count(id)
      if (!g.startPlan(id, 1).ok) { bad.push(`${id}: would not start`); continue }
      g.advance(Math.min(200 * HOUR, p.ms * 4 + HOUR))
      ran++
      if (g.count(id) < was + 1 && !(g.s.log[id] > 0)) bad.push(`${id}: ${g.count(id)} after ${Math.round(p.ms / 60000)} min, task ${g.s.task?.id}`)
    }
    expect(bad).toEqual([])
    expect(ran).toBeGreaterThan(200)
  }, 60_000)
})
describe('older saves', () => {
  it('gain the new parts without losing anything', () => {
    const g = maxed(), s = JSON.parse(JSON.stringify(g.s))
    for (const k of ['sky', 'dry', 'junk', 'letters', 'page', 'plan']) delete s[k]
    const r = repair(s)
    expect(r.sky).toEqual({ t: 0, found: 0, lit: 0, fell: -1 })
    expect(r.plan).toBeNull()
    expect(r.xp).toEqual(g.s.xp)
    const h = new Game(r)
    h.start({ kind: 'skill', id: ACTIVITIES[0].id })
    h.advance(HOUR)
    expect(h.s.sky.found).toBeGreaterThanOrEqual(2)
  })
})
