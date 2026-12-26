import type { App } from '../game/App';
import { h, clear } from '../ui/dom';
import { nav, page, backBtn, difficultyPicker, chips } from '../ui/common';
import { runSeries, type SeriesConfig } from './Series';
import type { PenaltyResult, Target } from '../game/PenaltySession';
import type { Difficulty, KeeperPersonality } from '../data/types';
import { BASE_TEAMS } from '../data/teams';
import { Audio } from '../audio/AudioEngine';
import { award } from './progression';
import { STYLES } from '../shooting/ShotModel';
import { rand } from '../utils/math';
import { Store } from '../core/Store';
import { finishHint } from '../core/device';
import { DRILL_DAILY, DRILL_SKILL, SKILL_INFO, drillLeft, practiseDrill, skillSnapshot, type SkillSnap } from './skills';
import { gainsCard } from '../ui/profile';

/** Runs a drill, then pays out XP, coins and skill practice (within the daily limit) and shows the summary. */
async function playDrill(app: App, dr: Drill) {
  const snap = skillSnapshot();
  const res = await runSeries(app, { ...dr.build(d, kp), trainingKit: true });
  if (!res) { nav.training(); return; }
  award(Math.min(150, res.length * 12), Math.min(60, res.length * 5), 0);
  const p = practiseDrill(dr.id, res);
  summary(app, dr, res, snap, p.capped);
}

const goals = (r: PenaltyResult[]) => r.filter((x) => x.outcome === 'goal').length;
const pts = (r: PenaltyResult[]) => r.reduce((s, x) => s + (x.targetHit ?? 0), 0);

interface Drill { id: string; name: string; desc: string; icon: string; build: (d: Difficulty, kp: KeeperPersonality) => SeriesConfig; summary: (r: PenaltyResult[]) => [string, string][]; }

const corner = (): Target[] => [
  { x: -3.1, y: 2.0, r: 0.42, points: 3 }, { x: 3.1, y: 2.0, r: 0.42, points: 3 },
  { x: -3.1, y: 0.45, r: 0.42, points: 2 }, { x: 3.1, y: 0.45, r: 0.42, points: 2 },
  { x: 0, y: 1.7, r: 0.5, points: 1 },
];

