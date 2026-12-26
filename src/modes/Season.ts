import { Store, type ChallengeState } from '../core/Store';
import type { Kit, KitPattern, Difficulty } from '../data/types';
import { Missions, type MissionEvent } from './Missions';
import { award } from './progression';
import type { PenaltyResult } from '../game/PenaltySession';

/**
 * Monthly Season Pass.
 *
 * Every calendar month is a new season with its own theme. Season XP (SP) comes from every shot,
 * save, match, mission and from the daily / weekly challenges. 30 tiers, each with a free reward and
 * a premium reward. Everything is generated from the season id ('2027-01'), so new seasons need no
 * new content and an item from an old season can always be looked up again.
 *
 * Runs entirely on the device (no server): the season follows the phone's date.
 */

export const TIERS = 30;
export const SP_PER_TIER = 2500;
export const DAILY_SP = 500;
export const WEEKLY_SP = 2500;
/** Season 1 = this month. */
const FIRST = { y: 2026, m: 12 };

// ───────────────────────────── themes ─────────────────────────────
export interface Theme { name: string; word: string; accent: string; accent2: string; dark: string; light: string; metal: string; pattern: KitPattern; }
export const THEMES: Theme[] = [
  { name: 'Neon Nights', word: 'Neon', accent: '#ff2e88', accent2: '#00e0ff', dark: '#1a0b2e', light: '#f4f0ff', metal: '#c9b8ff', pattern: 'chevron' },
  { name: 'Frostbite', word: 'Frost', accent: '#7fd6ff', accent2: '#ffffff', dark: '#0b2540', light: '#eef8ff', metal: '#cfe6f5', pattern: 'pinstripe' },
  { name: 'Golden Boot', word: 'Golden', accent: '#f5c518', accent2: '#fff3c4', dark: '#2a1d00', light: '#fffaf0', metal: '#d4af37', pattern: 'sash' },
  { name: 'Jungle Fever', word: 'Jungle', accent: '#28d17c', accent2: '#ffd400', dark: '#0b2a18', light: '#f2fff6', metal: '#9fe0b8', pattern: 'hoops' },
  { name: 'Inferno', word: 'Inferno', accent: '#ff4d00', accent2: '#ffd400', dark: '#2a0a00', light: '#fff4ec', metal: '#ff9a5c', pattern: 'chevron' },
  { name: 'Ocean Drive', word: 'Ocean', accent: '#00c2a8', accent2: '#ff7a00', dark: '#002a40', light: '#effcff', metal: '#8fe3d8', pattern: 'stripes' },
  { name: 'Royal Court', word: 'Royal', accent: '#7b2ff7', accent2: '#f5c518', dark: '#160a2e', light: '#f6f0ff', metal: '#b9a0f0', pattern: 'halves' },
  { name: 'Street Cage', word: 'Cage', accent: '#d5ff3f', accent2: '#ffffff', dark: '#1e1e1e', light: '#f4f4f4', metal: '#a9a9a9', pattern: 'hoops' },
  { name: 'Blossom', word: 'Blossom', accent: '#ff9ec7', accent2: '#ffffff', dark: '#3a0f22', light: '#fff2f8', metal: '#f2c6d9', pattern: 'pinstripe' },
  { name: 'Thunderstruck', word: 'Thunder', accent: '#ffe14d', accent2: '#6cabdd', dark: '#0d1b3d', light: '#f5f8ff', metal: '#c2cde0', pattern: 'sash' },
  { name: 'Crimson Tide', word: 'Crimson', accent: '#e0102e', accent2: '#ffffff', dark: '#1e0006', light: '#fff1f2', metal: '#e8a0a8', pattern: 'stripes' },
  { name: 'Midnight Chrome', word: 'Chrome', accent: '#c0c7d0', accent2: '#00e0ff', dark: '#0b0f18', light: '#f3f6fa', metal: '#e3e8ee', pattern: 'halves' },
];

