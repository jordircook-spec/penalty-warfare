// Mixamo retargeting (src/player/retarget.ts): two skeletons with the same bone names but different bone axes,
// rest poses (T-pose and A-pose) and proportions. After retargeting, every bone points the same way on both.
import * as THREE from 'three';
import { retargetClip, normalise } from '../src/player/retarget';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };

const PARENT: Record<string, string | null> = {
  Hips: null, Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck',
  LeftShoulder: 'Spine2', LeftArm: 'LeftShoulder', LeftForeArm: 'LeftArm', LeftHand: 'LeftForeArm', LeftHandMiddle1: 'LeftHand',
  RightShoulder: 'Spine2', RightArm: 'RightShoulder', RightForeArm: 'RightArm', RightHand: 'RightForeArm', RightHandMiddle1: 'RightHand',
  LeftUpLeg: 'Hips', LeftLeg: 'LeftUpLeg', LeftFoot: 'LeftLeg', LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips', RightLeg: 'RightUpLeg', RightFoot: 'RightLeg', RightToeBase: 'RightFoot',
};
const NAMES = Object.keys(PARENT);
type P3 = [number, number, number];

/** a skeleton whose joints stand at the given world positions, each bone with its own random axes */
function skeleton(prefix: string, pos: Record<string, P3>, seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const world: Record<string, THREE.Quaternion> = {};
  const bones: Record<string, THREE.Bone> = {};
  const root = new THREE.Group();
  for (const n of NAMES) {
    const b = new THREE.Bone();
    b.name = prefix + n;
    world[n] = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28));
    const p = PARENT[n];
    const wp = new THREE.Vector3(...pos[n]);
    if (!p) { b.position.copy(wp); b.quaternion.copy(world[n]); root.add(b); }
    else {
      const inv = world[p].clone().invert();
      b.position.copy(wp.sub(new THREE.Vector3(...pos[p])).applyQuaternion(inv));
      b.quaternion.copy(inv.multiply(world[n]));
      bones[p].add(b);
    }
    bones[n] = b;
  }
  root.updateMatrixWorld(true);
  return { root, bones };
}

// the source stands in a T-pose; the target is shorter, narrower and in an A-pose, with bent elbows
const T: Record<string, P3> = {
  Hips: [0, 1.0, 0], Spine: [0, 1.1, 0], Spine1: [0, 1.22, 0], Spine2: [0, 1.35, 0], Neck: [0, 1.5, 0], Head: [0, 1.6, 0],
  LeftShoulder: [0.05, 1.45, 0], LeftArm: [0.18, 1.45, 0], LeftForeArm: [0.46, 1.45, 0], LeftHand: [0.72, 1.45, 0], LeftHandMiddle1: [0.82, 1.45, 0],
  RightShoulder: [-0.05, 1.45, 0], RightArm: [-0.18, 1.45, 0], RightForeArm: [-0.46, 1.45, 0], RightHand: [-0.72, 1.45, 0], RightHandMiddle1: [-0.82, 1.45, 0],
  LeftUpLeg: [0.09, 0.95, 0], LeftLeg: [0.09, 0.52, 0], LeftFoot: [0.09, 0.08, 0], LeftToeBase: [0.09, 0.02, 0.13],
  RightUpLeg: [-0.09, 0.95, 0], RightLeg: [-0.09, 0.52, 0], RightFoot: [-0.09, 0.08, 0], RightToeBase: [-0.09, 0.02, 0.13],
};
const A: Record<string, P3> = {
  Hips: [0, 0.92, 0.01], Spine: [0, 1.01, 0.0], Spine1: [0, 1.12, -0.01], Spine2: [0, 1.24, -0.02], Neck: [0, 1.38, 0.0], Head: [0, 1.47, 0.01],
  LeftShoulder: [0.04, 1.33, 0], LeftArm: [0.16, 1.31, -0.01], LeftForeArm: [0.33, 1.12, -0.03], LeftHand: [0.47, 0.93, 0.06], LeftHandMiddle1: [0.52, 0.86, 0.08],
  RightShoulder: [-0.04, 1.33, 0], RightArm: [-0.16, 1.31, -0.01], RightForeArm: [-0.33, 1.12, -0.03], RightHand: [-0.47, 0.93, 0.06], RightHandMiddle1: [-0.52, 0.86, 0.08],
  LeftUpLeg: [0.1, 0.88, 0], LeftLeg: [0.12, 0.48, 0.02], LeftFoot: [0.13, 0.07, -0.01], LeftToeBase: [0.14, 0.01, 0.11],
  RightUpLeg: [-0.1, 0.88, 0], RightLeg: [-0.12, 0.48, 0.02], RightFoot: [-0.13, 0.07, -0.01], RightToeBase: [-0.14, 0.01, 0.11],
};
const src = skeleton('mixamorig', T, 7), tgt = skeleton('mixamorig1', A, 99);
ok(normalise('mixamorig:LeftArm') === 'LeftArm' && normalise('mixamorig1LeftArm') === 'LeftArm' && normalise('mixamorigHips') === 'Hips', 'Mixamo name variants match');

