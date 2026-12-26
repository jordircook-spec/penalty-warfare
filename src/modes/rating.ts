import type { CareerStats, Records, ShotDot } from '../core/Store';
import { REPUTATION } from './progression';

/**
 * The player card: ratings worked out from the player's own recorded results, nothing invented. Each rating
 * starts near 50 and moves towards what the results show as more of them come in (a fixed number of imagined
 * average results is mixed in, so three lucky kicks don't make a 99).
 */
export interface Attr { id: string; label: string; value: number; how: string; }
const clamp = (v: number) => Math.max(1, Math.min(99, Math.round(v)));
/** maps x from [x0, x1] onto [30, 99] */
const scale = (x: number, x0: number, x1: number) => clamp(30 + 69 * ((x - x0) / (x1 - x0)));
/** observed rate, steadied by k imagined results at the prior rate */
const steady = (hits: number, n: number, prior: number, k: number) => (hits + prior * k) / (n + k);

export function playerRating(c: CareerStats, r: Records, shots: readonly ShotDot[]) {
  const goals = shots.filter((s) => s.o === 'g');
  const corners = goals.filter((s) => Math.abs(s.x) >= 2.2 || s.y >= 1.6).length;
  const attrs: Attr[] = [
    { id: 'FIN', label: 'Finishing', value: scale(steady(c.scored, c.taken, 0.5, 8), 0.3, 0.95), how: `${c.scored} of ${c.taken} penalties scored` },
    { id: 'PLA', label: 'Placement', value: scale(steady(corners, goals.length, 0.3, 6), 0.1, 0.8), how: `${corners} of your last ${goals.length} goals near a post or high` },
    { id: 'POW', label: 'Power', value: r.fastest ? scale(r.fastest, 60, 125) : 45, how: r.fastest ? `fastest goal ${r.fastest} km/h` : 'no goals yet' },
    { id: 'TIM', label: 'Timing', value: scale(steady(r.perfectTimings, c.taken, 0.15, 8), 0, 0.6), how: `${r.perfectTimings} Perfect timings` },
    { id: 'CMP', label: 'Composure', value: scale(steady(c.shootoutsWon, c.shootoutsPlayed, 0.5, 4), 0.3, 1), how: `${c.shootoutsWon} of ${c.shootoutsPlayed} shootouts won` },
    { id: 'GK', label: 'Goalkeeping', value: scale(steady(c.savesMade, c.facedAsKeeper, 0.25, 8), 0.1, 0.55), how: `${c.savesMade} saves from ${c.facedAsKeeper} penalties faced` },
  ];
  const w: Record<string, number> = { FIN: 0.25, PLA: 0.15, POW: 0.15, TIM: 0.15, CMP: 0.15, GK: 0.15 };
  const ovr = clamp(attrs.reduce((s, a) => s + a.value * w[a.id], 0));
  const tier = ovr >= 85 ? 'elite' : ovr >= 75 ? 'gold' : ovr >= 65 ? 'silver' : 'bronze';
  return { ovr, tier, attrs };
}

/** Rank from reputation (earned in every mode): the current rank, the next one and progress towards it. */
export function rankOf(reputation: number) {
  const i = REPUTATION.reduce((best, x, k) => (reputation >= x.at ? k : best), 0);
  const cur = REPUTATION[i], next = REPUTATION[i + 1] ?? null;
  const progress = next ? (reputation - cur.at) / (next.at - cur.at) : 1;
  return { index: i + 1, of: REPUTATION.length, name: cur.name, next: next?.name ?? null, toNext: next ? next.at - reputation : 0, progress };
}
