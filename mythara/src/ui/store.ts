/** The running game and everything the interface shares: the loop, saving, time away, messages and which page is open. */
import type { VNode } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { setMood } from '../audio/music'
import { hush, play, setVolume, SKILL_SOUND, wake } from '../audio/sound'
import { ACTIVITY, BY_SKILL } from '../data/activities'
import { LEGEND } from '../data/legends'
import { ITEMS } from '../data/items'
import { LETTER } from '../data/letters'
import { SKY } from '../data/sky'
import { ACHIEVEMENT, PET } from '../data/meta'
import { MONSTER } from '../data/monsters'
import { QUEST } from '../data/quests'
import { ARTISAN, GATHERING, SKILL } from '../data/skills'
import { REGION } from '../data/world'
import { Game, type GameEvent, type Ok, type Tally } from '../engine/game'
import { LocalStore, pack, Saver, unpack } from '../engine/save'
import { newSave, type Save } from '../engine/state'
import { credit, serverTime } from '../engine/time'
import type { Rarity } from '../engine/types'
import { fmt, setShort } from './format'

export interface Toast { id: number; tone: 'good' | 'bad' | 'plain' | 'gold'; text: string; icon?: string; sub?: string; rarity?: Rarity; big?: boolean; n?: number; key?: string }
export interface Floater { id: number; on: 'foe' | 'me'; n: number; kind: string; x: number }
/** numbers take turns across four lanes, so two blows landing together can both be read */
const LANES = [24, 66, 42, 82]
export interface Feed { id: number; icon: string; text: string; tone?: string; at: number }

