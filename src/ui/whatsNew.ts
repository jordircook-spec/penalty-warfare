import { h } from './dom';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';

export const VERSION = '1.3.0';
const SEEN_KEY = 'penalty-warfare-seen-version';

const NOTES: [string, string][] = [
  ['A brand-new main menu', 'Your player stands centre stage: tap him to celebrate, drag to turn him. Live tiles show your season, missions, cup and career at a glance.'],
  ['Skill points', 'Every level now brings 4 skill points. Spend them in My Player on Finishing, Placement, Power, Timing, Composure or Goalkeeping: each one changes how you shoot or save. The levels you had already reached have been turned into points.'],
  ['Practice makes perfect', 'Goals, saves and Perfect timings build the skill you used, and every Training drill now builds its own skill (up to 300 practice a day).'],
  ['Traits', 'Unlock nine traits as you level up and climb the ranks, from Metronome to Mind Games. Equip two at a time.'],
  ['Card glow-ups', 'Bronze, Silver, Gold and Elite cards each have their own finish. When your rating rises the card glows up, and My Player charts your rating over time.'],
  ['New looks', 'Five new hairstyles: Fade, Cornrows, Box braids, Dreadlocks and a Man bun. Hands now make fists, point and spread in goal, kits have their own collars and cuffs, keepers pick up grass stains when they dive, and players work up a sweat.'],
  ['Fair 2-player', 'Local 2-player matches leave skills and traits out, so both players are on equal terms.'],
];

/** Show the "What's new" card once per version to returning players (never on a first launch). */
export function maybeShowWhatsNew() {
  let seen: string | null = null;
  try { seen = localStorage.getItem(SEEN_KEY); } catch { /* ignore */ }
  const mark = () => { try { localStorage.setItem(SEEN_KEY, VERSION); } catch { /* ignore */ } };
  if (seen === VERSION) return;
  if (!seen && (Store.fresh || !Store.profile.nationAsked)) { mark(); return; }
  mark();
  showWhatsNew(false);
}

export function showWhatsNew(fromSettings: boolean) {
  const close = () => { Audio.ui('back'); m.remove(); };
  const m = h('div', { class: 'modal dialog' }, h('div', { class: 'box whats-new' },
    h('div', { class: 'crumb' }, `Version ${VERSION}`),
    h('h2', {}, fromSettings ? 'What’s new' : 'New in Penalty Warfare'),
    h('div', { class: 'wn-list' }, ...NOTES.map(([t, d]) => h('div', { class: 'wn-item' }, h('b', {}, t), h('span', {}, d)))),
    h('button', { class: 'btn primary', 'data-back': '', onclick: close }, 'Let’s play')));
  document.getElementById('ui')!.append(m);
}
