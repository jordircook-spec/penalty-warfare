import { addPose, clip, mergePose, mirrorPose, type Clip, type Pose } from './Animator';
import type { ShotStyle } from '../data/types';

/*
 Conventions (character faces +Z, +X is the character's left):
  thigh/shoulder x < 0 → limb swings forward;  knee x > 0 → flex;  elbow x < 0 → flex
  shoulderL z > 0 / shoulderR z < 0 → arm raised sideways;  spine x > 0 → lean forward
  head x < 0 → look up;  hips y → pelvis yaw
*/

const ARMS_REST: Pose = { shoulderL: [0.05, 0, 0.12], shoulderR: [0.05, 0, -0.12], elbowL: [-0.25, 0, 0], elbowR: [-0.25, 0, 0] };
export const STAND: Pose = { ...ARMS_REST, spine: [0.03, 0, 0], chest: [0.02, 0, 0], thighL: [0, 0, 0.05], thighR: [0, 0, -0.05], kneeL: [0.06, 0, 0], kneeR: [0.06, 0, 0], ankleL: [-0.04, 0, -0.05], ankleR: [-0.04, 0, 0.05] };

export const idle = clip('idle', 3.2, true, [
  { t: 0, p: { ...STAND, pos: [0, 0, 0] } },
  { t: 1.6, p: { ...STAND, chest: [-0.01, 0, 0], shoulderL: [0.05, 0, 0.14], shoulderR: [0.05, 0, -0.14], pos: [0, 0.006, 0], head: [0.04, 0.1, 0] } },
]);

export const handsOnHips = clip('handsOnHips', 3, true, [
  { t: 0, p: { ...STAND, shoulderL: [0.8, -0.4, 0.4], shoulderR: [0.8, 0.4, -0.4], elbowL: [-1.4, -0.8, 0], elbowR: [-1.4, 0.8, 0], wristL: [0, 0, -0.35], wristR: [0, 0, 0.35], head: [0.2, 0, 0], kneeL: [0.12, 0, 0], thighL: [-0.04, 0, 0.08] } },
  { t: 1.5, p: { ...STAND, shoulderL: [0.82, -0.4, 0.42], shoulderR: [0.82, 0.4, -0.42], elbowL: [-1.4, -0.8, 0], elbowR: [-1.4, 0.8, 0], wristL: [0, 0, -0.35], wristR: [0, 0, 0.35], head: [0.26, 0.12, 0], chest: [0.04, 0, 0], kneeL: [0.12, 0, 0], thighL: [-0.04, 0, 0.08] } },
]);

/** Standing over the ball: slight rocking, fiddling. Used before the run-up. */
export const settle = clip('settle', 2.4, true, [
  { t: 0, p: { ...STAND, spine: [0.12, 0, 0], head: [0.35, 0, 0], shoulderL: [0, 0, 0.15], shoulderR: [0, 0, -0.15], kneeL: [0.15, 0, 0], kneeR: [0.15, 0, 0], thighL: [-0.08, 0, 0.05], thighR: [-0.08, 0, -0.05], pos: [0, -0.02, 0] } },
  { t: 1.2, p: { ...STAND, spine: [0.08, 0, 0], head: [0.1, -0.1, 0], shoulderL: [0, 0, 0.12], shoulderR: [0, 0, -0.12], kneeL: [0.1, 0, 0], kneeR: [0.1, 0, 0], pos: [0, -0.01, 0] } },
]);

function cycle(name: string, dur: number, a: Pose, b: Pose): Clip {
  return clip(name, dur, true, [{ t: 0, p: a }, { t: dur * 0.25, p: b }, { t: dur * 0.5, p: mirrorPose(a) }, { t: dur * 0.75, p: mirrorPose(b) }], [{ t: 0, name: 'step' }, { t: dur * 0.5, name: 'step' }]);
}

export const walk = cycle('walk', 1.0,
  { thighR: [-0.38, 0, -0.03], kneeR: [0.06, 0, 0], ankleR: [-0.18, 0, 0], thighL: [0.3, 0, 0.03], kneeL: [0.3, 0, 0], ankleL: [0.3, 0, 0], shoulderL: [-0.28, 0, 0.1], shoulderR: [0.28, 0, -0.1], elbowL: [-0.4, 0, 0], elbowR: [-0.2, 0, 0], spine: [0.05, 0.06, 0], chest: [0, -0.1, 0], pos: [0, -0.02, 0] },
  { thighR: [0, 0, -0.03], kneeR: [0.1, 0, 0], thighL: [-0.12, 0, 0.03], kneeL: [0.85, 0, 0], ankleL: [0.1, 0, 0], shoulderL: [0, 0, 0.1], shoulderR: [0, 0, -0.1], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0], spine: [0.05, 0, 0], pos: [0, 0.012, 0] });

