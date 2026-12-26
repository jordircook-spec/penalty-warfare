import { h } from './dom';
import { page, backBtn } from './common';
import { badgeDataURL } from './badge';
import type { App } from '../game/App';
import { Store, type ShotDot } from '../core/Store';
import { tendency, glanceReputation, weight } from '../ai/Scouting';
import { DIFFICULTIES } from '../data/difficulty';
import { GOAL } from '../physics/constants';
import { withTabs } from './tabs';

const SVGNS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};
const KIND: Record<ShotDot['o'], { label: string; color: string }> = {
  g: { label: 'Goal', color: 'var(--good)' },
  s: { label: 'Saved', color: 'var(--accent)' },
  w: { label: 'Woodwork', color: 'var(--warn)' },
  m: { label: 'Missed', color: 'var(--bad)' },
};

/** The goal from the penalty spot, with a marker where each shot crossed the line. Shapes differ as well as colours. */
export function shotMap(dots: ShotDot[], opts: { legend?: boolean; numbered?: boolean } = {}) {
  const W = 5.1, top = 3.4;
  const root = svg('svg', { viewBox: `${-W} ${-0.1} ${W * 2} ${top + 0.2}`, class: 'shotmap', role: 'img', 'aria-label': `Shot map of ${dots.length} penalties` });
  const Y = (y: number) => top - y;
  // net
  const net = svg('g', { class: 'sm-net' });
  for (let x = -GOAL.halfWidth; x <= GOAL.halfWidth + 1e-3; x += GOAL.halfWidth / 6) net.append(svg('line', { x1: x, y1: Y(0), x2: x, y2: Y(GOAL.height) }));
  for (let y = 0; y <= GOAL.height + 1e-3; y += GOAL.height / 4) net.append(svg('line', { x1: -GOAL.halfWidth, y1: Y(y), x2: GOAL.halfWidth, y2: Y(y) }));
  root.append(svg('rect', { x: -GOAL.halfWidth, y: Y(GOAL.height), width: GOAL.halfWidth * 2, height: GOAL.height, class: 'sm-mouth' }), net);
  root.append(svg('line', { x1: -W, y1: Y(0), x2: W, y2: Y(0), class: 'sm-ground' }));
  root.append(svg('path', { d: `M${-GOAL.halfWidth} ${Y(0)} V${Y(GOAL.height)} H${GOAL.halfWidth} V${Y(0)}`, class: 'sm-frame' }));
  // markers, oldest underneath
  const r = 0.13;
  [...dots].reverse().forEach((d, i) => {
    const x = Math.max(-W + r, Math.min(W - r, d.x)), y = Y(Math.max(r, Math.min(top - r, d.y)));
    const style = `fill:${KIND[d.o].color};stroke:${KIND[d.o].color}`;
    let m: SVGElement;
    if (d.o === 'g') m = svg('circle', { cx: x, cy: y, r, style });
    else if (d.o === 's') m = svg('rect', { x: x - r * 0.85, y: y - r * 0.85, width: r * 1.7, height: r * 1.7, style });
    else if (d.o === 'w') m = svg('path', { d: `M${x} ${y - r * 1.1} L${x + r * 1.05} ${y + r * 0.8} L${x - r * 1.05} ${y + r * 0.8} Z`, style });
    else m = svg('path', { d: `M${x - r} ${y - r} L${x + r} ${y + r} M${x + r} ${y - r} L${x - r} ${y + r}`, style: `${style};fill:none;stroke-width:.07` });
    m.setAttribute('class', 'sm-dot');
    root.append(m);
    if (opts.numbered) { const t = svg('text', { x, y: y + 0.045, class: 'sm-num' }); t.textContent = String(i + 1); root.append(t); }
  });
  const wrap = h('div', { class: 'shotmap-wrap' }, root as unknown as HTMLElement);
  if (opts.legend !== false) {
    const count = (o: ShotDot['o']) => dots.filter((d) => d.o === o).length;
    wrap.append(h('div', { class: 'sm-legend' }, ...(['g', 's', 'w', 'm'] as const).map((o) => h('span', {}, h('i', { class: `sm-k sm-k-${o}`, style: { color: KIND[o].color } }), `${KIND[o].label} ${count(o)}`))));
  }
  return wrap;
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
function when(t: number) {
  const d = new Date(t), now = new Date();
  const same = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (same) return `Today ${time}`;
  if (d.toDateString() === y.toDateString()) return `Yesterday ${time}`;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** `tab`: opened from the Records tab, so the tab bar shows. */
export function statsScreen(app: App, back: () => void, tab = false) {
  const c = Store.career.stats, R = Store.records, H = Store.data.history;
  const stat = (v: string, l: string, sub = '') => h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l), sub ? h('div', { class: 'st-sub' }, sub) : null);
  const overview = h('div', { class: 'stat-grid stats-top' },
    stat(`${c.scored}/${c.taken}`, 'Penalties scored', pct(c.scored, c.taken)),
    stat(`${c.shootoutsWon}/${c.shootoutsPlayed}`, 'Shootouts won', pct(c.shootoutsWon, c.shootoutsPlayed)),
    stat(`${c.savesMade}/${c.facedAsKeeper}`, 'Saves as keeper', pct(c.savesMade, c.facedAsKeeper)),
    stat(String(c.bestStreak), 'Best scoring run', c.streak ? `${c.streak} in a row now` : ''));

  // the keepers' file, in plain words
  const t = tendency(Store.scout), rep = glanceReputation(Store.scout);
  const read = weight(Store.scout) < 0.5
    ? 'Keepers have no file on you yet. Take some penalties.'
    : `Keepers expect you to go left ${Math.round(t.pl * 100)}% · middle ${Math.round(t.pc * 100)}% · right ${Math.round(t.pr * 100)}%, and high ${Math.round(t.ph * 100)}% of the time.`;
  const eyes = { unknown: 'They haven’t worked out your eyes yet.', honest: 'They think your eyes give your side away.', bluffer: 'They think you bluff with your eyes.', mixed: 'They can’t read your eyes: you mix it up.' }[rep];
  const dots = Store.data.shotMap;
  const mapCard = h('div', { class: 'card' }, h('h3', {}, 'Shot map'),
    dots.length ? shotMap(dots) : h('div', { class: 'muted', style: { padding: '24px 0', textAlign: 'center' } }, 'Your penalties will appear here.'),
    h('div', { class: 'set-desc' }, `${dots.length ? `Your last ${dots.length} penalties, from the spot. ` : ''}${read} ${eyes}`));

  const recs = h('div', { class: 'card' }, h('h3', {}, 'Records'),
    ...([
      ['Fastest goal', R.fastest ? `${R.fastest} km/h` : '–'],
      ['Biggest shootout win', R.biggestWin ? `+${R.biggestWin}` : '–'],
      ['Most saves in a shootout', R.mostSaves ? String(R.mostSaves) : '–'],
      ['Longest shootout', R.longest ? `${R.longest} kicks` : '–'],
      ['Perfect timings', String(R.perfectTimings)],
      ['Tournaments won', String(c.tournamentWins)],
      ['Panenkas scored', String(c.panenkas)],
      ['Woodwork', String(c.woodwork)],
    ] as [string, string][]).map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v))));

  const diffName = (d: string) => DIFFICULTIES.find((x) => x.id === d)?.label ?? d;
  const recent = h('div', { class: 'card' }, h('h3', {}, 'Recent matches'),
    H.length ? h('div', { class: 'hist' }, ...H.slice(0, 15).map((m) => h('div', { class: 'hist-row' },
      h('span', { class: `hist-wl ${m.won ? 'w' : 'l'}` }, m.won ? 'W' : 'L'),
      h('img', { src: badgeDataURL(m.oppBadge, 40), alt: '' }),
      h('div', { class: 'hist-main' }, h('b', {}, `vs ${m.opp}`), h('span', { class: 'muted' }, `${m.title} · ${diffName(m.diff)} · ${when(m.t)}`)),
      h('span', { class: 'hist-sc' }, `${m.us}–${m.them}`))))
      : h('div', { class: 'muted', style: { padding: '12px 0' } }, 'No shootouts yet. Your last 30 are kept here.'));

  const body = h('div', { class: 'stats-page' }, overview, h('div', { class: 'grid stats-grid' }, mapCard, h('div', { class: 'grid' }, recs, recent)));
  const pg = page(Store.profile.name, tab ? 'Records' : 'Stats & Records', body, h('div', { class: 'row' }, backBtn(back)));
  app.show(tab ? withTabs(pg, 'records') : pg);
}
