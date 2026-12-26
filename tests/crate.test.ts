import { Crate, CRATE_BONUS, CRATE_COINS, GOLD_CRATE, STREAK_DAYS } from '../src/modes/Crate';
import { Season } from '../src/modes/Season';
import { Store } from '../src/core/Store';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };
let clock = new Date(2026, 11, 20, 9);
const at = (d: number, h = 9) => { clock = new Date(2026, 11, d, h); };
Crate.setClock(() => clock);
Season.setClock(() => clock);
Season.init();

ok(CRATE_BONUS.reduce((s, b) => s + b.pct, 0) === 100, 'the bonus odds add up to 100%');
ok(Crate.ready && Crate.nextDay === 1 && Crate.done === 0, 'a new save has a crate ready: day 1');

const c0 = Store.career.coins, x0 = Store.career.xp, sp0 = Season.sp;
Crate.setRandom(() => 0.1); // bonus roll 10 → XP (first 45%)
const r1 = Crate.open()!;
ok(!!r1 && r1.day === 1 && !r1.gold, 'day 1 opens a standard crate');
const coins1 = r1.rewards.filter((r) => r.kind === 'coins').reduce((s, r) => s + (r as any).n, 0);
const xp1 = r1.rewards.filter((r) => r.kind === 'xp').reduce((s, r) => s + (r as any).n, 0);
ok(coins1 >= CRATE_COINS[0] && coins1 <= CRATE_COINS[1] && Store.career.coins - c0 === coins1, `coins in range and paid out (+${coins1})`);
ok(xp1 >= 100 && xp1 <= 200 && Store.career.xp - x0 === xp1, `XP bonus paid out (+${xp1})`);
ok(Season.sp === sp0, 'no Season XP from an XP crate');
ok(!Crate.ready && Crate.open() === null, 'only one crate a day');
at(20, 23);
ok(!Crate.ready, 'still opened late the same evening');

// streak: next day is day 2, and so on to the gold crate on day 7
Crate.setRandom(() => 0.5); // bonus roll 50 → Season XP (45..80)
at(21);
ok(Crate.ready && Crate.nextDay === 2, 'the next morning: day 2');
const sp1 = Season.sp;
const r2 = Crate.open()!;
ok(r2.day === 2 && r2.rewards.some((r) => r.kind === 'sp' && r.n === 500) && Season.sp - sp1 === 500, 'Season XP bonus paid out, not doubled');
Crate.setRandom(() => 0.85); // 85 → boost (80..92)
at(22); const r3 = Crate.open()!;
ok(r3.rewards.some((r) => r.kind === 'boost' && r.mins === 30) && Season.boostLeft > 29 * 60000, '2× Season XP boost started');
Crate.setRandom(() => 0.97); // 97 → jackpot
at(23); const c3 = Store.career.coins; const r4 = Crate.open()!;
ok(r4.rewards.filter((r) => r.kind === 'coins').length === 2 && Store.career.coins - c3 >= 350, 'jackpot: 300 extra coins');
at(24); Crate.open(); at(25); Crate.open();
at(26);
ok(Crate.ready && Crate.nextDay === STREAK_DAYS && Crate.gold, 'day 7 is the gold crate');
const c6 = Store.career.coins, sp6 = Season.sp;
const g = Crate.open()!;
const gc = g.rewards.find((r) => r.kind === 'coins') as any;
ok(g.gold && g.day === 7 && gc.n >= GOLD_CRATE.coins[0] && gc.n <= GOLD_CRATE.coins[1], 'gold crate coins in range');
ok(Store.career.coins - c6 === gc.n && Season.sp - sp6 === GOLD_CRATE.sp && g.rewards.some((r) => r.kind === 'xp' && r.n === GOLD_CRATE.xp), 'gold crate pays all three rewards');
ok(Crate.done === 7, 'the run shows 7 of 7 for the rest of the day');
at(27);
ok(Crate.nextDay === 1 && Crate.done === 0, 'after day 7 a new run starts at day 1');
Crate.open();
// missing a day resets the streak
at(29);
ok(Crate.ready && Crate.nextDay === 1, 'a missed day starts the run again');
ok(Store.data.crate.total === 8, `crates opened in all: ${Store.data.crate.total}`);
// next month: the day key is calendar based, so the 31st → the 1st is still "in a row"
at(31); Crate.open();
clock = new Date(2027, 0, 1, 8);
ok(Crate.nextDay === 2, 'the 31st then the 1st is still a streak');

// every roll is in the listed ranges (a sweep of the random number)
let bad = 0;
for (let i = 0; i < 200; i++) {
  Store.data.crate.day = ''; Store.data.crate.streak = 0;
  Crate.setRandom(() => (i + 0.5) / 200);
  const r = Crate.open()!;
  if (r.rewards.length !== 2 || r.rewards[0].kind !== 'coins' || r.rewards[0].n < CRATE_COINS[0] || r.rewards[0].n > CRATE_COINS[1]) bad++;
}
ok(bad === 0, 'every standard crate: coins plus exactly one bonus, in the listed ranges');

console.log(fail ? `\n${fail} FAILED` : '\nall crate tests passed');
process.exit(fail ? 1 : 0);