export const sadWalk = cycle('sadWalk', 1.15,
  addPose(walk.keys[0].p, { spine: [0.15, 0, 0], head: [0.45, 0, 0], shoulderL: [0.1, 0, -0.02], shoulderR: [-0.1, 0, 0.02] }),
  addPose(walk.keys[1].p, { spine: [0.15, 0, 0], head: [0.45, 0, 0] }));

export const run = cycle('run', 0.68,
  { thighR: [-0.62, 0, -0.02], kneeR: [0.28, 0, 0], ankleR: [-0.12, 0, 0], thighL: [0.48, 0, 0.02], kneeL: [0.55, 0, 0], ankleL: [0.45, 0, 0], shoulderL: [-0.65, 0, 0.12], shoulderR: [0.55, 0, -0.12], elbowL: [-1.35, 0, 0], elbowR: [-1.0, 0, 0], spine: [0.16, 0.1, 0], chest: [0, -0.14, 0], head: [-0.1, 0, 0], pos: [0, -0.04, 0] },
  { thighR: [0.12, 0, -0.02], kneeR: [0.4, 0, 0], ankleR: [0.25, 0, 0], thighL: [-0.7, 0, 0.02], kneeL: [1.7, 0, 0], ankleL: [0.3, 0, 0], shoulderL: [0, 0, 0.12], shoulderR: [0, 0, -0.12], elbowL: [-1.2, 0, 0], elbowR: [-1.2, 0, 0], spine: [0.16, 0, 0], head: [-0.1, 0, 0], pos: [0, 0.04, 0] });

export const aeroplane = cycle('aeroplane', 0.68,
  addPose(mergePose(run.keys[0].p, { shoulderL: [0, 0, 1.45], shoulderR: [0, 0, -1.45], elbowL: [-0.1, 0, 0], elbowR: [-0.1, 0, 0] }), { spine: [-0.1, 0, 0.18] }),
  mergePose(run.keys[1].p, { shoulderL: [0, 0, 1.5], shoulderR: [0, 0, -1.5], elbowL: [-0.1, 0, 0], elbowR: [-0.1, 0, 0] }));

/** Short backward walk used when moving from ball to the run-up start. */
export const backpedal = cycle('backpedal', 0.9,
  { thighR: [0.25, 0, -0.03], kneeR: [0.2, 0, 0], thighL: [-0.2, 0, 0.03], kneeL: [0.15, 0, 0], ...ARMS_REST, spine: [0.08, 0, 0], head: [0.2, 0, 0], pos: [0, -0.02, 0] },
  { thighR: [0, 0, -0.03], kneeR: [0.6, 0, 0], thighL: [0.05, 0, 0.03], kneeL: [0.1, 0, 0], ...ARMS_REST, spine: [0.08, 0, 0], head: [0.2, 0, 0], pos: [0, 0.01, 0] });

// ─────────────────────────────── kicks ────────────────────────────────
export interface KickParams { back: number; knee: number; contactSpine: number; follow: number; followKnee: number; footYaw: number; ankle: number; hipOpen: number; across: number; hop: number; tContact: number; total: number; }
export const KICK_PARAMS: Record<ShotStyle, KickParams> = {
  normal: { back: 0.75, knee: 1.75, contactSpine: 0.18, follow: -1.15, followKnee: 0.25, footYaw: 0.25, ankle: 0.45, hipOpen: 0.1, across: -0.15, hop: 0.03, tContact: 0.36, total: 1.3 },
  power: { back: 0.95, knee: 1.95, contactSpine: 0.3, follow: -1.55, followKnee: 0.15, footYaw: 0.0, ankle: 0.6, hipOpen: 0.15, across: -0.05, hop: 0.09, tContact: 0.36, total: 1.35 },
  placed: { back: 0.6, knee: 1.55, contactSpine: 0.12, follow: -0.85, followKnee: 0.35, footYaw: 0.75, ankle: 0.05, hipOpen: 0.4, across: -0.4, hop: 0.0, tContact: 0.37, total: 1.3 },
  chip: { back: 0.6, knee: 1.6, contactSpine: -0.12, follow: -1.05, followKnee: 0.08, footYaw: 0.1, ankle: -0.25, hipOpen: 0.05, across: 0, hop: 0.0, tContact: 0.37, total: 1.3 },
  panenka: { back: 0.48, knee: 1.35, contactSpine: -0.05, follow: -0.6, followKnee: 0.55, footYaw: 0.05, ankle: -0.45, hipOpen: 0.0, across: 0, hop: 0.0, tContact: 0.44, total: 1.4 },
};

