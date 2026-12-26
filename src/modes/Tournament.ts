import { Missions } from './Missions';
import type { App } from '../game/App';
import { h, clear } from '../ui/dom';
import { ask, nav, page, backBtn, stadiumPicker, difficultyPicker, teamPicker, resolveKits, stadiumUnlocked } from '../ui/common';
import { runMatch } from '../ui/screens';
import { badgeDataURL } from '../ui/badge';
import type { Difficulty, StadiumId, TeamDef } from '../data/types';
import { simulateShootout } from '../game/Shootout';
import { shuffle } from '../utils/math';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { award } from './progression';
import { trophyCeremony } from './Trophy';

interface Tie { a: TeamDef; b: TeamDef; sa?: number; sb?: number; winner?: TeamDef; mine: boolean; }
interface Tourney { name: string; rounds: Tie[][]; userId: string; difficulty: Difficulty; stadium: StadiumId; round: number; eliminated: boolean; career?: string; }
export const ROUND_NAMES = ['Round of 16', 'Quarter-finals', 'Semi-finals', 'Final'];

// ── a cup in progress survives closing the app: saved by team id, rebuilt from the team list ──
const slotOf = (T: { career?: string }) => (T.career ? 'career' : 'cup') as 'career' | 'cup';
function persist(T: Tourney) {
  Store.data.tourneys[slotOf(T)] = {
    name: T.name, userId: T.userId, difficulty: T.difficulty, stadium: T.stadium, round: T.round, eliminated: T.eliminated, career: T.career, t: Date.now(),
    rounds: T.rounds.map((r) => r.map((t) => ({ a: t.a.id, b: t.b.id, sa: t.sa, sb: t.sb, w: t.winner?.id }))),
  };
  Store.save();
}
function forget(slot: 'career' | 'cup') { Store.data.tourneys[slot] = null; Store.save(); }
function restore(app: App, slot: 'career' | 'cup'): Tourney | null {
  const s = Store.data.tourneys[slot];
  if (!s) return null;
  const byId = new Map(app.allTeams.map((t) => [t.id, t] as const));
  try {
    const get = (id: string) => { const t = byId.get(id); if (!t) throw new Error(id); return t; };
    const rounds = s.rounds.map((r) => r.map((t) => ({ a: get(t.a), b: get(t.b), sa: t.sa, sb: t.sb, winner: t.w ? get(t.w) : undefined, mine: t.a === s.userId || t.b === s.userId })));
    get(s.userId);
    return { name: s.name, rounds, userId: s.userId, difficulty: s.difficulty, stadium: s.stadium, round: s.round, eliminated: s.eliminated, career: s.career };
  } catch {
    // a team in it no longer exists (e.g. you switched nation): it can't be rebuilt faithfully
    forget(slot);
    app.toast('Your saved cup could not be restored');
    return null;
  }
}

export function tournamentSetup(app: App, opts?: { name?: string; teams?: number; difficulty?: Difficulty; onDone?: (won: boolean) => void; career?: string; fresh?: boolean }) {
  app.enterMenuScene();
  // a cup in progress: carry on where it was left (career cups resume straight into their bracket)
  if (opts?.career) {
    const saved = Store.data.tourneys.career?.career === opts.career ? restore(app, 'career') : null;
    if (saved) { app.toast(`Resumed: ${saved.name} · ${ROUND_NAMES[saved.round]}`); bracket(app, saved, opts.onDone); return; }
  } else if (!opts?.fresh && Store.data.tourneys.cup) {
    const saved = restore(app, 'cup');
    if (saved) { resumeCard(app, saved); return; }
  }
  const teams = app.allTeams;
  const last = opts?.career ? undefined : Store.data.lastCup;
  let mine = last && teams.some((t) => t.id === last.team) ? last.team : 'user';
  let difficulty: Difficulty = opts?.difficulty ?? last?.difficulty ?? 'professional';
  let stadium: StadiumId = last?.stadium && stadiumUnlocked(last.stadium) ? last.stadium : 'grand';
  const picker = teamPicker(teams, mine, (id) => (mine = id));
  const body = h('div', { class: 'grid', style: { gridTemplateColumns: '1.2fr 1fr', alignItems: 'start' } },
    h('div', { class: 'card' }, h('h3', {}, 'Choose your team'), picker.el),
    h('div', { class: 'grid' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Venue'), stadiumPicker(stadium, (s) => (stadium = s))),
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Difficulty'), difficultyPicker(difficulty, (d) => (difficulty = d))),
      h('div', { class: 'card muted', style: { fontSize: '13px', lineHeight: '1.6' } }, 'Sixteen nations. Four knockout rounds. Every tie is decided by a penalty shootout. Win them all to lift the Warfare Cup. Other ties are simulated based on team ratings.')));
  const start = h('button', { class: 'btn primary', onclick: () => {
    Audio.ui('select');
    const me = teams.find((t) => t.id === mine)!;
    if (!opts?.career) { Store.data.lastCup = { team: mine, stadium, difficulty }; Store.save(); }
    const others = shuffle(teams.filter((t) => t.id !== mine)).slice(0, 15);
    const field = shuffle([me, ...others]);
    const r0: Tie[] = [];
    for (let i = 0; i < 16; i += 2) r0.push({ a: field[i], b: field[i + 1], mine: field[i].id === mine || field[i + 1].id === mine });
    const t: Tourney = { name: opts?.name ?? 'Warfare Cup', rounds: [r0], userId: mine, difficulty, stadium, round: 0, eliminated: false, career: opts?.career };
    bracket(app, t, opts?.onDone);
  } }, 'Start Tournament ›');
  app.show(page('Tournament', opts?.name ?? 'Warfare Cup', body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(), h('div', { class: 'spacer' }), start)));
}

