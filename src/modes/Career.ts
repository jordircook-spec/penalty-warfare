import type { App } from '../game/App';
import { h, clear } from '../ui/dom';
import { nav, page, backBtn, resolveKits } from '../ui/common';
import { runMatch } from '../ui/screens';
import { runSeries } from './Series';
import { tournamentSetup } from './Tournament';
import { BASE_TEAMS } from '../data/teams';
import type { Difficulty, KeeperPersonality, StadiumId, TeamDef } from '../data/types';
import { DIFFICULTIES } from '../data/difficulty';
import { STADIUMS } from '../data/stadiums';
import { ITEMS, type ShopItem } from '../data/items';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { award, levelFor, reputationName } from './progression';
import { badgeDataURL } from '../ui/badge';

type EventKind = 'shootout' | 'challenge' | 'keeper' | 'cup';
interface CareerEvent {
  id: string; name: string; desc: string; kind: EventKind; difficulty: Difficulty; stadium: StadiumId; opponent: string;
  kicks?: number; need?: number; personality?: KeeperPersonality; xp: number; coins: number; rep: number; level: number;
}
/** Opponent nation; if it is the player's own nation, the next one in the list plays instead. */
const T = (id: string) => {
  const i = BASE_TEAMS.findIndex((t) => t.id === id);
  const t = BASE_TEAMS[i];
  return t.id === Store.profile.nation ? BASE_TEAMS[(i + 1) % BASE_TEAMS.length] : t;
};

export const EVENTS: CareerEvent[] = [
  { id: 'e1', name: 'Under-21 Friendly', desc: 'Your first shootout in national colours. Nobody knows your name — yet.', kind: 'shootout', difficulty: 'beginner', stadium: 'grand', opponent: 'can', xp: 200, coins: 150, rep: 40, level: 1 },
  { id: 'e2', name: 'The Training Ground Wall', desc: 'Goalkeeper challenge: score 4 of 5 against a technical keeper.', kind: 'challenge', difficulty: 'amateur', stadium: 'night', opponent: 'aut', kicks: 5, need: 4, personality: 'technical', xp: 220, coins: 160, rep: 40, level: 1 },
  { id: 'e3', name: 'Nations League Tie', desc: 'A proper crowd and a proper keeper.', kind: 'shootout', difficulty: 'amateur', stadium: 'night', opponent: 'gha', xp: 260, coins: 180, rep: 60, level: 2 },
  { id: 'e4', name: 'Keeper Duel', desc: 'Swap the boots for gloves: stop at least 2 of 5 penalties.', kind: 'keeper', difficulty: 'amateur', stadium: 'grand', opponent: 'pol', kicks: 5, need: 2, xp: 260, coins: 180, rep: 60, level: 2 },
  { id: 'e5', name: 'Rivalry Night', desc: 'Bragging rights for a year. Professional opposition.', kind: 'shootout', difficulty: 'professional', stadium: 'grand', opponent: 'sco', xp: 320, coins: 220, rep: 90, level: 3 },
  { id: 'e6', name: 'Street Kings', desc: 'Under neon in the cage. The crowd is right on top of you.', kind: 'shootout', difficulty: 'professional', stadium: 'street', opponent: 'jpn', xp: 340, coins: 240, rep: 100, level: 3 },
  { id: 'e7', name: 'Reflex Test', desc: 'Score 4 of 6 against a World Class reflex keeper.', kind: 'challenge', difficulty: 'worldclass', stadium: 'night', opponent: 'mar', kicks: 6, need: 4, personality: 'reflex', xp: 380, coins: 260, rep: 120, level: 4 },
  { id: 'e8', name: 'Continental Cup', desc: 'A full knockout tournament. Win it all.', kind: 'cup', difficulty: 'professional', stadium: 'grand', opponent: 'esp', xp: 600, coins: 450, rep: 220, level: 4 },
  { id: 'e9', name: 'Mind Games', desc: 'An unpredictable Legendary keeper. Score 3 of 5.', kind: 'challenge', difficulty: 'legendary', stadium: 'street', opponent: 'cro', kicks: 5, need: 3, personality: 'unpredictable', xp: 450, coins: 300, rep: 160, level: 5 },
  { id: 'e10', name: 'International Night', desc: 'Eighty thousand fans. World Class opponents.', kind: 'shootout', difficulty: 'worldclass', stadium: 'international', opponent: 'ger', xp: 520, coins: 360, rep: 200, level: 5 },
  { id: 'e11', name: 'Wall of Legends', desc: 'Stop 3 of 6 penalties from Legendary takers.', kind: 'keeper', difficulty: 'legendary', stadium: 'international', opponent: 'arg', kicks: 6, need: 3, xp: 560, coins: 380, rep: 220, level: 6 },
  { id: 'e12', name: 'The Warfare Final', desc: 'The biggest shootout of all. Win it and become a legend.', kind: 'shootout', difficulty: 'legendary', stadium: 'international', opponent: 'bra', xp: 900, coins: 700, rep: 500, level: 7 },
];

