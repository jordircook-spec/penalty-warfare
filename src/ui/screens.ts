import { isTouchDevice } from '../core/device';
import { h, clear } from './dom';
import { badgeDataURL } from './badge';
import { logo } from './logo';
import { ask, nav, page, backBtn, stadiumPicker, difficultyPicker, teamPicker, chips, resolveKits, swatches } from './common';
import type { App } from '../game/App';
import { Match, type MatchResult, type MatchSetup } from '../game/Match';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import type { Difficulty, StadiumId, TeamDef } from '../data/types';
import { STYLES } from '../shooting/ShotModel';
import { Monetization } from '../monetization/Monetization';
import { MONETIZATION } from '../monetization/config';
import { Missions } from '../modes/Missions';
import { award, levelFor } from '../modes/progression';
import { Season, equippedFrame, equippedTitle, seasonNumber } from '../modes/Season';
import { shotMap } from './stats';
import { DIFFICULTIES } from '../data/difficulty';
import { keeperCard } from './keeperCard';
import { skillSnapshot, type SkillSnap } from '../modes/skills';
import { gainsCard } from './profile';

// The main menu lives in hub.ts.

// ───────────────────────────── quick play ─────────────────────────────
export function quickPlay(app: App) {
  const teams = app.allTeams;
  const last = Store.data.lastQuick;
  let home = last?.home && teams.some((t) => t.id === last.home) ? last.home : 'user';
  let away = last?.away && teams.some((t) => t.id === last.away) && last.away !== home ? last.away : teams[2].id;
  let stadium: StadiumId = last?.stadium ?? 'grand';
  let difficulty: Difficulty = last?.difficulty ?? 'professional';
  let homeKit: 'home' | 'away' = 'home', awayKit: 'home' | 'away' | 'auto' = 'auto';
  let first: 'home' | 'away' | 'toss' = 'toss';
  let firstTaker = 0;
  const T = (id: string) => teams.find((t) => t.id === id)!;
  const takerWrap = h('div');
  const renderTakers = () => { clear(takerWrap); takerWrap.append(chips(T(home).takers.map((p, i) => ({ v: String(i), label: `${p.number} ${p.name.split(' ').pop()}`, title: `${p.style} · ${p.skill}` })), String(firstTaker), (v) => (firstTaker = +v))); };
  const gkWrap = h('div');
  const renderKeeper = () => { clear(gkWrap); gkWrap.append(keeperCard(T(away).keeper)); };
  const awayPicker = teamPicker(teams, away, (id) => { away = id; homePicker.render(); renderKeeper(); }, () => home);
  const homePicker = teamPicker(teams, home, (id) => { home = id; firstTaker = 0; renderTakers(); awayPicker.render(); }, () => away);
  renderTakers(); renderKeeper();
  const body = h('div', { class: 'grid qp-grid', style: { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,1.15fr)', alignItems: 'start' } },
    h('div', { class: 'card' }, h('h3', {}, 'Your Team (Home)'), homePicker.el),
    h('div', { class: 'card' }, h('h3', {}, 'Opponent (Away)'), awayPicker.el, gkWrap),
    h('div', { class: 'grid' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Stadium'), stadiumPicker(stadium, (s) => (stadium = s))),
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Difficulty'), difficultyPicker(difficulty, (d) => (difficulty = d))),
      h('div', { class: 'card' },
        h('div', { class: 'label' }, 'Kit colours'),
        h('div', { class: 'row' }, h('span', { class: 'muted', style: { width: '60px', fontSize: '12px' } }, 'Home'), chips([{ v: 'home', label: 'Home kit' }, { v: 'away', label: 'Away kit' }], homeKit, (v) => (homeKit = v))),
        h('div', { class: 'row', style: { marginTop: '6px' } }, h('span', { class: 'muted', style: { width: '60px', fontSize: '12px' } }, 'Away'), chips([{ v: 'auto', label: 'Auto (no clash)' }, { v: 'home', label: 'Home kit' }, { v: 'away', label: 'Away kit' }], awayKit, (v) => (awayKit = v))),
        h('div', { class: 'label', style: { marginTop: '14px' } }, 'Shoots first'),
        chips([{ v: 'toss', label: 'Coin toss' }, { v: 'home', label: 'Home' }, { v: 'away', label: 'Away' }], first, (v) => (first = v)),
        h('div', { class: 'label', style: { marginTop: '14px' } }, 'Your first penalty taker'), takerWrap),
    ));
  const play = h('button', { class: 'btn primary', onclick: async () => {
    Audio.ui('select');
    Store.data.lastQuick = { home, away, stadium, difficulty }; Store.save();
    const H = T(home), A = T(away);
    const kits = resolveKits(H, A, homeKit, awayKit);
    const setup: MatchSetup = { home: H, away: A, ...kits, stadium, difficulty, userTeam: 0, first: first === 'home' ? 0 : first === 'away' ? 1 : (Math.random() < 0.5 ? 0 : 1), context: 'quick', firstTakerIndex: firstTaker, title: 'Quick Play' };
    if (first === 'toss') app.toast(`Coin toss: ${setup.first === 0 ? H.name : A.name} shoot first`);
    await runMatch(app, setup, () => nav.quick());
  } }, 'Kick Off ›');
  app.show(page('Quick Play', 'Match Setup', body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(), h('div', { class: 'spacer' }), play)));
}

/** Runs a match and shows the results screen. Returns the result (null if quit). */
export async function runMatch(app: App, setup: MatchSetup, rematchBack: () => void, after?: (r: MatchResult) => void, continueLabel?: string): Promise<MatchResult | null> {
  if (app.matchActive) return null; // double tap on Kick Off / Rematch
  const m = new Match(app, setup);
  const snap = skillSnapshot();
  app.restartable = true;
  app.pauseTitle = setup.title ?? (setup.twoPlayer ? '2 Players' : 'Penalty Shootout');
  const r = await m.play();
  app.restartable = false;
  if (!r) {
    if (app.takeRestart()) return runMatch(app, setup, rematchBack, after, continueLabel);
    // quitting goes back to where the match was started from (setup, bracket or career hub)
    rematchBack();
    return null;
  }
  resultsScreen(app, setup, m, r, rematchBack, after, continueLabel, snap);
  return r;
}

// ───────────────────────────── results ─────────────────────────────
export function resultsScreen(app: App, setup: MatchSetup, m: Match, r: MatchResult, back: () => void, after?: (r: MatchResult) => void, continueLabel?: string, snap?: SkillSnap) {
  const [H, A] = [setup.home, setup.away];
  const W = r.winner === 0 ? H : A;
  const user = setup.userTeam, tp = setup.twoPlayer;
  const mine = r.log.filter((k) => k.team === user), theirs = r.log.filter((k) => k.team !== user);
  const goals = mine.filter((k) => k.result.outcome === 'goal').length;
  const saves = theirs.filter((k) => k.result.outcome === 'saved').length;
  const fastest = Math.max(0, ...r.log.filter((k) => k.team === user).map((k) => k.result.speedKmh));
  const timed = mine.filter((k) => k.result.timing === 'Perfect').length;
  const color = (o: string) => (o === 'goal' ? 'var(--good)' : o === 'saved' ? 'var(--accent)' : o === 'post' || o === 'crossbar' ? 'var(--warn)' : 'var(--bad)');
  const log = h('div', { class: 'pen-log' });
  r.log.forEach((k, i) => log.append(h('div', { class: 'item' }, h('span', { class: 'dot', style: { background: color(k.result.outcome) } }), h('b', { class: 'display', style: { fontSize: '16px', width: '18px' } }, String(i + 1)), h('img', { src: badgeDataURL((k.team === 0 ? H : A).badge, 32), style: { width: '18px' } }), h('span', {}, k.taker), h('span', { class: 'spacer' }), h('span', { class: 'muted' }, `${STYLES[k.result.style].label} · ${k.result.speedKmh} km/h`), h('b', { class: 'display', style: { color: color(k.result.outcome) } }, k.result.outcome.toUpperCase()))));
  const body = h('div', {},
    h('div', { class: 'result-hero' }, h('div', { class: 'w' }, tp ? `${tp.names[r.winner]} wins` : r.userWon ? 'Victory' : 'Defeat'), h('div', { class: 't' }, `${W.name} win`)),
    h('div', { class: 'result-score' }, h('img', { src: badgeDataURL(H.badge, 180) }), h('div', { class: 's' }, `${r.score[0]} – ${r.score[1]}`), h('img', { src: badgeDataURL(A.badge, 180) })),
    tp ? h('div', { class: 'stat-grid' }, ...([0, 1] as const).map((t) => { const ks = r.log.filter((k) => k.team === t); return stat(`${ks.filter((k) => k.result.outcome === 'goal').length}/${ks.length}`, `${tp.names[t]} scored`); }),
      stat(`${Math.max(0, ...r.log.map((k) => k.result.speedKmh))}`, 'Fastest shot (km/h)'), stat(`${r.log.filter((k) => k.result.outcome === 'saved').length}`, 'Saves'))
    : h('div', { class: 'stat-grid' },
      stat(`${goals}/${mine.length}`, 'Your penalties scored'), stat(`${saves}/${theirs.length}`, 'Saves you made'), stat(`${fastest}`, 'Fastest shot (km/h)'), stat(`${timed}`, 'Perfect timings')),
    tp || !snap ? null : gainsCard(snap),
    resultExtras(app, setup, r, back),
    log);
  // iPhone app: an occasional full-screen ad, only here, when the player taps on from the report (never mid-match)
  let leaving = false;
  const go = (fn: () => void) => async () => {
    if (leaving) return;
    leaving = true;
    await Monetization.adBreak();
    fn();
  };
  const foot = h('div', { class: 'row', style: { width: '100%' } },
    // in Career/Tournament the only way on is through the mode (rewards, bracket), so no shortcut out
    after ? null : h('button', { class: 'btn', 'data-back': '', onclick: go(() => { Audio.ui('back'); nav.menu(); }) }, 'Main Menu'),
    h('div', { class: 'spacer' }),
    after ? null : h('button', { class: 'btn', onclick: go(() => { Audio.ui('select'); back(); }) }, 'Change Setup'),
    after ? h('button', { class: 'btn primary', onclick: go(() => { Audio.ui('select'); after(r); }) }, continueLabel ?? 'Continue ›') : h('button', { class: 'btn primary', onclick: go(() => { Audio.ui('select'); runMatch(app, setup, back); }) }, 'Rematch ›'));
  if (!tp) body.insertBefore(rewardedOffer(app), body.lastChild);
  app.show(page(setup.title ?? 'Full Time', 'Match Report', body, foot));
  Monetization.matchFinished();
  void m;
}

/** Optional, player-chosen rewarded ad on the match report (iPhone app, when an ad is loaded). */
function rewardedOffer(app: App) {
  const box = h('div', { class: 'rewarded-offer' });
  const render = () => {
    clear(box);
    if (!Monetization.rewardedReady) return;
    box.append(h('div', { class: 'card row', style: { gap: '12px', alignItems: 'center' } },
      h('div', { style: { flex: 1 } }, h('b', {}, `Bonus: +${MONETIZATION.rewardCoins} coins`), h('div', { class: 'muted', style: { fontSize: '12px' } }, `Watch a short ad if you like. ${Monetization.rewardedLeft} left today.`)),
      h('button', { class: 'btn small', onclick: async (e: Event) => {
        (e.currentTarget as HTMLButtonElement).disabled = true;
        if (await Monetization.watchRewarded()) { award(0, MONETIZATION.rewardCoins, 0); app.toast(`+${MONETIZATION.rewardCoins} coins`); }
        else app.toast('No reward this time: the ad was closed early or could not play.');
        clear(box);
      } }, '▶ Watch ad')));
  };
  render();
  const off = Monetization.onChange(render);
  setTimeout(() => { const mo = new MutationObserver(() => { if (!box.isConnected) { off(); mo.disconnect(); } }); mo.observe(document.body, { childList: true, subtree: true }); }, 0);
  return box;
}
/** This match's shot map, and (Quick Play) a nudge to change difficulty after a run of wins or defeats. */
function resultExtras(app: App, setup: MatchSetup, r: MatchResult, back: () => void) {
  const tp = setup.twoPlayer;
  const shots = r.log.filter((k) => (tp || k.team === setup.userTeam) && k.result.placement).map((k) => ({ x: k.result.placement!.x, y: k.result.placement!.y, o: (k.result.outcome === 'goal' ? 'g' : k.result.outcome === 'saved' ? 's' : k.result.outcome === 'post' || k.result.outcome === 'crossbar' ? 'w' : 'm') as 'g' | 's' | 'w' | 'm' }));
  const cards: HTMLElement[] = [];
  if (shots.length) cards.push(h('div', { class: 'card' }, h('h3', {}, tp ? 'Where the penalties went' : 'Where your penalties went'), shotMap(shots, { numbered: true })));
  if (!tp && setup.context === 'quick') {
    const ids = DIFFICULTIES.map((d) => d.id), i = ids.indexOf(setup.difficulty);
    const recent = Store.data.history.filter((m) => m.mode === 'quick').slice(0, 3);
    const same = recent.length === 3 && recent.every((m) => m.diff === setup.difficulty);
    const up = same && recent.every((m) => m.won) && i < ids.length - 1, down = same && recent.every((m) => !m.won) && i > 0;
    if (up || down) {
      const next = DIFFICULTIES[i + (up ? 1 : -1)];
      cards.push(h('div', { class: 'card nudge' },
        h('b', {}, up ? 'Too easy?' : 'Tough run'),
        h('div', { class: 'muted', style: { fontSize: '13px' } }, up ? `Three wins in a row on ${DIFFICULTIES[i].label}. ${next.desc}` : `Three defeats in a row on ${DIFFICULTIES[i].label}. ${next.label}: ${next.desc.toLowerCase()}`),
        h('button', { class: 'btn primary small', onclick: () => {
          Audio.ui('select');
          if (Store.data.lastQuick) { Store.data.lastQuick.difficulty = next.id; Store.save(); }
          void runMatch(app, { ...setup, difficulty: next.id }, back);
        } }, `Play on ${next.label} ›`)));
    }
  }
  return cards.length ? h('div', { class: 'res-extra' }, ...cards) : null;
}
function stat(v: string, l: string) { return h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l)); }

