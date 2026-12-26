/** Pure shootout rules: ABAB order, best of five, then sudden death. */
export class ShootoutState {
  kicks: [boolean[], boolean[]] = [[], []];
  constructor(public first: 0 | 1 = 0) {}
  get second(): 0 | 1 { return (1 - this.first) as 0 | 1; }
  get total() { return this.kicks[0].length + this.kicks[1].length; }
  nextTeam(): 0 | 1 { return this.total % 2 === 0 ? this.first : this.second; }
  goals(t: 0 | 1) { return this.kicks[t].filter(Boolean).length; }
  get score(): [number, number] { return [this.goals(0), this.goals(1)]; }
  get suddenDeath() { return this.kicks[0].length >= 5 && this.kicks[1].length >= 5; }
  get round() { return Math.floor(this.total / 2) + 1; }
  record(team: 0 | 1, scored: boolean) { this.kicks[team].push(scored); }

  winner(): 0 | 1 | null {
    const a = this.first, b = this.second;
    const na = this.kicks[a].length, nb = this.kicks[b].length;
    const sa = this.goals(a), sb = this.goals(b);
    if (na <= 5 && nb <= 5) {
      if (sa > sb + (5 - nb)) return a;
      if (sb > sa + (5 - na)) return b;
      if (na === 5 && nb === 5 && sa !== sb) return sa > sb ? a : b;
      return null;
    }
    if (na === nb && sa !== sb) return sa > sb ? a : b;
    return null;
  }
  isOver() { return this.winner() !== null; }

  clone() { const s = new ShootoutState(this.first); s.kicks = [[...this.kicks[0]], [...this.kicks[1]]]; return s; }
  /** Would scoring win it, or missing lose it, for the team about to kick? */
  stakes() {
    const t = this.nextTeam();
    const win = this.clone(); win.record(t, true);
    const lose = this.clone(); lose.record(t, false);
    const winIfScore = win.winner() === t;
    const loseIfMiss = lose.winner() === (1 - t);
    return { team: t, winIfScore, loseIfMiss, decisive: winIfScore || loseIfMiss };
  }
}

/** Fast statistical sim for AI-vs-AI ties (tournament background matches). */
export function simulateShootout(ratingA: number, ratingB: number, keeperA: number, keeperB: number) {
  const s = new ShootoutState(Math.random() < 0.5 ? 0 : 1);
  let guard = 0;
  while (!s.isOver() && guard++ < 60) {
    const t = s.nextTeam();
    const shooter = t === 0 ? ratingA : ratingB, keeper = t === 0 ? keeperB : keeperA;
    const p = Math.min(0.92, Math.max(0.5, 0.74 + (shooter - keeper) / 160));
    s.record(t, Math.random() < p);
  }
  return s;
}
