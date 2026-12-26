import { h, clear } from './dom';
import { page, backBtn, nav, ask } from './common';
import { badgeDataURL } from './badge';
import { flagDataURL } from './flags';
import type { App } from '../game/App';
import { Store, type SkillId } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { levelFor, POINTS_PER_LEVEL } from '../modes/progression';
import { rankOf } from '../modes/rating';
import { equippedTitle } from '../modes/Season';
import {
  playerCard, skills, SKILL_IDS, SKILL_INFO, SKILL_MAX, costAt, practiceNeed, raise, canRaise, resetSkills, resetCost, spentAny,
  TRAITS, MAX_TRAITS, traitUnlocked, traitNeeds, equippedTraits, toggleTrait, takeCardMoment, TIER_NAMES, DRILL_DAILY, drillLeft,
  skillGains, type SkillSnap,
} from '../modes/skills';

type Tab = 'card' | 'skills' | 'traits' | 'stats';
let tab: Tab = 'card';
const calm = () => document.documentElement.classList.contains('reduce-motion');

/** Your player: the card, skills to train with skill points, traits to equip, and your results. */
export function profileScreen(app: App, open?: Tab) {
  if (open) tab = open;
  app.enterMenuScene('custom');
  app.customiseCamera();
  const P = Store.profile;
  const w = app.world;
  w.taker.model.setLook(P.look);
  w.taker.model.setKit(P.team.kit, P.number, P.team.badge, P.name.split(' ').pop());
  const tabs = h('div', { class: 'chips tab-row', style: { marginBottom: '14px' }, role: 'tablist' });
  const content = h('div');
  const renderTabs = () => {
    clear(tabs);
    const sp = skills().points;
    const list: [Tab, string][] = [['card', 'Card'], ['skills', sp ? `Skills · ${sp} pts` : 'Skills'], ['traits', `Traits ${equippedTraits().length}/${MAX_TRAITS}`], ['stats', 'Stats']];
    for (const [k, l] of list)
      tabs.append(h('div', { class: `chip ${tab === k ? 'on' : ''} ${k === 'skills' && sp ? 'has-pts' : ''}`, role: 'tab', 'aria-selected': String(tab === k), onclick: () => { if (tab === k) return; tab = k; Audio.ui('move'); renderTabs(); render(); } }, l));
  };
  const render = () => {
    clear(content);
    if (tab === 'card') content.append(cardTab());
    else if (tab === 'skills') content.append(skillsTab(() => { renderTabs(); render(); }));
    else if (tab === 'traits') content.append(traitsTab(app, () => { renderTabs(); render(); }));
    else content.append(statsTab());
  };
  renderTabs(); render();
  const body = h('div', { style: { maxWidth: '560px' } }, tabs, content);
  const foot = h('div', { class: 'row' }, backBtn(() => { app.enterMenuScene(); nav.menu(); }), h('div', { class: 'spacer' }),
    h('button', { class: 'btn', onclick: () => { Audio.ui('select'); nav.stats(() => nav.profile()); } }, 'Full stats'),
    h('button', { class: 'btn primary', onclick: () => { Audio.ui('select'); nav.customise(() => nav.profile()); } }, 'Edit player ›'));
  app.show(page('My Player', 'Profile', body, foot, true, true));
}

