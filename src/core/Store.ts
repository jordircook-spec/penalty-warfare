import { emptyScout, type ScoutFile } from '../ai/Scouting';
import type { Appearance, Badge, Difficulty, Kit, StadiumId } from '../data/types';

export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export interface Settings {
  /** 'auto' picks a tier for the device and adapts the resolution to hold the frame rate */
  quality: Quality;
  master: number; crowd: number; sfx: number; music: number;
  replays: 'always' | 'goals' | 'off';
  aimAssist: boolean; showTrajectory: boolean; cameraShake: boolean;
  mouseSensitivity: number;
  /** Touch devices: go fullscreen (and lock landscape where supported) on first touch. */
  autoFullscreen: boolean;
  /** screen orientation: rotate freely, or lock to one */
  orientation: 'auto' | 'portrait' | 'landscape';
  /** cutscene length: full walk-ins and long celebrations, or straight to the action */
  pace: 'cinematic' | 'standard' | 'quick';
  /** touch layout: SHOOT button on the right (default) or left */
  hand: 'right' | 'left';
  buttonSize: 'small' | 'medium' | 'large';
  /** hold-and-release charging, or tap to start / tap to stop */
  powerMode: 'hold' | 'tap';
  haptics: boolean;
  colorblind: boolean;
  reduceMotion: boolean;
  /** multiplies the automatic UI scale (0.85 .. 1.3) */
  uiScale: number;
  /** on-screen control hints: always, only for your first kicks, or never */
  hints: 'always' | 'auto' | 'off';
  fpsCap: 30 | 60;
  showFps: boolean;
  /** detailed rigged player models, or the classic lightweight players (applies after a restart) */
  players: 'detailed' | 'classic';
  /** penalty cameras: your view while you take the kick, and while you are in goal (also switched mid-match) */
  camShoot: 'broadcast' | 'player' | 'low' | 'high';
  camKeep: 'behind' | 'eye' | 'net';
}
export interface CareerStats {
  taken: number; scored: number; missed: number; savedAgainst: number;
  facedAsKeeper: number; savesMade: number;
  shootoutsWon: number; shootoutsPlayed: number; tournamentWins: number;
  streak: number; bestStreak: number; woodwork: number; panenkas: number;
}
/** one of your teammates (or your goalkeeper) in your own club */
export interface SquadMate { name: string; number: number; look: Appearance }
/** your club's squad: four teammates, a goalkeeper, and the order the five of you take penalties in (0 = you) */
export interface Squad { mates: SquadMate[]; keeper: SquadMate; order: number[] }
export interface Profile {
  name: string; look: Appearance; number: number;
  team: { name: string; short: string; kit: Kit; gkKit: Kit; badge: Badge };
  runup: string; celebration: string;
  /** national team the player represents ('' = their own custom club) */
  nation: string;
  /** asked to pick a nation yet (first launch) */
  nationAsked: boolean;
  /** the custom club, kept while playing for a nation */
  club?: { name: string; short: string; kit: Kit; gkKit: Kit; badge: Badge };
  /** your club's teammates, keeper and penalty order (made from the defaults the first time: src/modes/squad.ts) */
  squad?: Squad;
  /** equipped season cosmetics ('' = default) */
  ball: string; title: string; frame: string;
}
export interface Career {
  started: boolean; level: number; xp: number; coins: number; reputation: number;
  owned: string[]; completed: string[]; stats: CareerStats;
  /** your player's trained skills (src/modes/skills.ts) */
  skills: SkillsData;
}
export type SkillId = 'FIN' | 'PLA' | 'POW' | 'TIM' | 'CMP' | 'GK';
export type SkillSet = Record<SkillId, number>;
export interface SkillsData {
  /** 0 = not set up yet (a new player, or a save from before version 1.3) */
  v: number;
  /** each skill's rating (40–99) */
  val: SkillSet;
  /** practice towards each skill's next +1 */
  xp: SkillSet;
  /** +1s bought with skill points, and the points paid for them (a reset gives the points back) */
  bought: SkillSet; paid: SkillSet;
  /** unspent skill points (3 a level) */
  points: number;
  /** resets used: the first one is free */
  resets: number;
  /** equipped trait ids (up to 2) */
  traits: string[];
  /** the card rating and tier the player has already seen celebrated */
  ovrSeen: number; tierSeen: string;
  /** the card rating over time */
  hist: { t: number; o: number }[];
  /** skill practice from training drills today (there is a daily limit) */
  drill: { day: string; xp: number };
}
export interface MissionsData { progress: Record<string, number>; claimed: string[]; tutorialDone: boolean; tutorialOffered: boolean; }
export interface ChallengeState { key: string; p: Record<string, number>; done: string[]; }
export interface SeasonData {
  /** premium: no longer read (the Premium Pass comes only from the App Store's verified purchases); kept so old saves load */
  id: string; sp: number; free: number[]; prem: number[]; premium: boolean; boostUntil: number;
  daily: ChallengeState; weekly: ChallengeState;
  /** last season's premium rewards still to collect, once the store confirms that season's Premium Pass */
  carry: { id: string; tier: number; prem: number[] } | null;
}
/** One finished shootout (single-player), newest first in Store.history. */
export interface MatchRecord {
  t: number; mode: 'quick' | 'career' | 'tournament' | 'other'; title: string; opp: string; oppBadge: Badge;
  us: number; them: number; won: boolean; diff: Difficulty; scored: number; taken: number; saves: number; faced: number; fastest: number; kicks: number;
}
/** Where one of the player's penalties crossed the goal line (metres from the centre / ground) and how it ended. */
export interface ShotDot { x: number; y: number; o: 'g' | 's' | 'm' | 'w'; }
export interface Records { fastest: number; biggestWin: number; mostSaves: number; longest: number; perfectTimings: number; }
/** A knockout cup in progress, by team id (rebuilt from the team list when resumed). */
export interface SavedTie { a: string; b: string; sa?: number; sb?: number; w?: string; }
export interface SavedTourney { name: string; rounds: SavedTie[][]; userId: string; difficulty: Difficulty; stadium: StadiumId; round: number; eliminated: boolean; career?: string; t: number; }
export interface SaveData {
  v: number; settings: Settings; profile: Profile; career: Career; missions: MissionsData; season: SeasonData; scout: ScoutFile;
  lastQuick?: { home: string; away: string; stadium: StadiumId; difficulty: Difficulty };
  /** the last Warfare Cup setup, so the next one starts the same way */
  lastCup?: { team: string; stadium: StadiumId; difficulty: Difficulty };
  history: MatchRecord[]; shotMap: ShotDot[]; records: Records;
  tourneys: { cup: SavedTourney | null; career: SavedTourney | null };
  /** penalties faced in goal since the version 1.2 keeper controls (tips show for the first few) */
  keeperKicks: number;
  /** the free daily supply crate: the day it was last opened, its streak day (1–7) and crates opened in all */
  crate: { day: string; streak: number; total: number };
}

