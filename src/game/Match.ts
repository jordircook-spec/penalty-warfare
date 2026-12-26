import * as THREE from 'three';
import type { App } from './App';
import { userPlayer } from './App';
import { ShootoutState } from './Shootout';
import { PenaltySession, type PenaltyResult } from './PenaltySession';
import type { Difficulty, Kit, PlayerDef, StadiumId, TeamDef } from '../data/types';
import { diff } from '../data/difficulty';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { badgeDataURL } from '../ui/badge';
import { Shots } from '../camera/CameraDirector';
import type { PenMark } from '../ui/MatchHUD';
import type { Runup } from '../player/Taker';
import { Missions } from '../modes/Missions';
import { recordShot } from '../ai/Scouting';
import { pressureIndex } from './pressure';
import { handoff, pickDive } from '../ui/handoff';
import { myMods, NEUTRAL_MODS, NEUTRAL_FINISHING, practise, practiseKick } from '../modes/skills';

export interface MatchSetup {
  home: TeamDef; away: TeamDef; homeKit: Kit; awayKit: Kit; stadium: StadiumId; difficulty: Difficulty;
  userTeam: 0 | 1; first: 0 | 1; context: 'quick' | 'tournament' | 'career';
  firstTakerIndex?: number; careerPlayer?: boolean; keeperBoost?: number; title?: string;
  /** 2 players on one device: home = player 1, away = player 2. Each shoots for their team and keeps goal against the other. */
  twoPlayer?: { names: [string, string] };
  /** how big the occasion is, 0..1 (a final = 1), and its name for the pressure meter */
  stakes?: number; stage?: string;
}
export interface KickLog { team: 0 | 1; taker: string; result: PenaltyResult; }
export interface MatchResult { winner: 0 | 1; score: [number, number]; log: KickLog[]; userWon: boolean; quit: false; }

/** Runs a full penalty shootout between two teams. The user shoots for their team and keeps goal against the opponent. */
/** Match pace: which kicks get the full walk-up (taker walks in, places the ball, keeper close-up). */
export function walkUp(firstForTeam: boolean, decisive: boolean) {
  const pace = Store.settings.pace;
  return pace === 'cinematic' || (pace === 'standard' && (firstForTeam || decisive));
}

export class Match {
  state: ShootoutState;
  log: KickLog[] = [];
  private aborted = false;
  private abortFn: (() => void) | null = null;

  constructor(private app: App, public s: MatchSetup) { this.state = new ShootoutState(s.first); }

  private teams(): [TeamDef, TeamDef] { return [this.s.home, this.s.away]; }
  private kit(t: 0 | 1) { return t === 0 ? this.s.homeKit : this.s.awayKit; }
  private takerFor(team: 0 | 1): PlayerDef {
    const T = this.teams()[team];
    const n = this.state.kicks[team].length;
    if (team === this.s.userTeam && this.s.careerPlayer) return userPlayer();
    const start = team === this.s.userTeam ? this.s.firstTakerIndex ?? 0 : 0;
    return T.takers[(start + n) % T.takers.length];
  }
  private marks(t: 0 | 1): PenMark[] { return this.state.kicks[t].map((g) => (g ? 'goal' : 'miss')); }
  private refreshHUD(current: 0 | 1 | null) {
    const [h, a] = this.teams();
    const [sh, sa] = this.state.score;
    this.app.hud.setScore(h, a, sh, sa, this.marks(0), this.marks(1), current, this.state.suddenDeath);
  }

