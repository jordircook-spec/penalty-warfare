import * as THREE from 'three';
import { ballAccel } from '../ball/Ball';
import { BALL, GOAL } from '../physics/constants';
import type { ShotStyle } from '../data/types';
import { clamp, gauss } from '../utils/math';

export interface ShotInput {
  /** Target where the ball should cross the goal plane (x, y). */
  target: THREE.Vector2;
  power: number;          // 0..1 charge
  style: ShotStyle;
  curve: number;          // -1..1 (positive = bends to taker's right / +x)
  skill: number;          // 0..1 taker ability
  pressure: number;       // 0..1 situational pressure
  composure?: number;     // 0..1 reduces pressure effect
  errorScale?: number;    // timing / AI execution multiplier
  /** Free kicks: strikes rise and dip over the wall. Softer strikes get more loft (and give the keeper more time). */
  loft?: boolean;
  /** your player's skills and traits (src/modes/skills.ts): pace, how far the green power zone reaches,
   *  how much an over-hit shot rises, and finesse curl. All default to 1 (or 0) for everyone else. */
  speedScale?: number; sweetTop?: number; overLift?: number; curlScale?: number;
}
export interface ShotResult { vel: THREE.Vector3; spin: THREE.Vector3; knuckle: number; aimed: THREE.Vector2; error: number; speed: number; quality: number; }

export interface StyleDef { label: string; key: string; desc: string; speed: [number, number]; sweet: [number, number]; baseError: number; }
export const STYLES: Record<ShotStyle, StyleDef> = {
  normal: { label: 'Driven', key: '1', desc: 'Balanced pace and accuracy', speed: [17, 28], sweet: [0.55, 0.8], baseError: 0.2 },
  power: { label: 'Power', key: '2', desc: 'Huge pace, wild if over-hit', speed: [22, 34], sweet: [0.72, 0.9], baseError: 0.34 },
  placed: { label: 'Finesse', key: '3', desc: 'Side-foot placement, curl with Q/E', speed: [15, 23], sweet: [0.4, 0.7], baseError: 0.13 },
  chip: { label: 'Chip', key: '4', desc: 'Lofted dipping shot', speed: [13, 18], sweet: [0.35, 0.65], baseError: 0.22 },
  panenka: { label: 'Panenka', key: '5', desc: 'Audacious scoop down the middle', speed: [11, 13.5], sweet: [0.25, 0.5], baseError: 0.18 },
};

/** Integrate a candidate shot until it reaches the goal plane. Returns crossing (x, y, t) or null. */
export function simulateToPlane(origin: THREE.Vector3, v0: THREE.Vector3, w: THREE.Vector3, planeZ = GOAL.goalPlaneZ) {
  const p = origin.clone(), v = v0.clone(), spin = w.clone(), a = new THREE.Vector3();
  const h = 1 / 240;
  let t = 0;
  while (t < 4) {
    ballAccel(v, spin, a);
    v.addScaledVector(a, h);
    const pz = p.z;
    p.addScaledVector(v, h);
    spin.multiplyScalar(Math.exp(-0.35 * h));
    if (p.y < BALL.r) { p.y = BALL.r; if (v.y < 0) v.y = -v.y * 0.58; v.x *= 0.86; v.z *= 0.86; }
    t += h;
    if (pz >= planeZ && p.z < planeZ) return { x: p.x, y: p.y, t };
    if (v.z > 0) break;
  }
  return null;
}

/** Points along a shot's flight (for the aiming guide), every `step` seconds until it reaches the goal plane. */
export function tracePath(origin: THREE.Vector3, v0: THREE.Vector3, w: THREE.Vector3, step = 1 / 30, planeZ = GOAL.goalPlaneZ) {
  const p = origin.clone(), v = v0.clone(), spin = w.clone(), a = new THREE.Vector3();
  const h = 1 / 240, pts: THREE.Vector3[] = [];
  let t = 0, next = step;
  while (t < 4) {
    ballAccel(v, spin, a);
    v.addScaledVector(a, h);
    const pz = p.z;
    p.addScaledVector(v, h);
    spin.multiplyScalar(Math.exp(-0.35 * h));
    if (p.y < BALL.r) { p.y = BALL.r; if (v.y < 0) v.y = -v.y * 0.58; v.x *= 0.86; v.z *= 0.86; }
    t += h;
    if (t >= next) { pts.push(p.clone()); next += step; }
    if (pz >= planeZ && p.z < planeZ) { pts.push(p.clone()); break; }
    if (v.z > 0) break;
  }
  return pts;
}

