/**
 * The daily supply crate dialog: the 7-day streak, the crate (it shakes, the lid flies off, the rewards come out),
 * and the full list of what a crate can hold with its odds, shown before it is opened. Free, once a day, never sold.
 */
import { h, clear } from './dom';
import type { App } from '../game/App';
import { Audio } from '../audio/AudioEngine';
import { haptic } from '../core/native';
import { Crate, CRATE_BONUS, CRATE_COINS, GOLD_CRATE, STREAK_DAYS, crateLabel, type CrateReward } from '../modes/Crate';
import { timeLeft } from '../modes/Season';
import { coinIcon, starIcon, supplyCrate } from './hubArt';
import { countUp } from './profile';

const calm = () => document.documentElement.classList.contains('reduce-motion');
const ICON: Record<CrateReward['kind'], string> = {
  coins: coinIcon(30),
  xp: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#2ee87a"/><text x="12" y="16" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="900" font-size="10.5" fill="#06220f">XP</text></svg>`,
  sp: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#b65cff"/><path d="M6.8 15.6L5.6 8.6l3.9 3.2L12 6.8l2.5 5 3.9-3.2-1.2 7z" fill="#fff"/></svg>`,
  boost: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#00c2ff"/><text x="12" y="16" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="900" font-size="10" fill="#001a26">2×</text></svg>`,
};

/** `onDone` runs when it closes (the hub updates its crate and coins). Level-ups are announced by the app as usual. */
export function openCrate(_app: App, onDone: () => void) {
  const close = () => { Audio.ui('back'); m.remove(); onDone(); };
  const streak = h('div', { class: 'cr-streak', 'aria-label': 'Seven-day streak' });
  const drawStreak = (doneNow: number) => {
    clear(streak);
    for (let d = 1; d <= STREAK_DAYS; d++) {
      const state = d <= doneNow ? 'done' : d === doneNow + 1 && Crate.ready ? 'next' : '';
      streak.append(h('div', { class: `cr-day ${state} ${d === STREAK_DAYS ? 'g' : ''}` },
        h('span', { class: 'cd-dot', html: d <= doneNow ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : d === STREAK_DAYS ? starIcon : '' }),
        h('span', { class: 'cd-l' }, `Day ${d}`)));
    }
  };
  drawStreak(Crate.done);

  const gold = Crate.gold;
  const stage = h('div', { class: `cr-stage ${gold ? 'gold' : ''}` },
    h('span', { class: 'cr-rays' }),
    h('span', { class: 'cr-boxart', html: supplyCrate(gold, 'mcb', 'box') }),
    h('span', { class: 'cr-lidart', html: supplyCrate(gold, 'mcl', 'lid') }));
  const rewards = h('div', { class: 'cr-rewards', 'aria-live': 'polite' });
  const title = h('h2', {}, Crate.ready ? (gold ? 'Gold supply crate' : 'Daily supply crate') : 'Today’s crate is open');
  const sub = h('div', { class: 'cr-sub' }, Crate.ready ? `Day ${Crate.nextDay} of ${STREAK_DAYS}${gold ? ' · the big one' : ''} · free` : `Next crate in ${timeLeft(Crate.nextAt)} (day ${Crate.nextDay})`);

  const main = h('button', { class: 'btn primary cr-go' }, Crate.ready ? 'Open crate' : 'OK');
  main.onclick = () => {
    if (main.dataset.state === 'collect' || !Crate.ready) { close(); return; }
    Audio.init();
    const res = Crate.open();
    if (!res) { close(); return; }
    main.disabled = true;
    drawStreak(Crate.done);
    const t = calm() ? 0 : 1;
    // shake, burst, then the rewards one by one
    stage.classList.add('shake');
    if (t) { haptic('light'); setTimeout(() => { haptic('light'); Audio.thud(0.25); }, 300); setTimeout(() => { haptic('medium'); Audio.thud(0.32); }, 600); }
    setTimeout(() => {
      stage.classList.remove('shake'); stage.classList.add('open');
      haptic('heavy'); Audio.chime(res.gold); Audio.roar(0.15);
      title.textContent = res.gold ? 'Gold crate opened!' : 'Crate opened!';
      sub.textContent = res.day === STREAK_DAYS ? 'Seven days in a row. A new run starts tomorrow.' : `Day ${res.day} of ${STREAK_DAYS} · come back tomorrow for day ${res.day + 1}`;
      res.rewards.forEach((r, i) => {
        const val = h('b', {}, r.kind === 'boost' ? '30 min' : '0');
        const chip = h('div', { class: `cr-rw rw-${r.kind}`, style: { animationDelay: `${0.15 + i * 0.22}s` } },
          h('span', { class: 'rw-ic', html: ICON[r.kind] }), h('span', { class: 'rw-t' }, val, h('small', {}, crateLabel(r).replace(/^[\d,]+ /, '').replace(/ · 30 min$/, ''))));
        rewards.append(chip);
        if (r.kind !== 'boost') {
          if (t) countUp(val, 0, r.n, 700, 150 + i * 220); else val.textContent = r.n.toLocaleString('en-GB');
        }
      });
      main.disabled = false; main.dataset.state = 'collect'; main.textContent = 'Collect';
    }, t ? 950 : 50);
  };

  const odds = h('details', { class: 'cr-odds' },
    h('summary', {}, 'What can be inside'),
    h('div', { class: 'co-list' },
      h('div', { class: 'co-row' }, h('span', {}, 'Every crate'), h('b', {}, `${CRATE_COINS[0]}–${CRATE_COINS[1]} coins`)),
      h('div', { class: 'co-head' }, 'Plus one bonus:'),
      ...CRATE_BONUS.map((b) => h('div', { class: 'co-row' }, h('span', {}, b.label), h('b', {}, `${b.pct}%`))),
      h('div', { class: 'co-row g' }, h('span', {}, `Day ${STREAK_DAYS} gold crate`), h('b', {}, `${GOLD_CRATE.coins[0]}–${GOLD_CRATE.coins[1]} coins + ${GOLD_CRATE.sp.toLocaleString('en-GB')} Season XP + ${GOLD_CRATE.xp} XP`)),
      h('p', {}, 'One free crate a day: crates are never sold. Open one on days in a row to reach the gold crate; missing a day starts the run again at day 1. A new crate is ready at midnight.')));

  const m = h('div', { class: 'modal dialog crate-modal' }, h('div', { class: 'box crate-box' },
    h('button', { class: 'cr-x', 'data-back': '', 'aria-label': 'Close', onclick: close }, '×'),
    h('div', { class: 'crumb' }, 'Free every day · never sold'),
    title, sub, streak, stage, rewards, main, odds));
  document.getElementById('ui')!.append(m);
  main.focus({ preventScroll: true });
}
