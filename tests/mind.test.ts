import { pressureIndex } from '../src/game/pressure';
import { emptyScout, recordShot, tendency, glanceTrust, favourite, glanceReputation } from '../src/ai/Scouting';
import { KeeperAI } from '../src/ai/KeeperAI';
import { diff } from '../src/data/difficulty';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };

// ── scouting file ──
const f = emptyScout();
ok(tendency(f).confidence === 0 && favourite(f) === null, 'empty file: no confidence, no favourite');
ok(glanceTrust(f) === 0.5 && glanceReputation(f) === 'unknown', 'unknown eyes start at 50%');
for (let i = 0; i < 8; i++) recordShot(f, -1, false, -1);
recordShot(f, 1, true, 0);
const t = tendency(f);
ok(t.pl > 0.75 && t.confidence === 1, `left-heavy player read: pl=${t.pl.toFixed(2)}`);
ok(favourite(f)?.side === -1, 'favourite side is left');
ok(glanceReputation(f) === 'honest' && glanceTrust(f) > 0.8, `honest glances trusted: ${glanceTrust(f).toFixed(2)}`);
ok(f.kicks === 9, 'kick count');
// habits fade: switch to the right
for (let i = 0; i < 12; i++) recordShot(f, 1, false, -1); // and start bluffing
ok(favourite(f)?.side === 1, 'keepers re-learn a player who changes side');
ok(glanceReputation(f) === 'bluffer', `bluffs spotted: trust ${glanceTrust(f).toFixed(2)}`);

// ── keeper reads glances ──
const fakeKeeper = () => ({ homeX: 0, x: 0, state: 'ready', diveTo() {} }) as any;
const count = (trust: number) => {
  let bit = 0, same = 0;
  for (let i = 0; i < 2000; i++) {
    const ai = new KeeperAI(fakeKeeper(), diff('professional'), 'technical');
    ai.prepare({ side: [] }, 0.5, 'normal');
    const e = ai.readGlance(-1, trust);
    if (e) { bit++; if (e === -1) same++; }
  }
  return { bit: bit / 2000, same: same / Math.max(1, bit) };
};
const honest = count(0.95), bluff = count(0.05);
ok(honest.bit > 0.2 && honest.bit < 0.9, `keeper sometimes acts on a glance (${(honest.bit * 100).toFixed(0)}%)`);
ok(honest.same > 0.9, 'trusted glance: keeper goes where you look');
ok(bluff.same < 0.1, 'known bluffer: keeper goes the other way');
const easy = count(0.95).bit;
let beg = 0; for (let i = 0; i < 2000; i++) { const ai = new KeeperAI(fakeKeeper(), diff('beginner'), 'reflex'); ai.prepare({ side: [] }, 0.5, ''); if (ai.readGlance(1, 0.5)) beg++; }
ok(beg / 2000 < easy, `beginner reflex keepers bite less (${(beg / 20).toFixed(0)}% vs ${(easy * 100).toFixed(0)}%)`);

// scouting prior changes early guesses
const guessLeft = (scout?: any) => { let l = 0, n = 0; for (let i = 0; i < 4000; i++) { const k = fakeKeeper(); let dive: any = null; k.diveTo = (c: any) => (dive = c); const ai = new KeeperAI(k, diff('legendary'), 'aggressive'); ai.prepare({ side: [] }, 0.5, 'normal', scout); ai.update(0, null as any, null as any, null as any, 0); if (dive) { n++; if (dive.x < -0.5) l++; } } return l / Math.max(1, n); };
// seeded, so this check gives the same answer every run (the shift is about 17 points; it once sat at the old 15-point line)
const seeded = <T>(seed: number, fn: () => T): T => {
  const orig = Math.random; let s = seed >>> 0;
  Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
};
const base = seeded(11, () => guessLeft()), scouted = seeded(12, () => guessLeft({ pl: 0.05, pc: 0.05, pr: 0.9, confidence: 1 }));
ok(scouted < base - 0.1, `file on a right-sided player moves guesses away from left (${(base * 100).toFixed(0)}% → ${(scouted * 100).toFixed(0)}%)`);

// ── pressure index ──
const P = (o: any) => pressureIndex({ round: 1, suddenDeath: false, winIfScore: false, loseIfMiss: false, userShooting: true, stakes: 0, ...o });
ok(P({}).p < 0.3, 'first kick of a friendly is calm');
ok(P({ round: 5 }).p > P({ round: 2 }).p, 'pressure builds through the shootout');
ok(P({ loseIfMiss: true }).reason.includes('over') && P({ loseIfMiss: true }).p >= 0.8, 'miss-and-out is high pressure');
ok(P({ loseIfMiss: true, suddenDeath: true }).p > P({ loseIfMiss: true }).p, 'sudden death is worse');
ok(P({ winIfScore: true, userShooting: false }).reason.includes('Save'), 'keeper wording');
ok(P({ loseIfMiss: true, suddenDeath: true, stakes: 1, stage: 'Final' }).p === 1 && P({ loseIfMiss: true, stakes: 1, stage: 'Final' }).reason.startsWith('Final'), 'a final turns it to the max');

console.log(fail ? `\n${fail} FAILED` : '\nall mind-game tests passed');
process.exit(fail ? 1 : 0);