/** Find launch velocity of a given speed that crosses the goal plane at target. */
export function solveLaunch(origin: THREE.Vector3, target: THREE.Vector2, speed: number, spin: THREE.Vector3, highArc: boolean) {
  const dz = origin.z - GOAL.goalPlaneZ;
  let yaw = Math.atan2(target.x - origin.x, dz);
  let pitch = highArc ? 0.75 : Math.atan2(target.y - origin.y, dz) + 0.04;
  const dir = (yw: number, pt: number) => new THREE.Vector3(Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt)).multiplyScalar(speed);
  for (let i = 0; i < 14; i++) {
    const hit = simulateToPlane(origin, dir(yaw, pitch), spin);
    if (!hit) { pitch += highArc ? -0.05 : 0.05; continue; }
    const ex = target.x - hit.x, ey = target.y - hit.y;
    if (Math.abs(ex) < 0.01 && Math.abs(ey) < 0.01) break;
    yaw += (ex / dz) * 0.95;
    // on the high branch, raising the pitch lowers the crossing point
    pitch += (highArc ? -1 : 1) * (ey / dz) * (highArc ? 0.6 : 0.9);
    pitch = clamp(pitch, -0.2, 1.35);
  }
  return dir(yaw, pitch);
}

/** Lofted shots: solve for a launch velocity that crosses the goal plane at target after flight time T. */
export function solveTimed(origin: THREE.Vector3, target: THREE.Vector2, T: number, spin: THREE.Vector3) {
  const dz = origin.z - GOAL.goalPlaneZ;
  const v = new THREE.Vector3((target.x - origin.x) / T, (target.y - origin.y + 0.5 * 9.81 * T * T) / T, -dz / T);
  for (let i = 0; i < 16; i++) {
    const hit = simulateToPlane(origin, v, spin);
    if (!hit) { v.z *= 1.1; v.y *= 0.97; continue; }
    const ex = target.x - hit.x, ey = target.y - hit.y;
    if (Math.abs(ex) < 0.005 && Math.abs(ey) < 0.005 && Math.abs(hit.t - T) < 0.02) break;
    v.x += ex / hit.t;
    v.y += ey / hit.t;
    v.z *= hit.t / T; // keep flight time
  }
  return v;
}

/** Accuracy model: distance from the style's sweet zone, skill and pressure create aim scatter. */
export function shotError(input: ShotInput) {
  const st = STYLES[input.style];
  const lo = st.sweet[0], hi = st.sweet[1] + (input.sweetTop ?? 0);
  const off = input.power < lo ? (lo - input.power) * 0.6 : input.power > hi ? (input.power - hi) * 3.2 : 0;
  const pressure = input.pressure * (1 - (input.composure ?? 0.5) * 0.7);
  const sigma = (st.baseError * (1.25 - input.skill * 0.55) + off * 1.6 + pressure * 0.22) * (input.errorScale ?? 1);
  // Over-hitting tends to balloon the shot.
  const lift = input.power > hi ? (input.power - hi) * (input.style === 'power' ? 6.5 : 4.5) * (input.overLift ?? 1) : 0;
  return { sigma, lift, quality: clamp(1 - off * 2.2 - pressure * 0.3, 0, 1) };
}

export function computeShot(origin: THREE.Vector3, input: ShotInput, deterministic = false): ShotResult {
  const st = STYLES[input.style];
  const p = clamp(input.power, 0, 1);
  const speed = (st.speed[0] + (st.speed[1] - st.speed[0]) * Math.min(p, 1)) * (input.speedScale ?? 1);
  const { sigma, lift, quality } = shotError(input);
  const aimed = input.target.clone();
  if (!deterministic) {
    aimed.x += gauss() * sigma;
    aimed.y += gauss() * sigma * 0.7 + lift * (0.5 + Math.random() * 0.6);
  }
  aimed.y = Math.max(BALL.r, aimed.y);
  // spin by style
  const spin = new THREE.Vector3();
  let knuckle = 0;
  switch (input.style) {
    case 'normal': spin.set(-14, -input.curve * 30, 0); break;
    case 'power': spin.set(-4, -input.curve * 12, 0); knuckle = p > 0.7 ? 0.3 + Math.random() * 0.6 : 0; break;
    case 'placed': spin.set(-8, -input.curve * 62 * (input.curlScale ?? 1), 0); break;
    case 'chip': spin.set(26, -input.curve * 10, 0); break;
    case 'panenka': spin.set(16, 0, 0); break;
  }
  let vel: THREE.Vector3;
  if (input.style === 'chip') vel = solveTimed(origin, aimed, 1.28 - p * 0.38, spin);
  else if (input.style === 'panenka') vel = solveTimed(origin, aimed, 1.38 - p * 0.3, spin);
  else if (input.loft) {
    const dist = Math.hypot(aimed.x - origin.x, origin.z - GOAL.goalPlaneZ);
    vel = solveTimed(origin, aimed, (dist / speed) * (1.1 + (1 - p) * 0.22), spin);
  } else vel = solveLaunch(origin, aimed, speed, spin, false);
  return { vel, spin, knuckle, aimed, error: aimed.distanceTo(input.target), speed: vel.length(), quality };
}
