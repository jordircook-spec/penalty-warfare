// Stage B2: the hairstyles the game builds from the scalp, the hand gestures, and the kit's trims.
// (Drawing them on the real model is covered by tests/e2e/character.e2e.cjs.)
import * as THREE from 'three';
import { BRAIDS, DREADS, buildBun, buildLocks, frameFrom, headCoords, largestPiece, lockPath, pickRoots, rng, skullCoords, type HeadFrame } from '../src/player/hairStyles';
import { FINGER_CURL, HAND_SHAPES, gestureOf } from '../src/player/CharacterAsset';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };

// ── a stand-in head: an ellipsoid skull 16 cm wide and 20 cm deep, facing +z, haired above the ears and off the face ──
const A = new THREE.Vector3(0.08, 0.08, 0.1), C = new THREE.Vector3(0, 1.62, 0.02);
const onSkull = (q: THREE.Vector3) => C.clone().add(new THREE.Vector3(q.x * A.x, q.y * A.y, q.z * A.z));
const r = rng(1), scalp: THREE.Vector3[] = [], roots: HeadFrame['roots'] = [];
for (let i = 0; i < 6000; i++) {
  const q = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
  if (q.lengthSq() > 1 || q.lengthSq() < 0.01) continue;
  q.normalize();
  if (q.y < -0.3 || (q.z > 0.45 && q.y < 0.5)) continue;
  const p = onSkull(q);
  scalp.push(p);
  roots.push({ p, n: new THREE.Vector3(q.x / A.x, q.y / A.y, q.z / A.z).normalize() });
}
const base = frameFrom(scalp, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.1, 1));
const fr: HeadFrame = { ...base, roots };
ok(base.F.distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-6 && Math.abs(base.U.y - 1) < 1e-6, 'the frame: forward is level, up is up');
ok(Math.abs(base.a.x - 0.08) < 0.004 && Math.abs(base.a.z - 0.1) < 0.01, `the skull's size is read from the scalp (${base.a.toArray().map((x) => x.toFixed(3))})`);

// ── where a point sits on the head (the shaders' pwHead) ──
const front = headCoords(onSkull(new THREE.Vector3(0, 0.6, 0.8)), base, false);
const top = headCoords(onSkull(new THREE.Vector3(0, 1, 0)), base, false);
const back = headCoords(onSkull(new THREE.Vector3(0, 0.2, -0.98).normalize()), base, false);
const nape = headCoords(onSkull(new THREE.Vector3(0, -0.4, -0.9).normalize()), base, false);
ok(front[1] > top[1] && top[1] > back[1] && back[1] > nape[1], `along the head runs one way from the forehead to the nape, with no wrap in the hair (${[front, top, back, nape].map((h) => h[1].toFixed(2))})`);
ok(Math.abs(top[0]) < 0.02 && headCoords(onSkull(new THREE.Vector3(0.7, 0.7, 0).normalize()), base, false)[0] > 0.3, 'rows: zero on the middle line, growing to the side');
ok(top[2] > front[2] && front[2] > back[2], 'elevation: highest at the crown');
ok(headCoords(onSkull(new THREE.Vector3(0, 0.3, 0.95).normalize()), base, true)[3] > 2 && front[3] < 1.01, 'brows are marked apart from the scalp');
// the side rows measured from ear level: no ring of rows closes above the ear
const sideRow = (y: number) => headCoords(onSkull(new THREE.Vector3(0.95, y, 0).normalize()), base, false)[0];
ok(sideRow(0.3) < sideRow(0) && sideRow(0) < Math.PI / 2 - 0.05, 'above the ear the rows still run front to back (no pole in the hair)');

// ── the largest piece of a mesh (scalp apart from the brows) ──
const two = new THREE.BufferGeometry();
two.setAttribute('position', new THREE.Float32BufferAttribute(new Array(7 * 3).fill(0), 3));
two.setIndex([0, 1, 2, 1, 2, 3, 2, 3, 4, 5, 6, 5]);
ok(Array.from(largestPiece(two)).join('') === '1111100', 'the brows (a separate piece) are told apart from the scalp');