const kickCache = new Map<string, Clip>();
/** Right-footed penalty kick. Event 'plant' when the standing foot lands, 'contact' at ball strike. */
export function kickClip(style: ShotStyle): Clip {
  const k = KICK_PARAMS[style];
  if (kickCache.has(style)) return kickCache.get(style)!;
  const tc = k.tContact, tp = tc * 0.45;
  const c = clip(`kick_${style}`, k.total, false, [
    { t: 0, p: { thighL: [-0.62, 0, 0.02], kneeL: [0.6, 0, 0], ankleL: [-0.1, 0, 0], thighR: [0.42, 0, -0.02], kneeR: [0.6, 0, 0], ankleR: [0.4, 0, 0], shoulderL: [0.3, 0, 0.3], shoulderR: [-0.4, 0, -0.15], elbowL: [-1.1, 0, 0], elbowR: [-1.2, 0, 0], spine: [0.16, 0, 0], head: [0.05, 0, 0], pos: [0, -0.03, 0] } },
    { t: tp, p: { thighL: [-0.3, 0, 0.06], kneeL: [0.32, 0, 0], ankleL: [-0.05, 0, -0.05], thighR: [k.back, k.footYaw * 0.4, -0.1], kneeR: [k.knee, 0, 0], ankleR: [0.55, 0, 0], shoulderL: [-0.25, 0, 1.15], shoulderR: [0.55, 0, -0.45], elbowL: [-0.35, 0, 0], elbowR: [-0.6, 0, 0], spine: [0.1, 0, -0.12], chest: [0, -0.15, 0], hips: [0, -0.15 - k.hipOpen * 0.5, 0], head: [0.35, 0.1, 0], pos: [0, -0.07, 0] } },
    { t: tc, p: { thighL: [-0.12, 0, 0.1], kneeL: [0.3, 0, 0], ankleL: [-0.15, 0, -0.08], thighR: [-0.32, k.footYaw, -0.05], kneeR: [0.28 + (k.ankle < 0 ? 0.15 : 0), 0, 0], ankleR: [k.ankle, 0, 0], shoulderL: [-0.2, 0, 1.25], shoulderR: [0.15, 0, -0.6], elbowL: [-0.3, 0, 0], elbowR: [-0.5, 0, 0], spine: [k.contactSpine, 0, -0.18], chest: [0, 0.05, 0], hips: [0, k.hipOpen * 0.4, 0], head: [0.45, 0, 0], pos: [0, -0.08, 0] } },
    { t: tc + 0.2, p: { thighL: [0.05, 0, 0.08], kneeL: [0.2, 0, 0], ankleL: [0.35, 0, 0], thighR: [k.follow, k.footYaw * 0.6, k.across], kneeR: [k.followKnee, 0, 0], ankleR: [k.ankle * 0.6, 0, 0], shoulderL: [-0.3, 0, 1.0], shoulderR: [-0.45, 0, -0.35], elbowL: [-0.4, 0, 0], elbowR: [-0.7, 0, 0], spine: [k.contactSpine * 0.6 - 0.05, 0, -0.1], hips: [0, k.hipOpen * 0.6 + 0.1, 0], head: [0.15, 0, 0], pos: [0, k.hop - 0.02, 0] } },
    { t: tc + 0.48, p: { thighL: [0.3, 0, 0.04], kneeL: [0.45, 0, 0], ankleL: [0.3, 0, 0], thighR: [-0.35, 0, -0.04], kneeR: [0.2, 0, 0], ankleR: [-0.1, 0, 0], shoulderL: [-0.1, 0, 0.5], shoulderR: [0.1, 0, -0.3], elbowL: [-0.5, 0, 0], elbowR: [-0.5, 0, 0], spine: [0.08, 0, 0], head: [-0.05, 0, 0], pos: [0, -0.03, 0] } },
    { t: k.total, p: { ...STAND, head: [-0.1, 0, 0] } },
  ], [{ t: tp, name: 'plant' }, { t: tc, name: 'contact' }]);
  kickCache.set(style, c);
  return c;
}

// ────────────────────────── celebrations / reactions ─────────────────
export const fistPump = clip('fistPump', 0.9, true, [
  { t: 0, p: { ...STAND, shoulderR: [-0.5, 0, -0.35], elbowR: [-2.1, 0, 0], shoulderL: [0.1, 0, 0.4], elbowL: [-0.8, 0, 0], spine: [-0.08, 0, 0], head: [-0.25, 0, 0], kneeL: [0.25, 0, 0], kneeR: [0.25, 0, 0], thighL: [-0.12, 0, 0.1], thighR: [-0.12, 0, -0.1], pos: [0, -0.04, 0] } },
  { t: 0.3, p: { ...STAND, shoulderR: [-2.7, 0, -0.25], elbowR: [-0.25, 0, 0], shoulderL: [0.2, 0, 0.5], elbowL: [-1.2, 0, 0], spine: [-0.2, 0, 0], head: [-0.45, 0, 0], pos: [0, 0.06, 0] } },
  { t: 0.6, p: { ...STAND, shoulderR: [-1.3, 0, -0.35], elbowR: [-1.8, 0, 0], shoulderL: [0.1, 0, 0.4], elbowL: [-0.8, 0, 0], spine: [-0.12, 0, 0], head: [-0.35, 0, 0], pos: [0, 0, 0] } },
]);

