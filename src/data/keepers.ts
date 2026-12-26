import type { KeeperAttrs, KeeperDef, KeeperPersonality } from './types';
import type { DifficultyDef } from './difficulty';
import { clamp, seeded } from '../utils/math';

/**
 * Goalkeeper attributes (1–99). Every keeper has seven, plus an age. They are generated once from a
 * fixed seed, so a keeper is the same person every time you meet him.
 *
 * What each one does in the AI (see keeperAbility below):
 *  REACTION      how soon he can move after the ball is struck
 *  REFLEXES      how well he reads a shot late in its flight, and holds the ball rather than parrying
 *  ANTICIPATION  how much he uses what he can see before the kick: run-up, your habits, your glances
 *  DIVING        reach and speed of the dive
 *  POSITIONING   how set and centred he is when the ball is struck
 *  COMPOSURE     how hard he is to bluff, and how steady he stays in decisive kicks
 *  EXPERIENCE    how much weight he gives to what he has learned about you; stutter run-ups fool him less
 */
export const ATTRS = ['reaction', 'reflexes', 'anticipation', 'diving', 'positioning', 'composure', 'experience'] as const;
export type AttrKey = (typeof ATTRS)[number];
export const ATTR_LABEL: Record<AttrKey, string> = {
  reaction: 'Reaction', reflexes: 'Reflexes', anticipation: 'Anticipation', diving: 'Diving',
  positioning: 'Positioning', composure: 'Composure', experience: 'Experience',
};
export const ATTR_SHORT: Record<AttrKey, string> = {
  reaction: 'REA', reflexes: 'REF', anticipation: 'ANT', diving: 'DIV', positioning: 'POS', composure: 'COM', experience: 'EXP',
};

/** How each personality leans (added to the keeper's level; each row sums to zero, so personality never changes overall strength). */
const LEAN: Record<KeeperPersonality, Omit<Record<AttrKey, number>, 'experience'>> = {
  aggressive: { reaction: 0, reflexes: -2, anticipation: 6, diving: 5, positioning: -4, composure: -5 },
  technical: { reaction: -2, reflexes: -4, anticipation: 1, diving: -4, positioning: 5, composure: 4 },
  reflex: { reaction: 6, reflexes: 6, anticipation: -6, diving: 1, positioning: -2, composure: -5 },
  unpredictable: { reaction: 1, reflexes: 0, anticipation: 4, diving: 1, positioning: -6, composure: 0 },
};

/** Young keepers are quick; veterans read the game. Zero-sum apart from experience. */
function ageLean(age: number): Omit<Record<AttrKey, number>, 'experience'> & { experience: number } {
  const a = (age - 27) / 6;
  return { reaction: -3 * a, reflexes: -3 * a, diving: -2 * a, anticipation: 3 * a, composure: 3 * a, positioning: 2 * a, experience: 12 * a };
}

export type AgeBand = 'young' | 'prime' | 'veteran';
export const ageBand = (age: number): AgeBand => (age <= 23 ? 'young' : age >= 32 ? 'veteran' : 'prime');
export const AGE_LABEL: Record<AgeBand, string> = { young: 'Young', prime: 'Prime', veteran: 'Veteran' };

/** Overall rating shown on cards: the plain average of the seven attributes. */
export const overall = (a: KeeperAttrs) => Math.round(ATTRS.reduce((s, k) => s + a[k], 0) / ATTRS.length);

/** A believable age: most keepers 24–33, a few teenagers-turned-starters and a few veterans. */
export function rollAge(r: () => number) {
  const u = r();
  return u < 0.15 ? 20 + Math.floor(r() * 4) : u > 0.85 ? 33 + Math.floor(r() * 5) : 24 + Math.floor(r() * 9);
}

/** Generate a keeper's attributes around a level (his old single "skill" number). Deterministic for a given seed. */
export function makeKeeperAttrs(level: number, personality: KeeperPersonality, age: number, seed: number): KeeperAttrs {
  const r = seeded(seed);
  const lean = LEAN[personality], al = ageLean(age);
  const v = (base: number) => clamp(Math.round(base + (r() - 0.5) * 8), 35, 99);
  return {
    reaction: v(level + lean.reaction + al.reaction),
    reflexes: v(level + lean.reflexes + al.reflexes),
    anticipation: v(level + lean.anticipation + al.anticipation),
    diving: v(level + lean.diving + al.diving),
    positioning: v(level + lean.positioning + al.positioning),
    composure: v(level + lean.composure + al.composure),
    experience: v(level - 4 + al.experience),
  };
}

