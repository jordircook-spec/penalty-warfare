// Quality-of-life logic: save migration, backup copy, backup codes, history/records, match pace.
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) };
const KEY = 'penalty-kings-save';
mem.set(KEY, JSON.stringify({ v: 1, settings: { quality: 'high', master: 0.3 }, profile: { name: 'Old Save', nationAsked: true }, career: { level: 9, coins: 1234 } }));

const { Store, StoreImpl } = await import('../src/core/Store');
const { walkUp } = await import('../src/game/Match');

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };

// ── migration: old automatic quality → Auto; everything else kept; new settings get defaults ──
ok(Store.settings.quality === 'auto', `v1 'high' quality migrates to auto (got ${Store.settings.quality})`);
ok(Store.settings.master === 0.3 && Store.profile.name === 'Old Save' && Store.career.coins === 1234, 'existing settings and progress survive');
ok(Store.settings.pace === 'standard' && Store.settings.hints === 'auto' && Store.settings.fpsCap === 60, 'new settings get defaults');
ok(Array.isArray(Store.data.history) && Store.data.tourneys.cup === null && Store.records.fastest === 0, 'new save sections exist');
ok(!Store.fresh && !Store.recovered, 'an existing save is neither fresh nor recovered');
// a deliberate 'low' is kept
mem.set(KEY, JSON.stringify({ v: 1, settings: { quality: 'low' } }));
ok(new StoreImpl().settings.quality === 'low', 'a deliberate Low choice is kept');

// ── backup copy: a corrupt main save loads the backup ──
Store.career.coins = 777; Store.save();
ok(!!mem.get(`${KEY}-backup`), 'backup copy written on save');
mem.set(KEY, '{"v":2,"settings":{tr'); // truncated / corrupt
const rec = new StoreImpl();
ok(rec.recovered && rec.career.coins === 777, 'corrupt main save → backup loaded');
mem.delete(KEY); mem.delete(`${KEY}-backup`);
ok(new StoreImpl().fresh, 'no save at all → fresh');

// ── backup codes ──
const code = Store.exportCode();
ok(/^PW1\.[A-Za-z0-9+/=]+\.[a-z0-9]+$/.test(code), 'code format');
const back = Store.readCode(code);
ok(back.data?.career?.coins === 777 && back.data?.profile?.name === 'Old Save', 'code round-trips the save');
ok(Store.readCode(code.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a'))).error !== undefined, 'tampered checksum rejected');
ok(Store.readCode(code.slice(0, 40) + code.slice(-8)).error !== undefined, 'truncated code rejected');
ok(Store.readCode('hello').error !== undefined, 'random text rejected');
ok(Store.readCode(`  ${code.slice(0, 30)}\n${code.slice(30)}  `).data !== undefined, 'whitespace / line breaks from Notes are ignored');
// unicode names survive
Store.profile.name = 'Zoë Müller ⚽'; const c2 = Store.exportCode();
ok(Store.readCode(c2).data?.profile?.name === 'Zoë Müller ⚽', 'non-ASCII names survive the code');
Store.replace(back.data);
ok(Store.profile.name === 'Old Save' && Store.career.coins === 777, 'replace() restores');

// ── shot map, history and records ──
Store.logShot({ x: -2.1, y: 0.4 }, 'goal', 101, true);
Store.logShot({ x: 1.0, y: 1.9 }, 'saved', 120, false);
Store.logShot(null, 'missed', 80, false);
ok(Store.data.shotMap.length === 2 && Store.data.shotMap[0].o === 's' && Store.data.shotMap[1].o === 'g', 'shot map newest first, no placement skipped');
ok(Store.records.fastest === 101 && Store.records.perfectTimings === 1, 'fastest counts goals only; perfect timings counted');
for (let i = 0; i < 100; i++) Store.logShot({ x: 0, y: 1 }, 'goal', 90, false);
ok(Store.data.shotMap.length === 80, 'shot map capped at 80');
const m = { t: 1, mode: 'quick' as const, title: 'Quick Play', opp: 'Brazil', oppBadge: Store.profile.team.badge, us: 5, them: 2, won: true, diff: 'professional' as const, scored: 5, taken: 5, saves: 2, faced: 4, fastest: 110, kicks: 9 };
Store.logMatch(m); Store.logMatch({ ...m, us: 6, them: 7, won: false, saves: 4, kicks: 14 });
ok(Store.records.biggestWin === 3 && Store.records.mostSaves === 4 && Store.records.longest === 14, 'records from matches');
for (let i = 0; i < 40; i++) Store.logMatch(m);
ok(Store.data.history.length === 30, 'history capped at 30');

// ── match pace: which kicks get a walk-up ──
Store.settings.pace = 'cinematic'; ok(walkUp(false, false), 'cinematic: every kick');
Store.settings.pace = 'standard'; ok(walkUp(true, false) && walkUp(false, true) && !walkUp(false, false), 'standard: first kick per team and decisive kicks');
Store.settings.pace = 'quick'; ok(!walkUp(true, true), 'quick: none');

console.log(fail ? `\n${fail} FAILED` : '\nall QoL tests passed');
process.exit(fail ? 1 : 0);
