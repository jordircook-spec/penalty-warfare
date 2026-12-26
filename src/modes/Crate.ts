/**
 * The daily supply crate: free, once per calendar day (the phone's own date), and never sold. Opening it on days in a
 * row walks a 7-day streak, and day 7 is a gold crate. Every reward is real and is given out the same way as
 * everywhere else (award() for coins and XP, Season.addSP / addBoost for the Season Pass). The odds are fixed and
 * listed on the crate before it is opened.
 */
import { Store } from '../core/Store';
import { award } from './progression';
import { Season, dayKey, dayEnds } from './Season';

export type CrateReward = { kind: 'coins'; n: number } | { kind: 'xp'; n: number } | { kind: 'sp'; n: number } | { kind: 'boost'; mins: number };
export interface CrateOpen { day: number; gold: boolean; rewards: CrateReward[]; levelUp: boolean }
export interface CrateSave { day: string; streak: number; total: number }

export const STREAK_DAYS = 7;
/** a standard crate: always coins in this range… */
export const CRATE_COINS: readonly [number, number] = [50, 150];
/** …plus one bonus, with these odds (they add up to 100) */
export const CRATE_BONUS = [
  { id: 'xp', pct: 45, label: '100–200 XP' },
  { id: 'sp', pct: 35, label: '500 Season XP' },
  { id: 'boost', pct: 12, label: '2× Season XP for 30 minutes' },
  { id: 'jackpot', pct: 8, label: '300 extra coins' },
] as const;
/** the day-7 gold crate: everything here, every time */
export const GOLD_CRATE = { coins: [250, 400] as const, sp: 1000, xp: 250 };

let now = () => new Date();
let rand = () => Math.random();
const pick = (lo: number, hi: number, step = 5) => lo + Math.floor(rand() * ((hi - lo) / step + 1)) * step;
const yesterday = (d: Date) => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));

export function crateLabel(r: CrateReward) {
  return r.kind === 'coins' ? `${r.n.toLocaleString('en-GB')} coins` : r.kind === 'xp' ? `${r.n} XP` : r.kind === 'sp' ? `${r.n.toLocaleString('en-GB')} Season XP` : `2× Season XP · ${r.mins} min`;
}

export const Crate = {
  /** for tests */
  setClock(fn: () => Date) { now = fn; },
  setRandom(fn: () => number) { rand = fn; },

  get save(): CrateSave { return Store.data.crate; },
  /** today's crate has not been opened yet */
  get ready() { return this.save.day !== dayKey(now()); },
  /** days of the current 7-day run already opened (0–7) */
  get done() {
    const s = this.save, d = now();
    if (s.day === dayKey(d)) return s.streak;
    if (s.day === yesterday(d)) return s.streak >= STREAK_DAYS ? 0 : s.streak;
    return 0;
  },
  /** the streak day the next crate is (1–7): today's if it is ready, else tomorrow's */
  get nextDay() { return this.ready ? this.done + 1 : (this.save.streak % STREAK_DAYS) + 1; },
  /** the next crate is the gold one */
  get gold() { return this.nextDay === STREAK_DAYS; },
  /** when the next crate unlocks: midnight */
  get nextAt() { return dayEnds(now()); },

  /** Opens today's crate: rolls it, gives the rewards and saves. Null if today's has been opened already. */
  open(): CrateOpen | null {
    if (!this.ready) return null;
    const day = this.done + 1, gold = day === STREAK_DAYS;
    const rewards: CrateReward[] = [];
    if (gold) {
      rewards.push({ kind: 'coins', n: pick(GOLD_CRATE.coins[0], GOLD_CRATE.coins[1]) }, { kind: 'sp', n: GOLD_CRATE.sp }, { kind: 'xp', n: GOLD_CRATE.xp });
    } else {
      rewards.push({ kind: 'coins', n: pick(CRATE_COINS[0], CRATE_COINS[1]) });
      let r = rand() * 100, bonus: (typeof CRATE_BONUS)[number]['id'] = 'jackpot';
      for (const b of CRATE_BONUS) { if (r < b.pct) { bonus = b.id; break; } r -= b.pct; }
      rewards.push(bonus === 'xp' ? { kind: 'xp', n: pick(100, 200, 10) } : bonus === 'sp' ? { kind: 'sp', n: 500 } : bonus === 'boost' ? { kind: 'boost', mins: 30 } : { kind: 'coins', n: 300 });
    }
    const s = this.save;
    s.day = dayKey(now()); s.streak = day; s.total++;
    let coins = 0, xp = 0;
    for (const r of rewards) {
      if (r.kind === 'coins') coins += r.n;
      else if (r.kind === 'xp') xp += r.n;
      else if (r.kind === 'sp') Season.addSP(r.n, false);
      else Season.addBoost(r.mins);
    }
    const res = award(xp, coins, 0); // saves
    return { day, gold, rewards, levelUp: res.levelUp };
  },
};