// a clip on the source: every bone turns through up to ~70 degrees, and the hips travel forward and dip
const times = [0, 0.5, 1];
let s = 3;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2.4;
const tracks: THREE.KeyframeTrack[] = NAMES.map((n) => {
  const rest = src.bones[n].quaternion;
  const vals = times.flatMap(() => rest.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(), rnd(), rnd()))).toArray());
  return new THREE.QuaternionKeyframeTrack(`${src.bones[n].name}.quaternion`, times, vals);
});
const h0 = src.bones.Hips.position;
tracks.push(new THREE.VectorKeyframeTrack(`${src.bones.Hips.name}.position`, times, [h0.x, h0.y, h0.z, h0.x, h0.y - 0.1, h0.z + 0.4, h0.x, h0.y, h0.z + 0.8]));
const clip = new THREE.AnimationClip('test', 1, tracks);

const before = [...Object.values(src.bones), ...Object.values(tgt.bones)].map((b) => [b, b.quaternion.clone(), b.position.clone()] as const);
const out = retargetClip(clip, src.root, tgt.root, 30);
ok(out.tracks.length === NAMES.length + 1 && out.duration === 1, `a track for every bone and the hips (${out.tracks.length})`);
ok(out.tracks.every((t) => t.name.startsWith('mixamorig1')), "the tracks name the target's bones");
ok(before.every(([b, q, p]) => b.quaternion.angleTo(q) < 1e-6 && b.position.distanceTo(p) < 1e-9), 'both skeletons are left in their rest pose');

const ms = new THREE.AnimationMixer(src.root), mt = new THREE.AnimationMixer(tgt.root);
/** both skeletons at time t of their clip (played once, so t = 1 is the last frame) */
const at = (t: number) => {
  for (const [m, c] of [[ms, clip], [mt, out]] as const) {
    const a = m.clipAction(c);
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play();
    m.setTime(t);
  }
  src.root.updateMatrixWorld(true); tgt.root.updateMatrixWorld(true);
};
const AIM: Record<string, string> = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', LeftHand: 'LeftHandMiddle1', RightHand: 'RightHandMiddle1' };
for (const n of NAMES) { const kids = NAMES.filter((k) => PARENT[k] === n); if (!AIM[n] && kids.length === 1) AIM[n] = kids[0]; }
const dir = (b: Record<string, THREE.Bone>, n: string) => b[AIM[n]].getWorldPosition(new THREE.Vector3()).sub(b[n].getWorldPosition(new THREE.Vector3())).normalize();
let worst = 0, moved = 0;
for (const t of [0.25, 0.5, 0.8, 1]) {
  at(t);
  for (const n of Object.keys(AIM)) {
    worst = Math.max(worst, THREE.MathUtils.radToDeg(dir(src.bones, n).angleTo(dir(tgt.bones, n))));
    moved = Math.max(moved, THREE.MathUtils.radToDeg(dir(tgt.bones, n).angleTo(new THREE.Vector3(...A[AIM[n]]).sub(new THREE.Vector3(...A[n])).normalize())));
  }
}
ok(moved > 30, `the clip really moves the target (up to ${moved.toFixed(0)} degrees from its rest pose)`);
ok(worst < 1.5, `every bone points where the source's does, despite different axes, rest poses and sizes (worst ${worst.toFixed(2)} degrees)`);
at(1);
const travel = tgt.bones.Hips.getWorldPosition(new THREE.Vector3()).z - A.Hips[2];
ok(Math.abs(travel - 0.8 * (A.Hips[1] / T.Hips[1])) < 0.01, `the hips travel, scaled to the target's size (${travel.toFixed(3)} m)`);

console.log(fail ? `\n${fail} retarget checks FAILED` : '\nall retarget checks passed');
process.exit(fail ? 1 : 0);