export const kneeSlide = clip('kneeSlide', 1.2, false, [
  { t: 0, p: run.keys[0].p },
  { t: 0.35, p: { thighL: [0.0, 0, 0.15], thighR: [0.0, 0, -0.15], kneeL: [1.9, 0, 0], kneeR: [1.9, 0, 0], ankleL: [0.8, 0, 0], ankleR: [0.8, 0, 0], spine: [-0.35, 0, 0], chest: [-0.15, 0, 0], shoulderL: [-0.4, 0, 1.3], shoulderR: [-0.4, 0, -1.3], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0], head: [-0.5, 0, 0], pos: [0, -0.5, 0] } },
  { t: 1.2, p: { thighL: [0.0, 0, 0.15], thighR: [0.0, 0, -0.15], kneeL: [1.95, 0, 0], kneeR: [1.95, 0, 0], ankleL: [0.8, 0, 0], ankleR: [0.8, 0, 0], spine: [-0.5, 0, 0], chest: [-0.2, 0, 0], shoulderL: [-0.9, 0, 1.6], shoulderR: [-0.9, 0, -1.6], elbowL: [-0.6, 0, 0], elbowR: [-0.6, 0, 0], head: [-0.7, 0, 0], pos: [0, -0.52, 0] } },
]);

export const shush = clip('shush', 2.0, true, [
  { t: 0, p: { ...STAND, shoulderR: [-0.9, 0.3, -0.15], elbowR: [-2.45, 0.2, 0], head: [-0.05, 0.15, 0], spine: [-0.05, 0.2, 0] } },
  { t: 1.0, p: { ...STAND, shoulderR: [-0.95, 0.3, -0.15], elbowR: [-2.5, 0.2, 0], head: [-0.1, -0.15, 0], spine: [-0.05, -0.15, 0] } },
]);

export const handsOnHead = clip('handsOnHead', 2.4, true, [
  { t: 0, p: { ...STAND, shoulderL: [-0.6, 0, 2.3], shoulderR: [-0.6, 0, -2.3], elbowL: [-2.2, 0, 0], elbowR: [-2.2, 0, 0], head: [0.35, 0, 0], spine: [-0.05, 0, 0] } },
  { t: 1.2, p: { ...STAND, shoulderL: [-0.7, 0, 2.2], shoulderR: [-0.7, 0, -2.2], elbowL: [-2.3, 0, 0], elbowR: [-2.3, 0, 0], head: [-0.3, 0.05, 0], spine: [-0.15, 0, 0] } },
]);

export const crouchDespair = clip('crouchDespair', 2.4, true, [
  { t: 0, p: { thighL: [-1.5, 0, 0.2], thighR: [-1.5, 0, -0.2], kneeL: [2.3, 0, 0], kneeR: [2.3, 0, 0], ankleL: [-0.6, 0, 0], ankleR: [-0.6, 0, 0], spine: [0.6, 0, 0], chest: [0.2, 0, 0], shoulderL: [-1.3, 0, 0.3], shoulderR: [-1.3, 0, -0.3], elbowL: [-2.2, 0, 0], elbowR: [-2.2, 0, 0], head: [0.5, 0, 0], pos: [0, -0.45, 0.05] } },
  { t: 1.2, p: { thighL: [-1.5, 0, 0.2], thighR: [-1.5, 0, -0.2], kneeL: [2.3, 0, 0], kneeR: [2.3, 0, 0], ankleL: [-0.6, 0, 0], ankleR: [-0.6, 0, 0], spine: [0.65, 0, 0], chest: [0.25, 0, 0], shoulderL: [-1.35, 0, 0.3], shoulderR: [-1.35, 0, -0.3], elbowL: [-2.25, 0, 0], elbowR: [-2.25, 0, 0], head: [0.55, 0, 0], pos: [0, -0.46, 0.05] } },
]);

export const clap = clip('clap', 0.5, true, [
  { t: 0, p: { ...STAND, shoulderL: [-0.9, -0.3, 0.3], shoulderR: [-0.9, 0.3, -0.3], elbowL: [-1.2, 0, 0], elbowR: [-1.2, 0, 0], head: [-0.1, 0, 0] } },
  { t: 0.25, p: { ...STAND, shoulderL: [-0.9, -0.6, 0.05], shoulderR: [-0.9, 0.6, -0.05], elbowL: [-1.0, 0, 0], elbowR: [-1.0, 0, 0], head: [-0.1, 0, 0] } },
]);