  async play(): Promise<MatchResult | null> {
    const app = this.app, w = app.world, [home, away] = this.teams();
    app.menuMode = false;
    app.matchActive = true;
    app.onPauseQuit = () => { this.aborted = true; this.abortFn?.(); };
    app.show(null);
    app.loading('Entering the stadium…', 0.3, { home, away, badge: (t) => badgeDataURL(t.badge, 160) });
    await w.load(this.s.stadium, home, away);
    app.loading('Warming up…', 0.9, { home, away, badge: (t) => badgeDataURL(t.badge, 160) });
    await new Promise((r) => setTimeout(r, 350));
    app.loading(null);
    app.hud.el.style.display = '';
    Audio.playMusic('none');
    await this.intro();
    if (this.aborted) return this.quit();

    const d = diff(this.s.difficulty);
    const hist = { sides: [[], []] as number[][], dives: [[], []] as number[][] };
    while (!this.state.isOver()) {
      const team = this.state.nextTeam();
      const other = (1 - team) as 0 | 1;
      const st = this.state.stakes();
      this.refreshHUD(team);
      const tp = this.s.twoPlayer;
      const userShoots = tp ? true : team === this.s.userTeam;
      const pick = this.takerFor(team);
      // 2 players: your created player shoots on equal terms (trained skills only count in single-player)
      const taker = tp && pick.you ? { ...pick, skill: NEUTRAL_FINISHING } : pick;
      // 2 players: the keeper secretly picks a dive, then hands back to the shooter
      let keeperDive: { x: number; y: number } | undefined;
      if (tp) {
        const S = tp.names[team], K = tp.names[other];
        const kc = this.teams()[other].kit.primary, sc = this.teams()[team].kit.primary;
        app.hud.el.style.visibility = 'hidden';
        const leave = () => { app.hud.el.style.visibility = ''; this.aborted = true; return this.quit(); };
        if (!(await handoff(`Kick ${this.state.kicks[team].length + 1} · ${this.teams()[team].name} to shoot`, `${K}, you're in goal`, `Pass the device to ${K}. ${S}, look away!`, `I'm ${K} · Ready`, kc))) return leave();
        const pick = await pickDive(K, S, kc);
        if (!pick) return leave();
        keeperDive = pick;
        if (!(await handoff(`${taker.name} steps up`, `${S}, your penalty`, `Pass the device back to ${S}. The keeper has made their choice.`, 'Take the penalty', sc))) return leave();
        app.hud.el.style.visibility = '';
      }
      const pr = pressureIndex({ round: this.state.kicks[team].length + 1, suddenDeath: this.state.suddenDeath, winIfScore: st.winIfScore, loseIfMiss: st.loseIfMiss, userShooting: userShoots, stakes: this.s.stakes ?? 0, stage: this.s.stage });
      const pressure = pr.p;
      const session = new PenaltySession(w, app.input, app.hud, {
        userRole: userShoots ? 'shooter' : 'keeper',
        shooter: taker, shooterTeam: this.teams()[team], shooterKit: this.kit(team),
        keeperTeam: this.teams()[other], keeperKit: this.teams()[other].gkKit,
        difficulty: d, pressure, decisive: st.decisive, keeperEnabled: true,
        runup: (userShoots && !tp ? Store.profile.runup : (['standard', 'standard', 'long', 'stutter'] as Runup[])[Math.floor(Math.random() * 4)]) as Runup,
        celebration: userShoots && !tp ? Store.profile.celebration : ['fist', 'slide', 'arms'][Math.floor(Math.random() * 3)],
        history: { shooterSides: hist.sides[team], keeperDives: hist.dives[other] },
        replay: Store.settings.replays, intro: walkUp(this.state.kicks[team].length === 0, st.decisive), shooterSide: team, keeperBoost: this.s.keeperBoost, keeperDive,
        mindGames: userShoots && !tp, pressureReason: pr.reason,
        mods: tp ? NEUTRAL_MODS : myMods(),
      });
      app.session = session;
      const res = await Promise.race([session.done, new Promise<null>((r) => (this.abortFn = () => r(null)))]);
      session.dispose();
      app.session = null;
      if (!res || this.aborted) return this.quit();
      hist.sides[team].push(res.shotSide);
      hist.dives[other].push(res.keeperSide);
      const scored = res.outcome === 'goal';
      this.state.record(team, scored);
      this.log.push({ team, taker: taker.name, result: res });
      if (!tp) {
        // keepers everywhere update their file on the player
        if (userShoots && res.placement) { recordShot(Store.scout, res.shotSide, res.placement.y > 1.22, res.glance); Store.save(); }
        this.trackStats(userShoots, res, pressure);
        Missions.record({ type: 'shot', role: userShoots ? 'shooter' : 'keeper', res });
      }
    }
    const winner = this.state.winner()!;
    this.refreshHUD(null);
    await this.finale(winner);
    if (this.aborted) return this.quit();
    app.hud.el.style.display = 'none';
    app.matchActive = false;
    const userWon = winner === this.s.userTeam;
    if (!this.s.twoPlayer) {
      const c = Store.career.stats;
      c.shootoutsPlayed++; if (userWon) { c.shootoutsWon++; practise('CMP', 20); }
      const u = this.s.userTeam, opp = this.teams()[1 - u];
      const mine = this.log.filter((k) => k.team === u), theirs = this.log.filter((k) => k.team !== u);
      Store.logMatch({
        t: Date.now(), mode: this.s.context, title: this.s.title ?? 'Shootout', opp: opp.name, oppBadge: { ...opp.badge },
        us: this.state.score[u], them: this.state.score[1 - u], won: userWon, diff: this.s.difficulty,
        scored: mine.filter((k) => k.result.outcome === 'goal').length, taken: mine.length,
        saves: theirs.filter((k) => k.result.outcome !== 'goal').length, faced: theirs.length,
        fastest: Math.max(0, ...mine.filter((k) => k.result.outcome === 'goal').map((k) => k.result.speedKmh)), kicks: this.log.length,
      });
      Store.save();
      Missions.record({ type: 'shootout', won: userWon, difficulty: this.s.difficulty });
    }
    return { winner, score: this.state.score, log: this.log, userWon, quit: false };
  }

