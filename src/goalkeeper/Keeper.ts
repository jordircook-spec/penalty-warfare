import * as THREE from 'three';
import { Humanoid, type Joint } from '../player/Humanoid';
import { Animator } from '../animation/Animator';
import * as C from '../animation/clips';
import type { Capsule } from '../physics/Colliders';
import { GOAL } from '../physics/constants';
import type { KeeperPersonality } from '../data/types';
import { clamp, damp, easeOut, lerp, rand } from '../utils/math';

export type KeeperState = 'idle' | 'ready' | 'loading' | 'diving' | 'falling' | 'down' | 'holding' | 'celebrate' | 'dejected' | 'block' | 'jump';
export interface DiveCommand { x: number; y: number; }

/**
 * Goalkeeper body controller. Dives are modelled as a spring from the feet: the body pivots about the
 * feet (roll), the feet push laterally and upward, and the arms extend along the body axis. Hand and
 * limb colliders are read straight from the animated skeleton, so what you see is what touches the ball.
 */
export class Keeper {
  model = new Humanoid(true);
  anim: Animator;
  state: KeeperState = 'idle';
  homeX = 0;
  /** pre-kick mind games: point at a side of the goal (-1 = taker's left / world -x) */
  gesture: { kind: 'point'; side: -1 | 1 } | null = null;
  x = 0;
  z = GOAL.lineZ + 0.3;
  personality: KeeperPersonality = 'technical';
  /** difficulty-scaled abilities */
  reach = 1; diveSpeed = 1; catchSkill = 0.5;
  /** 0..1 from the POSITIONING attribute: well-positioned keepers wander less before the kick */
  positioning = 0.5;
  diveStartTime = -1;     // world time the dive launched (for early-dive tells)
  /** which way the last dive went: -1 / 1, or 0 for a jump, block or no dive */
  diveSide = 0;
  /** You in goal: where you want to stand along the line (null = the AI positions him) */
  manualX: number | null = null;
  private t = 0;
  private dive = { side: 1, phi: 0, shift: 0, jump: 0, t: 0, ext: 0.34, low: false, startX: 0 };
  private wander = { target: 0, timer: 0 };
  private prevPos = new Map<string, THREE.Vector3>();
  colliders: Capsule[] = [];
  heldBall = false;
  onSound?: (name: 'step' | 'land' | 'grunt') => void;
  private landed = false;

  constructor() {
    this.anim = new Animator(this.model);
    this.anim.play(C.gkReady, { fade: 0 });
    this.anim.onEvent = (n) => { if (n === 'step') this.onSound?.('step'); };
  }

  get bodyLength() { return 2.28 * this.model.scale * this.reach; }

  reset(x = 0) {
    this.gettingUp = false; this.gesture = null; this.manualX = null; this.diveSide = 0;
    this.state = 'ready'; this.homeX = x; this.x = x; this.t = 0; this.heldBall = false; this.diveStartTime = -1; this.landed = false;
    this.model.body.rotation.set(0, 0, 0); this.model.body.position.set(0, 0, 0);
    this.model.root.position.set(x, 0, this.z);
    this.model.root.rotation.set(0, 0, 0);
    this.anim.play(C.gkReady, { fade: 0.2 });
    this.wander = { target: x, timer: 0 };
  }

  /** Pre-kick behaviour by personality. intensity rises as the taker approaches. */
  updatePreKick(dt: number, approach: number) {
    if (this.state !== 'ready') return;
    if (this.manualX !== null) {
      // you in goal: side-steps toward where you want to be, at a keeper's shuffle speed
      const step = 2.2 * dt, nx = this.x + clamp(this.manualX - this.x, -step, step);
      const moving = Math.abs(nx - this.x) > 0.25 * dt;
      this.x = nx;
      this.model.root.position.x = this.x;
      this.anim.play(moving ? C.gkShuffle : approach > 0.85 ? C.gkSet : C.gkReady, { fade: 0.15 });
      return;
    }
    // mind games: stand still and point at the taker's favourite side until the run-up starts
    if (this.gesture && approach < 0.05) {
      this.wander.target = this.x; this.wander.timer = 0.4;
      this.anim.play(this.gesture.side < 0 ? C.gkPointRight : C.gkPointLeft, { fade: 0.3 });
      return;
    }
    this.wander.timer -= dt;
    const p = this.personality;
    if (this.wander.timer <= 0) {
      this.wander.timer = rand(0.6, 1.6);
      const range = (p === 'aggressive' ? 0.9 : p === 'unpredictable' ? 0.6 : p === 'reflex' ? 0.3 : 0.15) * (1.4 - 0.8 * this.positioning);
      this.wander.target = this.homeX + rand(-range, range) * (1 - approach);
    }
    if (approach > 0.6) this.wander.target = lerp(this.wander.target, this.homeX, dt * 3);
    const nx = damp(this.x, this.wander.target, 2.5, dt);
    const moving = Math.abs(nx - this.x) / dt > 0.25;
    this.x = nx;
    this.model.root.position.x = this.x;
    if (p === 'aggressive' && approach < 0.25 && !moving) this.anim.play(C.gkIntimidate, { fade: 0.25 });
    else if (approach > 0.85) this.anim.play(C.gkSet, { fade: 0.15 });
    else this.anim.play(moving ? C.gkShuffle : C.gkReady, { fade: 0.2 });
  }