// ─────────────────────────────── keeper ────────────────────────────────
export const GK_READY: Pose = { thighL: [-0.55, 0, 0.22], thighR: [-0.55, 0, -0.22], kneeL: [0.95, 0, 0], kneeR: [0.95, 0, 0], ankleL: [-0.38, 0, -0.15], ankleR: [-0.38, 0, 0.15], spine: [0.32, 0, 0], chest: [0.08, 0, 0], neck: [-0.2, 0, 0], head: [-0.15, 0, 0], shoulderL: [-0.55, 0, 0.6], shoulderR: [-0.55, 0, -0.6], elbowL: [-0.75, 0, 0], elbowR: [-0.75, 0, 0], wristL: [0, 0, -0.3], wristR: [0, 0, 0.3], pos: [0, -0.17, 0.02] };

export const gkReady = clip('gkReady', 0.7, true, [
  { t: 0, p: GK_READY },
  { t: 0.35, p: addPose(GK_READY, { pos: [0, 0.018, 0], kneeL: [-0.05, 0, 0], kneeR: [-0.05, 0, 0], thighL: [0.03, 0, 0], thighR: [0.03, 0, 0] }) },
]);

export const gkSet = clip('gkSet', 1, true, [{ t: 0, p: addPose(GK_READY, { pos: [0, -0.04, 0], kneeL: [0.12, 0, 0], kneeR: [0.12, 0, 0], thighL: [-0.08, 0, 0], thighR: [-0.08, 0, 0], shoulderL: [0, 0, 0.1], shoulderR: [0, 0, -0.1] }) }]);

export const gkShuffle = clip('gkShuffle', 0.42, true, [
  { t: 0, p: addPose(GK_READY, { thighL: [0, 0, 0.1], thighR: [0, 0, -0.1], pos: [0, -0.01, 0] }) },
  { t: 0.21, p: addPose(GK_READY, { thighL: [0, 0, -0.12], thighR: [0, 0, 0.12], pos: [0, 0.03, 0] }) },
], [{ t: 0, name: 'step' }]);

export const gkIntimidate = clip('gkIntimidate', 0.6, true, [
  { t: 0, p: { ...STAND, shoulderL: [-0.2, 0, 1.9], shoulderR: [-0.2, 0, -1.9], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0], kneeL: [0.5, 0, 0], kneeR: [0.5, 0, 0], thighL: [-0.3, 0, 0.15], thighR: [-0.3, 0, -0.15], ankleL: [-0.2, 0, 0], ankleR: [-0.2, 0, 0], pos: [0, -0.1, 0] } },
  { t: 0.3, p: { ...STAND, shoulderL: [-0.2, 0, 2.2], shoulderR: [-0.2, 0, -2.2], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0], kneeL: [0.1, 0, 0], kneeR: [0.1, 0, 0], ankleL: [0.4, 0, 0], ankleR: [0.4, 0, 0], pos: [0, 0.1, 0] } },
], [{ t: 0.0, name: 'step' }]);

/** Mind games: keeper stands tall and points at a side ("I know where you're going"). Index = world side (-1 = keeper's right). */
const POINT_BASE: Pose = { ...STAND, spine: [0.05, 0, 0], kneeL: [0.25, 0, 0], kneeR: [0.25, 0, 0], thighL: [-0.12, 0, 0.12], thighR: [-0.12, 0, -0.12], pos: [0, -0.04, 0] };
export const gkPointRight = clip('gkPointRight', 1.1, true, [
  { t: 0, p: { ...POINT_BASE, shoulderR: [-0.35, 0, -1.45], elbowR: [-0.05, 0, 0], shoulderL: [0.05, 0, 0.35], head: [0, -0.35, 0] } },
  { t: 0.55, p: { ...POINT_BASE, shoulderR: [-0.5, 0, -1.6], elbowR: [-0.12, 0, 0], shoulderL: [0.05, 0, 0.35], head: [0, -0.3, 0] } },
]);
export const gkPointLeft = clip('gkPointLeft', 1.1, true, [
  { t: 0, p: { ...POINT_BASE, shoulderL: [-0.35, 0, 1.45], elbowL: [-0.05, 0, 0], shoulderR: [0.05, 0, -0.35], head: [0, 0.35, 0] } },
  { t: 0.55, p: { ...POINT_BASE, shoulderL: [-0.5, 0, 1.6], elbowL: [-0.12, 0, 0], shoulderR: [0.05, 0, -0.35], head: [0, 0.3, 0] } },
]);

