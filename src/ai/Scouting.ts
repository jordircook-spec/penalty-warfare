/**
 * The goalkeepers' "file" on the player: a persistent, slowly-fading record of where the player puts
 * their penalties and whether their pre-kick glance tells the truth. Every AI keeper reads it.
 * Old habits fade (each new kick weighs DECAY of the past), so a player who changes style is
 * eventually re-learned. Pure logic: no DOM, no three.js, so it can be unit-tested.
 */
export interface ScoutFile {
  /** decayed counts of shots to the left / centre / right (from the taker's view, -x is left) */
  l: number; c: number; r: number;
  /** decayed count of high shots (top half of the goal) */
  hi: number;
  /** decayed counts of glances, and of glances that matched where the shot went */
  glances: number; honest: number;
  /** total kicks ever recorded (not decayed) */
  kicks: number;
}

export const DECAY = 0.9;
export const emptyScout = (): ScoutFile => ({ l: 0, c: 0, r: 0, hi: 0, glances: 0, honest: 0, kicks: 0 });

/** side: -1 left, 0 centre, 1 right. glance: the side the player looked at before the kick (0 = no look). */
export function recordShot(f: ScoutFile, side: number, high: boolean, glance: number) {
  f.l *= DECAY; f.c *= DECAY; f.r *= DECAY; f.hi *= DECAY;
  if (side < 0) f.l += 1; else if (side > 0) f.r += 1; else f.c += 1;
  if (high) f.hi += 1;
  if (glance) {
    f.glances *= DECAY; f.honest *= DECAY;
    f.glances += 1;
    if (Math.sign(glance) === Math.sign(side)) f.honest += 1;
  }
  f.kicks++;
}

/** Effective sample size (decayed). */
export const weight = (f: ScoutFile) => f.l + f.c + f.r;

/** Where the player tends to shoot, as probabilities, plus how much the keeper should trust it (0..1). */
export function tendency(f: ScoutFile) {
  const n = weight(f);
  if (n < 0.5) return { pl: 1 / 3, pc: 1 / 3, pr: 1 / 3, ph: 0.5, confidence: 0 };
  return { pl: f.l / n, pc: f.c / n, pr: f.r / n, ph: f.hi / n, confidence: Math.min(1, n / 6) };
}

/** Probability the keeper gives to a glance being honest (Laplace prior: unknown players start at 50%). */
export const glanceTrust = (f: ScoutFile) => (f.honest + 1) / (f.glances + 2);

/** The player's strongest habit, if the keepers have spotted one. */
export function favourite(f: ScoutFile): { side: -1 | 0 | 1; pct: number } | null {
  const t = tendency(f);
  if (t.confidence < 0.6) return null;
  const opts: [-1 | 0 | 1, number][] = [[-1, t.pl], [0, t.pc], [1, t.pr]];
  opts.sort((a, b) => b[1] - a[1]);
  if (opts[0][1] < 0.5) return null;
  return { side: opts[0][0], pct: Math.round(opts[0][1] * 100) };
}

/** How the keepers read the player's eyes. */
export function glanceReputation(f: ScoutFile): 'unknown' | 'honest' | 'bluffer' | 'mixed' {
  if (f.glances < 2.5) return 'unknown';
  const t = glanceTrust(f);
  return t > 0.64 ? 'honest' : t < 0.36 ? 'bluffer' : 'mixed';
}