export function careerHub(app: App) {
  app.enterMenuScene();
  const c = Store.career;
  if (!c.started) return careerStart(app);
  const lv = levelFor(c.xp);
  const tabs = h('div', { class: 'chips', style: { marginBottom: '16px' } });
  const content = h('div');
  let tab: 'events' | 'shop' | 'stats' = 'events';
  const renderTabs = () => {
    clear(tabs);
    for (const [k, l] of [['events', 'Events'], ['shop', 'Shop'], ['stats', 'Statistics']] as const) tabs.append(h('div', { class: `chip ${tab === k ? 'on' : ''}`, onclick: () => { tab = k; Audio.ui('move'); renderTabs(); render(); } }, l));
  };
  const render = () => { clear(content); content.append(tab === 'events' ? eventsTab(app) : tab === 'shop' ? shopTab(app, render) : statsTab()); };
  renderTabs(); render();
  const side = h('div', { class: 'card' },
    h('div', { class: 'row' }, h('img', { src: badgeDataURL(Store.profile.team.badge, 96), style: { width: '56px' } }), h('div', {}, h('div', { class: 'display', style: { fontSize: '26px', fontWeight: '800' } }, Store.profile.name), h('div', { class: 'muted', style: { fontSize: '12px' } }, `${reputationName(c.reputation)} · ${Store.profile.team.name}`))),
    h('div', { class: 'kv', style: { marginTop: '12px' } }, h('span', {}, 'Level'), h('b', {}, String(lv.level))),
    h('div', { class: 'xpbar' }, h('i', { style: { width: `${(lv.cur / lv.next) * 100}%` } })),
    h('div', { class: 'muted', style: { fontSize: '11px', marginTop: '4px' } }, `${lv.cur} / ${lv.next} XP`),
    h('div', { class: 'kv' }, h('span', {}, 'Coins'), h('b', { style: { color: 'var(--gold)' } }, String(c.coins))),
    h('div', { class: 'kv' }, h('span', {}, 'Reputation'), h('b', {}, `${c.reputation}`)),
    h('div', { class: 'kv' }, h('span', {}, 'Events completed'), h('b', {}, `${c.completed.length}/${EVENTS.length}`)),
    h('div', { class: 'muted', style: { fontSize: '11px', marginTop: '10px', lineHeight: '1.5' } }, 'Your composure (aim stability under pressure) and taker rating improve with every level.'));
  const body = h('div', { class: 'grid', style: { gridTemplateColumns: '1fr 300px', alignItems: 'start' } }, h('div', {}, tabs, content), side);
  app.show(page('Career', 'Road to King', body, h('div', { class: 'row' }, backBtn())));
}

function careerStart(app: App) {
  const name = h('input', { type: 'text', value: Store.profile.name, maxlength: '18' }) as HTMLInputElement;
  const body = h('div', { style: { maxWidth: '560px' } }, h('div', { class: 'card' },
    h('h3', {}, 'A new specialist arrives'),
    h('p', { class: 'muted', style: { lineHeight: '1.6', fontSize: '14px' } }, 'You start as an unknown penalty specialist. Win shootouts, beat goalkeeper challenges and survive keeper duels to earn XP, coins and reputation. Unlock new stadiums, boots, gloves, kits, run-ups and celebrations along the way.'),
    h('div', { class: 'label', style: { marginTop: '14px' } }, 'Player name'), name,
    h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, 'Change your look, kit and nation in the Customise menu at any time.')));
  app.show(page('Career', 'New Career', body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(), h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => { Store.profile.name = name.value.trim() || 'A. Rookie'; Store.career.started = true; Store.save(); Audio.ui('select'); careerHub(app); } }, 'Begin Career ›'))));
}