/** Arms extended along the body axis (overhead). Body roll is applied by the keeper controller. */
export const GK_STRETCH: Pose = { thighL: [-0.15, 0, 0.12], thighR: [0.35, 0, -0.05], kneeL: [0.35, 0, 0], kneeR: [0.55, 0, 0], ankleL: [0.4, 0, 0], ankleR: [0.5, 0, 0], spine: [-0.05, 0, 0], chest: [-0.05, 0, 0], head: [-0.25, 0, 0], shoulderL: [-0.35, 0, 2.85], shoulderR: [-0.35, 0, -2.85], elbowL: [-0.12, 0, 0], elbowR: [-0.12, 0, 0], wristL: [0.2, 0, 0], wristR: [0.2, 0, 0], pos: [0, 0, 0] };
/** Gathering / load phase before the spring. */
export const GK_LOAD: Pose = addPose(GK_READY, { kneeL: [0.25, 0, 0], kneeR: [0.25, 0, 0], thighL: [-0.15, 0, 0], thighR: [-0.15, 0, 0], pos: [0, -0.08, 0], shoulderL: [0.3, 0, 0.3], shoulderR: [0.3, 0, -0.3] });

export const gkDive = clip('gkDive', 0.9, false, [
  { t: 0, p: GK_LOAD },
  { t: 0.12, p: mergePose(GK_STRETCH, { kneeL: [0.6, 0, 0], kneeR: [0.4, 0, 0], shoulderL: [-0.6, 0, 2.2], shoulderR: [-0.6, 0, -2.2] }) },
  { t: 0.3, p: GK_STRETCH },
  { t: 0.9, p: GK_STRETCH },
]);

/** Low dive: bottom hand leads along the ground. */
export const GK_STRETCH_LOW: Pose = mergePose(GK_STRETCH, { thighL: [-0.4, 0, 0.1], kneeL: [0.8, 0, 0], thighR: [0.2, 0, 0], kneeR: [0.6, 0, 0], shoulderL: [-0.2, 0, 2.95], shoulderR: [-0.9, 0, -2.3] });
export const gkDiveLow = clip('gkDiveLow', 0.9, false, [
  { t: 0, p: GK_LOAD },
  { t: 0.12, p: mergePose(GK_STRETCH_LOW, { kneeL: [0.9, 0, 0] }) },
  { t: 0.3, p: GK_STRETCH_LOW },
  { t: 0.9, p: GK_STRETCH_LOW },
]);

export const gkLand = clip('gkLand', 0.6, false, [
  { t: 0, p: GK_STRETCH },
  { t: 0.6, p: { thighL: [-0.6, 0, 0.1], thighR: [-0.3, 0, 0], kneeL: [1.2, 0, 0], kneeR: [0.6, 0, 0], spine: [0.2, 0, 0], shoulderL: [-1.6, 0, 1.2], shoulderR: [-1.8, 0, -0.9], elbowL: [-0.8, 0, 0], elbowR: [-0.9, 0, 0], head: [0.1, 0, 0] } },
]);

/** Holding the ball to the chest. */
export const GK_HOLD: Pose = { shoulderL: [-0.9, -0.5, 0.2], shoulderR: [-0.9, 0.5, -0.2], elbowL: [-1.9, 0, 0], elbowR: [-1.9, 0, 0], spine: [0.15, 0, 0], head: [0.25, 0, 0] };
export const gkHoldStand = clip('gkHoldStand', 1, true, [{ t: 0, p: { ...STAND, ...GK_HOLD } }]);

export const gkBlock = clip('gkBlock', 0.5, false, [
  { t: 0, p: GK_READY },
  { t: 0.18, p: { thighL: [-1.0, 0, 0.35], thighR: [-1.0, 0, -0.35], kneeL: [1.6, 0, 0], kneeR: [1.6, 0, 0], ankleL: [-0.5, 0, 0], ankleR: [-0.5, 0, 0], spine: [0.55, 0, 0], head: [-0.3, 0, 0], shoulderL: [-1.2, 0, 0.35], shoulderR: [-1.2, 0, -0.35], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0], pos: [0, -0.38, 0.05] } },
  { t: 0.5, p: { thighL: [-1.0, 0, 0.35], thighR: [-1.0, 0, -0.35], kneeL: [1.6, 0, 0], kneeR: [1.6, 0, 0], ankleL: [-0.5, 0, 0], ankleR: [-0.5, 0, 0], spine: [0.55, 0, 0], head: [-0.3, 0, 0], shoulderL: [-1.2, 0, 0.35], shoulderR: [-1.2, 0, -0.35], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0], pos: [0, -0.38, 0.05] } },
]);

