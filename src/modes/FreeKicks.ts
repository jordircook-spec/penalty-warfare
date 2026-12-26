import type { App } from '../game/App';
import { h } from '../ui/dom';
import { nav, page, backBtn, difficultyPicker, chips } from '../ui/common';
import { runSeries, type SeriesConfig } from './Series';
import type { PenaltyResult } from '../game/PenaltySession';
import type { Difficulty } from '../data/types';
import { BASE_TEAMS } from '../data/teams';
import { Audio } from '../audio/AudioEngine';
import { Store } from '../core/Store';
import { finishHint } from '../core/device';
import { award } from './progression';

export interface FKSpot { id: string; name: string; x: number; z: number; wall: number; }
/** Positions are metres from the centre of the goal line (z = distance out, x = left/right). All outside the box. */
export const FK_SPOTS: FKSpot[] = [
  { id: 'central', name: 'Central · 20 m', x: 0, z: 20, wall: 5 },
  { id: 'edge', name: 'Edge of the box · 18 m', x: -3, z: 18, wall: 5 },
  { id: 'leftc', name: 'Left of centre · 22 m', x: -6, z: 21, wall: 4 },
  { id: 'rightc', name: 'Right of centre · 21 m', x: 6.5, z: 20, wall: 4 },
  { id: 'long', name: 'Long range · 28 m', x: 1.5, z: 27.5, wall: 4 },
  { id: 'wideL', name: 'Wide left · 22 m', x: -13, z: 18, wall: 3 },
  { id: 'wideR', name: 'Wide right · 22 m', x: 12, z: 19, wall: 3 },
];
const CHALLENGE = ['central', 'leftc', 'rightc', 'edge', 'long', 'wideL', 'central', 'rightc', 'wideR', 'long'].map((id) => FK_SPOTS.find((s) => s.id === id)!);

/** Challenge scoring: goal 3, +2 in a top corner, woodwork 1. */
export function fkPoints(r: PenaltyResult) {
  if (r.outcome === 'goal') return 3 + (r.placement && r.placement.y > 1.6 && Math.abs(r.placement.x) > 2.3 ? 2 : 0);
  return r.outcome === 'post' || r.outcome === 'crossbar' ? 1 : 0;
}
const total = (res: PenaltyResult[]) => res.reduce((s, r) => s + fkPoints(r), 0);
const goals = (res: PenaltyResult[]) => res.filter((r) => r.outcome === 'goal').length;

let d: Difficulty = 'amateur';
let spotId = 'central';

function challenge(): SeriesConfig {
  return {
    title: 'Free Kick Challenge', stadium: 'grand', difficulty: d, role: 'shooter', kicks: CHALLENGE.length, opponent: BASE_TEAMS[2], feedback: true, replays: true,
    freeKick: (i) => CHALLENGE[i % CHALLENGE.length],
    scoreText: (r) => [`${total(r)} pts`, `Kick ${Math.min(r.length + 1, CHALLENGE.length)}/${CHALLENGE.length} · ${CHALLENGE[Math.min(r.length, CHALLENGE.length - 1)].name}`],
  };
}
function practice(): SeriesConfig {
  const s = FK_SPOTS.find((x) => x.id === spotId)!;
  return {
    title: 'Free Kick Practice', stadium: 'grand', difficulty: d, role: 'shooter', kicks: Infinity, opponent: BASE_TEAMS[4], feedback: true, replays: true,
    freeKick: () => s,
    scoreText: (r) => [`${goals(r)}/${r.length}`, `${s.name} · ${finishHint()}`],
  };
}

export function freeKicksScreen(app: App) {
  app.enterMenuScene();
  const best = Store.missions.progress['best_fk_challenge'] ?? 0;
  const card = (icon: string, title: string, desc: string, go: () => void) => h('div', { class: 'event-card', onclick: () => { Audio.ui('select'); go(); } }, h('div', { class: 'ic' }, icon), h('div', {}, h('div', { class: 't' }, title), h('div', { class: 'd' }, desc)));
  const body = h('div', { class: 'grid', style: { gridTemplateColumns: '2fr 1fr', alignItems: 'start' } },
    h('div', { class: 'grid' },
      card('FK', 'Free Kick Challenge', `Ten free kicks from all over the pitch against a wall and a keeper. Goal 3 pts, top corner +2, woodwork 1. Best: ${best} / 50.`, async () => {
        const res = await runSeries(app, challenge());
        if (!res) return freeKicksScreen(app);
        summary(app, 'Free Kick Challenge', res, challengeRows, challenge);
      }),
      card('◎', 'Practice a Spot', 'Endless free kicks from the spot you pick on the right. Press Esc (or ⏸) to finish.', async () => {
        const res = await runSeries(app, practice());
        if (!res || !res.length) return freeKicksScreen(app);
        summary(app, 'Free Kick Practice', res, practiceRows, practice);
      }),
      h('div', { class: 'card muted', style: { fontSize: '13px', lineHeight: '1.6' } },
        h('b', { style: { color: '#fff' } }, 'How to beat the wall: '),
        'aim and charge the same way as a penalty. A softer strike rises higher over the wall but gives the keeper more time; full power stays low and fast. Finesse (3) with curve (Q/E or ◀ ▶) bends the ball round the end of the wall.')),
    h('div', { class: 'grid' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Keeper difficulty'), difficultyPicker(d, (x) => (d = x))),
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Practice spot'), chips(FK_SPOTS.map((s) => ({ v: s.id, label: s.name })), spotId, (v) => (spotId = v)))));
  app.show(page('Set Pieces', 'Free Kicks', body, h('div', { class: 'row' }, backBtn())));
}

function challengeRows(res: PenaltyResult[]): [string, string][] {
  const pts = total(res), best = Store.missions.progress['best_fk_challenge'] ?? 0;
  if (pts > best) { Store.missions.progress['best_fk_challenge'] = pts; Store.save(); }
  award(40 + pts * 6, 20 + pts * 3, pts);
  return [['Points', `${pts} / 50${pts > best ? '  · New best!' : ''}`], ['Goals', `${goals(res)}/${res.length}`], ['Into the wall', String(res.filter((r) => r.blocked).length)], ['Saved', String(res.filter((r) => r.outcome === 'saved' && !r.blocked).length)]];
}
function practiceRows(res: PenaltyResult[]): [string, string][] {
  award(Math.min(120, res.length * 8), Math.min(50, res.length * 4), 0);
  return [['Scored', `${goals(res)}/${res.length}`], ['Into the wall', String(res.filter((r) => r.blocked).length)], ['Top-corner goals', String(res.filter((r) => fkPoints(r) === 5).length)]];
}

function summary(app: App, title: string, res: PenaltyResult[], rowsFn: (r: PenaltyResult[]) => [string, string][], again: () => SeriesConfig) {
  app.enterMenuScene();
  const rows = rowsFn(res);
  const body = h('div', { style: { maxWidth: '640px' } }, h('div', { class: 'card' }, h('h3', {}, 'Session Summary'), ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v)))));
  app.show(page('Free Kicks', title, body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(() => nav.freeKicks()), h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: async () => { const r = await runSeries(app, again()); if (r && r.length) summary(app, title, r, rowsFn, again); else nav.freeKicks(); } }, 'Go Again ›'))));
}
