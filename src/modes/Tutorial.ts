import type { App } from '../game/App';
import { h } from '../ui/dom';
import { nav, page } from '../ui/common';
import { runSeries, type SeriesConfig } from './Series';
import type { PenaltyResult } from '../game/PenaltySession';
import { BASE_TEAMS } from '../data/teams';
import { Store } from '../core/Store';
import { Missions } from './Missions';
import { Audio } from '../audio/AudioEngine';

interface Step {
  title: string;
  /** coaching text: [desktop, touch] */
  text: [string, string];
  goal: string;
  ok: (r: PenaltyResult) => boolean;
  /** attempts before we move on anyway */
  max: number;
  cfg: Partial<SeriesConfig>;
}

const K = (k: string) => `<span class="kbd">${k}</span>`;
const STEPS: Step[] = [
  { title: 'Aim and shoot', goal: 'Score one goal',
    text: [`Move the <b>mouse</b> to aim at the goal. <b>Hold</b> click (or ${K('Space')}) to charge and <b>let go</b> while the power bar is in the <b>green zone</b>.`,
      `<b>Drag</b> on the pitch to aim at the goal. <b>Hold SHOOT</b> to charge and <b>let go</b> while the power bar is in the <b>green zone</b>.`],
    ok: (r) => r.outcome === 'goal', max: 8, cfg: { keeperEnabled: false, forcedStyle: 'normal' } },
  { title: 'Pick your spot', goal: 'Hit any target ring',
    text: [`The ring around your aim shows how far the shot can stray: <b>green</b> is accurate, <b>red</b> is risky. Overhitting makes it bigger. Aim for a corner target.`,
      `The ring around your aim shows how far the shot can stray: <b>green</b> is accurate, <b>red</b> is risky. Overhitting makes it bigger. Aim for a corner target.`],
    ok: (r) => (r.targetHit ?? 0) > 0, max: 8,
    cfg: { keeperEnabled: false, forcedStyle: 'normal', targets: () => [{ x: -2.9, y: 1.9, r: 0.55, points: 3 }, { x: 2.9, y: 1.9, r: 0.55, points: 3 }, { x: -2.9, y: 0.5, r: 0.55, points: 2 }, { x: 2.9, y: 0.5, r: 0.55, points: 2 }] } },
  { title: 'Timed finish', goal: 'Get a Good or Perfect timing',
    text: [`After you let go, the player runs up. Press shoot <b>once more</b> right as the boot meets the ball. Perfect timing makes the shot far more accurate.`,
      `After you let go, the player runs up. Tap <b>STRIKE</b> right as the boot meets the ball. Perfect timing makes the shot far more accurate.`],
    ok: (r) => r.timing === 'Perfect' || r.timing === 'Good', max: 8, cfg: { keeperEnabled: false, forcedStyle: 'normal' } },
  { title: 'Curl it', goal: 'Score a curled Finesse shot',
    text: [`Finesse is a side-foot shot that <b>bends</b>. Add curve with ${K('Q')} / ${K('E')} or the mouse wheel, and aim a little wide so it swings back in.`,
      `Finesse is a side-foot shot that <b>bends</b>. Add curve with the <b>◀ ▶</b> buttons, and aim a little wide so it swings back in.`],
    ok: (r) => r.outcome === 'goal', max: 8, cfg: { keeperEnabled: false, forcedStyle: 'placed' } },
  { title: 'Beat the keeper', goal: 'Score past the goalkeeper',
    text: [`Now there's a keeper. Choose a shot type: ${K('1')} Driven, ${K('2')} Power, ${K('3')} Finesse, ${K('4')} Chip, ${K('5')} Panenka. Corners are hardest to reach. Keepers sometimes guess early.`,
      `Now there's a keeper. Choose a shot type with the buttons: Driven, Power, Finesse, Chip or Panenka. Corners are hardest to reach. Keepers sometimes guess early.`],
    ok: (r) => r.outcome === 'goal', max: 8, cfg: { keeperEnabled: true } },
  { title: 'Your turn in goal', goal: 'Stop one penalty',
    text: [`In a shootout you also keep goal. Move along your line with ${K('A')} ${K('D')}. Dive with ${K('←')} ${K('→')} (hold ${K('W')} for the top corners, ${K('S')} for low), ${K('↑')} jumps, or <b>click</b> where to dive. ${K('Space')} stands tall and reacts: good against chips and soft shots. Dive as the ball is struck: too early and the taker may read you.`,
      `In a shootout you also keep goal. <b>Drag</b> to move along your line. <b>Swipe</b> to dive: flat for mid height, angled up for the top corners, down for low; straight up jumps. <b>Tap</b> to stand tall and react: good against chips and soft shots. Dive as the ball is struck: too early and the taker may read you.`],
    ok: (r) => r.outcome !== 'goal', max: 8, cfg: { role: 'keeper', keeperEnabled: true } },
  { title: 'Free kicks', goal: 'Score a free kick',
    text: [`Same controls, but there's a wall. A <b>softer</b> strike rises higher over the wall; <b>full power</b> stays low. Finesse with curve bends it round the end of the wall.`,
      `Same controls, but there's a wall. A <b>softer</b> strike rises higher over the wall; <b>full power</b> stays low. Finesse with curve bends it round the end of the wall.`],
    ok: (r) => r.outcome === 'goal', max: 8, cfg: { keeperEnabled: true, freeKick: () => ({ x: -2, z: 20, wall: 4 }) } },
];

