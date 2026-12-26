// Skills (version 1.3): skill points from levels, practice, resets, drills with a daily limit, traits, the card
// rating and what each skill really changes in a match.
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) };
const { Store, emptySkills } = await import('../src/core/Store');
const S = await import('../src/modes/skills');
const { award, progressListeners, xpForLevel } = await import('../src/modes/progression');
const { playerRating } = await import('../src/modes/rating');
const { shotError, computeShot } = await import('../src/shooting/ShotModel');
const THREE = await import('three');

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };
const fresh = () => { Store.resetAll(); };
const res = (o: Record<string, unknown>) => ({ outcome: 'goal', style: 'normal', power: 0.7, speedKmh: 90, placement: { x: 0.5, y: 0.6 }, intended: null, error: 0, timing: 'Good', shotSide: 0, keeperSide: 0, quality: 1, caught: false, glance: 0, keeperRead: false, ...o }) as any;

// ── a new player ──
fresh();
let s = S.skills();
ok(s.v === 1 && S.SKILL_IDS.every((id) => s.val[id] === 50), 'a new player starts on 50 in every skill');
ok(s.points === 0, 'a new player has no skill points yet');
ok(S.playerCard().ovr === 50 && S.playerCard().tier === 'bronze', 'and a 50 bronze card');
ok(S.finishing() === 70, 'Finishing 50 gives the accuracy every player had at level 1 (70)');

// ── a save from before 1.3 keeps what its results earned, and its levels become points ──
fresh();
Object.assign(Store.career, { xp: xpForLevel(6) + 10, level: 6, skills: emptySkills() });
Object.assign(Store.career.stats, { taken: 120, scored: 105, shootoutsPlayed: 30, shootoutsWon: 22, facedAsKeeper: 80, savesMade: 30 });
Object.assign(Store.data.records, { fastest: 112, perfectTimings: 40 });
Store.data.shotMap = [...Array(40)].map((_, i) => ({ x: i % 2 ? 2.8 : 0.3, y: 0.5, o: 'g' as const }));
const before = playerRating(Store.career.stats, Store.records, Store.data.shotMap);
s = S.skills();
ok(s.points === 20, `levels already reached become skill points (level 6 → 20, got ${s.points})`);
ok(before.attrs.every((a) => s.val[a.id as 'FIN'] === Math.max(50, a.value)), 'each skill starts where the results put it (never below 50)');
ok(S.playerCard().ovr >= before.ovr, `the card never drops on updating (${before.ovr} → ${S.playerCard().ovr})`);
ok(S.skills() === s && S.skills().points === 20, 'setting up happens once');

// ── levelling up ──
fresh(); S.skills();
const seen: any[] = [];
const fn = (e: any) => seen.push(e);
progressListeners.add(fn);
const r = award(xpForLevel(4), 0, 0);
progressListeners.delete(fn);
ok(r.levelUp && r.level === 4 && S.skills().points === 12, `each level brings 4 points (level 1 → 4 gives 12, got ${S.skills().points})`);
ok(seen.length === 1 && seen[0].fromLevel === 1 && seen[0].level === 4 && seen[0].points === 12, 'the app is told about the level-up (to show what it unlocks)');

// ── spending points ──
fresh(); s = S.skills(); s.points = 100;
ok(S.raise('FIN') && s.val.FIN === 51 && s.points === 99, '+1 below 70 costs 1 point');
s.val.FIN = 70; const p0 = s.points;
ok(S.raise('FIN') && s.points === p0 - 2, '+1 from 70 costs 2 points');
s.val.FIN = 85; const p1 = s.points;
ok(S.raise('FIN') && s.points === p1 - 3, '+1 from 85 costs 3 points');
s.val.FIN = 99;
ok(!S.raise('FIN') && s.val.FIN === 99, 'nothing goes past 99');
s.points = 0;
ok(!S.raise('PLA') && s.val.PLA === 50, 'no points, no +1');

