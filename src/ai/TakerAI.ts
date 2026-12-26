import * as THREE from 'three';
import type { DifficultyDef } from '../data/difficulty';
import type { ShotStyle, TakerStyle } from '../data/types';
import { clamp, gauss, rand } from '../utils/math';
import { GOAL } from '../physics/constants';

export interface AIShotPlan { target: THREE.Vector2; style: ShotStyle; power: number; curve: number; watchKeeper: boolean; }

/**
 * AI penalty taker. Personality decides the preferred technique; difficulty sets execution error and
 * whether it exploits a keeper who moves early ("keeper-dependent" technique).
 */
export function planAIShot(personality: TakerStyle, d: DifficultyDef, skill: number, pressure: number, keeperHistory: number[]): AIShotPlan {
  const r = Math.random();
  let style: ShotStyle = 'normal';
  switch (personality) {
    case 'power': style = r < 0.65 ? 'power' : r < 0.9 ? 'normal' : 'placed'; break;
    case 'placement': style = r < 0.6 ? 'placed' : 'normal'; break;
    case 'chipper': style = r < 0.25 ? 'panenka' : r < 0.4 ? 'chip' : r < 0.8 ? 'placed' : 'normal'; break;
    case 'curler': style = r < 0.75 ? 'placed' : 'normal'; break;
    case 'unpredictable': style = (['normal', 'power', 'placed', 'chip', 'panenka'] as ShotStyle[])[Math.floor(Math.random() * 5)]; if (style === 'chip' && Math.random() < 0.5) style = 'placed'; break;
  }
  // Avoid panenka against keepers who stayed central a lot (if smart)
  const stayed = keeperHistory.filter((s) => s === 0).length;
  if (style === 'panenka' && stayed >= 2 && Math.random() < d.takerIQ) style = 'placed';
  // Side choice: right-footers prefer their natural side (-x) but mix it up.
  const side = Math.random() < 0.55 ? -1 : Math.random() < 0.14 ? 0 : 1;
  const margin = 0.35 + (1 - d.takerIQ) * 0.6; // smarter takers aim closer to posts
  let x = side === 0 ? rand(-0.5, 0.5) : side * (GOAL.halfWidth - margin + rand(-0.3, 0.25));
  let y = rand(0.25, 1.1);
  if (Math.random() < 0.25 + d.takerIQ * 0.25) y = rand(1.4, GOAL.height - 0.3 - (1 - d.takerIQ) * 0.4);
  if (style === 'panenka') { x = rand(-0.5, 0.5); y = rand(1.0, 1.8); }
  if (style === 'chip') { x = side * rand(1.2, 2.4); y = rand(1.4, 2.1); }
  const power = clamp(style === 'power' ? 0.82 : style === 'placed' ? 0.55 : style === 'chip' ? 0.5 : style === 'panenka' ? 0.35 : 0.68, 0, 1) + gauss() * 0.06 * (1 - d.takerComposure);
  const curve = style === 'placed' ? Math.sign(x || 1) * rand(0.2, 0.7) * (personality === 'curler' ? 1.3 : 1) : 0;
  void skill; void pressure;
  // keeper-dependent takers watch the keeper and switch late if he moves first
  const watchKeeper = (personality === 'placement' || personality === 'curler' || personality === 'unpredictable') && Math.random() < d.takerIQ;
  return { target: new THREE.Vector2(x, y), style, power: clamp(power, 0.15, 1), curve: clamp(curve, -1, 1), watchKeeper };
}

/**
 * A keeper standing off-centre leaves one side bigger. As the run-up starts the taker may switch to it;
 * smarter takers are more tempted. keeperX: where the keeper stands (metres from the centre).
 * Returns true if the plan changed. Panenkas stay down the middle.
 */
export function exploitPosition(plan: AIShotPlan, keeperX: number, d: DifficultyDef, rnd = Math.random): boolean {
  if (plan.style === 'panenka' || Math.abs(keeperX) <= 0.25) return false;
  const big = -Math.sign(keeperX);
  if (Math.sign(plan.target.x) === big) return false;
  const pSwitch = clamp((Math.abs(keeperX) - 0.2) * 1.1 * (0.5 + 0.5 * d.takerIQ), 0, 0.8);
  if (rnd() >= pSwitch) return false;
  plan.target.x = big * Math.max(Math.abs(plan.target.x), 1.6);
  if (plan.curve) plan.curve = Math.abs(plan.curve) * big;
  return true;
}