function coach(app: App, i: number, attempt: number, max: number) {
  app.hud.el.querySelector('.coach')?.remove();
  const s = STEPS[i];
  const el = h('div', { class: 'coach' },
    h('div', { class: 'c-step' }, `Tutorial · Step ${i + 1} of ${STEPS.length}`),
    h('div', { class: 'c-t' }, s.title),
    h('div', { class: 'c-b', html: s.text[app.hud.touch ? 1 : 0] }),
    h('div', { class: 'c-goal' }, `Goal: ${s.goal}${attempt > 0 ? ` · Try ${attempt + 1} of ${max}` : ''}`));
  app.hud.el.append(el);
}

export async function runTutorial(app: App) {
  Store.missions.tutorialOffered = true; Store.save();
  for (let i = 0; i < STEPS.length; i++) {
    const s = STEPS[i];
    const res = await runSeries(app, {
      title: 'Tutorial', stadium: 'grand', difficulty: 'beginner', role: 'shooter', kicks: s.max, opponent: BASE_TEAMS[3],
      feedback: false, replays: false, noIntro: true, pressure: 0, trainingKit: true,
      scoreText: (r) => [`${i + 1}/${STEPS.length}`, s.title + (r.length ? ` · ${r.filter(s.ok).length ? 'Done!' : 'Keep going'}` : '')],
      stopWhen: (r) => r.some(s.ok),
      before: (n) => coach(app, i, n, s.max),
      ...s.cfg,
    });
    app.hud.el.querySelector('.coach')?.remove();
    if (!res) { nav.menu(); return; }
  }
  const first = !Store.missions.tutorialDone;
  Store.missions.tutorialDone = true; Store.save();
  Missions.record({ type: 'tutorial' });
  Audio.playMusic('victory');
  app.enterMenuScene();
  const body = h('div', { style: { maxWidth: '620px' } },
    h('div', { class: 'card' },
      h('h3', {}, 'Tutorial complete'),
      h('div', { style: { lineHeight: '1.6', color: '#cfd6e4' } },
        'You know the basics: aiming, power, timing, curl, beating the keeper, saving, and free kicks. ',
        first ? 'Collect your reward in Missions. ' : '',
        'Next: try Quick Play for a full shootout, or Missions for goals to chase.')));
  app.show(page('Training', 'Well Played', body, h('div', { class: 'row', style: { width: '100%' } },
    h('button', { class: 'btn', onclick: () => nav.menu() }, 'Main Menu'), h('div', { class: 'spacer' }),
    h('button', { class: 'btn', onclick: () => nav.missions() }, 'Missions'),
    h('button', { class: 'btn primary', onclick: () => nav.quick() }, 'Quick Play ›'))));
}
