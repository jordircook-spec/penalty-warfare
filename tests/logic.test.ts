import * as THREE from 'three';
import { computeShot, simulateToPlane, STYLES } from '../src/shooting/ShotModel';
import { ShootoutState, simulateShootout } from '../src/game/Shootout';
import type { ShotStyle } from '../src/data/types';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.log('FAIL', m); } };
const origin = new THREE.Vector3(0, 0.11, 11);
// 1. solver hits targets deterministically for every style & power in range
for (const style of Object.keys(STYLES) as ShotStyle[]) {
  for (const power of [0.3, 0.6, 0.9]) {
    for (const [x, y] of [[-3, 0.4], [2.8, 2.0], [0, 1.2], [-1.5, 1.8]]) {
      for (const curve of style === 'panenka' ? [0] : [-0.8, 0, 0.8]) {
        const r = computeShot(origin, { target: new THREE.Vector2(x, y), power, style, curve, skill: 0.8, pressure: 0 }, true);
        const hit = simulateToPlane(origin, r.vel, r.spin);
        const err = hit ? Math.hypot(hit.x - x, hit.y - y) : 99;
        ok(err < 0.08, `${style} p=${power} (${x},${y}) c=${curve}: err=${err.toFixed(3)} speed=${r.vel.length().toFixed(1)} t=${hit?.t.toFixed(2)}`);
      }
    }
  }
}
// 2. error model: overpowered shots scatter more than sweet-spot shots
const scatter = (power: number) => { let s = 0; for (let i = 0; i < 400; i++) { const r = computeShot(origin, { target: new THREE.Vector2(2, 1), power, style: 'normal', curve: 0, skill: 0.8, pressure: 0 }); s += r.error; } return s / 400; };
const sweet = scatter(0.68), over = scatter(1.0);
console.log(`avg error sweet=${sweet.toFixed(2)}m  overpowered=${over.toFixed(2)}m`);
ok(over > sweet * 1.8, 'overpowered should scatter more');
// 3. shootout rules
const s = new ShootoutState(0);
[true, false, true, true, true, false, true, false].forEach((g) => s.record(s.nextTeam(), g));
// A: T T T T ; B: F T F F → A 4, B 1 after 4 each → B cannot catch up (1 + 1 < 4)
ok(s.winner() === 0, 'early finish when mathematically decided: ' + s.winner());
const s2 = new ShootoutState(1);
for (let i = 0; i < 10; i++) s2.record(s2.nextTeam(), true);
ok(s2.winner() === null && s2.suddenDeath, 'tied after 5 → sudden death');
s2.record(s2.nextTeam(), true); ok(s2.winner() === null, 'SD: first scores, not over');
s2.record(s2.nextTeam(), false); ok(s2.winner() === 1, 'SD: second misses → first(team1) wins');
const s3 = new ShootoutState(0);
[true, true, true, true, true, true, true, true, true].forEach((g) => s3.record(s3.nextTeam(), g));
ok(s3.stakes().decisive && s3.stakes().loseIfMiss && !s3.stakes().winIfScore, 'kick 10 at 5-4: decisive (lose if miss)');
const s4 = new ShootoutState(0);
[true, false].forEach((g) => s4.record(s4.nextTeam(), g));
ok(!s4.stakes().decisive, 'early kick not decisive');
let n = 0; for (let i = 0; i < 2000; i++) { const r = simulateShootout(80, 80, 80, 80); if (r.winner() === null) n++; }
ok(n === 0, 'sims always finish');
console.log(fails ? `${fails} FAILURES` : 'ALL LOGIC TESTS PASSED');
process.exit(fails ? 1 : 0);