export const gkJump = clip('gkJump', 0.8, false, [
  { t: 0, p: GK_LOAD },
  { t: 0.2, p: { ...STAND, shoulderL: [-0.4, 0, 2.8], shoulderR: [-0.4, 0, -2.8], elbowL: [-0.15, 0, 0], elbowR: [-0.15, 0, 0], head: [-0.4, 0, 0], kneeL: [0.4, 0, 0], kneeR: [0.2, 0, 0], thighL: [-0.3, 0, 0.05], ankleL: [0.5, 0, 0], ankleR: [0.5, 0, 0] } },
  { t: 0.8, p: { ...STAND, shoulderL: [-0.6, 0, 2.6], shoulderR: [-0.6, 0, -2.6], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0], head: [-0.3, 0, 0] } },
]);

export const gkCelebrate = clip('gkCelebrate', 0.8, true, [
  { t: 0, p: { ...STAND, shoulderL: [-0.3, 0, 2.4], shoulderR: [-0.3, 0, -2.4], elbowL: [-0.6, 0, 0], elbowR: [-0.6, 0, 0], chest: [-0.2, 0, 0], head: [-0.4, 0, 0], kneeL: [0.3, 0, 0], kneeR: [0.3, 0, 0], thighL: [-0.15, 0, 0.15], thighR: [-0.15, 0, -0.15], pos: [0, -0.05, 0] } },
  { t: 0.4, p: { ...STAND, shoulderL: [-0.2, 0, 2.7], shoulderR: [-0.2, 0, -2.7], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0], chest: [-0.3, 0, 0], head: [-0.55, 0, 0], pos: [0, 0.05, 0] } },
]);

export const gkFrustrated = clip('gkFrustrated', 2.0, true, [
  { t: 0, p: { thighL: [0.0, 0, 0.12], thighR: [0.0, 0, -0.12], kneeL: [1.95, 0, 0], kneeR: [1.95, 0, 0], ankleL: [0.8, 0, 0], ankleR: [0.8, 0, 0], spine: [0.55, 0, 0], chest: [0.2, 0, 0], head: [0.5, 0, 0], shoulderL: [-0.5, 0, 0.2], shoulderR: [-1.0, 0, -0.2], elbowL: [-0.4, 0, 0], elbowR: [-0.2, 0, 0], pos: [0, -0.5, 0] } },
  { t: 0.6, p: { thighL: [0.0, 0, 0.12], thighR: [0.0, 0, -0.12], kneeL: [1.95, 0, 0], kneeR: [1.95, 0, 0], ankleL: [0.8, 0, 0], ankleR: [0.8, 0, 0], spine: [0.65, 0, 0], chest: [0.25, 0, 0], head: [0.6, 0, 0], shoulderL: [-0.5, 0, 0.2], shoulderR: [-0.6, 0, -0.2], elbowL: [-0.4, 0, 0], elbowR: [-0.2, 0, 0], pos: [0, -0.5, 0] } },
  { t: 1.4, p: { thighL: [0.0, 0, 0.12], thighR: [0.0, 0, -0.12], kneeL: [1.95, 0, 0], kneeR: [1.95, 0, 0], ankleL: [0.8, 0, 0], ankleR: [0.8, 0, 0], spine: [0.4, 0, 0], chest: [0.1, 0, 0], head: [0.2, 0.2, 0], shoulderL: [-0.3, 0, 0.2], shoulderR: [-0.3, 0, -0.2], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0], pos: [0, -0.5, 0] } },
]);

export const gkLyingHold = clip('gkLyingHold', 1, true, [{ t: 0, p: { ...GK_HOLD, thighL: [-0.6, 0, 0.1], kneeL: [1.1, 0, 0], thighR: [-0.3, 0, 0], kneeR: [0.5, 0, 0] } }]);