/** The player card, tier styled, with a glow-up when the rating has risen since you last saw it. */
export function playerCardEl() {
  const P = Store.profile, C = Store.career;
  const card = playerCard(), moment = takeCardMoment();
  const rank = rankOf(C.reputation), lv = levelFor(C.xp), title = equippedTitle();
  const ovr = h('div', { class: 'ovr' }, String(moment && !calm() ? moment.from : card.ovr));
  const el = h('div', { class: `pcard ${card.tier} ${moment ? 'glow-up' : ''}` },
    h('span', { class: 'pc-foil' }),
    h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '14px', position: 'relative' } },
      h('div', {}, ovr, h('div', { class: 'pos' }, 'OVR · PEN')),
      h('div', { style: { flex: 1 } },
        h('div', { class: 'pname' }, P.name),
        title ? h('div', { class: 'pc-title' }, title) : null,
        h('div', { class: 'muted', style: { fontSize: '13px' } }, `#${P.number} · ${P.team.name}`),
        h('div', { class: 'pc-tier' }, `${TIER_NAMES[card.tier]} card`)),
      h('img', { src: P.nation ? flagDataURL(P.nation, 48) : badgeDataURL(P.team.badge, 96), style: { width: P.nation ? '54px' : '48px', borderRadius: '3px' }, alt: '' })),
    h('div', { class: 'attrs' }, ...card.attrs.map((a) => h('div', { class: 'attr', title: `${a.label}: ${a.value}` },
      h('span', { class: 'pos' }, a.id), h('div', { class: 'bar' }, h('i', { style: { width: `${a.value}%` } })), h('b', {}, String(a.value))))),
    h('div', { class: 'rank-row' },
      h('div', { class: 'rank-badge', title: `Rank ${rank.index} of ${rank.of}` }, `${rank.index}/${rank.of}`),
      h('div', { style: { flex: 1 } },
        h('div', { class: 'display', style: { fontSize: '22px', fontWeight: '800' } }, rank.name),
        h('div', { class: 'muted', style: { fontSize: '12px' } }, rank.next ? `${rank.toNext.toLocaleString('en-GB')} reputation to ${rank.next}` : 'Top rank reached'),
        h('div', { class: 'prog' }, h('i', { style: { width: `${Math.round(rank.progress * 100)}%` } })))),
    h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '10px', position: 'relative' } }, `Level ${lv.level} · ${lv.cur.toLocaleString('en-GB')} / ${lv.next.toLocaleString('en-GB')} XP to level ${lv.level + 1}`));
  if (moment) {
    el.append(h('div', { class: 'pc-up', role: 'status' }, moment.newTier ? `${TIER_NAMES[moment.tier]} card!` : `+${moment.to - moment.from} OVR`));
    if (!calm()) countUp(ovr, moment.from, moment.to, 900, 350);
  }
  return el;
}

/** Counts a number up (the glow-up), then pops it. */
export function countUp(el: HTMLElement, from: number, to: number, ms: number, delay = 0) {
  const t0 = performance.now() + delay;
  const step = (now: number) => {
    if (!el.isConnected && now > t0 + 50) return;
    const k = Math.max(0, Math.min(1, (now - t0) / ms));
    el.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step); else { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  };
  requestAnimationFrame(step);
}

function cardTab() {
  const s = skills();
  return h('div', {}, playerCardEl(),
    h('div', { class: 'card', style: { marginTop: '14px' } }, h('h3', {}, 'Card rating over time'), ovrChart(s.hist)),
    s.points ? h('div', { class: 'card nudge', style: { marginTop: '14px' } },
      h('b', {}, `${s.points} skill point${s.points === 1 ? '' : 's'} to spend`),
      h('div', { class: 'muted', style: { fontSize: '13px' } }, 'Open Skills to raise the ratings you want. Each one changes how you shoot or save.')) : null);
}

// ───────────────────────────── skills ─────────────────────────────
function skillsTab(rerender: () => void) {
  const s = skills(), card = playerCard();
  const lv = levelFor(Store.career.xp);
  const cost = resetCost();
  const head = h('div', { class: 'card sk-head' },
    h('div', { class: 'sk-pts' }, h('b', {}, String(s.points)), h('span', {}, `skill point${s.points === 1 ? '' : 's'}`)),
    h('div', { class: 'muted', style: { fontSize: '12.5px', lineHeight: '1.5' } },
      `${POINTS_PER_LEVEL} more at level ${lv.level + 1} (${(lv.next - lv.cur).toLocaleString('en-GB')} XP to go). Practice adds free +1s too: play, and do drills in Training (up to ${DRILL_DAILY} practice a day, ${drillLeft()} left today).`),
    spentAny() ? h('button', { class: 'btn small', onclick: async () => {
      if (cost > Store.career.coins) { Audio.ui('back'); return; }
      const ok = await ask(cost ? `Reset your skill points for ${cost} coins?` : 'Reset your skill points? Your first reset is free.', 'Reset', 'Cancel');
      if (ok && resetSkills()) rerender();
    }, disabled: cost > Store.career.coins ? '' : null, title: 'Take back every +1 bought with points and get the points back. Practice gains stay.' }, cost ? `Reset · ${cost} coins` : 'Reset (free)') : null);
  const rows = SKILL_IDS.map((id) => skillRow(id, card.attrs.find((a) => a.id === id)!.how, rerender));
  return h('div', {}, head, h('div', { class: 'sk-list' }, ...rows),
    h('div', { class: 'muted', style: { fontSize: '12px', lineHeight: '1.55', marginTop: '10px' } },
      'Skill points are earned by levelling up. They are never sold. Your card rating is the average of the six skills, with Finishing counting most. Local 2-player matches ignore skills and traits, so both players are equal.'));
}

