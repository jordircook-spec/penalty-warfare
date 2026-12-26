// Player card: ratings come only from recorded results; rank comes from reputation.
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) };
const { playerRating, rankOf } = await import('../src/modes/rating');

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };
const stats = (o: Partial<Record<string, number>> = {}) => ({ taken: 0, scored: 0, missed: 0, savedAgainst: 0, facedAsKeeper: 0, savesMade: 0, shootoutsWon: 0, shootoutsPlayed: 0, tournamentWins: 0, streak: 0, bestStreak: 0, woodwork: 0, panenkas: 0, ...o });
const recs = (o: Partial<Record<string, number>> = {}) => ({ fastest: 0, biggestWin: 0, mostSaves: 0, longest: 0, perfectTimings: 0, ...o });
const dots = (corner: number, middle: number) => [...Array(corner)].map(() => ({ x: 2.8, y: 0.5, o: 'g' as const })).concat([...Array(middle)].map(() => ({ x: 0.2, y: 0.6, o: 'g' as const })));

const fresh = playerRating(stats(), recs(), []);
ok(fresh.ovr >= 45 && fresh.ovr <= 55, `a new player rates about 50 (got ${fresh.ovr})`);
ok(fresh.tier === 'bronze', 'a new player has a bronze card');
ok(fresh.attrs.length === 6 && fresh.attrs.every((a) => a.value >= 1 && a.value <= 99 && a.how.length > 0), 'six ratings, each 1–99 with an explanation');

const lucky = playerRating(stats({ taken: 3, scored: 3 }), recs(), dots(3, 0));
const fin = (r: ReturnType<typeof playerRating>) => r.attrs.find((a) => a.id === 'FIN')!.value;
ok(fin(lucky) < 70, `three lucky kicks don't make a star finisher (FIN ${fin(lucky)})`);

const pro = playerRating(stats({ taken: 200, scored: 180, shootoutsPlayed: 50, shootoutsWon: 40, facedAsKeeper: 150, savesMade: 60 }), recs({ fastest: 118, perfectTimings: 90 }), dots(70, 30));
ok(pro.ovr >= 80 && (pro.tier === 'elite' || pro.tier === 'gold'), `a strong record earns a high card (${pro.ovr}, ${pro.tier})`);
const poor = playerRating(stats({ taken: 50, scored: 20 }), recs(), dots(2, 18));
ok(fin(poor) < fin(fresh) && fin(pro) > fin(fresh), `finishing follows the scoring rate (${fin(poor)} < ${fin(fresh)} < ${fin(pro)})`);
ok(poor.attrs.find((a) => a.id === 'PLA')!.value < pro.attrs.find((a) => a.id === 'PLA')!.value, 'placement follows where the goals went');

const r0 = rankOf(0), r1 = rankOf(350), rTop = rankOf(5000);
ok(r0.name === 'Unknown' && r0.index === 1 && r0.next === 'Prospect' && r0.toNext === 100, 'reputation 0 → Unknown, 100 to Prospect');
ok(r1.name === 'Specialist' && r1.next === 'Rising Star' && r1.toNext === 350 && Math.abs(r1.progress - 0.125) < 1e-9, 'reputation 350 → Specialist, 1/8 of the way to Rising Star');
ok(rTop.name === 'Penalty Warlord' && rTop.next === null && rTop.progress === 1 && rTop.index === rTop.of, 'top rank has nothing further');

console.log(fail ? `\n${fail} profile check(s) FAILED` : '\nall profile checks passed');
if (fail) process.exit(1);
