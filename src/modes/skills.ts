import { Store, emptySkills, type SkillId, type SkillSet, type SkillsData } from '../core/Store';
import type { PenaltyResult } from '../game/PenaltySession';
import type { ShotStyle } from '../data/types';
import { levelFor, POINTS_PER_LEVEL } from './progression';
import { playerRating, rankOf } from './rating';

/**
 * Your player's skills. Each of the six ratings on the card goes up in two ways:
 *  - skill points: 4 for every level you reach, spent on the skill you choose (never sold for money);
 *  - practice: playing builds the skill you use (goals build Finishing, saves build Goalkeeping and so on),
 *    and training drills build their own skill, up to a daily limit.
 * Every rating changes something real in a match (see modsFor), and the card rating (OVR) is worked out
 * from them. Local 2-player matches ignore all of this, so both players are on equal terms.
 */
export const SKILL_IDS: SkillId[] = ['FIN', 'PLA', 'POW', 'TIM', 'CMP', 'GK'];
export const SKILL_INFO: Record<SkillId, { label: string; does: string; builds: string }> = {
  FIN: { label: 'Finishing', does: 'Your player’s accuracy when he steps up: less scatter on every kind of shot.', builds: 'Scoring penalties. Drills: Accuracy, Timed Shooting, Goalkeeper Challenge.' },
  PLA: { label: 'Placement', does: 'Finesse, chips and Panenkas stray up to 15% less (other shots 5%).', builds: 'Goals near a post or high. Drills: Target Practice, Curled Shots.' },
  POW: { label: 'Power', does: 'Up to 6% more pace, and the green power zone reaches further.', builds: 'Goals at 100 km/h or more. Drill: Power Training.' },
  TIM: { label: 'Timing', does: 'Wider windows for Perfect (up to 0.08 s) and Good timing.', builds: 'Perfect timings, in matches and drills.' },
  CMP: { label: 'Composure', does: 'Pressure pulls your aim less, and it sways less in tense moments.', builds: 'Goals under pressure and shootout wins. Drill: Panenka Practice.' },
  GK: { label: 'Goalkeeping', does: 'In goal: longer, faster dives, safer hands and a wider stand-tall reflex save.', builds: 'Saves. Drill: Keeper Practice.' },
};
export const WEIGHTS: SkillSet = { FIN: 0.25, PLA: 0.15, POW: 0.15, TIM: 0.15, CMP: 0.15, GK: 0.15 };
export const SKILL_MAX = 99;
/** coins for every reset after the first (the first is free) */
export const RESET_COST = 500;
/** skill practice training drills can give in one day */
export const DRILL_DAILY = 300;

/** skill points for the next +1 from rating v (practice needs 100 times as much) */
export const costAt = (v: number) => (v < 70 ? 1 : v < 85 ? 2 : 3);
export const practiceNeed = (v: number) => costAt(v) * 100;
const f01 = (v: number) => Math.max(0, Math.min(1, (v - 50) / 49));

// ───────────────────────────── save data ─────────────────────────────
/**
 * Sets up the skills the first time they are needed. A new player starts on 50 everywhere. A save from before
 * version 1.3 keeps every rating its results had earned (never lower than 50, so the card never drops), and the
 * levels already reached are turned into skill points.
 */
export function skills(): SkillsData {
  const c = Store.career;
  if (!c.skills || typeof c.skills !== 'object') c.skills = emptySkills();
  const s = c.skills;
  if (s.v >= 1) return s;
  const played = c.stats.taken + c.stats.facedAsKeeper > 0;
  const res = playerRating(c.stats, Store.records, Store.data.shotMap);
  for (const a of res.attrs) { const id = a.id as SkillId; s.val[id] = played ? Math.min(SKILL_MAX, Math.max(50, a.value)) : 50; }
  s.points = POINTS_PER_LEVEL * (levelFor(c.xp).level - 1);
  s.v = 1;
  const card = cardOf(s.val);
  s.ovrSeen = card.ovr; s.tierSeen = card.tier;
  s.hist = [{ t: Date.now(), o: card.ovr }];
  Store.save();
  return s;
}

/** The card rating: a weighted average of the six skills, and its tier. */
export function cardOf(val: SkillSet) {
  const ovr = Math.round(SKILL_IDS.reduce((sum, id) => sum + val[id] * WEIGHTS[id], 0));
  const tier = ovr >= 85 ? 'elite' : ovr >= 75 ? 'gold' : ovr >= 65 ? 'silver' : 'bronze';
  return { ovr, tier };
}
export const TIER_NAMES: Record<string, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', elite: 'Elite' };