const KEY = 'penalty-kings-save';
const skillSet = (v: number): SkillSet => ({ FIN: v, PLA: v, POW: v, TIM: v, CMP: v, GK: v });
export const emptySkills = (): SkillsData => ({ v: 0, val: skillSet(50), xp: skillSet(0), bought: skillSet(0), paid: skillSet(0), points: 0, resets: 0, traits: [], ovrSeen: 0, tierSeen: '', hist: [], drill: { day: '', xp: 0 } });
export const emptyStats = (): CareerStats => ({ taken: 0, scored: 0, missed: 0, savedAgainst: 0, facedAsKeeper: 0, savesMade: 0, shootoutsWon: 0, shootoutsPlayed: 0, tournamentWins: 0, streak: 0, bestStreak: 0, woodwork: 0, panenkas: 0 });

export const defaultSettings = (): Settings => ({
  quality: 'auto', autoFullscreen: true, orientation: 'auto', master: 0.8, crowd: 0.8, sfx: 0.9, music: 0.6, replays: 'goals',
  aimAssist: false, showTrajectory: false, cameraShake: true, mouseSensitivity: 1,
  pace: 'standard', hand: 'right', buttonSize: 'medium', powerMode: 'hold', haptics: true, colorblind: false,
  reduceMotion: typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  uiScale: 1, hints: 'auto', fpsCap: 60, showFps: false, players: 'detailed',
  camShoot: 'broadcast', camKeep: 'behind',
});

