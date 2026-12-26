import * as THREE from 'three';
import { JOINTS, type Humanoid } from '../player/Humanoid';
import type { World } from './World';

interface ActorFrame { root: Float32Array; body: Float32Array; joints: Float32Array; }
interface Frame { t: number; ball: Float32Array; taker: ActorFrame; keeper: ActorFrame; net: Float32Array[] | null; }

function captureActor(h: Humanoid): ActorFrame {
  const r = h.root, b = h.body;
  const joints = new Float32Array(JOINTS.length * 4 + 3);
  JOINTS.forEach((j, i) => { const q = h.j[j].quaternion; joints.set([q.x, q.y, q.z, q.w], i * 4); });
  const hp = h.j.hips.position; joints.set([hp.x, hp.y, hp.z], JOINTS.length * 4);
  return {
    root: new Float32Array([r.position.x, r.position.y, r.position.z, r.rotation.y]),
    body: new Float32Array([b.position.x, b.position.y, b.position.z, b.rotation.x, b.rotation.y, b.rotation.z]),
    joints,
  };
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function applyActor(h: Humanoid, a: ActorFrame, b: ActorFrame, f: number) {
  const L = (i: number, A: Float32Array, B: Float32Array) => A[i] + (B[i] - A[i]) * f;
  h.root.position.set(L(0, a.root, b.root), L(1, a.root, b.root), L(2, a.root, b.root));
  h.root.rotation.y = L(3, a.root, b.root);
  h.body.position.set(L(0, a.body, b.body), L(1, a.body, b.body), L(2, a.body, b.body));
  h.body.rotation.set(L(3, a.body, b.body), L(4, a.body, b.body), L(5, a.body, b.body));
  JOINTS.forEach((j, i) => {
    qa.fromArray(a.joints, i * 4); qb.fromArray(b.joints, i * 4);
    h.j[j].quaternion.copy(qa).slerp(qb, f);
  });
  const o = JOINTS.length * 4;
  h.j.hips.position.set(L(o, a.joints, b.joints), L(o + 1, a.joints, b.joints), L(o + 2, a.joints, b.joints));
  h.root.updateMatrixWorld(true);
}

/** Records every frame of a penalty and plays it back in slow motion from new camera angles. */
export class Replay {
  frames: Frame[] = [];
  private t = 0;
  recording = false;
  playing = false;
  playT = 0;
  playEnd = 0;
  speed = 0.35;

  constructor(private world: World) {}

  start() { this.frames = []; this.t = 0; this.recording = true; }
  stop() { this.recording = false; }

  record(dt: number) {
    if (!this.recording) return;
    this.t += dt;
    const w = this.world, b = w.ball;
    const q = b.mesh.quaternion;
    this.frames.push({
      t: this.t,
      ball: new Float32Array([b.pos.x, b.pos.y, b.pos.z, q.x, q.y, q.z, q.w]),
      taker: captureActor(w.taker.model),
      keeper: captureActor(w.keeper.model),
      net: w.stadium ? w.stadium.net.snapshot() : null,
    });
    if (this.frames.length > 900) this.frames.shift();
  }

  get duration() { return this.frames.length ? this.frames[this.frames.length - 1].t : 0; }

  /** Begin playback over [from, to] in recording time. */
  play(from: number, to: number, speed = 0.35) {
    if (this.frames.length < 2) return false;
    this.playing = true; this.playT = Math.max(from, this.frames[0].t); this.playEnd = Math.min(to, this.duration); this.speed = speed;
    return true;
  }

  /** Returns false when finished. */
  update(dt: number, speedOverride?: number) {
    if (!this.playing) return false;
    this.playT += dt * (speedOverride ?? this.speed);
    if (this.playT >= this.playEnd) { this.playing = false; return false; }
    this.apply(this.playT);
    return true;
  }

  apply(t: number) {
    const F = this.frames;
    let i = 0;
    while (i < F.length - 2 && F[i + 1].t < t) i++;
    const a = F[i], b = F[i + 1];
    const f = Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-5, b.t - a.t)));
    const w = this.world;
    const bp = w.ball.pos;
    bp.set(a.ball[0] + (b.ball[0] - a.ball[0]) * f, a.ball[1] + (b.ball[1] - a.ball[1]) * f, a.ball[2] + (b.ball[2] - a.ball[2]) * f);
    w.ball.mesh.quaternion.fromArray(a.ball, 3).slerp(qb.fromArray(b.ball, 3), f);
    w.ball.sync();
    applyActor(w.taker.model, a.taker, b.taker, f);
    applyActor(w.keeper.model, a.keeper, b.keeper, f);
    if (a.net && w.stadium) w.stadium.net.restore(f < 0.5 ? a.net : b.net!);
  }

  get ballAt() { return this.world.ball.pos; }
}