// ── resets: the first is free, then coins; practice stays ──
fresh(); s = S.skills(); s.points = 10;
S.raise('POW'); S.raise('POW'); S.raise('TIM');
S.practise('POW', 100);
ok(s.val.POW === 53 && s.points === 7, 'two bought +1s and one practice +1 on Power');
ok(S.resetCost() === 0 && S.resetSkills() && s.val.POW === 51 && s.val.TIM === 50 && s.points === 10, 'the first reset is free, refunds every point and keeps practice gains');
S.raise('GK');
const coins = Store.career.coins;
ok(S.resetCost() === S.RESET_COST, `later resets cost ${S.RESET_COST} coins`);
Store.career.coins = 100;
ok(!S.resetSkills() && s.val.GK === 51, 'a reset you cannot afford does nothing');
Store.career.coins = coins + 1000;
ok(S.resetSkills() && Store.career.coins === coins + 1000 - S.RESET_COST && s.val.GK === 50, 'and takes the coins when you can');

// ── practice ──
fresh(); s = S.skills();
ok(S.practise('FIN', 250) === 2 && s.val.FIN === 52 && s.xp.FIN === 50, 'every 100 practice below 70 is a free +1, and the rest carries over');
s.val.FIN = 70; s.xp.FIN = 0;
ok(S.practise('FIN', 150) === 0 && S.practise('FIN', 50) === 1 && s.val.FIN === 71, 'from 70 a +1 takes 200 practice');
fresh(); s = S.skills();
S.practiseKick(res({ outcome: 'goal', placement: { x: 2.9, y: 0.4 }, speedKmh: 104, timing: 'Perfect' }), true, 0.7);
ok(s.xp.FIN > 0 && s.xp.PLA > 0 && s.xp.POW > 0 && s.xp.TIM > 0 && s.xp.CMP > 0 && s.xp.GK === 0, 'a fast corner goal with Perfect timing under pressure builds Finishing, Placement, Power, Timing and Composure');
S.practiseKick(res({ outcome: 'saved' }), true, 0.2);
ok(s.xp.GK === 0, 'a missed penalty builds nothing');
S.practiseKick(res({ outcome: 'saved', caught: true }), false, 0.2);
ok(s.xp.GK === 16, 'a save in goal builds Goalkeeping (more for a catch)');

// ── drills: their own skill, up to 300 practice a day ──
fresh(); s = S.skills();
const tenHits = [...Array(10)].map(() => res({ targetHit: 3 }));
let d = S.practiseDrill('targets', tenHits);
ok(d.out[0].id === 'PLA' && d.out[0].xp === 150 && !d.capped, 'Target Practice builds Placement (15 a target hit)');
d = S.practiseDrill('targets', tenHits);
d = S.practiseDrill('accuracy', tenHits);
ok(d.capped && S.drillLeft() === 0 && s.drill.xp === S.DRILL_DAILY, `drill practice stops at ${S.DRILL_DAILY} a day`);
const valBefore = { ...s.val };
d = S.practiseDrill('power', [...Array(8)].map(() => res({ speedKmh: 110 })));
ok(d.capped && d.out.length === 0 && JSON.stringify(valBefore) === JSON.stringify(s.val), 'past the limit a drill gives nothing');
s.drill.day = '2000-01-01';
ok(S.drillLeft() === S.DRILL_DAILY, 'a new day, a new allowance');
d = S.practiseDrill('gk', [res({ outcome: 'saved' }), res({ outcome: 'goal' })]);
ok(d.out.length === 1 && d.out[0].id === 'GK' && d.out[0].xp === 15, 'Keeper Practice builds Goalkeeping from saves');

// ── traits ──
fresh(); S.skills();
ok(!S.toggleTrait('metronome'), 'a locked trait cannot be equipped');
Object.assign(Store.career, { xp: xpForLevel(10), level: 10 });
ok(S.toggleTrait('metronome') && S.toggleTrait('ice'), 'unlocked traits equip');
ok(!S.toggleTrait('curl') && S.equippedTraits().length === S.MAX_TRAITS, `no more than ${S.MAX_TRAITS} at once`);
ok(S.toggleTrait('ice') && S.toggleTrait('curl') && S.equippedTraits().join() === 'metronome,curl', 'take one off to put another on');
ok(!S.TRAITS.find((t) => t.id === 'big')!.level && !S.traitUnlocked(S.TRAITS.find((t) => t.id === 'big')!), 'Big Game Player unlocks by rank, not level');
Store.career.reputation = 1400;
ok(S.traitUnlocked(S.TRAITS.find((t) => t.id === 'big')!), 'and opens at the Star rank');
Store.resetCareer();
ok(S.equippedTraits().length === 0, 'a career reset clears traits (locked again)');

