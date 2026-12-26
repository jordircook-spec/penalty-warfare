/**
 * The main menu hub. Your player stands in the stadium as the centrepiece (tap him to celebrate, drag to turn the
 * camera), next to a big Play card and a tile for every mode. Every figure on a tile comes from the save (your last
 * Quick Play setup, season tier and time left, missions done, the cup in progress, career events): nothing is
 * invented. Tiles are real buttons, so the keyboard and gamepad reach them through menuNav like before.
 */
import { h } from './dom';
import { badgeDataURL } from './badge';
import { logo } from './logo';
import { ask, nav } from './common';
import { flagDataURL } from './flags';
import type { App } from '../game/App';
import type { TeamDef } from '../data/types';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { haptic } from '../core/native';
import { Missions, MISSIONS } from '../modes/Missions';
import { levelFor } from '../modes/progression';
import { Season, TIERS, SP_PER_TIER, equippedFrame, equippedTitle, timeLeft } from '../modes/Season';
import { rankOf } from '../modes/rating';
import { playerCard, skills, takeCardMoment, TIER_NAMES } from '../modes/skills';
import { countUp } from './profile';
import { EVENTS } from '../modes/Career';
import { ROUND_NAMES } from '../modes/Tournament';
import { DIFFICULTIES } from '../data/difficulty';