// ─────────────────────── season celebrations (Season Pass rewards) ───────────────────────
/** Salute: stand tall, right hand to the brow, a slow look around. */
export const salute = clip('salute', 2.4, true, [
  { t: 0, p: { ...STAND, shoulderR: [-1.35, 0.2, -0.8], elbowR: [-2.5, 0.2, 0], shoulderL: [0.05, 0, 0.1], chest: [-0.08, 0, 0], head: [-0.08, 0.2, 0], spine: [-0.04, 0.12, 0] } },
  { t: 1.2, p: { ...STAND, shoulderR: [-1.35, 0.2, -0.8], elbowR: [-2.5, 0.2, 0], shoulderL: [0.05, 0, 0.1], chest: [-0.1, 0, 0], head: [-0.1, -0.2, 0], spine: [-0.04, -0.12, 0] } },
]);
/** Heart Hands: both hands meet in front of the chest, a gentle bounce. */
export const heartHands = clip('heartHands', 1.0, true, [
  { t: 0, p: { ...STAND, shoulderL: [-1.0, -0.55, 0.2], shoulderR: [-1.0, 0.55, -0.2], elbowL: [-1.95, 0, 0], elbowR: [-1.95, 0, 0], head: [0, 0, 0.1], kneeL: [0.12, 0, 0], kneeR: [0.12, 0, 0] } },
  { t: 0.5, p: { ...STAND, shoulderL: [-1.08, -0.55, 0.2], shoulderR: [-1.08, 0.55, -0.2], elbowL: [-1.9, 0, 0], elbowR: [-1.9, 0, 0], head: [-0.05, 0, -0.1], chest: [-0.06, 0, 0], pos: [0, 0.03, 0] } },
]);
/** Point to the Sky: both arms straight up, looking up. */
export const pointSky = clip('pointSky', 1.6, true, [
  { t: 0, p: { ...STAND, shoulderL: [-0.35, 0, 2.75], shoulderR: [-0.35, 0, -2.75], elbowL: [-0.12, 0, 0], elbowR: [-0.12, 0, 0], chest: [-0.22, 0, 0], head: [-0.6, 0, 0], spine: [-0.06, 0, 0] } },
  { t: 0.8, p: { ...STAND, shoulderL: [-0.25, 0, 2.85], shoulderR: [-0.25, 0, -2.85], elbowL: [-0.05, 0, 0], elbowR: [-0.05, 0, 0], chest: [-0.28, 0, 0], head: [-0.7, 0, 0], spine: [-0.08, 0, 0], pos: [0, 0.02, 0] } },
]);
/** Take a Bow: a deep bow, right arm across the waist, left arm out behind. */
export const takeBow = clip('takeBow', 2.6, false, [
  { t: 0, p: { ...STAND } },
  { t: 0.6, p: { ...STAND, spine: [0.75, 0, 0], chest: [0.25, 0, 0], head: [0.3, 0, 0], shoulderR: [-0.75, 0.6, -0.15], elbowR: [-1.7, 0, 0], shoulderL: [0.55, 0, 0.75], elbowL: [-0.2, 0, 0], thighR: [-0.1, 0, -0.05], kneeL: [0.15, 0, 0] } },
  { t: 1.6, p: { ...STAND, spine: [0.78, 0, 0], chest: [0.26, 0, 0], head: [0.32, 0, 0], shoulderR: [-0.75, 0.6, -0.15], elbowR: [-1.7, 0, 0], shoulderL: [0.6, 0, 0.8], elbowL: [-0.2, 0, 0], thighR: [-0.1, 0, -0.05], kneeL: [0.15, 0, 0] } },
  { t: 2.6, p: { ...STAND, shoulderL: [0.05, 0, 0.3], shoulderR: [0.05, 0, -0.3], head: [-0.15, 0, 0] } },
]);
/** Calm Down: palms down, pressing the noise down, with a nod. */
export const calmDown = clip('calmDown', 1.1, true, [
  { t: 0, p: { ...STAND, shoulderL: [-0.75, 0, 0.45], shoulderR: [-0.75, 0, -0.45], elbowL: [-0.55, 0, 0], elbowR: [-0.55, 0, 0], wristL: [0, 0, -0.5], wristR: [0, 0, 0.5], head: [0.05, 0, 0] } },
  { t: 0.55, p: { ...STAND, shoulderL: [-0.45, 0, 0.45], shoulderR: [-0.45, 0, -0.45], elbowL: [-0.35, 0, 0], elbowR: [-0.35, 0, 0], wristL: [0, 0, -0.5], wristR: [0, 0, 0.5], head: [0.2, 0, 0], kneeL: [0.15, 0, 0], kneeR: [0.15, 0, 0], pos: [0, -0.02, 0] } },
]);

/** The main menu's hero pose: standing tall, right fist held to the chest, a slow breath (front-on, for the hub). */
const HERO: Pose = { ...STAND, shoulderR: [-0.55, 1.1, -0.45], elbowR: [-2.1, 0, 0], wristR: [0, 0, 0.1], shoulderL: [0.04, 0, 0.16], elbowL: [-0.3, 0, 0],
  spine: [-0.02, 0, 0], chest: [-0.05, 0, 0], head: [0.03, 0, 0], thighL: [0, 0, 0.09], thighR: [0, 0, -0.04], hips: [0, 0.06, 0] };
export const heroPose = clip('heroPose', 4, true, [
  { t: 0, p: { ...HERO, pos: [0, 0, 0] } },
  { t: 2, p: { ...HERO, chest: [-0.08, 0, 0], shoulderR: [-0.57, 1.1, -0.45], shoulderL: [0.04, 0, 0.18], head: [0.0, 0.04, 0], pos: [0, 0.006, 0] } },
]);

export const CELEBRATIONS: Record<string, Clip> = { fist: fistPump, slide: kneeSlide, arms: aeroplane, shush, salute, heart: heartHands, sky: pointSky, bow: takeBow, calm: calmDown };
