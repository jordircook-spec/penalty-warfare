/**
 * The main menu (home), laid out after the player-approved mockup: logo, coins and settings on top; your profile
 * card; a "Welcome back, Champion" hero with your card rating next to your real 3D player (tap him to celebrate,
 * drag to turn him); a gold Play Now bar; the Season Pass banner; six mode tiles; and the tab bar. The free daily
 * supply crate sits under the coins. Every number comes from the save (coins, level, rank, rating, skill points,
 * season tier and time left, missions done, cups won): nothing is invented, and every button opens a real screen.
 */
import { h } from './dom';
import { badgeDataURL } from './badge';
import { ask, nav } from './common';
import { flagDataURL } from './flags';
import type { App } from '../game/App';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { haptic } from '../core/native';
import { Missions, MISSIONS } from '../modes/Missions';
import { levelFor } from '../modes/progression';
import { Season, TIERS, SP_PER_TIER, equippedFrame, equippedTitle, timeLeft } from '../modes/Season';
import { rankOf } from '../modes/rating';
import { playerCard, skills, takeCardMoment, TIER_NAMES } from '../modes/skills';
import { countUp } from './profile';
import { ROUND_NAMES } from '../modes/Tournament';
import { Crate } from '../modes/Crate';
import { openCrate } from './crate';
import { tabBar } from './tabs';
import { arrowRight, ballBurst, bolt, chevron, coinIcon, crownShield, gearIcon, plusIcon, seasonChest, starIcon, stopwatch, supplyCrate, TILE_ICONS } from './hubArt';