export const app = {
  g: null as unknown as Game,
  saver: new Saver(new LocalStore()),
  ready: false,
  fresh: false,
  page: 'home',
  arg: '',
  sheet: null as (() => VNode) | null,
  toasts: [] as Toast[],
  floaters: [] as Floater[],
  feed: [] as Feed[],
  gains: [] as { id: number; activity: string; text: string }[],
  shake: 0,
  entrance: null as { id: string; at: number } | null,
  away: null as Tally | null,
  tickAt: 0,
  recovered: false,
  cloud: 'none' as 'none' | 'checking' | 'on' | 'error',
  cloudAt: 0,
  waiting: false,
  /** true when another tab has taken over, 'device' when another device has */
  otherTab: false as boolean | 'device',
  /** two saves that have both been played: the player picks */
  clash: null as { here: Save; there: Save } | null,
}
let uid = 1
const subs = new Set<() => void>()
export const bump = () => { for (const f of subs) f() }
export function useGame(): Game {
  const [, set] = useState(0)
  useEffect(() => { const f = () => set((x) => x + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return app.g
}

// ---------------------------------------------------------------- moving about
/** what the music should feel like on a page */
function moodOf(page: string, arg: string) {
  if (page === 'combat') return 'battle'
  if (page === 'dungeons') return 'deep'
  if (page === 'world' || page === 'region' || page === 'quests') return 'road'
  if (page === 'skill') return (GATHERING as string[]).includes(arg) ? 'wilds' : (ARTISAN as string[]).includes(arg) ? 'forge' : 'battle'
  return 'hearth'
}
export function go(page: string, arg = '') {
  const h = arg ? `${page}-${arg.replace(/_/g, '-')}` : page
  app.sheet = null
  if (location.hash.slice(1) !== h) { try { location.hash = h } catch { /* some frames refuse */ } }
  route(page, arg)
}
export function route(page: string, arg: string) {
  setMood(moodOf(page, arg))
  const moved = app.page !== page || app.arg !== arg
  if (moved) app.sheet = null
  app.page = page
  app.arg = arg
  if (moved) requestAnimationFrame(() => { document.getElementById('main')?.scrollTo(0, 0) })
  bump()
}
export function readHash() { const h = decodeURIComponent(location.hash.slice(1)); if (!h) return; const i = h.indexOf('-'); route(i < 0 ? h : h.slice(0, i), i < 0 ? '' : h.slice(i + 1).replace(/-/g, '_')) }
export const open = (f: () => VNode) => { app.sheet = f; bump() }
export const close = () => { app.sheet = null; bump() }

// ---------------------------------------------------------------- messages
export function toast(t: Omit<Toast, 'id'>) {
  if (t.key) { const old = app.toasts.find((x) => x.key === t.key); if (old) { old.n = (old.n ?? 1) + (t.n ?? 1); old.text = t.text; fade(old); bump(); return } }
  const x: Toast = { ...t, id: uid++ }
  app.toasts = [...app.toasts.slice(-3), x]
  fade(x)
  bump()
}
const fading = new Map<number, ReturnType<typeof setTimeout>>()
function fade(x: Toast) {
  clearTimeout(fading.get(x.id))
  fading.set(x.id, setTimeout(() => { fading.delete(x.id); app.toasts = app.toasts.filter((y) => y !== x); bump() }, x.big ? 5200 : 3200))
}
const note = (icon: string, text: string, tone?: string) => { app.feed = [{ id: uid++, icon, text, tone, at: Date.now() }, ...app.feed].slice(0, 24) }
/** something was chosen since the account copy was last written */
let acted = false
/** runs a game action, and says why when it is refused */
export function act(r: Ok, sound = 'tap'): boolean {
  if (r.ok) { play(sound); acted = true }
  else { play('bad'); toast({ tone: 'bad', text: r.why, key: r.why }) }
  bump()
  return r.ok
}
export const unlocksAt = (skill: string, level: number) => (BY_SKILL[skill] ?? []).filter((a) => a.level === level)

function hear(e: GameEvent) {
  const s = app.g.s
  switch (e.type) {
    case 'level': {
      play('level')
      const u = unlocksAt(e.skill, e.level)
      toast({ tone: 'gold', big: true, icon: `skills/${e.skill}`, text: `${SKILL[e.skill].name} ${e.level}`, sub: e.level === 99 ? 'Mastered. A cape of accomplishment is in your bank.' : e.level === 200 ? `The summit. ${ITEMS[LEGEND[e.skill]].name} is in your bank.` : e.level > 99 ? 'Your permanent bonus has grown.' : u.length ? `Now open: ${u.slice(0, 3).map((a) => a.name).join(', ')}${u.length > 3 ? ` and ${u.length - 3} more` : ''}` : undefined })
      note(`skills/${e.skill}`, `${SKILL[e.skill].name} reached level ${e.level}`, 'gold')
      break
    }
    case 'mastery':
      if (e.level % 10 === 0 || e.level === 99) { play('mastery'); toast({ tone: 'plain', icon: ACTIVITY[e.activity].icon, text: `${ACTIVITY[e.activity].name}: mastery ${e.level}`, key: `m${e.activity}` }) }
      break
    case 'item': {
      const d = ITEMS[e.item]
      if (e.rare) { play('rare'); toast({ tone: 'gold', big: true, icon: d.icon, text: d.name, sub: e.first ? 'Rare find, and the first in your collection' : 'Rare find', rarity: d.rarity }); note(d.icon, `Rare find: ${d.name}`, d.rarity) }
      else if (e.first && d.type !== 'resource') note(d.icon, `First ${d.name}`, d.rarity)
      break
    }
    case 'toast': if (s.settings.toasts || e.tone !== 'plain') toast({ tone: e.tone, text: e.text, icon: e.icon, key: e.text }); break
    case 'achievement': { const a = ACHIEVEMENT[e.id]; play('mastery'); toast({ tone: 'gold', icon: a.icon, text: a.name, sub: `Achievement · ${a.text}` }); note(a.icon, `Achievement: ${a.name}`, 'gold'); break }
    case 'quest': { const q = QUEST[e.id]; if (e.what === 'done') { play('quest'); note(`people/${q.giver}`, `Quest finished: ${q.name}`, 'gold') } else toast({ tone: 'plain', icon: `people/${q.giver}`, text: q.name, sub: 'Next step ready' }); break }
    case 'pet': { const p = PET[e.id]; play('rare'); toast({ tone: 'gold', big: true, icon: p.icon, text: p.name, sub: 'A new companion has decided to follow you', rarity: p.rarity }); note(p.icon, `${p.name} joined you`, p.rarity); break }
    case 'secret': { const x = REGION[e.region].secrets.find((y) => y.id === e.id)!; play('quest'); toast({ tone: 'gold', big: true, icon: `regions/${e.region}`, text: `Discovered: ${x.name}`, sub: x.reward?.text ?? x.text }); note(`regions/${e.region}`, `Discovered ${x.name}`, 'gold'); break }
    case 'region': if (e.id !== 'hearthmere') { toast({ tone: 'gold', big: true, icon: `regions/${e.id}`, text: REGION[e.id].name, sub: 'A new region is open to you' }); note(`regions/${e.id}`, `${REGION[e.id].name} is open`, 'gold') } break
    case 'boss': { const m = MONSTER[e.id]; note(m.art, `Defeated ${m.name}${e.best ? ', a personal best' : ''}`, 'gold'); if (e.best && s.kills[e.id] > 1) toast({ tone: 'gold', icon: m.art, text: `${m.name}: best time ${(e.ms / 1000).toFixed(1)}s` }); break }
    case 'opened': break
    case 'done': {
      const a = ACTIVITY[e.activity]
      if (app.page === 'skill' || app.page === 'home') play(e.ok ? SKILL_SOUND[a.skill] ?? 'tap' : 'miss')
      if (app.page === 'skill' && app.arg === a.skill) {
        const text = e.ok ? (e.items[0] ? `+${fmt(e.items[0].n)}` : `+${fmt(e.xp)} XP`) : 'Failed'
        const f = { id: uid++, activity: e.activity, text }
        app.gains = [...app.gains.slice(-4), f]
        setTimeout(() => { app.gains = app.gains.filter((x) => x !== f) }, 1100)
      }
      break
    }
    case 'hit': {
      if (app.page !== 'combat') break
      play(e.kind === 'miss' ? 'miss' : e.kind === 'block' ? 'block' : e.kind === 'heal' ? 'eat' : e.kind === 'special' ? 'special' : e.kind === 'crit' ? 'crit' : e.kind === 'dot' ? '' : e.on === 'foe' ? 'hit' : 'hurt', 70)
      const f = { id: uid++, on: e.on, n: e.n, kind: e.kind, x: LANES[uid % 4] + Math.random() * 6 - 3 }
      app.floaters = [...app.floaters.slice(-9), f]
      setTimeout(() => { app.floaters = app.floaters.filter((x) => x !== f) }, 1000)
      if (e.kind === 'ability' || e.kind === 'special' || e.kind === 'crit') app.shake = performance.now()
      break
    }
    case 'defeat': play('death'); toast({ tone: 'bad', big: true, icon: 'items/bones', text: 'You were defeated', sub: `by ${e.by}. You wake up sore, but alive.` }); break
    case 'star': play('star'); if (s.settings.toasts) toast({ tone: 'plain', icon: 'items/star_fragment', text: 'A star is falling', sub: 'Catch it and it brings another', key: 'star' }); break
    case 'constellation': { const c = SKY.find((x) => x.id === e.id)!; play('quest'); note('items/star_fragment', `${c.name} is back in the sky`, 'gold'); if (app.page !== 'sky') toast({ tone: 'gold', big: true, icon: 'items/star_fragment', text: c.name, sub: c.text }); break }
    case 'letter': { const l = LETTER[e.id]; play('quest'); toast({ tone: 'gold', big: true, icon: 'items/scroll', text: 'You found a letter', sub: `From somebody called ${l.name}. It is in your handwriting.` }); note('items/scroll', `Found a letter from ${l.name}`, 'gold'); break }
    case 'foe': if (MONSTER[e.id].boss && s.fight) { app.entrance = { id: e.id, at: performance.now() }; if (app.page === 'combat') play('boss') } break
    case 'stop': toast({ tone: 'plain', text: e.reason, key: e.reason }); note('items/scroll', e.reason); break
  }
  for (const f of heard) f(e)
}
/** pages that want to react to events themselves */
export const heard = new Set<(e: GameEvent) => void>()

// ---------------------------------------------------------------- time
let srv0: number | undefined, p0 = 0
const serverNow = () => (srv0 === undefined ? undefined : srv0 + performance.now() - p0)
const AWAY = 60_000
let timer = 0, savedAt = 0, drawnAt = 0

function use(save: Save) {
  app.g = new Game(save)
  app.g.on(hear)
  setShort(save.settings.numbers === 'short')
  setVolume(save.settings.sound, save.settings.music)
  document.documentElement.classList.toggle('still', !save.settings.motion)
  document.documentElement.classList.toggle('large', save.settings.big)
}
export function applySettings() { const s = app.g.s.settings; setShort(s.numbers === 'short'); setVolume(s.sound, s.music); wake(); document.documentElement.classList.toggle('still', !s.motion); document.documentElement.classList.toggle('large', s.big); bump() }

async function catchUp(look = true) {
  if (app.waiting) return
  app.waiting = true
  if (look) await meanwhile()
  if (app.otherTab) { app.waiting = false; bump(); return }
  const t = await serverTime()
  if (t !== undefined) { srv0 = t; p0 = performance.now() }
  const s = app.g.s, now = Date.now()
  const c = credit({ last: s.last, lastServer: s.lastServer }, now, serverNow())
  if (c.ms > 0) {
    const r = app.g.away(c.ms)
    if (c.ms > 2 * AWAY && (r.actions || Object.keys(r.kills).length || r.ready.length || r.stop)) app.away = r
  }
  if (c.suspicious) toast({ tone: 'plain', text: 'Your device clock moved, so only real time was counted.' })
  s.last = now
  app.waiting = false
  saveNow()
  bump()
}
function tick() {
  const g = app.g
  if (!app.ready || app.waiting || app.otherTab) return
  const now = Date.now(), dt = now - g.s.last
  if (dt > AWAY || dt < -1000) { void catchUp(); return }
  if (dt > 0) { g.advance(dt); g.s.last = now }
  app.tickAt = performance.now()
  if (document.hidden) { if (now - savedAt > 60_000) saveNow(); return }
  if (app.tickAt - drawnAt > 230) { drawnAt = app.tickAt; bump() }
  if (now - savedAt > 15_000) saveNow()
  if (acted && now - app.cloudAt > 15_000 && now - cloudTried > 15_000) void cloudSave(true)
}
export function saveNow() {
  if (!app.g || app.otherTab || app.fresh) return
  savedAt = Date.now()
  const n = serverNow()
  if (n !== undefined) app.g.s.lastServer = n
  app.saver.save(app.g.s, savedAt)
  void cloudSave()
}
/** how far the current action has got, smooth between ticks */
export const since = () => (app.waiting ? 0 : Math.min(400, performance.now() - app.tickAt))

// ---------------------------------------------------------------- saves that follow the player, where the host offers them
interface Snap { exists: boolean; data(): Record<string, unknown>; metadata?: { fromCache?: boolean } }
interface Doc { get(): Promise<Snap>; set(x: Record<string, unknown>): Promise<unknown> }
type Claude = { use?: (n: string) => Promise<unknown>; hot?: { data?: { page?: string; arg?: string }; snapshot(f: () => unknown): void } }
const host = () => (window as unknown as { claude?: Claude }).claude
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** this visit's name on the account copy, so that another device writing there is noticed */
const me = Math.random().toString(36).slice(2)
let doc: Doc | null = null, lastBy: unknown, cloudBusy = false, cloudTried = 0

/** finds the account copy. Until this has finished without trouble nothing is written there. */
async function cloudOpen(): Promise<{ doc: Doc; by: unknown; save: Save | null } | null> {
  const c = host()
  if (!c?.use) return null
  app.cloud = 'checking'
  try {
    const got = await Promise.race([Promise.all([c.use('db'), c.use('user')]), wait(90_000)])
    const [db, user] = (got ?? [null, null]) as [{ doc(p: string): Doc } | null, { id(): Promise<string | null> } | null]
    const id = await user?.id()
    if (!db || !id) { app.cloud = 'none'; return null }
    const d = db.doc(`data/users/${id}/save`)
    let snap = await d.get()
    for (let n = 0; snap.metadata?.fromCache && n < 4; n++) { await wait(2500); snap = await d.get() }
    if (snap.metadata?.fromCache) { app.cloud = 'error'; return null }
    const x = snap.exists ? snap.data() : {}
    const save = x.text ? unpack(String(x.text)) : null
    // a copy that cannot be read is left alone
    if (x.text && !save) { app.cloud = 'error'; return null }
    return { doc: d, by: x.by, save }
  } catch { app.cloud = 'error'; return null }
}
async function cloudSave(force = false) {
  if (!doc || cloudBusy || app.fresh || app.clash || app.otherTab || (!force && Date.now() - app.cloudAt < 60_000)) return
  cloudBusy = true
  acted = false
  cloudTried = Date.now()
  try {
    const now = await doc.get(), by = now.exists ? now.data().by : undefined
    if (now.metadata?.fromCache) app.cloud = 'error'
    else if (by !== me && by !== lastBy) { app.saver.save(app.g.s); app.otherTab = 'device'; bump() }
    else {
      const at = app.g.s.last
      await doc.set({ text: pack(app.g.s), at, by: me, name: app.g.s.name, total: app.g.total() })
      agree(me, at)
      app.cloudAt = Date.now(); app.cloud = 'on'
    }
  } catch { app.cloud = 'error' }
  cloudBusy = false
}
/** the last account copy this device agreed with: who wrote it, and the moment in the game it stood at */
type Seen = { by: unknown; at: number }
const seen = (): Seen | null => { try { return JSON.parse(app.saver.store.read('seen') ?? 'null') as Seen | null } catch { return null } }
const agree = (by: unknown, at: number) => { lastBy = by; app.saver.store.write('seen', JSON.stringify({ by, at })) }
/** the account is written once a minute, so this much can be played before the next copy */
const SLACK = 90_000
/** which copy to carry on with, or 'ask' when both have been played since they last agreed */
export function choose(here: Save | null, last: Seen | null, there: Save, by: unknown): 'here' | 'there' | 'ask' {
  if (!here) return 'there'
  if (last && last.by === by) return 'here'
  if (here.created !== there.created) return 'ask'
  if (here.last === there.last || (last && here.last - last.at < SLACK)) return 'there'
  return 'ask'
}
async function follow(hereSave: Save | null) {
  const c = await cloudOpen()
  if (!c) { bump(); return }
  // a game begun while the account was being checked counts as a save of its own
  const pick = c.save ? choose(app.fresh ? null : hereSave ?? app.g.s, seen(), c.save, c.by) : 'here'
  doc = c.doc
  app.cloud = 'on'
  lastBy = c.by
  if (pick === 'ask') app.clash = { here: app.g.s, there: c.save! }
  else if (pick === 'there') { agree(c.by, c.save!.last); await take(c.save!) }
  else void cloudSave(true)
  bump()
}
async function take(s: Save) { if (!app.fresh) app.saver.keep(app.g.s); use(s); app.fresh = false; app.away = null; await catchUp(false) }
/** coming back to a page left open: if another device has played on since, continue from there */
async function meanwhile() {
  if (!doc) return
  try {
    const x = await Promise.race([doc.get(), wait(4000)])
    if (!x || x.metadata?.fromCache || !x.exists) return
    const d = x.data()
    if (d.by === me || d.by === lastBy) return
    const there = d.text ? unpack(String(d.text)) : null, last = seen()
    if (there && last && app.g.s.last - last.at < SLACK && there.created === app.g.s.created) { app.saver.keep(app.g.s); agree(d.by, there.last); use(there) }
    else app.otherTab = 'device'
  } catch { /* offline: carry on here, and the next account save will notice */ }
}
/** the player's answer when two saves disagree. The other one stays in this device's backups. */
export async function settle(which: 'here' | 'there') {
  const c = app.clash
  if (!c) return
  app.clash = null
  agree(lastBy, 0)
  if (which === 'there') await take(c.there)
  else { app.saver.keep(c.there); saveNow() }
  await cloudSave(true)
  bump()
}

// ---------------------------------------------------------------- starting
export async function boot() {
  const { save, recovered } = app.saver.load()
  app.recovered = recovered && !!save
  const hot = host()?.hot
  hot?.snapshot(() => { saveNow(); return { page: app.page, arg: app.arg } })
  // what this device really had, before the time away is added to it
  const was = save ? structuredClone(save) : null
  use(save ?? newSave('Adventurer', Date.now()))
  app.fresh = !save
  if (hot?.data?.page) route(hot.data.page, hot.data.arg ?? '')
  else readHash()
  if (save) await catchUp()
  app.ready = true
  app.tickAt = performance.now()
  bump()
  void follow(was)
}
export function begin(name: string, look: number) {
  app.g.s.name = name.trim().slice(0, 20) || 'Adventurer'
  app.g.s.look.skin = look
  app.g.s.last = Date.now()
  app.fresh = false
  app.g.startQuest('main_1')
  saveNow()
  bump()
}
export function loadInto(s: Save) { use(s); app.fresh = false; app.g.s.last = Date.now(); app.saver.save(app.g.s); void cloudSave(true); app.away = null; go('home') }
export function restart() { app.saver.wipe(); void doc?.set({ text: '', at: Date.now(), by: me }).then(() => agree(me, 0), () => {}); use(newSave('Adventurer', Date.now())); app.fresh = true; app.feed = []; go('home') }

/** what the keyboard does, filled in by the pages it belongs to */
export const shortcut = { find: () => {}, keys: {} as Record<string, () => void> }
export function start() {
  timer = window.setInterval(tick, 100)
  void timer
  addEventListener('hashchange', readHash)
  addEventListener('pointerdown', wake, { passive: true })
  addEventListener('keydown', (e) => {
    wake()
    if (e.key === 'Escape') { if (app.away) app.away = null; close(); return }
    if (app.fresh || app.otherTab || app.clash) return
    const typing = /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? '')
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); shortcut.find(); return }
    if (typing || app.sheet || app.away || e.ctrlKey || e.metaKey || e.altKey) return
    const f = shortcut.keys[e.key.toLowerCase()]
    if (f) { e.preventDefault(); f() }
  })
  document.addEventListener('visibilitychange', () => { hush(document.hidden); if (document.hidden) { saveNow(); void cloudSave(true) } else tick() })
  addEventListener('pagehide', () => saveNow())
  // two tabs would fight over one save: the newest one plays, the other waits
  try {
    const ch = new BroadcastChannel('mythara'), me = Math.random()
    ch.postMessage(me)
    ch.onmessage = (e) => { if (e.data !== me) { if (!app.otherTab) saveNow(); app.otherTab = true; bump() } }
  } catch { /* old browser: nothing to coordinate */ }
}

// ---------------------------------------------------------------- bars that move every frame
type Live = { el: HTMLElement; f: () => number }
const lives = new Set<Live>()
let running = false
function frame() {
  if (!lives.size) { running = false; return }
  if (!document.hidden) for (const l of lives) { const p = Math.max(0, Math.min(1, l.f())); l.el.style.transform = `scaleX(${p.toFixed(4)})` }
  requestAnimationFrame(frame)
}
export function live(el: HTMLElement, f: () => number) { const l = { el, f }; lives.add(l); if (!running) { running = true; requestAnimationFrame(frame) } return () => { lives.delete(l) } }