/** The player card: trained ratings, with what your own results show next to each one. */
export function playerCard() {
  const s = skills(), c = Store.career;
  const res = playerRating(c.stats, Store.records, Store.data.shotMap);
  const attrs = res.attrs.map((a) => ({ ...a, value: s.val[a.id as SkillId], form: a.value }));
  return { ...cardOf(s.val), attrs };
}

/** Adds the card rating to its history when it has changed (for the graph on the profile). */
function noteOvr(s: SkillsData) {
  const o = cardOf(s.val).ovr, last = s.hist[s.hist.length - 1];
  if (last && last.o === o) return;
  s.hist.push({ t: Date.now(), o });
  if (s.hist.length > 60) s.hist.splice(1, s.hist.length - 60); // keep the first entry: where you started
}

// ───────────────────────────── skill points ─────────────────────────────
export function canRaise(id: SkillId) { const s = skills(); return s.val[id] < SKILL_MAX && s.points >= costAt(s.val[id]); }
/** Spend skill points on +1. */
export function raise(id: SkillId) {
  const s = skills(), v = s.val[id], cost = costAt(v);
  if (v >= SKILL_MAX || s.points < cost) return false;
  s.points -= cost; s.val[id] = v + 1; s.bought[id]++; s.paid[id] += cost;
  noteOvr(s); Store.save();
  return true;
}
export const spentAny = () => SKILL_IDS.some((id) => skills().bought[id] > 0);
export const resetCost = () => (skills().resets === 0 ? 0 : RESET_COST);
/** Take back every +1 bought with skill points and refund the points. Practice gains stay. */
export function resetSkills() {
  const s = skills(), c = Store.career, cost = resetCost();
  if (!spentAny() || c.coins < cost) return false;
  c.coins -= cost;
  for (const id of SKILL_IDS) { s.val[id] = Math.max(40, s.val[id] - s.bought[id]); s.points += s.paid[id]; s.bought[id] = 0; s.paid[id] = 0; }
  s.resets++;
  noteOvr(s); Store.save();
  return true;
}

// ───────────────────────────── practice ─────────────────────────────
/** Adds practice to a skill; every 100 (200 from 70, 300 from 85) is a free +1. Returns the +1s it gave. The caller saves. */
export function practise(id: SkillId, amount: number) {
  const s = skills();
  if (s.val[id] >= SKILL_MAX || amount <= 0) return 0;
  let ups = 0;
  s.xp[id] += Math.round(amount);
  while (s.val[id] < SKILL_MAX && s.xp[id] >= practiceNeed(s.val[id])) { s.xp[id] -= practiceNeed(s.val[id]); s.val[id]++; ups++; }
  if (s.val[id] >= SKILL_MAX) s.xp[id] = 0;
  if (ups) noteOvr(s);
  return ups;
}

/** Practice from one penalty in a single-player shootout (you shooting, or you in goal). */
export function practiseKick(r: PenaltyResult, userShoots: boolean, pressure: number) {
  if (!userShoots) {
    if (r.outcome === 'saved') practise('GK', r.caught ? 16 : 12);
    return;
  }
  if (r.timing === 'Perfect') practise('TIM', 8);
  if (r.outcome !== 'goal') return;
  practise('FIN', 8);
  const p = r.placement;
  if (p && (Math.abs(p.x) >= 2.2 || p.y >= 1.6)) practise('PLA', 8);
  if (r.speedKmh >= 100) practise('POW', 8);
  if (pressure >= 0.5) practise('CMP', 12);
}

/** A snapshot of the skills, to show what a match or drill added. */
export function skillSnapshot() { const s = skills(); return { val: { ...s.val }, xp: { ...s.xp }, points: s.points, ovr: cardOf(s.val).ovr }; }
export type SkillSnap = ReturnType<typeof skillSnapshot>;
/** What changed since a snapshot: +1s per skill, and whether practice was added. */
export function skillGains(snap: SkillSnap) {
  const s = skills();
  return SKILL_IDS.map((id) => ({ id, ups: s.val[id] - snap.val[id], xp: s.xp[id] !== snap.xp[id] || s.val[id] !== snap.val[id] }))
    .filter((g) => g.ups > 0 || g.xp);
}

