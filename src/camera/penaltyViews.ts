/**
 * The cameras you can pick for a penalty: four while you take the kick and three while you are in goal.
 * Every view looks down the same axis as the classic one (shooting: towards the goal; keeping: out at the spot), so
 * aiming by finger or mouse (a ray onto the goal plane), the arrow keys and the keeper's swipe directions all keep
 * their meaning, whichever view is on.
 */
import * as THREE from 'three';
import { PENALTY_SPOT } from '../physics/constants';
import type { ShotFn } from './CameraDirector';
import type { Settings } from '../core/Store';

export type ShootCam = Settings['camShoot'];
export type KeepCam = Settings['camKeep'];

export const SHOOT_CAMS: [ShootCam, string, string][] = [
  ['broadcast', 'Broadcast', 'The TV angle from far behind the spot'],
  ['player', 'Player', 'Over your shoulder at the run-up'],
  ['low', 'Low', 'Down by the ball, the goal towering over it'],
  ['high', 'High', 'From the stand, the whole box below you'],
];
export const KEEP_CAMS: [KeepCam, string, string][] = [
  ['behind', 'Behind', 'Over your head on the goal line'],
  ['eye', 'Eye level', 'What a keeper sees: just the taker and the ball'],
  ['net', 'Behind the net', 'From the photographers’ spot, through the netting'],
];
export const camLabel = (list: [string, string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? list[0][1];
export function nextCam<T extends string>(list: [T, string, string][], v: T): T {
  const i = list.findIndex(([k]) => k === v);
  return list[(i + 1) % list.length][0];
}

const D2R = Math.PI / 180;
/** vertical field of view that keeps a horizontal angle in shot on any screen shape (and never narrower than vMin) */
const fit = (hfovDeg: number, vMin: number) => {
  const aspect = innerWidth / Math.max(1, innerHeight);
  return Math.max(vMin, (2 * Math.atan(Math.tan((hfovDeg * D2R) / 2) / aspect)) / D2R);
};

/**
 * The shooter's view while aiming and running up. `tension` (0..1) slowly creeps the lens in while you stand over
 * the ball. `taker` is where your player waits at the end of his run-up (for the over-the-shoulder view).
 */
export function shooterView(view: ShootCam, tension: number, taker: THREE.Vector3, spot: THREE.Vector3): ShotFn {
  const creep = (t: number) => 1 - 0.07 * tension * Math.min(1, Math.max(0, t - 0.8) / 6);
  if (view === 'player') {
    // behind your player and over his shoulder, the goal ahead
    const goal = new THREE.Vector3(0, 1.0, 0);
    const toGoal = goal.clone().sub(taker).setY(0).normalize();
    const side = new THREE.Vector3(-toGoal.z, 0, toGoal.x);
    const inner = -(Math.sign(taker.x - spot.x) || 1); // the shoulder on the ball's side, so he never hides the ball
    const pos = taker.clone().addScaledVector(toGoal, -2.5).addScaledVector(side, 0.48 * inner * Math.sign(side.x || 1)).setY(1.88);
    const look = new THREE.Vector3(spot.x * 0.4, 0.95, 0);
    return (t) => ({ pos, look, fov: fit(31, 40) * creep(t) });
  }
  if (view === 'low') {
    // just behind the ball, a few centimetres above the grass
    const pos = new THREE.Vector3(spot.x * 0.85 + 0.32, 0.34, spot.z + 2.5);
    const look = new THREE.Vector3(0, 1.25, 0);
    return (t) => ({ pos, look, fov: fit(38, 34) * creep(t) });
  }
  if (view === 'high') {
    // up in the stand behind the spot
    const pos = new THREE.Vector3(0.4, 14, PENALTY_SPOT + 13), look = new THREE.Vector3(0, 0, 1.6);
    return (t) => ({ pos, look, fov: fit(24, 20) * creep(t) });
  }
  // broadcast: long lens from far behind the spot, goal filling the width of the screen
  const pos = new THREE.Vector3(0.2, 4.0, PENALTY_SPOT + 20), look = new THREE.Vector3(0, 0.5, 1.5);
  return (t) => ({ pos, look, fov: fit(17.3, 9.8) * creep(t) });
}

/** Your view in goal. `keeper` gives the keeper's current position (the eye-level view moves along the line with you). */
export function keeperView(view: KeepCam, keeper: () => THREE.Vector3, diving: () => boolean): ShotFn {
  if (view === 'eye') {
    let x = keeper().x;
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    return (_t, dt) => {
      // follows you along the line, and holds still once you dive (so the save is not a blur)
      if (!diving()) x += (keeper().x - x) * (1 - Math.exp(-8 * dt));
      pos.set(x * 0.92, 1.6, keeper().z + 0.55);
      look.set(x * 0.3, 0.35, PENALTY_SPOT);
      return { pos, look, fov: fit(30, 50) };
    };
  }
  if (view === 'net') {
    const pos = new THREE.Vector3(0.15, 2.55, -3.35), look = new THREE.Vector3(0, 0.75, PENALTY_SPOT);
    return () => ({ pos, look, fov: fit(46, 44) });
  }
  const pos = new THREE.Vector3(0, 2.0, -1.2), look = new THREE.Vector3(0, 0.8, PENALTY_SPOT);
  return () => ({ pos, look, fov: 60 });
}
