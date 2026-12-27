/**
 * Saving. The game talks to a SaveStore, so where a save lives can change without touching anything else.
 * LocalStore keeps the live save and three rolling backups in the browser. A server-backed store with accounts
 * would implement the same four methods (see docs/ARCHITECTURE.md); none exists yet and the game never claims one does.
 */
import { ACTIVITY, PLOTS, CROP } from '../data/activities'
import { ITEMS } from '../data/items'
import '../data/capes'
import '../data/legends'
import { ACHIEVEMENT, PET, ROOM, TALENT } from '../data/meta'
import { LETTER } from '../data/letters'
import { MONSTER } from '../data/monsters'
import { PRAYER, SPELL } from '../data/magic'
import { QUEST } from '../data/quests'
import { SKILL_IDS } from '../data/skills'
import { DUNGEON, EXPEDITION, REGION, UPGRADE } from '../data/world'
import { hash } from './rng'
import { newSave, SAVE_VERSION, type Save } from './state'
import { TOP_LEVEL, xpFor } from './xp'

export interface SaveStore {
  read(slot: string): string | null
  write(slot: string, data: string): boolean
  remove(slot: string): void
  /** false when the browser refuses storage; the game then warns and offers export */
  works(): boolean
}
export class LocalStore implements SaveStore {
  private memory: Record<string, string> = {}
  private ok: boolean
  constructor(private prefix = 'mythara.') {
    try { localStorage.setItem(prefix + 'probe', '1'); localStorage.removeItem(prefix + 'probe'); this.ok = true; this.adopt(prefix) } catch { this.ok = false }
  }
  /** the game had another name for its first days; bring those saves across once */
  private adopt(prefix: string) {
    const old = Object.keys(localStorage).filter((k) => k.startsWith('eternia.'))
    if (!old.length || localStorage.getItem(prefix + 'save')) return
    for (const k of old) { const to = prefix + k.slice(8), v = localStorage.getItem(k)!; localStorage.setItem(to, v); if (localStorage.getItem(to) === v) localStorage.removeItem(k) }
  }
  read(slot: string) { try { return this.ok ? localStorage.getItem(this.prefix + slot) : this.memory[slot] ?? null } catch { return this.memory[slot] ?? null } }
  write(slot: string, data: string) { this.memory[slot] = data; if (!this.ok) return false; try { localStorage.setItem(this.prefix + slot, data); return true } catch { return false } }
  remove(slot: string) { delete this.memory[slot]; try { localStorage.removeItem(this.prefix + slot) } catch { /* nothing stored */ } }
  works() { return this.ok }
}

/** a save as text, with a checksum so damage is noticed */
export const pack = (s: Save) => { const body = JSON.stringify(s); return `${hash(body).toString(36)}|${body}` }
export function unpack(text: string): Save | null {
  const i = text.indexOf('|')
  if (i < 1) return null
  const body = text.slice(i + 1)
  if (hash(body).toString(36) !== text.slice(0, i)) return null
  try { return repair(JSON.parse(body)) } catch { return null }
}

/** older saves are walked forward one version at a time */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => void> = {}