// ── what skills change in a match ──
const at = (v: number) => ({ FIN: v, PLA: v, POW: v, TIM: v, CMP: v, GK: v });
const n = S.modsFor(at(50), []), N = S.NEUTRAL_MODS;
ok(n.perfectWin === N.perfectWin && n.goodWin === N.goodWin && n.composure === N.composure && n.err.placed === 1 && n.speed.power === 1 && n.gkReach === N.gkReach && n.gkDive === N.gkDive && n.gkCatch === N.gkCatch && n.gkReactRange === N.gkReactRange,
  'skills of 50 and no traits are exactly the equal terms of local 2-player');
const m = S.modsFor(at(99), []);
ok(Math.abs(m.perfectWin - 0.08) < 1e-9 && Math.abs(m.goodWin - 0.16) < 1e-9, 'Timing 99 widens Perfect to 0.08 s and Good to 0.16 s');
ok(Math.abs(m.composure - 0.9) < 1e-9, 'Composure 99 shrugs off as much pressure as the old level cap (0.9)');
ok(Math.abs(m.err.placed - 0.85) < 1e-9 && Math.abs(m.err.normal - 0.95) < 1e-9, 'Placement 99: finesse, chips and Panenkas stray 15% less, other shots 5%');
ok(Math.abs(m.speed.power - 1.06) < 1e-9 && m.speed.chip === 1 && Math.abs(m.sweetTop - 0.04) < 1e-9, 'Power 99: 6% more pace on struck shots and a longer green zone');
ok(m.gkReach <= 1.08 && m.gkDive <= 1.12 && m.gkCatch <= 0.85, 'Goalkeeping 99 stays within what Legendary AI keepers have');
const t = S.modsFor(at(50), ['metronome', 'ice', 'cannon', 'chip', 'big', 'mind', 'curl', 'cats', 'safe']);
ok(t.perfectScale === 0.35 && t.swayScale === 0.4 && t.speed.power > 1 && t.overLift > 1 && t.err.chip < 1 && t.decisiveErr < 1 && t.scoutWeight < 1 && t.curl > 1 && t.err.placed < 1 && t.gkDive > N.gkDive && t.gkReactRange > N.gkReactRange && t.gkCatch > N.gkCatch,
  'every trait changes a real number');
fresh(); S.skills().val.FIN = 99;
ok(S.finishing() === 95, 'Finishing 99 gives 95 accuracy (the old level-13 value)');

// the shot model really uses them
const base = { target: new THREE.Vector2(2, 1), power: 0.7, style: 'normal' as const, curve: 0, skill: 0.7, pressure: 0.5, composure: 0.45 };
ok(shotError({ ...base, errorScale: 0.85 }).sigma < shotError(base).sigma, 'less scatter with Placement');
ok(shotError({ ...base, composure: 0.9 }).sigma < shotError(base).sigma, 'less scatter under pressure with Composure');
ok(shotError({ ...base, power: 0.83 }).sigma > shotError({ ...base, power: 0.83, sweetTop: 0.04 }).sigma, 'a longer green zone forgives a strong strike');
const o = new THREE.Vector3(0, 0.11, 11);
ok(computeShot(o, { ...base, speedScale: 1.06 }, true).speed > computeShot(o, base, true).speed, 'more pace with Power');

// ── the card rating moment ──
fresh(); s = S.skills(); s.points = 20;
ok(S.takeCardMoment() === null, 'nothing to celebrate on a new card');
for (let i = 0; i < 8; i++) S.raise('FIN');
const mo = S.takeCardMoment();
ok(!!mo && mo.from === 50 && mo.to === S.playerCard().ovr && mo.to > 50, `a rise is celebrated once (${mo?.from} → ${mo?.to})`);
ok(S.takeCardMoment() === null, 'and only once');
ok(s.hist.length >= 2 && s.hist[s.hist.length - 1].o === S.playerCard().ovr, 'the rating history records the change');

// ── an old save without skills loads with the defaults ──
mem.set('penalty-kings-save', JSON.stringify({ v: 2, career: { started: true, level: 3, xp: xpForLevel(3), coins: 50, reputation: 0, owned: [], completed: [], stats: {} } }));
const { StoreImpl } = await import('../src/core/Store');
const old = new StoreImpl();
ok(old.career.skills && old.career.skills.v === 0 && old.career.skills.val.FIN === 50, 'a save from before 1.3 gets the skills defaults, set up on first use');

console.log(fail ? `\n${fail} FAILED` : '\nall skills tests passed');
process.exit(fail ? 1 : 0);