/** Purchases card (iPhone app only): Remove Ads (one-time) and Restore Purchases, which Apple requires. */
export function noAdsCard(app: App) {
  const card = h('div', { class: 'card noads' });
  const render = () => {
    clear(card);
    const on = Monetization.adsRemoved, known = Monetization.storeKnown;
    card.append(...([
      h('h3', {}, 'Remove Ads'),
      on
        ? h('div', {}, h('div', { class: 'display', style: { fontSize: '22px', color: 'var(--good)' } }, 'Ads removed ✓'), h('div', { class: 'muted', style: { fontSize: '13px', margin: '6px 0 12px' } }, 'Thanks for supporting Penalty Warfare. Optional reward ads stay available if you want the bonuses.'))
        : h('div', {}, h('div', { class: 'display', style: { fontSize: '26px' } }, `${Monetization.price} · one-time purchase`), h('div', { class: 'muted', style: { fontSize: '13px', margin: '6px 0 12px' } }, 'Removes the full-screen ads for good, on every device signed in to your Apple Account. Every mode and feature stays free with or without it.')),
      h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } },
        on ? null : h('button', { class: 'btn primary small', disabled: !known || !Monetization.purchasesReady, onclick: async (e: Event) => { const b = e.currentTarget as HTMLButtonElement; b.disabled = true; const r = await Monetization.buyRemoveAds(); b.disabled = false; if (r.message) app.toast(r.message); render(); } }, known ? 'Remove Ads' : 'Checking…'),
        h('button', { class: 'btn small', onclick: async () => { const r = await Monetization.restore(); app.toast(r.message); render(); } }, 'Restore Purchases')),
      Monetization.passSeasons.length ? h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, `Premium Pass owned for: ${Monetization.passSeasons.map(seasonLabel).join(', ')}`) : null,
      Monetization.privacyOptionsRequired ? h('button', { class: 'btn small', style: { marginTop: '10px' }, onclick: () => void Monetization.privacyOptions() }, 'Ad privacy choices') : null,
      h('div', { class: 'muted', style: { fontSize: '11px', marginTop: '12px', lineHeight: 1.45 } },
        'One-time purchase, charged to your Apple Account. ',
        h('a', { href: MONETIZATION.privacyPolicyUrl, target: '_blank' }, 'Privacy Policy'), ' · ', h('a', { href: MONETIZATION.termsUrl, target: '_blank' }, 'Terms of Use')),
    ] as (HTMLElement | null)[]).filter((x): x is HTMLElement => !!x));
  };
  render();
  const off = Monetization.onChange(render);
  // stop listening once the card leaves the page
  const mo = new MutationObserver(() => { if (!card.isConnected) { off(); mo.disconnect(); } });
  setTimeout(() => card.isConnected && mo.observe(document.body, { childList: true, subtree: true }), 0);
  return card;
}
const seasonLabel = (id: string) => `Season ${seasonNumber(id)}`;
export { swatches };
export type { TeamDef };