  /** Commit to a dive toward a goal-plane target (x,y). spring > 1: a dive timed with the strike is more explosive. */
  diveTo(cmd: DiveCommand, worldTime: number, spring = 1) {
    if (this.state !== 'ready' && this.state !== 'idle') return;
    const dx = cmd.x - this.x, dy = cmd.y;
    this.diveStartTime = worldTime;
    this.diveSide = Math.abs(dx) < 0.55 ? 0 : Math.sign(dx);
    if (Math.abs(dx) < 0.55) {
      if (dy > 1.55) { this.state = 'jump'; this.anim.play(C.gkJump, { fade: 0.06 }); this.dive = { ...this.dive, side: Math.sign(dx) || 1, phi: clamp(dx * 0.4, -0.3, 0.3), shift: dx * 0.7, jump: 0.45, t: 0, ext: 0.3, low: false, startX: this.x }; }
      else { this.state = 'block'; this.anim.play(C.gkBlock, { fade: 0.06 }); this.dive = { ...this.dive, side: 1, phi: 0, shift: dx * 0.8, jump: 0, t: 0, ext: 0.2, low: true, startX: this.x }; }
      this.onSound?.('grunt');
      return;
    }
    const s = Math.sign(dx), adx = Math.abs(dx);
    const L = this.bodyLength;
    const speed = this.diveSpeed * spring;
    const maxShift = 1.35 * speed, maxJump = 0.5 * speed;
    const jump = clamp((dy - 1.0) * 0.45, 0, maxJump);
    let phi = Math.acos(clamp((dy - jump) / L, -0.05, 0.98));
    let shift = adx - L * Math.sin(phi);
    if (shift < 0.2) { phi = Math.asin(clamp((adx - 0.2) / L, 0.2, 1)); shift = 0.2; }
    shift = Math.min(shift, maxShift);
    this.dive = { side: s, phi, shift, jump, t: 0, ext: 0.33 / speed, low: dy < 0.7, startX: this.x };
    this.state = 'loading';
    this.anim.play(dy < 0.7 ? C.gkDiveLow : C.gkDive, { fade: 0.05 });
    this.onSound?.('grunt');
  }

  update(dt: number, ballPos: THREE.Vector3 | null) {
    this.t += dt;
    const d = this.dive, body = this.model.body;
    if (this.state === 'loading' || this.state === 'diving' || this.state === 'falling') {
      d.t += dt;
      const load = 0.07;
      if (d.t > load && this.state === 'loading') this.state = 'diving';
      const te = Math.max(0, d.t - load);
      const f = easeOut(Math.min(1, te / d.ext));
      // lateral push of the feet and body roll about the feet
      this.x = d.startX + d.side * d.shift * f;
      let roll = d.phi * f;
      // ballistic jump arc
      let y = d.jump * Math.sin(Math.min(1, te / (d.ext * 1.6)) * Math.PI);
      if (te > d.ext + 0.12) {
        // fall to the ground
        if (this.state === 'diving') { this.state = 'falling'; }
        const ft = te - d.ext - 0.12;
        const k = Math.min(1, ft / 0.35);
        roll = lerp(d.phi, Math.PI / 2 - 0.08, k * k);
        y = lerp(y, 0.14, k);
        if (k >= 1 && !this.landed) {
          this.landed = true; this.state = this.heldBall ? 'holding' : 'down'; this.onSound?.('land'); this.anim.play(this.heldBall ? C.gkLyingHold : C.gkLand, { fade: 0.25 });
          // grass stains on the side he landed on (his own left is +x of his root)
          const left = new THREE.Vector3(1, 0, 0).applyQuaternion(this.model.root.quaternion);
          this.model.grassStain(left.x * d.side > 0 ? 'left' : 'right');
        }
      }
      body.rotation.z = -d.side * roll;
      body.position.y = y;
      this.model.root.position.x = this.x;
    } else if (this.state === 'jump') {
      d.t += dt;
      const k = Math.min(1, d.t / 0.75);
      body.position.y = d.jump * Math.sin(k * Math.PI);
      body.rotation.z = -d.phi * Math.sin(k * Math.PI);
      this.x = d.startX + d.shift * easeOut(Math.min(1, d.t / 0.3));
      this.model.root.position.x = this.x;
      if (k >= 1) { this.state = this.heldBall ? 'holding' : 'ready'; if (this.heldBall) this.anim.play(C.gkHoldStand, { fade: 0.3 }); }
    } else if (this.state === 'block') {
      d.t += dt;
      this.x = d.startX + d.shift * easeOut(Math.min(1, d.t / 0.22));
      this.model.root.position.x = this.x;
    }
    if (this.gettingUp) {
      body.rotation.z = damp(body.rotation.z, 0, 5, dt);
      body.position.y = damp(body.position.y, 0, 5, dt);
    }
    // keep eyes on the ball
    if (ballPos && (this.state === 'ready' || this.state === 'holding')) {
      const yaw = Math.atan2(ballPos.x - this.x, ballPos.z - this.z) * 0.4;
      this.anim.overrides = { head: [0, clamp(yaw, -0.6, 0.6), 0] };
    } else this.anim.overrides = {};
    this.anim.update(dt);
    this.model.root.updateMatrixWorld(true);
    this.buildColliders(dt);
  }