/** "#ff2bd6" → "255,43,214" for rgba(var(--ac), a) */
export function rgbOf(hex: string) {
  let x = hex.replace('#', '');
  if (x.length === 3) x = [...x].map((c) => c + c).join('');
  const n = parseInt(x.slice(0, 6), 16) || 0;
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
/** a progress ring: an SVG with a track and a fill for frac (0..1) */
const ring = (frac: number, r = 17) => {
  const len = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="bg" cx="20" cy="20" r="${r}"/><circle class="fg" cx="20" cy="20" r="${r}" stroke-dasharray="${len.toFixed(2)}" stroke-dashoffset="${(len * (1 - f)).toFixed(2)}"/></svg>`;
};

const HINT_KEY = 'pw-hub-poked';
const fine = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
const calm = () => document.documentElement.classList.contains('reduce-motion');

/** Press feedback (and a light tap of haptics on iPhone). */
function interactive(el: HTMLElement) {
  el.addEventListener('pointerdown', (e) => { el.classList.add('pressed'); if (e.pointerType === 'touch') haptic('light'); });
  const up = () => el.classList.remove('pressed');
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, up);
}
function btn(cls: string, label: string | null, go: () => void, ...kids: (Node | string | null)[]) {
  const el = h('button', { class: `menu-item ${cls}`, 'aria-label': label, onmouseenter: () => Audio.ui('move'), onclick: () => { Audio.init(); Audio.ui('select'); go(); } }, ...kids);
  interactive(el);
  return el;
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
/**
 * One-line labels that must show whole (tile titles): the font steps down until the text fits (to a minimum).
 * Labels in the same group then all take the smallest size, so the six tiles match.
 */
function shrinkAll(root: HTMLElement) {
  const groups = new Map<string, { els: HTMLElement[]; px: number }>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-shrink]')) {
    el.style.fontSize = '';
    const min = +(el.dataset.shrink || 11);
    let px = parseFloat(getComputedStyle(el).fontSize) || 16;
    for (let i = 0; i < 12 && el.scrollWidth > el.clientWidth && px > min; i++) { px = Math.max(min, px - 1); el.style.fontSize = `${px}px`; }
    const g = el.dataset.group;
    if (g) { const e = groups.get(g) ?? { els: [], px }; e.els.push(el); e.px = Math.min(e.px, px); groups.set(g, e); }
  }
  for (const { els, px } of groups.values()) for (const el of els) el.style.fontSize = `${px}px`;
}

/** one of the six mode tiles */
function tile(cls: string, ac: string, icon: string, title: string, sub: string, go: () => void, kick = '', badge = 0) {
  const el = btn(`hub-tile ${cls}`, null, go,
    h('span', { class: 'ht-ic', html: icon }),
    h('span', { class: 'ht-txt' }, kick ? h('span', { class: 'ht-kick' }, kick) : null, h('span', { class: 'ht-title', 'data-shrink': '12', 'data-group': 'tt' }, title), h('span', { class: 'ht-sub', 'data-shrink': '10', 'data-group': 'ts' }, sub)),
    h('span', { class: 'ht-go', html: chevron }),
    badge ? h('span', { class: 'badge-count', title: 'Rewards to collect' }, String(badge)) : null);
  el.style.setProperty('--ac', ac);
  return el;
}

export function mainMenu(app: App) {
  app.enterMenuScene('orbit', true);
  fits = [];
  const P = Store.profile, c = Store.career, lv = levelFor(c.xp), rank = rankOf(c.reputation);
  const frame = equippedFrame(), title = equippedTitle();
  const rating = playerCard(), moment = takeCardMoment(), sp = skills().points;
  const rankLabel = `Rank ${rank.index} · ${rank.name}`;

  // ── top: logo, coins (the + opens the ways to earn more), settings ──
  const brand = h('div', { class: 'hub-logo', 'aria-label': 'Penalty Warfare' },
    h('span', { class: 'hl-mark', html: crownShield(46, 'hlm') }),
    h('span', { class: 'hl-words' }, h('span', { class: 'hl-a' }, 'Penalty'), h('span', { class: 'hl-b' }, h('i', {}, 'War'), 'fare')));
  const coinsB = h('b', {}, c.coins.toLocaleString('en-GB'));
  const coins = btn('hub-coins', `${c.coins.toLocaleString('en-GB')} coins. Get more coins`, () => nav.store('coins'),
    h('span', { class: 'hc-coin', html: coinIcon(24) }), coinsB, h('span', { class: 'hc-plus', html: plusIcon }));
  const refreshCoins = () => { const n = Store.career.coins.toLocaleString('en-GB'); coinsB.textContent = n; coins.setAttribute('aria-label', `${n} coins. Get more coins`); };
  const gear = btn('hub-gear', 'Settings', () => nav.settings(), h('span', { class: 'hg-ic', html: gearIcon }));

  // ── your profile card ──
  const lvRing = h('div', { class: 'hc-lv', title: `${lv.cur} / ${lv.next} XP to level ${lv.level + 1}`, html: ring(lv.cur / lv.next) }, h('small', {}, 'LV'), h('b', {}, String(lv.level)));
  const chip = btn('profile-chip', `Your profile: ${P.name}, ${rankLabel}, level ${lv.level}`, () => nav.profile(),
    h('span', { class: `pc-badge ${frame ? 'framed' : ''}`, style: frame ? { background: `linear-gradient(135deg, ${frame.c1}, ${frame.c2})` } : {} }, h('img', { src: badgeDataURL(P.team.badge, 88), alt: '' })),
    h('span', { class: 'hc-txt' }, h('span', { class: 'hc-name' }, P.name),
      title ? h('span', { class: 'hc-sub' }, title) : h('span', { class: 'hc-sub' }, label('hc-rank', rankLabel, rank.name), h('span', { class: 'hc-star', html: starIcon }))),
    lvRing);

  // ── the free daily supply crate ──
  const crateArt = h('span', { class: 'cr-art' });
  const crateLbl = h('span', { class: 'cr-l' });
  const crate = btn('hub-crate', null, () => openCrate(app, () => { renderCrate(); refreshCoins(); }), crateArt, crateLbl);
  const renderCrate = () => {
    const ready = Crate.ready, gold = Crate.gold;
    crate.classList.toggle('ready', ready); crate.classList.toggle('gold', gold);
    crateArt.innerHTML = supplyCrate(gold, 'hcr');
    crateLbl.textContent = ready ? (gold ? 'Gold crate' : 'Free crate') : timeLeft(Crate.nextAt);
    crate.setAttribute('aria-label', ready ? `Daily supply crate: day ${Crate.nextDay} of 7, free to open` : `Daily supply crate: opened today, next one in ${timeLeft(Crate.nextAt)}`);
  };
  renderCrate();

  // ── hero: welcome, your card, My Player ──
  const welcome = h('div', { class: 'hub-welcome' },
    h('div', { class: 'hw-tilt' }, h('div', { class: 'hw-a' }, 'Welcome back,'), h('div', { class: 'hw-b' }, 'Champion'), h('span', { class: 'hw-swoosh' })),
    h('div', { class: 'hw-c' }, 'Keep going. Climb the ranks.'));
  const ovrNum = h('b', {}, String(moment && !calm() ? moment.from : rating.ovr));
  const card = btn(`mi-player tier-${rating.tier} ${moment ? 'glow-up' : ''}`, `My Player: ${rating.ovr} rated ${TIER_NAMES[rating.tier]} card${sp ? `, ${sp} skill points to spend` : ''}`, () => nav.profile(),
    h('span', { class: 'pm-sheen' }),
    h('span', { class: 'pm-top' },
      h('span', { class: 'pm-ovr' }, ovrNum, h('small', {}, 'OVR')),
      h('span', { class: 'pm-side' }, h('img', { src: P.nation ? flagDataURL(P.nation, 40) : badgeDataURL(P.team.badge, 64), alt: '' }),
        sp ? h('span', { class: 'pm-sp', title: `${sp} skill points to spend` }, `+${sp} SP`) : null)),
    h('span', { class: 'pm-name' }, P.name.split(' ').pop() || P.name),
    moment ? h('span', { class: 'pm-up' }, moment.newTier ? TIER_NAMES[moment.tier] : `+${moment.to - moment.from}`) : null);
  const myPlayer = btn('hub-myplayer', 'My Player', () => nav.profile(), h('span', {}, 'My Player'), h('span', { class: 'mp-arrow', html: arrowRight }));

  // ── your player: the stage the camera frames him in (front on, waist up) ──
  const stage = h('div', { class: 'hub-stage', 'aria-hidden': 'true', 'data-front': '1' });
  const setFrame = () => {
    const portrait = document.documentElement.classList.contains('portrait');
    stage.dataset.top = portrait ? '1.075' : '1.07';
    stage.dataset.bottom = portrait ? '0.47' : '0.3';
    stage.dataset.wide = '0.75';
  };
  setFrame();

  // ── Play Now: Quick Play ──
  const play = btn('t-play hub-play', 'Play now: Quick Play', () => nav.quick(),
    h('span', { class: 'hp-shine' }),
    h('span', { class: 'hp-ball', html: ballBurst('hpb') }),
    h('span', { class: 'hp-div' }),
    h('span', { class: 'hp-txt' }, h('span', { class: 'hp-a' }, 'Play now'), h('span', { class: 'hp-b' }, 'Quick Play')),
    h('span', { class: 't-go', html: chevron }));
  play.dataset.start = '';

  // ── Season Pass ──
  const th = Season.theme, tier = Season.tier, claim = Season.claimable;
  const sFrac = Math.min(1, (tier + (tier >= TIERS ? 0 : Season.tierProgress / SP_PER_TIER)) / TIERS);
  const countdown = h('span', { class: 'hs-cd' }, timeLeft(Season.ends).toUpperCase());
  const season = btn('hub-season', `Season Pass: Season ${Season.number}, ${th.name}, tier ${tier} of ${TIERS}`, () => nav.season(),
    h('span', { class: 'hs-glow' }),
    h('span', { class: 'hs-txt' },
      h('span', { class: 'hs-kick' }, h('span', { class: 'hs-sw', html: stopwatch }), h('span', {}, `Season ${Season.number}`), h('span', { class: 'hs-gold' }, ' · ', countdown, ' left'),
        Season.premium ? h('span', { class: 'hs-prem' }, 'Premium') : null),
      h('span', { class: 'hs-title' }, 'Season Pass'),
      h('span', { class: 'hs-row' }, h('span', { class: 'hs-theme' }, th.name), h('span', { class: 'hs-bar' }, h('i', { style: { width: `${(sFrac * 100).toFixed(1)}%` } })), h('b', {}, `${tier}/${TIERS}`))),
    h('span', { class: 'hs-chest', html: seasonChest('hsc') }),
    claim ? h('span', { class: 'badge-count', title: 'Rewards to claim' }, String(claim)) : null);

  // ── the six modes ──
  const done = MISSIONS.filter((m) => Missions.isDone(m)).length, unclaimed = Missions.unclaimed;
  const cup = Store.data.tourneys.cup, wins = c.stats.tournamentWins;
  let cupSub = wins ? `${wins} cup${wins === 1 ? '' : 's'} won` : 'Win the cup';
  if (cup && !cup.eliminated && !cup.rounds[3]?.[0]?.w) cupSub = `${ROUND_NAMES[cup.round] ?? 'Next round'} next`;
  const tiles = h('nav', { class: 'hub-tiles', 'aria-label': 'Game modes' },
    tile('ht-duo', '40,150,255', TILE_ICONS.duo, '2 Players', 'Pass & play', () => nav.local(), 'Same phone'),
    tile('ht-fk', '190,80,255', TILE_ICONS.gift, 'Free Kicks', 'Bend it like a pro', () => nav.freeKicks()),
    tile('ht-missions', '46,220,90', TILE_ICONS.trophy, 'Missions', `${done} of ${MISSIONS.length} done`, () => nav.missions(), '', unclaimed),
    tile('ht-career', '255,184,0', TILE_ICONS.rise, 'Career', 'Rise to glory', () => nav.career()),
    tile('ht-train', '0,214,170', TILE_ICONS.cone, 'Training', 'Drills & tests', () => nav.training()),
    tile('ht-tour', '255,52,70', TILE_ICONS.trophy, 'Tournament', cupSub, () => nav.tournament()));

  const el = h('div', { class: 'hub' },
    h('div', { class: 'hub-shade' }),
    h('span', { class: 'hub-bolt hb1', html: bolt('hb1g') }), h('span', { class: 'hub-bolt hb2', html: bolt('hb2g') }), h('span', { class: 'hub-bolt hb3', html: bolt('hb3g') }),
    h('header', { class: 'hub-top' }, brand, h('span', { class: 'spacer' }), coins, gear),
    h('section', { class: 'hub-mid' }, stage, chip, crate, welcome, h('div', { class: 'hub-cardrow' }, card), myPlayer),
    play, season, tiles,
    tabBar('home'));
  app.show(el);
  if (moment && !calm()) countUp(ovrNum, moment.from, moment.to, 900, 700);
  app.menuFrame = stage;
  const fitted = fits, refit = () => { fitAll(fitted); shrinkAll(el); };
  refit();
  document.fonts?.ready.then(() => { if (el.isConnected) refit(); });
  wireStage(app, stage);
  wireLive(app, el, countdown, () => { setFrame(); refit(); }, renderCrate);

  // first launch: choose a nation, then offer the tutorial once
  if (!Store.profile.nationAsked) { setTimeout(() => nav.nation(() => nav.menu(), true), 400); return; }
  const M = Store.missions;
  if (!M.tutorialOffered && !M.tutorialDone && Store.career.stats.taken === 0) {
    M.tutorialOffered = true; Store.save();
    setTimeout(async () => { if (await ask('New here? Play the 2-minute tutorial', 'Start tutorial', 'Not now')) nav.tutorial(); }, 600);
  }
}

/** Tap your player to make him celebrate; drag across the stage to turn the camera around him. */
function wireStage(app: App, stage: HTMLElement) {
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
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode */ }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}

/** The season and crate countdowns and mouse parallax, all stopped once the hub has gone. */
function wireLive(app: App, root: HTMLElement, countdown: HTMLElement, refit: () => void, crate: () => void) {
  let n = 0, raf = 0;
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
    if (n % 30 === 0) { countdown.textContent = timeLeft(Season.ends).toUpperCase(); crate(); }
  }, 1000);
}