const defaults = (): SaveData => ({
  v: 1,
  settings: defaultSettings(),
  profile: {
    name: 'A. Rookie', number: 10,
    look: { skin: '#d29f7a', hair: 'quiff', hairColor: '#2b1d14', beard: true, boots: '#dccfb2', gloves: '#e8e8e8', height: 1, build: 1, face: 0 },
    team: {
      name: 'Warfare FC', short: 'WFC',
      kit: { primary: '#0d1b3d', secondary: '#f5c518', pattern: 'plain', shorts: '#0d1b3d', socks: '#f5c518' },
      gkKit: { primary: '#ff3d7f', secondary: '#1b0b14', pattern: 'plain', shorts: '#1b0b14', socks: '#ff3d7f' },
      badge: { shape: 'shield', pattern: 'plain', emblem: 'crown', c1: '#0d1b3d', c2: '#f5c518', c3: '#ffffff' },
    },
    runup: 'standard', celebration: 'fist', ball: '', title: '', frame: '', nation: '', nationAsked: false,
  },
  missions: { progress: {}, claimed: [], tutorialDone: false, tutorialOffered: false },
  season: { id: '', sp: 0, free: [], prem: [], premium: false, boostUntil: 0, daily: { key: '', p: {}, done: [] }, weekly: { key: '', p: {}, done: [] }, carry: null },
  scout: emptyScout(),
  history: [], shotMap: [], records: { fastest: 0, biggestWin: 0, mostSaves: 0, longest: 0, perfectTimings: 0 },
  tourneys: { cup: null, career: null },
  keeperKicks: 0,
  crate: { day: '', streak: 0, total: 0 },
  career: { started: false, level: 1, xp: 0, coins: 200, reputation: 0, owned: ['boots_black', 'gloves_white', 'run_standard', 'cel_fist'], completed: [], stats: emptyStats(), skills: emptySkills() },
});

const BACKUP_KEY = `${KEY}-backup`;
const SAVE_VERSION = 2;
/** ok:false = the text is there but unreadable (corrupt) */
function readJSON(key: string): { ok: boolean; v: any } {
  let txt: string | null = null;
  try { txt = localStorage.getItem(key); } catch { return { ok: true, v: null }; }
  if (!txt) return { ok: true, v: null };
  try { return { ok: true, v: JSON.parse(txt) }; } catch { return { ok: false, v: null }; }
}
/** Bring older saves up to date. v1 → v2: 'medium'/'high' were automatic defaults, so let Auto quality take over. */
function migrate(raw: any) {
  if (!raw || typeof raw !== 'object') return null;
  if ((raw.v ?? 1) < 2 && raw.settings && (raw.settings.quality === 'medium' || raw.settings.quality === 'high')) raw.settings.quality = 'auto';
  raw.v = SAVE_VERSION;
  return raw;
}
function hash(str: string) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
function toB64(str: string) { const b = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(bin); }
function fromB64(b64: string) { const bin = atob(b64); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); }

function merge<T>(base: T, over: any): T {
  if (over == null || base === null || typeof base !== 'object' || Array.isArray(base)) return (over ?? base) as T;
  const out: any = { ...base };
  for (const k of Object.keys(over)) out[k] = k in (base as any) ? merge((base as any)[k], over[k]) : over[k];
  return out;
}

