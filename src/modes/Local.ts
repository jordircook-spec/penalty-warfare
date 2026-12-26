import type { App } from '../game/App';
import { h } from '../ui/dom';
import { nav, page, backBtn, stadiumPicker, teamPicker, chips, resolveKits } from '../ui/common';
import { runMatch } from '../ui/screens';
import type { MatchSetup } from '../game/Match';
import type { StadiumId } from '../data/types';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';

const KEY = 'penalty-kings-2p';
interface Last { n1: string; n2: string; t1: string; t2: string; stadium: StadiumId; }
const load = (): Partial<Last> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };

/** 2 players, 1 device: pass-and-play penalty shootout. */
export function localSetup(app: App) {
  app.enterMenuScene();
  const teams = app.allTeams, last = load();
  const has = (id?: string) => !!id && teams.some((t) => t.id === id);
  let t1 = has(last.t1) ? last.t1! : teams[0].id;
  let t2 = has(last.t2) && last.t2 !== t1 ? last.t2! : teams.find((t) => t.id !== t1 && t.id !== 'user')!.id;
  let stadium: StadiumId = last.stadium ?? 'grand';
  let first: 'toss' | '1' | '2' = 'toss';
  const name = (v: string, ph: string) => h('input', { type: 'text', value: v, placeholder: ph, maxlength: '14' }) as HTMLInputElement;
  const n1 = name(last.n1 ?? Store.profile.name.split(' ').pop() ?? 'Player 1', 'Player 1');
  const n2 = name(last.n2 ?? 'Player 2', 'Player 2');
  const p2 = teamPicker(teams, t2, (id) => { t2 = id; p1.render(); }, () => t1);
  const p1 = teamPicker(teams, t1, (id) => { t1 = id; p2.render(); }, () => t2);
  const col = (label: string, inp: HTMLInputElement, picker: { el: HTMLElement }) =>
    h('div', { class: 'card' }, h('h3', {}, label), h('div', { class: 'label' }, 'Name'), inp, h('div', { class: 'label', style: { marginTop: '12px' } }, 'Team'), h('div', { class: 'local-teams' }, picker.el));
  const body = h('div', { class: 'grid qp-grid', style: { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,0.9fr)', alignItems: 'start' } },
    col('Player 1', n1, p1), col('Player 2', n2, p2),
    h('div', { class: 'grid' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Stadium'), stadiumPicker(stadium, (s) => (stadium = s)),
        h('div', { class: 'label', style: { marginTop: '14px' } }, 'Shoots first'),
        chips([{ v: 'toss', label: 'Coin toss' }, { v: '1', label: 'Player 1' }, { v: '2', label: 'Player 2' }], first, (v) => (first = v))),
      h('div', { class: 'card muted', style: { fontSize: '13px', lineHeight: '1.55' } },
        h('b', { style: { color: '#fff' } }, 'How it works. '),
        'Best of 5 penalties each, then sudden death. Before every kick, the player in goal secretly picks where to dive while the shooter looks away. Then pass the device back and the shooter takes a normal penalty: aim, power and timing all count.')));
  const play = h('button', { class: 'btn primary', onclick: async () => {
    Audio.ui('select');
    const names: [string, string] = [n1.value.trim() || 'Player 1', n2.value.trim() || 'Player 2'];
    if (names[0] === names[1]) { names[0] += ' (1)'; names[1] += ' (2)'; }
    try { localStorage.setItem(KEY, JSON.stringify({ n1: n1.value, n2: n2.value, t1, t2, stadium })); } catch { /* private mode */ }
    const H = teams.find((t) => t.id === t1)!, A = teams.find((t) => t.id === t2)!;
    const kits = resolveKits(H, A, 'home', 'auto');
    const f = first === 'toss' ? (Math.random() < 0.5 ? 0 : 1) : first === '1' ? 0 : 1;
    const setup: MatchSetup = { home: H, away: A, ...kits, stadium, difficulty: 'professional', userTeam: 0, first: f, context: 'quick', title: `${names[0]} vs ${names[1]}`, twoPlayer: { names } };
    if (first === 'toss') app.toast(`Coin toss: ${names[f]} shoots first`);
    await runMatch(app, setup, () => nav.local());
  } }, 'Kick Off ›');
  app.show(page('Multiplayer', '2 Players · 1 Device', body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(), h('div', { class: 'spacer' }), play)));
}