function skillRow(id: SkillId, how: string, rerender: () => void) {
  const s = skills(), v = s.val[id], info = SKILL_INFO[id];
  const maxed = v >= SKILL_MAX, need = practiceNeed(v), cost = costAt(v);
  const val = h('b', { class: 'sk-v' }, String(v));
  const btn = h('button', { class: 'btn primary small sk-plus', 'aria-label': `Raise ${info.label} by 1 for ${cost} skill point${cost === 1 ? '' : 's'}`, disabled: canRaise(id) ? null : '', onclick: () => {
    if (!raise(id)) { Audio.ui('back'); return; }
    Audio.ui('select');
    rerender();
  } }, maxed ? 'Max' : h('span', {}, '+1', h('small', {}, `${cost} pt${cost === 1 ? '' : 's'}`)));
  return h('div', { class: 'sk-row' },
    h('div', { class: 'sk-top' },
      h('span', { class: 'sk-id' }, id), h('span', { class: 'sk-name' }, info.label), val, btn),
    h('div', { class: 'sk-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${v}%` } })),
    maxed ? null : h('div', { class: 'sk-prac' }, h('div', { class: 'sk-pbar' }, h('i', { style: { width: `${Math.round((s.xp[id] / need) * 100)}%` } })), h('span', {}, `Practice ${s.xp[id]}/${need} to the next +1`)),
    h('div', { class: 'sk-does' }, info.does),
    h('div', { class: 'sk-how' }, h('span', {}, `Your results: ${how}.`), ' ', h('span', {}, `Builds with: ${info.builds}`)));
}

// ───────────────────────────── traits ─────────────────────────────
function traitsTab(app: App, rerender: () => void) {
  const on = equippedTraits();
  const slots = h('div', { class: 'tr-slots' }, ...Array.from({ length: MAX_TRAITS }, (_, i) => {
    const t = TRAITS.find((x) => x.id === on[i]);
    return h('div', { class: `tr-slot ${t ? 'full' : ''}` }, t ? h('span', { class: 'tr-code' }, t.code) : h('span', { class: 'tr-code empty' }, '+'), h('div', {}, h('b', {}, t ? t.name : 'Empty slot'), h('div', { class: 'muted' }, t ? 'Equipped' : 'Tap a trait below')));
  }));
  const list = h('div', { class: 'tr-list' }, ...TRAITS.map((t) => {
    const open = traitUnlocked(t), eq = on.includes(t.id);
    return h('button', { class: `tr-item ${eq ? 'on' : ''} ${open ? '' : 'locked'}`, 'aria-pressed': String(eq), onclick: () => {
      if (!open) { Audio.ui('back'); app.toast(`${t.name} unlocks at ${traitNeeds(t)}`); return; }
      if (!eq && on.length >= MAX_TRAITS) { Audio.ui('back'); app.toast('Both trait slots are full. Take one off first.'); return; }
      if (toggleTrait(t.id)) { Audio.ui(eq ? 'back' : 'select'); rerender(); }
    } },
      h('span', { class: 'tr-code' }, t.code),
      h('span', { class: 'tr-txt' }, h('b', {}, t.name), h('span', {}, t.desc)),
      h('span', { class: 'tr-state' }, eq ? 'On' : open ? 'Equip' : traitNeeds(t)));
  }));
  return h('div', {}, slots, list,
    h('div', { class: 'muted', style: { fontSize: '12px', lineHeight: '1.55', marginTop: '10px' } },
      'Traits unlock with your level and your rank. Equip two and swap them whenever you like. They work in every single-player mode; local 2-player matches leave them out.'));
}

// ───────────────────────────── stats ─────────────────────────────
function statsTab() {
  const S = Store.career.stats;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const stat = (v: string, l: string, sub = '') => h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l), sub ? h('div', { class: 'st-sub' }, sub) : null);
  const card = playerCard();
  return h('div', {},
    h('div', { class: 'stat-grid pc-stats-grid' },
      stat(`${S.scored}/${S.taken}`, 'Penalties scored', pct(S.scored, S.taken)),
      stat(`${S.shootoutsWon}/${S.shootoutsPlayed}`, 'Shootouts won', pct(S.shootoutsWon, S.shootoutsPlayed)),
      stat(`${S.savesMade}/${S.facedAsKeeper}`, 'Saves as keeper', pct(S.savesMade, S.facedAsKeeper)),
      stat(String(S.bestStreak), 'Best scoring run'),
      stat(Store.records.fastest ? `${Store.records.fastest}` : '–', 'Fastest goal (km/h)'),
      stat(String(S.tournamentWins), 'Cups won')),
    h('div', { class: 'card', style: { marginTop: '14px' } },
      h('h3', {}, 'How your ratings work'),
      h('div', { class: 'muted', style: { fontSize: '12.5px', lineHeight: '1.5' } },
        'Your six skills grow two ways: skill points from levelling up, and practice from playing (goals, saves, Perfect timings) and training drills. Every skill changes something real in a match. What your results show so far: ',
        ...card.attrs.map((a) => h('div', {}, h('b', {}, `${a.label}: `), a.how)))));
}

