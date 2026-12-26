import * as THREE from 'three';
import { Humanoid } from './Humanoid';
import { Animator } from '../animation/Animator';
import * as C from '../animation/clips';
import { PENALTY_SPOT } from '../physics/constants';
import type { ShotStyle } from '../data/types';
import { clamp, damp, easeInOut, lerp, smoothstep } from '../utils/math';

/** b expressed within ±π of a, so blends take the short way round. */
const near = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

export type TakerState = 'offscreen' | 'walkIn' | 'placing' | 'backing' | 'waiting' | 'running' | 'kicking' | 'after' | 'celebrate' | 'dejected' | 'walkAway' | 'idle';
export type Runup = 'standard' | 'stutter' | 'long' | 'hop';

/**
 * Penalty taker: walks up, places the ball, backs off to the run-up mark, then runs and strikes.
 * The kick clip's 'contact' event fires at the exact frame the boot reaches the ball, which is when
 * the ball is launched — animation and physics stay synchronised.
 */
export class Taker {
  model = new Humanoid(false);
  anim: Animator;
  state: TakerState = 'idle';
  pos = new THREE.Vector3();
  yaw = Math.PI; // facing -Z (toward goal)
  /** pre-kick glance: -1 looks at the left of the goal (world -x), 1 the right, 0 straight */
  look = 0;
  private lookCur = 0;
  runup: Runup = 'standard';
  style: ShotStyle = 'normal';
  onContact?: () => void;
  onPlant?: () => void;
  onFoot?: () => void;
  ballPos = new THREE.Vector3(0, 0.11, PENALTY_SPOT);
  /** Unit direction from the ball toward the goal (penalties: straight down -Z). */
  goalDir = new THREE.Vector3(0, 0, -1);
  get goalYaw() { return Math.atan2(this.goalDir.x, this.goalDir.z); }
  /** Taker's left-hand side when facing the goal (run-ups start from here for a right-footer). */
  private get sideDir() { return new THREE.Vector3(this.goalDir.z, 0, -this.goalDir.x); }
  private t = 0;
  private path: { start: THREE.Vector3; contact: THREE.Vector3; T: number; tKick: number } | null = null;
  private walkFrom = new THREE.Vector3();
  private walkTo = new THREE.Vector3();
  private walkDur = 1;
  private celebrationDir = new THREE.Vector3();
  private celebrationClip = 'fist';
  /** 0..1 progress of the run-up, used by keeper AI tells */
  approach = 0;

  constructor() {
    this.anim = new Animator(this.model);
    this.anim.play(C.idle, { fade: 0 });
    this.anim.onEvent = (name) => {
      if (name === 'contact') this.onContact?.();
      if (name === 'plant') this.onPlant?.();
      if (name === 'step') this.onFoot?.();
    };
  }

  get runStart() {
    const D = this.runup === 'long' ? 6.8 : 4.6, ang = this.runup === 'long' ? 0.42 : 0.5;
    return this.ballPos.clone().setY(0).addScaledVector(this.sideDir, Math.sin(ang) * D).addScaledVector(this.goalDir, -Math.cos(ang) * D);
  }
  get contactRoot() { return this.ballPos.clone().setY(0).addScaledVector(this.sideDir, 0.12).addScaledVector(this.goalDir, -0.34); }

  /** Start walking in from a point toward the ball. */
  walkIn(from: THREE.Vector3) {
    this.state = 'walkIn';
    this.walkFrom.copy(from); this.walkTo.copy(this.ballPos).setY(0).add(new THREE.Vector3(0.1, 0, 0.55));
    this.walkDur = this.walkFrom.distanceTo(this.walkTo) / 1.4;
    this.t = 0;
    this.pos.copy(from);
    this.anim.play(C.walk, { fade: 0.2 });
  }