// ── original line icons (24×24) ──
const line = (body: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const HUB_ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.4v13.2c0 .7.8 1.1 1.4.7l10.2-6.6c.5-.3.5-1.1 0-1.4L9.9 4.7c-.6-.4-1.4 0-1.4.7z" fill="currentColor"/></svg>',
  crown: line('<path d="M3.5 8.5l4.3 3.7L12 5l4.2 7.2 4.3-3.7-1.9 9.5H5.4z"/><path d="M5.5 21h13"/>'),
  duo: line('<circle cx="8.5" cy="7.5" r="3"/><path d="M3 20c0-3.6 2.5-6 5.5-6s5.5 2.4 5.5 6"/><circle cx="16.5" cy="8.5" r="2.5"/><path d="M16 14.1c2.9.2 5 2.4 5 5.9"/>'),
  curl: line('<path d="M3 17.5C5.6 9.8 10.8 6.2 18.5 5.8"/><path d="M15.7 3.4l3 2.4-2.6 3"/><circle cx="9" cy="15" r="1.3"/><circle cx="12.5" cy="15" r="1.3"/><circle cx="16" cy="15" r="1.3"/><path d="M9 17.4v3.4M12.5 17.4v3.4M16 17.4v3.4"/>'),
  trophy: line('<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.8a3 3 0 0 0 3.3 4.2M16.5 6h2.7a3 3 0 0 1-3.3 4.2"/><path d="M12 13v3.5M8.5 20.5h7M9.6 20.5c0-2.2 1.1-4 2.4-4s2.4 1.8 2.4 4"/>'),
  rise: line('<path d="M3 20.5h4.5V16H12v-4.5h4.5V7H21"/><path d="M17.2 2.3l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L14.3 4.4l2-.3z" fill="currentColor" stroke="none"/>'),
  cone: line('<path d="M10.3 3.5h3.4l4.9 15H5.4z"/><path d="M3 20.5h18"/><path d="M8.6 10h6.8M7.3 14h9.4"/>'),
  gear: line('<circle cx="12" cy="12" r="6.3"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.8 1.8M16.8 16.8l1.8 1.8M5.4 18.6l1.8-1.8M16.8 7.2l1.8-1.8"/>'),
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#f5c518"/><circle cx="12" cy="12" r="9.4" fill="none" stroke="#fff3b0" stroke-opacity=".7" stroke-width="1"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="#a87400" stroke-width="1.6"/><path d="M12 8.9v6.2" stroke="#a87400" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

/** "#ff2bd6" → "255,43,214" for rgba(var(--ac), a) */
export function rgbOf(hex: string) {
  let x = hex.replace('#', '');
  if (x.length === 3) x = [...x].map((c) => c + c).join('');
  const n = parseInt(x.slice(0, 6), 16) || 0;
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
const teamImg = (t: TeamDef) => (t.id === 'user' ? (t.nation ? flagDataURL(t.nation, 36) : badgeDataURL(t.badge, 64)) : flagDataURL(t.id, 36));
/** a progress ring: an SVG with a track and a fill for frac (0..1) */
const ring = (frac: number, r = 17) => {
  const len = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="bg" cx="20" cy="20" r="${r}"/><circle class="fg" cx="20" cy="20" r="${r}" stroke-dasharray="${len.toFixed(2)}" stroke-dashoffset="${(len * (1 - f)).toFixed(2)}"/></svg>`;
};
const ago = (t: number) => {
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

// ── tap your player: the hint shows until the first time it works ──
const HINT_KEY = 'pw-hub-poked';
const HINT = 'Tap your player to celebrate · drag to turn the camera';
const poked = () => { try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return true; } };

/** Real facts from the save for the ticker under your player (never invented). */
export function hubFacts(): string[] {
  const f: string[] = [];
  const st = Store.career.stats, rec = Store.data.records, last = Store.data.history[0];
  if (!poked()) f.push(HINT);
  const sp = skills().points;
  if (sp) f.push(`${sp} skill point${sp === 1 ? '' : 's'} to spend in My Player`);
  if (last) f.push(`${last.won ? 'Won' : 'Lost'} ${last.us}–${last.them} vs ${last.opp} · ${ago(last.t)}`);
  if (st.taken) f.push(`Penalties scored: ${st.scored} of ${st.taken} (${Math.round((st.scored / st.taken) * 100)}%)`);
  if (st.shootoutsPlayed) f.push(`Shootouts won: ${st.shootoutsWon} of ${st.shootoutsPlayed}`);
  if (st.bestStreak >= 3) f.push(`Best run: ${st.bestStreak} penalties in a row`);
  if (rec.fastest) f.push(`Fastest goal: ${rec.fastest} km/h`);
  const r = rankOf(Store.career.reputation);
  if (r.next) f.push(`Rank: ${r.name} · ${r.toNext.toLocaleString('en-GB')} reputation to ${r.next}`);
  if (!f.length) f.push(HINT);
  return f;
}

const fine = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
const calm = () => document.documentElement.classList.contains('reduce-motion');

/** Press feedback (and a light tap of haptics on iPhone), plus a pointer-following tilt and light with a mouse. */
function interactive(el: HTMLElement) {
  el.addEventListener('pointerdown', (e) => { el.classList.add('pressed'); if (e.pointerType === 'touch') haptic('light'); });
  const up = () => el.classList.remove('pressed');
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, up);
  if (!fine) return;
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm()) return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height, k = Math.min(1, 200 / r.width);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--rx', `${((0.5 - py) * 8 * k).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((px - 0.5) * 10 * k).toFixed(2)}deg`);
  });
  el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
}

/** A label with a long and a short form: the long one where it fits, else the short one (checked again on resize). */
interface Fit { el: HTMLElement; long: string; short: string }
let fits: Fit[] = [];
function label(cls: string, long: string, short: string) {
  const el = h('span', { class: cls }, long);
  fits.push({ el, long, short });
  return el;
}
function fitAll(list: Fit[]) {
  for (const f of list) {
    f.el.textContent = f.long;
    if (f.short !== f.long && f.el.scrollWidth > f.el.clientWidth + 1) f.el.textContent = f.short;
  }
}

interface TileDef { cls: string; ac: string; go: () => void; body: (Node | null)[]; start?: boolean }
let stagger = 0;
function tile(d: TileDef) {
  const el = h('button', { class: `menu-item tile ${d.cls}`, 'data-start': d.start ? '' : null, onmouseenter: () => Audio.ui('move'), onclick: () => { Audio.init(); Audio.ui('select'); d.go(); } },
    h('span', { class: 't-glow' }), ...d.body);
  el.style.setProperty('--ac', d.ac);
  el.style.setProperty('--i', String(stagger++));
  interactive(el);
  return el;
}
const small = (cls: string, ac: string, icon: string, title: string, kick: string, sub: string | [string, string], go: () => void, row = false) => tile({
  cls: `${cls} ${row ? 's3 t-row' : 's2'}`, ac, go,
  body: [h('span', { class: 't-mark', html: icon }), h('span', { class: 't-ic', html: icon }),
    h('span', { class: 't-txt' }, h('span', { class: 't-kick' }, kick), h('span', { class: 't-title' }, title), typeof sub === 'string' ? h('span', { class: 't-sub' }, sub) : label('t-sub', ...sub))],
});

export function mainMenu(app: App) {
  app.enterMenuScene();
  stagger = 0; fits = [];
  const P = Store.profile, c = Store.career, lv = levelFor(c.xp), rank = rankOf(c.reputation), rep = c.reputation.toLocaleString('en-GB');
  const frame = equippedFrame(), title = equippedTitle();
  const rating = playerCard(), moment = takeCardMoment(), sp = skills().points;
  // the first rank is called "Unknown": with its number it reads as a rank, not as missing data. Where
  // "Rank 7 · Penalty Warlord" is too long for the space, the name alone is shown (it is a rank by its sound)
  const rankLabel = `Rank ${rank.index} · ${rank.name}`;

  // ── top bar: who you are, your coins, settings ──
  const lvRing = h('div', { class: 'hc-lv', title: `${lv.cur} / ${lv.next} XP to level ${lv.level + 1}`, html: ring(lv.cur / lv.next) }, h('small', {}, 'LV'), h('b', {}, String(lv.level)));
  const chip = h('div', { class: 'profile-chip clickable', title: 'Your player card, rank and stats', 'aria-label': 'Open your player profile', onclick: () => { Audio.ui('select'); nav.profile(); } },
    h('div', { class: `pc-badge ${frame ? 'framed' : ''}`, style: frame ? { background: `linear-gradient(135deg, ${frame.c1}, ${frame.c2})` } : {} }, h('img', { src: badgeDataURL(P.team.badge, 88), alt: '' })),
    h('div', { class: 'hc-txt' }, h('span', { class: 'hc-name' }, P.name), title ? h('span', { class: 'hc-sub' }, title) : label('hc-sub', rankLabel, rank.name)),
    lvRing);
  interactive(chip);
  const coins = h('div', { class: 'hub-coins', title: 'Coins', html: HUB_ICONS.coin }, h('b', {}, c.coins.toLocaleString('en-GB')));
  const gear = h('button', { class: 'menu-item hub-gear', onmouseenter: () => Audio.ui('move'), onclick: () => { Audio.init(); Audio.ui('select'); nav.settings(); } },
    h('span', { class: 'hg-ic', html: HUB_ICONS.gear }), h('span', { class: 'hg-l' }, 'Settings'));
  interactive(gear);

  // ── Play: the setup Quick Play opens with (your last one, else its defaults) ──
  const teams = app.allTeams, last = Store.data.lastQuick;
  const home = last?.home && teams.some((t) => t.id === last.home) ? last.home : 'user';
  const away = last?.away && teams.some((t) => t.id === last.away) && last.away !== home ? last.away : teams[2].id;
  const TM = (id: string) => teams.find((t) => t.id === id) ?? teams[0];
  const level = DIFFICULTIES.find((d) => d.id === (last?.difficulty ?? 'professional'))?.label ?? 'Professional';
  const play = tile({ cls: 't-play s6', ac: '255,176,32', start: true, go: () => nav.quick(), body: [
    h('span', { class: 't-stripes' }), h('span', { class: 't-shine' }),
    h('span', { class: 't-txt' },
      h('span', { class: 't-kick' }, 'Play now'),
      h('span', { class: 't-title' }, 'Quick Play'),
      h('span', { class: 't-match' }, h('img', { src: teamImg(TM(home)), alt: '' }), h('b', {}, TM(home).short), h('i', {}, 'vs'), h('b', {}, TM(away).short), h('img', { src: teamImg(TM(away)), alt: '' }), h('span', { class: 't-pill' }, level))),
    h('span', { class: 't-go', html: HUB_ICONS.play }),
  ] });

  // ── Season Pass: this month's theme colours, time left, tier progress ──
  const th = Season.theme, tier = Season.tier, claim = Season.claimable;
  const sFrac = Math.min(1, (tier + (tier >= TIERS ? 0 : Season.tierProgress / SP_PER_TIER)) / TIERS);
  const countdown = h('span', { class: 't-cd' }, timeLeft(Season.ends));
  const season = tile({ cls: 't-season s4', ac: rgbOf(th.accent), go: () => nav.season(), body: [
    h('span', { class: 't-big' }, `S${Season.number}`),
    h('span', { class: 't-ic', html: HUB_ICONS.crown }),
    h('span', { class: 't-txt' },
      h('span', { class: 't-kick' }, `Season ${Season.number} · `, countdown, ' left', Season.premium ? h('span', { class: 't-prem' }, 'Premium') : null),
      h('span', { class: 't-title' }, 'Season Pass'),
      h('span', { class: 't-prog' }, h('span', { class: 't-theme' }, th.name), h('span', { class: 't-bar' }, h('i', { style: { width: `${(sFrac * 100).toFixed(1)}%` } })), h('b', {}, `${tier}/${TIERS}`))),
    claim ? h('span', { class: 'badge-count', title: 'Rewards to claim' }, String(claim)) : null,
  ] });
  season.style.setProperty('--ac2', rgbOf(th.accent2));

  // ── Missions: how many are done, rewards waiting ──
  const done = MISSIONS.filter((m) => Missions.isDone(m)).length, unclaimed = Missions.unclaimed;
  const missions = tile({ cls: 't-missions s2', ac: '46,232,122', go: () => nav.missions(), body: [
    h('span', { class: 't-ring', html: ring(done / MISSIONS.length, 16) }, h('b', {}, String(done))),
    h('span', { class: 't-txt' },
      h('span', { class: 't-kick' }, unclaimed ? `${unclaimed} to collect` : 'Achievements'),
      h('span', { class: 't-title' }, 'Missions'),
      h('span', { class: 't-sub' }, `${done} of ${MISSIONS.length} done`)),
    unclaimed ? h('span', { class: 'badge-count', title: 'Rewards to collect' }, String(unclaimed)) : null,
  ] });

  // ── the other modes ──
  const duo = small('t-duo', '0,208,255', HUB_ICONS.duo, '2 Players', 'Same phone', 'Pass-and-play shootout', () => nav.local());
  const fk = small('t-fk', '168,120,255', HUB_ICONS.curl, 'Free Kicks', 'Set pieces', 'Bend it over the wall', () => nav.freeKicks());
  const cup = Store.data.tourneys.cup, wins = c.stats.tournamentWins;
  let cKick = 'Knockout cup', cSub = 'Round of 16 to the Final';
  if (cup) {
    if (cup.eliminated) { cKick = 'Cup over'; cSub = 'See the final bracket'; }
    else if (cup.rounds[3]?.[0]?.w) { cKick = 'Champions!'; cSub = 'Collect your finish'; }
    else { cKick = 'In progress'; cSub = `${ROUND_NAMES[cup.round] ?? 'Next round'} up next`; }
  } else if (wins) cSub = `${wins} cup${wins === 1 ? '' : 's'} won`;
  const tour = small('t-cup', '255,196,60', HUB_ICONS.trophy, 'Tournament', cKick, cSub, () => nav.tournament());
  const evDone = c.completed.length;
  const career = small('t-career', '255,106,61', HUB_ICONS.rise, 'Career',
    !c.started ? 'New career' : evDone >= EVENTS.length ? 'Every event won' : `Event ${evDone + 1} of ${EVENTS.length}`,
    !c.started ? 'From unknown to legend' : [`${rank.name} · ${rep} reputation`, `${rank.name} · ${rep} rep`], () => nav.career(), true);
  const tut = Store.missions.tutorialDone;
  const train = small('t-train', '0,229,190', HUB_ICONS.cone, 'Training', tut ? 'Practice' : 'Start here', tut ? 'Drills and keeper tests' : 'Tutorial, drills and keeper tests', () => nav.training(), true);

  // ── your player: the stage the camera frames him in, and his card ──
  const stage = h('div', { class: 'hub-stage', 'aria-hidden': 'true' });
  // the card rating; when it has risen since you last saw it, the card glows up and counts to the new number
  const ovrNum = h('b', {}, String(moment && !calm() ? moment.from : rating.ovr));
  const card = h('button', { class: `menu-item mi-player tier-${rating.tier} ${moment ? 'glow-up' : ''}`, 'aria-label': `My Player: ${rating.ovr} rated ${TIER_NAMES[rating.tier]} card${sp ? `, ${sp} skill points to spend` : ''}`, onmouseenter: () => Audio.ui('move'), onclick: () => { Audio.init(); Audio.ui('select'); nav.profile(); } },
    h('span', { class: 'pm-sheen' }),
    sp ? h('span', { class: 'pm-sp', title: `${sp} skill points to spend` }, `+${sp} SP`) : null,
    moment ? h('span', { class: 'pm-up' }, moment.newTier ? TIER_NAMES[moment.tier] : `+${moment.to - moment.from}`) : null,
    h('span', { class: 'pm-top' }, h('span', { class: 'pm-ovr' }, ovrNum, h('small', {}, 'OVR')), h('img', { src: P.nation ? flagDataURL(P.nation, 40) : badgeDataURL(P.team.badge, 64), alt: '' })),
    h('span', { class: 'pm-name' }, P.name.split(' ').pop() || P.name),
    label('pm-rank', rankLabel, rank.name),
    h('span', { class: 'pm-cta' }, 'My Player'));
  interactive(card);
  const tick = h('span', { class: 'tk-t' });
  const ticker = h('div', { class: 'hub-ticker' }, h('span', { class: 'tk-l' }, 'Latest'), tick);

  const el = h('div', { class: 'hub' },
    h('div', { class: 'hub-shade' }),
    h('header', { class: 'hub-top' }, chip, coins, gear),
    h('section', { class: 'hub-hero' }, h('div', { class: 'hub-brand' }, logo(54)), card, stage, ticker),
    h('nav', { class: 'hub-grid', 'aria-label': 'Game modes' }, play, season, missions, duo, fk, tour, career, train),
    h('div', { class: 'hub-foot' }, 'All players and brands are fictional'));
  app.show(el);
  if (moment && !calm()) countUp(ovrNum, moment.from, moment.to, 900, 700);
  app.menuFrame = stage;
  const fitted = fits;
  fitAll(fitted);
  document.fonts?.ready.then(() => { if (el.isConnected) fitAll(fitted); });
  const facts = hubFacts();
  wireStage(app, stage, () => { const i = facts.indexOf(HINT); if (i >= 0 && facts.length > 1) facts.splice(i, 1); });
  wireLive(app, el, countdown, tick, facts, () => fitAll(fitted));

  // first launch: choose a nation, then offer the tutorial once
  if (!Store.profile.nationAsked) { setTimeout(() => nav.nation(() => nav.menu(), true), 400); return; }
  const M = Store.missions;
  if (!M.tutorialOffered && !M.tutorialDone && Store.career.stats.taken === 0) {
    M.tutorialOffered = true; Store.save();
    setTimeout(async () => { if (await ask('New here? Play the 2-minute tutorial', 'Start tutorial', 'Not now')) nav.tutorial(); }, 600);
  }
}

/** Tap your player to make him celebrate; drag across the stage to turn the camera around him. */
function wireStage(app: App, stage: HTMLElement, onPoke: () => void) {
  let id = -1, x0 = 0, y0 = 0, t0 = 0, spin0 = 0, moved = false;
  stage.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); spin0 = app.menuLook.spin; moved = false;
    try { stage.setPointerCapture(e.pointerId); } catch { /* not supported: moves still arrive while over the stage */ }
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0;
    if (!moved && Math.hypot(dx, e.clientY - y0) > 8) { moved = true; stage.classList.add('drag'); }
    if (moved) app.menuLook.spin = Math.max(-1.1, Math.min(1.1, spin0 - (dx / Math.max(320, innerWidth)) * 3));
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1; stage.classList.remove('drag');
    if (e.type !== 'pointerup' || moved || performance.now() - t0 > 600) return;
    if (!app.menuPoke(e.clientX, e.clientY)) return;
    haptic('medium');
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode: the hint just stays */ }
    onPoke();
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}

/** The ticker, the season countdown and mouse parallax, all stopped once the hub has gone. */
function wireLive(app: App, root: HTMLElement, countdown: HTMLElement, tick: HTMLElement, facts: string[], refit: () => void) {
  let i = 0, n = 0, raf = 0;
  const show = () => {
    tick.textContent = facts[i++ % facts.length];
    tick.classList.remove('swap'); void tick.offsetWidth; tick.classList.add('swap');
  };
  show();
  app.menuLook.x = app.menuLook.y = 0;
  const mv = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || calm()) return;
    app.menuLook.x = (e.clientX / innerWidth) * 2 - 1;
    app.menuLook.y = (e.clientY / innerHeight) * 2 - 1;
  };
  if (fine) window.addEventListener('pointermove', mv);
  // turning the phone changes the room each label has: after the UI zoom has been updated, fit them again
  const rs = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(refit); };
  window.addEventListener('resize', rs);
  const timer = window.setInterval(() => {
    if (!root.isConnected || root.classList.contains('out')) {
      clearInterval(timer); window.removeEventListener('pointermove', mv); window.removeEventListener('resize', rs); cancelAnimationFrame(raf);
      app.menuLook.x = app.menuLook.y = 0;
      return;
    }
    n++;
    if (facts.length > 1 && n % 5 === 0) show();
    if (n % 30 === 0) countdown.textContent = timeLeft(Season.ends);
  }, 1000);
}