/** Neutral attributes: the difficulty level's own keeper, unchanged. */
export const NEUTRAL_ATTRS: KeeperAttrs = { reaction: 80, reflexes: 80, anticipation: 80, diving: 80, positioning: 80, composure: 80, experience: 80 };

/** What the AI keeper actually plays with: the difficulty level, adjusted by his attributes. */
export interface KeeperAbility {
  /** seconds before he can respond to the ball's flight (before his personality's own factor) */
  reaction: number;
  /** metres of error when he predicts where the ball is going */
  readNoise: number;
  /** 0..1: use of run-up tells, your habits and your glances */
  anticipation: number;
  reach: number; diveSpeed: number; catchSkill: number;
  /** 0..1 */ composure: number;
  /** 0..1 */ experience: number;
  /** 0..1 */ positioning: number;
}

/**
 * Attributes move the difficulty level's numbers by a limited amount (about ±15% at the extremes), so a
 * Beginner keeper never plays like a Legendary one. At 80 the reading and reacting numbers are the level's own.
 * Diving uses the scale the old single skill number had (0.94 + (rating − 75) / 250), so a keeper reaches as far
 * as he did before attributes existed when his diving equals his old rating.
 */
export function keeperAbility(d: DifficultyDef, a: KeeperAttrs = NEUTRAL_ATTRS, boost = 0): KeeperAbility {
  const f = (v: number) => clamp((v - 80) / 20, -1.5, 1);
  const div = 0.94 + (a.diving - 75) / 250;
  return {
    reaction: d.reaction * (1 - 0.15 * f(a.reaction)),
    readNoise: d.readNoise * (1 - 0.12 * f(a.reflexes)),
    anticipation: clamp(d.anticipation + 0.12 * f(a.anticipation), 0, 0.95),
    reach: d.reach * div + boost * 0.05,
    diveSpeed: d.diveSpeed * div + boost * 0.05,
    catchSkill: clamp(d.catchSkill + 0.08 * f(a.reflexes), 0.05, 0.95),
    composure: clamp(0.5 + 0.35 * f(a.composure), 0, 1),
    experience: clamp(0.5 + 0.35 * f(a.experience), 0, 1),
    positioning: clamp(0.5 + 0.35 * f(a.positioning), 0, 1),
  };
}

/** One line on how each personality plays, and how to beat it. Shown on keeper cards. */
export const PERSONALITY_INFO: Record<KeeperPersonality, { label: string; plays: string; beat: string }> = {
  aggressive: { label: 'Gambler', plays: 'Guesses early and dives big.', beat: 'Make them go first: a calm finish down the middle or a late switch.' },
  technical: { label: 'Technician', plays: 'Stays set and reads your body and habits.', beat: 'Break your patterns: this keeper remembers them.' },
  reflex: { label: 'Shot-stopper', plays: 'Waits, then reacts at speed.', beat: 'Pace and the corners; chips and soft shots are what they want.' },
  unpredictable: { label: 'Wildcard', plays: 'Baits you with their position and mixes it up.', beat: 'The bigger side may be a trap. Trust your own read.' },
};

/** The attribute a keeper is best at (for one-line summaries). */
export function bestAttr(a: KeeperAttrs): AttrKey {
  return ATTRS.reduce((b, k) => (a[k] > a[b] ? k : b), ATTRS[0]);
}

/** Small stable hash of a name, for seeds. */
function hash(str: string) {
  let x = 5381;
  for (let i = 0; i < str.length; i++) x = (x * 33 + str.charCodeAt(i)) >>> 0;
  return x;
}

/** A keeper's attributes; keepers saved before attributes existed get theirs generated (always the same ones). */
export function attrsOf(k: KeeperDef): KeeperAttrs {
  return k.attrs ?? makeKeeperAttrs(k.skill, k.personality, k.age ?? ageOf(k), hash(k.name));
}
export const ageOf = (k: KeeperDef) => k.age ?? 24 + (hash(k.name) % 9);

/** The same keeper asked to play another way (career challenges): attributes re-lean to the new personality at the same level. */
export function recastKeeper(k: KeeperDef, personality: KeeperPersonality): KeeperDef {
  if (k.personality === personality) return k;
  const age = ageOf(k);
  const attrs = makeKeeperAttrs(k.attrs ? overall(k.attrs) : k.skill, personality, age, hash(k.name + personality));
  return { ...k, personality, age, attrs, skill: overall(attrs) };
}
