import { Store } from '../core/Store';
import type { PenaltyResult } from '../game/PenaltySession';
import type { Difficulty } from '../data/types';
import { award } from './progression';

/** What happened, reported by every mode. */
export type MissionEvent =
  | { type: 'shot'; role: 'shooter' | 'keeper'; res: PenaltyResult }
  | { type: 'shootout'; won: boolean; difficulty: Difficulty }
  | { type: 'tournament'; won: boolean }
  | { type: 'tutorial' };

export interface Mission {
  id: string; title: string; desc: string; target: number; coins: number; xp: number;
  group: 'Shooting' | 'Free Kicks' | 'Goalkeeping' | 'Matches';
  /** how much this event adds (0 = nothing). Return -1 to reset a streak. */
  count: (e: MissionEvent) => number;
}

const goal = (e: MissionEvent) => e.type === 'shot' && e.role === 'shooter' && e.res.outcome === 'goal';
const penGoal = (e: MissionEvent) => goal(e) && !(e as any).res.freeKick;
const fkGoal = (e: MissionEvent) => goal(e) && !!(e as any).res.freeKick;
const topCorner = (r: PenaltyResult) => !!r.placement && r.placement.y > 1.6 && Math.abs(r.placement.x) > 2.3;
const isKeeperStop = (e: MissionEvent) => e.type === 'shot' && e.role === 'keeper' && e.res.outcome !== 'goal';
const HARD: Difficulty[] = ['worldclass', 'legendary'];

export const MISSIONS: Mission[] = [
  { id: 'tutorial', group: 'Shooting', title: 'Learn the Ropes', desc: 'Finish the tutorial', target: 1, coins: 100, xp: 100, count: (e) => (e.type === 'tutorial' ? 1 : 0) },
  { id: 'first_goal', group: 'Shooting', title: 'Off the Mark', desc: 'Score your first penalty', target: 1, coins: 50, xp: 50, count: (e) => (penGoal(e) ? 1 : 0) },
  { id: 'goals_25', group: 'Shooting', title: 'Spot-Kick Specialist', desc: 'Score 25 penalties', target: 25, coins: 250, xp: 250, count: (e) => (penGoal(e) ? 1 : 0) },
  { id: 'streak_5', group: 'Shooting', title: 'Ice in the Veins', desc: 'Score 5 penalties in a row', target: 5, coins: 200, xp: 200, count: (e) => (e.type === 'shot' && e.role === 'shooter' && !(e.res.freeKick) ? (e.res.outcome === 'goal' ? 1 : -1) : 0) },
  { id: 'top_corner', group: 'Shooting', title: 'Where the Owl Sleeps', desc: 'Score 5 in the top corners', target: 5, coins: 150, xp: 150, count: (e) => (goal(e) && topCorner((e as any).res) ? 1 : 0) },
  { id: 'panenka', group: 'Shooting', title: 'Nerves of Steel', desc: 'Score a Panenka', target: 1, coins: 120, xp: 120, count: (e) => (penGoal(e) && (e as any).res.style === 'panenka' ? 1 : 0) },
  { id: 'rocket', group: 'Shooting', title: 'Rocket', desc: 'Score a shot at 110 km/h or faster', target: 1, coins: 120, xp: 120, count: (e) => (goal(e) && (e as any).res.speedKmh >= 110 ? 1 : 0) },
  { id: 'perfect', group: 'Shooting', title: 'Sweet Spot', desc: 'Get Perfect timing 10 times', target: 10, coins: 150, xp: 150, count: (e) => (e.type === 'shot' && e.role === 'shooter' && e.res.timing === 'Perfect' ? 1 : 0) },
  { id: 'finesse', group: 'Shooting', title: 'Bend It', desc: 'Score 5 Finesse shots', target: 5, coins: 120, xp: 120, count: (e) => (goal(e) && (e as any).res.style === 'placed' ? 1 : 0) },
  { id: 'fk_first', group: 'Free Kicks', title: 'Dead-Ball Debut', desc: 'Score a free kick', target: 1, coins: 100, xp: 100, count: (e) => (fkGoal(e) ? 1 : 0) },
  { id: 'fk_10', group: 'Free Kicks', title: 'Set-Piece Master', desc: 'Score 10 free kicks', target: 10, coins: 300, xp: 300, count: (e) => (fkGoal(e) ? 1 : 0) },
  { id: 'fk_long', group: 'Free Kicks', title: 'From Downtown', desc: 'Score a free kick from 25 m or further', target: 1, coins: 200, xp: 200, count: (e) => (fkGoal(e) && ((e as any).res.distance ?? 0) >= 25 ? 1 : 0) },
  { id: 'fk_corner', group: 'Free Kicks', title: 'Over the Wall', desc: 'Score 3 free kicks in the top corners', target: 3, coins: 250, xp: 250, count: (e) => (fkGoal(e) && topCorner((e as any).res) ? 1 : 0) },
  { id: 'saves_5', group: 'Goalkeeping', title: 'Brick Wall', desc: 'Stop 5 penalties as the keeper', target: 5, coins: 150, xp: 150, count: (e) => (isKeeperStop(e) ? 1 : 0) },
  { id: 'catch', group: 'Goalkeeping', title: 'Safe Hands', desc: 'Catch and hold a penalty', target: 1, coins: 120, xp: 120, count: (e) => (e.type === 'shot' && e.role === 'keeper' && e.res.caught ? 1 : 0) },
  { id: 'saves_25', group: 'Goalkeeping', title: 'Shot Stopper', desc: 'Stop 25 penalties as the keeper', target: 25, coins: 300, xp: 300, count: (e) => (isKeeperStop(e) ? 1 : 0) },
  { id: 'win_1', group: 'Matches', title: 'Winner', desc: 'Win a shootout', target: 1, coins: 100, xp: 100, count: (e) => (e.type === 'shootout' && e.won ? 1 : 0) },
  { id: 'win_10', group: 'Matches', title: 'Serial Winner', desc: 'Win 10 shootouts', target: 10, coins: 300, xp: 300, count: (e) => (e.type === 'shootout' && e.won ? 1 : 0) },
  { id: 'win_hard', group: 'Matches', title: 'Giant Killer', desc: 'Win a shootout on World Class or Legendary', target: 1, coins: 300, xp: 300, count: (e) => (e.type === 'shootout' && e.won && HARD.includes(e.difficulty) ? 1 : 0) },
  { id: 'cup', group: 'Matches', title: 'Silverware', desc: 'Win a tournament', target: 1, coins: 400, xp: 400, count: (e) => (e.type === 'tournament' && e.won ? 1 : 0) },
];