// ── roots and locks ──
const dRoots = pickRoots(fr, DREADS.spacing, DREADS.seed);
let closest = Infinity;
for (let i = 0; i < dRoots.length; i++) for (let j = i + 1; j < dRoots.length; j++) closest = Math.min(closest, dRoots[i].p.distanceTo(dRoots[j].p));
ok(closest >= DREADS.spacing - 1e-9 && dRoots.length > 40, `dreadlock roots at least ${DREADS.spacing * 100} cm apart (${dRoots.length} locks)`);
const rr = rng(4);
let inside = 0, onFace = 0, tooLow = 0, points = 0;
for (const root of dRoots) for (const p of lockPath(fr, root, DREADS, rr).slice(1)) {
  points++;
  const q = skullCoords(p, base);
  if (q.length() < 1 - 1e-6) inside++;
  if (q.z > 0.3 + 1e-6 && q.y < 0.5) onFace++;
  if (q.y < -(DREADS.low + 0.6)) tooLow++;
}
ok(inside === 0, `no lock goes into the skull (${inside} of ${points} points)`);
ok(onFace === 0, `no lock hangs over the face (${onFace})`);
ok(tooLow === 0, 'no lock hangs past the neck');
const [dNear, dFar] = buildLocks(fr, DREADS), [bNear, bFar] = buildLocks(fr, BRAIDS);
const tris = (g: THREE.BufferGeometry) => g.index!.count / 3;
ok(tris(dNear) <= 18000 && tris(bNear) <= 18000, `near locks within the longest modelled haircut's budget (dreads ${tris(dNear)}, braids ${tris(bNear)} triangles)`);
ok(tris(dFar) <= tris(dNear) / 4 && tris(bFar) <= tris(bNear) / 4, `far locks: a quarter or less (dreads ${tris(dFar)}, braids ${tris(bFar)})`);
ok([dNear, dFar, bNear, bFar].every((g) => Array.from(g.attributes.position.array as Float32Array).every(Number.isFinite)), 'every lock vertex is a real number');
const again = buildLocks(fr, DREADS)[0];
ok(JSON.stringify(Array.from(again.attributes.position.array as Float32Array).slice(0, 300)) === JSON.stringify(Array.from(dNear.attributes.position.array as Float32Array).slice(0, 300)), 'the same scalp always grows the same locks');

// ── the bun: high on the back of the head, outside the skull ──
const bun = buildBun(fr, false);
bun.computeBoundingBox();
const bc = bun.boundingBox!.getCenter(new THREE.Vector3()), bq = skullCoords(bc, base);
ok(bq.length() > 1.15 && bq.z < -0.3 && bq.y > 0.5, `the knot sits up and back, clear of the skull (${bq.toArray().map((x) => x.toFixed(2))})`);
ok(tris(buildBun(fr, true)) < tris(bun) / 2, 'the far knot is lighter');

// ── hand gestures ──
const fingers = Object.keys(FINGER_CURL);
ok(Object.values(HAND_SHAPES).every((s) => fingers.every((f) => s.curl[f]?.length === 3)), 'every hand shape curls all five fingers');
ok(gestureOf('fistPump').join() === 'fist,fist' && gestureOf('pointSky').join() === 'point,point' && gestureOf('shush')[1] === 'point', 'fist pump: fists; pointing to the sky and shushing: a pointed finger');
ok(gestureOf('gkReady').join() === 'open,open' && gestureOf('gkHoldStand').join() === 'cup,cup' && gestureOf('gkPointLeft')[0] === 'point', 'keepers: open hands ready, cupped round the ball, a finger to point');
ok(gestureOf('run').join() === 'relaxed,relaxed' && gestureOf('kick_power').join() === 'relaxed,relaxed', 'running and kicking keep the relaxed hand');
ok(HAND_SHAPES.fist.curl.Index[0] > 1.2 && HAND_SHAPES.point.curl.Index[0] < 0.1 && HAND_SHAPES.point.curl.Middle[0] > 1.2, 'a fist closes, a point keeps the index straight');

if (fail) { console.log(`\n${fail} failed`); process.exit(1); }
console.log('\nall hairstyle and gesture checks passed');
