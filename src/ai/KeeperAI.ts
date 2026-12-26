import * as THREE from 'three';
import type { DifficultyDef } from '../data/difficulty';
import { keeperAbility, type KeeperAbility } from '../data/keepers';
import type { KeeperPersonality } from '../data/types';
import type { Keeper } from '../goalkeeper/Keeper';
import { simulateToPlane } from '../shooting/ShotModel';
import { GOAL } from '../physics/constants';
import { clamp, gauss, rand } from '../utils/math';

/** Memory of the opponent's previous penalties in this match (public information). */
export interface ShotHistory { side: number[]; }
/** Long-term scouting of the human player (see Scouting.ts). */
export interface ScoutPrior { pl: number; pc: number; pr: number; confidence: number; }

const PROFILE: Record<KeeperPersonality, { commit: number; commitEarly: number; reaction: number; noise: number; offset: number }> = {
  aggressive: { commit: 0.72, commitEarly: 0.08, reaction: 1.0, noise: 1.1, offset: 0 },
  technical: { commit: 0.3, commitEarly: 0.0, reaction: 0.95, noise: 0.75, offset: 0 },
  reflex: { commit: 0.12, commitEarly: -0.02, reaction: 0.72, noise: 0.9, offset: 0 },
  unpredictable: { commit: 0.5, commitEarly: 0.05, reaction: 1.0, noise: 1.0, offset: 0.32 },
};

/**
 * Goalkeeper brain. Before contact it may only use public cues (run-up angle, the taker's history,
 * its own personality). After contact it observes the real ball flight, but only after a reaction
 * delay and with prediction noise that shrinks as the ball gets closer. It never reads the target.
 * How well it does each of these comes from the keeper's attributes (data/keepers.ts).
 */
export class KeeperAI {
  private committed: { x: number; y: number; at: number } | null = null;
  private kickTime = -1;
  private decided = false;
  private baitSide = 0;
  private freeKick = false;
  private pressure = 0;
  /** the abilities this keeper plays with (difficulty level adjusted by his attributes) */
  readonly ab: KeeperAbility;

  constructor(private k: Keeper, d: DifficultyDef, private personality: KeeperPersonality, ab?: KeeperAbility) {
    this.ab = ab ?? keeperAbility(d);
  }

  /** pressure: 0..1 from the match situation; nervy keepers (low composure) guess more and read worse when it is high. */
  prepare(history: ShotHistory, runupAngle: number, takerStyle: string, scout?: ScoutPrior, pressure = 0) {
    this.decided = false; this.kickTime = -1; this.committed = null; this.freeKick = false; this.pressure = pressure;
    const p = PROFILE[this.personality], ab = this.ab;
    // Unpredictable keepers stand off-centre to bait the shot to the bigger side.
    this.baitSide = 0;
    if (this.personality === 'unpredictable' && Math.random() < 0.55) {
      this.baitSide = Math.random() < 0.5 ? -1 : 1;
      this.k.homeX = -this.baitSide * p.offset; // leave the baitSide bigger
    } else {
      // Poorly positioned keepers are sometimes not quite centred when the kick comes: a real, visible gap.
      const offChance = clamp(0.45 - ab.positioning * 0.6, 0.02, 0.45);
      this.k.homeX = Math.random() < offChance ? (Math.random() < 0.5 ? -1 : 1) * rand(0.12, 0.3) : 0;
    }
    // Decide whether to guess early.
    const commitP = clamp(p.commit * (0.6 + ab.anticipation * 0.6) + pressure * 0.15 * (1 - ab.composure), 0, 0.9);
    // Experienced keepers trust what they have learned about you
    const learn = 0.6 + 0.8 * ab.experience;
    if (Math.random() < commitP) {
      // Prior: right-footers favour the keeper's right (taker's left, -x). History and run-up adjust it.
      let pLeft = 0.44, pCentre = 0.13;
      const hist = history.side;
      if (hist.length && ab.anticipation > 0.2) {
        const lefts = hist.filter((s) => s < 0).length / hist.length, centres = hist.filter((s) => s === 0).length / hist.length;
        // Good keepers expect players to repeat or switch depending on sample size
        const w = clamp(ab.anticipation * 0.5 * learn, 0, 0.7);
        pLeft = pLeft * (1 - w) + lefts * w; pCentre = pCentre * (1 - w) + centres * w;
      }
      // The scouting file: keepers who read the game lean on the player's long-term habits.
      if (scout && scout.confidence > 0) {
        const w = clamp(ab.anticipation * 0.55 * scout.confidence * learn, 0, 0.5);
        pLeft = pLeft * (1 - w) + scout.pl * w; pCentre = pCentre * (1 - w) + scout.pc * w;
      }
      if (runupAngle > 0.45) pLeft += 0.06 * ab.anticipation;       // wide approach: tends to pull it across
      if (takerStyle === 'chipper') pCentre += 0.1 * ab.anticipation;
      if (this.baitSide) pLeft = this.baitSide < 0 ? 0.68 : 0.22;
      const r = Math.random();
      const side = r < pLeft ? -1 : r < pLeft + pCentre ? 0 : 1;
      const x = side === 0 ? 0 : side * rand(1.9, 3.1);
      const y = side === 0 ? rand(0.4, 1.6) : rand(0.3, 1.7);
      this.committed = { x, y, at: p.commitEarly + rand(-0.04, 0.04) };
    }
  }