export const DRILLS: Drill[] = [
  { id: 'targets', name: 'Target Practice', icon: '◎', desc: 'Ten shots, no keeper. Hit the stationary targets: top corners 3 pts, bottom corners 2, centre 1.',
    build: (d) => ({ title: 'Target Practice', stadium: 'grand', difficulty: d, role: 'shooter', kicks: 10, opponent: BASE_TEAMS[3], keeperEnabled: false, targets: corner, feedback: true, scoreText: (r) => [`${pts(r)} pts`, `Shot ${Math.min(r.length + 1, 10)}/10 · ${goals(r)} on target`] }),
    summary: (r) => [['Points', `${pts(r)} / 30`], ['On target', `${goals(r)}/10`], ['Avg accuracy', avgAcc(r)]] },
  { id: 'keeper', name: 'Goalkeeper Challenge', icon: 'GK', desc: 'Endless practice against a goalkeeper of your chosen personality and difficulty. Exit with Esc.',
    build: (d, kp) => ({ title: 'Keeper Challenge', stadium: 'night', difficulty: d, role: 'shooter', kicks: Infinity, opponent: BASE_TEAMS[0], keeperPersonality: kp, feedback: true, replays: true, scoreText: (r) => [`${goals(r)}/${r.length}`, `vs ${kp} keeper · ${finishHint()}`] }),
    summary: (r) => [['Scored', `${goals(r)}/${r.length}`], ['Conversion', pct(goals(r), r.length)], ['Saved', String(r.filter((x) => x.outcome === 'saved').length)]] },
  { id: 'power', name: 'Power Training', icon: 'PW', desc: 'Eight shots. Only goals over 100 km/h count. Find the edge between pace and control.',
    build: (d) => ({ title: 'Power Training', stadium: 'grand', difficulty: d, role: 'shooter', kicks: 8, opponent: BASE_TEAMS[5], forcedStyle: 'power', feedback: true, scoreText: (r) => [`${r.filter((x) => x.outcome === 'goal' && x.speedKmh >= 100).length} ✓`, `Top speed ${Math.max(0, ...r.map((x) => x.speedKmh))} km/h · Shot ${Math.min(r.length + 1, 8)}/8`] }),
    summary: (r) => [['Power goals (100+)', String(r.filter((x) => x.outcome === 'goal' && x.speedKmh >= 100).length)], ['Top speed', `${Math.max(0, ...r.map((x) => x.speedKmh))} km/h`], ['Over-hit shots', String(r.filter((x) => x.power > STYLES.power.sweet[1]).length)]] },
  { id: 'accuracy', name: 'Accuracy Training', icon: 'AC', desc: 'A small target appears somewhere new each shot. Ten shots, points for every hit.',
    build: (d) => ({ title: 'Accuracy', stadium: 'night', difficulty: d, role: 'shooter', kicks: 10, opponent: BASE_TEAMS[3], keeperEnabled: false, feedback: true, targets: () => [{ x: rand(-3.1, 3.1), y: rand(0.35, 2.05), r: 0.34, points: 1 }], scoreText: (r) => [`${pts(r)}/10`, `Shot ${Math.min(r.length + 1, 10)}/10`] }),
    summary: (r) => [['Targets hit', `${pts(r)}/10`], ['Avg accuracy', avgAcc(r)], ['Avg miss', `${Math.round((r.reduce((s, x) => s + x.error, 0) / Math.max(1, r.length)) * 100)} cm`]] },
  { id: 'curl', name: 'Curled Shots', icon: 'CU', desc: 'Finesse only. Bend it into the top corners with Q/E. Eight shots against a keeper.',
    build: (d) => ({ title: 'Curl Masterclass', stadium: 'grand', difficulty: d, role: 'shooter', kicks: 8, opponent: BASE_TEAMS[2], forcedStyle: 'placed', feedback: true, targets: () => [{ x: -3.0, y: 1.85, r: 0.55, points: 1 }, { x: 3.0, y: 1.85, r: 0.55, points: 1 }], scoreText: (r) => [`${pts(r)} ✓`, `Top-corner curlers · Shot ${Math.min(r.length + 1, 8)}/8`] }),
    summary: (r) => [['Corner curlers', String(pts(r))], ['Goals', `${goals(r)}/${r.length}`]] },
  { id: 'panenka', name: 'Panenka Practice', icon: 'PN', desc: 'Six Panenkas against an aggressive keeper who loves to dive early. Nerve required.',
    build: (d) => ({ title: 'Panenka', stadium: 'street', difficulty: d, role: 'shooter', kicks: 6, opponent: BASE_TEAMS[3], keeperPersonality: 'aggressive', forcedStyle: 'panenka', feedback: true, replays: true, scoreText: (r) => [`${goals(r)}/${r.length}`, `Chip it down the middle · ${Math.min(r.length + 1, 6)}/6`] }),
    summary: (r) => [['Panenkas scored', `${goals(r)}/${r.length}`], ['Caught', String(r.filter((x) => x.caught).length)]] },
  { id: 'timed', name: 'Timed Shooting', icon: '60', desc: 'Sixty seconds on the clock. Score as many as you can against a live keeper.',
    build: (d) => ({ title: 'Timed Shooting', stadium: 'night', difficulty: d, role: 'shooter', kicks: Infinity, timeLimit: 60, opponent: BASE_TEAMS[1], feedback: false, scoreText: (r) => [`${goals(r)}`, `goals from ${r.length} shots`] }),
    summary: (r) => [['Goals', String(goals(r))], ['Shots', String(r.length)], ['Conversion', pct(goals(r), r.length)]] },
  { id: 'gk', name: 'Keeper Practice', icon: '✋', desc: 'Swap roles: face endless penalties from AI takers. Read the run-up and time your dive.',
    build: (d) => ({ title: 'Keeper Practice', stadium: 'grand', difficulty: d, role: 'keeper', kicks: Infinity, opponent: BASE_TEAMS[4], replays: true, scoreText: (r) => [`${r.filter((x) => x.outcome !== 'goal').length}/${r.length}`, `stopped · ${finishHint()}`] }),
    summary: (r) => [['Stopped', `${r.filter((x) => x.outcome !== 'goal').length}/${r.length}`], ['Saves', String(r.filter((x) => x.outcome === 'saved').length)], ['Catches', String(r.filter((x) => x.caught).length)]] },
];
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const avgAcc = (r: PenaltyResult[]) => (r.length ? `${Math.round(r.reduce((s, x) => s + Math.max(0, 100 - x.error * 60), 0) / r.length)}%` : '—');