  private buildColliders(dt: number) {
    const m = this.model, cs: Capsule[] = [];
    const vel = (key: string, p: THREE.Vector3) => {
      const prev = this.prevPos.get(key);
      const v = prev ? p.clone().sub(prev).divideScalar(Math.max(dt, 1e-4)) : new THREE.Vector3();
      this.prevPos.set(key, p.clone());
      return v.clampLength(0, 12);
    };
    const seg = (key: string, a: THREE.Vector3, b: THREE.Vector3, r: number, part: Capsule['part']) => cs.push({ a, b, r: r * m.scale, vel: vel(key, a.clone().add(b).multiplyScalar(0.5)), part });
    const w = (j: Joint, off?: THREE.Vector3) => m.world(j, new THREE.Vector3(), off);
    seg('torso', w('hips'), w('neck'), 0.16, 'body');
    seg('head', w('head', new THREE.Vector3(0, 0.1, 0)), w('head', new THREE.Vector3(0, 0.14, 0)), 0.11, 'head');
    for (const s of ['L', 'R'] as const) {
      seg('ua' + s, w(`shoulder${s}`), w(`elbow${s}`), 0.06, 'arm');
      seg('fa' + s, w(`elbow${s}`), w(`wrist${s}`), 0.055, 'arm');
      seg('h' + s, w(`wrist${s}`, new THREE.Vector3(0, -0.03, 0)), w(`wrist${s}`, new THREE.Vector3(0, -0.15, 0)), 0.075, 'hand');
      seg('th' + s, w(`thigh${s}`), w(`knee${s}`), 0.085, 'leg');
      seg('sh' + s, w(`knee${s}`), w(`ankle${s}`), 0.065, 'leg');
      seg('ft' + s, w(`ankle${s}`), w(`ankle${s}`, new THREE.Vector3(0, -0.04, 0.16)), 0.06, 'foot');
    }
    this.colliders = cs;
  }

  /** Decide what happens when the ball meets the keeper. */
  contact(part: Capsule['part'], speed: number): 'catch' | 'parry' | 'block' {
    if (part === 'hand') {
      const stretched = this.state === 'diving' || this.state === 'falling';
      const limit = 13 + this.catchSkill * 9 - (stretched ? 5 : 0);
      const hl = this.model.hand('L'), hr = this.model.hand('R');
      const twoHands = hl.distanceTo(hr) < 0.42;
      const p = twoHands && speed < limit ? this.catchSkill * (1 - speed / (limit + 6)) * 1.6 : 0;
      return Math.random() < p ? 'catch' : 'parry';
    }
    if (part === 'body' && speed < 14 + this.catchSkill * 6 && Math.random() < this.catchSkill * 0.9) return 'catch';
    return 'block';
  }

  holdPoint() {
    const hl = this.model.hand('L'), hr = this.model.hand('R');
    return hl.add(hr).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, 0.08));
  }

  catchBall() {
    this.heldBall = true;
    if (this.state === 'ready' || this.state === 'block') { this.anim.play(C.gkHoldStand, { fade: 0.12 }); this.state = 'holding'; }
  }

  celebrate() { this.state = 'celebrate'; this.standUp(); this.anim.play(C.gkCelebrate, { fade: 0.4 }); }
  dejected() { this.state = 'dejected'; this.standUp(); this.anim.play(C.gkFrustrated, { fade: 0.5 }); }
  private gettingUp = false;
  private standUp() { this.gettingUp = true; this.heldBall = false; }
}