  /**
   * The taker glanced at a side before the run-up. The keeper decides whether to believe it, using
   * how honest this player's glances have been (trust = probability the glance tells the truth).
   * A glance tempts keepers to guess early, which is exactly what a bluff is for.
   * Returns the side the keeper now expects (or 0 if it ignored the glance).
   */
  readGlance(side: number, trust: number): number {
    if (this.freeKick || !side) return 0;
    const p = PROFILE[this.personality];
    // how likely the keeper is to act on the glance at all: alert keepers and gamblers bite more often, calm ones less
    const bite = clamp((0.25 + this.ab.anticipation * 0.35 + p.commit * 0.25) * (1.25 - 0.5 * this.ab.composure), 0, 0.85);
    if (Math.random() > bite) return 0;
    const believe = Math.random() < trust;
    const expect = believe ? side : -side;
    this.committed = { x: expect * rand(1.9, 3.1), y: rand(0.3, 1.6), at: p.commitEarly + rand(-0.04, 0.04) };
    this.baitSide = 0;
    return expect;
  }

  /** Free kicks: no guessing, set position chosen by the defence, react to the flight. */
  prepareFreeKick(homeX: number) {
    this.decided = false; this.kickTime = -1; this.committed = null; this.baitSide = 0; this.freeKick = true;
    this.k.homeX = homeX;
  }

  /** 2-player mode: a human chose the dive. The keeper goes there as the ball is struck. */
  force(x: number, y: number) {
    this.baitSide = 0; this.k.homeX = 0;
    this.committed = { x, y, at: rand(0.0, 0.04) };
  }

  /** Called the instant the ball is struck. */
  onKick(time: number) { this.kickTime = time; }

  update(time: number, ballPos: THREE.Vector3, ballVel: THREE.Vector3, ballSpin: THREE.Vector3, timeToContact: number) {
    if (this.decided || (this.k.state !== 'ready' && this.k.state !== 'idle')) return;
    const p = PROFILE[this.personality];
    // Early guess: launch just before/at the strike based on the run-up timing (public).
    if (this.committed && this.kickTime < 0 && timeToContact >= 0 && timeToContact <= this.committed.at) {
      this.k.diveTo(this.committed, time); this.decided = true; return;
    }
    if (this.kickTime < 0) return;
    if (this.committed) { this.k.diveTo(this.committed, time); this.decided = true; return; }
    // Reactive save: wait for the reaction delay, then predict from the observed flight.
    const delay = this.ab.reaction * p.reaction;
    if (time - this.kickTime < delay) return;
    const pred = simulateToPlane(ballPos, ballVel, ballSpin, this.k.z);
    // Long shots (free kicks): keep tracking the flight and only commit once the ball is close,
    // reading it better the longer it has been watched.
    if (this.freeKick && pred && pred.t > 0.62) return;
    this.decided = true;
    if (!pred) return; // ball not heading toward goal
    const remaining = pred.t;
    const nerves = 1 + this.pressure * 0.25 * (1 - this.ab.composure);
    const noise = this.ab.readNoise * p.noise * clamp(remaining / 0.4, 0.25, 1.2) * (this.freeKick ? 0.55 : 1) * nerves;
    const x = pred.x + gauss() * noise * 0.8, y = Math.max(0.1, pred.y + gauss() * noise * 0.5);
    // ignore shots clearly missing the frame
    if (Math.abs(pred.x) > GOAL.halfWidth + 0.5 || pred.y > GOAL.height + 0.5) return;
    this.k.diveTo({ x, y }, time);
  }
}