type Listener = (m: Mission) => void;
const listeners = new Set<Listener>();
const eventListeners = new Set<(e: MissionEvent) => void>();

export const Missions = {
  onComplete(fn: Listener) { listeners.add(fn); return () => listeners.delete(fn); },
  progress(m: Mission) { return Math.min(m.target, Store.missions.progress[m.id] ?? 0); },
  isDone(m: Mission) { return this.progress(m) >= m.target; },
  isClaimed(m: Mission) { return Store.missions.claimed.includes(m.id); },
  /** completed but reward not collected yet */
  get unclaimed() { return MISSIONS.filter((m) => this.isDone(m) && !this.isClaimed(m)).length; },
  /** every reported event (used by the season pass) */
  onEvent(fn: (e: MissionEvent) => void) { eventListeners.add(fn); return () => eventListeners.delete(fn); },
  record(e: MissionEvent) {
    eventListeners.forEach((f) => f(e));
    const P = Store.missions.progress;
    let changed = false;
    for (const m of MISSIONS) {
      if (this.isDone(m)) continue;
      const n = m.count(e);
      if (!n) continue;
      P[m.id] = n < 0 ? 0 : (P[m.id] ?? 0) + n;
      changed = true;
      if (P[m.id] >= m.target) listeners.forEach((f) => f(m));
    }
    if (changed) Store.save();
  },
  claim(m: Mission) {
    if (!this.isDone(m) || this.isClaimed(m)) return null;
    Store.missions.claimed.push(m.id);
    return award(m.xp, m.coins, Math.round(m.xp / 10));
  },
};
