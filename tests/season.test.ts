import { Season, rewardsFor, seasonItem, challengesFor, seasonNumber, TIERS, SP_PER_TIER, ballDesign, DEFAULT_BALL } from '../src/modes/Season';
import { Missions } from '../src/modes/Missions';
import { Store } from '../src/core/Store';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };
let clock = new Date(2026, 11, 19, 12);
Season.setClock(() => clock);
// the Premium Pass comes per season from the store's verified purchases (Monetization), never from the save
const premSeasons = new Set<string>();
let storeKnown = true;
Season.setPremiumSource((id) => premSeasons.has(id), () => storeKnown);
const notices: any[] = [];
Season.onNotice((n) => notices.push(n));
Season.init();

const shot = (o: any = {}) => ({ type: 'shot' as const, role: 'shooter' as const, res: { outcome: 'goal', style: 'normal', power: 0.6, speedKmh: 90, placement: { x: 0.5, y: 0.6 }, timing: 'Good', caught: false, ...o } as any });

ok(Season.id === '2026-12' && Season.number === 1, `season id ${Season.id}, number ${Season.number}, theme ${Season.theme.name}`);
ok(seasonNumber('2027-12') === 13, 'season 13 a year later');
const r = rewardsFor('2026-12');
ok(r.free.length === TIERS && r.prem.length === TIERS, '30 free + 30 premium rewards');
const items = [...r.free, ...r.prem].filter((x) => x.kind === 'item');
ok(items.length === 19, `${items.length} season items`);
ok([r.free, r.prem].every((tr) => tr.some((x) => x.kind === 'item' && x.item.kind === 'celebration')), 'a celebration on each track');
ok(items.every((x) => x.kind === 'item' && seasonItem(x.item.id)?.name === x.item.name), 'every item can be looked up by id');
ok(rewardsFor('2027-01').prem[0].kind === 'item' && (rewardsFor('2027-01').prem[0] as any).item.name !== (r.prem[0] as any).item.name, 'next season has different items');

const d = challengesFor('d', '2026-12-19');
ok(d.length === 3 && new Set(d.map((c) => c.id)).size === 3, `daily: ${d.map((c) => c.text).join(' | ')}`);
ok(JSON.stringify(challengesFor('d', '2026-12-19').map((c) => c.id)) === JSON.stringify(d.map((c) => c.id)), 'daily picks are stable for the day');
ok(JSON.stringify(challengesFor('d', '2026-12-20').map((c) => c.id)) !== JSON.stringify(d.map((c) => c.id)), 'tomorrow is different');

// SP from playing (through Missions.record, like the game does)
const sp0 = Season.sp;
Missions.record(shot({ outcome: 'saved' }));
ok(Season.sp - sp0 >= 20, `miss gives SP (+${Season.sp - sp0})`);
// challenge completion: force a 'score' daily into today's set by checking which exist
const before = Season.sp;
for (let i = 0; i < 40; i++) Missions.record(shot({ speedKmh: 105, placement: { x: 3, y: 2 }, timing: 'Perfect', style: i % 2 ? 'placed' : 'normal' }));
Missions.record({ type: 'shootout', won: true, difficulty: 'professional' });
Missions.record({ type: 'shootout', won: true, difficulty: 'professional' });
const doneDaily = Season.daily().filter((c) => c.done).length;
ok(notices.some((n) => n.type === 'challenge'), `challenge notices: ${notices.filter((n) => n.type === 'challenge').map((n) => n.text).join(' | ')}`);
ok(notices.some((n) => n.type === 'tier'), `tier notice; tier now ${Season.tier}, SP gained ${Season.sp - before}, daily done ${doneDaily}/3`);

// claiming
const coins = Store.career.coins;
ok(Season.canClaim('free', 1) && !Season.canClaim('prem', 1), 'free tier 1 claimable, premium locked');
const got = Season.claim('free', 1);
ok(!!got && Store.career.coins > coins, `claimed ${got && (got as any).n} coins`);
ok(Season.claim('free', 1) === null, 'no double claim');
Store.season.premium = true;
ok(!Season.premium && !Season.canClaim('prem', 1), 'an edited save cannot unlock premium');
premSeasons.add('2027-01');
ok(!Season.premium, 'a pass for another season does not unlock this one');
premSeasons.add('2026-12');
ok(Season.premium && Season.canClaim('prem', 1), 'premium unlocks premium track');
const kit = Season.claim('prem', 1);
ok(kit?.kind === 'item' && Store.career.owned.includes(kit.item.id), `got ${kit && (kit as any).item.name}`);
// boost
Store.season.sp = SP_PER_TIER * 3 + 10; // tier 3 -> premium tier 3 is a boost
const b = Season.claim('prem', 3);
ok(b?.kind === 'boost' && Season.boostLeft > 0, `boost active ${Math.round(Season.boostLeft / 60000)} min`);
const s1 = Season.sp; Season.addSP(100); ok(Season.sp - s1 === 200, 'boost doubles SP');
// ball
Store.season.sp = SP_PER_TIER * 15;
const ball = Season.claim('free', 15);
Store.profile.ball = (ball as any).item.id;
ok(ballDesign() !== DEFAULT_BALL && ballDesign().label === 'S1', 'season ball equipped');

// rollover: unclaimed earned rewards are auto-collected, new season starts
const unclaimed = Season.claimable;
const ownedBefore = Store.career.owned.length;
premSeasons.delete('2027-01');
clock = new Date(2027, 0, 2, 9);
Season.sync();
await new Promise((r) => setTimeout(r, 5));
const ro = notices.find((n) => n.type === 'rollover'), co = notices.find((n) => n.type === 'carry');
ok(Season.id === '2027-01' && Season.sp === 0 && Season.tier === 0 && !Season.premium, `new season: ${Season.name}`);
ok(!!ro && !!co && ro.claimed + co.claimed === unclaimed, `rollover auto-collected ${ro?.claimed} free + ${co?.claimed} premium (expected ${unclaimed})`);
ok(Store.season.carry === null, 'nothing left waiting');
ok(Store.career.owned.length > ownedBefore, 'old season items kept');
ok(ballDesign().label === 'S1', 'old season ball still usable');
// weekly reset
const wk = Store.season.weekly.key;
clock = new Date(2027, 0, 5, 9); Season.sync();
ok(Store.season.weekly.key !== wk, `new week ${Store.season.weekly.key}`);

// last season's premium rewards wait for the store's answer (the app starts before the store answers)
premSeasons.add('2027-01');
Store.season.sp = SP_PER_TIER * 2;
storeKnown = false;
notices.length = 0;
clock = new Date(2027, 1, 1, 9); Season.sync();
ok(Store.season.id === '2027-02' && Store.season.carry?.id === '2027-01' && Store.season.carry.tier === 2, 'premium rewards wait while the store has not answered');
const ownedJan = Store.career.owned.length;
storeKnown = true; Season.sync();
await new Promise((r) => setTimeout(r, 5));
ok(Store.season.carry === null && notices.some((n) => n.type === 'carry' && n.claimed === 2), 'collected once the store confirms the pass');
ok(Store.career.owned.length > ownedJan, 'the premium tier-1 kit was collected');
// no pass for February: its premium rewards are never handed out
Store.season.sp = SP_PER_TIER * 4;
notices.length = 0;
clock = new Date(2027, 2, 1, 9); Season.sync();
await new Promise((r) => setTimeout(r, 5));
ok(Store.season.carry === null && !notices.some((n) => n.type === 'carry'), 'without a pass, nothing premium is collected');

if (fail) { console.log(`${fail} FAILED`); process.exit(1); } else console.log('season tests passed');
