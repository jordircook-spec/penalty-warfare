import * as THREE from 'three';

/**
 * Mixamo animations on the detailed footballer.
 *
 * The footballer's skeleton has Mixamo's bone names and hierarchy, but its bones keep MakeHuman's axes and it
 * stands in an A-pose; Mixamo's skeleton stands in a T-pose with axes of its own. A Mixamo clip stores each
 * bone's local rotation, so played on the footballer as it is, it twists him out of shape. retargetClip() plays
 * the clip on the skeleton it was made for and copies every bone's movement across in world space.
 *
 * source: what the clip animates (a Mixamo FBX loaded with FBXLoader, or its glTF), standing in its rest pose.
 * target: the footballer's glTF scene (or a clone of it), standing in its rest pose.
 * Returns a clip for the target: a rotation track for each bone both skeletons have, and the hips' movement
 * (scaled to the target's size). tools/character/mixamo-preview.html shows it working on any Mixamo download.
 */
export function retargetClip(clip: THREE.AnimationClip, source: THREE.Object3D, target: THREE.Object3D, fps = 30): THREE.AnimationClip {
  const src = bonesByName(source), tgt = bonesByName(target);
  const pairs = [...tgt].filter(([n]) => src.has(n)).map(([n, b]) => ({ name: n, t: b, s: src.get(n)! }));
  if (!pairs.length) throw new Error('the two skeletons have no bone names in common');
  const restS = snapshot(source), restT = snapshot(target);
  restS(); restT();
  // 1. turn the target into the source's rest pose (each bone aimed like the source's), parents first
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion();
  for (const p of pairs) {
    const child = aimChild(p.t, src);
    if (!child) continue;
    const sc = src.get(normalise(child.name))!;
    const want = sc.getWorldPosition(v1).sub(p.s.getWorldPosition(v2)).normalize().clone();
    const have = child.getWorldPosition(v1).sub(p.t.getWorldPosition(v2)).normalize();
    if (want.lengthSq() < 0.5 || have.lengthSq() < 0.5) continue;
    const world = p.t.getWorldQuaternion(new THREE.Quaternion()).premultiply(q.setFromUnitVectors(have, want));
    p.t.quaternion.copy(p.t.parent!.getWorldQuaternion(qp).invert().multiply(world));
    p.t.updateMatrixWorld(true);
  }
  // 2. per bone: target world rotation = source world rotation x offset (both standing in the same pose)
  const off = new Map(pairs.map((p) => [p.name, p.s.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(p.t.getWorldQuaternion(new THREE.Quaternion()))]));
  restT();
  // the hips: their movement, scaled from the source's leg length to the target's
  const hips = pairs.find((p) => p.name === 'Hips') ?? pairs[0];
  const srcHip0 = hips.s.getWorldPosition(new THREE.Vector3()), tgtHip0 = hips.t.getWorldPosition(new THREE.Vector3());
  const height = (b: THREE.Object3D, root: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()).y - root.getWorldPosition(new THREE.Vector3()).y;
  const hs = height(hips.s, source), ht = height(hips.t, target);
  const ratio = hs > 1e-4 && ht > 1e-4 ? ht / hs : 1;
  // 3. play the clip on the source and record the target, frame by frame
  const mixer = new THREE.AnimationMixer(source), action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);                // so the last frame is the clip's end, not its start again
  action.clampWhenFinished = true;
  action.play();
  const n = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times: number[] = [], rot = new Map(pairs.map((p) => [p.name, [] as number[]])), pos: number[] = [];
  const w = new THREE.Quaternion(), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * clip.duration;
    times.push(t);
    mixer.setTime(t);
    source.updateMatrixWorld(true);
    for (const p of pairs) {                     // parents first: each bone's parent is already in place
      p.s.getWorldQuaternion(w).multiply(off.get(p.name)!);
      p.t.quaternion.copy(p.t.parent!.getWorldQuaternion(qp).invert().multiply(w));
      p.t.updateMatrixWorld(true);
      rot.get(p.name)!.push(...p.t.quaternion.toArray());
    }
    d.copy(hips.s.getWorldPosition(v1)).sub(srcHip0).multiplyScalar(ratio).add(tgtHip0);
    pos.push(...hips.t.parent!.worldToLocal(d).toArray());
  }
  action.stop();
  mixer.uncacheRoot(source);
  restS(); restT();
  const tracks: THREE.KeyframeTrack[] = pairs.map((p) => new THREE.QuaternionKeyframeTrack(`${p.t.name}.quaternion`, times, rot.get(p.name)!));
  tracks.push(new THREE.VectorKeyframeTrack(`${hips.t.name}.position`, times, pos));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** 'mixamorig:LeftArm', 'mixamorigLeftArm', 'mixamorig1:LeftArm' -> 'LeftArm' */
export function normalise(name: string) { return name.replace(/^mixamorig\d*:?/, ''); }

/** a skeleton's bones by normalised name, parents before children */
function bonesByName(root: THREE.Object3D) {
  const m = new Map<string, THREE.Bone>();
  root.traverse((o) => { if ((o as THREE.Bone).isBone && !m.has(normalise(o.name))) m.set(normalise(o.name), o as THREE.Bone); });
  return m;
}

/** the child a bone points at: the spine's next bone, the hand's middle finger, else its only matched child */
function aimChild(b: THREE.Object3D, src: Map<string, THREE.Bone>) {
  const kids = b.children.filter((c) => (c as THREE.Bone).isBone && src.has(normalise(c.name)));
  const pick = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map((n) => kids.find((c) => normalise(c.name) === n)).find(Boolean)
    ?? kids.find((c) => /HandMiddle1$/.test(c.name));
  return pick ?? (kids.length === 1 ? kids[0] : null);
}

/** a function that puts every bone under root back where it is now */
function snapshot(root: THREE.Object3D) {
  const saved: [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3][] = [];
  root.traverse((o) => { if ((o as THREE.Bone).isBone) saved.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  return () => { for (const [o, p, q, s] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); } root.updateMatrixWorld(true); };
}