let d: Difficulty = 'amateur';
let kp: KeeperPersonality = 'technical';
export function trainingScreen(app: App) {
  app.enterMenuScene();
  const list = h('div', { class: 'grid', style: { gridTemplateColumns: '1fr 1fr' } });
  list.append(h('div', { class: `event-card ${Store.missions.tutorialDone ? 'done' : ''}`, style: { gridColumn: '1 / -1' }, onclick: () => { Audio.ui('select'); nav.tutorial(); } },
    h('div', { class: 'ic' }, '?'), h('div', {}, h('div', { class: 't' }, `Tutorial${Store.missions.tutorialDone ? ' ✓' : ''}`), h('div', { class: 'd' }, 'Seven short steps: aiming, power, timing, curl, beating the keeper, saving penalties and free kicks.'))));
  for (const dr of DRILLS) {
    const sk = DRILL_SKILL[dr.id];
    list.append(h('div', { class: 'event-card', onclick: () => { Audio.ui('select'); void playDrill(app, dr); } },
      h('div', { class: 'ic' }, dr.icon), h('div', {}, h('div', { class: 't' }, dr.name), h('div', { class: 'd' }, dr.desc), sk ? h('div', { class: 'dr-skill' }, `Builds ${SKILL_INFO[sk].label}`) : null)));
  }
  const body = h('div', { class: 'grid', style: { gridTemplateColumns: '2fr 1fr', alignItems: 'start' } },
    list,
    h('div', { class: 'grid' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Keeper difficulty'), difficultyPicker(d, (x) => (d = x))),
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Keeper personality (Goalkeeper Challenge)'), chips([{ v: 'technical', label: 'Technical' }, { v: 'aggressive', label: 'Aggressive' }, { v: 'reflex', label: 'Reflex' }, { v: 'unpredictable', label: 'Unpredictable' }], kp, (x) => (kp = x as KeeperPersonality)),
        h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '10px', lineHeight: '1.5' } }, 'Aggressive keepers commit early. Technical keepers read the ball. Reflex keepers react late but fast. Unpredictable keepers bait you by leaving one side open.')),
      h('div', { class: 'card muted', style: { fontSize: '12px', lineHeight: '1.6' } }, `Training earns a little XP and coins, and practice for the skill each drill builds: up to ${DRILL_DAILY} practice a day (${drillLeft()} left today). After every shot you get a breakdown of power, ball speed, accuracy and timing.`)));
  app.show(page('Practice', 'Training', body, h('div', { class: 'row' }, backBtn())));
}

function summary(app: App, dr: Drill, res: PenaltyResult[], snap: SkillSnap, capped: boolean) {
  app.enterMenuScene();
  const rows = dr.summary(res);
  const left = drillLeft();
  const note = capped || !left ? `That is today’s drill practice (${DRILL_DAILY}). Drills build skills again tomorrow; matches build them any time.` : `Drill practice left today: ${left} of ${DRILL_DAILY}.`;
  const body = h('div', { style: { maxWidth: '640px' } }, h('div', { class: 'card' }, h('h3', {}, 'Session Summary'), ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v)))),
    gainsCard(snap, note) ?? h('div', { class: 'card muted', style: { fontSize: '12px', marginTop: '14px' } }, note));
  app.show(page('Training', dr.name, body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(() => nav.training()), h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => { Audio.ui('select'); void playDrill(app, dr); } }, 'Go Again ›'))));
  void clear;
}