// ───────────────────────────── calendar ─────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');
export const seasonIdFor = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export function seasonNumber(id: string) {
  const [y, m] = id.split('-').map(Number);
  return Math.max(1, (y - FIRST.y) * 12 + (m - FIRST.m) + 1);
}
export const themeFor = (id: string) => THEMES[(seasonNumber(id) - 1) % THEMES.length];
export function seasonEnds(now = new Date()) { return new Date(now.getFullYear(), now.getMonth() + 1, 1); }
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Monday of this week */
export function weekKey(d: Date) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(m);
}
export function dayEnds(now = new Date()) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); }
export function weekEnds(now = new Date()) {
  const [y, m, d] = weekKey(now).split('-').map(Number);
  return new Date(y, m - 1, d + 7);
}
export function timeLeft(to: Date, now = new Date()) {
  const s = Math.max(0, (to.getTime() - now.getTime()) / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

// ───────────────────────────── rewards ─────────────────────────────
export interface BallDesign { base: string; cols: [string, string, string]; label: string; ink: string; }
export type SeasonItemKind = 'boots' | 'gloves' | 'kit' | 'ball' | 'title' | 'frame' | 'celebration';
/** Season-exclusive goal celebrations (keys of CELEBRATIONS in animation/clips.ts): two per season, rotating. */
export const SEASON_CELEBRATIONS: [string, string][] = [['salute', 'Salute'], ['heart', 'Heart Hands'], ['sky', 'Point to the Sky'], ['bow', 'Take a Bow'], ['calm', 'Calm Down']];
export interface SeasonItem { id: string; kind: SeasonItemKind; name: string; value: any; season: string; }
export type Reward =
  | { kind: 'coins'; n: number }
  | { kind: 'xp'; n: number }
  | { kind: 'boost'; mins: number }
  | { kind: 'item'; item: SeasonItem };

export const DEFAULT_BALL: BallDesign = { base: '#f7f7f5', cols: ['#0d1b3d', '#f5c518', '#c8102e'], label: 'PW PRO', ink: '#0d1b3d' };

const cache = new Map<string, { free: Reward[]; prem: Reward[] }>();
/** The 30 free and 30 premium rewards of a season (index 0 = tier 1). */
export function rewardsFor(id: string) {
  const hit = cache.get(id);
  if (hit) return hit;
  const T = themeFor(id), n = seasonNumber(id);
  const it = (slot: string, kind: SeasonItemKind, name: string, value: any): Reward => ({ kind: 'item', item: { id: `S${id}:${slot}`, kind, name, value, season: id } });
  const kit = (primary: string, secondary: string, pattern: KitPattern, shorts: string, socks: string): Kit => ({ primary, secondary, pattern, shorts, socks });
  const free: Reward[] = [], prem: Reward[] = [];
  for (let t = 1; t <= TIERS; t++) {
    // free track: coins most tiers, an item every 5, boosts and XP sprinkled in
    free.push(
      t === 5 ? it('title1', 'title', `${T.name} Rookie`, `${T.name} Rookie`)
      : t === 10 ? it('boots1', 'boots', `${T.word} Boots`, T.accent)
      : t === 15 ? it('ball1', 'ball', `${T.word} Match Ball`, { base: '#f7f7f5', cols: [T.dark, T.accent, T.accent2 === '#ffffff' ? T.metal : T.accent2], label: `S${n}`, ink: T.dark } as BallDesign)
      : t === 20 ? it('kit1', 'kit', `${T.word} Home Kit`, kit(T.dark, T.accent, 'stripes', T.dark, T.accent))
      : t === 25 ? it('title2', 'title', `Season ${n} Veteran`, `Season ${n} Veteran`)
      : t === 30 ? it('frame1', 'frame', `Season ${n} Frame`, { c1: T.accent, c2: T.dark })
      : t === 12 ? it('cel1', 'celebration', SEASON_CELEBRATIONS[n % 5][1], SEASON_CELEBRATIONS[n % 5][0])
      : t === 8 || t === 18 ? { kind: 'boost', mins: 30 }
      : t % 10 === 3 ? { kind: 'xp', n: 200 }
      : { kind: 'coins', n: 100 + Math.floor(t / 5) * 25 });
    // premium track: something better on every tier
    prem.push(
      t === 1 ? it('kit2', 'kit', `${T.word} Elite Kit`, kit(T.accent, T.dark, T.pattern, T.dark, T.accent))
      : t === 4 ? it('gloves1', 'gloves', `${T.word} Grip Gloves`, T.accent)
      : t === 6 ? it('boots2', 'boots', `${T.word} Elite Boots`, T.accent2 === '#ffffff' ? T.metal : T.accent2)
      : t === 9 ? it('frame2', 'frame', `${T.word} Elite Frame`, { c1: T.accent, c2: T.accent2 })
      : t === 12 ? it('ball2', 'ball', `${T.word} Pro Ball`, { base: T.light, cols: [T.accent, T.dark, T.accent2 === '#ffffff' ? T.metal : T.accent2], label: T.word.toUpperCase(), ink: T.dark } as BallDesign)
      : t === 16 ? it('kit3', 'kit', `${T.word} Away Kit`, kit(T.light, T.accent, 'sash', T.light, T.accent))
      : t === 21 ? it('gloves2', 'gloves', `${T.word} Pro Gloves`, T.metal)
      : t === 24 ? it('title3', 'title', `${T.word} Specialist`, `${T.word} Specialist`)
      : t === 27 ? it('boots3', 'boots', `${T.word} Chrome Boots`, T.metal)
      : t === 29 ? it('title4', 'title', `${T.name} King`, `${T.name} King`)
      : t === 30 ? it('ball3', 'ball', `${T.word} Legend Ball`, { base: T.dark, cols: [T.accent, T.accent2, '#f5c518'], label: 'LEGEND', ink: T.accent } as BallDesign)
      : t === 14 ? it('cel2', 'celebration', SEASON_CELEBRATIONS[(n + 2) % 5][1], SEASON_CELEBRATIONS[(n + 2) % 5][0])
      : t === 3 || t === 11 || t === 19 || t === 26 ? { kind: 'boost', mins: 60 }
      : t % 5 === 2 ? { kind: 'xp', n: 400 }
      : { kind: 'coins', n: 200 + Math.floor(t / 5) * 50 });
  }
  const r = { free, prem };
  cache.set(id, r);
  return r;
}

/** Looks up any season item by id, from any season. */
export function seasonItem(id: string): SeasonItem | null {
  const m = /^S(\d{4}-\d{2}):/.exec(id);
  if (!m) return null;
  const { free, prem } = rewardsFor(m[1]);
  for (const r of [...free, ...prem]) if (r.kind === 'item' && r.item.id === id) return r.item;
  return null;
}
export const ownedSeasonItems = (kind: SeasonItemKind) =>
  Store.career.owned.map(seasonItem).filter((i): i is SeasonItem => !!i && i.kind === kind);

export function rewardLabel(r: Reward) {
  return r.kind === 'coins' ? `${r.n} coins` : r.kind === 'xp' ? `${r.n} XP` : r.kind === 'boost' ? `2× Season XP · ${r.mins} min` : r.item.name;
}

// ───────────────────────────── challenges ─────────────────────────────
interface ChallengeDef { id: string; text: (n: number) => string; daily: number; weekly: number; count: (e: MissionEvent, st: ChallengeState) => number; }
type ShotEv = Extract<MissionEvent, { type: 'shot' }>;
const shot = (e: MissionEvent): e is ShotEv => e.type === 'shot';
const goal = (e: MissionEvent) => shot(e) && e.role === 'shooter' && e.res.outcome === 'goal';
const pen = (r: PenaltyResult) => !r.freeKick;
const top = (r: PenaltyResult) => !!r.placement && r.placement.y > 1.6 && Math.abs(r.placement.x) > 2.3;
const notEasy: Difficulty[] = ['professional', 'worldclass', 'legendary'];

export const CHALLENGES: ChallengeDef[] = [
  { id: 'score', text: (n) => `Score ${n} penalties`, daily: 5, weekly: 30, count: (e) => (goal(e) && pen((e as ShotEv).res) ? 1 : 0) },
  { id: 'fk', text: (n) => `Score ${n} free kick${n > 1 ? 's' : ''}`, daily: 2, weekly: 10, count: (e) => (goal(e) && !pen((e as ShotEv).res) ? 1 : 0) },
  { id: 'saves', text: (n) => `Make ${n} saves as the keeper`, daily: 3, weekly: 15, count: (e) => (shot(e) && e.role === 'keeper' && e.res.outcome !== 'goal' ? 1 : 0) },
  { id: 'win', text: (n) => `Win ${n} shootout${n > 1 ? 's' : ''}`, daily: 1, weekly: 5, count: (e) => (e.type === 'shootout' && e.won ? 1 : 0) },
  { id: 'play', text: (n) => `Play ${n} shootouts`, daily: 2, weekly: 8, count: (e) => (e.type === 'shootout' ? 1 : 0) },
  { id: 'top', text: (n) => `Score ${n} in the top corners`, daily: 2, weekly: 10, count: (e) => (goal(e) && top((e as ShotEv).res) ? 1 : 0) },
  { id: 'perfect', text: (n) => `Get Perfect timing ${n} times`, daily: 3, weekly: 15, count: (e) => (shot(e) && e.role === 'shooter' && e.res.timing === 'Perfect' ? 1 : 0) },
  { id: 'finesse', text: (n) => `Score ${n} Finesse shots`, daily: 2, weekly: 10, count: (e) => (goal(e) && (e as ShotEv).res.style === 'placed' ? 1 : 0) },
  { id: 'power', text: (n) => `Score ${n} shots at 100 km/h or faster`, daily: 2, weekly: 10, count: (e) => (goal(e) && (e as ShotEv).res.speedKmh >= 100 ? 1 : 0) },
  { id: 'panenka', text: (n) => `Score ${n} Panenka${n > 1 ? 's' : ''}`, daily: 1, weekly: 3, count: (e) => (goal(e) && (e as ShotEv).res.style === 'panenka' ? 1 : 0) },
  { id: 'streak', text: (n) => `Score ${n} penalties in a row`, daily: 3, weekly: 6, count: (e) => (shot(e) && e.role === 'shooter' && pen(e.res) ? (e.res.outcome === 'goal' ? 1 : -1) : 0) },
  { id: 'fklong', text: (n) => `Score ${n} free kick${n > 1 ? 's' : ''} from 25 m or further`, daily: 1, weekly: 3, count: (e) => (goal(e) && ((e as ShotEv).res.distance ?? 0) >= 25 ? 1 : 0) },
  { id: 'hardwin', text: (n) => `Win ${n} shootout${n > 1 ? 's' : ''} on Professional or harder`, daily: 1, weekly: 3, count: (e) => (e.type === 'shootout' && e.won && notEasy.includes(e.difficulty) ? 1 : 0) },
];

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
/** The 3 challenges for a day ('d') or week ('w') key. */
export function challengesFor(kind: 'd' | 'w', key: string) {
  const r = rng(kind + key), pool = [...CHALLENGES], out: { def: ChallengeDef; id: string; target: number; text: string }[] = [];
  while (out.length < 3) {
    const def = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const target = kind === 'd' ? def.daily : def.weekly;
    out.push({ def, id: def.id, target, text: def.text(target) });
  }
  return out;
}

// ───────────────────────────── state ─────────────────────────────
export type SeasonNotice =
  | { type: 'tier'; tier: number }
  | { type: 'challenge'; text: string; sp: number; weekly: boolean }
  | { type: 'rollover'; claimed: number; name: string }
  | { type: 'carry'; claimed: number; name: string };
const listeners = new Set<(n: SeasonNotice) => void>();
const emit = (n: SeasonNotice) => listeners.forEach((f) => f(n));
let now = () => new Date();
/** Premium Pass for a season, from the App Store's verified purchases only (set by main.ts from Monetization) */
let premiumSource: (season: string) => boolean = () => false;
/** whether the store has answered yet (until then, last season's premium rewards wait) */
let storeKnown: () => boolean = () => true;

export const Season = {
  /** for tests */
  setClock(fn: () => Date) { now = fn; },
  /** where the Premium Pass comes from: the store's verified purchases (main.ts wires Monetization in) */
  setPremiumSource(fn: (season: string) => boolean, known: () => boolean = () => true) { premiumSource = fn; storeKnown = known; },
  onNotice(fn: (n: SeasonNotice) => void) { listeners.add(fn); return () => listeners.delete(fn); },

  init() {
    this.sync();
    Missions.onEvent((e) => this.record(e));
    Missions.onComplete(() => this.addSP(250));
  },

  get id() { this.sync(); return Store.season.id; },
  get theme() { return themeFor(this.id); },
  get number() { return seasonNumber(this.id); },
  get name() { return `Season ${this.number}: ${this.theme.name}`; },
  get sp() { this.sync(); return Store.season.sp; },
  get tier() { return Math.min(TIERS, Math.floor(this.sp / SP_PER_TIER)); },
  /** SP into the current tier */
  get tierProgress() { return this.tier >= TIERS ? SP_PER_TIER : this.sp % SP_PER_TIER; },
  /** this season's Premium Pass is owned (never read from the save, so editing it unlocks nothing) */
  get premium() { this.sync(); return premiumSource(Store.season.id); },
  get boostLeft() { return Math.max(0, Store.season.boostUntil - now().getTime()); },
  get ends() { return seasonEnds(now()); },
  get rewards() { return rewardsFor(this.id); },
  get dailyEnds() { return dayEnds(now()); },
  get weeklyEnds() { return weekEnds(now()); },

  /** Starts a new season / new day / new week when the date has moved on. */
  sync() {
    const S = Store.season, d = now(), id = seasonIdFor(d);
    let changed = false;
    if (S.id !== id) {
      let claimed = 0;
      const old = S.id;
      if (old) {
        // anything earned but not collected last season is collected automatically
        const { free, prem } = rewardsFor(old), tier = Math.min(TIERS, Math.floor(S.sp / SP_PER_TIER));
        for (let t = 1; t <= tier; t++) if (!S.free.includes(t)) { grant(free[t - 1]); claimed++; }
        // premium rewards: once the store confirms that season's pass (it may not have answered yet at start-up)
        if (tier > S.prem.length) S.carry = { id: old, tier, prem: [...S.prem] };
      }
      Object.assign(S, { id, sp: 0, free: [], prem: [], premium: false });
      changed = true;
      if (old) setTimeout(() => emit({ type: 'rollover', claimed, name: `Season ${seasonNumber(id)}: ${themeFor(id).name}` }), 0);
    }
    const dk = dayKey(d), wk = weekKey(d);
    if (S.daily.key !== dk) { S.daily = { key: dk, p: {}, done: [] }; changed = true; }
    if (S.weekly.key !== wk) { S.weekly = { key: wk, p: {}, done: [] }; changed = true; }
    if (S.carry && storeKnown()) {
      const c = S.carry, { prem } = rewardsFor(c.id);
      let n = 0;
      if (premiumSource(c.id)) for (let t = 1; t <= c.tier; t++) if (!c.prem.includes(t)) { grant(prem[t - 1]); n++; }
      S.carry = null; changed = true;
      if (n) setTimeout(() => emit({ type: 'carry', claimed: n, name: `Season ${seasonNumber(c.id)}` }), 0);
    }
    if (changed) Store.save();
  },

  daily() { this.sync(); return challengesFor('d', Store.season.daily.key).map((c) => this.state(c, Store.season.daily)); },
  weekly() { this.sync(); return challengesFor('w', Store.season.weekly.key).map((c) => this.state(c, Store.season.weekly)); },
  state(c: ReturnType<typeof challengesFor>[number], st: ChallengeState) {
    return { ...c, progress: Math.min(c.target, Math.max(0, st.p[c.id] ?? 0)), done: st.done.includes(c.id) };
  },

  /** 2× Season XP for a while (Season Pass rewards, optional reward ads) */
  addBoost(mins: number) { const S = Store.season, t = now().getTime(); S.boostUntil = Math.max(t, S.boostUntil) + mins * 60000; Store.save(); },

  addSP(n: number, boostable = true) {
    this.sync();
    const S = Store.season, before = this.tier;
    S.sp += Math.round(n * (boostable && this.boostLeft > 0 ? 2 : 1));
    const after = this.tier;
    Store.save();
    if (after > before) emit({ type: 'tier', tier: after });
  },

  /** SP for playing, plus challenge progress. */
  record(e: MissionEvent) {
    this.sync();
    let sp = 0;
    if (e.type === 'shot') {
      const scored = e.res.outcome === 'goal';
      sp = e.role === 'shooter' ? (scored ? (e.res.freeKick ? 80 : 60) : 20) : (scored ? 20 : 60);
    } else if (e.type === 'shootout') sp = e.won ? 300 : 100;
    else if (e.type === 'tournament') sp = e.won ? 1000 : 0;
    else if (e.type === 'tutorial') sp = 500;
    const S = Store.season;
    for (const [kind, st] of [['d', S.daily], ['w', S.weekly]] as const) {
      for (const c of challengesFor(kind, st.key)) {
        if (st.done.includes(c.id)) continue;
        const n = c.def.count(e, st);
        if (!n) continue;
        st.p[c.id] = n < 0 ? 0 : (st.p[c.id] ?? 0) + n;
        if (st.p[c.id] >= c.target) {
          st.done.push(c.id);
          const bonus = kind === 'd' ? DAILY_SP : WEEKLY_SP;
          sp += bonus;
          emit({ type: 'challenge', text: c.text, sp: bonus, weekly: kind === 'w' });
        }
      }
    }
    if (sp) this.addSP(sp); else Store.save();
  },

  canClaim(track: 'free' | 'prem', tier: number) {
    const S = Store.season;
    if (tier > this.tier) return false;
    if (track === 'prem' && !this.premium) return false;
    return !(track === 'free' ? S.free : S.prem).includes(tier);
  },
  isClaimed(track: 'free' | 'prem', tier: number) { return (track === 'free' ? Store.season.free : Store.season.prem).includes(tier); },
  claim(track: 'free' | 'prem', tier: number) {
    if (!this.canClaim(track, tier)) return null;
    const r = (track === 'free' ? this.rewards.free : this.rewards.prem)[tier - 1];
    (track === 'free' ? Store.season.free : Store.season.prem).push(tier);
    grant(r);
    Store.save();
    return r;
  },
  get claimable() {
    let n = 0;
    for (let t = 1; t <= this.tier; t++) { if (this.canClaim('free', t)) n++; if (this.canClaim('prem', t)) n++; }
    return n;
  },
  claimAll() {
    const got: Reward[] = [];
    for (let t = 1; t <= this.tier; t++) for (const tr of ['free', 'prem'] as const) { const r = this.claim(tr, t); if (r) got.push(r); }
    return got;
  },
};

function grant(r: Reward) {
  if (r.kind === 'coins') award(0, r.n, 0);
  else if (r.kind === 'xp') award(r.n, 0, Math.round(r.n / 10));
  else if (r.kind === 'boost') { const S = Store.season, t = now().getTime(); S.boostUntil = Math.max(t, S.boostUntil) + r.mins * 60000; }
  else if (!Store.career.owned.includes(r.item.id)) Store.career.owned.push(r.item.id);
  Store.save();
}

/** The equipped match ball. */
export function ballDesign(): BallDesign {
  const it = Store.profile.ball ? seasonItem(Store.profile.ball) : null;
  return it && it.kind === 'ball' && Store.career.owned.includes(it.id) ? it.value : DEFAULT_BALL;
}
export function equippedFrame(): { c1: string; c2: string } | null {
  const it = Store.profile.frame ? seasonItem(Store.profile.frame) : null;
  return it && it.kind === 'frame' && Store.career.owned.includes(it.id) ? it.value : null;
}
export function equippedTitle(): string {
  const it = Store.profile.title ? seasonItem(Store.profile.title) : null;
  return it && it.kind === 'title' && Store.career.owned.includes(it.id) ? it.value : '';
}