export class StoreImpl {
  data: SaveData;
  private listeners = new Set<() => void>();
  /** the main save was unreadable and the backup copy was loaded instead */
  recovered = false;
  /** no save existed when the game started (first launch, or the browser/OS cleared storage) */
  fresh = false;
  lastSaved = 0;
  private lastBackup = 0;
  private mirror: ((json: string) => void) | null = null;
  constructor() {
    const main = readJSON(KEY);
    let raw = main.v;
    if (!main.ok || (raw != null && typeof raw !== 'object')) {
      const b = readJSON(BACKUP_KEY);
      raw = b.ok && b.v && typeof b.v === 'object' ? b.v : null;
      this.recovered = !!raw;
    }
    this.fresh = !raw;
    this.data = merge(defaults(), migrate(raw));
  }
  get settings() { return this.data.settings; }
  get profile() { return this.data.profile; }
  get career() { return this.data.career; }
  get missions() { return this.data.missions; }
  get season() { return this.data.season; }
  get scout() { return this.data.scout; }
  get records() { return this.data.records; }
  /** Remember one of the player's penalties for the shot map and records. */
  logShot(placement: { x: number; y: number } | null, outcome: string, speedKmh: number, perfect: boolean) {
    const r = this.data.records;
    if (outcome === 'goal' && speedKmh > r.fastest) r.fastest = speedKmh;
    if (perfect) r.perfectTimings++;
    if (!placement) return;
    const o = outcome === 'goal' ? 'g' : outcome === 'saved' ? 's' : outcome === 'post' || outcome === 'crossbar' ? 'w' : 'm';
    this.data.shotMap.unshift({ x: Math.round(placement.x * 100) / 100, y: Math.round(placement.y * 100) / 100, o });
    this.data.shotMap.length = Math.min(this.data.shotMap.length, 80);
  }
  logMatch(m: MatchRecord) {
    this.data.history.unshift(m);
    this.data.history.length = Math.min(this.data.history.length, 30);
    const r = this.data.records;
    if (m.won) r.biggestWin = Math.max(r.biggestWin, m.us - m.them);
    r.mostSaves = Math.max(r.mostSaves, m.saves);
    r.longest = Math.max(r.longest, m.kicks);
  }
  save() {
    const json = JSON.stringify(this.data);
    try { localStorage.setItem(KEY, json); } catch { /* storage full / private mode */ }
    const now = Date.now();
    this.lastSaved = now;
    // a second, slightly older copy: if the main save is ever unreadable the game loads this one
    if (now - this.lastBackup > 20_000) { this.lastBackup = now; try { localStorage.setItem(BACKUP_KEY, json); } catch { /* ignore */ } }
    this.mirror?.(json);
    this.listeners.forEach((l) => l());
  }
  /** iPhone app: also keep the save in the OS key-value store, which iOS never clears to free space. */
  setMirror(fn: (json: string) => void) { this.mirror = fn; }
  /** Replace the whole save (restore from the app's copy or from a backup code). */
  replace(raw: any) { this.data = merge(defaults(), migrate(JSON.parse(JSON.stringify(raw)))); this.fresh = false; this.lastBackup = 0; this.save(); }
  /** A copy-and-paste backup of the whole save: PW1.<base64 json>.<checksum> */
  exportCode() { const b = toB64(JSON.stringify(this.data)); return `PW1.${b}.${hash(b)}`; }
  /** Check a backup code; returns the save inside it, or an error message. */
  readCode(code: string): { data?: any; error?: string } {
    const parts = code.replace(/\s+/g, '').split('.');
    if (parts.length !== 3 || parts[0] !== 'PW1') return { error: 'That doesn’t look like a Penalty Warfare save code.' };
    if (hash(parts[1]) !== parts[2]) return { error: 'The code is incomplete. Copy the whole code and try again.' };
    try {
      const d = JSON.parse(fromB64(parts[1]));
      if (!d || typeof d !== 'object' || typeof d.profile !== 'object' || typeof d.career !== 'object') return { error: 'The code has no player data in it.' };
      return { data: d };
    } catch { return { error: 'The code could not be read.' }; }
  }
  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  resetCareer() { this.data.career = defaults().career; this.save(); }
  resetAll() { this.data = defaults(); this.save(); }
}
export const Store = new StoreImpl();