// ───────────────────────────── training drills ─────────────────────────────
const today = () => new Date().toISOString().slice(0, 10);
export function drillLeft() { const d = skills().drill; return d.day === today() ? Math.max(0, DRILL_DAILY - d.xp) : DRILL_DAILY; }
/** The skill each drill builds. */
export const DRILL_SKILL: Record<string, SkillId> = { targets: 'PLA', curl: 'PLA', accuracy: 'FIN', keeper: 'FIN', timed: 'FIN', power: 'POW', panenka: 'CMP', gk: 'GK' };
/** Skill practice from a finished training drill, within the daily limit. Returns what was given. */
export function practiseDrill(drill: string, res: PenaltyResult[]) {
  const id = DRILL_SKILL[drill];
  const out: { id: SkillId; xp: number; ups: number }[] = [];
  if (!id) return { out, capped: false };
  const goals = res.filter((r) => r.outcome === 'goal');
  const hits = res.filter((r) => (r.targetHit ?? 0) > 0).length;
  const earned: Partial<Record<SkillId, number>> = {
    targets: { PLA: 15 * hits }, curl: { PLA: 15 * hits }, accuracy: { FIN: 15 * hits }, keeper: { FIN: 10 * goals.length }, timed: { FIN: 8 * goals.length },
    power: { POW: 15 * goals.filter((r) => r.speedKmh >= 100).length }, panenka: { CMP: 20 * goals.length }, gk: { GK: 15 * res.filter((r) => r.outcome === 'saved').length },
  }[drill] ?? {};
  if (drill !== 'gk') earned.TIM = (earned.TIM ?? 0) + 5 * res.filter((r) => r.timing === 'Perfect').length;
  const s = skills();
  if (s.drill.day !== today()) s.drill = { day: today(), xp: 0 };
  let left = drillLeft(), capped = false;
  for (const sid of [id, ...SKILL_IDS.filter((x) => x !== id)]) {
    const want = earned[sid] ?? 0;
    if (!want) continue;
    const give = Math.min(want, left);
    if (give < want) capped = true;
    if (give <= 0) continue;
    left -= give; s.drill.xp += give;
    out.push({ id: sid, xp: give, ups: practise(sid, give) });
  }
  Store.save();
  return { out, capped };
}

// ───────────────────────────── traits ─────────────────────────────
export interface Trait { id: string; name: string; code: string; desc: string; level?: number; rank?: number; }
export const MAX_TRAITS = 2;
export const TRAITS: Trait[] = [
  { id: 'metronome', name: 'Metronome', code: 'MT', level: 3, desc: 'A Perfect strike is even cleaner: scatter cut by 65% (normally 55%).' },
  { id: 'ice', name: 'Ice Veins', code: 'IV', level: 4, desc: 'Your aim sways 60% less under pressure.' },
  { id: 'curl', name: 'Curl Master', code: 'CM', level: 5, desc: 'Finesse shots bend 25% more and stray 20% less.' },
  { id: 'cats', name: 'Cat Reflexes', code: 'CR', level: 6, desc: 'In goal: 4% faster dives, and standing tall reaches 0.3 m further.' },
  { id: 'cannon', name: 'Cannon', code: 'CN', level: 8, desc: 'Power shots fly 6% faster, but an over-hit one balloons more.' },
  { id: 'chip', name: 'Ice-Cold Chip', code: 'IC', level: 10, desc: 'Panenkas and chips stray 30% less.' },
  { id: 'safe', name: 'Safe Hands', code: 'SH', level: 12, desc: 'In goal you hold on to more shots instead of parrying them.' },
  { id: 'big', name: 'Big Game Player', code: 'BG', rank: 5, desc: 'Decisive kicks (score to win, or miss and lose): 15% less scatter.' },
  { id: 'mind', name: 'Mind Games', code: 'MG', rank: 6, desc: 'Keepers trust their scouting file on your habits 40% less.' },
];
const RANK_NAMES = ['', 'Unknown', 'Prospect', 'Specialist', 'Rising Star', 'Star', 'Legend', 'Penalty Warlord'];
export function traitUnlocked(t: Trait) {
  const c = Store.career;
  return t.level ? levelFor(c.xp).level >= t.level : rankOf(c.reputation).index >= (t.rank ?? 99);
}
export const traitNeeds = (t: Trait) => (t.level ? `Level ${t.level}` : `Rank: ${RANK_NAMES[t.rank ?? 0]}`);
/** Equipped traits that are still unlocked (a career reset can lock them again). */
export const equippedTraits = () => skills().traits.filter((id) => { const t = TRAITS.find((x) => x.id === id); return !!t && traitUnlocked(t); }).slice(0, MAX_TRAITS);
/** Equip or take off a trait. Returns false if it is locked or both slots are full. */
export function toggleTrait(id: string) {
  const s = skills(), t = TRAITS.find((x) => x.id === id);
  if (!t) return false;
  if (s.traits.includes(id)) { s.traits = s.traits.filter((x) => x !== id); Store.save(); return true; }
  if (!traitUnlocked(t)) return false;
  s.traits = equippedTraits();
  if (s.traits.length >= MAX_TRAITS) return false;
  s.traits.push(id); Store.save();
  return true;
}