  /** Teleport straight to the run-up mark and wait (used for fast flow / training). */
  setAtMark() {
    this.pos.copy(this.runStart);
    this.yaw = Math.atan2(this.contactRoot.x - this.pos.x, this.contactRoot.z - this.pos.z);
    this.state = 'waiting';
    this.anim.play(C.settle, { fade: 0.2 });
    this.sync();
  }

  startRun(style: ShotStyle) {
    if (this.state !== 'waiting') return;
    this.look = 0; this.lookCur = 0; this.anim.overrides = {};
    this.style = style;
    const start = this.pos.clone(), contact = this.contactRoot;
    const dist = start.distanceTo(contact);
    const speed = this.runup === 'long' ? 4.6 : style === 'panenka' ? 3.4 : style === 'power' ? 4.4 : 3.9;
    let T = dist / speed + 0.25;
    if (this.runup === 'stutter') T += 0.55;
    if (this.runup === 'hop') T += 0.2;
    const kp = C.KICK_PARAMS[style];
    this.path = { start, contact, T, tKick: T - kp.tContact };
    this.t = 0;
    this.state = 'running';
    this.anim.play(C.run, { fade: 0.25, speed: 0.85 });
  }

  /** Expected seconds until ball contact (for HUD timing and AI). */
  get timeToContact() { return this.path && this.state === 'running' ? this.path.T - this.t : this.state === 'kicking' ? Math.max(0, C.KICK_PARAMS[this.style].tContact - this.anim.time) : -1; }

  celebrate(kind: string) {
    this.state = 'celebrate';
    this.celebrationClip = kind;
    this.t = 0;
    // run toward the corner flag / crowd
    this.celebrationDir.set(this.pos.x < 0 ? -1 : 1, 0, 0.35).normalize();
    const clip = C.CELEBRATIONS[kind] ?? C.fistPump;
    this.anim.play(kind === 'slide' || kind === 'arms' ? C.run : clip, { fade: 0.3 });
  }
  dejected(miss: boolean) {
    this.state = 'dejected';
    this.t = 0;
    this.anim.play(miss ? C.handsOnHead : C.crouchDespair, { fade: 0.4 });
  }
  walkAway() {
    this.state = 'walkAway'; this.t = 0;
    this.anim.play(C.sadWalk, { fade: 0.4 });
  }
  idle() { this.state = 'idle'; this.anim.play(C.handsOnHips, { fade: 0.3 }); }