function tieEl(t: Tie, userId: string) {
  const row = (team: TeamDef, sc?: number) => h('div', { class: `tr ${t.winner ? (t.winner === team ? 'win' : 'lose') : ''}` }, h('img', { src: badgeDataURL(team.badge, 36) }), h('span', { style: { color: team.id === userId ? 'var(--gold)' : '' } }, team.short), h('span', { class: 'muted', style: { fontFamily: 'var(--body)', fontSize: '10px', textTransform: 'none' } }, team.name), h('span', { class: 'sc' }, sc === undefined ? '' : String(sc)));
  return h('div', { class: `tie ${t.mine ? 'mine' : ''}` }, row(t.a, t.sa), row(t.b, t.sb));
}

/** The Tournament menu while a cup is in progress: resume it or start again. */
function resumeCard(app: App, T: Tourney) {
  const me = T.rounds[0].flatMap((t) => [t.a, t.b]).find((t) => t.id === T.userId)!;
  const cur = T.rounds[T.round], tie = cur?.find((t) => t.mine && !t.winner);
  const opp = tie ? (tie.a.id === T.userId ? tie.b : tie.a) : null;
  const done = T.eliminated || (T.round === 3 && !!cur?.[0]?.winner);
  const body = h('div', { style: { maxWidth: '640px' } }, h('div', { class: 'card resume-card' },
    h('div', { class: 'label' }, 'Cup in progress'),
    h('div', { class: 'row', style: { gap: '16px', alignItems: 'center' } },
      h('img', { src: badgeDataURL(me.badge, 96), style: { width: '64px', height: '64px' } }),
      h('div', {}, h('div', { class: 'display', style: { fontSize: '34px', fontWeight: '900', fontStyle: 'italic' } }, T.name),
        h('div', { class: 'muted' }, done ? (T.eliminated ? 'Knocked out: see the final bracket' : 'Champions! Collect your finish') : `${me.name} · ${ROUND_NAMES[T.round]}${opp ? ` vs ${opp.name}` : ''}`))),
    h('div', { class: 'set-desc' }, 'Cups are saved after every round, so you can stop and carry on later.')));
  app.show(page('Tournament', 'Welcome back', body, h('div', { class: 'row', style: { width: '100%' } }, backBtn(),
    h('div', { class: 'spacer' }),
    h('button', { class: 'btn', onclick: async () => { if (await ask(`Abandon your ${T.name} run and start a new cup?`, 'Start new', 'Cancel', true)) { forget('cup'); tournamentSetup(app, { fresh: true }); } } }, 'New cup'),
    h('button', { class: 'btn primary', onclick: () => { Audio.ui('select'); bracket(app, T); } }, 'Resume ›'))));
}

