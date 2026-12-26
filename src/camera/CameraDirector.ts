import * as THREE from 'three';
import { clamp, damp, easeInOut, lerp } from '../utils/math';

export interface ShotFrame { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll?: number; }
export type ShotFn = (t: number, dt: number) => ShotFrame;

/**
 * Broadcast-style camera director. A "shot" is a function of time returning position/look/fov.
 * Transitions blend from the previous camera state into the new shot with an eased dolly
 * (or a hard cut), and a handheld/impact shake can be layered on top.
 */
export class CameraDirector {
  private shot: ShotFn | null = null;
  private t = 0;
  private from: ShotFrame | null = null;
  private blendDur = 0;
  private cur: ShotFrame = { pos: new THREE.Vector3(0, 2, 20), look: new THREE.Vector3(0, 1, 0), fov: 40 };
  private shake = 0;
  private shakeT = 0;
  handheld = 0;
  shakeEnabled = true;
  name = '';

  constructor(private cam: THREE.PerspectiveCamera) {}

  /** Switch to a shot. blend = 0 → hard cut. */
  go(name: string, shot: ShotFn, blend = 0.8) {
    this.from = blend > 0 ? { pos: this.cur.pos.clone(), look: this.cur.look.clone(), fov: this.cur.fov, roll: this.cur.roll } : null;
    this.blendDur = blend;
    this.shot = shot;
    this.name = name;
    this.t = 0;
  }
  impact(amount: number) { if (this.shakeEnabled) this.shake = Math.max(this.shake, amount); }

  update(dt: number) {
    if (!this.shot) return;
    this.t += dt;
    const f = this.shot(this.t, dt);
    let pos = f.pos, look = f.look, fov = f.fov, roll = f.roll ?? 0;
    if (this.from && this.t < this.blendDur) {
      const k = easeInOut(clamp(this.t / this.blendDur, 0, 1));
      pos = this.from.pos.clone().lerp(f.pos, k);
      look = this.from.look.clone().lerp(f.look, k);
      fov = lerp(this.from.fov, f.fov, k);
      roll = lerp(this.from.roll ?? 0, roll, k);
    }
    this.cur.pos.copy(pos); this.cur.look.copy(look); this.cur.fov = fov; this.cur.roll = roll;
    // shake + handheld drift
    this.shakeT += dt;
    this.shake = damp(this.shake, 0, 4, dt);
    const s = this.shake + this.handheld * 0.02;
    const off = new THREE.Vector3(Math.sin(this.shakeT * 31) * s * 0.06 + Math.sin(this.shakeT * 1.3) * this.handheld * 0.03, Math.cos(this.shakeT * 27) * s * 0.05 + Math.sin(this.shakeT * 0.9) * this.handheld * 0.02, 0);
    this.cam.position.copy(pos).add(off);
    this.cam.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.cam.lookAt(look);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }

  get frame() { return this.cur; }
}

// ───────────────────────── shot library ─────────────────────────
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const Shots = {
  fixed: (pos: THREE.Vector3, look: THREE.Vector3, fov = 40): ShotFn => () => ({ pos, look, fov }),
  /** Slow dolly between two positions. */
  dolly: (a: THREE.Vector3, b: THREE.Vector3, look: THREE.Vector3 | (() => THREE.Vector3), dur: number, fov = 40, fov2 = fov): ShotFn => (t) => {
    const k = easeInOut(clamp(t / dur, 0, 1));
    return { pos: a.clone().lerp(b, k), look: typeof look === 'function' ? look() : look, fov: lerp(fov, fov2, k) };
  },
  orbit: (center: THREE.Vector3, radius: number, height: number, speed: number, phase: number, fov = 35, lookOff = V(0, 0, 0)): ShotFn => (t) => {
    const a = phase + t * speed;
    return { pos: V(center.x + Math.sin(a) * radius, height, center.z + Math.cos(a) * radius), look: center.clone().add(lookOff), fov };
  },
  /** Follow a target with smoothing. */
  follow: (target: () => THREE.Vector3, offset: THREE.Vector3 | (() => THREE.Vector3), lookOff: THREE.Vector3, fov = 38, lag = 4): ShotFn => {
    let p: THREE.Vector3 | null = null, l: THREE.Vector3 | null = null;
    return (t, dt) => {
      const tg = target();
      const wantP = tg.clone().add(typeof offset === 'function' ? offset() : offset), wantL = tg.clone().add(lookOff);
      if (!p || !l) { p = wantP; l = wantL; }
      p.lerp(wantP, 1 - Math.exp(-lag * dt)); l.lerp(wantL, 1 - Math.exp(-lag * 1.6 * dt));
      return { pos: p.clone(), look: l.clone(), fov };
    };
  },
};
