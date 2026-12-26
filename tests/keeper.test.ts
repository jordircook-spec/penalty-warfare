// Stage 1 (goalkeeping): keeper attributes, how they drive the AI, fairness, your dive controls, and takers reading your position.
import * as THREE from 'three';
import { BASE_TEAMS } from '../src/data/teams';
import { ATTRS, attrsOf, keeperAbility, makeKeeperAttrs, NEUTRAL_ATTRS, overall, recastKeeper } from '../src/data/keepers';
import { diff } from '../src/data/difficulty';
import { KeeperAI } from '../src/ai/KeeperAI';
import { exploitPosition, type AIShotPlan } from '../src/ai/TakerAI';
import { diveTarget, screenDiveTarget } from '../src/game/PenaltySession';
import { seeded } from '../src/utils/math';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };

// ── every keeper has seven attributes and an age, always the same ones ──
const keepers = BASE_TEAMS.map((t) => t.keeper);
ok(keepers.length >= 36 && keepers.every((k) => k.attrs && k.age), `${keepers.length} national keepers, each with attributes and an age`);
ok(keepers.every((k) => ATTRS.every((a) => k.attrs![a] >= 35 && k.attrs![a] <= 99)), 'all attributes within 35–99');
ok(keepers.every((k) => k.age! >= 20 && k.age! <= 37), 'ages 20–37');
ok(keepers.every((k) => k.skill === overall(k.attrs!)), 'overall rating = average of the seven attributes');
const again = makeKeeperAttrs(85, 'reflex', 22, 1234), again2 = makeKeeperAttrs(85, 'reflex', 22, 1234);
ok(JSON.stringify(again) === JSON.stringify(again2), 'generation is deterministic (same seed, same keeper)');
const young = keepers.filter((k) => k.age! <= 23), vets = keepers.filter((k) => k.age! >= 32);
ok(young.length > 0 && vets.length > 0, `a mix of young (${young.length}) and veteran (${vets.length}) keepers`);
// young keepers react, veterans read: compare the same level and personality at both ages
let quick = 0, wise = 0;
for (let i = 0; i < 200; i++) {
  const y = makeKeeperAttrs(82, 'technical', 20, i), v = makeKeeperAttrs(82, 'technical', 36, i);
  if (y.reaction + y.reflexes > v.reaction + v.reflexes) quick++;
  if (v.anticipation + v.experience + v.composure > y.anticipation + y.experience + y.composure) wise++;
}
ok(quick > 180 && wise > 180, `young keepers are quicker (${quick}/200), veterans read the game better (${wise}/200)`);
const lean = (p: 'aggressive' | 'technical' | 'reflex' | 'unpredictable', a: keyof typeof NEUTRAL_ATTRS) => {
  let s = 0; for (let i = 0; i < 100; i++) s += makeKeeperAttrs(80, p, 27, i)[a]; return s / 100;
};
ok(lean('reflex', 'reflexes') > lean('technical', 'reflexes') + 6, 'shot-stoppers have better reflexes than technicians');
ok(lean('technical', 'positioning') > lean('unpredictable', 'positioning') + 6, 'technicians are better positioned than wildcards');
ok(lean('aggressive', 'anticipation') > lean('reflex', 'anticipation') + 6, 'gamblers anticipate more than shot-stoppers');
// old saves (no attributes) still get the same keeper every time; challenge keepers re-lean to their new style
const legacy = { name: 'Test Keeper', number: 1, personality: 'technical' as const, skill: 84, look: keepers[0].look };
ok(JSON.stringify(attrsOf(legacy)) === JSON.stringify(attrsOf({ ...legacy })), 'keepers saved before attributes get stable ones');
const recast = recastKeeper(keepers[0], 'reflex');
ok(recast.personality === 'reflex' && recast.attrs!.reflexes > keepers[0].attrs!.reflexes - 3 && Math.abs(recast.skill - keepers[0].skill) <= 3, 'a keeper asked to play another style keeps his level');