const num = (x: unknown, lo: number, hi: number, or: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : or)
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {})
const counts = (x: unknown, ok: (id: string) => boolean, max = 1e15) => { const out: Record<string, number> = {}; for (const [k, v] of Object.entries(obj(x))) if (ok(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = Math.min(max, v); return out }

/** Makes any save-shaped thing safe to play: fills gaps, drops what no longer exists, and refuses impossible numbers. */
export function repair(raw: unknown): Save {
  const r = obj(raw)
  if (typeof r.v !== 'number' || !r.xp) throw new Error('not a save')
  if (r.v > SAVE_VERSION) throw new Error('This save is from a newer version of the game')
  for (let v = r.v; v < SAVE_VERSION; v++) MIGRATIONS[v]?.(r)
  const base = newSave(typeof r.name === 'string' ? r.name.slice(0, 20) : 'Adventurer', num(r.created, 0, 1e14, Date.now()))
  const s = { ...base, ...r, v: SAVE_VERSION } as Save
  s.name = base.name || 'Adventurer'
  const item = (id: string) => id in ITEMS
  for (const k of SKILL_IDS) s.xp[k] = num(s.xp[k], k === 'hitpoints' ? xpFor(10) : 0, xpFor(TOP_LEVEL) * 20, base.xp[k])
  s.mastery = counts(r.mastery, (id) => id in ACTIVITY)
  s.pool = counts(r.pool, (id) => (SKILL_IDS as string[]).includes(id))
  s.bank = {}
  for (const [k, v] of Object.entries(counts(r.bank, item))) if (Math.floor(v) > 0) s.bank[k] = Math.floor(v)
  s.order = [...new Set([...(Array.isArray(r.order) ? (r.order as string[]) : []), ...Object.keys(s.bank)])].filter((id) => id in s.bank)
  s.gold = Math.floor(num(r.gold, 0, 1e15, 0))
  s.clock = num(r.clock, 0, 1e14, 0)
  s.last = num(r.last, 0, 1e14, Date.now())
  s.ammo = Math.floor(num(r.ammo, 0, 1e9, 0))
  for (const [slot, id] of Object.entries(s.equip)) if (!id || !ITEMS[id]?.equip || ITEMS[id].equip!.slot !== slot) delete s.equip[slot as 'weapon']
  s.look = { ...base.look, ...obj(r.look) } as Save['look']
  s.auto = { ...base.auto, ...obj(r.auto) } as Save['auto']
  s.settings = { ...base.settings, ...obj(r.settings) } as Save['settings']
  s.stance = { ...base.stance, ...obj(r.stance) } as Save['stance']
  s.season = { ...base.season, ...obj(r.season) } as Save['season']
  s.daily = { ...base.daily, ...obj(r.daily) } as Save['daily']
  s.hearth = { ...base.hearth, ...obj(r.hearth) } as Save['hearth']
  s.food = (Array.isArray(r.food) ? (r.food as Save['food']) : base.food).map((f) => (f && item(f.id) && f.n > 0 ? { id: f.id, n: Math.floor(f.n) } : null))
  while (s.food.length < 2) s.food.push(null)
  s.buffs = (Array.isArray(r.buffs) ? (r.buffs as Save['buffs']) : []).filter((b) => ITEMS[b?.id]?.buff && b.left > 0)
  s.upgrades = counts(r.upgrades, (id) => id in UPGRADE)
  for (const id in s.upgrades) s.upgrades[id] = Math.min(UPGRADE[id].costs.length, Math.floor(s.upgrades[id]))
  s.rooms = counts(r.rooms, (id) => id in ROOM)
  for (const id in s.rooms) s.rooms[id] = Math.min(ROOM[id].tiers.length, Math.floor(s.rooms[id]))
  s.talents = counts(r.talents, (id) => id in TALENT)
  for (const id in s.talents) s.talents[id] = Math.min(TALENT[id].max, Math.floor(s.talents[id]))
  s.pets = counts(r.pets, (id) => id in PET)
  s.petOut = (Array.isArray(r.petOut) ? (r.petOut as string[]) : []).filter((id) => id in s.pets)
  s.prayers = (Array.isArray(r.prayers) ? (r.prayers as string[]) : []).filter((id) => id in PRAYER).slice(0, 3)
  if (!SPELL[s.spell]?.hit) s.spell = base.spell
  if (s.curse && !SPELL[s.curse]) delete s.curse
  if (s.ward && !SPELL[s.ward]) delete s.ward
  s.log = { ...base.log, ...counts(r.log, item) }
  s.kills = counts(r.kills, (id) => id in MONSTER)
  s.best = counts(r.best, (id) => id in MONSTER)
  s.stats = counts(r.stats, () => true)
  s.achieved = counts(r.achieved, (id) => id in ACHIEVEMENT)
  s.survey = counts(r.survey, (id) => id in REGION)
  s.questsDone = counts(r.questsDone, (id) => id in QUEST)
  for (const [id, q] of Object.entries(obj(r.quests))) if (!QUEST[id] || id in s.questsDone || !q || (q as { step: number }).step >= QUEST[id].steps.length) delete s.quests[id]
  for (const [id, p] of Object.entries(s.plots)) if (!PLOTS.some((x) => x.id === id) || (p.crop && !CROP[p.crop])) delete s.plots[id]
  s.expeditions = s.expeditions.filter((e) => EXPEDITION[e.id])
  s.trophies = s.trophies.filter((id) => item(id) && s.log[id])
  if (s.contract && !MONSTER[s.contract.monster]) s.contract = null
  const sky = obj(r.sky)
  s.sky = { t: num(sky.t, 0, 1e9, 0), found: Math.floor(num(sky.found, 0, 1e6, 0)), lit: Math.floor(num(sky.lit, 0, 1e6, 0)), fell: num(sky.fell, -1, 1e14, -1) }
  s.dry = counts(r.dry, item, 1e6)
  s.junk = counts(r.junk, item) as Save['junk']
  s.letters = counts(r.letters, (id) => id in LETTER)
  s.page = typeof r.page === 'string' ? r.page.slice(0, 600) : ''
  if (s.plan && (!ITEMS[s.plan.item] || !(s.plan.n > 0))) s.plan = null
  const real = (t: Save['task']) => !!t && (t.kind === 'skill' ? t.id in ACTIVITY : t.kind === 'dungeon' ? t.id in DUNGEON : t.id in MONSTER)
  s.queue = s.queue.filter(real)
  if (!real(s.task) || (s.task!.kind !== 'skill') !== !!s.fight || (s.fight?.foe && !MONSTER[s.fight.foe.id])) { s.task = null; s.fight = null }
  s.regions.hearthmere = 1
  return s
}

/** for moving a save between devices by hand */
export function exportSave(s: Save): string {
  const bytes = new TextEncoder().encode(pack(s))
  let bin = ''
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return `MYTHARA1.${btoa(bin)}`
}
export function importSave(text: string): { save?: Save; error?: string } {
  const t = text.replace(/\s+/g, '')
  // the second is from before the game was called Mythara; both are nine characters
  if (!t.startsWith('MYTHARA1.') && !t.startsWith('ETERNIA1.')) return { error: 'That does not look like a Mythara save.' }
  try {
    const s = unpack(new TextDecoder().decode(Uint8Array.from(atob(t.slice(9)), (c) => c.charCodeAt(0))))
    return s ? { save: s } : { error: 'The save is damaged or incomplete. Copy all of it and try again.' }
  } catch { return { error: 'The save is damaged or incomplete. Copy all of it and try again.' } }
}

export const BACKUPS = 3
const BACKUP_EVERY = 10 * 60_000
export class Saver {
  private lastBackup = 0
  failed = false
  constructor(public store: SaveStore) {}
  /** the live save, or the newest backup that still opens */
  load(): { save: Save | null; recovered: boolean } {
    const main = this.store.read('save')
    if (main) { const s = unpack(main); if (s) return { save: s, recovered: false } }
    const list = this.backups()
    if (list.length) return { save: list[0].save, recovered: true }
    return { save: null, recovered: !!main }
  }
  save(s: Save, now = Date.now()) {
    s.last = now
    const text = pack(s)
    this.failed = !this.store.write('save', text)
    if (now - this.lastBackup > BACKUP_EVERY) {
      this.lastBackup = now
      const at = Number(this.store.read('backup.at') ?? 0) % BACKUPS
      this.store.write(`backup.${at}`, text)
      this.store.write('backup.at', String((at + 1) % BACKUPS))
    }
  }
  /** sets a save aside where the rolling backups will not replace it */
  keep(s: Save) { this.store.write(`backup.${BACKUPS}`, pack(s)) }
  backups(): { slot: number; save: Save }[] {
    const out: { slot: number; save: Save }[] = []
    for (let i = 0; i <= BACKUPS; i++) { const t = this.store.read(`backup.${i}`); const s = t && unpack(t); if (s) out.push({ slot: i, save: s }) }
    return out.sort((a, b) => b.save.last - a.save.last)
  }
  wipe() { for (const k of ['save', 'backup.at', ...Array.from({ length: BACKUPS + 1 }, (_, i) => `backup.${i}`)]) this.store.remove(k) }
}
