import type { Difficulty } from './types';

export interface DifficultyDef {
  id: Difficulty; label: string; desc: string;
  /** keeper */
  reaction: number;        // seconds before keeper can respond to ball flight
  readNoise: number;       // metres of error when predicting ball destination
  reach: number;           // multiplier on dive reach
  diveSpeed: number;       // multiplier on dive speed
  anticipation: number;    // 0..1 how well keeper uses run-up tells & history
  catchSkill: number;      // 0..1 chance to hold rather than parry
  /** AI taker */
  takerError: number;      // metres of aim scatter
  takerIQ: number;         // 0..1 exploits keeper tendencies, watches early dives
  takerComposure: number;  // reduces pressure wobble
  xpMult: number;
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'beginner', label: 'Beginner', desc: 'Slow goalkeeper reactions and erratic opponents.', reaction: 0.34, readNoise: 1.5, reach: 0.82, diveSpeed: 0.8, anticipation: 0.05, catchSkill: 0.3, takerError: 0.95, takerIQ: 0.1, takerComposure: 0.3, xpMult: 0.6 },
  { id: 'amateur', label: 'Amateur', desc: 'Moderate reactions, occasional unpredictable decisions.', reaction: 0.27, readNoise: 1.05, reach: 0.9, diveSpeed: 0.9, anticipation: 0.2, catchSkill: 0.45, takerError: 0.7, takerIQ: 0.3, takerComposure: 0.5, xpMult: 0.85 },
  { id: 'professional', label: 'Professional', desc: 'Intelligent goalkeepers and capable penalty takers.', reaction: 0.21, readNoise: 0.75, reach: 0.97, diveSpeed: 1.0, anticipation: 0.4, catchSkill: 0.6, takerError: 0.5, takerIQ: 0.5, takerComposure: 0.7, xpMult: 1 },
  { id: 'worldclass', label: 'World Class', desc: 'Excellent positioning, anticipation and execution.', reaction: 0.16, readNoise: 0.5, reach: 1.03, diveSpeed: 1.07, anticipation: 0.6, catchSkill: 0.72, takerError: 0.36, takerIQ: 0.7, takerComposure: 0.85, xpMult: 1.3 },
  { id: 'legendary', label: 'Legendary', desc: 'Elite AI with varied strategies. No cheating, just class.', reaction: 0.12, readNoise: 0.34, reach: 1.08, diveSpeed: 1.12, anticipation: 0.8, catchSkill: 0.82, takerError: 0.26, takerIQ: 0.9, takerComposure: 0.95, xpMult: 1.7 },
];
export const diff = (id: Difficulty) => DIFFICULTIES.find((d) => d.id === id)!;