// ── attributes change the AI in the right direction, within limits ──
const d = diff('professional');
const base = keeperAbility(d);
ok(Math.abs(base.reaction - d.reaction) < 1e-9 && Math.abs(base.anticipation - d.anticipation) < 1e-9 && Math.abs(base.readNoise - d.readNoise) < 1e-9, 'attributes of 80 play like the difficulty level itself');
const all = (v: number) => ({ reaction: v, reflexes: v, anticipation: v, diving: v, positioning: v, composure: v, experience: v });
const hi = keeperAbility(d, all(99)), lo = keeperAbility(d, all(50));
ok(hi.reaction < base.reaction && base.reaction < lo.reaction, `reaction: ${hi.reaction.toFixed(3)}s < ${base.reaction.toFixed(3)}s < ${lo.reaction.toFixed(3)}s`);
ok(hi.reach > lo.reach && hi.diveSpeed > lo.diveSpeed, 'diving adds reach and speed');
ok(hi.readNoise < lo.readNoise && hi.catchSkill > lo.catchSkill, 'reflexes read late flight better and hold more');
ok(hi.anticipation > lo.anticipation && hi.composure > lo.composure && hi.experience > lo.experience && hi.positioning > lo.positioning, 'anticipation, composure, experience, positioning all scale');
ok(hi.reaction > d.reaction * 0.8 && lo.reaction < d.reaction * 1.3, 'limits: at most about ±20% on reaction time');
const legend = keeperAbility(diff('legendary'), all(50)), beginner = keeperAbility(diff('beginner'), all(99));
ok(legend.reaction < beginner.reaction && legend.reach > beginner.reach, 'a weak Legendary keeper still beats a great Beginner keeper');

// ── fairness: the keeper never sees the shot before it is struck ──
const fakeKeeper = () => ({ homeX: 0, x: 0, z: 0.24, state: 'ready', dives: [] as { x: number; y: number; t: number }[], diveTo(c: { x: number; y: number }, t: number) { this.dives.push({ ...c, t }); this.state = 'loading'; } });
const realRandom = Math.random;
Math.random = () => 0.999; // never guesses early, so anything it does must come from what it saw
const k = fakeKeeper();
const ai = new KeeperAI(k as any, d, 'reflex', keeperAbility(d));
ai.prepare({ side: [] }, 0.5, 'placement');
const pos = new THREE.Vector3(0, 0.11, 11), vel = new THREE.Vector3(-6, 3, -24), spin = new THREE.Vector3();
for (let t = 0; t < 1.5; t += 0.02) ai.update(t, pos, vel, spin, Math.max(0, 1.5 - t)); // ball already flying toward a corner, but not struck yet
ok(k.dives.length === 0, 'before the strike the keeper ignores the ball completely');
ai.onKick(2.0);
ai.update(2.0 + d.reaction * 0.5, pos, vel, spin, -1);
ok(k.dives.length === 0, 'after the strike he waits for his reaction time');
ai.update(2.0 + d.reaction * 0.75 + 0.01, pos, vel, spin, -1);
ok(k.dives.length === 1 && k.dives[0].x < -1, `then he goes the way the ball is travelling (x=${k.dives[0]?.x.toFixed(2)})`);
Math.random = realRandom;
// bluffing a calm keeper is harder
const biteRate = (composure: number) => {
  let bites = 0;
  for (let i = 0; i < 3000; i++) {
    const a = new KeeperAI(fakeKeeper() as any, d, 'technical', keeperAbility(d, { ...NEUTRAL_ATTRS, composure }));
    a.prepare({ side: [] }, 0.5, '');
    if (a.readGlance(-1, 0.5) !== 0) bites++;
  }
  return bites / 3000;
};
const calm = biteRate(97), nervy = biteRate(55);
ok(calm < nervy - 0.08, `calm keepers react to your glances less (${(calm * 100).toFixed(0)}% vs ${(nervy * 100).toFixed(0)}%)`);

