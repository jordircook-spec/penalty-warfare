import type { App } from '../game/App';
import { PenaltySession, type PenaltyResult, type Target } from '../game/PenaltySession';
import type { Difficulty, KeeperPersonality, PlayerDef, ShotStyle, StadiumId, TeamDef } from '../data/types';
import { diff } from '../data/difficulty';
import { recastKeeper } from '../data/keepers';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import type { Runup } from '../player/Taker';
import { userPlayer } from '../game/App';
import { badgeDataURL } from '../ui/badge';
import { h } from '../ui/dom';
import { Missions } from './Missions';
import { myMods } from './skills';

export interface SeriesConfig {
  title: string; stadium: StadiumId; difficulty: Difficulty;
  role: 'shooter' | 'keeper';
  kicks: number;                 // Infinity for endless
  timeLimit?: number;            // seconds (timed drill)
  opponent: TeamDef;             // keeper team (when shooting) or taking team (when keeping)
  keeperPersonality?: KeeperPersonality;
  keeperEnabled?: boolean;
  targets?: (i: number) => Target[] | undefined;
  forcedStyle?: ShotStyle;
  feedback?: boolean;
  /** your player wears the training kit (detailed players) */
  trainingKit?: boolean;
  replays?: boolean;
  pressure?: number;
  keeperBoost?: number;
  /** returns [headline value, sub text] for the HUD panel */
  scoreText: (res: PenaltyResult[]) => [string, string];
  stopWhen?: (res: PenaltyResult[]) => boolean;
  /** Free kick position and wall size for kick i (free-kick modes). */
  freeKick?: (i: number) => { x: number; z: number; wall: number };
  /** Called before each kick (e.g. tutorial coaching) */
  before?: (i: number, res: PenaltyResult[]) => void;
  /** Skip the walk-up intro entirely */
  noIntro?: boolean;
  /** hide Restart in the pause menu (e.g. the tutorial, which is a scripted sequence) */
  noRestart?: boolean;
}

/** Runs a sequence of penalties (career challenges and training drills). Resolves with all results, or null if quit. */
export async function runSeries(app: App, cfg: SeriesConfig): Promise<PenaltyResult[] | null> {
  if (app.matchActive) return null; // double tap on Start / Go Again
  const w = app.world;
  app.menuMode = false; app.matchActive = true;
  let aborted = false; let abortFn: (() => void) | null = null;
  app.onPauseQuit = () => { aborted = true; abortFn?.(); };
  app.restartable = !cfg.noRestart;
  app.pauseTitle = cfg.title;
  app.show(null);
  const me = app.userTeam;
  if (w.stadiumId !== cfg.stadium) {
    app.loading('Loading venue…', 0.4);
    await w.load(cfg.stadium, me, cfg.opponent);
    app.loading(null);
  }
  app.hud.el.style.display = '';
  app.hud.hideTaker();
  const opp: TeamDef = { ...cfg.opponent, keeper: recastKeeper(cfg.opponent.keeper, cfg.keeperPersonality ?? cfg.opponent.keeper.personality) };
  const results: PenaltyResult[] = [];
  let elapsed = 0;
  let timerEl: HTMLElement | null = null;
  let timerOff: (() => void) | null = null;
  let timeUp = false;
  if (cfg.timeLimit) {
    timerEl = h('div', { class: 'display', style: { position: 'absolute', top: '110px', left: '50%', transform: 'translateX(-50%)', fontSize: '44px', fontWeight: '900' } });
    app.hud.el.append(timerEl);
    // real time, but frozen while paused (and while the app is in the background)
    timerOff = app.engine.onUpdate(() => {
      if (app.paused) return;
      elapsed += app.engine.realDt;
      const left = Math.max(0, cfg.timeLimit! - elapsed);
      timerEl!.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      timerEl!.style.color = left < 10 ? 'var(--bad)' : '#fff';
      if (left <= 0) timeUp = true;
    });
  }
  const panel = () => {
    const [v, sub] = cfg.scoreText(results);
    app.hud.setScore({ ...me, short: cfg.title.toUpperCase().slice(0, 18) } as TeamDef, { ...opp, short: v } as TeamDef, 0, 0, [], [], null, false);
    const sb = app.hud.el.querySelector('.scorebug') as HTMLElement;
    sb.innerHTML = '';
    sb.append(h('div', { class: 'sb-main' }, h('div', { class: 'sb-team home', style: { minWidth: '240px', '--hc': '#f5c518' } as any }, cfg.title.toUpperCase(), h('img', { src: badgeDataURL(me.badge, 64) })), h('div', { class: 'sb-score', style: { minWidth: '130px' } }, v)), h('div', { class: 'sb-pens', style: { fontFamily: 'var(--body)', fontSize: '12px', color: '#cfd6e4' } }, sub));
  };
  let i = 0;
  while (i < cfg.kicks && !timeUp && !aborted) {
    panel();
    const shooter: PlayerDef = cfg.role === 'shooter' ? userPlayer() : opp.takers[i % opp.takers.length];
    const session = new PenaltySession(w, app.input, app.hud, {
      userRole: cfg.role, shooter, shooterTeam: cfg.role === 'shooter' ? me : opp, shooterKit: cfg.role === 'shooter' ? me.kit : opp.kit,
      keeperTeam: cfg.role === 'shooter' ? opp : me, keeperKit: cfg.role === 'shooter' ? opp.gkKit : me.gkKit,
      difficulty: diff(cfg.difficulty), pressure: cfg.pressure ?? 0.15, decisive: false, keeperEnabled: cfg.keeperEnabled ?? true,
      runup: (cfg.role === 'shooter' ? Store.profile.runup : 'standard') as Runup, celebration: Store.profile.celebration,
      history: { shooterSides: results.map((r) => r.shotSide), keeperDives: [] },
      replay: cfg.replays ? Store.settings.replays : 'off', intro: i === 0 && !cfg.timeLimit && !cfg.noIntro && !cfg.freeKick && Store.settings.pace !== 'quick', shooterSide: 0, freeKick: cfg.freeKick?.(i),
      targets: cfg.targets?.(i), forcedStyle: cfg.forcedStyle, feedback: cfg.feedback, keeperBoost: cfg.keeperBoost, trainingKit: cfg.trainingKit,
      mods: myMods(),
    });
    app.session = session;
    cfg.before?.(i, results);
    const res = await Promise.race([session.done, new Promise<null>((r) => (abortFn = () => r(null)))]);
    session.dispose(); app.session = null;
    if (!res) break;
    results.push(res);
    Missions.record({ type: 'shot', role: cfg.role, res });
    if (cfg.role === 'shooter') { if (!res.freeKick) Store.logShot(res.placement, res.outcome, res.speedKmh, res.timing === 'Perfect'); const c = Store.career.stats; c.taken++; if (res.outcome === 'goal') { c.scored++; c.streak++; c.bestStreak = Math.max(c.bestStreak, c.streak); } else { c.streak = 0; if (res.outcome === 'saved') c.savedAgainst++; else c.missed++; } Store.save(); }
    i++;
    if (cfg.stopWhen?.(results)) break;
  }
  timerOff?.(); timerEl?.remove();
  app.hud.el.style.display = 'none';
  app.matchActive = false;
  app.engine.timeScale = 1;
  Audio.playMusic('none');
  app.restartable = false;
  if (aborted && app.takeRestart()) return runSeries(app, cfg);
  if (aborted && !cfg.timeLimit && cfg.kicks !== Infinity) return null;
  return results;
}
