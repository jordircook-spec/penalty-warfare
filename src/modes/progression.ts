import { Store } from '../core/Store';

export const xpForLevel = (n: number) => 150 * (n - 1) * n;
export function levelFor(xp: number) {
  let level = 1;
  while (xp >= xpForLevel(level + 1) && level < 50) level++;
  return { level, cur: xp - xpForLevel(level), next: xpForLevel(level + 1) - xpForLevel(level) };
}
export const REPUTATION = [
  { at: 0, name: 'Unknown' }, { at: 100, name: 'Prospect' }, { at: 300, name: 'Specialist' }, { at: 700, name: 'Rising Star' },
  { at: 1400, name: 'Star' }, { at: 2500, name: 'Legend' }, { at: 4000, name: 'Penalty Warlord' },
];
/** skill points for every level reached (see skills.ts) */
export const POINTS_PER_LEVEL = 4;
export const reputationName = (r: number) => [...REPUTATION].reverse().find((x) => r >= x.at)!.name;

const rankIndex = (r: number) => REPUTATION.reduce((b, x, k) => (r >= x.at ? k : b), 0) + 1;
/** Told about every level-up and rank-up (the app shows what they unlock). */
export const progressListeners = new Set<(e: { level: number; fromLevel: number; points: number; rank: number; fromRank: number }) => void>();
/** Grants rewards; returns level-up info. */
export function award(xp: number, coins: number, rep: number) {
  const c = Store.career;
  const before = levelFor(c.xp).level, rankBefore = rankIndex(c.reputation);
  c.xp += Math.round(xp); c.coins += Math.round(coins); c.reputation += Math.round(rep);
  const after = levelFor(c.xp).level;
  c.level = after;
  // each new level brings skill points (a save that has not set its skills up yet counts them when it does)
  if (after > before && c.skills?.v >= 1) c.skills.points += POINTS_PER_LEVEL * (after - before);
  Store.save();
  const rankAfter = rankIndex(c.reputation);
  if (after > before || rankAfter > rankBefore)
    progressListeners.forEach((fn) => fn({ level: after, fromLevel: before, points: POINTS_PER_LEVEL * (after - before), rank: rankAfter, fromRank: rankBefore }));
  return { levelUp: after > before, level: after };
}