// ── your dives: direction and height from a swipe, arrows or stick ──
const T = (deg: number, kx = 0) => diveTarget(kx, (deg * Math.PI) / 180);
ok(T(0).x < -3 && Math.abs(T(0).y - 0.8) < 0.01, 'flat swipe right: full-stretch dive at mid height to screen right (world -x)');
ok(T(180).x > 3, 'flat swipe left: the other way');
ok(T(45).y > 1.9 && T(45).x < -3, 'swipe up and right: top corner');
ok(T(-30).y < 0.35 && T(-30).x < -3, 'swipe down and right: bottom corner');
ok(Math.abs(T(90).x) < 0.55 && T(90).y > 2, 'straight up: jump');
ok(Math.abs(T(-90).x) < 0.55 && T(-90).y < 0.5, 'straight down: get down');
ok(T(0, 1.2).x > T(0, 0).x, 'dives start from where you stand');
let inside = true;
for (let a = -180; a <= 180; a += 5) { const p = T(a, 1.2); if (Math.abs(p.x) > 3.7 || p.y < 0.2 || p.y > 2.3) inside = false; }
ok(inside, 'every direction lands inside the goal mouth');

// ── mouse in goal: the screen stands for the goal mouth ──
const S = screenDiveTarget;
ok(Math.abs(S(0, 0).x) < 1e-9 && Math.abs(S(0, 0).y - 1.2) < 1e-9, 'screen centre: middle of the goal at waist height');
ok(S(1, 0).x <= -3.6 && S(-1, 0).x >= 3.6, 'screen edges reach the posts (screen right is world -x)');
ok(S(0.7, -0.8).x < -2.5 && S(0.7, -0.8).y < 0.35, 'low on the right of the screen: bottom corner to your right');
ok(S(-0.6, 0.8).x > 2 && S(-0.6, 0.8).y > 2.2, 'high on the left: top corner to your left');
let fits = true;
for (let nx = -1; nx <= 1; nx += 0.1) for (let ny = -1; ny <= 1; ny += 0.1) { const p = S(nx, ny); if (Math.abs(p.x) > 3.7 || p.y < 0.15 || p.y > 2.4) fits = false; }
ok(fits, 'every pointer position lands inside the goal mouth');

// ── takers are tempted by the bigger side when you stand off-centre ──
const plan = (x: number): AIShotPlan => ({ target: new THREE.Vector2(x, 0.6), style: 'normal', power: 0.7, curve: 0, watchKeeper: false });
const rate = (keeperX: number, iq: number) => {
  const dd = { ...d, takerIQ: iq }, r = seeded(7);
  let sw = 0;
  for (let i = 0; i < 4000; i++) if (exploitPosition(plan(2.5), keeperX, dd, r)) sw++;
  return sw / 4000;
};
ok(rate(0.1, 0.9) === 0, 'a keeper in the middle gives nothing away');
ok(rate(1.0, 0.9) > rate(0.5, 0.9) && rate(0.5, 0.9) > 0.1, `the further off-centre, the more tempting (${(rate(1.0, 0.9) * 100).toFixed(0)}% at 1 m)`);
ok(rate(1.0, 0.9) > rate(1.0, 0.1), 'smarter takers spot it more');
const p2 = plan(2.5); exploitPosition(p2, 1.0, d, () => 0);
ok(p2.target.x < -1.5, 'when he switches he goes to the bigger side');
const pk = { ...plan(0.2), style: 'panenka' as const }; exploitPosition(pk, 1.2, d, () => 0);
ok(pk.target.x === 0.2, 'a Panenka stays down the middle');

console.log(fail ? `\n${fail} FAILED` : '\nall keeper checks passed');
process.exit(fail ? 1 : 0);