function bracket(app: App, T: Tourney, onDone?: (won: boolean) => void) {
  app.enterMenuScene();
  persist(T);
  const grid = h('div', { class: 'bracket' });
  for (let r = 0; r < 4; r++) {
    const list = h('div', { class: 'ties' });
    const col = h('div', { class: 'round' }, h('h4', {}, ROUND_NAMES[r]), list);
    const ties = T.rounds[r];
    const count = 8 >> r;
    for (let i = 0; i < count; i++) list.append(ties?.[i] ? tieEl(ties[i], T.userId) : h('div', { class: 'tie' }, h('div', { class: 'tr muted' }, 'TBD'), h('div', { class: 'tr muted' }, 'TBD')));
    grid.append(col);
  }
  const cur = T.rounds[T.round];
  const myTie = cur?.find((t) => t.mine && !t.winner);
  const done = T.eliminated || (T.round === 3 && cur[0].winner);
  let action: HTMLElement;
  if (done) {
    const won = !T.eliminated;
    action = h('button', { class: 'btn primary', onclick: () => { forget(slotOf(T)); if (onDone) onDone(won); else nav.menu(); } }, 'Finish ›');
  } else {
    const opp = myTie ? (myTie.a.id === T.userId ? myTie.b : myTie.a) : null;
    action = h('button', { class: 'btn primary', onclick: () => playRound(app, T, onDone) }, opp ? `Play ${ROUND_NAMES[T.round]} vs ${opp.short} ›` : 'Continue ›');
  }
  const status = T.eliminated ? 'You have been eliminated.' : done ? 'Champions!' : `${ROUND_NAMES[T.round]} — your tie is highlighted.`;
  app.show(page(T.name, 'Bracket', h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', gap: '12px' } }, h('div', { class: 'muted' }, status), h('div', { style: { flex: '1', minHeight: '0' } }, grid)), h('div', { class: 'row', style: { width: '100%' } }, h('button', { class: 'btn', onclick: async () => { if (await ask('Abandon this tournament?', 'Abandon', 'Cancel', true)) { forget(slotOf(T)); nav.menu(); } } }, 'Abandon'), h('div', { class: 'spacer' }), action)));
}

async function playRound(app: App, T: Tourney, onDone?: (won: boolean) => void) {
  const cur = T.rounds[T.round];
  // simulate other ties
  for (const t of cur) if (!t.mine && !t.winner) {
    const s = simulateShootout(t.a.rating, t.b.rating, t.a.keeper.skill, t.b.keeper.skill);
    [t.sa, t.sb] = s.score; t.winner = s.winner() === 0 ? t.a : t.b;
  }
  persist(T);
  const mine = cur.find((t) => t.mine && !t.winner);
  const advance = () => {
    if (T.round < 3 && !T.eliminated) {
      const next: Tie[] = [];
      for (let i = 0; i < cur.length; i += 2) { const a = cur[i].winner!, b = cur[i + 1].winner!; next.push({ a, b, mine: a.id === T.userId || b.id === T.userId }); }
      T.rounds.push(next); T.round++;
    }
  };
  if (!mine) { advance(); bracket(app, T, onDone); return; }
  const userIsA = mine.a.id === T.userId;
  const H = userIsA ? mine.a : mine.b, A = userIsA ? mine.b : mine.a;
  const kits = resolveKits(H, A, 'home', 'auto');
  await runMatch(app, { home: H, away: A, ...kits, stadium: T.stadium, difficulty: T.difficulty, userTeam: 0, first: Math.random() < 0.5 ? 0 : 1, context: 'tournament', title: `${T.name} · ${ROUND_NAMES[T.round]}`, stakes: [0.25, 0.45, 0.7, 1][T.round] ?? 0.5, stage: ROUND_NAMES[T.round] }, () => bracket(app, T, onDone), (r) => {
    const us = r.score[0], them = r.score[1];
    if (userIsA) { mine.sa = us; mine.sb = them; } else { mine.sa = them; mine.sb = us; }
    mine.winner = r.userWon ? H : A;
    if (!r.userWon) T.eliminated = true;
    const final = T.round === 3;
    if (r.userWon && final) {
      Store.career.stats.tournamentWins++;
      Store.save();
      Missions.record({ type: 'tournament', won: true });
      award(500, 400, 150);
      champion(app, T, H, () => { advance(); bracket(app, T, onDone); });
    } else { if (r.userWon) award(120, 80, 20); advance(); bracket(app, T, onDone); }
  }, 'Back to Bracket ›');
}

function champion(app: App, T: Tourney, team: TeamDef, next: () => void) {
  app.enterMenuScene('custom');
  const cleanup = trophyCeremony(app);
  const el = h('div', {}, h('div', { class: 'menu-shade', style: { background: 'linear-gradient(0deg, rgba(3,6,14,.85), transparent 40%)' } }),
    h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: '10vh', textAlign: 'center' } },
      h('div', { class: 'display', style: { color: 'var(--gold)', letterSpacing: '.4em', fontSize: '20px', fontWeight: '700' } }, `${T.name} Champions`),
      h('div', { class: 'display', style: { fontSize: '96px', fontWeight: '900', fontStyle: 'italic', lineHeight: '.9' } }, team.name),
      h('img', { src: badgeDataURL(team.badge, 160), style: { width: '80px', margin: '14px 0' } }),
      h('div', {}, h('button', { class: 'btn primary', onclick: () => { cleanup(); next(); } }, 'Continue ›'))));
  app.show(el);
}
void clear;