  private quit() {
    const app = this.app;
    app.session?.dispose(); app.session = null;
    app.hud.el.style.display = 'none';
    app.matchActive = false;
    app.engine.timeScale = 1;
    Audio.playMusic('none');
    return null;
  }

  private trackStats(userShoots: boolean, r: PenaltyResult, pressure: number) {
    const c = Store.career.stats;
    practiseKick(r, userShoots, pressure);
    if (userShoots) {
      Store.logShot(r.placement, r.outcome, r.speedKmh, r.timing === 'Perfect');
      c.taken++;
      if (r.outcome === 'goal') { c.scored++; c.streak++; c.bestStreak = Math.max(c.bestStreak, c.streak); if (r.style === 'panenka') c.panenkas++; }
      else { c.streak = 0; if (r.outcome === 'saved') c.savedAgainst++; else c.missed++; if (r.outcome === 'post' || r.outcome === 'crossbar') c.woodwork++; }
    } else {
      c.facedAsKeeper++;
      if (r.outcome !== 'goal') c.savesMade++;
    }
    Store.save();
  }

  private async intro() {
    const app = this.app, w = app.world, [home, away] = this.teams();
    app.hud.hideScore();
    app.hud.hideTaker();
    app.hud.intro(this.s.title ?? 'Penalty Shootout', `${home.name}  vs  ${away.name}`);
    w.stadium?.react(0.6, 0.6, 1, 0);
    Audio.setExcitement(0.6);
    Audio.fanWhistles(8);
    w.taker.model.root.visible = false;
    w.keeper.model.root.visible = false;
    const fly = Store.settings.pace === 'quick' ? 1.6 : 4.6;
    w.director.go('flyover', Shots.dolly(new THREE.Vector3(-30, 26, 48), new THREE.Vector3(-6, 5, 22), new THREE.Vector3(0, 1, 6), fly, 46, 40), 0);
    w.extrasReact(null);
    await this.wait(fly);
    app.hud.intro(null);
    w.taker.model.root.visible = true;
    w.keeper.model.root.visible = true;
    Audio.whistle(true);
  }

  private wait(sec: number) {
    return new Promise<void>((res) => {
      let t = 0;
      const off = this.app.engine.onUpdate((dt) => {
        t += dt;
        if (this.aborted || t >= sec || (t > 0.6 && (this.app.input.clicked || this.app.input.wasPressed('skip')))) { off(); res(); }
      });
    });
  }

  private async finale(winner: 0 | 1) {
    const app = this.app, w = app.world;
    const T = this.teams()[winner];
    const userWon = winner === this.s.userTeam || !!this.s.twoPlayer;
    const title = this.s.twoPlayer ? `${this.s.twoPlayer.names[winner]} wins!` : userWon ? 'Victory!' : 'Defeat';
    app.hud.banner(userWon ? 'goal' : 'miss', title, `${T.name} win ${this.state.score[0]}–${this.state.score[1]} on penalties`);
    w.stadium?.react(winner === 0 ? 1 : 0.05, winner === 1 ? 1 : 0.05, 1, 0);
    w.extrasReact(winner);
    Audio.roar(1.3);
    if (userWon) Audio.playMusic('victory');
    const look = new THREE.Vector3(0, 1.5, 30);
    w.director.go('finale', Shots.orbit(new THREE.Vector3(0, 1, 40), 16, 4, 0.18, 0.4, 44, new THREE.Vector3(0, 0, 0)), 1.4);
    void look;
    await this.wait({ cinematic: 4.5, standard: 4, quick: 3 }[Store.settings.pace]);
    app.hud.clearBanner();
  }
}