function eventsTab(app: App) {
  const c = Store.career;
  const wrap = h('div', { class: 'grid' });
  EVENTS.forEach((e, i) => {
    const done = c.completed.includes(e.id);
    const prevDone = i === 0 || c.completed.includes(EVENTS[i - 1].id);
    const stadiumOk = c.level >= STADIUMS.find((s) => s.id === e.stadium)!.unlockLevel || c.owned.includes(e.stadium === 'street' ? 'st_street' : 'st_intl');
    const locked = !prevDone || c.level < e.level;
    const kindLabel = { shootout: 'Shootout', challenge: 'GK Challenge', keeper: 'Keeper Duel', cup: 'Tournament' }[e.kind];
    const diffLabel = DIFFICULTIES.find((d) => d.id === e.difficulty)!.label;
    wrap.append(h('div', { class: `event-card ${done ? 'done' : ''} ${locked ? 'locked' : ''}`, title: locked ? (c.level < e.level ? `Requires level ${e.level}` : 'Complete the previous event first') : '', onclick: () => { if (!locked) { Audio.ui('select'); playEvent(app, e, done, stadiumOk); } } },
      h('div', { class: 'ic', style: { background: done ? 'rgba(46,232,122,.2)' : '' } }, done ? '✓' : String(i + 1)),
      h('div', {}, h('div', { class: 't' }, e.name), h('div', { class: 'd' }, `${kindLabel} · ${diffLabel} · ${STADIUMS.find((s) => s.id === e.stadium)!.name}${e.kind !== 'cup' && e.kind !== 'challenge' ? ` · vs ${T(e.opponent).name}` : ''}`), h('div', { class: 'd' }, e.desc)),
      h('div', { class: 'r' }, locked ? (c.level < e.level ? `🔒 LV ${e.level}` : '🔒') : done ? `Replay · ${Math.round(e.xp / 3)} XP` : `${e.xp} XP · ${e.coins} ¢`)));
  });
  return wrap;
}

async function playEvent(app: App, e: CareerEvent, replay: boolean, stadiumOk: boolean) {
  const me = app.userTeam;
  const opp = T(e.opponent);
  const stadium: StadiumId = stadiumOk ? e.stadium : 'grand';
  const reward = (won: boolean) => {
    const mult = replay ? 1 / 3 : 1;
    const r = won ? award(e.xp * mult, e.coins * mult, e.rep * mult) : award(60, 40, 5);
    if (won && !Store.career.completed.includes(e.id)) { Store.career.completed.push(e.id); Store.save(); }
    outcomeScreen(app, e, won, r.levelUp ? r.level : 0, mult);
  };
  if (e.kind === 'shootout') {
    const kits = resolveKits(me, opp, 'home', 'auto');
    await runMatch(app, { home: me, away: opp, ...kits, stadium, difficulty: e.difficulty, userTeam: 0, first: Math.random() < 0.5 ? 0 : 1, context: 'career', careerPlayer: true, title: e.name, stakes: EVENTS.indexOf(e) / (EVENTS.length - 1), stage: e.name }, () => careerHub(app), (r) => reward(r.userWon), 'Collect Rewards ›');
  } else if (e.kind === 'challenge' || e.kind === 'keeper') {
    const role = e.kind === 'challenge' ? 'shooter' : 'keeper';
    const goals = (r: { outcome: string }[]) => r.filter((x) => x.outcome === 'goal').length;
    const stops = (r: { outcome: string }[]) => r.filter((x) => x.outcome !== 'goal').length;
    const res = await runSeries(app, {
      title: e.name, stadium, difficulty: e.difficulty, role, kicks: e.kicks!, opponent: opp, keeperPersonality: e.personality, replays: true, pressure: 0.45,
      scoreText: (r) => role === 'shooter' ? [`${goals(r)}/${e.need}`, `Score ${e.need} of ${e.kicks} · kick ${Math.min(r.length + 1, e.kicks!)}`] : [`${stops(r)}/${e.need}`, `Stop ${e.need} of ${e.kicks} · penalty ${Math.min(r.length + 1, e.kicks!)}`],
      stopWhen: (r) => { const ok = role === 'shooter' ? goals(r) : stops(r); const left = e.kicks! - r.length; return ok >= e.need! || ok + left < e.need!; },
    });
    if (!res) return careerHub(app);
    const ok = role === 'shooter' ? goals(res) >= e.need! : stops(res) >= e.need!;
    if (role === 'keeper') { const s = Store.career.stats; s.facedAsKeeper += res.length; s.savesMade += stops(res); Store.save(); }
    reward(ok);
  } else if (e.kind === 'cup') {
    tournamentSetup(app, { name: e.name, difficulty: e.difficulty, onDone: (won) => reward(won), career: e.id });
  }
}

