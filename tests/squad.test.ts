// Your own squad (Locker Room → Squad): defaults, repair of odd saves, penalty order moves and shirt numbers.
import { defaultSquad, KEEPER_NAME, MATE_NAMES, moveInOrder, numberTakenBy, randomLook, squad, swapNumberWithYou } from '../src/modes/squad';
import { Store } from '../src/core/Store';

let fail = 0;
const ok = (cond: boolean, msg: string, info?: unknown) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}${!cond && info !== undefined ? '  ' + JSON.stringify(info) : ''}`); if (!cond) fail++; };
const P = Store.profile;

// a new save
P.number = 10; P.name = 'A. Rookie'; delete P.squad;
const sq = squad();
ok(sq.mates.map((m) => m.name).join() === MATE_NAMES.join() && sq.keeper.name === KEEPER_NAME, 'a new save gets the default teammates and keeper');
ok(sq.order.join() === '0,1,2,3,4', 'and you take the first penalty');
const nums = [P.number, ...sq.mates.map((m) => m.number), sq.keeper.number];
ok(new Set(nums).size === 6, 'nobody shares a shirt number', nums);
ok(squad() === sq && squad().mates === sq.mates, 'the same squad comes back each time (nothing rebuilt)');

// defaults steer clear of your number
P.number = 7;
ok(!defaultSquad().mates.some((m) => m.number === 7), 'with #7 yourself, no default teammate wears 7');
P.number = 1;
ok(defaultSquad().keeper.number !== 1, 'with #1 yourself, the keeper takes another number');
P.number = 10;

// odd saves are repaired entry by entry, keeping what is fine
const keep = { ...sq.mates[2], name: 'Z. Kept' };
P.squad = { mates: [{} as any, null as any, keep, { name: 'No Look', number: 5 } as any], keeper: { name: '', number: 0 } as any, order: [1, 1, 2, 3, 4] };
const fixed = squad();
ok(fixed.mates.length === 4 && fixed.mates.every((m) => m.name && m.number >= 1 && m.look), 'broken teammates are replaced', fixed.mates.map((m) => m.name));
ok(fixed.mates[2] === keep, 'a good entry is kept as it was');
ok(fixed.mates[3].name === MATE_NAMES[3], 'one without a look is replaced too');
ok(fixed.keeper.name === KEEPER_NAME && fixed.keeper.number >= 1, 'a broken keeper is replaced');
ok(fixed.order.join() === '0,1,2,3,4', 'an impossible order goes back to the start');
P.squad = { mates: 'nonsense' } as any;
ok(squad().mates.length === 4 && !!squad().keeper, 'even nonsense becomes a full squad');
delete P.squad;

// penalty order
moveInOrder(1, -1);
ok(squad().order.join() === '1,0,2,3,4', 'moving the 2nd taker up swaps the first two');
moveInOrder(0, -1); moveInOrder(4, 1);
ok(squad().order.join() === '1,0,2,3,4', 'the first cannot go higher, the last cannot go lower');
moveInOrder(3, 1);
ok(squad().order.join() === '1,0,2,4,3', 'moving the 4th down swaps the last two');

// shirt numbers
const s2 = squad(), m0 = s2.mates[0];
ok(numberTakenBy(P.number, m0) === P.name, 'your number is taken by you');
ok(numberTakenBy(m0.number, null) === m0.name && numberTakenBy(m0.number, m0) === null, 'a teammate’s number is theirs (but free for them)');
ok(numberTakenBy(99, null) === null, 'an unused number is free');
const was = m0.number;
swapNumberWithYou(was, P.number);
ok(m0.number === 10, 'taking a teammate’s number gives them your old one');
m0.number = was;

// random looks
const look = { ...m0.look, boots: 'gold', gloves: 'neon' } as any;
let fine = true;
for (let i = 0; i < 200; i++) {
  const r = randomLook(look);
  if (r.boots !== 'gold' || r.gloves !== 'neon' || r.face !== undefined || r.sculpt !== undefined || r.beard !== (r.facial === 'beard') || r.height < 0.94 || r.height > 1.06 || r.build < 0.9 || r.build > 1.1) { fine = false; break; }
}
ok(fine, 'a random look keeps boots and gloves, drops the face preset, and stays in range');

console.log(fail ? `\n${fail} squad test(s) FAILED` : '\nall squad tests passed');
if (fail) process.exit(1);
