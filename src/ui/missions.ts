import type { App } from '../game/App';
import { h, clear } from './dom';
import { page, backBtn } from './common';
import { MISSIONS, Missions, type Mission } from '../modes/Missions';
import { Audio } from '../audio/AudioEngine';

export function missionsScreen(app: App) {
  app.enterMenuScene();
  const body = h('div', {});
  const render = () => {
    clear(body);
    const done = MISSIONS.filter((m) => Missions.isDone(m)).length;
    const ready = MISSIONS.filter((m) => Missions.isDone(m) && !Missions.isClaimed(m));
    body.append(h('div', { class: 'row wrap', style: { margin: '0 0 14px' } },
      h('div', { class: 'muted', style: { fontSize: '14px', flex: '1', minWidth: '220px' } }, `${done} of ${MISSIONS.length} complete · Missions track your progress in every mode. Collect the reward when one is done.`),
      ready.length > 1 ? h('button', { class: 'btn primary small', onclick: () => {
        let coins = 0, xp = 0, lvl = 0;
        for (const m of ready) { const r = Missions.claim(m); if (r) { coins += m.coins; xp += m.xp; if (r.levelUp) lvl = r.level; } }
        Audio.ui('select'); app.toast(`+${coins} coins · +${xp} XP${lvl ? ` · Level ${lvl}!` : ''}`); render();
      } }, `Collect all (${ready.length})`) : null));
    const groups = [...new Set(MISSIONS.map((m) => m.group))];
    const grid = h('div', { class: 'grid mission-groups' });
    // ready to collect first, then in progress, then finished
    const rank = (m: Mission) => (Missions.isClaimed(m) ? 2 : Missions.isDone(m) ? 0 : 1);
    for (const g of groups) {
      const col = h('div', { class: 'card' }, h('h3', {}, g));
      for (const m of MISSIONS.filter((x) => x.group === g).sort((a, b) => rank(a) - rank(b))) col.append(row(m));
      grid.append(col);
    }
    body.append(grid);
  };
  const row = (m: Mission) => {
    const p = Missions.progress(m), isDone = Missions.isDone(m), claimed = Missions.isClaimed(m);
    return h('div', { class: `mission ${isDone ? 'done' : ''} ${claimed ? 'claimed' : ''}` },
      h('div', { class: 'mi-main' },
        h('div', { class: 'mi-t' }, m.title),
        h('div', { class: 'mi-d' }, m.desc),
        h('div', { class: 'mi-bar' }, h('span', { style: { width: `${(p / m.target) * 100}%` } })),
        h('div', { class: 'mi-p' }, `${p} / ${m.target} · ${m.coins} coins · ${m.xp} XP`)),
      claimed ? h('div', { class: 'mi-ok' }, '✓')
        : isDone ? h('button', { class: 'btn primary small', onclick: () => { const r = Missions.claim(m); Audio.ui('select'); if (r) app.toast(`+${m.coins} coins · +${m.xp} XP${r.levelUp ? ` · Level ${r.level}!` : ''}`); render(); } }, 'Collect')
        : null);
  };
  render();
  app.show(page('Goals', 'Missions', body, h('div', { class: 'row' }, backBtn())));
}