// ───────────────────────────── what they do in a match ─────────────────────────────
export interface SkillMods {
  /** timing windows (s either side of the strike) and how much a Perfect strike cuts the scatter */
  perfectWin: number; goodWin: number; perfectScale: number;
  /** 0–0.9: how much of the pressure you shrug off; swayScale multiplies the pressure sway of the aim */
  composure: number; swayScale: number;
  /** multipliers by shot style: scatter and pace */
  err: Record<ShotStyle, number>; speed: Record<ShotStyle, number>;
  /** how much further the green power zone reaches, and how much an over-hit shot rises */
  sweetTop: number; overLift: number;
  /** scatter on decisive kicks; finesse curl */
  decisiveErr: number; curl: number;
  /** how much an AI keeper leans on its scouting file on you */
  scoutWeight: number;
  /** you in goal: body reach, dive speed, holding on, and how far a stand-tall reflex save reaches (m) */
  gkReach: number; gkDive: number; gkCatch: number; gkReactRange: number;
}
const styles = (v: number): Record<ShotStyle, number> => ({ normal: v, power: v, placed: v, chip: v, panenka: v });
/** Equal terms: what a player with 50 everywhere and no traits gets (local 2 players, the tutorial, AI takers). */
export const NEUTRAL_MODS: SkillMods = {
  perfectWin: 0.06, goodWin: 0.13, perfectScale: 0.45, composure: 0.45, swayScale: 1, err: styles(1), speed: styles(1),
  sweetTop: 0, overLift: 1, decisiveErr: 1, curl: 1, scoutWeight: 1, gkReach: 1.02, gkDive: 1.05, gkCatch: 0.6, gkReactRange: 1.9,
};
export function modsFor(val: SkillSet, traits: readonly string[]): SkillMods {
  const has = (t: string) => traits.includes(t);
  const pla = f01(val.PLA), pow = f01(val.POW), gk = f01(val.GK), tim = f01(val.TIM);
  const err = { normal: 1 - 0.05 * pla, power: 1 - 0.05 * pla, placed: 1 - 0.15 * pla, chip: 1 - 0.15 * pla, panenka: 1 - 0.15 * pla };
  if (has('curl')) err.placed *= 0.8;
  if (has('chip')) { err.chip *= 0.7; err.panenka *= 0.7; }
  const pace = 1 + 0.06 * pow;
  return {
    perfectWin: 0.06 + 0.02 * tim, goodWin: 0.13 + 0.03 * tim, perfectScale: has('metronome') ? 0.35 : 0.45,
    composure: 0.45 + 0.45 * f01(val.CMP), swayScale: has('ice') ? 0.4 : 1,
    err, speed: { normal: pace, power: pace * (has('cannon') ? 1.06 : 1), placed: pace, chip: 1, panenka: 1 },
    sweetTop: 0.04 * pow, overLift: has('cannon') ? 1.25 : 1, decisiveErr: has('big') ? 0.85 : 1, curl: has('curl') ? 1.25 : 1,
    scoutWeight: has('mind') ? 0.6 : 1,
    gkReach: 1.02 + 0.04 * gk, gkDive: (1.05 + 0.06 * gk) * (has('cats') ? 1.04 : 1), gkCatch: Math.min(0.85, 0.6 + 0.12 * gk + (has('safe') ? 0.12 : 0)), gkReactRange: 1.9 + 0.3 * gk + (has('cats') ? 0.3 : 0),
  };
}
/** Your player's effects (single-player modes). */
export const myMods = () => modsFor(skills().val, equippedTraits());
/** Your player's accuracy as a taker (0–100): 70 at Finishing 50, up to 95. */
export const finishing = () => Math.round(70 + 25 * f01(skills().val.FIN));
/** The accuracy everyone gets in local 2-player matches. */
export const NEUTRAL_FINISHING = 70;

// ───────────────────────────── card moments ─────────────────────────────
/** A card rating rise (or a new tier) the player has not seen celebrated yet. Marks it as seen. */
export function takeCardMoment() {
  const s = skills(), card = cardOf(s.val);
  if (card.ovr <= s.ovrSeen) { if (card.ovr < s.ovrSeen) { s.ovrSeen = card.ovr; s.tierSeen = card.tier; Store.save(); } return null; }
  const order = ['bronze', 'silver', 'gold', 'elite'];
  const moment = { from: s.ovrSeen, to: card.ovr, tier: card.tier, newTier: order.indexOf(card.tier) > order.indexOf(s.tierSeen) };
  s.ovrSeen = card.ovr; s.tierSeen = card.tier; Store.save();
  return moment;
}