// ───────────────────────────── rating chart ─────────────────────────────
/**
 * Card rating over time: one line (2px, gold) with a soft wash, the latest value labelled at its end, a
 * crosshair and readout on touch or hover, and every change listed underneath for anyone who cannot use the chart.
 */
export function ovrChart(hist: readonly { t: number; o: number }[]) {
  const W = 320, H = 132, L = 26, R = 30, T = 10, B = 22;
  const NS = 'http://www.w3.org/2000/svg';
  const wrap = h('div', { class: 'ovr-chart' });
  const pts = hist.length ? hist : [{ t: Date.now(), o: playerCard().ovr }];
  const lo = Math.max(40, Math.floor((Math.min(...pts.map((p) => p.o)) - 2) / 5) * 5);
  const hi = Math.min(100, Math.max(lo + 10, Math.ceil((Math.max(...pts.map((p) => p.o)) + 2) / 5) * 5));
  const x = (i: number) => (pts.length === 1 ? L + (W - L - R) / 2 : L + ((W - L - R) * i) / (pts.length - 1));
  const y = (o: number) => T + (H - T - B) * (1 - (o - lo) / (hi - lo));
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  const first = pts[0], last = pts[pts.length - 1], best = Math.max(...pts.map((p) => p.o));
  svg.setAttribute('aria-label', `Card rating: ${first.o} at the start, ${last.o} now, best ${best}.`);
  const el = (tag: string, attrs: Record<string, string | number>, parent: Element = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, String(attrs[k])); parent.append(e); return e; };
  const step = hi - lo > 30 ? 10 : 5;
  for (let v = lo; v <= hi; v += step) {
    el('line', { x1: L, x2: W - R + 6, y1: y(v), y2: y(v), class: 'oc-grid' });
    const t = el('text', { x: L - 6, y: y(v) + 3.5, class: 'oc-tick', 'text-anchor': 'end' }); t.textContent = String(v);
  }
  const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const xl = el('text', { x: x(0), y: H - 5, class: 'oc-tick', 'text-anchor': pts.length === 1 ? 'middle' : 'start' }); xl.textContent = date(first.t);
  if (pts.length > 1) { const xr = el('text', { x: x(pts.length - 1), y: H - 5, class: 'oc-tick', 'text-anchor': 'end' }); xr.textContent = 'Now'; }
  if (pts.length > 1) {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.o).toFixed(1)}`).join('');
    el('path', { d: `${d}L${x(pts.length - 1).toFixed(1)},${H - B}L${x(0).toFixed(1)},${H - B}Z`, class: 'oc-area' });
    el('path', { d, class: 'oc-line' });
  }
  el('circle', { cx: x(pts.length - 1), cy: y(last.o), r: 4, class: 'oc-dot' });
  const endLabel = el('text', { x: x(pts.length - 1) + 8, y: y(last.o) + 4, class: 'oc-end' }); endLabel.textContent = String(last.o);
  // crosshair + readout
  const cross = el('line', { x1: 0, x2: 0, y1: T, y2: H - B, class: 'oc-cross', visibility: 'hidden' });
  const hot = el('circle', { cx: 0, cy: 0, r: 4, class: 'oc-dot', visibility: 'hidden' });
  const tip = h('div', { class: 'oc-tip', hidden: '' });
  const show = (cx: number) => {
    const box = svg.getBoundingClientRect();
    const vx = ((cx - box.left) / box.width) * W;
    let i = 0; for (let k = 1; k < pts.length; k++) if (Math.abs(x(k) - vx) < Math.abs(x(i) - vx)) i = k;
    cross.setAttribute('x1', String(x(i))); cross.setAttribute('x2', String(x(i))); cross.setAttribute('visibility', 'visible');
    hot.setAttribute('cx', String(x(i))); hot.setAttribute('cy', String(y(pts[i].o))); hot.setAttribute('visibility', 'visible');
    tip.hidden = false;
    clear(tip); tip.append(h('b', {}, String(pts[i].o)), h('span', {}, ` OVR · ${date(pts[i].t)}`));
    tip.style.left = `${(x(i) / W) * 100}%`;
  };
  const hide = () => { cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', (e) => show(e.clientX));
  svg.addEventListener('pointerdown', (e) => show(e.clientX));
  svg.addEventListener('pointerleave', hide);
  wrap.append(svg, tip);
  if (pts.length === 1) wrap.append(h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '6px' } }, 'Your card’s story starts here. Spend skill points and practise, and watch it climb.'));
  else {
    const rows = [...pts].reverse().slice(0, 30).map((p, i, a) => {
      const prev = a[i + 1];
      return h('div', { class: 'kv' }, h('span', {}, date(p.t)), h('b', {}, prev ? `${p.o} (${p.o > prev.o ? '+' : ''}${p.o - prev.o})` : `${p.o} (start)`));
    });
    wrap.append(h('details', { class: 'oc-table' }, h('summary', {}, 'Show every change'), ...rows));
  }
  return wrap;
}

// ───────────────────────────── after a match or drill ─────────────────────────────
/** What a match or drill did for your skills: +1s, practice, new skill points and the card rating. Null if nothing changed. */
export function gainsCard(snap: SkillSnap, note?: string) {
  const s = skills(), gains = skillGains(snap), moment = takeCardMoment();
  const newPts = s.points - snap.points;
  if (!gains.length && !moment && newPts <= 0 && !note) return null;
  const ovrEl = moment ? h('b', { class: 'g-ovr' }, String(calm() ? moment.to : moment.from)) : null;
  const card = h('div', { class: 'card gains' },
    h('h3', {}, 'Your player'),
    moment ? h('div', { class: 'g-card' }, h('span', {}, 'Card rating'), ovrEl, h('span', { class: 'g-tag' }, moment.newTier ? `${TIER_NAMES[moment.tier]} card!` : `+${moment.to - moment.from}`)) : null,
    newPts > 0 ? h('div', { class: 'gain' }, h('span', { class: 'sk-id pts' }, 'SP'), h('span', {}, 'Skill points to spend'), h('span', { class: 'spacer' }), h('b', { class: 'up' }, `+${newPts}`)) : null,
    ...gains.map((g) => h('div', { class: 'gain' },
      h('span', { class: 'sk-id' }, g.id), h('span', {}, SKILL_INFO[g.id].label), h('span', { class: 'spacer' }),
      g.ups ? h('b', { class: 'up' }, `${snap.val[g.id]} → ${s.val[g.id]}`)
        : h('span', { class: 'muted' }, `practice ${s.xp[g.id]}/${practiceNeed(s.val[g.id])}`))),
    note ? h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '8px', lineHeight: '1.45' } }, note) : null);
  if (moment && ovrEl && !calm()) countUp(ovrEl, moment.from, moment.to, 900, 500);
  return card;
}