  update(dt: number) {
    this.t += dt;
    switch (this.state) {
      case 'walkIn': {
        const k = Math.min(1, this.t / this.walkDur);
        this.pos.lerpVectors(this.walkFrom, this.walkTo, k);
        this.yaw = Math.atan2(this.walkTo.x - this.walkFrom.x, this.walkTo.z - this.walkFrom.z);
        if (k >= 1) { this.state = 'placing'; this.t = 0; this.anim.play(C.crouchDespair, { fade: 0.35 }); }
        break;
      }
      case 'placing': {
        this.yaw = damp(this.yaw, near(this.yaw, this.goalYaw), 6, dt);
        if (this.t > 1.1) {
          this.state = 'backing'; this.t = 0;
          this.walkFrom.copy(this.pos); this.walkTo.copy(this.runStart);
          this.walkDur = this.walkFrom.distanceTo(this.walkTo) / 1.1;
          this.anim.play(C.backpedal, { fade: 0.3 });
        }
        break;
      }
      case 'backing': {
        const k = Math.min(1, this.t / this.walkDur);
        this.pos.lerpVectors(this.walkFrom, this.walkTo, easeInOut(k));
        const face = Math.atan2(this.contactRoot.x - this.pos.x, this.contactRoot.z - this.pos.z);
        this.yaw = damp(this.yaw, near(this.yaw, face), 5, dt);
        if (k >= 1) { this.state = 'waiting'; this.anim.play(C.settle, { fade: 0.4 }); }
        break;
      }
      case 'waiting': {
        const face = Math.atan2(this.contactRoot.x - this.pos.x, this.contactRoot.z - this.pos.z);
        this.yaw = damp(this.yaw, near(this.yaw, face), 4, dt);
        this.lookCur = damp(this.lookCur, this.look, 6, dt);
        this.anim.overrides = Math.abs(this.lookCur) > 0.01 ? { neck: [0, -this.lookCur * 0.3, 0], head: [-0.05 * Math.abs(this.lookCur), -this.lookCur * 0.55, 0] } : {};
        break;
      }
      case 'running':
      case 'kicking': {
        const P = this.path!;
        const k = clamp(this.t / P.T, 0, 1.2);
        let s = k;
        if (this.runup === 'stutter') s = k < 0.45 ? k * 1.3 : k < 0.65 ? 0.585 + (k - 0.45) * 0.4 : 0.665 + (k - 0.65) * (0.335 / 0.35);
        if (k <= 1) {
          this.pos.lerpVectors(P.start, P.contact, smoothstep(0, 1, s) * 0.35 + s * 0.65);
          this.approach = s;
        } else {
          // follow-through momentum after contact
          const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          this.pos.copy(P.contact).addScaledVector(fwd, (1 - Math.exp(-(this.t - P.T) * 4)) * 0.5);
        }
        const dirAng = Math.atan2(P.contact.x - P.start.x, P.contact.z - P.start.z);
        this.yaw = lerp(dirAng, near(dirAng, this.goalYaw + (this.style === 'placed' ? 0.25 : 0.12)), smoothstep(0.55, 1, k));
        if (this.state === 'running') {
          if (this.runup === 'stutter' && k > 0.45 && k < 0.65) this.anim.setSpeed(0.35);
          else this.anim.setSpeed(0.9);
          if (this.t >= P.tKick) { this.state = 'kicking'; this.anim.play(C.kickClip(this.style), { fade: 0.1 }); }
        }
        if (this.state === 'kicking' && this.t > P.T + 0.95) { this.state = 'after'; this.anim.play(C.idle, { fade: 0.5 }); }
        if (this.runup === 'hop' && this.state === 'running') this.anim.overrides = { pos: [0, Math.max(0, Math.sin(((this.t - (P.tKick - 0.45)) / 0.3) * Math.PI)) * (this.t > P.tKick - 0.45 && this.t < P.tKick - 0.15 ? 0.12 : 0), 0] };
        else this.anim.overrides = {};
        break;
      }
      case 'celebrate': {
        if (this.celebrationClip === 'slide' || this.celebrationClip === 'arms') {
          const runT = this.celebrationClip === 'slide' ? 1.0 : 3.5;
          if (this.t < runT) {
            this.pos.addScaledVector(this.celebrationDir, dt * 5.5);
            this.yaw = damp(this.yaw, Math.atan2(this.celebrationDir.x, this.celebrationDir.z), 5, dt);
            if (this.celebrationClip === 'arms') this.anim.play(C.aeroplane, { fade: 0.3 });
          } else if (this.celebrationClip === 'slide') {
            if (this.anim.currentName !== 'kneeSlide') { this.anim.play(C.kneeSlide, { fade: 0.15 }); this.model.grassStain('knees'); }
            const slideT = this.t - runT;
            this.pos.addScaledVector(this.celebrationDir, dt * Math.max(0, 5.5 - slideT * 5));
          } else this.anim.play(C.fistPump, { fade: 0.4 });
        } else {
          if (this.t < 1.2) this.pos.addScaledVector(this.celebrationDir, dt * 2.5 * (1 - this.t / 1.2));
        }
        break;
      }
      case 'walkAway': {
        const dir = new THREE.Vector3(0.3, 0, 1).normalize();
        this.yaw = damp(this.yaw, Math.atan2(dir.x, dir.z), 3, dt);
        this.pos.addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), dt * 1.1);
        break;
      }
    }
    this.sync();
    this.anim.update(dt);
  }

  sync() {
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    this.model.root.updateMatrixWorld(true);
  }
}