function outcomeScreen(app: App, e: CareerEvent, won: boolean, levelUp: number, mult: number) {
  app.enterMenuScene();
  const unlocked = levelUp ? ITEMS.filter((i) => i.level === levelUp) : [];
  const body = h('div', { style: { maxWidth: '640px' } }, h('div', { class: 'card' },
    h('div', { class: 'display', style: { fontSize: '54px', fontWeight: '900', fontStyle: 'italic', color: won ? 'var(--gold)' : 'var(--bad)' } }, won ? 'Event Complete' : 'Not this time'),
    h('div', { class: 'kv' }, h('span', {}, 'XP earned'), h('b', {}, `+${won ? Math.round(e.xp * mult) : 60}`)),
    h('div', { class: 'kv' }, h('span', {}, 'Coins earned'), h('b', { style: { color: 'var(--gold)' } }, `+${won ? Math.round(e.coins * mult) : 40}`)),
    h('div', { class: 'kv' }, h('span', {}, 'Reputation'), h('b', {}, `+${won ? Math.round(e.rep * mult) : 5}`)),
    levelUp ? h('div', { style: { marginTop: '14px' } }, h('div', { class: 'display', style: { fontSize: '30px', color: 'var(--good)', fontWeight: '800' } }, `Level up! You are now level ${levelUp}`), unlocked.length ? h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '6px' } }, 'Now available in the shop: ' + unlocked.map((i) => i.name).join(', ')) : null) : null));
  app.show(page('Career', e.name, body, h('div', { class: 'row', style: { width: '100%' } }, h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => careerHub(app) }, 'Career Hub ›'))));
}

/** The coin shop (Career → Shop, and the Store tab): boots, gloves, stadiums, kits, run-ups and celebrations. */
export function shopTab(app: App, rerender: () => void) {
  const c = Store.career;
  const wrap = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(3, 1fr)' } });
  const kinds: [ShopItem['kind'], string][] = [['boots', 'Boots'], ['gloves', 'Gloves'], ['stadium', 'Stadiums'], ['kit', 'Kit designs'], ['runup', 'Penalty run-ups'], ['celebration', 'Celebrations']];
  for (const [k, label] of kinds) {
    wrap.append(h('div', { class: 'label', style: { gridColumn: '1 / -1', marginTop: '10px' } }, label));
    for (const it of ITEMS.filter((i) => i.kind === k)) {
      const owned = c.owned.includes(it.id) || it.price === 0;
      const canLevel = c.level >= it.level;
      const canBuy = !owned && canLevel && c.coins >= it.price;
      const swatch = k === 'boots' || k === 'gloves' ? h('div', { style: { width: '100%', height: '6px', background: it.value, borderRadius: '3px' } }) : null;
      wrap.append(h('div', { class: 'shop-item' }, swatch, h('div', { class: 't' }, it.name), h('div', { class: 'd' }, it.desc),
        owned ? h('div', { class: 'muted', style: { fontSize: '12px', color: 'var(--good)' } }, '✓ Owned — equip in Customise')
          : h('button', { class: 'btn small', disabled: !canBuy, onclick: () => { c.coins -= it.price; c.owned.push(it.id); Store.save(); Audio.ui('select'); app.toast(`Unlocked: ${it.name}`); rerender(); } }, canLevel ? `Buy · ${it.price} ¢` : `🔒 Level ${it.level}`)));
    }
  }
  return wrap;
}

function statsTab() {
  const s = Store.career.stats;
  const pct = s.taken ? Math.round((s.scored / s.taken) * 100) : 0;
  const rows: [string, string][] = [
    ['Total penalties taken', String(s.taken)], ['Goals scored', String(s.scored)], ['Misses (wide / over / woodwork)', String(s.missed)], ['Saved by keepers', String(s.savedAgainst)],
    ['Success rate', `${pct}%`], ['Current scoring streak', String(s.streak)], ['Best streak', String(s.bestStreak)], ['Woodwork hit', String(s.woodwork)], ['Panenkas scored', String(s.panenkas)],
    ['Penalties faced as keeper', String(s.facedAsKeeper)], ['Penalties stopped', String(s.savesMade)], ['Shootouts won', `${s.shootoutsWon}/${s.shootoutsPlayed}`], ['Tournament wins', String(s.tournamentWins)],
  ];
  return h('div', { class: 'card', style: { maxWidth: '640px' } }, ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v))));
}
void nav; void ({} as TeamDef);
